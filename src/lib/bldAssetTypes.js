esp.define("lib/bldAssetTypes.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.isLifeSafetyCat = exports.isBuiltinType = exports.importTemplate = exports.catOfType = exports.UNCATEGORIZED = exports.TYPE_ALIAS = exports.LIFE_SAFETY_CATS = exports.IMPORT_HEADER = exports.BUILTIN_TYPES = exports.BLD_CATEGORIES = void 0;
exports.loadAssetTypes = loadAssetTypes;
exports.normType = exports.normCat = void 0;
exports.parseTypeImport = parseTypeImport;
exports.resetAssetTypes = resetAssetTypes;
exports.saveAssetTypes = saveAssetTypes;
exports.typeInfo = void 0;
var _deviceProfiles = require("./deviceProfiles");
// ============================================================================
// Building — daftar JENIS ASET per kategori.
//
// KATEGORI tidak didefinisikan di sini: sumbernya satu, yaitu asset type kanonik
// domain Building di Device Profile Type (lib/deviceProfiles ASSET_TYPES.bld).
// File ini hanya menambah JENIS alat di bawah tiap kategori (HVAC System → AHU,
// Chiller, FCU, …) beserta nilai awalnya. Daftar bawaan bisa ditambah lewat
// import berkas di Asset Registry.
//
// Nilai awal (umur desain, jam operasi rated) DISALIN ke aset saat aset disimpan,
// jadi mengubah daftar ini tidak mengubah aset yang sudah ada.
// ============================================================================

const KEY = tid => `atlasone_bld_asset_types_${tid ?? 'anon'}`;
const BLD_CATEGORIES = exports.BLD_CATEGORIES = _deviceProfiles.ASSET_TYPES.bld;
// Kategori life-safety: Alert severity tertinggi, WO wajib Testing + Approval.
const LIFE_SAFETY_CATS = exports.LIFE_SAFETY_CATS = ['Elevator/Escalator', 'Fire & Life Safety'];
const UNCATEGORIZED = exports.UNCATEGORIZED = 'Belum dikategorikan';
const B = (cat, name, life, hours = null) => ({
  cat,
  name,
  life,
  hours
});
const BUILTIN_TYPES = exports.BUILTIN_TYPES = [B('HVAC System', 'Air Handling Unit (AHU)', 15, 90_000), B('HVAC System', 'Chiller', 20, 100_000), B('HVAC System', 'Fan Coil Unit (FCU)', 12, 60_000), B('HVAC System', 'Cooling Tower', 15, 80_000), B('HVAC System', 'AC Split', 10, 50_000), B('HVAC System', 'Exhaust Fan', 12, 60_000), B('Lighting System', 'Lighting Group / Circuit', 10, 50_000), B('Lighting System', 'Lighting Distribution Panel', 20), B('Lighting System', 'Emergency Lighting Unit / System', 8), B('Elevator/Escalator', 'Passenger Elevator / Lift', 25, 60_000), B('Elevator/Escalator', 'Service / Goods Elevator', 25, 60_000), B('Elevator/Escalator', 'Escalator', 25, 60_000), B('Fire & Life Safety', 'Fire Alarm Control Panel (FACP)', 15, 130_000), B('Fire & Life Safety', 'Smoke Detector', 10), B('Fire & Life Safety', 'Sprinkle System / Zone', 20), B('Fire & Life Safety', 'Hydrant', 25), B('Fire & Life Safety', 'APAR', 5), B('Access Control', 'Access Controller / Panel', 10, 80_000), B('Access Control', 'Door Reader', 8), B('Access Control', 'Turnstile / Gate', 12), B('Access Control', 'Vehicle Gate / Parking Barrier', 10), B('Electrical Power', 'Electrical Distribution Panel', 25), B('Electrical Power', 'Genset', 20, 30_000), B('Electrical Power', 'UPS', 10, 80_000), B('Electrical Power', 'Trafo', 30), B('Energy/Utility Meter', 'Energy Meter / Power Meter', 15), B('Energy/Utility Meter', 'Meter Air', 15), B('Energy/Utility Meter', 'Meter Gas', 15), B('Water/Plumbing', 'Pompa Air', 12, 40_000), B('Water/Plumbing', 'Tangki Air', 25), B('Water/Plumbing', 'Water Leak Sensor / Sensor Kebocoran Air', 8), B('Water/Plumbing', 'STP / IPAL', 20), B('CCTV/Camera', 'CCTV', 7, 60_000), B('CCTV/Camera', 'NVR / VMS', 7), B('IAQ Sensor', 'Sensor IAQ', 8), B('Space/Zone', 'Sensor Okupansi / Presence', 8), B('Space/Zone', 'People Counter', 7), B('HVAC System', 'HVAC Pump', 15), B('HVAC System', 'VRF/VRV System / Outdoor Unit', 15), B('HVAC System', 'VAV Terminal Unit', 15), B('Lighting System', 'Lighting Fixture — LED Panel', 10), B('Elevator/Escalator', 'Moving Walkway', 25), B('Fire & Life Safety', 'Heat Detector', 10), B('Fire & Life Safety', 'Fire Pump', 20), B('Fire & Life Safety', 'Jockey Pump', 20), B('Fire & Life Safety', 'Manual Call Point (MCP)', 10), B('Access Control', 'Controlled Door / Access Point', 10), B('Electrical Power', 'Automatic Transfer Switch (ATS)', 20), B('IAQ Sensor', 'Temp & RH Sensor', 5), B('IAQ Sensor', 'CO Sensor', 5), B('IAQ Sensor', 'CO2 Sensor', 5)];
const builtin = () => BUILTIN_TYPES.map(t => ({
  ...t
}));
// Nama kategori lama (sebelum disamakan dengan Device Profile Type).
const OLD_CAT = {
  'HVAC': 'HVAC System',
  'Lighting': 'Lighting System',
  'Kelistrikan': 'Electrical Power',
  'Plumbing/Air': 'Water/Plumbing',
  'CCTV': 'CCTV/Camera',
  'Sensor': 'IAQ Sensor',
  'Lainnya': UNCATEGORIZED
};
const normCat = c => OLD_CAT[c] || c;
exports.normCat = normCat;
const TYPE_ALIAS = exports.TYPE_ALIAS = {
  'HVAC (AHU)': 'Air Handling Unit (AHU)',
  'FCU': 'Fan Coil Unit (FCU)',
  'AC Split / VRF': 'AC Split',
  'Lighting': 'Lighting Group / Circuit',
  'Panel Lighting': 'Lighting Distribution Panel',
  'Emergency Lighting': 'Emergency Lighting Unit / System',
  'Elevator': 'Passenger Elevator / Lift',
  'Elevator Barang': 'Service / Goods Elevator',
  'Fire Alarm': 'Fire Alarm Control Panel (FACP)',
  'Smoke / Heat Detector': 'Smoke Detector',
  'Sprinkler & Fire Pump': 'Sprinkle System / Zone',
  'Access Control': 'Access Controller / Panel',
  'Barrier Parkir': 'Vehicle Gate / Parking Barrier',
  'Panel Listrik': 'Electrical Distribution Panel',
  'Energy Meter': 'Energy Meter / Power Meter',
  'Sensor Bocor': 'Water Leak Sensor / Sensor Kebocoran Air',
  'Sensor Okupansi': 'Sensor Okupansi / Presence'
};
// Nama lama dari data yang sudah tersimpan dipetakan ke nama rekomendasi.
const normType = t => TYPE_ALIAS[t] || t;
exports.normType = normType;
function loadAssetTypes(tid) {
  try {
    const a = JSON.parse(localStorage.getItem(KEY(tid)));
    // Daftar tersimpan dipakai hanya bila semua kategorinya masih dikenal.
    // Jenis master yang baru ditambahkan ikut masuk ke daftar tersimpan.
    if (Array.isArray(a) && a.length && a.every(t => BLD_CATEGORIES.includes(t.cat))) return [...a, ...BUILTIN_TYPES.filter(b => !a.some(t => t.name === b.name)).map(b => ({
      ...b
    }))];
  } catch {}
  return builtin();
}
function saveAssetTypes(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
  return list;
}
function resetAssetTypes(tid) {
  try {
    localStorage.removeItem(KEY(tid));
  } catch {}
  return builtin();
}
const typeInfo = (list, name) => list.find(t => t.name === name) || null;
/** Kategori sebuah jenis; jenis yang tidak dikenal = "Belum dikategorikan". */
exports.typeInfo = typeInfo;
const catOfType = (name, list = BUILTIN_TYPES) => typeInfo(list, name)?.cat || typeInfo(BUILTIN_TYPES, name)?.cat || UNCATEGORIZED;
exports.catOfType = catOfType;
const isLifeSafetyCat = cat => LIFE_SAFETY_CATS.includes(cat);
exports.isLifeSafetyCat = isLifeSafetyCat;
const isBuiltinType = name => BUILTIN_TYPES.some(t => t.name === name);

// ── Import jenis aset dari berkas CSV ────────────────────────────────────────
exports.isBuiltinType = isBuiltinType;
const IMPORT_HEADER = exports.IMPORT_HEADER = ['kategori', 'jenis_aset', 'umur_desain_tahun', 'jam_operasi_rated'];
const importTemplate = () => [IMPORT_HEADER.join(','), 'HVAC System,Heat Pump,15,80000', 'Fire & Life Safety,Fire Damper,20,', 'Electrical Power,Kapasitor Bank,15,'].join('\n');
/** Baris berkas → hasil per baris: { cat, name, life, hours, ok, msg }. Baris gagal tidak membatalkan baris lain. */
exports.importTemplate = importTemplate;
function parseTypeImport(text, existing) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const body = lines[0].toLowerCase().replace(/\s/g, '').startsWith('kategori') ? lines.slice(1) : lines;
  const seen = new Set(existing.map(t => t.name.toLowerCase()));
  return body.map((line, i) => {
    const [cat = '', name = '', life = '', hours = ''] = line.split(/[,;\t]/).map(x => x.trim());
    const row = {
      line: i + 1,
      cat,
      name,
      life: Number(life) || 15,
      hours: hours === '' ? null : Number(hours) || null
    };
    const canon = BLD_CATEGORIES.find(c => c.toLowerCase() === cat.toLowerCase());
    if (!canon) return {
      ...row,
      ok: false,
      msg: `Kategori "${cat || '(kosong)'}" tidak ada di Device Profile Type`
    };
    if (!name) return {
      ...row,
      cat: canon,
      ok: false,
      msg: 'Nama jenis aset kosong'
    };
    if (seen.has(name.toLowerCase())) return {
      ...row,
      cat: canon,
      ok: false,
      msg: 'Jenis aset sudah ada'
    };
    if (life !== '' && !(Number(life) > 0)) return {
      ...row,
      cat: canon,
      ok: false,
      msg: 'Umur desain harus angka lebih dari 0'
    };
    seen.add(name.toLowerCase());
    return {
      ...row,
      cat: canon,
      ok: true,
      msg: 'Siap diimpor'
    };
  });
}
});
