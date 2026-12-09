package handler

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type PaymentGatewayHandler struct {
	pgSvc       service.PaymentGatewayService
	landlordSvc service.LandlordService
}

func NewPaymentGatewayHandler(pgSvc service.PaymentGatewayService, landlordSvc service.LandlordService) *PaymentGatewayHandler {
	return &PaymentGatewayHandler{
		pgSvc:       pgSvc,
		landlordSvc: landlordSvc,
	}
}

func writePaymentGatewayError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrPaymentGatewayNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), map[string]string{"code": "PAYMENT_GATEWAY_NOT_FOUND"})
	case errors.Is(err, domain.ErrPaymentGatewayActiveDelete):
		response.Error(w, http.StatusConflict, err.Error(), map[string]string{"code": "PAYMENT_GATEWAY_ACTIVE"})
	case errors.Is(err, domain.ErrPaymentGatewayTestRequired):
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"code": "PAYMENT_GATEWAY_TEST_REQUIRED"})
	case errors.Is(err, domain.ErrPaymentGatewayInvalidInput):
		response.Error(w, http.StatusBadRequest, err.Error(), map[string]string{"code": "PAYMENT_GATEWAY_INVALID_INPUT"})
	default:
		if strings.Contains(strings.ToLower(err.Error()), "tidak ditemukan") {
			response.Error(w, http.StatusNotFound, err.Error(), nil)
			return
		}
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	}
}

// ── Landlord Payment Gateway Management ──────────────────────────────────────

func (h *PaymentGatewayHandler) ListPlatformConfigs(w http.ResponseWriter, r *http.Request) {
	scope := r.URL.Query().Get("scope")
	configs, err := h.pgSvc.ListPlatformConfigs(r.Context(), scope)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Daftar konfigurasi payment gateway berhasil diambil", map[string]any{
		"configs": configs,
	})
}

func (h *PaymentGatewayHandler) CreatePlatformConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	var req domain.CreatePaymentGatewayRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format payload tidak valid", nil)
		return
	}
	dto, err := h.pgSvc.CreatePlatformConfig(r.Context(), adminPayload.ID, &req)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Konfigurasi payment gateway berhasil dibuat", dto)
}

func (h *PaymentGatewayHandler) UpdatePlatformConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		response.Error(w, http.StatusBadRequest, "ID konfigurasi diperlukan", nil)
		return
	}
	var req domain.UpdatePaymentGatewayRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format payload tidak valid", nil)
		return
	}
	dto, err := h.pgSvc.UpdatePlatformConfig(r.Context(), adminPayload.ID, id, &req)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Konfigurasi payment gateway berhasil diperbarui", dto)
}

func (h *PaymentGatewayHandler) DeletePlatformConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		response.Error(w, http.StatusBadRequest, "ID konfigurasi diperlukan", nil)
		return
	}
	if err := h.pgSvc.DeletePlatformConfig(r.Context(), adminPayload.ID, id); err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Konfigurasi payment gateway berhasil dihapus", nil)
}

func (h *PaymentGatewayHandler) TestPlatformConfig(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		response.Error(w, http.StatusBadRequest, "ID konfigurasi diperlukan", nil)
		return
	}
	dto, err := h.pgSvc.TestPlatformConfig(r.Context(), id)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	msg := "Pengujian koneksi payment gateway berhasil"
	if dto.LastTestStatus != nil && *dto.LastTestStatus != domain.PaymentTestStatusOK {
		msg = "Pengujian koneksi payment gateway gagal"
	}
	response.Success(w, http.StatusOK, msg, dto)
}

func (h *PaymentGatewayHandler) ActivatePlatformConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		response.Error(w, http.StatusBadRequest, "ID konfigurasi diperlukan", nil)
		return
	}
	dto, err := h.pgSvc.ActivatePlatformConfig(r.Context(), adminPayload.ID, id)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Konfigurasi payment gateway berhasil diaktifkan", dto)
}

func (h *PaymentGatewayHandler) DeactivatePlatformConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		response.Error(w, http.StatusBadRequest, "ID konfigurasi diperlukan", nil)
		return
	}
	dto, err := h.pgSvc.DeactivatePlatformConfig(r.Context(), adminPayload.ID, id)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Konfigurasi payment gateway berhasil dinonaktifkan", dto)
}

func (h *PaymentGatewayHandler) UpdateBusinessPaymentConfig(w http.ResponseWriter, r *http.Request) {
	adminPayload, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	businessID := strings.TrimSpace(r.PathValue("id"))
	if businessID == "" {
		response.Error(w, http.StatusBadRequest, "ID bisnis diperlukan", nil)
		return
	}
	var req domain.UpdateBusinessPaymentConfigRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format payload tidak valid", nil)
		return
	}
	cfg, err := h.pgSvc.UpdateBusinessPaymentConfig(r.Context(), adminPayload.ID, businessID, &req)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Konfigurasi pembayaran merchant berhasil diperbarui", cfg)
}

func (h *PaymentGatewayHandler) RefreshBusinessPaymentConfig(w http.ResponseWriter, r *http.Request) {
	if _, ok := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload); !ok {
		response.Error(w, http.StatusUnauthorized, "Token landlord tidak valid", nil)
		return
	}
	businessID := strings.TrimSpace(r.PathValue("id"))
	if businessID == "" {
		response.Error(w, http.StatusBadRequest, "ID bisnis diperlukan", nil)
		return
	}
	status, err := h.pgSvc.RefreshBusinessXenditStatus(r.Context(), businessID)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status akun Xendit bisnis berhasil disinkronkan", status)
}

// ── Merchant Business Payment Status & Subscription Invoices ─────────────────

func (h *PaymentGatewayHandler) GetBusinessPaymentStatus(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	status, err := h.pgSvc.GetBusinessPaymentStatus(r.Context(), payload.ID)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status pembayaran bisnis berhasil diambil", status)
}

func (h *PaymentGatewayHandler) OnboardBusinessXenditManaged(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	var req domain.OnboardXenditManagedRequest
	if r.Body != nil {
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil && !errors.Is(err, io.EOF) {
			response.Error(w, http.StatusBadRequest, "Format payload tidak valid", nil)
			return
		}
	}
	status, err := h.pgSvc.OnboardBusinessXenditManaged(r.Context(), payload.ID, &req)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Akun Xendit Managed berhasil dihubungkan", status)
}

func (h *PaymentGatewayHandler) RefreshBusinessXenditStatus(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	status, err := h.pgSvc.RefreshBusinessXenditStatus(r.Context(), payload.ID)
	if err != nil {
		writePaymentGatewayError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Status akun Xendit berhasil diperbarui", status)
}

func (h *PaymentGatewayHandler) ListBusinessInvoices(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	if h.landlordSvc == nil {
		response.Error(w, http.StatusServiceUnavailable, "Layanan tagihan belum tersedia", nil)
		return
	}
	invoices, err := h.landlordSvc.ListBusinessInvoices(r.Context(), payload.ID)
	if err != nil {
		response.Error(w, http.StatusInternalServerError, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Daftar invoice langganan berhasil diambil", map[string]any{
		"invoices": invoices,
	})
}

func (h *PaymentGatewayHandler) GetBusinessInvoice(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	if h.landlordSvc == nil {
		response.Error(w, http.StatusServiceUnavailable, "Layanan tagihan belum tersedia", nil)
		return
	}
	invNumber := strings.TrimSpace(r.PathValue("invoice_number"))
	if invNumber == "" {
		response.Error(w, http.StatusBadRequest, "Nomor invoice diperlukan", nil)
		return
	}
	inv, err := h.landlordSvc.GetBusinessInvoice(r.Context(), payload.ID, invNumber)
	if err != nil {
		response.Error(w, http.StatusNotFound, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Detail invoice langganan berhasil diambil", inv)
}
