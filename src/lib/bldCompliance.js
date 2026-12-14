esp.define("lib/bldCompliance.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.STATUS_META = exports.EXPIRING_DAYS = exports.COMPLIANCE_CATEGORIES = void 0;
exports.addCompliance = addCompliance;
exports.complianceSeverity = complianceSeverity;
exports.complianceStatus = complianceStatus;
exports.daysLeft = daysLeft;
exports.isLifeSafety = void 0;
exports.loadCompliance = loadCompliance;
exports.nextComplianceCode = nextComplianceCode;
exports.removeCompliance = removeCompliance;
exports.saveCompliance = saveCompliance;
exports.updateCompliance = updateCompliance;
// ============================================================================
// Building Compliance & Certification (FR-BLD-017) — sertifikat & inspeksi
// wajib per tenant (localStorage). Status dihitung dari tanggal, bukan diketik:
// Valid · Expiring Soon (≤ 30 hari) · Expired · Revoked — selaras pola SSL
// Certificate. Item life-safety yang Expired/Revoked selalu severity Kritis
// dan tidak bisa di-suppress (FR-BLD-007).
// ============================================================================
const KEY = tid => `atlasone_bldcompliance_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'k' + Math.random().toString(36).slice(2, 9);
const COMPLIANCE_CATEGORIES = exports.COMPLIANCE_CATEGORIES = [['Elevator/Escalator', true], ['APAR / Fire System', true], ['Sprinkle System / Zone', true], ['Genset', false], ['Boiler / Bejana Tekan', false], ['Instalasi Listrik (SLO)', false], ['Izin Lingkungan', false], ['Lainnya', false]];
const isLifeSafety = cat => !!COMPLIANCE_CATEGORIES.find(c => c[0] === cat)?.[1];
exports.isLifeSafety = isLifeSafety;
const EXPIRING_DAYS = exports.EXPIRING_DAYS = 30;
const SEED = [{
  code: 'CMP-001',
  item: 'Sertifikat Laik Operasi Lift 1',
  category: 'Elevator/Escalator',
  system: 'LIFT-01',
  issuer: 'Disnaker',
  number: 'SKLO/0412/2026',
  issued: '2026-02-01',
  expiry: '2027-02-01',
  revoked: false
}, {
  code: 'CMP-002',
  item: 'Sertifikat Laik Operasi Lift 3',
  category: 'Elevator/Escalator',
  system: 'LIFT-03',
  issuer: 'Disnaker',
  number: 'SKLO/0415/2025',
  issued: '2025-09-15',
  expiry: '2026-09-15',
  revoked: false
}, {
  code: 'CMP-003',
  item: 'Sertifikat Escalator Lobby',
  category: 'Elevator/Escalator',
  system: 'ESC-01',
  issuer: 'Disnaker',
  number: 'SKLO/0388/2025',
  issued: '2025-08-01',
  expiry: '2026-08-01',
  revoked: false
}, {
  code: 'CMP-004',
  item: 'Inspeksi APAR seluruh lantai',
  category: 'APAR / Fire System',
  system: 'FIRE-PNL',
  issuer: 'Damkar Prov.',
  number: 'INS/APAR/2026/07',
  issued: '2026-05-20',
  expiry: '2026-11-20',
  revoked: false
}, {
  code: 'CMP-005',
  item: 'Riksa Uji Genset 500 kVA',
  category: 'Genset',
  system: '',
  issuer: 'Disnaker',
  number: 'RU/GEN/2026/11',
  issued: '2026-05-10',
  expiry: '2027-05-10',
  revoked: false
}, {
  code: 'CMP-006',
  item: 'Izin Pembuangan Limbah Cair (IPAL)',
  category: 'Izin Lingkungan',
  system: '',
  issuer: 'Dinas LH',
  number: 'IPLC/221/2021',
  issued: '2021-11-10',
  expiry: '2026-11-10',
  revoked: false
}];
function loadCompliance(tid) {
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
  saveCompliance(tid, seeded);
  return seeded;
}
function saveCompliance(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addCompliance(tid, c) {
  const next = [...loadCompliance(tid), {
    id: uid(),
    ...c
  }];
  saveCompliance(tid, next);
  return next;
}
function updateCompliance(tid, id, p) {
  const next = loadCompliance(tid).map(c => c.id === id ? {
    ...c,
    ...p
  } : c);
  saveCompliance(tid, next);
  return next;
}
function removeCompliance(tid, id) {
  const next = loadCompliance(tid).filter(c => c.id !== id);
  saveCompliance(tid, next);
  return next;
}
function nextComplianceCode(tid) {
  const n = loadCompliance(tid).map(c => Number(String(c.code).replace(/\D/g, '')) || 0);
  return 'CMP-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
}
function daysLeft(iso, now = new Date()) {
  const d = new Date(iso + 'T00:00:00+07:00');
  return Number.isNaN(d.getTime()) ? null : Math.floor((d.getTime() - now.getTime()) / 86400000);
}
/** 'valid' | 'expiring' | 'expired' | 'revoked' | 'unknown' */
function complianceStatus(c, now = new Date()) {
  if (c.revoked) return 'revoked';
  const d = daysLeft(c.expiry, now);
  if (d == null) return 'unknown';
  return d < 0 ? 'expired' : d <= EXPIRING_DAYS ? 'expiring' : 'valid';
}
const STATUS_META = exports.STATUS_META = {
  valid: {
    l: 'Valid',
    c: 'badge-up'
  },
  expiring: {
    l: 'Expiring Soon',
    c: 'badge-warn'
  },
  expired: {
    l: 'Expired',
    c: 'badge-critical'
  },
  revoked: {
    l: 'Revoked',
    c: 'badge-critical'
  },
  unknown: {
    l: '—',
    c: 'badge-unknown'
  }
};
/** Severity alert: life-safety Expired/Revoked = Kritis (tidak bisa di-suppress). */
function complianceSeverity(c, now = new Date()) {
  const st = complianceStatus(c, now);
  if (st === 'expired' || st === 'revoked') return isLifeSafety(c.category) ? 'Kritis' : 'Tinggi';
  if (st === 'expiring') return isLifeSafety(c.category) ? 'Tinggi' : 'Sedang';
  return '—';
}
});
