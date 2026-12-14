esp.define("lib/countries.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.addCountry = addCountry;
exports.countryNames = countryNames;
exports.loadCountries = loadCountries;
exports.removeCountry = removeCountry;
exports.saveCountries = saveCountries;
exports.updateCountry = updateCountry;
// ============================================================================
// Country Master — daftar negara; dipakai untuk field "Negara" di Location Master
// & hierarki lokasi. localStorage per tenant.
// ============================================================================
const KEY = tid => `atlasone_countries_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'c' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'CTR-001',
  name: 'Indonesia',
  iso: 'ID',
  dial: '+62',
  active: true
}, {
  code: 'CTR-002',
  name: 'Malaysia',
  iso: 'MY',
  dial: '+60',
  active: true
}, {
  code: 'CTR-003',
  name: 'Singapura',
  iso: 'SG',
  dial: '+65',
  active: true
}, {
  code: 'CTR-004',
  name: 'Thailand',
  iso: 'TH',
  dial: '+66',
  active: false
}, {
  code: 'CTR-005',
  name: 'Vietnam',
  iso: 'VN',
  dial: '+84',
  active: false
}, {
  code: 'CTR-006',
  name: 'Filipina',
  iso: 'PH',
  dial: '+63',
  active: false
}];
function loadCountries(tid) {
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
  saveCountries(tid, seeded);
  return seeded;
}
function saveCountries(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addCountry(tid, c) {
  const list = loadCountries(tid);
  const code = c.code || `CTR-${String(list.length + 1).padStart(3, '0')}`;
  const next = [...list, {
    id: uid(),
    code,
    active: true,
    ...c
  }];
  saveCountries(tid, next);
  return next;
}
function updateCountry(tid, id, patch) {
  const next = loadCountries(tid).map(c => c.id === id ? {
    ...c,
    ...patch
  } : c);
  saveCountries(tid, next);
  return next;
}
function removeCountry(tid, id) {
  const next = loadCountries(tid).filter(c => c.id !== id);
  saveCountries(tid, next);
  return next;
}
// Nama negara aktif (untuk dropdown "Negara").
function countryNames(tid) {
  return loadCountries(tid).filter(c => c.active).map(c => c.name);
}
});
