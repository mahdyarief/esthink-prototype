esp.define("lib/bldOps.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.WorkOrders = exports.WO_TYPES = exports.WO_STATUS_C = exports.WO_FLOW = exports.UTIL_KIND_LABEL = exports.UTIL_BANDS = exports.Spaces = exports.SPACE_TEMPLATES = exports.SPACE_STATUS_META = exports.SPACE_LEVEL_LABEL = exports.SPACE_LEVELS = exports.SPACE_CSV_TEMPLATE = exports.SPACE_CSV_COLS = exports.SPACE_CLASSES = exports.SENSOR_SOURCES = exports.RATED_HOURS = exports.QUALITY_C = exports.PRIORITY_WEIGHTS_VERSION = exports.PRIORITY_WEIGHTS = exports.PMs = exports.PM_STATUS_META = exports.PM_BASIS = exports.OP_HOURS_DEFAULT = exports.OP_DAYS = exports.OCC_SOURCES = exports.Meters = exports.METER_TYPES = exports.LIFE_SAFETY_TYPES = exports.Incidents = exports.INCIDENT_CATS = exports.HEALTH_WEIGHTS = exports.HEALTH_BAND_MIN = exports.DESIGN_LIFE = exports.Costs = exports.Contracts = exports.Capacity = exports.COST_SOURCES = exports.COST_CATS = exports.BLD_THRESHOLDS = exports.BLD_FIN_DEFAULTS = exports.BAND_C = exports.BAND_BADGE = void 0;
exports.applySpaceImport = applySpaceImport;
exports.assetPlaces = assetPlaces;
exports.availableHours30 = availableHours30;
exports.baselineVersions = baselineVersions;
exports.bldThreshold = bldThreshold;
exports.buildingsWithoutSpaces = buildingsWithoutSpaces;
exports.builtinTemplate = void 0;
exports.capacityRows = capacityRows;
exports.capacityUtil = capacityUtil;
exports.computeBldFinance = computeBldFinance;
exports.contractStatus = contractStatus;
exports.daysUntil = void 0;
exports.energyByFloor = energyByFloor;
exports.failuresFromWo = failuresFromWo;
exports.floorKey = exports.finVal = void 0;
exports.healthOf = healthOf;
exports.isLifeSafetySystem = exports.hourLabel = void 0;
exports.loadBldOverrides = loadBldOverrides;
exports.loadOpHours = loadOpHours;
exports.loadSpaceTemplates = loadSpaceTemplates;
exports.mttr = mttr;
exports.nextCode = nextCode;
exports.nextWoStatus = nextWoStatus;
exports.opHoursLabel = opHoursLabel;
exports.opHoursOf = opHoursOf;
exports.parseCsv = parseCsv;
exports.planSpaceImport = planSpaceImport;
exports.pmStatus = pmStatus;
exports.recommendations = recommendations;
exports.replacementPriority = replacementPriority;
exports.resetSpaceTemplates = resetSpaceTemplates;
exports.saveBldOverrides = saveBldOverrides;
exports.saveOpHours = saveOpHours;
exports.saveSpaceTemplates = saveSpaceTemplates;
exports.spaceStatus = spaceStatus;
exports.spaceTemplate = spaceTemplate;
exports.sysProfile = sysProfile;
exports.templateOrigin = templateOrigin;
exports.timeUsage = timeUsage;
exports.today = void 0;
exports.utilKind = utilKind;
exports.utilText = utilText;
exports.vendorSla = vendorSla;
exports.weightedUtil = weightedUtil;
exports.woFlowFor = woFlowFor;
exports.woOpen = void 0;
var _bldSystems = require("./bldSystems");
var _bldCompliance = require("./bldCompliance");
var _locationHierarchy = require("./locationHierarchy");
// ============================================================================
// Building — data operasional Wave 2 per tenant (localStorage).
//
// Sama seperti hcOps.js: setiap angka di layar Building punya sumber input yang
// jelas dan DIHITUNG dari catatan, bukan diketik di layar.
//
//   Gedung & Ruang  (FR-BLD-001/002/013) → luas usable, utilisasi, zona vacant
//   Meter energi    (FR-BLD-010)         → Building Energy Cost (FIN-L1-BLD-01)
//   Profil sistem   (FR-BLD-003/011)     → Health Score + faktor penyumbang
//   PM terjadwal    (FR-BLD-012)         → jatuh tempo, terlambat, blokir
//   Work Order      (FR-BLD-016)         → MTTR (FIN-L1-BLD-03), biaya maintenance
//   Insiden/keluhan (FR-BLD-018)         → konversi ke WO / Ticket
//   Kontrak vendor  (FR-BLD-019)         → masa berlaku, garansi, SLA respons
//   Cost record     (FIN-L1-BLD-04, L3)  → Compliance, cleaning, keamanan, depresiasi
//
// Bobot, ambang, dan formula Health Score di bawah adalah USULAN yang menunggu
// keputusan Estrada (lihat docs/Building_Wave2_Coverage.md, kode B-xx).
// ============================================================================

const key = (name, tid) => `atlasone_bld_${name}_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'b' + Math.random().toString(36).slice(2, 9);
const DAY = 86400000;
const isoDay = d => new Date(d).toISOString().slice(0, 10);
const daysFromNow = n => isoDay(Date.now() + n * DAY);
const hoursAgo = n => new Date(Date.now() - n * 3600000).toISOString();
const today = () => isoDay(Date.now());
exports.today = today;
const daysUntil = iso => {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00+07:00');
  return Number.isNaN(d.getTime()) ? null : Math.floor((d.getTime() - Date.now()) / DAY);
};
exports.daysUntil = daysUntil;
function store(name, seed, ensure) {
  const load = tid => {
    try {
      const raw = localStorage.getItem(key(name, tid));
      if (raw) {
        const a = JSON.parse(raw);
        if (Array.isArray(a)) {
          const b = ensure ? ensure(a) : a;
          if (b !== a) save(tid, b);
          return b;
        }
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
function nextCode(list, prefix, pad = 3) {
  const n = list.filter(r => !/-H\d+$/.test(String(r.code || ''))).map(r => Number(String(r.code || '').replace(/\D/g, '')) || 0);
  return `${prefix}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(pad, '0')}`;
}

// ── Konfigurasi (default produk Estrada + override tenant) ───────────────────
const BLD_THRESHOLDS = exports.BLD_THRESHOLDS = [{
  k: 'vacantPct',
  ref: 'B-01',
  label: 'Zona dianggap vacant bila utilisasi (waktu ÷ 24 jam, atau kapasitas) di bawah',
  unit: '%',
  def: 10
}, {
  k: 'vacantDays',
  ref: 'B-02',
  label: '…selama berturut-turut minimal',
  unit: 'hari',
  def: 30
}, {
  k: 'pmDueDays',
  ref: 'B-03',
  label: 'PM ditandai jatuh tempo bila sisa',
  unit: 'hari',
  def: 7
}, {
  k: 'contractWarn',
  ref: 'B-04',
  label: 'Kontrak/garansi ditandai segera berakhir bila sisa',
  unit: 'hari',
  def: 60
}, {
  k: 'capHighMonths',
  ref: 'B-05',
  label: 'Risk Band High bila Time-to-Fill kurang dari',
  unit: 'bulan',
  def: 6
}, {
  k: 'capMedMonths',
  ref: 'B-06',
  label: 'Risk Band Medium bila Time-to-Fill kurang dari',
  unit: 'bulan',
  def: 12
}];
const CFG = tid => key('config', tid);
function loadBldOverrides(tid) {
  try {
    return JSON.parse(localStorage.getItem(CFG(tid))) || {};
  } catch {
    return {};
  }
}
function saveBldOverrides(tid, o) {
  try {
    localStorage.setItem(CFG(tid), JSON.stringify(o));
  } catch {}
}
function bldThreshold(tid, k, ov = loadBldOverrides(tid)) {
  const v = Number(ov[k]);
  if (Number.isFinite(v) && ov[k] !== '' && ov[k] != null) return v;
  return BLD_THRESHOLDS.find(t => t.k === k)?.def;
}

// Default Pengaturan Keuangan modul Building (sama dengan FinanceSettings.jsx).
const BLD_FIN_DEFAULTS = exports.BLD_FIN_DEFAULTS = {
  bld_energy_tariff_idr_kwh: 1_650,
  bld_vacant_space_idr_per_m2: 180_000,
  bld_energy_intensity_target: 220
};
const finVal = (fin, k) => {
  const v = Number(fin?.[k]);
  return v > 0 ? v : BLD_FIN_DEFAULTS[k];
};

// ── Gedung & Ruang (FR-BLD-001/002/013) ──────────────────────────────────────
// Template ruang per klasifikasi: criticality default + aset yang diharapkan.
// Bawaan produk. Pelanggan boleh mengubah, menambah, dan mengembalikannya ke bawaan
// lewat Building → Template Ruang & Aset (loadSpaceTemplates).
exports.finVal = finVal;
const SPACE_TEMPLATES = exports.SPACE_TEMPLATES = {
  'Kantor': {
    crit: 'Sedang',
    critical: false,
    assets: ['Air Handling Unit (AHU)', 'Lighting Group / Circuit', 'Sensor IAQ', 'Sensor Okupansi / Presence']
  },
  'Meeting Room': {
    crit: 'Rendah',
    critical: false,
    assets: ['Fan Coil Unit (FCU)', 'Lighting Group / Circuit', 'Sensor Okupansi / Presence']
  },
  'Lobby': {
    crit: 'Sedang',
    critical: false,
    assets: ['Air Handling Unit (AHU)', 'Lighting Group / Circuit', 'Access Controller / Panel', 'CCTV']
  },
  'Data Center': {
    crit: 'Tinggi',
    critical: true,
    assets: ['Air Handling Unit (AHU)', 'UPS', 'Smoke Detector', 'Water Leak Sensor / Sensor Kebocoran Air', 'CCTV']
  },
  'Ruang Panel': {
    crit: 'Tinggi',
    critical: true,
    assets: ['Energy Meter / Power Meter', 'Electrical Distribution Panel', 'Fire Alarm Control Panel (FACP)']
  },
  'Gudang': {
    crit: 'Rendah',
    critical: false,
    assets: ['Lighting Group / Circuit', 'Sprinkle System / Zone', 'CCTV']
  },
  'Klinik': {
    crit: 'Tinggi',
    critical: false,
    assets: ['Air Handling Unit (AHU)', 'Sensor IAQ', 'Genset']
  },
  'Parkir': {
    crit: 'Rendah',
    critical: false,
    assets: ['Exhaust Fan', 'Lighting Group / Circuit', 'CCTV']
  }
};
const SPACE_CLASSES = exports.SPACE_CLASSES = Object.keys(SPACE_TEMPLATES);
// PRD meminta dua template: template ruang per klasifikasi (criticality bawaan,
// penanda zona kritikal) dan template aset per zona (aset yang diharapkan ada).
// Keduanya disimpan per klasifikasi; zona mewarisinya dari klasifikasinya.
const TPL_KEY = tid => key('space_templates', tid);
const builtinTemplates = () => Object.entries(SPACE_TEMPLATES).map(([name, t]) => ({
  name,
  crit: t.crit,
  critical: t.critical,
  assets: [...t.assets]
}));
function loadSpaceTemplates(tid) {
  try {
    const a = JSON.parse(localStorage.getItem(TPL_KEY(tid)));
    if (Array.isArray(a) && a.length) return a;
  } catch {}
  return builtinTemplates();
}
function saveSpaceTemplates(tid, list) {
  try {
    localStorage.setItem(TPL_KEY(tid), JSON.stringify(list));
  } catch {}
  return list;
}
function resetSpaceTemplates(tid) {
  try {
    localStorage.removeItem(TPL_KEY(tid));
  } catch {}
  return builtinTemplates();
}
/** 'builtin' = sama dengan bawaan produk · 'changed' = bawaan yang diubah · 'custom' = buatan pelanggan. */
function templateOrigin(t) {
  const b = SPACE_TEMPLATES[t.name];
  if (!b) return 'custom';
  return b.crit === t.crit && b.critical === !!t.critical && b.assets.join('|') === (t.assets || []).join('|') ? 'builtin' : 'changed';
}
const builtinTemplate = name => SPACE_TEMPLATES[name] ? {
  name,
  ...SPACE_TEMPLATES[name],
  assets: [...SPACE_TEMPLATES[name].assets]
} : null;
exports.builtinTemplate = builtinTemplate;
function spaceTemplate(list, cls) {
  return list.find(t => t.name === cls) || {
    name: cls,
    crit: 'Sedang',
    critical: false,
    assets: []
  };
}
// Dua jenis utilisasi ruang (MoM B.3.1), namanya sengaja dibedakan:
// - Utilisasi kapasitas: jumlah orang ÷ kapasitas ruang (%), dari sensor people counting
//   (atau catatan badge). Bisa > 100% → ditandai melebihi kapasitas.
// - Utilisasi waktu: berapa jam ruang terpakai per hari ÷ 24 jam, dari sensor okupansi
//   yang hanya tahu ada/tidak ada orang. Analisis 30 harinya di Building → Reports.
const OCC_SOURCES = exports.OCC_SOURCES = ['Sensor people counting', 'Sensor okupansi', 'Access log badge', '—'];
const SENSOR_SOURCES = exports.SENSOR_SOURCES = ['Sensor people counting', 'Sensor okupansi'];
/** 'kapasitas' | 'waktu' | null (zona tidak dipantau). */
function utilKind(src) {
  if (src === 'Sensor okupansi') return 'waktu';
  if (src === 'Sensor people counting' || src === 'Access log badge') return 'kapasitas';
  return null;
}
const UTIL_KIND_LABEL = exports.UTIL_KIND_LABEL = {
  kapasitas: 'Utilisasi kapasitas',
  waktu: 'Utilisasi waktu'
};
/** Rata-rata utilisasi ruang ditimbang luas usable; null bila tidak ada ruang yang terukur. */
function weightedUtil(rows) {
  // Hanya utilisasi waktu (jam terpakai ÷ 24 jam); utilisasi kapasitas tidak dicampur di sini.
  const sp = rows.filter(r => r.utilKind === 'waktu' && r.utilPct != null),
    m2 = sp.reduce((a, r) => a + Number(r.usableM2 || 0), 0);
  return m2 ? Math.round(sp.reduce((a, r) => a + Number(r.utilPct) * Number(r.usableM2 || 0), 0) / m2) : null;
}
const SPACE_SEED = () => [{
  code: 'ZN-A3-01',
  building: 'Gedung A',
  floor: 'Lt.3',
  zone: 'Open Office Lt.3',
  cls: 'Kantor',
  usableM2: 820,
  crit: 'Sedang',
  critical: false,
  capacity: 110,
  occSource: 'Sensor okupansi',
  util30: 68,
  lowDays: 0,
  avgOcc: 74
}, {
  code: 'ZN-A3-02',
  building: 'Gedung A',
  floor: 'Lt.3',
  zone: 'Meeting Room 3A–3D',
  cls: 'Meeting Room',
  usableM2: 80,
  crit: 'Rendah',
  critical: false,
  capacity: 24,
  occSource: 'Sensor okupansi',
  util30: 8,
  lowDays: 34,
  avgOcc: 2
}, {
  code: 'ZN-A5-01',
  building: 'Gedung A',
  floor: 'Lt.5',
  zone: 'Open Office Lt.5',
  cls: 'Kantor',
  usableM2: 760,
  crit: 'Sedang',
  critical: false,
  capacity: 100,
  occSource: 'Access log badge',
  util30: 81,
  lowDays: 0,
  avgOcc: 82
}, {
  code: 'ZN-A5-02',
  building: 'Gedung A',
  floor: 'Lt.5',
  zone: 'Meeting Lt.5',
  cls: 'Meeting Room',
  usableM2: 120,
  crit: 'Rendah',
  critical: false,
  capacity: 40,
  occSource: 'Sensor okupansi',
  util30: 47,
  lowDays: 0,
  avgOcc: 14
}, {
  code: 'ZN-A6-01',
  building: 'Gedung A',
  floor: 'Lt.6',
  zone: 'Eks-Divisi Proyek',
  cls: 'Kantor',
  usableM2: 150,
  crit: 'Rendah',
  critical: false,
  capacity: 30,
  occSource: 'Access log badge',
  util30: 6,
  lowDays: 41,
  avgOcc: 2
}, {
  code: 'ZN-A1-01',
  building: 'Gedung A',
  floor: 'Lt.1',
  zone: 'Lobby Utama',
  cls: 'Lobby',
  usableM2: 300,
  crit: 'Sedang',
  critical: false,
  capacity: 80,
  occSource: 'Access log badge',
  util30: 55,
  lowDays: 0,
  avgOcc: 30
}, {
  code: 'ZN-AB1-01',
  building: 'Gedung A',
  floor: 'B1',
  zone: 'Data Center',
  cls: 'Data Center',
  usableM2: 180,
  crit: 'Tinggi',
  critical: true,
  capacity: 6,
  occSource: 'Access log badge',
  util30: null,
  lowDays: 0,
  avgOcc: 2
}, {
  code: 'ZN-AB1-02',
  building: 'Gedung A',
  floor: 'B1',
  zone: 'Ruang Panel LVMDP',
  cls: 'Ruang Panel',
  usableM2: 60,
  crit: 'Tinggi',
  critical: true,
  capacity: 2,
  occSource: '—',
  util30: null,
  lowDays: 0,
  avgOcc: 0
}, {
  code: 'ZN-AB2-01',
  building: 'Gedung A',
  floor: 'B2',
  zone: 'Parkir B2',
  cls: 'Parkir',
  usableM2: 1400,
  crit: 'Rendah',
  critical: false,
  capacity: 0,
  occSource: '—',
  util30: null,
  lowDays: 0,
  avgOcc: 0
}, {
  code: 'ZN-B1-01',
  building: 'Gedung B',
  floor: 'Lt.1',
  zone: 'Klinik Karyawan',
  cls: 'Klinik',
  usableM2: 140,
  crit: 'Tinggi',
  critical: false,
  capacity: 15,
  occSource: 'Access log badge',
  util30: 44,
  lowDays: 0,
  avgOcc: 6
}, {
  code: 'ZN-B1-02',
  building: 'Gedung B',
  floor: 'Lt.1',
  zone: 'Gudang Arsip',
  cls: 'Gudang',
  usableM2: 260,
  crit: 'Rendah',
  critical: false,
  capacity: 4,
  occSource: '—',
  util30: null,
  lowDays: 0,
  avgOcc: 1
}];
// Susunan gedung → lantai → zona → ruang TIDAK disimpan di sini: sumbernya satu,
// Settings → Hierarki Lokasi. Store ini hanya memegang atribut Building per lokasi
// (luas usable, klasifikasi, criticality, okupansi), dikunci ke identitas lokasinya.
const spaceAttrs = store('spaces', SPACE_SEED);
const SPACE_LEVELS = exports.SPACE_LEVELS = ['ZONA', 'ROOM', 'RUANG_SERVER']; // Ruang Server = milik IT, tampil sebagai zona kritikal
const SPACE_LEVEL_LABEL = exports.SPACE_LEVEL_LABEL = {
  ZONA: 'Zona',
  ROOM: 'Ruang',
  RUANG_SERVER: 'Ruang Server'
};

// Sekali jalan: baris lama (gedung/lantai diketik bebas) dibuatkan lokasinya di
// Hierarki Lokasi, lalu dikunci ke identitas lokasi itu.
function linkedAttrs(tid) {
  let attrs = spaceAttrs.load(tid);
  if (attrs.every(a => a.nodeId)) return attrs;
  let nodes = (0, _locationHierarchy.loadNodes)(tid);
  const ensure = (parentId, levelCode, name) => {
    let n = nodes.find(x => (x.parentId || null) === (parentId || null) && x.levelCode === levelCode && x.name === name);
    if (!n) {
      n = {
        id: (0, _locationHierarchy.newId)(),
        parentId,
        levelCode,
        name
      };
      nodes = [...nodes, n];
    }
    return n;
  };
  const site = nodes.find(n => n.levelCode === 'SITE' && n.name === 'Site Jakarta Pusat') || nodes.find(n => n.levelCode === 'SITE') || ensure(null, 'SITE', 'Site Utama');
  attrs = attrs.map(a => a.nodeId ? a : {
    ...a,
    nodeId: ensure(ensure(ensure(site.id, 'GEDUNG', a.building).id, 'LANTAI', a.floor).id, 'ZONA', a.zone).id
  });
  (0, _locationHierarchy.saveNodes)(tid, nodes);
  spaceAttrs.save(tid, attrs);
  return attrs;
}
const SPACE_DERIVED = ['people', 'utilKind', 'utilPct', 'utilHours', 'id', 'nodeId', 'level', 'zone', 'parentZone', 'building', 'buildingId', 'floor', 'site', 'ownerIt', 'complete'];
function spaceRows(tid) {
  const attrs = linkedAttrs(tid),
    nodes = (0, _locationHierarchy.loadNodes)(tid),
    opAll = loadOpHours(tid);
  const byNode = Object.fromEntries(attrs.map(a => [a.nodeId, a]));
  const hasSpaceChild = id => nodes.some(n => n.parentId === id && SPACE_LEVELS.includes(n.levelCode));
  return nodes.filter(n => SPACE_LEVELS.includes(n.levelCode) && !hasSpaceChild(n.id)).map(n => {
    const path = (0, _locationHierarchy.pathOf)(nodes, n.id);
    const g = path.find(p => p.levelCode === 'GEDUNG');
    if (!g || path.some(p => p.levelCode === 'RUMAH_SAKIT' || p.levelCode === 'OUTLET')) return null; // gedung RS = Healthcare
    const a = byNode[n.id],
      it = n.levelCode === 'RUANG_SERVER';
    return withUtil({
      code: '',
      usableM2: 0,
      capacity: 0,
      occSource: '—',
      util30: null,
      lowDays: 0,
      avgOcc: 0,
      ...(it ? {
        cls: 'Data Center',
        crit: 'Tinggi',
        critical: true
      } : {
        cls: 'Kantor',
        crit: 'Sedang',
        critical: false
      }),
      ...(a || {}),
      id: n.id,
      nodeId: n.id,
      level: n.levelCode,
      zone: n.name,
      parentZone: path.slice(0, -1).reverse().find(p => p.levelCode === 'ZONA')?.name || '',
      building: g.name,
      buildingId: g.id,
      floor: path.find(p => p.levelCode === 'LANTAI')?.name || '—',
      site: path.find(p => p.levelCode === 'SITE')?.name || '',
      ownerIt: it,
      complete: !!a && Number(a.usableM2) > 0,
      // Satu ruang = satu sensor. Data lama belum punya ID sensor → diturunkan dari kode ruang.
      sensor: SENSOR_SOURCES.includes(a?.occSource) ? a.sensor || `${a.occSource === 'Sensor okupansi' ? 'OCC' : 'PPL'}-${String(a.code || '').replace(/^ZN-/, '')}` : '',
      // Jumlah orang hanya sah dari sensor people counting atau catatan badge access control.
      people: utilKind(a?.occSource) === 'kapasitas' && a.avgOcc != null && a.avgOcc !== '' ? Number(a.avgOcc) : null,
      utilKind: utilKind(a?.occSource)
    }, opHoursOf(tid, g.id, opAll));
  }).filter(Boolean);
}
const Spaces = exports.Spaces = {
  /** Semua zona/ruang gedung di Hierarki Lokasi, termasuk yang datanya belum dilengkapi. */
  all: spaceRows,
  /** Yang sudah punya luas usable — hanya ini yang ikut dihitung (energi, biaya, kapasitas). */
  load: tid => spaceRows(tid).filter(r => r.complete),
  setAttrs(tid, nodeId, patch) {
    const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => !SPACE_DERIVED.includes(k)));
    const list = linkedAttrs(tid);
    const next = list.some(a => a.nodeId === nodeId) ? list.map(a => a.nodeId === nodeId ? {
      ...a,
      ...clean
    } : a) : [...list, {
      id: uid(),
      nodeId,
      ...clean,
      code: clean.code || nextCode(list.filter(x => /^ZN-\d+$/.test(String(x.code))), 'ZN')
    }];
    spaceAttrs.save(tid, next);
    return spaceRows(tid);
  },
  /** Kosongkan data ruang: lokasinya tetap ada di Hierarki Lokasi, kembali "Belum dilengkapi". */
  clear(tid, nodeId) {
    spaceAttrs.save(tid, linkedAttrs(tid).filter(a => a.nodeId !== nodeId));
    return spaceRows(tid);
  }
};
const LEVEL_NAME = {
  GEDUNG: 'Gedung',
  LANTAI: 'Lantai',
  ZONA: 'Zona',
  ROOM: 'Ruang',
  RUANG_SERVER: 'Ruang Server'
};
const floorKey = f => /^B(\d+)/i.test(String(f)) ? -Number(String(f).match(/\d+/)[0]) : Number((String(f).match(/\d+/) || [0])[0]);
/**
 * Lokasi yang bisa dipilih untuk aset, berurutan seperti pohon:
 * Gedung › Lantai › Zona › Ruang. `depth` dipakai untuk indentasi.
 * Sistem yang melayani seluruh gedung/lantai (lift, panel fire) ditempatkan di
 * tingkat Gedung atau Lantai, bukan dipaksa ke satu zona.
 */
exports.floorKey = floorKey;
function assetPlaces(tid) {
  const nodes = (0, _locationHierarchy.loadNodes)(tid),
    rows = spaceRows(tid),
    out = [];
  const kids = id => nodes.filter(n => n.parentId === id && LEVEL_NAME[n.levelCode] && n.levelCode !== 'GEDUNG').sort((a, b) => floorKey(a.name) - floorKey(b.name) || a.name.localeCompare(b.name));
  const walk = (n, depth, trail, building, floor) => {
    const row = rows.find(r => r.nodeId === n.id);
    const f = n.levelCode === 'LANTAI' ? n.name : floor;
    const path = [...trail, n.name];
    out.push({
      id: n.id,
      parentId: n.parentId || null,
      depth,
      level: LEVEL_NAME[n.levelCode],
      name: n.name,
      building,
      floor: f || '—',
      label: path.join(' · '),
      crit: row?.crit || 'Sedang',
      complete: row ? row.complete : true,
      isSpace: !!row
    });
    kids(n.id).forEach(c => walk(c, depth + 1, path, building, f));
  };
  nodes.filter(n => n.levelCode === 'GEDUNG' && !(0, _locationHierarchy.pathOf)(nodes, n.id).some(p => p.levelCode === 'RUMAH_SAKIT')).sort((a, b) => a.name.localeCompare(b.name)).forEach(g => walk(g, 0, [], g.name, ''));
  return out;
}

/** Gedung non-RS di Hierarki Lokasi yang belum punya zona/ruang — supaya tidak "hilang" dari layar Building. */
function buildingsWithoutSpaces(tid) {
  const nodes = (0, _locationHierarchy.loadNodes)(tid),
    used = new Set(spaceRows(tid).map(r => r.buildingId));
  return nodes.filter(n => n.levelCode === 'GEDUNG' && !used.has(n.id) && !(0, _locationHierarchy.pathOf)(nodes, n.id).some(p => p.levelCode === 'RUMAH_SAKIT')).map(n => n.name);
}

// Batas status di luar ambang vacant (yang bisa diatur). Utilisasi waktu memakai pembagi
// 24 jam, jadi batasnya lebih kecil: 12,5% = 3 jam/hari, 50% = 12 jam/hari.
const UTIL_BANDS = exports.UTIL_BANDS = {
  waktu: {
    low: 12.5,
    dense: 50
  },
  kapasitas: {
    low: 25,
    dense: 85
  }
};
/**
 * 'vacant' | 'low' | 'normal' | 'dense' | 'over' | 'na'.
 * Dihitung dari utilisasi sesuai jenisnya: waktu (jam terpakai ÷ 24 jam) atau kapasitas
 * (orang ÷ kapasitas). 'over' hanya untuk kapasitas (> 100%). 'na' = tidak dipantau / belum ada data.
 */
function spaceStatus(s, tid) {
  if (!s.utilKind || s.utilPct == null) return 'na';
  const u = Number(s.utilPct),
    band = UTIL_BANDS[s.utilKind];
  if (s.utilKind === 'kapasitas' && u > 100) return 'over';
  if (u < bldThreshold(tid, 'vacantPct') && Number(s.lowDays) >= bldThreshold(tid, 'vacantDays')) return 'vacant';
  if (u < band.low) return 'low';
  if (u >= band.dense) return 'dense';
  return 'normal';
}
const idNum = n => String(n).replace('.', ',');
/** Kalimat utilisasi yang menyebut jenisnya, untuk rekomendasi dan insight. */
function utilText(s) {
  if (s.utilPct == null) return 'Utilisasi belum tersedia';
  return s.utilKind === 'waktu' ? `Utilisasi waktu ${idNum(s.utilPct)}% (${idNum(Math.round(s.utilHours * 10) / 10)} jam/hari dari 24 jam)` : `Utilisasi kapasitas ${s.utilPct}% (${s.people} dari ${s.capacity} orang)`;
}
const SPACE_STATUS_META = exports.SPACE_STATUS_META = {
  vacant: {
    l: 'Vacant',
    c: 'badge-critical'
  },
  low: {
    l: 'Utilisasi rendah',
    c: 'badge-warn'
  },
  normal: {
    l: 'Normal',
    c: 'badge-up'
  },
  dense: {
    l: 'Padat',
    c: 'badge-info'
  },
  over: {
    l: 'Melebihi kapasitas',
    c: 'badge-critical'
  },
  na: {
    l: 'Tidak dipantau',
    c: 'badge-unknown'
  }
};

// ── Jam operasional per gedung (FIN-L1-BLD-02) ───────────────────────────────
// Waktu tersedia pada Space Utilization hanya menghitung jam buka; jam tutup dikecualikan.
const OP_DAYS = exports.OP_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const OP_HOURS_DEFAULT = exports.OP_HOURS_DEFAULT = {
  days: [0, 1, 2, 3, 4],
  open: '07:00',
  close: '19:00'
};
function loadOpHours(tid) {
  try {
    return JSON.parse(localStorage.getItem(key('ophours', tid))) || {};
  } catch {
    return {};
  }
}
function opHoursOf(tid, building, all = loadOpHours(tid)) {
  return all[building] || OP_HOURS_DEFAULT;
}
function saveOpHours(tid, building, v) {
  const all = {
    ...loadOpHours(tid),
    [building]: v
  };
  try {
    localStorage.setItem(key('ophours', tid), JSON.stringify(all));
  } catch {}
  return all;
}
const toH = t => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return (h || 0) + (m || 0) / 60;
};
/** Jam tersedia dalam jendela 30 hari. Tutup lebih awal dari buka = melewati tengah malam. */
function availableHours30(h) {
  const d = toH(h.close) - toH(h.open);
  return Math.round((d > 0 ? d : d + 24) * h.days.length * 30 / 7);
}
/** Utilisasi kapasitas: orang ÷ kapasitas. null bila belum ada data orang atau kapasitas. */
function capacityUtil(r) {
  if (r.utilKind !== 'kapasitas' || r.people == null || !(Number(r.capacity) > 0)) return null;
  const pct = Math.round(100 * r.people / Number(r.capacity));
  return {
    people: r.people,
    capacity: Number(r.capacity),
    pct,
    over: r.people > Number(r.capacity)
  };
}

// Jam paling ramai per klasifikasi, untuk simulasi profil sensor okupansi.
const PEAK_BY_CLS = {
  'Meeting Room': [10, 14],
  Kantor: [10, 15],
  Lobby: [8, 17],
  Klinik: [9, 13],
  'Data Center': [10],
  Gudang: [10]
};
const hash = str => [...String(str)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
/**
 * Utilisasi waktu dari sensor okupansi (ada/tidak ada orang), jendela 30 hari.
 * Pembagi tetap 24 jam per hari. Hasil: rata-rata jam terpakai per hari, % dari 24 jam,
 * jam yang paling sering dipakai, seri harian 30 hari, dan profil per jam (0–23).
 * Data lama (util30 = terpakai ÷ jam operasional) dikonversi ke jam terpakai.
 */
/** Rata-rata jam terpakai per hari (30 hari) untuk ruang bersensor okupansi; null bila belum ada data. */
function timeAvgHours(r, oh) {
  const own = r.hoursDay != null && r.hoursDay !== '';
  if (r.utilKind !== 'waktu' || !own && (r.util30 == null || r.util30 === '')) return null;
  return own ? Number(r.hoursDay) : Number(r.util30) / 100 * availableHours30(oh) / 30;
}
/** Lengkapi baris ruang dengan utilPct (% sesuai jenisnya) dan utilHours (jam/hari, hanya waktu). */
function withUtil(r, oh) {
  if (r.utilKind === 'waktu') {
    const avg = timeAvgHours(r, oh);
    return {
      ...r,
      utilHours: avg,
      utilPct: avg == null ? null : Math.round(avg / 24 * 1000) / 10
    };
  }
  return {
    ...r,
    utilHours: null,
    utilPct: capacityUtil(r)?.pct ?? null
  };
}
function timeUsage(r, tid, all) {
  const oh = opHoursOf(tid, r.buildingId, all) || OP_HOURS_DEFAULT;
  const avg = timeAvgHours(r, oh);
  if (avg == null) return null;
  const h0 = Math.floor(toH(oh.open)),
    h1 = Math.ceil(toH(oh.close)) || 24;
  const peaks = PEAK_BY_CLS[r.cls] || [11];
  const seed = hash(r.code || r.zone);
  // Profil per jam: sebagian besar di jam operasional, puncak di jam khas klasifikasi.
  const w = Array.from({
    length: 24
  }, (_, h) => {
    const inOp = h >= h0 && h < h1;
    const near = Math.max(...peaks.map(p => Math.exp(-((h - p) ** 2) / 4)));
    return inOp ? 0.25 + near + (seed >> h % 16 & 3) * 0.04 : 0.02;
  });
  const wSum = w.reduce((a, b) => a + b, 0);
  const hourly = w.map(x => avg * x / wSum); // jam terpakai rata-rata per hari di tiap jam
  const peakHour = hourly.indexOf(Math.max(...hourly));
  // Seri 30 hari: hari buka lebih tinggi dari hari tutup, dinormalkan supaya rata-ratanya = avg.
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const raw = Array.from({
    length: 30
  }, (_, i) => {
    const d = new Date(end);
    d.setDate(end.getDate() - 29 + i);
    const dow = (d.getDay() + 6) % 7; // 0 = Senin
    const open = oh.days.includes(dow);
    const jitter = 0.8 + ((seed >> i % 20 ^ i * 2654435761) >>> 0) % 40 / 100;
    return {
      date: d,
      open,
      v: (open ? 1 : 0.08) * jitter
    };
  });
  const vSum = raw.reduce((a, x) => a + x.v, 0) || 1;
  const days = raw.map(x => ({
    date: x.date,
    open: x.open,
    hours: Math.min(24, Math.round(x.v / vSum * avg * 30 * 10) / 10)
  }));
  const outside = hourly.filter((_, h) => h < h0 || h >= h1).reduce((a, b) => a + b, 0);
  return {
    hoursDay: Math.round(avg * 10) / 10,
    pct: Math.round(avg / 24 * 1000) / 10,
    peakHour,
    hourly,
    days,
    outsideOp: Math.round(outside * 10) / 10,
    op: oh
  };
}
const hourLabel = h => `${String(h).padStart(2, '0')}.00–${String((h + 1) % 24).padStart(2, '0')}.00`;

// ── Import data zona/ruang ───────────────────────────────────────
// Lokasinya tetap dari Hierarki Lokasi: import hanya mengisi data Building untuk
// zona/ruang yang sudah ada (dicocokkan lewat kode, atau gedung + lantai + nama).
exports.hourLabel = hourLabel;
const SPACE_CSV_COLS = exports.SPACE_CSV_COLS = ['kode', 'gedung', 'lantai', 'zona_ruang', 'klasifikasi', 'luas_usable_m2', 'kritikalitas', 'zona_kritikal', 'kapasitas_orang', 'sumber_utilisasi', 'id_sensor'];
const SPACE_CSV_TEMPLATE = exports.SPACE_CSV_TEMPLATE = [SPACE_CSV_COLS.join(';'), 'ZN-A3-02;Gedung A;Lt.3;Meeting Room 3A–3D;Meeting Room;80;Rendah;tidak;10;Sensor people counting;PPL-A3-02', ';Gedung A;Lt.5;Meeting Lt.5;Meeting Room;120;Rendah;tidak;40;Sensor okupansi;OCC-A5-02', ';Gedung B;Lt.1;Gudang Arsip;Gudang;260;Rendah;tidak;4;—;'].join('\n');
const SRC_ALIAS = {
  'people counting': 'Sensor people counting',
  'sensor people counting': 'Sensor people counting',
  'okupansi': 'Sensor okupansi',
  'sensor okupansi': 'Sensor okupansi',
  'occupancy': 'Sensor okupansi',
  'badge': 'Access log badge',
  'access log badge': 'Access log badge',
  '-': '—',
  '—': '—',
  '': '—',
  'tidak ada': '—'
};
/** CSV/TSV sederhana: pemisah ; , atau tab, tanda kutip ganda didukung. */
function parseCsv(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const sep = [';', '\t', ','].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const cells = l => {
    const out = [];
    let cur = '',
      q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) {
        if (c === '"' && l[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (c === '"') q = false;else cur += c;
      } else if (c === '"') q = true;else if (c === sep) {
        out.push(cur.trim());
        cur = '';
      } else cur += c;
    }
    out.push(cur.trim());
    return out;
  };
  const head = cells(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return lines.slice(1).map((l, i) => ({
    line: i + 2,
    ...Object.fromEntries(cells(l).map((v, j) => [head[j] || `c${j}`, v]))
  }));
}
/**
 * Cocokkan baris CSV ke zona/ruang yang ada dan validasi. Hasil per baris:
 * { line, row (zona tujuan), patch, errors[] }. Baris dengan errors tidak diterapkan.
 */
function planSpaceImport(tid, text, templates) {
  const rows = spaceRows(tid),
    recs = parseCsv(text);
  const lc = v => String(v || '').trim().toLowerCase();
  const usedSensor = {};
  rows.forEach(r => {
    if (r.sensor) usedSensor[lc(r.sensor)] = r.nodeId;
  });
  const seen = {};
  return recs.map(c => {
    const errors = [];
    const target = c.kode && rows.find(r => lc(r.code) === lc(c.kode)) || rows.find(r => lc(r.building) === lc(c.gedung) && lc(r.floor) === lc(c.lantai) && lc(r.zone) === lc(c.zona_ruang));
    if (!target) errors.push('Lokasi tidak ditemukan di Hierarki Lokasi (cek kode, atau gedung + lantai + nama)');
    const tpl = templates.find(t => lc(t.name) === lc(c.klasifikasi));
    if (!tpl) errors.push(`Klasifikasi "${c.klasifikasi || '—'}" tidak ada di Template Ruang & Aset`);
    const m2 = Number(String(c.luas_usable_m2 || '').replace(',', '.'));
    if (!(m2 > 0)) errors.push('Luas usable harus angka > 0');
    const crit = c.kritikalitas ? ['Tinggi', 'Sedang', 'Rendah'].find(x => lc(x) === lc(c.kritikalitas)) : tpl?.crit;
    if (!crit) errors.push(`Kritikalitas "${c.kritikalitas}" harus Tinggi, Sedang, atau Rendah`);
    const src = SRC_ALIAS[lc(c.sumber_utilisasi)];
    if (!src) errors.push(`Sumber utilisasi "${c.sumber_utilisasi}" tidak dikenal`);
    const cap = Number(c.kapasitas_orang || 0);
    if (utilKind(src) === 'kapasitas' && !(cap > 0)) errors.push('Utilisasi kapasitas butuh kapasitas orang > 0');
    const sensor = SENSOR_SOURCES.includes(src) ? String(c.id_sensor || '').trim() : '';
    if (SENSOR_SOURCES.includes(src) && !sensor) errors.push('ID sensor wajib untuk sumber sensor');
    if (sensor) {
      const k = lc(sensor);
      if (seen[k] && seen[k] !== target?.nodeId) errors.push(`ID sensor ${sensor} dipakai dua kali di berkas`);else if (usedSensor[k] && usedSensor[k] !== target?.nodeId) errors.push(`ID sensor ${sensor} sudah dipakai ruang lain`);
      seen[k] = target?.nodeId || 'x';
    }
    const critical = target?.ownerIt ? true : ['ya', 'y', 'true', '1'].includes(lc(c.zona_kritikal)) || !c.zona_kritikal && !!tpl?.critical;
    return {
      line: c.line,
      row: target,
      errors,
      patch: {
        ...(c.kode ? {
          code: c.kode
        } : {}),
        cls: tpl?.name,
        usableM2: m2,
        crit,
        critical,
        capacity: cap,
        occSource: src,
        sensor,
        ...(src === '—' ? {
          util30: null,
          lowDays: 0
        } : {})
      }
    };
  });
}
function applySpaceImport(tid, plan) {
  plan.filter(p => !p.errors.length).forEach(p => Spaces.setAttrs(tid, p.row.nodeId, p.patch));
  return spaceRows(tid);
}
function opHoursLabel(h) {
  const ds = [...h.days].sort((a, b) => a - b);
  const run = ds.every((d, i) => i === 0 || d === ds[i - 1] + 1);
  const days = ds.length === 7 ? 'Setiap hari' : ds.length === 0 ? 'Tutup' : run && ds.length > 1 ? `${OP_DAYS[ds[0]]}–${OP_DAYS[ds[ds.length - 1]]}` : ds.map(d => OP_DAYS[d]).join(', ');
  return ds.length === 0 ? days : `${days} ${h.open.replace(':', '.')}–${h.close.replace(':', '.')}`;
}

// ── Versi baseline energi (FIN-L2-BLD-02) ────────────────────────────────────
// Target intensitas berubah = versi baru dengan tanggal berlaku, supaya
// perbandingan periode lama tetap memakai baseline yang berlaku saat itu.
function baselineVersions(tid, intensity) {
  let list;
  try {
    list = JSON.parse(localStorage.getItem(key('baseline_versions', tid)));
  } catch {}
  if (!Array.isArray(list) || !list.length) list = [{
    v: 1,
    intensity: BLD_FIN_DEFAULTS.bld_energy_intensity_target,
    since: '2026-11-01'
  }];
  const last = list[list.length - 1];
  if (Number(intensity) > 0 && Number(intensity) !== Number(last.intensity)) list = [...list, {
    v: last.v + 1,
    intensity: Number(intensity),
    since: today()
  }];
  try {
    localStorage.setItem(key('baseline_versions', tid), JSON.stringify(list));
  } catch {}
  return list;
}

// ── Meter energi & utilitas (FR-BLD-010) ─────────────────────────────────────
// Nilai = konsumsi periode berjalan. Sub-meter per lantai bila ada; bila hanya
// meter utama, alokasi proporsional luas usable (Configuration).
const METER_SEED = () => [{
  code: 'EM-A-MAIN',
  type: 'Listrik',
  scope: 'Meter utama',
  building: 'Gedung A',
  floor: '',
  value: 61_800,
  unit: 'kWh',
  quality: 'Lengkap',
  last: hoursAgo(0.2),
  source: 'Modbus TCP · LVMDP'
}, {
  code: 'EM-A-L3',
  type: 'Listrik',
  scope: 'Sub-meter',
  building: 'Gedung A',
  floor: 'Lt.3',
  value: 16_400,
  unit: 'kWh',
  quality: 'Lengkap',
  last: hoursAgo(0.2),
  source: 'Modbus TCP'
}, {
  code: 'EM-A-L5',
  type: 'Listrik',
  scope: 'Sub-meter',
  building: 'Gedung A',
  floor: 'Lt.5',
  value: 18_000,
  unit: 'kWh',
  quality: 'Lengkap',
  last: hoursAgo(0.2),
  source: 'Modbus TCP'
}, {
  code: 'EM-A-L6',
  type: 'Listrik',
  scope: 'Sub-meter',
  building: 'Gedung A',
  floor: 'Lt.6',
  value: 3_100,
  unit: 'kWh',
  quality: 'Sebagian',
  last: hoursAgo(9),
  source: 'Modbus TCP'
}, {
  code: 'EM-A-B1',
  type: 'Listrik',
  scope: 'Sub-meter',
  building: 'Gedung A',
  floor: 'B1',
  value: 19_600,
  unit: 'kWh',
  quality: 'Lengkap',
  last: hoursAgo(0.2),
  source: 'BACnet/IP'
}, {
  code: 'EM-B-MAIN',
  type: 'Listrik',
  scope: 'Meter utama',
  building: 'Gedung B',
  floor: '',
  value: 7_900,
  unit: 'kWh',
  quality: 'Lengkap',
  last: hoursAgo(0.5),
  source: 'MQTT'
}, {
  code: 'WM-A-MAIN',
  type: 'Air',
  scope: 'Meter utama',
  building: 'Gedung A',
  floor: '',
  value: 1_240,
  unit: 'm³',
  quality: 'Lengkap',
  last: hoursAgo(1),
  source: 'Modbus RTU'
}, {
  code: 'WM-B-MAIN',
  type: 'Air',
  scope: 'Meter utama',
  building: 'Gedung B',
  floor: '',
  value: 210,
  unit: 'm³',
  quality: 'Tidak Memadai',
  last: hoursAgo(80),
  source: 'Input manual'
}, {
  code: 'GM-A-KIT',
  type: 'Gas',
  scope: 'Sub-meter',
  building: 'Gedung A',
  floor: 'Lt.1',
  value: 380,
  unit: 'm³',
  quality: 'Sebagian',
  last: hoursAgo(26),
  source: 'Input manual'
}];
const Meters = exports.Meters = store('meters', METER_SEED);
const METER_TYPES = exports.METER_TYPES = ['Listrik', 'Air', 'Gas'];
const QUALITY_C = exports.QUALITY_C = {
  'Lengkap': 'badge-up',
  'Sebagian': 'badge-warn',
  'Tidak Memadai': 'badge-critical'
};

/** Konsumsi listrik per lantai per gedung. Sisa meter utama dikurangi sub-meter dialokasikan ke lantai tanpa sub-meter menurut luas. */
function energyByFloor(tid, meters = Meters.load(tid), spaces = Spaces.load(tid)) {
  const out = [];
  const buildings = [...new Set(spaces.map(s => s.building))];
  for (const b of buildings) {
    const el = meters.filter(m => m.type === 'Listrik' && m.building === b);
    const main = el.find(m => m.scope === 'Meter utama');
    const subs = el.filter(m => m.scope === 'Sub-meter');
    const floors = [...new Set(spaces.filter(s => s.building === b).map(s => s.floor))];
    const area = f => spaces.filter(s => s.building === b && s.floor === f).reduce((a, s) => a + Number(s.usableM2 || 0), 0);
    const metered = new Set(subs.map(m => m.floor));
    const subTotal = subs.reduce((a, m) => a + Number(m.value || 0), 0);
    const remainder = Math.max(0, Number(main?.value || 0) - subTotal);
    const unmeteredArea = floors.filter(f => !metered.has(f)).reduce((a, f) => a + area(f), 0);
    for (const f of floors) {
      const sub = subs.find(m => m.floor === f);
      const kwh = sub ? Number(sub.value || 0) : unmeteredArea ? remainder * area(f) / unmeteredArea : 0;
      out.push({
        building: b,
        floor: f,
        m2: area(f),
        kwh,
        method: sub ? `Sub-meter ${sub.code}` : main ? `Alokasi luas dari ${main.code}` : 'Tidak ada meter',
        quality: sub?.quality || main?.quality || 'Tidak Memadai'
      });
    }
  }
  return out;
}

// ── Profil sistem & Health Score (FR-BLD-003/011) ────────────────────────────
// Field tambahan di System Registry. Sistem lama tanpa field → default per tipe.
const DESIGN_LIFE = exports.DESIGN_LIFE = {
  'Air Handling Unit (AHU)': 15,
  'Chiller': 20,
  'Passenger Elevator / Lift': 25,
  'Escalator': 25,
  'Lighting Group / Circuit': 10,
  'Fire Alarm Control Panel (FACP)': 15,
  'Access Controller / Panel': 10,
  'CCTV': 7,
  'Pompa Air': 12,
  'Electrical Distribution Panel': 25,
  'Genset': 20,
  'UPS': 10,
  'Sprinkle System / Zone': 20,
  'Lainnya': 15
};
const RATED_HOURS = exports.RATED_HOURS = {
  'Air Handling Unit (AHU)': 90_000,
  'Chiller': 100_000,
  'Passenger Elevator / Lift': 60_000,
  'Escalator': 60_000,
  'Lighting Group / Circuit': 50_000,
  'Fire Alarm Control Panel (FACP)': 130_000,
  'Access Controller / Panel': 80_000,
  'CCTV': 60_000,
  'Pompa Air': 40_000,
  'Lainnya': 80_000
};
const SYS_EXT = {
  'AHU-DC-01': {
    installed: '2013-03-01',
    opHours: 94_000,
    condition: 'Buruk',
    docs: {
      manual: true,
      garansi: false,
      asbuilt: true
    },
    maintCost12: 62_000_000,
    downtimeHrs12: 31
  },
  'CHLR-01': {
    installed: '2020-06-01',
    opHours: 38_000,
    condition: 'Baik',
    docs: {
      manual: true,
      garansi: true,
      asbuilt: true
    },
    maintCost12: 28_000_000,
    downtimeHrs12: 6
  },
  'LIFT-03': {
    installed: '2011-01-15',
    opHours: 51_000,
    condition: 'Cukup',
    docs: {
      manual: true,
      garansi: false,
      asbuilt: false
    },
    maintCost12: 41_000_000,
    downtimeHrs12: 44
  },
  'FIRE-PNL': {
    installed: '2022-02-10',
    opHours: 41_000,
    condition: 'Baik',
    docs: {
      manual: true,
      garansi: true,
      asbuilt: true
    },
    maintCost12: 9_000_000,
    downtimeHrs12: 0
  },
  'CAM-B2': {
    installed: '2018-08-01',
    opHours: 52_000,
    condition: 'Cukup',
    docs: {
      manual: false,
      garansi: false,
      asbuilt: false
    },
    maintCost12: 3_000_000,
    downtimeHrs12: 120
  }
};
function sysProfile(s) {
  const ext = SYS_EXT[s.code] || {};
  return {
    installed: s.installed || ext.installed || '',
    opHours: s.opHours ?? ext.opHours ?? null,
    condition: s.condition || ext.condition || '',
    // '' = belum pernah diinspeksi
    docs: s.docs || ext.docs || {
      manual: false,
      garansi: false,
      asbuilt: false
    },
    maintCost12: s.maintCost12 ?? ext.maintCost12 ?? 0,
    downtimeHrs12: s.downtimeHrs12 ?? ext.downtimeHrs12 ?? 0,
    designLife: Number(s.designLife) || DESIGN_LIFE[s.type] || 15,
    ratedHours: Number(s.ratedHours) || RATED_HOURS[s.type] || 80_000
  };
}
const LIFE_SAFETY_TYPES = exports.LIFE_SAFETY_TYPES = ['Fire Alarm Control Panel (FACP)', 'Sprinkle System / Zone', 'Passenger Elevator / Lift', 'Escalator'];
const isLifeSafetySystem = s => s.lifeSafety ?? LIFE_SAFETY_TYPES.includes(s.type);

// Bobot usulan (B-07). Criticality tidak mengubah skor kondisi aset, tetapi
// menaikkan ambang "Baik" — sistem kritikal harus lebih sehat untuk dianggap aman.
exports.isLifeSafetySystem = isLifeSafetySystem;
const HEALTH_WEIGHTS = exports.HEALTH_WEIGHTS = {
  condition: 35,
  failures: 25,
  age: 20,
  hours: 20
};
const HEALTH_BAND_MIN = exports.HEALTH_BAND_MIN = {
  Tinggi: 80,
  Sedang: 70,
  Rendah: 60
};
const clamp = v => Math.max(0, Math.min(100, v));
/** Kegagalan 12 bulan = jumlah WO korektif/darurat sistem itu yang dibuka dalam 365 hari terakhir. Tidak diketik. */
function failuresFromWo(code, wos, now = Date.now()) {
  return (wos || []).filter(w => w.system === code && w.type !== 'Preventif' && w.status !== 'Dibatalkan' && now - new Date(w.opened).getTime() < 365 * DAY).length;
}
function healthOf(s, wos, now = Date.now()) {
  const p = {
    ...sysProfile(s),
    failures12: failuresFromWo(s.code, wos, now)
  };
  const ageYr = p.installed ? (now - new Date(p.installed).getTime()) / (365.25 * DAY) : null;
  const f = {
    condition: {
      label: 'Kondisi inspeksi terakhir',
      raw: p.condition || 'Belum diinspeksi',
      score: !p.condition ? null : p.condition === 'Baik' ? 100 : p.condition === 'Cukup' ? 60 : 20
    },
    failures: {
      label: 'Riwayat kegagalan 12 bln',
      raw: `${p.failures12}× (dari Work Order)`,
      score: clamp(100 - 25 * Number(p.failures12 || 0))
    },
    age: {
      label: 'Usia vs umur desain',
      raw: ageYr == null ? 'Not Available' : `${ageYr.toFixed(1)} / ${p.designLife} th`,
      score: ageYr == null ? null : clamp(100 * (1 - ageYr / p.designLife))
    },
    hours: {
      label: 'Jam operasi vs rated',
      raw: p.opHours == null ? 'Not Available' : `${Number(p.opHours).toLocaleString('id-ID')} / ${p.ratedHours.toLocaleString('id-ID')} jam`,
      score: p.opHours == null ? null : clamp(100 * (1 - p.opHours / p.ratedHours))
    }
  };
  // Faktor tanpa data tidak dihitung nol: bobotnya dibagi ke faktor lain.
  const used = Object.entries(f).filter(([, v]) => v.score != null);
  const wsum = used.reduce((a, [k]) => a + HEALTH_WEIGHTS[k], 0);
  // Tanpa kondisi inspeksi DAN tanpa tanggal pasang, skor tidak bermakna → N/A, bukan 100.
  const enough = f.condition.score != null || f.age.score != null;
  const score = wsum && enough ? Math.round(used.reduce((a, [k, v]) => a + HEALTH_WEIGHTS[k] * v.score, 0) / wsum) : null;
  const min = HEALTH_BAND_MIN[s.crit] ?? 70;
  const band = score == null ? 'N/A' : score >= min ? 'Baik' : score >= min - 25 ? 'Perlu Perhatian' : 'Buruk';
  const worst = used.slice().sort((a, b) => a[1].score - b[1].score)[0];
  return {
    score,
    band,
    factors: f,
    worst: worst ? worst[1].label : null,
    profile: p,
    ageYr
  };
}
const BAND_C = exports.BAND_C = {
  'Baik': 'var(--up)',
  'Perlu Perhatian': 'var(--warn)',
  'Buruk': 'var(--down)',
  'N/A': 'var(--text-300)'
};

// ── Building System Replacement Priority (FIN-L6-BLD-01) ─────────────────────
const PRIORITY_WEIGHTS = exports.PRIORITY_WEIGHTS = {
  health: 25,
  failure: 20,
  cost: 15,
  downtime: 15,
  criticality: 15,
  compliance: 10
};
// Bobot berversi: perubahan bobot = versi baru, supaya peringkat lama bisa direproduksi.
const PRIORITY_WEIGHTS_VERSION = exports.PRIORITY_WEIGHTS_VERSION = {
  v: 1,
  since: '2026-11-01'
};
function replacementPriority(tid, systems = (0, _bldSystems.loadBldSystems)(tid), compliance = (0, _bldCompliance.loadCompliance)(tid)) {
  const wos = WorkOrders.load(tid);
  const rows = systems.map(s => ({
    s,
    h: healthOf(s, wos)
  }));
  const maxCost = Math.max(1, ...rows.map(r => r.h.profile.maintCost12));
  const maxDown = Math.max(1, ...rows.map(r => r.h.profile.downtimeHrs12));
  return rows.map(({
    s,
    h
  }) => {
    const cmp = compliance.filter(c => c.system === s.code).map(c => (0, _bldCompliance.complianceStatus)(c));
    const compScore = cmp.some(x => x === 'expired' || x === 'revoked') ? 100 : cmp.includes('expiring') ? 60 : 0;
    const critScore = isLifeSafetySystem(s) ? 100 : s.crit === 'Tinggi' ? 90 : s.crit === 'Sedang' ? 60 : 30;
    const sc = {
      health: h.score == null ? 50 : 100 - h.score,
      failure: clamp(failuresFromWo(s.code, wos) * 25),
      cost: Math.round(100 * h.profile.maintCost12 / maxCost),
      downtime: Math.round(100 * h.profile.downtimeHrs12 / maxDown),
      criticality: critScore,
      compliance: compScore
    };
    const total = Math.round(Object.entries(PRIORITY_WEIGHTS).reduce((a, [k, w]) => a + w * sc[k], 0) / 100);
    return {
      system: s,
      health: h,
      scores: sc,
      total,
      compliance: cmp
    };
  }).sort((a, b) => b.total - a.total).map((r, i) => ({
    ...r,
    rank: i + 1
  }));
}

// ── Preventive Maintenance (FR-BLD-012) ──────────────────────────────────────
const PM_BASIS = exports.PM_BASIS = ['Tanggal', 'Jam operasi', 'Rekomendasi pabrikan'];
const PM_SEED = () => [{
  code: 'PM-001',
  system: 'CHLR-01',
  task: 'Servis chiller kuartalan (cuci kondensor, cek refrigeran)',
  basis: 'Tanggal',
  interval: '90 hari',
  last: daysFromNow(-80),
  next: daysFromNow(10),
  vendor: 'PT Trane Indonesia',
  blockIfOverdue: false
}, {
  code: 'PM-002',
  system: 'LIFT-03',
  task: 'Pemeriksaan bulanan lift (rem, tali, pintu)',
  basis: 'Rekomendasi pabrikan',
  interval: '30 hari',
  last: daysFromNow(-36),
  next: daysFromNow(-6),
  vendor: 'PT Schindler Bangun',
  blockIfOverdue: true
}, {
  code: 'PM-003',
  system: 'FIRE-PNL',
  task: 'Uji fungsi panel alarm & detektor asap',
  basis: 'Tanggal',
  interval: '180 hari',
  last: daysFromNow(-150),
  next: daysFromNow(30),
  vendor: 'PT Proteksi Api Nusantara',
  blockIfOverdue: true
}, {
  code: 'PM-004',
  system: 'AHU-DC-01',
  task: 'Ganti filter & cek belt AHU',
  basis: 'Jam operasi',
  interval: '2.000 jam',
  last: daysFromNow(-70),
  next: daysFromNow(3),
  vendor: 'Teknisi internal',
  blockIfOverdue: false
}, {
  code: 'PM-005',
  system: 'CAM-B2',
  task: 'Pembersihan lensa & cek rekaman NVR',
  basis: 'Tanggal',
  interval: '90 hari',
  last: daysFromNow(-120),
  next: daysFromNow(-30),
  vendor: 'Teknisi internal',
  blockIfOverdue: false
}];
const PMs = exports.PMs = store('pm', PM_SEED);
function pmStatus(pm, tid) {
  const d = daysUntil(pm.next);
  if (d == null) return 'unknown';
  return d < 0 ? 'overdue' : d <= bldThreshold(tid, 'pmDueDays') ? 'due' : 'scheduled';
}
const PM_STATUS_META = exports.PM_STATUS_META = {
  scheduled: {
    l: 'Terjadwal',
    c: 'badge-up'
  },
  due: {
    l: 'Jatuh tempo',
    c: 'badge-warn'
  },
  overdue: {
    l: 'Terlambat',
    c: 'badge-critical'
  },
  unknown: {
    l: '—',
    c: 'badge-unknown'
  }
};

// ── Technical Work Order (FR-BLD-016) ────────────────────────────────────────
const WO_TYPES = exports.WO_TYPES = ['Preventif', 'Korektif', 'Darurat'];
const WO_FLOW = exports.WO_FLOW = ['Open', 'Dispatched', 'In Progress', 'Testing', 'Menunggu Approval', 'Selesai'];
/** Sistem life-safety wajib lewat Testing + Approval sebelum kembali beroperasi. */
function woFlowFor(wo) {
  return wo.lifeSafety ? WO_FLOW : WO_FLOW.filter(s => s !== 'Testing' && s !== 'Menunggu Approval');
}
function nextWoStatus(wo) {
  const f = woFlowFor(wo);
  const i = f.indexOf(wo.status);
  return i >= 0 && i < f.length - 1 ? f[i + 1] : null;
}
/** Work Order masih berjalan: belum Selesai dan tidak Dibatalkan. */
const woOpen = w => w.status !== 'Selesai' && w.status !== 'Dibatalkan';
exports.woOpen = woOpen;
const WO_STATUS_C = exports.WO_STATUS_C = {
  'Dibatalkan': 'badge-unknown',
  'Open': 'badge-info',
  'Dispatched': 'badge-cyan',
  'In Progress': 'badge-warn',
  'Testing': 'badge-warn',
  'Menunggu Approval': 'badge-warn',
  'Selesai': 'badge-up'
};
const WO_SEED = () => [{
  code: 'WO-B-001',
  type: 'Darurat',
  system: 'ESC-01',
  title: 'Escalator lobby berhenti — fault E-042 (drive)',
  source: 'Alert BMS',
  vendor: 'PT Schindler Bangun',
  priority: 'P1',
  status: 'In Progress',
  lifeSafety: true,
  opened: hoursAgo(20),
  closed: null,
  respondHrs: 1.5,
  repairHrs: null,
  cost: 0
}, {
  code: 'WO-B-002',
  type: 'Korektif',
  system: 'AHU-DC-01',
  title: 'Suhu Data Center 27,8°C — cek kompresor AHU',
  source: 'Alert BMS',
  vendor: 'Teknisi internal',
  priority: 'P0',
  status: 'Dispatched',
  lifeSafety: false,
  opened: hoursAgo(3),
  closed: null,
  respondHrs: 0.5,
  repairHrs: null,
  cost: 0
}, {
  code: 'WO-B-003',
  type: 'Preventif',
  system: 'CHLR-01',
  title: 'Servis chiller Q3',
  source: 'PM-001',
  vendor: 'PT Trane Indonesia',
  priority: 'P3',
  status: 'Selesai',
  lifeSafety: false,
  opened: hoursAgo(24 * 40),
  closed: hoursAgo(24 * 39),
  respondHrs: 24,
  repairHrs: 6,
  cost: 8_500_000
}, {
  code: 'WO-B-004',
  type: 'Korektif',
  system: 'BLD-PMP-03',
  title: 'Pompa transfer air trip — ganti kapasitor',
  source: 'Insiden INC-B-002',
  vendor: 'Teknisi internal',
  priority: 'P2',
  status: 'Selesai',
  lifeSafety: false,
  opened: hoursAgo(24 * 12),
  closed: hoursAgo(24 * 11),
  respondHrs: 2,
  repairHrs: 3.5,
  cost: 1_200_000
}, {
  code: 'WO-B-005',
  type: 'Korektif',
  system: 'FIRE-PNL',
  title: 'Detektor asap Lt.5 zona 3 fault',
  source: 'Alert BMS',
  vendor: 'PT Proteksi Api Nusantara',
  priority: 'P1',
  status: 'Menunggu Approval',
  lifeSafety: true,
  opened: hoursAgo(30),
  closed: null,
  respondHrs: 3,
  repairHrs: 2,
  cost: 2_400_000
}, {
  code: 'WO-B-006',
  type: 'Korektif',
  system: 'LIFT-03',
  title: 'Pintu lift tidak menutup sempurna',
  source: 'Keluhan KLH-B-001',
  vendor: 'PT Schindler Bangun',
  priority: 'P2',
  status: 'Selesai',
  lifeSafety: true,
  opened: hoursAgo(24 * 20),
  closed: hoursAgo(24 * 19),
  respondHrs: 5,
  repairHrs: 4,
  cost: 3_800_000
}];
// Riwayat perbaikan 12 bulan terakhir. Ditambahkan sekali ke data tenant yang sudah
// ada, karena jumlah kegagalan di Health Score sekarang dihitung dari WO.
const WO_HISTORY = () => [['H01', 'Korektif', 'AHU-DC-01', 'Kompresor AHU trip — ganti kontaktor', 250, 5, 6_500_000, false, 'Teknisi internal'], ['H02', 'Korektif', 'AHU-DC-01', 'Belt AHU putus', 160, 3, 1_800_000, false, 'Teknisi internal'], ['H03', 'Korektif', 'AHU-DC-01', 'Sensor suhu supply error', 70, 2, 2_200_000, false, 'Teknisi internal'], ['H04', 'Darurat', 'LIFT-03', 'Lift macet antar lantai', 200, 6, 9_400_000, true, 'PT Schindler Bangun'], ['H05', 'Korektif', 'LIFT-03', 'Tombol panggil Lt.5 tidak merespons', 90, 2, 1_500_000, true, 'PT Schindler Bangun'], ['H06', 'Korektif', 'CAM-B2', 'Kamera B2 mati — ganti adaptor', 140, 1, 450_000, false, 'Teknisi internal'], ['H07', 'Korektif', 'CAM-B2', 'Gambar kamera B2 buram — ganti housing', 50, 1.5, 900_000, false, 'Teknisi internal'], ['H08', 'Korektif', 'CHLR-01', 'Alarm tekanan refrigeran rendah', 220, 4, 7_200_000, false, 'PT Trane Indonesia']].map(([n, type, system, title, d, repairHrs, cost, lifeSafety, vendor]) => ({
  id: uid(),
  code: `WO-B-${n}`,
  type,
  system,
  title,
  source: 'Riwayat',
  vendor,
  priority: 'P2',
  status: 'Selesai',
  lifeSafety,
  opened: hoursAgo(24 * d),
  closed: hoursAgo(24 * d - 30),
  respondHrs: 3,
  repairHrs,
  cost
}));
const WorkOrders = exports.WorkOrders = store('wo', () => [...WO_HISTORY(), ...WO_SEED()], list => list.some(w => String(w.code).startsWith('WO-B-H')) ? list : [...WO_HISTORY(), ...list]);
/** FIN-L1-BLD-03 Facility System MTTR = total waktu perbaikan aktif / jumlah perbaikan (waktu tunggu vendor dikecualikan). */
function mttr(wos) {
  const done = wos.filter(w => w.status === 'Selesai' && Number(w.repairHrs) > 0);
  return done.length ? done.reduce((a, w) => a + Number(w.repairHrs), 0) / done.length : null;
}

// ── Insiden & keluhan (FR-BLD-018) ───────────────────────────────────────────
const INCIDENT_CATS = exports.INCIDENT_CATS = ['Kebocoran', 'Listrik padam', 'Kegagalan HVAC', 'Lift/Escalator', 'Kebersihan', 'Keamanan', 'Lainnya'];
const INC_SEED = () => [{
  code: 'INC-B-001',
  kind: 'Insiden',
  category: 'Kebocoran',
  location: 'Parkir B2',
  reporter: 'Sensor bocor B2',
  desc: 'Genangan air terdeteksi dekat pompa transfer',
  at: hoursAgo(5),
  status: 'Baru',
  wo: '',
  ticket: ''
}, {
  code: 'INC-B-002',
  kind: 'Insiden',
  category: 'Listrik padam',
  location: 'Gedung A · B1',
  reporter: 'Sistem (BMS)',
  desc: 'Pompa transfer air trip, tandon atas turun',
  at: hoursAgo(24 * 12),
  status: 'Selesai',
  wo: 'WO-B-004',
  ticket: ''
}, {
  code: 'KLH-B-001',
  kind: 'Keluhan',
  category: 'Lift/Escalator',
  location: 'Gedung A · Core',
  reporter: 'Tenant Lt.5',
  desc: 'Pintu lift 3 sering membuka-tutup',
  at: hoursAgo(24 * 20),
  status: 'Selesai',
  wo: 'WO-B-006',
  ticket: ''
}, {
  code: 'KLH-B-002',
  kind: 'Keluhan',
  category: 'Kegagalan HVAC',
  location: 'Meeting Lt.5',
  reporter: 'Penghuni Lt.5',
  desc: 'Ruang meeting panas dan pengap setelah jam 14:00',
  at: hoursAgo(26),
  status: 'Baru',
  wo: '',
  ticket: ''
}, {
  code: 'KLH-B-003',
  kind: 'Keluhan',
  category: 'Kebersihan',
  location: 'Toilet Lt.3',
  reporter: 'Penghuni Lt.3',
  desc: 'Toilet pria Lt.3 bau, exhaust tidak jalan',
  at: hoursAgo(8),
  status: 'Baru',
  wo: '',
  ticket: ''
}];
const Incidents = exports.Incidents = store('incidents', INC_SEED);

// ── Kontrak vendor & garansi (FR-BLD-019) ────────────────────────────────────
const CON_SEED = () => [{
  code: 'KTR-B-001',
  vendor: 'PT Schindler Bangun',
  scope: 'Elevator/Escalator',
  systems: 'LIFT-01, LIFT-02, LIFT-03, ESC-01',
  slaRespHrs: 4,
  start: '2026-01-01',
  end: '2026-12-31',
  warranty: '',
  valueYr: 186_000_000,
  source: 'ERP'
}, {
  code: 'KTR-B-002',
  vendor: 'PT Trane Indonesia',
  scope: 'HVAC',
  systems: 'CHLR-01',
  slaRespHrs: 24,
  start: '2025-07-01',
  end: '2027-06-30',
  warranty: '2027-06-01',
  valueYr: 96_000_000,
  source: 'ERP'
}, {
  code: 'KTR-B-003',
  vendor: 'PT Proteksi Api Nusantara',
  scope: 'Fire & Life Safety',
  systems: 'FIRE-PNL',
  slaRespHrs: 2,
  start: '2025-12-01',
  end: '2026-11-30',
  warranty: '2027-02-10',
  valueYr: 54_000_000,
  source: 'Input manual'
}, {
  code: 'KTR-B-004',
  vendor: 'PT Garda Sentra',
  scope: 'Security & CCTV',
  systems: 'CAM-B2, BLD-ACS-05',
  slaRespHrs: 8,
  start: '2025-01-01',
  end: '2026-10-31',
  warranty: '',
  valueYr: 72_000_000,
  source: 'Input manual'
}];
const Contracts = exports.Contracts = store('contracts', CON_SEED);
function contractStatus(c, tid) {
  const d = daysUntil(c.end);
  if (d == null) return ['—', 'badge-unknown'];
  return d < 0 ? ['Berakhir', 'badge-critical'] : d <= bldThreshold(tid, 'contractWarn') ? ['Segera berakhir', 'badge-warn'] : ['Aktif', 'badge-up'];
}
function vendorSla(c, wos) {
  const mine = wos.filter(w => w.vendor === c.vendor && w.respondHrs != null);
  if (!mine.length) return null;
  return Math.round(100 * mine.filter(w => Number(w.respondHrs) <= Number(c.slaRespHrs)).length / mine.length);
}

// ── Cost record periode berjalan (FIN-L1-BLD-04, FIN-L3-BLD-01) ──────────────
const COST_CATS = exports.COST_CATS = ['Compliance', 'Cleaning/Janitorial', 'Keamanan', 'Depresiasi', 'Downtime'];
const COST_SOURCES = exports.COST_SOURCES = ['Input manual', 'Vendor inspeksi', 'Kontrak vendor', 'ERP'];
const COST_SEED = () => [{
  code: 'CR-B-001',
  category: 'Compliance',
  item: 'Riksa uji lift & escalator (4 unit)',
  amount: 9_600_000,
  building: 'Gedung A',
  source: 'Vendor inspeksi'
}, {
  code: 'CR-B-002',
  category: 'Compliance',
  item: 'Inspeksi APAR seluruh lantai',
  amount: 3_200_000,
  building: 'Gedung A',
  source: 'Input manual'
}, {
  code: 'CR-B-003',
  category: 'Compliance',
  item: 'Perpanjangan izin IPAL',
  amount: 2_500_000,
  building: 'Gedung B',
  source: 'Input manual'
}, {
  code: 'CR-B-004',
  category: 'Cleaning/Janitorial',
  item: 'Kontrak cleaning service',
  amount: 38_000_000,
  building: 'Gedung A',
  source: 'Kontrak vendor'
}, {
  code: 'CR-B-005',
  category: 'Cleaning/Janitorial',
  item: 'Kontrak cleaning service',
  amount: 6_000_000,
  building: 'Gedung B',
  source: 'Kontrak vendor'
}, {
  code: 'CR-B-006',
  category: 'Keamanan',
  item: 'Satpam 24 jam',
  amount: 42_000_000,
  building: 'Gedung A',
  source: 'Kontrak vendor'
}, {
  code: 'CR-B-007',
  category: 'Keamanan',
  item: 'Satpam 12 jam',
  amount: 9_000_000,
  building: 'Gedung B',
  source: 'Kontrak vendor'
}, {
  code: 'CR-B-008',
  category: 'Depresiasi',
  item: 'Depresiasi sistem MEP',
  amount: 31_500_000,
  building: 'Gedung A',
  source: 'Asset Registry'
}, {
  code: 'CR-B-009',
  category: 'Depresiasi',
  item: 'Depresiasi sistem MEP',
  amount: 4_200_000,
  building: 'Gedung B',
  source: 'Asset Registry'
}, {
  code: 'CR-B-010',
  category: 'Downtime',
  item: 'Escalator lobby & AHU DC (dampak)',
  amount: 6_800_000,
  building: 'Gedung A',
  source: 'Downtime Impact'
}];
const Costs = exports.Costs = store('costs', COST_SEED);

// ── Financial engine Building (FR-BLD-021) ───────────────────────────────────
function computeBldFinance(tid, fin) {
  const tariff = finVal(fin, 'bld_energy_tariff_idr_kwh');
  const vacantRate = finVal(fin, 'bld_vacant_space_idr_per_m2');
  const intensity = finVal(fin, 'bld_energy_intensity_target');
  const spaces = Spaces.load(tid),
    costs = Costs.load(tid),
    wos = WorkOrders.load(tid);
  const floors = energyByFloor(tid, Meters.load(tid), spaces);
  const buildings = [...new Set(spaces.map(s => s.building))];
  const per = buildings.map(b => {
    const sp = spaces.filter(s => s.building === b);
    const m2 = sp.reduce((a, s) => a + Number(s.usableM2 || 0), 0);
    const kwh = floors.filter(f => f.building === b).reduce((a, f) => a + f.kwh, 0);
    const energyCost = kwh * tariff; // FIN-L1-BLD-01
    const baseline = m2 * intensity / 12 * tariff; // baseline per m² (Configuration)
    const waste = Math.max(0, energyCost - baseline); // FIN-L2-BLD-02
    const vacantM2 = sp.filter(s => spaceStatus(s, tid) === 'vacant').reduce((a, s) => a + Number(s.usableM2 || 0), 0);
    const vacantCost = vacantM2 * vacantRate; // FIN-L2-BLD-01
    const c = cat => costs.filter(x => x.building === b && x.category === cat).reduce((a, x) => a + Number(x.amount || 0), 0);
    const compliance = c('Compliance'); // FIN-L1-BLD-04
    // Biaya WO yang dibuka dalam periode berjalan (31 hari terakhir).
    const maint = wos.filter(w => (w.building || 'Gedung A') === b && Date.now() - new Date(w.opened).getTime() < 31 * DAY).reduce((a, w) => a + Number(w.cost || 0), 0);
    const opCost = c('Depresiasi') + energyCost + compliance + maint + c('Cleaning/Janitorial') + c('Keamanan') + c('Downtime'); // FIN-L3-BLD-01
    const occ = sp.reduce((a, s) => a + (s.people || 0), 0); // hanya ruang ber-catatan badge; tanpa itu Cost per Occupant = N/A
    return {
      building: b,
      m2,
      kwh,
      energyCost,
      baseline,
      waste,
      vacantM2,
      vacantCost,
      compliance,
      maint,
      opCost,
      occ,
      perM2: m2 > 0 ? opCost / m2 : null,
      // FIN-L4-BLD-01
      perOcc: occ > 0 ? opCost / occ : null,
      // FIN-L4-BLD-02
      parts: {
        'Depresiasi': c('Depresiasi'),
        'Energi': energyCost,
        'Compliance': compliance,
        'Maintenance (WO)': maint,
        'Cleaning/Janitorial': c('Cleaning/Janitorial'),
        'Keamanan': c('Keamanan'),
        'Downtime': c('Downtime')
      }
    };
  });
  const sum = k => per.reduce((a, p) => a + (p[k] || 0), 0);
  const m2 = sum('m2'),
    occ = sum('occ'),
    opCost = sum('opCost');
  return {
    tariff,
    vacantRate,
    intensity,
    floors,
    per,
    total: {
      m2,
      kwh: sum('kwh'),
      energyCost: sum('energyCost'),
      baseline: sum('baseline'),
      waste: sum('waste'),
      vacantM2: sum('vacantM2'),
      vacantCost: sum('vacantCost'),
      compliance: sum('compliance'),
      maint: sum('maint'),
      opCost,
      perM2: m2 ? opCost / m2 : null,
      perOcc: occ ? opCost / occ : null
    }
  };
}

// ── Capacity Planning (FR-BLD-024) ───────────────────────────────────────────
const CAP_SEED = () => [{
  code: 'CAP-01',
  building: 'Gedung A',
  resource: 'Daya listrik',
  unit: 'kVA',
  capacity: 1_600,
  used: 1_180,
  growthPerMo: 1.2
}, {
  code: 'CAP-02',
  building: 'Gedung A',
  resource: 'Kapasitas pendinginan',
  unit: 'TR',
  capacity: 600,
  used: 530,
  growthPerMo: 2.2
}, {
  code: 'CAP-03',
  building: 'Gedung A',
  resource: 'Suplai air bersih',
  unit: 'm³/hari',
  capacity: 60,
  used: 41,
  growthPerMo: 0.3
}, {
  code: 'CAP-04',
  building: 'Gedung B',
  resource: 'Daya listrik',
  unit: 'kVA',
  capacity: 345,
  used: 198,
  growthPerMo: 0.4
}];
const Capacity = exports.Capacity = store('capacity', CAP_SEED);
/** Utilisasi ruang dihitung dari Gedung & Ruang (kapasitas orang), bukan diketik. */
function capacityRows(tid) {
  const spaces = Spaces.load(tid);
  const space = [...new Set(spaces.map(s => s.building))].map(b => {
    // Pemakaian ruang = rata-rata utilisasi tiap ruang (waktu ÷ 24 jam, atau orang ÷ kapasitas) ditimbang luas.
    const sp = spaces.filter(s => s.building === b && s.utilPct != null);
    const m2 = sp.reduce((a, s) => a + Number(s.usableM2 || 0), 0);
    return {
      code: `SPC-${b.slice(-1)}`,
      building: b,
      resource: 'Pemakaian ruang',
      unit: '%',
      capacity: 100,
      used: m2 ? Math.round(sp.reduce((a, s) => a + Number(s.utilPct) * Number(s.usableM2 || 0), 0) / m2) : 0,
      growthPerMo: 0.8,
      derived: true
    };
  });
  return [...Capacity.load(tid), ...space].map(r => {
    const u = r.capacity ? 100 * r.used / r.capacity : 0;
    const g = Number(r.growthPerMo) || 0; // poin % per bulan (tren 6 bulan)
    const ttf = u >= 100 ? 0 : g > 0 ? (100 - u) / g : null;
    const band = ttf != null && ttf < bldThreshold(tid, 'capHighMonths') || u >= 90 ? 'High' : ttf != null && ttf < bldThreshold(tid, 'capMedMonths') || u >= 75 ? 'Medium' : 'Low';
    const rec = band === 'Low' ? '—' : r.resource === 'Pemakaian ruang' ? 'Optimalkan / relokasi zona vacant' : u >= 75 ? 'Expand kapasitas' : 'Retrofit efisiensi';
    return {
      ...r,
      util: u,
      ttf,
      band,
      rec
    };
  });
}
const BAND_BADGE = exports.BAND_BADGE = {
  High: 'badge-critical',
  Medium: 'badge-warn',
  Low: 'badge-up'
};

// ── Rekomendasi rule-based (FR-BLD-020) ──────────────────────────────────────
// Rekomendasi pengurangan biaya DITAHAN selama compliance/PM life-safety belum aman.
function recommendations(tid, fin) {
  const out = [];
  const f = computeBldFinance(tid, fin);
  const prio = replacementPriority(tid);
  const comp = (0, _bldCompliance.loadCompliance)(tid);
  const pms = PMs.load(tid);
  const lsComp = comp.filter(c => (0, _bldCompliance.isLifeSafety)(c.category) && ['expired', 'revoked'].includes((0, _bldCompliance.complianceStatus)(c)));
  const lsPm = pms.filter(p => p.blockIfOverdue && pmStatus(p, tid) === 'overdue');
  const guard = lsComp.length + lsPm.length > 0;
  const guardNote = guard ? `Ditahan: ${[...lsComp.map(c => c.item), ...lsPm.map(p => `${p.code} ${p.system}`)].join(', ')} belum aman` : '';
  lsComp.forEach(c => out.push({
    action: 'Inspeksi',
    target: c.system || c.item,
    why: `${c.item} ${(0, _bldCompliance.complianceStatus)(c) === 'revoked' ? 'dicabut' : 'kedaluwarsa'} — sistem life-safety`,
    metric: 'Compliance & certification (FR-BLD-017)',
    impact: null,
    sev: 'Kritis',
    costCut: false
  }));
  lsPm.forEach(p => out.push({
    action: 'Inspeksi',
    target: p.system,
    why: `${p.code} terlambat ${-daysUntil(p.next)} hari — penggunaan sistem diblokir sampai PM selesai`,
    metric: 'Preventive maintenance (FR-BLD-012)',
    impact: null,
    sev: 'Kritis',
    costCut: false
  }));
  prio.slice(0, 5).forEach(r => {
    const {
      system: s,
      health: h
    } = r;
    if (h.band === 'Buruk') out.push({
      action: h.ageYr != null && h.ageYr >= h.profile.designLife * 0.8 ? 'Ganti' : 'Perbaiki',
      target: s.code,
      why: `Health ${h.score} (${h.band}); faktor terlemah: ${h.worst}. Replacement Priority #${r.rank} (skor ${r.total})`,
      metric: 'FIN-L6-BLD-01 Replacement Priority',
      impact: h.profile.maintCost12,
      sev: 'Tinggi',
      costCut: false
    });else if (h.band === 'Perlu Perhatian') out.push({
      action: 'Inspeksi',
      target: s.code,
      why: `Health ${h.score}; faktor terlemah: ${h.worst}`,
      metric: 'Building system health (FR-BLD-011)',
      impact: null,
      sev: 'Sedang',
      costCut: false
    });
  });
  Spaces.load(tid).filter(s => spaceStatus(s, tid) === 'vacant').forEach(s => out.push({
    action: 'Optimalkan ruang',
    target: `${s.zone} (${s.building} ${s.floor})`,
    why: `${utilText(s)} selama ${s.lowDays} hari berturut-turut; ${s.usableM2} m² usable`,
    metric: 'FIN-L2-BLD-01 Vacant Space Cost',
    impact: Number(s.usableM2) * f.vacantRate,
    sev: 'Sedang',
    costCut: true
  }));
  f.per.filter(p => p.waste > 0).forEach(p => {
    const top = f.floors.filter(x => x.building === p.building).sort((a, b) => b.kwh / (b.m2 || 1) - a.kwh / (a.m2 || 1))[0];
    out.push({
      action: 'Retrofit hemat energi',
      target: `${p.building}${top ? ` · ${top.floor}` : ''}`,
      why: `Energy Cost melebihi baseline ${Math.round(100 * p.waste / p.baseline)}%; intensitas tertinggi di ${top?.floor || '—'}`,
      metric: 'FIN-L2-BLD-02 Energy Waste vs Baseline',
      impact: p.waste,
      sev: 'Sedang',
      costCut: true
    });
  });
  capacityRows(tid).filter(c => c.band === 'High').forEach(c => out.push({
    action: c.rec.startsWith('Expand') ? 'Expand kapasitas' : c.rec.startsWith('Retrofit') ? 'Retrofit hemat energi' : 'Optimalkan ruang',
    target: `${c.resource} · ${c.building}`,
    why: `Utilisasi ${c.util.toFixed(0)}%, Time-to-Fill ${c.ttf == null ? '—' : c.ttf.toFixed(0) + ' bln'} (Risk Band High)`,
    metric: 'Capacity Planning (FR-BLD-024)',
    impact: null,
    sev: 'Tinggi',
    costCut: false
  }));
  const healthy = prio.filter(r => r.health.band === 'Baik').map(r => r.system.code);
  if (healthy.length) out.push({
    action: 'Pertahankan',
    target: healthy.join(', '),
    why: 'Health score di atas ambang criticality; lanjutkan PM sesuai jadwal',
    metric: 'Building system health (FR-BLD-011)',
    impact: null,
    sev: 'Info',
    costCut: false
  });
  return out.map(r => ({
    ...r,
    held: guard && r.costCut,
    heldNote: guard && r.costCut ? guardNote : ''
  }));
}
});
