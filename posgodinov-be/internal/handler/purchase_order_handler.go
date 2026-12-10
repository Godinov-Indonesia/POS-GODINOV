package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type PurchaseOrderHandler struct {
	svc domain.PurchaseOrderService
}

func NewPurchaseOrderHandler(svc domain.PurchaseOrderService) *PurchaseOrderHandler {
	return &PurchaseOrderHandler{svc: svc}
}

func RegisterPurchaseOrderRoutes(
	mux *http.ServeMux,
	h *PurchaseOrderHandler,
	tokenMaker token.TokenMaker,
	tenantManager *database.BusinessDBManager,
	policyEngines ...domain.PolicyEngine,
) {
	if h == nil {
		return
	}
	ownerAuth := middleware.AuthMiddleware(tokenMaker, policyEngines...)
	tenantMw := middleware.BusinessMiddleware(tenantManager, policyEngines...)
	ownerChain := func(fn http.HandlerFunc) http.HandlerFunc {
		return ownerAuth(tenantMw(fn))
	}
	supplierAuth := middleware.SupplierAuthMiddleware(tokenMaker)

	// Owner PO Routes
	mux.HandleFunc("GET /v1/business/po/suppliers", ownerChain(h.OwnerListSuppliers))
	mux.HandleFunc("GET /v1/business/po/suppliers/{supplierId}/products", ownerChain(h.OwnerListSupplierProducts))
	mux.HandleFunc("POST /v1/business/po", ownerChain(h.OwnerCreatePO))
	mux.HandleFunc("GET /v1/business/po", ownerChain(h.OwnerListPOs))
	mux.HandleFunc("GET /v1/business/po/{id}", ownerChain(h.OwnerGetPO))
	mux.HandleFunc("POST /v1/business/po/{id}/pay-mock", ownerChain(h.OwnerPayMock))
	mux.HandleFunc("POST /v1/business/po/{id}/cancel", ownerChain(h.OwnerCancelPO))
	mux.HandleFunc("POST /v1/business/po/{id}/receive", ownerChain(h.OwnerReceivePO))

	// Supplier Fulfillment Routes
	mux.HandleFunc("GET /v1/supplier/orders", supplierAuth(h.SupplierListOrders))
	mux.HandleFunc("GET /v1/supplier/orders/{id}", supplierAuth(h.SupplierGetOrder))
	mux.HandleFunc("POST /v1/supplier/orders/{id}/process", supplierAuth(h.SupplierProcessOrder))
	mux.HandleFunc("POST /v1/supplier/orders/{id}/ship", supplierAuth(h.SupplierShipOrder))
	mux.HandleFunc("POST /v1/supplier/orders/{id}/cancel", supplierAuth(h.SupplierCancelOrder))
}

func extractOwnerIdentity(r *http.Request) (businessID, userID string, ok bool) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		return "", "", false
	}
	bizID := payload.BusinessID
	if bizID == "" {
		bizID = payload.ID
	}
	return bizID, payload.ID, true
}

func writePOError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrPOInvalidInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	case errors.Is(err, domain.ErrPOForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, domain.ErrPONotFound),
		errors.Is(err, domain.ErrSupplierNotFound),
		errors.Is(err, domain.ErrSupplierProductNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, domain.ErrPOInvalidTransition),
		errors.Is(err, domain.ErrPOInsufficientStock),
		errors.Is(err, domain.ErrSupplierNotVerified),
		errors.Is(err, domain.ErrProductNotAvailable):
		response.Error(w, http.StatusUnprocessableEntity, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Terjadi kesalahan pada server", nil)
	}
}

func (h *PurchaseOrderHandler) OwnerListSuppliers(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	items, err := h.svc.ListRankedSuppliers(r.Context(), bizID, r.URL.Query().Get("search"))
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Daftar supplier berhasil diambil", items)
}

func (h *PurchaseOrderHandler) OwnerListSupplierProducts(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	q := r.URL.Query()
	var rmIDs []string
	if raw := strings.TrimSpace(q.Get("raw_material_ids")); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			if trimmed := strings.TrimSpace(part); trimmed != "" {
				rmIDs = append(rmIDs, trimmed)
			}
		}
	}
	items, err := h.svc.ListRankedProducts(
		r.Context(),
		bizID,
		q.Get("outlet_id"),
		r.PathValue("supplierId"),
		rmIDs,
		q.Get("search"),
	)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Katalog produk supplier berhasil diambil", items)
}

func (h *PurchaseOrderHandler) OwnerCreatePO(w http.ResponseWriter, r *http.Request) {
	bizID, userID, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.CreatePORequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	po, err := h.svc.CreatePO(r.Context(), bizID, userID, &req)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Purchase Order berhasil dibuat, silakan selesaikan pembayaran Static VA", po)
}

func (h *PurchaseOrderHandler) OwnerListPOs(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	items, total, err := h.svc.ListForOwner(r.Context(), bizID, domain.POFilter{
		OutletID: q.Get("outlet_id"),
		Status:   q.Get("status"),
		Page:     page,
		Limit:    limit,
	})
	if err != nil {
		writePOError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar Purchase Order berhasil diambil", items, map[string]any{
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *PurchaseOrderHandler) OwnerGetPO(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	po, err := h.svc.GetForOwner(r.Context(), bizID, r.PathValue("id"))
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Detail Purchase Order berhasil diambil", po)
}

func (h *PurchaseOrderHandler) OwnerPayMock(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	po, err := h.svc.MarkPaid(r.Context(), bizID, r.PathValue("id"), "MOCK_STATIC_VA")
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pembayaran berhasil dikonfirmasi, menunggu proses supplier", po)
}

func (h *PurchaseOrderHandler) OwnerCancelPO(w http.ResponseWriter, r *http.Request) {
	bizID, _, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.CancelPORequest
	_ = json.NewDecoder(r.Body).Decode(&req)
	po, err := h.svc.CancelByOwner(r.Context(), bizID, r.PathValue("id"), req.Reason)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Purchase Order berhasil dibatalkan", po)
}

func (h *PurchaseOrderHandler) OwnerReceivePO(w http.ResponseWriter, r *http.Request) {
	bizID, userID, ok := extractOwnerIdentity(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.ReceivePORequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	po, err := h.svc.ReceiveByOwner(r.Context(), bizID, userID, r.PathValue("id"), &req)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Barang diterima dan stok + HPP bahan baku outlet telah diperbarui", po)
}

func (h *PurchaseOrderHandler) SupplierListOrders(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	items, total, err := h.svc.ListForSupplier(r.Context(), payload.ID, domain.POFilter{
		Status: q.Get("status"),
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		writePOError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar pesanan masuk berhasil diambil", items, map[string]any{
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *PurchaseOrderHandler) SupplierGetOrder(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	po, err := h.svc.GetForSupplier(r.Context(), payload.ID, r.PathValue("id"))
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Detail pesanan berhasil diambil", po)
}

func (h *PurchaseOrderHandler) SupplierProcessOrder(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	po, err := h.svc.ProcessBySupplier(r.Context(), payload.ID, r.PathValue("id"))
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pesanan mulai diproses", po)
}

func (h *PurchaseOrderHandler) SupplierShipOrder(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.ShipPORequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	po, err := h.svc.ShipBySupplier(r.Context(), payload.ID, r.PathValue("id"), &req)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pesanan berhasil ditandai sedang dikirim", po)
}

func (h *PurchaseOrderHandler) SupplierCancelOrder(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.CancelPORequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	po, err := h.svc.CancelBySupplier(r.Context(), payload.ID, r.PathValue("id"), req.Reason)
	if err != nil {
		writePOError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Pesanan berhasil dibatalkan oleh supplier", po)
}
