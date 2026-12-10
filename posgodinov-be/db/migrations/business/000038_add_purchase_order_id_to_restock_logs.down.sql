DROP INDEX IF EXISTS idx_restock_logs_purchase_order_id;
ALTER TABLE restock_logs DROP COLUMN IF EXISTS purchase_order_id;
