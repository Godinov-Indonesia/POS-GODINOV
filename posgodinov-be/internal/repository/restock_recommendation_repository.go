package repository

import (
	"context"
	"time"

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
			COALESCE(s.qty, 0)::float8 AS sold_base_units,
			COALESCE(w.qty, 0)::float8 AS wasted_base_units,
			COALESCE(rr.qty, 0)::float8 AS returned_base_units,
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

func (r *restockRecommendationRepository) GetNetDeductedSinceLastRestock(
	ctx context.Context,
	businessID, outletID string,
	now time.Time,
) ([]domain.RestockMaterialDeduction, error) {
	db := database.GetDB(ctx, r.db)
	cutoff14d := now.AddDate(0, 0, -14)

	var rows []domain.RestockMaterialDeduction
	if err := db.WithContext(ctx).Raw(`
		WITH last_restock AS (
			SELECT DISTINCT ON (rl.raw_material_id)
				rl.raw_material_id,
				rl.created_at AS last_restock_at,
				NULLIF(TRIM(rl.supplier_name), '') AS last_supplier_name
			FROM restock_logs rl
			WHERE rl.outlet_id = ?
			ORDER BY rl.raw_material_id, rl.created_at DESC
		),
		rm_scope AS (
			SELECT
				rm.id AS raw_material_id,
				rm.name,
				rm.sku,
				rm.unit,
				rm.package_unit,
				rm.quantity_per_package,
				rm.package_stock,
				rm.loose_stock,
				rm.cost_per_unit,
				lr.last_restock_at,
				lr.last_supplier_name,
				COALESCE(lr.last_restock_at, rm.created_at, '1970-01-01T00:00:00Z'::timestamptz) AS since_at
			FROM raw_materials rm
			LEFT JOIN last_restock lr ON lr.raw_material_id = rm.id
			WHERE rm.outlet_id = ? AND rm.is_deleted = FALSE
		),
		sold_since AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ti.quantity * pr.quantity), 0)::float8 AS qty
			FROM transaction_items ti
			JOIN transactions t ON t.id = ti.transaction_id
			JOIN product_recipes pr ON pr.product_id = ti.product_id
			JOIN rm_scope rs ON rs.raw_material_id = pr.raw_material_id
			WHERE t.business_id = ? AND t.outlet_id = ? AND t.status = ?
			  AND ti.product_id IS NOT NULL
			  AND COALESCE(t.client_created_at, t.created_at) > rs.since_at
			GROUP BY pr.raw_material_id
		),
		returned_since AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ri.quantity * pr.quantity), 0)::float8 AS qty
			FROM return_items ri
			JOIN returns r ON r.id = ri.return_id
			JOIN product_recipes pr ON pr.product_id = ri.product_id
			JOIN rm_scope rs ON rs.raw_material_id = pr.raw_material_id
			WHERE r.business_id = ? AND r.outlet_id = ?
			  AND COALESCE(r.review_status, 'NONE') <> ?
			  AND ri.restock = TRUE
			  AND COALESCE(r.client_created_at, r.created_at) > rs.since_at
			GROUP BY pr.raw_material_id
		),
		pos_waste_since AS (
			SELECT pr.raw_material_id, COALESCE(SUM(pw.quantity * pr.quantity), 0)::float8 AS qty
			FROM product_wastes pw
			JOIN product_recipes pr ON pr.product_id = pw.product_id
			JOIN rm_scope rs ON rs.raw_material_id = pr.raw_material_id
			WHERE pw.business_id = ? AND pw.outlet_id = ?
			  AND COALESCE(pw.reason, '') NOT LIKE 'Retur %'
			  AND COALESCE(pw.client_created_at, pw.created_at) > rs.since_at
			GROUP BY pr.raw_material_id
		),
		admin_waste_since AS (
			SELECT wl.raw_material_id, COALESCE(SUM(wl.quantity), 0)::float8 AS qty
			FROM waste_logs wl
			JOIN rm_scope rs ON rs.raw_material_id = wl.raw_material_id
			WHERE wl.outlet_id = ?
			  AND wl.created_at > rs.since_at
			GROUP BY wl.raw_material_id
		),
		sold_14d AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ti.quantity * pr.quantity), 0)::float8 AS qty
			FROM transaction_items ti
			JOIN transactions t ON t.id = ti.transaction_id
			JOIN product_recipes pr ON pr.product_id = ti.product_id
			WHERE t.business_id = ? AND t.outlet_id = ? AND t.status = ?
			  AND ti.product_id IS NOT NULL
			  AND COALESCE(t.client_created_at, t.created_at) >= ?
			GROUP BY pr.raw_material_id
		),
		returned_14d AS (
			SELECT pr.raw_material_id, COALESCE(SUM(ri.quantity * pr.quantity), 0)::float8 AS qty
			FROM return_items ri
			JOIN returns r ON r.id = ri.return_id
			JOIN product_recipes pr ON pr.product_id = ri.product_id
			WHERE r.business_id = ? AND r.outlet_id = ?
			  AND COALESCE(r.review_status, 'NONE') <> ?
			  AND ri.restock = TRUE
			  AND COALESCE(r.client_created_at, r.created_at) >= ?
			GROUP BY pr.raw_material_id
		),
		pos_waste_14d AS (
			SELECT pr.raw_material_id, COALESCE(SUM(pw.quantity * pr.quantity), 0)::float8 AS qty
			FROM product_wastes pw
			JOIN product_recipes pr ON pr.product_id = pw.product_id
			WHERE pw.business_id = ? AND pw.outlet_id = ?
			  AND COALESCE(pw.reason, '') NOT LIKE 'Retur %'
			  AND COALESCE(pw.client_created_at, pw.created_at) >= ?
			GROUP BY pr.raw_material_id
		),
		admin_waste_14d AS (
			SELECT wl.raw_material_id, COALESCE(SUM(wl.quantity), 0)::float8 AS qty
			FROM waste_logs wl
			WHERE wl.outlet_id = ?
			  AND wl.created_at >= ?
			GROUP BY wl.raw_material_id
		)
		SELECT
			rs.raw_material_id::text AS raw_material_id,
			rs.name,
			rs.sku,
			rs.unit,
			rs.package_unit,
			rs.quantity_per_package,
			rs.package_stock AS current_package_stock,
			rs.loose_stock AS current_loose_stock,
			rs.cost_per_unit::float8 AS cost_per_unit,
			COALESCE(ss.qty, 0)::float8 AS sold_base_units,
			(COALESCE(pws.qty, 0) + COALESCE(aws.qty, 0))::float8 AS wasted_base_units,
			COALESCE(rets.qty, 0)::float8 AS returned_base_units,
			(COALESCE(ss.qty, 0) - COALESCE(rets.qty, 0) + COALESCE(pws.qty, 0) + COALESCE(aws.qty, 0))::float8 AS deducted_base_units,
			rs.last_restock_at,
			rs.last_supplier_name,
			GREATEST(0, COALESCE(s14.qty, 0) - COALESCE(r14.qty, 0) + COALESCE(pw14.qty, 0) + COALESCE(aw14.qty, 0))::float8 AS burn_14d_base_units
		FROM rm_scope rs
		LEFT JOIN sold_since ss ON ss.raw_material_id = rs.raw_material_id
		LEFT JOIN returned_since rets ON rets.raw_material_id = rs.raw_material_id
		LEFT JOIN pos_waste_since pws ON pws.raw_material_id = rs.raw_material_id
		LEFT JOIN admin_waste_since aws ON aws.raw_material_id = rs.raw_material_id
		LEFT JOIN sold_14d s14 ON s14.raw_material_id = rs.raw_material_id
		LEFT JOIN returned_14d r14 ON r14.raw_material_id = rs.raw_material_id
		LEFT JOIN pos_waste_14d pw14 ON pw14.raw_material_id = rs.raw_material_id
		LEFT JOIN admin_waste_14d aw14 ON aw14.raw_material_id = rs.raw_material_id
		ORDER BY rs.name ASC
	`,
		outletID,
		outletID,
		businessID, outletID, domain.TxStatusCompleted,
		businessID, outletID, domain.ReviewStatusRejected,
		businessID, outletID,
		outletID,
		businessID, outletID, domain.TxStatusCompleted, cutoff14d,
		businessID, outletID, domain.ReviewStatusRejected, cutoff14d,
		businessID, outletID, cutoff14d,
		outletID, cutoff14d,
	).Scan(&rows).Error; err != nil {
		return nil, err
	}

	return rows, nil
}
