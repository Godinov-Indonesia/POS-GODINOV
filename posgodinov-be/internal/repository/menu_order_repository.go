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
	return r.UpdateOrderStatusForShift(ctx, order, "")
}

func (r *postgresMenuOrderRepository) UpdateOrderStatusForShift(ctx context.Context, order *domain.MenuOrder, shiftID string) error {
	db := database.GetDB(ctx, r.db)
	query := db.WithContext(ctx).
		Model(&domain.MenuOrder{}).
		Where("id = ?", order.ID)
	if shiftID != "" {
		query = query.Where("(assigned_shift_id IS NULL OR assigned_shift_id = ?)", shiftID)
	}
	switch order.OrderStatus {
	case domain.MenuOrderStatusCancelled:
		query = query.Where("order_status <> ?", domain.MenuOrderStatusCompleted)
	case domain.MenuOrderStatusCompleted, domain.MenuOrderStatusPreparing:
		query = query.Where("order_status <> ?", domain.MenuOrderStatusCancelled)
	}
	res := query.Updates(map[string]any{
		"payment_status":     order.PaymentStatus,
		"order_status":       order.OrderStatus,
		"paid_at":            order.PaidAt,
		"acknowledged_by":    order.AcknowledgedBy,
		"acknowledged_at":    order.AcknowledgedAt,
		"assigned_shift_id":  order.AssignedShiftID,
		"assigned_device_id": order.AssignedDeviceID,
		"assigned_staff_id":  order.AssignedStaffID,
		"assigned_at":        order.AssignedAt,
		"updated_at":         order.UpdatedAt,
	})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		if shiftID != "" {
			var current domain.MenuOrder
			if err := db.WithContext(ctx).Select("assigned_shift_id, order_status").Where("id = ?", order.ID).First(&current).Error; err == nil {
				if current.AssignedShiftID != nil && *current.AssignedShiftID != "" && *current.AssignedShiftID != shiftID {
					return domain.ErrMenuOrderShiftConflict
				}
				return domain.ErrMenuOrderInvalidTransition
			}
			return domain.ErrMenuOrderShiftConflict
		}
		return domain.ErrMenuOrderInvalidTransition
	}
	return nil
}

func (r *postgresMenuOrderRepository) UpdatePaymentStatusFromPending(ctx context.Context, order *domain.MenuOrder) (bool, error) {
	db := database.GetDB(ctx, r.db)
	res := db.WithContext(ctx).
		Model(&domain.MenuOrder{}).
		Where("id = ? AND payment_status = ?", order.ID, domain.MenuPayStatusPending).
		Updates(map[string]any{
			"payment_status":     order.PaymentStatus,
			"order_status":       order.OrderStatus,
			"paid_at":            order.PaidAt,
			"assigned_shift_id":  order.AssignedShiftID,
			"assigned_device_id": order.AssignedDeviceID,
			"assigned_staff_id":  order.AssignedStaffID,
			"assigned_at":        order.AssignedAt,
			"updated_at":         order.UpdatedAt,
		})
	return res.RowsAffected > 0, res.Error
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

func (r *postgresMenuOrderRepository) AssignLeastLoadedShift(ctx context.Context, outletID string) (*domain.Shift, error) {
	db := database.GetDB(ctx, r.db)
	const baseSelect = `
		SELECT s.id, s.device_id, s.staff_id
		FROM shifts s
		LEFT JOIN (
			SELECT assigned_shift_id, COUNT(*) AS active_cnt
			FROM menu_orders
			WHERE outlet_id = ?
			  AND assigned_shift_id IS NOT NULL
			  AND order_status IN ('PENDING_PAYMENT', 'NEW', 'PREPARING')
			GROUP BY assigned_shift_id
		) q ON q.assigned_shift_id = s.id
		WHERE s.outlet_id = ?
		  AND s.status = 'OPEN'
	`

	var row struct {
		ID       string
		DeviceID string
		StaffID  string
	}
	if err := db.WithContext(ctx).Raw(baseSelect+`
		  AND COALESCE(s.last_heartbeat_at, s.client_opened_at, s.created_at) >= NOW() - INTERVAL '2 minutes'
		ORDER BY COALESCE(q.active_cnt, 0) ASC, s.last_heartbeat_at DESC
		LIMIT 1
	`, outletID, outletID).Scan(&row).Error; err != nil {
		return nil, err
	}
	if row.ID == "" {
		if err := db.WithContext(ctx).Raw(baseSelect+`
			ORDER BY COALESCE(q.active_cnt, 0) ASC, s.last_heartbeat_at DESC
			LIMIT 1
		`, outletID, outletID).Scan(&row).Error; err != nil {
			return nil, err
		}
	}
	if row.ID == "" {
		return nil, nil
	}
	return &domain.Shift{
		ID:       row.ID,
		DeviceID: row.DeviceID,
		StaffID:  row.StaffID,
	}, nil
}

func (r *postgresMenuOrderRepository) TouchOpenShiftHeartbeat(ctx context.Context, outletID, shiftID string) error {
	if shiftID == "" || outletID == "" {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).
		Table("shifts").
		Where("id = ? AND outlet_id = ? AND status = ?", shiftID, outletID, domain.ShiftStatusOpen).
		Update("last_heartbeat_at", gorm.Expr("NOW()")).Error
}

func (r *postgresMenuOrderRepository) ClaimAvailablePOSOrders(ctx context.Context, outletID, shiftID, deviceID string) error {
	if outletID == "" || shiftID == "" {
		return nil
	}
	db := database.GetDB(ctx, r.db)
	return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return tx.Exec(`
			WITH target_shift AS (
				SELECT staff_id, device_id
				FROM shifts
				WHERE id = ? AND outlet_id = ? AND status = ?
				LIMIT 1
			),
			claimable AS (
				SELECT mo.id
				FROM menu_orders mo
				WHERE mo.outlet_id = ?
				  AND (
					(mo.payment_method = ? AND mo.payment_status = ? AND mo.order_status = ?)
					OR
					(mo.payment_method = ? AND mo.payment_status = ? AND mo.order_status IN (?, ?))
				  )
				  AND mo.order_status IN (?, ?)
				  AND mo.acknowledged_at IS NULL
				  AND mo.assigned_shift_id IS DISTINCT FROM ?
				  AND (
					mo.assigned_shift_id IS NULL
					OR EXISTS (
						SELECT 1 FROM shifts s
						WHERE s.id = mo.assigned_shift_id
						  AND (
							s.status <> ?
							OR COALESCE(s.last_heartbeat_at, s.client_opened_at, s.created_at) < NOW() - INTERVAL '5 minutes'
						  )
					)
				  )
				FOR UPDATE OF mo SKIP LOCKED
			)
			UPDATE menu_orders mo
			SET assigned_shift_id = ?,
				assigned_device_id = COALESCE(NULLIF(?, ''), (SELECT device_id FROM target_shift)),
				assigned_staff_id = (SELECT staff_id FROM target_shift),
				assigned_at = NOW(),
				updated_at = NOW()
			FROM claimable c
			WHERE mo.id = c.id
			  AND EXISTS (SELECT 1 FROM target_shift)
		`,
			shiftID, outletID, domain.ShiftStatusOpen,
			outletID,
			domain.MenuPaymentQRIS, domain.MenuPayStatusPaid, domain.MenuOrderStatusNew,
			domain.MenuPaymentPayAtCounter, domain.MenuPayStatusPending, domain.MenuOrderStatusPendingPayment, domain.MenuOrderStatusNew,
			domain.MenuOrderStatusPendingPayment, domain.MenuOrderStatusNew,
			shiftID,
			domain.ShiftStatusOpen,
			shiftID, deviceID,
		).Error
	})
}

func (r *postgresMenuOrderRepository) ListPOSQueueByShift(ctx context.Context, outletID, shiftID string) ([]*domain.MenuOrder, error) {
	db := database.GetDB(ctx, r.db)
	var orders []*domain.MenuOrder
	err := db.WithContext(ctx).
		Preload("Items").
		Where("outlet_id = ? AND assigned_shift_id = ?", outletID, shiftID).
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
