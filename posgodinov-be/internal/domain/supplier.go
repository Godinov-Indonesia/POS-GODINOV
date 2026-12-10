package domain

import (
	"context"
	"errors"
	"time"
)

const (
	SupplierStatusPendingVerification = "PENDING_VERIFICATION"
	SupplierStatusVerified            = "VERIFIED"
	SupplierStatusRejected            = "REJECTED"
	SupplierStatusSuspended           = "SUSPENDED"
)

const (
	CreditTxLandlordGrant = "LANDLORD_GRANT"
	CreditTxMockTopup     = "MOCK_TOPUP"
	CreditTxAdImpression  = "AD_IMPRESSION"
	CreditTxAdClick       = "AD_CLICK"
	CreditTxRefund        = "REFUND"
	CreditTxAdjustment    = "ADJUSTMENT"
)

var (
	ErrSupplierNotFound            = errors.New("supplier tidak ditemukan")
	ErrSupplierEmailExists         = errors.New("email supplier sudah terdaftar")
	ErrSupplierInvalidCredentials  = errors.New("email atau password salah")
	ErrSupplierSuspended           = errors.New("akun supplier sedang ditangguhkan")
	ErrInsufficientSupplierCredits = errors.New("saldo ad credits supplier tidak mencukupi")
	ErrInvalidSupplierInput        = errors.New("input supplier tidak valid")
)

type Supplier struct {
	ID                  string     `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	Email               string     `json:"email" gorm:"column:email;uniqueIndex"`
	PasswordHash        string     `json:"-" gorm:"column:password_hash"`
	CompanyName         string     `json:"company_name" gorm:"column:company_name"`
	PICName             string     `json:"pic_name" gorm:"column:pic_name"`
	Phone               string     `json:"phone" gorm:"column:phone"`
	Address             string     `json:"address" gorm:"column:address"`
	City                string     `json:"city" gorm:"column:city"`
	LogoURL             string     `json:"logo_url" gorm:"column:logo_url"`
	Description         string     `json:"description" gorm:"column:description"`
	VerificationStatus  string     `json:"verification_status" gorm:"column:verification_status"`
	RejectionReason     string     `json:"rejection_reason" gorm:"column:rejection_reason"`
	VerifiedBy          *string    `json:"verified_by,omitempty" gorm:"column:verified_by;type:uuid"`
	VerifiedAt          *time.Time `json:"verified_at,omitempty" gorm:"column:verified_at"`
	StaticVABank        string     `json:"static_va_bank" gorm:"column:static_va_bank"`
	StaticVANumber      string     `json:"static_va_number" gorm:"column:static_va_number"`
	StaticVAAccountName string     `json:"static_va_account_name" gorm:"column:static_va_account_name"`
	PaymentInstructions string     `json:"payment_instructions" gorm:"column:payment_instructions"`
	AdCreditBalance     int64      `json:"ad_credit_balance" gorm:"column:ad_credit_balance"`
	CreatedAt           time.Time  `json:"created_at" gorm:"column:created_at"`
	UpdatedAt           time.Time  `json:"updated_at" gorm:"column:updated_at"`
}

func (Supplier) TableName() string {
	return "suppliers"
}

type SupplierCreditTransaction struct {
	ID            string    `json:"id" gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	SupplierID    string    `json:"supplier_id" gorm:"column:supplier_id;type:uuid"`
	TxType        string    `json:"tx_type" gorm:"column:tx_type"`
	Amount        int64     `json:"amount" gorm:"column:amount"`
	BalanceAfter  int64     `json:"balance_after" gorm:"column:balance_after"`
	ReferenceType string    `json:"reference_type" gorm:"column:reference_type"`
	ReferenceID   *string   `json:"reference_id,omitempty" gorm:"column:reference_id;type:uuid"`
	Note          string    `json:"note" gorm:"column:note"`
	CreatedBy     *string   `json:"created_by,omitempty" gorm:"column:created_by;type:uuid"`
	CreatedAt     time.Time `json:"created_at" gorm:"column:created_at"`
}

func (SupplierCreditTransaction) TableName() string {
	return "supplier_credit_transactions"
}

type SupplierRegisterRequest struct {
	Email        string `json:"email"`
	Password     string `json:"password"`
	CompanyName  string `json:"company_name"`
	PICName      string `json:"pic_name"`
	Phone        string `json:"phone"`
	Address      string `json:"address"`
	City         string `json:"city"`
	Description  string `json:"description"`
	StaticVABank string `json:"static_va_bank"`
}

type SupplierLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type SupplierRefreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type SupplierAuthResponse struct {
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
	Supplier     *Supplier `json:"supplier"`
}

type UpdateSupplierProfileRequest struct {
	CompanyName         *string `json:"company_name"`
	PICName             *string `json:"pic_name"`
	Phone               *string `json:"phone"`
	Address             *string `json:"address"`
	City                *string `json:"city"`
	LogoURL             *string `json:"logo_url"`
	Description         *string `json:"description"`
	StaticVABank        *string `json:"static_va_bank"`
	StaticVANumber      *string `json:"static_va_number"`
	StaticVAAccountName *string `json:"static_va_account_name"`
	PaymentInstructions *string `json:"payment_instructions"`
}

type LandlordSupplierFilter struct {
	Status string
	Search string
	Page   int
	Limit  int
}

type LandlordSupplierReasonRequest struct {
	Reason string `json:"reason"`
}

type LandlordGrantCreditsRequest struct {
	Amount int64  `json:"amount"`
	Note   string `json:"note"`
}

type SupplierDetailResponse struct {
	Supplier           *Supplier                    `json:"supplier"`
	CreditTransactions []*SupplierCreditTransaction `json:"credit_transactions"`
}

type SupplierRepository interface {
	Create(ctx context.Context, supplier *Supplier) error
	FindByEmail(ctx context.Context, email string) (*Supplier, error)
	FindByID(ctx context.Context, id string) (*Supplier, error)
	UpdateProfile(ctx context.Context, supplier *Supplier) error
	ListForLandlord(ctx context.Context, filter LandlordSupplierFilter) ([]*Supplier, int64, error)
	UpdateVerificationStatus(ctx context.Context, id, status, reason, reviewedBy string) (*Supplier, error)
	AdjustCreditsAtomic(ctx context.Context, supplierID string, delta int64, txType, refType string, refID *string, note string, createdBy *string) (*SupplierCreditTransaction, int64, error)
	ListCreditTransactions(ctx context.Context, supplierID string, limit int) ([]*SupplierCreditTransaction, error)
}

type SupplierService interface {
	Register(ctx context.Context, req *SupplierRegisterRequest) (*SupplierAuthResponse, error)
	Login(ctx context.Context, req *SupplierLoginRequest) (*SupplierAuthResponse, error)
	RefreshToken(ctx context.Context, req *SupplierRefreshRequest) (*SupplierAuthResponse, error)
	GetProfile(ctx context.Context, supplierID string) (*Supplier, error)
	UpdateProfile(ctx context.Context, supplierID string, req *UpdateSupplierProfileRequest) (*Supplier, error)

	ListForLandlord(ctx context.Context, filter LandlordSupplierFilter) ([]*Supplier, int64, error)
	GetDetailForLandlord(ctx context.Context, supplierID string) (*SupplierDetailResponse, error)
	VerifySupplier(ctx context.Context, supplierID, landlordID string) (*Supplier, error)
	RejectSupplier(ctx context.Context, supplierID, landlordID, reason string) (*Supplier, error)
	SuspendSupplier(ctx context.Context, supplierID, landlordID, reason string) (*Supplier, error)
	GrantCredits(ctx context.Context, supplierID, landlordID string, req *LandlordGrantCreditsRequest) (*SupplierCreditTransaction, int64, error)
}
