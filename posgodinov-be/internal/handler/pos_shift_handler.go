package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/response"
	"posgodinov-backend/pkg/token"
	"posgodinov-backend/pkg/utils"
)

type POSShiftHandler struct {
	posRepo      domain.POSRepository
	reconcileSvc domain.ShiftReconcileService
	autoCloseSvc *service.ShiftAutoCloseService
	txManager    database.TransactionManager
}

func NewPOSShiftHandler(
	posRepo domain.POSRepository,
	reconcileSvc domain.ShiftReconcileService,
	autoCloseSvc *service.ShiftAutoCloseService,
	txManager database.TransactionManager,
) *POSShiftHandler {
	return &POSShiftHandler{
		posRepo:      posRepo,
		reconcileSvc: reconcileSvc,
		autoCloseSvc: autoCloseSvc,
		txManager:    txManager,
	}
}

type openShiftRequest struct {
	ID                string     `json:"id"`
	ShiftID           string     `json:"shift_id"`
	StaffID           string     `json:"staff_id"`
	DeviceID          string     `json:"device_id"`
	OpeningBalance    float64    `json:"opening_balance"`
	MasterDataVersion *int64     `json:"master_data_version"`
	ClientOpenedAt    *time.Time `json:"client_opened_at"`
}

type posShiftReconcileSummaryResponse struct {
	ShiftID           string     `json:"shift_id"`
	Status            string     `json:"status"`
	OpeningBalance    float64    `json:"opening_balance"`
	ExpectedCash      *float64   `json:"expected_cash"`
	ExpectedEDCTotal  *float64   `json:"expected_edc_total"`
	ExpectedQRISTotal *float64   `json:"expected_qris_total"`
	DeclaredCash      float64    `json:"declared_cash"`
	DeclaredEDCTotal  float64    `json:"declared_edc_total"`
	DeclaredQRISTotal float64    `json:"declared_qris_total"`
	CashVariance      *float64   `json:"cash_variance"`
	EDCVariance       *float64   `json:"edc_variance"`
	QRISVariance      *float64   `json:"qris_variance"`
	ReconciledAt      *time.Time `json:"reconciled_at"`
}

type shiftConflictError struct {
	code        string
	message     string
	activeShift *domain.Shift
}

func (e *shiftConflictError) Error() string {
	return e.message
}

// OpenShift handles `POST /v1/pos/shifts/open` for parallel multi-cashier locking.
func (h *POSShiftHandler) OpenShift(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token payload tidak ditemukan", nil)
		return
	}

	businessID := strings.TrimSpace(payload.Email)
	if businessID == "" {
		businessID = strings.TrimSpace(payload.BusinessID)
	}
	outletID := strings.TrimSpace(payload.ID)
	if businessID == "" || outletID == "" {
		response.Error(w, http.StatusUnauthorized, "Kredensial token tidak lengkap", nil)
		return
	}

	var req openShiftRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "Format request tidak valid", map[string]string{"error": err.Error()})
		return
	}

	if req.MasterDataVersion == nil {
		response.Error(w, http.StatusBadRequest, "Versi master data wajib dikirim", map[string]string{
			"code": domain.ErrCodeMasterDataRequired,
		})
		return
	}

	staffID := strings.TrimSpace(req.StaffID)
	if staffID == "" {
		response.Error(w, http.StatusBadRequest, "staff_id wajib diisi", nil)
		return
	}
	deviceID := strings.TrimSpace(req.DeviceID)
	if deviceID == "" {
		deviceID = strings.TrimSpace(r.Header.Get("X-Device-Id"))
	}
	if deviceID == "" {
		response.Error(w, http.StatusBadRequest, "device_id wajib diisi", nil)
		return
	}
	if req.OpeningBalance < 0 {
		response.Error(w, http.StatusBadRequest, "opening_balance tidak boleh negatif", nil)
		return
	}

	shiftID := strings.TrimSpace(req.ID)
	if shiftID == "" {
		shiftID = strings.TrimSpace(req.ShiftID)
	}
	if shiftID == "" {
		shiftID = utils.NewUUID()
	}

	now := time.Now().UTC()
	openedAt := now
	if req.ClientOpenedAt != nil && !req.ClientOpenedAt.IsZero() {
		openedAt = req.ClientOpenedAt.UTC()
	}

	var savedShift *domain.Shift
	run := func(txCtx context.Context) error {
		if h.autoCloseSvc != nil {
			if err := h.autoCloseSvc.CloseStaleForOutlet(txCtx, businessID, outletID); err != nil {
				return err
			}
		}

		if existing, gerr := h.posRepo.GetShiftByID(txCtx, shiftID); gerr == nil && existing != nil {
			if existing.OutletID != "" && existing.OutletID != outletID {
				return &shiftConflictError{
					code:    "SHIFT_OUTLET_MISMATCH",
					message: "Shift milik outlet lain",
				}
			}
			if existing.Status == domain.ShiftStatusClosed {
				return &shiftConflictError{
					code:        "SHIFT_ALREADY_CLOSED",
					message:     "Shift sudah ditutup dan tidak dapat dibuka kembali",
					activeShift: existing,
				}
			}
		}

		if locker, ok := h.posRepo.(domain.ShiftLockRepository); ok {
			staffShift, err := locker.GetOpenShiftByStaff(txCtx, staffID)
			if err != nil {
				return err
			}
			if staffShift != nil {
				if staffShift.ID == shiftID && staffShift.OutletID == outletID && staffShift.DeviceID == deviceID {
					_ = h.posRepo.TouchShiftHeartbeat(txCtx, staffShift.ID)
					savedShift = staffShift
					savedShift.LastHeartbeatAt = now
					return nil
				}
				return &shiftConflictError{
					code:        "SHIFT_STAFF_ACTIVE",
					message:     "Staff masih memiliki shift aktif di perangkat lain",
					activeShift: staffShift,
				}
			}

			deviceShift, err := locker.GetOpenShiftByDevice(txCtx, outletID, deviceID)
			if err != nil {
				return err
			}
			if deviceShift != nil {
				if deviceShift.ID == shiftID && deviceShift.StaffID == staffID {
					_ = h.posRepo.TouchShiftHeartbeat(txCtx, deviceShift.ID)
					savedShift = deviceShift
					savedShift.LastHeartbeatAt = now
					return nil
				}
				return &shiftConflictError{
					code:        "SHIFT_DEVICE_ACTIVE",
					message:     "Perangkat ini masih memiliki shift aktif",
					activeShift: deviceShift,
				}
			}
		}

		shift := &domain.Shift{
			ID:                shiftID,
			OutletID:          outletID,
			BusinessID:        businessID,
			StaffID:           staffID,
			OpeningBalance:    req.OpeningBalance,
			Status:            domain.ShiftStatusOpen,
			ClientOpenedAt:    openedAt,
			CreatedAt:         now,
			BlindClose:        true,
			MasterDataVersion: req.MasterDataVersion,
			DeviceID:          deviceID,
			LastHeartbeatAt:   now,
		}
		if err := h.posRepo.SaveShift(txCtx, shift); err != nil {
			return err
		}
		savedShift = shift
		return nil
	}

	var err error
	if h.txManager != nil {
		err = h.txManager.WithTransaction(r.Context(), run)
	} else {
		err = run(r.Context())
	}

	if err != nil {
		var conflictErr *shiftConflictError
		if errors.As(err, &conflictErr) {
			writeShiftConflict(w, conflictErr)
			return
		}
		if idempotentShift, resolved := h.resolveConcurrentConflict(r.Context(), outletID, shiftID, staffID, deviceID, err); idempotentShift != nil {
			response.Success(w, http.StatusOK, "Shift berhasil dibuka", map[string]any{
				"shift_id":          idempotentShift.ID,
				"status":            domain.ShiftStatusOpen,
				"last_heartbeat_at": idempotentShift.LastHeartbeatAt,
			})
			return
		} else if resolved != nil {
			writeShiftConflict(w, resolved)
			return
		}
		response.Error(w, http.StatusInternalServerError, "Gagal membuka shift", map[string]string{"error": err.Error()})
		return
	}

	response.Success(w, http.StatusOK, "Shift berhasil dibuka", map[string]any{
		"shift_id":          savedShift.ID,
		"status":            domain.ShiftStatusOpen,
		"last_heartbeat_at": savedShift.LastHeartbeatAt,
	})
}

func (h *POSShiftHandler) resolveConcurrentConflict(
	ctx context.Context,
	outletID, shiftID, staffID, deviceID string,
	err error,
) (*domain.Shift, *shiftConflictError) {
	locker, ok := h.posRepo.(domain.ShiftLockRepository)
	if !ok || err == nil {
		return nil, nil
	}
	msg := err.Error()
	if strings.Contains(msg, "uq_shift_open_per_staff") {
		active, _ := locker.GetOpenShiftByStaff(ctx, staffID)
		if active != nil && active.ID == shiftID {
			_ = h.posRepo.TouchShiftHeartbeat(ctx, active.ID)
			active.LastHeartbeatAt = time.Now().UTC()
			return active, nil
		}
		return nil, &shiftConflictError{
			code:        "SHIFT_STAFF_ACTIVE",
			message:     "Staff masih memiliki shift aktif di perangkat lain",
			activeShift: active,
		}
	}
	if strings.Contains(msg, "uq_shift_open_per_device") {
		active, _ := locker.GetOpenShiftByDevice(ctx, outletID, deviceID)
		if active != nil && active.ID == shiftID {
			_ = h.posRepo.TouchShiftHeartbeat(ctx, active.ID)
			active.LastHeartbeatAt = time.Now().UTC()
			return active, nil
		}
		return nil, &shiftConflictError{
			code:        "SHIFT_DEVICE_ACTIVE",
			message:     "Perangkat ini masih memiliki shift aktif",
			activeShift: active,
		}
	}
	return nil, nil
}

func writeShiftConflict(w http.ResponseWriter, conflict *shiftConflictError) {
	activeID := ""
	activeDev := ""
	openedAt := ""
	if conflict.activeShift != nil {
		activeID = conflict.activeShift.ID
		activeDev = conflict.activeShift.DeviceID
		if !conflict.activeShift.ClientOpenedAt.IsZero() {
			openedAt = conflict.activeShift.ClientOpenedAt.UTC().Format(time.RFC3339)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusConflict)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"status":           "fail",
		"message":          conflict.message,
		"error":            conflict.message,
		"code":             conflict.code,
		"active_shift_id":  activeID,
		"active_device_id": activeDev,
		"opened_at":        openedAt,
		"errors": map[string]string{
			"code":             conflict.code,
			"active_shift_id":  activeID,
			"active_device_id": activeDev,
			"opened_at":        openedAt,
		},
	})
}

// GetReconcileSummary handles `GET /v1/pos/shifts/{shift_id}/reconcile-summary`.
func (h *POSShiftHandler) GetReconcileSummary(w http.ResponseWriter, r *http.Request) {
	payload, ok := r.Context().Value(middleware.AuthPayloadKey).(*token.Payload)
	if !ok {
		response.Error(w, http.StatusUnauthorized, "Token payload tidak ditemukan", nil)
		return
	}

	outletID := strings.TrimSpace(payload.ID)
	if outletID == "" {
		response.Error(w, http.StatusUnauthorized, "Kredensial token tidak lengkap", nil)
		return
	}

	shiftID := strings.TrimSpace(r.PathValue("shift_id"))
	if shiftID == "" {
		response.Error(w, http.StatusBadRequest, "shift_id wajib diisi", nil)
		return
	}

	shift, err := h.posRepo.GetShiftByID(r.Context(), shiftID)
	if err != nil || shift == nil || shift.OutletID != outletID {
		response.Error(w, http.StatusNotFound, "Shift tidak ditemukan", nil)
		return
	}

	if shift.Status != domain.ShiftStatusClosed {
		response.Error(w, http.StatusConflict, "Shift belum ditutup", map[string]string{"code": "SHIFT_NOT_CLOSED"})
		return
	}

	if shift.ReconciledAt == nil && h.reconcileSvc != nil {
		rec, recErr := h.reconcileSvc.Reconcile(r.Context(), shift.ID)
		if recErr != nil {
			response.Error(w, http.StatusInternalServerError, "Gagal menghitung rekonsiliasi shift", map[string]string{"error": recErr.Error()})
			return
		}
		if rec != nil {
			shift.ExpectedCash = &rec.ExpectedCash
			shift.ExpectedEDCTotal = &rec.ExpectedEDCTotal
			shift.ExpectedQRISTotal = &rec.ExpectedQRISTotal
			shift.CashVariance = &rec.CashVariance
			shift.EDCVariance = &rec.EDCVariance
			shift.QRISVariance = &rec.QRISVariance
			shift.ReconciledAt = &rec.ReconciledAt
		}
	}

	summary := posShiftReconcileSummaryResponse{
		ShiftID:           shift.ID,
		Status:            shift.Status,
		OpeningBalance:    shift.OpeningBalance,
		ExpectedCash:      shift.ExpectedCash,
		ExpectedEDCTotal:  shift.ExpectedEDCTotal,
		ExpectedQRISTotal: shift.ExpectedQRISTotal,
		DeclaredCash:      shift.DeclaredCash,
		DeclaredEDCTotal:  shift.DeclaredEDCTotal,
		DeclaredQRISTotal: shift.DeclaredQRISTotal,
		CashVariance:      shift.CashVariance,
		EDCVariance:       shift.EDCVariance,
		QRISVariance:      shift.QRISVariance,
		ReconciledAt:      shift.ReconciledAt,
	}

	response.Success(w, http.StatusOK, "Ringkasan rekonsiliasi shift berhasil dimuat", summary)
}
