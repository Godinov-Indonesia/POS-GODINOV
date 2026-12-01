-- Workstream C, I, J: Parallel multi-cashier shift locking, stale heartbeat auto-close, and exclusive QR order routing.

ALTER TABLE shifts
    ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS auto_closed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS auto_close_reason VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_shifts_open_heartbeat
    ON shifts (outlet_id, status, last_heartbeat_at);

ALTER TABLE menu_orders
    ADD COLUMN IF NOT EXISTS assigned_shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_device_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS assigned_staff_id UUID,
    ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_menu_orders_assigned_shift
    ON menu_orders (outlet_id, assigned_shift_id)
    WHERE order_status IN ('PENDING_PAYMENT', 'NEW', 'PREPARING');
