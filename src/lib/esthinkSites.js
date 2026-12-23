esp.define("lib/esthinkSites.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.SITE_PACKS = exports.DOMAIN_SOURCE_TYPES = exports.DOMAIN_SOURCES_SEED = exports.DOMAIN_COLLECTORS = void 0;
exports.loadSites = loadSites;
exports.packOf = void 0;
exports.saveSites = saveSites;
exports.siteCohort = void 0;
exports.siteQuota = siteQuota;
exports.sourceTypesOf = exports.sourceTypeDef = void 0;
// ============================================================================
// ESTHINK — Domain Pack dan site per domain (PRD v3.0: 4 Domain Pack).
// "Site" punya nama berbeda di tiap domain (entity aliasing): Outlet di Retail &
// F&B, rumah sakit/klinik di Healthcare, plant di Manufacturing, gedung di Building.
// Outlet Retail & F&B tetap dikelola oleh data outlet yang sudah ada (esthinkData);
// berkas ini memegang site untuk tiga Domain Pack baru.
// Kuota site terikat pada Module License tiap Domain Pack dan tidak bisa dipindah
// antar-pack. Data contoh untuk prototype.
// ============================================================================
const SITE_PACKS = exports.SITE_PACKS = [{
  key: 'retail',
  name: 'Retail & F&B',
  version: 'v1.4.0',
  status: 'active',
  site: 'Outlet',
  plural: 'outlet',
  desc: 'Toko, supermarket, kafe, dan restoran'
}, {
  key: 'hc',
  name: 'Healthcare',
  version: 'v1.0.0',
  status: 'active',
  site: 'Rumah Sakit / Klinik',
  plural: 'rumah sakit & klinik',
  prefix: 'HC',
  desc: 'Rumah sakit dan klinik (data non-klinis)',
  types: ['Rumah Sakit Kelas A', 'Rumah Sakit Kelas B', 'Rumah Sakit Kelas C', 'Klinik Utama', 'Klinik Pratama'],
  capLabel: 'Jumlah tempat tidur',
  capUnit: 'TT',
  capHint: 'Isi 0 untuk klinik tanpa rawat inap',
  quota: {
    free: 3,
    addon: 2
  },
  next: 'hubungkan SIMRS di tab Perangkat & Collector, lalu atur poli dan ruang tunggunya di Zona & Service Point'
}, {
  key: 'mfg',
  name: 'Manufacturing',
  version: 'v1.0.0',
  status: 'active',
  site: 'Plant',
  plural: 'plant',
  prefix: 'PL',
  desc: 'Pabrik, lini produksi, dan gudang',
  types: ['Plant produksi', 'Plant perakitan', 'Gudang & distribusi'],
  capLabel: 'Jumlah lini produksi',
  capUnit: 'lini',
  quota: {
    free: 2,
    addon: 0
  },
  next: 'hubungkan MES/SCADA lewat OT Gateway di tab Perangkat & Collector, lalu atur lini dan zona K3-nya di Zona & Service Point'
}, {
  key: 'bld',
  name: 'Building',
  version: 'v1.0.0',
  status: 'active',
  site: 'Gedung',
  plural: 'gedung',
  prefix: 'BD',
  desc: 'Mall, perkantoran, dan properti komersial',
  types: ['Mall / pusat belanja', 'Office tower', 'Mixed-use', 'Kampus / fasilitas'],
  capLabel: 'Luas tersewakan (NLA)',
  capUnit: 'm²',
  quota: {
    free: 2,
    addon: 2
  },
  next: 'hubungkan BMS dan sistem leasing di tab Perangkat & Collector, lalu atur lantai dan zonanya di Zona & Service Point'
}];
const packOf = key => SITE_PACKS.find(p => p.key === key);
/** Cohort benchmark diturunkan dari jenis site, seperti outlet yang diturunkan dari format. */
exports.packOf = packOf;
const siteCohort = s => `${packOf(s.pack)?.name || ''} — ${s.type}`;
exports.siteCohort = siteCohort;
const SEED = [{
  code: 'HC-JKT',
  name: 'RS Estrada Medika Jakarta',
  pack: 'hc',
  type: 'Rumah Sakit Kelas B',
  city: 'Jakarta Selatan',
  tz: 'WIB',
  hours: '24 jam',
  capacity: 220,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'HC-BKS',
  name: 'RS Estrada Medika Bekasi',
  pack: 'hc',
  type: 'Rumah Sakit Kelas C',
  city: 'Bekasi',
  tz: 'WIB',
  hours: '24 jam',
  capacity: 160,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'HC-DPK',
  name: 'RS Estrada Medika Depok',
  pack: 'hc',
  type: 'Rumah Sakit Kelas C',
  city: 'Depok',
  tz: 'WIB',
  hours: '24 jam',
  capacity: 110,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'HC-CBR',
  name: 'Klinik Utama Estrada Cibubur',
  pack: 'hc',
  type: 'Klinik Utama',
  city: 'Jakarta Timur',
  tz: 'WIB',
  hours: '07:00–21:00',
  capacity: 0,
  status: 'setup',
  quotaSource: 'Add-on'
}, {
  code: 'PL-CKR',
  name: 'Plant Cikarang',
  pack: 'mfg',
  type: 'Plant produksi',
  city: 'Bekasi',
  tz: 'WIB',
  hours: '3 shift · 24 jam',
  capacity: 3,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'PL-KRW',
  name: 'Plant Karawang',
  pack: 'mfg',
  type: 'Plant perakitan',
  city: 'Karawang',
  tz: 'WIB',
  hours: '3 shift · 24 jam',
  capacity: 3,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'BD-MKG',
  name: 'Mall Kelapa Gading',
  pack: 'bld',
  type: 'Mall / pusat belanja',
  city: 'Jakarta Utara',
  tz: 'WIB',
  hours: '10:00–22:00',
  capacity: 27600,
  status: 'active',
  quotaSource: 'Gratis'
}, {
  code: 'BD-MSD',
  name: 'Menara Sudirman',
  pack: 'bld',
  type: 'Office tower',
  city: 'Jakarta Pusat',
  tz: 'WIB',
  hours: '07:00–19:00',
  capacity: 43400,
  status: 'active',
  quotaSource: 'Gratis'
}];
const KEY = 'esthink_domain_sites_v1';
const uid = () => `site-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
function loadSites() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(a)) return a;
  } catch {/* abaikan */}
  const seeded = SEED.map(s => ({
    id: uid(),
    ...s
  }));
  saveSites(seeded);
  return seeded;
}
function saveSites(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {/* abaikan */}
  return list;
}

/** Kuota site satu Domain Pack: site yang tidak dikunci memakai kuota. */
function siteQuota(pack, sites) {
  const total = (pack.quota?.free || 0) + (pack.quota?.addon || 0);
  const used = sites.filter(s => s.pack === pack.key && s.status !== 'locked').length;
  return {
    free: pack.quota?.free || 0,
    addon: pack.quota?.addon || 0,
    total,
    used,
    full: used >= total
  };
}

// ── Sumber data per Domain Pack (PRD v3.0 §6.1 Integration) ──────────────────
// Tiap domain punya tipe sumbernya sendiri. `vendors` mengisi pilihan "Vendor /
// Model" untuk perangkat, atau "Protokol / mode koneksi" untuk sistem.
// `note` = hal yang wajib diketahui saat menyambungkan tipe itu.
const DEVICE = ['Hikvision', 'Dahua'];
const DOMAIN_SOURCE_TYPES = exports.DOMAIN_SOURCE_TYPES = {
  retail: [{
    id: 'vision',
    label: 'Vision / CCTV (VMS)',
    vendors: DEVICE
  }, {
    id: 'iot',
    label: 'IoT Sensor',
    vendors: DEVICE
  }],
  hc: [{
    id: 'simrs',
    label: 'SIMRS / HIS',
    vendors: ['Staging view (database)', 'HL7 v2 feed', 'FHIR R4 API'],
    system: true,
    unit: 'view',
    note: 'Identitas pasien (nama, NIK, No. RM, BPJS, alamat, telepon) dihapus di connector sebelum data masuk ESTHINK.'
  }, {
    id: 'hris',
    label: 'HRIS (jadwal & kehadiran)',
    vendors: ['Staging view (database)', 'REST API'],
    system: true,
    unit: 'view',
    note: 'Hanya data agregat per unit dan shift; ESTHINK tidak menyimpan data per individu.'
  }, {
    id: 'vision',
    label: 'Vision / CCTV (VMS)',
    vendors: DEVICE
  }],
  mfg: [{
    id: 'ot',
    label: 'MES / SCADA / PLC (OT Gateway)',
    vendors: ['OPC-UA', 'MQTT', 'Modbus TCP'],
    system: true,
    unit: 'tag',
    note: 'Read-only: ESTHINK hanya membaca status mesin dan counter, tidak pernah menulis ke PLC/SCADA.'
  }, {
    id: 'erp',
    label: 'ERP Produksi',
    vendors: ['Staging view (database)', 'REST API'],
    system: true,
    unit: 'view'
  }, {
    id: 'vision',
    label: 'Vision / CCTV (VMS)',
    vendors: DEVICE
  }, {
    id: 'iot',
    label: 'IoT Sensor',
    vendors: DEVICE
  }],
  bld: [{
    id: 'bms',
    label: 'BMS (Building Management System)',
    vendors: ['BACnet/IP', 'Modbus TCP', 'MQTT'],
    system: true,
    unit: 'point',
    note: 'Read-only: ESTHINK tidak mengubah setpoint atau jadwal HVAC.'
  }, {
    id: 'access',
    label: 'Access Control / Turnstile / Parkir',
    vendors: ['REST API', 'Staging view (database)', 'MQTT'],
    system: true,
    unit: 'gate',
    note: 'Hanya hitungan masuk/keluar; plat nomor dan identitas kartu tidak disimpan.'
  }, {
    id: 'leasing',
    label: 'Sistem Leasing',
    vendors: ['Staging view (database)', 'REST API'],
    system: true,
    unit: 'view'
  }, {
    id: 'vision',
    label: 'Vision / CCTV (VMS)',
    vendors: DEVICE
  }, {
    id: 'iot',
    label: 'IoT Sensor',
    vendors: DEVICE
  }]
};
const sourceTypesOf = domain => DOMAIN_SOURCE_TYPES[domain] || DOMAIN_SOURCE_TYPES.retail;
exports.sourceTypesOf = sourceTypesOf;
const sourceTypeDef = (domain, type) => sourceTypesOf(domain).find(t => t.id === type) || Object.values(DOMAIN_SOURCE_TYPES).flat().find(t => t.id === type) || {
  id: type,
  label: type,
  vendors: []
};

// Collector tambahan untuk site domain baru (ditambahkan ke daftar collector yang ada).
exports.sourceTypeDef = sourceTypeDef;
const DOMAIN_COLLECTORS = exports.DOMAIN_COLLECTORS = [{
  id: 'COL-11',
  name: 'Collector RS Jakarta',
  host: '10.60.1.12',
  version: '1.4.2',
  status: 'online',
  heartbeatSec: 21,
  lastHeartbeat: '21 dtk lalu',
  catatan: 'Ruang server SIMRS'
}, {
  id: 'COL-12',
  name: 'Collector Plant Cikarang (OT Gateway)',
  host: '10.70.3.5',
  version: '1.4.2',
  status: 'online',
  heartbeatSec: 16,
  lastHeartbeat: '16 dtk lalu',
  catatan: 'DMZ antara jaringan OT dan IT'
}, {
  id: 'COL-13',
  name: 'Collector Mall Kelapa Gading (BMS)',
  host: '10.80.2.9',
  version: '1.4.2',
  status: 'online',
  heartbeatSec: 27,
  lastHeartbeat: '27 dtk lalu',
  catatan: 'Ruang kontrol BMS'
}];
// Sumber terjadwal (mis. harian) baru dianggap stale setelah dua kali jadwalnya terlewat.
const SRC = (id, domain, site, type, name, vendor, auth, endpoint, owner, collectorId, extra = {}) => ({
  id,
  domain,
  site,
  type,
  name,
  vendor,
  auth,
  endpoint,
  owner,
  collectorId,
  okPct: 99.2,
  sampleEvents: 900,
  sendIntervalMin: null,
  status: 'active',
  lastSync: '15 dtk lalu',
  freshnessSec: 15,
  quality: 'good',
  channels: 0,
  mapped: 0,
  quarantined: 0,
  ...(extra.sendIntervalMin ? {
    staleSec: extra.sendIntervalMin * 120
  } : {}),
  ...extra
});
const DOMAIN_SOURCES_SEED = exports.DOMAIN_SOURCES_SEED = [SRC('SRC-31', 'hc', 'RS Estrada Medika Jakarta', 'simrs', 'SIMRS RS Jakarta', 'Staging view (database)', 'Username & Password', 'simrs-db.rs.local:1433/staging', 'IT RS', 'COL-11', {
  channels: 5,
  mapped: 5,
  sendIntervalMin: 15,
  lastSync: '6 mnt lalu',
  freshnessSec: 360
}), SRC('SRC-32', 'hc', 'RS Estrada Medika Jakarta', 'hris', 'HRIS Jadwal Poli & Bangsal', 'Staging view (database)', 'Username & Password', 'hris-db.internal:5432/hris_prod', 'HR', 'COL-11', {
  channels: 2,
  mapped: 2,
  sendIntervalMin: 1440,
  lastSync: '02:00',
  freshnessSec: 3600
}), SRC('SRC-33', 'hc', 'RS Estrada Medika Jakarta', 'vision', 'CCTV Ruang Tunggu RS Jakarta', 'Hikvision', 'API', 'hikcentral.rs.local:8443', 'IT RS', 'COL-11', {
  channels: 12,
  mapped: 11,
  quarantined: 1
}), SRC('SRC-41', 'mfg', 'Plant Cikarang', 'ot', 'OT Gateway Lini Cikarang', 'OPC-UA', 'Username & Password', 'opc.tcp://10.70.3.20:4840', 'Engineering', 'COL-12', {
  channels: 148,
  mapped: 148,
  lastSync: '4 dtk lalu',
  freshnessSec: 4
}), SRC('SRC-42', 'mfg', 'Plant Cikarang', 'erp', 'ERP Produksi (work order & biaya)', 'Staging view (database)', 'Username & Password', 'erp-db.internal:5432/erp_prod', 'Finance', null, {
  channels: 4,
  mapped: 4,
  sendIntervalMin: 1440,
  lastSync: '01:00',
  freshnessSec: 3600
}), SRC('SRC-43', 'mfg', 'Plant Cikarang', 'vision', 'CCTV Zona K3 Cikarang', 'Dahua', 'API', 'dss.plant.local:443', 'HSE', 'COL-12', {
  channels: 16,
  mapped: 16
}), SRC('SRC-51', 'bld', 'Mall Kelapa Gading', 'bms', 'BMS Mall Kelapa Gading', 'BACnet/IP', 'Basic', '10.80.2.40:47808', 'Building Mgmt', 'COL-13', {
  channels: 320,
  mapped: 312,
  lastSync: '9 dtk lalu',
  freshnessSec: 9
}), SRC('SRC-52', 'bld', 'Mall Kelapa Gading', 'access', 'Turnstile & Parkir Mall KG', 'REST API', 'API', 'https://parking.mkg.local/api', 'Building Mgmt', 'COL-13', {
  channels: 14,
  mapped: 14
}), SRC('SRC-53', 'bld', 'Mall Kelapa Gading', 'leasing', 'Sistem Leasing (tagihan & NLA)', 'Staging view (database)', 'Username & Password', 'leasing-db.internal:3306/leasing', 'Finance', null, {
  channels: 3,
  mapped: 3,
  sendIntervalMin: 1440,
  lastSync: '02:00',
  freshnessSec: 3600
}), SRC('SRC-54', 'bld', 'Menara Sudirman', 'bms', 'BMS Menara Sudirman', 'Modbus TCP', 'Basic', '10.81.1.30:502', 'Building Mgmt', null, {
  status: 'error',
  okPct: 0,
  sampleEvents: 0,
  lastSync: 'gagal',
  freshnessSec: 5400,
  channels: 210,
  mapped: 0,
  error: 'Koneksi ditolak — port 502 belum dibuka dari jaringan ESTHINK'
})];
});
