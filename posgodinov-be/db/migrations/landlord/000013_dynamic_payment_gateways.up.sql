-- Dynamic Payment Gateways (Xendit & Midtrans), Webhook Routes, and Business Merchant Payment Config

CREATE TABLE IF NOT EXISTS payment_gateway_configs (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type            VARCHAR(16) NOT NULL DEFAULT 'PLATFORM' CHECK (owner_type IN ('PLATFORM', 'BUSINESS')),
    business_id           VARCHAR(8) NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name                  VARCHAR(100) NOT NULL,
    provider              VARCHAR(24) NOT NULL CHECK (provider IN ('XENDIT', 'MIDTRANS')),
    environment           VARCHAR(16) NOT NULL CHECK (environment IN ('SANDBOX', 'PRODUCTION')),
    scope                 VARCHAR(24) NOT NULL CHECK (scope IN ('SAAS_BILLING', 'MERCHANT_PAYMENT')),
    credentials_encrypted TEXT NOT NULL,
    credentials_hint      JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active             BOOLEAN NOT NULL DEFAULT FALSE,
    last_tested_at        TIMESTAMPTZ NULL,
    last_test_status      VARCHAR(16) NULL,
    last_test_error       TEXT NULL,
    created_by            VARCHAR(64) NULL,
    updated_by            VARCHAR(64) NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at            TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pg_config_platform_active
    ON payment_gateway_configs (scope)
    WHERE owner_type = 'PLATFORM' AND is_active = TRUE AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pg_config_business_active
    ON payment_gateway_configs (business_id, scope)
    WHERE owner_type = 'BUSINESS' AND is_active = TRUE AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS payment_webhook_routes (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gateway_reference     VARCHAR(128) NOT NULL UNIQUE,
    external_id           VARCHAR(128) NOT NULL,
    gateway_config_id     UUID NOT NULL REFERENCES payment_gateway_configs(id),
    scope                 VARCHAR(24) NOT NULL CHECK (scope IN ('SAAS_BILLING', 'MERCHANT_PAYMENT')),
    entity_type           VARCHAR(32) NOT NULL CHECK (entity_type IN ('SUBSCRIPTION_INVOICE', 'MENU_ORDER', 'POS_QRIS')),
    entity_id             VARCHAR(64) NOT NULL,
    business_id           VARCHAR(8) NULL,
    outlet_id             VARCHAR(6) NULL,
    expected_amount_minor BIGINT NOT NULL DEFAULT 0,
    status                VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_routes_config_status
    ON payment_webhook_routes (gateway_config_id, status);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_routes_external_id
    ON payment_webhook_routes (external_id);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_routes_entity
    ON payment_webhook_routes (business_id, entity_type, entity_id);

ALTER TABLE businesses
    ADD COLUMN IF NOT EXISTS merchant_payment_mode VARCHAR(24) NOT NULL DEFAULT 'PLATFORM_MANAGED',
    ADD COLUMN IF NOT EXISTS xendit_sub_account_id VARCHAR(64) NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_businesses_merchant_payment_mode'
          AND conrelid = 'businesses'::regclass
    ) THEN
        ALTER TABLE businesses
            ADD CONSTRAINT ck_businesses_merchant_payment_mode
            CHECK (merchant_payment_mode IN ('PLATFORM_MANAGED', 'DISABLED'));
    END IF;
END $$;

ALTER TABLE subscription_invoices
    ADD COLUMN IF NOT EXISTS gateway_config_id UUID NULL REFERENCES payment_gateway_configs(id),
    ADD COLUMN IF NOT EXISTS provider VARCHAR(24) NULL;
