package unit

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type shortCodeCollisionPOSRepo struct {
	*MockPOSRepository
	failShortCode bool
}

func (m *shortCodeCollisionPOSRepo) SaveTransaction(ctx context.Context, trx *domain.Transaction) (bool, error) {
	if m.failShortCode {
		return false, &pgconn.PgError{
			Code:           "23505",
			ConstraintName: "uq_txn_short_code",
			Message:        `duplicate key value violates unique constraint "uq_txn_short_code"`,
		}
	}
	return m.MockPOSRepository.SaveTransaction(ctx, trx)
}

func TestPOSSyncService_Wave2MasterReceiptShiftAndShortCode(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-w2"
	outletID := "out-w2"

	tmplBytes, _ := json.Marshal(domain.ReceiptTemplateConfig{
		HeaderTitle:   "Kopi Premium",
		ShowLogo:      true,
		ShowWatermark: false,
	})
	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{
			ID:              outletID,
			BusinessID:      bizID,
			Name:            "Cabang Pusat",
			Address:         "Jl. Asia Afrika No. 8",
			ReceiptPrefix:   "KPP",
			ReceiptTemplate: domain.JSONB(tmplBytes),
		}},
	}
	bizRepo := &MockBusinessRepository{businesses: []*domain.Business{{ID: bizID, Name: "Kopi Group"}}}
	txManager := database.NewMockTransactionManager()

	t.Run("GetMasterData populates OutletAddress and EffectiveReceiptConfig for Free vs Pro", func(t *testing.T) {
		posRepo := NewMockPOSRepository()
		freeSvc := service.NewPOSSyncService(
			&MockStaffRepository_Sync{}, &MockProductCategoryRepository_Sync{},
			&MockProductRepository_Sync{}, posRepo, &MockRawMaterialRepository_Sync{}, txManager,
			service.WithPOSBusinessRepository(bizRepo),
			service.WithPOSOutletRepository(outletRepo),
			service.WithPOSPolicyEngine(&mockM6PolicyEngine{allowedFeatures: map[string]bool{}}),
		)

		freeMaster, err := freeSvc.GetMasterData(ctx, bizID, outletID)
		if err != nil {
			t.Fatalf("GetMasterData failed: %v", err)
		}
		if freeMaster.OutletAddress != "Jl. Asia Afrika No. 8" {
			t.Fatalf("expected OutletAddress populated, got %q", freeMaster.OutletAddress)
		}
		if freeMaster.ReceiptConfig == nil || freeMaster.ReceiptConfig.Prefix != "KPP" {
			t.Fatalf("expected ReceiptConfig prefix KPP, got %+v", freeMaster.ReceiptConfig)
		}
		if freeMaster.ReceiptConfig.IsCustomEnabled || !freeMaster.ReceiptConfig.ShowWatermark || freeMaster.ReceiptConfig.Template.ShowLogo {
			t.Fatalf("expected Free plan ReceiptConfig fallback with watermark=true, got %+v", freeMaster.ReceiptConfig)
		}

		proSvc := service.NewPOSSyncService(
			&MockStaffRepository_Sync{}, &MockProductCategoryRepository_Sync{},
			&MockProductRepository_Sync{}, posRepo, &MockRawMaterialRepository_Sync{}, txManager,
			service.WithPOSBusinessRepository(bizRepo),
			service.WithPOSOutletRepository(outletRepo),
			service.WithPOSPolicyEngine(&mockM6PolicyEngine{allowedFeatures: map[string]bool{domain.FeatureCustomReceipt: true}}),
		)
		proMaster, err := proSvc.GetMasterData(ctx, bizID, outletID)
		if err != nil {
			t.Fatalf("GetMasterData Pro failed: %v", err)
		}
		if !proMaster.ReceiptConfig.IsCustomEnabled || proMaster.ReceiptConfig.ShowWatermark || !proMaster.ReceiptConfig.Template.ShowLogo {
			t.Fatalf("expected Pro plan custom ReceiptConfig, got %+v", proMaster.ReceiptConfig)
		}
	})

	t.Run("SyncUp preserves BlindClose default, touches heartbeat, and maps uq_txn_short_code", func(t *testing.T) {
		posRepo := &shortCodeCollisionPOSRepo{MockPOSRepository: NewMockPOSRepository(), failShortCode: true}
		svc := service.NewPOSSyncService(
			&MockStaffRepository_Sync{}, &MockProductCategoryRepository_Sync{},
			&MockProductRepository_Sync{}, posRepo, &MockRawMaterialRepository_Sync{}, txManager,
		)

		mv := int64(1)
		sc := "KPP-260101-AB12"
		resp, err := svc.SyncUp(ctx, bizID, outletID, &domain.SyncUpRequestV2{
			DeviceID: "dev-1",
			SyncUpRequest: domain.SyncUpRequest{
				Shifts: []*domain.Shift{{
					ID:                "shift-open-1",
					StaffID:           "staff-1",
					Status:            domain.ShiftStatusOpen,
					BlindClose:        false,
					MasterDataVersion: &mv,
					ClientOpenedAt:    time.Now().UTC(),
				}},
				Transactions: []*domain.Transaction{{
					ID:              "trx-coll-1",
					ShiftID:         "shift-open-1",
					ShortCode:       &sc,
					TotalAmount:     15000,
					SubtotalAmount:  15000,
					PaymentMethod:   domain.TenderCash,
					Status:          domain.TxStatusCompleted,
					ClientCreatedAt: time.Now().UTC(),
				}},
			},
		})
		if err != nil {
			t.Fatalf("SyncUp failed: %v", err)
		}
		if resp.ShiftsSynced != 1 {
			t.Fatalf("expected 1 synced shift, got %d", resp.ShiftsSynced)
		}
		savedShift := posRepo.shifts["shift-open-1"]
		if savedShift == nil || !savedShift.BlindClose || savedShift.LastHeartbeatAt.IsZero() {
			t.Fatalf("expected open shift BlindClose=true and non-zero LastHeartbeatAt, got %+v", savedShift)
		}

		if len(resp.Errors) != 1 {
			t.Fatalf("expected 1 sync error for short_code collision, got %d", len(resp.Errors))
		}
		syncErr := resp.Errors[0]
		if syncErr.Code != domain.ErrCodeShortCodeCollision || syncErr.Retryable {
			t.Fatalf("expected ErrCodeShortCodeCollision with Retryable=false, got %+v", syncErr)
		}
	})

	t.Run("syncTransactions touches heartbeat for distinct synced open shifts", func(t *testing.T) {
		posRepo := NewMockPOSRepository()
		oldHB := time.Now().UTC().Add(-48 * time.Hour)
		posRepo.shifts["shift-hb-1"] = &domain.Shift{
			ID:              "shift-hb-1",
			OutletID:        outletID,
			BusinessID:      bizID,
			Status:          domain.ShiftStatusOpen,
			LastHeartbeatAt: oldHB,
		}
		svc := service.NewPOSSyncService(
			&MockStaffRepository_Sync{}, &MockProductCategoryRepository_Sync{},
			&MockProductRepository_Sync{}, posRepo, &MockRawMaterialRepository_Sync{}, txManager,
		)

		resp, err := svc.SyncUp(ctx, bizID, outletID, &domain.SyncUpRequestV2{
			DeviceID: "dev-1",
			SyncUpRequest: domain.SyncUpRequest{
				Transactions: []*domain.Transaction{{
					ID:              "trx-hb-1",
					ShiftID:         "shift-hb-1",
					TotalAmount:     20000,
					SubtotalAmount:  20000,
					PaymentMethod:   domain.TenderCash,
					Status:          domain.TxStatusCompleted,
					ClientCreatedAt: time.Now().UTC(),
				}},
			},
		})
		if err != nil {
			t.Fatalf("SyncUp failed: %v", err)
		}
		if resp.TransactionsSynced != 1 {
			t.Fatalf("expected 1 synced transaction, got %d", resp.TransactionsSynced)
		}
		if !posRepo.shifts["shift-hb-1"].LastHeartbeatAt.After(oldHB) {
			t.Fatalf("expected LastHeartbeatAt updated after transaction sync, got %v", posRepo.shifts["shift-hb-1"].LastHeartbeatAt)
		}
	})
}
