package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/handler"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/pkg/token"
)

func TestPOSShiftHandler_Guards(t *testing.T) {
	posRepo := NewMockPOSSyncRepository()
	posRepo.shifts["shift-closed-1"] = &domain.Shift{
		ID:       "shift-closed-1",
		OutletID: "out-1",
		StaffID:  "staff-1",
		DeviceID: "dev-1",
		Status:   domain.ShiftStatusClosed,
	}
	posRepo.shifts["shift-open-1"] = &domain.Shift{
		ID:       "shift-open-1",
		OutletID: "out-1",
		StaffID:  "staff-2",
		DeviceID: "dev-2",
		Status:   domain.ShiftStatusOpen,
	}

	h := handler.NewPOSShiftHandler(posRepo, nil, nil, database.NewMockTransactionManager())
	mux := http.NewServeMux()
	injectPOS := func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			payload := &token.Payload{Email: "biz-1", ID: "out-1", Type: "device"}
			ctx := context.WithValue(r.Context(), middleware.AuthPayloadKey, payload)
			next(w, r.WithContext(ctx))
		}
	}
	mux.HandleFunc("POST /v1/pos/shifts/open", injectPOS(h.OpenShift))
	mux.HandleFunc("GET /v1/pos/shifts/{shift_id}/reconcile-summary", injectPOS(h.GetReconcileSummary))

	t.Run("OpenShift returns 409 SHIFT_ALREADY_CLOSED when shift_id is already CLOSED", func(t *testing.T) {
		body, _ := json.Marshal(map[string]any{
			"shift_id":            "shift-closed-1",
			"staff_id":            "staff-1",
			"device_id":           "dev-1",
			"opening_balance":     100000,
			"master_data_version": 1,
		})
		req := httptest.NewRequest(http.MethodPost, "/v1/pos/shifts/open", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)

		if rr.Code != http.StatusConflict {
			t.Fatalf("expected 409 Conflict, got %d: %s", rr.Code, rr.Body.String())
		}
		var resp map[string]any
		if err := json.Unmarshal(rr.Body.Bytes(), &resp); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		if resp["code"] != "SHIFT_ALREADY_CLOSED" {
			t.Fatalf("expected code SHIFT_ALREADY_CLOSED, got %v", resp["code"])
		}
	})

	t.Run("GetReconcileSummary returns 409 SHIFT_NOT_CLOSED when shift is OPEN", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/v1/pos/shifts/shift-open-1/reconcile-summary", nil)
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)

		if rr.Code != http.StatusConflict {
			t.Fatalf("expected 409 Conflict, got %d: %s", rr.Code, rr.Body.String())
		}
		var resp struct {
			Errors map[string]string `json:"errors"`
		}
		if err := json.Unmarshal(rr.Body.Bytes(), &resp); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		if resp.Errors["code"] != "SHIFT_NOT_CLOSED" {
			t.Fatalf("expected errors.code SHIFT_NOT_CLOSED, got %+v", resp.Errors)
		}
	})

	t.Run("GetReconcileSummary returns 200 OK when shift is CLOSED", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/v1/pos/shifts/shift-closed-1/reconcile-summary", nil)
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d: %s", rr.Code, rr.Body.String())
		}
	})
}
