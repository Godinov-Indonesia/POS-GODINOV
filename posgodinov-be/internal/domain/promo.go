package domain

import (
	"context"
	"time"
)

// ── Feature Key ─────────────────────────────────────────────────────────────
const (
	FeaturePromoEngine = "promo_engine"
)

// ── Promo Types ─────────────────────────────────────────────────────────────
const (
	PromoTypeCode             = "CODE"
	PromoTypeMinQty           = "MIN_QTY"
	PromoTypeBuyXGetY         = "BUY_X_GET_Y"
	PromoTypeCombo            = "COMBO"
	PromoTypeProductDiscount  = "PRODUCT_DISCOUNT"
	PromoTypeCategoryDiscount = "CATEGORY_DISCOUNT"
)

// ── Promo & Package Statuses ────────────────────────────────────────────────
const (
	PromoStatusActive         = "ACTIVE"
	PromoStatusInactive       = "INACTIVE"
	PromoStatusQuotaExhausted = "QUOTA_EXHAUSTED"

	PackageStatusActive   = "ACTIVE"
	PackageStatusInactive = "INACTIVE"
)

// ── Product Roles in Promo ──────────────────────────────────────────────────
const (
	PromoRoleTrigger = "TRIGGER"
	PromoRoleReward  = "REWARD"
)

// ── Reward Types ────────────────────────────────────────────────────────────
const (
	RewardTypePercent    = "PERCENT"
	RewardTypeAmount     = "AMOUNT"
	RewardTypeFixedPrice = "FIXED_PRICE"
	RewardTypeFree       = "FREE"
)

// ── Discount Types (CODE Promo) ─────────────────────────────────────────────
const (
	DiscountTypePercent = "PERCENT"
	DiscountTypeAmount  = "AMOUNT"
)

// ── Active Days Bitmask ─────────────────────────────────────────────────────
const (
	ActiveDayMonday    int16 = 1 << 0 // 1
	ActiveDayTuesday   int16 = 1 << 1 // 2
	ActiveDayWednesday int16 = 1 << 2 // 4
	ActiveDayThursday  int16 = 1 << 3 // 8
	ActiveDayFriday    int16 = 1 << 4 // 16
	ActiveDaySaturday  int16 = 1 << 5 // 32
	ActiveDaySunday    int16 = 1 << 6 // 64
	ActiveDayAll       int16 = 127
)

// ── Rule JSONB Structs (Go Model per Type) ──────────────────────────────────

// PromoReward mendeskripsikan reward diskon untuk MIN_QTY, BUY_X_GET_Y, COMBO, dll.
type PromoReward struct {
	Type  string  `json:"type"`  // PERCENT | AMOUNT | FIXED_PRICE | FREE
	Value float64 `json:"value"` // Nilai diskon (% atau nominal)
}

// PromoRuleCode mendeskripsikan rule JSONB untuk promo tipe CODE.
type PromoRuleCode struct {
	DiscountType           string   `json:"discount_type"` // PERCENT | AMOUNT
	Value                  float64  `json:"value"`
	MaxDiscount            *float64 `json:"max_discount,omitempty"`
	MinPurchase            *float64 `json:"min_purchase,omitempty"`
	ExcludePackages        bool     `json:"exclude_packages"`
	ExcludeDiscountedItems bool     `json:"exclude_discounted_items"`
}

// PromoRuleMinQty mendeskripsikan rule JSONB untuk promo tipe MIN_QTY.
type PromoRuleMinQty struct {
	MinQty int         `json:"min_qty"`
	Reward PromoReward `json:"reward"`
}

// PromoRuleBuyXGetY mendeskripsikan rule JSONB untuk promo tipe BUY_X_GET_Y.
type PromoRuleBuyXGetY struct {
	BuyQty int         `json:"buy_qty"`
	GetQty int         `json:"get_qty"`
	Reward PromoReward `json:"reward"`
}

// PromoRuleCombo mendeskripsikan rule JSONB untuk promo tipe COMBO.
type PromoRuleCombo struct {
	Reward PromoReward `json:"reward"`
}

// PromoRuleProductDiscount mendeskripsikan rule JSONB untuk promo tipe PRODUCT_DISCOUNT.
type PromoRuleProductDiscount struct {
	Reward PromoReward `json:"reward"`
}

// PromoRuleCategoryDiscount mendeskripsikan rule JSONB untuk promo tipe CATEGORY_DISCOUNT.
type PromoRuleCategoryDiscount struct {
	Reward PromoReward `json:"reward"`
}

// ── Domain Entities ─────────────────────────────────────────────────────────

// Promo merepresentasikan aturan promosi diskon produk atau transaksi.
type Promo struct {
	ID              string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	BusinessID      string     `json:"business_id" gorm:"column:business_id"`
	Name            string     `json:"name" gorm:"column:name"`
	Type            string     `json:"type" gorm:"column:type"`
	Code            *string    `json:"code,omitempty" gorm:"column:code"`
	Rule            JSONB      `json:"rule" gorm:"column:rule;type:jsonb"`
	Priority        int        `json:"priority" gorm:"column:priority"`
	MaxApplications *int       `json:"max_applications,omitempty" gorm:"column:max_applications"`
	Quota           *int       `json:"quota,omitempty" gorm:"column:quota"`
	UsedCount       int        `json:"used_count" gorm:"column:used_count"`
	StartAt         time.Time  `json:"start_at" gorm:"column:start_at"`
	EndAt           *time.Time `json:"end_at,omitempty" gorm:"column:end_at"`
	ActiveDays      int16      `json:"active_days" gorm:"column:active_days;default:127"`
	StartTime       *string    `json:"start_time,omitempty" gorm:"column:start_time"`
	EndTime         *string    `json:"end_time,omitempty" gorm:"column:end_time"`
	Status          string     `json:"status" gorm:"column:status;default:'ACTIVE'"`
	AllOutlets      bool       `json:"all_outlets" gorm:"column:all_outlets;default:true"`
	CurrentRevision int        `json:"current_revision" gorm:"column:current_revision;default:1"`
	IsDeleted       bool       `json:"-" gorm:"column:is_deleted;default:false"`
	CreatedAt       time.Time  `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt       time.Time  `json:"updated_at,omitzero" gorm:"column:updated_at"`

	Outlets  []PromoOutlet  `json:"outlets,omitempty" gorm:"foreignKey:PromoID"`
	Products []PromoProduct `json:"products,omitempty" gorm:"foreignKey:PromoID"`
}

func (Promo) TableName() string { return "promos" }

// PromoOutlet memetakan promo ke cabang outlet (jika kosong = berlaku di semua outlet).
type PromoOutlet struct {
	PromoID  string `json:"promo_id" gorm:"primaryKey;column:promo_id"`
	OutletID string `json:"outlet_id" gorm:"primaryKey;column:outlet_id"`
}

func (PromoOutlet) TableName() string { return "promo_outlets" }

// PromoProduct memetakan produk atau kategori yang menjadi pemicu (TRIGGER) atau penerima (REWARD) promo.
type PromoProduct struct {
	ID         string  `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	PromoID    string  `json:"promo_id" gorm:"column:promo_id"`
	ProductID  *string `json:"product_id,omitempty" gorm:"column:product_id"`
	CategoryID *string `json:"category_id,omitempty" gorm:"column:category_id"`
	Role       string  `json:"role" gorm:"column:role"` // TRIGGER | REWARD
	Qty        int     `json:"qty" gorm:"column:qty;default:1"`
}

func (PromoProduct) TableName() string { return "promo_products" }

// PromoPackage merepresentasikan menu bundling / paket dengan harga gabungan tetap.
type PromoPackage struct {
	ID              string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	BusinessID      string     `json:"business_id" gorm:"column:business_id"`
	Name            string     `json:"name" gorm:"column:name"`
	Price           float64    `json:"price" gorm:"column:price"`
	ImageURL        *string    `json:"image_url,omitempty" gorm:"column:image_url"`
	CategoryID      *string    `json:"category_id,omitempty" gorm:"column:category_id"`
	StartAt         time.Time  `json:"start_at" gorm:"column:start_at"`
	EndAt           *time.Time `json:"end_at,omitempty" gorm:"column:end_at"`
	ActiveDays      int16      `json:"active_days" gorm:"column:active_days;default:127"`
	StartTime       *string    `json:"start_time,omitempty" gorm:"column:start_time"`
	EndTime         *string    `json:"end_time,omitempty" gorm:"column:end_time"`
	Status          string     `json:"status" gorm:"column:status;default:'ACTIVE'"`
	AllOutlets      bool       `json:"all_outlets" gorm:"column:all_outlets;default:true"`
	CurrentRevision int        `json:"current_revision" gorm:"column:current_revision;default:1"`
	IsDeleted       bool       `json:"-" gorm:"column:is_deleted;default:false"`
	CreatedAt       time.Time  `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt       time.Time  `json:"updated_at,omitzero" gorm:"column:updated_at"`

	Outlets []PromoPackageOutlet `json:"outlets,omitempty" gorm:"foreignKey:PackageID"`
	Items   []PromoPackageItem   `json:"items,omitempty" gorm:"foreignKey:PackageID"`
}

func (PromoPackage) TableName() string { return "promo_packages" }

// PromoPackageOutlet memetakan paket ke cabang outlet.
type PromoPackageOutlet struct {
	PackageID string `json:"package_id" gorm:"primaryKey;column:package_id"`
	OutletID  string `json:"outlet_id" gorm:"primaryKey;column:outlet_id"`
}

func (PromoPackageOutlet) TableName() string { return "promo_package_outlets" }

// PromoPackageItem adalah produk komponen anak yang menyusun paket bundling.
type PromoPackageItem struct {
	ID        string `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	PackageID string `json:"package_id" gorm:"column:package_id"`
	ProductID string `json:"product_id" gorm:"column:product_id"`
	Qty       int    `json:"qty" gorm:"column:qty;default:1"`
}

func (PromoPackageItem) TableName() string { return "promo_package_items" }

// PromoRevision menyimpan snapshot penuh kondisi promo/paket beserta master version outlet saat revisi dibuat.
type PromoRevision struct {
	ID             string    `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	PromoID        *string   `json:"promo_id,omitempty" gorm:"column:promo_id"`
	PackageID      *string   `json:"package_id,omitempty" gorm:"column:package_id"`
	Revision       int       `json:"revision" gorm:"column:revision"`
	Snapshot       JSONB     `json:"snapshot" gorm:"column:snapshot;type:jsonb"`
	OutletVersions JSONB     `json:"outlet_versions" gorm:"column:outlet_versions;type:jsonb"`
	CreatedAt      time.Time `json:"created_at,omitzero" gorm:"column:created_at"`
}

func (PromoRevision) TableName() string { return "promo_revisions" }

// TransactionPromo merepresentasikan diskon promosi yang diaplikasikan pada sebuah transaksi penjualan.
type TransactionPromo struct {
	ID                   string    `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	TransactionID        string    `json:"transaction_id" gorm:"column:transaction_id"`
	PromoID              *string   `json:"promo_id,omitempty" gorm:"column:promo_id"`
	PackageID            *string   `json:"package_id,omitempty" gorm:"column:package_id"`
	RevisionID           *string   `json:"revision_id,omitempty" gorm:"column:revision_id"`
	Type                 string    `json:"type" gorm:"column:type"`
	Code                 *string   `json:"code,omitempty" gorm:"column:code"`
	Name                 string    `json:"name" gorm:"column:name"`
	RuleSnapshot         JSONB     `json:"rule_snapshot" gorm:"column:rule_snapshot;type:jsonb"`
	DiscountAmount       float64   `json:"discount_amount" gorm:"column:discount_amount"`
	Applications         int       `json:"applications" gorm:"column:applications;default:1"`
	ServerDiscountAmount *float64  `json:"server_discount_amount,omitempty" gorm:"column:server_discount_amount"`
	IsFlagged            bool      `json:"is_flagged" gorm:"column:is_flagged"`
	FlagReason           *string   `json:"flag_reason,omitempty" gorm:"column:flag_reason"`
	CreatedAt            time.Time `json:"created_at,omitzero" gorm:"column:created_at"`
}

func (TransactionPromo) TableName() string { return "transaction_promos" }

// ── Filter & Request Structs ────────────────────────────────────────────────

type PromoFilter struct {
	BusinessID string `json:"business_id"`
	OutletID   string `json:"outlet_id,omitempty"`
	Status     string `json:"status,omitempty"`
	Type       string `json:"type,omitempty"`
	Search     string `json:"search,omitempty"`
	Limit      int    `json:"limit,omitempty"`
	Offset     int    `json:"offset,omitempty"`
}

type PackageFilter struct {
	BusinessID string `json:"business_id"`
	OutletID   string `json:"outlet_id,omitempty"`
	Status     string `json:"status,omitempty"`
	Search     string `json:"search,omitempty"`
	Limit      int    `json:"limit,omitempty"`
	Offset     int    `json:"offset,omitempty"`
}

type PromoProductInput struct {
	ProductID  *string `json:"product_id,omitempty"`
	CategoryID *string `json:"category_id,omitempty"`
	Role       string  `json:"role"` // TRIGGER | REWARD
	Qty        int     `json:"qty"`
}

type CreatePromoRequest struct {
	Name            string              `json:"name"`
	Type            string              `json:"type"`
	Code            *string             `json:"code,omitempty"`
	Rule            JSONB               `json:"rule"`
	Priority        int                 `json:"priority"`
	MaxApplications *int                `json:"max_applications,omitempty"`
	Quota           *int                `json:"quota,omitempty"`
	StartAt         time.Time           `json:"start_at"`
	EndAt           *time.Time          `json:"end_at,omitempty"`
	ActiveDays      int16               `json:"active_days"`
	StartTime       *string             `json:"start_time,omitempty"`
	EndTime         *string             `json:"end_time,omitempty"`
	OutletIDs       []string            `json:"outlet_ids"` // kosong = semua outlet
	Products        []PromoProductInput `json:"products"`
}

type UpdatePromoRequest struct {
	Name            string              `json:"name"`
	Code            *string             `json:"code,omitempty"`
	Rule            JSONB               `json:"rule"`
	Priority        int                 `json:"priority"`
	MaxApplications *int                `json:"max_applications,omitempty"`
	Quota           *int                `json:"quota,omitempty"`
	StartAt         time.Time           `json:"start_at"`
	EndAt           *time.Time          `json:"end_at,omitempty"`
	ActiveDays      int16               `json:"active_days"`
	StartTime       *string             `json:"start_time,omitempty"`
	EndTime         *string             `json:"end_time,omitempty"`
	OutletIDs       []string            `json:"outlet_ids"`
	Products        []PromoProductInput `json:"products"`
}

type PromoPackageItemInput struct {
	ProductID string `json:"product_id"`
	Qty       int    `json:"qty"`
}

type CreatePackageRequest struct {
	Name       string                  `json:"name"`
	Price      float64                 `json:"price"`
	ImageURL   *string                 `json:"image_url,omitempty"`
	CategoryID *string                 `json:"category_id,omitempty"`
	StartAt    time.Time               `json:"start_at"`
	EndAt      *time.Time              `json:"end_at,omitempty"`
	ActiveDays int16                   `json:"active_days"`
	StartTime  *string                 `json:"start_time,omitempty"`
	EndTime    *string                 `json:"end_time,omitempty"`
	OutletIDs  []string                `json:"outlet_ids"`
	Items      []PromoPackageItemInput `json:"items"`
}

type UpdatePackageRequest struct {
	Name       string                  `json:"name"`
	Price      float64                 `json:"price"`
	ImageURL   *string                 `json:"image_url,omitempty"`
	CategoryID *string                 `json:"category_id,omitempty"`
	StartAt    time.Time               `json:"start_at"`
	EndAt      *time.Time              `json:"end_at,omitempty"`
	ActiveDays int16                   `json:"active_days"`
	StartTime  *string                 `json:"start_time,omitempty"`
	EndTime    *string                 `json:"end_time,omitempty"`
	OutletIDs  []string                `json:"outlet_ids"`
	Items      []PromoPackageItemInput `json:"items"`
}

// ── Repository Interfaces ───────────────────────────────────────────────────

// PromoRepository mengelola persistensi aturan promo.
type PromoRepository interface {
	Create(ctx context.Context, promo *Promo) error
	Update(ctx context.Context, promo *Promo) error
	Delete(ctx context.Context, businessID, id string) error
	GetByID(ctx context.Context, businessID, id string) (*Promo, error)
	GetByCode(ctx context.Context, businessID, code string) (*Promo, error)
	List(ctx context.Context, filter PromoFilter) ([]*Promo, int64, error)
	GetActiveForOutlet(ctx context.Context, businessID, outletID string, now time.Time) ([]*Promo, error)
	GetByIDs(ctx context.Context, businessID string, ids []string) ([]*Promo, error)
	IncrementUsedCount(ctx context.Context, promoID string) (usedCount int, quota *int, err error)
	UpdateStatus(ctx context.Context, promoID, status string) error
}

// PromoPackageRepository mengelola persistensi paket bundling.
type PromoPackageRepository interface {
	Create(ctx context.Context, pkg *PromoPackage) error
	Update(ctx context.Context, pkg *PromoPackage) error
	Delete(ctx context.Context, businessID, id string) error
	GetByID(ctx context.Context, businessID, id string) (*PromoPackage, error)
	List(ctx context.Context, filter PackageFilter) ([]*PromoPackage, int64, error)
	GetActiveForOutlet(ctx context.Context, businessID, outletID string, now time.Time) ([]*PromoPackage, error)
	GetByIDs(ctx context.Context, businessID string, ids []string) ([]*PromoPackage, error)
	UpdateStatus(ctx context.Context, packageID, status string) error
}

// PromoRevisionRepository mengelola riwayat snapshot revisi promo dan paket.
type PromoRevisionRepository interface {
	Create(ctx context.Context, rev *PromoRevision) error
	ListByPromoID(ctx context.Context, promoID string) ([]*PromoRevision, error)
	ListByPackageID(ctx context.Context, packageID string) ([]*PromoRevision, error)
	ResolveForOutletVersion(ctx context.Context, promoID, outletID string, masterVersion int64) (*PromoRevision, error)
	ResolvePackageForOutletVersion(ctx context.Context, packageID, outletID string, masterVersion int64) (*PromoRevision, error)
}

// TransactionPromoRepository mengelola pencatatan snapshot promo transaksi.
type TransactionPromoRepository interface {
	SaveBatch(ctx context.Context, promos []*TransactionPromo) error
	ListByTransactionID(ctx context.Context, txID string) ([]*TransactionPromo, error)
}

// ── Service Interfaces ──────────────────────────────────────────────────────

// PromoService mengatur alur bisnis CRUD, validasi rule, status, dan revisi promo.
type PromoService interface {
	CreatePromo(ctx context.Context, businessID string, req *CreatePromoRequest) (*Promo, error)
	UpdatePromo(ctx context.Context, businessID, id string, req *UpdatePromoRequest) (*Promo, error)
	DeletePromo(ctx context.Context, businessID, id string) error
	GetPromo(ctx context.Context, businessID, id string) (*Promo, error)
	ListPromos(ctx context.Context, filter PromoFilter) ([]*Promo, int64, error)
	UpdatePromoStatus(ctx context.Context, businessID, id, status string) (*Promo, error)
	ListPromoRevisions(ctx context.Context, businessID, id string) ([]*PromoRevision, error)
}

// PromoPackageService mengatur alur bisnis CRUD dan revisi paket bundling.
type PromoPackageService interface {
	CreatePackage(ctx context.Context, businessID string, req *CreatePackageRequest) (*PromoPackage, error)
	UpdatePackage(ctx context.Context, businessID, id string, req *UpdatePackageRequest) (*PromoPackage, error)
	DeletePackage(ctx context.Context, businessID, id string) error
	GetPackage(ctx context.Context, businessID, id string) (*PromoPackage, error)
	ListPackages(ctx context.Context, filter PackageFilter) ([]*PromoPackage, int64, error)
	UpdatePackageStatus(ctx context.Context, businessID, id, status string) (*PromoPackage, error)
	ListPackageRevisions(ctx context.Context, businessID, id string) ([]*PromoRevision, error)
}
