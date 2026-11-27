package repository

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/domain"
	"posgodinov-backend/internal/database"
)

type postgresBusinessRepository struct {
	db *gorm.DB
}

func NewBusinessRepository(db *gorm.DB) domain.BusinessRepository {
	return &postgresBusinessRepository{db: db}
}

func (r *postgresBusinessRepository) Create(ctx context.Context, business *domain.Business) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(business).Error
}

func (r *postgresBusinessRepository) GetByEmail(ctx context.Context, email string) (*domain.Business, error) {
	db := database.GetDB(ctx, r.db)
	var b domain.Business
	if err := db.WithContext(ctx).Where("email = ? AND is_deleted = ?", email, false).First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("business not found")
		}
		return nil, err
	}
	return &b, nil
}

func (r *postgresBusinessRepository) GetBySerialBusiness(ctx context.Context, serial string) (*domain.Business, error) {
	db := database.GetDB(ctx, r.db)
	var b domain.Business
	if err := db.WithContext(ctx).Where("serial_business = ? AND is_deleted = ?", serial, false).First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("business not found")
		}
		return nil, err
	}
	return &b, nil
}

func (r *postgresBusinessRepository) GetByID(ctx context.Context, id string) (*domain.Business, error) {
	db := database.GetDB(ctx, r.db)
	var b domain.Business
	if err := db.WithContext(ctx).Where("id = ? AND is_deleted = ?", id, false).First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("business not found")
		}
		return nil, err
	}
	return &b, nil
}

func (r *postgresBusinessRepository) GetByGoogleID(ctx context.Context, googleID string) (*domain.Business, error) {
	db := database.GetDB(ctx, r.db)
	var b domain.Business
	if err := db.WithContext(ctx).Where("google_id = ? AND is_deleted = ?", googleID, false).First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("business not found")
		}
		return nil, err
	}
	return &b, nil
}

func (r *postgresBusinessRepository) UpsertByGoogle(ctx context.Context, b *domain.Business) error {
	db := database.GetDB(ctx, r.db)
	// ON CONFLICT (email): link google_id ke akun yang sudah ada, atau insert baru.
	return db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "email"}},
		DoUpdates: clause.Assignments(map[string]interface{}{"google_id": b.GoogleID}),
	}).Create(b).Error
}

func (r *postgresBusinessRepository) SaveResetToken(ctx context.Context, rt *domain.PasswordResetToken) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Table("password_reset_tokens").Create(rt).Error
}

func (r *postgresBusinessRepository) GetResetToken(ctx context.Context, token string) (*domain.PasswordResetToken, error) {
	db := database.GetDB(ctx, r.db)
	var rt domain.PasswordResetToken
	if err := db.WithContext(ctx).Table("password_reset_tokens").Where("token = ?", token).First(&rt).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("token tidak ditemukan")
		}
		return nil, err
	}
	return &rt, nil
}

func (r *postgresBusinessRepository) MarkResetTokenUsed(ctx context.Context, id int) error {
	db := database.GetDB(ctx, r.db)
	now := time.Now()
	return db.WithContext(ctx).Table("password_reset_tokens").Where("id = ?", id).Update("used_at", now).Error
}

func (r *postgresBusinessRepository) UpdatePassword(ctx context.Context, businessID, hashedPassword string) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Model(&domain.Business{}).Where("id = ?", businessID).Update("password", hashedPassword).Error
}

func (r *postgresBusinessRepository) MarkTourCompleted(ctx context.Context, businessID string) error {
	db := database.GetDB(ctx, r.db)
	now := time.Now()
	return db.WithContext(ctx).
		Model(&domain.Business{}).
		Where("id = ? AND is_deleted = ? AND tour_completed_at IS NULL", businessID, false).
		Update("tour_completed_at", now).Error
}

func (r *postgresBusinessRepository) GetByMenuSubdomain(ctx context.Context, subdomain string) (*domain.Business, error) {
	db := database.GetDB(ctx, r.db)
	var b domain.Business
	if err := db.WithContext(ctx).Where("LOWER(menu_subdomain) = LOWER(?) AND is_deleted = false", subdomain).First(&b).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("business not found")
		}
		return nil, err
	}
	return &b, nil
}

func (r *postgresBusinessRepository) UpdateMenuSubdomain(ctx context.Context, businessID, subdomain string) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Model(&domain.Business{}).
		Where("id = ? AND is_deleted = false", businessID).
		Update("menu_subdomain", subdomain).Error
}
