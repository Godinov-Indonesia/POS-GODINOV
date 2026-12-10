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

type purchaseOrderRepository struct {
	db *gorm.DB
}

func NewPurchaseOrderRepository(supplierDB *gorm.DB) domain.PurchaseOrderRepository {
	return &purchaseOrderRepository{db: supplierDB}
}

func (r *purchaseOrderRepository) ListRankedSuppliersForBusiness(ctx context.Context, businessID, search string) ([]*domain.RankedSupplier, error) {
	db := database.GetSupplierDB(ctx, r.db)

	args := []any{businessID}
	searchClause := ""
	if s := strings.TrimSpace(search); s != "" {
		like := "%" + strings.ToLower(s) + "%"
		searchClause = " AND (LOWER(s.company_name) LIKE ? OR LOWER(s.city) LIKE ? OR LOWER(s.description) LIKE ?)"
		args = append(args, like, like, like)
	}

	query := `
		SELECT
			s.id,
			s.company_name,
			s.pic_name,
			s.phone,
			s.city,
			s.logo_url,
			s.description,
			s.static_va_bank,
			COALESCE(h.order_count, 0) AS history_order_count,
			h.last_ordered_at,
			COALESCE(p.active_product_count, 0) AS active_product_count,
			(COALESCE(h.order_count, 0) > 0) AS is_previously_ordered
		FROM suppliers s
		LEFT JOIN (
			SELECT supplier_id, COUNT(*) AS order_count, MAX(created_at) AS last_ordered_at
			FROM purchase_orders
			WHERE business_id = ? AND status IN ('PAID', 'PROCESSING', 'SHIPPED', 'RECEIVED')
			GROUP BY supplier_id
		) h ON h.supplier_id = s.id
		LEFT JOIN (
			SELECT supplier_id, COUNT(*) AS active_product_count
			FROM supplier_products
			WHERE approval_status = 'APPROVED' AND is_active = TRUE AND deleted_at IS NULL
			GROUP BY supplier_id
		) p ON p.supplier_id = s.id
		WHERE s.verification_status = 'VERIFIED'
		  AND COALESCE(p.active_product_count, 0) > 0` + searchClause + `
		ORDER BY COALESCE(h.order_count, 0) DESC,
		         h.last_ordered_at DESC NULLS LAST,
		         COALESCE(p.active_product_count, 0) DESC,
		         s.company_name ASC
	`

	var items []*domain.RankedSupplier
	if err := db.WithContext(ctx).Raw(query, args...).Scan(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *purchaseOrderRepository) ListRankedProductsForSupplier(
	ctx context.Context,
	businessID, outletID, supplierID string,
	rawMaterialIDs []string,
	search string,
) ([]*domain.RankedSupplierProduct, error) {
	db := database.GetSupplierDB(ctx, r.db)

	lowStockExpr := "FALSE"
	args := []any{}
	if len(rawMaterialIDs) > 0 {
		lowStockExpr = "(m.raw_material_id IN ?)"
		args = append(args, rawMaterialIDs)
	}
	args = append(args, businessID, outletID, supplierID)

	searchClause := ""
	if s := strings.TrimSpace(search); s != "" {
		like := "%" + strings.ToLower(s) + "%"
		searchClause = " AND (LOWER(sp.name) LIKE ? OR LOWER(sp.category) LIKE ? OR LOWER(sp.sku) LIKE ?)"
		args = append(args, like, like, like)
	}

	query := `
		SELECT
			sp.id,
			sp.supplier_id,
			sp.sku,
			sp.name,
			sp.category,
			sp.description,
			sp.image_url,
			sp.unit_label,
			sp.suggested_base_unit,
			sp.suggested_base_qty,
			sp.price,
			sp.min_order_qty,
			sp.stock_qty,
			COALESCE(m.order_count, 0) AS history_order_count,
			m.last_ordered_at,
			COALESCE(m.last_unit_price, 0) AS last_unit_price,
			m.raw_material_id AS mapped_raw_material_id,
			m.conversion_to_base_unit,
			(COALESCE(m.order_count, 0) > 0) AS is_previously_ordered,
			` + lowStockExpr + ` AS is_low_stock_match
		FROM supplier_products sp
		LEFT JOIN business_supplier_product_mappings m
			ON m.supplier_product_id = sp.id
			AND m.business_id = ?
			AND m.outlet_id = ?
		WHERE sp.supplier_id = ?
		  AND sp.approval_status = 'APPROVED'
		  AND sp.is_active = TRUE
		  AND sp.deleted_at IS NULL` + searchClause + `
		ORDER BY is_low_stock_match DESC,
		         COALESCE(m.order_count, 0) DESC,
		         m.last_ordered_at DESC NULLS LAST,
		         (sp.stock_qty > 0) DESC,
		         sp.name ASC
	`

	var items []*domain.RankedSupplierProduct
	if err := db.WithContext(ctx).Raw(query, args...).Scan(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *purchaseOrderRepository) CreatePO(ctx context.Context, po *domain.PurchaseOrder) error {
	db := database.GetSupplierDB(ctx, r.db)
	return db.WithContext(ctx).Create(po).Error
}

func (r *purchaseOrderRepository) DecrementProductStock(ctx context.Context, productID string, qty int) error {
	db := database.GetSupplierDB(ctx, r.db)
	res := db.WithContext(ctx).Exec(`
		UPDATE supplier_products
		SET stock_qty = stock_qty - ?, updated_at = NOW()
		WHERE id = ? AND stock_qty >= ? AND deleted_at IS NULL
	`, qty, productID, qty)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPOInsufficientStock
	}
	return nil
}

func (r *purchaseOrderRepository) IncrementProductStock(ctx context.Context, productID string, qty int) error {
	db := database.GetSupplierDB(ctx, r.db)
	return db.WithContext(ctx).Exec(`
		UPDATE supplier_products
		SET stock_qty = stock_qty + ?, updated_at = NOW()
		WHERE id = ? AND deleted_at IS NULL
	`, qty, productID).Error
}

func (r *purchaseOrderRepository) FindByID(ctx context.Context, id string) (*domain.PurchaseOrder, error) {
	db := database.GetSupplierDB(ctx, r.db)
	var po domain.PurchaseOrder
	err := db.WithContext(ctx).
		Table("purchase_orders po").
		Select("po.*, s.company_name AS supplier_company_name, s.phone AS supplier_phone, s.city AS supplier_city").
		Joins("JOIN suppliers s ON s.id = po.supplier_id").
		Where("po.id = ?", id).
		First(&po).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, domain.ErrPONotFound
		}
		return nil, err
	}
	var items []domain.PurchaseOrderItem
	if err := db.WithContext(ctx).Where("po_id = ?", po.ID).Find(&items).Error; err != nil {
		return nil, err
	}
	po.Items = items
	return &po, nil
}

func (r *purchaseOrderRepository) ListByBusiness(ctx context.Context, businessID string, filter domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	base := db.WithContext(ctx).
		Table("purchase_orders po").
		Joins("JOIN suppliers s ON s.id = po.supplier_id").
		Where("po.business_id = ?", businessID)

	if filter.OutletID != "" {
		base = base.Where("po.outlet_id = ?", filter.OutletID)
	}
	if filter.Status != "" && filter.Status != "ALL" {
		base = base.Where("po.status = ?", filter.Status)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var pos []*domain.PurchaseOrder
	err := base.
		Select("po.*, s.company_name AS supplier_company_name, s.phone AS supplier_phone, s.city AS supplier_city").
		Order("po.created_at DESC").
		Offset((page - 1) * limit).
		Limit(limit).
		Find(&pos).Error
	if err != nil {
		return nil, 0, err
	}
	if err := r.attachItems(ctx, db, pos); err != nil {
		return nil, 0, err
	}
	return pos, total, nil
}

func (r *purchaseOrderRepository) ListBySupplier(ctx context.Context, supplierID string, filter domain.POFilter) ([]*domain.PurchaseOrder, int64, error) {
	db := database.GetSupplierDB(ctx, r.db)
	base := db.WithContext(ctx).Model(&domain.PurchaseOrder{}).Where("supplier_id = ?", supplierID)
	if filter.Status != "" && filter.Status != "ALL" {
		base = base.Where("status = ?", filter.Status)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	page, limit := normalizePageLimit(filter.Page, filter.Limit)
	var pos []*domain.PurchaseOrder
	if err := base.Order("created_at DESC").Offset((page - 1) * limit).Limit(limit).Find(&pos).Error; err != nil {
		return nil, 0, err
	}
	if err := r.attachItems(ctx, db, pos); err != nil {
		return nil, 0, err
	}
	return pos, total, nil
}

func (r *purchaseOrderRepository) attachItems(ctx context.Context, db *gorm.DB, pos []*domain.PurchaseOrder) error {
	if len(pos) == 0 {
		return nil
	}
	ids := make([]string, len(pos))
	byID := make(map[string]*domain.PurchaseOrder, len(pos))
	for i, po := range pos {
		ids[i] = po.ID
		byID[po.ID] = po
	}
	var items []domain.PurchaseOrderItem
	if err := db.WithContext(ctx).Where("po_id IN ?", ids).Find(&items).Error; err != nil {
		return err
	}
	for _, it := range items {
		if parent, ok := byID[it.POID]; ok {
			parent.Items = append(parent.Items, it)
		}
	}
	return nil
}

func (r *purchaseOrderRepository) UpdateFields(ctx context.Context, poID string, updates map[string]any) error {
	db := database.GetSupplierDB(ctx, r.db)
	updates["updated_at"] = time.Now()
	res := db.WithContext(ctx).Model(&domain.PurchaseOrder{}).Where("id = ?", poID).Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPONotFound
	}
	return nil
}

func (r *purchaseOrderRepository) SaveReceiveAndMappings(
	ctx context.Context,
	poID, receivedBy, idempotencyKey string,
	itemUpdates []domain.ReceivePOItemUpdate,
	mappings []domain.BusinessSupplierProductMapping,
) error {
	db := database.GetSupplierDB(ctx, r.db)
	now := time.Now()

	res := db.WithContext(ctx).Model(&domain.PurchaseOrder{}).
		Where("id = ? AND status = ?", poID, domain.POStatusShipped).
		Updates(map[string]any{
			"status":                  domain.POStatusReceived,
			"received_at":             now,
			"received_by":             receivedBy,
			"restock_synced_at":       now,
			"restock_idempotency_key": idempotencyKey,
			"updated_at":              now,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return domain.ErrPOInvalidTransition
	}

	for _, upd := range itemUpdates {
		if err := db.WithContext(ctx).Model(&domain.PurchaseOrderItem{}).
			Where("id = ? AND po_id = ?", upd.ItemID, poID).
			Updates(map[string]any{
				"received_qty":            upd.ReceivedQty,
				"mapped_raw_material_id":  upd.MappedRawMaterialID,
				"conversion_to_base_unit": upd.ConversionToBaseUnit,
			}).Error; err != nil {
			return err
		}
	}

	for _, m := range mappings {
		if err := db.WithContext(ctx).Exec(`
			INSERT INTO business_supplier_product_mappings (
				business_id, outlet_id, supplier_id, supplier_product_id,
				raw_material_id, conversion_to_base_unit, order_count, last_ordered_at, last_unit_price, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, 1, NOW(), ?, NOW())
			ON CONFLICT (business_id, outlet_id, supplier_product_id) DO UPDATE SET
				raw_material_id = EXCLUDED.raw_material_id,
				conversion_to_base_unit = EXCLUDED.conversion_to_base_unit,
				order_count = business_supplier_product_mappings.order_count + 1,
				last_ordered_at = NOW(),
				last_unit_price = EXCLUDED.last_unit_price,
				updated_at = NOW()
		`, m.BusinessID, m.OutletID, m.SupplierID, m.SupplierProductID,
			m.RawMaterialID, m.ConversionToBaseUnit, m.LastUnitPrice).Error; err != nil {
			return err
		}
	}
	return nil
}
