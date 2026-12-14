esp.define("lib/downtime.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.DOWNTIME_METRICS = void 0;
exports.downtimeFromAlerts = downtimeFromAlerts;
exports.loadSlaInputs = loadSlaInputs;
exports.mergeDowntime = mergeDowntime;
var _api = require("./api");
// ============================================================================
// Sumber Qualified Downtime untuk Kontrak SLA (IT Infrastructure).
//
// PRD v2.3 FIN-L1-IT-01: Qualified Downtime berasal dari StateEvent perangkat
// (Event & Telemetry Service, FR-IT-004). Di prototipe, StateEvent itu adalah
// alert `device_unreachable` di Alert Center — yang punya waktu mulai dan
// selesai. Sebelumnya hitungan SLA hanya membaca tabel downtime_events, yang
// tidak punya layar input dan hanya terisi dari seed.
//
// Aturan penggabungan:
//   1. Alert availability yang menunjuk aset di Asset Registry (asset_code)
//      diubah menjadi kejadian downtime, dipecah per bulan kalender.
//      Alert yang masih firing/ack dihitung sampai tanggal acuan.
//   2. Baris downtime_events yang menyebut alert_code sama dianggap salinan
//      alert itu dan dibuang — alert yang menang, karena waktunya presisi.
//   3. Baris downtime_events lain (input manual/impor) tetap dipakai apa adanya.
//
// Alert tanpa asset_code (perangkat yang belum terdaftar di registry) tidak
// dihitung: tidak ada kontrak yang bisa menunjuknya.
// ============================================================================

/** Metrik alert yang berarti perangkat TIDAK TERSEDIA (bukan sekadar degradasi). */
const DOWNTIME_METRICS = exports.DOWNTIME_METRICS = ['device_unreachable'];
const HOUR = 3600000;
const ymOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const toDate = v => v ? new Date(String(v).replace(' ', 'T')) : null;

/**
 * Ubah alert availability menjadi kejadian downtime, satu baris per bulan
 * yang dilaluinya. Setiap baris membawa started_at/ended_at miliknya sendiri
 * supaya hitungan SLA bisa memotongnya tepat pada batas periode kontrak.
 */
function downtimeFromAlerts(alerts = [], asOf = new Date()) {
  const out = [];
  const cap = asOf.getTime();
  for (const a of alerts) {
    if (!a?.asset_code || !DOWNTIME_METRICS.includes(a.metric)) continue;
    const s = toDate(a.started_at);
    if (!s || isNaN(s) || s.getTime() >= cap) continue;
    const r = toDate(a.resolved_at);
    const endMs = Math.min(r && !isNaN(r) ? r.getTime() : cap, cap);
    if (endMs <= s.getTime()) continue;

    // Pecah per bulan kalender (waktu lokal), sama dengan kolom `month`.
    let cur = s.getTime();
    while (cur < endMs) {
      const d = new Date(cur);
      const nextMonth = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      const segEnd = Math.min(endMs, nextMonth);
      out.push({
        id: `alert:${a.code}:${ymOf(d)}`,
        source: 'alert',
        alert_code: a.code,
        asset_code: a.asset_code,
        month: ymOf(d),
        started_at: new Date(cur).toISOString(),
        ended_at: new Date(segEnd).toISOString(),
        hours: (segEnd - cur) / HOUR,
        planned: !!a.planned,
        ongoing: !r,
        cause: `${a.device || a.asset_code} tidak terjangkau (${a.code})`
      });
      cur = segEnd;
    }
  }
  return out;
}

/** Gabungkan downtime_events dengan turunan alert tanpa menghitung ganda. */
function mergeDowntime(stored = [], fromAlerts = []) {
  const covered = new Set(fromAlerts.map(e => e.alert_code));
  const kept = stored.filter(e => !(e.alert_code && covered.has(e.alert_code))).map(e => ({
    source: 'manual',
    ...e
  }));
  return [...kept, ...fromAlerts];
}

/**
 * Muat semua masukan hitung SLA untuk satu tenant:
 *   events  — qualified downtime gabungan (alert + downtime_events)
 *   windows — Maintenance Window (sumber periode yang dikecualikan)
 * Kalau salah satu tabel gagal dimuat, sisanya tetap dipakai — layar SLA
 * menandai kelengkapan data, bukan berhenti total. Bila Maintenance Window
 * gagal dimuat, windows = null sehingga hitungan jatuh ke angka jam lama.
 */
async function loadSlaInputs(tenantId, asOf = new Date()) {
  const [stored, alerts, windows] = await Promise.all([_api.DowntimeEvents.list(tenantId).catch(() => []), _api.DeviceAlerts.list(tenantId).catch(() => []), _api.Maintenance.list(tenantId).catch(() => null)]);
  return {
    events: mergeDowntime(stored ?? [], downtimeFromAlerts(alerts ?? [], asOf)),
    windows
  };
}
});
