package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type MenuOrderHandler struct {
	svc domain.MenuOrderService
}

func NewMenuOrderHandler(svc domain.MenuOrderService) *MenuOrderHandler {
	return &MenuOrderHandler{svc: svc}
}

// ── Admin Endpoints ──────────────────────────────────────────────────────────

func (h *MenuOrderHandler) GetOutletTables(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	outletID := r.PathValue("outlet_id")
	res, err := h.svc.GetOutletTables(r.Context(), payload.ID, outletID)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Daftar meja QR berhasil diambil", res)
}

func (h *MenuOrderHandler) UpdateOutletMenuSettings(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	outletID := r.PathValue("outlet_id")
	var req domain.UpdateOutletMenuSettingsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}
	outlet, err := h.svc.UpdateOutletMenuSettings(r.Context(), payload.ID, outletID, &req)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Pengaturan menu outlet berhasil diperbarui", outlet)
}

func (h *MenuOrderHandler) CreateOutletTable(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	outletID := r.PathValue("outlet_id")
	var req domain.CreateOutletTableRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}
	tables, err := h.svc.CreateOutletTable(r.Context(), payload.ID, outletID, &req)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusCreated, "Meja QR berhasil dibuat", tables)
}

func (h *MenuOrderHandler) UpdateOutletTable(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	outletID := r.PathValue("outlet_id")
	tableID := r.PathValue("table_id")
	var req domain.UpdateOutletTableRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}
	tbl, err := h.svc.UpdateOutletTable(r.Context(), payload.ID, outletID, tableID, &req)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Meja QR berhasil diperbarui", tbl)
}

func (h *MenuOrderHandler) DeleteOutletTable(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	outletID := r.PathValue("outlet_id")
	tableID := r.PathValue("table_id")
	if err := h.svc.DeleteOutletTable(r.Context(), payload.ID, outletID, tableID); err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Meja QR berhasil dihapus", nil)
}

// ── Public Self-Order Endpoints ──────────────────────────────────────────────

func (h *MenuOrderHandler) ResolvePublicMenu(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	tenant := q.Get("tenant")
	outlet := q.Get("outlet")
	table := q.Get("table")
	sig := q.Get("sig")

	res, err := h.svc.ResolveMenu(r.Context(), tenant, outlet, table, sig)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Menu outlet berhasil dimuat", res)
}

func (h *MenuOrderHandler) CheckoutPublicOrder(w http.ResponseWriter, r *http.Request) {
	var req domain.CreatePublicMenuOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format pesanan tidak valid", nil)
		return
	}
	order, err := h.svc.CheckoutPublicOrder(r.Context(), &req)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusCreated, "Pesanan berhasil dibuat", order)
}

func (h *MenuOrderHandler) GetPublicOrderStatus(w http.ResponseWriter, r *http.Request) {
	tenant := r.URL.Query().Get("tenant")
	orderID := r.PathValue("order_id")
	order, err := h.svc.GetPublicOrderStatus(r.Context(), tenant, orderID)
	if err != nil {
		response.Error(w, http.StatusNotFound, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Status pesanan ditemukan", order)
}

func (h *MenuOrderHandler) SimulateMockPayment(w http.ResponseWriter, r *http.Request) {
	tenant := r.URL.Query().Get("tenant")
	orderID := r.PathValue("order_id")
	order, err := h.svc.SimulateMockPayment(r.Context(), tenant, orderID)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Simulasi pembayaran QRIS berhasil", order)
}

func (h *MenuOrderHandler) HandleMenuPaymentWebhook(w http.ResponseWriter, r *http.Request) {
	if err := h.svc.HandleMenuPaymentWebhook(r.Context(), r); err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Webhook pembayaran diproses", nil)
}

// ── POS Cashier Endpoints ────────────────────────────────────────────────────

func (h *MenuOrderHandler) ListPOSQueue(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token payload tidak ditemukan", nil)
		return
	}
	shiftID := strings.TrimSpace(r.URL.Query().Get("shift_id"))
	if shiftID == "" {
		shiftID = strings.TrimSpace(r.Header.Get("X-Shift-Id"))
	}
	deviceID := strings.TrimSpace(r.URL.Query().Get("device_id"))
	if deviceID == "" {
		deviceID = strings.TrimSpace(r.Header.Get("X-Device-Id"))
	}
	orders, err := h.svc.ListPOSQueue(r.Context(), payload.Email, payload.ID, shiftID, deviceID)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Antrean order QR berhasil diambil", orders)
}

func (h *MenuOrderHandler) AcknowledgePOSOrder(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token payload tidak ditemukan", nil)
		return
	}
	orderID := r.PathValue("order_id")
	var req domain.AcknowledgeMenuOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format permintaan tidak valid", nil)
		return
	}
	if strings.TrimSpace(req.ShiftID) == "" {
		req.ShiftID = strings.TrimSpace(r.Header.Get("X-Shift-Id"))
	}
	if strings.TrimSpace(req.DeviceID) == "" {
		req.DeviceID = strings.TrimSpace(r.Header.Get("X-Device-Id"))
	}
	order, err := h.svc.AcknowledgePOSOrder(r.Context(), payload.Email, payload.ID, orderID, &req)
	if err != nil {
		if errors.Is(err, domain.ErrMenuOrderShiftConflict) {
			response.Error(w, http.StatusConflict, err.Error(), map[string]string{"code": "MENU_ORDER_SHIFT_CONFLICT"})
			return
		}
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Status order QR diperbarui", order)
}
