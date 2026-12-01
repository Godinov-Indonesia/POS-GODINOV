package unit

import (
	"context"
	"errors"
	"strings"
	"testing"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

func TestReceiptSettingsService_FreeAndProPlan(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-receipt-1"
	outlet1 := &domain.Outlet{
		ID:            "out-r-1",
		BusinessID:    bizID,
		Name:          "Outlet Utama",
		Address:       "Jl. Sudirman No. 1",
		ReceiptPrefix: "GNV",
	}
	outlet2 := &domain.Outlet{
		ID:            "out-r-2",
		BusinessID:    bizID,
		Name:          "Outlet Cabang",
		Address:       "Jl. Thamrin No. 2",
		ReceiptPrefix: "GNV",
	}

	outletRepo := &MockOutletRepository{outlets: []*domain.Outlet{outlet1, outlet2}}
	bizRepo := &MockBusinessRepository{businesses: []*domain.Business{{ID: bizID, Name: "Kopi Godinov"}}}
	txManager := database.NewMockTransactionManager()

	t.Run("Free plan allows prefix change but blocks custom template and watermark removal", func(t *testing.T) {
		freePolicy := &mockM6PolicyEngine{allowedFeatures: map[string]bool{}}
		svc := service.NewReceiptSettingsService(outletRepo, bizRepo, freePolicy, txManager, nil)

		// 1. Prefix update allowed on Free plan
		defTmpl := domain.DefaultReceiptTemplateConfig()
		res, err := svc.Update(ctx, bizID, outlet1.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix: "KOP1",
			Template:      &defTmpl,
		})
		if err != nil {
			t.Fatalf("expected prefix update on Free plan to succeed, got %v", err)
		}
		if res.ReceiptPrefix != "KOP1" {
			t.Fatalf("expected prefix KOP1, got %q", res.ReceiptPrefix)
		}
		if res.CanCustomizeReceipt {
			t.Fatal("expected CanCustomizeReceipt=false on Free plan")
		}
		if !res.EffectiveShowWatermark {
			t.Fatal("expected EffectiveShowWatermark=true on Free plan")
		}

		// 2. Custom template blocked on Free plan
		customTmpl := domain.DefaultReceiptTemplateConfig()
		customTmpl.HeaderTitle = "Header Kustom"
		if _, err := svc.Update(ctx, bizID, outlet1.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix: "KOP1",
			Template:      &customTmpl,
		}); !errors.Is(err, service.ErrReceiptFeatureLocked) {
			t.Fatalf("expected ErrReceiptFeatureLocked for custom template on Free, got %v", err)
		}

		// 3. Removing watermark blocked on Free plan
		noWatermark := domain.DefaultReceiptTemplateConfig()
		noWatermark.ShowWatermark = false
		if _, err := svc.Update(ctx, bizID, outlet1.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix: "KOP1",
			Template:      &noWatermark,
		}); !errors.Is(err, service.ErrReceiptFeatureLocked) {
			t.Fatalf("expected ErrReceiptFeatureLocked for ShowWatermark=false on Free, got %v", err)
		}
	})

	t.Run("Pro plan saves customization and downgrade falls back via EffectiveReceiptConfig", func(t *testing.T) {
		proPolicy := &mockM6PolicyEngine{
			allowedFeatures: map[string]bool{domain.FeatureCustomReceipt: true},
		}
		svc := service.NewReceiptSettingsService(outletRepo, bizRepo, proPolicy, txManager, nil)

		proTmpl := domain.DefaultReceiptTemplateConfig()
		proTmpl.ShowLogo = true
		proTmpl.LogoURL = "https://cdn.example.com/logo.png"
		proTmpl.HeaderTitle = "Kopi Nusantara"
		proTmpl.FooterText = "Terima kasih!"
		proTmpl.ShowWatermark = false

		res, err := svc.Update(ctx, bizID, outlet1.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix:     "KPN",
			Template:          &proTmpl,
			ApplyToAllOutlets: true,
		})
		if err != nil {
			t.Fatalf("expected Pro receipt update to succeed, got %v", err)
		}
		if !res.CanCustomizeReceipt || res.EffectiveShowWatermark {
			t.Fatalf("expected Pro custom receipt with watermark off, got canCustomize=%v showWatermark=%v",
				res.CanCustomizeReceipt, res.EffectiveShowWatermark)
		}
		if outlet2.ReceiptPrefix != "KPN" {
			t.Fatalf("expected ApplyToAllOutlets to update outlet2 prefix to KPN, got %q", outlet2.ReceiptPrefix)
		}

		// EffectiveReceiptConfig downgrade fallback preserves prefix, resets template & forces watermark
		effPrefix, effTmpl := domain.EffectiveReceiptConfig(outlet1.ReceiptPrefix, outlet1.ReceiptTemplate, false)
		if effPrefix != "KPN" {
			t.Fatalf("expected downgraded prefix KPN, got %q", effPrefix)
		}
		if !effTmpl.ShowWatermark || effTmpl.ShowLogo || effTmpl.HeaderTitle != "" || effTmpl.FooterText != "" {
			t.Fatalf("expected EffectiveReceiptConfig downgrade fallback to default template with watermark=true, got %+v", effTmpl)
		}

		// Pro restores saved template
		_, proRestored := domain.EffectiveReceiptConfig(outlet1.ReceiptPrefix, outlet1.ReceiptTemplate, true)
		if proRestored.ShowWatermark || !proRestored.ShowLogo || proRestored.HeaderTitle != "Kopi Nusantara" {
			t.Fatalf("expected Pro EffectiveReceiptConfig to restore saved template, got %+v", proRestored)
		}
	})
}

func TestReceiptSettingsService_Validation(t *testing.T) {
	ctx := context.Background()
	bizID := "biz-receipt-val"
	outlet := &domain.Outlet{
		ID:            "out-r-val",
		BusinessID:    bizID,
		Name:          "Outlet Validasi",
		ReceiptPrefix: "GNV",
	}
	outletRepo := &MockOutletRepository{outlets: []*domain.Outlet{outlet}}
	bizRepo := &MockBusinessRepository{businesses: []*domain.Business{{ID: bizID, Name: "Kopi Test"}}}
	proPolicy := &mockM6PolicyEngine{allowedFeatures: map[string]bool{domain.FeatureCustomReceipt: true}}
	svc := service.NewReceiptSettingsService(outletRepo, bizRepo, proPolicy, database.NewMockTransactionManager(), nil)

	invalidURLs := []string{
		"javascript:alert(1)",
		"http://example.com/a.png",
		"https://127.0.0.1/a.png",
		"https://localhost/a.png",
		"https://printer.local/a.png",
		"https://192.168.1.5/a.png",
		"https://169.254.169.254/a.png",
		"https://0.0.0.0/a.png",
		"https://[::1]/a.png",
		"https:///a.png",
		"https://example.com/" + strings.Repeat("a", 500),
	}
	for _, u := range invalidURLs {
		tmpl := domain.DefaultReceiptTemplateConfig()
		tmpl.LogoURL = u
		_, err := svc.Update(ctx, bizID, outlet.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix: "GNV",
			Template:      &tmpl,
		})
		if !errors.Is(err, service.ErrReceiptInvalidInput) {
			t.Fatalf("expected ErrReceiptInvalidInput for LogoURL=%q, got %v", u, err)
		}
	}

	validEmpty := domain.DefaultReceiptTemplateConfig()
	validEmpty.LogoURL = ""
	if _, err := svc.Update(ctx, bizID, outlet.ID, &domain.UpdateOutletReceiptSettingsRequest{
		ReceiptPrefix: "GNV",
		Template:      &validEmpty,
	}); err != nil {
		t.Fatalf("expected empty LogoURL to pass, got %v", err)
	}

	tooLongCases := []struct {
		name string
		edit func(t *domain.ReceiptTemplateConfig)
	}{
		{"HeaderTitle>80", func(c *domain.ReceiptTemplateConfig) { c.HeaderTitle = strings.Repeat("é", 81) }},
		{"HeaderSubtitle>120", func(c *domain.ReceiptTemplateConfig) { c.HeaderSubtitle = strings.Repeat("a", 121) }},
		{"PhoneOverride>32", func(c *domain.ReceiptTemplateConfig) { c.PhoneOverride = strings.Repeat("1", 33) }},
		{"HeaderNote>200", func(c *domain.ReceiptTemplateConfig) { c.HeaderNote = strings.Repeat("n", 201) }},
		{"FooterText>300", func(c *domain.ReceiptTemplateConfig) { c.FooterText = strings.Repeat("f", 301) }},
	}
	for _, tc := range tooLongCases {
		tmpl := domain.DefaultReceiptTemplateConfig()
		tc.edit(&tmpl)
		_, err := svc.Update(ctx, bizID, outlet.ID, &domain.UpdateOutletReceiptSettingsRequest{
			ReceiptPrefix: "GNV",
			Template:      &tmpl,
		})
		if !errors.Is(err, service.ErrReceiptInvalidInput) {
			t.Fatalf("expected ErrReceiptInvalidInput for %s, got %v", tc.name, err)
		}
	}

	maxOK := domain.DefaultReceiptTemplateConfig()
	maxOK.HeaderTitle = strings.Repeat("é", 80)
	maxOK.HeaderSubtitle = strings.Repeat("a", 120)
	maxOK.PhoneOverride = strings.Repeat("1", 32)
	maxOK.HeaderNote = strings.Repeat("n", 200)
	maxOK.FooterText = strings.Repeat("f", 300)
	if _, err := svc.Update(ctx, bizID, outlet.ID, &domain.UpdateOutletReceiptSettingsRequest{
		ReceiptPrefix: "GNV",
		Template:      &maxOK,
	}); err != nil {
		t.Fatalf("expected boundary rune lengths to pass, got %v", err)
	}
}
