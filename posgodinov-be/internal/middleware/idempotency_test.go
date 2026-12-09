package middleware

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/gorm"
)

type memIdempotencyStore struct {
	mu   sync.Mutex
	rows map[string]*idempotencyRecord
	now  func() time.Time
}

func newMemIdempotencyStore(nowFn func() time.Time) *memIdempotencyStore {
	return &memIdempotencyStore{
		rows: make(map[string]*idempotencyRecord),
		now:  nowFn,
	}
}

func (m *memIdempotencyStore) k(scope, key string) string { return scope + "\x00" + key }

func (m *memIdempotencyStore) Claim(_ context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	ck := m.k(scopeKey, key)
	if _, exists := m.rows[ck]; exists {
		return false, nil
	}
	m.rows[ck] = &idempotencyRecord{
		ScopeKey:       scopeKey,
		IdempotencyKey: key,
		RequestHash:    reqHash,
		Status:         idempotencyStatusInPrg,
		CreatedAt:      m.now(),
		ExpiresAt:      expiresAt,
	}
	return true, nil
}

func (m *memIdempotencyStore) Get(_ context.Context, scopeKey, key string) (*idempotencyRecord, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	rec, ok := m.rows[m.k(scopeKey, key)]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *rec
	if rec.ResponseBody != nil {
		cp.ResponseBody = append([]byte(nil), rec.ResponseBody...)
	}
	return &cp, nil
}

func (m *memIdempotencyStore) ReclaimExpired(_ context.Context, scopeKey, key, reqHash string, expiresAt time.Time) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	ck := m.k(scopeKey, key)
	rec, ok := m.rows[ck]
	if !ok || !rec.ExpiresAt.Before(m.now()) {
		return false, nil
	}
	rec.RequestHash = reqHash
	rec.Status = idempotencyStatusInPrg
	rec.ResponseStatus = nil
	rec.ResponseBody = nil
	rec.ResponseContentType = nil
	rec.CreatedAt = m.now()
	rec.ExpiresAt = expiresAt
	return true, nil
}

func (m *memIdempotencyStore) Complete(_ context.Context, scopeKey, key string, status int, body []byte, contentType string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if rec, ok := m.rows[m.k(scopeKey, key)]; ok {
		st := status
		ct := contentType
		rec.Status = idempotencyStatusDone
		rec.ResponseStatus = &st
		rec.ResponseBody = append([]byte(nil), body...)
		rec.ResponseContentType = &ct
	}
	return nil
}

func (m *memIdempotencyStore) Delete(_ context.Context, scopeKey, key string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.rows, m.k(scopeKey, key))
	return nil
}

func TestIdempotencyMiddleware_Lifecycle(t *testing.T) {
	current := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	nowFn := func() time.Time { return current }
	store := newMemIdempotencyStore(nowFn)
	mw := idempotencyMiddlewareWithStoreFn(func(*http.Request) idempotencyStore { return store }, nil, nowFn)

	calls := 0
	h := mw(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"success","call":1}`))
	})

	// 1. New key -> executes handler, no replay header
	req1 := httptest.NewRequest(http.MethodPost, "/v1/pos/payments/qris", strings.NewReader(`{"amount_minor":10000}`))
	req1.Header.Set("Idempotency-Key", "idem-key-0001")
	rr1 := httptest.NewRecorder()
	h(rr1, req1)
	if rr1.Code != http.StatusOK || calls != 1 {
		t.Fatalf("expected 200 and 1 call, got code=%d calls=%d", rr1.Code, calls)
	}
	if rr1.Header().Get("X-Idempotency-Replayed") != "" {
		t.Fatalf("did not expect replay header on first call")
	}

	// 2. Replay same key + same payload -> cached 200 + X-Idempotency-Replayed: true, handler NOT called again
	req2 := httptest.NewRequest(http.MethodPost, "/v1/pos/payments/qris", strings.NewReader(`{"amount_minor":10000}`))
	req2.Header.Set("Idempotency-Key", "idem-key-0001")
	rr2 := httptest.NewRecorder()
	h(rr2, req2)
	if rr2.Code != http.StatusOK || calls != 1 {
		t.Fatalf("expected replayed 200 with calls=1, got code=%d calls=%d", rr2.Code, calls)
	}
	if rr2.Header().Get("X-Idempotency-Replayed") != "true" {
		t.Fatalf("expected X-Idempotency-Replayed: true, got %q", rr2.Header().Get("X-Idempotency-Replayed"))
	}
	if rr2.Body.String() != rr1.Body.String() {
		t.Fatalf("replayed body mismatch: got %q want %q", rr2.Body.String(), rr1.Body.String())
	}

	// 3. Same key + different payload -> 422 Unprocessable Entity
	req3 := httptest.NewRequest(http.MethodPost, "/v1/pos/payments/qris", strings.NewReader(`{"amount_minor":25000}`))
	req3.Header.Set("Idempotency-Key", "idem-key-0001")
	rr3 := httptest.NewRecorder()
	h(rr3, req3)
	if rr3.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 payload mismatch, got %d: %s", rr3.Code, rr3.Body.String())
	}
	if !strings.Contains(rr3.Body.String(), "IDEMPOTENCY_KEY_PAYLOAD_MISMATCH") {
		t.Fatalf("expected IDEMPOTENCY_KEY_PAYLOAD_MISMATCH code, got %s", rr3.Body.String())
	}

	// 4. Invalid key -> 400 Bad Request
	reqBad := httptest.NewRequest(http.MethodPost, "/v1/pos/payments/qris", strings.NewReader(`{}`))
	reqBad.Header.Set("Idempotency-Key", "short")
	rrBad := httptest.NewRecorder()
	h(rrBad, reqBad)
	if rrBad.Code != http.StatusBadRequest || !strings.Contains(rrBad.Body.String(), "INVALID_IDEMPOTENCY_KEY") {
		t.Fatalf("expected 400 INVALID_IDEMPOTENCY_KEY, got %d: %s", rrBad.Code, rrBad.Body.String())
	}

	// 5. Missing header -> backward compatible passthrough
	reqNoHdr := httptest.NewRequest(http.MethodPost, "/v1/pos/payments/qris", strings.NewReader(`{}`))
	rrNoHdr := httptest.NewRecorder()
	h(rrNoHdr, reqNoHdr)
	if rrNoHdr.Code != http.StatusOK || calls != 2 {
		t.Fatalf("expected passthrough 200 and calls=2, got code=%d calls=%d", rrNoHdr.Code, calls)
	}
}

func TestIdempotencyMiddleware_ConcurrentInProgressAnd5xxCleanup(t *testing.T) {
	current := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	nowFn := func() time.Time { return current }
	store := newMemIdempotencyStore(nowFn)
	mw := idempotencyMiddlewareWithStoreFn(func(*http.Request) idempotencyStore { return store }, nil, nowFn)

	started := make(chan struct{})
	release := make(chan struct{})

	slowHandler := mw(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-release
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	var wg sync.WaitGroup
	wg.Add(1)
	rrFirst := httptest.NewRecorder()
	go func() {
		defer wg.Done()
		req := httptest.NewRequest(http.MethodPost, "/v1/business/subscription/checkout", bytes.NewReader([]byte(`{"plan":"pro"}`)))
		req.Header.Set("Idempotency-Key", "concurrent-key-01")
		slowHandler(rrFirst, req)
	}()

	<-started

	// Concurrent request while IN_PROGRESS -> 409 Conflict + Retry-After: 2
	reqDup := httptest.NewRequest(http.MethodPost, "/v1/business/subscription/checkout", bytes.NewReader([]byte(`{"plan":"pro"}`)))
	reqDup.Header.Set("Idempotency-Key", "concurrent-key-01")
	rrDup := httptest.NewRecorder()
	slowHandler(rrDup, reqDup)
	if rrDup.Code != http.StatusConflict {
		t.Fatalf("expected 409 IN_PROGRESS, got %d: %s", rrDup.Code, rrDup.Body.String())
	}
	if rrDup.Header().Get("Retry-After") != "2" || !strings.Contains(rrDup.Body.String(), "IDEMPOTENCY_IN_PROGRESS") {
		t.Fatalf("expected Retry-After: 2 and IDEMPOTENCY_IN_PROGRESS, got hdr=%q body=%s", rrDup.Header().Get("Retry-After"), rrDup.Body.String())
	}

	close(release)
	wg.Wait()
	if rrFirst.Code != http.StatusCreated {
		t.Fatalf("expected first request 201, got %d", rrFirst.Code)
	}

	// 5xx cleanup allows retry
	attempt := 0
	flakyHandler := mw(func(w http.ResponseWriter, r *http.Request) {
		attempt++
		w.Header().Set("Content-Type", "application/json")
		if attempt == 1 {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"status":"error"}`))
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"success","attempt":2}`))
	})

	req5xx1 := httptest.NewRequest(http.MethodPost, "/v1/public/menu/checkout", strings.NewReader(`{"items":[1]}`))
	req5xx1.Header.Set("Idempotency-Key", "flaky-key-500-01")
	rr5xx1 := httptest.NewRecorder()
	flakyHandler(rr5xx1, req5xx1)
	if rr5xx1.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500 on first attempt, got %d", rr5xx1.Code)
	}

	req5xx2 := httptest.NewRequest(http.MethodPost, "/v1/public/menu/checkout", strings.NewReader(`{"items":[1]}`))
	req5xx2.Header.Set("Idempotency-Key", "flaky-key-500-01")
	rr5xx2 := httptest.NewRecorder()
	flakyHandler(rr5xx2, req5xx2)
	if rr5xx2.Code != http.StatusOK || attempt != 2 {
		t.Fatalf("expected retry after 5xx to succeed (200, attempt=2), got code=%d attempt=%d", rr5xx2.Code, attempt)
	}
	if rr5xx2.Header().Get("X-Idempotency-Replayed") != "" {
		t.Fatalf("did not expect replay header on fresh retry after 5xx cleanup")
	}
}
