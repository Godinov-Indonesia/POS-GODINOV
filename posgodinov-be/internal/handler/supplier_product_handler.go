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

type SupplierProductHandler struct {
	svc          domain.SupplierProductService
	uploadSigner domain.SupplierUploadSigner
}

func NewSupplierProductHandler(svc domain.SupplierProductService, uploadSigner domain.SupplierUploadSigner) *SupplierProductHandler {
	return &SupplierProductHandler{svc: svc, uploadSigner: uploadSigner}
}

func RegisterSupplierProductRoutes(mux *http.ServeMux, h *SupplierProductHandler, tokenMaker token.TokenMaker) {
	if h == nil {
		return
	}
	supplierAuth := middleware.SupplierAuthMiddleware(tokenMaker)
	landlordAuth := middleware.LandlordAuthMiddleware(tokenMaker)

	// Supplier Catalog & Media Upload
	mux.HandleFunc("POST /v1/supplier/uploads/signature", supplierAuth(h.GetUploadSignature))
	mux.HandleFunc("GET /v1/supplier/products", supplierAuth(h.ListMine))
	mux.HandleFunc("POST /v1/supplier/products", supplierAuth(h.Create))
	mux.HandleFunc("PUT /v1/supplier/products/{id}", supplierAuth(h.Update))
	mux.HandleFunc("DELETE /v1/supplier/products/{id}", supplierAuth(h.Delete))

	// Landlord Product Listing Review
	mux.HandleFunc("GET /v1/landlord/supplier-products", landlordAuth(h.LandlordListProducts))
	mux.HandleFunc("POST /v1/landlord/supplier-products/{id}/approve", landlordAuth(h.LandlordApproveProduct))
	mux.HandleFunc("POST /v1/landlord/supplier-products/{id}/reject", landlordAuth(h.LandlordRejectProduct))
	mux.HandleFunc("POST /v1/landlord/supplier-products/{id}/takedown", landlordAuth(h.LandlordTakedownProduct))
}

func writeSupplierProductError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrInvalidSupplierInput):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierProductForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, domain.ErrSupplierProductNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, "Terjadi kesalahan pada server", nil)
	}
}

func (h *SupplierProductHandler) GetUploadSignature(w http.ResponseWriter, r *http.Request) {
	if h.uploadSigner == nil {
		response.Error(w, http.StatusServiceUnavailable, "Layanan upload belum dikonfigurasi", nil)
		return
	}
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}

	var req struct {
		Purpose string `json:"purpose"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)

	sig, err := h.uploadSigner.GenerateSupplierUploadSignature(r.Context(), payload.ID, req.Purpose)
	if err != nil {
		if errors.Is(err, service.ErrCloudinaryNotConfigured) {
			response.Error(w, http.StatusServiceUnavailable, err.Error(), nil)
			return
		}
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
		return
	}
	response.Success(w, http.StatusOK, "Upload signature berhasil dibuat", sig)
}

func (h *SupplierProductHandler) ListMine(w http.ResponseWriter, r *http.Request) {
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

	items, total, err := h.svc.ListBySupplier(r.Context(), payload.ID, domain.SupplierProductFilter{
		Status: q.Get("status"),
		Search: q.Get("search"),
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar produk supplier berhasil diambil", items, map[string]any{
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *SupplierProductHandler) Create(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.CreateSupplierProductRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	product, err := h.svc.Create(r.Context(), payload.ID, &req)
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusCreated, "Produk berhasil ditambahkan dan menunggu review Landlord", product)
}

func (h *SupplierProductHandler) Update(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	var req domain.UpdateSupplierProductRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format JSON tidak valid", nil)
		return
	}
	product, err := h.svc.Update(r.Context(), payload.ID, r.PathValue("id"), &req)
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Produk supplier berhasil diperbarui", product)
}

func (h *SupplierProductHandler) Delete(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.SupplierPayloadKey).(*token.Payload)
	if !ok || payload == nil {
		response.Error(w, http.StatusUnauthorized, "Unauthorized", nil)
		return
	}
	if err := h.svc.Delete(r.Context(), payload.ID, r.PathValue("id")); err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Produk supplier berhasil dihapus", nil)
}

func (h *SupplierProductHandler) LandlordListProducts(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}

	items, total, err := h.svc.ListForLandlord(r.Context(), domain.SupplierProductFilter{
		SupplierID: q.Get("supplier_id"),
		Status:     q.Get("status"),
		Search:     q.Get("search"),
		Page:       page,
		Limit:      limit,
	})
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.SuccessWithMeta(w, http.StatusOK, "Daftar produk supplier berhasil diambil", items, map[string]any{
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *SupplierProductHandler) LandlordApproveProduct(w http.ResponseWriter, r *http.Request) {
	payload, _ := r.Context().Value(middleware.LandlordPayloadKey).(*token.Payload)
	landlordID := ""
	if payload != nil {
		landlordID = payload.ID
	}
	product, err := h.svc.ApproveProduct(r.Context(), r.PathValue("id"), landlordID)
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Listing produk disetujui dan siap tayang", product)
}

func (h *SupplierProductHandler) LandlordRejectProduct(w http.ResponseWriter, r *http.Request) {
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
	product, err := h.svc.RejectProduct(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Listing produk ditolak", product)
}

func (h *SupplierProductHandler) LandlordTakedownProduct(w http.ResponseWriter, r *http.Request) {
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
	product, err := h.svc.TakedownProduct(r.Context(), r.PathValue("id"), landlordID, req.Reason)
	if err != nil {
		writeSupplierProductError(w, err)
		return
	}
	response.Success(w, http.StatusOK, "Listing produk diturunkan (takedown)", product)
}
