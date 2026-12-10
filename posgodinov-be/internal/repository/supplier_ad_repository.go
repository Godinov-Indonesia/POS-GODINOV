package repository

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type supplierAdRepository struct {
	db *gorm.DB
}

func NewSupplierAdRepository(supplierDB *gorm.DB) domain.SupplierAdRepository {
	return &supplierAdRepository{db: supplierDB}
}

func (r *supplierAdRepository) Create(ctx context.Context, ad *domain.SupplierAd) error {
	db := database.GetSupplierDB(ctx, r.db)
	return db.WithContext(ctx).Create(ad).Error
}

func (r *supplierAdRepository) FindByID(ctx context.Context, id string) (*domain.SupplierAd, error) {
	db := database.GetSupplierDB(ctx, r.db)
	var ad domain.SupplierAd
	err := db.WithContext(ctx).
		Table("supplier_ads sa").
		Select(`sa.*, s.company_name AS supplier_company_name, s.ad_credit_balance AS supplier_credit_balance,
		        sp.name AS product_name, sp.price AS product_price, sp.unit_label AS product_unit_label`).
		Joins("JOIN suppliers s ON s.id = sa.supplier_id").
		Joins("JOIN supplier_products sp ON sp.id = sa.supplier_product_id").
		Where("sa.id = ?", id).
		First(&ad).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrSupplierAdNotFound
		}
		return nil, err
	}
	return &ad, nil
}

func (r *supplierAdRepository) ListBySupplier(ctx context.Context, supplierID string, filter domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	base := db.WithContext(ctx).
		Table("supplier_ads sa").
		Joins("JOIN suppliers s ON s.id = sa.supplier_id").
		Joins("JOIN supplier_products sp ON sp.id = sa.supplier_product_id").
		Where("sa.supplier_id = ?", supplierID)

	if filter.Status != "" && filter.Status != "ALL" {
		base = base.Where("sa.approval_status = ?", filter.Status)
	}
	if filter.Placement != "" && filter.Placement != "ALL" {
		base = base.Where("sa.placement = ?", filter.Placement)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var items []*domain.SupplierAd
	err := base.
		Select(`sa.*, s.company_name AS supplier_company_name, s.ad_credit_balance AS supplier_credit_balance,
		        sp.name AS product_name, sp.price AS product_price, sp.unit_label AS product_unit_label`).
		Order("sa.created_at DESC").
		Offset((page - 1) * limit).
		Limit(limit).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *supplierAdRepository) Update(ctx context.Context, ad *domain.SupplierAd) error {
	db := database.GetSupplierDB(ctx, r.db)
	ad.UpdatedAt = time.Now()
	return db.WithContext(ctx).Model(&domain.SupplierAd{}).
		Where("id = ? AND supplier_id = ?", ad.ID, ad.SupplierID).
		Updates(map[string]any{
			"title":                ad.Title,
			"subtitle":             ad.Subtitle,
			"image_url":            ad.ImageURL,
			"cta_label":            ad.CTALabel,
			"placement":            ad.Placement,
			"daily_budget_credits": ad.DailyBudgetCredits,
			"total_budget_credits": ad.TotalBudgetCredits,
			"starts_at":            ad.StartsAt,
			"ends_at":              ad.EndsAt,
			"approval_status":      ad.ApprovalStatus,
			"rejection_reason":     ad.RejectionReason,
			"is_active":            ad.IsActive,
			"updated_at":           ad.UpdatedAt,
		}).Error
}

func (r *supplierAdRepository) SetActive(ctx context.Context, id, supplierID string, isActive bool) (*domain.SupplierAd, error) {
	db := database.GetSupplierDB(ctx, r.db)
	res := db.WithContext(ctx).Model(&domain.SupplierAd{}).
		Where("id = ? AND supplier_id = ?", id, supplierID).
		Updates(map[string]any{"is_active": isActive, "updated_at": time.Now()})
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, domain.ErrSupplierAdNotFound
	}
	return r.FindByID(ctx, id)
}

func (r *supplierAdRepository) ListForLandlord(ctx context.Context, filter domain.SupplierAdFilter) ([]*domain.SupplierAd, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	base := db.WithContext(ctx).
		Table("supplier_ads sa").
		Joins("JOIN suppliers s ON s.id = sa.supplier_id").
		Joins("JOIN supplier_products sp ON sp.id = sa.supplier_product_id")

	if filter.SupplierID != "" {
		base = base.Where("sa.supplier_id = ?", filter.SupplierID)
	}
	if filter.Status != "" && filter.Status != "ALL" {
		base = base.Where("sa.approval_status = ?", filter.Status)
	}
	if filter.Placement != "" && filter.Placement != "ALL" {
		base = base.Where("sa.placement = ?", filter.Placement)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var items []*domain.SupplierAd
	err := base.
		Select(`sa.*, s.company_name AS supplier_company_name, s.ad_credit_balance AS supplier_credit_balance,
		        sp.name AS product_name, sp.price AS product_price, sp.unit_label AS product_unit_label`).
		Order("sa.created_at DESC").
		Offset((page - 1) * limit).
		Limit(limit).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *supplierAdRepository) UpdateApprovalStatus(ctx context.Context, id, status, reason, reviewedBy string) (*domain.SupplierAd, error) {
	db := database.GetSupplierDB(ctx, r.db)
	now := time.Now()
	updates := map[string]any{
		"approval_status":  status,
		"rejection_reason": reason,
		"reviewed_by":      reviewedBy,
		"reviewed_at":      now,
		"updated_at":       now,
	}
	if status == domain.AdStatusApproved {
		updates["rejection_reason"] = ""
	}
	if status == domain.AdStatusTakedown {
		updates["is_active"] = false
	}

	res := db.WithContext(ctx).Model(&domain.SupplierAd{}).Where("id = ?", id).Updates(updates)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, domain.ErrSupplierAdNotFound
	}
	return r.FindByID(ctx, id)
}

func (r *supplierAdRepository) ListActiveServingAds(ctx context.Context, placements []string) ([]*domain.SupplierAd, error) {
	if len(placements) == 0 {
		return []*domain.SupplierAd{}, nil
	}
	db := database.GetSupplierDB(ctx, r.db)
	var items []*domain.SupplierAd
	err := db.WithContext(ctx).
		Table("supplier_ads sa").
		Select(`sa.*, s.company_name AS supplier_company_name, s.ad_credit_balance AS supplier_credit_balance,
		        sp.name AS product_name, sp.price AS product_price, sp.unit_label AS product_unit_label`).
		Joins("JOIN suppliers s ON s.id = sa.supplier_id").
		Joins("JOIN supplier_products sp ON sp.id = sa.supplier_product_id").
		Where("sa.placement IN ?", placements).
		Where("sa.approval_status = ?", domain.AdStatusApproved).
		Where("sa.is_active = TRUE").
		Where("NOW() BETWEEN sa.starts_at AND sa.ends_at").
		Where("s.verification_status = ?", domain.SupplierStatusVerified).
		Where("sp.approval_status = ? AND sp.is_active = TRUE AND sp.deleted_at IS NULL", domain.SupplierProductStatusApproved).
		Where("s.ad_credit_balance >= GREATEST(sa.cost_per_impression, sa.cost_per_click, 1)").
		Where("(sa.total_budget_credits IS NULL OR sa.spent_credits < sa.total_budget_credits)").
		Order("sa.priority DESC, sa.created_at DESC").
		Find(&items).Error
	if err != nil {
		return nil, err
	}
	return items, nil
}

// RecordBillableEventAtomic memotong Ad Credits secara atomik dalam 1 transaksi DB:
// 1. Atomic hourly dedup via UNIQUE(ad_id, business_id, event_type, hour_bucket) ON CONFLICT DO NOTHING.
// 2. Cek daily_budget_credits bila diset.
// 3. Atomic total_budget_credits + counter update pada supplier_ads.
// 4. Atomic balance deduction pada suppliers (WHERE ad_credit_balance >= cost).
// 5. Insert ledger immutable di supplier_credit_transactions.
// Jika salah satu guard gagal, seluruh transaksi di-rollback tanpa error fatal ke Owner.
func (r *supplierAdRepository) RecordBillableEventAtomic(ctx context.Context, adID, businessID, eventType string) (*domain.RecordAdEventResult, error) {
	db := database.GetSupplierDB(ctx, r.db)

	result := &domain.RecordAdEventResult{Billed: false}
	errStop := errors.New("skip_billing")

	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var ad domain.SupplierAd
		if err := tx.Where("id = ?", adID).First(&ad).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return domain.ErrSupplierAdNotFound
			}
			return err
		}

		cost := ad.CostPerImpression
		impInc, clickInc := 1, 0
		txType := domain.CreditTxAdImpression
		if eventType == domain.AdEventClick {
			cost = ad.CostPerClick
			impInc, clickInc = 0, 1
			txType = domain.CreditTxAdClick
		}

		// 1. Atomic hourly deduplication guard
		var insertedID string
		dedupErr := tx.Raw(`
			INSERT INTO supplier_ad_events (ad_id, business_id, event_type, hour_bucket, billed_credits)
			VALUES (?, ?, ?, date_trunc('hour', NOW()), ?)
			ON CONFLICT (ad_id, business_id, event_type, hour_bucket) DO NOTHING
			RETURNING id
		`, ad.ID, businessID, eventType, cost).Row().Scan(&insertedID)
		if errors.Is(dedupErr, sql.ErrNoRows) {
			// Sudah ditagih di jam ini -> skip bersih tanpa memotong saldo
			return errStop
		}
		if dedupErr != nil {
			return dedupErr
		}

		// 2. Daily budget check bila diaktifkan
		if ad.DailyBudgetCredits != nil {
			var spentToday int64
			if err := tx.Raw(`
				SELECT COALESCE(SUM(billed_credits), 0)
				FROM supplier_ad_events
				WHERE ad_id = ? AND created_at >= date_trunc('day', NOW())
			`, ad.ID).Scan(&spentToday).Error; err != nil {
				return err
			}
			if spentToday > *ad.DailyBudgetCredits {
				return errStop
			}
		}

		// 3. Atomic ad budget cap & counter update
		adRes := tx.Exec(`
			UPDATE supplier_ads
			SET spent_credits = spent_credits + ?,
			    impression_count = impression_count + ?,
			    click_count = click_count + ?,
			    updated_at = NOW()
			WHERE id = ?
			  AND approval_status = 'APPROVED'
			  AND is_active = TRUE
			  AND NOW() BETWEEN starts_at AND ends_at
			  AND (total_budget_credits IS NULL OR spent_credits + ? <= total_budget_credits)
		`, cost, impInc, clickInc, ad.ID, cost)
		if adRes.Error != nil {
			return adRes.Error
		}
		if adRes.RowsAffected == 0 {
			return errStop
		}

		// 4. Atomic credit balance deduction pada suppliers (tidak mungkin minus)
		var remaining int64
		if cost > 0 {
			balErr := tx.Raw(`
				UPDATE suppliers
				SET ad_credit_balance = ad_credit_balance - ?, updated_at = NOW()
				WHERE id = ? AND ad_credit_balance >= ?
				RETURNING ad_credit_balance
			`, cost, ad.SupplierID, cost).Row().Scan(&remaining)
			if errors.Is(balErr, sql.ErrNoRows) {
				return errStop
			}
			if balErr != nil {
				return balErr
			}

			// 5. Immutable credit ledger row
			adIDCopy := ad.ID
			ledger := &domain.SupplierCreditTransaction{
				SupplierID:    ad.SupplierID,
				TxType:        txType,
				Amount:        -int64(cost),
				BalanceAfter:  remaining,
				ReferenceType: "SUPPLIER_AD",
				ReferenceID:   &adIDCopy,
				Note:          eventType + " iklan " + ad.Title,
			}
			if err := tx.Create(ledger).Error; err != nil {
				return err
			}
		}

		result.Billed = true
		result.BilledCredits = cost
		result.RemainingCredits = remaining
		return nil
	})

	if errors.Is(err, errStop) {
		return result, nil
	}
	if err != nil {
		return nil, err
	}
	return result, nil
}
