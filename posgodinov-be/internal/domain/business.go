package domain

import (
	"context"
	"time"
)

type Business struct {
	ID               string    `json:"id" gorm:"primaryKey;column:id"`
	SerialBusiness   string    `json:"serial_business" gorm:"column:serial_business"`
	Email            string    `json:"email" gorm:"column:email"`
	Password         *string   `json:"-" gorm:"column:password"`
	GoogleID         *string   `json:"-" gorm:"column:google_id"`
	Name             string    `json:"name" gorm:"column:name"`
	OwnerName        string    `json:"owner_name" gorm:"column:owner_name"`
	Status           string    `json:"status,omitempty" gorm:"-"`
	StorageUsedBytes int64      `json:"storage_used_bytes" gorm:"column:storage_used_bytes;default:0"`
	MenuSubdomain       *string    `json:"menu_subdomain" gorm:"column:menu_subdomain"`
	MerchantPaymentMode string     `json:"merchant_payment_mode" gorm:"column:merchant_payment_mode;default:PLATFORM_MANAGED"`
	XenditSubAccountID  *string    `json:"xendit_sub_account_id" gorm:"column:xendit_sub_account_id"`
	XenditAccountType   string     `json:"xendit_account_type,omitempty" gorm:"column:xendit_account_type;default:MANAGED"`
	XenditAccountStatus *string    `json:"xendit_account_status,omitempty" gorm:"column:xendit_account_status"`
	XenditAccountEmail  *string    `json:"xendit_account_email,omitempty" gorm:"column:xendit_account_email"`
	XenditInvitedAt     *time.Time `json:"xendit_invited_at,omitempty" gorm:"column:xendit_invited_at"`
	XenditSyncedAt      *time.Time `json:"xendit_synced_at,omitempty" gorm:"column:xendit_synced_at"`
	TourCompletedAt     *time.Time `json:"tour_completed_at" gorm:"column:tour_completed_at"`
	IsDeleted        bool       `json:"-" gorm:"column:is_deleted;default:false"`
	CreatedAt        time.Time  `json:"created_at,omitzero" gorm:"column:created_at"`
}



type RegisterBusinessRequest struct {
	Name                 string `json:"name"`
	OwnerName            string `json:"owner_name"`
	Email                string `json:"email"`
	Password             string `json:"password"`
	ConfirmationPassword string `json:"confirmation_password"`
}

type RegisterBusinessResponse struct {
	Business     *Business `json:"business"`
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
}

type LoginBusinessRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginBusinessResponse struct {
	Business     *Business `json:"business"`
	AccessToken  string    `json:"access_token"`
	RefreshToken string    `json:"refresh_token"`
}

type RefreshTokenRequest struct {
	RefreshToken string `json:"refresh_token"`
}

type RefreshTokenResponse struct {
	AccessToken string `json:"access_token"`
}

type BusinessRepository interface {
	Create(ctx context.Context, business *Business) error
	GetByEmail(ctx context.Context, email string) (*Business, error)
	GetByGoogleID(ctx context.Context, googleID string) (*Business, error)
	UpsertByGoogle(ctx context.Context, business *Business) error
	GetBySerialBusiness(ctx context.Context, serial string) (*Business, error)
	GetByID(ctx context.Context, id string) (*Business, error)
	SaveResetToken(ctx context.Context, rt *PasswordResetToken) error
	GetResetToken(ctx context.Context, token string) (*PasswordResetToken, error)
	MarkResetTokenUsed(ctx context.Context, id int) error
	UpdatePassword(ctx context.Context, businessID, hashedPassword string) error
	MarkTourCompleted(ctx context.Context, businessID string) error
	GetByMenuSubdomain(ctx context.Context, subdomain string) (*Business, error)
	UpdateMenuSubdomain(ctx context.Context, businessID, subdomain string) error
}

type UpdateMenuSubdomainRequest struct {
	Subdomain string `json:"subdomain"`
}

type OnboardingStepsStatus struct {
	Outlet      bool `json:"outlet"`
	Staff       bool `json:"staff"`
	Category    bool `json:"category"`
	RawMaterial bool `json:"raw_material"`
	Product     bool `json:"product"`
}

type BusinessOnboardingStatus struct {
	Completed         bool                  `json:"completed"`
	Steps             OnboardingStepsStatus `json:"steps"`
	DefaultCategoryID *string               `json:"default_category_id,omitempty"`
}

type BusinessBootstrapDTO struct {
	Business   *Business                `json:"business"`
	Outlets    []*Outlet                `json:"outlets"`
	Onboarding BusinessOnboardingStatus `json:"onboarding"`
}

type BusinessService interface {
	Register(ctx context.Context, req *RegisterBusinessRequest) (*RegisterBusinessResponse, error)
	Login(ctx context.Context, req *LoginBusinessRequest) (*LoginBusinessResponse, error)
	RefreshToken(ctx context.Context, req *RefreshTokenRequest) (*RefreshTokenResponse, error)
	GoogleOAuthURL(ctx context.Context, state string) string
	GoogleOAuthURLWithRedirect(ctx context.Context, state, redirectURI string) string
	GoogleOAuthCallback(ctx context.Context, code, state string) (*LoginBusinessResponse, error)
	GoogleOAuthExchange(ctx context.Context, code, redirectURI string) (*LoginBusinessResponse, error)
	ForgotPassword(ctx context.Context, req *ForgotPasswordRequest) error
	ResetPassword(ctx context.Context, req *ResetPasswordRequest) error
	GetMe(ctx context.Context, businessID string) (*Business, error)
	GetBootstrap(ctx context.Context, businessID string) (*BusinessBootstrapDTO, error)
	CompleteTour(ctx context.Context, businessID string) (*Business, error)
	UpdateMenuSubdomain(ctx context.Context, businessID, subdomain string) (*Business, error)
}

// PasswordResetToken is a single-use token for password reset.
type PasswordResetToken struct {
	ID         int        `gorm:"primaryKey;column:id"`
	BusinessID string     `gorm:"column:business_id"`
	Token      string     `gorm:"column:token"`
	ExpiresAt  time.Time  `gorm:"column:expires_at"`
	UsedAt     *time.Time `gorm:"column:used_at"`
	CreatedAt  time.Time  `gorm:"column:created_at"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email"`
}

type GoogleOAuthExchangeRequest struct {
	Code        string `json:"code"`
	RedirectURI string `json:"redirect_uri"`
}

type ResetPasswordRequest struct {
	Token                string `json:"token"`
	NewPassword          string `json:"new_password"`
	ConfirmationPassword string `json:"confirmation_password"`
}
