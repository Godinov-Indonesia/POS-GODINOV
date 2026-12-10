package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type SupplierAdHandler struct {
	svc domain.SupplierAdService
}

func NewSupplierAdHandler(svc domain.SupplierAdService) *SupplierAdHandler {
	return &SupplierAdHandler{svc: svc}
}

func RegisterSupplierAdRoutes(
	mux *http.ServeMux,
	h *SupplierAdHandler,
	tokenMaker token.TokenMaker,
	tenantManager *database.BusinessDBManager,
	policyEngines ...domain.PolicyEngine,
) {
	if h == nil {
		return
	}
	supplierAuth := middleware.SupplierAuthMiddleware(tokenMaker)
	landlordAuth := middleware.LandlordAuthMiddleware(tokenMaker)
	ownerAuth := middleware.AuthMiddleware(tokenMaker, policyEngines...)
	tenantMw := middleware.BusinessMiddleware(tenantManager, policyEngines...)
	ownerChain := func(fn http.HandlerFunc) http.HandlerFunc {
		return ownerAuth(tenantMw(fn))
	}

	// Supplier Ads & Ad Credits
	mux.HandleFunc("GET /v1/supplier/ads", supplierAuth(h.SupplierListAds))
	mux.HandleFunc("POST /v1/supplier/ads", supplierAuth(h.SupplierCreateAd))
	mux.HandleFunc("PUT /v1/supplier/ads/{id}", supplierAuth(h.SupplierUpdateAd))
	mux.HandleFunc("POST /v1/supplier/ads/{id}/pause", supplierAuth(h.SupplierTogglePause))
	mux.HandleFunc("GET /v1/supplier/credits", supplierAuth(h.SupplierGetCredits))
	mux.HandleFunc("POST /v1/supplier/credits/topup-mock", supplierAuth(h.SupplierMockTopup))

	// Owner PO Hero Carousel (ALL tiers) + Atomic Credit Billing Events
	mux.HandleFunc("GET /v1/business/po/promos", ownerChain(h.OwnerListPOHeroPromos))
	mux.HandleFunc("POST /v1/business/supplier-ads/{adId}/impression", ownerChain(h.OwnerRecordImpression))
	mux.HandleFunc("POST /v1/business/supplier-ads/{adId}/click", ownerChain(h.OwnerRecordClick))

	// Landlord Ad Approval Queue
	mux.HandleFunc("GET /v1/landlord/supplier-ads", landlordAuth(h.LandlordListAds))
	mux.HandleFunc("POST /v1/landlord/supplier-ads/{id}/approve", landlordAuth(h.LandlordApproveAd))
	mux.HandleFunc("POST /v1/landlord/supplier-ads/{id}/reject", landlordAuth(h.LandlordRejectAd))
	mux.HandleFunc("POST /v1/landlord/supplier-ads/{id}/takedown", landlordAuth(h.LandlordTakedownAd))
}

func writeSupplierAdError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrInvalidSupplierInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierAdForbidden), errors.Is(err, domain.ErrSupplierProductForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierAdNotFound), errors.Is(err, domain.ErrSupplierProductNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierAdProductNotApproved):
		response.Error(w, http.StatusUnprocessableEntity, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Terjadi kesalahan pada server", nil)
	}
}

func (h *SupplierAdHandler) SupplierListAds(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	items, total, err := h.svc.ListBySupplier(r.Context(), payload.ID, domain.SupplierAdFilter{
		Status:    q.Get("status"),
		Placement: q.Get("placement"),
		Page:      page,
		Limit:     limit,
	})
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar iklan supplier berhasil diambil", items, map[string]any{
		"total": total,
	})
}

func (h *SupplierAdHandler) SupplierCreateAd(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.CreateSupplierAdRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	ad, err := h.svc.CreateAd(r.Context(), payload.ID, &req)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Iklan berhasil diajukan dan menunggu approval Landlord", ad)
}

func (h *SupplierAdHandler) SupplierUpdateAd(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.UpdateSupplierAdRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	ad, err := h.svc.UpdateAd(r.Context(), payload.ID, r.PathValue("id"), &req)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Iklan berhasil diperbarui", ad)
}

func (h *SupplierAdHandler) SupplierTogglePause(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req struct {
		IsActive bool `json:"is_active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	ad, err := h.svc.TogglePauseAd(r.Context(), payload.ID, r.PathValue("id"), req.IsActive)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status aktif iklan diperbarui", ad)
}

func (h *SupplierAdHandler) SupplierGetCredits(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	summary, err := h.svc.GetCreditsSummary(r.Context(), payload.ID)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Ringkasan Ad Credits berhasil diambil", summary)
}

func (h *SupplierAdHandler) SupplierMockTopup(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.MockTopupCreditsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	tx, bal, err := h.svc.MockTopupCredits(r.Context(), payload.ID, &req)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Mock top-up Ad Credits berhasil", map[string]any{
		"transaction": tx,
		"new_balance": bal,
	})
}

func (h *SupplierAdHandler) OwnerListPOHeroPromos(w http.ResponseWriter, r *http.Request) {
	items, err := h.svc.ListActivePOHeroAds(r.Context())
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Promo hero Purchase Order berhasil diambil", items)
}

func (h *SupplierAdHandler) OwnerRecordImpression(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	res, err := h.svc.RecordAdEvent(r.Context(), r.PathValue("adId"), bizID, domain.AdEventImpression)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Impression dicatat", res)
}

func (h *SupplierAdHandler) OwnerRecordClick(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	res, err := h.svc.RecordAdEvent(r.Context(), r.PathValue("adId"), bizID, domain.AdEventClick)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Click dicatat", res)
}

func (h *SupplierAdHandler) LandlordListAds(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	items, total, err := h.svc.ListForLandlord(r.Context(), domain.SupplierAdFilter{
		SupplierID: q.Get("supplier_id"),
		Status:     q.Get("status"),
		Placement:  q.Get("placement"),
		Page:       page,
		Limit:      limit,
	})
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar iklan supplier berhasil diambil", items, map[string]any{
		"total": total,
	})
}

func (h *SupplierAdHandler) LandlordApproveAd(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	ad, err := h.svc.ApproveAd(r.Context(), r.PathValue("id"), landlordID)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Iklan supplier disetujui", ad)
}

func (h *SupplierAdHandler) LandlordRejectAd(w http.ResponseWriter, r *http.Request) {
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
	ad, err := h.svc.RejectAd(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Iklan supplier ditolak", ad)
}

func (h *SupplierAdHandler) LandlordTakedownAd(w http.ResponseWriter, r *http.Request) {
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
	ad, err := h.svc.TakedownAd(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierAdError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Iklan supplier diturunkan (takedown)", ad)
}
