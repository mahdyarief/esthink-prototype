esp.define("lib/bldMonitor.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.WATER = exports.LIGHT_EVENTS = exports.LIGHTING = exports.LIFT_STATUS_META = exports.LIFT_MODES = exports.IAQ_ZONES = exports.IAQ_LIMITS = exports.HVAC = exports.ESCALATOR_MODES = exports.ELEVATORS = exports.DOOR_BADGE = exports.DOORS = exports.CAM_BADGE = exports.CAMERAS = exports.ANALYTIC_TYPES = exports.ANALYTICS = void 0;
exports.elevatorRows = elevatorRows;
exports.fireRows = fireRows;
exports.iaqBreaches = iaqBreaches;
exports.iaqSeverity = void 0;
exports.iaqSummary = iaqSummary;
exports.lifeSafetyAlerts = lifeSafetyAlerts;
exports.loadSuppress = loadSuppress;
exports.saveSuppress = saveSuppress;
exports.snapshotFor = void 0;
exports.wallboardStats = wallboardStats;
exports.waterUse = waterUse;
var _bldCompliance = require("./bldCompliance");
var _bldOps = require("./bldOps");
var _bldSystems = require("./bldSystems");
// ============================================================================
// Building — data monitoring BMS (SIMULASI, menunggu integrasi IoT).
//
// Bacaan sensor di bawah adalah contoh. Yang BUKAN contoh: semua status yang
// punya sumber di layar lain dibaca dari sumber itu, supaya dua layar tidak
// memberi jawaban berbeda untuk hal yang sama:
//   sertifikasi lift/fire → Compliance & Sertifikasi
//   jadwal maintenance    → Maintenance → Preventive Maintenance
//   WO otomatis dari fault→ Maintenance → Work Order
//   konsumsi air          → Meter Energi & Utilitas
//
// Setiap baris membawa lokasi (b = gedung, f = lantai, z = zona) supaya layar
// bisa dikelompokkan menurut hierarki lokasi. Nilai yang tidak didukung
// perangkat = null → tampil "Not Available", bukan nol.
// ============================================================================

const hoursAgo = n => new Date(Date.now() - n * 3600000).toISOString();
const key = (name, tid) => `atlasone_bld_${name}_${tid ?? 'anon'}`;
const A = 'Gedung A';

// ── HVAC: chiller, AHU, suhu, kelembapan, tekanan, airflow ───────────────────
const HVAC = exports.HVAC = [{
  code: 'AHU-L3-01',
  kind: 'AHU',
  b: A,
  f: 'Lt.3',
  z: 'Open Office Lt.3',
  temp: 23.4,
  setpoint: 24,
  rh: 54,
  pressure: 248,
  pUnit: 'Pa',
  airflow: 5400,
  status: 'ok',
  src: 'BACnet/IP'
}, {
  code: 'AHU-L5-02',
  kind: 'AHU',
  b: A,
  f: 'Lt.5',
  z: 'Meeting Lt.5',
  temp: 25.9,
  setpoint: 24,
  rh: 63,
  pressure: null,
  pUnit: 'Pa',
  airflow: 4200,
  status: 'warn',
  src: 'Modbus TCP'
}, {
  code: 'CHLR-01',
  kind: 'Chiller',
  b: A,
  f: 'B1',
  z: 'Chiller Plant',
  temp: 7.1,
  setpoint: 7,
  rh: null,
  pressure: 4.2,
  pUnit: 'bar',
  airflow: null,
  status: 'ok',
  src: 'BACnet/IP'
}, {
  code: 'AHU-DC-01',
  kind: 'AHU',
  b: A,
  f: 'B1',
  z: 'Data Center',
  temp: 27.8,
  setpoint: 22,
  rh: 41,
  pressure: 171,
  pUnit: 'Pa',
  airflow: 3100,
  status: 'crit',
  src: 'BACnet/IP'
}];

// ── Lighting: status, jadwal yang terkonfigurasi di BMS, konsumsi ────────────
// Monitoring saja. Satu sirkuit lighting bisa melayani beberapa zona: `serves`.
const LIGHTING = exports.LIGHTING = [{
  code: 'LGT-L1-01',
  b: A,
  f: 'Lt.1',
  z: 'Lobby Utama',
  serves: ['Lobby Utama'],
  on: true,
  kwh: 8.2,
  schedule: '24 jam',
  src: 'KNX'
}, {
  code: 'LGT-L3-01',
  b: A,
  f: 'Lt.3',
  z: 'Lantai 3',
  serves: ['Open Office Lt.3', 'Meeting Room 3A–3D'],
  on: true,
  kwh: 14.5,
  schedule: 'Sen–Jum 07:00–19:00',
  src: 'KNX'
}, {
  code: 'LGT-L3-02',
  b: A,
  f: 'Lt.3',
  z: 'Koridor Lt.3',
  serves: ['Koridor'],
  on: true,
  kwh: 6.4,
  schedule: '24 jam',
  src: 'KNX'
}, {
  code: 'LGT-L5-01',
  b: A,
  f: 'Lt.5',
  z: 'Lantai 5',
  serves: ['Open Office Lt.5', 'Meeting Lt.5'],
  on: false,
  kwh: 0.0,
  schedule: 'Sen–Jum 07:00–19:00',
  src: 'KNX'
}, {
  code: 'LGT-B2-01',
  b: A,
  f: 'B2',
  z: 'Parkir B2',
  serves: ['Parkir B2'],
  on: true,
  kwh: 22.1,
  schedule: '24 jam',
  src: 'BACnet/IP'
}, {
  code: 'LGT-RT-01',
  b: A,
  f: 'Rooftop',
  z: 'Rooftop',
  serves: ['Rooftop'],
  on: false,
  kwh: null,
  schedule: 'Setiap hari 18:00–06:00',
  src: 'KNX'
}];
// Perubahan status yang teramati dicatat sebagai event.
const LIGHT_EVENTS = exports.LIGHT_EVENTS = [{
  at: hoursAgo(1.4),
  zone: 'Gedung A · Lt.5',
  change: 'ON → OFF',
  inSchedule: false,
  note: 'Padam di dalam jam jadwal BMS'
}, {
  at: hoursAgo(5.1),
  zone: 'Gedung A · Rooftop',
  change: 'ON → OFF',
  inSchedule: true,
  note: 'Sesuai jadwal BMS'
}, {
  at: hoursAgo(6.0),
  zone: 'Gedung A · Lt.3',
  change: 'OFF → ON',
  inSchedule: true,
  note: 'Sesuai jadwal BMS'
}];

// ── Elevator & escalator ─────────────────────────────────────────────────────
// Mode operasi mengikuti objek Lift dan Escalator di BACnet (ANSI/ASHRAE 135):
// Car_Mode untuk lift, Escalator_Mode untuk escalator. ESOPT menampilkan mode
// apa adanya dari sistem lift, lalu menurunkan satu status ringkas untuk operator.
const LIFT_MODES = exports.LIFT_MODES = {
  normal: 'Normal',
  vip: 'VIP',
  homing: 'Kembali ke lantai dasar',
  parking: 'Parkir',
  'attendant-control': 'Kendali operator',
  'firefighter-control': 'Kendali pemadam',
  'emergency-power': 'Daya darurat',
  inspection: 'Inspeksi / maintenance',
  'cabinet-recall': 'Recall',
  'earthquake-operation': 'Operasi gempa',
  'fire-operation': 'Operasi kebakaran',
  'out-of-service': 'Tidak beroperasi',
  'occupant-evacuation': 'Evakuasi penghuni',
  unknown: 'Tidak diketahui'
};
const ESCALATOR_MODES = exports.ESCALATOR_MODES = {
  up: 'Jalan naik',
  down: 'Jalan turun',
  stop: 'Berhenti',
  inspection: 'Inspeksi / maintenance',
  unknown: 'Tidak diketahui'
};
// status 'Normal' | 'Fault' dipertahankan: Overview dan Compliance membacanya.
const ELEVATORS = exports.ELEVATORS = [{
  code: 'LIFT-01',
  kind: 'lift',
  b: A,
  f: '—',
  mode: 'normal',
  door: 'Tertutup',
  at: 'Lt.5',
  status: 'Normal',
  trips: 412,
  fault: null,
  critical: false
}, {
  code: 'LIFT-02',
  kind: 'lift',
  b: A,
  f: '—',
  mode: 'parking',
  door: 'Tertutup',
  at: 'Lt.1',
  status: 'Normal',
  trips: 388,
  fault: null,
  critical: false
}, {
  code: 'LIFT-03',
  kind: 'lift',
  b: A,
  f: '—',
  mode: 'normal',
  door: 'Tertutup',
  at: 'Lt.3',
  status: 'Normal',
  trips: 96,
  fault: null,
  critical: false
}, {
  code: 'ESC-01',
  kind: 'escalator',
  b: A,
  f: 'Lt.1',
  mode: 'stop',
  door: null,
  at: null,
  status: 'Fault',
  trips: 0,
  fault: 'E-042 (drive)',
  critical: true
}];
/** Status ringkas untuk operator. Urutan = prioritas: gangguan mengalahkan yang lain. */
const LIFT_STATUS_META = exports.LIFT_STATUS_META = {
  'Gangguan': {
    c: 'badge-critical',
    d: 'Ada fault code dari sistem lift.'
  },
  'Darurat': {
    c: 'badge-critical',
    d: 'Mode kebakaran, pemadam, gempa, evakuasi, atau daya darurat.'
  },
  'Diblokir': {
    c: 'badge-critical',
    d: 'Tidak ada gangguan, tetapi PM terlambat pada jadwal yang ditandai blokir. Aturan ESOPT, bukan dari sistem lift.'
  },
  'Maintenance': {
    c: 'badge-warn',
    d: 'Mode inspeksi: sedang dikerjakan teknisi.'
  },
  'Tidak beroperasi': {
    c: 'badge-warn',
    d: 'Dimatikan (out of service) atau escalator berhenti tanpa fault.'
  },
  'Beroperasi': {
    c: 'badge-up',
    d: 'Mode normal, parkir, VIP, atau kendali operator; tanpa fault.'
  }
};
const EMERGENCY = ['fire-operation', 'firefighter-control', 'earthquake-operation', 'occupant-evacuation', 'emergency-power'];
const openWoFor = (wos, code) => wos.find(w => w.system === code && (0, _bldOps.woOpen)(w)) || null;
function elevatorRows(tid) {
  const comp = (0, _bldCompliance.loadCompliance)(tid),
    pms = _bldOps.PMs.load(tid),
    wos = _bldOps.WorkOrders.load(tid);
  return ELEVATORS.map(e => {
    const cert = comp.filter(c => c.system === e.code).sort((a, b) => String(b.expiry).localeCompare(String(a.expiry)))[0] || null;
    const pm = pms.filter(p => p.system === e.code).sort((a, b) => String(a.next).localeCompare(String(b.next)))[0] || null;
    const pmSt = pm ? (0, _bldOps.pmStatus)(pm, tid) : null;
    const blocked = !!pm && pmSt === 'overdue' && pm.blockIfOverdue;
    const shown = e.fault ? 'Gangguan' : EMERGENCY.includes(e.mode) ? 'Darurat' : blocked ? 'Diblokir' : e.mode === 'inspection' ? 'Maintenance' : e.mode === 'out-of-service' || e.mode === 'stop' ? 'Tidak beroperasi' : 'Beroperasi';
    return {
      ...e,
      cert,
      certSt: cert ? (0, _bldCompliance.complianceStatus)(cert) : null,
      pm,
      pmSt,
      blocked,
      wo: openWoFor(wos, e.code),
      shown,
      modeLabel: (e.kind === 'lift' ? LIFT_MODES : ESCALATOR_MODES)[e.mode] || e.mode
    };
  });
}

// ── Fire & life safety: smoke detector, sprinkler, fire pump, panel alarm ────
const FIRE_DEVICES = [{
  name: 'Panel alarm kebakaran',
  b: A,
  f: '—',
  system: 'FIRE-PNL',
  detail: '32 zona terpantau',
  cats: ['APAR / Fire System']
}, {
  name: 'Smoke detector',
  b: A,
  f: '—',
  system: 'FIRE-PNL',
  detail: '186 titik',
  cats: ['APAR / Fire System']
}, {
  name: 'Sprinkler',
  b: A,
  f: '—',
  system: '',
  detail: 'Tekanan jaringan 7,2 bar',
  cats: ['Sprinkle System / Zone']
}, {
  name: 'Fire pump',
  b: A,
  f: 'B2',
  system: '',
  detail: 'Standby · uji jalan mingguan',
  cats: ['Sprinkle System / Zone']
}];
function fireRows(tid) {
  const comp = (0, _bldCompliance.loadCompliance)(tid),
    wos = _bldOps.WorkOrders.load(tid);
  return FIRE_DEVICES.map(d => {
    // Fault detektor dilaporkan panel; WO yang belum selesai = belum kembali beroperasi.
    const wo = d.name === 'Smoke detector' || d.name === 'Panel alarm kebakaran' ? openWoFor(wos, d.system) : null;
    const insp = comp.filter(c => d.cats.includes(c.category)).sort((a, b) => String(a.expiry).localeCompare(String(b.expiry)))[0] || null;
    return {
      ...d,
      wo,
      insp,
      inspSt: insp ? (0, _bldCompliance.complianceStatus)(insp) : null,
      st: wo ? 'Fault' : 'Normal'
    };
  });
}

/** Alert life-safety aktif: severity tertinggi, tidak bisa di-suppress tanpa approval. */
function lifeSafetyAlerts(tid) {
  const out = [];
  (0, _bldCompliance.loadCompliance)(tid).filter(c => (0, _bldCompliance.isLifeSafety)(c.category)).forEach(c => {
    const st = (0, _bldCompliance.complianceStatus)(c);
    if (st === 'expired' || st === 'revoked') out.push({
      key: `cmp:${c.code}`,
      source: 'Compliance',
      msg: `${c.item} ${st === 'revoked' ? 'dicabut' : 'kedaluwarsa'}${c.system ? ` (${c.system})` : ''}`
    });
  });
  _bldOps.PMs.load(tid).filter(p => p.blockIfOverdue && (0, _bldOps.pmStatus)(p, tid) === 'overdue').forEach(p => out.push({
    key: `pm:${p.code}`,
    source: 'Preventive Maintenance',
    msg: `${p.code} ${p.system} terlambat ${-(0, _bldOps.daysUntil)(p.next)} hari — penggunaan diblokir`
  }));
  _bldOps.WorkOrders.load(tid).filter(w => w.lifeSafety && (0, _bldOps.woOpen)(w)).forEach(w => out.push({
    key: `wo:${w.code}`,
    source: 'Work Order',
    msg: `${w.system}: ${w.title} (${w.code} · ${w.status})`
  }));
  return out.map(a => ({
    ...a,
    sev: 'Kritis'
  }));
}
// Pengajuan suppress menunggu approval; alert tetap aktif sampai disetujui.
function loadSuppress(tid) {
  try {
    return JSON.parse(localStorage.getItem(key('suppress', tid))) || {};
  } catch {
    return {};
  }
}
function saveSuppress(tid, o) {
  try {
    localStorage.setItem(key('suppress', tid), JSON.stringify(o));
  } catch {}
}

// ── Access control & security: pintu/gerbang, event badge, alarm intrusi ─────
// ESOPT menerima event, tidak mengelola kredensial. Tidak ada identitas pemegang kartu.
const DOORS = exports.DOORS = [{
  code: 'BLD-ACS-01',
  name: 'Pintu Lobby Utama',
  b: A,
  f: 'Lt.1',
  st: 'Tertutup',
  granted: 642,
  denied: 3,
  alarm: null,
  cam: 'CAM-LB-01'
}, {
  code: 'BLD-ACS-09',
  name: 'Pintu Tangga Darurat Lt.5',
  b: A,
  f: 'Lt.5',
  st: 'Not Available',
  granted: null,
  denied: null,
  alarm: null,
  cam: null
}, {
  code: 'BLD-ACS-05',
  name: 'Pintu Data Center',
  b: A,
  f: 'B1',
  st: 'Terkunci',
  granted: 9,
  denied: 2,
  alarm: null,
  cam: 'CAM-B1-02'
}, {
  code: 'BLD-ACS-06',
  name: 'Pintu Ruang Panel LVMDP',
  b: A,
  f: 'B1',
  st: 'Dibuka paksa',
  granted: 1,
  denied: 0,
  alarm: 'Alarm intrusi',
  cam: 'CAM-B1-02'
}, {
  code: 'BLD-ACS-03',
  name: 'Gerbang Parkir B2',
  b: A,
  f: 'B2',
  st: 'Terbuka',
  granted: 211,
  denied: 0,
  alarm: null,
  cam: 'CAM-B2'
}];
const DOOR_BADGE = exports.DOOR_BADGE = {
  'Tertutup': 'badge-up',
  'Terkunci': 'badge-up',
  'Terbuka': 'badge-info',
  'Dibuka paksa': 'badge-critical',
  'Not Available': 'badge-unknown'
};

// ── CCTV & video analytics: kesehatan kamera + hasil analitik dari VMS ───────
// Hanya metadata/event/snapshot. Tanpa rekaman mentah, tanpa identifikasi wajah.
const CAMERAS = exports.CAMERAS = [{
  code: 'CAM-LB-01',
  b: A,
  f: 'Lt.1',
  loc: 'Lobby Utama',
  st: 'Online',
  last: hoursAgo(0.02)
}, {
  code: 'CAM-B1-01',
  b: A,
  f: 'B1',
  loc: 'Chiller Plant',
  st: 'Online',
  last: hoursAgo(0.02)
}, {
  code: 'CAM-B1-02',
  b: A,
  f: 'B1',
  loc: 'Koridor B1',
  st: 'Online',
  last: hoursAgo(0.03)
}, {
  code: 'CAM-B2',
  b: A,
  f: 'B2',
  loc: 'Parkir B2',
  st: 'Offline',
  last: hoursAgo(31)
}, {
  code: 'CAM-RT',
  b: A,
  f: 'Rooftop',
  loc: 'Rooftop',
  st: 'Fault',
  last: hoursAgo(7)
}];
const CAM_BADGE = exports.CAM_BADGE = {
  Online: 'badge-up',
  Offline: 'badge-critical',
  Fault: 'badge-warn'
};
const ANALYTIC_TYPES = exports.ANALYTIC_TYPES = ['Asap/api', 'Genangan/kebocoran', 'Kerusakan fisik/korosi', 'Keramaian', 'Pelanggaran APD'];
const ANALYTICS = exports.ANALYTICS = [{
  at: hoursAgo(2.2),
  cam: 'CAM-B1-01',
  type: 'Kerusakan fisik/korosi',
  conf: 78,
  note: 'Korosi pada flensa pipa chilled water',
  to: 'Predictive Maintenance'
}, {
  at: hoursAgo(3.5),
  cam: 'CAM-B1-02',
  type: 'Pelanggaran APD',
  conf: 86,
  note: 'Pekerja tanpa helm di koridor ruang panel',
  to: 'Security insight'
}, {
  at: hoursAgo(4.8),
  cam: 'CAM-LB-01',
  type: 'Keramaian',
  conf: 91,
  note: 'Antrean lift melebihi ambang 5 menit',
  to: 'Security insight'
}];
const snapshotFor = camCode => {
  const c = CAMERAS.find(x => x.code === camCode);
  return !c ? null : c.st === 'Online' ? `Snapshot ${c.code} tersedia` : null;
};

// ── IAQ per zona: CO₂, PM2.5, suhu, kelembapan, kebisingan ───────────────────
// Ambang default produk (usulan B-10); pelampauan menghasilkan Alert.
exports.snapshotFor = snapshotFor;
const IAQ_LIMITS = exports.IAQ_LIMITS = {
  co2: {
    label: 'CO₂',
    unit: 'ppm',
    max: 1000
  },
  pm25: {
    label: 'PM2.5',
    unit: 'µg/m³',
    max: 35
  },
  temp: {
    label: 'Suhu',
    unit: '°C',
    min: 20,
    max: 26
  },
  rh: {
    label: 'Kelembapan',
    unit: '%',
    min: 40,
    max: 60
  },
  noise: {
    label: 'Kebisingan',
    unit: 'dBA',
    max: 55
  }
};
const IAQ_ZONES = exports.IAQ_ZONES = [{
  b: A,
  f: 'Lt.1',
  zone: 'Lobby Utama',
  co2: 520,
  pm25: 38,
  temp: 24.6,
  rh: 57,
  noise: 61
}, {
  b: A,
  f: 'Lt.3',
  zone: 'Open Office Lt.3',
  co2: 640,
  pm25: 14,
  temp: 23.4,
  rh: 54,
  noise: 48
}, {
  b: A,
  f: 'Lt.5',
  zone: 'Open Office Lt.5',
  co2: 710,
  pm25: 16,
  temp: 24.2,
  rh: 52,
  noise: 50
}, {
  b: A,
  f: 'Lt.5',
  zone: 'Meeting Lt.5',
  co2: 1080,
  pm25: 18,
  temp: 25.9,
  rh: 63,
  noise: 52
}, {
  b: A,
  f: 'B1',
  zone: 'Data Center',
  co2: null,
  pm25: null,
  temp: 27.8,
  rh: 41,
  noise: null
}, {
  b: A,
  f: 'B2',
  zone: 'Parkir B2',
  co2: null,
  pm25: 22,
  temp: 29.1,
  rh: null,
  noise: null
}];
function iaqBreaches(z) {
  return Object.entries(IAQ_LIMITS).filter(([k, l]) => z[k] != null && (l.max != null && z[k] > l.max || l.min != null && z[k] < l.min)).map(([k]) => k);
}
/** Severity mengikuti kebijakan K3: CO₂/PM2.5 = Tinggi, selain itu Sedang. */
const iaqSeverity = keys => !keys.length ? null : keys.some(k => k === 'co2' || k === 'pm25') ? 'Tinggi' : 'Sedang';
/**
 * Ringkasan satu kelompok zona (lantai/gedung). Alert selalu dinilai per zona;
 * ringkasan menampilkan nilai TERBURUK supaya pelanggaran di satu zona tidak
 * tertutup rata-rata, dan rata-rata sebagai pembanding.
 *   CO₂, PM2.5, kebisingan → terburuk = tertinggi.
 *   Suhu, kelembapan       → terburuk = paling jauh dari tengah rentang nyaman.
 */
exports.iaqSeverity = iaqSeverity;
function iaqSummary(zones) {
  const worst = {},
    avg = {};
  Object.entries(IAQ_LIMITS).forEach(([k, l]) => {
    const vals = zones.map(z => z[k]).filter(v => v != null);
    if (!vals.length) {
      worst[k] = null;
      avg[k] = null;
      return;
    }
    avg[k] = Math.round(vals.reduce((a, v) => a + v, 0) / vals.length * 10) / 10;
    const mid = l.min != null ? (l.min + l.max) / 2 : null;
    worst[k] = mid == null ? Math.max(...vals) : vals.slice().sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))[0];
  });
  return {
    worst,
    avg
  };
}

// ── Water & plumbing: kebocoran, level tangki, pompa, konsumsi ───────────────
const WATER = exports.WATER = [{
  pt: 'Tandon Atas',
  b: A,
  f: 'Rooftop',
  kind: 'Level tangki',
  val: '82%',
  st: 'Normal',
  note: 'Ambang rendah 30%'
}, {
  pt: 'Pompa Booster',
  b: A,
  f: 'B1',
  kind: 'Status pompa',
  val: 'Aktif',
  st: 'Normal',
  note: '3,4 bar'
}, {
  pt: 'Tandon Bawah (GWT)',
  b: A,
  f: 'B2',
  kind: 'Level tangki',
  val: '67%',
  st: 'Normal',
  note: 'Ambang rendah 25%'
}, {
  pt: 'Pompa Transfer 03',
  b: A,
  f: 'B2',
  kind: 'Status pompa',
  val: 'Standby',
  st: 'Normal',
  note: 'Kembali beroperasi setelah WO-B-004'
}, {
  pt: 'Sensor Bocor B2',
  b: A,
  f: 'B2',
  kind: 'Kebocoran',
  val: 'Alarm',
  st: 'Alarm',
  note: 'Genangan dekat pompa transfer',
  cam: 'CAM-B2',
  incident: 'INC-B-001'
}];
function waterUse(tid) {
  return _bldOps.Meters.load(tid).filter(m => m.type === 'Air');
}

// ── Ringkasan untuk NOC Wallboard Building ───────────────────────────────────
// Status operasional, okupansi, alert aktif, dan status sertifikasi. TANPA angka finansial.
function wallboardStats(tid) {
  const wos = _bldOps.WorkOrders.load(tid);
  const scored = (0, _bldSystems.loadBldSystems)(tid).map(s => (0, _bldOps.healthOf)(s, wos).score).filter(v => v != null);
  const st = (0, _bldCompliance.loadCompliance)(tid).map(c => (0, _bldCompliance.complianceStatus)(c));
  return {
    health: scored.length ? Math.round(scored.reduce((a, v) => a + v, 0) / scored.length) : null,
    occPct: (0, _bldOps.weightedUtil)(_bldOps.Spaces.load(tid)),
    // pemakaian ruang, bukan jumlah orang
    certBad: st.filter(x => x === 'expired' || x === 'revoked').length,
    certSoon: st.filter(x => x === 'expiring').length,
    lifeSafety: lifeSafetyAlerts(tid).length
  };
}

// ── Simulasi Gedung B (data tambahan untuk uji penyaringan lokasi; bukan data nyata) ──
const B = 'Gedung B';
HVAC.push({
  code: 'AHU-B2-01',
  kind: 'AHU',
  b: B,
  f: 'B2',
  z: 'Parkir Basement',
  temp: 26.1,
  setpoint: 24,
  rh: 58,
  pressure: 160,
  pUnit: 'Pa',
  airflow: 3800,
  status: 'warn',
  src: 'BACnet/IP'
}, {
  code: 'AHU-B2-02',
  kind: 'AHU',
  b: B,
  f: 'Lt.2',
  z: 'Ruang Rapat Lt.2',
  temp: 23.0,
  setpoint: 24,
  rh: 50,
  pressure: 210,
  pUnit: 'Pa',
  airflow: 4600,
  status: 'ok',
  src: 'Modbus TCP'
}, {
  code: 'FCU-B4-01',
  kind: 'FCU',
  b: B,
  f: 'Lt.4',
  z: 'Open Office Lt.4',
  temp: 24.6,
  setpoint: 24,
  rh: 55,
  pressure: null,
  pUnit: 'Pa',
  airflow: 2100,
  status: 'ok',
  src: 'BACnet/IP'
});
LIGHTING.push({
  code: 'LGT-B-L2-01',
  b: B,
  f: 'Lt.2',
  z: 'Lantai 2',
  serves: ['Ruang Rapat Lt.2', 'Lobby Lt.2'],
  on: true,
  kwh: 9.8,
  schedule: 'Sen–Jum 07:00–19:00',
  src: 'KNX'
}, {
  code: 'LGT-B-L4-01',
  b: B,
  f: 'Lt.4',
  z: 'Lantai 4',
  serves: ['Open Office Lt.4'],
  on: false,
  kwh: 0.0,
  schedule: 'Sen–Jum 07:00–19:00',
  src: 'KNX'
}, {
  code: 'LGT-B-B2-01',
  b: B,
  f: 'B2',
  z: 'Basement',
  serves: ['Parkir Basement'],
  on: true,
  kwh: 18.4,
  schedule: '24 jam',
  src: 'BACnet/IP'
});
ELEVATORS.push({
  code: 'LIFT-B-01',
  kind: 'lift',
  b: B,
  f: '—',
  mode: 'normal',
  door: 'Tertutup',
  at: 'Lt.4',
  status: 'Normal',
  trips: 245,
  fault: null,
  critical: false
}, {
  code: 'LIFT-B-02',
  kind: 'lift',
  b: B,
  f: '—',
  mode: 'out-of-service',
  door: 'Tertutup',
  at: 'B2',
  status: 'Fault',
  trips: 0,
  fault: 'E-017 (door)',
  critical: false
});
FIRE_DEVICES.push({
  name: 'Panel alarm kebakaran Gedung B',
  b: B,
  f: '—',
  system: 'FIRE-PNL-B',
  detail: '18 zona terpantau',
  cats: ['APAR / Fire System']
}, {
  name: 'Hydrant Lt.2',
  b: B,
  f: 'Lt.2',
  system: '',
  detail: 'Tekanan 6,8 bar',
  cats: ['Sprinkle System / Zone']
});
DOORS.push({
  code: 'BLD-B-ACS-01',
  name: 'Pintu Lobby Gedung B',
  b: B,
  f: 'Lt.1',
  st: 'Terkunci',
  granted: 320,
  denied: 1,
  alarm: null,
  cam: 'CAM-B-LB-01'
}, {
  code: 'BLD-B-ACS-02',
  name: 'Pintu Tangga Darurat Gedung B',
  b: B,
  f: 'Lt.2',
  st: 'Dibuka paksa',
  granted: 0,
  denied: 0,
  alarm: 'Alarm intrusi',
  cam: 'CAM-B-TG-01'
});
CAMERAS.push({
  code: 'CAM-B-LB-01',
  b: B,
  f: 'Lt.1',
  loc: 'Lobby Gedung B',
  st: 'Online',
  last: hoursAgo(0.05)
}, {
  code: 'CAM-B-TG-01',
  b: B,
  f: 'Lt.2',
  loc: 'Tangga Darurat',
  st: 'Offline',
  last: hoursAgo(12)
});
});
