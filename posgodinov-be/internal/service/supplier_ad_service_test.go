package service_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type fakeSupplierAdRepo struct {
	mu      sync.Mutex
	ads     map[string]*domain.SupplierAd
	supRepo *fakeSupplierRepo
	dedup   map[string]bool
	seq     int
}

func newFakeSupplierAdRepo(supRepo *fakeSupplierRepo) *fakeSupplierAdRepo {
	return &fakeSupplierAdRepo{
		ads:     make(map[string]*domain.SupplierAd),
		supRepo: supRepo,
		dedup:   make(map[string]bool),
	}
}

func (r *fakeSupplierAdRepo) Create(_ context.Context, ad *domain.SupplierAd) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.seq++
	ad.ID = fmt.Sprintf("ad-%d", r.seq)
	cp := *ad
	r.ads[ad.ID] = &cp
	return nil
}

func (r *fakeSupplierAdRepo) FindByID(_ context.Context, id string) (*domain.SupplierAd, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	ad, ok := r.ads[id]
	if !ok {
		return nil, domain.ErrSupplierAdNotFound
	}
	cp := *ad
	return &cp, nil
}

func (r *fakeSupplierAdRepo) ListBySupplier(_ context.Context, supplierID string, _ domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []*domain.SupplierAd
	for _, ad := range r.ads {
		if ad.SupplierID == supplierID {
			cp := *ad
			out = append(out, &cp)
		}
	}
	return out, int64(len(out)), nil
}

func (r *fakeSupplierAdRepo) Update(_ context.Context, ad *domain.SupplierAd) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	cp := *ad
	r.ads[ad.ID] = &cp
	return nil
}

func (r *fakeSupplierAdRepo) SetActive(_ context.Context, id, supplierID string, isActive bool) (*domain.SupplierAd, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	ad, ok := r.ads[id]
	if !ok || ad.SupplierID != supplierID {
		return nil, domain.ErrSupplierAdNotFound
	}
	ad.IsActive = isActive
	cp := *ad
	return &cp, nil
}

func (r *fakeSupplierAdRepo) ListForLandlord(_ context.Context, _ domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []*domain.SupplierAd
	for _, ad := range r.ads {
		cp := *ad
		out = append(out, &cp)
	}
	return out, int64(len(out)), nil
}

func (r *fakeSupplierAdRepo) UpdateApprovalStatus(_ context.Context, id, status, reason, _ string) (*domain.SupplierAd, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	ad, ok := r.ads[id]
	if !ok {
		return nil, domain.ErrSupplierAdNotFound
	}
	ad.ApprovalStatus = status
	ad.RejectionReason = reason
	cp := *ad
	return &cp, nil
}

func (r *fakeSupplierAdRepo) ListActiveServingAds(_ context.Context, placements []string) ([]*domain.SupplierAd, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	allowed := make(map[string]bool, len(placements))
	for _, p := range placements {
		allowed[p] = true
	}
	var out []*domain.SupplierAd
	for _, ad := range r.ads {
		if !allowed[ad.Placement] || ad.ApprovalStatus != domain.AdStatusApproved || !ad.IsActive {
			continue
		}
		sup := r.supRepo.byID[ad.SupplierID]
		if sup == nil || sup.AdCreditBalance < int64(ad.CostPerClick) {
			continue
		}
		cp := *ad
		out = append(out, &cp)
	}
	return out, nil
}

func (r *fakeSupplierAdRepo) RecordBillableEventAtomic(ctx context.Context, adID, businessID, eventType string) (*domain.RecordAdEventResult, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	ad, ok := r.ads[adID]
	if !ok {
		return nil, domain.ErrSupplierAdNotFound
	}
	if ad.ApprovalStatus != domain.AdStatusApproved || !ad.IsActive {
		return &domain.RecordAdEventResult{Billed: false}, nil
	}

	// Hourly dedup key
	dedupKey := fmt.Sprintf("%s|%s|%s", adID, businessID, eventType)
	if r.dedup[dedupKey] {
		return &domain.RecordAdEventResult{Billed: false}, nil
	}

	cost := ad.CostPerImpression
	if eventType == domain.AdEventClick {
		cost = ad.CostPerClick
	}
	if ad.TotalBudgetCredits != nil && ad.SpentCredits+int64(cost) > *ad.TotalBudgetCredits {
		return &domain.RecordAdEventResult{Billed: false}, nil
	}

	_, rem, err := r.supRepo.AdjustCreditsAtomic(ctx, ad.SupplierID, -int64(cost), domain.CreditTxAdClick, "SUPPLIER_AD", &ad.ID, eventType, nil)
	if err != nil {
		return &domain.RecordAdEventResult{Billed: false}, nil
	}

	r.dedup[dedupKey] = true
	ad.SpentCredits += int64(cost)
	if eventType == domain.AdEventClick {
		ad.ClickCount++
	} else {
		ad.ImpressionCount++
	}
	return &domain.RecordAdEventResult{Billed: true, BilledCredits: cost, RemainingCredits: rem}, nil
}

func TestSupplierAdApprovalAndConcurrencyCreditsStress(t *testing.T) {
	ctx := context.Background()
	supRepo := newFakeSupplierRepo()
	prodRepo := newFakeSupplierProductRepo()
	adRepo := newFakeSupplierAdRepo(supRepo)

	sup := &domain.Supplier{
		ID:                 "sup-ad-1",
		Email:              "ads@example.com",
		CompanyName:        "PT Promo",
		VerificationStatus: domain.SupplierStatusVerified,
		AdCreditBalance:    25, // Cukup untuk tepat 5 klik (@5 credits)
	}
	_ = supRepo.Create(ctx, sup)

	// Produk belum disetujui -> tidak boleh diiklankan
	draftProd := &domain.SupplierProduct{
		SupplierID:     sup.ID,
		Name:           "Sirup Vanilla",
		UnitLabel:      "Botol",
		Price:          80000,
		ApprovalStatus: domain.SupplierProductStatusPendingApproval,
		IsActive:       true,
	}
	_ = prodRepo.Create(ctx, draftProd)

	svc := service.NewSupplierAdService(adRepo, supRepo, prodRepo, database.NewMockTransactionManager())

	now := time.Now()
	if _, err := svc.CreateAd(ctx, sup.ID, &domain.CreateSupplierAdRequest{
		SupplierProductID: draftProd.ID,
		Title:             "Promo Sirup",
		ImageURL:          "https://img.example.com/1.jpg",
		Placement:         domain.AdPlacementDashboardPopup,
		StartsAt:          now.Add(-time.Hour),
		EndsAt:            now.Add(24 * time.Hour),
	}); !errors.Is(err, domain.ErrSupplierAdProductNotApproved) {
		t.Fatalf("expected ErrSupplierAdProductNotApproved, got %v", err)
	}

	// Approve product -> create ad -> Landlord approves ad
	_, _ = prodRepo.UpdateApprovalStatus(ctx, draftProd.ID, domain.SupplierProductStatusApproved, "", "ll-1")
	ad, err := svc.CreateAd(ctx, sup.ID, &domain.CreateSupplierAdRequest{
		SupplierProductID: draftProd.ID,
		Title:             "Promo Sirup Murah",
		ImageURL:          "https://img.example.com/1.jpg",
		Placement:         domain.AdPlacementDashboardPopup,
		StartsAt:          now.Add(-time.Hour),
		EndsAt:            now.Add(24 * time.Hour),
	})
	if err != nil || ad.ApprovalStatus != domain.AdStatusPendingApproval {
		t.Fatalf("create ad failed: err=%v ad=%+v", err, ad)
	}
	ad, err = svc.ApproveAd(ctx, ad.ID, "ll-1")
	if err != nil || ad.ApprovalStatus != domain.AdStatusApproved {
		t.Fatalf("approve ad failed: err=%v", err)
	}

	// FREE tier campaign mapping check
	freeCampaigns, err := svc.ListActiveDashboardCampaignsForFreeTier(ctx)
	if err != nil || len(freeCampaigns) != 1 || freeCampaigns[0].ActionType != "SUPPLIER_PRODUCT_PO" || freeCampaigns[0].Format != "POPUP_MODAL" {
		t.Fatalf("unexpected free tier campaigns: err=%v list=%+v", err, freeCampaigns)
	}

	// CONCURRENCY STRESS TEST: 50 goroutines bersamaan (termasuk duplicate business_id)
	// Saldo awal = 25 credits, biaya klik = 5 credits -> MAKSIMAL 5 klik tertagih, saldo akhir HARUS == 0!
	var wg sync.WaitGroup
	var billedCount atomic.Int32
	for i := 0; i < 50; i++ {
		wg.Add(1)
		bizID := fmt.Sprintf("biz-%d", i%15) // 15 bisnis unik, masing-masing spam 3-4 request paralel
		go func(b string) {
			defer wg.Done()
			res, evErr := svc.RecordAdEvent(ctx, ad.ID, b, domain.AdEventClick)
			if evErr != nil {
				t.Errorf("record event error: %v", evErr)
				return
			}
			if res.Billed {
				billedCount.Add(1)
			}
		}(bizID)
	}
	wg.Wait()

	if billedCount.Load() != 5 {
		t.Fatalf("expected exactly 5 billed clicks for 25 credits, got %d", billedCount.Load())
	}
	freshSup, _ := supRepo.FindByID(ctx, sup.ID)
	if freshSup.AdCreditBalance != 0 {
		t.Fatalf("expected exact 0 remaining credits (never negative), got %d", freshSup.AdCreditBalance)
	}

	// Setelah saldo 0, iklan tidak boleh muncul lagi di serving list
	afterExhausted, _ := svc.ListActiveDashboardCampaignsForFreeTier(ctx)
	if len(afterExhausted) != 0 {
		t.Fatalf("expected 0 ads when credit balance exhausted, got %d", len(afterExhausted))
	}
}
