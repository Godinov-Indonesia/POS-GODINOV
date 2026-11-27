package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

// PromoHandler melayani CRUD promo dan paket bundling untuk admin bisnis.
type PromoHandler struct {
	promoSvc domain.PromoService
	pkgSvc   domain.PromoPackageService
}

// NewPromoHandler membuat instance PromoHandler.
func NewPromoHandler(promoSvc domain.PromoService, pkgSvc domain.PromoPackageService) *PromoHandler {
	return &PromoHandler{
		promoSvc: promoSvc,
		pkgSvc:   pkgSvc,
	}
}

/* ── Promo Endpoints ─────────────────────────────────────────────────────── */

func (h *PromoHandler) CreatePromo(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	var req domain.CreatePromoRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	promo, err := h.promoSvc.CreatePromo(r.Context(), payload.ID, &req)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Promo berhasil dibuat", promo)
}

func (h *PromoHandler) ListPromos(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	limit, offset := parsePagination(r)
	q := r.URL.Query()
	filter := domain.PromoFilter{
		BusinessID: payload.ID,
		OutletID:   q.Get("outlet_id"),
		Status:     q.Get("status"),
		Type:       q.Get("type"),
		Search:     q.Get("search"),
		Limit:      limit,
		Offset:     offset,
	}
	promos, total, err := h.promoSvc.ListPromos(r.Context(), filter)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Berhasil memuat daftar promo", promos, map[string]any{
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

func (h *PromoHandler) GetPromo(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	promo, err := h.promoSvc.GetPromo(r.Context(), payload.ID, id)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Berhasil memuat detail promo", promo)
}

func (h *PromoHandler) UpdatePromo(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var req domain.UpdatePromoRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	promo, err := h.promoSvc.UpdatePromo(r.Context(), payload.ID, id, &req)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Promo berhasil diperbarui", promo)
}

func (h *PromoHandler) DeletePromo(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if err := h.promoSvc.DeletePromo(r.Context(), payload.ID, id); err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Promo berhasil dihapus", nil)
}

func (h *PromoHandler) UpdatePromoStatus(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	promo, err := h.promoSvc.UpdatePromoStatus(r.Context(), payload.ID, id, req.Status)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status promo berhasil diperbarui", promo)
}

func (h *PromoHandler) ListPromoRevisions(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	revs, err := h.promoSvc.ListPromoRevisions(r.Context(), payload.ID, id)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Berhasil memuat riwayat revisi promo", revs)
}

/* ── Promo Package Endpoints ─────────────────────────────────────────────── */

func (h *PromoHandler) CreatePackage(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	var req domain.CreatePackageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	pkg, err := h.pkgSvc.CreatePackage(r.Context(), payload.ID, &req)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Paket promo berhasil dibuat", pkg)
}

func (h *PromoHandler) ListPackages(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	limit, offset := parsePagination(r)
	q := r.URL.Query()
	filter := domain.PackageFilter{
		BusinessID: payload.ID,
		OutletID:   q.Get("outlet_id"),
		Status:     q.Get("status"),
		Search:     q.Get("search"),
		Limit:      limit,
		Offset:     offset,
	}
	pkgs, total, err := h.pkgSvc.ListPackages(r.Context(), filter)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Berhasil memuat daftar paket promo", pkgs, map[string]any{
		"total":  total,
		"limit":  limit,
		"offset": offset,
	})
}

func (h *PromoHandler) GetPackage(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	pkg, err := h.pkgSvc.GetPackage(r.Context(), payload.ID, id)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Berhasil memuat detail paket promo", pkg)
}

func (h *PromoHandler) UpdatePackage(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var req domain.UpdatePackageRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	pkg, err := h.pkgSvc.UpdatePackage(r.Context(), payload.ID, id, &req)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Paket promo berhasil diperbarui", pkg)
}

func (h *PromoHandler) DeletePackage(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if err := h.pkgSvc.DeletePackage(r.Context(), payload.ID, id); err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Paket promo berhasil dihapus", nil)
}

func (h *PromoHandler) UpdatePackageStatus(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}
	pkg, err := h.pkgSvc.UpdatePackageStatus(r.Context(), payload.ID, id, req.Status)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status paket promo berhasil diperbarui", pkg)
}

func (h *PromoHandler) ListPackageRevisions(w http.ResponseWriter, r *http.Request) {
	payload, ok := extractAuthPayload(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	revs, err := h.pkgSvc.ListPackageRevisions(r.Context(), payload.ID, id)
	if err != nil {
		handlePromoServiceError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Berhasil memuat riwayat revisi paket promo", revs)
}

/* ── Shared Helpers ──────────────────────────────────────────────────────── */

func extractAuthPayload(w http.ResponseWriter, r *http.Request) (*token.Payload, bool) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok || payload == nil || payload.ID == "" {
		response.Error(w, http.StatusUnauthorized, "Tidak ada akses", nil)
		return nil, false
	}
	return payload, true
}

func parsePagination(r *http.Request) (int, int) {
	q := r.URL.Query()
	limit := 20
	if raw := q.Get("limit"); raw != "" {
		if v, err := strconv.Atoi(raw); err == nil && v > 0 && v <= 100 {
			limit = v
		}
	}
	offset := 0
	if raw := q.Get("offset"); raw != "" {
		if v, err := strconv.Atoi(raw); err == nil && v >= 0 {
			offset = v
		}
	}
	return limit, offset
}

func handlePromoServiceError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrPromoFeatureDisabled):
		response.Error(w, http.StatusForbidden, err.Error(), map[string]string{"code": "PLAN_LIMIT_EXCEEDED"})
	case errors.Is(err, service.ErrPromoForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, service.ErrPromoNotFound), errors.Is(err, service.ErrPackageNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, service.ErrPromoCodeDuplicate):
		response.Error(w, http.StatusConflict, err.Error(), nil)
	case errors.Is(err, service.ErrPromoInvalidInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Terjadi kesalahan pada server", map[string]string{"server": err.Error()})
	}
}
