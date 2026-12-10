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

type supplierProductRepository struct {
	db *gorm.DB
}

func NewSupplierProductRepository(supplierDB *gorm.DB) domain.SupplierProductRepository {
	return &supplierProductRepository{db: supplierDB}
}

func (r *supplierProductRepository) Create(ctx context.Context, product *domain.SupplierProduct) error {
	db := database.GetSupplierDB(ctx, r.db)
	return db.WithContext(ctx).Create(product).Error
}

func (r *supplierProductRepository) FindByID(ctx context.Context, id string) (*domain.SupplierProduct, error) {
	db := database.GetSupplierDB(ctx, r.db)
	var p domain.SupplierProduct
	err := db.WithContext(ctx).
		Table("supplier_products sp").
		Select("sp.*, s.company_name AS supplier_company_name, s.city AS supplier_city").
		Joins("JOIN suppliers s ON s.id = sp.supplier_id").
		Where("sp.id = ? AND sp.deleted_at IS NULL", id).
		First(&p).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrSupplierProductNotFound
		}
		return nil, err
	}
	return &p, nil
}

func (r *supplierProductRepository) ListBySupplier(ctx context.Context, supplierID string, filter domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	query := db.WithContext(ctx).Model(&domain.SupplierProduct{}).
		Where("supplier_id = ? AND deleted_at IS NULL", supplierID)

	if filter.Status != "" && filter.Status != "ALL" {
		query = query.Where("approval_status = ?", filter.Status)
	}
	if s := strings.TrimSpace(filter.Search); s != "" {
		like := "%" + strings.ToLower(s) + "%"
		query = query.Where("LOWER(name) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(category) LIKE ?", like, like, like)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var items []*domain.SupplierProduct
	if err := query.Order("created_at DESC").Offset((page - 1) * limit).Limit(limit).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *supplierProductRepository) Update(ctx context.Context, p *domain.SupplierProduct) error {
	db := database.GetSupplierDB(ctx, r.db)
	p.UpdatedAt = time.Now()
	return db.WithContext(ctx).Model(&domain.SupplierProduct{}).
		Where("id = ? AND supplier_id = ? AND deleted_at IS NULL", p.ID, p.SupplierID).
		Updates(map[string]any{
			"sku":                 p.SKU,
			"name":                p.Name,
			"category":            p.Category,
			"description":         p.Description,
			"image_url":           p.ImageURL,
			"unit_label":          p.UnitLabel,
			"suggested_base_unit": p.SuggestedBaseUnit,
			"suggested_base_qty":  p.SuggestedBaseQty,
			"price":               p.Price,
			"min_order_qty":       p.MinOrderQty,
			"stock_qty":           p.StockQty,
			"approval_status":     p.ApprovalStatus,
			"rejection_reason":    p.RejectionReason,
			"is_active":           p.IsActive,
			"updated_at":          p.UpdatedAt,
		}).Error
}

func (r *supplierProductRepository) SoftDelete(ctx context.Context, id, supplierID string) error {
	db := database.GetSupplierDB(ctx, r.db)
	now := time.Now()
	res := db.WithContext(ctx).Model(&domain.SupplierProduct{}).
		Where("id = ? AND supplier_id = ? AND deleted_at IS NULL", id, supplierID).
		Updates(map[string]any{
			"deleted_at": now,
			"is_active":  false,
			"updated_at": now,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrSupplierProductNotFound
	}
	return nil
}

func (r *supplierProductRepository) ListForLandlord(ctx context.Context, filter domain.SupplierProductFilter) ([]*domain.SupplierProduct, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	base := db.WithContext(ctx).
		Table("supplier_products sp").
		Joins("JOIN suppliers s ON s.id = sp.supplier_id").
		Where("sp.deleted_at IS NULL")

	if filter.SupplierID != "" {
		base = base.Where("sp.supplier_id = ?", filter.SupplierID)
	}
	if filter.Status != "" && filter.Status != "ALL" {
		base = base.Where("sp.approval_status = ?", filter.Status)
	}
	if s := strings.TrimSpace(filter.Search); s != "" {
		like := "%" + strings.ToLower(s) + "%"
		base = base.Where("LOWER(sp.name) LIKE ? OR LOWER(sp.sku) LIKE ? OR LOWER(sp.category) LIKE ? OR LOWER(s.company_name) LIKE ?", like, like, like, like)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var items []*domain.SupplierProduct
	err := base.
		Select("sp.*, s.company_name AS supplier_company_name, s.city AS supplier_city").
		Order("sp.created_at DESC").
		Offset((page - 1) * limit).
		Limit(limit).
		Find(&items).Error
	if err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func (r *supplierProductRepository) UpdateApprovalStatus(ctx context.Context, id, status, reason, reviewedBy string) (*domain.SupplierProduct, error) {
	db := database.GetSupplierDB(ctx, r.db)
	now := time.Now()
	updates := map[string]any{
		"approval_status":  status,
		"rejection_reason": reason,
		"reviewed_by":      reviewedBy,
		"reviewed_at":      now,
		"updated_at":       now,
	}
	if status == domain.SupplierProductStatusApproved {
		updates["rejection_reason"] = ""
	}
	if status == domain.SupplierProductStatusTakedown {
		updates["is_active"] = false
	}

	res := db.WithContext(ctx).Model(&domain.SupplierProduct{}).
		Where("id = ? AND deleted_at IS NULL", id).
		Updates(updates)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, domain.ErrSupplierProductNotFound
	}
	return r.FindByID(ctx, id)
}

func normalizePageLimit(page, limit int) (int, int) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	return page, limit
}
