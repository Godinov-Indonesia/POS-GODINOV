package domain

import (
	"context"
	"errors"
	"time"
)

var (
	ErrMenuOrderShiftConflict     = errors.New("order QR sedang ditangani oleh shift kasir lain")
	ErrMenuOrderInvalidTransition = errors.New("transisi status order QR tidak valid")
)

const (
	MenuPaymentQRIS         = "QRIS"
	MenuPaymentPayAtCounter = "PAY_AT_COUNTER"

	MenuPayStatusPending   = "PENDING"
	MenuPayStatusPaid      = "PAID"
	MenuPayStatusFailed    = "FAILED"
	MenuPayStatusExpired   = "EXPIRED"
	MenuPayStatusCancelled = "CANCELLED"

	MenuOrderStatusPendingPayment = "PENDING_PAYMENT"
	MenuOrderStatusNew            = "NEW"
	MenuOrderStatusPreparing      = "PREPARING"
	MenuOrderStatusCompleted      = "COMPLETED"
	MenuOrderStatusCancelled      = "CANCELLED"

	MenuOrderActionAccept    = "ACCEPT"
	MenuOrderActionComplete  = "COMPLETE"
	MenuOrderActionMarkPaid  = "MARK_PAID"
	MenuOrderActionCancel    = "CANCEL"
	MenuTableTakeawayCode    = "TAKEAWAY"
)

type OutletTable struct {
	ID         string    `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	BusinessID string    `json:"business_id" gorm:"column:business_id"`
	OutletID   string    `json:"outlet_id" gorm:"column:outlet_id"`
	TableCode  string    `json:"table_code" gorm:"column:table_code"`
	Label      string    `json:"label" gorm:"column:label"`
	IsActive   bool      `json:"is_active" gorm:"column:is_active;default:true"`
	CreatedAt  time.Time `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt  time.Time `json:"updated_at,omitzero" gorm:"column:updated_at"`

	// Computed fields returned to FE QR Generator
	Signature string `json:"signature,omitempty" gorm:"-"`
	QRUrl     string `json:"qr_url,omitempty" gorm:"-"`
}

func (OutletTable) TableName() string {
	return "outlet_tables"
}

type MenuOrder struct {
	ID               string           `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	OrderCode        string           `json:"order_code" gorm:"column:order_code"`
	BusinessID       string           `json:"business_id" gorm:"column:business_id"`
	OutletID         string           `json:"outlet_id" gorm:"column:outlet_id"`
	TableCode        string           `json:"table_code" gorm:"column:table_code"`
	TableLabel       string           `json:"table_label" gorm:"column:table_label"`
	CustomerName     string           `json:"customer_name" gorm:"column:customer_name"`
	Notes            string           `json:"notes" gorm:"column:notes"`
	PaymentMethod    string           `json:"payment_method" gorm:"column:payment_method"`
	PaymentStatus    string           `json:"payment_status" gorm:"column:payment_status"`
	OrderStatus      string           `json:"order_status" gorm:"column:order_status"`
	SubtotalAmount   float64          `json:"subtotal_amount" gorm:"column:subtotal_amount"`
	DiscountAmount   float64          `json:"discount_amount" gorm:"column:discount_amount"`
	TotalAmount      float64          `json:"total_amount" gorm:"column:total_amount"`
	PromoCode        *string          `json:"promo_code,omitempty" gorm:"column:promo_code"`
	GatewayReference *string          `json:"gateway_reference,omitempty" gorm:"column:gateway_reference"`
	GatewayConfigID  *string          `json:"gateway_config_id,omitempty" gorm:"column:gateway_config_id"`
	GatewayProvider  *string          `json:"gateway_provider,omitempty" gorm:"column:gateway_provider"`
	PaymentURL       string           `json:"payment_url,omitempty" gorm:"column:payment_url"`
	QRPayload        string           `json:"qr_payload,omitempty" gorm:"column:qr_payload"`
	QRImageURL       string           `json:"qr_image_url,omitempty" gorm:"column:qr_image_url"`
	PaymentExpiresAt *time.Time       `json:"payment_expires_at,omitempty" gorm:"column:payment_expires_at"`
	PaidAt           *time.Time       `json:"paid_at,omitempty" gorm:"column:paid_at"`
	AcknowledgedBy   *string          `json:"acknowledged_by,omitempty" gorm:"column:acknowledged_by"`
	AcknowledgedAt   *time.Time       `json:"acknowledged_at,omitempty" gorm:"column:acknowledged_at"`
	AssignedShiftID  *string          `json:"assigned_shift_id,omitempty" gorm:"column:assigned_shift_id"`
	AssignedDeviceID *string          `json:"assigned_device_id,omitempty" gorm:"column:assigned_device_id"`
	AssignedStaffID  *string          `json:"assigned_staff_id,omitempty" gorm:"column:assigned_staff_id"`
	AssignedAt       *time.Time       `json:"assigned_at,omitempty" gorm:"column:assigned_at"`
	CreatedAt        time.Time        `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt        time.Time        `json:"updated_at,omitzero" gorm:"column:updated_at"`
	Items            []*MenuOrderItem `json:"items,omitempty" gorm:"foreignKey:MenuOrderID"`
}

func (MenuOrder) TableName() string {
	return "menu_orders"
}

type MenuOrderItem struct {
	ID          string  `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	MenuOrderID string  `json:"menu_order_id" gorm:"column:menu_order_id"`
	ProductID   *string `json:"product_id,omitempty" gorm:"column:product_id"`
	PackageID   *string `json:"package_id,omitempty" gorm:"column:package_id"`
	ItemName    string  `json:"item_name" gorm:"column:item_name"`
	UnitPrice   float64 `json:"unit_price" gorm:"column:unit_price"`
	Quantity    int     `json:"quantity" gorm:"column:quantity"`
	Subtotal    float64 `json:"subtotal" gorm:"column:subtotal"`
	Notes       string  `json:"notes" gorm:"column:notes"`
}

func (MenuOrderItem) TableName() string {
	return "menu_order_items"
}

// ── Admin DTOs ──────────────────────────────────────────────────────────────

type OutletTablesResponse struct {
	Outlet           *Outlet        `json:"outlet"`
	MenuSubdomain    *string        `json:"menu_subdomain"`
	MenuRootDomain   string         `json:"menu_root_domain"`
	TakeawayQRUrl    string         `json:"takeaway_qr_url"`
	TakeawaySig      string         `json:"takeaway_sig"`
	Tables           []*OutletTable `json:"tables"`
}

type UpdateOutletMenuSettingsRequest struct {
	MenuPayAtCounterEnabled *bool   `json:"menu_pay_at_counter_enabled,omitempty"`
	CoverImageURL           *string `json:"cover_image_url,omitempty"`
}

type CreateOutletTableRequest struct {
	TableCode string `json:"table_code"`
	Label     string `json:"label"`
	Prefix    string `json:"prefix"`
	Start     int    `json:"start"`
	End       int    `json:"end"`
}

type UpdateOutletTableRequest struct {
	Label    *string `json:"label"`
	IsActive *bool   `json:"is_active"`
}

// ── Public Self-Order DTOs ──────────────────────────────────────────────────

type PublicBusinessInfo struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	MenuSubdomain string `json:"menu_subdomain"`
}

type PublicOutletInfo struct {
	ID                      string  `json:"id"`
	SerialOutlet            string  `json:"serial_outlet"`
	Name                    string  `json:"name"`
	Address                 string  `json:"address"`
	CoverImageURL           *string `json:"cover_image_url,omitempty"`
	MenuPayAtCounterEnabled bool    `json:"menu_pay_at_counter_enabled"`
}

type PublicTableInfo struct {
	TableCode string `json:"table_code"`
	Label     string `json:"label"`
}

type PublicCategoryDTO struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

type PublicProductDTO struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Price      float64 `json:"price"`
	ImageURL   string  `json:"image_url"`
	CategoryID *string `json:"category_id"`
}

type PublicPackageItemDTO struct {
	ProductID string `json:"product_id"`
	Name      string `json:"name"`
	Qty       int    `json:"qty"`
}

type PublicPackageDTO struct {
	ID         string                 `json:"id"`
	Name       string                 `json:"name"`
	Price      float64                `json:"price"`
	ImageURL   *string                `json:"image_url,omitempty"`
	CategoryID *string                `json:"category_id,omitempty"`
	Items      []PublicPackageItemDTO `json:"items"`
}

type PublicPromoSummaryDTO struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Type      string `json:"type"`
	HasCode   bool   `json:"has_code"`
}

type PublicMenuResolveResponse struct {
	Business       PublicBusinessInfo      `json:"business"`
	Outlet         PublicOutletInfo        `json:"outlet"`
	OutletCoverURL *string                 `json:"outlet_cover_url,omitempty"`
	Table          PublicTableInfo         `json:"table"`
	Categories     []PublicCategoryDTO     `json:"categories"`
	Products       []PublicProductDTO      `json:"products"`
	Packages       []PublicPackageDTO      `json:"packages"`
	Promos         []PublicPromoSummaryDTO `json:"promos"`
}

type PublicCheckoutItemRequest struct {
	ProductID *string `json:"product_id,omitempty"`
	PackageID *string `json:"package_id,omitempty"`
	Quantity  int     `json:"quantity"`
	Notes     string  `json:"notes"`
}

type CreatePublicMenuOrderRequest struct {
	Tenant        string                      `json:"tenant"`
	SerialOutlet  string                      `json:"serial_outlet"`
	TableCode     string                      `json:"table_code"`
	Sig           string                      `json:"sig"`
	CustomerName  string                      `json:"customer_name"`
	Notes         string                      `json:"notes"`
	PaymentMethod string                      `json:"payment_method"` // QRIS | PAY_AT_COUNTER
	PromoCode     *string                     `json:"promo_code,omitempty"`
	Items         []PublicCheckoutItemRequest `json:"items"`
}

// ── POS Queue DTOs ──────────────────────────────────────────────────────────

type AcknowledgeMenuOrderRequest struct {
	Action   string `json:"action"` // ACCEPT | COMPLETE | MARK_PAID | CANCEL
	StaffID  string `json:"staff_id"`
	ShiftID  string `json:"shift_id"`
	DeviceID string `json:"device_id"`
}

type MenuOrderRepository interface {
	CreateTable(ctx context.Context, table *OutletTable) error
	CreateTablesBulk(ctx context.Context, tables []*OutletTable) error
	ListTablesByOutlet(ctx context.Context, outletID string) ([]*OutletTable, error)
	GetTableByCode(ctx context.Context, outletID, tableCode string) (*OutletTable, error)
	GetTableByID(ctx context.Context, outletID, tableID string) (*OutletTable, error)
	UpdateTable(ctx context.Context, table *OutletTable) error
	DeleteTable(ctx context.Context, outletID, tableID string) error

	CreateOrder(ctx context.Context, order *MenuOrder) error
	GetOrderByID(ctx context.Context, orderID string) (*MenuOrder, error)
	GetOrderByGatewayRef(ctx context.Context, gatewayRef string) (*MenuOrder, error)
	UpdateOrderStatus(ctx context.Context, order *MenuOrder) error
	UpdateOrderStatusForShift(ctx context.Context, order *MenuOrder, shiftID string) error
	UpdatePaymentStatusFromPending(ctx context.Context, order *MenuOrder) (bool, error)
	ListPOSQueueByOutlet(ctx context.Context, outletID string) ([]*MenuOrder, error)
	AssignLeastLoadedShift(ctx context.Context, outletID string) (*Shift, error)
	TouchOpenShiftHeartbeat(ctx context.Context, outletID, shiftID string) error
	ClaimAvailablePOSOrders(ctx context.Context, outletID, shiftID, deviceID string) error
	ListPOSQueueByShift(ctx context.Context, outletID, shiftID string) ([]*MenuOrder, error)
}

type MenuOrderService interface {
	// Admin
	GetOutletTables(ctx context.Context, businessID, outletID string) (*OutletTablesResponse, error)
	UpdateOutletMenuSettings(ctx context.Context, businessID, outletID string, req *UpdateOutletMenuSettingsRequest) (*Outlet, error)
	CreateOutletTable(ctx context.Context, businessID, outletID string, req *CreateOutletTableRequest) ([]*OutletTable, error)
	UpdateOutletTable(ctx context.Context, businessID, outletID, tableID string, req *UpdateOutletTableRequest) (*OutletTable, error)
	DeleteOutletTable(ctx context.Context, businessID, outletID, tableID string) error

	// Public Customer Menu
	ResolveMenu(ctx context.Context, subdomain, serialOutlet, tableCode, sig string) (*PublicMenuResolveResponse, error)
	CheckoutPublicOrder(ctx context.Context, req *CreatePublicMenuOrderRequest) (*MenuOrder, error)
	GetPublicOrderStatus(ctx context.Context, subdomain, orderID string) (*MenuOrder, error)
	HandleVerifiedMenuPaymentWebhook(ctx context.Context, businessID string, payload *PaymentHubWebhookPayload) error

	// POS Cashier
	ListPOSQueue(ctx context.Context, businessID, outletID, shiftID, deviceID string) ([]*MenuOrder, error)
	AcknowledgePOSOrder(ctx context.Context, businessID, outletID, orderID string, req *AcknowledgeMenuOrderRequest) (*MenuOrder, error)
}
