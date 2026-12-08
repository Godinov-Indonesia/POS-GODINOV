package unit

import (
	"context"
	"testing"
	"time"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type mockRestockRecRepo struct {
	latestShift            *domain.RestockShiftMeta
	deductions             []domain.RestockMaterialDeduction
	sinceLastRestock       []domain.RestockMaterialDeduction
	calledByShifts         bool
	calledSinceLastRestock bool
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
	m.calledByShifts = true
	return m.deductions, nil
}

func (m *mockRestockRecRepo) GetNetDeductedSinceLastRestock(_ context.Context, _, _ string, _ time.Time) ([]domain.RestockMaterialDeduction, error) {
	m.calledSinceLastRestock = true
	if m.sinceLastRestock != nil {
		return m.sinceLastRestock, nil
	}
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
				SoldBaseUnits:       2600,
				WastedBaseUnits:     100,
				ReturnedBaseUnits:   200,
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
		ShiftID:    "shift-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Mode != domain.RestockModeShift {
		t.Fatalf("expected mode=%q, got %q", domain.RestockModeShift, res.Mode)
	}
	if !repo.calledByShifts || repo.calledSinceLastRestock {
		t.Fatalf("expected GetNetDeductedByShifts only, got byShifts=%v sinceLastRestock=%v", repo.calledByShifts, repo.calledSinceLastRestock)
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
	if item.SoldBaseUnits != 2600 || item.WastedBaseUnits != 100 || item.ReturnedBaseUnits != 200 {
		t.Fatalf("unexpected breakdown: %+v", item)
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
		ShiftID:    "shift-fp",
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

func TestRestockRecommendationService_DefaultSinceLastRestockSmartMode(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-smart-1"
	outletID := "out-smart-1"

	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID, Name: "Cabang Pusat"}},
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{{ID: bizID, Name: "Kopi Pintar"}},
	}

	qty1000 := 1000.0
	pkgBox := "Karton"
	lastRestock := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
	supplierA := "PT Kopi Nusantara"
	supplierB := "CV Susu Segar"

	repo := &mockRestockRecRepo{
		sinceLastRestock: []domain.RestockMaterialDeduction{
			{
				// NORMAL (>5d): stock=10000, burn14d=14000 -> avgDaily=1000 -> days=10.0
				RawMaterialID:       "rm-normal",
				Name:                "Gula Pasir",
				Unit:                "gram",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 10,
				CurrentLooseStock:   0,
				CostPerUnit:         15,
				SoldBaseUnits:       3200,
				WastedBaseUnits:     300,
				ReturnedBaseUnits:   500,
				DeductedBaseUnits:   3000,
				LastRestockAt:       &lastRestock,
				LastSupplierName:    &supplierA,
				Burn14dBaseUnits:    14000,
			},
			{
				// CRITICAL (stock == 0, burn14d == 0 -> days=nil)
				RawMaterialID:       "rm-critical-zero",
				Name:                "Matcha Bubuk",
				Unit:                "gram",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 0,
				CurrentLooseStock:   0,
				CostPerUnit:         200,
				SoldBaseUnits:       1500,
				DeductedBaseUnits:   1500,
				Burn14dBaseUnits:    0,
			},
			{
				// SOON (<=5d): stock=4000, burn14d=14000 -> avgDaily=1000 -> days=4.0
				RawMaterialID:       "rm-soon",
				Name:                "Susu UHT",
				Unit:                "ml",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 4,
				CurrentLooseStock:   0,
				CostPerUnit:         20,
				SoldBaseUnits:       5000,
				WastedBaseUnits:     500,
				ReturnedBaseUnits:   0,
				DeductedBaseUnits:   5500,
				LastRestockAt:       &lastRestock,
				LastSupplierName:    &supplierB,
				Burn14dBaseUnits:    14000,
			},
			{
				// CRITICAL (<=2d): stock=1500, burn14d=14000 -> avgDaily=1000 -> days=1.5
				RawMaterialID:       "rm-critical-burn",
				Name:                "Espresso Blend",
				Unit:                "gram",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 1,
				CurrentLooseStock:   500,
				CostPerUnit:         150,
				SoldBaseUnits:       2100,
				WastedBaseUnits:     200,
				ReturnedBaseUnits:   100,
				DeductedBaseUnits:   2200,
				LastRestockAt:       &lastRestock,
				LastSupplierName:    &supplierA,
				Burn14dBaseUnits:    14000,
			},
			{
				// NORMAL (burn14d == 0 -> days=nil, stock > 0 -> sorted after non-nil NORMAL)
				RawMaterialID:       "rm-normal-nil",
				Name:                "Cokelat Bubuk",
				Unit:                "gram",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 5,
				CurrentLooseStock:   0,
				CostPerUnit:         80,
				SoldBaseUnits:       1000,
				DeductedBaseUnits:   1000,
				Burn14dBaseUnits:    0,
			},
			{
				// Strictly excluded: usage since last restock (850) < quantity_per_package (1000)
				RawMaterialID:       "rm-below-pkg",
				Name:                "Sirup Hazelnut",
				Unit:                "ml",
				PackageUnit:         &pkgBox,
				QuantityPerPackage:  &qty1000,
				CurrentPackageStock: 0,
				CurrentLooseStock:   100,
				CostPerUnit:         50,
				SoldBaseUnits:       850,
				DeductedBaseUnits:   850,
				Burn14dBaseUnits:    7000,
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

	if !repo.calledSinceLastRestock || repo.calledByShifts {
		t.Fatalf("expected default mode to call GetNetDeductedSinceLastRestock only")
	}
	if res.Mode != domain.RestockModeSinceLastRestock {
		t.Fatalf("expected mode=%q, got %q", domain.RestockModeSinceLastRestock, res.Mode)
	}
	if res.ScopeLabel != "Sejak Restock Terakhir (Mode Cerdas)" {
		t.Fatalf("unexpected scope label: %q", res.ScopeLabel)
	}
	if res.ExcludedBelowPackageCount != 1 {
		t.Fatalf("expected ExcludedBelowPackageCount=1, got %d", res.ExcludedBelowPackageCount)
	}
	if res.CriticalCount != 2 || res.SoonCount != 1 {
		t.Fatalf("expected critical=2 soon=1, got critical=%d soon=%d", res.CriticalCount, res.SoonCount)
	}

	wantOrder := []string{
		"rm-critical-burn", // CRITICAL, days=1.5
		"rm-critical-zero", // CRITICAL, days=nil (nil last within CRITICAL)
		"rm-soon",          // SOON, days=4.0
		"rm-normal",        // NORMAL, days=10.0
		"rm-normal-nil",    // NORMAL, days=nil
	}
	if len(res.Items) != len(wantOrder) {
		t.Fatalf("expected %d items, got %d", len(wantOrder), len(res.Items))
	}
	for i, wantID := range wantOrder {
		if res.Items[i].RawMaterialID != wantID {
			t.Fatalf("item[%d] expected %s, got %s (urgency=%s, days=%v)", i, wantID, res.Items[i].RawMaterialID, res.Items[i].Urgency, res.Items[i].EstimatedDaysLeft)
		}
	}

	first := res.Items[0]
	if first.Urgency != domain.RestockUrgencyCritical || first.AvgDailyUsage != 1000 || first.EstimatedDaysLeft == nil || *first.EstimatedDaysLeft != 1.5 {
		t.Fatalf("unexpected smart metrics on first item: %+v", first)
	}
	if first.SoldBaseUnits != 2100 || first.WastedBaseUnits != 200 || first.ReturnedBaseUnits != 100 {
		t.Fatalf("unexpected breakdown on first item: %+v", first)
	}
	if first.LastRestockAt == nil || !first.LastRestockAt.Equal(lastRestock) {
		t.Fatalf("unexpected LastRestockAt: %v", first.LastRestockAt)
	}
	if first.LastSupplierName == nil || *first.LastSupplierName != supplierA {
		t.Fatalf("unexpected LastSupplierName: %v", first.LastSupplierName)
	}
	if res.Items[1].Urgency != domain.RestockUrgencyCritical || res.Items[1].EstimatedDaysLeft != nil {
		t.Fatalf("expected zero-stock item CRITICAL with nil days left, got %+v", res.Items[1])
	}
	if res.Items[2].Urgency != domain.RestockUrgencySoon || res.Items[2].EstimatedDaysLeft == nil || *res.Items[2].EstimatedDaysLeft != 4.0 {
		t.Fatalf("expected SOON item with days=4.0, got %+v", res.Items[2])
	}
	if res.Items[3].Urgency != domain.RestockUrgencyNormal || res.Items[3].EstimatedDaysLeft == nil || *res.Items[3].EstimatedDaysLeft != 10.0 {
		t.Fatalf("expected NORMAL item with days=10.0, got %+v", res.Items[3])
	}
}

func TestRestockRecommendationService_DateRangeAndExplicitShiftMode(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-compat-1"
	outletID := "out-compat-1"

	outletRepo := &MockOutletRepository{
		outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID, Name: "Cabang Compat"}},
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{{ID: bizID, Name: "Kedai Compat"}},
	}

	closedAt := time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC)
	repo := &mockRestockRecRepo{
		latestShift: &domain.RestockShiftMeta{
			ID:             "shift-compat",
			StaffName:      "Siti",
			ClientOpenedAt: closedAt.Add(-6 * time.Hour),
			ClientClosedAt: &closedAt,
		},
		deductions: []domain.RestockMaterialDeduction{
			{
				RawMaterialID:     "rm-1",
				Name:              "Es Batu",
				Unit:              "kg",
				CostPerUnit:       5000,
				SoldBaseUnits:     5,
				DeductedBaseUnits: 5,
			},
		},
	}

	svc := service.NewRestockRecommendationService(repo, outletRepo, bizRepo)

	resRange, err := svc.GetRecommendations(ctx, domain.RestockRecommendationFilter{
		BusinessID: bizID,
		OutletID:   outletID,
		StartDate:  "2026-12-01",
		EndDate:    "2026-12-08",
	})
	if err != nil {
		t.Fatalf("date range error: %v", err)
	}
	if resRange.Mode != domain.RestockModeShift || !repo.calledByShifts || repo.calledSinceLastRestock {
		t.Fatalf("expected date range to use shift mode, got mode=%q byShifts=%v sinceLastRestock=%v", resRange.Mode, repo.calledByShifts, repo.calledSinceLastRestock)
	}

	repo.calledByShifts = false
	repo.calledSinceLastRestock = false
	resShift, err := svc.GetRecommendations(ctx, domain.RestockRecommendationFilter{
		BusinessID: bizID,
		OutletID:   outletID,
		Mode:       domain.RestockModeShift,
	})
	if err != nil {
		t.Fatalf("explicit shift mode error: %v", err)
	}
	if resShift.Mode != domain.RestockModeShift || !repo.calledByShifts || repo.calledSinceLastRestock {
		t.Fatalf("expected explicit mode=shift to use latest closed shift, got mode=%q byShifts=%v sinceLastRestock=%v", resShift.Mode, repo.calledByShifts, repo.calledSinceLastRestock)
	}
}
