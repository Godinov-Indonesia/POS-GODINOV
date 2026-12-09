package unit

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/adapter/payment"
	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/service"
)

type memPaymentGatewayRepo struct {
	configs map[string]*domain.PaymentGatewayConfig
	routes  map[string]*domain.PaymentWebhookRoute
	bizCfgs map[string]*domain.BusinessPaymentConfig
}

func newMemPaymentGatewayRepo() *memPaymentGatewayRepo {
	return &memPaymentGatewayRepo{
		configs: make(map[string]*domain.PaymentGatewayConfig),
		routes:  make(map[string]*domain.PaymentWebhookRoute),
		bizCfgs: make(map[string]*domain.BusinessPaymentConfig),
	}
}

func (m *memPaymentGatewayRepo) ListPlatformConfigs(_ context.Context, scope string) ([]*domain.PaymentGatewayConfig, error) {
	var out []*domain.PaymentGatewayConfig
	for _, c := range m.configs {
		if c.DeletedAt.Valid {
			continue
		}
		if scope != "" && c.Scope != scope {
			continue
		}
		cp := *c
		out = append(out, &cp)
	}
	return out, nil
}

func (m *memPaymentGatewayRepo) GetConfigByID(_ context.Context, id string, includeDeleted bool) (*domain.PaymentGatewayConfig, error) {
	c, ok := m.configs[id]
	if !ok || (!includeDeleted && c.DeletedAt.Valid) {
		return nil, domain.ErrPaymentGatewayNotFound
	}
	cp := *c
	return &cp, nil
}

func (m *memPaymentGatewayRepo) GetActivePlatformConfig(_ context.Context, scope string) (*domain.PaymentGatewayConfig, error) {
	for _, c := range m.configs {
		if !c.DeletedAt.Valid && c.IsActive && c.Scope == scope {
			cp := *c
			return &cp, nil
		}
	}
	return nil, domain.ErrPaymentGatewayNotConfigured
}

func (m *memPaymentGatewayRepo) CreateConfig(_ context.Context, cfg *domain.PaymentGatewayConfig) error {
	cp := *cfg
	m.configs[cfg.ID] = &cp
	return nil
}

func (m *memPaymentGatewayRepo) UpdateConfig(_ context.Context, cfg *domain.PaymentGatewayConfig) error {
	if _, ok := m.configs[cfg.ID]; !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	cp := *cfg
	m.configs[cfg.ID] = &cp
	return nil
}

func (m *memPaymentGatewayRepo) UpdateTestResult(_ context.Context, id, status string, errMsg *string, testedAt time.Time) error {
	c, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	c.LastTestedAt = &testedAt
	c.LastTestStatus = &status
	c.LastTestError = errMsg
	return nil
}

func (m *memPaymentGatewayRepo) ActivateConfig(_ context.Context, id string) error {
	target, ok := m.configs[id]
	if !ok || target.DeletedAt.Valid {
		return domain.ErrPaymentGatewayNotFound
	}
	for _, c := range m.configs {
		if c.Scope == target.Scope && !c.DeletedAt.Valid {
			c.IsActive = false
		}
	}
	target.IsActive = true
	return nil
}

func (m *memPaymentGatewayRepo) DeactivateConfig(_ context.Context, id string) error {
	c, ok := m.configs[id]
	if !ok || c.DeletedAt.Valid {
		return domain.ErrPaymentGatewayNotFound
	}
	c.IsActive = false
	return nil
}

func (m *memPaymentGatewayRepo) SoftDeleteConfig(_ context.Context, id string) error {
	c, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	c.IsActive = false
	c.DeletedAt = gorm.DeletedAt{Time: time.Now(), Valid: true}
	return nil
}

func (m *memPaymentGatewayRepo) UpsertWebhookRoute(_ context.Context, route *domain.PaymentWebhookRoute) error {
	cp := *route
	m.routes[route.GatewayReference] = &cp
	if route.ExternalID != "" {
		m.routes[route.ExternalID] = &cp
	}
	return nil
}

func (m *memPaymentGatewayRepo) GetWebhookRouteByRef(_ context.Context, ref string) (*domain.PaymentWebhookRoute, error) {
	r, ok := m.routes[ref]
	if !ok {
		return nil, errors.New("route not found")
	}
	cp := *r
	return &cp, nil
}

func (m *memPaymentGatewayRepo) UpdateWebhookRouteStatus(_ context.Context, gatewayRef, status string) error {
	if r, ok := m.routes[gatewayRef]; ok {
		r.Status = status
	}
	return nil
}

func (m *memPaymentGatewayRepo) UpdateBusinessPaymentConfig(_ context.Context, businessID, mode string, subAccountID *string) error {
	m.bizCfgs[businessID] = &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: mode,
		XenditSubAccountID:  subAccountID,
	}
	return nil
}

func (m *memPaymentGatewayRepo) GetBusinessPaymentConfig(_ context.Context, businessID string) (*domain.BusinessPaymentConfig, error) {
	if cfg, ok := m.bizCfgs[businessID]; ok {
		cp := *cfg
		return &cp, nil
	}
	return &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: domain.MerchantPaymentModePlatformManaged,
	}, nil
}

func (m *memPaymentGatewayRepo) SaveBusinessXenditManagedAccount(_ context.Context, businessID, accountID, accountType, status, email string, invitedAt, syncedAt time.Time) error {
	id, st, em, inv, syn := accountID, status, email, invitedAt, syncedAt
	m.bizCfgs[businessID] = &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: domain.MerchantPaymentModePlatformManaged,
		XenditSubAccountID:  &id,
		XenditAccountType:   accountType,
		XenditAccountStatus: &st,
		XenditAccountEmail:  &em,
		XenditInvitedAt:     &inv,
		XenditSyncedAt:      &syn,
	}
	return nil
}

func (m *memPaymentGatewayRepo) UpdateBusinessXenditStatusBySubAccountID(_ context.Context, subAccountID, status string, syncedAt time.Time) error {
	for _, cfg := range m.bizCfgs {
		if cfg.XenditSubAccountID != nil && *cfg.XenditSubAccountID == subAccountID {
			st, syn := status, syncedAt
			cfg.XenditAccountStatus = &st
			cfg.XenditSyncedAt = &syn
		}
	}
	return nil
}

type stubProviderDriver struct {
	provider        string
	testErr         error
	statusByRef     map[string]string
	lastCheckKey    string
	lastVerifiedKey string
}

func (d *stubProviderDriver) TestConnection(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials) error {
	return d.testErr
}

func (d *stubProviderDriver) CreateSubscriptionInvoice(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, inv *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error) {
	exp := time.Now().Add(24 * time.Hour)
	return &domain.CheckoutResponse{
		GatewayReference: d.provider + "-INV-" + inv.InvoiceNumber,
		PaymentURL:       "https://pay.example.test/" + inv.InvoiceNumber,
		ExpiredAt:        &exp,
	}, nil
}

func (d *stubProviderDriver) GenerateDynamicQRIS(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, req *domain.QRISRequest) (*domain.QRISResponse, error) {
	return &domain.QRISResponse{
		TransactionID:    req.TransactionID,
		GatewayReference: d.provider + "-QR-" + req.TransactionID,
		QRPayload:        "000201010212" + d.provider,
		ExpiredAt:        time.Now().Add(15 * time.Minute),
	}, nil
}

func (d *stubProviderDriver) CheckPaymentStatus(_ context.Context, _ string, creds *domain.PaymentGatewayCredentials, referenceID string) (*domain.PaymentStatusResult, error) {
	if creds.SecretKey != "" {
		d.lastCheckKey = creds.SecretKey
	} else {
		d.lastCheckKey = creds.ServerKey
	}
	st := d.statusByRef[referenceID]
	if st == "" {
		st = "PENDING"
	}
	return &domain.PaymentStatusResult{ReferenceID: referenceID, Status: st}, nil
}

func (d *stubProviderDriver) CancelPayment(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, _ string) error {
	return nil
}

func (d *stubProviderDriver) VerifyWebhookSignature(_ string, creds *domain.PaymentGatewayCredentials, r *http.Request) (*domain.PaymentHubWebhookPayload, error) {
	expectedToken := creds.WebhookToken
	if expectedToken == "" {
		expectedToken = creds.ServerKey
	}
	if r.Header.Get("X-Test-Token") != expectedToken {
		return nil, errors.New("invalid webhook signature")
	}
	d.lastVerifiedKey = expectedToken
	var p domain.PaymentHubWebhookPayload
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		return nil, err
	}
	return &p, nil
}

func newTestSecretBox(t *testing.T) *crypto.SecretBox {
	t.Helper()
	box, err := crypto.NewSecretBox([]byte("0123456789abcdef0123456789abcdef"))
	if err != nil {
		t.Fatalf("failed to create SecretBox: %v", err)
	}
	return box
}

func TestDynamicPaymentRouter_AntiPutusSwitchProvider(t *testing.T) {
	ctx := context.Background()
	repo := newMemPaymentGatewayRepo()
	box := newTestSecretBox(t)

	xenditDrv := &stubProviderDriver{
		provider:    domain.PaymentProviderXendit,
		statusByRef: map[string]string{"XENDIT-INV-INV-001": "PAID"},
	}
	midtransDrv := &stubProviderDriver{
		provider:    domain.PaymentProviderMidtrans,
		statusByRef: map[string]string{"MIDTRANS-INV-INV-002": "PENDING"},
	}

	router := payment.NewDynamicPaymentRouterWithDrivers(repo, box, map[string]payment.ProviderDriver{
		domain.PaymentProviderXendit:   xenditDrv,
		domain.PaymentProviderMidtrans: midtransDrv,
	})
	pgSvc := service.NewPaymentGatewayService(repo, nil, box, router, "https://api.godinov.test")

	// 1. Create, test, and activate Xendit (Config A) for SAAS_BILLING
	cfgA, err := pgSvc.CreatePlatformConfig(ctx, "admin-1", &domain.CreatePaymentGatewayRequest{
		Name:        "Xendit SaaS Sandbox",
		Provider:    domain.PaymentProviderXendit,
		Environment: domain.PaymentEnvSandbox,
		Scope:       domain.PaymentScopeSaaSBilling,
		Credentials: domain.PaymentGatewayCredentials{
			SecretKey:    "xnd_development_secret_alpha_1234",
			WebhookToken: "whsec_alpha_token",
		},
	})
	if err != nil {
		t.Fatalf("create config A failed: %v", err)
	}
	if _, err := pgSvc.TestPlatformConfig(ctx, cfgA.ID); err != nil {
		t.Fatalf("test config A failed: %v", err)
	}
	if _, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", cfgA.ID); err != nil {
		t.Fatalf("activate config A failed: %v", err)
	}

	// 2. Create invoice while Xendit is active
	invA, err := router.CreateSubscriptionInvoice(ctx, &domain.SubscriptionInvoiceRequest{
		InvoiceID:     "inv-id-1",
		InvoiceNumber: "INV-001",
		BusinessID:    "biz-1",
		TotalMinor:    11100000,
	})
	if err != nil {
		t.Fatalf("create invoice A failed: %v", err)
	}
	if invA.GatewayConfigID != cfgA.ID || invA.Provider != domain.PaymentProviderXendit {
		t.Fatalf("expected invoice A routed to Xendit config A, got %+v", invA)
	}

	// 3. Switch provider to Midtrans (Config B), then soft-delete old Config A
	cfgB, err := pgSvc.CreatePlatformConfig(ctx, "admin-1", &domain.CreatePaymentGatewayRequest{
		Name:        "Midtrans SaaS Sandbox",
		Provider:    domain.PaymentProviderMidtrans,
		Environment: domain.PaymentEnvSandbox,
		Scope:       domain.PaymentScopeSaaSBilling,
		Credentials: domain.PaymentGatewayCredentials{
			ServerKey: "SB-Mid-server-beta_987654321",
		},
	})
	if err != nil {
		t.Fatalf("create config B failed: %v", err)
	}
	if _, err := pgSvc.TestPlatformConfig(ctx, cfgB.ID); err != nil {
		t.Fatalf("test config B failed: %v", err)
	}
	if _, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", cfgB.ID); err != nil {
		t.Fatalf("activate config B failed: %v", err)
	}
	// Config A is now inactive; soft-delete it to verify anti-putus retention
	if err := pgSvc.DeletePlatformConfig(ctx, "admin-1", cfgA.ID); err != nil {
		t.Fatalf("soft-delete inactive config A failed: %v", err)
	}

	// 4. New checkout routes to Midtrans (Config B)
	invB, err := router.CreateSubscriptionInvoice(ctx, &domain.SubscriptionInvoiceRequest{
		InvoiceID:     "inv-id-2",
		InvoiceNumber: "INV-002",
		BusinessID:    "biz-2",
		TotalMinor:    11100000,
	})
	if err != nil {
		t.Fatalf("create invoice B failed: %v", err)
	}
	if invB.GatewayConfigID != cfgB.ID || invB.Provider != domain.PaymentProviderMidtrans {
		t.Fatalf("expected invoice B routed to Midtrans config B, got %+v", invB)
	}

	// 5. Anti-putus: late webhook for deleted Config A STILL verifies using Config A's Xendit credentials
	whBody, _ := json.Marshal(domain.PaymentHubWebhookPayload{
		Event:       "payment.settled",
		ReferenceID: invA.GatewayReference,
		AmountMinor: 11100000,
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/"+cfgA.ID, bytes.NewReader(whBody))
	req.Header.Set("X-Test-Token", "whsec_alpha_token")
	parsed, err := router.VerifyWebhookForConfig(ctx, cfgA.ID, req)
	if err != nil {
		t.Fatalf("expected late webhook on soft-deleted config A to verify, got err: %v", err)
	}
	if parsed.GatewayConfigID != cfgA.ID || parsed.Provider != domain.PaymentProviderXendit || xenditDrv.lastVerifiedKey != "whsec_alpha_token" {
		t.Fatalf("unexpected verified payload: %+v", parsed)
	}

	// 6. Anti-putus: status polling for pending invoice A STILL checks via Xendit Config A
	st, err := router.CheckPaymentStatusWithConfig(ctx, cfgA.ID, invA.GatewayReference)
	if err != nil {
		t.Fatalf("expected CheckPaymentStatusWithConfig on soft-deleted config A to succeed, got %v", err)
	}
	if st.Status != "PAID" || xenditDrv.lastCheckKey != "xnd_development_secret_alpha_1234" {
		t.Fatalf("expected PAID via Xendit secret key, got status=%s key=%s", st.Status, xenditDrv.lastCheckKey)
	}

	// Route-based fallback without explicit configID also resolves Config A
	stByRoute, err := router.CheckPaymentStatus(ctx, invA.GatewayReference)
	if err != nil || stByRoute.Status != "PAID" {
		t.Fatalf("expected CheckPaymentStatus via webhook route lookup to return PAID, got st=%+v err=%v", stByRoute, err)
	}
}

func TestDynamicPaymentRouter_MerchantSubAccountAndDisabledGuards(t *testing.T) {
	ctx := context.Background()
	repo := newMemPaymentGatewayRepo()
	box := newTestSecretBox(t)
	xenditDrv := &stubProviderDriver{provider: domain.PaymentProviderXendit}
	router := payment.NewDynamicPaymentRouterWithDrivers(repo, box, map[string]payment.ProviderDriver{
		domain.PaymentProviderXendit: xenditDrv,
	})
	pgSvc := service.NewPaymentGatewayService(repo, nil, box, router, "https://api.godinov.test")

	cfg, err := pgSvc.CreatePlatformConfig(ctx, "admin-1", &domain.CreatePaymentGatewayRequest{
		Name:        "Xendit Merchant",
		Provider:    domain.PaymentProviderXendit,
		Environment: domain.PaymentEnvSandbox,
		Scope:       domain.PaymentScopeMerchantPayment,
		Credentials: domain.PaymentGatewayCredentials{
			SecretKey: "xnd_development_merchant_1234",
		},
	})
	if err != nil {
		t.Fatalf("create merchant config failed: %v", err)
	}
	if _, err := pgSvc.TestPlatformConfig(ctx, cfg.ID); err != nil {
		t.Fatalf("test merchant config failed: %v", err)
	}
	if _, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", cfg.ID); err != nil {
		t.Fatalf("activate merchant config failed: %v", err)
	}

	// Missing Xendit sub-account must fail closed
	if _, err := router.GenerateDynamicQRIS(ctx, &domain.QRISRequest{
		TransactionID: "trx-1", BusinessID: "biz-no-sub", OutletID: "out-1", AmountMinor: 2500000,
	}); !errors.Is(err, domain.ErrMerchantSubAccountMissing) {
		t.Fatalf("expected ErrMerchantSubAccountMissing, got %v", err)
	}

	// Disabled merchant payment mode must fail closed
	if _, err := pgSvc.UpdateBusinessPaymentConfig(ctx, "admin-1", "biz-disabled", &domain.UpdateBusinessPaymentConfigRequest{
		MerchantPaymentMode: domain.MerchantPaymentModeDisabled,
	}); err != nil {
		t.Fatalf("update business payment config failed: %v", err)
	}
	if _, err := router.GenerateDynamicQRIS(ctx, &domain.QRISRequest{
		TransactionID: "trx-2", BusinessID: "biz-disabled", OutletID: "out-1", AmountMinor: 2500000,
	}); !errors.Is(err, domain.ErrMerchantPaymentDisabled) {
		t.Fatalf("expected ErrMerchantPaymentDisabled, got %v", err)
	}

	// Configured sub-account succeeds and records webhook route
	subAcct := "64a1b2c3d4e5f60001"
	if _, err := pgSvc.UpdateBusinessPaymentConfig(ctx, "admin-1", "biz-ok", &domain.UpdateBusinessPaymentConfigRequest{
		MerchantPaymentMode: domain.MerchantPaymentModePlatformManaged,
		XenditSubAccountID:  &subAcct,
	}); err != nil {
		t.Fatalf("update business payment config failed: %v", err)
	}
	qrisResp, err := router.GenerateDynamicQRIS(ctx, &domain.QRISRequest{
		TransactionID: "trx-3", BusinessID: "biz-ok", OutletID: "out-1", AmountMinor: 2500000,
		EntityType: domain.WebhookEntityPosQRIS, EntityID: "intent-3",
	})
	if err != nil {
		t.Fatalf("expected QRIS generation to succeed, got %v", err)
	}
	route, err := repo.GetWebhookRouteByRef(ctx, qrisResp.GatewayReference)
	if err != nil || route.EntityType != domain.WebhookEntityPosQRIS || route.GatewayConfigID != cfg.ID {
		t.Fatalf("expected POS_QRIS webhook route saved, got route=%+v err=%v", route, err)
	}
}

func TestPaymentGatewayService_LifecycleAndSecretPreservation(t *testing.T) {
	ctx := context.Background()
	repo := newMemPaymentGatewayRepo()
	box := newTestSecretBox(t)
	xenditDrv := &stubProviderDriver{provider: domain.PaymentProviderXendit}
	router := payment.NewDynamicPaymentRouterWithDrivers(repo, box, map[string]payment.ProviderDriver{
		domain.PaymentProviderXendit: xenditDrv,
	})
	pgSvc := service.NewPaymentGatewayService(repo, nil, box, router, "https://api.godinov.test")

	// 1. Create config
	created, err := pgSvc.CreatePlatformConfig(ctx, "admin-1", &domain.CreatePaymentGatewayRequest{
		Name:        "Xendit Billing",
		Provider:    domain.PaymentProviderXendit,
		Environment: domain.PaymentEnvSandbox,
		Scope:       domain.PaymentScopeSaaSBilling,
		Credentials: domain.PaymentGatewayCredentials{
			SecretKey:    "xnd_development_original_secret_9999",
			WebhookToken: "whsec_original_token",
		},
	})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}
	if !strings.HasSuffix(created.WebhookURL, "/v1/webhooks/payment/"+created.ID) {
		t.Fatalf("unexpected webhook URL: %s", created.WebhookURL)
	}
	if created.IsActive {
		t.Fatal("newly created config must start inactive")
	}

	// 2. Activate before test -> blocked
	if _, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", created.ID); !errors.Is(err, domain.ErrPaymentGatewayTestRequired) {
		t.Fatalf("expected ErrPaymentGatewayTestRequired before test, got %v", err)
	}

	// 3. Failed test still blocks activation
	xenditDrv.testErr = errors.New("401 unauthorized")
	failedDTO, err := pgSvc.TestPlatformConfig(ctx, created.ID)
	if err != nil {
		t.Fatalf("TestPlatformConfig returned unexpected error: %v", err)
	}
	if failedDTO.LastTestStatus == nil || *failedDTO.LastTestStatus != domain.PaymentTestStatusFailed {
		t.Fatalf("expected FAILED test status, got %+v", failedDTO.LastTestStatus)
	}
	if _, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", created.ID); !errors.Is(err, domain.ErrPaymentGatewayTestRequired) {
		t.Fatalf("expected ErrPaymentGatewayTestRequired after failed test, got %v", err)
	}

	// 4. Passing test unlocks activation
	xenditDrv.testErr = nil
	okDTO, err := pgSvc.TestPlatformConfig(ctx, created.ID)
	if err != nil || okDTO.LastTestStatus == nil || *okDTO.LastTestStatus != domain.PaymentTestStatusOK {
		t.Fatalf("expected OK test status, got dto=%+v err=%v", okDTO, err)
	}
	activeDTO, err := pgSvc.ActivatePlatformConfig(ctx, "admin-1", created.ID)
	if err != nil || !activeDTO.IsActive {
		t.Fatalf("expected activation to succeed, got dto=%+v err=%v", activeDTO, err)
	}

	// 5. Deleting active config is blocked
	if err := pgSvc.DeletePlatformConfig(ctx, "admin-1", created.ID); !errors.Is(err, domain.ErrPaymentGatewayActiveDelete) {
		t.Fatalf("expected ErrPaymentGatewayActiveDelete, got %v", err)
	}

	// 6. Partial update (name + webhook_token only) preserves existing secret_key and clears test status
	newName := "Xendit Billing Renamed"
	updatedDTO, err := pgSvc.UpdatePlatformConfig(ctx, "admin-1", created.ID, &domain.UpdatePaymentGatewayRequest{
		Name: &newName,
		Credentials: &domain.PaymentGatewayCredentials{
			WebhookToken: "whsec_rotated_token",
		},
	})
	if err != nil {
		t.Fatalf("partial update failed: %v", err)
	}
	if updatedDTO.Name != newName {
		t.Fatalf("expected updated name %q, got %q", newName, updatedDTO.Name)
	}
	if updatedDTO.LastTestStatus != nil {
		t.Fatalf("expected LastTestStatus cleared after credential change, got %v", *updatedDTO.LastTestStatus)
	}

	// Verify secret_key was preserved while webhook_token rotated
	_, decryptedCreds, err := router.ResolveConfigByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("resolve decrypted creds failed: %v", err)
	}
	if decryptedCreds.SecretKey != "xnd_development_original_secret_9999" {
		t.Fatalf("expected original secret_key preserved, got %q", decryptedCreds.SecretKey)
	}
	if decryptedCreds.WebhookToken != "whsec_rotated_token" {
		t.Fatalf("expected rotated webhook_token, got %q", decryptedCreds.WebhookToken)
	}

	// 7. Deactivate then delete succeeds
	if _, err := pgSvc.DeactivatePlatformConfig(ctx, "admin-1", created.ID); err != nil {
		t.Fatalf("deactivate failed: %v", err)
	}
	if err := pgSvc.DeletePlatformConfig(ctx, "admin-1", created.ID); err != nil {
		t.Fatalf("delete inactive config failed: %v", err)
	}
}
