esp.define("lib/bldSystems.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.addBldSystem = addBldSystem;
exports.assetName = void 0;
exports.loadBldSystems = loadBldSystems;
exports.removeBldSystem = removeBldSystem;
exports.saveBldSystems = saveBldSystems;
exports.updateBldSystem = updateBldSystem;
var _bldAssetTypes = require("./bldAssetTypes");
var _bldAssets = require("./bldAssets");
// ============================================================================
// Building — SATU daftar aset gedung per tenant (localStorage).
//
// Sebelumnya ada dua daftar terpisah: "System Registry" di BMS Monitoring (file
// ini) dan "Asset Registry" (lib/bldAssets.js) dengan tipe yang berbeda. Sekarang
// hanya ada satu: daftar ini, yang dikelola dari Building → Asset Registry.
// BMS Monitoring, Maintenance, Compliance, Health Score, dan Wallboard membaca
// daftar yang sama. Aset lama dari bldAssets dipindahkan ke sini sekali.
//
// Nama fungsi tetap "BldSystems" supaya pemakai lama tidak berubah.
// ============================================================================

const KEY = tid => `atlasone_bldsystems_${tid ?? 'anon'}`;
const MERGED = tid => `atlasone_bld_assets_merged_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 's' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'AHU-DC-01',
  name: 'AHU Data Center',
  type: 'Air Handling Unit (AHU)',
  loc: 'Data Center',
  crit: 'Tinggi',
  conn: 'BACnet/IP',
  st: 'crit'
}, {
  code: 'CHLR-01',
  name: 'Chiller 1',
  type: 'Chiller',
  loc: 'Basement',
  crit: 'Tinggi',
  conn: 'BACnet/IP',
  st: 'ok'
}, {
  code: 'LIFT-03',
  name: 'Lift 3',
  type: 'Passenger Elevator / Lift',
  loc: 'Core',
  crit: 'Sedang',
  conn: 'Modbus TCP',
  st: 'warn'
}, {
  code: 'FIRE-PNL',
  name: 'Panel Alarm Kebakaran',
  type: 'Fire Alarm Control Panel (FACP)',
  loc: 'Semua lantai',
  crit: 'Tinggi',
  conn: 'Modbus TCP',
  st: 'ok'
}, {
  code: 'CAM-B2',
  name: 'Kamera Parkir B2',
  type: 'CCTV',
  loc: 'Basement 2',
  crit: 'Rendah',
  conn: 'ONVIF/RTSP',
  st: 'warn'
}];

// Kategori lama Asset Registry → jenis di master Kategori & Jenis Aset.
const CLS_TO_TYPE = {
  'HVAC System': 'Air Handling Unit (AHU)',
  'Lighting System': 'Lighting Group / Circuit',
  'Elevator/Escalator': 'Passenger Elevator / Lift',
  'Fire & Life Safety': 'Fire Alarm Control Panel (FACP)',
  'Access Control': 'Access Controller / Panel',
  'Energy/Utility Meter': 'Energy Meter / Power Meter',
  'Water/Plumbing': 'Pompa Air',
  'IAQ Sensor': 'Sensor IAQ',
  'Space/Zone': 'Sensor Okupansi / Presence'
};
const STATUS_TO_ST = {
  OPERATIONAL: 'ok',
  STANDBY: 'ok',
  MAINTENANCE: 'warn',
  FAULT: 'crit',
  OFFLINE: 'warn'
};
function fromOldAsset(a) {
  return {
    id: uid(),
    code: a.code,
    name: a.name || a.code,
    type: /chiller/i.test(a.name || '') ? 'Chiller' : CLS_TO_TYPE[a.cls] || 'Lainnya',
    loc: a.zone || '',
    locId: a.loc_node && a.loc_node.length > 20 ? a.loc_node : '',
    crit: 'Sedang',
    conn: a.proto || '—',
    st: STATUS_TO_ST[a.status] || 'ok',
    profileId: a.profileId || '',
    vendor: a.vendor || '',
    installed: a.acq ? `${a.acq}-01-01` : ''
  };
}
function loadBldSystems(tid) {
  let list = null;
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) list = a;
    }
  } catch {}
  if (!list) list = SEED.map(s => ({
    id: uid(),
    ...s
  }));
  list = list.map(s => s.type && (0, _bldAssetTypes.normType)(s.type) !== s.type ? {
    ...s,
    type: (0, _bldAssetTypes.normType)(s.type)
  } : s);
  let merged = true;
  try {
    merged = !!localStorage.getItem(MERGED(tid));
  } catch {}
  if (!merged) {
    const have = new Set(list.map(s => s.code));
    list = [...list, ...(0, _bldAssets.loadBldAssets)(tid).filter(a => a.code && !have.has(a.code)).map(fromOldAsset)];
    try {
      localStorage.setItem(MERGED(tid), '1');
    } catch {}
    saveBldSystems(tid, list);
  }
  return list;
}
function saveBldSystems(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addBldSystem(tid, m) {
  const next = [...loadBldSystems(tid), {
    id: uid(),
    ...m
  }];
  saveBldSystems(tid, next);
  return next;
}
function updateBldSystem(tid, id, p) {
  const next = loadBldSystems(tid).map(m => m.id === id ? {
    ...m,
    ...p
  } : m);
  saveBldSystems(tid, next);
  return next;
}
function removeBldSystem(tid, id) {
  const next = loadBldSystems(tid).filter(m => m.id !== id);
  saveBldSystems(tid, next);
  return next;
}
const assetName = s => s.name || `${s.type}${s.loc ? ' ' + s.loc : ''}`;
exports.assetName = assetName;
});
