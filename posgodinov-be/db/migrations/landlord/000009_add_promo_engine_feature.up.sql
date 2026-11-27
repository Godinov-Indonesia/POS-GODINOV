-- ============================================================================
-- 000009 · Tambah Fitur Promo Engine ke SaaS Dynamic Plans
-- ============================================================================

-- ── 1. Master Fitur Platform: promo_engine ───────────────────────────────────
INSERT INTO saas_features (key, name, description, category, value_type, unit, sort_order)
VALUES ('promo_engine', 'Promo Engine', 'Mesin promo otomatis, diskon kupon, dan paket bundling', 'CORE', 'BOOLEAN_FLAG', NULL, 14)
ON CONFLICT (key) DO NOTHING;

-- ── 2. Matriks Relasi Paket vs Fitur ─────────────────────────────────────────
-- FREE: FALSE (tidak aktif)
-- PRO & ENTERPRISE (bulanan & tahunan): TRUE (aktif)
INSERT INTO plan_features (plan_id, feature_key, is_enabled, limit_value)
SELECT p.id, 'promo_engine',
    CASE WHEN p.id = 'plan_free' THEN FALSE ELSE TRUE END,
    0
FROM plans p
WHERE p.id IN ('plan_free', 'plan_pro_monthly', 'plan_pro_yearly', 'plan_enterprise', 'plan_enterprise_yearly')
ON CONFLICT (plan_id, feature_key) DO UPDATE SET
    is_enabled = EXCLUDED.is_enabled,
    limit_value = EXCLUDED.limit_value;
