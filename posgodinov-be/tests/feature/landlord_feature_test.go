package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/handler"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/token"
)

type stubFeaturePGRepo struct {
	domain.PaymentGatewayRepository
	routes map[string]*domain.PaymentWebhookRoute
}

func (s *stubFeaturePGRepo) UpsertWebhookRoute(_ context.Context, r *domain.PaymentWebhookRoute) error {
	if s.routes == nil {
		s.routes = make(map[string]*domain.PaymentWebhookRoute)
	}
	cp := *r
	s.routes[r.GatewayReference] = &cp
	if r.ExternalID != "" {
		s.routes[r.ExternalID] = &cp
	}
	return nil
}

func (s *stubFeaturePGRepo) GetWebhookRouteByRef(_ context.Context, ref string) (*domain.PaymentWebhookRoute, error) {
	if r, ok := s.routes[ref]; ok {
		cp := *r
		return &cp, nil
	}
	return nil, errors.New("route not found")
}

func (s *stubFeaturePGRepo) UpdateWebhookRouteStatus(_ context.Context, gatewayRef, status string) error {
	if r, ok := s.routes[gatewayRef]; ok {
		r.Status = status
	}
	return nil
}

type stubFeaturePaymentRouter struct {
	configID string
	pgRepo   *stubFeaturePGRepo
}

func (s *stubFeaturePaymentRouter) GenerateDynamicQRIS(context.Context, *domain.QRISRequest) (*domain.QRISResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubFeaturePaymentRouter) CreateVirtualAccount(context.Context, *domain.VARequest) (*domain.VAResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubFeaturePaymentRouter) CheckPaymentStatus(_ context.Context, ref string) (*domain.PaymentStatusResult, error) {
	return &domain.PaymentStatusResult{ReferenceID: ref, Status: "PENDING"}, nil
}
func (s *stubFeaturePaymentRouter) CancelPayment(context.Context, string) error { return nil }
func (s *stubFeaturePaymentRouter) CreateSubscriptionInvoice(ctx context.Context, inv *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error) {
	exp := time.Now().Add(24 * time.Hour)
	ref := "GW-INV-" + inv.InvoiceNumber
	bizID := inv.BusinessID
	_ = s.pgRepo.UpsertWebhookRoute(ctx, &domain.PaymentWebhookRoute{
		GatewayReference:    ref,
		ExternalID:          inv.InvoiceNumber,
		GatewayConfigID:     s.configID,
		Scope:               domain.PaymentScopeSaaSBilling,
		EntityType:          domain.WebhookEntitySubscriptionInvoice,
		EntityID:            inv.InvoiceID,
		BusinessID:          &bizID,
		ExpectedAmountMinor: inv.TotalMinor,
		Status:              "PENDING",
	})
	return &domain.CheckoutResponse{
		GatewayReference: ref,
		GatewayConfigID:  s.configID,
		Provider:         domain.PaymentProviderXendit,
		PaymentURL:       "https://pay.godinov.test/invoice/" + inv.InvoiceNumber,
		ExpiredAt:        &exp,
	}, nil
}
func (s *stubFeaturePaymentRouter) CreateDisbursement(context.Context, *domain.DisbursementRequest) (*domain.DisbursementResponse, error) {
	return nil, errors.New("unsupported")
}
func (s *stubFeaturePaymentRouter) CheckDisbursementStatus(context.Context, string) (*domain.DisbursementResult, error) {
	return nil, errors.New("unsupported")
}
func (s *stubFeaturePaymentRouter) VerifyWebhookSignature(*http.Request) (*domain.PaymentHubWebhookPayload, error) {
	return nil, errors.New("unsupported")
}
func (s *stubFeaturePaymentRouter) VerifyWebhookForConfig(_ context.Context, configID string, r *http.Request) (*domain.PaymentHubWebhookPayload, error) {
	if configID != s.configID {
		return nil, domain.ErrPaymentGatewayNotFound
	}
	var p domain.PaymentHubWebhookPayload
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		return nil, err
	}
	p.GatewayConfigID = configID
	p.Provider = domain.PaymentProviderXendit
	return &p, nil
}
func (s *stubFeaturePaymentRouter) CheckPaymentStatusWithConfig(ctx context.Context, _ string, ref string) (*domain.PaymentStatusResult, error) {
	return s.CheckPaymentStatus(ctx, ref)
}
func (s *stubFeaturePaymentRouter) CancelPaymentWithConfig(context.Context, string, string) error {
	return nil
}
func (s *stubFeaturePaymentRouter) TestGatewayConfig(context.Context, *domain.PaymentGatewayConfig) error {
	return nil
}
func (s *stubFeaturePaymentRouter) CreateManagedSubAccount(_ context.Context, email, businessName string) (*domain.XenditSubAccountInfo, error) {
	return &domain.XenditSubAccountInfo{ID: "sub_stub_1", Type: domain.XenditAccountTypeManaged, Email: email, BusinessName: businessName, Status: domain.XenditStatusInvited}, nil
}
func (s *stubFeaturePaymentRouter) GetManagedSubAccount(_ context.Context, accountID string) (*domain.XenditSubAccountInfo, error) {
	return &domain.XenditSubAccountInfo{ID: accountID, Type: domain.XenditAccountTypeManaged, Status: domain.XenditStatusLive}, nil
}
func (s *stubFeaturePaymentRouter) InvalidateCache() {}

type mockFeatureLandlordRepo struct {
	users     []*domain.LandlordUser
	auditLogs []*domain.LandlordAuditLog
	subStatus map[string]string
	metrics   *domain.LandlordMetricsOverview
	saasRepo  *mockFeatureSaaSRepo
}

func (m *mockFeatureLandlordRepo) GetUserByEmail(ctx context.Context, email string) (*domain.LandlordUser, error) {
	for _, u := range m.users {
		if u.Email == email && u.IsActive {
			return u, nil
		}
	}
	return nil, errors.New("not found")
}

func (m *mockFeatureLandlordRepo) GetUserByID(ctx context.Context, id string) (*domain.LandlordUser, error) {
	for _, u := range m.users {
		if u.ID == id && u.IsActive {
			return u, nil
		}
	}
	return nil, errors.New("not found")
}

func (m *mockFeatureLandlordRepo) CreateAuditLog(ctx context.Context, log *domain.LandlordAuditLog) error {
	m.auditLogs = append(m.auditLogs, log)
	return nil
}

func (m *mockFeatureLandlordRepo) GetLandingSettings(ctx context.Context) ([]domain.LandingPageSetting, error) {
	return nil, nil
}

func (m *mockFeatureLandlordRepo) UpsertLandingSetting(ctx context.Context, setting *domain.LandingPageSetting) error {
	return nil
}

func (m *mockFeatureLandlordRepo) GetActiveHeroBanners(ctx context.Context) ([]domain.LandingHeroBanner, error) {
	return nil, nil
}

func (m *mockFeatureLandlordRepo) GetActiveFAQs(ctx context.Context) ([]domain.LandingFAQ, error) {
	return nil, nil
}

func (m *mockFeatureLandlordRepo) GetActiveAnnouncements(ctx context.Context) ([]domain.SystemAnnouncement, error) {
	return nil, nil
}

func (m *mockFeatureLandlordRepo) ListBusinesses(ctx context.Context, search, status, planID string, page, limit int) ([]*domain.BusinessWithSubscription, int64, error) {
	return nil, 0, nil
}

func (m *mockFeatureLandlordRepo) GetBusinessDetail(ctx context.Context, businessID string) (*domain.Business, *domain.Subscription, *domain.MerchantWallet, []domain.TenantFeatureOverride, error) {
	return nil, nil, nil, nil, nil
}

func (m *mockFeatureLandlordRepo) SetBusinessSubscriptionStatus(ctx context.Context, businessID string, status string) error {
	if m.subStatus == nil {
		m.subStatus = make(map[string]string)
	}
	m.subStatus[businessID] = status
	if m.saasRepo != nil && m.saasRepo.sub != nil && m.saasRepo.sub.BusinessID == businessID {
		m.saasRepo.sub.Status = status
	}
	return nil
}

func (m *mockFeatureLandlordRepo) GetMetricsOverview(ctx context.Context) (*domain.LandlordMetricsOverview, error) {
	return m.metrics, nil
}

func (m *mockFeatureLandlordRepo) ListAuditLogs(ctx context.Context, page, limit int) ([]domain.LandlordAuditLog, int64, error) {
	return nil, 0, nil
}

type mockFeatureSaaSRepo struct {
	sub       *domain.Subscription
	overrides []domain.TenantFeatureOverride
	campaigns []domain.SaaSCampaign
	wallet    *domain.MerchantWallet
	invoices  map[string]*domain.SubscriptionInvoice
	plans     map[string]*domain.Plan
}

func (m *mockFeatureSaaSRepo) ListFeatures(ctx context.Context) ([]domain.SaaSFeature, error) {
	return nil, nil
}

func (m *mockFeatureSaaSRepo) ListPlans(ctx context.Context, publicOnly bool) ([]domain.Plan, error) {
	return nil, nil
}

func (m *mockFeatureSaaSRepo) GetPlanByID(ctx context.Context, id string) (*domain.Plan, error) {
	if m.plans != nil {
		if p, ok := m.plans[id]; ok {
			return p, nil
		}
	}
	if m.sub != nil && m.sub.Plan != nil && m.sub.Plan.ID == id {
		return m.sub.Plan, nil
	}
	return nil, nil
}

func (m *mockFeatureSaaSRepo) GetPlanByCode(ctx context.Context, code string) (*domain.Plan, error) {
	if m.plans != nil {
		for _, p := range m.plans {
			if p.Code == code {
				return p, nil
			}
		}
	}
	if m.sub != nil && m.sub.Plan != nil && m.sub.Plan.Code == code {
		return m.sub.Plan, nil
	}
	return nil, nil
}

func (m *mockFeatureSaaSRepo) UpdatePlan(ctx context.Context, plan *domain.Plan) error {
	if m.plans == nil {
		m.plans = make(map[string]*domain.Plan)
	}
	m.plans[plan.ID] = plan
	return nil
}

func (m *mockFeatureSaaSRepo) UpdatePlanFeature(ctx context.Context, pf *domain.PlanFeature) error {
	if m.sub != nil && m.sub.Plan != nil && m.sub.Plan.ID == pf.PlanID {
		for i, f := range m.sub.Plan.Features {
			if f.FeatureKey == pf.FeatureKey {
				m.sub.Plan.Features[i].IsEnabled = pf.IsEnabled
				m.sub.Plan.Features[i].LimitValue = pf.LimitValue
				return nil
			}
		}
		m.sub.Plan.Features = append(m.sub.Plan.Features, *pf)
	}
	return nil
}

func (m *mockFeatureSaaSRepo) GetBusinessIDsByPlanID(ctx context.Context, planID string) ([]string, error) {
	if m.sub != nil && m.sub.Plan != nil && m.sub.Plan.ID == planID {
		return []string{m.sub.BusinessID}, nil
	}
	return nil, nil
}

func (m *mockFeatureSaaSRepo) GetSubscriptionByBusinessID(ctx context.Context, businessID string) (*domain.Subscription, error) {
	if m.sub != nil && m.plans != nil {
		if p, ok := m.plans[m.sub.PlanID]; ok {
			m.sub.Plan = p
		}
	}
	return m.sub, nil
}

func (m *mockFeatureSaaSRepo) CreateSubscription(ctx context.Context, sub *domain.Subscription) error {
	m.sub = sub
	return nil
}

func (m *mockFeatureSaaSRepo) UpdateSubscription(ctx context.Context, sub *domain.Subscription) error {
	m.sub = sub
	return nil
}

func (m *mockFeatureSaaSRepo) CreateSubscriptionLog(ctx context.Context, log *domain.SubscriptionLog) error {
	return nil
}

func (m *mockFeatureSaaSRepo) ListSubscriptionsExpiredBefore(ctx context.Context, t time.Time, status string) ([]*domain.Subscription, error) {
	if m.sub != nil && m.sub.Status == status && m.sub.ExpiresAt != nil && !m.sub.ExpiresAt.After(t) {
		return []*domain.Subscription{m.sub}, nil
	}
	return nil, nil
}

func (m *mockFeatureSaaSRepo) ListActiveOverrides(ctx context.Context, businessID string) ([]domain.TenantFeatureOverride, error) {
	return m.overrides, nil
}

func (m *mockFeatureSaaSRepo) CreateOverride(ctx context.Context, override *domain.TenantFeatureOverride) error {
	m.overrides = append(m.overrides, *override)
	return nil
}

func (m *mockFeatureSaaSRepo) DeleteOverride(ctx context.Context, id string) error {
	return nil
}

func (m *mockFeatureSaaSRepo) CreateWallet(ctx context.Context, wallet *domain.MerchantWallet) error {
	m.wallet = wallet
	return nil
}

func (m *mockFeatureSaaSRepo) GetWalletByBusinessID(ctx context.Context, businessID string) (*domain.MerchantWallet, error) {
	return m.wallet, nil
}

func (m *mockFeatureSaaSRepo) UpdateWallet(ctx context.Context, wallet *domain.MerchantWallet) error {
	m.wallet = wallet
	return nil
}

func (m *mockFeatureSaaSRepo) CreateInvoice(ctx context.Context, inv *domain.SubscriptionInvoice) error {
	if m.invoices == nil {
		m.invoices = make(map[string]*domain.SubscriptionInvoice)
	}
	m.invoices[inv.InvoiceNumber] = inv
	if inv.GatewayReference != "" {
		m.invoices[inv.GatewayReference] = inv
	}
	return nil
}

func (m *mockFeatureSaaSRepo) GetInvoiceByReference(ctx context.Context, gatewayRef string) (*domain.SubscriptionInvoice, error) {
	if m.invoices != nil {
		if inv, ok := m.invoices[gatewayRef]; ok {
			return inv, nil
		}
	}
	return nil, errors.New("invoice tidak ditemukan")
}

func (m *mockFeatureSaaSRepo) GetInvoiceByReferenceForUpdate(ctx context.Context, gatewayRef string) (*domain.SubscriptionInvoice, error) {
	return m.GetInvoiceByReference(ctx, gatewayRef)
}

func (m *mockFeatureSaaSRepo) ListInvoicesByBusinessID(ctx context.Context, businessID string) ([]domain.SubscriptionInvoice, error) {
	var out []domain.SubscriptionInvoice
	seen := make(map[string]bool)
	for _, inv := range m.invoices {
		if inv.BusinessID == businessID && !seen[inv.ID] {
			seen[inv.ID] = true
			out = append(out, *inv)
		}
	}
	return out, nil
}

func (m *mockFeatureSaaSRepo) GetInvoiceByNumber(ctx context.Context, businessID, invoiceNumber string) (*domain.SubscriptionInvoice, error) {
	if inv, ok := m.invoices[invoiceNumber]; ok && inv.BusinessID == businessID {
		return inv, nil
	}
	return nil, errors.New("invoice tidak ditemukan")
}

func (m *mockFeatureSaaSRepo) UpdateInvoiceStatus(ctx context.Context, id string, status string, paidAt *time.Time) error {
	if m.invoices != nil {
		for _, inv := range m.invoices {
			if inv.ID == id || inv.InvoiceNumber == id || inv.GatewayReference == id {
				inv.Status = status
				inv.PaidAt = paidAt
				return nil
			}
		}
	}
	return nil
}

func (m *mockFeatureSaaSRepo) ExpirePendingInvoicesBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	return 0, nil
}

func (m *mockFeatureSaaSRepo) ListActiveCampaigns(ctx context.Context, targetTier, placement string) ([]domain.SaaSCampaign, error) {
	return m.campaigns, nil
}

func (m *mockFeatureSaaSRepo) IncrementCampaignClick(ctx context.Context, id string) error {
	return nil
}

func (m *mockFeatureSaaSRepo) CreateCampaign(ctx context.Context, campaign *domain.SaaSCampaign) error {
	m.campaigns = append(m.campaigns, *campaign)
	return nil
}

func (m *mockFeatureSaaSRepo) GetCampaignByID(ctx context.Context, id string) (*domain.SaaSCampaign, error) {
	for _, c := range m.campaigns {
		if c.ID == id {
			return &c, nil
		}
	}
	return nil, nil
}

func (m *mockFeatureSaaSRepo) UpdateCampaign(ctx context.Context, campaign *domain.SaaSCampaign) error {
	for i, c := range m.campaigns {
		if c.ID == campaign.ID {
			m.campaigns[i] = *campaign
			return nil
		}
	}
	return nil
}

func (m *mockFeatureSaaSRepo) DeleteCampaign(ctx context.Context, id string) error {
	var filtered []domain.SaaSCampaign
	for _, c := range m.campaigns {
		if c.ID != id {
			filtered = append(filtered, c)
		}
	}
	m.campaigns = filtered
	return nil
}

type mockFeatureStaffRepo struct {
	staffs []*domain.Staff
}

func (m *mockFeatureStaffRepo) Create(ctx context.Context, staff *domain.Staff) error {
	m.staffs = append(m.staffs, staff)
	return nil
}

func (m *mockFeatureStaffRepo) GetByStaffIdentifier(ctx context.Context, outletID, staffIdentifier string) (*domain.Staff, error) {
	for _, s := range m.staffs {
		if s.OutletID == outletID && s.StaffIdentifier == staffIdentifier {
			return s, nil
		}
	}
	return nil, errors.New("not found")
}

func (m *mockFeatureStaffRepo) GetByID(ctx context.Context, id string) (*domain.Staff, error) {
	for _, s := range m.staffs {
		if s.ID == id {
			return s, nil
		}
	}
	return nil, errors.New("not found")
}

func (m *mockFeatureStaffRepo) GetAllByOutletID(ctx context.Context, outletID string) ([]*domain.Staff, error) {
	var list []*domain.Staff
	for _, s := range m.staffs {
		if s.OutletID == outletID {
			list = append(list, s)
		}
	}
	return list, nil
}

func (m *mockFeatureStaffRepo) GetAllByBusinessID(ctx context.Context, businessID string) ([]*domain.Staff, error) {
	return m.staffs, nil
}

func (m *mockFeatureStaffRepo) Update(ctx context.Context, staff *domain.Staff) error {
	for i, s := range m.staffs {
		if s.ID == staff.ID {
			m.staffs[i] = staff
			return nil
		}
	}
	return nil
}

func (m *mockFeatureStaffRepo) Delete(ctx context.Context, id string) error {
	return nil
}

func (m *mockFeatureStaffRepo) HasActiveShift(ctx context.Context, staffID string) (bool, error) {
	return false, nil
}

func setupLandlordFeatureTest(opts ...service.LandlordOption) (
	*http.ServeMux,
	token.TokenMaker,
	*mockFeatureLandlordRepo,
	*mockFeatureSaaSRepo,
	*MockBusinessRepository,
	*MockFeatureOutletRepository,
	domain.PolicyEngine,
) {
	tokenMaker, _ := token.NewPasetoMaker("01234567890123456789012345678901")

	passHash, _ := bcrypt.GenerateFromPassword([]byte("admin12345"), bcrypt.DefaultCost)
	adminUser := &domain.LandlordUser{
		ID:           "admin-1",
		Name:         "Super Admin",
		Email:        "admin@godinov.com",
		PasswordHash: string(passHash),
		Role:         "SUPERADMIN",
		IsActive:     true,
	}

	landlordRepo := &mockFeatureLandlordRepo{
		users: []*domain.LandlordUser{adminUser},
	}

	bizID := "b1"
	sub := &domain.Subscription{
		ID:         "sub-1",
		BusinessID: bizID,
		PlanID:     "plan_free",
		Status:     "ACTIVE",
		Plan: &domain.Plan{
			ID:   "plan_free",
			Code: "FREE",
			Name: "Free Tier",
			Features: []domain.PlanFeature{
				{FeatureKey: "max_outlets", LimitValue: 1, IsEnabled: true},
				{FeatureKey: "max_products", LimitValue: 50, IsEnabled: true},
				{FeatureKey: "staff_transfer", LimitValue: 0, IsEnabled: false},
			},
		},
	}

	saasRepo := &mockFeatureSaaSRepo{sub: sub}
	landlordRepo.saasRepo = saasRepo
	policyEngine := service.NewPolicyEngine(saasRepo)

	biz := &domain.Business{
		ID:             bizID,
		SerialBusiness: "POS01",
		Email:          "merchant@godinov.com",
		Name:           "Kopi Godinov",
		OwnerName:      "Budi",
	}
	bizRepo := &MockBusinessRepository{
		businesses: []*domain.Business{biz},
	}

	txManager := database.NewMockTransactionManager()
	pgRepo := &stubFeaturePGRepo{routes: make(map[string]*domain.PaymentWebhookRoute)}
	paymentRouter := &stubFeaturePaymentRouter{configID: "cfg-test-saas-1", pgRepo: pgRepo}
	allOpts := append([]service.LandlordOption{
		service.WithLandlordPaymentHub(paymentRouter),
		service.WithLandlordPaymentGatewayRepo(pgRepo),
		service.WithLandlordTxManager(txManager),
	}, opts...)
	landlordSvc := service.NewLandlordService(
		landlordRepo, saasRepo, bizRepo, tokenMaker, policyEngine,
		allOpts...,
	)
	landlordHandler := handler.NewLandlordHandler(landlordSvc)
	paymentWebhookHandler := handler.NewPaymentWebhookHandler(paymentRouter, pgRepo, landlordSvc, nil, nil)

	outletRepo := &MockFeatureOutletRepository{}
	outletSvc := service.NewOutletService(
		outletRepo, bizRepo, txManager,
		service.WithOutletPolicyEngine(policyEngine),
	)
	outletHandler := handler.NewOutletHandler(outletSvc)

	staffRepo := &mockFeatureStaffRepo{
		staffs: []*domain.Staff{
			{ID: "s1", OutletID: "o1", Name: "Staff 1", StaffIdentifier: "STF01"},
		},
	}
	staffSvc := service.NewStaffService(
		staffRepo, outletRepo,
		service.WithStaffPolicyEngine(policyEngine),
	)
	staffHandler := handler.NewStaffHandler(staffSvc)

	landlordMw := middleware.LandlordAuthMiddleware(tokenMaker)
	merchantMw := middleware.AuthMiddleware(tokenMaker, policyEngine)

	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/landlord/auth/login", landlordHandler.Login)
	mux.HandleFunc("GET /v1/landlord/auth/me", landlordMw(landlordHandler.GetMe))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/impersonate", landlordMw(landlordHandler.Impersonate))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/overrides", landlordMw(landlordHandler.CreateOverride))
	mux.HandleFunc("PUT /v1/landlord/plans/{id}", landlordMw(landlordHandler.UpdatePlan))
	mux.HandleFunc("PUT /v1/landlord/plans/{id}/features/{feature_key}", landlordMw(landlordHandler.UpdatePlanFeature))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/suspend", landlordMw(landlordHandler.SuspendBusiness))
	mux.HandleFunc("POST /v1/landlord/businesses/{id}/unsuspend", landlordMw(landlordHandler.UnsuspendBusiness))
	mux.HandleFunc("PUT /v1/landlord/businesses/{id}/subscription", landlordMw(landlordHandler.UpdateBusinessSubscription))
	mux.HandleFunc("POST /v1/landlord/campaigns", landlordMw(landlordHandler.CreateCampaign))
	mux.HandleFunc("GET /v1/landlord/audit-logs", landlordMw(landlordHandler.ListAuditLogs))
	mux.HandleFunc("GET /v1/landlord/businesses", landlordMw(landlordHandler.ListBusinesses))
	mux.HandleFunc("PUT /v1/landlord/landing/settings/{key}", landlordMw(landlordHandler.UpdateLandingSetting))
	mux.HandleFunc("POST /v1/landlord/landing/revalidate", landlordMw(landlordHandler.RevalidateLandingPage))

	mux.HandleFunc("GET /v1/business/outlets", merchantMw(outletHandler.GetAll))
	mux.HandleFunc("POST /v1/business/outlets", merchantMw(outletHandler.Register))
	mux.HandleFunc("GET /v1/business/subscription", merchantMw(landlordHandler.GetTenantSubscription))
	mux.HandleFunc("POST /v1/business/subscription/checkout", merchantMw(landlordHandler.CheckoutSubscription))
	mux.HandleFunc("POST /v1/business/staffs/{staff_id}/transfer", merchantMw(staffHandler.Transfer))
	mux.HandleFunc("POST /v1/webhooks/payment/{config_id}", paymentWebhookHandler.HandleWebhook)

	return mux, tokenMaker, landlordRepo, saasRepo, bizRepo, outletRepo, policyEngine
}

func TestFeature_LandlordLoginAndTokenIsolation(t *testing.T) {
	mux, tokenMaker, _, _, _, _, _ := setupLandlordFeatureTest()

	// 1. Sukses login admin
	loginBody, _ := json.Marshal(domain.LandlordLoginRequest{
		Email:    "admin@godinov.com",
		Password: "admin12345",
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/landlord/auth/login", bytes.NewBuffer(loginBody))
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for landlord login, got %d", rr.Code)
	}

	var loginResp struct {
		Data domain.LandlordLoginResponse `json:"data"`
	}
	_ = json.Unmarshal(rr.Body.Bytes(), &loginResp)
	landlordToken := loginResp.Data.AccessToken

	// 2. Akses /v1/landlord/auth/me menggunakan landlord token -> 200 OK
	meReq := httptest.NewRequest(http.MethodGet, "/v1/landlord/auth/me", nil)
	meReq.Header.Set("Authorization", "Bearer "+landlordToken)
	meRR := httptest.NewRecorder()
	mux.ServeHTTP(meRR, meReq)
	if meRR.Code != http.StatusOK {
		t.Fatalf("expected 200 OK accessing /v1/landlord/auth/me with landlord token, got %d", meRR.Code)
	}

	// 3. Akses /v1/landlord/auth/me menggunakan merchant access token -> 403 Forbidden
	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "b1",
		Email: "merchant@godinov.com",
		Type:  "access",
	}, time.Hour)

	badReq := httptest.NewRequest(http.MethodGet, "/v1/landlord/auth/me", nil)
	badReq.Header.Set("Authorization", "Bearer "+merchantToken)
	badRR := httptest.NewRecorder()
	mux.ServeHTTP(badRR, badReq)
	if badRR.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden when merchant accesses landlord route, got %d", badRR.Code)
	}

	// 4. Akses rute merchant dengan landlord token -> 401 Unauthorized (AuthMiddleware menolak tipe selain "access")
	merchantRouteReq := httptest.NewRequest(http.MethodGet, "/v1/business/subscription", nil)
	merchantRouteReq.Header.Set("Authorization", "Bearer "+landlordToken)
	merchantRouteRR := httptest.NewRecorder()
	mux.ServeHTTP(merchantRouteRR, merchantRouteReq)
	if merchantRouteRR.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized when landlord token accesses merchant route, got %d", merchantRouteRR.Code)
	}
}

func TestFeature_LandlordImpersonation(t *testing.T) {
	mux, tokenMaker, landlordRepo, _, _, _, _ := setupLandlordFeatureTest()

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	req := httptest.NewRequest(http.MethodPost, "/v1/landlord/businesses/b1/impersonate", nil)
	req.SetPathValue("id", "b1")
	req.Header.Set("Authorization", "Bearer "+landlordToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for impersonation, got %d: %s", rr.Code, rr.Body.String())
	}

	var resp struct {
		Data domain.ImpersonateResponse `json:"data"`
	}
	_ = json.Unmarshal(rr.Body.Bytes(), &resp)

	// Validasi token impersonasi
	payload, err := tokenMaker.VerifyToken(resp.Data.AccessToken)
	if err != nil {
		t.Fatalf("impersonation token failed verification: %v", err)
	}
	if payload.Type != "access" || !payload.IsImpersonated || payload.ImpersonatedBy != "admin-1" {
		t.Fatalf("invalid impersonation claims: Type=%s, IsImp=%v, ImpBy=%s", payload.Type, payload.IsImpersonated, payload.ImpersonatedBy)
	}

	if resp.Data.ImpersonationToken != resp.Data.AccessToken {
		t.Fatalf("expected impersonation_token to equal access_token")
	}
	if resp.Data.RefreshToken == "" {
		t.Fatalf("expected refresh_token to be populated")
	}
	if resp.Data.RedirectURL == "" {
		t.Fatalf("expected redirect_url to be populated")
	}

	// Validasi audit log tercatat
	if len(landlordRepo.auditLogs) == 0 {
		t.Fatal("expected audit log to be created for impersonation")
	}
	if landlordRepo.auditLogs[0].Action != "IMPERSONATE" || landlordRepo.auditLogs[0].TargetID != "b1" {
		t.Fatalf("unexpected audit log: %+v", landlordRepo.auditLogs[0])
	}
}

func TestFeature_QuotaEnforcement_OutletRegistration(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, _, policyEngine := setupLandlordFeatureTest()

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:         "b1",
		Email:      "merchant@godinov.com",
		Type:       "access",
		BusinessID: "b1",
	}, time.Hour)

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	// 1. Registrasi outlet pertama -> 201 Created (Batas Free Tier = 1)
	reqBody1, _ := json.Marshal(map[string]string{"name": "Outlet Pertama", "address": "Jl. Utama"})
	req1 := httptest.NewRequest(http.MethodPost, "/v1/business/outlets", bytes.NewBuffer(reqBody1))
	req1.Header.Set("Authorization", "Bearer "+merchantToken)
	rr1 := httptest.NewRecorder()
	mux.ServeHTTP(rr1, req1)

	if rr1.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for 1st outlet, got %d: %s", rr1.Code, rr1.Body.String())
	}

	// 2. Registrasi outlet kedua -> 403 Forbidden (Kuota terlampaui)
	reqBody2, _ := json.Marshal(map[string]string{"name": "Outlet Kedua", "address": "Jl. Cabang"})
	req2 := httptest.NewRequest(http.MethodPost, "/v1/business/outlets", bytes.NewBuffer(reqBody2))
	req2.Header.Set("Authorization", "Bearer "+merchantToken)
	rr2 := httptest.NewRecorder()
	mux.ServeHTTP(rr2, req2)

	if rr2.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for 2nd outlet on Free Tier, got %d: %s", rr2.Code, rr2.Body.String())
	}

	// 3. Landlord memberikan override ADD_LIMIT +1 untuk max_outlets
	addVal := int64(1)
	ovBody, _ := json.Marshal(domain.TenantFeatureOverride{
		FeatureKey:   "max_outlets",
		OverrideType: "ADD_LIMIT",
		ValueNumeric: &addVal,
	})
	ovReq := httptest.NewRequest(http.MethodPost, "/v1/landlord/businesses/b1/overrides", bytes.NewBuffer(ovBody))
	ovReq.SetPathValue("id", "b1")
	ovReq.Header.Set("Authorization", "Bearer "+landlordToken)
	ovRR := httptest.NewRecorder()
	mux.ServeHTTP(ovRR, ovReq)

	if ovRR.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for override, got %d: %s", ovRR.Code, ovRR.Body.String())
	}

	// Pastikan cache policy ter-update
	policyEngine.InvalidateCache("b1")
	_ = saasRepo

	// 4. Registrasi outlet kedua sekarang sukses -> 201 Created
	req3 := httptest.NewRequest(http.MethodPost, "/v1/business/outlets", bytes.NewBuffer(reqBody2))
	req3.Header.Set("Authorization", "Bearer "+merchantToken)
	rr3 := httptest.NewRecorder()
	mux.ServeHTTP(rr3, req3)

	if rr3.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for 2nd outlet after override, got %d: %s", rr3.Code, rr3.Body.String())
	}
}

func TestFeature_SuspendAndUnsuspendBusiness(t *testing.T) {
	mux, tokenMaker, _, _, _, _, _ := setupLandlordFeatureTest()

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:         "b1",
		Email:      "merchant@godinov.com",
		Type:       "access",
		BusinessID: "b1",
	}, time.Hour)

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	// 1. Suspend bisnis via landlord API
	suspendBody, _ := json.Marshal(map[string]string{"reason": "Pelanggaran ToS"})
	suspendReq := httptest.NewRequest(http.MethodPost, "/v1/landlord/businesses/b1/suspend", bytes.NewBuffer(suspendBody))
	suspendReq.SetPathValue("id", "b1")
	suspendReq.Header.Set("Authorization", "Bearer "+landlordToken)
	suspendRR := httptest.NewRecorder()
	mux.ServeHTTP(suspendRR, suspendReq)

	if suspendRR.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for suspend, got %d", suspendRR.Code)
	}

	// 2. Merchant mencoba membuat outlet -> Ditolak karena SUSPENDED (403)
	outletBody, _ := json.Marshal(map[string]string{"name": "Outlet Cabang", "address": "Jl. Baru"})
	actReq := httptest.NewRequest(http.MethodPost, "/v1/business/outlets", bytes.NewBuffer(outletBody))
	actReq.Header.Set("Authorization", "Bearer "+merchantToken)
	actRR := httptest.NewRecorder()
	mux.ServeHTTP(actRR, actReq)

	if actRR.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for action on SUSPENDED business, got %d", actRR.Code)
	}

	// 2b. Merchant mencoba GET /v1/business/outlets -> Ditolak oleh middleware karena SUSPENDED (403)
	getOutletsReq := httptest.NewRequest(http.MethodGet, "/v1/business/outlets", nil)
	getOutletsReq.Header.Set("Authorization", "Bearer "+merchantToken)
	getOutletsRR := httptest.NewRecorder()
	mux.ServeHTTP(getOutletsRR, getOutletsReq)

	if getOutletsRR.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden on GET /v1/business/outlets when SUSPENDED, got %d", getOutletsRR.Code)
	}

	// 2c. Sesi impersonate Landlord tetap bisa akses GET /v1/business/outlets meskipun SUSPENDED (200)
	impToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:             "b1",
		Email:          "merchant@godinov.com",
		Type:           "access",
		BusinessID:     "b1",
		IsImpersonated: true,
		ImpersonatedBy: "admin-1",
	}, 30*time.Minute)
	impOutletsReq := httptest.NewRequest(http.MethodGet, "/v1/business/outlets", nil)
	impOutletsReq.Header.Set("Authorization", "Bearer "+impToken)
	impOutletsRR := httptest.NewRecorder()
	mux.ServeHTTP(impOutletsRR, impOutletsReq)

	if impOutletsRR.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for impersonated token on SUSPENDED business, got %d", impOutletsRR.Code)
	}

	// 3. Unsuspend bisnis
	unsuspendReq := httptest.NewRequest(http.MethodPost, "/v1/landlord/businesses/b1/unsuspend", nil)
	unsuspendReq.SetPathValue("id", "b1")
	unsuspendReq.Header.Set("Authorization", "Bearer "+landlordToken)
	unsuspendRR := httptest.NewRecorder()
	mux.ServeHTTP(unsuspendRR, unsuspendReq)

	if unsuspendRR.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for unsuspend, got %d", unsuspendRR.Code)
	}

	// 4. Merchant sekarang bisa membuat outlet
	actReq2 := httptest.NewRequest(http.MethodPost, "/v1/business/outlets", bytes.NewBuffer(outletBody))
	actReq2.Header.Set("Authorization", "Bearer "+merchantToken)
	actRR2 := httptest.NewRecorder()
	mux.ServeHTTP(actRR2, actReq2)

	if actRR2.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created after unsuspend, got %d: %s", actRR2.Code, actRR2.Body.String())
	}
}

func TestFeature_StaffTransfer_FeatureGuard(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, outletRepo, policyEngine := setupLandlordFeatureTest()

	outletRepo.outlets = []*domain.Outlet{
		{ID: "o1", BusinessID: "b1", Name: "Outlet 1"},
		{ID: "o2", BusinessID: "b1", Name: "Outlet 2"},
	}

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:         "b1",
		Email:      "merchant@godinov.com",
		Type:       "access",
		BusinessID: "b1",
	}, time.Hour)

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	// 1. Merchant di Free Tier mencoba transfer staff -> 403 Forbidden
	transferBody, _ := json.Marshal(map[string]string{
		"target_outlet_id": "o2",
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/business/staffs/s1/transfer", bytes.NewBuffer(transferBody))
	req.SetPathValue("staff_id", "s1")
	req.Header.Set("Authorization", "Bearer "+merchantToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for staff transfer on Free Tier, got %d: %s", rr.Code, rr.Body.String())
	}

	// 2. Landlord memberikan override ENABLE_FLAG untuk staff_transfer
	ovBody, _ := json.Marshal(domain.TenantFeatureOverride{
		FeatureKey:   "staff_transfer",
		OverrideType: "ENABLE_FLAG",
	})
	ovReq := httptest.NewRequest(http.MethodPost, "/v1/landlord/businesses/b1/overrides", bytes.NewBuffer(ovBody))
	ovReq.SetPathValue("id", "b1")
	ovReq.Header.Set("Authorization", "Bearer "+landlordToken)
	ovRR := httptest.NewRecorder()
	mux.ServeHTTP(ovRR, ovReq)

	if ovRR.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for override, got %d: %s", ovRR.Code, ovRR.Body.String())
	}

	policyEngine.InvalidateCache("b1")
	_ = saasRepo

	// 3. Merchant sekarang berhasil transfer staff -> 200 OK
	req2 := httptest.NewRequest(http.MethodPost, "/v1/business/staffs/s1/transfer", bytes.NewBuffer(transferBody))
	req2.SetPathValue("staff_id", "s1")
	req2.Header.Set("Authorization", "Bearer "+merchantToken)
	rr2 := httptest.NewRecorder()
	mux.ServeHTTP(rr2, req2)

	if rr2.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for staff transfer after override, got %d: %s", rr2.Code, rr2.Body.String())
	}
}

func TestLandlordUpdatePlanFeature_InvalidatesPlanCache(t *testing.T) {
	mux, tokenMaker, _, _, _, _, policyEngine := setupLandlordFeatureTest()

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	ctx := context.Background()

	// 1. Initial cached policy for tenant b1 on plan p1 has max_outlets = 1
	pol1, err := policyEngine.GetEffectivePolicy(ctx, "b1")
	if err != nil {
		t.Fatalf("unexpected error fetching initial policy: %v", err)
	}
	if pol1.NumericLimit["max_outlets"] != 1 {
		t.Fatalf("expected initial max_outlets to be 1, got %d", pol1.NumericLimit["max_outlets"])
	}

	// 2. Landlord updates plan feature for plan_free
	updateBody, _ := json.Marshal(map[string]interface{}{
		"is_enabled":  true,
		"limit_value": 3,
	})
	req := httptest.NewRequest(http.MethodPut, "/v1/landlord/plans/plan_free/features/max_outlets", bytes.NewBuffer(updateBody))
	req.SetPathValue("id", "plan_free")
	req.SetPathValue("feature_key", "max_outlets")
	req.Header.Set("Authorization", "Bearer "+landlordToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for update plan feature, got %d: %s", rr.Code, rr.Body.String())
	}

	// 3. Due to InvalidatePlan broadcast, cache for b1 must be evicted automatically
	pol2, err := policyEngine.GetEffectivePolicy(ctx, "b1")
	if err != nil {
		t.Fatalf("unexpected error fetching updated policy: %v", err)
	}
	if pol2.NumericLimit["max_outlets"] != 3 {
		t.Fatalf("expected updated max_outlets to be 3 after InvalidatePlan, got %d", pol2.NumericLimit["max_outlets"])
	}
}

func TestLandlordUpdatePlanPrice_Success(t *testing.T) {
	mux, tokenMaker, landlordRepo, saasRepo, _, _, _ := setupLandlordFeatureTest()

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	saasRepo.plans = map[string]*domain.Plan{
		"plan_pro": {
			ID:         "plan_pro",
			Code:       "PRO",
			Name:       "Pro Tier",
			PriceMinor: 100000,
		},
	}

	// Update price of plan_pro
	newPrice := int64(175000)
	newName := "Pro Tier Premium"
	updateBody, _ := json.Marshal(domain.UpdatePlanRequest{
		PriceMinor: &newPrice,
		Name:       &newName,
	})

	req := httptest.NewRequest(http.MethodPut, "/v1/landlord/plans/plan_pro", bytes.NewBuffer(updateBody))
	req.SetPathValue("id", "plan_pro")
	req.Header.Set("Authorization", "Bearer "+landlordToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for update plan, got %d: %s", rr.Code, rr.Body.String())
	}

	// Verify plan was updated in saasRepo
	plan, err := saasRepo.GetPlanByID(context.Background(), "plan_pro")
	if err != nil {
		t.Fatalf("unexpected error fetching plan: %v", err)
	}
	if plan.PriceMinor != 175000 {
		t.Errorf("expected price_minor to be 175000, got %d", plan.PriceMinor)
	}
	if plan.Name != "Pro Tier Premium" {
		t.Errorf("expected name to be Pro Tier Premium, got %s", plan.Name)
	}

	// Verify audit log created
	if len(landlordRepo.auditLogs) == 0 {
		t.Fatalf("expected audit log to be recorded")
	}
	lastLog := landlordRepo.auditLogs[len(landlordRepo.auditLogs)-1]
	if lastLog.Action != "UPDATE_PLAN" || lastLog.TargetID != "plan_pro" {
		t.Errorf("expected audit log UPDATE_PLAN for plan_pro, got action=%s target=%s", lastLog.Action, lastLog.TargetID)
	}
}

func TestLandlordUpdatePlanPrice_NegativePrice(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, _, _ := setupLandlordFeatureTest()

	landlordToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	saasRepo.plans = map[string]*domain.Plan{
		"plan_pro": {
			ID:         "plan_pro",
			Code:       "PRO",
			Name:       "Pro Tier",
			PriceMinor: 100000,
		},
	}

	negPrice := int64(-5000)
	updateBody, _ := json.Marshal(domain.UpdatePlanRequest{
		PriceMinor: &negPrice,
	})

	req := httptest.NewRequest(http.MethodPut, "/v1/landlord/plans/plan_pro", bytes.NewBuffer(updateBody))
	req.SetPathValue("id", "plan_pro")
	req.Header.Set("Authorization", "Bearer "+landlordToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 Bad Request for negative price, got %d", rr.Code)
	}
}

func TestFeature_SubscriptionCheckoutWallet(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, _, policyEngine := setupLandlordFeatureTest()

	ctx := context.Background()
	bizID := "b1"

	proPlan := &domain.Plan{
		ID:           "plan_pro",
		Code:         "PRO",
		Name:         "Pro Monthly",
		PriceMinor:   10000000, // 100,000 IDR
		BillingCycle: "MONTHLY",
		Features: []domain.PlanFeature{
			{FeatureKey: "max_outlets", LimitValue: 5, IsEnabled: true},
		},
	}
	saasRepo.plans = map[string]*domain.Plan{
		"plan_pro": proPlan,
	}
	saasRepo.wallet = &domain.MerchantWallet{
		ID:           "w-1",
		BusinessID:   bizID,
		BalanceMinor: 20000000, // 200,000 IDR
	}

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    bizID,
		Email: "merchant@godinov.com",
		Role:  "OWNER",
		Type:  "access",
	}, time.Hour)

	// Pre-condition: cache policy max_outlets = 1
	polBefore, err := policyEngine.GetEffectivePolicy(ctx, bizID)
	if err != nil || polBefore.NumericLimit["max_outlets"] != 1 {
		t.Fatalf("expected max_outlets 1 before checkout, got %v", polBefore)
	}

	// 1. Checkout via WALLET
	checkoutReq, _ := json.Marshal(domain.CheckoutSubscriptionRequest{
		PlanID:        "plan_pro",
		PaymentMethod: "WALLET",
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/business/subscription/checkout", bytes.NewBuffer(checkoutReq))
	req.Header.Set("Authorization", "Bearer "+merchantToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for wallet checkout, got %d: %s", rr.Code, rr.Body.String())
	}

	var resp struct {
		Data domain.CheckoutSubscriptionResponse `json:"data"`
	}
	_ = json.Unmarshal(rr.Body.Bytes(), &resp)
	if resp.Data.Status != "PAID" || resp.Data.PaymentMethod != "WALLET" {
		t.Fatalf("expected PAID / WALLET in response, got %+v", resp.Data)
	}

	// 2. Verify wallet balance deducted: 200,000 - 111,000 (100k + 11k PPN) = 89,000 minor
	expectedBalance := int64(20000000 - (10000000 + 1100000))
	if saasRepo.wallet.BalanceMinor != expectedBalance {
		t.Fatalf("expected wallet balance %d, got %d", expectedBalance, saasRepo.wallet.BalanceMinor)
	}

	// 3. Verify policy updated to 5 automatically
	polAfter, err := policyEngine.GetEffectivePolicy(ctx, bizID)
	if err != nil || polAfter.NumericLimit["max_outlets"] != 5 {
		t.Fatalf("expected max_outlets 5 after wallet upgrade, got %v", polAfter)
	}
}

func TestFeature_SubscriptionCheckoutQRIS_AndWebhook(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, _, policyEngine := setupLandlordFeatureTest()

	ctx := context.Background()
	bizID := "b1"

	proPlan := &domain.Plan{
		ID:           "plan_pro",
		Code:         "PRO",
		Name:         "Pro Monthly",
		PriceMinor:   10000000,
		BillingCycle: "MONTHLY",
		Features: []domain.PlanFeature{
			{FeatureKey: "max_outlets", LimitValue: 10, IsEnabled: true},
		},
	}
	saasRepo.plans = map[string]*domain.Plan{
		"plan_pro": proPlan,
	}

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    bizID,
		Email: "merchant@godinov.com",
		Role:  "OWNER",
		Type:  "access",
	}, time.Hour)

	// Pre-condition: cache policy max_outlets = 1
	polBefore, err := policyEngine.GetEffectivePolicy(ctx, bizID)
	if err != nil || polBefore.NumericLimit["max_outlets"] != 1 {
		t.Fatalf("expected max_outlets 1 before checkout, got %v", polBefore)
	}

	// 1. Checkout via QRIS
	checkoutReq, _ := json.Marshal(domain.CheckoutSubscriptionRequest{
		PlanID:        "plan_pro",
		PaymentMethod: "QRIS",
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/business/subscription/checkout", bytes.NewBuffer(checkoutReq))
	req.Header.Set("Authorization", "Bearer "+merchantToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for QRIS checkout, got %d: %s", rr.Code, rr.Body.String())
	}

	var resp struct {
		Data domain.CheckoutSubscriptionResponse `json:"data"`
	}
	_ = json.Unmarshal(rr.Body.Bytes(), &resp)
	if resp.Data.Status != "PENDING" || resp.Data.PaymentMethod != "QRIS" {
		t.Fatalf("expected PENDING / QRIS in response, got %+v", resp.Data)
	}
	if resp.Data.GatewayReference == "" || resp.Data.PaymentURL == "" {
		t.Fatalf("expected gateway reference and payment url, got %+v", resp.Data)
	}

	// 2. Policy still unchanged before webhook
	polPending, _ := policyEngine.GetEffectivePolicy(ctx, bizID)
	if polPending.NumericLimit["max_outlets"] != 1 {
		t.Fatalf("expected max_outlets still 1 while pending, got %d", polPending.NumericLimit["max_outlets"])
	}

	// 3. Webhook received: payment.settled
	whPayload, _ := json.Marshal(domain.PaymentHubWebhookPayload{
		Event:       "payment.settled",
		ReferenceID: resp.Data.GatewayReference,
		AmountMinor: 11100000,
		BusinessID:  bizID,
	})
	whReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-test-saas-1", bytes.NewBuffer(whPayload))
	whRR := httptest.NewRecorder()
	mux.ServeHTTP(whRR, whReq)

	if whRR.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for payment webhook, got %d: %s", whRR.Code, whRR.Body.String())
	}

	// 4. Policy must now be upgraded to 10
	polUpgraded, err := policyEngine.GetEffectivePolicy(ctx, bizID)
	if err != nil || polUpgraded.NumericLimit["max_outlets"] != 10 {
		t.Fatalf("expected max_outlets 10 after webhook settled, got %v", polUpgraded)
	}

	// 5. Idempotent check: send same webhook again
	whReq2 := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-test-saas-1", bytes.NewBuffer(whPayload))
	whRR2 := httptest.NewRecorder()
	mux.ServeHTTP(whRR2, whReq2)

	if whRR2.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for duplicate webhook, got %d: %s", whRR2.Code, whRR2.Body.String())
	}
}

func TestFeature_LandlordLandingRevalidate(t *testing.T) {
	var mu sync.Mutex
	var revalidateHits int
	var receivedTag, receivedSecret string

	// 1. Mock Next.js revalidation server
	fakeNextServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		revalidateHits++
		receivedTag = r.URL.Query().Get("tag")
		receivedSecret = r.URL.Query().Get("secret")
		mu.Unlock()
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"revalidated":true}`))
	}))
	defer fakeNextServer.Close()

	mux, tokenMaker, _, _, _, _, _ := setupLandlordFeatureTest(
		service.WithLandlordRevalidateConfig(fakeNextServer.URL, "secret-token-123"),
	)

	adminToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	merchantToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "b1",
		Email: "merchant@godinov.com",
		Type:  "access",
		Role:  "OWNER",
	}, time.Hour)

	// 2. Akses oleh Merchant -> 403 Forbidden
	reqForbidden := httptest.NewRequest(http.MethodPost, "/v1/landlord/landing/revalidate", nil)
	reqForbidden.Header.Set("Authorization", "Bearer "+merchantToken)
	rrForbidden := httptest.NewRecorder()
	mux.ServeHTTP(rrForbidden, reqForbidden)
	if rrForbidden.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden when merchant triggers landlord revalidate, got %d", rrForbidden.Code)
	}

	// 3. Manual Force Revalidate oleh Superadmin -> 200 OK
	reqManual := httptest.NewRequest(http.MethodPost, "/v1/landlord/landing/revalidate", nil)
	reqManual.Header.Set("Authorization", "Bearer "+adminToken)
	rrManual := httptest.NewRecorder()
	mux.ServeHTTP(rrManual, reqManual)

	if rrManual.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for manual force revalidate, got %d: %s", rrManual.Code, rrManual.Body.String())
	}

	mu.Lock()
	hits1, tag1, secret1 := revalidateHits, receivedTag, receivedSecret
	mu.Unlock()
	if hits1 != 1 {
		t.Fatalf("expected 1 hit on fake next server, got %d", hits1)
	}
	if tag1 != "landing-page" || secret1 != "secret-token-123" {
		t.Fatalf("unexpected query params: tag=%s, secret=%s", tag1, secret1)
	}

	// 4. Update Landing Setting oleh Superadmin -> auto trigger revalidate asynchronous
	settingBody, _ := json.Marshal(map[string]any{
		"value":       domain.JSONB(`{"hero_title": "Platform POS Modern"}`),
		"description": "Judul hero baru",
	})
	reqSetting := httptest.NewRequest(http.MethodPut, "/v1/landlord/landing/settings/hero_title", bytes.NewBuffer(settingBody))
	reqSetting.Header.Set("Authorization", "Bearer "+adminToken)
	rrSetting := httptest.NewRecorder()
	mux.ServeHTTP(rrSetting, reqSetting)

	if rrSetting.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for update landing setting, got %d: %s", rrSetting.Code, rrSetting.Body.String())
	}

	// Wait up to 50ms for goroutine to hit revalidation server
	time.Sleep(50 * time.Millisecond)
	mu.Lock()
	hits2 := revalidateHits
	mu.Unlock()
	if hits2 < 2 {
		t.Fatalf("expected at least 2 hits on next server after updating setting, got %d", hits2)
	}
}

func TestFeature_LandlordCampaignCreation_FlexibleDates(t *testing.T) {
	mux, tokenMaker, _, _, _, _, _ := setupLandlordFeatureTest()
	adminToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	// 1. Kirim payload campaign dengan starts_at dan ends_at string kosong "" (seperti yang dikirim UI)
	emptyDatePayload := map[string]any{
		"title":              "Campaign Promo Ramadan",
		"subtitle":           "Diskon Upgrade 50%",
		"format":             "CAROUSEL_SLIDE",
		"placement":          "dashboard",
		"image_url":          "https://cdn.godinov.id/promo.png",
		"action_type":        "INFO_ONLY",
		"action_url":         "",
		"action_label":       "Lihat Info",
		"target_tier":        "ALL",
		"priority":           1,
		"skip_delay_seconds": 10,
		"starts_at":          "",
		"ends_at":            "",
		"is_active":          true,
	}
	body, _ := json.Marshal(emptyDatePayload)
	req := httptest.NewRequest(http.MethodPost, "/v1/landlord/campaigns", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for empty date campaign, got %d: %s", rr.Code, rr.Body.String())
	}

	// 2. Kirim payload campaign dengan format HTML datetime-local "2026-10-12T15:30"
	htmlDatePayload := map[string]any{
		"title":              "Campaign Promo Gajian",
		"format":             "POPUP_MODAL",
		"placement":          "dashboard",
		"image_url":          "https://cdn.godinov.id/gajian.png",
		"action_type":        "INTERNAL_UPGRADE",
		"target_tier":        "FREE_ONLY",
		"priority":           2,
		"skip_delay_seconds": 5,
		"starts_at":          "2026-10-12T15:30",
		"ends_at":            "2026-10-15T23:59:00",
		"is_active":          true,
	}
	bodyHTML, _ := json.Marshal(htmlDatePayload)
	reqHTML := httptest.NewRequest(http.MethodPost, "/v1/landlord/campaigns", bytes.NewBuffer(bodyHTML))
	reqHTML.Header.Set("Authorization", "Bearer "+adminToken)
	rrHTML := httptest.NewRecorder()
	mux.ServeHTTP(rrHTML, reqHTML)

	if rrHTML.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created for HTML datetime-local format, got %d: %s", rrHTML.Code, rrHTML.Body.String())
	}
}

func TestFeature_LandlordAuditLogs_Endpoint(t *testing.T) {
	mux, tokenMaker, _, _, _, _, _ := setupLandlordFeatureTest()
	adminToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	req := httptest.NewRequest(http.MethodGet, "/v1/landlord/audit-logs?page=1&limit=20", nil)
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for GET /v1/landlord/audit-logs, got %d: %s", rr.Code, rr.Body.String())
	}

	var resp struct {
		Status  string                   `json:"status"`
		Data    []domain.LandlordAuditLog `json:"data"`
		Meta    map[string]any           `json:"meta"`
	}
	if err := json.Unmarshal(rr.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}

	if resp.Status != "success" {
		t.Fatalf("expected status 'success', got '%s'", resp.Status)
	}
	if resp.Meta == nil {
		t.Fatalf("expected meta pagination object")
	}
}

func TestFeature_LandlordOverridePlanSubscription(t *testing.T) {
	mux, tokenMaker, _, saasRepo, _, _, policyEngine := setupLandlordFeatureTest()
	adminToken, _ := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)

	if saasRepo.plans == nil {
		saasRepo.plans = make(map[string]*domain.Plan)
	}
	saasRepo.plans["plan_enterprise"] = &domain.Plan{
		ID:           "plan_enterprise",
		Code:         "ENTERPRISE",
		Name:         "Enterprise Unlimited Monthly",
		BillingCycle: "MONTHLY",
		IsActive:     true,
		Features: []domain.PlanFeature{
			{PlanID: "plan_enterprise", FeatureKey: "max_outlets", IsEnabled: true, LimitValue: -1},
		},
	}

	body, _ := json.Marshal(domain.UpdateBusinessSubscriptionRequest{
		PlanID: "plan_enterprise",
		Status: "ACTIVE",
		Reason: "Upgrade via Tenant 360",
	})
	req := httptest.NewRequest(http.MethodPut, "/v1/landlord/businesses/b1/subscription", bytes.NewBuffer(body))
	req.Header.Set("Authorization", "Bearer "+adminToken)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 OK overriding subscription plan, got %d: %s", rr.Code, rr.Body.String())
	}
	if saasRepo.sub.PlanID != "plan_enterprise" {
		t.Fatalf("expected plan_id 'plan_enterprise', got '%s'", saasRepo.sub.PlanID)
	}
	if saasRepo.sub.Plan == nil || saasRepo.sub.Plan.ID != "plan_enterprise" {
		t.Fatalf("expected preloaded Plan pointer synced to 'plan_enterprise', got %+v", saasRepo.sub.Plan)
	}
	pol, err := policyEngine.GetEffectivePolicy(context.Background(), "b1")
	if err != nil || pol.PlanCode != "ENTERPRISE" || pol.NumericLimit["max_outlets"] != -1 {
		t.Fatalf("expected effective policy updated to ENTERPRISE unlimited, got %+v err=%v", pol, err)
	}
}


