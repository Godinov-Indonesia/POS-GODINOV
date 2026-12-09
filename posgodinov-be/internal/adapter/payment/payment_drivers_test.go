package payment

import (
	"bytes"
	"context"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
)

func TestMinorToIDR(t *testing.T) {
	if idr, err := minorToIDR(14900000); err != nil || idr != 149000 {
		t.Fatalf("expected 149000, got %d err=%v", idr, err)
	}
	if _, err := minorToIDR(0); err == nil {
		t.Fatal("expected error for 0")
	}
	if _, err := minorToIDR(99); err == nil {
		t.Fatal("expected error for < 100 sen")
	}
}

func TestXenditDriverLifecycleAndWebhook(t *testing.T) {
	var seenForUserID string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, _, ok := r.BasicAuth()
		if !ok || user != "xnd_development_testkey" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error_code":"API_VALIDATION_ERROR","message":"unauthorized"}`))
			return
		}
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/balance":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"balance":100000}`))
		case r.Method == http.MethodPost && r.URL.Path == "/qr_codes":
			seenForUserID = r.Header.Get("for-user-id")
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"id":"qr_12345","reference_id":"ord-1","qr_string":"000201010212XENDIT","expires_at":"2030-01-01T00:00:00Z"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/qr_codes/qr_12345/payments":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"data":[{"id":"qrpy_1","status":"SUCCEEDED"}]}`))
		case r.Method == http.MethodPost && r.URL.Path == "/v2/invoices":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"id":"inv_999","external_id":"INV-001","invoice_url":"https://checkout.xendit.co/inv_999","expiry_date":"2030-01-01T00:00:00Z"}`))
		case r.Method == http.MethodPost && r.URL.Path == "/qr_codes/qr_12345/deactivate":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"id":"qr_12345","status":"INACTIVE"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	drv := NewXenditDriver(srv.Client(), srv.URL)
	creds := &domain.PaymentGatewayCredentials{
		SecretKey:    "xnd_development_testkey",
		WebhookToken: "cb_secret_123",
	}

	if err := drv.TestConnection(context.Background(), domain.PaymentEnvSandbox, creds); err != nil {
		t.Fatalf("TestConnection failed: %v", err)
	}
	if err := drv.TestConnection(context.Background(), domain.PaymentEnvProduction, creds); err == nil {
		t.Fatal("expected prefix validation failure for dev key in production")
	}

	qr, err := drv.GenerateDynamicQRIS(context.Background(), domain.PaymentEnvSandbox, creds, &domain.QRISRequest{
		TransactionID: "ord-1",
		AmountMinor:   2500000,
		SubAccountID:  "sub_acct_01",
	})
	if err != nil {
		t.Fatalf("GenerateDynamicQRIS failed: %v", err)
	}
	if qr.GatewayReference != "qr_12345" || seenForUserID != "sub_acct_01" {
		t.Fatalf("unexpected qr=%+v for-user-id=%q", qr, seenForUserID)
	}

	st, err := drv.CheckPaymentStatus(context.Background(), domain.PaymentEnvSandbox, creds, "qr_12345")
	if err != nil || st.Status != "PAID" {
		t.Fatalf("expected PAID, got %+v err=%v", st, err)
	}

	inv, err := drv.CreateSubscriptionInvoice(context.Background(), domain.PaymentEnvSandbox, creds, &domain.SubscriptionInvoiceRequest{
		InvoiceNumber: "INV-001",
		PlanName:      "Pro Monthly",
		TotalMinor:    14900000,
		PaymentMethod: "VA",
	})
	if err != nil || inv.GatewayReference != "inv_999" || inv.PaymentURL == "" {
		t.Fatalf("unexpected invoice resp=%+v err=%v", inv, err)
	}

	if err := drv.CancelPayment(context.Background(), domain.PaymentEnvSandbox, creds, "qr_12345"); err != nil {
		t.Fatalf("CancelPayment failed: %v", err)
	}

	// Verify QR webhook
	whReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-1",
		strings.NewReader(`{"event":"qr.payment","data":{"id":"qrpy_1","qr_id":"qr_12345","reference_id":"ord-1","amount":25000,"status":"SUCCEEDED"}}`))
	whReq.Header.Set("x-callback-token", "cb_secret_123")
	payload, err := drv.VerifyWebhookSignature(domain.PaymentEnvSandbox, creds, whReq)
	if err != nil {
		t.Fatalf("VerifyWebhookSignature failed: %v", err)
	}
	if payload.Event != "payment.settled" || payload.ReferenceID != "qr_12345" || payload.AmountMinor != 2500000 {
		t.Fatalf("unexpected webhook payload: %+v", payload)
	}

	// Reject bad callback token
	badReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-1", strings.NewReader(`{}`))
	badReq.Header.Set("x-callback-token", "wrong")
	if _, err := drv.VerifyWebhookSignature(domain.PaymentEnvSandbox, creds, badReq); err == nil {
		t.Fatal("expected webhook token rejection")
	}
}

func TestMidtransDriverLifecycleAndWebhook(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, _, ok := r.BasicAuth()
		if !ok || user != "SB-Mid-server-testkey" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"status_code":"401","status_message":"unauthorized"}`))
			return
		}
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v2/godinov-ping-check/status":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status_code":"404","status_message":"Transaction doesn't exist."}`))
		case r.Method == http.MethodPost && r.URL.Path == "/v2/charge":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status_code":"201","order_id":"ord-mt-1","qr_string":"000201010212MIDTRANS","expiry_time":"2030-01-01 12:00:00","actions":[{"name":"generate-qr-code","url":"https://api.sandbox.midtrans.com/qr.png"}]}`))
		case r.Method == http.MethodPost && r.URL.Path == "/snap/v1/transactions":
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"token":"snap-tok","redirect_url":"https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v2/ord-mt-1/status":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status_code":"200","order_id":"ord-mt-1","transaction_status":"settlement"}`))
		case r.Method == http.MethodPost && r.URL.Path == "/v2/ord-mt-1/cancel":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status_code":"200","transaction_status":"cancel"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	drv := NewMidtransDriver(srv.Client(), srv.URL, srv.URL)
	creds := &domain.PaymentGatewayCredentials{ServerKey: "SB-Mid-server-testkey"}

	if err := drv.TestConnection(context.Background(), domain.PaymentEnvSandbox, creds); err != nil {
		t.Fatalf("Midtrans TestConnection failed: %v", err)
	}

	qr, err := drv.GenerateDynamicQRIS(context.Background(), domain.PaymentEnvSandbox, creds, &domain.QRISRequest{
		TransactionID: "ord-mt-1",
		AmountMinor:   5000000,
	})
	if err != nil || qr.QRImageURL == "" || qr.QRPayload != "000201010212MIDTRANS" {
		t.Fatalf("unexpected midtrans QR: %+v err=%v", qr, err)
	}

	st, err := drv.CheckPaymentStatus(context.Background(), domain.PaymentEnvSandbox, creds, "ord-mt-1")
	if err != nil || st.Status != "PAID" {
		t.Fatalf("expected PAID, got %+v err=%v", st, err)
	}

	sum := sha512.Sum512([]byte("ord-mt-1" + "200" + "50000.00" + creds.ServerKey))
	sig := hex.EncodeToString(sum[:])
	body, _ := json.Marshal(map[string]string{
		"order_id":           "ord-mt-1",
		"status_code":        "200",
		"gross_amount":       "50000.00",
		"signature_key":      sig,
		"transaction_status": "settlement",
	})
	whReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-2", bytes.NewReader(body))
	payload, err := drv.VerifyWebhookSignature(domain.PaymentEnvSandbox, creds, whReq)
	if err != nil {
		t.Fatalf("VerifyWebhookSignature failed: %v", err)
	}
	if payload.Event != "payment.settled" || payload.AmountMinor != 5000000 {
		t.Fatalf("unexpected midtrans webhook: %+v", payload)
	}
}

type fakePGRepo struct {
	configs map[string]*domain.PaymentGatewayConfig
	active  map[string]*domain.PaymentGatewayConfig
	routes  map[string]*domain.PaymentWebhookRoute
	bizCfg  map[string]*domain.BusinessPaymentConfig
}

func (f *fakePGRepo) ListPlatformConfigs(context.Context, string) ([]*domain.PaymentGatewayConfig, error) {
	return nil, nil
}
func (f *fakePGRepo) GetConfigByID(_ context.Context, id string, _ bool) (*domain.PaymentGatewayConfig, error) {
	if c, ok := f.configs[id]; ok {
		return c, nil
	}
	return nil, domain.ErrPaymentGatewayNotFound
}
func (f *fakePGRepo) GetActivePlatformConfig(_ context.Context, scope string) (*domain.PaymentGatewayConfig, error) {
	if c, ok := f.active[scope]; ok {
		return c, nil
	}
	return nil, domain.ErrPaymentGatewayNotConfigured
}
func (f *fakePGRepo) CreateConfig(context.Context, *domain.PaymentGatewayConfig) error { return nil }
func (f *fakePGRepo) UpdateConfig(context.Context, *domain.PaymentGatewayConfig) error { return nil }
func (f *fakePGRepo) UpdateTestResult(context.Context, string, string, *string, time.Time) error {
	return nil
}
func (f *fakePGRepo) ActivateConfig(context.Context, string) error   { return nil }
func (f *fakePGRepo) DeactivateConfig(context.Context, string) error { return nil }
func (f *fakePGRepo) SoftDeleteConfig(context.Context, string) error { return nil }
func (f *fakePGRepo) UpsertWebhookRoute(_ context.Context, route *domain.PaymentWebhookRoute) error {
	f.routes[route.GatewayReference] = route
	return nil
}
func (f *fakePGRepo) GetWebhookRouteByRef(_ context.Context, ref string) (*domain.PaymentWebhookRoute, error) {
	if r, ok := f.routes[ref]; ok {
		return r, nil
	}
	return nil, errors.New("not found")
}
func (f *fakePGRepo) UpdateWebhookRouteStatus(context.Context, string, string) error { return nil }
func (f *fakePGRepo) UpdateBusinessPaymentConfig(context.Context, string, string, *string) error {
	return nil
}
func (f *fakePGRepo) GetBusinessPaymentConfig(_ context.Context, businessID string) (*domain.BusinessPaymentConfig, error) {
	if b, ok := f.bizCfg[businessID]; ok {
		return b, nil
	}
	return nil, errors.New("business not found")
}
func (f *fakePGRepo) SaveBusinessXenditManagedAccount(_ context.Context, businessID, accountID, accountType, status, email string, invitedAt, syncedAt time.Time) error {
	id := accountID
	st := status
	em := email
	inv := invitedAt
	syn := syncedAt
	f.bizCfg[businessID] = &domain.BusinessPaymentConfig{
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
func (f *fakePGRepo) UpdateBusinessXenditStatusBySubAccountID(_ context.Context, subAccountID, status string, syncedAt time.Time) error {
	for _, b := range f.bizCfg {
		if b.XenditSubAccountID != nil && *b.XenditSubAccountID == subAccountID {
			st := status
			syn := syncedAt
			b.XenditAccountStatus = &st
			b.XenditSyncedAt = &syn
		}
	}
	return nil
}

func TestDynamicRouterSubAccountIsolation(t *testing.T) {
	box, _, err := crypto.NewSecretBoxFromEnv("", "local")
	if err != nil {
		t.Fatalf("secretbox init failed: %v", err)
	}
	encCreds, err := box.Encrypt(`{"secret_key":"xnd_development_abc","webhook_token":"tok"}`)
	if err != nil {
		t.Fatalf("encrypt failed: %v", err)
	}

	cfg := &domain.PaymentGatewayConfig{
		ID:                   "cfg-xendit-1",
		Provider:             domain.PaymentProviderXendit,
		Environment:          domain.PaymentEnvSandbox,
		Scope:                domain.PaymentScopeMerchantPayment,
		CredentialsEncrypted: encCreds,
		IsActive:             true,
	}

	repo := &fakePGRepo{
		configs: map[string]*domain.PaymentGatewayConfig{cfg.ID: cfg},
		active:  map[string]*domain.PaymentGatewayConfig{domain.PaymentScopeMerchantPayment: cfg},
		routes:  map[string]*domain.PaymentWebhookRoute{},
		bizCfg: map[string]*domain.BusinessPaymentConfig{
			"biz_nosub": {BusinessID: "biz_nosub", MerchantPaymentMode: domain.MerchantPaymentModePlatformManaged},
			"biz_off":   {BusinessID: "biz_off", MerchantPaymentMode: domain.MerchantPaymentModeDisabled},
		},
	}

	router := NewDynamicPaymentRouterWithDrivers(repo, box, map[string]ProviderDriver{
		domain.PaymentProviderXendit: NewXenditDriver(http.DefaultClient, "http://127.0.0.1:1"),
	})

	if _, err := router.GenerateDynamicQRIS(context.Background(), &domain.QRISRequest{
		TransactionID: "t1", BusinessID: "biz_nosub", AmountMinor: 100000,
	}); !errors.Is(err, domain.ErrMerchantSubAccountMissing) {
		t.Fatalf("expected ErrMerchantSubAccountMissing, got %v", err)
	}

	if _, err := router.GenerateDynamicQRIS(context.Background(), &domain.QRISRequest{
		TransactionID: "t2", BusinessID: "biz_off", AmountMinor: 100000,
	}); !errors.Is(err, domain.ErrMerchantPaymentDisabled) {
		t.Fatalf("expected ErrMerchantPaymentDisabled, got %v", err)
	}
}

func TestXenditDriverManagedSubAccountAndWebhook(t *testing.T) {
	var createdBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, _, ok := r.BasicAuth()
		if !ok || user != "xnd_development_xenplat" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v2/accounts":
			_ = json.NewDecoder(r.Body).Decode(&createdBody)
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"id":"64f100000000000000000001","type":"MANAGED","email":"owner@kopi.id","status":"INVITED","public_profile":{"business_name":"Kopi Nusantara"}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v2/accounts/64f100000000000000000001":
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"id":"64f100000000000000000001","type":"MANAGED","email":"owner@kopi.id","status":"LIVE","public_profile":{"business_name":"Kopi Nusantara"}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	drv := NewXenditDriver(srv.Client(), srv.URL)
	creds := &domain.PaymentGatewayCredentials{
		SecretKey:    "xnd_development_xenplat",
		WebhookToken: "cb_tok_managed",
	}

	info, err := drv.CreateManagedSubAccount(context.Background(), creds, "owner@kopi.id", "Kopi Nusantara")
	if err != nil {
		t.Fatalf("CreateManagedSubAccount failed: %v", err)
	}
	if info.ID != "64f100000000000000000001" || info.Type != "MANAGED" || info.Status != "INVITED" || info.BusinessName != "Kopi Nusantara" {
		t.Fatalf("unexpected sub-account info: %+v", info)
	}
	if createdBody["type"] != "MANAGED" || createdBody["email"] != "owner@kopi.id" {
		t.Fatalf("unexpected create payload sent to Xendit: %+v", createdBody)
	}
	pub, _ := createdBody["public_profile"].(map[string]any)
	if pub["business_name"] != "Kopi Nusantara" {
		t.Fatalf("unexpected public_profile: %+v", pub)
	}

	refreshed, err := drv.GetSubAccount(context.Background(), creds, info.ID)
	if err != nil {
		t.Fatalf("GetSubAccount failed: %v", err)
	}
	if refreshed.Status != "LIVE" || refreshed.ID != info.ID {
		t.Fatalf("expected LIVE sub-account, got %+v", refreshed)
	}

	// Verify account.* event webhook
	whEventReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-1",
		strings.NewReader(`{"event":"account.updated","data":{"id":"64f100000000000000000001","type":"MANAGED","status":"LIVE"}}`))
	whEventReq.Header.Set("x-callback-token", "cb_tok_managed")
	payload, err := drv.VerifyWebhookSignature(domain.PaymentEnvSandbox, creds, whEventReq)
	if err != nil {
		t.Fatalf("VerifyWebhookSignature account.updated failed: %v", err)
	}
	if payload.Event != "account.updated" || payload.ReferenceID != "64f100000000000000000001" || payload.RawStatus != "LIVE" {
		t.Fatalf("unexpected account webhook payload: %+v", payload)
	}

	// Verify flat MANAGED account webhook shape
	whFlatReq := httptest.NewRequest(http.MethodPost, "/v1/webhooks/payment/cfg-1",
		strings.NewReader(`{"id":"64f100000000000000000001","type":"MANAGED","status":"PENDING_VERIFICATION"}`))
	whFlatReq.Header.Set("x-callback-token", "cb_tok_managed")
	flatPayload, err := drv.VerifyWebhookSignature(domain.PaymentEnvSandbox, creds, whFlatReq)
	if err != nil {
		t.Fatalf("VerifyWebhookSignature flat MANAGED failed: %v", err)
	}
	if flatPayload.Event != "account.updated" || flatPayload.ReferenceID != "64f100000000000000000001" || flatPayload.RawStatus != "PENDING_VERIFICATION" {
		t.Fatalf("unexpected flat account webhook payload: %+v", flatPayload)
	}
}
