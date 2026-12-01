package handler

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
)

type BookkeepingHandler struct {
	service domain.BookkeepingService
}

func NewBookkeepingHandler(svc domain.BookkeepingService) *BookkeepingHandler {
	return &BookkeepingHandler{service: svc}
}

func (h *BookkeepingHandler) buildFilter(r *http.Request) (domain.BookkeepingFilter, bool) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		return domain.BookkeepingFilter{}, false
	}

	return domain.BookkeepingFilter{
		BusinessID: payload.ID,
		OutletID:   r.PathValue("outlet_id"),
		StartDate:  r.URL.Query().Get("start_date"),
		EndDate:    r.URL.Query().Get("end_date"),
	}, true
}

func writeBookkeepingError(w http.ResponseWriter, err error, fallback string) {
	var quotaErr *service.QuotaExceededError
	if errors.As(err, &quotaErr) {
		response.QuotaExceeded(w, quotaErr.FeatureKey, quotaErr.CurrentUsage, quotaErr.LimitValue)
		return
	}
	if strings.Contains(err.Error(), "fitur ini tidak tersedia") || strings.Contains(err.Error(), "SUSPENDED") {
		response.Error(w, http.StatusForbidden, err.Error(), map[string]string{
			"code": "PLAN_LIMIT_EXCEEDED",
		})
		return
	}
	switch {
	case errors.Is(err, service.ErrOutletNotFound):
		response.Error(w, http.StatusNotFound, err.Error(), nil)
	case errors.Is(err, service.ErrOutletForbidden):
		response.Error(w, http.StatusForbidden, err.Error(), nil)
	case errors.Is(err, service.ErrInvalidDateFilter):
		response.Error(w, http.StatusBadRequest, err.Error(), nil)
	default:
		response.Error(w, http.StatusInternalServerError, fallback, map[string]string{"error": err.Error()})
	}
}

func (h *BookkeepingHandler) GetSummary(w http.ResponseWriter, r *http.Request) {
	filter, ok := h.buildFilter(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	if filter.OutletID == "" {
		response.Error(w, http.StatusBadRequest, "Parameter outlet_id tidak boleh kosong", nil)
		return
	}

	res, err := h.service.GetSummary(r.Context(), filter)
	if err != nil {
		writeBookkeepingError(w, err, "Gagal mengambil ringkasan pembukuan")
		return
	}

	response.Success(w, http.StatusOK, "Berhasil memuat ringkasan pembukuan", res)
}

func (h *BookkeepingHandler) ExportExcel(w http.ResponseWriter, r *http.Request) {
	filter, ok := h.buildFilter(r)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token tidak valid", nil)
		return
	}
	if filter.OutletID == "" {
		response.Error(w, http.StatusBadRequest, "Parameter outlet_id tidak boleh kosong", nil)
		return
	}

	data, filename, err := h.service.ExportExcel(r.Context(), filter)
	if err != nil {
		writeBookkeepingError(w, err, "Gagal mengekspor pembukuan Excel")
		return
	}

	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}
