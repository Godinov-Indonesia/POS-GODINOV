package repository

import (
	"context"

	"gorm.io/gorm"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type reportPaginationKey struct{}

// ReportPagination configures optional limit/offset pagination for ReportRepository.GetTransactions.
type ReportPagination struct {
	Limit  int
	Offset int
}

// WithReportPagination attaches optional limit/offset pagination to ctx without breaking ReportRepository signatures.
func WithReportPagination(ctx context.Context, limit, offset int) context.Context {
	return context.WithValue(ctx, reportPaginationKey{}, ReportPagination{
		Limit:  limit,
		Offset: offset,
	})
}

func reportPaginationFromContext(ctx context.Context) (ReportPagination, bool) {
	if ctx == nil {
		return ReportPagination{}, false
	}
	p, ok := ctx.Value(reportPaginationKey{}).(ReportPagination)
	return p, ok
}

type reportRepository struct {
	db *gorm.DB
}

func NewReportRepository(db *gorm.DB) domain.ReportRepository {
	return &reportRepository{db: db}
}

func (r *reportRepository) applyFilterCol(tx *gorm.DB, filter domain.ReportFilter, dateCol string) *gorm.DB {
	tx = tx.Where("business_id = ?", filter.BusinessID)
	if filter.OutletID != "" {
		tx = tx.Where("outlet_id = ?", filter.OutletID)
	}
	if filter.StartDate != "" {
		tx = tx.Where(dateCol+" >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')", filter.StartDate)
	}
	if filter.EndDate != "" {
		tx = tx.Where(dateCol+" < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')", filter.EndDate)
	}
	return tx
}

func (r *reportRepository) applyFilter(tx *gorm.DB, filter domain.ReportFilter) *gorm.DB {
	return r.applyFilterCol(tx, filter, "COALESCE(client_created_at, created_at)")
}

func (r *reportRepository) GetDashboardStats(ctx context.Context, filter domain.ReportFilter) (*domain.DashboardStats, error) {
	db := database.GetDB(ctx, r.db)
	stats := &domain.DashboardStats{}

	// Total Revenue & Transactions (COMPLETED only, net of non-rejected returns)
	txTrx := r.applyFilterCol(db.WithContext(ctx).Model(&domain.Transaction{}), filter, "COALESCE(client_created_at, created_at)").
		Where("status = ?", domain.TxStatusCompleted)
	if err := txTrx.Select("COALESCE(SUM(total_amount), 0)").Scan(&stats.TotalRevenue).Error; err != nil {
		return nil, err
	}
	if err := txTrx.Count(&stats.TotalTransactions).Error; err != nil {
		return nil, err
	}

	var totalRefunds float64
	txRet := r.applyFilterCol(db.WithContext(ctx).Model(&domain.Return{}), filter, "COALESCE(client_created_at, created_at)").
		Where("COALESCE(review_status, 'NONE') <> ?", domain.ReviewStatusRejected)
	if err := txRet.Select("COALESCE(SUM(refund_amount), 0)").Scan(&totalRefunds).Error; err != nil {
		return nil, err
	}
	stats.TotalRevenue -= totalRefunds

	// Total Wastes (item/cup quantity)
	txWaste := r.applyFilterCol(db.WithContext(ctx).Model(&domain.ProductWaste{}), filter, "COALESCE(client_created_at, created_at)")
	if err := txWaste.Select("COALESCE(SUM(quantity), 0)").Scan(&stats.TotalWastes).Error; err != nil {
		return nil, err
	}

	// Total Discrepancy (CLOSED shifts)
	txShift := r.applyFilterCol(db.WithContext(ctx).Model(&domain.Shift{}), filter, "COALESCE(client_opened_at, created_at)").
		Where("status = ?", domain.ShiftStatusClosed)
	if err := txShift.Select("COALESCE(SUM(COALESCE(cash_variance, discrepancy)), 0)").Scan(&stats.TotalDiscrepancy).Error; err != nil {
		return nil, err
	}

	return stats, nil
}

func (r *reportRepository) GetTopProducts(ctx context.Context, filter domain.ReportFilter, limit int) ([]*domain.TopProduct, error) {
	db := database.GetDB(ctx, r.db)
	var topProducts []*domain.TopProduct

	query := db.WithContext(ctx).Table("transaction_items").
		Select(`transaction_items.product_id, products.name as product_name,
			SUM(transaction_items.quantity - COALESCE((
				SELECT SUM(ri.quantity)
				FROM return_items ri
				JOIN returns r ON r.id = ri.return_id
				WHERE ri.transaction_item_id = transaction_items.id
				  AND COALESCE(r.review_status, 'NONE') <> 'REJECTED'
			), 0)) as quantity_sold`).
		Joins("JOIN transactions ON transactions.id = transaction_items.transaction_id").
		Joins("JOIN products ON products.id = transaction_items.product_id").
		Where("transactions.business_id = ?", filter.BusinessID).
		Where("transactions.status = ?", domain.TxStatusCompleted)

	if filter.OutletID != "" {
		query = query.Where("transactions.outlet_id = ?", filter.OutletID)
	}
	if filter.StartDate != "" {
		query = query.Where("COALESCE(transactions.client_created_at, transactions.created_at) >= (?::timestamp AT TIME ZONE 'Asia/Jakarta')", filter.StartDate)
	}
	if filter.EndDate != "" {
		query = query.Where("COALESCE(transactions.client_created_at, transactions.created_at) < ((?::date + INTERVAL '1 day') AT TIME ZONE 'Asia/Jakarta')", filter.EndDate)
	}

	err := query.Group("transaction_items.product_id, products.name").
		Order("quantity_sold DESC").
		Limit(limit).
		Scan(&topProducts).Error

	return topProducts, err
}

func (r *reportRepository) GetTransactions(ctx context.Context, filter domain.ReportFilter) ([]*domain.Transaction, error) {
	db := database.GetDB(ctx, r.db)

	if page, ok := reportPaginationFromContext(ctx); ok && page.Limit > 0 {
		var transactions []*domain.Transaction
		query := r.applyFilter(db.WithContext(ctx).Model(&domain.Transaction{}), filter)
		offset := page.Offset
		if offset < 0 {
			offset = 0
		}
		err := query.Preload("Items").
			Order("COALESCE(client_created_at, created_at) DESC, id DESC").
			Limit(page.Limit).
			Offset(offset).
			Find(&transactions).Error
		return transactions, err
	}

	// Fetch in bounded batches so Preload("Items") stays well below Postgres bind-param limits without silent truncation.
	const batchSize = 2000
	var all []*domain.Transaction
	for offset := 0; ; offset += batchSize {
		var batch []*domain.Transaction
		query := r.applyFilter(db.WithContext(ctx).Model(&domain.Transaction{}), filter)
		if err := query.Preload("Items").
			Order("COALESCE(client_created_at, created_at) DESC, id DESC").
			Limit(batchSize).
			Offset(offset).
			Find(&batch).Error; err != nil {
			return nil, err
		}
		all = append(all, batch...)
		if len(batch) < batchSize {
			break
		}
	}

	if all == nil {
		all = []*domain.Transaction{}
	}
	return all, nil
}
