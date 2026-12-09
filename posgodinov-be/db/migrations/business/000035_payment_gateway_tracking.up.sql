-- Track payment gateway config/provider on menu_orders & create POS dynamic QRIS intents with RLS

ALTER TABLE menu_orders
    ADD COLUMN IF NOT EXISTS gateway_config_id UUID NULL,
    ADD COLUMN IF NOT EXISTS gateway_provider  VARCHAR(24) NULL,
    ADD COLUMN IF NOT EXISTS payment_url       TEXT NULL;

-- Widen trace_number columns from VARCHAR(32) to VARCHAR(128) so Xendit (qr_<uuid>, 39 chars)
-- and Midtrans (36+ chars) gateway references fit cleanly when POS syncs dynamic QRIS tenders.
ALTER TABLE transaction_payments
    ALTER COLUMN trace_number TYPE VARCHAR(128);

ALTER TABLE transactions
    ALTER COLUMN primary_trace_number TYPE VARCHAR(128);

CREATE TABLE IF NOT EXISTS pos_payment_intents (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    outlet_id         VARCHAR(6) NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
    shift_id          UUID NULL,
    transaction_id    UUID NULL,
    gateway_config_id UUID NOT NULL,
    provider          VARCHAR(24) NOT NULL,
    gateway_reference VARCHAR(128) NOT NULL UNIQUE,
    amount_minor      BIGINT NOT NULL,
    qr_payload        TEXT NOT NULL DEFAULT '',
    qr_image_url      TEXT NOT NULL DEFAULT '',
    status            VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'CANCELLED')),
    expires_at        TIMESTAMPTZ NOT NULL,
    paid_at           TIMESTAMPTZ NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pos_payment_intents_outlet_status
    ON pos_payment_intents (outlet_id, status, created_at DESC);

ALTER TABLE pos_payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_payment_intents FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'pos_payment_intents'
          AND policyname = 'rls_outlet_isolation'
    ) THEN
        CREATE POLICY rls_outlet_isolation ON pos_payment_intents
        FOR ALL
        USING (
            current_setting('app.current_outlet_id', true) IS NULL
            OR current_setting('app.current_outlet_id', true) = ''
            OR outlet_id = current_setting('app.current_outlet_id', true)
        );
    END IF;
END $$;
