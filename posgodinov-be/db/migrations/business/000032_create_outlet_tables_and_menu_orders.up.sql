-- M22: Meja QR dinamis per outlet & antrean order mandiri customer (posgodinov-menu)
ALTER TABLE outlets
    ADD COLUMN IF NOT EXISTS menu_pay_at_counter_enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS outlet_tables (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id VARCHAR(8) NOT NULL,
    outlet_id   VARCHAR(6) NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
    table_code  VARCHAR(32) NOT NULL,
    label       VARCHAR(64) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_outlet_tables_code UNIQUE (outlet_id, table_code)
);

CREATE INDEX IF NOT EXISTS idx_outlet_tables_outlet
    ON outlet_tables (outlet_id, is_active);

CREATE TABLE IF NOT EXISTS menu_orders (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code          VARCHAR(24) NOT NULL,
    business_id         VARCHAR(8) NOT NULL,
    outlet_id           VARCHAR(6) NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
    table_code          VARCHAR(32) NOT NULL,
    table_label         VARCHAR(64) NOT NULL,
    customer_name       VARCHAR(100) NOT NULL,
    notes               TEXT NOT NULL DEFAULT '',
    payment_method      VARCHAR(24) NOT NULL,
    payment_status      VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    order_status        VARCHAR(24) NOT NULL DEFAULT 'PENDING_PAYMENT',
    subtotal_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
    total_amount        NUMERIC(12,2) NOT NULL DEFAULT 0,
    promo_code          VARCHAR(50) NULL,
    gateway_reference   VARCHAR(120) NULL,
    qr_payload          TEXT NOT NULL DEFAULT '',
    qr_image_url        TEXT NOT NULL DEFAULT '',
    payment_expires_at  TIMESTAMP WITH TIME ZONE NULL,
    paid_at             TIMESTAMP WITH TIME ZONE NULL,
    acknowledged_by     VARCHAR(64) NULL,
    acknowledged_at     TIMESTAMP WITH TIME ZONE NULL,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_menu_orders_payment_method CHECK (payment_method IN ('QRIS', 'PAY_AT_COUNTER')),
    CONSTRAINT ck_menu_orders_payment_status CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED')),
    CONSTRAINT ck_menu_orders_order_status CHECK (order_status IN ('PENDING_PAYMENT', 'NEW', 'PREPARING', 'COMPLETED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_menu_orders_outlet_queue
    ON menu_orders (outlet_id, order_status, payment_status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_menu_orders_gateway_ref
    ON menu_orders (gateway_reference)
    WHERE gateway_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS menu_order_items (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    menu_order_id  UUID NOT NULL REFERENCES menu_orders(id) ON DELETE CASCADE,
    product_id     UUID NULL,
    package_id     UUID NULL,
    item_name      VARCHAR(150) NOT NULL,
    unit_price     NUMERIC(12,2) NOT NULL,
    quantity       INT NOT NULL CHECK (quantity >= 1),
    subtotal       NUMERIC(12,2) NOT NULL,
    notes          TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_menu_order_items_order
    ON menu_order_items (menu_order_id);
