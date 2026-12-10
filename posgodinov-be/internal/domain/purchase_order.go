package domain

import (
	"context"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

const (
	POStatusAwaitingPayment = "AWAITING_PAYMENT"
	POStatusPaid            = "PAID"
	POStatusProcessing      = "PROCESSING"
	POStatusShipped         = "SHIPPED"
	POStatusReceived        = "RECEIVED"
	POStatusCancelled       = "CANCELLED"
)

var (
	ErrPONotFound          = errors.New("purchase order tidak ditemukan")
	ErrPOForbidden         = errors.New("anda tidak berhak mengakses purchase order ini")
	ErrPOInvalidTransition = errors.New("transisi status purchase order tidak valid")
	ErrPOInvalidInput      = errors.New("input purchase order tidak valid")
	ErrPOInsufficientStock = errors.New("stok produk supplier tidak mencukupi")
	ErrSupplierNotVerified = errors.New("supplier belum terverifikasi Landlord")
	ErrProductNotAvailable = errors.New("produk supplier tidak tersedia atau belum disetujui")
)

type PaymentVASnapshot struct {
	Bank         string `json:"bank"`
	VANumber     string `json:"va_number"`
	AccountName  string `json:"account_name"`
	Instructions string `json:"instructions"`
}

func (v PaymentVASnapshot) Value() (driver.Value, error) {
	return json.Marshal(v)
}

func (v *PaymentVASnapshot) Scan(src any) error {
	if src == nil {
		return nil
	}
	switch data := src.(type) {
	case []byte:
		return json.Unmarshal(data, v)
	case string:
		return json.Unmarshal([]byte(data), v)
	default:
		return fmt.Errorf("unsupported PaymentVASnapshot scan type %T", src)
	}
}

type PurchaseOrder struct {
	ID                    string              `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	PONumber              string              `json:"po_number" gorm:"column:po_number;uniqueIndex"`
	BusinessID            string              `json:"business_id" gorm:"column:business_id;type:uuid"`
	BusinessNameSnapshot  string              `json:"business_name_snapshot" gorm:"column:business_name_snapshot"`
	OutletID              string              `json:"outlet_id" gorm:"column:outlet_id;type:uuid"`
	OutletNameSnapshot    string              `json:"outlet_name_snapshot" gorm:"column:outlet_name_snapshot"`
	SupplierID            string              `json:"supplier_id" gorm:"column:supplier_id;type:uuid"`
	Status                string              `json:"status" gorm:"column:status"`
	Subtotal              float64             `json:"subtotal" gorm:"column:subtotal"`
	ShippingFee           float64             `json:"shipping_fee" gorm:"column:shipping_fee"`
	TotalAmount           float64             `json:"total_amount" gorm:"column:total_amount"`
	PaymentVASnapshot     PaymentVASnapshot   `json:"payment_va_snapshot" gorm:"column:payment_va_snapshot;type:jsonb"`
	PaymentMethod         string              `json:"payment_method" gorm:"column:payment_method"`
	PaidAt                *time.Time          `json:"paid_at,omitempty" gorm:"column:paid_at"`
	ShippedAt             *time.Time          `json:"shipped_at,omitempty" gorm:"column:shipped_at"`
	CourierName           string              `json:"courier_name" gorm:"column:courier_name"`
	TrackingNumber        string              `json:"tracking_number" gorm:"column:tracking_number"`
	ShippingNote          string              `json:"shipping_note" gorm:"column:shipping_note"`
	ReceivedAt            *time.Time          `json:"received_at,omitempty" gorm:"column:received_at"`
	ReceivedBy            *string             `json:"received_by,omitempty" gorm:"column:received_by;type:uuid"`
	RestockSyncedAt       *time.Time          `json:"restock_synced_at,omitempty" gorm:"column:restock_synced_at"`
	RestockIdempotencyKey *string             `json:"restock_idempotency_key,omitempty" gorm:"column:restock_idempotency_key"`
	OwnerNotes            string              `json:"owner_notes" gorm:"column:owner_notes"`
	CancelledReason       string              `json:"cancelled_reason" gorm:"column:cancelled_reason"`
	CancelledByRole       string              `json:"cancelled_by_role" gorm:"column:cancelled_by_role"`
	CreatedBy             string              `json:"created_by" gorm:"column:created_by;type:uuid"`
	CreatedAt             time.Time           `json:"created_at" gorm:"column:created_at"`
	UpdatedAt             time.Time           `json:"updated_at" gorm:"column:updated_at"`
	Items                 []PurchaseOrderItem `json:"items,omitempty" gorm:"foreignKey:POID;references:ID"`

	// Read-only joined fields
	SupplierCompanyName string `json:"supplier_company_name,omitempty" gorm:"column:supplier_company_name;->"`
	SupplierPhone       string `json:"supplier_phone,omitempty" gorm:"column:supplier_phone;->"`
	SupplierCity        string `json:"supplier_city,omitempty" gorm:"column:supplier_city;->"`
}

func (PurchaseOrder) TableName() string {
	return "purchase_orders"
}

type PurchaseOrderItem struct {
	ID                   string   `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	POID                 string   `json:"po_id" gorm:"column:po_id;type:uuid"`
	SupplierProductID    string   `json:"supplier_product_id" gorm:"column:supplier_product_id;type:uuid"`
	ProductNameSnapshot  string   `json:"product_name_snapshot" gorm:"column:product_name_snapshot"`
	UnitLabelSnapshot    string   `json:"unit_label_snapshot" gorm:"column:unit_label_snapshot"`
	UnitPriceSnapshot    float64  `json:"unit_price_snapshot" gorm:"column:unit_price_snapshot"`
	OrderedQty           int      `json:"ordered_qty" gorm:"column:ordered_qty"`
	ReceivedQty          *int     `json:"received_qty,omitempty" gorm:"column:received_qty"`
	Subtotal             float64  `json:"subtotal" gorm:"column:subtotal"`
	MappedRawMaterialID  *string  `json:"mapped_raw_material_id,omitempty" gorm:"column:mapped_raw_material_id;type:uuid"`
	ConversionToBaseUnit *float64 `json:"conversion_to_base_unit,omitempty" gorm:"column:conversion_to_base_unit"`
}

func (PurchaseOrderItem) TableName() string {
	return "purchase_order_items"
}

type BusinessSupplierProductMapping struct {
	ID                   string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	BusinessID           string     `json:"business_id" gorm:"column:business_id;type:uuid"`
	OutletID             string     `json:"outlet_id" gorm:"column:outlet_id;type:uuid"`
	SupplierID           string     `json:"supplier_id" gorm:"column:supplier_id;type:uuid"`
	SupplierProductID    string     `json:"supplier_product_id" gorm:"column:supplier_product_id;type:uuid"`
	RawMaterialID        string     `json:"raw_material_id" gorm:"column:raw_material_id;type:uuid"`
	ConversionToBaseUnit float64    `json:"conversion_to_base_unit" gorm:"column:conversion_to_base_unit"`
	OrderCount           int        `json:"order_count" gorm:"column:order_count"`
	LastOrderedAt        *time.Time `json:"last_ordered_at,omitempty" gorm:"column:last_ordered_at"`
	LastUnitPrice        float64    `json:"last_unit_price" gorm:"column:last_unit_price"`
	UpdatedAt            time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (BusinessSupplierProductMapping) TableName() string {
	return "business_supplier_product_mappings"
}

type RankedSupplier struct {
	ID                 string     `json:"id"`
	CompanyName        string     `json:"company_name"`
	PICName            string     `json:"pic_name"`
	Phone              string     `json:"phone"`
	City               string     `json:"city"`
	LogoURL            string     `json:"logo_url"`
	Description        string     `json:"description"`
	StaticVABank       string     `json:"static_va_bank"`
	HistoryOrderCount  int64      `json:"history_order_count"`
	LastOrderedAt      *time.Time `json:"last_ordered_at,omitempty"`
	ActiveProductCount int64      `json:"active_product_count"`
	IsPreviouslyOrdered bool      `json:"is_previously_ordered"`
}

type RankedSupplierProduct struct {
	ID                   string     `json:"id"`
	SupplierID           string     `json:"supplier_id"`
	SKU                  string     `json:"sku"`
	Name                 string     `json:"name"`
	Category             string     `json:"category"`
	Description          string     `json:"description"`
	ImageURL             string     `json:"image_url"`
	UnitLabel            string     `json:"unit_label"`
	SuggestedBaseUnit    string     `json:"suggested_base_unit"`
	SuggestedBaseQty     float64    `json:"suggested_base_qty"`
	Price                float64    `json:"price"`
	MinOrderQty          int        `json:"min_order_qty"`
	StockQty             int        `json:"stock_qty"`
	HistoryOrderCount    int        `json:"history_order_count"`
	LastOrderedAt        *time.Time `json:"last_ordered_at,omitempty"`
	LastUnitPrice        float64    `json:"last_unit_price"`
	MappedRawMaterialID  *string    `json:"mapped_raw_material_id,omitempty"`
	ConversionToBaseUnit *float64   `json:"conversion_to_base_unit,omitempty"`
	IsPreviouslyOrdered  bool       `json:"is_previously_ordered"`
	IsLowStockMatch      bool       `json:"is_low_stock_match"`
}

type CreatePOItemRequest struct {
	SupplierProductID    string   `json:"supplier_product_id"`
	OrderedQty           int      `json:"ordered_qty"`
	MappedRawMaterialID  *string  `json:"mapped_raw_material_id,omitempty"`
	ConversionToBaseUnit *float64 `json:"conversion_to_base_unit,omitempty"`
}

type CreatePORequest struct {
	OutletID   string                `json:"outlet_id"`
	SupplierID string                `json:"supplier_id"`
	OwnerNotes string                `json:"owner_notes"`
	Items      []CreatePOItemRequest `json:"items"`
}

type ShipPORequest struct {
	CourierName    string `json:"courier_name"`
	TrackingNumber string `json:"tracking_number"`
	ShippingNote   string `json:"shipping_note"`
}

type CancelPORequest struct {
	Reason string `json:"reason"`
}

type CreateRawMaterialInlineRequest struct {
	Name               string   `json:"name"`
	Unit               string   `json:"unit"`
	PackageUnit        *string  `json:"package_unit,omitempty"`
	QuantityPerPackage *float64 `json:"quantity_per_package,omitempty"`
}

type ReceivePOItemRequest struct {
	ItemID               string                          `json:"item_id"`
	ReceivedQty          int                             `json:"received_qty"`
	RawMaterialID        string                          `json:"raw_material_id,omitempty"`
	CreateRawMaterial    *CreateRawMaterialInlineRequest `json:"create_raw_material,omitempty"`
	ConversionToBaseUnit float64                         `json:"conversion_to_base_unit"`
}

type ReceivePORequest struct {
	Items []ReceivePOItemRequest `json:"items"`
}

type ReceivePOItemUpdate struct {
	ItemID               string
	ReceivedQty          int
	MappedRawMaterialID  *string
	ConversionToBaseUnit *float64
}

type POFilter struct {
	OutletID string
	Status   string
	Page     int
	Limit    int
}

type PurchaseOrderRepository interface {
	ListRankedSuppliersForBusiness(ctx context.Context, businessID, search string) ([]*RankedSupplier, error)
	ListRankedProductsForSupplier(ctx context.Context, businessID, outletID, supplierID string, rawMaterialIDs []string, search string) ([]*RankedSupplierProduct, error)
	CreatePO(ctx context.Context, po *PurchaseOrder) error
	DecrementProductStock(ctx context.Context, productID string, qty int) error
	IncrementProductStock(ctx context.Context, productID string, qty int) error
	FindByID(ctx context.Context, id string) (*PurchaseOrder, error)
	ListByBusiness(ctx context.Context, businessID string, filter POFilter) ([]*PurchaseOrder, int64, error)
	ListBySupplier(ctx context.Context, supplierID string, filter POFilter) ([]*PurchaseOrder, int64, error)
	UpdateFields(ctx context.Context, poID string, updates map[string]any) error
	SaveReceiveAndMappings(ctx context.Context, poID, receivedBy, idempotencyKey string, itemUpdates []ReceivePOItemUpdate, mappings []BusinessSupplierProductMapping) error
}

type PurchaseOrderService interface {
	ListRankedSuppliers(ctx context.Context, businessID, search string) ([]*RankedSupplier, error)
	ListRankedProducts(ctx context.Context, businessID, outletID, supplierID string, rawMaterialIDs []string, search string) ([]*RankedSupplierProduct, error)

	CreatePO(ctx context.Context, businessID, userID string, req *CreatePORequest) (*PurchaseOrder, error)
	ListForOwner(ctx context.Context, businessID string, filter POFilter) ([]*PurchaseOrder, int64, error)
	GetForOwner(ctx context.Context, businessID, poID string) (*PurchaseOrder, error)
	MarkPaid(ctx context.Context, businessID, poID, paymentSource string) (*PurchaseOrder, error)
	CancelByOwner(ctx context.Context, businessID, poID, reason string) (*PurchaseOrder, error)
	ReceiveByOwner(ctx context.Context, businessID, userID, poID string, req *ReceivePORequest) (*PurchaseOrder, error)

	ListForSupplier(ctx context.Context, supplierID string, filter POFilter) ([]*PurchaseOrder, int64, error)
	GetForSupplier(ctx context.Context, supplierID, poID string) (*PurchaseOrder, error)
	ProcessBySupplier(ctx context.Context, supplierID, poID string) (*PurchaseOrder, error)
	ShipBySupplier(ctx context.Context, supplierID, poID string, req *ShipPORequest) (*PurchaseOrder, error)
	CancelBySupplier(ctx context.Context, supplierID, poID, reason string) (*PurchaseOrder, error)
}
