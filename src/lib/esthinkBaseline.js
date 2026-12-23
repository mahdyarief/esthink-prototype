esp.define("lib/esthinkBaseline.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.MIN_VISITORS = exports.MIN_ELIGIBLE_DAYS = exports.BASELINE_DAYS = void 0;
exports.activeBaseline = activeBaseline;
exports.endOf = exports.baselineFmt = void 0;
exports.evaluatePeriod = evaluatePeriod;
exports.fmtTgl = exports.fmtRange = void 0;
exports.loadBaselines = loadBaselines;
exports.setBaseline = setBaseline;
exports.yesterday = void 0;
var _esthinkData = require("./esthinkData");
// ============================================================================
// Baseline historis per outlet (PRD Benchmarking §6.9, disepakati 12 Nov 2026).
//
// Baseline TIDAK dideteksi otomatis dari "sumber lengkap & pemetaan selesai" —
// sistem tidak bisa tahu kamera yang belum didaftarkan. Org Admin memilih
// periode 28 hari yang sudah selesai; sistem hanya memvalidasi kelayakannya:
//   • minimal 20 dari 28 hari layak, dan
//   • total pengunjung periode ≥ 1.000 (ambang minimum KPI utama).
// Hari layak = data kamera pintu masuk dengan cakupan ≥ 95 % DAN batch POS
// hari itu Diterapkan/Sebagian.
//
// Yang disimpan komponennya (pengunjung, transaksi), bukan hanya rasionya,
// supaya baseline tetap terpakai bila definisi metrik utama berubah. Baseline
// beku: upload ulang POS lama tidak mengubahnya; mengganti = versi baru +
// alasan, versi lama tetap jadi riwayat.
//
// Prototype: kelayakan harian dibentuk deterministik dari kode outlet +
// tanggal, dan disimpan di localStorage.
// ============================================================================

const BASELINE_DAYS = exports.BASELINE_DAYS = 28;
const MIN_ELIGIBLE_DAYS = exports.MIN_ELIGIBLE_DAYS = 20;
const MIN_VISITORS = exports.MIN_VISITORS = 1000;
const KEY = 'esthink.baselines.v1';
/** Nilai tengah; larik kosong menjadi 0. */
function median(arr) {
  const s = arr.slice().sort((a, b) => a - b), n = s.length;
  if (!n) return 0;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
exports.median = median;
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00`);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const yesterday = () => addDays(iso(new Date()), -1);
exports.yesterday = yesterday;
const endOf = start => addDays(start, BASELINE_DAYS - 1);
exports.endOf = endOf;
const fmtTgl = s => new Date(`${s}T00:00:00`).toLocaleDateString('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});
exports.fmtTgl = fmtTgl;
const fmtRange = (a, b) => `${fmtTgl(a)} – ${fmtTgl(b)}`;
exports.fmtRange = fmtRange;
function hash(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Avalanche akhir — tanpa ini tanggal berurutan menghasilkan nilai yang
  // berdekatan, sehingga hari "tidak layak" menumpuk berturut-turut.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Nilai metrik utama "dasar" outlet — dipakai hanya untuk membentuk angka
// baseline prototype yang masuk akal (sedikit di bawah nilai sekarang).
function baseValue(outletId) {
  const r = [..._esthinkData.BENCHMARK, ..._esthinkData.BENCHMARK_FNB].find(x => x.id === outletId);
  return r?.prev ?? null;
}

/** Kelayakan tiap hari pada periode 28 hari mulai `start`. */
function evaluatePeriod(outlet, start) {
  const days = [];
  let visitors = 0;
  // Outlet yang kameranya belum dipetakan (status Setup, kualitas insufficient)
  // hampir pasti gagal — memang itu tujuannya: baseline tidak boleh terbentuk
  // dari periode yang datanya belum utuh.
  const weak = outlet.status === 'setup' || outlet.quality === 'insufficient';
  for (let i = 0; i < BASELINE_DAYS; i++) {
    const date = addDays(start, i);
    const r = hash(`${outlet.id}|${date}`);
    let reason = null;
    if (outlet.openedAt && date < outlet.openedAt) reason = 'Outlet belum beroperasi';else if (weak && r < 0.7) reason = 'Kamera pintu masuk belum dipetakan';else if (r < 0.07) reason = 'Batch POS belum diimpor';else if (r < 0.12) reason = `Cakupan kamera ${80 + Math.floor(r * 100)}%`;
    const v = reason === 'Outlet belum beroperasi' ? 0 : Math.round(35 + hash(`${date}|${outlet.code}`) * 90);
    if (!reason) visitors += v;
    days.push({
      date,
      ok: !reason,
      reason
    });
  }
  const eligible = days.filter(d => d.ok).length;
  const end = endOf(start);
  const problems = [];
  if (end > yesterday()) problems.push(`Periode harus sudah selesai — paling akhir berakhir ${fmtTgl(yesterday())}`);
  if (eligible < MIN_ELIGIBLE_DAYS) problems.push(`Baru ${eligible} dari ${BASELINE_DAYS} hari layak (minimal ${MIN_ELIGIBLE_DAYS})`);
  if (visitors < MIN_VISITORS) problems.push(`Total pengunjung ${visitors.toLocaleString('id-ID')} — minimal ${MIN_VISITORS.toLocaleString('id-ID')}`);
  return {
    start,
    end,
    days,
    eligible,
    visitors,
    ok: problems.length === 0,
    problems
  };
}

// ── Penyimpanan ────────────────────────────────────────────────────────────
// Seed: tiga outlet sudah punya baseline, sisanya belum — supaya layar
// Benchmarking menunjukkan kedua keadaan.
const SEED = {
  'OUT-01': [{
    v: 1,
    start: '2026-09-01',
    by: 'Org Admin',
    at: '2026-10-02 09:14',
    reason: 'Penetapan awal'
  }],
  'OUT-02': [{
    v: 1,
    start: '2026-09-01',
    by: 'Org Admin',
    at: '2026-10-02 09:14',
    reason: 'Penetapan awal'
  }],
  'OUT-04': [{
    v: 1,
    start: '2026-09-08',
    by: 'Org Admin',
    at: '2026-10-07 13:40',
    reason: 'Penetapan awal'
  }]
};
function withValues(id, list) {
  const base = baseValue(id);
  return list.map(x => {
    if (x.value !== undefined) return x;
    const o = _esthinkData.OUTLETS.find(y => y.id === id);
    const ev = o ? evaluatePeriod(o, x.start) : {
      visitors: 0,
      eligible: 0
    };
    const value = base == null ? null : Number((base * (0.97 + hash(`${id}|${x.start}`) * 0.06)).toFixed(4));
    return {
      ...x,
      end: endOf(x.start),
      eligible: ev.eligible,
      visitors: ev.visitors,
      value
    };
  });
}
function loadBaselines() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY));
  } catch {/* abaikan */}
  const raw = saved || SEED;
  return Object.fromEntries(Object.entries(raw).map(([id, list]) => [id, withValues(id, list)]));
}
function save(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {/* abaikan */}
}

/** Versi baseline aktif (terbaru) sebuah outlet, atau null. */
function activeBaseline(outletId, all = loadBaselines()) {
  const list = all[outletId] || [];
  return list.length ? list[list.length - 1] : null;
}

/** Simpan versi baru. Mengembalikan objek seluruh baseline yang baru. */
function setBaseline(outlet, start, {
  by = 'Org Admin',
  reason = ''
} = {}) {
  const all = loadBaselines();
  const list = all[outlet.id] || [];
  const now = new Date();
  const at = `${iso(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const next = withValues(outlet.id, [{
    v: list.length + 1,
    start,
    by,
    at,
    reason: reason || 'Penetapan awal'
  }])[0];
  const updated = {
    ...all,
    [outlet.id]: [...list, next]
  };
  save(updated);
  return updated;
}

/** Label metrik utama baseline mengikuti domain outlet. */
const baselineFmt = (outlet, v) => {
  if (v == null) return '—';
  return (0, _esthinkData.formatDomain)(outlet.format) === 'retail' ? `${v.toLocaleString('id-ID', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1
  })}%` : v.toLocaleString('id-ID', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2
  });
};
exports.baselineFmt = baselineFmt;
});
