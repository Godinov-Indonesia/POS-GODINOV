package handler

import (
	"encoding/json"
	"errors"
	"net/http"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type ReceiptSettingsHandler struct {
	svc domain.ReceiptSettingsService
}

func NewReceiptSettingsHandler(svc domain.ReceiptSettingsService) *ReceiptSettingsHandler {
	return &ReceiptSettingsHandler{svc: svc}
}

func (h *ReceiptSettingsHandler) Get(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok || payload == nil || payload.ID == "" {
		response.Error(w, http.StatusUnauthorized, "Tidak ada akses", nil)
		return
	}

	outletID := r.PathValue("outlet_id")
	if outletID == "" {
		response.Error(w, http.StatusBadRequest, "ID outlet wajib diisi", nil)
		return
	}

	res, err := h.svc.Get(r.Context(), payload.ID, outletID)
	if err != nil {
		handleReceiptSettingsError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pengaturan struk outlet berhasil diambil", res)
}

func (h *ReceiptSettingsHandler) Update(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok || payload == nil || payload.ID == "" {
		response.Error(w, http.StatusUnauthorized, "Tidak ada akses", nil)
		return
	}

	outletID := r.PathValue("outlet_id")
	if outletID == "" {
		response.Error(w, http.StatusBadRequest, "ID outlet wajib diisi", nil)
		return
	}

	var req domain.UpdateOutletReceiptSettingsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", nil)
		return
	}

	res, err := h.svc.Update(r.Context(), payload.ID, outletID, &req)
	if err != nil {
		handleReceiptSettingsError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pengaturan struk outlet berhasil diperbarui", res)
}

func handleReceiptSettingsError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrOutletNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, service.ErrOutletForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, service.ErrReceiptFeatureLocked):
		response.Error(w, http.StatusForbidden, err.Error(), map[string]string{"code": "PLAN_LIMIT_EXCEEDED"})
	case errors.Is(err, service.ErrReceiptInvalidInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Gagal memproses pengaturan struk", map[string]string{"server": err.Error()})
	}
}
