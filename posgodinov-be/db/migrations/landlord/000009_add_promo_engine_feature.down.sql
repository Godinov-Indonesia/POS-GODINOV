-- ============================================================================
-- 000009 · Revert Fitur Promo Engine dari SaaS Dynamic Plans
-- ============================================================================

DELETE FROM plan_features WHERE feature_key = 'promo_engine';
DELETE FROM saas_features WHERE key = 'promo_engine';
