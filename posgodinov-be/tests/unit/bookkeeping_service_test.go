package unit

import (
	"bytes"
	"context"
	"strings"
	"testing"
	"time"

	"github.com/xuri/excelize/v2"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type mockBookkeepingRepo struct {
	lastFilter domain.BookkeepingFilter
	summary    *domain.BookkeepingSummary
	daily      []domain.BookkeepingDailyRow
	dataset    *domain.BookkeepingExportDataset
}

func (m *mockBookkeepingRepo) GetSummaryAndDaily(_ context.Context, filter domain.BookkeepingFilter) (*domain.BookkeepingSummary, []domain.BookkeepingDailyRow, error) {
	m.lastFilter = filter
	return m.summary, m.daily, nil
}

func (m *mockBookkeepingRepo) GetExportDataset(_ context.Context, filter domain.BookkeepingFilter) (*domain.BookkeepingExportDataset, error) {
	m.lastFilter = filter
	return m.dataset, nil
}

func TestBookkeepingService_ClampExportGateAndXlsx(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-bk-1"
	outletID := "out-bk-1"

	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID, Name: "Cabang Kemang"}},
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{{ID: bizID, Name: "Warung Godinov"}},
	}

	now := time.Now().UTC()
	repo := &mockBookkeepingRepo{
		summary: &domain.BookkeepingSummary{
			TransactionCount:     4,
			GrossSales:           200000,
			TotalDiscount:        10000,
			TotalRefunds:         15000,
			NetSales:             175000,
			EstimatedCOGS:        70000,
			EstimatedGrossProfit: 105000,
			PaymentBreakdown: domain.BookkeepingPaymentBreakdown{
				Cash: 100000,
				QRIS: 75000,
			},
		},
		daily: []domain.BookkeepingDailyRow{
			{
				Date:                 now.Format("2006-01-02"),
				TransactionCount:     4,
				GrossSales:           200000,
				Discount:             10000,
				Refunds:              15000,
				NetSales:             175000,
				EstimatedCOGS:        70000,
				EstimatedGrossProfit: 105000,
				CashSales:            100000,
				NonCashSales:         75000,
			},
		},
		dataset: &domain.BookkeepingExportDataset{
			Transactions: []domain.BookkeepingTransactionExportRow{
				{
					OccurredAt:    now,
					ReceiptCode:   "GNV-001",
					ShiftID:       "shift-1",
					CustomerName:  "Budi",
					PaymentMethod: "CASH",
					Status:        domain.TxStatusCompleted,
					Subtotal:      50000,
					Discount:      0,
					TotalAmount:   50000,
					EstimatedCOGS: 20000,
					ReturnState:   domain.ReturnStateNone,
				},
			},
		},
	}

	t.Run("Free plan clamps history_days_limit and blocks ExportExcel", func(t *testing.T) {
		freePolicy := &mockM6PolicyEngine{
			allowedFeatures: map[string]bool{"export_reports": false},
			numericLimits:   map[string]int64{"history_days_limit": 7},
		}
		svc := service.NewBookkeepingService(repo, outletRepo, bizRepo, freePolicy)

		tooOldStart := now.AddDate(0, 0, -30).Format("2006-01-02")
		today := now.Format("2006-01-02")

		res, err := svc.GetSummary(ctx, domain.BookkeepingFilter{
			BusinessID: bizID,
			OutletID:   outletID,
			StartDate:  tooOldStart,
			EndDate:    today,
		})
		if err != nil {
			t.Fatalf("unexpected GetSummary error: %v", err)
		}
		if !res.WasClamped || res.HistoryDaysLimit != 7 || res.CanExportExcel {
			t.Fatalf("expected clamped=true limit=7 canExport=false, got clamped=%v limit=%d canExport=%v",
				res.WasClamped, res.HistoryDaysLimit, res.CanExportExcel)
		}
		if res.StartDate == tooOldStart || repo.lastFilter.StartDate != res.StartDate {
			t.Fatalf("expected StartDate clamped from %s, got %s", tooOldStart, res.StartDate)
		}

		if _, _, err := svc.ExportExcel(ctx, domain.BookkeepingFilter{
			BusinessID: bizID,
			OutletID:   outletID,
			StartDate:  res.StartDate,
			EndDate:    today,
		}); err == nil || !strings.Contains(err.Error(), "fitur ini tidak tersedia") {
			t.Fatalf("expected export_reports gate error, got %v", err)
		}
	})

	t.Run("Pro plan exports valid 6-sheet xlsx readable by excelize", func(t *testing.T) {
		proPolicy := &mockM6PolicyEngine{
			allowedFeatures: map[string]bool{"export_reports": true},
			numericLimits:   map[string]int64{"history_days_limit": -1},
		}
		svc := service.NewBookkeepingService(repo, outletRepo, bizRepo, proPolicy)

		today := now.Format("2006-01-02")
		data, filename, err := svc.ExportExcel(ctx, domain.BookkeepingFilter{
			BusinessID: bizID,
			OutletID:   outletID,
			StartDate:  today,
			EndDate:    today,
		})
		if err != nil {
			t.Fatalf("unexpected ExportExcel error: %v", err)
		}
		if !strings.HasSuffix(filename, ".xlsx") || len(data) == 0 {
			t.Fatalf("invalid excel filename/bytes: filename=%q len=%d", filename, len(data))
		}

		wb, err := excelize.OpenReader(bytes.NewReader(data))
		if err != nil {
			t.Fatalf("excelize.OpenReader failed on exported bytes: %v", err)
		}
		defer wb.Close()

		expectedSheets := []string{
			"Ringkasan Keuangan",
			"Rekap Harian",
			"Rincian Transaksi",
			"Retur & Refund",
			"Restock & Waste",
			"Rekap Shift",
		}
		for _, sheet := range expectedSheets {
			idx, err := wb.GetSheetIndex(sheet)
			if err != nil || idx < 0 {
				t.Fatalf("expected sheet %q in workbook, err=%v idx=%d", sheet, err, idx)
			}
		}

		titleCell, err := wb.GetCellValue("Ringkasan Keuangan", "A1")
		if err != nil || !strings.Contains(titleCell, "Warung Godinov") {
			t.Fatalf("unexpected A1 cell in Ringkasan Keuangan: val=%q err=%v", titleCell, err)
		}
		codeCell, err := wb.GetCellValue("Rincian Transaksi", "B2")
		if err != nil || codeCell != "GNV-001" {
			t.Fatalf("expected GNV-001 in Rincian Transaksi B2, got %q err=%v", codeCell, err)
		}
	})
}
