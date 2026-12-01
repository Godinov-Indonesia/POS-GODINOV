DROP INDEX IF EXISTS idx_menu_orders_assigned_shift;
ALTER TABLE menu_orders
    DROP COLUMN IF EXISTS assigned_at,
    DROP COLUMN IF EXISTS assigned_staff_id,
    DROP COLUMN IF EXISTS assigned_device_id,
    DROP COLUMN IF EXISTS assigned_shift_id;

DROP INDEX IF EXISTS idx_shifts_open_heartbeat;
ALTER TABLE shifts
    DROP COLUMN IF EXISTS auto_close_reason,
    DROP COLUMN IF EXISTS auto_closed,
    DROP COLUMN IF EXISTS last_heartbeat_at;
