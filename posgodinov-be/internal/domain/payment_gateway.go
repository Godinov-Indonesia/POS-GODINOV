package domain

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
)

const (
	// Payment gateway providers
	PaymentProviderXendit   = "XENDIT"
	PaymentProviderMidtrans = "MIDTRANS"

	// Payment gateway environments
	PaymentEnvSandbox    = "SANDBOX"
	PaymentEnvProduction = "PRODUCTION"

	// Payment gateway scopes
	PaymentScopeSaaSBilling     = "SAAS_BILLING"
	PaymentScopeMerchantPayment = "MERCHANT_PAYMENT"

	// Payment gateway owner types
	PaymentOwnerPlatform = "PLATFORM"
	PaymentOwnerBusiness = "BUSINESS"

	// Business merchant payment modes
	MerchantPaymentModePlatformManaged = "PLATFORM_MANAGED"
	MerchantPaymentModeDisabled        = "DISABLED"

	// Webhook route entity types
	WebhookEntitySubscriptionInvoice = "SUBSCRIPTION_INVOICE"
	WebhookEntityMenuOrder           = "MENU_ORDER"
	WebhookEntityPosQRIS             = "POS_QRIS"

	// Connection test statuses
	PaymentTestStatusOK     = "OK"
	PaymentTestStatusFailed = "FAILED"

	// POS payment intent statuses
	PosPaymentStatusPending   = "PENDING"
	PosPaymentStatusPaid      = "PAID"
	PosPaymentStatusExpired   = "EXPIRED"
	PosPaymentStatusCancelled = "CANCELLED"

	// Xendit xenPlatform Managed Sub-account constants
	XenditAccountTypeManaged        = "MANAGED"
	XenditDashboardURL              = "https://dashboard.xendit.co"
	XenditStatusInvited             = "INVITED"
	XenditStatusRegistered          = "REGISTERED"
	XenditStatusAwaitingDocs        = "AWAITING_DOCS"
	XenditStatusPendingVerification = "PENDING_VERIFICATION"
	XenditStatusLive                = "LIVE"
	XenditStatusSuspended           = "SUSPENDED"
)

var (
	ErrPaymentGatewayNotConfigured = errors.New("payment gateway aktif belum dikonfigurasi")
	ErrPaymentGatewayNotFound      = errors.New("konfigurasi payment gateway tidak ditemukan")
	ErrPaymentGatewayInvalidInput  = errors.New("input konfigurasi payment gateway tidak valid")
	ErrPaymentGatewayTestRequired  = errors.New("pengujian koneksi payment gateway wajib berhasil sebelum diaktifkan")
	ErrPaymentGatewayActiveDelete  = errors.New("konfigurasi payment gateway yang sedang aktif tidak dapat dihapus")
	ErrMerchantSubAccountMissing   = errors.New("sub-akun Xendit merchant belum dikonfigurasi")
	ErrMerchantPaymentDisabled     = errors.New("pembayaran QRIS dinamis dinonaktifkan untuk bisnis ini")
)

type PaymentGatewayConfig struct {
	ID                   string         `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid();column:id"`
	OwnerType            string         `json:"owner_type" gorm:"column:owner_type;default:PLATFORM"`
	BusinessID           *string        `json:"business_id,omitempty" gorm:"column:business_id"`
	Name                 string         `json:"name" gorm:"column:name"`
	Provider             string         `json:"provider" gorm:"column:provider"`
	Environment          string         `json:"environment" gorm:"column:environment"`
	Scope                string         `json:"scope" gorm:"column:scope"`
	CredentialsEncrypted string         `json:"-" gorm:"column:credentials_encrypted"`
	CredentialsHint      JSONB          `json:"credentials_hint" gorm:"column:credentials_hint;type:jsonb;default:'{}'"`
	IsActive             bool           `json:"is_active" gorm:"column:is_active;default:false"`
	LastTestedAt         *time.Time     `json:"last_tested_at,omitempty" gorm:"column:last_tested_at"`
	LastTestStatus       *string        `json:"last_test_status,omitempty" gorm:"column:last_test_status"`
	LastTestError        *string        `json:"last_test_error,omitempty" gorm:"column:last_test_error"`
	CreatedBy            *string        `json:"created_by,omitempty" gorm:"column:created_by"`
	UpdatedBy            *string        `json:"updated_by,omitempty" gorm:"column:updated_by"`
	CreatedAt            time.Time      `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt            time.Time      `json:"updated_at,omitzero" gorm:"column:updated_at"`
	DeletedAt            gorm.DeletedAt `json:"-" gorm:"column:deleted_at;index"`
}

func (PaymentGatewayConfig) TableName() string {
	return "payment_gateway_configs"
}

type PaymentGatewayCredentials struct {
	SecretKey    string `json:"secret_key,omitempty"`
	WebhookToken string `json:"webhook_token,omitempty"`
	PublicKey    string `json:"public_key,omitempty"`
	ServerKey    string `json:"server_key,omitempty"`
	ClientKey    string `json:"client_key,omitempty"`
	MerchantID   string `json:"merchant_id,omitempty"`
}

type PaymentGatewayConfigDTO struct {
	ID              string     `json:"id"`
	Name            string     `json:"name"`
	Provider        string     `json:"provider"`
	Environment     string     `json:"environment"`
	Scope           string     `json:"scope"`
	CredentialsHint JSONB      `json:"credentials_hint"`
	WebhookURL      string     `json:"webhook_url"`
	IsActive        bool       `json:"is_active"`
	LastTestedAt    *time.Time `json:"last_tested_at,omitempty"`
	LastTestStatus  *string    `json:"last_test_status,omitempty"`
	LastTestError   *string    `json:"last_test_error,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type CreatePaymentGatewayRequest struct {
	Name        string                    `json:"name"`
	Provider    string                    `json:"provider"`
	Environment string                    `json:"environment"`
	Scope       string                    `json:"scope"`
	Credentials PaymentGatewayCredentials `json:"credentials"`
}

type UpdatePaymentGatewayRequest struct {
	Name        *string                    `json:"name,omitempty"`
	Environment *string                    `json:"environment,omitempty"`
	Credentials *PaymentGatewayCredentials `json:"credentials,omitempty"`
}

type UpdateBusinessPaymentConfigRequest struct {
	MerchantPaymentMode string  `json:"merchant_payment_mode"`
	XenditSubAccountID  *string `json:"xendit_sub_account_id"`
}

type BusinessPaymentConfig struct {
	BusinessID          string     `json:"business_id"`
	BusinessName        string     `json:"business_name,omitempty"`
	BusinessEmail       string     `json:"business_email,omitempty"`
	MerchantPaymentMode string     `json:"merchant_payment_mode"`
	XenditSubAccountID  *string    `json:"xendit_sub_account_id"`
	XenditAccountType   string     `json:"xendit_account_type,omitempty"`
	XenditAccountStatus *string    `json:"xendit_account_status,omitempty"`
	XenditAccountEmail  *string    `json:"xendit_account_email,omitempty"`
	XenditInvitedAt     *time.Time `json:"xendit_invited_at,omitempty"`
	XenditSyncedAt      *time.Time `json:"xendit_synced_at,omitempty"`
}

type BusinessPaymentStatusDTO struct {
	BusinessID              string     `json:"business_id"`
	MerchantPaymentMode     string     `json:"merchant_payment_mode"`
	XenditSubAccountID      *string    `json:"xendit_sub_account_id"`
	XenditAccountType       string     `json:"xendit_account_type,omitempty"`
	XenditAccountStatus     *string    `json:"xendit_account_status,omitempty"`
	XenditAccountEmail      *string    `json:"xendit_account_email,omitempty"`
	XenditInvitedAt         *time.Time `json:"xendit_invited_at,omitempty"`
	XenditSyncedAt          *time.Time `json:"xendit_synced_at,omitempty"`
	XenditDashboardURL      string     `json:"xendit_dashboard_url,omitempty"`
	CanSelfOnboard          bool       `json:"can_self_onboard"`
	ActiveMerchantProvider  string     `json:"active_merchant_provider,omitempty"`
	ActiveMerchantEnv       string     `json:"active_merchant_environment,omitempty"`
	DynamicQRISEnabled      bool       `json:"dynamic_qris_enabled"`
	MissingSubAccountReason string     `json:"missing_sub_account_reason,omitempty"`
}

type OnboardXenditManagedRequest struct {
	Email        string `json:"email"`
	BusinessName string `json:"business_name"`
}

type XenditSubAccountInfo struct {
	ID           string `json:"id"`
	Type         string `json:"type"`
	Email        string `json:"email"`
	BusinessName string `json:"business_name"`
	Status       string `json:"status"`
}

type PaymentWebhookRoute struct {
	ID                  string    `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid();column:id"`
	GatewayReference    string    `json:"gateway_reference" gorm:"column:gateway_reference;uniqueIndex"`
	ExternalID          string    `json:"external_id" gorm:"column:external_id"`
	GatewayConfigID     string    `json:"gateway_config_id" gorm:"column:gateway_config_id"`
	Scope               string    `json:"scope" gorm:"column:scope"`
	EntityType          string    `json:"entity_type" gorm:"column:entity_type"`
	EntityID            string    `json:"entity_id" gorm:"column:entity_id"`
	BusinessID          *string   `json:"business_id,omitempty" gorm:"column:business_id"`
	OutletID            *string   `json:"outlet_id,omitempty" gorm:"column:outlet_id"`
	ExpectedAmountMinor int64     `json:"expected_amount_minor" gorm:"column:expected_amount_minor"`
	Status              string    `json:"status" gorm:"column:status;default:PENDING"`
	CreatedAt           time.Time `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt           time.Time `json:"updated_at,omitzero" gorm:"column:updated_at"`
}

func (PaymentWebhookRoute) TableName() string {
	return "payment_webhook_routes"
}

type PosPaymentIntent struct {
	ID               string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid();column:id"`
	OutletID         string     `json:"outlet_id" gorm:"column:outlet_id"`
	ShiftID          *string    `json:"shift_id,omitempty" gorm:"column:shift_id"`
	TransactionID    *string    `json:"transaction_id,omitempty" gorm:"column:transaction_id"`
	GatewayConfigID  string     `json:"gateway_config_id" gorm:"column:gateway_config_id"`
	Provider         string     `json:"provider" gorm:"column:provider"`
	GatewayReference string     `json:"gateway_reference" gorm:"column:gateway_reference;uniqueIndex"`
	AmountMinor      int64      `json:"amount_minor" gorm:"column:amount_minor"`
	QRPayload        string     `json:"qr_payload" gorm:"column:qr_payload"`
	QRImageURL       string     `json:"qr_image_url" gorm:"column:qr_image_url"`
	Status           string     `json:"status" gorm:"column:status;default:PENDING"`
	ExpiresAt        time.Time  `json:"expires_at" gorm:"column:expires_at"`
	PaidAt           *time.Time `json:"paid_at,omitempty" gorm:"column:paid_at"`
	CreatedAt        time.Time  `json:"created_at,omitzero" gorm:"column:created_at"`
	UpdatedAt        time.Time  `json:"updated_at,omitzero" gorm:"column:updated_at"`
}

func (PosPaymentIntent) TableName() string {
	return "pos_payment_intents"
}

type CreatePosQRISRequest struct {
	AmountMinor   int64   `json:"amount_minor"`
	ShiftID       *string `json:"shift_id,omitempty"`
	TransactionID *string `json:"transaction_id,omitempty"`
	ExpiryMinutes int     `json:"expiry_minutes,omitempty"`
}

type PosQRISIntentDTO struct {
	ID               string     `json:"id"`
	OutletID         string     `json:"outlet_id"`
	ShiftID          *string    `json:"shift_id,omitempty"`
	TransactionID    *string    `json:"transaction_id,omitempty"`
	Provider         string     `json:"provider"`
	GatewayReference string     `json:"gateway_reference"`
	AmountMinor      int64      `json:"amount_minor"`
	QRPayload        string     `json:"qr_payload"`
	QRImageURL       string     `json:"qr_image_url,omitempty"`
	Status           string     `json:"status"`
	ExpiresAt        time.Time  `json:"expires_at"`
	PaidAt           *time.Time `json:"paid_at,omitempty"`
}

// PaymentGatewayRepository manages dynamic payment gateway configs, webhook routes, and business payment modes on Landlord DB.
type PaymentGatewayRepository interface {
	ListPlatformConfigs(ctx context.Context, scope string) ([]*PaymentGatewayConfig, error)
	GetConfigByID(ctx context.Context, id string, includeDeleted bool) (*PaymentGatewayConfig, error)
	GetActivePlatformConfig(ctx context.Context, scope string) (*PaymentGatewayConfig, error)
	CreateConfig(ctx context.Context, cfg *PaymentGatewayConfig) error
	UpdateConfig(ctx context.Context, cfg *PaymentGatewayConfig) error
	UpdateTestResult(ctx context.Context, id, status string, errMsg *string, testedAt time.Time) error
	ActivateConfig(ctx context.Context, id string) error
	DeactivateConfig(ctx context.Context, id string) error
	SoftDeleteConfig(ctx context.Context, id string) error

	UpsertWebhookRoute(ctx context.Context, route *PaymentWebhookRoute) error
	GetWebhookRouteByRef(ctx context.Context, ref string) (*PaymentWebhookRoute, error)
	UpdateWebhookRouteStatus(ctx context.Context, gatewayRef, status string) error

	UpdateBusinessPaymentConfig(ctx context.Context, businessID, mode string, subAccountID *string) error
	GetBusinessPaymentConfig(ctx context.Context, businessID string) (*BusinessPaymentConfig, error)
	SaveBusinessXenditManagedAccount(ctx context.Context, businessID, accountID, accountType, status, email string, invitedAt, syncedAt time.Time) error
	UpdateBusinessXenditStatusBySubAccountID(ctx context.Context, subAccountID, status string, syncedAt time.Time) error
}

// PosPaymentIntentRepository manages outlet-scoped POS dynamic QRIS intents on Tenant DB.
type PosPaymentIntentRepository interface {
	CreateIntent(ctx context.Context, intent *PosPaymentIntent) error
	GetIntentByID(ctx context.Context, outletID, id string) (*PosPaymentIntent, error)
	GetIntentByGatewayRef(ctx context.Context, gatewayRef string) (*PosPaymentIntent, error)
	GetActiveIntentByTransactionID(ctx context.Context, outletID, transactionID string) (*PosPaymentIntent, error)
	UpdateIntentStatus(ctx context.Context, id, status string, paidAt *time.Time) error
	UpdateIntentStatusFrom(ctx context.Context, id, expectedStatus, newStatus string, paidAt *time.Time) (int64, error)
}
