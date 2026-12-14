esp.define("lib/bldAssets.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.addBldAsset = addBldAsset;
exports.loadBldAssets = loadBldAssets;
exports.removeBldAsset = removeBldAsset;
exports.saveBldAssets = saveBldAssets;
exports.updateBldAsset = updateBldAsset;
// ============================================================================
// Building Asset Registry — master aset gedung/fasilitas per tenant (localStorage).
// CRUD identitas/kategori/zona/vendor/akuisisi/status/protokol. Sejalan pola
// hcAssets.js. Kategori mengikuti canonical asset type domain 'bld' (deviceProfiles).
// ============================================================================
const KEY = tid => `atlasone_bldassets_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'd' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'BLD-AHU-03',
  name: 'AHU Lantai 3',
  cls: 'HVAC System',
  zone: 'Gedung A · Lt.3',
  vendor: 'Daikin',
  acq: '2021',
  status: 'OPERATIONAL',
  proto: 'Modbus TCP'
}, {
  code: 'BLD-CHL-01',
  name: 'Chiller Utama',
  cls: 'HVAC System',
  zone: 'Gedung A · Rooftop',
  vendor: 'Trane',
  acq: '2020',
  status: 'OPERATIONAL',
  proto: 'Modbus TCP'
}, {
  code: 'BLD-LIFT-02',
  name: 'Elevator Lift 2',
  cls: 'Elevator/Escalator',
  zone: 'Gedung A · Core',
  vendor: 'Schindler',
  acq: '2019',
  status: 'MAINTENANCE',
  proto: '—'
}, {
  code: 'BLD-FAP-01',
  name: 'Fire Alarm Panel',
  cls: 'Fire & Life Safety',
  zone: 'Gedung A · R. Panel',
  vendor: 'Notifier',
  acq: '2022',
  status: 'OPERATIONAL',
  proto: 'Modbus RTU'
}, {
  code: 'BLD-ACS-05',
  name: 'Access Controller Lobi',
  cls: 'Access Control',
  zone: 'Gedung A · Lobi',
  vendor: 'HID',
  acq: '2023',
  status: 'OPERATIONAL',
  proto: 'REST API'
}, {
  code: 'BLD-EM-12',
  name: 'Energy Meter LVMDP',
  cls: 'Energy/Utility Meter',
  zone: 'Gedung A · R. Panel',
  vendor: 'Schneider',
  acq: '2021',
  status: 'OPERATIONAL',
  proto: 'Modbus TCP'
}, {
  code: 'BLD-PMP-03',
  name: 'Pompa Transfer Air',
  cls: 'Water/Plumbing',
  zone: 'Gedung A · Basement',
  vendor: 'Grundfos',
  acq: '2020',
  status: 'FAULT',
  proto: '—'
}, {
  code: 'BLD-IAQ-07',
  name: 'Sensor Kualitas Udara',
  cls: 'IAQ Sensor',
  zone: 'Gedung A · Lt.5',
  vendor: 'Airthings',
  acq: '2023',
  status: 'OPERATIONAL',
  proto: 'MQTT'
}];
function loadBldAssets(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  const seeded = SEED.map(s => ({
    id: uid(),
    ...s
  }));
  saveBldAssets(tid, seeded);
  return seeded;
}
function saveBldAssets(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addBldAsset(tid, m) {
  const next = [...loadBldAssets(tid), {
    id: uid(),
    ...m
  }];
  saveBldAssets(tid, next);
  return next;
}
function updateBldAsset(tid, id, p) {
  const next = loadBldAssets(tid).map(m => m.id === id ? {
    ...m,
    ...p
  } : m);
  saveBldAssets(tid, next);
  return next;
}
function removeBldAsset(tid, id) {
  const next = loadBldAssets(tid).filter(m => m.id !== id);
  saveBldAssets(tid, next);
  return next;
}
});
