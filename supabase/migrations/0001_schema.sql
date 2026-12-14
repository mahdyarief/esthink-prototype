-- ============================================================================
-- AtlasOne + Lumora — Schema v1 (operational entities)
-- Multi-tenant. Re-appliable (drops + recreates). Run in Supabase SQL Editor.
--
-- Design note: cross-entity references that the prototype shows as free-text
-- labels (site, driver, assignee, server) are stored AS TEXT to stay faithful
-- to the UI. Real foreign keys are kept only for genuine ownership relations
-- (trips -> vehicle, ticket_timeline -> ticket) and tenant scoping.
-- ============================================================================

create extension if not exists pgcrypto;

-- Clean slate (tables are empty during initial setup). Children drop via cascade.
drop table if exists ticket_timeline cascade;
drop table if exists trips         cascade;
drop table if exists apps          cascade;
drop table if exists tickets       cascade;
drop table if exists assets        cascade;
drop table if exists vehicles      cascade;
drop table if exists servers       cascade;
drop table if exists drivers       cascade;
drop table if exists alert_rules   cascade;
drop table if exists maintenance_windows cascade;
drop table if exists integrations  cascade;
drop table if exists backup_jobs   cascade;
drop table if exists dr_plans      cascade;
drop table if exists app_users     cascade;
drop table if exists roles         cascade;
drop table if exists sites         cascade;
drop table if exists tenants       cascade;

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---- TENANTS ---------------------------------------------------------------
create table tenants (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  created_at timestamptz not null default now()
);

-- ---- SITES -----------------------------------------------------------------
create table sites (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  code        text not null,            -- record id shown in UI, e.g. ST-001
  site_code   text,                     -- short site code shown as "Kode", e.g. JKT-HQ
  name        text not null,
  address     text,
  city        text,
  tz          text not null default 'WIB (UTC+7)',
  lat         numeric(9,6),
  lon         numeric(9,6),
  asset_count int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_sites_updated before update on sites for each row execute function set_updated_at();
create index idx_sites_tenant on sites(tenant_id);

-- ---- ROLES -----------------------------------------------------------------
create table roles (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  name        text not null,
  description text,
  user_count  int not null default 0,
  color       text,
  created_at  timestamptz not null default now(),
  unique (tenant_id, name)
);
create index idx_roles_tenant on roles(tenant_id);

-- ---- APP USERS -------------------------------------------------------------
create table app_users (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  email      text not null,
  role       text not null,
  site       text not null default 'All Sites',
  status     text not null default 'active' check (status in ('active','inactive')),
  last_login timestamptz,
  mfa        boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_users_updated before update on app_users for each row execute function set_updated_at();
create index idx_users_tenant on app_users(tenant_id);

-- ---- IT ASSETS -------------------------------------------------------------
create table assets (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  type       text not null check (type in ('Router','Firewall','Switch','Server','AP')),
  vendor     text,
  model      text,
  ip         text,
  site       text,
  status     text not null check (status in ('active','down','saturated','underutil','discovered','decom')),
  lifecycle  text not null check (lifecycle in ('production','staging','eol')),
  util       int check (util between 0 and 100),
  seen       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_assets_updated before update on assets for each row execute function set_updated_at();
create index idx_assets_tenant on assets(tenant_id);

-- ---- VEHICLES --------------------------------------------------------------
create table vehicles (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  code          text not null,
  plate         text not null,
  type          text not null check (type in ('Pick-Up','Van','Sedan','Truk Ringan')),
  brand         text,
  model         text,
  driver        text,
  site          text,
  status        text not null check (status in ('moving','idle','offline')),
  fuel          int check (fuel between 0 and 100),
  mileage       int,
  engine_status text not null default 'OK' check (engine_status in ('OK','WARN','DTC')),
  last_service  date,
  next_service  date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_vehicles_updated before update on vehicles for each row execute function set_updated_at();
create index idx_vehicles_tenant on vehicles(tenant_id);

-- ---- TRIPS (owned by a vehicle) -------------------------------------------
create table trips (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  vehicle_id    uuid not null references vehicles(id) on delete cascade,
  code          text not null,
  trip_date     date not null,
  start_time    text,
  end_time      text,
  from_loc      text,
  to_loc        text,
  dist_km       numeric(8,1),
  fuel_l        numeric(8,1),
  duration_text text,
  status        text not null default 'selesai',
  created_at    timestamptz not null default now()
);
create index idx_trips_vehicle on trips(vehicle_id);
create index idx_trips_tenant on trips(tenant_id);

-- ---- TICKETS ---------------------------------------------------------------
create table tickets (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  code        text not null,
  priority    text not null check (priority in ('P0','P1','P2','P3')),
  status      text not null check (status in ('New','Acknowledged','Investigating','Resolved','Closed')),
  title       text not null,
  assignee    text,
  team        text,
  asset       text,
  site        text,
  created_at  timestamptz not null default now(),
  sla_due     timestamptz,
  sla_breach  boolean not null default false,
  module      text not null check (module in ('IT','Fleet','Lumora')),
  description text,
  updated_at  timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_tickets_updated before update on tickets for each row execute function set_updated_at();
create index idx_tickets_tenant on tickets(tenant_id);

create table ticket_timeline (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references tickets(id) on delete cascade,
  ts         timestamptz not null default now(),
  actor      text not null,
  action     text not null,
  type       text not null check (type in ('alert','system','state','comment')),
  created_at timestamptz not null default now()
);
create index idx_timeline_ticket on ticket_timeline(ticket_id);

-- ---- ALERT RULES + MAINTENANCE --------------------------------------------
create table alert_rules (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  code         text not null,
  name         text not null,
  scope        text not null default 'Semua Site',
  metric       text not null,
  comparator   text not null check (comparator in ('>','>=','<','<=','==','!=')),
  threshold    numeric not null,
  duration_min int not null default 0,
  severity     text not null check (severity in ('critical','warning','info')),
  channels     text[] not null default '{}',
  enabled      boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_rules_updated before update on alert_rules for each row execute function set_updated_at();
create index idx_rules_tenant on alert_rules(tenant_id);

create table maintenance_windows (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  scope      text not null default 'Semua Site',
  from_ts    timestamptz not null,
  to_ts      timestamptz not null,
  status     text not null check (status in ('upcoming','ongoing','completed')),
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create index idx_mw_tenant on maintenance_windows(tenant_id);

-- ---- INTEGRATIONS ----------------------------------------------------------
create table integrations (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  code        text not null,
  name        text not null,
  category    text not null,
  logo        text,
  description text,
  status      text not null check (status in ('connected','error','disconnected')),
  host        text,
  version     text,
  last_sync   text,
  metrics     text,
  color       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_integrations_updated before update on integrations for each row execute function set_updated_at();
create index idx_integrations_tenant on integrations(tenant_id);

-- ---- BACKUP JOBS + DR PLANS ------------------------------------------------
create table backup_jobs (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  target     text,
  type       text not null check (type in ('Config','Database','Log','VM','Data','Security')),
  schedule   text,
  size       text,
  duration   text,
  status     text not null check (status in ('success','failed','running')),
  last_run   text,
  next_run   text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_backup_updated before update on backup_jobs for each row execute function set_updated_at();
create index idx_backup_tenant on backup_jobs(tenant_id);

create table dr_plans (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  plan       text not null,
  rto        text,
  rpo        text,
  tier       int not null check (tier in (1,2,3)),
  tested     date,
  status     text not null check (status in ('ok','warn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_dr_updated before update on dr_plans for each row execute function set_updated_at();
create index idx_dr_tenant on dr_plans(tenant_id);

-- ---- SERVERS + APPS --------------------------------------------------------
create table servers (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  code       text not null,
  name       text not null,
  type       text not null check (type in ('Application','Database','Web')),
  os         text,
  ip         text,
  site       text,
  cpu        int check (cpu between 0 and 100),
  mem        int check (mem between 0 and 100),
  disk       int check (disk between 0 and 100),
  uptime     text,
  status     text not null check (status in ('up','warn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_servers_updated before update on servers for each row execute function set_updated_at();
create index idx_servers_tenant on servers(tenant_id);

create table apps (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  server     text,
  name       text not null,
  lang       text,
  status     text not null check (status in ('up','warn')),
  latency    text,
  rps        int,
  err        text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_apps_updated before update on apps for each row execute function set_updated_at();
create index idx_apps_tenant on apps(tenant_id);

-- ---- DRIVERS ---------------------------------------------------------------
create table drivers (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenants(id) on delete cascade,
  code             text not null,
  name             text not null,
  plate            text,
  route            text,
  score            int check (score between 0 and 100),
  speeding         int not null default 0,
  braking          int not null default 0,
  idle             int not null default 0,
  fuel_consumption text,
  distance         int not null default 0,
  status           text not null check (status in ('good','warn','poor')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (tenant_id, code)
);
create trigger trg_drivers_updated before update on drivers for each row execute function set_updated_at();
create index idx_drivers_tenant on drivers(tenant_id);

-- ============================================================================
-- ROW LEVEL SECURITY — PROTOTYPE MODE
-- RLS enabled on all tables with permissive policies (anon + authenticated full
-- access). Tenant isolation is enforced in the app query layer. Harden with
-- Supabase Auth + auth.uid()-scoped policies in the next phase.
-- ============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'tenants','sites','roles','app_users','assets','vehicles','trips',
    'tickets','ticket_timeline','alert_rules','maintenance_windows',
    'integrations','backup_jobs','dr_plans','servers','apps','drivers'
  ] loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists prototype_all on %I;', t);
    execute format(
      'create policy prototype_all on %I for all to anon, authenticated using (true) with check (true);', t
    );
  end loop;
end $$;
