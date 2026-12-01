-- ============================================================================
-- 000012 · Revert Fitur Desain Struk Kustom dari SaaS Dynamic Plans
-- ============================================================================

DELETE FROM plan_features WHERE feature_key = 'custom_receipt';
DELETE FROM saas_features WHERE key = 'custom_receipt';
