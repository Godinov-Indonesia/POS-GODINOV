package payment

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
)

const gatewayCacheTTL = 60 * time.Second

type cachedGatewayEntry struct {
	cfg       *domain.PaymentGatewayConfig
	creds     *domain.PaymentGatewayCredentials
	expiresAt time.Time
}

// DynamicPaymentRouter dynamically resolves active or historical payment gateway configs
// from Landlord DB, decrypts AES-256-GCM credentials, caches for 60s, and dispatches to real Xendit/Midtrans drivers.
type DynamicPaymentRouter struct {
	pgRepo     domain.PaymentGatewayRepository
	secretBox  *crypto.SecretBox
	httpClient *http.Client
	drivers    map[string]ProviderDriver
	cache      sync.Map // keys: "active:<scope>" or "id:<configID>" -> cachedGatewayEntry
}

func NewDynamicPaymentRouter(
	pgRepo domain.PaymentGatewayRepository,
	secretBox *crypto.SecretBox,
	httpClient *http.Client,
) *DynamicPaymentRouter {
	client := ensureHTTPClient(httpClient)
	return NewDynamicPaymentRouterWithDrivers(pgRepo, secretBox, map[string]ProviderDriver{
		domain.PaymentProviderXendit:   NewXenditDriver(client, ""),
		domain.PaymentProviderMidtrans: NewMidtransDriver(client, "", ""),
	})
}

func NewDynamicPaymentRouterWithDrivers(
	pgRepo domain.PaymentGatewayRepository,
	secretBox *crypto.SecretBox,
	drivers map[string]ProviderDriver,
) *DynamicPaymentRouter {
	return &DynamicPaymentRouter{
		pgRepo:    pgRepo,
		secretBox: secretBox,
		drivers:   drivers,
	}
}

var (
	_ domain.PaymentHubClient = (*DynamicPaymentRouter)(nil)
	_ domain.PaymentHubRouter = (*DynamicPaymentRouter)(nil)
)

func (r *DynamicPaymentRouter) InvalidateCache() {
	r.cache.Clear()
}

func (r *DynamicPaymentRouter) driverFor(provider string) (ProviderDriver, error) {
	drv, ok := r.drivers[strings.ToUpper(strings.TrimSpace(provider))]
	if !ok || drv == nil {
		return nil, fmt.Errorf("driver payment gateway %q tidak terdaftar", provider)
	}
	return drv, nil
}

func (r *DynamicPaymentRouter) decryptCredentials(cfg *domain.PaymentGatewayConfig) (*domain.PaymentGatewayCredentials, error) {
	if r.secretBox == nil {
		return nil, errors.New("SecretBox belum dikonfigurasi pada DynamicPaymentRouter")
	}
	plain, err := r.secretBox.Decrypt(cfg.CredentialsEncrypted)
	if err != nil {
		return nil, err
	}
	var creds domain.PaymentGatewayCredentials
	if err := json.Unmarshal([]byte(plain), &creds); err != nil {
		return nil, fmt.Errorf("gagal mengurai JSON kredensial gateway %s: %w", cfg.ID, err)
	}
	return &creds, nil
}

// ResolveActiveConfig returns the active platform gateway config and decrypted credentials for scope (60s TTL).
func (r *DynamicPaymentRouter) ResolveActiveConfig(ctx context.Context, scope string) (*domain.PaymentGatewayConfig, *domain.PaymentGatewayCredentials, error) {
	cacheKey := "active:" + scope
	if cached, ok := r.cache.Load(cacheKey); ok {
		entry := cached.(cachedGatewayEntry)
		if time.Now().Before(entry.expiresAt) {
			return entry.cfg, entry.creds, nil
		}
		r.cache.Delete(cacheKey)
	}

	cfg, err := r.pgRepo.GetActivePlatformConfig(ctx, scope)
	if err != nil {
		return nil, nil, err
	}
	creds, err := r.decryptCredentials(cfg)
	if err != nil {
		return nil, nil, err
	}

	entry := cachedGatewayEntry{cfg: cfg, creds: creds, expiresAt: time.Now().Add(gatewayCacheTTL)}
	r.cache.Store(cacheKey, entry)
	r.cache.Store("id:"+cfg.ID, entry)
	return cfg, creds, nil
}

// ResolveConfigByID returns a gateway config by ID including inactive/soft-deleted records so historical payments & webhooks keep working.
func (r *DynamicPaymentRouter) ResolveConfigByID(ctx context.Context, configID string) (*domain.PaymentGatewayConfig, *domain.PaymentGatewayCredentials, error) {
	cacheKey := "id:" + configID
	if cached, ok := r.cache.Load(cacheKey); ok {
		entry := cached.(cachedGatewayEntry)
		if time.Now().Before(entry.expiresAt) {
			return entry.cfg, entry.creds, nil
		}
		r.cache.Delete(cacheKey)
	}

	cfg, err := r.pgRepo.GetConfigByID(ctx, configID, true)
	if err != nil {
		return nil, nil, err
	}
	creds, err := r.decryptCredentials(cfg)
	if err != nil {
		return nil, nil, err
	}

	r.cache.Store(cacheKey, cachedGatewayEntry{cfg: cfg, creds: creds, expiresAt: time.Now().Add(gatewayCacheTTL)})
	return cfg, creds, nil
}

func (r *DynamicPaymentRouter) GenerateDynamicQRIS(ctx context.Context, req *domain.QRISRequest) (*domain.QRISResponse, error) {
	if req == nil {
		return nil, errors.New("request QRIS tidak boleh nil")
	}
	cfg, creds, err := r.ResolveActiveConfig(ctx, domain.PaymentScopeMerchantPayment)
	if err != nil {
		return nil, err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return nil, err
	}

	bizCfg, err := r.pgRepo.GetBusinessPaymentConfig(ctx, req.BusinessID)
	if err != nil {
		return nil, err
	}
	if bizCfg.MerchantPaymentMode == domain.MerchantPaymentModeDisabled {
		return nil, domain.ErrMerchantPaymentDisabled
	}

	reqCopy := *req
	if cfg.Provider == domain.PaymentProviderXendit {
		// Enforce strict xenPlatform sub-account isolation so merchant funds never mix into platform master balance.
		if bizCfg.XenditSubAccountID == nil || strings.TrimSpace(*bizCfg.XenditSubAccountID) == "" {
			return nil, domain.ErrMerchantSubAccountMissing
		}
		acctStatus := ""
		if bizCfg.XenditAccountStatus != nil {
			acctStatus = strings.ToUpper(strings.TrimSpace(*bizCfg.XenditAccountStatus))
		}
		if acctStatus == domain.XenditStatusSuspended {
			return nil, errors.New("Akun Xendit bisnis sedang ditangguhkan (SUSPENDED).")
		}
		if strings.EqualFold(cfg.Environment, domain.PaymentEnvProduction) && acctStatus != "" && acctStatus != domain.XenditStatusLive {
			return nil, fmt.Errorf("Akun Xendit Managed berstatus %s. Selesaikan pendaftaran & verifikasi KYB di Dashboard Xendit agar status menjadi LIVE.", acctStatus)
		}
		reqCopy.SubAccountID = strings.TrimSpace(*bizCfg.XenditSubAccountID)
	}

	resp, err := drv.GenerateDynamicQRIS(ctx, cfg.Environment, creds, &reqCopy)
	if err != nil {
		return nil, err
	}
	resp.GatewayConfigID = cfg.ID
	resp.Provider = cfg.Provider
	if resp.GatewayReference == "" {
		resp.GatewayReference = resp.TransactionID
	}

	var bizPtr, outletPtr *string
	if b := strings.TrimSpace(reqCopy.BusinessID); b != "" {
		bizPtr = &b
	}
	if o := strings.TrimSpace(reqCopy.OutletID); o != "" {
		outletPtr = &o
	}
	route := &domain.PaymentWebhookRoute{
		GatewayReference:    resp.GatewayReference,
		ExternalID:          cmp.Or(strings.TrimSpace(reqCopy.TransactionID), strings.TrimSpace(reqCopy.EntityID), resp.GatewayReference),
		GatewayConfigID:     cfg.ID,
		Scope:               domain.PaymentScopeMerchantPayment,
		EntityType:          cmp.Or(strings.TrimSpace(reqCopy.EntityType), domain.WebhookEntityMenuOrder),
		EntityID:            cmp.Or(strings.TrimSpace(reqCopy.EntityID), strings.TrimSpace(reqCopy.TransactionID), resp.GatewayReference),
		BusinessID:          bizPtr,
		OutletID:            outletPtr,
		ExpectedAmountMinor: reqCopy.AmountMinor,
		Status:              "PENDING",
	}
	if err := r.pgRepo.UpsertWebhookRoute(ctx, route); err != nil {
		return nil, fmt.Errorf("gagal menyimpan rute webhook QRIS: %w", err)
	}

	return resp, nil
}

func (r *DynamicPaymentRouter) CreateSubscriptionInvoice(ctx context.Context, inv *domain.SubscriptionInvoiceRequest) (*domain.CheckoutResponse, error) {
	if inv == nil {
		return nil, errors.New("request invoice langganan tidak boleh nil")
	}
	cfg, creds, err := r.ResolveActiveConfig(ctx, domain.PaymentScopeSaaSBilling)
	if err != nil {
		return nil, err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return nil, err
	}

	resp, err := drv.CreateSubscriptionInvoice(ctx, cfg.Environment, creds, inv)
	if err != nil {
		return nil, err
	}
	resp.GatewayConfigID = cfg.ID
	resp.Provider = cfg.Provider

	var bizPtr *string
	if b := strings.TrimSpace(inv.BusinessID); b != "" {
		bizPtr = &b
	}
	expectedMinor := inv.TotalMinor
	if expectedMinor == 0 {
		expectedMinor = inv.AmountMinor
	}
	route := &domain.PaymentWebhookRoute{
		GatewayReference:    resp.GatewayReference,
		ExternalID:          inv.InvoiceNumber,
		GatewayConfigID:     cfg.ID,
		Scope:               domain.PaymentScopeSaaSBilling,
		EntityType:          domain.WebhookEntitySubscriptionInvoice,
		EntityID:            cmp.Or(strings.TrimSpace(inv.InvoiceID), inv.InvoiceNumber),
		BusinessID:          bizPtr,
		ExpectedAmountMinor: expectedMinor,
		Status:              "PENDING",
	}
	if err := r.pgRepo.UpsertWebhookRoute(ctx, route); err != nil {
		return nil, fmt.Errorf("gagal menyimpan rute webhook tagihan SaaS: %w", err)
	}

	return resp, nil
}

func (r *DynamicPaymentRouter) resolveHistoricalRouteContext(ctx context.Context, configID, referenceID string) (context.Context, string, error) {
	route, routeErr := r.pgRepo.GetWebhookRouteByRef(ctx, referenceID)
	resolvedConfigID := strings.TrimSpace(configID)
	if routeErr == nil && route != nil {
		if resolvedConfigID == "" {
			resolvedConfigID = route.GatewayConfigID
		}
		if subAccountIDFromCtx(ctx) == "" && route.BusinessID != nil && strings.TrimSpace(*route.BusinessID) != "" {
			if bizCfg, bErr := r.pgRepo.GetBusinessPaymentConfig(ctx, *route.BusinessID); bErr == nil && bizCfg != nil && bizCfg.XenditSubAccountID != nil {
				ctx = WithSubAccountID(ctx, *bizCfg.XenditSubAccountID)
			}
		}
	}
	if resolvedConfigID == "" {
		return ctx, "", domain.ErrPaymentGatewayNotConfigured
	}
	return ctx, resolvedConfigID, nil
}

func (r *DynamicPaymentRouter) CheckPaymentStatus(ctx context.Context, referenceID string) (*domain.PaymentStatusResult, error) {
	return r.CheckPaymentStatusWithConfig(ctx, "", referenceID)
}

func (r *DynamicPaymentRouter) CheckPaymentStatusWithConfig(ctx context.Context, configID, referenceID string) (*domain.PaymentStatusResult, error) {
	ctx, resolvedConfigID, err := r.resolveHistoricalRouteContext(ctx, configID, referenceID)
	if err != nil {
		return nil, err
	}
	cfg, creds, err := r.ResolveConfigByID(ctx, resolvedConfigID)
	if err != nil {
		return nil, err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return nil, err
	}
	return drv.CheckPaymentStatus(ctx, cfg.Environment, creds, referenceID)
}

func (r *DynamicPaymentRouter) CancelPayment(ctx context.Context, referenceID string) error {
	return r.CancelPaymentWithConfig(ctx, "", referenceID)
}

func (r *DynamicPaymentRouter) CancelPaymentWithConfig(ctx context.Context, configID, referenceID string) error {
	ctx, resolvedConfigID, err := r.resolveHistoricalRouteContext(ctx, configID, referenceID)
	if err != nil {
		return err
	}
	cfg, creds, err := r.ResolveConfigByID(ctx, resolvedConfigID)
	if err != nil {
		return err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return err
	}
	return drv.CancelPayment(ctx, cfg.Environment, creds, referenceID)
}

func (r *DynamicPaymentRouter) VerifyWebhookForConfig(ctx context.Context, configID string, req *http.Request) (*domain.PaymentHubWebhookPayload, error) {
	cfg, creds, err := r.ResolveConfigByID(ctx, configID)
	if err != nil {
		return nil, err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return nil, err
	}
	payload, err := drv.VerifyWebhookSignature(cfg.Environment, creds, req)
	if err != nil {
		return nil, err
	}
	payload.GatewayConfigID = cfg.ID
	payload.Provider = cfg.Provider
	return payload, nil
}

func (r *DynamicPaymentRouter) TestGatewayConfig(ctx context.Context, cfg *domain.PaymentGatewayConfig) error {
	if cfg == nil {
		return domain.ErrPaymentGatewayNotFound
	}
	creds, err := r.decryptCredentials(cfg)
	if err != nil {
		return err
	}
	drv, err := r.driverFor(cfg.Provider)
	if err != nil {
		return err
	}
	return drv.TestConnection(ctx, cfg.Environment, creds)
}

func (r *DynamicPaymentRouter) resolveActiveXenditMerchantDriver(ctx context.Context) (*XenditDriver, *domain.PaymentGatewayCredentials, error) {
	cfg, creds, err := r.ResolveActiveConfig(ctx, domain.PaymentScopeMerchantPayment)
	if err != nil {
		return nil, nil, err
	}
	if cfg.Provider != domain.PaymentProviderXendit {
		return nil, nil, fmt.Errorf("%w: gateway pembayaran merchant aktif bukan XENDIT (%s)", domain.ErrPaymentGatewayInvalidInput, cfg.Provider)
	}
	drv, err := r.driverFor(domain.PaymentProviderXendit)
	if err != nil {
		return nil, nil, err
	}
	xDrv, ok := drv.(*XenditDriver)
	if !ok {
		return nil, nil, errors.New("driver Xendit tidak mendukung manajemen sub-akun xenPlatform")
	}
	return xDrv, creds, nil
}

func (r *DynamicPaymentRouter) CreateManagedSubAccount(ctx context.Context, email, businessName string) (*domain.XenditSubAccountInfo, error) {
	xDrv, creds, err := r.resolveActiveXenditMerchantDriver(ctx)
	if err != nil {
		return nil, err
	}
	return xDrv.CreateManagedSubAccount(ctx, creds, email, businessName)
}

func (r *DynamicPaymentRouter) GetManagedSubAccount(ctx context.Context, accountID string) (*domain.XenditSubAccountInfo, error) {
	xDrv, creds, err := r.resolveActiveXenditMerchantDriver(ctx)
	if err != nil {
		return nil, err
	}
	return xDrv.GetSubAccount(ctx, creds, accountID)
}

func (r *DynamicPaymentRouter) VerifyWebhookSignature(_ *http.Request) (*domain.PaymentHubWebhookPayload, error) {
	return nil, errors.New("gunakan VerifyWebhookForConfig dengan gateway config ID (/v1/webhooks/payment/{id})")
}

func (r *DynamicPaymentRouter) CreateVirtualAccount(_ context.Context, _ *domain.VARequest) (*domain.VAResponse, error) {
	return nil, errors.New("pembuatan Virtual Account langsung belum didukung pada gateway dinamis")
}

func (r *DynamicPaymentRouter) CreateDisbursement(_ context.Context, _ *domain.DisbursementRequest) (*domain.DisbursementResponse, error) {
	return nil, errors.New("pencairan dana otomatis belum didukung pada gateway dinamis")
}

func (r *DynamicPaymentRouter) CheckDisbursementStatus(_ context.Context, _ string) (*domain.DisbursementResult, error) {
	return nil, errors.New("cek status pencairan dana belum didukung pada gateway dinamis")
}
