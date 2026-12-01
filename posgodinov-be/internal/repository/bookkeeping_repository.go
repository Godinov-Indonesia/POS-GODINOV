package repository

import (
	"context"
	"math"
	"sort"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type bookkeepingRepository struct {
	db *gorm.DB
}

func NewBookkeepingRepository(db *gorm.DB) domain.BookkeepingRepository {
	return &bookkeepingRepository{db: db}
}

func roundMoney(v float64) float64 {
	return math.Round(v*100) / 100
}

func (r *bookkeepingRepository) GetSummaryAndDaily(ctx context.Context, filter domain.BookkeepingFilter) (*domain.BookkeepingSummary, []domain.BookkeepingDailyRow, error) {
	db := database.GetDB(ctx, r.db)
	summary := &domain.BookkeepingSummary{}
	dailyMap := make(map[string]*domain.BookkeepingDailyRow)

	getOrCreateDay := func(day string) *domain.BookkeepingDailyRow {
		if row, ok := dailyMap[day]; ok {
			return row
		}
		row := &domain.BookkeepingDailyRow{Date: day}
		dailyMap[day] = row
		return row
	}

	// 1. Completed sales per day
	var saleRows []struct {
		Day        string
		TxCount    int64
		GrossSales float64
		Discount   float64
	}
	if err := db.WithContext(ctx).Raw(`
		SELECT
			TO_CHAR((COALESCE(t.client_created_at, t.created_at) AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
			COUNT(*) AS tx_count,
			COALESCE(SUM(CASE WHEN COALESCE(t.subtotal_amount, 0) > 0 THEN t.subtotal_amount ELSE t.total_amount + COALESCE(t.discount_amount, 0) END), 0) AS gross_sales,
			COALESCE(SUM(COALESCE(t.discount_amount, 0)), 0) AS discount
		FROM transactions t
		WHERE t.business_id = ? AND t.outlet_id = ? AND t.status = ?
		  AND COALESCE(t.client_created_at, t.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(t.client_created_at, t.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		GROUP BY 1
	`, filter.BusinessID, filter.OutletID, domain.TxStatusCompleted, filter.StartDate, filter.EndDate).Scan(&saleRows).Error; err != nil {
		return nil, nil, err
	}
	for _, row := range saleRows {
		summary.TransactionCount += row.TxCount
		summary.GrossSales += row.GrossSales
		summary.TotalDiscount += row.Discount
		d := getOrCreateDay(row.Day)
		d.TransactionCount += row.TxCount
		d.GrossSales += row.GrossSales
		d.Discount += row.Discount
	}

	// 2. Non-rejected returns per day
	var returnRows []struct {
		Day         string
		ReturnCount int64
		Refunds     float64
	}
	if err := db.WithContext(ctx).Raw(`
		SELECT
			TO_CHAR((COALESCE(r.client_created_at, r.created_at) AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
			COUNT(*) AS return_count,
			COALESCE(SUM(r.refund_amount), 0) AS refunds
		FROM returns r
		WHERE r.business_id = ? AND r.outlet_id = ?
		  AND COALESCE(r.review_status, 'NONE') <> ?
		  AND COALESCE(r.client_created_at, r.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(r.client_created_at, r.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		GROUP BY 1
	`, filter.BusinessID, filter.OutletID, domain.ReviewStatusRejected, filter.StartDate, filter.EndDate).Scan(&returnRows).Error; err != nil {
		return nil, nil, err
	}
	for _, row := range returnRows {
		summary.ReturnCount += row.ReturnCount
		summary.TotalRefunds += row.Refunds
		d := getOrCreateDay(row.Day)
		d.Refunds += row.Refunds
	}

	// 3. Payment breakdown from transaction_payments on COMPLETED transactions
	var paymentRows []struct {
		Day      string
		Cash     float64
		QRIS     float64
		Debit    float64
		Credit   float64
		Transfer float64
	}
	if err := db.WithContext(ctx).Raw(`
		SELECT
			TO_CHAR((COALESCE(t.client_created_at, t.created_at) AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
			COALESCE(SUM(p.amount) FILTER (WHERE p.method = ?), 0) AS cash,
			COALESCE(SUM(p.amount) FILTER (WHERE p.method = ?), 0) AS qris,
			COALESCE(SUM(p.amount) FILTER (WHERE p.method = ?), 0) AS debit,
			COALESCE(SUM(p.amount) FILTER (WHERE p.method = ?), 0) AS credit,
			COALESCE(SUM(p.amount) FILTER (WHERE p.method = ?), 0) AS transfer
		FROM transaction_payments p
		JOIN transactions t ON t.id = p.transaction_id
		WHERE t.business_id = ? AND t.outlet_id = ? AND t.status = ?
		  AND COALESCE(t.client_created_at, t.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(t.client_created_at, t.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		GROUP BY 1
	`,
		domain.TenderCash, domain.TenderQRIS, domain.TenderDebit, domain.TenderCredit, domain.TenderTransfer,
		filter.BusinessID, filter.OutletID, domain.TxStatusCompleted, filter.StartDate, filter.EndDate,
	).Scan(&paymentRows).Error; err != nil {
		return nil, nil, err
	}
	for _, row := range paymentRows {
		summary.PaymentBreakdown.Cash += row.Cash
		summary.PaymentBreakdown.QRIS += row.QRIS
		summary.PaymentBreakdown.Debit += row.Debit
		summary.PaymentBreakdown.Credit += row.Credit
		summary.PaymentBreakdown.Transfer += row.Transfer
		d := getOrCreateDay(row.Day)
		d.CashSales += row.Cash
		d.NonCashSales += row.QRIS + row.Debit + row.Credit + row.Transfer
	}

	// 4. Estimated COGS per day via BOM (product_recipes.quantity & raw_materials.cost_per_unit are both in base units)
	var cogsRows []struct {
		Day  string
		COGS float64
	}
	if err := db.WithContext(ctx).Raw(`
		SELECT
			TO_CHAR((COALESCE(t.client_created_at, t.created_at) AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
			COALESCE(SUM(ti.quantity * pr.quantity * rm.cost_per_unit), 0) AS cogs
		FROM transaction_items ti
		JOIN transactions t ON t.id = ti.transaction_id
		JOIN product_recipes pr ON pr.product_id = ti.product_id
		JOIN raw_materials rm ON rm.id = pr.raw_material_id
		WHERE t.business_id = ? AND t.outlet_id = ? AND t.status = ?
		  AND ti.product_id IS NOT NULL
		  AND COALESCE(t.client_created_at, t.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(t.client_created_at, t.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		GROUP BY 1
	`, filter.BusinessID, filter.OutletID, domain.TxStatusCompleted, filter.StartDate, filter.EndDate).Scan(&cogsRows).Error; err != nil {
		return nil, nil, err
	}
	for _, row := range cogsRows {
		summary.EstimatedCOGS += row.COGS
		d := getOrCreateDay(row.Day)
		d.EstimatedCOGS += row.COGS
	}

	// 5. Restock purchases per day
	var restockRows []struct {
		Day       string
		TotalCost float64
	}
	if err := db.WithContext(ctx).Raw(`
		SELECT
			TO_CHAR((rl.created_at AT TIME ZONE 'Asia/Jakarta')::date, 'YYYY-MM-DD') AS day,
			COALESCE(SUM(rl.total_cost), 0) AS total_cost
		FROM restock_logs rl
		WHERE rl.outlet_id = ?
		  AND rl.created_at >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND rl.created_at < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		GROUP BY 1
	`, filter.OutletID, filter.StartDate, filter.EndDate).Scan(&restockRows).Error; err != nil {
		return nil, nil, err
	}
	for _, row := range restockRows {
		summary.RestockPurchases += row.TotalCost
		d := getOrCreateDay(row.Day)
		d.RestockPurchases += row.TotalCost
	}

	// 6. Void count (void_logs + legacy VOIDED/CANCELLED transactions without a matching void_log)
	if err := db.WithContext(ctx).Raw(`
		SELECT
			COALESCE((
				SELECT COUNT(*)
				FROM void_logs v
				WHERE v.business_id = ? AND v.outlet_id = ?
				  AND COALESCE(v.client_created_at, v.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
				  AND COALESCE(v.client_created_at, v.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
			), 0)
			+
			COALESCE((
				SELECT COUNT(*)
				FROM transactions t
				WHERE t.business_id = ? AND t.outlet_id = ? AND t.status IN (?, ?)
				  AND COALESCE(t.client_created_at, t.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
				  AND COALESCE(t.client_created_at, t.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
				  AND NOT EXISTS (SELECT 1 FROM void_logs vl WHERE vl.transaction_id = t.id)
			), 0)
	`,
		filter.BusinessID, filter.OutletID, filter.StartDate, filter.EndDate,
		filter.BusinessID, filter.OutletID, domain.TxStatusVoided, domain.TxStatusCancelled, filter.StartDate, filter.EndDate,
	).Scan(&summary.VoidCount).Error; err != nil {
		return nil, nil, err
	}

	// 7. Estimated waste loss (raw-material waste_logs + standalone product_wastes excluding return-derived wastes)
	var wasteLoss float64
	if err := db.WithContext(ctx).Raw(`
		SELECT
			COALESCE((
				SELECT SUM(wl.quantity * rm.cost_per_unit)
				FROM waste_logs wl
				JOIN raw_materials rm ON rm.id = wl.raw_material_id
				WHERE wl.outlet_id = ?
				  AND wl.created_at >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
				  AND wl.created_at < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
			), 0)
			+
			COALESCE((
				SELECT SUM(pw.quantity * pr.quantity * rm.cost_per_unit)
				FROM product_wastes pw
				JOIN product_recipes pr ON pr.product_id = pw.product_id
				JOIN raw_materials rm ON rm.id = pr.raw_material_id
				WHERE pw.business_id = ? AND pw.outlet_id = ?
				  AND COALESCE(pw.reason, '') NOT LIKE 'Retur %'
				  AND COALESCE(pw.client_created_at, pw.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
				  AND COALESCE(pw.client_created_at, pw.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
			), 0)
	`,
		filter.OutletID, filter.StartDate, filter.EndDate,
		filter.BusinessID, filter.OutletID, filter.StartDate, filter.EndDate,
	).Scan(&wasteLoss).Error; err != nil {
		return nil, nil, err
	}
	summary.EstimatedWasteLoss = roundMoney(wasteLoss)

	// 8. Opname variance value on APPROVED sessions
	var opnameVar float64
	if err := db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(COALESCE(osi.difference_value, 0)), 0)
		FROM opname_session_items osi
		JOIN opname_sessions os ON os.id = osi.session_id
		WHERE os.business_id = ? AND os.outlet_id = ? AND os.status = ?
		  AND COALESCE(os.approved_at, os.closed_at, os.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(os.approved_at, os.closed_at, os.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
	`, filter.BusinessID, filter.OutletID, domain.SOStatusApproved, filter.StartDate, filter.EndDate).Scan(&opnameVar).Error; err != nil {
		return nil, nil, err
	}
	summary.OpnameVarianceValue = roundMoney(opnameVar)

	// 9. Shift cash variance for closed reconciled shifts in range
	var shiftCashVar float64
	if err := db.WithContext(ctx).Raw(`
		SELECT COALESCE(SUM(COALESCE(s.cash_variance, 0)), 0)
		FROM shifts s
		WHERE s.business_id = ? AND s.outlet_id = ? AND s.status = ?
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
	`, filter.BusinessID, filter.OutletID, domain.ShiftStatusClosed, filter.StartDate, filter.EndDate).Scan(&shiftCashVar).Error; err != nil {
		return nil, nil, err
	}
	summary.ShiftCashVariance = roundMoney(shiftCashVar)

	// Finalize summary metrics
	summary.GrossSales = roundMoney(summary.GrossSales)
	summary.TotalDiscount = roundMoney(summary.TotalDiscount)
	summary.TotalRefunds = roundMoney(summary.TotalRefunds)
	summary.NetSales = roundMoney(summary.GrossSales - summary.TotalDiscount - summary.TotalRefunds)
	summary.EstimatedCOGS = roundMoney(summary.EstimatedCOGS)
	summary.EstimatedGrossProfit = roundMoney(summary.NetSales - summary.EstimatedCOGS)
	summary.RestockPurchases = roundMoney(summary.RestockPurchases)
	summary.PaymentBreakdown.Cash = roundMoney(summary.PaymentBreakdown.Cash)
	summary.PaymentBreakdown.QRIS = roundMoney(summary.PaymentBreakdown.QRIS)
	summary.PaymentBreakdown.Debit = roundMoney(summary.PaymentBreakdown.Debit)
	summary.PaymentBreakdown.Credit = roundMoney(summary.PaymentBreakdown.Credit)
	summary.PaymentBreakdown.Transfer = roundMoney(summary.PaymentBreakdown.Transfer)

	// Build sorted daily slice
	days := make([]string, 0, len(dailyMap))
	for day := range dailyMap {
		days = append(days, day)
	}
	sort.Strings(days)

	daily := make([]domain.BookkeepingDailyRow, 0, len(days))
	for _, day := range days {
		d := dailyMap[day]
		d.GrossSales = roundMoney(d.GrossSales)
		d.Discount = roundMoney(d.Discount)
		d.Refunds = roundMoney(d.Refunds)
		d.NetSales = roundMoney(d.GrossSales - d.Discount - d.Refunds)
		d.EstimatedCOGS = roundMoney(d.EstimatedCOGS)
		d.EstimatedGrossProfit = roundMoney(d.NetSales - d.EstimatedCOGS)
		d.RestockPurchases = roundMoney(d.RestockPurchases)
		d.CashSales = roundMoney(d.CashSales)
		d.NonCashSales = roundMoney(d.NonCashSales)
		daily = append(daily, *d)
	}

	return summary, daily, nil
}

func (r *bookkeepingRepository) GetExportDataset(ctx context.Context, filter domain.BookkeepingFilter) (*domain.BookkeepingExportDataset, error) {
	db := database.GetDB(ctx, r.db)
	ds := &domain.BookkeepingExportDataset{}

	// 1. Transactions
	if err := db.WithContext(ctx).Raw(`
		SELECT
			COALESCE(t.client_created_at, t.created_at) AS occurred_at,
			COALESCE(NULLIF(t.short_code, ''), t.id::text) AS receipt_code,
			t.shift_id::text AS shift_id,
			t.customer_name,
			t.payment_method,
			t.status,
			CASE WHEN COALESCE(t.subtotal_amount, 0) > 0 THEN t.subtotal_amount ELSE t.total_amount + COALESCE(t.discount_amount, 0) END AS subtotal,
			COALESCE(t.discount_amount, 0) AS discount,
			t.total_amount,
			CASE
				WHEN t.status = ? THEN COALESCE((
					SELECT SUM(ti.quantity * pr.quantity * rm.cost_per_unit)
					FROM transaction_items ti
					JOIN product_recipes pr ON pr.product_id = ti.product_id
					JOIN raw_materials rm ON rm.id = pr.raw_material_id
					WHERE ti.transaction_id = t.id AND ti.product_id IS NOT NULL
				), 0)
				ELSE 0
			END AS estimated_cogs,
			COALESCE(t.return_state, 'NONE') AS return_state,
			COALESCE(NULLIF(t.promo_code, ''), NULLIF(t.cancel_notes, ''), '') AS notes
		FROM transactions t
		WHERE t.business_id = ? AND t.outlet_id = ?
		  AND COALESCE(t.client_created_at, t.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(t.client_created_at, t.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		ORDER BY COALESCE(t.client_created_at, t.created_at) DESC, t.id DESC
	`, domain.TxStatusCompleted, filter.BusinessID, filter.OutletID, filter.StartDate, filter.EndDate).Scan(&ds.Transactions).Error; err != nil {
		return nil, err
	}

	// 2. Returns
	if err := db.WithContext(ctx).Raw(`
		SELECT
			COALESCE(r.client_created_at, r.created_at) AS occurred_at,
			COALESCE(NULLIF(r.short_code, ''), r.id::text) AS receipt_code,
			r.original_transaction_id::text AS original_transaction_id,
			r.return_type,
			r.refund_method,
			r.refund_amount,
			COALESCE(NULLIF(r.reason_notes, ''), r.reason_code) AS reason,
			COALESCE(r.review_status, 'NONE') AS review_status,
			COALESCE(u.name, '') AS staff_name,
			COALESCE(auth.name, '') AS authorized_by_name
		FROM returns r
		LEFT JOIN users u ON u.id = r.staff_id
		LEFT JOIN users auth ON auth.id = r.authorized_by
		WHERE r.business_id = ? AND r.outlet_id = ?
		  AND COALESCE(r.client_created_at, r.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(r.client_created_at, r.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		ORDER BY COALESCE(r.client_created_at, r.created_at) DESC, r.id DESC
	`, filter.BusinessID, filter.OutletID, filter.StartDate, filter.EndDate).Scan(&ds.Returns).Error; err != nil {
		return nil, err
	}

	// 3. Restock & Waste movements
	if err := db.WithContext(ctx).Raw(`
		SELECT * FROM (
			SELECT
				rl.created_at AS occurred_at,
				'RESTOCK' AS move_type,
				COALESCE(rm.name, '') AS item_name,
				rl.quantity::float8 AS quantity,
				COALESCE(rm.unit, '') AS unit,
				rl.cost_per_unit::float8 AS unit_cost,
				rl.total_cost::float8 AS total_value,
				COALESCE(rl.supplier_name, '') AS notes,
				COALESCE(u.name, rl.recorded_by) AS actor_name
			FROM restock_logs rl
			LEFT JOIN raw_materials rm ON rm.id = rl.raw_material_id
			LEFT JOIN users u ON u.id::text = rl.recorded_by
			WHERE rl.outlet_id = ?
			  AND rl.created_at >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
			  AND rl.created_at < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')

			UNION ALL

			SELECT
				wl.created_at AS occurred_at,
				'WASTE_BAHAN' AS move_type,
				COALESCE(rm.name, '') AS item_name,
				wl.quantity::float8 AS quantity,
				COALESCE(rm.unit, '') AS unit,
				COALESCE(rm.cost_per_unit, 0)::float8 AS unit_cost,
				(wl.quantity * COALESCE(rm.cost_per_unit, 0))::float8 AS total_value,
				wl.reason AS notes,
				COALESCE(u.name, wl.recorded_by) AS actor_name
			FROM waste_logs wl
			LEFT JOIN raw_materials rm ON rm.id = wl.raw_material_id
			LEFT JOIN users u ON u.id::text = wl.recorded_by
			WHERE wl.outlet_id = ?
			  AND wl.created_at >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
			  AND wl.created_at < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')

			UNION ALL

			SELECT
				COALESCE(pw.client_created_at, pw.created_at) AS occurred_at,
				'WASTE_PRODUK' AS move_type,
				COALESCE(p.name, '') AS item_name,
				pw.quantity::float8 AS quantity,
				'pcs' AS unit,
				COALESCE((
					SELECT SUM(pr.quantity * rm.cost_per_unit)
					FROM product_recipes pr
					JOIN raw_materials rm ON rm.id = pr.raw_material_id
					WHERE pr.product_id = pw.product_id
				), 0)::float8 AS unit_cost,
				(pw.quantity * COALESCE((
					SELECT SUM(pr.quantity * rm.cost_per_unit)
					FROM product_recipes pr
					JOIN raw_materials rm ON rm.id = pr.raw_material_id
					WHERE pr.product_id = pw.product_id
				), 0))::float8 AS total_value,
				COALESCE(NULLIF(pw.reason, ''), pw.reason_code) AS notes,
				COALESCE(u.name, '') AS actor_name
			FROM product_wastes pw
			LEFT JOIN products p ON p.id = pw.product_id
			LEFT JOIN users u ON u.id = pw.staff_id
			WHERE pw.business_id = ? AND pw.outlet_id = ?
			  AND COALESCE(pw.reason, '') NOT LIKE 'Retur %'
			  AND COALESCE(pw.client_created_at, pw.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
			  AND COALESCE(pw.client_created_at, pw.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		) moves
		ORDER BY occurred_at DESC
	`,
		filter.OutletID, filter.StartDate, filter.EndDate,
		filter.OutletID, filter.StartDate, filter.EndDate,
		filter.BusinessID, filter.OutletID, filter.StartDate, filter.EndDate,
	).Scan(&ds.InventoryMoves).Error; err != nil {
		return nil, err
	}

	// 4. Closed shifts
	if err := db.WithContext(ctx).Raw(`
		SELECT
			s.id::text AS shift_id,
			COALESCE(u.name, '') AS staff_name,
			s.status,
			s.client_opened_at AS opened_at,
			s.client_closed_at AS closed_at,
			s.opening_balance,
			s.declared_cash,
			s.expected_cash,
			s.cash_variance,
			s.declared_edc_total,
			s.expected_edc_total,
			s.edc_variance,
			s.declared_qris_total,
			s.expected_qris_total,
			s.qris_variance,
			s.reconciled_at
		FROM shifts s
		LEFT JOIN users u ON u.id = s.staff_id
		WHERE s.business_id = ? AND s.outlet_id = ?
		  AND s.status = ?
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')
		  AND COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')
		ORDER BY COALESCE(s.client_closed_at, s.client_opened_at, s.created_at) DESC
	`, filter.BusinessID, filter.OutletID, domain.ShiftStatusClosed, filter.StartDate, filter.EndDate).Scan(&ds.Shifts).Error; err != nil {
		return nil, err
	}

	return ds, nil
}
