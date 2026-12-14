-- ============================================================================
-- AtlasOne — Master Kontrak SLA (IT Infrastructure)
-- Menyiapkan sla_contracts supaya bisa dikelola lewat layar Settings ▸ Kontrak
-- SLA, dan supaya perhitungannya mengikuti PRD v2.3.
--
--   FR-IT-014     availability dihitung per perangkat, tautan, lokasi, atau
--                 service; laporan menyebut periode dan kelengkapan data.
--   FIN-L1-IT-01  Availability = (Scheduled Time − Qualified Downtime) / Scheduled Time × 100
--   FIN-L2-IT-04  Eksposur     = (Target SLA − Proyeksi EOP) × Faktor Penalti Kontrak
--
-- Jalankan SETELAH 0004. Aman diulang.
-- ============================================================================

-- ── Cakupan: objek yang availability-nya diukur (FR-IT-014) ────────────────
-- Tanpa ini kontrak hanya berupa teks nama layanan, dan tidak ada apa pun yang
-- bisa dihitung oleh mesin availability.
alter table sla_contracts add column if not exists scope_type text not null default 'service';
alter table sla_contracts add column if not exists scope_ref  text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sla_contracts_scope_type_check') then
    alter table sla_contracts
      add constraint sla_contracts_scope_type_check
      check (scope_type in ('device', 'link', 'location', 'service'));
  end if;
end $$;

-- ── Periode pengukuran ─────────────────────────────────────────────────────
-- PRD mewajibkan laporan menyebut periode yang masuk dan yang dikecualikan,
-- serta menampilkan periode di samping proyeksi akhir periode.
alter table sla_contracts add column if not exists period_start date;
alter table sla_contracts add column if not exists period_end   date;

-- ── Maintenance window — satu-satunya fakta yang dikonfigurasi ─────────────
-- PRD menaruh Scheduled Time & pengecualian maintenance window di Configuration
-- (FR-SPF-014). Sisanya dihitung, bukan diisi.
alter table sla_contracts add column if not exists maintenance_hours numeric not null default 0;

-- ── Kolom turunan — JANGAN diisi dari form ─────────────────────────────────
-- Ketiganya dihitung di lib/finance.js:
--   scheduled_hours       = jam kalender periode − maintenance_hours
--   downtime_hours        = Σ jam downtime_events aset ini dalam periode,
--                           tidak termasuk yang planned
--   data_completeness_pct = cakupan data monitoring pada periode
-- Kolomnya disediakan agar hasil hitung dapat dibekukan saat periode ditutup,
-- bukan sebagai isian pengguna.
alter table sla_contracts add column if not exists scheduled_hours numeric;
alter table sla_contracts add column if not exists downtime_hours  numeric;
alter table sla_contracts add column if not exists data_completeness_pct numeric;

-- ── Sumber Qualified Downtime ──────────────────────────────────────────────
-- Tanpa penanda ini, maintenance terjadwal ikut menurunkan availability dan
-- ikut dihitung sebagai kerugian di Dampak Downtime.
alter table downtime_events add column if not exists planned boolean not null default false;
create index if not exists idx_downtime_asset_month on downtime_events(tenant_id, asset_code, month);

-- ── Faktor penalti kontrak ─────────────────────────────────────────────────
-- Dinyatakan per SATU persen di bawah target, mengikuti istilah PRD
-- ("Faktor Penalti Kontrak"). Kolom lama penalty_per_tenth_idr dibiarkan demi
-- kompatibilitas; aplikasi mengonversinya dengan mengalikan sepuluh.
alter table sla_contracts add column if not exists penalty_factor_idr bigint;

update sla_contracts
   set penalty_factor_idr = penalty_per_tenth_idr * 10
 where penalty_factor_idr is null
   and penalty_per_tenth_idr is not null;

-- ── Modul pemilik kontrak ──────────────────────────────────────────────────
-- Dashboard Finansial dipisah per modul. PRD baru menempatkan SLA Penalty
-- Exposure di domain IT (FIN-L2-IT-04), jadi default 'it'.
alter table sla_contracts add column if not exists module text not null default 'it';

create index if not exists idx_sla_tenant_module on sla_contracts(tenant_id, module);
create index if not exists idx_sla_tenant_scope  on sla_contracts(tenant_id, scope_type, scope_ref);

-- Catatan ke pengembang berikutnya:
--  • penalty_idr dari 0001 dan penalty_cap_idr dari 0004 tidak dipakai layar
--    ini. Batas penalti tidak disebut PRD v2.3 dan menunggu konfirmasi klien.
--  • actual_pct dan projected_pct dipertahankan hanya untuk kontrak lama yang
--    belum punya fakta mentah. Kontrak baru mengisi scheduled_hours dan
--    downtime_hours, lalu keduanya dihitung di lib/finance.js.
