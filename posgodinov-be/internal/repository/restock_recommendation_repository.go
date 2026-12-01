package repository

import (
	"context"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type restockRecommendationRepository struct {
	db *gorm.DB
}

func NewRestockRecommendationRepository(db *gorm.DB) domain.RestockRecommendationRepository {
	return &restockRecommendationRepository{db: db}
}

func (r *restockRecommendationRepository) GetShiftByID(ctx context.Context, businessID, outletID, shiftID string) (*domain.RestockShiftMeta, error) {
	db := database.GetDB(ctx, r.db)
	var row domain.RestockShiftMeta
	if err := db.WithContext(ctx).Raw(`
		SELECT
			s.id::text AS id,
			COALESCE(u.name, '') AS staff_name,
			s.client_opened_at,
			s.client_closed_at
		FROM shifts s
		LEFT JOIN users u ON u.id = s.staff_id
		WHERE s.id::text = ? AND s.business_id = ? AND s.outlet_id = ?
		LIMIT 1
	`, shiftID, businessID, outletID).Scan(&row).Error; err != nil {
		return nil, err
	}
	if row.ID == "" {
		return nil, gorm.ErrRecordNotFound
	}
	return &row, nil
}

func (r *restockRecommendationRepository) ListClosedShiftsByDateRange(ctx context.Context, businessID, outletID, startDate, endDate string) ([]domain.RestockShiftMeta, error) {
	db := database.GetDB(ctx, r.db)
	var rows []domain.RestockShiftMeta
	if err := db.WithContext(ctx).Raw(`
		SELECT
			s.id::text AS id,
			COALESCE(u.name, '') AS staff_name,
			s.client_opened_at,
			s.client_closed_at
		FROM shifts s
		LEFT JOIN users u ON u.id = s.staff_id
		WHERE s.business_id = ? AND s.outlet_id = ? AND s.status = ?
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		ORDER BY COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) DESC
	`, businessID, outletID, domain.ShiftStatusClosed, startDate, endDate).Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func (r *restockRecommendationRepository) GetLatestClosedShift(ctx context.Context, businessID, outletID string) (*domain.RestockShiftMeta, error) {
	db := database.GetDB(ctx, r.db)
	var row domain.RestockShiftMeta
	if err := db.WithContext(ctx).Raw(`
		SELECT
			s.id::text AS id,
			COALESCE(u.name, '') AS staff_name,
			s.client_opened_at,
			s.client_closed_at
		FROM shifts s
		LEFT JOIN users u ON u.id = s.staff_id
		WHERE s.business_id = ? AND s.outlet_id = ? AND s.status = ?
		ORDER BY (s.reconciled_at IS NOT NULL) DESC, COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) DESC
		LIMIT 1
	`, businessID, outletID, domain.ShiftStatusClosed).Scan(&row).Error; err != nil {
		return nil, err
	}
	if row.ID == "" {
		return nil, nil
	}
	return &row, nil
}

func (r *restockRecommendationRepository) GetNetDeductedByShifts(ctx context.Context, businessID, outletID string, shiftIDs []string) ([]domain.RestockMaterialDeduction, error) {
	if len(shiftIDs) == 0 {
		return []domain.RestockMaterialDeduction{}, nil
	}

	db := database.GetDB(ctx, r.db)
	var rows []domain.RestockMaterialDeduction
	if err := db.WithContext(ctx).Raw(`
		WITH sold AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ti.quantity * pr.quantity), 0)::float8 AS qty
			FROM transaction_items ti
			JOIN transactions t ON t.id = ti.transaction_id
			JOIN product_recipes pr ON pr.product_id = ti.product_id
			WHERE t.business_id = ? AND t.outlet_id = ? AND t.shift_id IN ? AND t.status = ?
			  AND ti.product_id IS NOT NULL
			GROUP BY pr.raw_material_id
		),
		returned_restock AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ri.quantity * pr.quantity), 0)::float8 AS qty
			FROM return_items ri
			JOIN returns r ON r.id = ri.return_id
			JOIN transactions t ON t.id = r.original_transaction_id
			JOIN product_recipes pr ON pr.product_id = ri.product_id
			WHERE r.business_id = ? AND r.outlet_id = ?
			  AND COALESCE(r.review_status, 'NONE') <> ?
			  AND ri.restock = TRUE
			  AND r.shift_id IN ?
			GROUP BY pr.raw_material_id
		),
		wasted AS (
			SELECT pr.raw_material_id, COALESCE(SUM(pw.quantity * pr.quantity), 0)::float8 AS qty
			FROM product_wastes pw
			JOIN product_recipes pr ON pr.product_id = pw.product_id
			WHERE pw.business_id = ? AND pw.outlet_id = ? AND pw.shift_id IN ?
			  AND COALESCE(pw.reason, '') NOT LIKE 'Retur %'
			GROUP BY pr.raw_material_id
		),
		touched_ids AS (
			SELECT raw_material_id FROM sold
			UNION
			SELECT raw_material_id FROM returned_restock
			UNION
			SELECT raw_material_id FROM wasted
		)
		SELECT
			rm.id::text AS raw_material_id,
			rm.name,
			rm.sku,
			rm.unit,
			rm.package_unit,
			rm.quantity_per_package,
			rm.package_stock AS current_package_stock,
			rm.loose_stock AS current_loose_stock,
			rm.cost_per_unit::float8 AS cost_per_unit,
			(COALESCE(s.qty, 0) - COALESCE(rr.qty, 0) + COALESCE(w.qty, 0))::float8 AS deducted_base_units
		FROM touched_ids ti
		JOIN raw_materials rm ON rm.id = ti.raw_material_id
		LEFT JOIN sold s ON s.raw_material_id = rm.id
		LEFT JOIN returned_restock rr ON rr.raw_material_id = rm.id
		LEFT JOIN wasted w ON w.raw_material_id = rm.id
		WHERE rm.outlet_id = ? AND rm.is_deleted = FALSE
		ORDER BY rm.name ASC
	`,
		businessID, outletID, shiftIDs, domain.TxStatusCompleted,
		businessID, outletID, domain.ReviewStatusRejected, shiftIDs,
		businessID, outletID, shiftIDs,
		outletID,
	).Scan(&rows).Error; err != nil {
		return nil, err
	}

	return rows, nil
}
