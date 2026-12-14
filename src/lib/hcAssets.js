esp.define("lib/hcAssets.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.READINESS_STATES = exports.HC_CLASSES = exports.FACILITY_SYSTEMS = exports.FACILITY_CLASS = exports.CRITICALITY = exports.COLD_UNIT_TYPES = exports.COLD_STORAGE_CATS = exports.COLD_CLASS = exports.BACKUP_POWER = void 0;
exports.addHcAsset = addHcAsset;
exports.coldUnitStatus = coldUnitStatus;
exports.isFacility = exports.isColdUnit = exports.critOf = void 0;
exports.loadHcAssets = loadHcAssets;
exports.readinessLabel = exports.readinessBucket = exports.readinessBadge = void 0;
exports.removeHcAsset = removeHcAsset;
exports.saveHcAssets = saveHcAssets;
exports.unitReading = unitReading;
exports.updateHcAsset = updateHcAsset;
// ============================================================================
// Healthcare Asset Registry — master alat medis per tenant (localStorage).
// CRUD identitas/kelas/ward/vendor/akuisisi/readiness/protokol..
// ============================================================================
const KEY = tid => `atlasone_hcassets_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'd' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'HC-VENT-01',
  name: 'Ventilator',
  cls: 'Life-support',
  ward: 'ICU',
  vendor: 'Dräger',
  acq: '2022',
  ready: 'READY',
  proto: 'MQTT'
}, {
  code: 'HC-MON-04',
  name: 'Patient Monitor',
  cls: 'Monitoring',
  ward: 'ICU',
  vendor: 'Philips',
  acq: '2021',
  ready: 'READY_WITH_WARNING',
  proto: 'HL7/FHIR'
}, {
  code: 'HC-INF-11',
  name: 'Infusion Pump',
  cls: 'Terapi',
  ward: 'Bangsal A',
  vendor: 'B.Braun',
  acq: '2020',
  ready: 'WAITING_CALIBRATION',
  proto: '—'
}, {
  code: 'HC-DEF-02',
  name: 'Defibrillator',
  cls: 'Life-support',
  ward: 'IGD',
  vendor: 'Zoll',
  acq: '2023',
  ready: 'READY',
  proto: 'BLE'
}, {
  code: 'HC-USG-03',
  name: 'USG Mobile',
  cls: 'Diagnostik',
  ward: 'Poli',
  vendor: 'GE',
  acq: '2019',
  ready: 'WAITING_CLEANING',
  proto: 'RTLS'
}, {
  code: 'HC-XRAY-01',
  name: 'Portable X-Ray',
  cls: 'Diagnostik',
  ward: 'Radiologi',
  vendor: 'Siemens',
  acq: '2018',
  ready: 'NOT_READY',
  proto: '—'
}];

// Readiness model FR-HC-006 (10 status). `bucket` untuk Wallboard: up = siap,
// warn = sementara belum siap & bisa dipulihkan, down = tidak boleh dipakai.
// Catatan: readiness masih dipilih manual; aturan penurunan otomatis menunggu
// persetujuan Estrada (PRD Healthcare internal §8.2).
const READINESS_STATES = exports.READINESS_STATES = [['READY', 'Ready', 'badge-up', 'var(--up)', 'up'], ['READY_WITH_WARNING', 'Ready (warning)', 'badge-warn', 'var(--warn)', 'warn'], ['WAITING_CLEANING', 'Tunggu Pembersihan', 'badge-cyan', 'var(--cyan)', 'warn'], ['WAITING_CALIBRATION', 'Tunggu Kalibrasi', 'badge-warn', 'var(--warn)', 'warn'], ['WAITING_MAINTENANCE', 'Tunggu Maintenance', 'badge-warn', 'var(--warn)', 'warn'], ['MISSING_ACCESSORY', 'Aksesori Kurang', 'badge-warn', 'var(--warn)', 'warn'], ['MISSING_CONSUMABLE', 'Consumable Kurang', 'badge-warn', 'var(--warn)', 'warn'], ['NOT_READY', 'Not Ready', 'badge-critical', 'var(--down)', 'down'], ['QUARANTINED', 'Karantina', 'badge-critical', 'var(--down)', 'down'], ['OUT_OF_SERVICE', 'Out of Service', 'badge-unknown', 'var(--text-300)', 'down']];
const R = k => READINESS_STATES.find(s => s[0] === k);
const readinessLabel = k => R(k)?.[1] || k;
exports.readinessLabel = readinessLabel;
const readinessBadge = k => R(k)?.[2] || '';
exports.readinessBadge = readinessBadge;
const readinessBucket = k => R(k)?.[4] || 'warn';

// ── Cold-chain storage (FR-HC-019 registry · FR-HC-021 profil) ──────────────
// Unit penyimpanan dingin = aset Healthcare berkelas 'Cold-chain Storage' dengan
// atribut tambahan & profil suhu berversi. Halaman Cold-Chain membaca dari sini.
exports.readinessBucket = readinessBucket;
const COLD_CLASS = exports.COLD_CLASS = 'Cold-chain Storage';
const FACILITY_CLASS = exports.FACILITY_CLASS = 'Fasilitas & Utilitas';
const HC_CLASSES = exports.HC_CLASSES = ['Life-support', 'Monitoring', 'Terapi', 'Diagnostik', COLD_CLASS, FACILITY_CLASS, 'Lainnya'];
const FACILITY_SYSTEMS = exports.FACILITY_SYSTEMS = ['Medical Gas', 'Critical Power', 'HVAC & Utilities', 'Environmental', 'Facility Umum'];
const CRITICALITY = exports.CRITICALITY = ['Tinggi', 'Sedang', 'Rendah'];
const isFacility = a => a?.cls === FACILITY_CLASS;
// Criticality belum diisi: ikut kelas, supaya alat lama tetap punya nilai (Q-09).
exports.isFacility = isFacility;
const critOf = a => a?.crit || (a?.cls === 'Life-support' || a?.cls === COLD_CLASS ? 'Tinggi' : 'Sedang');
exports.critOf = critOf;
const COLD_UNIT_TYPES = exports.COLD_UNIT_TYPES = ['Lemari Pendingin', 'Lemari Pembeku', 'Ultra-low Freezer', 'Ruang Dingin'];
const COLD_STORAGE_CATS = exports.COLD_STORAGE_CATS = ['Vaksin', 'Darah & Komponen', 'Reagen Lab', 'Obat', 'Sampel Lab'];
const BACKUP_POWER = exports.BACKUP_POWER = ['UPS', 'Genset', 'UPS + Genset', 'Tidak ada'];
const isColdUnit = a => a?.cls === COLD_CLASS;

// `reading` = pembacaan terakhir. Di prototype nilainya simulasi; di sistem jadi
// diisi connector sensor (connectorCode).
exports.isColdUnit = isColdUnit;
const CC = (code, name, ward, unitType, storageCat, tMin, tMax, reading, connectorCode, extra = {}) => ({
  code,
  name,
  cls: COLD_CLASS,
  ward,
  vendor: '',
  acq: '',
  ready: 'READY',
  proto: 'MQTT',
  unitType,
  storageCat,
  tMin,
  tMax,
  alertMin: 15,
  doorSec: 60,
  backupPower: 'UPS + Genset',
  profileVer: 1,
  reading,
  connectorCode,
  ...extra
});
const COLD_SEED = [CC('HC-CC-01', 'Vaccine Fridge 1', 'Farmasi', 'Lemari Pendingin', 'Vaksin', 2, 8, 4.2, 'CON-HC-001', {
  vendor: 'Haier'
}), CC('HC-CC-02', 'Blood Bank -30°', 'Bank Darah', 'Lemari Pembeku', 'Darah & Komponen', -35, -25, -29.1, 'CON-HC-001', {
  vendor: 'Helmer'
}), CC('HC-CC-03', 'Lab Freezer -80°', 'Laboratorium', 'Ultra-low Freezer', 'Sampel Lab', -85, -75, -72.4, 'CON-HC-001', {
  vendor: 'Thermo',
  ready: 'READY_WITH_WARNING'
}), CC('HC-CC-04', 'Reagent Fridge Lab', 'Laboratorium', 'Lemari Pendingin', 'Reagen Lab', 2, 8, null, '', {
  vendor: 'Panasonic',
  backupPower: 'UPS'
})];

// Fasilitas & utilitas terdaftar sebagai aset (FR-HC-023..026). `reading` & `health`
// datang dari connector; di prototype nilainya simulasi. Tanpa connector = Not Available.
const FAC = (code, name, sys, ward, reading, health, connectorCode, crit = 'Tinggi') => ({
  code,
  name,
  cls: FACILITY_CLASS,
  sys,
  ward,
  crit,
  vendor: '',
  acq: '',
  proto: '—',
  reading,
  health,
  connectorCode
});
const FACILITY_SEED = [FAC('HC-GAS-01', 'Oksigen Manifold/VIE', 'Medical Gas', 'Sentral Gas', '92% · 8,4 bar', 'ok', 'CON-HC-004'), FAC('HC-GAS-02', 'Medical Air Compressor', 'Medical Gas', 'Sentral Gas', '80% · 7,0 bar', 'ok', 'CON-HC-004'), FAC('HC-GAS-03', 'Vacuum Pump', 'Medical Gas', 'Sentral Gas', '', 'ok', ''), FAC('HC-PWR-01', 'PLN Utama', 'Critical Power', 'Panel Utama', 'Normal · beban 62%', 'ok', 'CON-HC-004'), FAC('HC-PWR-02', 'Genset', 'Critical Power', 'Panel Utama', 'Standby · BBM 78%', 'ok', 'CON-HC-004'), FAC('HC-PWR-03', 'UPS ICU/OK', 'Critical Power', 'ICU', 'Online · 18 mnt', 'ok', 'CON-HC-004'), FAC('HC-HV-01', 'AHU OK Sentral', 'HVAC & Utilities', 'OK', '21,0°C · RH 52%', 'ok', 'CON-HC-004'), FAC('HC-HV-02', 'AHU Isolasi', 'HVAC & Utilities', 'Isolasi', '22,1°C · -6 Pa', 'ok', 'CON-HC-004'), FAC('HC-ENV-01', 'Sensor Lingkungan ICU', 'Environmental', 'ICU', '23,4°C · RH 54% · CO₂ 610 ppm', 'ok', 'CON-HC-001', 'Sedang'), FAC('HC-FC-01', 'Fire Pump', 'Facility Umum', 'Basement', '', 'ok', '', 'Sedang')];
function loadHcAssets(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return withFacilitySeed(tid, withColdSeed(tid, a));
    }
  } catch {}
  const seeded = [...SEED, ...COLD_SEED, ...FACILITY_SEED].map(s => ({
    id: uid(),
    ...s
  }));
  saveHcAssets(tid, seeded);
  markColdSeeded(tid);
  markFacilitySeeded(tid);
  return seeded;
}
const FAC_FLAG = tid => `atlasone_hcassets_fac_seeded_${tid ?? 'anon'}`;
function markFacilitySeeded(tid) {
  try {
    localStorage.setItem(FAC_FLAG(tid), '1');
  } catch {}
}
function withFacilitySeed(tid, list) {
  try {
    if (localStorage.getItem(FAC_FLAG(tid))) return list;
  } catch {
    return list;
  }
  const next = list.some(isFacility) ? list : [...list, ...FACILITY_SEED.map(s => ({
    id: uid(),
    ...s
  }))];
  if (next !== list) saveHcAssets(tid, next);
  markFacilitySeeded(tid);
  return next;
}

// Browser yang sudah menyimpan registry sebelum kelas cold-chain ada mendapat
// unit contoh SEKALI. Bila pengguna menghapusnya, tidak diisi ulang.
const COLD_FLAG = tid => `atlasone_hcassets_cold_seeded_${tid ?? 'anon'}`;
function markColdSeeded(tid) {
  try {
    localStorage.setItem(COLD_FLAG(tid), '1');
  } catch {}
}
function withColdSeed(tid, list) {
  try {
    if (localStorage.getItem(COLD_FLAG(tid))) return list;
  } catch {
    return list;
  }
  const next = list.some(isColdUnit) ? list : [...list, ...COLD_SEED.map(s => ({
    id: uid(),
    ...s
  }))];
  if (next !== list) saveHcAssets(tid, next);
  markColdSeeded(tid);
  return next;
}

/**
 * Bacaan suhu terakhir. Unit contoh membawa `reading`; unit yang ditambahkan
 * pengguna mendapat bacaan simulasi deterministik di tengah rentangnya, selama
 * sudah ditautkan ke connector (tanpa connector = tidak ada bacaan).
 */
function unitReading(unit) {
  if (unit.reading != null && unit.reading !== '') return Number(unit.reading);
  if (!unit.connectorCode) return null;
  const lo = Number(unit.tMin),
    hi = Number(unit.tMax);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  const h = [...String(unit.code)].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7);
  return +((lo + hi) / 2 + (h % 11 - 5) / 10).toFixed(1);
}

/**
 * Status unit cold-chain dari profil & connector sensornya:
 *   nodata    — connector tidak ada / dinonaktifkan / gagal, atau belum ada bacaan.
 *               Missing data TIDAK dianggap patuh (PRD R-05).
 *   excursion — bacaan di luar [tMin, tMax].
 *   warn      — dalam rentang tetapi ≤ 1°C dari batas.
 *   ok        — normal.
 */
function coldUnitStatus(unit, connectors = []) {
  const conn = connectors.find(c => c.code === unit.connectorCode);
  const t = unitReading(unit);
  if (!conn || conn.status === 'disabled' || conn.status === 'failed' || t == null) return 'nodata';
  const lo = Number(unit.tMin),
    hi = Number(unit.tMax);
  if (t < lo || t > hi) return 'excursion';
  if (t - lo <= 1 || hi - t <= 1) return 'warn';
  return 'ok';
}
function saveHcAssets(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addHcAsset(tid, m) {
  const next = [...loadHcAssets(tid), {
    id: uid(),
    ...m
  }];
  saveHcAssets(tid, next);
  return next;
}
function updateHcAsset(tid, id, p) {
  const next = loadHcAssets(tid).map(m => m.id === id ? {
    ...m,
    ...p
  } : m);
  saveHcAssets(tid, next);
  return next;
}
function removeHcAsset(tid, id) {
  const next = loadHcAssets(tid).filter(m => m.id !== id);
  saveHcAssets(tid, next);
  return next;
}
});
