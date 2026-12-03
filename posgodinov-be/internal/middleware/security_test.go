package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSetupCORSAllowsLocalFrontendOrigins(t *testing.T) {
	t.Parallel()

	handler := SetupCORS("local", "").Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))

	for _, origin := range []string{
		"http://localhost:3000",
		"http://localhost:3001",
		"http://127.0.0.1:3001",
		"http://localhost:3002",
	} {
		t.Run(origin, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodOptions, "/v1/auth/business/login", nil)
			req.Header.Set("Origin", origin)
			req.Header.Set("Access-Control-Request-Method", http.MethodPost)
			req.Header.Set("Access-Control-Request-Headers", "content-type")

			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if got := rec.Header().Get("Access-Control-Allow-Origin"); got != origin {
				t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, origin)
			}
		})
	}
}

func TestSetupCORSUsesConfiguredOriginsLocally(t *testing.T) {
	t.Parallel()

	handler := SetupCORS("local", "http://localhost:4010").Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))

	req := httptest.NewRequest(http.MethodOptions, "/v1/auth/business/login", nil)
	req.Header.Set("Origin", "http://localhost:4010")
	req.Header.Set("Access-Control-Request-Method", http.MethodPost)

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:4010" {
		t.Fatalf("Access-Control-Allow-Origin = %q, want configured origin", got)
	}
}

func TestSetupCORSProductionOnlyAllowsConfiguredOrigins(t *testing.T) {
	t.Parallel()

	handler := SetupCORS("production", "https://app.example.com").Handler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))

	allowed := httptest.NewRequest(http.MethodOptions, "/v1/auth/business/login", nil)
	allowed.Header.Set("Origin", "https://app.example.com")
	allowed.Header.Set("Access-Control-Request-Method", http.MethodPost)

	allowedRec := httptest.NewRecorder()
	handler.ServeHTTP(allowedRec, allowed)
	if got := allowedRec.Header().Get("Access-Control-Allow-Origin"); got != "https://app.example.com" {
		t.Fatalf("allowed origin header = %q", got)
	}

	blocked := httptest.NewRequest(http.MethodOptions, "/v1/auth/business/login", nil)
	blocked.Header.Set("Origin", "http://localhost:3001")
	blocked.Header.Set("Access-Control-Request-Method", http.MethodPost)

	blockedRec := httptest.NewRecorder()
	handler.ServeHTTP(blockedRec, blocked)
	if got := blockedRec.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("blocked origin unexpectedly allowed: %q", got)
	}
}
