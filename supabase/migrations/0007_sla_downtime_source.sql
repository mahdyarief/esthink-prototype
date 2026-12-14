-- ============================================================================
-- AtlasOne — Sumber Qualified Downtime untuk Kontrak SLA (IT Infrastructure)
--
-- PRD v2.3 FIN-L1-IT-01: Qualified Downtime berasal dari StateEvent perangkat
-- (FR-IT-004). Di prototipe StateEvent itu = alert `device_unreachable`.
-- Hitungan dilakukan di src/lib/downtime.js + lib/finance.js (slaFacts):
--   • alert device_unreachable ber-asset_code → kejadian downtime, dipecah per
--     bulan, dipotong tepat di batas periode kontrak; yang masih firing/ack
--     dihitung sampai tanggal acuan;
--   • downtime_events tetap dipakai untuk input manual/impor; baris yang
--     menyebut alert_code sama dibuang agar tidak terhitung dua kali.
--
-- Jalankan SETELAH 0006. Aman diulang.
-- ============================================================================

-- ── device_alerts: kolom yang sudah dipakai layar tetapi belum ada di skema ──
-- Alert Center, Ops Wallboard, dan data mock sudah memakai kolom-kolom ini.
alter table device_alerts add column if not exists rule_code   text;
alter table device_alerts add column if not exists asset_code  text;   -- kunci ke Asset Registry
alter table device_alerts add column if not exists started_at  timestamptz;
alter table device_alerts add column if not exists resolved_at timestamptz;
alter table device_alerts add column if not exists planned     boolean not null default false;

-- Alert lama tanpa started_at: pakai ts sebagai perkiraan awal kejadian.
update device_alerts set started_at = ts where started_at is null;

create index if not exists idx_devalerts_asset_metric
  on device_alerts(tenant_id, asset_code, metric, started_at);

-- ── downtime_events: asal baris & waktu presisi ────────────────────────────
alter table downtime_events add column if not exists source     text not null default 'manual';
alter table downtime_events add column if not exists alert_code text;   -- diisi bila baris ini salinan alert
alter table downtime_events add column if not exists started_at timestamptz;
alter table downtime_events add column if not exists ended_at   timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'downtime_events_source_check') then
    alter table downtime_events
      add constraint downtime_events_source_check check (source in ('manual', 'import', 'alert'));
  end if;
end $$;

create index if not exists idx_downtime_alert on downtime_events(tenant_id, alert_code);

-- ── maintenance_windows: target aset & modul ───────────────────────────────
-- Sumber "periode yang dikecualikan" kontrak SLA (FR-IT-014, FR-SPF-014).
-- Window berlaku untuk kontrak bila module = 'IT' dan target_code = aset
-- kontrak, atau target_code kosong (= semua aset IT). Layar Alert Rules sudah
-- memakai kolom-kolom ini; skema 0001 belum memilikinya.
alter table maintenance_windows add column if not exists module          text;
alter table maintenance_windows add column if not exists target_code     text;
alter table maintenance_windows add column if not exists budget_idr      bigint;
alter table maintenance_windows add column if not exists actual_cost_idr bigint;
alter table maintenance_windows add column if not exists done_at         date;

-- Baris lama: scope 'Armada' = kendaraan, selain itu pekerjaan IT.
update maintenance_windows
   set module = case when scope = 'Armada' then 'FLEET' else 'IT' end
 where module is null;

create index if not exists idx_mw_target on maintenance_windows(tenant_id, module, target_code, from_ts);

-- Kolom sla_contracts.maintenance_hours (0006) kini hanya cadangan untuk
-- kontrak lama yang belum punya window; layar tidak lagi mengisinya.

-- Catatan ke pengembang berikutnya:
--  • Dampak Downtime (FIN-L1-GEN-02) BELUM memakai turunan alert, karena alert
--    tidak membawa kritikalitas aset untuk memilih tarif. Saat disambungkan,
--    ambil kritikalitas dari asset_financials/Asset Registry per asset_code.
--  • Cakupan link/lokasi/service (FR-IT-014) butuh metrik lain (mis.
--    interface_status) — belum termasuk DOWNTIME_METRICS.

