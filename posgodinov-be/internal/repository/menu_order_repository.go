package repository

import (
	"context"
	"errors"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"posgodinov-backend/internal/database"
	"posgodinov-backend/internal/domain"
)

type postgresMenuOrderRepository struct {
	db *gorm.DB
}

func NewMenuOrderRepository(db *gorm.DB) domain.MenuOrderRepository {
	return &postgresMenuOrderRepository{db: db}
}

func (r *postgresMenuOrderRepository) CreateTable(ctx context.Context, table *domain.OutletTable) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(table).Error
}

func (r *postgresMenuOrderRepository) CreateTablesBulk(ctx context.Context, tables []*domain.OutletTable) error {
	if len(tables) == 0 {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "outlet_id"}, {Name: "table_code"}},
			DoNothing: true,
		}).
		Create(&tables).Error
}

func (r *postgresMenuOrderRepository) ListTablesByOutlet(ctx context.Context, outletID string) ([]*domain.OutletTable, error) {
	db := database.GetDB(ctx, r.db)
	var rows []*domain.OutletTable
	err := db.WithContext(ctx).
		Where("outlet_id = ?", outletID).
		Order("table_code ASC").
		Find(&rows).Error
	return rows, err
}

func (r *postgresMenuOrderRepository) GetTableByCode(ctx context.Context, outletID, tableCode string) (*domain.OutletTable, error) {
	db := database.GetDB(ctx, r.db)
	var row domain.OutletTable
	if err := db.WithContext(ctx).
		Where("outlet_id = ? AND UPPER(table_code) = UPPER(?)", outletID, tableCode).
		First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("meja tidak ditemukan")
		}
		return nil, err
	}
	return &row, nil
}

func (r *postgresMenuOrderRepository) GetTableByID(ctx context.Context, outletID, tableID string) (*domain.OutletTable, error) {
	db := database.GetDB(ctx, r.db)
	var row domain.OutletTable
	if err := db.WithContext(ctx).
		Where("id = ? AND outlet_id = ?", tableID, outletID).
		First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("meja tidak ditemukan")
		}
		return nil, err
	}
	return &row, nil
}

func (r *postgresMenuOrderRepository) UpdateTable(ctx context.Context, table *domain.OutletTable) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Save(table).Error
}

func (r *postgresMenuOrderRepository) DeleteTable(ctx context.Context, outletID, tableID string) error {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).Where("id = ? AND outlet_id = ?", tableID, outletID).Delete(&domain.OutletTable{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return errors.New("meja tidak ditemukan")
	}
	return nil
}

func (r *postgresMenuOrderRepository) CreateOrder(ctx context.Context, order *domain.MenuOrder) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Create(order).Error
}

func (r *postgresMenuOrderRepository) GetOrderByID(ctx context.Context, orderID string) (*domain.MenuOrder, error) {
	db := database.GetDB(ctx, r.db)
	var order domain.MenuOrder
	if err := db.WithContext(ctx).Preload("Items").Where("id = ?", orderID).First(&order).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("order tidak ditemukan")
		}
		return nil, err
	}
	return &order, nil
}

func (r *postgresMenuOrderRepository) GetOrderByGatewayRef(ctx context.Context, gatewayRef string) (*domain.MenuOrder, error) {
	db := database.GetDB(ctx, r.db)
	var order domain.MenuOrder
	if err := db.WithContext(ctx).
		Preload("Items").
		Where("gateway_reference = ? OR id::text = ?", gatewayRef, gatewayRef).
		First(&order).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("order tidak ditemukan")
		}
		return nil, err
	}
	return &order, nil
}

func (r *postgresMenuOrderRepository) UpdateOrderStatus(ctx context.Context, order *domain.MenuOrder) error {
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Model(&domain.MenuOrder{}).
		Where("id = ?", order.ID).
		Updates(map[string]any{
			"payment_status":  order.PaymentStatus,
			"order_status":    order.OrderStatus,
			"paid_at":         order.PaidAt,
			"acknowledged_by": order.AcknowledgedBy,
			"acknowledged_at": order.AcknowledgedAt,
			"updated_at":      order.UpdatedAt,
		}).Error
}

func (r *postgresMenuOrderRepository) ListPOSQueueByOutlet(ctx context.Context, outletID string) ([]*domain.MenuOrder, error) {
	db := database.GetDB(ctx, r.db)
	var orders []*domain.MenuOrder
	err := db.WithContext(ctx).
		Preload("Items").
		Where("outlet_id = ?", outletID).
		Where(`(
			(payment_method = ? AND payment_status = ? AND order_status IN (?, ?))
			OR
			(payment_method = ? AND payment_status = ? AND order_status != ?)
		)`,
			domain.MenuPaymentQRIS, domain.MenuPayStatusPaid, domain.MenuOrderStatusNew, domain.MenuOrderStatusPreparing,
			domain.MenuPaymentPayAtCounter, domain.MenuPayStatusPending, domain.MenuOrderStatusCancelled,
		).
		Order("created_at ASC").
		Find(&orders).Error
	return orders, err
}
