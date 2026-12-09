package repository

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/database"
)

type postgresOutletRepository struct {
	db *gorm.DB
}

func NewOutletRepository(db *gorm.DB) domain.OutletRepository {
	return &postgresOutletRepository{db: db}
}

func (r *postgresOutletRepository) Create(ctx context.Context, outlet *domain.Outlet) error {
	if outlet.ReceiptPrefix == "" {
		outlet.ReceiptPrefix = domain.DefaultReceiptPrefix
	}
	if len(outlet.ReceiptTemplate) == 0 {
		outlet.ReceiptTemplate = domain.JSONB("{}")
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(outlet).Error
}

func (r *postgresOutletRepository) CountByBusinessID(ctx context.Context, businessID string) (int64, error) {
	db := database.GetDB(ctx, r.db)
	var count int64
	err := db.WithContext(ctx).Model(&domain.Outlet{}).Where("business_id = ?", businessID).Count(&count).Error
	return count, err
}

func (r *postgresOutletRepository) GetAllByBusinessID(ctx context.Context, businessID string) ([]*domain.Outlet, error) {
	db := database.GetDB(ctx, r.db)
	var outlets []*domain.Outlet
	err := db.WithContext(ctx).Where("business_id = ?", businessID).Order("created_at asc").Find(&outlets).Error
	return outlets, err
}

func (r *postgresOutletRepository) GetBySerialOutlet(ctx context.Context, businessID, serial string) (*domain.Outlet, error) {
	db := database.GetDB(ctx, r.db)
	var o domain.Outlet
	if err := db.WithContext(ctx).Where("business_id = ? AND serial_outlet = ? AND is_deleted = false", businessID, serial).First(&o).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("outlet not found")
		}
		return nil, err
	}
	return &o, nil
}

func (r *postgresOutletRepository) GetByID(ctx context.Context, id string) (*domain.Outlet, error) {
	db := database.GetDB(ctx, r.db)
	var o domain.Outlet
	if err := db.WithContext(ctx).Where("id = ?", id).First(&o).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("outlet not found")
		}
		return nil, err
	}
	return &o, nil
}

func (r *postgresOutletRepository) UpdateMenuSettings(ctx context.Context, outletID string, allowPayAtCounter *bool, coverImageURL *string, updateCoverImage bool) error {
	updates := map[string]any{}
	if allowPayAtCounter != nil {
		updates["menu_pay_at_counter_enabled"] = *allowPayAtCounter
	}
	if updateCoverImage {
		updates["cover_image_url"] = coverImageURL
	}
	if len(updates) == 0 {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Model(&domain.Outlet{}).
		Where("id = ?", outletID).
		Updates(updates).Error
}

func (r *postgresOutletRepository) UpdateReceiptSettings(ctx context.Context, outletID, prefix string, template domain.JSONB) error {
	db := database.GetDB(ctx, r.db)
	updates := map[string]any{"receipt_prefix": prefix}
	if len(template) > 0 {
		updates["receipt_template"] = template
	}
	res := db.WithContext(ctx).
		Model(&domain.Outlet{}).
		Where("id = ?", outletID).
		Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("outlet not found")
	}
	return nil
}

func (r *postgresOutletRepository) UpdateAllReceiptSettingsByBusiness(ctx context.Context, businessID, prefix string, template domain.JSONB) error {
	db := database.GetDB(ctx, r.db)
	updates := map[string]any{"receipt_prefix": prefix}
	if len(template) > 0 {
		updates["receipt_template"] = template
	}
	return db.WithContext(ctx).
		Model(&domain.Outlet{}).
		Where("business_id = ? AND is_deleted = false", businessID).
		Updates(updates).Error
}
