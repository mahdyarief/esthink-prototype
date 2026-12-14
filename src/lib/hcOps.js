esp.define("lib/hcOps.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.SOURCES = exports.Rooms = exports.Requests = exports.ROOM_TEMPLATES = exports.REQUEST_STATES = exports.READINESS_TEMPLATES = exports.PRODUCT_DEFAULT_VERSION = exports.Maintenance = exports.Loans = exports.HC_THRESHOLDS = exports.ExcursionCases = exports.DeviceHealth = exports.CssdSets = exports.Costs = exports.Cleaning = exports.Checklists = exports.CSSD_STATES = exports.CRITERIA = exports.COST_CATS = exports.CLEAN_STATES = exports.CASE_STAGES = exports.CASE_DECISIONS = void 0;
exports.calibrationCompliance = calibrationCompliance;
exports.coldSummary = void 0;
exports.computeReadiness = computeReadiness;
exports.daysUntil = void 0;
exports.facilityStatus = facilityStatus;
exports.hcFinance = hcFinance;
exports.hcThreshold = hcThreshold;
exports.lastLocation = lastLocation;
exports.loadHcOverrides = loadHcOverrides;
exports.loadReadiness = loadReadiness;
exports.loadTemplateOverrides = loadTemplateOverrides;
exports.openCaseOf = exports.nextDueOf = exports.nextCaseCode = void 0;
exports.roomStatus = roomStatus;
exports.saveHcOverrides = saveHcOverrides;
exports.saveTemplateOverrides = saveTemplateOverrides;
exports.templateFor = templateFor;
exports.today = exports.templateTypeOf = void 0;
exports.utilizationByWard = utilizationByWard;
var _hcAssets = require("./hcAssets");
var _connectors = require("./connectors");
// ============================================================================
// Healthcare — data operasional per tenant (localStorage).
//
// Tujuannya: setiap angka di layar Healthcare punya sumber input yang jelas.
//   • Tiap catatan membawa `source` (Input manual, Scan QR, Impor, Sensor).
//   • Readiness DIHITUNG dari kalibrasi, PM, pembersihan, dan checklist; bukan
//     dipilih dari dropdown (FR-HC-006/007, FIN-L1-HC-02).
//   • Konfigurasi dua lapis, karena ESOPT dijual Estrada ke banyak RS:
//     default produk (milik Estrada) dan nilai per RS (override tenant).
//
// Semua default di bawah adalah USULAN yang menunggu keputusan Estrada; kode T-xx
// merujuk daftar threshold di dokumen pertanyaan ke Estrada.
// ============================================================================

const key = (name, tid) => `atlasone_hc_${name}_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'o' + Math.random().toString(36).slice(2, 9);
const DAY = 86400000;
const isoDay = d => new Date(d).toISOString().slice(0, 10);
const daysAgo = n => isoDay(Date.now() - n * DAY);
const hoursAgo = n => new Date(Date.now() - n * 3600000).toISOString();
const today = () => isoDay(Date.now());
exports.today = today;
const SOURCES = exports.SOURCES = ['Input manual', 'Scan QR', 'Impor file', 'Sensor/Connector', 'Sistem CSSD'];

// Penyimpanan generik: seed sekali per tenant, tanggal contoh relatif ke hari pertama dibuka.
function store(name, seed) {
  const load = tid => {
    try {
      const raw = localStorage.getItem(key(name, tid));
      if (raw) {
        const a = JSON.parse(raw);
        if (Array.isArray(a)) return a;
      }
    } catch {}
    const seeded = seed().map(s => ({
      id: uid(),
      ...s
    }));
    save(tid, seeded);
    return seeded;
  };
  const save = (tid, list) => {
    try {
      localStorage.setItem(key(name, tid), JSON.stringify(list));
    } catch {}
  };
  return {
    load,
    save,
    add: (tid, r) => {
      const next = [...load(tid), {
        id: uid(),
        ...r
      }];
      save(tid, next);
      return next;
    },
    update: (tid, id, p) => {
      const next = load(tid).map(r => r.id === id ? {
        ...r,
        ...p
      } : r);
      save(tid, next);
      return next;
    },
    remove: (tid, id) => {
      const next = load(tid).filter(r => r.id !== id);
      save(tid, next);
      return next;
    }
  };
}

// ── Konfigurasi: default produk (Estrada) + nilai per RS ─────────────────────
const PRODUCT_DEFAULT_VERSION = exports.PRODUCT_DEFAULT_VERSION = 'Default produk v0 (usulan, menunggu Estrada)';
const HC_THRESHOLDS = exports.HC_THRESHOLDS = [{
  k: 'calDueDays',
  ref: 'T-14',
  label: 'Peringatan sebelum kalibrasi jatuh tempo',
  unit: 'hari',
  def: 30
}, {
  k: 'pmGraceDays',
  ref: 'T-15',
  label: 'Toleransi PM terlambat sebelum menurunkan readiness',
  unit: 'hari',
  def: 0
}, {
  k: 'calIntervalMo',
  ref: 'T-13',
  label: 'Interval kalibrasi default',
  unit: 'bulan',
  def: 12
}, {
  k: 'scanFreshHrs',
  ref: 'T-23',
  label: 'Lokasi confidence tinggi bila scan terakhir kurang dari',
  unit: 'jam',
  def: 24
}, {
  k: 'scanStaleDays',
  ref: 'T-23',
  label: 'Lokasi confidence rendah bila scan terakhir lebih dari',
  unit: 'hari',
  def: 7
}, {
  k: 'lostDays',
  ref: 'T-24',
  label: 'Alat dianggap hilang setelah tanpa scan',
  unit: 'hari',
  def: 7
}, {
  k: 'transitHrs',
  ref: 'T-24',
  label: 'Batas waktu transit',
  unit: 'jam',
  def: 4
}, {
  k: 'tempCritMin',
  ref: 'T-04',
  label: 'Excursion menjadi kritis setelah',
  unit: 'menit',
  def: 15
}, {
  k: 'utilHighPct',
  ref: 'T-25',
  label: 'Utilization dianggap tinggi di atas',
  unit: '%',
  def: 80
}, {
  k: 'minReadyPct',
  ref: 'T-22',
  label: 'Minimum readiness alat kritis per ward',
  unit: '%',
  def: 80
}];
const CFG = tid => key('config', tid);
function loadHcOverrides(tid) {
  try {
    return JSON.parse(localStorage.getItem(CFG(tid))) || {};
  } catch {
    return {};
  }
}
function saveHcOverrides(tid, o) {
  try {
    localStorage.setItem(CFG(tid), JSON.stringify(o));
  } catch {}
}
function hcThreshold(tid, k, ov = loadHcOverrides(tid)) {
  const v = ov[k];
  if (v !== undefined && v !== '') return Number(v);
  return HC_THRESHOLDS.find(t => t.k === k)?.def;
}

// ── Template readiness per tipe alat (FR-HC-006/007) ─────────────────────────
// [kunci, bobot, kritis]. Kriteria otomatis dibaca dari catatan; sisanya checklist.
const CRITERIA = exports.CRITERIA = {
  operasi: {
    l: 'Uji fungsi operasi',
    auto: false
  },
  uji_mandiri: {
    l: 'Uji mandiri (self-test)',
    auto: false
  },
  baterai: {
    l: 'Baterai cukup',
    auto: false
  },
  aksesori: {
    l: 'Aksesori lengkap',
    auto: false
  },
  consumable: {
    l: 'Consumable tersedia',
    auto: false
  },
  kalibrasi: {
    l: 'Kalibrasi berlaku',
    auto: true
  },
  maintenance: {
    l: 'PM tidak terlambat',
    auto: true
  },
  pembersihan: {
    l: 'Sudah dibersihkan',
    auto: true
  }
};
const READINESS_TEMPLATES = exports.READINESS_TEMPLATES = [{
  type: 'Ventilator',
  crit: [['operasi', 25, 1], ['uji_mandiri', 15, 1], ['kalibrasi', 20, 1], ['maintenance', 10, 0], ['pembersihan', 15, 1], ['aksesori', 10, 0], ['baterai', 5, 0]]
}, {
  type: 'Patient Monitor',
  crit: [['operasi', 30, 1], ['kalibrasi', 20, 1], ['maintenance', 10, 0], ['pembersihan', 10, 0], ['aksesori', 15, 0], ['baterai', 15, 0]]
}, {
  type: 'Infusion Pump',
  crit: [['operasi', 30, 1], ['kalibrasi', 25, 1], ['maintenance', 10, 0], ['pembersihan', 15, 0], ['consumable', 10, 0], ['baterai', 10, 0]]
}, {
  type: 'Defibrillator',
  crit: [['operasi', 25, 1], ['uji_mandiri', 25, 1], ['kalibrasi', 20, 1], ['maintenance', 10, 0], ['baterai', 20, 1]]
}, {
  type: 'USG',
  crit: [['operasi', 35, 1], ['kalibrasi', 20, 0], ['maintenance', 10, 0], ['pembersihan', 25, 1], ['aksesori', 10, 0]]
}, {
  type: 'X-Ray',
  crit: [['operasi', 30, 1], ['uji_mandiri', 25, 1], ['kalibrasi', 30, 1], ['maintenance', 15, 0]]
}, {
  type: 'Cold-chain Storage',
  crit: [['operasi', 40, 1], ['kalibrasi', 40, 1], ['maintenance', 20, 0]]
}, {
  type: 'Umum',
  crit: [['operasi', 40, 1], ['kalibrasi', 30, 0], ['maintenance', 15, 0], ['pembersihan', 15, 0]]
}];
const TPL = tid => key('templates', tid);
function loadTemplateOverrides(tid) {
  try {
    return JSON.parse(localStorage.getItem(TPL(tid))) || {};
  } catch {
    return {};
  }
}
function saveTemplateOverrides(tid, o) {
  try {
    localStorage.setItem(TPL(tid), JSON.stringify(o));
  } catch {}
}
const templateTypeOf = asset => {
  if ((0, _hcAssets.isColdUnit)(asset)) return 'Cold-chain Storage';
  const n = String(asset?.name || '').toLowerCase();
  return READINESS_TEMPLATES.find(t => n.includes(t.type.toLowerCase()))?.type || 'Umum';
};
exports.templateTypeOf = templateTypeOf;
function templateFor(tid, asset, ov = loadTemplateOverrides(tid)) {
  const type = templateTypeOf(asset);
  const base = READINESS_TEMPLATES.find(t => t.type === type);
  return {
    type,
    crit: ov[type] || base.crit,
    customized: !!ov[type]
  };
}

// ── Catatan operasional, semuanya punya sumber ───────────────────────────────
const addMonths = (iso, m) => {
  const d = new Date(iso + 'T00:00:00');
  d.setMonth(d.getMonth() + Number(m || 0));
  return isoDay(d.getTime() + 12 * 3600000);
};
const nextDueOf = r => r.date ? addMonths(r.date, r.intervalMo) : '';
exports.nextDueOf = nextDueOf;
const daysUntil = (iso, now = Date.now()) => iso ? Math.ceil((new Date(iso + 'T23:59:59').getTime() - now) / DAY) : null;
exports.daysUntil = daysUntil;
const M = (assetCode, type, ago, intervalMo, provider, result, certNo, cost) => ({
  assetCode,
  type,
  date: daysAgo(ago),
  intervalMo,
  provider,
  result,
  certNo,
  cost,
  source: 'Input manual',
  by: 'Biomedis'
});
const Maintenance = exports.Maintenance = store('maintenance', () => [M('HC-VENT-01', 'Kalibrasi', 90, 12, 'BPAFK', 'Lulus', 'KAL/2026/0112', 1500000), M('HC-VENT-01', 'PM', 30, 6, 'Internal IPSRS', 'Lulus', '', 350000), M('HC-MON-04', 'Kalibrasi', 340, 12, 'BPAFK', 'Lulus', 'KAL/2025/0931', 900000), M('HC-MON-04', 'PM', 60, 6, 'Internal IPSRS', 'Lulus', '', 200000), M('HC-INF-11', 'Kalibrasi', 400, 12, 'Vendor B.Braun', 'Lulus', 'KAL/2025/0640', 800000), M('HC-INF-11', 'PM', 80, 6, 'Internal IPSRS', 'Lulus', '', 150000), M('HC-DEF-02', 'Kalibrasi', 60, 12, 'BPAFK', 'Lulus', 'KAL/2026/0301', 1100000), M('HC-DEF-02', 'PM', 60, 6, 'Internal IPSRS', 'Lulus', '', 250000), M('HC-USG-03', 'Kalibrasi', 120, 12, 'Vendor GE', 'Lulus', 'KAL/2026/0077', 1800000), M('HC-USG-03', 'PM', 45, 6, 'Vendor GE', 'Lulus', '', 900000), M('HC-XRAY-01', 'Kalibrasi', 200, 12, 'BPAFK', 'Lulus', 'KAL/2026/0018', 3500000), M('HC-XRAY-01', 'PM', 100, 6, 'Vendor Siemens', 'Lulus', '', 2100000), M('HC-CC-01', 'Kalibrasi', 100, 12, 'Lab Kalibrasi', 'Lulus', 'KAL/2026/0140', 500000), M('HC-CC-02', 'Kalibrasi', 100, 12, 'Lab Kalibrasi', 'Lulus', 'KAL/2026/0141', 500000), M('HC-CC-03', 'Kalibrasi', 100, 12, 'Lab Kalibrasi', 'Lulus', 'KAL/2026/0142', 500000), M('HC-CC-04', 'Kalibrasi', 100, 12, 'Lab Kalibrasi', 'Lulus', 'KAL/2026/0143', 500000)]);
const C = (assetCode, ago, answers) => ({
  assetCode,
  at: hoursAgo(ago * 24),
  by: 'Teknisi Biomedis',
  source: 'Input manual',
  answers
});
const ALL_OK = {
  operasi: true,
  uji_mandiri: true,
  baterai: true,
  aksesori: true,
  consumable: true
};
const Checklists = exports.Checklists = store('checklists', () => [C('HC-VENT-01', 1, ALL_OK), C('HC-MON-04', 1, {
  ...ALL_OK,
  baterai: false
}), C('HC-INF-11', 2, ALL_OK), C('HC-DEF-02', 1, ALL_OK), C('HC-USG-03', 3, ALL_OK), C('HC-XRAY-01', 2, {
  ...ALL_OK,
  uji_mandiri: false
}), C('HC-CC-01', 5, ALL_OK), C('HC-CC-02', 5, ALL_OK), C('HC-CC-03', 5, ALL_OK), C('HC-CC-04', 5, ALL_OK)]);
const CLEAN_STATES = exports.CLEAN_STATES = ['Bersih', 'Perlu dibersihkan', 'Sedang dibersihkan'];
const Cleaning = exports.Cleaning = store('cleaning', () => [{
  assetCode: 'HC-USG-03',
  state: 'Perlu dibersihkan',
  at: hoursAgo(5),
  by: 'Ns. Rina',
  source: 'Input manual'
}]);
const L = (assetCode, from, to, by, outH, inH, source = 'Scan QR') => ({
  assetCode,
  from,
  to,
  by,
  out: hoursAgo(outH),
  in: inH == null ? null : hoursAgo(inH),
  source
});
const Loans = exports.Loans = store('loans', () => [L('HC-VENT-01', 'Gudang Alat', 'ICU', 'Ns. Dewi', 120, null), L('HC-MON-04', 'Gudang Alat', 'ICU', 'Ns. Dewi', 100, 20), L('HC-DEF-02', 'Gudang Alat', 'IGD', 'Ns. Andi', 60, 30), L('HC-USG-03', 'Poli', 'Bangsal B', 'Ns. Rina', 30, 5), L('HC-INF-11', 'Bangsal A', 'Bangsal A', 'Ns. Sari', 150, 90, 'Input manual')]);
const REQUEST_STATES = exports.REQUEST_STATES = {
  Menunggu: 'badge-warn',
  Dialokasikan: 'badge-up',
  Ditolak: 'badge-unknown'
};
const Requests = exports.Requests = store('requests', () => [{
  code: 'REQ-119',
  item: 'Infusion Pump',
  ward: 'Bangsal A',
  qty: 1,
  by: 'Ns. Sari',
  at: hoursAgo(3),
  st: 'Menunggu',
  emergency: false,
  reason: '',
  assetCode: '',
  source: 'Input manual'
}]);
const CSSD_STATES = exports.CSSD_STATES = [['Steril', 'ok'], ['Proses Sterilisasi', 'warn'], ['Kotor / Antre', 'crit']];
const CssdSets = exports.CssdSets = store('cssd', () => [{
  name: 'Set Bedah Mayor',
  state: 'Steril',
  qty: 24,
  at: hoursAgo(2),
  by: 'Petugas CSSD',
  source: 'Input manual'
}, {
  name: 'Set Bedah Minor',
  state: 'Proses Sterilisasi',
  qty: 12,
  at: hoursAgo(1),
  by: 'Petugas CSSD',
  source: 'Input manual'
}, {
  name: 'Instrumen Endoskopi',
  state: 'Steril',
  qty: 8,
  at: hoursAgo(4),
  by: 'Petugas CSSD',
  source: 'Input manual'
}, {
  name: 'Set Partus',
  state: 'Kotor / Antre',
  qty: 6,
  at: hoursAgo(1),
  by: 'Petugas CSSD',
  source: 'Input manual'
}]);
// Template syarat per jenis ruang (FR-HC-017/018): alat wajib & sistem lingkungan wajib.
const ROOM_TEMPLATES = exports.ROOM_TEMPLATES = {
  'Ruang Operasi': {
    req: ['Ventilator', 'Defibrillator'],
    facility: ['Medical Gas', 'HVAC & Utilities']
  },
  'Isolasi': {
    req: ['Ventilator'],
    facility: ['HVAC & Utilities']
  },
  'IGD Resusitasi': {
    req: ['Defibrillator', 'Infusion Pump'],
    facility: ['Medical Gas']
  },
  'ICU': {
    req: ['Ventilator', 'Patient Monitor', 'Infusion Pump'],
    facility: ['Medical Gas', 'Critical Power']
  }
};
const Rooms = exports.Rooms = store('rooms', () => [{
  name: 'OK 1 (Bedah)',
  type: 'Ruang Operasi',
  assets: 'HC-VENT-01, HC-DEF-02',
  clean: true,
  at: hoursAgo(3),
  by: 'Housekeeping',
  source: 'Input manual'
}, {
  name: 'OK 2 (Bedah)',
  type: 'Ruang Operasi',
  assets: 'HC-VENT-01, HC-DEF-02',
  clean: false,
  at: hoursAgo(1),
  by: 'Housekeeping',
  source: 'Input manual'
}, {
  name: 'Isolasi 3',
  type: 'Isolasi',
  assets: 'HC-VENT-01',
  clean: true,
  at: hoursAgo(6),
  by: 'Housekeeping',
  source: 'Input manual'
}, {
  name: 'IGD Resusitasi',
  type: 'IGD Resusitasi',
  assets: 'HC-DEF-02, HC-INF-11',
  clean: true,
  at: hoursAgo(2),
  by: 'Housekeeping',
  source: 'Input manual'
}]);
// Data device health datang dari gateway lewat connector; nilai tak didukung = Not Available.
const DeviceHealth = exports.DeviceHealth = store('device', () => [{
  assetCode: 'HC-VENT-01',
  online: true,
  batt: 92,
  signal: 'Kuat',
  seenMin: 0,
  gw: 'GW-ICU-1',
  connectorCode: 'CON-HC-001'
}, {
  assetCode: 'HC-MON-04',
  online: true,
  batt: 34,
  signal: 'Sedang',
  seenMin: 1,
  gw: 'GW-ICU-1',
  connectorCode: 'CON-HC-001'
}, {
  assetCode: 'HC-INF-11',
  online: true,
  batt: null,
  signal: 'Lemah',
  seenMin: 4,
  gw: 'GW-BA-2',
  connectorCode: 'CON-HC-001'
}, {
  assetCode: 'HC-USG-03',
  online: false,
  batt: null,
  signal: null,
  seenMin: 120,
  gw: null,
  connectorCode: 'CON-HC-001'
}]);
const COST_CATS = exports.COST_CATS = ['Sewa', 'Kalibrasi', 'Perbaikan', 'Maintenance', 'Transfer', 'Sewa Darurat'];
const K = (assetCode, cat, amount, ago, note = '') => ({
  assetCode,
  cat,
  amount,
  date: daysAgo(ago),
  note,
  source: 'Input manual',
  by: 'Keuangan RS'
});
const Costs = exports.Costs = store('costs', () => [K('HC-XRAY-01', 'Perbaikan', 8500000, 12, 'Ganti sensor'), K('HC-XRAY-01', 'Sewa Darurat', 6000000, 10, 'Sewa unit pengganti'), K('HC-USG-03', 'Sewa', 5000000, 15, 'Sewa bulanan probe'), K('HC-VENT-01', 'Maintenance', 2400000, 20), K('HC-MON-04', 'Maintenance', 1200000, 25), K('HC-INF-11', 'Perbaikan', 900000, 18)]);
const S = 'Sensor/Connector';
const CASE_STAGES = exports.CASE_STAGES = ['Terbuka', 'Diakui', 'Tindakan Korektif', 'Review Quality', 'Selesai'];
const CASE_DECISIONS = exports.CASE_DECISIONS = ['Stok dirilis', 'Stok dikarantina', 'Stok dibuang', 'Tidak ada stok terdampak'];
const ExcursionCases = exports.ExcursionCases = store('cases', () => []);
const openCaseOf = (cases, unitCode) => cases.find(c => c.unitCode === unitCode && c.stage !== 'Selesai');
exports.openCaseOf = openCaseOf;
const nextCaseCode = tid => 'EXC-' + String(ExcursionCases.load(tid).length + 1).padStart(3, '0');

// ── Readiness: dihitung, dengan urutan status yang diusulkan ke Estrada (Q-15) ─
exports.nextCaseCode = nextCaseCode;
function computeReadiness(asset, ctx) {
  const {
    tid,
    maint,
    checks,
    clean,
    now = Date.now()
  } = ctx;
  const ov = ctx.ov ?? loadHcOverrides(tid),
    tplOv = ctx.tplOv ?? loadTemplateOverrides(tid);
  const reasons = [];
  const tpl = templateFor(tid, asset, tplOv);
  const recs = maint.filter(r => r.assetCode === asset.code).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const cal = recs.find(r => r.type === 'Kalibrasi'),
    pm = recs.find(r => r.type === 'PM');
  const openFix = recs.find(r => r.type === 'Korektif' && r.result !== 'Lulus');
  const check = checks.filter(c => c.assetCode === asset.code).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const cleanRec = clean.filter(c => c.assetCode === asset.code).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const calLeft = cal ? daysUntil(nextDueOf(cal), now) : null;
  const pmLeft = pm ? daysUntil(nextDueOf(pm), now) : null;
  const pmGrace = hcThreshold(tid, 'pmGraceDays', ov),
    calDue = hcThreshold(tid, 'calDueDays', ov);
  const pass = {
    kalibrasi: !!cal && cal.result !== 'Gagal' && calLeft >= 0,
    maintenance: !pm || pmLeft >= -pmGrace,
    pembersihan: !cleanRec || cleanRec.state === 'Bersih'
  };
  const passed = k => k in pass ? pass[k] : check ? check.answers?.[k] !== false : false;
  const total = tpl.crit.reduce((s, [, w]) => s + Number(w), 0);
  const got = tpl.crit.reduce((s, [k, w]) => s + (passed(k) ? Number(w) : 0), 0);
  const score = total ? Math.round(got / total * 100) : 0;
  const has = k => tpl.crit.some(c => c[0] === k);
  const critFail = tpl.crit.filter(([k,, c]) => c && !(k in pass) && check && !passed(k)).map(([k]) => CRITERIA[k].l);
  const softFail = tpl.crit.filter(([k,, c]) => !c && !(k in pass) && check && !passed(k) && !['aksesori', 'consumable'].includes(k)).map(([k]) => CRITERIA[k].l);
  const out = (state, why) => ({
    state,
    reasons: why,
    score,
    tpl: tpl.type,
    cal,
    pm,
    calLeft,
    pmLeft,
    check
  });
  if (asset.adminStatus === 'Dinonaktifkan') return out('OUT_OF_SERVICE', ['Dinonaktifkan secara administratif']);
  if (cal?.result === 'Gagal') return out('QUARANTINED', [`Kalibrasi ${cal.date} gagal; menunggu rilis`]);
  if (openFix) return out('WAITING_MAINTENANCE', ['Ada perbaikan korektif yang belum selesai']);
  if (pm && pmLeft < -pmGrace) return out('WAITING_MAINTENANCE', [`PM terlambat ${-pmLeft} hari`]);
  if (has('kalibrasi') && cal && calLeft < 0) return out('WAITING_CALIBRATION', [`Kalibrasi lewat ${-calLeft} hari`]);
  if (has('pembersihan') && cleanRec && cleanRec.state !== 'Bersih') return out('WAITING_CLEANING', [`${cleanRec.state} (${cleanRec.by})`]);
  if (has('aksesori') && check && !passed('aksesori')) return out('MISSING_ACCESSORY', ['Checklist: aksesori tidak lengkap']);
  if (has('consumable') && check && !passed('consumable')) return out('MISSING_CONSUMABLE', ['Checklist: consumable tidak tersedia']);
  if (critFail.length) return out('NOT_READY', critFail.map(l => `Gagal: ${l}`));
  if (!check) reasons.push('Checklist belum diisi');
  if (has('kalibrasi') && !cal) reasons.push('Belum ada catatan kalibrasi');
  if (cal && calLeft <= calDue) reasons.push(`Kalibrasi jatuh tempo ${calLeft} hari lagi`);
  softFail.forEach(l => reasons.push(`Perhatian: ${l}`));
  return reasons.length ? out('READY_WITH_WARNING', reasons) : out('READY', ['Semua kriteria terpenuhi']);
}

/** Aset medis & cold-chain beserta readiness terhitung. Fasilitas tidak punya readiness alat. */
function loadReadiness(tid) {
  const ctx = {
    tid,
    maint: Maintenance.load(tid),
    checks: Checklists.load(tid),
    clean: Cleaning.load(tid)
  };
  const connectors = (0, _connectors.connectorsFor)(tid, 'hc');
  return (0, _hcAssets.loadHcAssets)(tid).filter(a => !(0, _hcAssets.isFacility)(a)).map(a => {
    const calc = computeReadiness(a, ctx);
    // Unit cold chain yang sedang excursion tidak boleh tampil siap penuh; keputusan stok ada di kasusnya.
    if ((0, _hcAssets.isColdUnit)(a) && (0, _hcAssets.coldUnitStatus)(a, connectors) === 'excursion' && calc.state === 'READY') return {
      ...a,
      calc: {
        ...calc,
        state: 'READY_WITH_WARNING',
        reasons: ['Sedang excursion; lihat kasus di Cold-Chain & Facility']
      }
    };
    return {
      ...a,
      calc
    };
  });
}

/** FIN-L1-HC-04: alat terkalibrasi dalam jatuh tempo / alat yang wajib kalibrasi × 100. */
function calibrationCompliance(tid, list = loadReadiness(tid)) {
  const active = list.filter(a => a.adminStatus !== 'Dinonaktifkan');
  if (!active.length) return null;
  const ok = active.filter(a => a.calc.cal && a.calc.cal.result !== 'Gagal' && a.calc.calLeft >= 0).length;
  return Math.round(ok / active.length * 100);
}

// ── Lokasi & utilization, dari check-in/out ──────────────────────────────────
function lastLocation(tid, asset, loans = Loans.load(tid), now = Date.now()) {
  const last = loans.filter(l => l.assetCode === asset.code).sort((a, b) => String(b.in || b.out).localeCompare(String(a.in || a.out)))[0];
  if (!last) return {
    place: asset.ward || '—',
    source: 'Input registry',
    confidence: 'Rendah',
    lost: false,
    open: false
  };
  const at = new Date(last.in || last.out).getTime();
  const hrs = (now - at) / 3600000,
    ov = loadHcOverrides(tid);
  const confidence = hrs < hcThreshold(tid, 'scanFreshHrs', ov) ? 'Tinggi' : hrs > hcThreshold(tid, 'scanStaleDays', ov) * 24 ? 'Rendah' : 'Sedang';
  return {
    place: last.in ? last.returnTo || last.from : last.to,
    source: last.source,
    confidence,
    lost: hrs > hcThreshold(tid, 'lostDays', ov) * 24,
    open: !last.in,
    at: last.in || last.out
  };
}
/** FIN-L1-HC-01 sementara: waktu dipinjam / waktu tersedia, 7 hari terakhir (Q-21). */
function utilizationByWard(tid, list = loadReadiness(tid), loans = Loans.load(tid), now = Date.now()) {
  const span = 7 * DAY,
    from = now - span,
    wards = {};
  list.filter(a => !(0, _hcAssets.isColdUnit)(a)).forEach(a => {
    const used = loans.filter(l => l.assetCode === a.code).reduce((s, l) => {
      const st = Math.max(new Date(l.out).getTime(), from),
        en = l.in ? new Date(l.in).getTime() : now;
      return s + Math.max(0, en - st);
    }, 0);
    const w = a.ward || 'Tanpa ward';
    wards[w] = wards[w] || {
      used: 0,
      avail: 0,
      n: 0
    };
    wards[w].used += used;
    wards[w].avail += span;
    wards[w].n += 1;
  });
  return Object.entries(wards).map(([ward, v]) => ({
    ward,
    n: v.n,
    pct: Math.round(v.used / v.avail * 100)
  })).sort((a, b) => b.pct - a.pct);
}

// ── Kesiapan ruang, dihitung dari template (FR-HC-017/018) ───────────────────
function roomStatus(room, list, facilities) {
  const tpl = ROOM_TEMPLATES[room.type] || {
    req: [],
    facility: []
  };
  const codes = String(room.assets || '').split(',').map(s => s.trim()).filter(Boolean);
  const here = list.filter(a => codes.includes(a.code));
  const usable = a => (0, _hcAssets.readinessBucket)(a.calc.state) !== 'down' && !['WAITING_CALIBRATION', 'WAITING_MAINTENANCE', 'WAITING_CLEANING'].includes(a.calc.state);
  const missing = tpl.req.filter(t => !here.some(a => usable(a) && a.name.toLowerCase().includes(t.toLowerCase())));
  const badEnv = tpl.facility.filter(sys => {
    const f = facilities.filter(x => x.sys === sys);
    return !f.length || f.some(x => x.status === 'crit') || f.every(x => x.status === 'nodata');
  });
  const why = [];
  if (missing.length) why.push(`Alat wajib tidak siap: ${missing.join(', ')}`);
  if (badEnv.length) why.push(`Sistem belum terverifikasi: ${badEnv.join(', ')}`);
  if (!room.clean) why.push('Belum selesai dibersihkan');
  if (missing.length) return {
    st: 'Alat kurang',
    c: 'var(--down)',
    why
  };
  if (!room.clean) return {
    st: 'Pembersihan',
    c: 'var(--warn)',
    why
  };
  if (badEnv.length) return {
    st: 'Lingkungan belum sesuai',
    c: 'var(--warn)',
    why
  };
  return {
    st: 'Siap',
    c: 'var(--up)',
    why: ['Semua syarat template terpenuhi']
  };
}

/** Status fasilitas dari connector: tanpa connector aktif atau tanpa bacaan = Not Available. */
function facilityStatus(f, connectors) {
  const conn = connectors.find(c => c.code === f.connectorCode);
  if (!conn || conn.status === 'disabled' || conn.status === 'failed' || !f.reading) return 'nodata';
  return f.health || 'ok';
}
const coldSummary = tid => {
  const connectors = (0, _connectors.connectorsFor)(tid, 'hc');
  const units = (0, _hcAssets.loadHcAssets)(tid).filter(_hcAssets.isColdUnit).map(u => (0, _hcAssets.coldUnitStatus)(u, connectors));
  return {
    total: units.length,
    ok: units.filter(s => s === 'ok' || s === 'warn').length,
    excursion: units.filter(s => s === 'excursion').length
  };
};

// ── Finansial Healthcare, dari catatan biaya & kalibrasi (FR-HC-030, 031, 038) ─
exports.coldSummary = coldSummary;
function hcFinance(tid, now = Date.now()) {
  const list = loadReadiness(tid),
    loans = Loans.load(tid);
  const since = now - 30 * DAY,
    inPeriod = d => new Date(d).getTime() >= since;
  const rows = [...Costs.load(tid).filter(c => inPeriod(c.date)).map(c => ({
    assetCode: c.assetCode,
    cat: c.cat,
    amount: Number(c.amount) || 0,
    source: c.source
  })), ...Maintenance.load(tid).filter(r => inPeriod(r.date) && Number(r.cost)).map(r => ({
    assetCode: r.assetCode,
    cat: r.type === 'Kalibrasi' ? 'Kalibrasi' : 'Maintenance',
    amount: Number(r.cost),
    source: r.source
  }))];
  const sum = f => rows.filter(f).reduce((s, r) => s + r.amount, 0);
  const total = sum(() => true);
  const uses = loans.filter(l => inPeriod(l.out)).length;
  const hoursReady = list.filter(a => ['READY', 'READY_WITH_WARNING'].includes(a.calc.state)).length * 24 * 30;
  const byAsset = {};
  rows.forEach(r => {
    byAsset[r.assetCode] = (byAsset[r.assetCode] || 0) + r.amount;
  });
  const year = new Date(now).getFullYear();
  const ranked = list.map(a => {
    const age = a.acq ? year - Number(a.acq) : null;
    const cost = byAsset[a.code] || 0;
    const score = (age || 0) * 8 + (a.calc.score < 70 ? 25 : 0) + Math.min(30, cost / 500000);
    return {
      code: a.code,
      name: a.name,
      age,
      cost,
      readiness: a.calc.state,
      score: Math.round(score)
    };
  }).sort((x, y) => y.score - x.score).slice(0, 5);
  return {
    total,
    uses,
    hoursReady,
    ranked,
    rental: sum(r => r.cat === 'Sewa' || r.cat === 'Sewa Darurat'),
    maintenance: sum(r => r.cat === 'Maintenance' || r.cat === 'Perbaikan'),
    calibration: sum(r => r.cat === 'Kalibrasi'),
    downtime: sum(r => r.cat === 'Sewa Darurat' || r.cat === 'Transfer' || r.cat === 'Perbaikan'),
    top: Object.entries(byAsset).sort((a, b) => b[1] - a[1]).slice(0, 6)
  };
}
});
