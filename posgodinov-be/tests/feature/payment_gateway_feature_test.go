package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/adapter/payment"
	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/handler"
	"posgodinov-backend/internal/middleware"
	"posgodinov-backend/internal/service"
	"posgodinov-backend/pkg/token"
)

type featureMemPGRepo struct {
	configs map[string]*domain.PaymentGatewayConfig
	routes  map[string]*domain.PaymentWebhookRoute
	bizCfgs map[string]*domain.BusinessPaymentConfig
}

func newFeatureMemPGRepo() *featureMemPGRepo {
	return &featureMemPGRepo{
		configs: make(map[string]*domain.PaymentGatewayConfig),
		routes:  make(map[string]*domain.PaymentWebhookRoute),
		bizCfgs: make(map[string]*domain.BusinessPaymentConfig),
	}
}

func (m *featureMemPGRepo) ListPlatformConfigs(_ context.Context, scope string) ([]*domain.PaymentGatewayConfig, error) {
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

func (m *featureMemPGRepo) GetConfigByID(_ context.Context, id string, includeDeleted bool) (*domain.PaymentGatewayConfig, error) {
	c, ok := m.configs[id]
	if !ok || (!includeDeleted && c.DeletedAt.Valid) {
		return nil, domain.ErrPaymentGatewayNotFound
	}
	cp := *c
	return &cp, nil
}

func (m *featureMemPGRepo) GetActivePlatformConfig(_ context.Context, scope string) (*domain.PaymentGatewayConfig, error) {
	for _, c := range m.configs {
		if !c.DeletedAt.Valid && c.IsActive && c.Scope == scope {
			cp := *c
			return &cp, nil
		}
	}
	return nil, domain.ErrPaymentGatewayNotConfigured
}

func (m *featureMemPGRepo) CreateConfig(_ context.Context, cfg *domain.PaymentGatewayConfig) error {
	cp := *cfg
	m.configs[cfg.ID] = &cp
	return nil
}

func (m *featureMemPGRepo) UpdateConfig(_ context.Context, cfg *domain.PaymentGatewayConfig) error {
	cp := *cfg
	m.configs[cfg.ID] = &cp
	return nil
}

func (m *featureMemPGRepo) UpdateTestResult(_ context.Context, id, status string, errMsg *string, testedAt time.Time) error {
	c, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	c.LastTestedAt = &testedAt
	c.LastTestStatus = &status
	c.LastTestError = errMsg
	return nil
}

func (m *featureMemPGRepo) ActivateConfig(_ context.Context, id string) error {
	target, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	for _, c := range m.configs {
		if c.Scope == target.Scope {
			c.IsActive = false
		}
	}
	target.IsActive = true
	return nil
}

func (m *featureMemPGRepo) DeactivateConfig(_ context.Context, id string) error {
	c, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	c.IsActive = false
	return nil
}

func (m *featureMemPGRepo) SoftDeleteConfig(_ context.Context, id string) error {
	c, ok := m.configs[id]
	if !ok {
		return domain.ErrPaymentGatewayNotFound
	}
	c.IsActive = false
	c.DeletedAt = gorm.DeletedAt{Time: time.Now(), Valid: true}
	return nil
}

func (m *featureMemPGRepo) UpsertWebhookRoute(_ context.Context, route *domain.PaymentWebhookRoute) error {
	cp := *route
	m.routes[route.GatewayReference] = &cp
	if route.ExternalID != "" {
		m.routes[route.ExternalID] = &cp
	}
	return nil
}

func (m *featureMemPGRepo) GetWebhookRouteByRef(_ context.Context, ref string) (*domain.PaymentWebhookRoute, error) {
	r, ok := m.routes[ref]
	if !ok {
		return nil, errors.New("route not found")
	}
	cp := *r
	return &cp, nil
}

func (m *featureMemPGRepo) UpdateWebhookRouteStatus(_ context.Context, gatewayRef, status string) error {
	if r, ok := m.routes[gatewayRef]; ok {
		r.Status = status
	}
	return nil
}

func (m *featureMemPGRepo) UpdateBusinessPaymentConfig(_ context.Context, businessID, mode string, subAccountID *string) error {
	m.bizCfgs[businessID] = &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: mode,
		XenditSubAccountID:  subAccountID,
	}
	return nil
}

func (m *featureMemPGRepo) GetBusinessPaymentConfig(_ context.Context, businessID string) (*domain.BusinessPaymentConfig, error) {
	if cfg, ok := m.bizCfgs[businessID]; ok {
		cp := *cfg
		return &cp, nil
	}
	return &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: domain.MerchantPaymentModePlatformManaged,
	}, nil
}

func (m *featureMemPGRepo) SaveBusinessXenditManagedAccount(_ context.Context, businessID, accountID, accountType, status, email string, invitedAt, syncedAt time.Time) error {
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

func (m *featureMemPGRepo) UpdateBusinessXenditStatusBySubAccountID(_ context.Context, subAccountID, status string, syncedAt time.Time) error {
	for _, cfg := range m.bizCfgs {
		if cfg.XenditSubAccountID != nil && *cfg.XenditSubAccountID == subAccountID {
			st, syn := status, syncedAt
			cfg.XenditAccountStatus = &st
			cfg.XenditSyncedAt = &syn
		}
	}
	return nil
}

type featureStubDriver struct {
	provider string
}

func (d *featureStubDriver) TestConnection(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials) error {
	return nil
}

func (d *featureStubDriver) CreateSubscriptionInvoice(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, inv *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error) {
	exp := time.Now().Add(24 * time.Hour)
	return &domain.CheckoutResponse{
		GatewayReference: d.provider + "-INV-" + inv.InvoiceNumber,
		PaymentURL:       "https://pay.example.test/" + inv.InvoiceNumber,
		ExpiredAt:        &exp,
	}, nil
}

func (d *featureStubDriver) GenerateDynamicQRIS(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, req *domain.QRISRequest) (*domain.QRISResponse, error) {
	return &domain.QRISResponse{
		TransactionID:    req.TransactionID,
		GatewayReference: d.provider + "-QR-" + req.TransactionID,
		QRPayload:        "000201010212TEST",
		ExpiredAt:        time.Now().Add(15 * time.Minute),
	}, nil
}

func (d *featureStubDriver) CheckPaymentStatus(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, ref string) (*domain.PaymentStatusResult, error) {
	return &domain.PaymentStatusResult{ReferenceID: ref, Status: "PENDING"}, nil
}

func (d *featureStubDriver) CancelPayment(_ context.Context, _ string, _ *domain.PaymentGatewayCredentials, _ string) error {
	return nil
}

func (d *featureStubDriver) VerifyWebhookSignature(_ string, creds *domain.PaymentGatewayCredentials, r *http.Request) (*domain.PaymentHubWebhookPayload, error) {
	if r.Header.Get("X-CALLBACK-TOKEN") != creds.WebhookToken {
		return nil, errors.New("invalid callback token")
	}
	var p domain.PaymentHubWebhookPayload
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		return nil, err
	}
	return &p, nil
}

type spyLandlordWebhookSvc struct {
	service.LandlordService
	calledRefs []string
}

func (s *spyLandlordWebhookSvc) HandleVerifiedSubscriptionWebhook(_ context.Context, payload *domain.PaymentHubWebhookPayload) error {
	s.calledRefs = append(s.calledRefs, payload.ReferenceID)
	return nil
}

type spyMenuWebhookSvc struct {
	domain.MenuOrderService
	calledBizRefs []string
}

func (s *spyMenuWebhookSvc) HandleVerifiedMenuPaymentWebhook(_ context.Context, businessID string, payload *domain.PaymentHubWebhookPayload) error {
	s.calledBizRefs = append(s.calledBizRefs, businessID+":"+payload.ReferenceID)
	return nil
}

type spyPosWebhookSvc struct {
	service.PosPaymentService
	calledIntents []string
}

func (s *spyPosWebhookSvc) HandlePOSQRISWebhook(_ context.Context, businessID, outletID, intentID string, payload *domain.PaymentHubWebhookPayload) error {
	s.calledIntents = append(s.calledIntents, businessID+":"+outletID+":"+intentID+":"+payload.ReferenceID)
	return nil
}

func TestFeature_PaymentGatewayCRUD_TestActivate_AndWebhookRouting(t *testing.T) {
	tokenMaker, err := token.NewPasetoMaker("01234567890123456789012345678901")
	if err != nil {
		t.Fatalf("failed to create token maker: %v", err)
	}
	landlordToken, err := tokenMaker.CreateToken(token.Payload{
		ID:    "admin-1",
		Email: "admin@godinov.com",
		Type:  "landlord",
		Role:  "SUPERADMIN",
	}, time.Hour)
	if err != nil {
		t.Fatalf("failed to create landlord token: %v", err)
	}

	box, err := crypto.NewSecretBox([]byte("0123456789abcdef0123456789abcdef"))
	if err != nil {
		t.Fatalf("failed to create secret box: %v", err)
	}
	pgRepo := newFeatureMemPGRepo()
	router := payment.NewDynamicPaymentRouterWithDrivers(pgRepo, box, map[string]payment.ProviderDriver{
		domain.PaymentProviderXendit: &featureStubDriver{provider: domain.PaymentProviderXendit},
	})
	pgSvc := service.NewPaymentGatewayService(pgRepo, nil, box, router, "https://api.godinov.test")
	pgHandler := handler.NewPaymentGatewayHandler(pgSvc, nil)

	spyLandlord := &spyLandlordWebhookSvc{}
	spyMenu := &spyMenuWebhookSvc{}
	spyPos := &spyPosWebhookSvc{}
	webhookHandler := handler.NewPaymentWebhookHandler(router, pgRepo, spyLandlord, spyMenu, spyPos)

	landlordMw := middleware.LandlordAuthMiddleware(tokenMaker)
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/landlord/payment-gateways", landlordMw(pgHandler.CreatePlatformConfig))
	mux.HandleFunc("GET /v1/landlord/payment-gateways", landlordMw(pgHandler.ListPlatformConfigs))
	mux.HandleFunc("POST /v1/landlord/payment-gateways/{id}/test", landlordMw(pgHandler.TestPlatformConfig))
	mux.HandleFunc("POST /v1/landlord/payment-gateways/{id}/activate", landlordMw(pgHandler.ActivatePlatformConfig))
	mux.HandleFunc("DELETE /v1/landlord/payment-gateways/{id}", landlordMw(pgHandler.DeletePlatformConfig))
	mux.HandleFunc("POST /v1/webhooks/payment/{config_id}", webhookHandler.HandleWebhook)

	// 1. POST /v1/landlord/payment-gateways
	createPayload, _ := json.Marshal(domain.CreatePaymentGatewayRequest{
		Name:        "Xendit SaaS Sandbox",
		Provider:    domain.PaymentProviderXendit,
		Environment: domain.PaymentEnvSandbox,
		Scope:       domain.PaymentScopeSaaSBilling,
		Credentials: domain.PaymentGatewayCredentials{
			SecretKey:    "xnd_development_feature_12345",
			WebhookToken: "whsec_feature_secret",
		},
	})
	reqCreate := httptest.NewRequest(http.MethodPost, "/v1/landlord/payment-gateways", bytes.NewReader(createPayload))
	reqCreate.Header.Set("Authorization", "Bearer "+landlordToken)
	rrCreate := httptest.NewRecorder()
	mux.ServeHTTP(rrCreate, reqCreate)
	if rrCreate.Code != http.StatusCreated {
		t.Fatalf("expected 201 Created, got %d: %s", rrCreate.Code, rrCreate.Body.String())
	}
	var createdResp struct {
		Data domain.PaymentGatewayConfigDTO `json:"data"`
	}
	if err := json.Unmarshal(rrCreate.Body.Bytes(), &createdResp); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	cfgID := createdResp.Data.ID
	if cfgID == "" || createdResp.Data.IsActive {
		t.Fatalf("unexpected created config DTO: %+v", createdResp.Data)
	}

	// 2. Activate before test -> 400
	reqActFail := httptest.NewRequest(http.MethodPost, "/v1/landlord/payment-gateways/"+cfgID+"/activate", nil)
	reqActFail.Header.Set("Authorization", "Bearer "+landlordToken)
	rrActFail := httptest.NewRecorder()
	mux.ServeHTTP(rrActFail, reqActFail)
	if rrActFail.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 when activating untested gateway, got %d: %s", rrActFail.Code, rrActFail.Body.String())
	}

	// 3. Test -> 200 OK with last_test_status == OK
	reqTest := httptest.NewRequest(http.MethodPost, "/v1/landlord/payment-gateways/"+cfgID+"/test", nil)
	reqTest.Header.Set("Authorization", "Bearer "+landlordToken)
	rrTest := httptest.NewRecorder()
	mux.ServeHTTP(rrTest, reqTest)
	if rrTest.Code != http.StatusOK {
		t.Fatalf("expected 200 on test, got %d: %s", rrTest.Code, rrTest.Body.String())
	}
	var testResp struct {
		Data domain.PaymentGatewayConfigDTO `json:"data"`
	}
	_ = json.Unmarshal(rrTest.Body.Bytes(), &testResp)
	if testResp.Data.LastTestStatus == nil || *testResp.Data.LastTestStatus != domain.PaymentTestStatusOK {
		t.Fatalf("expected LastTestStatus OK, got %+v", testResp.Data)
	}

	// 4. Activate -> 200 OK with is_active == true
	reqAct := httptest.NewRequest(http.MethodPost, "/v1/landlord/payment-gateways/"+cfgID+"/activate", nil)
	reqAct.Header.Set("Authorization", "Bearer "+landlordToken)
	rrAct := httptest.NewRecorder()
	mux.ServeHTTP(rrAct, reqAct)
	if rrAct.Code != http.StatusOK {
		t.Fatalf("expected 200 on activate, got %d: %s", rrAct.Code, rrAct.Body.String())
	}
	var actResp struct {
		Data domain.PaymentGatewayConfigDTO `json:"data"`
	}
	_ = json.Unmarshal(rrAct.Body.Bytes(), &actResp)
	if !actResp.Data.IsActive {
		t.Fatalf("expected active config after activate, got %+v", actResp.Data)
	}

	// 5. Delete active config -> 409 Conflict
	reqDel := httptest.NewRequest(http.MethodDelete, "/v1/landlord/payment-gateways/"+cfgID, nil)
	reqDel.Header.Set("Authorization", "Bearer "+landlordToken)
	rrDel := httptest.NewRecorder()
	mux.ServeHTTP(rrDel, reqDel)
	if rrDel.Code != http.StatusConflict {
		t.Fatalf("expected 409 Conflict when deleting active gateway, got %d: %s", rrDel.Code, rrDel.Body.String())
	}

	// 6. Webhook routing across SUBSCRIPTION_INVOICE, MENU_ORDER, POS_QRIS
	bizID := "biz-1"
	outletID := "out-1"
	_ = pgRepo.UpsertWebhookRoute(context.Background(), &domain.PaymentWebhookRoute{
		GatewayReference: "REF-SUB-1",
		GatewayConfigID:  cfgID,
		EntityType:       domain.WebhookEntitySubscriptionInvoice,
		EntityID:         "inv-1",
		BusinessID:       &bizID,
		Status:           "PENDING",
	})
	_ = pgRepo.UpsertWebhookRoute(context.Background(), &domain.PaymentWebhookRoute{
		GatewayReference: "REF-MENU-1",
		GatewayConfigID:  cfgID,
		EntityType:       domain.WebhookEntityMenuOrder,
		EntityID:         "ord-1",
		BusinessID:       &bizID,
		OutletID:         &outletID,
		Status:           "PENDING",
	})
	_ = pgRepo.UpsertWebhookRoute(context.Background(), &domain.PaymentWebhookRoute{
		GatewayReference: "REF-POS-1",
		GatewayConfigID:  cfgID,
		EntityType:       domain.WebhookEntityPosQRIS,
		EntityID:         "intent-1",
		BusinessID:       &bizID,
		OutletID:         &outletID,
		Status:           "PENDING",
	})

	sendWebhook := func(targetConfigID, tokenHeader, ref string) *httptest.ResponseRecorder {
		body, _ := json.Marshal(domain.PaymentHubWebhookPayload{
			Event:       "payment.settled",
			ReferenceID: ref,
			AmountMinor: 5000000,
			BusinessID:  bizID,
		})
		r := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/"+targetConfigID, bytes.NewReader(body))
		if tokenHeader != "" {
			r.Header.Set("X-CALLBACK-TOKEN", tokenHeader)
		}
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, r)
		return rr
	}

	// Unknown config_id -> 404
	if rr := sendWebhook("non-existent-id", "whsec_feature_secret", "REF-SUB-1"); rr.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown config_id, got %d", rr.Code)
	}
	// Wrong callback token -> 401
	if rr := sendWebhook(cfgID, "wrong-token", "REF-SUB-1"); rr.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for bad webhook token, got %d", rr.Code)
	}

	// Valid routing for all 3 entity types
	for _, ref := range []string{"REF-SUB-1", "REF-MENU-1", "REF-POS-1"} {
		if rr := sendWebhook(cfgID, "whsec_feature_secret", ref); rr.Code != http.StatusOK {
			t.Fatalf("expected 200 for webhook %s, got %d: %s", ref, rr.Code, rr.Body.String())
		}
		route, err := pgRepo.GetWebhookRouteByRef(context.Background(), ref)
		if err != nil || route.Status != "PAID" {
			t.Fatalf("expected route %s status PAID, got %+v err=%v", ref, route, err)
		}
	}

	if len(spyLandlord.calledRefs) != 1 || spyLandlord.calledRefs[0] != "REF-SUB-1" {
		t.Fatalf("expected subscription webhook dispatched, got %v", spyLandlord.calledRefs)
	}
	if len(spyMenu.calledBizRefs) != 1 || spyMenu.calledBizRefs[0] != "biz-1:REF-MENU-1" {
		t.Fatalf("expected menu webhook dispatched, got %v", spyMenu.calledBizRefs)
	}
	if len(spyPos.calledIntents) != 1 || spyPos.calledIntents[0] != "biz-1:out-1:intent-1:REF-POS-1" {
		t.Fatalf("expected POS QRIS webhook dispatched, got %v", spyPos.calledIntents)
	}
}
