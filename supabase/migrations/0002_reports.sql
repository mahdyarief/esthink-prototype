-- ============================================================================
-- AtlasOne — Reports table (Reports screen: generate + schedule + download)
-- Run in Supabase SQL Editor after 0001_schema.sql. Re-appliable.
-- ============================================================================

create table if not exists reports (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  code         text not null,
  name         text not null,
  module       text not null,                       -- 'IT Infrastructure' | 'Fleet & Vehicle' | 'Platform'
  period       text,
  format       text not null default 'PDF',         -- 'PDF' | 'XLSX' | 'CSV'
  size         text,
  status       text not null check (status in ('ready','generating','scheduled','failed')),
  schedule     text,                                -- 'Harian' | 'Mingguan' | 'Bulanan' | 'Kuartalan' | '—'
  generated_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (tenant_id, code)
);
create or replace trigger trg_reports_updated before update on reports for each row execute function set_updated_at();
create index if not exists idx_reports_tenant on reports(tenant_id);

-- Prototype-mode RLS (matches 0001)
alter table reports enable row level security;
drop policy if exists prototype_all on reports;
create policy prototype_all on reports for all to anon, authenticated using (true) with check (true);
