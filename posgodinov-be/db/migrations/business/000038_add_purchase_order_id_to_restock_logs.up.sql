ALTER TABLE restock_logs
    ADD COLUMN IF NOT EXISTS purchase_order_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_restock_logs_purchase_order_id
    ON restock_logs (purchase_order_id)
    WHERE purchase_order_id IS NOT NULL;
