esp.define("lib/licenseMaster.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.daysToExpiry = exports.companyByName = exports.companyById = exports.LIC_STATE = void 0;
exports.effectiveMenus = effectiveMenus;
exports.entitledMenus = entitledMenus;
exports.licenseOf = exports.licenseExpiringSoon = void 0;
exports.licenseState = licenseState;
exports.loadGroupPerms = loadGroupPerms;
exports.outletUsed = exports.outletQuotaFull = exports.outletQuota = void 0;
exports.saveGroupPerms = saveGroupPerms;
exports.tenantSummary = tenantSummary;
var _licensing = require("./licensing");
var _licenses = require("./licenses");
var _esthinkData = require("./esthinkData");
// ============================================================================
// Entitlement — jembatan antara PAKET (apa yang dijual), LISENSI (apa yang
// diaktifkan & sampai kapan), dan RBAC (siapa boleh membuka apa).
//
// Urutan yang tidak boleh dibalik:  scope tenant → lisensi → RBAC → RLS.
//   • Paket   (licensing.js) → menu apa yang DIJUAL ke tenant ini (satu paket).
//   • Lisensi (licenses.js)  → boleh dipakai atau tidak: aktivasi, periode,
//                              grace, dan kapasitas outlet.
//   • RBAC    (permissions/groups) → dari sisa itu, apa yang boleh dibuka user.
//
// Menu efektif = menu paket, dan KOSONG bila lisensi tidak berlaku (belum
// diaktifkan / lewat grace / tenant ditangguhkan).
// ============================================================================

const PERM_KEY = 'atlasone_group_perms';
const companyByName = name => (0, _licensing.loadCompanies)().find(c => c.name === name) || null;
exports.companyByName = companyByName;
const companyById = id => (0, _licensing.loadCompanies)().find(c => c.id === id) || null;

// Nama lama dipertahankan supaya layar-layar tidak perlu tahu asal datanya.
exports.companyById = companyById;
const LIC_STATE = exports.LIC_STATE = _licenses.VALIDITY;
/** Lisensi yang menentukan akses tenant hari ini. */
const licenseOf = co => co ? (0, _licenses.activeLicenseOf)(co.id) : null;
/** active | grace | locked untuk satu tenant. */
exports.licenseOf = licenseOf;
function licenseState(co) {
  if (!co) return 'locked';
  if (co.status && co.status !== 'Aktif') return 'locked'; // penangguhan administratif
  return (0, _licenses.validityOf)((0, _licenses.activeLicenseOf)(co.id));
}
const daysToExpiry = co => (0, _licenses.daysToExpiry)(licenseOf(co));
exports.daysToExpiry = daysToExpiry;
const licenseExpiringSoon = co => (0, _licenses.expiringSoon)(licenseOf(co));

// ── Kuota outlet (satu-satunya kuota di platform) ───────────────────────────
/** Outlet yang memakai slot — dihitung dari entitas aktif, bukan counter. */
exports.licenseExpiringSoon = licenseExpiringSoon;
const outletUsed = () => (0, _esthinkData.activeOutlets)().length;
/** { free, addon, total, licensed, locked } — `licensed` ikut isi paket tenant. */
exports.outletUsed = outletUsed;
const outletQuota = co => (0, _licenses.outletQuotaOf)(co?.id, (0, _licensing.companyMenus)(co).has('retail'));
exports.outletQuota = outletQuota;
const outletQuotaFull = co => outletUsed() >= outletQuota(co).total;

// ── Entitlement ─────────────────────────────────────────────────────────────
/**
 * Menu yang benar-benar aktif untuk satu tenant = isi paketnya, selama
 * lisensinya berlaku. Tidak ada daftar modul kedua yang perlu dicocokkan.
 * Estrada (tanpa company) tidak difilter — lihat catatan di App.jsx.
 */
exports.outletQuotaFull = outletQuotaFull;
function entitledMenus(company) {
  if (!company) return new Set(_licensing.ALL_MENU_IDS);
  if (licenseState(company) === 'locked') return new Set();
  return (0, _licensing.companyMenus)(company);
}

// ── Permission per Group / Departemen (diatur Company Admin) ────────────────
// Bentuk: { [namaGrup]: string[] menuIds }. Grup tanpa entri mewarisi seluruh
// entitlement tenant, supaya menambah grup baru tidak langsung memutus akses.
function loadGroupPerms(companyId) {
  try {
    const r = localStorage.getItem(`${PERM_KEY}_${companyId}`);
    if (r) return JSON.parse(r) || {};
  } catch {}
  return {};
}
function saveGroupPerms(companyId, map) {
  try {
    localStorage.setItem(`${PERM_KEY}_${companyId}`, JSON.stringify(map));
  } catch {}
}

/** Menu efektif seorang user = entitlement tenant ∩ permission grupnya. */
function effectiveMenus(company, groupName) {
  const ent = entitledMenus(company);
  if (!company || !groupName) return ent;
  const perms = loadGroupPerms(company.id)[groupName];
  if (!perms) return ent;
  return new Set(perms.filter(id => ent.has(id)));
}

/** Ringkas untuk layar Estrada: status + isi langganan satu tenant. */
function tenantSummary(co) {
  const state = licenseState(co);
  return {
    state,
    meta: LIC_STATE[state],
    days: daysToExpiry(co),
    license: licenseOf(co),
    package: (0, _licensing.companySub)(co),
    menus: [...(0, _licensing.companyMenus)(co)],
    quota: outletQuota(co)
  };
}
});
