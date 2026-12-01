package unit

import (
	"context"
	"testing"
	"time"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type mockRestockRecRepo struct {
	latestShift *domain.RestockShiftMeta
	deductions  []domain.RestockMaterialDeduction
}

func (m *mockRestockRecRepo) GetShiftByID(_ context.Context, _, _, _ string) (*domain.RestockShiftMeta, error) {
	return m.latestShift, nil
}

func (m *mockRestockRecRepo) ListClosedShiftsByDateRange(_ context.Context, _, _, _, _ string) ([]domain.RestockShiftMeta, error) {
	if m.latestShift == nil {
		return nil, nil
	}
	return []domain.RestockShiftMeta{*m.latestShift}, nil
}

func (m *mockRestockRecRepo) GetLatestClosedShift(_ context.Context, _, _ string) (*domain.RestockShiftMeta, error) {
	return m.latestShift, nil
}

func (m *mockRestockRecRepo) GetNetDeductedByShifts(_ context.Context, _, _ string, _ []string) ([]domain.RestockMaterialDeduction, error) {
	return m.deductions, nil
}

func TestRestockRecommendationService_ExcludesBelowPackageThreshold(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-rec-1"
	outletID := "out-rec-1"

	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID, Name: "Cabang Dago"}},
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{{ID: bizID, Name: "Kedai Kopi"}},
	}

	pkgQty1000 := 1000.0
	pkgUnitBox := "Karung"
	closedAt := time.Now().UTC()
	repo := &mockRestockRecRepo{
		latestShift: &domain.RestockShiftMeta{
			ID:             "shift-1",
			StaffName:      "Andi",
			ClientOpenedAt: closedAt.Add(-8 * time.Hour),
			ClientClosedAt: &closedAt,
		},
		deductions: []domain.RestockMaterialDeduction{
			{
				// Strictly excluded: 999 < 1000
				RawMaterialID:      "rm-below",
				Name:               "Gula Aren",
				Unit:               "gram",
				PackageUnit:        &pkgUnitBox,
				QuantityPerPackage: &pkgQty1000,
				CostPerUnit:        30,
				DeductedBaseUnits:  999,
			},
			{
				// Included: 2500 >= 1000 -> 2 packages + 500 loose remainder
				RawMaterialID:       "rm-enough",
				Name:                "Biji Kopi",
				Unit:                "gram",
				PackageUnit:         &pkgUnitBox,
				QuantityPerPackage:  &pkgQty1000,
				CurrentPackageStock: 3,
				CurrentLooseStock:   250,
				CostPerUnit:         120,
				DeductedBaseUnits:   2500,
			},
			{
				// Strictly excluded when no package_qty (< 1 base unit)
				RawMaterialID:      "rm-loose-below",
				Name:               "Sirup Vanilla",
				Unit:               "liter",
				QuantityPerPackage: nil,
				CostPerUnit:        50000,
				DeductedBaseUnits:  0.75,
			},
		},
	}

	svc := service.NewRestockRecommendationService(repo, outletRepo, bizRepo)
	res, err := svc.GetRecommendations(ctx, domain.RestockRecommendationFilter{
		BusinessID: bizID,
		OutletID:   outletID,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if res.ExcludedBelowPackageCount != 2 {
		t.Fatalf("expected ExcludedBelowPackageCount=2, got %d", res.ExcludedBelowPackageCount)
	}
	if len(res.Items) != 1 {
		t.Fatalf("expected 1 recommended item, got %d", len(res.Items))
	}
	item := res.Items[0]
	if item.RawMaterialID != "rm-enough" || item.RecommendedPackages != 2 || item.RemainderLooseUnits != 500 {
		t.Fatalf("unexpected item recommendation: %+v", item)
	}
	if item.EstimatedPackageCost != 120000 || item.EstimatedTotalCost != 240000 || res.TotalEstimatedCost != 240000 {
		t.Fatalf("unexpected cost calculation: item=%+v total=%v", item, res.TotalEstimatedCost)
	}
}

func TestRestockRecommendationService_IEEE754Precision(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-rec-fp"
	outletID := "out-rec-fp"

	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID, Name: "Cabang Presisi"}},
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{{ID: bizID, Name: "Kedai Presisi"}},
	}

	qtyPerPkg := 0.1
	pkgUnit := "Botol"
	closedAt := time.Now().UTC()
	repo := &mockRestockRecRepo{
		latestShift: &domain.RestockShiftMeta{
			ID:             "shift-fp",
			StaffName:      "Budi",
			ClientOpenedAt: closedAt.Add(-4 * time.Hour),
			ClientClosedAt: &closedAt,
		},
		deductions: []domain.RestockMaterialDeduction{
			{
				RawMaterialID:      "rm-fp",
				Name:               "Esens Sirup",
				Unit:               "liter",
				PackageUnit:        &pkgUnit,
				QuantityPerPackage: &qtyPerPkg,
				CostPerUnit:        100000,
				DeductedBaseUnits:  0.3,
			},
		},
	}

	svc := service.NewRestockRecommendationService(repo, outletRepo, bizRepo)
	res, err := svc.GetRecommendations(ctx, domain.RestockRecommendationFilter{
		BusinessID: bizID,
		OutletID:   outletID,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Items) != 1 {
		t.Fatalf("expected 1 item, got %d (excluded=%d)", len(res.Items), res.ExcludedBelowPackageCount)
	}
	item := res.Items[0]
	if item.RecommendedPackages != 3 {
		t.Fatalf("expected RecommendedPackages=3 for 0.3/0.1, got %d", item.RecommendedPackages)
	}
	if item.RemainderLooseUnits != 0 {
		t.Fatalf("expected RemainderLooseUnits=0, got %v", item.RemainderLooseUnits)
	}
}
