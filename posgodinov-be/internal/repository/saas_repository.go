package repository

import (
	"context"
	"errors"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
	"posgodinov-backend/pkg/utils"
)

type postgresSaaSRepository struct {
	db *gorm.DB
}

func NewSaaSRepository(db *gorm.DB) domain.SaaSRepository {
	return &postgresSaaSRepository{db: db}
}

func (r *postgresSaaSRepository) ListFeatures(ctx context.Context) ([]domain.SaaSFeature, error) {
	db := database.GetDB(ctx, r.db)
	var features []domain.SaaSFeature
	err := db.WithContext(ctx).Where("is_active = ?", true).Order("sort_order ASC").Find(&features).Error
	return features, err
}

func (r *postgresSaaSRepository) ListPlans(ctx context.Context, publicOnly bool) ([]domain.Plan, error) {
	db := database.GetDB(ctx, r.db)
	query := db.WithContext(ctx).Preload("Features.Feature").Where("is_active = ?", true)
	if publicOnly {
		query = query.Where("is_public = ?", true)
	}
	var plans []domain.Plan
	err := query.Order("sort_order ASC").Find(&plans).Error
	return plans, err
}

func (r *postgresSaaSRepository) GetPlanByID(ctx context.Context, id string) (*domain.Plan, error) {
	db := database.GetDB(ctx, r.db)
	var plan domain.Plan
	if err := db.WithContext(ctx).Preload("Features.Feature").Where("id = ?", id).First(&plan).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("paket tidak ditemukan")
		}
		return nil, err
	}
	return &plan, nil
}

func (r *postgresSaaSRepository) GetPlanByCode(ctx context.Context, code string) (*domain.Plan, error) {
	db := database.GetDB(ctx, r.db)
	var plan domain.Plan
	if err := db.WithContext(ctx).Preload("Features.Feature").Where("code = ?", code).First(&plan).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("paket tidak ditemukan")
		}
		return nil, err
	}
	return &plan, nil
}

func (r *postgresSaaSRepository) UpdatePlan(ctx context.Context, plan *domain.Plan) error {
	db := database.GetDB(ctx, r.db)
	plan.UpdatedAt = time.Now()
	return db.WithContext(ctx).Model(&domain.Plan{}).
		Where("id = ?", plan.ID).
		Updates(map[string]interface{}{
			"name":          plan.Name,
			"description":   plan.Description,
			"price_minor":   plan.PriceMinor,
			"billing_cycle": plan.BillingCycle,
			"is_public":     plan.IsPublic,
			"is_active":     plan.IsActive,
			"sort_order":    plan.SortOrder,
			"updated_at":    plan.UpdatedAt,
		}).Error
}

func (r *postgresSaaSRepository) UpdatePlanFeature(ctx context.Context, pf *domain.PlanFeature) error {
	db := database.GetDB(ctx, r.db)
	pf.UpdatedAt = time.Now()
	return db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "plan_id"}, {Name: "feature_key"}},
		DoUpdates: clause.AssignmentColumns([]string{"is_enabled", "limit_value", "extra_config", "updated_at"}),
	}).Create(pf).Error
}

func (r *postgresSaaSRepository) GetBusinessIDsByPlanID(ctx context.Context, planID string) ([]string, error) {
	db := database.GetDB(ctx, r.db)
	var ids []string
	err := db.WithContext(ctx).Model(&domain.Subscription{}).
		Where("plan_id = ? AND status IN ('ACTIVE','TRIAL','PAST_DUE')", planID).
		Pluck("business_id", &ids).Error
	return ids, err
}

func (r *postgresSaaSRepository) GetSubscriptionByBusinessID(ctx context.Context, businessID string) (*domain.Subscription, error) {
	db := database.GetDB(ctx, r.db)
	var sub domain.Subscription
	if err := db.WithContext(ctx).Preload("Plan.Features.Feature").Where("business_id = ?", businessID).First(&sub).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("langganan bisnis tidak ditemukan")
		}
		return nil, err
	}
	return &sub, nil
}

func (r *postgresSaaSRepository) CreateSubscription(ctx context.Context, sub *domain.Subscription) error {
	if sub.ID == "" {
		sub.ID = utils.NewUUID()
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(sub).Error
}

func (r *postgresSaaSRepository) UpdateSubscription(ctx context.Context, sub *domain.Subscription) error {
	db := database.GetDB(ctx, r.db)
	sub.UpdatedAt = time.Now()
	// Update kolom eksplisit agar preloaded association `sub.Plan` tidak menimpa `plan_id` kembali ke nilai lama di GORM `.Save()`.
	return db.WithContext(ctx).
		Model(&domain.Subscription{}).
		Where("id = ?", sub.ID).
		Updates(map[string]any{
			"plan_id":    sub.PlanID,
			"status":     sub.Status,
			"expires_at": sub.ExpiresAt,
			"auto_renew": sub.AutoRenew,
			"updated_at": sub.UpdatedAt,
		}).Error
}

func (r *postgresSaaSRepository) CreateSubscriptionLog(ctx context.Context, log *domain.SubscriptionLog) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(log).Error
}

func (r *postgresSaaSRepository) ListSubscriptionsExpiredBefore(ctx context.Context, t time.Time, status string) ([]*domain.Subscription, error) {
	db := database.GetDB(ctx, r.db)
	var subs []*domain.Subscription
	err := db.WithContext(ctx).
		Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
		Where("status = ? AND expires_at IS NOT NULL AND expires_at <= ?", status, t).
		Find(&subs).Error
	return subs, err
}

func (r *postgresSaaSRepository) ListActiveOverrides(ctx context.Context, businessID string) ([]domain.TenantFeatureOverride, error) {
	db := database.GetDB(ctx, r.db)
	now := time.Now()
	var overrides []domain.TenantFeatureOverride
	err := db.WithContext(ctx).
		Where("business_id = ? AND (expires_at IS NULL OR expires_at >= ?)", businessID, now).
		Find(&overrides).Error
	return overrides, err
}

func (r *postgresSaaSRepository) CreateOverride(ctx context.Context, override *domain.TenantFeatureOverride) error {
	if override.ID == "" {
		override.ID = utils.NewUUID()
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(override).Error
}

func (r *postgresSaaSRepository) DeleteOverride(ctx context.Context, id string) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Where("id = ?", id).Delete(&domain.TenantFeatureOverride{}).Error
}

func (r *postgresSaaSRepository) CreateWallet(ctx context.Context, wallet *domain.MerchantWallet) error {
	if wallet.ID == "" {
		wallet.ID = utils.NewUUID()
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(wallet).Error
}

func (r *postgresSaaSRepository) GetWalletByBusinessID(ctx context.Context, businessID string) (*domain.MerchantWallet, error) {
	db := database.GetDB(ctx, r.db)
	var wallet domain.MerchantWallet
	if err := db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).Where("business_id = ?", businessID).First(&wallet).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("dompet merchant tidak ditemukan")
		}
		return nil, err
	}
	return &wallet, nil
}

func (r *postgresSaaSRepository) UpdateWallet(ctx context.Context, wallet *domain.MerchantWallet) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Save(wallet).Error
}

func (r *postgresSaaSRepository) CreateInvoice(ctx context.Context, inv *domain.SubscriptionInvoice) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(inv).Error
}

func (r *postgresSaaSRepository) GetInvoiceByReference(ctx context.Context, gatewayRef string) (*domain.SubscriptionInvoice, error) {
	db := database.GetDB(ctx, r.db)
	var inv domain.SubscriptionInvoice
	if err := db.WithContext(ctx).Where("gateway_reference = ? OR invoice_number = ?", gatewayRef, gatewayRef).First(&inv).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("invoice tidak ditemukan")
		}
		return nil, err
	}
	return &inv, nil
}

func (r *postgresSaaSRepository) GetInvoiceByReferenceForUpdate(ctx context.Context, gatewayRef string) (*domain.SubscriptionInvoice, error) {
	db := database.GetDB(ctx, r.db)
	var inv domain.SubscriptionInvoice
	if err := db.WithContext(ctx).
		Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("gateway_reference = ? OR invoice_number = ?", gatewayRef, gatewayRef).
		First(&inv).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("invoice tidak ditemukan")
		}
		return nil, err
	}
	return &inv, nil
}

func (r *postgresSaaSRepository) ListInvoicesByBusinessID(ctx context.Context, businessID string) ([]domain.SubscriptionInvoice, error) {
	db := database.GetDB(ctx, r.db)
	var invoices []domain.SubscriptionInvoice
	err := db.WithContext(ctx).
		Where("business_id = ?", businessID).
		Order("created_at DESC").
		Limit(50).
		Find(&invoices).Error
	return invoices, err
}

func (r *postgresSaaSRepository) GetInvoiceByNumber(ctx context.Context, businessID, invoiceNumber string) (*domain.SubscriptionInvoice, error) {
	db := database.GetDB(ctx, r.db)
	var inv domain.SubscriptionInvoice
	if err := db.WithContext(ctx).
		Where("business_id = ? AND invoice_number = ?", businessID, invoiceNumber).
		First(&inv).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("invoice tidak ditemukan")
		}
		return nil, err
	}
	return &inv, nil
}

func (r *postgresSaaSRepository) UpdateInvoiceStatus(ctx context.Context, id string, status string, paidAt *time.Time) error {
	db := database.GetDB(ctx, r.db)
	updates := map[string]interface{}{
		"status": status,
	}
	if paidAt != nil {
		updates["paid_at"] = paidAt
	}
	return db.WithContext(ctx).Model(&domain.SubscriptionInvoice{}).Where("id = ?", id).Updates(updates).Error
}

func (r *postgresSaaSRepository) ExpirePendingInvoicesBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.SubscriptionInvoice{}).
		Where("status = ? AND expired_at <= ?", "PENDING", cutoff).
		Update("status", "EXPIRED")
	return res.RowsAffected, res.Error
}

func (r *postgresSaaSRepository) ListActiveCampaigns(ctx context.Context, targetTier, placement string) ([]domain.SaaSCampaign, error) {
	db := database.GetDB(ctx, r.db)
	now := time.Now()
	query := db.WithContext(ctx).
		Where("is_active = ? AND starts_at <= ? AND (ends_at IS NULL OR ends_at >= ?)", true, now, now)

	if targetTier != "" {
		query = query.Where("(target_tier = ? OR target_tier = 'ALL')", targetTier)
	}
	if placement != "" {
		query = query.Where("placement = ?", placement)
	}

	var campaigns []domain.SaaSCampaign
	err := query.Order("priority DESC, created_at DESC").Find(&campaigns).Error
	return campaigns, err
}

func (r *postgresSaaSRepository) IncrementCampaignClick(ctx context.Context, id string) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Model(&domain.SaaSCampaign{}).Where("id = ?", id).
		UpdateColumn("click_count", gorm.Expr("click_count + 1")).Error
}

func (r *postgresSaaSRepository) CreateCampaign(ctx context.Context, campaign *domain.SaaSCampaign) error {
	if campaign.ID == "" {
		campaign.ID = utils.NewUUID()
	}
	if campaign.StartsAt.IsZero() {
		campaign.StartsAt = time.Now()
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(campaign).Error
}

func (r *postgresSaaSRepository) GetCampaignByID(ctx context.Context, id string) (*domain.SaaSCampaign, error) {
	db := database.GetDB(ctx, r.db)
	var campaign domain.SaaSCampaign
	err := db.WithContext(ctx).Where("id = ?", id).First(&campaign).Error
	if err != nil {
		return nil, err
	}
	return &campaign, nil
}

func (r *postgresSaaSRepository) UpdateCampaign(ctx context.Context, campaign *domain.SaaSCampaign) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Save(campaign).Error
}

func (r *postgresSaaSRepository) DeleteCampaign(ctx context.Context, id string) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Where("id = ?", id).Delete(&domain.SaaSCampaign{}).Error
}
