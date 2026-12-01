package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

var (
	ErrReceiptInvalidInput  = errors.New("pengaturan struk tidak valid")
	ErrReceiptFeatureLocked = errors.New("desain struk kustom dan penghapusan watermark hanya tersedia pada paket Pro atau Enterprise")

	receiptPrefixRegex = regexp.MustCompile(`^[A-Z0-9]{2,6}$`)
)

type receiptSettingsService struct {
	outletRepo   domain.OutletRepository
	businessRepo domain.BusinessRepository
	policyEngine domain.PolicyEngine
	versions     masterVersionBumper
}

func NewReceiptSettingsService(
	outletRepo domain.OutletRepository,
	businessRepo domain.BusinessRepository,
	policyEngine domain.PolicyEngine,
	txManager database.TransactionManager,
	masterVersionRepo domain.MasterVersionRepository,
) domain.ReceiptSettingsService {
	return &receiptSettingsService{
		outletRepo:   outletRepo,
		businessRepo: businessRepo,
		policyEngine: policyEngine,
		versions:     masterVersionBumper{repo: masterVersionRepo, txManager: txManager},
	}
}

func (s *receiptSettingsService) Get(ctx context.Context, businessID, outletID string) (*domain.OutletReceiptSettingsResponse, error) {
	outlet, err := assertOutlet(ctx, s.outletRepo, businessID, outletID)
	if err != nil {
		return nil, err
	}
	return s.buildResponse(businessID, outlet), nil
}

func (s *receiptSettingsService) Update(ctx context.Context, businessID, outletID string, req *domain.UpdateOutletReceiptSettingsRequest) (*domain.OutletReceiptSettingsResponse, error) {
	if req == nil {
		return nil, fmt.Errorf("%w: permintaan kosong", ErrReceiptInvalidInput)
	}

	if _, err := assertOutlet(ctx, s.outletRepo, businessID, outletID); err != nil {
		return nil, err
	}

	prefix := strings.ToUpper(strings.TrimSpace(req.ReceiptPrefix))
	if !receiptPrefixRegex.MatchString(prefix) {
		return nil, fmt.Errorf("%w: prefix nomor struk harus 2-6 karakter huruf kapital atau angka (A-Z, 0-9)", ErrReceiptInvalidInput)
	}

	if req.Template != nil {
		if err := validateReceiptTemplate(*req.Template); err != nil {
			return nil, err
		}
	}

	canCustomize := s.canCustomizeReceipt(businessID)
	var templateJSON domain.JSONB
	if !canCustomize {
		if req.Template != nil && templateHasCustomizationOrWatermarkOff(*req.Template) {
			return nil, ErrReceiptFeatureLocked
		}
	} else if req.Template != nil {
		normalized := domain.NormalizeReceiptTemplateConfig(*req.Template)
		raw, err := json.Marshal(normalized)
		if err != nil {
			return nil, err
		}
		templateJSON = domain.JSONB(raw)
	}

	if req.ApplyToAllOutlets {
		outlets, err := s.outletRepo.GetAllByBusinessID(ctx, businessID)
		if err != nil {
			return nil, err
		}
		bumpIDs := make([]string, 0, len(outlets))
		for _, o := range outlets {
			if !o.IsDeleted {
				bumpIDs = append(bumpIDs, o.ID)
			}
		}
		if len(bumpIDs) == 0 {
			bumpIDs = []string{outletID}
		}
		if _, err := s.versions.runMulti(ctx, bumpIDs, func(txCtx context.Context) error {
			return s.outletRepo.UpdateAllReceiptSettingsByBusiness(txCtx, businessID, prefix, templateJSON)
		}); err != nil {
			return nil, err
		}
	} else {
		if err := s.versions.run(ctx, outletID, func(txCtx context.Context) error {
			return s.outletRepo.UpdateReceiptSettings(txCtx, outletID, prefix, templateJSON)
		}); err != nil {
			return nil, err
		}
	}

	updated, err := assertOutlet(ctx, s.outletRepo, businessID, outletID)
	if err != nil {
		return nil, err
	}
	return s.buildResponse(businessID, updated), nil
}

func (s *receiptSettingsService) buildResponse(businessID string, outlet *domain.Outlet) *domain.OutletReceiptSettingsResponse {
	businessName := ""
	if s.businessRepo != nil {
		// context.Background(): tabel businesses berada di landlord DB, bukan tenant DB.
		if biz, err := s.businessRepo.GetByID(context.Background(), businessID); err == nil && biz != nil {
			businessName = biz.Name
		}
	}

	canCustomize := s.canCustomizeReceipt(businessID)
	prefix, tmpl := domain.EffectiveReceiptConfig(outlet.ReceiptPrefix, outlet.ReceiptTemplate, canCustomize)

	return &domain.OutletReceiptSettingsResponse{
		OutletID:               outlet.ID,
		OutletName:             outlet.Name,
		OutletAddress:          outlet.Address,
		BusinessName:           businessName,
		ReceiptPrefix:          prefix,
		Template:               tmpl,
		CanCustomizeReceipt:    canCustomize,
		EffectiveShowWatermark: tmpl.ShowWatermark,
	}
}

func (s *receiptSettingsService) canCustomizeReceipt(businessID string) bool {
	if s.policyEngine == nil {
		return true
	}
	// context.Background(): policyEngine membaca landlord DB, bukan tenant DB pada ctx.
	return s.policyEngine.AssertFeature(context.Background(), businessID, domain.FeatureCustomReceipt) == nil
}

func validateReceiptTemplate(t domain.ReceiptTemplateConfig) error {
	if align := strings.ToUpper(strings.TrimSpace(t.HeaderAlignment)); align != "" &&
		align != domain.ReceiptAlignCenter && align != domain.ReceiptAlignLeft {
		return fmt.Errorf("%w: header_alignment harus CENTER atau LEFT", ErrReceiptInvalidInput)
	}
	if sep := strings.ToUpper(strings.TrimSpace(t.SeparatorStyle)); sep != "" {
		switch sep {
		case domain.ReceiptSepDashed, domain.ReceiptSepDotted, domain.ReceiptSepEquals, domain.ReceiptSepClean:
		default:
			return fmt.Errorf("%w: separator_style harus DASHED, DOTTED, EQUALS, atau CLEAN", ErrReceiptInvalidInput)
		}
	}
	if err := validateReceiptLogoURL(t.LogoURL); err != nil {
		return err
	}
	limits := []struct {
		name string
		val  string
		max  int
	}{
		{"header_title", t.HeaderTitle, 80},
		{"header_subtitle", t.HeaderSubtitle, 120},
		{"phone_override", t.PhoneOverride, 32},
		{"header_note", t.HeaderNote, 200},
		{"footer_text", t.FooterText, 300},
	}
	for _, f := range limits {
		if utf8.RuneCountInString(strings.TrimSpace(f.val)) > f.max {
			return fmt.Errorf("%w: %s maksimal %d karakter", ErrReceiptInvalidInput, f.name, f.max)
		}
	}
	return nil
}

func validateReceiptLogoURL(raw string) error {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil
	}
	if utf8.RuneCountInString(trimmed) > 512 {
		return fmt.Errorf("%w: logo_url maksimal 512 karakter", ErrReceiptInvalidInput)
	}
	u, err := url.ParseRequestURI(trimmed)
	if err != nil || !strings.EqualFold(u.Scheme, "https") {
		return fmt.Errorf("%w: logo_url harus berupa URL https:// yang valid", ErrReceiptInvalidInput)
	}
	host := strings.ToLower(strings.TrimSpace(u.Hostname()))
	if host == "" || host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") {
		return fmt.Errorf("%w: host logo_url tidak diizinkan", ErrReceiptInvalidInput)
	}
	if ip := net.ParseIP(host); ip != nil {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return fmt.Errorf("%w: alamat IP logo_url tidak diizinkan", ErrReceiptInvalidInput)
		}
	}
	return nil
}

func templateHasCustomizationOrWatermarkOff(t domain.ReceiptTemplateConfig) bool {
	nt := domain.NormalizeReceiptTemplateConfig(t)
	def := domain.DefaultReceiptTemplateConfig()
	return nt != def
}
