package middleware

import (
	"context"
	"net/http"
	"strings"

	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

const (
	SupplierPayloadKey contextKey = "supplier_payload"
)

// SupplierAuthMiddleware memvalidasi token PASETO bertipe "supplier" untuk portal posgodinov-supplier.
func SupplierAuthMiddleware(tokenMaker token.TokenMaker) func(http.HandlerFunc) http.HandlerFunc {
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				response.Error(w, http.StatusUnauthorized, "Akses ditolak: Authorization header diperlukan", nil)
				return
			}

			fields := strings.Fields(authHeader)
			if len(fields) < 2 || strings.ToLower(fields[0]) != "bearer" {
				response.Error(w, http.StatusUnauthorized, "Akses ditolak: Format Authorization harus 'Bearer <token>'", nil)
				return
			}

			payload, err := tokenMaker.VerifyToken(fields[1])
			if err != nil {
				response.Error(w, http.StatusUnauthorized, "Akses ditolak: Token tidak valid atau sudah kedaluwarsa", nil)
				return
			}

			if payload.Type != "supplier" {
				response.Error(w, http.StatusForbidden, "Akses ditolak: Token bukan milik akun supplier", nil)
				return
			}

			ctx := context.WithValue(r.Context(), SupplierPayloadKey, payload)
			next.ServeHTTP(w, r.WithContext(ctx))
		}
	}
}
