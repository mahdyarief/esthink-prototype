esp.define("lib/documents.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.DOC_TYPES = void 0;
exports.addDoc = addDoc;
exports.daysToExpiry = daysToExpiry;
exports.docsFor = docsFor;
exports.loadAll = loadAll;
exports.removeDoc = removeDoc;
// ============================================================================
// Compliance / document repository (prototype) — localStorage per tenant.
// Menyimpan dokumen per entitas (aset / kendaraan / driver): garansi, STNK, KIR,
// sertifikat, kalibrasi, bukti sanitasi, pelatihan, dsb.  &
// Compliance. Tanpa perubahan schema DB.
// kind = namespace ('asset' | 'vehicle' | 'driver'). Map { [entityId]: doc[] }.
// ============================================================================
const KEY = (tid, kind) => `atlasone_docs_${kind}_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'd' + Math.random().toString(36).slice(2, 9);

// Seed contoh (mode mock) supaya bagian Compliance tidak kosong saat demo.
function seed(kind) {
  if (kind === 'vehicle') return {
    'VH-005': [{
      id: uid(),
      type: 'STNK',
      name: 'stnk-b1122jmt.pdf',
      expiry: '2026-09-15',
      uploaded: '2026-01-10'
    }, {
      id: uid(),
      type: 'KIR',
      name: 'kir-b1122jmt.pdf',
      expiry: '2026-07-05',
      uploaded: '2026-01-10'
    }, {
      id: uid(),
      type: 'Asuransi',
      name: 'asuransi-b1122.pdf',
      expiry: '2027-01-01',
      uploaded: '2026-01-10'
    }],
    'VH-001': [{
      id: uid(),
      type: 'STNK',
      name: 'stnk-b9012jmt.pdf',
      expiry: '2027-03-10',
      uploaded: '2026-03-11'
    }, {
      id: uid(),
      type: 'Sertifikat Cold-Chain',
      name: 'coldchain-b9012.pdf',
      expiry: '2026-08-20',
      uploaded: '2026-02-01'
    }]
  };
  if (kind === 'asset') return {
    'AST-001': [{
      id: uid(),
      type: 'Garansi',
      name: 'garansi-jkt-core-01.pdf',
      expiry: '2027-03-10',
      uploaded: '2022-03-10'
    }, {
      id: uid(),
      type: 'Kontrak',
      name: 'kontrak-maintenance.pdf',
      expiry: '2026-12-31',
      uploaded: '2025-01-05'
    }],
    'AST-011': [{
      id: uid(),
      type: 'Sertifikat Kalibrasi',
      name: 'kalibrasi-srv-app-01.pdf',
      expiry: '2026-07-30',
      uploaded: '2025-07-30'
    }]
  };
  return {};
}
function loadAll(tid, kind) {
  try {
    const raw = localStorage.getItem(KEY(tid, kind));
    if (raw) return JSON.parse(raw) || {};
    const s = seed(kind);
    localStorage.setItem(KEY(tid, kind), JSON.stringify(s));
    return s;
  } catch {
    return {};
  }
}
function saveAll(tid, kind, map) {
  try {
    localStorage.setItem(KEY(tid, kind), JSON.stringify(map));
  } catch {}
}
function docsFor(tid, kind, entityId) {
  return loadAll(tid, kind)[entityId] || [];
}
function addDoc(tid, kind, entityId, doc) {
  const map = loadAll(tid, kind);
  const list = map[entityId] || [];
  map[entityId] = [{
    id: uid(),
    uploaded: new Date().toISOString().slice(0, 10),
    ...doc
  }, ...list];
  saveAll(tid, kind, map);
  return map[entityId];
}
function removeDoc(tid, kind, entityId, docId) {
  const map = loadAll(tid, kind);
  map[entityId] = (map[entityId] || []).filter(d => d.id !== docId);
  saveAll(tid, kind, map);
  return map[entityId];
}

// Preset jenis dokumen per domain.
const DOC_TYPES = exports.DOC_TYPES = {
  asset: ['Garansi', 'Kontrak', 'Sertifikat', 'Lisensi', 'Sertifikat Kalibrasi', 'Lainnya'],
  vehicle: ['STNK', 'KIR', 'SIM Driver', 'Asuransi', 'Sertifikat Cold-Chain', 'Bukti Sanitasi', 'Pelatihan Driver', 'Lainnya'],
  driver: ['SIM', 'Sertifikat Pelatihan', 'Medical Check-up', 'Kontrak', 'Lainnya']
};

// Selisih hari s/d kedaluwarsa (pakai tanggal nyata).
function daysToExpiry(iso) {
  if (!iso) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + 'T00:00:00') - now) / 86400000);
}
});
