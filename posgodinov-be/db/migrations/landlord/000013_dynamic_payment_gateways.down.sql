ALTER TABLE subscription_invoices
    DROP COLUMN IF EXISTS provider,
    DROP COLUMN IF EXISTS gateway_config_id;

ALTER TABLE businesses
    DROP CONSTRAINT IF EXISTS ck_businesses_merchant_payment_mode,
    DROP COLUMN IF EXISTS xendit_sub_account_id,
    DROP COLUMN IF EXISTS merchant_payment_mode;

DROP TABLE IF EXISTS payment_webhook_routes;
DROP TABLE IF EXISTS payment_gateway_configs;
