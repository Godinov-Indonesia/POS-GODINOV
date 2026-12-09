package handler

import (
	"cmp"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"gorm.io/gorm"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type PosPaymentHandler struct {
	svc service.PosPaymentService
}

func NewPosPaymentHandler(svc service.PosPaymentService) *PosPaymentHandler {
	return &PosPaymentHandler{svc: svc}
}

func extractPOSDeviceIdentity(r *http.Request) (businessID, outletID string, ok bool) {
	payload, exists := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !exists || payload == nil {
		return "", "", false
	}
	businessID = cmp.Or(strings.TrimSpace(payload.BusinessID), strings.TrimSpace(payload.Email))
	outletID = strings.TrimSpace(payload.ID)
	if businessID == "" || outletID == "" {
		return "", "", false
	}
	return businessID, outletID, true
}

func writePosPaymentError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		response.Error(w, http.StatusNotFound, "Intent pembayaran QRIS tidak ditemukan", map[string]string{"code": "QRIS_INTENT_NOT_FOUND"})
	case errors.Is(err, domain.ErrPaymentGatewayNotConfigured):
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"code": "PAYMENT_GATEWAY_NOT_CONFIGURED"})
	case errors.Is(err, domain.ErrMerchantSubAccountMissing):
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"code": "MERCHANT_SUB_ACCOUNT_MISSING"})
	case errors.Is(err, domain.ErrMerchantPaymentDisabled):
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"code": "MERCHANT_PAYMENT_DISABLED"})
	default:
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	}
}

func (h *PosPaymentHandler) CreateQRISIntent(w http.ResponseWriter, r *http.Request) {
	businessID, outletID, ok := extractPOSDeviceIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token perangkat POS tidak valid", nil)
		return
	}
	var req domain.CreatePosQRISRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format payload tidak valid", nil)
		return
	}
	dto, err := h.svc.CreateQRISIntent(r.Context(), businessID, outletID, &req)
	if err != nil {
		writePosPaymentError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "QRIS dinamis berhasil dibuat", dto)
}

func (h *PosPaymentHandler) GetQRISIntentStatus(w http.ResponseWriter, r *http.Request) {
	businessID, outletID, ok := extractPOSDeviceIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token perangkat POS tidak valid", nil)
		return
	}
	intentID := strings.TrimSpace(r.PathValue("intent_id"))
	if intentID == "" {
		response.Error(w, http.StatusBadRequest, "ID intent QRIS diperlukan", nil)
		return
	}
	dto, err := h.svc.GetQRISIntentStatus(r.Context(), businessID, outletID, intentID)
	if err != nil {
		writePosPaymentError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status pembayaran QRIS berhasil diambil", dto)
}

func (h *PosPaymentHandler) CancelQRISIntent(w http.ResponseWriter, r *http.Request) {
	businessID, outletID, ok := extractPOSDeviceIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token perangkat POS tidak valid", nil)
		return
	}
	intentID := strings.TrimSpace(r.PathValue("intent_id"))
	if intentID == "" {
		response.Error(w, http.StatusBadRequest, "ID intent QRIS diperlukan", nil)
		return
	}
	dto, err := h.svc.CancelQRISIntent(r.Context(), businessID, outletID, intentID)
	if err != nil {
		writePosPaymentError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pembayaran QRIS berhasil dibatalkan", dto)
}
