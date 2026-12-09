package handler

import (
	"errors"
	"net/http"

	"gorm.io/gorm"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type RestockRecommendationHandler struct {
	service domain.RestockRecommendationService
}

func NewRestockRecommendationHandler(svc domain.RestockRecommendationService) *RestockRecommendationHandler {
	return &RestockRecommendationHandler{service: svc}
}

func (h *RestockRecommendationHandler) GetRecommendations(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}

	outletID := r.PathValue("outlet_id")
	if outletID == "" {
		response.Error(w, http.StatusBadRequest, "Parameter outlet_id tidak boleh kosong", nil)
		return
	}

	filter := domain.RestockRecommendationFilter{
		BusinessID: payload.ID,
		OutletID:   outletID,
		Mode:       r.URL.Query().Get("mode"),
		ShiftID:    r.URL.Query().Get("shift_id"),
		StartDate:  r.URL.Query().Get("start_date"),
		EndDate:    r.URL.Query().Get("end_date"),
	}

	res, err := h.service.GetRecommendations(r.Context(), filter)
	if err != nil {
		switch {
		case errors.Is(err, gorm.ErrRecordNotFound), errors.Is(err, service.ErrOutletNotFound):
			response.Error(w, http.StatusNotFound, err.Error(), nil)
		case errors.Is(err, service.ErrOutletForbidden):
			response.Error(w, http.StatusForbidden, err.Error(), nil)
		case errors.Is(err, service.ErrInvalidDateFilter):
			response.Error(w, http.StatusBadRequest, err.Error(), nil)
		default:
			response.Error(w, http.StatusInternalServerError, "Gagal memuat rekomendasi restock", map[string]string{"error": err.Error()})
		}
		return
	}

	response.Success(w, http.StatusOK, "Berhasil memuat rekomendasi restock", res)
}
