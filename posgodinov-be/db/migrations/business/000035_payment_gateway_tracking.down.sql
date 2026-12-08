DROP POLICY IF EXISTS rls_outlet_isolation ON pos_payment_intents;
ALTER TABLE IF EXISTS pos_payment_intents DISABLE ROW LEVEL SECURITY;

DROP TABLE IF EXISTS pos_payment_intents;

ALTER TABLE transactions
    ALTER COLUMN primary_trace_number TYPE VARCHAR(32) USING LEFT(primary_trace_number, 32);

ALTER TABLE transaction_payments
    ALTER COLUMN trace_number TYPE VARCHAR(32) USING LEFT(trace_number, 32);

ALTER TABLE menu_orders
    DROP COLUMN IF EXISTS payment_url,
    DROP COLUMN IF EXISTS gateway_provider,
    DROP COLUMN IF EXISTS gateway_config_id;
