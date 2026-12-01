package service

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

const staleShiftReason72H = "STALE_72H"

type staleShiftRow struct {
	ID         string
	OutletID   string
	BusinessID string
	StaffID    string
	DeviceID   string
}

// ShiftAutoCloseService menutup otomatis shift yang terbengkalai (>72 jam tanpa heartbeat).
type ShiftAutoCloseService struct {
	landlordDB      *gorm.DB
	businessManager *database.BusinessDBManager
	reconcileSvc    domain.ShiftReconcileService
	secEventRepo    domain.SecurityEventRepository
}

func NewShiftAutoCloseService(
	landlordDB *gorm.DB,
	businessManager *database.BusinessDBManager,
	reconcileSvc domain.ShiftReconcileService,
	secEventRepo domain.SecurityEventRepository,
) *ShiftAutoCloseService {
	return &ShiftAutoCloseService{
		landlordDB:      landlordDB,
		businessManager: businessManager,
		reconcileSvc:    reconcileSvc,
		secEventRepo:    secEventRepo,
	}
}

// RunSweep memeriksa semua bisnis aktif di landlord DB dan menutup shift >72 jam.
func (s *ShiftAutoCloseService) RunSweep(ctx context.Context) error {
	if s.landlordDB == nil || s.businessManager == nil {
		return errors.New("shift auto-close service dependencies not initialized")
	}

	var bizIDs []string
	if err := s.landlordDB.WithContext(ctx).
		Table("businesses").
		Where("is_deleted = false").
		Pluck("id", &bizIDs).Error; err != nil {
		slog.Error("shift auto-close: failed to query active businesses", "error", err)
		return err
	}

	for _, bizID := range bizIDs {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		tenantDB, err := s.businessManager.GetBusinessDB(ctx, bizID)
		if err != nil {
			slog.Warn("shift auto-close: skip tenant db", "business_id", bizID, "error", err)
			continue
		}
		tenantCtx := context.WithValue(ctx, database.BusinessDBKey, tenantDB)
		if err := s.closeStaleWithDB(tenantCtx, tenantDB, bizID, ""); err != nil {
			slog.Warn("shift auto-close: sweep failed for business", "business_id", bizID, "error", err)
		}
	}
	return nil
}

// CloseStaleForOutlet menutup shift >72 jam untuk satu outlet secara lazy sebelum buka shift baru.
func (s *ShiftAutoCloseService) CloseStaleForOutlet(ctx context.Context, businessID, outletID string) error {
	db := database.GetDB(ctx, nil)
	if db == nil {
		if s.businessManager == nil {
			return errors.New("business db manager not configured")
		}
		tenantDB, err := s.businessManager.GetBusinessDB(ctx, businessID)
		if err != nil {
			return err
		}
		ctx = context.WithValue(ctx, database.BusinessDBKey, tenantDB)
		db = tenantDB
	}
	return s.closeStaleWithDB(ctx, db, businessID, outletID)
}

func (s *ShiftAutoCloseService) closeStaleWithDB(ctx context.Context, db *gorm.DB, businessID, outletID string) error {
	query := db.WithContext(ctx).
		Table("shifts").
		Select("id, outlet_id, business_id, staff_id, device_id").
		Where("status = ?", domain.ShiftStatusOpen).
		Where("COALESCE(last_heartbeat_at, client_opened_at, created_at) < NOW() - INTERVAL '72 hours'")
	if outletID != "" {
		query = query.Where("outlet_id = ?", outletID)
	}

	var staleShifts []staleShiftRow
	if err := query.Scan(&staleShifts).Error; err != nil {
		return err
	}
	if len(staleShifts) == 0 {
		return nil
	}

	for _, st := range staleShifts {
		if err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			txCtx := context.WithValue(ctx, database.BusinessDBKey, tx)
			return s.closeOneStaleShift(txCtx, tx, businessID, st)
		}); err != nil {
			slog.Error("shift auto-close: failed closing stale shift",
				"business_id", businessID, "outlet_id", st.OutletID, "shift_id", st.ID, "error", err)
		}
	}
	return nil
}

func (s *ShiftAutoCloseService) closeOneStaleShift(
	ctx context.Context,
	tx *gorm.DB,
	businessID string,
	st staleShiftRow,
) error {
	now := time.Now().UTC()
	res := tx.WithContext(ctx).
		Table("shifts").
		Where("id = ? AND status = ?", st.ID, domain.ShiftStatusOpen).
		Updates(map[string]any{
			"status":              domain.ShiftStatusClosed,
			"client_closed_at":    now,
			"auto_closed":         true,
			"auto_close_reason":   staleShiftReason72H,
			"declared_cash":       0,
			"declared_edc_total":  0,
			"declared_qris_total": 0,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return nil
	}

	if err := tx.WithContext(ctx).
		Table("menu_orders").
		Where("outlet_id = ? AND assigned_shift_id = ? AND order_status IN (?, ?, ?)",
			st.OutletID, st.ID,
			domain.MenuOrderStatusPendingPayment, domain.MenuOrderStatusNew, domain.MenuOrderStatusPreparing,
		).
		Updates(map[string]any{
			"assigned_shift_id":  nil,
			"assigned_device_id": nil,
			"assigned_staff_id":  nil,
			"assigned_at":        nil,
			"acknowledged_by":    nil,
			"acknowledged_at":    nil,
			"order_status":       gorm.Expr("CASE WHEN order_status = ? THEN ? ELSE order_status END", domain.MenuOrderStatusPreparing, domain.MenuOrderStatusNew),
			"updated_at":         now,
		}).Error; err != nil {
		return err
	}

	if s.reconcileSvc != nil {
		if _, err := s.reconcileSvc.Reconcile(ctx, st.ID); err != nil {
			return err
		}
	}

	if s.secEventRepo != nil {
		biz := st.BusinessID
		if biz == "" {
			biz = businessID
		}
		dev := st.DeviceID
		if dev == "" {
			dev = domain.LegacyDeviceID
		}
		var staffPtr *string
		if st.StaffID != "" {
			staffCopy := st.StaffID
			staffPtr = &staffCopy
		}
		shiftCopy := st.ID
		detailsBytes, _ := json.Marshal(map[string]any{
			"reason":    staleShiftReason72H,
			"device_id": dev,
		})
		ev := &domain.SecurityEvent{
			ID:              utils.NewUUID(),
			OutletID:        st.OutletID,
			BusinessID:      biz,
			DeviceID:        dev,
			ShiftID:         &shiftCopy,
			StaffID:         staffPtr,
			EventType:       "SHIFT_AUTO_CLOSED",
			Severity:        domain.SeverityWarn,
			Details:         domain.JSONB(detailsBytes),
			ReviewStatus:    domain.ReviewStatusNone,
			ClientCreatedAt: now,
		}
		if err := s.secEventRepo.Save(ctx, ev); err != nil {
			return err
		}
	}

	return nil
}
