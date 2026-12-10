package repository

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type supplierRepository struct {
	db *gorm.DB
}

func NewSupplierRepository(supplierDB *gorm.DB) domain.SupplierRepository {
	return &supplierRepository{db: supplierDB}
}

func (r *supplierRepository) Create(ctx context.Context, supplier *domain.Supplier) error {
	db := database.GetSupplierDB(ctx, r.db)
	if err := db.WithContext(ctx).Create(supplier).Error; err != nil {
		if strings.Contains(err.Error(), "duplicate key") || strings.Contains(err.Error(), "23505") {
			return domain.ErrSupplierEmailExists
		}
		return err
	}
	return nil
}

func (r *supplierRepository) FindByEmail(ctx context.Context, email string) (*domain.Supplier, error) {
	db := database.GetSupplierDB(ctx, r.db)
	var supplier domain.Supplier
	if err := db.WithContext(ctx).Where("LOWER(email) = ?", strings.ToLower(strings.TrimSpace(email))).First(&supplier).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrSupplierNotFound
		}
		return nil, err
	}
	return &supplier, nil
}

func (r *supplierRepository) FindByID(ctx context.Context, id string) (*domain.Supplier, error) {
	db := database.GetSupplierDB(ctx, r.db)
	var supplier domain.Supplier
	if err := db.WithContext(ctx).Where("id = ?", id).First(&supplier).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrSupplierNotFound
		}
		return nil, err
	}
	return &supplier, nil
}

func (r *supplierRepository) UpdateProfile(ctx context.Context, supplier *domain.Supplier) error {
	db := database.GetSupplierDB(ctx, r.db)
	supplier.UpdatedAt = time.Now()
	return db.WithContext(ctx).Model(&domain.Supplier{}).
		Where("id = ?", supplier.ID).
		Updates(map[string]any{
			"company_name":           supplier.CompanyName,
			"pic_name":               supplier.PICName,
			"phone":                  supplier.Phone,
			"address":                supplier.Address,
			"city":                   supplier.City,
			"logo_url":               supplier.LogoURL,
			"description":            supplier.Description,
			"static_va_bank":         supplier.StaticVABank,
			"static_va_number":       supplier.StaticVANumber,
			"static_va_account_name": supplier.StaticVAAccountName,
			"payment_instructions":   supplier.PaymentInstructions,
			"updated_at":             supplier.UpdatedAt,
		}).Error
}

func (r *supplierRepository) ListForLandlord(ctx context.Context, filter domain.LandlordSupplierFilter) ([]*domain.Supplier, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	query := db.WithContext(ctx).Model(&domain.Supplier{})

	if filter.Status != "" && filter.Status != "ALL" {
		query = query.Where("verification_status = ?", filter.Status)
	}
	if s := strings.TrimSpace(filter.Search); s != "" {
		like := "%" + strings.ToLower(s) + "%"
		query = query.Where("LOWER(company_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(pic_name) LIKE ? OR LOWER(city) LIKE ?", like, like, like, like)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	page := filter.Page
	if page < 1 {
		page = 1
	}
	limit := filter.Limit
	if limit <= 0 || limit > 100 {
		limit = 20
	}

	var items []*domain.Supplier
	if err := query.Order("created_at DESC").Offset((page - 1) * limit).Limit(limit).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *supplierRepository) UpdateVerificationStatus(ctx context.Context, id, status, reason, reviewedBy string) (*domain.Supplier, error) {
	db := database.GetSupplierDB(ctx, r.db)
	now := time.Now()
	updates := map[string]any{
		"verification_status": status,
		"rejection_reason":    reason,
		"updated_at":          now,
	}
	if status == domain.SupplierStatusVerified {
		updates["verified_by"] = reviewedBy
		updates["verified_at"] = now
		updates["rejection_reason"] = ""
	}

	res := db.WithContext(ctx).Model(&domain.Supplier{}).Where("id = ?", id).Updates(updates)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, domain.ErrSupplierNotFound
	}
	return r.FindByID(ctx, id)
}

func (r *supplierRepository) AdjustCreditsAtomic(
	ctx context.Context,
	supplierID string,
	delta int64,
	txType, refType string,
	refID *string,
	note string,
	createdBy *string,
) (*domain.SupplierCreditTransaction, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)

	var newBalance int64
	row := db.WithContext(ctx).Raw(`
		UPDATE suppliers
		SET ad_credit_balance = ad_credit_balance + ?, updated_at = NOW()
		WHERE id = ? AND ad_credit_balance + ? >= 0
		RETURNING ad_credit_balance
	`, delta, supplierID, delta).Row()

	if err := row.Scan(&newBalance); err != nil {
		// Bedakan supplier tidak ada vs saldo tidak cukup
		if _, findErr := r.FindByID(ctx, supplierID); errors.Is(findErr, domain.ErrSupplierNotFound) {
			return nil, 0, domain.ErrSupplierNotFound
		}
		return nil, 0, domain.ErrInsufficientSupplierCredits
	}

	ledger := &domain.SupplierCreditTransaction{
		SupplierID:    supplierID,
		TxType:        txType,
		Amount:        delta,
		BalanceAfter:  newBalance,
		ReferenceType: refType,
		ReferenceID:   refID,
		Note:          note,
		CreatedBy:     createdBy,
	}
	if err := db.WithContext(ctx).Create(ledger).Error; err != nil {
		return nil, 0, err
	}
	return ledger, newBalance, nil
}

func (r *supplierRepository) ListCreditTransactions(ctx context.Context, supplierID string, limit int) ([]*domain.SupplierCreditTransaction, error) {
	db := database.GetSupplierDB(ctx, r.db)
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	var txs []*domain.SupplierCreditTransaction
	if err := db.WithContext(ctx).
		Where("supplier_id = ?", supplierID).
		Order("created_at DESC").
		Limit(limit).
		Find(&txs).Error; err != nil {
		return nil, err
	}
	return txs, nil
}
