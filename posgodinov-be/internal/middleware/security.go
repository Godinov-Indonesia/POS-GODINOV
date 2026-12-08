package middleware

import (
	"net/http"
	"strings"

	"github.com/rs/cors"
)

// SecurityHeaders adds basic security headers to every response
func SecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Proteksi dari clickjacking
		w.Header().Set("X-Frame-Options", "DENY")
		// Mencegah browser menebak MIME type (sniffing)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		// Proteksi XSS pada beberapa browser lama
		w.Header().Set("X-XSS-Protection", "1; mode=block")
		// Strict Transport Security (HSTS)
		w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		// Content Security Policy
		w.Header().Set("Content-Security-Policy", "default-src 'self'")

		next.ServeHTTP(w, r)
	})
}

// SetupCORS returns a standard CORS handler wrapper
func SetupCORS(appEnv string, allowedOrigins string, menuRootDomain ...string) *cors.Cors {
	origins := []string{
		"http://localhost:3000",
		"http://127.0.0.1:3000",
		"http://localhost:3001",
		"http://127.0.0.1:3001",
		"http://localhost:3002",
		"http://127.0.0.1:3002",
	}
	if appEnv == "production" {
		// Di mode production, hanya izinkan domain yang secara eksplisit didaftarkan
		origins = strings.Split(allowedOrigins, ",")
	} else if strings.TrimSpace(allowedOrigins) != "" {
		// Di mode lokal, tetap hormati origin tambahan dari ALLOWED_ORIGINS
		// (mis. port dev lain), tanpa mengorbankan default 3000/3001/3002.
		origins = append(origins, strings.Split(allowedOrigins, ",")...)
	}
	rootDomain := "domainpossaya.id"
	if len(menuRootDomain) > 0 && strings.TrimSpace(menuRootDomain[0]) != "" {
		rootDomain = strings.ToLower(strings.TrimSpace(menuRootDomain[0]))
	}
	allowedSet := make(map[string]bool, len(origins))
	for _, o := range origins {
		if trimmed := strings.TrimSpace(o); trimmed != "" {
			allowedSet[strings.ToLower(trimmed)] = true
		}
	}

	return cors.New(cors.Options{
		AllowOriginFunc: func(origin string) bool {
			low := strings.ToLower(strings.TrimSpace(origin))
			if allowedSet[low] {
				return true
			}
			// Izinkan subdomain custom customer menu: https://{slug}.domainpossaya.id
			if strings.HasSuffix(low, "."+rootDomain) && (strings.HasPrefix(low, "https://") || (appEnv != "production" && strings.HasPrefix(low, "http://"))) {
				return true
			}
			// Dev: izinkan *.localhost:3002
			if appEnv != "production" && strings.HasPrefix(low, "http://") && strings.HasSuffix(low, ".localhost:3002") {
				return true
			}
			return false
		},
		AllowedMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodPatch,
			http.MethodDelete,
			http.MethodOptions,
		},
		AllowedHeaders: []string{
			"Accept",
			"Authorization",
			"Content-Type",
			"X-CSRF-Token",
			"X-Business-ID",
			"X-Staff-Id",
			"X-POS-Contract-Version",
			"Idempotency-Key",
		},
		ExposedHeaders:   []string{"Link", "Content-Disposition", "X-Idempotency-Replayed"},
		AllowCredentials: true,
		MaxAge:           300, // Preflight request cache for 5 minutes
	})
}
