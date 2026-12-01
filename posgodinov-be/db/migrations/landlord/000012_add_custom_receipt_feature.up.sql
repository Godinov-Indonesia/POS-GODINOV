-- ============================================================================
-- 000012 · Tambah Fitur Desain Struk Kustom ke SaaS Dynamic Plans
-- ============================================================================

INSERT INTO saas_features (key, name, description, category, value_type, unit, sort_order)
VALUES (
    'custom_receipt',
    'Desain Struk Kustom',
    'Kustomisasi logo, header, pemisah, catatan kaki struk belanja, dan penghapusan watermark',
    'CORE',
    'BOOLEAN_FLAG',
    NULL,
    15
)
ON CONFLICT (key) DO NOTHING;

-- FREE: FALSE (tidak aktif)
-- PRO & ENTERPRISE (bulanan & tahunan): TRUE (aktif)
INSERT INTO plan_features (plan_id, feature_key, is_enabled, limit_value)
SELECT p.id, 'custom_receipt',
    CASE WHEN p.id = 'plan_free' THEN FALSE ELSE TRUE END,
    0
FROM plans p
WHERE p.id IN ('plan_free', 'plan_pro_monthly', 'plan_pro_yearly', 'plan_enterprise', 'plan_enterprise_yearly')
ON CONFLICT (plan_id, feature_key) DO UPDATE SET
    is_enabled = EXCLUDED.is_enabled,
    limit_value = EXCLUDED.limit_value;
