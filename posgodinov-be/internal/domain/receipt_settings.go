package domain

import (
	"context"
	"encoding/json"
	"strings"
)

const (
	FeatureCustomReceipt = "custom_receipt"
	DefaultReceiptPrefix = "GNV"

	ReceiptAlignCenter = "CENTER"
	ReceiptAlignLeft   = "LEFT"

	ReceiptSepDashed = "DASHED"
	ReceiptSepDotted = "DOTTED"
	ReceiptSepEquals = "EQUALS"
	ReceiptSepClean  = "CLEAN"
)

type ReceiptTemplateConfig struct {
	LogoURL               string `json:"logo_url"`
	ShowLogo              bool   `json:"show_logo"`
	HeaderTitle           string `json:"header_title"`
	HeaderSubtitle        string `json:"header_subtitle"`
	ShowAddress           bool   `json:"show_address"`
	PhoneOverride         string `json:"phone_override"`
	HeaderNote            string `json:"header_note"`
	HeaderAlignment       string `json:"header_alignment"`
	SeparatorStyle        string `json:"separator_style"`
	ShowCashier           bool   `json:"show_cashier"`
	ShowCustomer          bool   `json:"show_customer"`
	ShowItemNotes         bool   `json:"show_item_notes"`
	ShowDiscountBreakdown bool   `json:"show_discount_breakdown"`
	ShowPaymentDetail     bool   `json:"show_payment_detail"`
	ShowQRCode            bool   `json:"show_qr_code"`
	FooterText            string `json:"footer_text"`
	ShowWatermark         bool   `json:"show_watermark"`
}

type OutletReceiptSettingsResponse struct {
	OutletID               string                `json:"outlet_id"`
	OutletName             string                `json:"outlet_name"`
	OutletAddress          string                `json:"outlet_address"`
	BusinessName           string                `json:"business_name"`
	ReceiptPrefix          string                `json:"receipt_prefix"`
	Template               ReceiptTemplateConfig `json:"template"`
	CanCustomizeReceipt    bool                  `json:"can_customize_receipt"`
	EffectiveShowWatermark bool                  `json:"effective_show_watermark"`
}

type UpdateOutletReceiptSettingsRequest struct {
	ReceiptPrefix     string                 `json:"receipt_prefix"`
	Template          *ReceiptTemplateConfig `json:"template,omitempty"`
	ApplyToAllOutlets bool                   `json:"apply_to_all_outlets"`
}

type ReceiptSettingsService interface {
	Get(ctx context.Context, businessID, outletID string) (*OutletReceiptSettingsResponse, error)
	Update(ctx context.Context, businessID, outletID string, req *UpdateOutletReceiptSettingsRequest) (*OutletReceiptSettingsResponse, error)
}

func DefaultReceiptTemplateConfig() ReceiptTemplateConfig {
	return ReceiptTemplateConfig{
		ShowAddress:           true,
		HeaderAlignment:       ReceiptAlignCenter,
		SeparatorStyle:        ReceiptSepDashed,
		ShowCashier:           true,
		ShowCustomer:          true,
		ShowItemNotes:         true,
		ShowDiscountBreakdown: true,
		ShowPaymentDetail:     true,
		ShowQRCode:            true,
		ShowWatermark:         true,
	}
}

func NormalizeReceiptTemplateConfig(cfg ReceiptTemplateConfig) ReceiptTemplateConfig {
	cfg.LogoURL = strings.TrimSpace(cfg.LogoURL)
	cfg.HeaderTitle = strings.TrimSpace(cfg.HeaderTitle)
	cfg.HeaderSubtitle = strings.TrimSpace(cfg.HeaderSubtitle)
	cfg.PhoneOverride = strings.TrimSpace(cfg.PhoneOverride)
	cfg.HeaderNote = strings.TrimSpace(cfg.HeaderNote)
	cfg.FooterText = strings.TrimSpace(cfg.FooterText)

	align := strings.ToUpper(strings.TrimSpace(cfg.HeaderAlignment))
	if align != ReceiptAlignLeft && align != ReceiptAlignCenter {
		align = ReceiptAlignCenter
	}
	cfg.HeaderAlignment = align

	sep := strings.ToUpper(strings.TrimSpace(cfg.SeparatorStyle))
	switch sep {
	case ReceiptSepDashed, ReceiptSepDotted, ReceiptSepEquals, ReceiptSepClean:
		cfg.SeparatorStyle = sep
	default:
		cfg.SeparatorStyle = ReceiptSepDashed
	}
	return cfg
}

// EffectiveReceiptConfig mengembalikan prefix struk (selalu tersedia dengan fallback GNV)
// serta templat efektif. Jika canCustomize=false, templat kembali ke bawaan dan watermark tetap aktif.
func EffectiveReceiptConfig(prefix string, raw JSONB, canCustomize bool) (string, ReceiptTemplateConfig) {
	cleanPrefix := strings.ToUpper(strings.TrimSpace(prefix))
	if cleanPrefix == "" {
		cleanPrefix = DefaultReceiptPrefix
	}
	def := DefaultReceiptTemplateConfig()
	if !canCustomize {
		return cleanPrefix, def
	}
	cfg := def
	if len(raw) > 0 && string(raw) != "null" {
		_ = json.Unmarshal(raw, &cfg)
	}
	return cleanPrefix, NormalizeReceiptTemplateConfig(cfg)
}
