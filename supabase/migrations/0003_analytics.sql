-- ============================================================================
-- AtlasOne + Lumora — Analytics layer (IT + Fleet + Lumora retail)
-- Run in Supabase SQL Editor after 0001 + 0002. Re-appliable.
-- Data is synthetic (seeded from the prototype mocks) — there is no real
-- telemetry/financial source yet. Multi-tenant + prototype-mode RLS.
-- ============================================================================

create extension if not exists pgcrypto;

-- Generic time-series / chart-array store. One row per chart, points as JSONB.
-- Powers every trend line/area/bar across the analytics screens.
create table if not exists analytics_series (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  key        text not null,                 -- e.g. 'dashboard.availability', 'cfo.downtime6mo'
  label      text,
  points     jsonb not null default '[]',   -- array of {x,...} objects, screen-specific
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, key)
);
create or replace trigger trg_series_updated before update on analytics_series for each row execute function set_updated_at();
create index if not exists idx_series_tenant on analytics_series(tenant_id);

-- ── IT: device alerts (Dashboard / Alert Center / NOC) ──────────────────────
create table if not exists device_alerts (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  device     text not null,
  vendor     text,
  site       text,
  metric     text,
  value      text,
  threshold  text,
  severity   text not null check (severity in ('critical','warning','info')),
  status     text not null check (status in ('firing','ack','resolved')),
  duration   text,
  acked_by   text,
  ts         timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create or replace trigger trg_devalerts_updated before update on device_alerts for each row execute function set_updated_at();
create index if not exists idx_devalerts_tenant on device_alerts(tenant_id);

-- ── IT: audit log ───────────────────────────────────────────────────────────
create table if not exists audit_log (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  ts          timestamptz not null default now(),
  actor_user  text,
  actor_role  text,
  action      text,
  object_type text,
  object_id   text,
  detail      text,
  ip          text,
  result      text check (result in ('success','failed','denied')),
  created_at  timestamptz not null default now()
);
create index if not exists idx_audit_tenant on audit_log(tenant_id);

-- ── IT: topology links (Network Topology edges) ────────────────────────────
create table if not exists topology_links (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  from_code  text not null,
  to_code    text not null,
  util       int,
  status     text not null check (status in ('up','warn','down')),
  created_at timestamptz not null default now()
);
create index if not exists idx_topolinks_tenant on topology_links(tenant_id);

-- ── IT: capacity resources (WAN/IP/SSL etc) ────────────────────────────────
create table if not exists capacity_resources (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  resource     text not null,
  scope        text,
  used         numeric,
  total        numeric,
  unit         text,
  trend        text,
  time_to_fill text,
  risk         text check (risk in ('ok','warn','crit')),
  created_at   timestamptz not null default now()
);
create index if not exists idx_capres_tenant on capacity_resources(tenant_id);

-- ── IT: AI anomalies + insights (AI & Analytics) ───────────────────────────
create table if not exists ai_anomalies (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  code        text not null,
  device      text,
  metric      text,
  baseline    text,
  current_val text,
  delta       text,
  confidence  int,
  action      text,
  detected_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists idx_anomalies_tenant on ai_anomalies(tenant_id);

create table if not exists ai_insights (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  type       text,
  title      text,
  body       text,
  severity   text,
  ts         timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_insights_tenant on ai_insights(tenant_id);

-- ── IT financial (CFO Dashboard + Dashboard sunk-cost) ─────────────────────
create table if not exists asset_financials (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  asset_code   text,
  asset_name   text,
  monthly_cost bigint,
  status       text,
  created_at   timestamptz not null default now()
);
create index if not exists idx_assetfin_tenant on asset_financials(tenant_id);

create table if not exists downtime_events (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  asset_code text,
  month      text,
  hours      numeric,
  loss_idr   bigint,
  cause      text,
  created_at timestamptz not null default now()
);
create index if not exists idx_downtime_tenant on downtime_events(tenant_id);

create table if not exists sla_contracts (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  service     text not null,
  target_pct  numeric,
  actual_pct  numeric,
  penalty_idr bigint,
  status      text check (status in ('ok','warn','crit')),
  created_at  timestamptz not null default now()
);
create index if not exists idx_sla_tenant on sla_contracts(tenant_id);

-- ── Fleet financial + telemetry ────────────────────────────────────────────
create table if not exists fleet_financials (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenants(id) on delete cascade,
  vehicle_code     text,
  plate            text,
  driver           text,
  type             text,
  route            text,
  fuel_cost        bigint,
  maintenance_cost bigint,
  toll_cost        bigint,
  total            bigint,
  created_at       timestamptz not null default now()
);
create index if not exists idx_fleetfin_tenant on fleet_financials(tenant_id);

create table if not exists vehicle_telemetry (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  vehicle_code text not null,
  lat          numeric(9,6),
  lon          numeric(9,6),
  speed        int,
  dtc_code     text,
  last_seen    timestamptz,
  created_at   timestamptz not null default now(),
  unique (tenant_id, vehicle_code)
);
create index if not exists idx_vtel_tenant on vehicle_telemetry(tenant_id);

create table if not exists fleet_alerts (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  vehicle_code text,
  type         text,
  detail       text,
  severity     text check (severity in ('critical','warning','info')),
  ts           timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create index if not exists idx_fleetalerts_tenant on fleet_alerts(tenant_id);

-- ── Lumora retail ──────────────────────────────────────────────────────────
create table if not exists zones (
  id        uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  code      text not null,
  site      text,
  name      text not null,
  type      text,
  x         numeric, y numeric, w numeric, h numeric,
  capacity  int,
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create index if not exists idx_zones_tenant on zones(tenant_id);

create table if not exists zone_metrics (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  zone_code      text not null,
  zone_name      text,
  period         text default 'today',
  visitors       int,
  dwell_sec      int,
  density_pct    int,
  conversion_pct numeric,
  revenue_idr    bigint,
  status         text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_zonemetrics_tenant on zone_metrics(tenant_id);

create table if not exists zone_flows (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  from_zone  text not null,
  to_zone    text not null,
  volume     int,
  period     text default 'today',
  created_at timestamptz not null default now()
);
create index if not exists idx_zoneflows_tenant on zone_flows(tenant_id);

create table if not exists queues (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  zone       text,
  camera     text,
  length     int,
  avg_wait   text,
  max_wait   text,
  sla_target text,
  score      int,
  served     int,
  abandoned  int,
  status     text check (status in ('critical','warn','ok')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create or replace trigger trg_queues_updated before update on queues for each row execute function set_updated_at();
create index if not exists idx_queues_tenant on queues(tenant_id);

create table if not exists queue_spikes (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text,
  zone       text,
  ts         text,
  length     int,
  resolved   boolean default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_qspikes_tenant on queue_spikes(tenant_id);

create table if not exists journey_patterns (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text,
  tag        text,
  pct        int,
  path       text,
  visitors   int,
  avg_dwell  text,
  conv_rate  text,
  insight    text,
  color      text,
  created_at timestamptz not null default now()
);
create index if not exists idx_patterns_tenant on journey_patterns(tenant_id);

create table if not exists retail_recos (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  screen     text,                          -- 'queue' | 'flow'
  zone       text,
  urgency    text check (urgency in ('critical','warn','info')),
  title      text,
  body       text,
  created_at timestamptz not null default now()
);
create index if not exists idx_recos_tenant on retail_recos(tenant_id);

create table if not exists retail_alerts (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text,
  zone       text,
  type       text,
  detail     text,
  ts         text,
  severity   text check (severity in ('critical','warning','info')),
  created_at timestamptz not null default now()
);
create index if not exists idx_retailalerts_tenant on retail_alerts(tenant_id);

-- ============================================================================
-- RLS — prototype mode (matches 0001/0002)
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'analytics_series','device_alerts','audit_log','topology_links','capacity_resources',
    'ai_anomalies','ai_insights','asset_financials','downtime_events','sla_contracts',
    'fleet_financials','vehicle_telemetry','fleet_alerts','zones','zone_metrics',
    'zone_flows','queues','queue_spikes','journey_patterns','retail_recos','retail_alerts'
  ] loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists prototype_all on %I;', t);
    execute format('create policy prototype_all on %I for all to anon, authenticated using (true) with check (true);', t);
  end loop;
end $$;
