esp.define("lib/esthinkMetrics.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.attrOf = exports.allOutletsFor = exports.TEMPLATE_VARS = exports.OPS_STATUS = exports.OPS_NUM = exports.METRICS = exports.INTERVALS = exports.DOMAINS = exports.DEFAULT_NOTIF = exports.DEFAULT_COOLDOWN = exports.DAYS = void 0;
exports.conditionLabel = conditionLabel;
exports.cooldownLabel = void 0;
exports.covers = covers;
exports.levelOf = exports.durationLabel = void 0;
exports.meets = meets;
exports.metricsForDomain = exports.metricName = exports.metricByLabel = void 0;
exports.observed = observed;
exports.outletsForDomain = outletsForDomain;
exports.outsideSchedule = outsideSchedule;
exports.placeLabel = placeLabel;
exports.placeOptions = placeOptions;
exports.placesFor = placesFor;
exports.previewRule = previewRule;
exports.renderTemplate = renderTemplate;
exports.sameLevelConflict = sameLevelConflict;
exports.scheduleLabel = scheduleLabel;
exports.supersededPlaces = supersededPlaces;
exports.targetLabel = targetLabel;
exports.thresholdError = thresholdError;
exports.unknownVars = unknownVars;
var _esthinkData = require("./esthinkData");
// ============================================================================
// Metrik, target, dan pratinjau aturan alert ESTHINK
// (PRD ESTHINK Alert & Actions v1.4 · 10.3–10.7).
//
// Satu sumber untuk form Rule, tabel aturan, Preview Aturan, dan Test Alert:
//   • METRICS      — label, domain, atribut, satuan, operator, rentang threshold,
//                    tingkat pemicu (guard), masa Before/After.
//   • placesFor    — tempat (outlet / zona / service point / lokasi sumber) yang
//                    dicek sebuah metrik, beserta apakah datanya didukung.
//   • overlap      — aturan bertumpuk: yang paling spesifik menang (10.4).
//   • previewRule  — Terjangkau / Didukung / Tidak didukung, estimasi pemicu.
//   • template     — template notifikasi + variabel (bagian 9).
//
// PROTOTIPE: nilai observasi 15 menit terakhir dibangkitkan deterministik dari
// tempat + metrik, jadi estimasi stabil antar render.
// ============================================================================

const DOMAINS = exports.DOMAINS = ['Retail', 'F&B', 'Both', 'Core'];
const OPS_NUM = exports.OPS_NUM = ['>', '≥', '<', '≤'];
const OPS_STATUS = exports.OPS_STATUS = ['is', 'is not'];
const INTERVALS = exports.INTERVALS = [1, 5, 10, 15, 30, 60];
const DAYS = exports.DAYS = [[1, 'Sen'], [2, 'Sel'], [3, 'Rab'], [4, 'Kam'], [5, 'Jum'], [6, 'Sab'], [7, 'Min']];
const DEFAULT_COOLDOWN = exports.DEFAULT_COOLDOWN = 15;

// guard: tingkat pemicu — 'sp' (service point; zona tanpa SP dicek per zona),
// 'zone', 'outlet', atau 'source' (lokasi sumber terpasang).
const METRICS = exports.METRICS = [{
  key: 'queue_length',
  label: 'Queue Length',
  domains: ['Retail', 'F&B', 'Both'],
  guard: 'sp',
  attrs: [{
    key: null,
    type: 'num',
    unit: 'orang',
    min: 0,
    int: true
  }],
  obs: '30 menit',
  arti: 'Jumlah orang yang sedang mengantre di satu service point, mis. kasir atau counter pesan.'
}, {
  key: 'avg_waiting_time',
  label: 'Avg Waiting Time',
  domains: ['Retail', 'F&B', 'Both'],
  guard: 'sp',
  attrs: [{
    key: null,
    type: 'num',
    unit: 'menit',
    min: 0,
    dec: 1
  }],
  obs: '30 menit',
  arti: 'Rata-rata lama pelanggan menunggu, sejak masuk antrean sampai dilayani (15 menit terakhir).'
}, {
  key: 'occupancy_rate',
  label: 'Occupancy Rate',
  domains: ['Retail', 'F&B', 'Both'],
  guard: 'zone',
  attrs: [{
    key: null,
    type: 'num',
    unit: '%',
    min: 0
  }],
  obs: '30 menit',
  arti: 'Persentase orang di dalam zona dibanding kapasitas zona. Boleh di atas 100.'
}, {
  key: 'conversion_response',
  label: 'Conversion Response',
  domains: ['F&B'],
  guard: 'outlet',
  slow: true,
  attrs: [{
    key: null,
    type: 'num',
    unit: '%',
    min: 0,
    max: 100
  }],
  obs: '7 hari',
  arti: 'Persentase pengunjung yang bertransaksi dibanding pengunjung yang masuk outlet (hari berjalan).'
}, {
  key: 'csat',
  label: 'CSAT',
  domains: ['Retail', 'F&B', 'Both'],
  guard: 'outlet',
  slow: true,
  attrs: [{
    key: null,
    type: 'num',
    unit: '',
    min: 1,
    max: 5,
    dec: 1
  }],
  obs: '7 hari',
  arti: 'Rata-rata skor kepuasan pelanggan 1–5 dari survei hari berjalan (minimal 10 respons).'
}, {
  key: 'staffing_coverage_ratio',
  label: 'Staffing Coverage Ratio',
  domains: ['Retail', 'F&B', 'Both'],
  guard: 'zone',
  attrs: [{
    key: null,
    type: 'num',
    unit: '%',
    min: 0
  }],
  obs: '30 menit',
  arti: 'Staf terdeteksi di zona dibanding kebutuhan staf zona pada jam itu. 100 % berarti cukup.'
}, {
  key: 'source_freshness',
  label: 'Source Freshness',
  domains: ['Core'],
  guard: 'source',
  obs: null,
  attrs: [{
    key: 'Freshness',
    type: 'num',
    unit: 'menit',
    min: 0,
    int: true
  }, {
    key: 'Presence',
    type: 'status',
    options: ['Ada', 'Tidak ada']
  }, {
    key: 'Quality',
    type: 'num',
    unit: '%',
    min: 0,
    max: 100
  }],
  arti: 'Kesehatan sumber data (kamera, POS, KDS) di satu tempat; nilai dari sumber terburuk.'
}];
const metricByLabel = l => METRICS.find(m => m.label === l) || null;
exports.metricByLabel = metricByLabel;
const metricsForDomain = d => METRICS.filter(m => m.domains.includes(d));
exports.metricsForDomain = metricsForDomain;
const attrOf = (m, a) => (m?.attrs || []).find(x => x.key === (a ?? null)) || m?.attrs?.[0] || null;
exports.attrOf = attrOf;
const metricName = (label, attr) => attr ? `${label} · ${attr}` : label;

/** Outlet yang bisa dipilih untuk sebuah Domain (Retail/F&B menyaring, Both/Core semua). */
exports.metricName = metricName;
function outletsForDomain(domain, scope = null) {
  return _esthinkData.OUTLETS.filter(o => (!scope || scope.includes(o.id)) && (domain === 'Retail' ? (0, _esthinkData.formatDomain)(o.format) === 'retail' : domain === 'F&B' ? (0, _esthinkData.formatDomain)(o.format) === 'fnb' : true));
}

// ── Tempat ──────────────────────────────────────────────────────────────────
const hash = s => [...String(s)].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7);
// Outlet tanpa denah di data contoh diberi zona generik sesuai jumlah zonanya.
const zonesOf = o => {
  const z = _esthinkData.ZONES.filter(x => x.outletId === o.id);
  if (z.length) return z;
  return Array.from({
    length: o.zones || 0
  }, (_, i) => ({
    id: `${o.id}-Z${i + 1}`,
    outletId: o.id,
    name: i === 0 ? 'Entrance' : i === 1 ? 'Checkout' : `Zona ${i + 1}`,
    type: i === 0 ? 'entrance' : i === 1 ? 'checkout' : 'display',
    capacity: o.quality === 'insufficient' ? 0 : 40,
    generic: true
  }));
};
const QUEUE_ZONES = ['checkout', 'service', 'fnb', 'drivethru'];

/**
 * Semua tempat yang dicek sebuah metrik di outlet-outlet terpilih, pada
 * tingkat pemicunya (kolom Guard). Tiap tempat: { key, outletId, outlet,
 * zoneId, zone, spId, sp, label, supported }.
 */
function placesFor(outletIds, metricLabel) {
  const m = metricByLabel(metricLabel);
  if (!m) return [];
  const out = [];
  for (const id of outletIds) {
    const o = _esthinkData.OUTLETS.find(x => x.id === id);
    if (!o) continue;
    const base = {
      outletId: o.id,
      outlet: o.name
    };
    if (m.guard === 'outlet') {
      const ok = o.status === 'active' && o.quality !== 'insufficient';
      out.push({
        ...base,
        key: o.id,
        zoneId: null,
        spId: null,
        label: o.name,
        supported: ok
      });
      continue;
    }
    const zones = zonesOf(o);
    if (m.guard === 'source') {
      // Lokasi sumber terpasang: zona yang punya kanal kamera.
      zones.slice(0, Math.max(1, Math.min(zones.length, o.sources || 0))).forEach(z => out.push({
        ...base,
        key: `${o.id}:${z.id}`,
        zoneId: z.id,
        zone: z.name,
        spId: null,
        label: `${o.name} · ${z.name}`,
        supported: (o.sources || 0) > 0
      }));
      continue;
    }
    for (const z of zones) {
      const sps = _esthinkData.SERVICE_POINTS.filter(s => s.zoneId === z.id);
      if (m.guard === 'sp' && sps.length) {
        sps.forEach(s => out.push({
          ...base,
          key: `${o.id}:${z.id}:${s.id}`,
          zoneId: z.id,
          zone: z.name,
          spId: s.id,
          sp: s.name,
          label: `${o.name} · ${z.name} · ${s.name}`,
          supported: true
        }));
        continue;
      }
      const supported = m.guard === 'sp' ? QUEUE_ZONES.includes(z.type) && !z.generic : m.key === 'occupancy_rate' ? (z.capacity || 0) > 0 : m.key === 'staffing_coverage_ratio' ? z.type !== 'entrance' && !z.generic : true;
      out.push({
        ...base,
        key: `${o.id}:${z.id}`,
        zoneId: z.id,
        zone: z.name,
        spId: null,
        label: `${o.name} · ${z.name}`,
        supported
      });
    }
  }
  return out;
}

/** Pilihan Zona / Service Point untuk satu outlet — hanya tempat yang punya data metrik. */
function placeOptions(outletId, metricLabel) {
  const m = metricByLabel(metricLabel);
  if (!m || m.guard === 'outlet') return [];
  const ps = placesFor([outletId], metricLabel).filter(p => p.supported);
  const opts = [];
  const seen = new Set();
  for (const p of ps) {
    if (!seen.has(p.zoneId)) {
      seen.add(p.zoneId);
      opts.push({
        value: p.zoneId,
        label: p.zone,
        zoneId: p.zoneId,
        spId: null
      });
    }
    if (p.spId) opts.push({
      value: `${p.zoneId}|${p.spId}`,
      label: `${p.zone} · ${p.sp}`,
      zoneId: p.zoneId,
      spId: p.spId
    });
  }
  return opts;
}

// ── Target, tingkat, dan label ─────────────────────────────────────────────
const outletName = id => _esthinkData.OUTLETS.find(o => o.id === id)?.name || id;
const allOutletsFor = (r, scope) => r.outlets === 'all' ? outletsForDomain(r.domain, scope).map(o => o.id) : r.outlets;
/** 1 SP · 2 zona · 3 satu outlet · 4 beberapa outlet · 5 semua outlet. */
exports.allOutletsFor = allOutletsFor;
const levelOf = r => r.outlets === 'all' ? 5 : r.outlets.length > 1 ? 4 : r.place?.spId ? 1 : r.place?.zoneId ? 2 : 3;
exports.levelOf = levelOf;
function placeLabel(r) {
  if (!r.place?.zoneId) return null;
  const z = _esthinkData.ZONES.find(x => x.id === r.place.zoneId)?.name || r.place.zoneName || r.place.zoneId;
  const s = r.place.spId ? _esthinkData.SERVICE_POINTS.find(x => x.id === r.place.spId)?.name : null;
  return s ? `${z} · ${s}` : z;
}
function targetLabel(r) {
  if (r.outlets === 'all') return 'Semua outlet';
  if (r.outlets.length > 1) return `${r.outlets.length} outlet`;
  const p = placeLabel(r);
  return p ? `${outletName(r.outlets[0])} · ${p}` : outletName(r.outlets[0]) || '…';
}
const fmtNum = (v, a) => {
  if (v === '' || v == null) return '…';
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  // CSAT (skor tanpa satuan) selalu 1 desimal, mis. "< 4,0"; metrik lain tanpa ",0".
  return a?.dec ? n.toLocaleString('id-ID', {
    minimumFractionDigits: a.unit === '' ? a.dec : 0,
    maximumFractionDigits: a.dec
  }) : n.toLocaleString('id-ID');
};
function conditionLabel(r) {
  const m = metricByLabel(r.metric);
  const a = attrOf(m, r.attr);
  if (!a) return '…';
  if (a.type === 'status') return `${r.operator || '…'} ${r.threshold || '…'}`;
  return `${r.operator || '…'} ${fmtNum(r.threshold, a)}${a.unit ? a.unit === '%' ? ' %' : ` ${a.unit}` : ''}`;
}
const durationLabel = d => Number(d) > 0 ? `${d} mnt` : '—';
exports.durationLabel = durationLabel;
const cooldownLabel = c => Number(c) >= 1440 && Number(c) % 1440 === 0 ? `${c / 1440} hari` : Number(c) >= 60 && Number(c) % 60 === 0 ? `${c / 60} jam` : `${Number(c) || 0} mnt`;
exports.cooldownLabel = cooldownLabel;
function scheduleLabel(r) {
  const s = r.schedule || {
    mode: 'always'
  };
  let txt = 'Selalu aktif';
  if (s.mode === 'custom') {
    const d = [...(s.days || [])].sort();
    const nm = n => DAYS.find(x => x[0] === n)?.[1];
    const runs = [];
    for (const n of d) {
      const last = runs[runs.length - 1];
      if (last && n === last[1] + 1) last[1] = n;else runs.push([n, n]);
    }
    txt = `${runs.map(([a, b]) => a === b ? nm(a) : `${nm(a)}–${nm(b)}`).join(', ') || '…'} ${s.from || '…'}–${s.to || '…'}`;
  }
  return {
    txt,
    interval: `tiap ${r.interval || 1} mnt`
  };
}

// ── Aturan bertumpuk (10.4) ────────────────────────────────────────────────
const sameKind = (a, b) => a.metric === b.metric && (a.attr || null) === (b.attr || null) && a.severity === b.severity;
/** Apakah aturan r mencakup tempat p. */
function covers(r, p, scope) {
  if (!allOutletsFor(r, scope).includes(p.outletId)) return false;
  if (levelOf(r) <= 2) {
    if (p.zoneId !== r.place.zoneId) return false;
    if (r.place.spId && p.spId !== r.place.spId) return false;
  }
  return true;
}
/** Aturan aktif lain dengan metrik, severity, dan tingkat target sama yang beririsan. */
function sameLevelConflict(rule, rules) {
  const lv = levelOf(rule);
  return rules.find(o => o.id !== rule.id && o.enabled && sameKind(o, rule) && levelOf(o) === lv && (() => {
    if (lv === 5) return true;
    if (lv === 4) return o.outlets.some(x => rule.outlets.includes(x));
    if (lv === 3) return o.outlets[0] === rule.outlets[0];
    if (lv === 2) return o.outlets[0] === rule.outlets[0] && o.place?.zoneId === rule.place?.zoneId;
    return o.place?.spId === rule.place?.spId;
  })()) || null;
}
/** Tempat aturan r yang digantikan aturan lain yang lebih spesifik. */
function supersededPlaces(r, rules, scope) {
  const others = rules.filter(o => o.id !== r.id && o.enabled && sameKind(o, r) && levelOf(o) < levelOf(r));
  if (!others.length) return {
    places: [],
    by: []
  };
  const ps = placesFor(allOutletsFor(r, scope), r.metric).filter(p => covers(r, p, scope));
  const hit = ps.filter(p => others.some(o => covers(o, p, scope)));
  return {
    places: hit,
    by: others.filter(o => hit.some(p => covers(o, p, scope)))
  };
}

// ── Preview Aturan (10.6) ──────────────────────────────────────────────────
/** Nilai observasi 15 menit terakhir (contoh, deterministik). */
function observed(p, metricLabel, attr) {
  const h = hash(`${p.key}:${metricLabel}:${attr || ''}`);
  const r = h % 1000 / 1000;
  switch (metricLabel) {
    case 'Queue Length':
      return Math.round(r * 14);
    case 'Avg Waiting Time':
      return +(1 + r * 16).toFixed(1);
    case 'Occupancy Rate':
      return Math.round(35 + r * 75);
    case 'Conversion Response':
      return Math.round(14 + r * 30);
    case 'CSAT':
      return +(3.4 + r * 1.5).toFixed(1);
    case 'Staffing Coverage Ratio':
      return Math.round(55 + r * 70);
    case 'Source Freshness':
      if (attr === 'Presence') return r < 0.12 ? 'Tidak ada' : 'Ada';
      if (attr === 'Quality') return Math.round(30 + r * 70);
      return Math.round(r < 0.8 ? r * 6 : 10 + r * 30);
    default:
      return 0;
  }
}
function meets(v, op, th) {
  if (op === 'is') return v === th;
  if (op === 'is not') return v !== th;
  const t = Number(th);
  if (Number.isNaN(t) || typeof v !== 'number') return false;
  return op === '>' ? v > t : op === '≥' ? v >= t : op === '<' ? v < t : op === '≤' ? v <= t : false;
}
const LEVEL_WORD = {
  sp: 'service point',
  zone: 'zona',
  outlet: 'outlet',
  source: 'lokasi sumber'
};
function previewRule(rule, rules, scope) {
  const m = metricByLabel(rule.metric);
  const ready = m && rule.operator && rule.threshold !== '' && rule.threshold != null && (rule.outlets === 'all' || rule.outlets.length);
  if (!ready) return {
    ready: false
  };
  const ps = placesFor(allOutletsFor(rule, scope), rule.metric).filter(p => covers(rule, p, scope));
  const sup = ps.filter(p => p.supported);
  const others = rules.filter(o => o.id !== rule.id && o.enabled && sameKind(o, rule));
  const moreSpecific = others.filter(o => levelOf(o) < levelOf(rule));
  const lessSpecific = others.filter(o => levelOf(o) > levelOf(rule));
  const replacedHere = sup.filter(p => moreSpecific.some(o => covers(o, p, scope)));
  const active = sup.filter(p => !replacedHere.includes(p));
  const replacing = lessSpecific.map(o => ({
    rule: o,
    n: active.filter(p => covers(o, p, scope)).length
  })).filter(x => x.n > 0);
  const trig = active.map(p => ({
    ...p,
    value: observed(p, rule.metric, rule.attr)
  })).filter(p => meets(p.value, rule.operator, rule.threshold));
  const a = attrOf(m, rule.attr);
  return {
    ready: true,
    reach: ps.length,
    supported: sup.length,
    unsupported: ps.filter(p => !p.supported),
    replacedHere: replacedHere.length,
    replacing,
    triggers: trig,
    pct: active.length ? Math.round(trig.length / active.length * 100) : 0,
    level: m.guard === 'sp' ? ps.some(p => p.spId) ? 'service point' : 'zona' : LEVEL_WORD[m.guard],
    unit: a?.unit || '',
    slow: !!m.slow
  };
}

/** Sedang di luar jadwal aturan? */
function outsideSchedule(r, now = new Date()) {
  const s = r.schedule;
  if (!s || s.mode !== 'custom' || !s.from || !s.to) return false;
  const day = now.getDay() === 0 ? 7 : now.getDay();
  const hm = now.toTimeString().slice(0, 5);
  const inRange = s.from <= s.to ? hm >= s.from && hm < s.to : hm >= s.from || hm < s.to;
  return !(s.days || []).includes(day) || !inRange;
}

// ── Validasi threshold ─────────────────────────────────────────────────────
function thresholdError(metricLabel, attr, v) {
  const m = metricByLabel(metricLabel);
  const a = attrOf(m, attr);
  if (!a || a.type === 'status') return null;
  const n = Number(String(v).replace(',', '.'));
  const nama = metricName(metricLabel, attr);
  const rentang = a.max != null ? `antara ${fmtNum(a.min, a)} dan ${fmtNum(a.max, a)}` : `${fmtNum(a.min, a)} atau lebih`;
  if (Number.isNaN(n) || n < a.min || a.max != null && n > a.max || a.int && !Number.isInteger(n)) return `Threshold untuk ${nama} harus ${a.int ? 'bilangan bulat ' : ''}${rentang}`;
  return null;
}

// ── Template notifikasi (bagian 9) ─────────────────────────────────────────
const TEMPLATE_VARS = exports.TEMPLATE_VARS = ['kode_alert', 'nama_alert', 'severity', 'metrik', 'atribut', 'nilai', 'satuan', 'kondisi', 'durasi', 'outlet', 'zona_service_point', 'waktu_mulai', 'waktu_selesai', 'diselesaikan_oleh', 'versi_aturan', 'rekomendasi', 'kode_tiket', 'status_tiket', 'petugas', 'tautan_alert', 'tautan_tiket', 'jumlah_baru', 'jumlah_total', 'pengirim_uji'];
const DEFAULT_NOTIF = exports.DEFAULT_NOTIF = {
  title: '{severity} · {nama_alert}',
  subject: '[{severity}] {outlet} — {nama_alert} {nilai} {satuan} · {kode_alert}',
  body: ['{nama_alert}', '{outlet} · {zona_service_point}', '', 'Metrik: {metrik}', 'Nilai aktual: {nilai} {satuan}', 'Kondisi: {kondisi}', 'Durasi: {durasi}', 'Mulai: {waktu_mulai}', 'Aturan: {nama_alert} ({versi_aturan})', 'Tiket: {kode_tiket} · {status_tiket} · {petugas}', '', 'Rekomendasi: {rekomendasi}'].join('\n')
};
function unknownVars(...texts) {
  const bad = new Set();
  for (const t of texts) for (const m of String(t || '').matchAll(/\{([^}]*)\}/g)) if (!TEMPLATE_VARS.includes(m[1])) bad.add(m[1]);
  return [...bad];
}
function renderTemplate(tpl, vars, {
  upperSeverity = false
} = {}) {
  return String(tpl || '').replace(/\{([^}]*)\}/g, (_, k) => {
    let v = vars[k];
    if (v == null || v === '') v = '—';
    if (k === 'severity' && upperSeverity) v = String(v).toUpperCase();
    return v;
  }).replace(/\s+·\s+—$/g, '');
}
});
