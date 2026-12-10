package domain

import (
	"context"
	"errors"
	"time"
)

const (
	SupplierProductStatusDraft           = "DRAFT"
	SupplierProductStatusPendingApproval = "PENDING_APPROVAL"
	SupplierProductStatusApproved        = "APPROVED"
	SupplierProductStatusRejected        = "REJECTED"
	SupplierProductStatusTakedown        = "TAKEDOWN"
)

var (
	ErrSupplierProductNotFound  = errors.New("produk supplier tidak ditemukan")
	ErrSupplierProductForbidden = errors.New("anda tidak berhak mengakses produk supplier ini")
)

type SupplierProduct struct {
	ID                string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	SupplierID        string     `json:"supplier_id" gorm:"column:supplier_id;type:uuid"`
	SKU               string     `json:"sku" gorm:"column:sku"`
	Name              string     `json:"name" gorm:"column:name"`
	Category          string     `json:"category" gorm:"column:category"`
	Description       string     `json:"description" gorm:"column:description"`
	ImageURL          string     `json:"image_url" gorm:"column:image_url"`
	UnitLabel         string     `json:"unit_label" gorm:"column:unit_label"`
	SuggestedBaseUnit string     `json:"suggested_base_unit" gorm:"column:suggested_base_unit"`
	SuggestedBaseQty  float64    `json:"suggested_base_qty" gorm:"column:suggested_base_qty"`
	Price             float64    `json:"price" gorm:"column:price"`
	MinOrderQty       int        `json:"min_order_qty" gorm:"column:min_order_qty"`
	StockQty          int        `json:"stock_qty" gorm:"column:stock_qty"`
	ApprovalStatus    string     `json:"approval_status" gorm:"column:approval_status"`
	RejectionReason   string     `json:"rejection_reason" gorm:"column:rejection_reason"`
	ReviewedBy        *string    `json:"reviewed_by,omitempty" gorm:"column:reviewed_by;type:uuid"`
	ReviewedAt        *time.Time `json:"reviewed_at,omitempty" gorm:"column:reviewed_at"`
	IsActive          bool       `json:"is_active" gorm:"column:is_active"`
	DeletedAt         *time.Time `json:"-" gorm:"column:deleted_at"`
	CreatedAt         time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt         time.Time  `json:"updated_at" gorm:"column:updated_at"`

	// Read-only joined fields for Landlord review list
	SupplierCompanyName string `json:"supplier_company_name,omitempty" gorm:"column:supplier_company_name;->"`
	SupplierCity        string `json:"supplier_city,omitempty" gorm:"column:supplier_city;->"`
}

func (SupplierProduct) TableName() string {
	return "supplier_products"
}

type CreateSupplierProductRequest struct {
	SKU               string  `json:"sku"`
	Name              string  `json:"name"`
	Category          string  `json:"category"`
	Description       string  `json:"description"`
	ImageURL          string  `json:"image_url"`
	UnitLabel         string  `json:"unit_label"`
	SuggestedBaseUnit string  `json:"suggested_base_unit"`
	SuggestedBaseQty  float64 `json:"suggested_base_qty"`
	Price             float64 `json:"price"`
	MinOrderQty       int     `json:"min_order_qty"`
	StockQty          int     `json:"stock_qty"`
}

type UpdateSupplierProductRequest struct {
	SKU               *string  `json:"sku"`
	Name              *string  `json:"name"`
	Category          *string  `json:"category"`
	Description       *string  `json:"description"`
	ImageURL          *string  `json:"image_url"`
	UnitLabel         *string  `json:"unit_label"`
	SuggestedBaseUnit *string  `json:"suggested_base_unit"`
	SuggestedBaseQty  *float64 `json:"suggested_base_qty"`
	Price             *float64 `json:"price"`
	MinOrderQty       *int     `json:"min_order_qty"`
	StockQty          *int     `json:"stock_qty"`
	IsActive          *bool    `json:"is_active"`
	Resubmit          bool     `json:"resubmit"`
}

type SupplierProductFilter struct {
	SupplierID string
	Status     string
	Search     string
	Page       int
	Limit      int
}

type SupplierUploadSigner interface {
	GenerateSupplierUploadSignature(ctx context.Context, supplierID, purpose string) (*UploadSignatureResponse, error)
}

type SupplierProductRepository interface {
	Create(ctx context.Context, product *SupplierProduct) error
	FindByID(ctx context.Context, id string) (*SupplierProduct, error)
	ListBySupplier(ctx context.Context, supplierID string, filter SupplierProductFilter) ([]*SupplierProduct, int64, error)
	Update(ctx context.Context, product *SupplierProduct) error
	SoftDelete(ctx context.Context, id, supplierID string) error
	ListForLandlord(ctx context.Context, filter SupplierProductFilter) ([]*SupplierProduct, int64, error)
	UpdateApprovalStatus(ctx context.Context, id, status, reason, reviewedBy string) (*SupplierProduct, error)
}

type SupplierProductService interface {
	Create(ctx context.Context, supplierID string, req *CreateSupplierProductRequest) (*SupplierProduct, error)
	ListBySupplier(ctx context.Context, supplierID string, filter SupplierProductFilter) ([]*SupplierProduct, int64, error)
	Update(ctx context.Context, supplierID, productID string, req *UpdateSupplierProductRequest) (*SupplierProduct, error)
	Delete(ctx context.Context, supplierID, productID string) error

	ListForLandlord(ctx context.Context, filter SupplierProductFilter) ([]*SupplierProduct, int64, error)
	ApproveProduct(ctx context.Context, productID, landlordID string) (*SupplierProduct, error)
	RejectProduct(ctx context.Context, productID, landlordID, reason string) (*SupplierProduct, error)
	TakedownProduct(ctx context.Context, productID, landlordID, reason string) (*SupplierProduct, error)
}
