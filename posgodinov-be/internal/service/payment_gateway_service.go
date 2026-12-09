package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"posgodinov-backend/internal/adapter/payment"
	"posgodinov-backend/internal/crypto"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

type PaymentGatewayService interface {
	ListPlatformConfigs(ctx context.Context, scope string) ([]*domain.PaymentGatewayConfigDTO, error)
	CreatePlatformConfig(ctx context.Context, actorID string, req *domain.CreatePaymentGatewayRequest) (*domain.PaymentGatewayConfigDTO, error)
	UpdatePlatformConfig(ctx context.Context, actorID, id string, req *domain.UpdatePaymentGatewayRequest) (*domain.PaymentGatewayConfigDTO, error)
	TestPlatformConfig(ctx context.Context, id string) (*domain.PaymentGatewayConfigDTO, error)
	ActivatePlatformConfig(ctx context.Context, actorID, id string) (*domain.PaymentGatewayConfigDTO, error)
	DeactivatePlatformConfig(ctx context.Context, actorID, id string) (*domain.PaymentGatewayConfigDTO, error)
	DeletePlatformConfig(ctx context.Context, actorID, id string) error
	UpdateBusinessPaymentConfig(ctx context.Context, actorID, businessID string, req *domain.UpdateBusinessPaymentConfigRequest) (*domain.BusinessPaymentConfig, error)
	GetBusinessPaymentStatus(ctx context.Context, businessID string) (*domain.BusinessPaymentStatusDTO, error)
	ResolvePOSPaymentConfig(ctx context.Context, businessID string) *domain.POSMasterPaymentConfig
	OnboardBusinessXenditManaged(ctx context.Context, businessID string, req *domain.OnboardXenditManagedRequest) (*domain.BusinessPaymentStatusDTO, error)
	RefreshBusinessXenditStatus(ctx context.Context, businessID string) (*domain.BusinessPaymentStatusDTO, error)
	SyncXenditAccountWebhookStatus(ctx context.Context, subAccountID, status string) error
}

type paymentGatewayService struct {
	pgRepo           domain.PaymentGatewayRepository
	landlordRepo     domain.LandlordRepository
	secretBox        *crypto.SecretBox
	router           domain.PaymentHubRouter
	publicAPIBaseURL string
}

func NewPaymentGatewayService(
	pgRepo domain.PaymentGatewayRepository,
	landlordRepo domain.LandlordRepository,
	secretBox *crypto.SecretBox,
	router domain.PaymentHubRouter,
	publicAPIBaseURL string,
) PaymentGatewayService {
	return &paymentGatewayService{
		pgRepo:           pgRepo,
		landlordRepo:     landlordRepo,
		secretBox:        secretBox,
		router:           router,
		publicAPIBaseURL: strings.TrimRight(strings.TrimSpace(publicAPIBaseURL), "/"),
	}
}

func (s *paymentGatewayService) formatWebhookURL(configID string) string {
	if s.publicAPIBaseURL == "" {
		return "/v1/webhooks/payment/" + configID
	}
	return s.publicAPIBaseURL + "/v1/webhooks/payment/" + configID
}

func (s *paymentGatewayService) toDTO(cfg *domain.PaymentGatewayConfig) *domain.PaymentGatewayConfigDTO {
	hint := cfg.CredentialsHint
	if len(hint) == 0 {
		hint = domain.JSONB("{}")
	}
	return &domain.PaymentGatewayConfigDTO{
		ID:              cfg.ID,
		Name:            cfg.Name,
		Provider:        cfg.Provider,
		Environment:     cfg.Environment,
		Scope:           cfg.Scope,
		CredentialsHint: hint,
		WebhookURL:      s.formatWebhookURL(cfg.ID),
		IsActive:        cfg.IsActive,
		LastTestedAt:    cfg.LastTestedAt,
		LastTestStatus:  cfg.LastTestStatus,
		LastTestError:   cfg.LastTestError,
		CreatedAt:       cfg.CreatedAt,
		UpdatedAt:       cfg.UpdatedAt,
	}
}

func (s *paymentGatewayService) encryptCredentials(creds *domain.PaymentGatewayCredentials) (string, error) {
	if s.secretBox == nil {
		return "", errors.New("SecretBox enkripsi payment gateway belum dikonfigurasi")
	}
	raw, err := json.Marshal(creds)
	if err != nil {
		return "", fmt.Errorf("gagal serialisasi kredensial: %w", err)
	}
	return s.secretBox.Encrypt(string(raw))
}

func (s *paymentGatewayService) decryptCredentials(encoded string) (*domain.PaymentGatewayCredentials, error) {
	if s.secretBox == nil {
		return nil, errors.New("SecretBox enkripsi payment gateway belum dikonfigurasi")
	}
	plain, err := s.secretBox.Decrypt(encoded)
	if err != nil {
		return nil, err
	}
	var creds domain.PaymentGatewayCredentials
	if err := json.Unmarshal([]byte(plain), &creds); err != nil {
		return nil, fmt.Errorf("gagal mengurai kredensial tersimpan: %w", err)
	}
	return &creds, nil
}

func normalizeCredentials(c domain.PaymentGatewayCredentials) domain.PaymentGatewayCredentials {
	return domain.PaymentGatewayCredentials{
		SecretKey:    strings.TrimSpace(c.SecretKey),
		WebhookToken: strings.TrimSpace(c.WebhookToken),
		PublicKey:    strings.TrimSpace(c.PublicKey),
		ServerKey:    strings.TrimSpace(c.ServerKey),
		ClientKey:    strings.TrimSpace(c.ClientKey),
		MerchantID:   strings.TrimSpace(c.MerchantID),
	}
}

func validateScope(scope string) (string, error) {
	sc := strings.ToUpper(strings.TrimSpace(scope))
	if sc != domain.PaymentScopeSaaSBilling && sc != domain.PaymentScopeMerchantPayment {
		return "", fmt.Errorf("%w: scope harus SAAS_BILLING atau MERCHANT_PAYMENT", domain.ErrPaymentGatewayInvalidInput)
	}
	return sc, nil
}

func validateEnvironment(env string) (string, error) {
	e := strings.ToUpper(strings.TrimSpace(env))
	if e != domain.PaymentEnvSandbox && e != domain.PaymentEnvProduction {
		return "", fmt.Errorf("%w: environment harus SANDBOX atau PRODUCTION", domain.ErrPaymentGatewayInvalidInput)
	}
	return e, nil
}

func validateProvider(provider string) (string, error) {
	p := strings.ToUpper(strings.TrimSpace(provider))
	if p != domain.PaymentProviderXendit && p != domain.PaymentProviderMidtrans {
		return "", fmt.Errorf("%w: provider harus XENDIT atau MIDTRANS", domain.ErrPaymentGatewayInvalidInput)
	}
	return p, nil
}

func (s *paymentGatewayService) recordAudit(ctx context.Context, actorID, action, targetType, targetID string, meta map[string]any) {
	if s.landlordRepo == nil || strings.TrimSpace(actorID) == "" {
		return
	}
	var rawMeta domain.JSONB
	if meta != nil {
		if b, err := json.Marshal(meta); err == nil {
			rawMeta = domain.JSONB(b)
		}
	}
	_ = s.landlordRepo.CreateAuditLog(ctx, &domain.LandlordAuditLog{
		ID:         utils.NewUUID(),
		UserID:     actorID,
		Action:     action,
		TargetType: targetType,
		TargetID:   targetID,
		Metadata:   rawMeta,
	})
}

func (s *paymentGatewayService) ListPlatformConfigs(ctx context.Context, scope string) ([]*domain.PaymentGatewayConfigDTO, error) {
	cleanScope := strings.ToUpper(strings.TrimSpace(scope))
	if cleanScope != "" {
		if _, err := validateScope(cleanScope); err != nil {
			return nil, err
		}
	}
	rows, err := s.pgRepo.ListPlatformConfigs(ctx, cleanScope)
	if err != nil {
		return nil, err
	}
	out := make([]*domain.PaymentGatewayConfigDTO, 0, len(rows))
	for _, cfg := range rows {
		out = append(out, s.toDTO(cfg))
	}
	return out, nil
}

func (s *paymentGatewayService) CreatePlatformConfig(ctx context.Context, actorID string, req *domain.CreatePaymentGatewayRequest) (*domain.PaymentGatewayConfigDTO, error) {
	if req == nil {
		return nil, fmt.Errorf("%w: payload wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	name := strings.TrimSpace(req.Name)
	if name == "" || len(name) > 100 {
		return nil, fmt.Errorf("%w: nama konfigurasi wajib diisi (maks 100 karakter)", domain.ErrPaymentGatewayInvalidInput)
	}
	provider, err := validateProvider(req.Provider)
	if err != nil {
		return nil, err
	}
	env, err := validateEnvironment(req.Environment)
	if err != nil {
		return nil, err
	}
	scope, err := validateScope(req.Scope)
	if err != nil {
		return nil, err
	}

	creds := normalizeCredentials(req.Credentials)
	if err := payment.ValidateProviderCredentials(provider, env, &creds); err != nil {
		return nil, err
	}

	encrypted, err := s.encryptCredentials(&creds)
	if err != nil {
		return nil, err
	}
	hint, err := payment.BuildCredentialsHint(provider, &creds)
	if err != nil {
		return nil, err
	}

	var actorPtr *string
	if a := strings.TrimSpace(actorID); a != "" {
		actorPtr = &a
	}
	cfg := &domain.PaymentGatewayConfig{
		ID:                   utils.NewUUID(),
		OwnerType:            domain.PaymentOwnerPlatform,
		Name:                 name,
		Provider:             provider,
		Environment:          env,
		Scope:                scope,
		CredentialsEncrypted: encrypted,
		CredentialsHint:      hint,
		IsActive:             false,
		CreatedBy:            actorPtr,
		UpdatedBy:            actorPtr,
	}

	if err := s.pgRepo.CreateConfig(ctx, cfg); err != nil {
		return nil, err
	}

	s.recordAudit(ctx, actorID, "CREATE_PAYMENT_GATEWAY", "PAYMENT_GATEWAY", cfg.ID, map[string]any{
		"provider":    cfg.Provider,
		"environment": cfg.Environment,
		"scope":       cfg.Scope,
	})

	return s.toDTO(cfg), nil
}

func (s *paymentGatewayService) UpdatePlatformConfig(ctx context.Context, actorID, id string, req *domain.UpdatePaymentGatewayRequest) (*domain.PaymentGatewayConfigDTO, error) {
	if req == nil {
		return nil, fmt.Errorf("%w: payload wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	cfg, err := s.pgRepo.GetConfigByID(ctx, id, false)
	if err != nil {
		return nil, err
	}

	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" || len(name) > 100 {
			return nil, fmt.Errorf("%w: nama konfigurasi wajib diisi (maks 100 karakter)", domain.ErrPaymentGatewayInvalidInput)
		}
		cfg.Name = name
	}

	envChanged := false
	if req.Environment != nil {
		env, err := validateEnvironment(*req.Environment)
		if err != nil {
			return nil, err
		}
		if env != cfg.Environment {
			cfg.Environment = env
			envChanged = true
		}
	}

	credsChanged := false
	existingCreds, err := s.decryptCredentials(cfg.CredentialsEncrypted)
	if err != nil {
		return nil, err
	}
	merged := *existingCreds
	if req.Credentials != nil {
		incoming := normalizeCredentials(*req.Credentials)
		if incoming.SecretKey != "" && incoming.SecretKey != merged.SecretKey {
			merged.SecretKey = incoming.SecretKey
			credsChanged = true
		}
		if incoming.WebhookToken != "" && incoming.WebhookToken != merged.WebhookToken {
			merged.WebhookToken = incoming.WebhookToken
			credsChanged = true
		}
		if incoming.PublicKey != "" && incoming.PublicKey != merged.PublicKey {
			merged.PublicKey = incoming.PublicKey
			credsChanged = true
		}
		if incoming.ServerKey != "" && incoming.ServerKey != merged.ServerKey {
			merged.ServerKey = incoming.ServerKey
			credsChanged = true
		}
		if incoming.ClientKey != "" && incoming.ClientKey != merged.ClientKey {
			merged.ClientKey = incoming.ClientKey
			credsChanged = true
		}
		if incoming.MerchantID != "" && incoming.MerchantID != merged.MerchantID {
			merged.MerchantID = incoming.MerchantID
			credsChanged = true
		}
	}

	if envChanged || credsChanged {
		if err := payment.ValidateProviderCredentials(cfg.Provider, cfg.Environment, &merged); err != nil {
			return nil, err
		}
		encrypted, err := s.encryptCredentials(&merged)
		if err != nil {
			return nil, err
		}
		hint, err := payment.BuildCredentialsHint(cfg.Provider, &merged)
		if err != nil {
			return nil, err
		}
		cfg.CredentialsEncrypted = encrypted
		cfg.CredentialsHint = hint
		cfg.LastTestedAt = nil
		cfg.LastTestStatus = nil
		cfg.LastTestError = nil
	}

	if a := strings.TrimSpace(actorID); a != "" {
		cfg.UpdatedBy = &a
	}

	if err := s.pgRepo.UpdateConfig(ctx, cfg); err != nil {
		return nil, err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}

	s.recordAudit(ctx, actorID, "UPDATE_PAYMENT_GATEWAY", "PAYMENT_GATEWAY", cfg.ID, map[string]any{
		"env_changed":   envChanged,
		"creds_changed": credsChanged,
	})

	return s.toDTO(cfg), nil
}

func (s *paymentGatewayService) TestPlatformConfig(ctx context.Context, id string) (*domain.PaymentGatewayConfigDTO, error) {
	cfg, err := s.pgRepo.GetConfigByID(ctx, id, false)
	if err != nil {
		return nil, err
	}
	if s.router == nil {
		return nil, errors.New("router payment gateway belum diinisialisasi")
	}

	now := time.Now()
	testErr := s.router.TestGatewayConfig(ctx, cfg)
	status := domain.PaymentTestStatusOK
	var errMsg *string
	if testErr != nil {
		status = domain.PaymentTestStatusFailed
		msg := testErr.Error()
		errMsg = &msg
	}

	if err := s.pgRepo.UpdateTestResult(ctx, cfg.ID, status, errMsg, now); err != nil {
		return nil, err
	}

	cfg.LastTestedAt = &now
	cfg.LastTestStatus = &status
	cfg.LastTestError = errMsg
	return s.toDTO(cfg), nil
}

func (s *paymentGatewayService) ActivatePlatformConfig(ctx context.Context, actorID, id string) (*domain.PaymentGatewayConfigDTO, error) {
	cfg, err := s.pgRepo.GetConfigByID(ctx, id, false)
	if err != nil {
		return nil, err
	}
	if cfg.LastTestStatus == nil || *cfg.LastTestStatus != domain.PaymentTestStatusOK {
		return nil, domain.ErrPaymentGatewayTestRequired
	}

	if err := s.pgRepo.ActivateConfig(ctx, id); err != nil {
		return nil, err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}

	cfg.IsActive = true
	s.recordAudit(ctx, actorID, "ACTIVATE_PAYMENT_GATEWAY", "PAYMENT_GATEWAY", cfg.ID, map[string]any{
		"provider":    cfg.Provider,
		"environment": cfg.Environment,
		"scope":       cfg.Scope,
	})
	return s.toDTO(cfg), nil
}

func (s *paymentGatewayService) DeactivatePlatformConfig(ctx context.Context, actorID, id string) (*domain.PaymentGatewayConfigDTO, error) {
	cfg, err := s.pgRepo.GetConfigByID(ctx, id, false)
	if err != nil {
		return nil, err
	}
	if err := s.pgRepo.DeactivateConfig(ctx, id); err != nil {
		return nil, err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}

	cfg.IsActive = false
	s.recordAudit(ctx, actorID, "DEACTIVATE_PAYMENT_GATEWAY", "PAYMENT_GATEWAY", cfg.ID, map[string]any{
		"provider": cfg.Provider,
		"scope":    cfg.Scope,
	})
	return s.toDTO(cfg), nil
}

func (s *paymentGatewayService) DeletePlatformConfig(ctx context.Context, actorID, id string) error {
	cfg, err := s.pgRepo.GetConfigByID(ctx, id, false)
	if err != nil {
		return err
	}
	if cfg.IsActive {
		return domain.ErrPaymentGatewayActiveDelete
	}
	if err := s.pgRepo.SoftDeleteConfig(ctx, id); err != nil {
		return err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}
	s.recordAudit(ctx, actorID, "DELETE_PAYMENT_GATEWAY", "PAYMENT_GATEWAY", cfg.ID, map[string]any{
		"provider": cfg.Provider,
		"scope":    cfg.Scope,
	})
	return nil
}

func (s *paymentGatewayService) UpdateBusinessPaymentConfig(
	ctx context.Context,
	actorID, businessID string,
	req *domain.UpdateBusinessPaymentConfigRequest,
) (*domain.BusinessPaymentConfig, error) {
	if req == nil {
		return nil, fmt.Errorf("%w: payload wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}
	mode := strings.ToUpper(strings.TrimSpace(req.MerchantPaymentMode))
	if mode != domain.MerchantPaymentModePlatformManaged && mode != domain.MerchantPaymentModeDisabled {
		return nil, fmt.Errorf("%w: merchant_payment_mode harus PLATFORM_MANAGED atau DISABLED", domain.ErrPaymentGatewayInvalidInput)
	}

	var cleanSub *string
	if req.XenditSubAccountID != nil {
		if trimmed := strings.TrimSpace(*req.XenditSubAccountID); trimmed != "" {
			cleanSub = &trimmed
		}
	}

	if err := s.pgRepo.UpdateBusinessPaymentConfig(ctx, businessID, mode, cleanSub); err != nil {
		return nil, err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}

	s.recordAudit(ctx, actorID, "UPDATE_BUSINESS_PAYMENT_CONFIG", "BUSINESS", businessID, map[string]any{
		"merchant_payment_mode": mode,
		"has_xendit_sub_acct":   cleanSub != nil,
	})

	return &domain.BusinessPaymentConfig{
		BusinessID:          businessID,
		MerchantPaymentMode: mode,
		XenditSubAccountID:  cleanSub,
	}, nil
}

func (s *paymentGatewayService) GetBusinessPaymentStatus(ctx context.Context, businessID string) (*domain.BusinessPaymentStatusDTO, error) {
	bizCfg, err := s.pgRepo.GetBusinessPaymentConfig(ctx, businessID)
	if err != nil {
		return nil, err
	}

	dto := &domain.BusinessPaymentStatusDTO{
		BusinessID:          bizCfg.BusinessID,
		MerchantPaymentMode: bizCfg.MerchantPaymentMode,
		XenditSubAccountID:  bizCfg.XenditSubAccountID,
		XenditAccountType:   bizCfg.XenditAccountType,
		XenditAccountStatus: bizCfg.XenditAccountStatus,
		XenditAccountEmail:  bizCfg.XenditAccountEmail,
		XenditInvitedAt:     bizCfg.XenditInvitedAt,
		XenditSyncedAt:      bizCfg.XenditSyncedAt,
		XenditDashboardURL:  domain.XenditDashboardURL,
	}

	activeCfg, activeErr := s.pgRepo.GetActivePlatformConfig(ctx, domain.PaymentScopeMerchantPayment)
	if activeErr == nil && activeCfg != nil {
		dto.ActiveMerchantProvider = activeCfg.Provider
		dto.ActiveMerchantEnv = activeCfg.Environment
		dto.CanSelfOnboard = activeCfg.Provider == domain.PaymentProviderXendit &&
			bizCfg.MerchantPaymentMode != domain.MerchantPaymentModeDisabled
	}

	switch {
	case bizCfg.MerchantPaymentMode == domain.MerchantPaymentModeDisabled:
		dto.DynamicQRISEnabled = false
		dto.MissingSubAccountReason = domain.ErrMerchantPaymentDisabled.Error()
	case activeErr != nil || activeCfg == nil:
		dto.DynamicQRISEnabled = false
		dto.MissingSubAccountReason = domain.ErrPaymentGatewayNotConfigured.Error()
	case activeCfg.Provider == domain.PaymentProviderXendit:
		subEmpty := bizCfg.XenditSubAccountID == nil || strings.TrimSpace(*bizCfg.XenditSubAccountID) == ""
		acctStatus := ""
		if bizCfg.XenditAccountStatus != nil {
			acctStatus = strings.ToUpper(strings.TrimSpace(*bizCfg.XenditAccountStatus))
		}
		switch {
		case subEmpty:
			dto.DynamicQRISEnabled = false
			dto.MissingSubAccountReason = "Akun Xendit bisnis belum dihubungkan. Daftar & verifikasi akun Xendit di Pengaturan > Pembayaran."
		case acctStatus == domain.XenditStatusSuspended:
			dto.DynamicQRISEnabled = false
			dto.MissingSubAccountReason = "Akun Xendit bisnis sedang ditangguhkan (SUSPENDED)."
		case strings.EqualFold(activeCfg.Environment, domain.PaymentEnvProduction) && acctStatus != "" && acctStatus != domain.XenditStatusLive:
			dto.DynamicQRISEnabled = false
			dto.MissingSubAccountReason = "Akun Xendit Managed berstatus " + acctStatus + ". Selesaikan pendaftaran & verifikasi KYB di Dashboard Xendit agar status menjadi LIVE."
		default:
			dto.DynamicQRISEnabled = true
		}
	default:
		dto.DynamicQRISEnabled = true
	}

	return dto, nil
}

func (s *paymentGatewayService) OnboardBusinessXenditManaged(
	ctx context.Context,
	businessID string,
	req *domain.OnboardXenditManagedRequest,
) (*domain.BusinessPaymentStatusDTO, error) {
	if s.router == nil {
		return nil, domain.ErrPaymentGatewayNotConfigured
	}
	bizCfg, err := s.pgRepo.GetBusinessPaymentConfig(ctx, businessID)
	if err != nil {
		return nil, err
	}
	if bizCfg.MerchantPaymentMode == domain.MerchantPaymentModeDisabled {
		return nil, domain.ErrMerchantPaymentDisabled
	}
	activeCfg, err := s.pgRepo.GetActivePlatformConfig(ctx, domain.PaymentScopeMerchantPayment)
	if err != nil || activeCfg == nil {
		return nil, domain.ErrPaymentGatewayNotConfigured
	}
	if activeCfg.Provider != domain.PaymentProviderXendit {
		return nil, fmt.Errorf("%w: gateway pembayaran merchant aktif bukan XENDIT", domain.ErrPaymentGatewayInvalidInput)
	}

	// Reuse & refresh if sub-account already exists
	if bizCfg.XenditSubAccountID != nil && strings.TrimSpace(*bizCfg.XenditSubAccountID) != "" {
		return s.RefreshBusinessXenditStatus(ctx, businessID)
	}

	email := strings.TrimSpace(bizCfg.BusinessEmail)
	businessName := strings.TrimSpace(bizCfg.BusinessName)
	if req != nil {
		if e := strings.TrimSpace(req.Email); e != "" {
			email = e
		}
		if n := strings.TrimSpace(req.BusinessName); n != "" {
			businessName = n
		}
	}
	if email == "" || !strings.Contains(email, "@") {
		return nil, fmt.Errorf("%w: email untuk akun Xendit Managed wajib valid", domain.ErrPaymentGatewayInvalidInput)
	}
	if businessName == "" {
		return nil, fmt.Errorf("%w: nama bisnis untuk akun Xendit Managed wajib diisi", domain.ErrPaymentGatewayInvalidInput)
	}

	info, err := s.router.CreateManagedSubAccount(ctx, email, businessName)
	if err != nil {
		return nil, err
	}
	if info == nil || strings.TrimSpace(info.ID) == "" {
		return nil, errors.New("respons Xendit tidak menyertakan ID sub-akun")
	}

	acctType := strings.ToUpper(strings.TrimSpace(info.Type))
	if acctType == "" {
		acctType = domain.XenditAccountTypeManaged
	}
	acctStatus := strings.ToUpper(strings.TrimSpace(info.Status))
	if acctStatus == "" {
		acctStatus = domain.XenditStatusInvited
	}
	acctEmail := strings.TrimSpace(info.Email)
	if acctEmail == "" {
		acctEmail = email
	}
	now := time.Now()
	if err := s.pgRepo.SaveBusinessXenditManagedAccount(ctx, businessID, info.ID, acctType, acctStatus, acctEmail, now, now); err != nil {
		return nil, err
	}
	s.router.InvalidateCache()
	return s.GetBusinessPaymentStatus(ctx, businessID)
}

func (s *paymentGatewayService) RefreshBusinessXenditStatus(ctx context.Context, businessID string) (*domain.BusinessPaymentStatusDTO, error) {
	if s.router == nil {
		return nil, domain.ErrPaymentGatewayNotConfigured
	}
	bizCfg, err := s.pgRepo.GetBusinessPaymentConfig(ctx, businessID)
	if err != nil {
		return nil, err
	}
	if bizCfg.XenditSubAccountID == nil || strings.TrimSpace(*bizCfg.XenditSubAccountID) == "" {
		return nil, domain.ErrMerchantSubAccountMissing
	}

	subID := strings.TrimSpace(*bizCfg.XenditSubAccountID)
	info, err := s.router.GetManagedSubAccount(ctx, subID)
	if err != nil {
		return nil, err
	}
	if info != nil && strings.TrimSpace(info.Status) != "" {
		if err := s.pgRepo.UpdateBusinessXenditStatusBySubAccountID(ctx, subID, info.Status, time.Now()); err != nil {
			return nil, err
		}
		s.router.InvalidateCache()
	}
	return s.GetBusinessPaymentStatus(ctx, businessID)
}

func (s *paymentGatewayService) SyncXenditAccountWebhookStatus(ctx context.Context, subAccountID, status string) error {
	cleanID := strings.TrimSpace(subAccountID)
	cleanStatus := strings.ToUpper(strings.TrimSpace(status))
	if cleanID == "" || cleanStatus == "" {
		return nil
	}
	if err := s.pgRepo.UpdateBusinessXenditStatusBySubAccountID(ctx, cleanID, cleanStatus, time.Now()); err != nil {
		return err
	}
	if s.router != nil {
		s.router.InvalidateCache()
	}
	return nil
}

func (s *paymentGatewayService) ResolvePOSPaymentConfig(ctx context.Context, businessID string) *domain.POSMasterPaymentConfig {
	fallback := &domain.POSMasterPaymentConfig{
		DynamicQRISEnabled:      false,
		AllowManualQRISFallback: true,
	}
	status, err := s.GetBusinessPaymentStatus(ctx, businessID)
	if err != nil || status == nil {
		return fallback
	}
	return &domain.POSMasterPaymentConfig{
		DynamicQRISEnabled:      status.DynamicQRISEnabled,
		ActiveProvider:          status.ActiveMerchantProvider,
		AllowManualQRISFallback: true,
	}
}
