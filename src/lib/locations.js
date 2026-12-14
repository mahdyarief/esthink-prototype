esp.define("lib/locations.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.addLocation = addLocation;
exports.cityNames = cityNames;
exports.loadLocations = loadLocations;
exports.removeLocation = removeLocation;
exports.saveLocations = saveLocations;
exports.updateLocation = updateLocation;
// ============================================================================
// Location Master — daftar lokasi/kota yang dipakai di field "Kota" halaman Sites
// (dan bisa dipakai ulang di form lain). localStorage per tenant.
// ============================================================================
const KEY = tid => `atlasone_locations_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'l' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'LOC-001',
  name: 'Jakarta Pusat',
  province: 'DKI Jakarta',
  active: true
}, {
  code: 'LOC-002',
  name: 'Jakarta Selatan',
  province: 'DKI Jakarta',
  active: true
}, {
  code: 'LOC-003',
  name: 'Jakarta Barat',
  province: 'DKI Jakarta',
  active: true
}, {
  code: 'LOC-004',
  name: 'Jakarta Timur',
  province: 'DKI Jakarta',
  active: true
}, {
  code: 'LOC-005',
  name: 'Bandung',
  province: 'Jawa Barat',
  active: true
}, {
  code: 'LOC-006',
  name: 'Semarang',
  province: 'Jawa Tengah',
  active: true
}, {
  code: 'LOC-007',
  name: 'Surabaya',
  province: 'Jawa Timur',
  active: true
}, {
  code: 'LOC-008',
  name: 'Medan',
  province: 'Sumatera Utara',
  active: true
}, {
  code: 'LOC-009',
  name: 'Palembang',
  province: 'Sumatera Selatan',
  active: true
}, {
  code: 'LOC-010',
  name: 'Makassar',
  province: 'Sulawesi Selatan',
  active: true
}, {
  code: 'LOC-011',
  name: 'Balikpapan',
  province: 'Kalimantan Timur',
  active: true
}, {
  code: 'LOC-012',
  name: 'Denpasar',
  province: 'Bali',
  active: false
}];
function loadLocations(tid) {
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
  saveLocations(tid, seeded);
  return seeded;
}
function saveLocations(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addLocation(tid, loc) {
  const list = loadLocations(tid);
  const n = list.length + 1;
  const code = loc.code || `LOC-${String(n).padStart(3, '0')}`;
  const next = [...list, {
    id: uid(),
    code,
    active: true,
    ...loc
  }];
  saveLocations(tid, next);
  return next;
}
function updateLocation(tid, id, patch) {
  const next = loadLocations(tid).map(l => l.id === id ? {
    ...l,
    ...patch
  } : l);
  saveLocations(tid, next);
  return next;
}
function removeLocation(tid, id) {
  const next = loadLocations(tid).filter(l => l.id !== id);
  saveLocations(tid, next);
  return next;
}

// Nama kota aktif (untuk dropdown "Kota").
function cityNames(tid) {
  return loadLocations(tid).filter(l => l.active).map(l => l.name);
}
});
