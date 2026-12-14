-- ============================================================================
-- AtlasOne — Asset detail attributes
-- Adds the real per-asset master-data columns that the Asset Registry detail
-- slide-over (Overview / Financial tabs) used to show as hardcoded strings.
-- The Riwayat (history) tab reads audit_log (already created in 0003) filtered
-- by object_id = asset code.
--
-- Run in Supabase SQL Editor AFTER 0001-0004. Re-appliable.
-- Then: node scripts/seed-assets.mjs
-- ============================================================================

alter table assets add column if not exists serial_number          text;
alter table assets add column if not exists purchase_date           date;
alter table assets add column if not exists warranty_end            date;
alter table assets add column if not exists purchase_price_idr      bigint;
alter table assets add column if not exists useful_life_months      int;
alter table assets add column if not exists depreciation_method     text;
alter table assets add column if not exists maintenance_contract_idr bigint;  -- per tahun
alter table assets add column if not exists replacement_cost_idr    bigint;
alter table assets add column if not exists tags                    text[] default '{}';
