package handler

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/logger"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type BusinessHandler struct {
	svc domain.BusinessService
}

func NewBusinessHandler(svc domain.BusinessService) *BusinessHandler {
	return &BusinessHandler{svc: svc}
}

// generateOAuthState membuat random hex string 16 byte sebagai CSRF state param.
func generateOAuthState() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (h *BusinessHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req domain.RegisterBusinessRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Error("gagal membaca request body", "error", err)
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	res, err := h.svc.Register(r.Context(), &req)
	if err != nil {
		logger.Error("gagal mendaftarkan bisnis", "error", err)
		
		errs := make(map[string]string)
		if strings.Contains(err.Error(), "password") {
			errs["password"] = err.Error()
		} else {
			errs["server"] = err.Error()
		}

		response.Error(w, http.StatusBadRequest, "Gagal mendaftarkan bisnis", errs)
		return
	}

	logger.Info("bisnis berhasil didaftarkan", "id", res.Business.ID)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(res)
}

func (h *BusinessHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req domain.LoginBusinessRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Error("gagal membaca request body", "error", err)
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	res, err := h.svc.Login(r.Context(), &req)
	if err != nil {
		logger.Error("gagal login bisnis", "error", err)
		if strings.Contains(err.Error(), "SUSPENDED") {
			response.Error(w, http.StatusForbidden, err.Error(), map[string]string{"credentials": err.Error()})
			return
		}
		response.Error(w, http.StatusUnauthorized, "Gagal login", map[string]string{"credentials": err.Error()})
		return
	}

	logger.Info("bisnis berhasil login", "id", res.Business.ID)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(res)
}

func (h *BusinessHandler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	var req domain.RefreshTokenRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Error("gagal membaca request body", "error", err)
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	res, err := h.svc.RefreshToken(r.Context(), &req)
	if err != nil {
		logger.Error("gagal melakukan refresh token", "error", err)
		errs := make(map[string]string)
		errs["token"] = err.Error()
		if strings.Contains(err.Error(), "SUSPENDED") {
			response.Error(w, http.StatusForbidden, err.Error(), errs)
			return
		}
		response.Error(w, http.StatusUnauthorized, "Gagal memperbarui token", errs)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(res)
}

func isAllowedOAuthRedirectURI(uri string) bool {
	if uri == "" {
		return false
	}
	parsed, err := url.Parse(uri)
	if err != nil || !parsed.IsAbs() {
		return false
	}
	origin := parsed.Scheme + "://" + parsed.Host
	frontendURL := strings.TrimRight(os.Getenv("FRONTEND_URL"), "/")
	if frontendURL != "" && strings.EqualFold(origin, frontendURL) {
		return true
	}
	for _, allowed := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		if a := strings.TrimRight(strings.TrimSpace(allowed), "/"); a != "" && strings.EqualFold(origin, a) {
			return true
		}
	}
	return strings.HasPrefix(origin, "http://localhost:") || strings.HasPrefix(origin, "http://127.0.0.1:")
}

func (h *BusinessHandler) GoogleOAuthRedirect(w http.ResponseWriter, r *http.Request) {
	state, err := generateOAuthState()
	if err != nil {
		response.Error(w, http.StatusInternalServerError, "Gagal memulai OAuth", nil)
		return
	}

	redirectURI := strings.TrimSpace(r.URL.Query().Get("redirect_uri"))
	if redirectURI != "" && !isAllowedOAuthRedirectURI(redirectURI) {
		response.Error(w, http.StatusBadRequest, "redirect_uri tidak diizinkan", nil)
		return
	}

	authURL := h.svc.GoogleOAuthURLWithRedirect(r.Context(), state, redirectURI)
	if r.URL.Query().Get("format") == "json" {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]string{
			"url":   authURL,
			"state": state,
		})
		return
	}

	// State disimpan di HttpOnly cookie — validasi di callback untuk mencegah CSRF.
	http.SetCookie(w, &http.Cookie{
		Name:     "oauth_state",
		Value:    state,
		MaxAge:   300,
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
		Path:     "/",
	})

	http.Redirect(w, r, authURL, http.StatusFound)
}

func (h *BusinessHandler) GoogleOAuthExchange(w http.ResponseWriter, r *http.Request) {
	var req domain.GoogleOAuthExchangeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Code) == "" {
		response.Error(w, http.StatusBadRequest, "Kode OAuth Google wajib diisi", nil)
		return
	}
	if req.RedirectURI != "" && !isAllowedOAuthRedirectURI(req.RedirectURI) {
		response.Error(w, http.StatusBadRequest, "redirect_uri tidak diizinkan", nil)
		return
	}

	res, err := h.svc.GoogleOAuthExchange(r.Context(), req.Code, req.RedirectURI)
	if err != nil {
		logger.Error("gagal exchange Google OAuth", "error", err)
		status := http.StatusBadRequest
		if strings.Contains(err.Error(), "SUSPENDED") {
			status = http.StatusForbidden
		}
		response.Error(w, status, err.Error(), map[string]string{"server": err.Error()})
		return
	}

	logger.Info("bisnis berhasil login via Google (FE exchange)", "id", res.Business.ID)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(res)
}

func (h *BusinessHandler) GoogleOAuthCallback(w http.ResponseWriter, r *http.Request) {
	stateCookie, err := r.Cookie("oauth_state")
	if err != nil {
		response.Error(w, http.StatusBadRequest, "State OAuth tidak ditemukan", nil)
		return
	}

	// Hapus state cookie setelah dibaca — single-use.
	http.SetCookie(w, &http.Cookie{
		Name:     "oauth_state",
		Value:    "",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   true,
		SameSite: http.SameSiteLaxMode,
		Path:     "/",
	})

	if r.URL.Query().Get("state") != stateCookie.Value {
		response.Error(w, http.StatusBadRequest, "State OAuth tidak valid", nil)
		return
	}

	code := r.URL.Query().Get("code")
	if code == "" {
		response.Error(w, http.StatusBadRequest, "Kode OAuth tidak ditemukan", nil)
		return
	}

	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:3000"
	}

	res, err := h.svc.GoogleOAuthCallback(r.Context(), code, stateCookie.Value)
	if err != nil {
		logger.Error("gagal callback Google OAuth", "error", err)
		if strings.Contains(err.Error(), "SUSPENDED") {
			http.Redirect(w, r, fmt.Sprintf("%s/login?reason=suspended", frontendURL), http.StatusFound)
			return
		}
		response.Error(w, http.StatusInternalServerError, "Gagal login dengan Google", map[string]string{"server": err.Error()})
		return
	}

	logger.Info("bisnis berhasil login via Google", "id", res.Business.ID)

	// Encode business sebagai JSON lalu URL-encode untuk query param.
	bizJSON, _ := json.Marshal(res.Business)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	redirectTarget := fmt.Sprintf(
		"%s/oauth/callback#access_token=%s&refresh_token=%s&business=%s",
		frontendURL,
		res.AccessToken,
		res.RefreshToken,
		url.QueryEscape(string(bizJSON)),
	)
	http.Redirect(w, r, redirectTarget, http.StatusFound)
}

func (h *BusinessHandler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req domain.ForgotPasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	// Selalu jawab 200 agar tidak bisa enumerate email.
	_ = h.svc.ForgotPassword(r.Context(), &req)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{
		"message": "Jika email terdaftar, instruksi reset password telah dikirim.",
	})
}

func (h *BusinessHandler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req domain.ResetPasswordRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	if err := h.svc.ResetPassword(r.Context(), &req); err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"error": err.Error()})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{
		"message": "Password berhasil diperbarui. Silakan login kembali.",
	})
}

func (h *BusinessHandler) GetMe(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}

	business, err := h.svc.GetMe(r.Context(), payload.ID)
	if err != nil {
		response.Error(w, http.StatusNotFound, "Bisnis tidak ditemukan", nil)
		return
	}

	response.Success(w, http.StatusOK, "Profil bisnis berhasil diambil", business)
}

func (h *BusinessHandler) GetBootstrap(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}

	bootstrap, err := h.svc.GetBootstrap(r.Context(), payload.ID)
	if err != nil {
		if strings.Contains(err.Error(), "SUSPENDED") {
			response.Error(w, http.StatusForbidden, err.Error(), nil)
			return
		}
		if strings.Contains(strings.ToLower(err.Error()), "not found") {
			response.Error(w, http.StatusNotFound, "Bisnis tidak ditemukan", nil)
			return
		}
		logger.Error("gagal memuat bootstrap bisnis", "business_id", payload.ID, "error", err)
		response.Error(w, http.StatusInternalServerError, "Gagal memuat data sesi bisnis", nil)
		return
	}

	response.Success(w, http.StatusOK, "Data sesi bisnis berhasil diambil", bootstrap)
}

func (h *BusinessHandler) CompleteTour(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}

	business, err := h.svc.CompleteTour(r.Context(), payload.ID)
	if err != nil {
		response.Error(w, http.StatusNotFound, "Bisnis tidak ditemukan", nil)
		return
	}

	response.Success(w, http.StatusOK, "Tour onboarding ditandai selesai", business)
}

func (h *BusinessHandler) UpdateMenuSubdomain(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}

	var req domain.UpdateMenuSubdomainRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}

	business, err := h.svc.UpdateMenuSubdomain(r.Context(), payload.ID, req.Subdomain)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}

	response.Success(w, http.StatusOK, "Subdomain menu berhasil diperbarui", business)
}
