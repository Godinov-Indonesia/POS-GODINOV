package domain

import (
	"context"
	"errors"
	"time"
)

const (
	AdPlacementPOHeroCarousel    = "PO_HERO_CAROUSEL"
	AdPlacementDashboardCarousel = "DASHBOARD_CAROUSEL"
	AdPlacementDashboardPopup    = "DASHBOARD_POPUP"
)

const (
	AdStatusDraft           = "DRAFT"
	AdStatusPendingApproval = "PENDING_APPROVAL"
	AdStatusApproved        = "APPROVED"
	AdStatusRejected        = "REJECTED"
	AdStatusPaused          = "PAUSED"
	AdStatusTakedown        = "TAKEDOWN"
)

const (
	AdEventImpression = "IMPRESSION"
	AdEventClick      = "CLICK"
)

var (
	ErrSupplierAdNotFound           = errors.New("iklan supplier tidak ditemukan")
	ErrSupplierAdForbidden          = errors.New("anda tidak berhak mengakses iklan ini")
	ErrSupplierAdProductNotApproved = errors.New("hanya produk yang sudah disetujui Landlord yang dapat diiklankan")
)

type SupplierAd struct {
	ID                 string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	SupplierID         string     `json:"supplier_id" gorm:"column:supplier_id;type:uuid"`
	SupplierProductID  string     `json:"supplier_product_id" gorm:"column:supplier_product_id;type:uuid"`
	Title              string     `json:"title" gorm:"column:title"`
	Subtitle           string     `json:"subtitle" gorm:"column:subtitle"`
	ImageURL           string     `json:"image_url" gorm:"column:image_url"`
	CTALabel           string     `json:"cta_label" gorm:"column:cta_label"`
	Placement          string     `json:"placement" gorm:"column:placement"`
	ApprovalStatus     string     `json:"approval_status" gorm:"column:approval_status"`
	RejectionReason    string     `json:"rejection_reason" gorm:"column:rejection_reason"`
	ReviewedBy         *string    `json:"reviewed_by,omitempty" gorm:"column:reviewed_by;type:uuid"`
	ReviewedAt         *time.Time `json:"reviewed_at,omitempty" gorm:"column:reviewed_at"`
	CostPerImpression  int        `json:"cost_per_impression" gorm:"column:cost_per_impression"`
	CostPerClick       int        `json:"cost_per_click" gorm:"column:cost_per_click"`
	DailyBudgetCredits *int64     `json:"daily_budget_credits,omitempty" gorm:"column:daily_budget_credits"`
	TotalBudgetCredits *int64     `json:"total_budget_credits,omitempty" gorm:"column:total_budget_credits"`
	SpentCredits       int64      `json:"spent_credits" gorm:"column:spent_credits"`
	ImpressionCount    int64      `json:"impression_count" gorm:"column:impression_count"`
	ClickCount         int64      `json:"click_count" gorm:"column:click_count"`
	Priority           int        `json:"priority" gorm:"column:priority"`
	SkipDelaySeconds   int        `json:"skip_delay_seconds" gorm:"column:skip_delay_seconds"`
	StartsAt           time.Time  `json:"starts_at" gorm:"column:starts_at"`
	EndsAt             time.Time  `json:"ends_at" gorm:"column:ends_at"`
	IsActive           bool       `json:"is_active" gorm:"column:is_active"`
	CreatedAt          time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt          time.Time  `json:"updated_at" gorm:"column:updated_at"`

	// Joined read-only context
	SupplierCompanyName   string  `json:"supplier_company_name,omitempty" gorm:"column:supplier_company_name;->"`
	SupplierCreditBalance int64   `json:"supplier_credit_balance,omitempty" gorm:"column:supplier_credit_balance;->"`
	ProductName           string  `json:"product_name,omitempty" gorm:"column:product_name;->"`
	ProductPrice          float64 `json:"product_price,omitempty" gorm:"column:product_price;->"`
	ProductUnitLabel      string  `json:"product_unit_label,omitempty" gorm:"column:product_unit_label;->"`
}

func (SupplierAd) TableName() string {
	return "supplier_ads"
}

type CreateSupplierAdRequest struct {
	SupplierProductID  string    `json:"supplier_product_id"`
	Title              string    `json:"title"`
	Subtitle           string    `json:"subtitle"`
	ImageURL           string    `json:"image_url"`
	CTALabel           string    `json:"cta_label"`
	Placement          string    `json:"placement"`
	DailyBudgetCredits *int64    `json:"daily_budget_credits,omitempty"`
	TotalBudgetCredits *int64    `json:"total_budget_credits,omitempty"`
	Priority           int       `json:"priority"`
	SkipDelaySeconds   int       `json:"skip_delay_seconds"`
	StartsAt           time.Time `json:"starts_at"`
	EndsAt             time.Time `json:"ends_at"`
}

type UpdateSupplierAdRequest struct {
	Title              *string    `json:"title"`
	Subtitle           *string    `json:"subtitle"`
	ImageURL           *string    `json:"image_url"`
	CTALabel           *string    `json:"cta_label"`
	Placement          *string    `json:"placement"`
	DailyBudgetCredits *int64     `json:"daily_budget_credits"`
	TotalBudgetCredits *int64     `json:"total_budget_credits"`
	StartsAt           *time.Time `json:"starts_at"`
	EndsAt             *time.Time `json:"ends_at"`
	IsActive           *bool      `json:"is_active"`
	Resubmit           bool       `json:"resubmit"`
}

type SupplierAdFilter struct {
	SupplierID string
	Status     string
	Placement  string
	Page       int
	Limit      int
}

type MockTopupCreditsRequest struct {
	Amount int64  `json:"amount"`
	Note   string `json:"note"`
}

type SupplierCreditsSummary struct {
	Balance      int64                        `json:"balance"`
	Transactions []*SupplierCreditTransaction `json:"transactions"`
}

type RecordAdEventResult struct {
	Billed           bool  `json:"billed"`
	BilledCredits    int   `json:"billed_credits"`
	RemainingCredits int64 `json:"remaining_credits"`
}

type SupplierAdRepository interface {
	Create(ctx context.Context, ad *SupplierAd) error
	FindByID(ctx context.Context, id string) (*SupplierAd, error)
	ListBySupplier(ctx context.Context, supplierID string, filter SupplierAdFilter) ([]*SupplierAd, int64, error)
	Update(ctx context.Context, ad *SupplierAd) error
	SetActive(ctx context.Context, id, supplierID string, isActive bool) (*SupplierAd, error)
	ListForLandlord(ctx context.Context, filter SupplierAdFilter) ([]*SupplierAd, int64, error)
	UpdateApprovalStatus(ctx context.Context, id, status, reason, reviewedBy string) (*SupplierAd, error)
	ListActiveServingAds(ctx context.Context, placements []string) ([]*SupplierAd, error)
	RecordBillableEventAtomic(ctx context.Context, adID, businessID, eventType string) (*RecordAdEventResult, error)
}

type SupplierAdService interface {
	CreateAd(ctx context.Context, supplierID string, req *CreateSupplierAdRequest) (*SupplierAd, error)
	ListBySupplier(ctx context.Context, supplierID string, filter SupplierAdFilter) ([]*SupplierAd, int64, error)
	UpdateAd(ctx context.Context, supplierID, adID string, req *UpdateSupplierAdRequest) (*SupplierAd, error)
	TogglePauseAd(ctx context.Context, supplierID, adID string, active bool) (*SupplierAd, error)

	GetCreditsSummary(ctx context.Context, supplierID string) (*SupplierCreditsSummary, error)
	MockTopupCredits(ctx context.Context, supplierID string, req *MockTopupCreditsRequest) (*SupplierCreditTransaction, int64, error)

	ListActivePOHeroAds(ctx context.Context) ([]*SupplierAd, error)
	ListActiveDashboardCampaignsForFreeTier(ctx context.Context) ([]SaaSCampaign, error)
	RecordAdEvent(ctx context.Context, adID, businessID, eventType string) (*RecordAdEventResult, error)

	ListForLandlord(ctx context.Context, filter SupplierAdFilter) ([]*SupplierAd, int64, error)
	ApproveAd(ctx context.Context, adID, landlordID string) (*SupplierAd, error)
	RejectAd(ctx context.Context, adID, landlordID, reason string) (*SupplierAd, error)
	TakedownAd(ctx context.Context, adID, landlordID, reason string) (*SupplierAd, error)
}

// SupplierCampaignProvider memungkinkan LandlordService menggabungkan iklan supplier untuk tier FREE
// tanpa menciptakan ketergantungan siklik.
type SupplierCampaignProvider interface {
	ListActiveDashboardCampaignsForFreeTier(ctx context.Context) ([]SaaSCampaign, error)
}
