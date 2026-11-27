-- ============================================================================
-- 000030 · Revert Promo Engine
-- ============================================================================

-- ── 1. Hapus RLS Policies & Disable RLS ─────────────────────────────────────
DROP POLICY IF EXISTS rls_outlet_isolation ON promo_package_outlets;
ALTER TABLE promo_package_outlets DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rls_outlet_isolation ON promo_outlets;
ALTER TABLE promo_outlets DISABLE ROW LEVEL SECURITY;

-- ── 2. Kembalikan Tabel transaction_items ───────────────────────────────────
DROP INDEX IF EXISTS idx_transaction_items_parent_item;
DROP INDEX IF EXISTS idx_transaction_items_package;
DROP INDEX IF EXISTS idx_transaction_items_promo;

ALTER TABLE transaction_items
    DROP CONSTRAINT IF EXISTS ck_transaction_items_discount;

-- Hapus baris header paket (product_id IS NULL) sebelum mengembalikan NOT NULL
DELETE FROM transaction_items WHERE product_id IS NULL;

ALTER TABLE transaction_items
    ALTER COLUMN product_id SET NOT NULL;

ALTER TABLE transaction_items
    DROP COLUMN IF EXISTS parent_item_id,
    DROP COLUMN IF EXISTS package_id,
    DROP COLUMN IF EXISTS promo_id,
    DROP COLUMN IF EXISTS discount_amount;

-- ── 3. Kembalikan Tabel transactions ────────────────────────────────────────
ALTER TABLE transactions
    DROP CONSTRAINT IF EXISTS ck_transactions_discount,
    DROP CONSTRAINT IF EXISTS ck_transactions_subtotal;

ALTER TABLE transactions
    DROP COLUMN IF EXISTS master_data_version,
    DROP COLUMN IF EXISTS promo_code,
    DROP COLUMN IF EXISTS discount_amount,
    DROP COLUMN IF EXISTS subtotal_amount;

-- ── 4. Hapus Tabel Baru (Anak ke Induk) ──────────────────────────────────────
DROP TABLE IF EXISTS transaction_promos CASCADE;
DROP TABLE IF EXISTS promo_revisions CASCADE;
DROP TABLE IF EXISTS promo_package_items CASCADE;
DROP TABLE IF EXISTS promo_package_outlets CASCADE;
DROP TABLE IF EXISTS promo_packages CASCADE;
DROP TABLE IF EXISTS promo_products CASCADE;
DROP TABLE IF EXISTS promo_outlets CASCADE;
DROP TABLE IF EXISTS promos CASCADE;
