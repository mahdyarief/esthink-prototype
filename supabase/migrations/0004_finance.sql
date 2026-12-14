-- ============================================================================
-- AtlasOne — Finance realism layer
-- Turns the financial dashboards from hardcoded display values into figures
-- DERIVED from (a) tenant cost-rate settings and (b) base facts.
--
-- Model:  rates (finance_settings)  ×  facts (asset/downtime/sla/fleet)  →
--         metrics computed in the app layer (src/lib/finance.js).
--
-- Run in Supabase SQL Editor AFTER 0001 + 0002 + 0003. Re-appliable.
-- ============================================================================

-- ── Cost-rate settings — one row per tenant ────────────────────────────────
-- These are the business inputs an asset-monitoring system cannot infer on its
-- own (fuel price, cost of capital, downtime value, SLA/MTTR economics).
create table if not exists finance_settings (
  id                       uuid primary key default gen_random_uuid(),
  tenant_id                uuid not null references tenants(id) on delete cascade,
  -- Fleet
  fuel_price_idr           int    not null default 13500,   -- Rp / liter (solar/Dex)
  toll_idr_per_trip        int    not null default 0,        -- reserved, optional
  -- IT downtime valuation (Rp / hour, by asset criticality tier)
  downtime_rate_crit_idr   bigint not null default 18000000, -- aset kritis
  downtime_rate_high_idr   bigint not null default 6000000,  -- aset penting
  downtime_rate_norm_idr   bigint not null default 1500000,  -- aset normal
  -- Cost of capital for idle assets (opportunity cost), annual %
  idle_wacc_pct            numeric not null default 10.0,
  -- MTTR economics (target vs measured actual, valued per excess hour)
  mttr_target_hours        numeric not null default 2.0,
  mttr_actual_hours        numeric not null default 4.2,
  mttr_incidents_mtd       int    not null default 0,
  mttr_cost_idr_per_hour   bigint not null default 9500000,
  -- Threshold for "inactive" classification
  idle_threshold_days      int    not null default 30,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (tenant_id)
);
create or replace trigger trg_finsettings_updated before update on finance_settings for each row execute function set_updated_at();
create index if not exists idx_finsettings_tenant on finance_settings(tenant_id);

-- ── asset_financials — per-asset cost master data (facts) ───────────────────
-- monthly_cost / status already exist (0003). Add the fields the metrics need.
alter table asset_financials add column if not exists criticality text
  check (criticality in ('critical','high','normal'));
alter table asset_financials add column if not exists book_value bigint default 0;  -- nilai buku (untuk opportunity cost)
alter table asset_financials add column if not exists idle_since date;              -- kapan mulai tidak aktif
update asset_financials set criticality = coalesce(criticality, 'normal');

-- ── downtime_events — record the fact, value is computed from the rate ──────
-- hours/cause/month/asset_code already exist (0003). loss_idr is now a cached
-- copy; the app recomputes loss = hours × rate(criticality) from settings.
alter table downtime_events add column if not exists criticality text
  check (criticality in ('critical','high','normal'));
update downtime_events set criticality = coalesce(criticality, 'normal');

-- ── sla_contracts — store the penalty clause, exposure is computed ──────────
-- service/target_pct/actual_pct already exist (0003). penalty_idr becomes a
-- cached copy; the app recomputes from the clause below.
alter table sla_contracts add column if not exists projected_pct numeric;            -- proyeksi akhir periode
alter table sla_contracts add column if not exists penalty_per_tenth_idr bigint default 0; -- Rp per 0.1% di bawah target
alter table sla_contracts add column if not exists penalty_cap_idr bigint default 0;       -- batas atas penalti (0 = tanpa batas)

-- ── fleet_financials — per-vehicle monthly facts; fuel is computed ──────────
-- plate/driver/type/route + maintenance_cost/toll_cost already exist (0003).
-- Fuel is NOT stored: app computes it from distance × consumption × fuel_price.
alter table fleet_financials add column if not exists distance_km numeric default 0;       -- jarak bulanan (telematik)
alter table fleet_financials add column if not exists consumption_l_100km numeric default 0; -- konsumsi BBM (l/100km)

-- ── RLS — prototype mode (matches 0001/0002/0003) ──────────────────────────
alter table finance_settings enable row level security;
drop policy if exists prototype_all on finance_settings;
create policy prototype_all on finance_settings for all to anon, authenticated using (true) with check (true);
