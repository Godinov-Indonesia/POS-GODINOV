package domain

import (
	"context"
	"encoding/json"
	"time"
)

type Outlet struct {
	ID           string    `json:"id" gorm:"primaryKey;column:id"`
	BusinessID   string    `json:"business_id" gorm:"column:business_id"`
	SerialOutlet string    `json:"serial_outlet" gorm:"column:serial_outlet"`
	SerialTenant            string    `json:"serial_tenant" gorm:"-"`
	Name                    string    `json:"name" gorm:"column:name"`
	Address                 string    `json:"address" gorm:"column:address"`
	CoverImageURL           *string   `json:"cover_image_url,omitempty" gorm:"column:cover_image_url"`
	MenuPayAtCounterEnabled bool      `json:"menu_pay_at_counter_enabled" gorm:"column:menu_pay_at_counter_enabled;default:true"`
	ReceiptPrefix           string    `json:"receipt_prefix" gorm:"column:receipt_prefix;default:'GNV'"`
	ReceiptTemplate         JSONB     `json:"receipt_template,omitempty" gorm:"column:receipt_template;type:jsonb;default:'{}'"`
	IsDeleted               bool      `json:"-" gorm:"column:is_deleted;default:false"`
	CreatedAt    time.Time `json:"created_at,omitzero" gorm:"column:created_at"`
}

func (o *Outlet) MarshalJSON() ([]byte, error) {
	type Alias Outlet
	serial := o.SerialOutlet
	if serial == "" {
		serial = o.SerialTenant
	}
	return json.Marshal(&struct {
		*Alias
		SerialOutlet string `json:"serial_outlet"`
		SerialTenant string `json:"serial_tenant"`
	}{
		Alias:        (*Alias)(o),
		SerialOutlet: serial,
		SerialTenant: serial,
	})
}

type CreateOutletRequest struct {
	Name    string `json:"name"`
	Address string `json:"address"`
}

type OutletRepository interface {
	Create(ctx context.Context, outlet *Outlet) error
	CountByBusinessID(ctx context.Context, businessID string) (int64, error)
	GetAllByBusinessID(ctx context.Context, businessID string) ([]*Outlet, error)
	GetBySerialOutlet(ctx context.Context, businessID, serial string) (*Outlet, error)
	GetByID(ctx context.Context, id string) (*Outlet, error)
	UpdateMenuSettings(ctx context.Context, outletID string, allowPayAtCounter *bool, coverImageURL *string, updateCoverImage bool) error
	UpdateReceiptSettings(ctx context.Context, outletID, prefix string, template JSONB) error
	UpdateAllReceiptSettingsByBusiness(ctx context.Context, businessID, prefix string, template JSONB) error
}

type OutletService interface {
	Register(ctx context.Context, businessID string, req *CreateOutletRequest) (*Outlet, error)
	GetAll(ctx context.Context, businessID string) ([]*Outlet, error)
}
