esp.define("lib/finance.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.USEFUL_LIFE_MONTHS = exports.SLA_RISK_MED_GAP = exports.SLA_PROJECTION_METHOD = exports.SLA_COMPLETENESS_MIN = exports.SEVERITY_LABEL = exports.QUALITY = exports.FLEET_DEFAULTS = exports.DEPRECIATION_METHODS = exports.DEFAULT_USEFUL_LIFE = exports.DEFAULT_TARGET_UTIL_PCT = exports.DEFAULT_SETTINGS = exports.DEFAULT_ASSET_LIFE = exports.ASSET_TYPES_FINANCE = void 0;
exports.asOfPeriod = asOfPeriod;
exports.assetAgeMonths = assetAgeMonths;
exports.assetBookValue = assetBookValue;
exports.assetLifePolicy = assetLifePolicy;
exports.computeCfo = computeCfo;
exports.computeFleet = computeFleet;
exports.computeFleetFinance = computeFleetFinance;
exports.computeItFinance = computeItFinance;
exports.downtimeLoss = downtimeLoss;
exports.downtimeRate = downtimeRate;
exports.excursionSeverity = excursionSeverity;
exports.idr = void 0;
exports.idrShort = idrShort;
exports.isInactive = isInactive;
exports.periodeOptions = periodeOptions;
exports.slaAvailability = slaAvailability;
exports.slaElapsedFraction = slaElapsedFraction;
exports.slaExclusionsFor = slaExclusionsFor;
exports.slaFacts = slaFacts;
exports.slaOverall = slaOverall;
exports.slaPenalty = slaPenalty;
exports.slaProjected = slaProjected;
exports.slaRisk = slaRisk;
exports.slaSufficient = void 0;
exports.usefulLifeMonths = usefulLifeMonths;
exports.vehicleBookValue = vehicleBookValue;
exports.withBookValue = withBookValue;
exports.withSlaFacts = void 0;
// ============================================================================
// AtlasOne — Financial computation engine
// Single source of truth for every IDR figure shown on the Dashboard Finansial,
// Fleet Financial Intelligence, and the Dashboard sunk-cost widget.
//
// Nothing here is hardcoded: each metric is DERIVED from
//   • rate settings  (finance_settings — fuel price, downtime value, WACC, …)
//   • base facts      (asset_financials, downtime_events, sla_contracts,
//                      fleet_financials)
// Change a rate or a fact and every screen recomputes.
// ============================================================================

// Sensible fallbacks if a tenant has no finance_settings row yet.
const DEFAULT_SETTINGS = exports.DEFAULT_SETTINGS = {
  fuel_price_idr: 13500,
  toll_idr_per_trip: 0,
  downtime_rate_crit_idr: 18000000,
  downtime_rate_high_idr: 6000000,
  downtime_rate_norm_idr: 1500000,
  idle_wacc_pct: 10.0,
  mttr_target_hours: 2.0,
  mttr_actual_hours: 4.2,
  mttr_incidents_mtd: 0,
  mttr_cost_idr_per_hour: 9500000,
  idle_threshold_days: 30
};

// Rp per hour of downtime for a given criticality tier.
function downtimeRate(settings, criticality) {
  const s = settings || DEFAULT_SETTINGS;
  if (criticality === 'critical') return Number(s.downtime_rate_crit_idr);
  if (criticality === 'high') return Number(s.downtime_rate_high_idr);
  return Number(s.downtime_rate_norm_idr);
}

// Loss for one downtime event = hours × tier rate.
function downtimeLoss(settings, ev) {
  return Math.round(Number(ev.hours || 0) * downtimeRate(settings, ev.criticality));
}

// ── SLA (IT) — mengikuti PRD v2.3 ───────────────────────────────────────────
// FIN-L1-IT-01  Availability = (Scheduled Time − Qualified Downtime) / Scheduled Time × 100
// FIN-L2-IT-04  SLA Penalty Exposure = (Target SLA − Proyeksi SLA EOP) × Faktor Penalti Kontrak
//
// Dua hal yang dituntut PRD dan mudah keliru saat dibangun ulang:
//   1. Capaian dan proyeksi adalah HASIL HITUNG dari data monitoring, bukan
//      angka yang diketik admin. Yang dikonfigurasi hanya target dan faktor
//      penalti kontrak.
//   2. Scheduled Time sudah dikurangi maintenance window. Downtime terencana
//      bukan Qualified Downtime, jadi tidak boleh menurunkan availability.

/**
 * Tanggal acuan finansial = AKHIR BULAN periode yang dipilih.
 *
 * Depresiasi dibukukan per bulan penuh, jadi posisi "per hari ini" tidak pernah
 * ada di pembukuan mana pun. Tim finance merekonsiliasi dengan posisi akhir
 * bulan — kalau layar memakai hari ini sementara laporan memakai akhir bulan,
 * keduanya tidak akan pernah cocok dan tiap bulan akan dilaporkan sebagai bug.
 *
 * @param ym periode 'YYYY-MM'. Kosong = bulan berjalan.
 */
function asOfPeriod(ym) {
  const now = new Date();
  const [y, m] = ym && /^\d{4}-\d{2}$/.test(ym) ? ym.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1];
  return new Date(y, m, 0, 23, 59, 59); // hari ke-0 bulan berikutnya = akhir bulan ini
}

/** Daftar periode untuk pemilih: n bulan terakhir, terbaru di depan. */
function periodeOptions(n = 12, now = new Date()) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric'
      })
    });
  }
  return out;
}

/** Label metode proyeksi — PRD mewajibkan metodenya ditampilkan di layar. */
const SLA_PROJECTION_METHOD = exports.SLA_PROJECTION_METHOD = 'Laju downtime berjalan diteruskan sampai akhir periode';

/**
 * Hari ke-berapa sejak epoch, tanpa jam dan tanpa zona waktu.
 *
 * Periode kontrak dihitung dalam HARI. Kalau dicampur dengan jam, selisih zona
 * waktu menggeser bagian periode yang dianggap sudah berjalan, dan hasilnya
 * berbeda tipis dari perhitungan manual di kertas kerja.
 */
const dayNum = v => {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Math.floor(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()) / 86400000);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
};

/**
 * Berapa bagian periode yang sudah berjalan (0..1). null bila periode tak jelas.
 *
 * Tanggal selesai INKLUSIF: kontrak 1–31 Mei berarti 31 hari, dan hari tanggal
 * acuan dihitung sudah berjalan (tanggal acuan bawaan = akhir hari, 23:59:59).
 */
function slaElapsedFraction(c, asOf = new Date()) {
  const a = dayNum(c?.period_start);
  const b = dayNum(c?.period_end);
  const now = dayNum(asOf);
  if (a == null || b == null || now == null || !(b >= a)) return null;
  const total = b - a + 1;
  if (now < a) return 0;
  if (now >= b) return 1;
  return (now - a + 1) / total;
}
const MONTH_OF = v => String(v || '').slice(0, 7);
// Tanggal lokal YYYY-MM-DD. toISOString() memakai UTC, jadi tanggal acuan
// 31 Mei 23:59 WIB terbaca 31 Mei, tetapi 1 Juni 00:30 WIB terbaca 31 Mei.
const localYmd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Batas periode kontrak dalam milidetik (waktu lokal): awal hari pertama s.d.
// akhir hari terakhir (tanggal selesai inklusif).
function periodBounds(c) {
  const [ys, ms, ds] = String(c.period_start).slice(0, 10).split('-').map(Number);
  const [ye, me, de] = String(c.period_end).slice(0, 10).split('-').map(Number);
  return {
    start: new Date(ys, ms - 1, ds).getTime(),
    end: new Date(ye, me - 1, de + 1).getTime()
  };
}
const MW_MODULE = m => m?.module || (m?.scope === 'Armada' ? 'FLEET' : 'IT');

/**
 * Periode yang DIKECUALIKAN dari kontrak (FR-IT-014: laporan menampilkan
 * periode yang dikecualikan; FR-SPF-014: maintenance window).
 *
 * Sumbernya Maintenance Window di Settings ▸ Alert Rules — bukan angka jam yang
 * diketik di kontrak. Window berlaku untuk kontrak bila modulnya IT dan
 * targetnya aset kontrak itu, atau targetnya kosong (= semua aset IT).
 * Window dipotong pada batas periode kontrak, lalu window yang saling
 * bertumpuk digabung supaya jam yang sama tidak dikurangkan dua kali.
 *
 * Window yang belum terjadi tetap dihitung: maintenance terjadwal sudah
 * disepakati tidak masuk jam layanan, dan proyeksi akhir periode memakainya.
 *
 * Mengembalikan { periods: [...], intervals: [[s,e],...] (sudah digabung), hours }.
 */
function slaExclusionsFor(c, windows = []) {
  if (!c?.period_start || !c?.period_end) return {
    periods: [],
    intervals: [],
    hours: 0
  };
  const {
    start,
    end
  } = periodBounds(c);
  const periods = [];
  for (const w of windows) {
    if (MW_MODULE(w) !== 'IT') continue;
    if (w.target_code && w.target_code !== c.scope_ref) continue;
    const s = Math.max(new Date(w.from_ts).getTime(), start);
    const t = Math.min(new Date(w.to_ts).getTime(), end);
    if (!(t > s)) continue;
    periods.push({
      code: w.code,
      name: w.name,
      from: new Date(s).toISOString(),
      to: new Date(t).toISOString(),
      hours: (t - s) / 3600000,
      scope: w.target_code ? 'aset' : 'semua aset IT',
      status: w.status || null
    });
  }
  periods.sort((x, y) => x.from.localeCompare(y.from));
  const intervals = [];
  for (const p of periods) {
    const s = new Date(p.from).getTime(),
      t = new Date(p.to).getTime();
    const last = intervals[intervals.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], t);else intervals.push([s, t]);
  }
  const hours = intervals.reduce((n, [s, t]) => n + (t - s) / 3600000, 0);
  return {
    periods,
    intervals,
    hours
  };
}

// Jam irisan [s,t] dengan daftar interval (yang sudah digabung).
const overlapHours = (s, t, intervals) => intervals.reduce((n, [a, b]) => n + Math.max(0, Math.min(t, b) - Math.max(s, a)), 0) / 3600000;

/**
 * Fakta mentah satu kontrak, DIHITUNG — bukan diketik.
 *
 *   Scheduled Time    = jam kalender dalam periode − periode yang dikecualikan
 *   Qualified Downtime= Σ jam kejadian downtime aset itu di dalam periode,
 *                       TIDAK termasuk downtime terencana dan TIDAK termasuk
 *                       bagian yang jatuh di dalam periode dikecualikan
 *   Kelengkapan Data  = bagian periode berjalan yang datanya sudah tercatat
 *
 * `windows` = daftar Maintenance Window tenant. Bila tidak diberikan (null),
 * jam pengecualian jatuh ke kolom lama maintenance_hours dan ditandai "tanpa
 * rincian periode", supaya kontrak lama tetap terhitung.
 *
 * Mengembalikan null bila periodenya belum ditentukan, supaya kontrak lama yang
 * belum dipetakan tetap memakai kolom capaian lamanya dan angka yang sudah
 * tampil di dashboard tidak berubah.
 */
function slaFacts(c, events = [], asOf = new Date(), windows = null) {
  const a = dayNum(c?.period_start);
  const b = dayNum(c?.period_end);
  if (a == null || b == null || !(b >= a)) return null;

  // Periode dikecualikan: dari Maintenance Window bila ada; kalau tidak ada
  // satu pun window yang mengenai kontrak ini, pakai angka lama (tanpa rincian).
  const ex = slaExclusionsFor(c, windows || []);
  const legacyHours = Math.max(0, Number(c?.maintenance_hours || 0));
  const useLegacy = ex.periods.length === 0 && legacyHours > 0;
  const excludedHours = useLegacy ? legacyHours : ex.hours;

  // Tanggal selesai inklusif — kontrak 1–31 Mei = 31 hari = 744 jam.
  const scheduled = Math.max(0, (b - a + 1) * 24 - excludedHours);
  const mStart = MONTH_OF(c.period_start);
  const mEnd = MONTH_OF(c.period_end);
  const mNow = MONTH_OF(localYmd(asOf));
  const inPeriod = m => m >= mStart && m <= mEnd && m <= mNow;

  // Kejadian yang punya jam mulai/selesai (turunan alert) dipotong pada batas
  // periode dan tanggal acuan, lalu dikurangi bagian yang jatuh di dalam periode
  // dikecualikan. Kejadian tanpa jam (input manual per bulan) memakai
  // kecocokan bulan dan tidak bisa dipotong.
  const pb = periodBounds(c);
  const winStart = pb.start;
  const winEnd = Math.min(pb.end, asOf.getTime());
  const hoursIn = e => {
    if (e.started_at && e.ended_at) {
      const s = Math.max(new Date(e.started_at).getTime(), winStart);
      const t = Math.min(new Date(e.ended_at).getTime(), winEnd);
      if (!(t > s)) return 0;
      return (t - s) / 3600000 - overlapHours(s, t, ex.intervals);
    }
    return inPeriod(MONTH_OF(e.month)) ? Number(e.hours || 0) : 0;
  };

  // Hanya kejadian milik aset kontrak ini. Kejadian yang tidak menyebut aset
  // sengaja diabaikan — menghitungnya berarti membebankan gangguan milik aset
  // lain ke kontrak ini.
  const mine = events.filter(e => e.asset_code && c.scope_ref && e.asset_code === c.scope_ref).map(e => ({
    ...e,
    _h: hoursIn(e)
  })).filter(e => e._h > 0);
  const downtime = mine.filter(e => !e.planned).reduce((t, e) => t + e._h, 0);

  // Kelengkapan: bulan berjalan dianggap tercatat bila datanya sudah mencapai
  // bulan itu. Di produksi angka ini datang dari cakupan layanan monitoring.
  const monthsElapsed = [];
  for (let y = +mStart.slice(0, 4), mo = +mStart.slice(5, 7);; mo++) {
    if (mo > 12) {
      mo = 1;
      y++;
    }
    const key = `${y}-${String(mo).padStart(2, '0')}`;
    if (key > mEnd || key > mNow) break;
    monthsElapsed.push(key);
  }
  const latest = events.reduce((mx, e) => MONTH_OF(e.month) > mx ? MONTH_OF(e.month) : mx, '');
  const covered = monthsElapsed.filter(m => latest && m <= latest).length;
  const completeness = monthsElapsed.length ? covered / monthsElapsed.length * 100 : null;
  return {
    scheduled_hours: scheduled,
    downtime_hours: downtime,
    // Periode dikecualikan. excluded_source: 'window' (rincian dari Maintenance
    // Window), 'legacy' (angka jam lama tanpa rincian), atau 'none'.
    excluded_hours: excludedHours,
    excluded_periods: useLegacy ? [] : ex.periods,
    excluded_source: useLegacy ? 'legacy' : ex.periods.length ? 'window' : 'none',
    data_completeness_pct: completeness,
    event_count: mine.length,
    planned_count: mine.filter(e => e.planned).length,
    // Berapa kejadian yang berasal dari alert monitoring vs input manual —
    // ditampilkan supaya pembaca tahu angka availability bersumber dari mana.
    alert_event_count: mine.filter(e => e.source === 'alert').length,
    ongoing_count: mine.filter(e => e.ongoing).length
  };
}

/** Gabungkan kontrak dengan fakta hitungnya. Kontrak tanpa periode dibiarkan apa adanya. */
const withSlaFacts = (c, events, asOf, windows = null) => {
  const f = slaFacts(c, events, asOf, windows);
  return f ? {
    ...c,
    ...f
  } : c;
};

/** Availability berjalan. Jatuh ke kolom lama bila fakta mentahnya belum ada. */
exports.withSlaFacts = withSlaFacts;
function slaAvailability(c) {
  const sched = Number(c?.scheduled_hours || 0);
  if (sched <= 0) return c?.actual_pct == null ? null : Number(c.actual_pct);
  const down = Math.max(0, Number(c?.downtime_hours || 0));
  // Tidak dibulatkan di sini. Pembulatan hanya untuk tampilan, supaya eksposur
  // yang dihitung dari angka ini sama persis dengan kertas kerja.
  return (sched - Math.min(down, sched)) / sched * 100;
}

/**
 * Proyeksi availability akhir periode.
 * Downtime yang sudah terjadi diteruskan dengan laju yang sama sampai periode
 * berakhir. Periode yang belum berjalan tidak bisa diproyeksikan, jadi nilainya
 * jatuh ke availability berjalan.
 */
function slaProjected(c, asOf = new Date()) {
  const sched = Number(c?.scheduled_hours || 0);
  if (sched <= 0) return c?.projected_pct != null ? Number(c.projected_pct) : slaAvailability(c);
  const frac = slaElapsedFraction(c, asOf);
  if (!frac) return slaAvailability(c);
  const down = Math.max(0, Number(c?.downtime_hours || 0));
  const projDown = Math.min(sched, down / frac);
  return (sched - projDown) / sched * 100;
}

/**
 * Eksposur penalti satu kontrak (FIN-L2-IT-04). Nol bila proyeksi sudah
 * mencapai target.
 *
 * Faktor penalti dinyatakan per SATU persen, mengikuti istilah PRD. Kontrak
 * lama yang masih menyimpan tarif per sepersepuluh persen dikonversi di sini
 * supaya angka yang sudah tampil di dashboard tidak berubah.
 */
function slaPenalty(c, asOf = new Date()) {
  const target = Number(c?.target_pct || 0);
  const projected = slaProjected(c, asOf);
  if (projected == null) return 0;
  const gap = target - projected;
  if (gap <= 0) return 0;
  const factor = c?.penalty_factor_idr != null ? Number(c.penalty_factor_idr) : Number(c?.penalty_per_tenth_idr || 0) * 10;
  return Math.round(gap * factor);
}

/**
 * Kelengkapan data — PRD menuntut laporan SLA menyebutkan seberapa lengkap
 * datanya. Di bawah ambang ini angkanya masih ditampilkan, tetapi ditandai
 * sebagai indikatif supaya tidak dipakai menagih atau membayar denda.
 */
const SLA_COMPLETENESS_MIN = exports.SLA_COMPLETENESS_MIN = 95;
const slaSufficient = c => c?.data_completeness_pct == null || Number(c.data_completeness_pct) >= SLA_COMPLETENESS_MIN;

/**
 * Tingkat risiko untuk wallboard dan tabel Kontrak SLA Berisiko.
 *
 * Dasarnya PROYEKSI akhir periode, sama dengan dasar eksposur penalti
 * (FIN-L2-IT-04). Dulu dasarnya availability berjalan, sehingga kontrak bisa
 * berlabel "Aman" padahal eksposurnya sudah di atas nol. Dengan dasar yang
 * sama: risiko 'ok' ⇔ eksposur = 0.
 *
 * PRD menyebut "risiko SLA" tetapi tidak mendefinisikan ambangnya, jadi ambang
 * 'med' di bawah ini ASUMSI dan masih perlu dikonfirmasi ke klien.
 */
exports.slaSufficient = slaSufficient;
const SLA_RISK_MED_GAP = exports.SLA_RISK_MED_GAP = 0.15;
function slaRisk(c, asOf = new Date()) {
  const target = Number(c?.target_pct || 0);
  const projected = slaProjected(c, asOf);
  if (projected == null) return 'ok';
  if (projected >= target) return 'ok';
  if (target - projected <= SLA_RISK_MED_GAP) return 'med';
  return 'high';
}

/**
 * SLA/availability keseluruhan untuk Dashboard Operasional dan wallboard.
 * Rata-rata availability HASIL HITUNG (bukan kolom actual_pct yang diketik),
 * dibobot jam terjadwal agar kontrak berperiode panjang tidak disamakan
 * dengan kontrak sebulan. Kontrak tanpa fakta mentah berbobot 1.
 * Kontrak harus sudah diperkaya withSlaFacts().
 */
function slaOverall(contracts = []) {
  let w = 0,
    sumA = 0,
    sumT = 0;
  for (const c of contracts) {
    const a = slaAvailability(c);
    if (a == null) continue;
    const wt = Number(c?.scheduled_hours) > 0 ? Number(c.scheduled_hours) : 1;
    w += wt;
    sumA += a * wt;
    sumT += Number(c?.target_pct || 0) * wt;
  }
  return w ? {
    availability: sumA / w,
    target: sumT / w
  } : null;
}

/**
 * Aset masuk Beban Aset Tidak Aktif bila TANGGAL "Idle Sejak" terisi dan sudah
 * melewati ambang hari.
 *
 * Dulu penentunya kolom status milik asset_financials (idle/underutil/inactive).
 * Kolom itu dihapus karena kosakatanya bertabrakan dengan status kesehatan di
 * Asset Registry: menyimpan dari halaman keuangan ikut menimpa status registry,
 * sehingga Down dan Saturated diam-diam berubah menjadi Active.
 *
 * Sekarang keberadaan tanggalnya ITULAH penandanya. Mau menandai aset
 * menganggur → isi tanggal. Mau membatalkan → kosongkan. Satu kolom, satu
 * makna, dan halaman keuangan tidak lagi punya field status untuk dikirim.
 */
function isInactive(settings, a, asOf) {
  if (!a.idle_since) return false;
  // FIN-IT-09 AC4: perangkat berstatus Down tidak dianggap idle — gangguannya
  // dihitung di Dampak Downtime. Status kesehatan dilekatkan dari Asset Registry
  // (withBookValue / health_status); baris tanpa status diperlakukan seperti biasa.
  if (String(a.health_status || '').toLowerCase() === 'down') return false;
  const days = (asOf.getTime() - new Date(a.idle_since).getTime()) / 86400000;
  return days >= Number(settings.idle_threshold_days || 30);
}

// ── The headline CFO metrics ───────────────────────────────────────────────
// assets: asset_financials rows · events: downtime_events (current period) ·
// slas: sla_contracts · settings: finance_settings · asOf: reference Date.
// recovery: total biaya pemulihan periode dari Pengaturan Keuangan › Biaya
// insiden (tiket korektif IT). Ikut Dampak Downtime (FIN-L1-GEN-02).
function computeCfo({
  assets = [],
  events = [],
  slas = [],
  settings,
  asOf,
  recovery = 0
}) {
  const s = settings || DEFAULT_SETTINGS;
  const ref = asOf || new Date('2026-05-31T00:00:00+07:00');

  // 1. Beban aset tidak aktif (MTD) = Σ monthly_cost aset idle ≥ ambang hari
  const inactive = assets.filter(a => isInactive(s, a, ref));
  const inactiveBurden = inactive.reduce((t, a) => t + Number(a.monthly_cost || 0), 0);

  // 2. Dampak downtime (MTD) = Σ jam × tarif(kritikalitas)
  //    Downtime TERENCANA tidak ikut: maintenance window yang sudah dijadwalkan
  //    bukan kerugian, dan menurut PRD juga tidak mengurangi availability.
  const unplanned = events.filter(e => !e.planned);
  const downtimeImpact = unplanned.reduce((t, e) => t + downtimeLoss(s, e), 0) + Number(recovery || 0);

  // 3. Eksposur penalti SLA = Σ penalti dari klausa kontrak (FIN-L2-IT-04)
  const slaExposure = slas.reduce((t, c) => t + slaPenalty(c, ref), 0);

  // 4. Gap biaya MTTR = max(0, MTTR aktual − target) × insiden × biaya/jam
  //    MTTR aktual & jumlah insiden adalah KPI terukur (dari settings); jika
  //    insiden belum diisi, pakai jumlah event downtime sebagai perkiraan.
  const incidents = Number(s.mttr_incidents_mtd) || unplanned.length;
  const actualMttr = Number(s.mttr_actual_hours || 0);
  const mttrTarget = Number(s.mttr_target_hours || 0);
  const mttrGap = Math.max(0, actualMttr - mttrTarget);
  const mttrCostGap = Math.round(mttrGap * incidents * Number(s.mttr_cost_idr_per_hour || 0));

  // Opportunity cost = modal terikat di aset idle × WACC ÷ 12 (FIN-L3-GEN-04).
  // WACC dinyatakan per TAHUN, sedangkan Sunk Cost adalah angka BULAN berjalan.
  // Tanpa prorata ÷ 12, headline menjumlahkan angka setahun dengan angka
  // sebulan — contoh di PRD ESOPT v2.3 (16,96 M × 10% ÷ 12 ≈ 1,70 M) keliru
  // hitung; hasil yang benar ≈ 141 jt.
  const idleCapital = inactive.reduce((t, a) => t + Number(a.book_value || 0), 0);
  const opportunityCost = Math.round(idleCapital * Number(s.idle_wacc_pct || 0) / 100 / 12);

  // Sunk cost (MTD) = beban aset idle + dampak downtime (uang yang sudah hilang)
  const sunkCost = inactiveBurden + downtimeImpact;
  // Headline = sunk + opportunity
  const headline = sunkCost + opportunityCost;
  return {
    headline,
    sunkCost,
    opportunityCost,
    inactiveBurden,
    inactiveCount: inactive.length,
    downtimeImpact,
    slaExposure,
    slaAtRiskCount: slas.filter(c => slaRisk(c, ref) !== 'ok').length,
    mttrCostGap,
    actualMttr,
    mttrTarget,
    incidents,
    idleCapital
  };
}

// ── Fleet: per-vehicle monthly cost ────────────────────────────────────────
// fuel = distance(km) × consumption(l/100km)/100 × fuel_price  (computed)
// maintenance + toll = recorded actuals.  total = fuel + maint + toll.
function computeFleet(rows = [], settings) {
  const s = settings || DEFAULT_SETTINGS;
  return rows.map(r => {
    const liters = Number(r.distance_km || 0) * Number(r.consumption_l_100km || 0) / 100;
    const fuel = Math.round(liters * Number(s.fuel_price_idr || 0));
    const maintenance = Number(r.maintenance_cost || 0);
    const toll = Number(r.toll_cost || 0);
    return {
      ...r,
      liters: +liters.toFixed(1),
      fuel,
      maintenance,
      toll,
      total: fuel + maintenance + toll
    };
  });
}

// Pretty IDR helpers shared by the finance screens.
const idr = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
exports.idr = idr;
function idrShort(n) {
  n = Number(n) || 0;
  if (Math.abs(n) >= 1e9) return `Rp ${(n / 1e9).toFixed(2).replace('.', ',')} M`;
  if (Math.abs(n) >= 1e6) return `Rp ${(n / 1e6).toFixed(1).replace('.', ',')} jt`;
  return idr(n);
}

// ── Masa pakai (umur ekonomis) per tipe aset ────────────────────────────────
// Masa pakai BUKAN usia. Usia = berapa lama aset sudah dipakai sejak dibeli;
// masa pakai = berapa lama aset diperkirakan layak pakai, dan itulah penyebut
// depresiasi. Kalau keduanya disamakan, depresiasi per bulan berubah tiap bulan
// dan nilai buku tidak pernah mencapai nol — angkanya jadi tidak bisa dipakai.
//
// Angka di bawah hanya CADANGAN bila tenant belum mengisi kebijakannya di
// Pengaturan Keuangan → "Masa Manfaat Aset". Masa manfaat adalah kebijakan
// akuntansi perusahaan, bukan konstanta produk, jadi sumber yang berlaku
// adalah finance_settings.asset_life; tabel ini dipakai agar layar tetap
// tampil wajar sebelum kebijakan resmi diisi.
//
// 48 bulan mengikuti Kelompok 1 harta berwujud (PMK 96/2009) yang memuat
// "komputer, printer, scanner dan sejenisnya" — bukan hasil kesepakatan
// dengan pelanggan. WAJIB dikonfirmasi ke tim finance sebelum dipakai untuk
// pelaporan.
const ASSET_TYPES_FINANCE = exports.ASSET_TYPES_FINANCE = ['Router', 'Switch', 'Firewall', 'Server', 'AP', 'UPS', 'Application'];
const DEPRECIATION_METHODS = exports.DEPRECIATION_METHODS = ['Garis Lurus', 'Saldo Menurun'];
const DEFAULT_USEFUL_LIFE = exports.DEFAULT_USEFUL_LIFE = 48;
// months = penyebut depresiasi · refresh = rencana penggantian teknis (tidak
// menyentuh nilai buku) · method = metode penyusutan.
const DEFAULT_ASSET_LIFE = exports.DEFAULT_ASSET_LIFE = {
  Router: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 60
  },
  Switch: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 72
  },
  Firewall: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 60
  },
  Server: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 60
  },
  AP: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 48
  },
  UPS: {
    months: 48,
    method: 'Garis Lurus',
    refresh: 60
  },
  Application: {
    months: 48,
    method: 'Garis Lurus',
    refresh: null
  }
};
// Tetap diekspor untuk pemakaian lama; isinya diturunkan dari tabel di atas.
const USEFUL_LIFE_MONTHS = exports.USEFUL_LIFE_MONTHS = Object.fromEntries(Object.entries(DEFAULT_ASSET_LIFE).map(([t, v]) => [t, v.months]));

/**
 * Umur aset dalam BULAN PENUH sejak tanggal beli.
 * Bulan berjalan belum dihitung sampai tanggalnya terlampaui, karena depresiasi
 * dibukukan per bulan penuh, bukan per hari.
 */
function assetAgeMonths(purchaseDate, asOf = new Date()) {
  if (!purchaseDate) return null;
  const d = new Date(String(purchaseDate).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  let m = (asOf.getUTCFullYear() - d.getUTCFullYear()) * 12 + (asOf.getUTCMonth() - d.getUTCMonth());
  if (asOf.getUTCDate() < d.getUTCDate()) m -= 1;
  return Math.max(0, m);
}

/**
 * Nilai buku satu aset — garis lurus, tanpa nilai residu.
 *
 *   Depresiasi/Bulan = Harga Beli ÷ Masa Manfaat
 *   Nilai Buku       = Harga Beli × (1 − usia ÷ masa manfaat), minimum 0
 *
 * Nilai buku DIHITUNG, tidak diketik. Dulu kolom ini diisi manual di Pengaturan
 * Keuangan sementara tab Finansial di Asset Registry menghitungnya sendiri —
 * akibatnya satu aset punya dua nilai buku yang berbeda.
 *
 * Mengembalikan null bila harga beli atau tanggal belinya belum ada, supaya
 * yang belum lengkap terlihat sebagai "—" dan bukan Rp 0.
 */
function assetBookValue(asset, settings, asOf = new Date()) {
  const price = Number(asset?.purchase_price_idr ?? asset?.purchase_price ?? 0);
  if (!price) return null;
  const life = usefulLifeMonths(asset, settings).months;
  if (!life) return null;
  const age = assetAgeMonths(asset?.purchase_date, asOf);
  if (age == null) return null;
  // Nilai residu (FIN-L1-GEN-01): bagian harga yang TIDAK disusutkan. Bawaan 0
  // supaya aset lama tanpa residu tetap menghasilkan angka yang sama.
  const residual = Math.min(price, Math.max(0, Number(asset?.residual_value_idr || 0)));
  const base = price - residual;
  const depPerMonth = Math.round(base / life);
  const book = Math.max(residual, Math.round(price - base * Math.min(1, age / life)));
  return {
    price,
    residual,
    life,
    age,
    depPerMonth,
    book,
    akumulasi: price - book,
    // Penyusutan yang dibebankan di periode ini: nol bila sudah habis.
    depThisPeriod: age < life ? depPerMonth : 0
  };
}

/**
 * Lekatkan nilai buku hasil hitung ke baris asset_financials.
 * Dipakai sebelum computeCfo agar Opportunity Cost memakai nilai buku yang sama
 * dengan yang tampil di layar — bukan angka lama yang pernah diketik.
 */
function withBookValue(finRows, registryByCode, settings, asOf = new Date()) {
  return (finRows || []).map(r => {
    const reg = registryByCode?.[r.asset_code];
    // Nilai residu disimpan di baris biaya (Pengaturan Keuangan), bukan di registry.
    // Masa Pakai & Nilai Residu disimpan di baris biaya (Pengaturan Keuangan), per aset.
    const bv = reg ? assetBookValue({
      ...reg,
      useful_life_months: r.useful_life_months || reg.useful_life_months,
      residual_value_idr: r.residual_value_idr
    }, settings, asOf) : null;
    // health_status ikut dilekatkan supaya isInactive dapat menerapkan FIN-IT-09 AC4.
    const health = reg?.status ?? r.health_status;
    return bv ? {
      ...r,
      health_status: health,
      book_value: bv.book,
      dep_this_period: bv.depThisPeriod,
      book_computed: true
    } : {
      ...r,
      health_status: health,
      book_computed: false
    };
  });
}

// ── Label kualitas data (FR-SPF-010) ────────────────────────────────────────
// Setiap angka finansial menyatakan seberapa lengkap datanya. "Tidak Memadai"
// berarti angka tidak boleh ditampilkan sebagai Rp 0.
const QUALITY = exports.QUALITY = {
  FULL: 'Lengkap',
  PARTIAL: 'Sebagian',
  NONE: 'Tidak Memadai'
};
const DEFAULT_TARGET_UTIL_PCT = exports.DEFAULT_TARGET_UTIL_PCT = 40;

/**
 * Angka tambahan Dashboard Finansial IT (FR-IT-039):
 *   TCO per aset (bulanan) = penyusutan periode ini + Biaya/Bulan + dampak downtime aset
 *   Cost per Site          = Σ TCO per lokasi Asset Registry
 *   Underutilized Link Leakage = Biaya/Bulan × (1 − utilisasi ÷ target), hanya aset
 *                            yang BELUM masuk beban idle (supaya tidak dihitung dua kali)
 * finRows harus sudah melewati withBookValue().
 */
function computeItFinance({
  finRows = [],
  registryByCode = {},
  events = [],
  settings,
  asOf,
  recoveryByAsset = {},
  maintByAsset = {}
}) {
  const s = settings || DEFAULT_SETTINGS;
  const ref = asOf || new Date();
  const target = Number(s.target_util_pct ?? DEFAULT_TARGET_UTIL_PCT);
  const dtByAsset = {
    ...recoveryByAsset
  }; // biaya insiden = biaya pemulihan
  for (const e of events) {
    if (e.planned || !e.asset_code) continue;
    dtByAsset[e.asset_code] = (dtByAsset[e.asset_code] || 0) + downtimeLoss(s, e) + Number(e.recovery_cost_idr || 0);
  }
  const perAsset = finRows.map(r => {
    const reg = registryByCode[r.asset_code];
    const monthly = Number(r.monthly_cost || 0);
    const dep = Number(r.dep_this_period || 0);
    const downtime = dtByAsset[r.asset_code] || 0;
    const util = reg?.util == null ? null : Number(reg.util);
    const idle = isInactive(s, r, ref);
    const leakage = util == null || idle || !(target > 0) || util >= target ? 0 : Math.round(monthly * (1 - util / target));
    const maint = Number(maintByAsset[r.asset_code] || 0); // Maintenance Window selesai
    return {
      code: r.asset_code,
      name: r.asset_name || reg?.name || r.asset_code,
      site: reg?.site || 'Tanpa lokasi',
      monthly,
      dep,
      downtime,
      util,
      idle,
      leakage,
      maint,
      tco: dep + monthly + downtime + maint,
      bookComputed: !!r.book_computed
    };
  });
  const siteMap = {};
  for (const a of perAsset) {
    siteMap[a.site] ??= {
      site: a.site,
      tco: 0,
      count: 0
    };
    siteMap[a.site].tco += a.tco;
    siteMap[a.site].count += 1;
  }
  const leakRows = perAsset.filter(a => a.leakage > 0);
  const noBook = perAsset.filter(a => !a.bookComputed).length;
  const noUtil = perAsset.filter(a => a.util == null).length;
  const q = missing => !perAsset.length ? QUALITY.NONE : missing ? QUALITY.PARTIAL : QUALITY.FULL;
  return {
    perAsset,
    tcoTotal: perAsset.reduce((t, a) => t + a.tco, 0),
    maintTotal: perAsset.reduce((t, a) => t + a.maint, 0),
    perSite: Object.values(siteMap).sort((a, b) => b.tco - a.tco),
    leakage: leakRows.reduce((t, a) => t + a.leakage, 0),
    leakageCount: leakRows.length,
    target,
    noBook,
    noUtil,
    qualityBook: q(noBook),
    qualityUtil: q(noUtil)
  };
}

// ============================================================================
// FLEET & VEHICLE — PRD Pengaturan Keuangan v1.3 bab 5 (selaras PRD ESOPT v2.3
// FIN-L1-FL-02/04, FIN-L2-FL-01, FIN-L3-FL-01, FIN-L4-FL-01/02).
// ============================================================================

// Tarif Fleet bawaan. Biaya Operasi per KM dan Kerugian per Excursion TIDAK ada
// di sini: keduanya hasil hitung (Cost per KM, Cold-chain Exposure), bukan input.
const FLEET_DEFAULTS = exports.FLEET_DEFAULTS = {
  fuel_price_idr: 13500,
  fleet_idle_fuel_lph: 2,
  // konsumsi BBM saat mesin idle (liter/jam)
  // Tarif idle non-BBM: satu untuk semua kendaraan, plus tambahan khusus reefer.
  fleet_driver_cost_idr_per_hour: 35000,
  fleet_reefer_idle_idr_per_hour: 25000,
  // hanya kendaraan reefer
  coldchain_ref_value_idr_per_unit: 80000,
  // Faktor keparahan = porsi nilai produk yang dianggap hilang.
  sev_factor_low: 0.05,
  sev_factor_med: 0.15,
  sev_factor_high: 0.5,
  sev_factor_crit: 1,
  // Batas tingkat: kelipatan toleransi kompartemen & deviasi °C di luar Min/Max.
  sev_dur_low: 2,
  sev_dur_med: 4,
  sev_dur_high: 8,
  sev_dev_low: 2,
  sev_dev_med: 5,
  sev_dev_high: 10
};
const fs_ = (s, k) => Number(s?.[k] ?? FLEET_DEFAULTS[k]);
const SEVERITY_LABEL = exports.SEVERITY_LABEL = ['Bukan excursion', 'Rendah', 'Sedang', 'Tinggi', 'Kritis'];

/**
 * Tingkat keparahan excursion, dihitung otomatis dari setelan kompartemen.
 * Dua ukuran — durasi ÷ toleransi dan deviasi °C — diambil yang LEBIH BERAT.
 * Durasi ≤ toleransi bukan excursion sama sekali.
 */
function excursionSeverity(exc, cmp, settings) {
  const s = settings || FLEET_DEFAULTS;
  const tol = Number(cmp?.tolerance_min || 0);
  const peak = Number(exc?.peak);
  if (!cmp || !(tol > 0) || Number.isNaN(peak)) return null;
  const dev = peak > cmp.max ? peak - cmp.max : peak < cmp.min ? cmp.min - peak : 0;
  const mult = Number(exc?.duration_min || 0) / tol;
  if (mult <= 1 || dev <= 0) return {
    level: 0,
    label: SEVERITY_LABEL[0],
    factor: 0,
    dev,
    mult
  };
  const byDur = mult <= fs_(s, 'sev_dur_low') ? 1 : mult <= fs_(s, 'sev_dur_med') ? 2 : mult <= fs_(s, 'sev_dur_high') ? 3 : 4;
  const byDev = dev <= fs_(s, 'sev_dev_low') ? 1 : dev <= fs_(s, 'sev_dev_med') ? 2 : dev <= fs_(s, 'sev_dev_high') ? 3 : 4;
  const level = Math.max(byDur, byDev);
  const factor = [0, fs_(s, 'sev_factor_low'), fs_(s, 'sev_factor_med'), fs_(s, 'sev_factor_high'), fs_(s, 'sev_factor_crit')][level];
  return {
    level,
    label: SEVERITY_LABEL[level],
    factor,
    dev: +dev.toFixed(1),
    mult: +mult.toFixed(1)
  };
}

/**
 * Nilai buku kendaraan. Tahun Beli hanya berupa TAHUN, jadi usia dihitung dari
 * 1 Januari tahun tsb. Masa pakai = Umur Ekonomis (tahun) × 12 dari Fleet
 * Registry; Nilai Residu dari Pengaturan Keuangan. Angka ini indikatif untuk
 * analisis biaya, bukan angka pembukuan.
 */
function vehicleBookValue(v, residualIdr, asOf = new Date()) {
  const price = Number(v?.purchase_price_idr);
  const year = Number(v?.purchase_year);
  const lifeY = Number(v?.economic_life_years);
  if (!(price > 0) || !(year > 0) || !(lifeY > 0)) return null;
  const life = lifeY * 12;
  const age = assetAgeMonths(`${year}-01-01`, asOf) ?? 0;
  const residual = Math.min(price, Math.max(0, Number(residualIdr || 0)));
  const depPerMonth = Math.round((price - residual) / life);
  const book = Math.max(residual, Math.round(price - (price - residual) * Math.min(1, age / life)));
  return {
    price,
    residual,
    life,
    age,
    year,
    depPerMonth,
    book,
    depThisPeriod: age < life ? depPerMonth : 0
  };
}
const inMonth = (iso, ym) => String(iso || '').slice(0, 7) === ym;

/**
 * Seluruh angka Dashboard Finansial Fleet untuk satu periode.
 *   vehicles  — Fleet Registry (harga beli, tahun beli, umur ekonomis, tipe)
 *   finRows   — data operasional per kendaraan (jarak, liter Traccar, jam idle, pemeliharaan)
 *   costRows  — Data Biaya Kendaraan di Pengaturan Keuangan (biaya tetap, konsumsi standar, residu)
 *   trips     — Trip Management (budget_items, realisasi)
 *   excursions, compartments — Cold Chain
 */
function computeFleetFinance({
  vehicles = [],
  finRows = [],
  costRows = [],
  trips = [],
  excursions = [],
  compartments = [],
  settings,
  asOf = new Date(),
  periode,
  extraMaint = {}
}) {
  const s = {
    ...FLEET_DEFAULTS,
    ...(settings || {})
  };
  const price = fs_(s, 'fuel_price_idr');
  const ym = periode || `${asOf.getFullYear()}-${String(asOf.getMonth() + 1).padStart(2, '0')}`;
  const finByPlate = Object.fromEntries(finRows.map(r => [r.plate, r]));
  const costByCode = Object.fromEntries(costRows.map(r => [r.asset_code, r]));
  const cmpByCode = Object.fromEntries(compartments.map(c => [c.code, c]));
  const tripsP = trips.filter(t => t.status !== 'cancelled' && inMonth(t.depart, ym));

  // Excursion periode ini beserta tingkat & exposure-nya.
  const exc = excursions.filter(e => inMonth(String(e.start).replace(' ', 'T'), ym)).map(e => {
    const sev = excursionSeverity(e, cmpByCode[e.compartment], s);
    const qty = Number(e.affected_units);
    const known = sev && qty > 0;
    const exposure = known && sev.level > 0 ? Math.round(qty * fs_(s, 'coldchain_ref_value_idr_per_unit') * sev.factor * Number(e.confidence ?? 1) + Number(e.recovery_cost_idr || 0)) : null;
    return {
      ...e,
      sev,
      exposure
    };
  });
  const rows = vehicles.filter(v => finByPlate[v.plate] || costByCode[v.code]).map(v => {
    const fin = finByPlate[v.plate] || {};
    const cost = costByCode[v.code] || {};
    const reefer = /reefer/i.test(v.type || '');
    const myTrips = tripsP.filter(t => t.plate === v.plate);
    const tripKm = myTrips.reduce((n, t) => n + Number(t.dist_km || 0), 0);
    const distance = Number(fin.distance_km || 0) || tripKm;
    const fromSensor = fin.fuel_liters_traccar != null && fin.liter_source !== 'Hitungan';
    const liters = fin.fuel_liters_traccar != null ? Number(fin.fuel_liters_traccar) : distance * Number(fin.consumption_l_100km || 0) / 100;
    const fuel = Math.round(liters * price);
    // Pemeliharaan = data operasional + Maintenance Window selesai + biaya insiden Fleet.
    const maint = Number(fin.maintenance_cost || 0) + Number(extraMaint[v.code] || 0);
    const std = Number(cost.consumption_std_l_100km || 0);
    const fuelVariance = fromSensor && std > 0 ? Math.round(Math.max(0, liters - distance * std / 100) * price) : null;
    const hours = fin.idle_hours == null ? null : Number(fin.idle_hours);
    const nonFuelRate = fs_(s, 'fleet_driver_cost_idr_per_hour') + (reefer ? fs_(s, 'fleet_reefer_idle_idr_per_hour') : 0);
    const idleCost = hours == null ? null : Math.round(hours * (fs_(s, 'fleet_idle_fuel_lph') * price + nonFuelRate));
    const idleNonFuel = hours == null ? 0 : Math.round(hours * nonFuelRate);
    const direct = myTrips.reduce((n, t) => n + ['tol', 'parkir', 'makan', 'lain'].reduce((m, k) => m + (Number(t.realisasi?.[k]) || 0), 0), 0);
    const exposure = exc.filter(e => e.vehicle === v.code).reduce((n, e) => n + (e.exposure || 0), 0);
    const bv = vehicleBookValue(v, cost.residual_value_idr, asOf);
    const dep = bv?.depThisPeriod || 0;
    const fixed = Number(cost.monthly_cost || 0);
    const tco = dep + fixed + fuel + maint + direct + idleNonFuel + exposure;
    // Hari tanpa trip: dari trip terakhir yang sudah selesai sampai tanggal acuan.
    const last = trips.filter(t => t.plate === v.plate && t.status === 'delivered' && new Date(t.depart) <= asOf).reduce((mx, t) => t.depart > mx ? t.depart : mx, '');
    const idleDays = last ? Math.floor((asOf - new Date(last)) / 86400000) : null;
    const inactive = idleDays != null && idleDays >= Number(s.idle_threshold_days || 30) && !/maint|breakdown/i.test(v.status || '');
    return {
      code: v.code,
      plate: v.plate,
      type: v.type,
      reefer,
      status: v.status,
      hasCost: !!costByCode[v.code],
      distance,
      liters,
      fromSensor,
      fuel,
      maint,
      std,
      fuelVariance,
      hours,
      idleCost,
      idleNonFuel,
      direct,
      exposure,
      bv,
      dep,
      fixed,
      tco,
      costPerKm: distance > 0 ? Math.round(tco / distance) : null,
      tripKm,
      lastTrip: last,
      idleDays,
      inactive
    };
  });
  const byPlate = Object.fromEntries(rows.map(r => [r.plate, r]));

  // Excursion → trip: kendaraan yang sama, tanggal trip terdekat (maks. ±1 hari)
  // dari waktu mulai excursion. Exposure-nya ikut Cost per Trip (FIN-L3-FL-01).
  const plateOf = Object.fromEntries(vehicles.map(v => [v.code, v.plate]));
  const day = iso => Math.floor(new Date(String(iso).slice(0, 10) + 'T00:00:00Z').getTime() / 86400000);
  const expByTrip = {};
  for (const e of exc) {
    const cand = tripsP.filter(t => t.plate === plateOf[e.vehicle]).map(t => ({
      t,
      d: Math.abs(day(t.depart) - day(String(e.start).replace(' ', 'T')))
    })).filter(x => x.d <= 1).sort((a, b) => a.d - b.d)[0];
    e.trip = cand?.t.code || null;
    if (cand && e.exposure) expByTrip[cand.t.code] = (expByTrip[cand.t.code] || 0) + e.exposure;
  }

  // Cost per Trip: BBM & biaya kendaraan dialokasikan menurut jarak trip ÷ jarak
  // seluruh trip kendaraan itu di periode, supaya alokasinya tepat 100%.
  const tripRows = tripsP.map(t => {
    const v = byPlate[t.plate];
    const km = Number(t.dist_km || 0);
    const share = v && v.tripKm > 0 ? km / v.tripKm : 0;
    const direct = ['tol', 'parkir', 'makan', 'lain'].reduce((m, k) => m + (Number(t.realisasi?.[k]) || 0), 0);
    const fuelTrip = v ? Math.round(v.fuel * share) : 0;
    const alloc = v ? Math.round((v.dep + v.fixed + v.maint) * share) : 0;
    const exposure = expByTrip[t.code] || 0;
    const cost = fuelTrip + direct + alloc + exposure;
    const budget = Number(t.budget) > 0 ? Number(t.budget) : null;
    // Variance dibandingkan dengan biaya OPERASIONAL trip saja (BBM + tol +
    // parkir + uang makan + lainnya) — pos yang sama dengan Rincian Budget.
    // Alokasi penyusutan & biaya tetap tidak pernah dianggarkan per trip, jadi
    // kalau ikut dibandingkan hampir semua trip tampil melebihi budget.
    const opCost = fuelTrip + direct;
    return {
      code: t.code,
      plate: t.plate,
      route: `${t.route_from} → ${t.route_to}`,
      date: t.depart,
      km,
      budget,
      fuelTrip,
      direct,
      alloc,
      exposure,
      cost,
      opCost,
      variance: budget == null ? null : budget - opCost
    };
  });

  // Budget vs Realisasi per kategori: budget dari Rincian Budget trip.
  const CAT = [['bbm', 'BBM'], ['tol', 'Tol & Retribusi'], ['parkir', 'Parkir'], ['makan', 'Uang Makan'], ['lain', 'Lainnya']];
  const budgetRows = CAT.map(([k, label]) => ({
    cat: label,
    budget: tripsP.reduce((n, t) => n + (Number(t.budget_items?.[k]) || 0), 0) || null,
    real: tripsP.reduce((n, t) => n + (Number(t.realisasi?.[k]) || 0), 0)
  }));
  budgetRows.push({
    cat: 'Servis & Sparepart',
    budget: null,
    real: rows.reduce((n, r) => n + r.maint, 0),
    note: 'dari Maintenance Window & biaya insiden'
  });
  const sum = k => rows.reduce((n, r) => n + (r[k] || 0), 0);
  const totalKm = sum('distance');
  const tco = sum('tco');
  const inactiveRows = rows.filter(r => r.inactive);
  const idleCapital = inactiveRows.reduce((n, r) => n + (r.bv?.book || 0), 0);
  const noBook = rows.filter(r => !r.bv).length;
  const noSensor = rows.filter(r => !r.fromSensor).length;
  const noIdle = rows.filter(r => r.hours == null).length;
  const realExc = exc.filter(e => e.sev?.level > 0);
  const excNoQty = realExc.filter(e => e.exposure == null).length;
  const Q = (missing, total) => !total || missing >= total ? QUALITY.NONE : missing ? QUALITY.PARTIAL : QUALITY.FULL;
  const tripsWithBudget = tripRows.filter(t => t.variance != null);
  return {
    rows,
    tripRows,
    budgetRows,
    excursions: exc,
    tco,
    fuel: sum('fuel'),
    maint: sum('maint'),
    direct: sum('direct'),
    totalKm,
    costPerKm: totalKm > 0 ? Math.round(tco / totalKm) : null,
    idleCost: rows.reduce((n, r) => n + (r.idleCost || 0), 0),
    fuelVariance: rows.reduce((n, r) => n + (r.fuelVariance || 0), 0),
    exposure: exc.reduce((n, e) => n + (e.exposure || 0), 0),
    excursionCount: realExc.length,
    tripVariance: tripsWithBudget.reduce((n, t) => n + t.variance, 0),
    overBudget: tripsWithBudget.filter(t => t.variance < 0).length,
    tripCount: tripRows.length,
    inactiveBurden: inactiveRows.reduce((n, r) => n + r.fixed, 0),
    inactiveCount: inactiveRows.length,
    opportunity: Math.round(idleCapital * Number(s.idle_wacc_pct || 0) / 100 / 12),
    idleCapital,
    investment: rows.reduce((n, r) => n + (r.bv?.book || 0), 0),
    q: {
      book: Q(noBook, rows.length),
      fuelVar: Q(noSensor, rows.length),
      idle: Q(noIdle, rows.length),
      exposure: !realExc.length ? QUALITY.FULL : Q(excNoQty, realExc.length)
    },
    why: {
      book: noBook ? `${noBook} kendaraan belum lengkap Harga Beli / Tahun Beli / Umur Ekonomis di Fleet Registry` : '',
      fuelVar: noSensor ? `${noSensor} kendaraan: liter BBM dihitung dari jarak × konsumsi, bukan sensor/CAN bus — selisih konsumsi tidak bisa diukur` : '',
      idle: noIdle ? `${noIdle} kendaraan tanpa data jam idle mesin dari Traccar` : '',
      exposure: excNoQty ? `${excNoQty} excursion belum diisi jumlah produk terdampak` : ''
    }
  };
}

/** Kebijakan masa manfaat yang berlaku untuk satu tipe aset. */
function assetLifePolicy(settings, type) {
  const saved = settings?.asset_life?.[type];
  const fallback = DEFAULT_ASSET_LIFE[type] || {
    months: DEFAULT_USEFUL_LIFE,
    method: 'Garis Lurus',
    refresh: null
  };
  return {
    ...fallback,
    ...(saved || {})
  };
}

/**
 * Masa manfaat sebuah aset, dengan urutan kewenangan:
 *   1. override per aset (useful_life_months)  → standard:false
 *   2. kebijakan tenant di Pengaturan Keuangan → standard:true, configured:true
 *   3. cadangan bawaan produk                  → standard:true, configured:false
 */
function usefulLifeMonths(asset, settings) {
  // Masa Pakai diatur PER ASET (kolom Masa Pakai di Data Biaya Aset), bukan per
  // tipe aset. Aset yang belum diisi memakai nilai awal 48 bulan.
  const pol = assetLifePolicy(settings, asset?.type);
  if (asset?.useful_life_months) {
    return {
      months: Number(asset.useful_life_months),
      standard: false,
      configured: true,
      method: pol.method,
      refresh: pol.refresh
    };
  }
  return {
    months: DEFAULT_USEFUL_LIFE,
    standard: true,
    configured: false,
    method: pol.method,
    refresh: pol.refresh
  };
}
});
