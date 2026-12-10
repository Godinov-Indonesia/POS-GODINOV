package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type SupplierHandler struct {
	svc domain.SupplierService
}

func NewSupplierHandler(svc domain.SupplierService) *SupplierHandler {
	return &SupplierHandler{svc: svc}
}

// RegisterSupplierRoutes mendaftarkan route portal supplier dan moderasi supplier Landlord pada mux.
func RegisterSupplierRoutes(mux *http.ServeMux, h *SupplierHandler, tokenMaker token.TokenMaker) {
	if h == nil {
		return
	}
	supplierAuth := middleware.SupplierAuthMiddleware(tokenMaker)
	landlordAuth := middleware.LandlordAuthMiddleware(tokenMaker)

	// Supplier Auth & Profile
	mux.HandleFunc("POST /v1/supplier/auth/register", middleware.RateLimitRegistration(h.Register))
	mux.HandleFunc("POST /v1/supplier/auth/login", middleware.RateLimitRegistration(h.Login))
	mux.HandleFunc("POST /v1/supplier/auth/refresh", h.RefreshToken)
	mux.HandleFunc("GET /v1/supplier/profile", supplierAuth(h.GetProfile))
	mux.HandleFunc("PUT /v1/supplier/profile", supplierAuth(h.UpdateProfile))

	// Landlord Supplier Moderation & Credit Grant
	mux.HandleFunc("GET /v1/landlord/suppliers", landlordAuth(h.LandlordListSuppliers))
	mux.HandleFunc("GET /v1/landlord/suppliers/{id}", landlordAuth(h.LandlordGetSupplierDetail))
	mux.HandleFunc("POST /v1/landlord/suppliers/{id}/verify", landlordAuth(h.LandlordVerifySupplier))
	mux.HandleFunc("POST /v1/landlord/suppliers/{id}/reject", landlordAuth(h.LandlordRejectSupplier))
	mux.HandleFunc("POST /v1/landlord/suppliers/{id}/suspend", landlordAuth(h.LandlordSuspendSupplier))
	mux.HandleFunc("POST /v1/landlord/suppliers/{id}/credits/grant", landlordAuth(h.LandlordGrantCredits))
}

func writeSupplierError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrInvalidSupplierInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierEmailExists):
		response.Error(w, http.StatusConflict, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierInvalidCredentials):
		response.Error(w, http.StatusUnauthorized, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierSuspended):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrInsufficientSupplierCredits):
		response.Error(w, http.StatusUnprocessableEntity, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Terjadi kesalahan pada server", nil)
	}
}

func (h *SupplierHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req domain.SupplierRegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	res, err := h.svc.Register(r.Context(), &req)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Registrasi supplier berhasil, menunggu verifikasi Landlord", res)
}

func (h *SupplierHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req domain.SupplierLoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	res, err := h.svc.Login(r.Context(), &req)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Login supplier berhasil", res)
}

func (h *SupplierHandler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	var req domain.SupplierRefreshRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	res, err := h.svc.RefreshToken(r.Context(), &req)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Token berhasil diperbarui", res)
}

func (h *SupplierHandler) GetProfile(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	sup, err := h.svc.GetProfile(r.Context(), payload.ID)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Profil supplier berhasil diambil", sup)
}

func (h *SupplierHandler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.UpdateSupplierProfileRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	sup, err := h.svc.UpdateProfile(r.Context(), payload.ID, &req)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Profil dan pengaturan Static VA supplier berhasil diperbarui", sup)
}

func (h *SupplierHandler) LandlordListSuppliers(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}

	items, total, err := h.svc.ListForLandlord(r.Context(), domain.LandlordSupplierFilter{
		Status: q.Get("status"),
		Search: q.Get("search"),
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar supplier berhasil diambil", items, map[string]any{
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *SupplierHandler) LandlordGetSupplierDetail(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	detail, err := h.svc.GetDetailForLandlord(r.Context(), id)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Detail supplier berhasil diambil", detail)
}

func (h *SupplierHandler) LandlordVerifySupplier(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	sup, err := h.svc.VerifySupplier(r.Context(), r.PathValue("id"), landlordID)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Supplier berhasil diverifikasi", sup)
}

func (h *SupplierHandler) LandlordRejectSupplier(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	var req domain.LandlordSupplierReasonRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	sup, err := h.svc.RejectSupplier(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Registrasi supplier ditolak", sup)
}

func (h *SupplierHandler) LandlordSuspendSupplier(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	var req domain.LandlordSupplierReasonRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	sup, err := h.svc.SuspendSupplier(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Akun supplier ditangguhkan", sup)
}

func (h *SupplierHandler) LandlordGrantCredits(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	var req domain.LandlordGrantCreditsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	ledger, newBalance, err := h.svc.GrantCredits(r.Context(), r.PathValue("id"), landlordID, &req)
	if err != nil {
		writeSupplierError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Saldo Ad Credits supplier berhasil diperbarui", map[string]any{
		"transaction": ledger,
		"new_balance": newBalance,
	})
}
