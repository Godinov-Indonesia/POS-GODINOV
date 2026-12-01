package unit

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

func TestPromoFixes_MaxDiscountZeroAndQuotaReactivation(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-promo-fix"
	outletID := "out-promo-fix"

	promoRepo := newMemPromoRepo()
	revRepo := &memPromoRevRepo{}
	outletRepo := &memOutletRepo{outlets: []*domain.Outlet{{ID: outletID, BusinessID: bizID}}}
	pe := &mockM6PolicyEngine{allowedFeatures: map[string]bool{domain.FeaturePromoEngine: true}}
	svc := service.NewPromoService(promoRepo, revRepo, outletRepo, nil, &memCatRepo{}, nil, nil, pe)

	t.Run("max_discount=0 does not zero out CODE percent promo", func(t *testing.T) {
		code := "NOLIMIT20"
		quota := 2
		created, err := svc.CreatePromo(ctx, bizID, &domain.CreatePromoRequest{
			Name:       "Diskon 20%",
			Type:       domain.PromoTypeCode,
			Code:       &code,
			Rule:       domain.JSONB(`{"discount_type":"PERCENT","value":20,"max_discount":0}`),
			Quota:      &quota,
			StartAt:    time.Now().Add(-time.Hour),
			ActiveDays: domain.ActiveDayAll,
		})
		if err != nil {
			t.Fatalf("CreatePromo failed: %v", err)
		}

		var parsedRule domain.PromoRuleCode
		if err := json.Unmarshal(created.Rule, &parsedRule); err != nil {
			t.Fatalf("failed to unmarshal normalized rule: %v", err)
		}
		if parsedRule.MaxDiscount != nil {
			t.Fatalf("expected max_discount=0 normalized to nil, got %v", *parsedRule.MaxDiscount)
		}

		p1 := "prod-1"
		items := []*domain.TransactionItem{{ID: "i1", ProductID: &p1, Quantity: 1, UnitPrice: 50000}}
		disc, apps := service.CalculatePromoDiscount(created, items, map[string]string{}, map[string]bool{})
		if disc != 10000 || apps != 1 {
			t.Fatalf("expected (10000, 1) with normalized rule, got (%v, %d)", disc, apps)
		}

		// Also verify raw un-normalized rule with max_discount: 0 directly in CalculatePromoDiscount
		rawZeroCap := &domain.Promo{
			Type: domain.PromoTypeCode,
			Rule: domain.JSONB(`{"discount_type":"PERCENT","value":20,"max_discount":0}`),
		}
		discRaw, appsRaw := service.CalculatePromoDiscount(rawZeroCap, items, map[string]string{}, map[string]bool{})
		if discRaw != 10000 || appsRaw != 1 {
			t.Fatalf("expected (10000, 1) for raw max_discount=0, got (%v, %d)", discRaw, appsRaw)
		}
	})

	t.Run("QUOTA_EXHAUSTED promo reactivates to ACTIVE when quota is raised", func(t *testing.T) {
		code := "QUOTATEST"
		quota1 := 1
		created, err := svc.CreatePromo(ctx, bizID, &domain.CreatePromoRequest{
			Name:       "Promo Kuota",
			Type:       domain.PromoTypeCode,
			Code:       &code,
			Rule:       domain.JSONB(`{"discount_type":"AMOUNT","value":5000}`),
			Quota:      &quota1,
			StartAt:    time.Now().Add(-time.Hour),
			ActiveDays: domain.ActiveDayAll,
		})
		if err != nil {
			t.Fatalf("CreatePromo failed: %v", err)
		}

		// Exhaust the quota
		if _, _, err := promoRepo.IncrementUsedCount(ctx, created.ID); err != nil {
			t.Fatalf("IncrementUsedCount failed: %v", err)
		}
		exhausted, _ := promoRepo.GetByID(ctx, bizID, created.ID)
		if exhausted.Status != domain.PromoStatusQuotaExhausted {
			t.Fatalf("expected status QUOTA_EXHAUSTED, got %s", exhausted.Status)
		}

		// Reactivating via UpdatePromoStatus without raising quota must fail
		if _, err := svc.UpdatePromoStatus(ctx, bizID, created.ID, domain.PromoStatusActive); !errors.Is(err, service.ErrPromoInvalidInput) {
			t.Fatalf("expected ErrPromoInvalidInput when reactivating exhausted promo, got %v", err)
		}

		// Raise quota to 5 -> reactivates to ACTIVE
		quota5 := 5
		updated, err := svc.UpdatePromo(ctx, bizID, created.ID, &domain.UpdatePromoRequest{
			Name:       "Promo Kuota",
			Code:       &code,
			Rule:       domain.JSONB(`{"discount_type":"AMOUNT","value":5000}`),
			Quota:      &quota5,
			StartAt:    created.StartAt,
			ActiveDays: domain.ActiveDayAll,
		})
		if err != nil {
			t.Fatalf("UpdatePromo failed: %v", err)
		}
		if updated.Status != domain.PromoStatusActive {
			t.Fatalf("expected reactivated status ACTIVE when quota raised > used_count, got %s", updated.Status)
		}
	})

	t.Run("AMOUNT CODE promo clears max_discount during normalization", func(t *testing.T) {
		code := "FLAT5K"
		created, err := svc.CreatePromo(ctx, bizID, &domain.CreatePromoRequest{
			Name:       "Diskon Nominal",
			Type:       domain.PromoTypeCode,
			Code:       &code,
			Rule:       domain.JSONB(`{"discount_type":"AMOUNT","value":5000,"max_discount":10000}`),
			StartAt:    time.Now().Add(-time.Hour),
			ActiveDays: domain.ActiveDayAll,
		})
		if err != nil {
			t.Fatalf("CreatePromo failed: %v", err)
		}
		var parsed domain.PromoRuleCode
		if err := json.Unmarshal(created.Rule, &parsed); err != nil {
			t.Fatalf("unmarshal failed: %v", err)
		}
		if parsed.MaxDiscount != nil {
			t.Fatalf("expected MaxDiscount cleared to nil for AMOUNT, got %v", *parsed.MaxDiscount)
		}
	})
}
