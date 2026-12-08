package middleware

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/pkg/response"
)

const (
	idempotencyHeader      = "Idempotency-Key"
	idempotencyReplayHdr   = "X-Idempotency-Replayed"
	maxIdempotencyBodySize = 2 << 20 // 2 MiB
	idempotencyKeyTTL      = 24 * time.Hour
	idempotencyStatusInPrg = "IN_PROGRESS"
	idempotencyStatusDone  = "COMPLETED"
)

type idempotencyRecord struct {
	ScopeKey            string    `gorm:"column:scope_key"`
	IdempotencyKey      string    `gorm:"column:idempotency_key"`
	RequestHash         string    `gorm:"column:request_hash"`
	Status              string    `gorm:"column:status"`
	ResponseStatus      *int      `gorm:"column:response_status"`
	ResponseBody        []byte    `gorm:"column:response_body"`
	ResponseContentType *string   `gorm:"column:response_content_type"`
	CreatedAt           time.Time `gorm:"column:created_at"`
	ExpiresAt           time.Time `gorm:"column:expires_at"`
}

type idempotencyStore interface {
	Claim(ctx context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error)
	Get(ctx context.Context, scopeKey, key string) (*idempotencyRecord, error)
	ReclaimExpired(ctx context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error)
	Complete(ctx context.Context, scopeKey, key string, status int, body []byte, contentType string) error
	Delete(ctx context.Context, scopeKey, key string) error
}

type gormIdempotencyStore struct {
	db *gorm.DB
}

func (s *gormIdempotencyStore) Claim(ctx context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error) {
	res := s.db.WithContext(ctx).Exec(
		`INSERT INTO idempotency_keys (scope_key, idempotency_key, request_hash, status, expires_at)
		 VALUES (?, ?, ?, 'IN_PROGRESS', ?)
		 ON CONFLICT (scope_key, idempotency_key) DO NOTHING`,
		scopeKey, key, reqHash, expiresAt,
	)
	return res.RowsAffected > 0, res.Error
}

func (s *gormIdempotencyStore) Get(ctx context.Context, scopeKey, key string) (*idempotencyRecord, error) {
	var rec idempotencyRecord
	err := s.db.WithContext(ctx).
		Raw(`SELECT scope_key, idempotency_key, request_hash, status, response_status, response_body, response_content_type, created_at, expires_at
		     FROM idempotency_keys
		     WHERE scope_key = ? AND idempotency_key = ?`, scopeKey, key).
		Scan(&rec).Error
	if err != nil {
		return nil, err
	}
	if rec.IdempotencyKey == "" {
		return nil, gorm.ErrRecordNotFound
	}
	return &rec, nil
}

func (s *gormIdempotencyStore) ReclaimExpired(ctx context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error) {
	res := s.db.WithContext(ctx).Exec(
		`UPDATE idempotency_keys
		 SET request_hash = ?, status = 'IN_PROGRESS', response_status = NULL, response_body = NULL,
		     response_content_type = NULL, created_at = NOW(), expires_at = ?
		 WHERE scope_key = ? AND idempotency_key = ? AND expires_at < NOW()`,
		reqHash, expiresAt, scopeKey, key,
	)
	return res.RowsAffected == 1, res.Error
}

func (s *gormIdempotencyStore) Complete(ctx context.Context, scopeKey, key string, status int, body []byte, contentType string) error {
	return s.db.WithContext(ctx).Exec(
		`UPDATE idempotency_keys
		 SET status = 'COMPLETED', response_status = ?, response_body = ?, response_content_type = ?
		 WHERE scope_key = ? AND idempotency_key = ?`,
		status, body, contentType, scopeKey, key,
	).Error
}

func (s *gormIdempotencyStore) Delete(ctx context.Context, scopeKey, key string) error {
	return s.db.WithContext(ctx).Exec(
		`DELETE FROM idempotency_keys WHERE scope_key = ? AND idempotency_key = ?`,
		scopeKey, key,
	).Error
}

func isValidIdempotencyKey(key string) bool {
	if len(key) < 8 || len(key) > 128 {
		return false
	}
	for i := 0; i < len(key); i++ {
		if key[i] < 0x21 || key[i] > 0x7E {
			return false
		}
	}
	return true
}

type statusBodyRecorder struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
	body        bytes.Buffer
}

func (r *statusBodyRecorder) WriteHeader(code int) {
	if !r.wroteHeader {
		r.status = code
		r.wroteHeader = true
	}
	r.ResponseWriter.WriteHeader(code)
}

func (r *statusBodyRecorder) Write(p []byte) (int, error) {
	if !r.wroteHeader {
		r.status = http.StatusOK
		r.wroteHeader = true
	}
	r.body.Write(p)
	return r.ResponseWriter.Write(p)
}

// IdempotencyMiddleware enforces Idempotency-Key deduplication on Landlord or Tenant DB.
// Requests without the Idempotency-Key header pass through unchanged for backward compatibility.
func IdempotencyMiddleware(
	landlordDB *gorm.DB,
	useTenantDB bool,
	scopeFn func(*http.Request) string,
) func(http.HandlerFunc) http.HandlerFunc {
	return idempotencyMiddlewareWithStoreFn(func(r *http.Request) idempotencyStore {
		db := landlordDB
		if useTenantDB {
			db = database.GetDB(r.Context(), landlordDB)
		}
		if db == nil {
			return nil
		}
		return &gormIdempotencyStore{db: db}
	}, scopeFn, time.Now)
}

func idempotencyMiddlewareWithStoreFn(
	storeFn func(*http.Request) idempotencyStore,
	scopeFn func(*http.Request) string,
	nowFn func() time.Time,
) func(http.HandlerFunc) http.HandlerFunc {
	if nowFn == nil {
		nowFn = time.Now
	}
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			rawKey := strings.TrimSpace(r.Header.Get(idempotencyHeader))
			if rawKey == "" {
				next.ServeHTTP(w, r)
				return
			}
			if !isValidIdempotencyKey(rawKey) {
				response.Error(w, http.StatusBadRequest, "Header Idempotency-Key tidak valid", map[string]string{
					"code": "INVALID_IDEMPOTENCY_KEY",
				})
				return
			}

			var bodyBytes []byte
			if r.Body != nil {
				b, err := io.ReadAll(io.LimitReader(r.Body, maxIdempotencyBodySize+1))
				if err != nil {
					response.Error(w, http.StatusBadRequest, "Gagal membaca body permintaan", nil)
					return
				}
				if len(b) > maxIdempotencyBodySize {
					response.Error(w, http.StatusRequestEntityTooLarge, "Ukuran payload melebihi batas 2 MiB", map[string]string{
						"code": "PAYLOAD_TOO_LARGE",
					})
					return
				}
				bodyBytes = b
				r.Body = io.NopCloser(bytes.NewReader(bodyBytes))
			}

			store := storeFn(r)
			if store == nil {
				next.ServeHTTP(w, r)
				return
			}

			sum := sha256.Sum256(bodyBytes)
			reqHash := hex.EncodeToString(sum[:])

			scopeKey := ""
			if scopeFn != nil {
				scopeKey = strings.TrimSpace(scopeFn(r))
			}
			if scopeKey == "" {
				scopeKey = r.Method + ":" + r.URL.Path
			}
			if len(scopeKey) > 200 {
				scopeKey = scopeKey[:200]
			}

			now := nowFn()
			expiresAt := now.Add(idempotencyKeyTTL)

			claimed, err := store.Claim(r.Context(), scopeKey, rawKey, reqHash, expiresAt)
			if err != nil {
				// Fail open if table is unavailable rather than breaking requests unexpectedly,
				// unless a real DB error occurred after migrations; log via error response only if critical.
				response.Error(w, http.StatusInternalServerError, "Gagal memproses kunci idempotensi", nil)
				return
			}

			if !claimed {
				existing, gErr := store.Get(r.Context(), scopeKey, rawKey)
				if errors.Is(gErr, gorm.ErrRecordNotFound) {
					claimed, err = store.Claim(r.Context(), scopeKey, rawKey, reqHash, expiresAt)
					if err != nil {
						response.Error(w, http.StatusInternalServerError, "Gagal memproses kunci idempotensi", nil)
						return
					}
					if !claimed {
						w.Header().Set("Retry-After", "2")
						response.Error(w, http.StatusConflict, "Permintaan dengan Idempotency-Key ini sedang diproses", map[string]string{
							"code": "IDEMPOTENCY_IN_PROGRESS",
						})
						return
					}
				} else if gErr != nil {
					response.Error(w, http.StatusInternalServerError, "Gagal membaca kunci idempotensi", nil)
					return
				} else {
					if existing.ExpiresAt.Before(now) {
						reclaimed, rErr := store.ReclaimExpired(r.Context(), scopeKey, rawKey, reqHash, expiresAt)
						if rErr != nil {
							response.Error(w, http.StatusInternalServerError, "Gagal memperbarui kunci idempotensi kedaluwarsa", nil)
							return
						}
						if reclaimed {
							claimed = true
						} else {
							existing, gErr = store.Get(r.Context(), scopeKey, rawKey)
							if gErr != nil {
								w.Header().Set("Retry-After", "2")
								response.Error(w, http.StatusConflict, "Permintaan dengan Idempotency-Key ini sedang diproses", map[string]string{
									"code": "IDEMPOTENCY_IN_PROGRESS",
								})
								return
							}
						}
					}

					if !claimed {
						if existing.RequestHash != reqHash {
							response.Error(w, http.StatusUnprocessableEntity, "Idempotency-Key sudah digunakan dengan payload berbeda", map[string]string{
								"code": "IDEMPOTENCY_KEY_PAYLOAD_MISMATCH",
							})
							return
						}
						if existing.Status == idempotencyStatusInPrg {
							w.Header().Set("Retry-After", "2")
							response.Error(w, http.StatusConflict, "Permintaan dengan Idempotency-Key ini sedang diproses", map[string]string{
								"code": "IDEMPOTENCY_IN_PROGRESS",
							})
							return
						}

						ct := "application/json"
						if existing.ResponseContentType != nil && strings.TrimSpace(*existing.ResponseContentType) != "" {
							ct = strings.TrimSpace(*existing.ResponseContentType)
						}
						status := http.StatusOK
						if existing.ResponseStatus != nil && *existing.ResponseStatus > 0 {
							status = *existing.ResponseStatus
						}
						w.Header().Set("Content-Type", ct)
						w.Header().Set(idempotencyReplayHdr, "true")
						w.WriteHeader(status)
						_, _ = w.Write(existing.ResponseBody)
						return
					}
				}
			}

			rec := &statusBodyRecorder{
				ResponseWriter: w,
				status:         http.StatusOK,
			}

			panicked := true
			defer func() {
				if panicked {
					_ = store.Delete(context.Background(), scopeKey, rawKey)
				}
			}()

			next.ServeHTTP(rec, r)
			panicked = false

			if rec.status >= http.StatusInternalServerError {
				_ = store.Delete(context.Background(), scopeKey, rawKey)
				return
			}

			ct := strings.TrimSpace(rec.Header().Get("Content-Type"))
			if ct == "" {
				ct = "application/json"
			}
			if len(ct) > 64 {
				ct = ct[:64]
			}
			_ = store.Complete(context.Background(), scopeKey, rawKey, rec.status, rec.body.Bytes(), ct)
		}
	}
}

// CleanupExpiredIdempotencyKeys removes expired idempotency_keys rows from db.
func CleanupExpiredIdempotencyKeys(ctx context.Context, db *gorm.DB) error {
	if db == nil {
		return nil
	}
	return db.WithContext(ctx).Exec("DELETE FROM idempotency_keys WHERE expires_at < NOW()").Error
}
