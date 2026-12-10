package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/token"
	"posgodinov-backend/pkg/utils"
)

type LandlordService interface {
	// Autentikasi Superadmin
	Login(ctx context.Context, req *domain.LandlordLoginRequest) (*domain.LandlordLoginResponse, error)
	GetMe(ctx context.Context, userID string) (*domain.LandlordUser, error)
	Impersonate(ctx context.Context, adminID, businessID string) (*domain.ImpersonateResponse, error)

	// Manajemen Fitur & Paket
	ListFeatures(ctx context.Context) ([]domain.SaaSFeature, error)
	ListPlans(ctx context.Context) ([]domain.Plan, error)
	UpdatePlan(ctx context.Context, adminID, planID string, req *domain.UpdatePlanRequest) (*domain.Plan, error)
	UpdatePlanFeature(ctx context.Context, adminID, planID, featureKey string, isEnabled bool, limitValue int64, extraConfig domain.JSONB) error

	// Tenant Overrides
	ListOverrides(ctx context.Context, businessID string) ([]domain.TenantFeatureOverride, error)
	CreateOverride(ctx context.Context, adminID string, override *domain.TenantFeatureOverride) error
	DeleteOverride(ctx context.Context, adminID, overrideID, businessID string) error

	// Kampanye Iklan In-App
	ListCampaigns(ctx context.Context, targetTier, placement string) ([]domain.SaaSCampaign, error)
	CreateCampaign(ctx context.Context, adminID string, campaign *domain.SaaSCampaign) error
	GetCampaign(ctx context.Context, id string) (*domain.SaaSCampaign, error)
	UpdateCampaign(ctx context.Context, adminID string, campaign *domain.SaaSCampaign) error
	DeleteCampaign(ctx context.Context, adminID, id string) error

	// CMS Landing Page
	GetLandingSettings(ctx context.Context) ([]domain.LandingPageSetting, error)
	UpdateLandingSetting(ctx context.Context, adminID, key string, value domain.JSONB, desc string) error
	TriggerLandingRevalidate(ctx context.Context) error

	// Public Landing Page Aggregator
	GetPublicLandingPage(ctx context.Context) (map[string]any, error)

	// Merchant Subscription & Campaigns Self-Service
	GetTenantSubscription(ctx context.Context, businessID string) (map[string]any, error)
	CheckoutSubscription(ctx context.Context, businessID string, req *domain.CheckoutSubscriptionRequest) (*domain.CheckoutSubscriptionResponse, error)
	HandleVerifiedSubscriptionWebhook(ctx context.Context, payload *domain.PaymentHubWebhookPayload) error
	ListBusinessInvoices(ctx context.Context, businessID string) ([]domain.SubscriptionInvoice, error)
	GetBusinessInvoice(ctx context.Context, businessID, invoiceNumber string) (*domain.SubscriptionInvoice, error)
	GetTenantCampaigns(ctx context.Context, businessID, placement string) ([]domain.SaaSCampaign, error)
	RecordCampaignClick(ctx context.Context, campaignID string) error

	// Manajemen Direktori Tenant & Suspensi
	ListBusinesses(ctx context.Context, search, status, planID string, page, limit int) ([]*domain.BusinessWithSubscription, int64, error)
	GetBusinessDetail(ctx context.Context, businessID string) (*domain.BusinessDetailResponse, error)
	UpdateBusinessSubscription(ctx context.Context, adminID, businessID string, req *domain.UpdateBusinessSubscriptionRequest) error
	SuspendBusiness(ctx context.Context, adminID, businessID, reason string) error
	UnsuspendBusiness(ctx context.Context, adminID, businessID string) error
	GetMetricsOverview(ctx context.Context) (*domain.LandlordMetricsOverview, error)

	// Audit Trail Superadmin
	ListAuditLogs(ctx context.Context, page, limit int) ([]domain.LandlordAuditLog, int64, error)
}

type LandlordOption func(*landlordService)

func WithLandlordPaymentHub(client domain.PaymentHubClient) LandlordOption {
	return func(s *landlordService) {
		s.paymentHub = client
	}
}

func WithLandlordPaymentGatewayRepo(pgRepo domain.PaymentGatewayRepository) LandlordOption {
	return func(s *landlordService) {
		s.pgRepo = pgRepo
	}
}

func WithLandlordRevalidateConfig(url, secret string) LandlordOption {
	return func(s *landlordService) {
		s.revalidateURL = url
		s.revalidateSecret = secret
	}
}

func WithLandlordHTTPClient(client *http.Client) LandlordOption {
	return func(s *landlordService) {
		s.httpClient = client
	}
}

func WithLandlordTxManager(tm database.TransactionManager) LandlordOption {
	return func(s *landlordService) {
		s.txManager = tm
	}
}

func WithLandlordSupplierCampaignProvider(provider domain.SupplierCampaignProvider) LandlordOption {
	return func(s *landlordService) {
		s.supplierCampaignProvider = provider
	}
}

type landlordService struct {
	landlordRepo             domain.LandlordRepository
	saasRepo                 domain.SaaSRepository
	businessRepo             domain.BusinessRepository
	tokenMaker               token.TokenMaker
	policyEngine             domain.PolicyEngine
	paymentHub               domain.PaymentHubClient
	pgRepo                   domain.PaymentGatewayRepository
	txManager                database.TransactionManager
	supplierCampaignProvider domain.SupplierCampaignProvider
	revalidateURL            string
	revalidateSecret         string
	httpClient               *http.Client
}

func (s *landlordService) SetSupplierCampaignProvider(provider domain.SupplierCampaignProvider) {
	s.supplierCampaignProvider = provider
}

func (s *landlordService) withTx(ctx context.Context, fn func(ctx context.Context) error) error {
	if s.txManager != nil {
		return s.txManager.WithTransaction(ctx, fn)
	}
	return fn(ctx)
}

func NewLandlordService(
	landlordRepo domain.LandlordRepository,
	saasRepo domain.SaaSRepository,
	businessRepo domain.BusinessRepository,
	tokenMaker token.TokenMaker,
	policyEngine domain.PolicyEngine,
	opts ...LandlordOption,
) LandlordService {
	s := &landlordService{
		landlordRepo: landlordRepo,
		saasRepo:     saasRepo,
		businessRepo: businessRepo,
		tokenMaker:   tokenMaker,
		policyEngine: policyEngine,
	}
	for _, opt := range opts {
		opt(s)
	}
	return s
}

func (s *landlordService) Login(ctx context.Context, req *domain.LandlordLoginRequest) (*domain.LandlordLoginResponse, error) {
	user, err := s.landlordRepo.GetUserByEmail(ctx, req.Email)
	if err != nil {
		return nil, errors.New("email atau password salah")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, errors.New("email atau password salah")
	}

	accessToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:    user.ID,
		Email: user.Email,
		Type:  "landlord",
		Role:  user.Role,
	}, 8*time.Hour)
	if err != nil {
		return nil, errors.New("gagal menerbitkan token landlord")
	}

	return &domain.LandlordLoginResponse{
		AccessToken: accessToken,
		User:        user,
	}, nil
}

func (s *landlordService) GetMe(ctx context.Context, userID string) (*domain.LandlordUser, error) {
	return s.landlordRepo.GetUserByID(ctx, userID)
}

func (s *landlordService) Impersonate(ctx context.Context, adminID, businessID string) (*domain.ImpersonateResponse, error) {
	admin, err := s.landlordRepo.GetUserByID(ctx, adminID)
	if err != nil {
		return nil, errors.New("admin tidak ditemukan")
	}

	business, err := s.businessRepo.GetByID(ctx, businessID)
	if err != nil {
		return nil, errors.New("bisnis tidak ditemukan")
	}

	// Terbitkan token bertenggat singkat (30 menit) dengan klaim impersonasi
	accessToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:             business.ID,
		Email:          business.Email,
		Type:           "access",
		BusinessID:     business.ID,
		IsImpersonated: true,
		ImpersonatedBy: admin.ID,
	}, 30*time.Minute)
	if err != nil {
		return nil, errors.New("gagal menerbitkan token impersonasi")
	}

	refreshToken, err := s.tokenMaker.CreateToken(token.Payload{
		ID:             business.ID,
		Email:          business.Email,
		Type:           "refresh",
		BusinessID:     business.ID,
		IsImpersonated: true,
		ImpersonatedBy: admin.ID,
	}, 30*time.Minute)
	if err != nil {
		return nil, errors.New("gagal menerbitkan token impersonasi")
	}

	// Catat di audit log secara permanen
	impMeta, _ := json.Marshal(map[string]string{
		"business_name": business.Name,
		"admin_email":   admin.Email,
	})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		UserID:     admin.ID,
		Action:     "IMPERSONATE",
		TargetType: "BUSINESS",
		TargetID:   business.ID,
		Metadata:   domain.JSONB(impMeta),
	})

	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:3000"
	}
	bizJSON, _ := json.Marshal(business)
	redirectURL := fmt.Sprintf(
		"%s/impersonate?token=%s&refresh_token=%s&business=%s",
		frontendURL,
		accessToken,
		refreshToken,
		url.QueryEscape(string(bizJSON)),
	)

	return &domain.ImpersonateResponse{
		AccessToken:        accessToken,
		ImpersonationToken: accessToken,
		RefreshToken:       refreshToken,
		RedirectURL:        redirectURL,
		ExpiresIn:          1800,
		Business:           business,
	}, nil
}

func (s *landlordService) ListFeatures(ctx context.Context) ([]domain.SaaSFeature, error) {
	return s.saasRepo.ListFeatures(ctx)
}

func (s *landlordService) ListPlans(ctx context.Context) ([]domain.Plan, error) {
	return s.saasRepo.ListPlans(ctx, false)
}

func (s *landlordService) UpdatePlan(ctx context.Context, adminID, planID string, req *domain.UpdatePlanRequest) (*domain.Plan, error) {
	if req == nil {
		return nil, errors.New("permintaan tidak valid")
	}

	plan, err := s.saasRepo.GetPlanByID(ctx, planID)
	if err != nil {
		return nil, fmt.Errorf("paket tidak ditemukan: %w", err)
	}
	if plan == nil {
		return nil, errors.New("paket tidak ditemukan")
	}

	if req.PriceMinor != nil {
		if *req.PriceMinor < 0 {
			return nil, errors.New("harga paket tidak boleh negatif")
		}
		plan.PriceMinor = *req.PriceMinor
	}
	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		plan.Name = strings.TrimSpace(*req.Name)
	}
	if req.Description != nil {
		plan.Description = *req.Description
	}
	if req.BillingCycle != nil && strings.TrimSpace(*req.BillingCycle) != "" {
		plan.BillingCycle = strings.ToUpper(strings.TrimSpace(*req.BillingCycle))
	}
	if req.IsPublic != nil {
		plan.IsPublic = *req.IsPublic
	}
	if req.IsActive != nil {
		plan.IsActive = *req.IsActive
	}
	if req.SortOrder != nil {
		plan.SortOrder = *req.SortOrder
	}

	if err := s.saasRepo.UpdatePlan(ctx, plan); err != nil {
		return nil, fmt.Errorf("gagal memperbarui paket: %w", err)
	}

	if err := s.policyEngine.InvalidatePlan(ctx, planID); err != nil {
		s.policyEngine.InvalidateCache("")
	}

	meta, _ := json.Marshal(map[string]interface{}{
		"plan_code":   plan.Code,
		"price_minor": plan.PriceMinor,
	})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "UPDATE_PLAN",
		TargetType: "PLAN",
		TargetID:   planID,
		Metadata:   domain.JSONB(meta),
	})

	return plan, nil
}

func (s *landlordService) UpdatePlanFeature(ctx context.Context, adminID, planID, featureKey string, isEnabled bool, limitValue int64, extraConfig domain.JSONB) error {
	pf := &domain.PlanFeature{
		PlanID:      planID,
		FeatureKey:  featureKey,
		IsEnabled:   isEnabled,
		LimitValue:  limitValue,
		ExtraConfig: extraConfig,
	}
	if err := s.saasRepo.UpdatePlanFeature(ctx, pf); err != nil {
		return err
	}

	// Broadcast invalidasi ke semua tenant plan ini
	if err := s.policyEngine.InvalidatePlan(ctx, planID); err != nil {
		s.policyEngine.InvalidateCache("")
	}

	pfMeta, _ := json.Marshal(map[string]string{"feature": featureKey})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "UPDATE_PLAN_FEATURE",
		TargetType: "PLAN",
		TargetID:   planID,
		Metadata:   domain.JSONB(pfMeta),
	})

	return nil
}

func (s *landlordService) ListOverrides(ctx context.Context, businessID string) ([]domain.TenantFeatureOverride, error) {
	return s.saasRepo.ListActiveOverrides(ctx, businessID)
}

func (s *landlordService) CreateOverride(ctx context.Context, adminID string, override *domain.TenantFeatureOverride) error {
	if override.ID == "" {
		override.ID = utils.NewUUID()
	}
	if adminID != "" {
		override.CreatedBy = &adminID
	}
	if err := s.saasRepo.CreateOverride(ctx, override); err != nil {
		return err
	}

	// Invalidasi cache tenant
	s.policyEngine.InvalidateCache(override.BusinessID)

	ovMeta, _ := json.Marshal(map[string]string{"feature": override.FeatureKey})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "CREATE_OVERRIDE",
		TargetType: "TENANT_OVERRIDE",
		TargetID:   override.BusinessID,
		Metadata:   domain.JSONB(ovMeta),
	})

	return nil
}

func (s *landlordService) DeleteOverride(ctx context.Context, adminID, overrideID, businessID string) error {
	if err := s.saasRepo.DeleteOverride(ctx, overrideID); err != nil {
		return err
	}

	// Invalidasi cache tenant
	s.policyEngine.InvalidateCache(businessID)

	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "DELETE_OVERRIDE",
		TargetType: "TENANT_OVERRIDE",
		TargetID:   overrideID,
	})

	return nil
}

func (s *landlordService) ListCampaigns(ctx context.Context, targetTier, placement string) ([]domain.SaaSCampaign, error) {
	return s.saasRepo.ListActiveCampaigns(ctx, targetTier, placement)
}

func (s *landlordService) CreateCampaign(ctx context.Context, adminID string, campaign *domain.SaaSCampaign) error {
	if campaign.ID == "" {
		campaign.ID = utils.NewUUID()
	}
	if campaign.StartsAt.IsZero() {
		campaign.StartsAt = time.Now()
	}
	if err := s.saasRepo.CreateCampaign(ctx, campaign); err != nil {
		return err
	}
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "CREATE_CAMPAIGN",
		TargetType: "CAMPAIGN",
		TargetID:   campaign.Title,
	})

	// Fire-and-forget revalidation
	go func() {
		revalCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.TriggerLandingRevalidate(revalCtx)
	}()

	return nil
}

func (s *landlordService) GetCampaign(ctx context.Context, id string) (*domain.SaaSCampaign, error) {
	return s.saasRepo.GetCampaignByID(ctx, id)
}

func (s *landlordService) UpdateCampaign(ctx context.Context, adminID string, campaign *domain.SaaSCampaign) error {
	if err := s.saasRepo.UpdateCampaign(ctx, campaign); err != nil {
		return err
	}
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "UPDATE_CAMPAIGN",
		TargetType: "CAMPAIGN",
		TargetID:   campaign.ID,
	})

	// Fire-and-forget revalidation
	go func() {
		revalCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.TriggerLandingRevalidate(revalCtx)
	}()

	return nil
}

func (s *landlordService) DeleteCampaign(ctx context.Context, adminID, id string) error {
	if err := s.saasRepo.DeleteCampaign(ctx, id); err != nil {
		return err
	}
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "DELETE_CAMPAIGN",
		TargetType: "CAMPAIGN",
		TargetID:   id,
	})

	// Fire-and-forget revalidation
	go func() {
		revalCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.TriggerLandingRevalidate(revalCtx)
	}()

	return nil
}

func (s *landlordService) GetLandingSettings(ctx context.Context) ([]domain.LandingPageSetting, error) {
	return s.landlordRepo.GetLandingSettings(ctx)
}

func (s *landlordService) UpdateLandingSetting(ctx context.Context, adminID, key string, value domain.JSONB, desc string) error {
	setting := &domain.LandingPageSetting{
		Key:         key,
		Value:       value,
		Description: desc,
		UpdatedAt:   time.Now(),
		UpdatedBy:   &adminID,
	}
	if err := s.landlordRepo.UpsertLandingSetting(ctx, setting); err != nil {
		return err
	}
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		UserID:     adminID,
		Action:     "UPDATE_LANDING_SETTING",
		TargetType: "LANDING_SETTING",
		TargetID:   key,
	})

	// Fire-and-forget revalidation
	go func() {
		revalCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = s.TriggerLandingRevalidate(revalCtx)
	}()

	return nil
}

func (s *landlordService) TriggerLandingRevalidate(ctx context.Context) error {
	if s.revalidateURL == "" {
		return nil
	}

	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: 5 * time.Second}
	}

	reqURL := s.revalidateURL
	separator := "?"
	if strings.Contains(reqURL, "?") {
		separator = "&"
	}
	reqURL = fmt.Sprintf("%s%stag=landing-page&secret=%s", reqURL, separator, url.QueryEscape(s.revalidateSecret))

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, reqURL, nil)
	if err != nil {
		log.Printf("[revalidate] error creating request: %v", err)
		return err
	}

	resp, err := client.Do(req)
	if err != nil {
		log.Printf("[revalidate] error triggering landing revalidate: %v", err)
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		log.Printf("[revalidate] non-2xx status code: %d", resp.StatusCode)
		return fmt.Errorf("revalidate gagal dengan status %d", resp.StatusCode)
	}

	return nil
}

func (s *landlordService) GetPublicLandingPage(ctx context.Context) (map[string]any, error) {
	banners, _ := s.landlordRepo.GetActiveHeroBanners(ctx)
	faqs, _ := s.landlordRepo.GetActiveFAQs(ctx)
	announcements, _ := s.landlordRepo.GetActiveAnnouncements(ctx)
	plans, _ := s.saasRepo.ListPlans(ctx, true)
	settings, _ := s.landlordRepo.GetLandingSettings(ctx)

	settingsMap := make(map[string]any)
	for _, st := range settings {
		settingsMap[st.Key] = st.Value
	}

	return map[string]any{
		"hero_banners":  banners,
		"faqs":          faqs,
		"announcements": announcements,
		"plans":         plans,
		"settings":      settingsMap,
	}, nil
}

func (s *landlordService) GetTenantSubscription(ctx context.Context, businessID string) (map[string]any, error) {
	sub, err := s.saasRepo.GetSubscriptionByBusinessID(ctx, businessID)
	if err != nil || sub == nil {
		freePlan, _ := s.saasRepo.GetPlanByID(ctx, "plan_free")
		sub = &domain.Subscription{
			BusinessID: businessID,
			PlanID:     "plan_free",
			Plan:       freePlan,
			Status:     "ACTIVE",
			StartedAt:  time.Now(),
		}
	}
	policy, err := s.policyEngine.GetEffectivePolicy(ctx, businessID)
	if err != nil {
		return nil, err
	}
	plans, _ := s.saasRepo.ListPlans(ctx, true)
	wallet, _ := s.saasRepo.GetWalletByBusinessID(ctx, businessID)

	return map[string]any{
		"subscription":     sub,
		"policy":           policy,
		"effective_policy": policy,
		"plans":            plans,
		"wallet":           wallet,
	}, nil
}

func (s *landlordService) CheckoutSubscription(ctx context.Context, businessID string, req *domain.CheckoutSubscriptionRequest) (*domain.CheckoutSubscriptionResponse, error) {
	if req.PlanID == "" {
		return nil, errors.New("plan_id tidak boleh kosong")
	}

	plan, err := s.saasRepo.GetPlanByID(ctx, req.PlanID)
	if err != nil || plan == nil {
		return nil, errors.New("paket langganan tidak ditemukan")
	}

	sub, err := s.saasRepo.GetSubscriptionByBusinessID(ctx, businessID)
	if err != nil || sub == nil {
		sub = &domain.Subscription{
			ID:         utils.NewUUID(),
			BusinessID: businessID,
			PlanID:     "plan_free",
			Status:     "ACTIVE",
			StartedAt:  time.Now(),
		}
		if createErr := s.saasRepo.CreateSubscription(ctx, sub); createErr != nil {
			return nil, errors.New("langganan bisnis tidak ditemukan")
		}
	}

	amount := plan.PriceMinor
	tax := int64(float64(amount) * 0.11)
	total := amount + tax
	now := time.Now()
	invNum := fmt.Sprintf("INV-%s-%d", now.Format("20060102"), now.UnixNano()%100000)

	// 1. Bayar via Wallet balance
	if req.PaymentMethod == "WALLET" {
		var oldPlanID string
		err := s.withTx(ctx, func(txCtx context.Context) error {
			wallet, err := s.saasRepo.GetWalletByBusinessID(txCtx, businessID)
			if err != nil || wallet == nil {
				return errors.New("dompet merchant tidak ditemukan")
			}
			if wallet.IsFrozen {
				return errors.New("dompet merchant sedang dibekukan")
			}
			if wallet.BalanceMinor < total {
				return errors.New("saldo dompet tidak mencukupi untuk upgrade")
			}

			currentSub, err := s.saasRepo.GetSubscriptionByBusinessID(txCtx, businessID)
			if err != nil || currentSub == nil {
				return errors.New("langganan bisnis tidak ditemukan")
			}

			wallet.BalanceMinor -= total
			wallet.UpdatedAt = now
			if err := s.saasRepo.UpdateWallet(txCtx, wallet); err != nil {
				return fmt.Errorf("gagal memotong saldo dompet: %w", err)
			}

			oldPlanID = currentSub.PlanID
			currentSub.PlanID = plan.ID
			currentSub.Plan = plan
			currentSub.Status = "ACTIVE"
			currentSub.UpdatedAt = now
			currentSub.ExpiresAt = calcSubscriptionExpiry(now, currentSub.ExpiresAt, plan.BillingCycle)
			if err := s.saasRepo.UpdateSubscription(txCtx, currentSub); err != nil {
				return fmt.Errorf("gagal mengupdate langganan: %w", err)
			}

			inv := &domain.SubscriptionInvoice{
				ID:               utils.NewUUID(),
				BusinessID:       businessID,
				SubscriptionID:   currentSub.ID,
				InvoiceNumber:    invNum,
				PlanID:           plan.ID,
				BillingCycle:     plan.BillingCycle,
				AmountMinor:      amount,
				TaxMinor:         tax,
				TotalMinor:       total,
				Status:           "PAID",
				PaymentGateway:   "WALLET",
				GatewayReference: invNum,
				PaymentMethod:    "WALLET",
				PaidAt:           &now,
				ExpiredAt:        now,
				CreatedAt:        now,
			}
			if err := s.saasRepo.CreateInvoice(txCtx, inv); err != nil {
				return fmt.Errorf("gagal membuat invoice: %w", err)
			}

			if err := s.saasRepo.CreateSubscriptionLog(txCtx, &domain.SubscriptionLog{
				ID:             utils.NewUUID(),
				SubscriptionID: currentSub.ID,
				BusinessID:     businessID,
				Event:          "CHECKOUT_WALLET",
				FromPlanID:     &oldPlanID,
				ToPlanID:       plan.ID,
				Remarks:        fmt.Sprintf("Upgrade ke %s via Saldo Wallet", plan.Name),
				CreatedAt:      now,
			}); err != nil {
				return fmt.Errorf("gagal mencatat log langganan: %w", err)
			}

			return nil
		})
		if err != nil {
			return nil, err
		}

		s.policyEngine.InvalidateCache(businessID)

		return &domain.CheckoutSubscriptionResponse{
			PaymentMethod: "WALLET",
			Status:        "PAID",
			InvoiceNumber: invNum,
		}, nil
	}

	// 2. Bayar via Gateway (QRIS / VA / dll)
	if s.paymentHub == nil {
		return nil, domain.ErrPaymentGatewayNotConfigured
	}

	invID := utils.NewUUID()
	var customerEmail string
	if s.businessRepo != nil {
		if biz, bErr := s.businessRepo.GetByID(ctx, businessID); bErr == nil && biz != nil {
			customerEmail = biz.Email
		}
	}
	frontendURL := strings.TrimRight(os.Getenv("FRONTEND_URL"), "/")
	if frontendURL == "" {
		frontendURL = "http://localhost:3000"
	}

	checkoutResp, err := s.paymentHub.CreateSubscriptionInvoice(ctx, &domain.SubscriptionInvoiceRequest{
		InvoiceID:          invID,
		InvoiceNumber:      invNum,
		BusinessID:         businessID,
		PlanName:           plan.Name,
		AmountMinor:        amount,
		TaxMinor:           tax,
		TotalMinor:         total,
		PaymentMethod:      req.PaymentMethod,
		CustomerEmail:      customerEmail,
		SuccessRedirectURL: fmt.Sprintf("%s/dashboard/billing?invoice=%s&status=success", frontendURL, url.QueryEscape(invNum)),
		FailureRedirectURL: fmt.Sprintf("%s/dashboard/billing?invoice=%s&status=failed", frontendURL, url.QueryEscape(invNum)),
	})
	if err != nil {
		return nil, fmt.Errorf("gagal membuat invoice pembayaran: %w", err)
	}

	expiredAt := now.Add(24 * time.Hour)
	if checkoutResp.ExpiredAt != nil && !checkoutResp.ExpiredAt.IsZero() {
		expiredAt = *checkoutResp.ExpiredAt
	}

	gatewayName := strings.TrimSpace(checkoutResp.Provider)
	if gatewayName == "" {
		gatewayName = "PAYMENT_GATEWAY"
	}
	var cfgIDPtr, providerPtr *string
	if cid := strings.TrimSpace(checkoutResp.GatewayConfigID); cid != "" {
		cfgIDPtr = &cid
	}
	if prov := strings.TrimSpace(checkoutResp.Provider); prov != "" {
		providerPtr = &prov
	}

	inv := &domain.SubscriptionInvoice{
		ID:               invID,
		BusinessID:       businessID,
		SubscriptionID:   sub.ID,
		InvoiceNumber:    invNum,
		PlanID:           plan.ID,
		BillingCycle:     plan.BillingCycle,
		AmountMinor:      amount,
		TaxMinor:         tax,
		TotalMinor:       total,
		Status:           "PENDING",
		PaymentGateway:   gatewayName,
		GatewayConfigID:  cfgIDPtr,
		Provider:         providerPtr,
		GatewayReference: checkoutResp.GatewayReference,
		PaymentMethod:    req.PaymentMethod,
		PaymentURL:       checkoutResp.PaymentURL,
		VANumber:         checkoutResp.VANumber,
		QRPayload:        checkoutResp.QRPayload,
		ExpiredAt:        expiredAt,
		CreatedAt:        now,
	}

	err = s.withTx(ctx, func(txCtx context.Context) error {
		if err := s.saasRepo.CreateInvoice(txCtx, inv); err != nil {
			return fmt.Errorf("gagal menyimpan invoice: %w", err)
		}

		return s.saasRepo.CreateSubscriptionLog(txCtx, &domain.SubscriptionLog{
			ID:             utils.NewUUID(),
			SubscriptionID: sub.ID,
			BusinessID:     businessID,
			Event:          "CHECKOUT_INITIATED",
			FromPlanID:     &sub.PlanID,
			ToPlanID:       plan.ID,
			Remarks:        fmt.Sprintf("Checkout initiated with method %s", req.PaymentMethod),
			CreatedAt:      now,
		})
	})
	if err != nil {
		return nil, err
	}

	return &domain.CheckoutSubscriptionResponse{
		PaymentMethod:    req.PaymentMethod,
		Status:           "PENDING",
		InvoiceNumber:    invNum,
		GatewayReference: checkoutResp.GatewayReference,
		PaymentURL:       checkoutResp.PaymentURL,
		QRPayload:        checkoutResp.QRPayload,
		QRImageURL:       checkoutResp.QRImageURL,
		VANumber:         checkoutResp.VANumber,
		ExpiredAt:        &expiredAt,
	}, nil
}

func (s *landlordService) HandleVerifiedSubscriptionWebhook(ctx context.Context, payload *domain.PaymentHubWebhookPayload) error {
	if payload == nil {
		return errors.New("payload webhook tidak boleh nil")
	}
	return s.applySubscriptionPaymentEvent(ctx, payload, "Upgrade via payment webhook invoice %s")
}

func (s *landlordService) applySubscriptionPaymentEvent(ctx context.Context, payload *domain.PaymentHubWebhookPayload, remarksFmt string) error {
	now := time.Now()
	var invalidatedBusinessID string
	var settledRef string
	var finalRouteStatus string

	err := s.withTx(ctx, func(txCtx context.Context) error {
		inv, err := s.saasRepo.GetInvoiceByReferenceForUpdate(txCtx, payload.ReferenceID)
		if (err != nil || inv == nil) && payload.ExternalID != "" && payload.ExternalID != payload.ReferenceID {
			inv, err = s.saasRepo.GetInvoiceByReferenceForUpdate(txCtx, payload.ExternalID)
		}
		if err != nil || inv == nil {
			return errors.New("invoice pembayaran tidak ditemukan")
		}
		settledRef = inv.GatewayReference

		// Idempotency check: jika sudah PAID, jangan proses ulang.
		if inv.Status == "PAID" {
			finalRouteStatus = "PAID"
			return nil
		}

		if payload.Event == "payment.settled" {
			if payload.AmountMinor > 0 && payload.AmountMinor != inv.TotalMinor {
				return fmt.Errorf("nominal pembayaran webhook (%d sen) tidak cocok dengan total invoice (%d sen)", payload.AmountMinor, inv.TotalMinor)
			}

			if err := s.saasRepo.UpdateInvoiceStatus(txCtx, inv.ID, "PAID", &now); err != nil {
				return err
			}

			sub, err := s.saasRepo.GetSubscriptionByBusinessID(txCtx, inv.BusinessID)
			if err != nil || sub == nil {
				return fmt.Errorf("langganan untuk bisnis %s tidak ditemukan", inv.BusinessID)
			}

			oldPlanID := sub.PlanID
			sub.PlanID = inv.PlanID
			sub.Plan = nil
			sub.Status = "ACTIVE"
			sub.UpdatedAt = now
			sub.ExpiresAt = calcSubscriptionExpiry(now, sub.ExpiresAt, inv.BillingCycle)
			if err := s.saasRepo.UpdateSubscription(txCtx, sub); err != nil {
				return err
			}

			if err := s.saasRepo.CreateSubscriptionLog(txCtx, &domain.SubscriptionLog{
				ID:             utils.NewUUID(),
				SubscriptionID: sub.ID,
				BusinessID:     inv.BusinessID,
				Event:          "UPGRADED",
				FromPlanID:     &oldPlanID,
				ToPlanID:       inv.PlanID,
				Remarks:        fmt.Sprintf(remarksFmt, inv.InvoiceNumber),
				CreatedAt:      now,
			}); err != nil {
				return err
			}

			invalidatedBusinessID = inv.BusinessID
			finalRouteStatus = "PAID"
		} else if payload.Event == "payment.expired" {
			if inv.Status == "PENDING" {
				if err := s.saasRepo.UpdateInvoiceStatus(txCtx, inv.ID, "EXPIRED", nil); err != nil {
					return err
				}
			}
			finalRouteStatus = "EXPIRED"
		}

		return nil
	})
	if err != nil {
		return err
	}

	if invalidatedBusinessID != "" && s.policyEngine != nil {
		s.policyEngine.InvalidateCache(invalidatedBusinessID)
	}
	if s.pgRepo != nil && settledRef != "" && finalRouteStatus != "" {
		_ = s.pgRepo.UpdateWebhookRouteStatus(ctx, settledRef, finalRouteStatus)
	}

	return nil
}

func (s *landlordService) ListBusinessInvoices(ctx context.Context, businessID string) ([]domain.SubscriptionInvoice, error) {
	invoices, err := s.saasRepo.ListInvoicesByBusinessID(ctx, businessID)
	if err != nil {
		return nil, err
	}
	if invoices == nil {
		return []domain.SubscriptionInvoice{}, nil
	}
	return invoices, nil
}

func (s *landlordService) GetBusinessInvoice(ctx context.Context, businessID, invoiceNumber string) (*domain.SubscriptionInvoice, error) {
	inv, err := s.saasRepo.GetInvoiceByNumber(ctx, businessID, invoiceNumber)
	if err != nil {
		return nil, err
	}
	if inv.Status == "PENDING" && strings.TrimSpace(inv.GatewayReference) != "" && s.paymentHub != nil {
		var (
			st   *domain.PaymentStatusResult
			sErr error
		)
		if router, ok := s.paymentHub.(domain.PaymentHubRouter); ok && inv.GatewayConfigID != nil && strings.TrimSpace(*inv.GatewayConfigID) != "" {
			st, sErr = router.CheckPaymentStatusWithConfig(ctx, *inv.GatewayConfigID, inv.GatewayReference)
		} else {
			st, sErr = s.paymentHub.CheckPaymentStatus(ctx, inv.GatewayReference)
		}
		if sErr == nil && st != nil {
			switch st.Status {
			case "PAID":
				if applyErr := s.applySubscriptionPaymentEvent(ctx, &domain.PaymentHubWebhookPayload{
					Event:       "payment.settled",
					ReferenceID: inv.GatewayReference,
					ExternalID:  inv.InvoiceNumber,
					AmountMinor: inv.TotalMinor,
					BusinessID:  inv.BusinessID,
				}, "Upgrade via live status sync invoice %s"); applyErr == nil {
					if refreshed, rErr := s.saasRepo.GetInvoiceByNumber(ctx, businessID, invoiceNumber); rErr == nil && refreshed != nil {
						return refreshed, nil
					}
				}
			case "EXPIRED", "CANCELLED":
				if applyErr := s.applySubscriptionPaymentEvent(ctx, &domain.PaymentHubWebhookPayload{
					Event:       "payment.expired",
					ReferenceID: inv.GatewayReference,
					ExternalID:  inv.InvoiceNumber,
					BusinessID:  inv.BusinessID,
				}, "Invoice expired via status sync %s"); applyErr == nil {
					if refreshed, rErr := s.saasRepo.GetInvoiceByNumber(ctx, businessID, invoiceNumber); rErr == nil && refreshed != nil {
						return refreshed, nil
					}
				}
			}
		}
	}
	return inv, nil
}

func (s *landlordService) GetTenantCampaigns(ctx context.Context, businessID, placement string) ([]domain.SaaSCampaign, error) {
	policy, err := s.policyEngine.GetEffectivePolicy(ctx, businessID)
	if err != nil {
		return nil, err
	}

	// Jika plan adalah Pro/Enterprise atau memiliki flag no_ads == true, jangan tampilkan iklan dashboard/popup
	if policy.BooleanFlags["no_ads"] || policy.PlanCode == "PRO" || policy.PlanCode == "ENTERPRISE" {
		return []domain.SaaSCampaign{}, nil
	}

	campaigns, err := s.saasRepo.ListActiveCampaigns(ctx, "FREE_ONLY", placement)
	if err != nil {
		return nil, err
	}

	// Gabungkan iklan supplier (Supplier DB) ke hasil tier FREE secara in-memory
	if s.supplierCampaignProvider != nil {
		if supAds, supErr := s.supplierCampaignProvider.ListActiveDashboardCampaignsForFreeTier(ctx); supErr == nil && len(supAds) > 0 {
			campaigns = append(campaigns, supAds...)
		}
	}

	return campaigns, nil
}

func (s *landlordService) RecordCampaignClick(ctx context.Context, campaignID string) error {
	return s.saasRepo.IncrementCampaignClick(ctx, campaignID)
}

func (s *landlordService) ListBusinesses(ctx context.Context, search, status, planID string, page, limit int) ([]*domain.BusinessWithSubscription, int64, error) {
	return s.landlordRepo.ListBusinesses(ctx, search, status, planID, page, limit)
}

func (s *landlordService) GetBusinessDetail(ctx context.Context, businessID string) (*domain.BusinessDetailResponse, error) {
	biz, sub, wallet, overrides, err := s.landlordRepo.GetBusinessDetail(ctx, businessID)
	if err != nil {
		return nil, err
	}

	policy, _ := s.policyEngine.GetEffectivePolicy(ctx, businessID)
	if biz != nil {
		if sub != nil && sub.Status != "" {
			biz.Status = sub.Status
		} else if policy != nil && policy.Status != "" {
			biz.Status = policy.Status
		}
	}

	return &domain.BusinessDetailResponse{
		Business:     biz,
		Subscription: sub,
		Wallet:       wallet,
		Overrides:    overrides,
		Policy:       policy,
	}, nil
}

func (s *landlordService) UpdateBusinessSubscription(ctx context.Context, adminID, businessID string, req *domain.UpdateBusinessSubscriptionRequest) error {
	if _, err := s.businessRepo.GetByID(ctx, businessID); err != nil {
		return errors.New("bisnis tidak ditemukan")
	}

	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != "" {
		switch status {
		case "ACTIVE", "TRIAL", "PAST_DUE", "SUSPENDED", "EXPIRED":
		default:
			return errors.New("status langganan tidak valid")
		}
	}

	var targetPlan *domain.Plan
	if strings.TrimSpace(req.PlanID) != "" {
		plan, err := s.saasRepo.GetPlanByID(ctx, strings.TrimSpace(req.PlanID))
		if err != nil || plan == nil {
			return errors.New("paket tidak ditemukan")
		}
		targetPlan = plan
	}

	now := time.Now()
	sub, err := s.saasRepo.GetSubscriptionByBusinessID(ctx, businessID)
	if err != nil || sub == nil {
		planID := "plan_free"
		var exp *time.Time
		if targetPlan != nil {
			planID = targetPlan.ID
			exp = calcSubscriptionExpiry(now, nil, targetPlan.BillingCycle)
		}
		st := status
		if st == "" {
			st = "ACTIVE"
		}
		newSub := &domain.Subscription{
			ID:         utils.NewUUID(),
			BusinessID: businessID,
			PlanID:     planID,
			Status:     st,
			StartedAt:  now,
			ExpiresAt:  exp,
			UpdatedAt:  now,
		}
		if err := s.saasRepo.CreateSubscription(ctx, newSub); err != nil {
			return err
		}
		sub = newSub
	} else {
		oldPlanID := sub.PlanID
		if targetPlan != nil {
			sub.PlanID = targetPlan.ID
			sub.Plan = targetPlan
			sub.ExpiresAt = calcSubscriptionExpiry(now, nil, targetPlan.BillingCycle)
		}
		if status != "" {
			sub.Status = status
		}
		sub.UpdatedAt = now
		if err := s.saasRepo.UpdateSubscription(ctx, sub); err != nil {
			return err
		}
		_ = s.saasRepo.CreateSubscriptionLog(ctx, &domain.SubscriptionLog{
			ID:             utils.NewUUID(),
			SubscriptionID: sub.ID,
			BusinessID:     businessID,
			Event:          "LANDLORD_OVERRIDE",
			FromPlanID:     &oldPlanID,
			ToPlanID:       sub.PlanID,
			Remarks:        req.Reason,
			CreatedAt:      now,
		})
	}

	s.policyEngine.InvalidateCache(businessID)

	meta, _ := json.Marshal(map[string]string{
		"plan_id": sub.PlanID,
		"status":  sub.Status,
		"reason":  req.Reason,
	})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "UPDATE_SUBSCRIPTION",
		TargetType: "BUSINESS",
		TargetID:   businessID,
		Metadata:   domain.JSONB(meta),
		CreatedAt:  now,
	})

	return nil
}

func (s *landlordService) SuspendBusiness(ctx context.Context, adminID, businessID, reason string) error {
	if _, err := s.businessRepo.GetByID(ctx, businessID); err != nil {
		return errors.New("bisnis tidak ditemukan")
	}

	if err := s.landlordRepo.SetBusinessSubscriptionStatus(ctx, businessID, "SUSPENDED"); err != nil {
		return err
	}

	s.policyEngine.InvalidateCache(businessID)

	meta, _ := json.Marshal(map[string]string{"reason": reason})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "SUSPEND_BUSINESS",
		TargetType: "BUSINESS",
		TargetID:   businessID,
		Metadata:   domain.JSONB(meta),
		CreatedAt:  time.Now(),
	})

	return nil
}

func (s *landlordService) UnsuspendBusiness(ctx context.Context, adminID, businessID string) error {
	if _, err := s.businessRepo.GetByID(ctx, businessID); err != nil {
		return errors.New("bisnis tidak ditemukan")
	}

	if err := s.landlordRepo.SetBusinessSubscriptionStatus(ctx, businessID, "ACTIVE"); err != nil {
		return err
	}

	s.policyEngine.InvalidateCache(businessID)

	meta, _ := json.Marshal(map[string]string{"action": "unsuspend"})
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     adminID,
		Action:     "UNSUSPEND_BUSINESS",
		TargetType: "BUSINESS",
		TargetID:   businessID,
		Metadata:   domain.JSONB(meta),
		CreatedAt:  time.Now(),
	})

	return nil
}

func (s *landlordService) GetMetricsOverview(ctx context.Context) (*domain.LandlordMetricsOverview, error) {
	return s.landlordRepo.GetMetricsOverview(ctx)
}

func (s *landlordService) ListAuditLogs(ctx context.Context, page, limit int) ([]domain.LandlordAuditLog, int64, error) {
	return s.landlordRepo.ListAuditLogs(ctx, page, limit)
}

func calcSubscriptionExpiry(now time.Time, current *time.Time, cycle string) *time.Time {
	if cycle == "LIFETIME" {
		return nil
	}
	base := now
	if current != nil && current.After(now) {
		base = *current
	}
	var exp time.Time
	if cycle == "YEARLY" {
		exp = base.AddDate(1, 0, 0)
	} else {
		exp = base.AddDate(0, 1, 0)
	}
	return &exp
}

