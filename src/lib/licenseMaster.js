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
import { loadCompanies, ALL_MENU_IDS, companyMenus, companySub } from './licensing'
import {
  activeLicenseOf, validityOf, daysToExpiry as licDaysToExpiry, VALIDITY,
  outletQuotaOf, expiringSoon,
} from './licenses'
import { activeOutlets } from './esthinkData'

const PERM_KEY = 'atlasone_group_perms'

export const companyByName = name => loadCompanies().find(c => c.name === name) || null
export const companyById   = id   => loadCompanies().find(c => c.id === id) || null

// Nama lama dipertahankan supaya layar-layar tidak perlu tahu asal datanya.
export const LIC_STATE = VALIDITY
/** Lisensi yang menentukan akses tenant hari ini. */
export const licenseOf = co => (co ? activeLicenseOf(co.id) : null)
/** active | grace | locked untuk satu tenant. */
export function licenseState(co) {
  if (!co) return 'locked'
  if (co.status && co.status !== 'Aktif') return 'locked'    // penangguhan administratif
  return validityOf(activeLicenseOf(co.id))
}
export const daysToExpiry = co => licDaysToExpiry(licenseOf(co))
export const licenseExpiringSoon = co => expiringSoon(licenseOf(co))

// ── Kuota outlet (satu-satunya kuota di platform) ───────────────────────────
/** Outlet yang memakai slot — dihitung dari entitas aktif, bukan counter. */
export const outletUsed = () => activeOutlets().length
/** { free, addon, total, licensed, locked } — `licensed` ikut isi paket tenant. */
export const outletQuota = co => outletQuotaOf(co?.id, companyMenus(co).has('retail'))
export const outletQuotaFull = co => outletUsed() >= outletQuota(co).total

// ── Entitlement ─────────────────────────────────────────────────────────────
/**
 * Menu yang benar-benar aktif untuk satu tenant = isi paketnya, selama
 * lisensinya berlaku. Tidak ada daftar modul kedua yang perlu dicocokkan.
 * Estrada (tanpa company) tidak difilter — lihat catatan di App.jsx.
 */
export function entitledMenus(company) {
  if (!company) return new Set(ALL_MENU_IDS)
  if (licenseState(company) === 'locked') return new Set()
  return companyMenus(company)
}

// ── Permission per Group / Departemen (diatur Company Admin) ────────────────
// Bentuk: { [namaGrup]: string[] menuIds }. Grup tanpa entri mewarisi seluruh
// entitlement tenant, supaya menambah grup baru tidak langsung memutus akses.
export function loadGroupPerms(companyId) {
  try { const r = localStorage.getItem(`${PERM_KEY}_${companyId}`); if (r) return JSON.parse(r) || {} } catch {}
  return {}
}
export function saveGroupPerms(companyId, map) {
  try { localStorage.setItem(`${PERM_KEY}_${companyId}`, JSON.stringify(map)) } catch {}
}

/** Menu efektif seorang user = entitlement tenant ∩ permission grupnya. */
export function effectiveMenus(company, groupName) {
  const ent = entitledMenus(company)
  if (!company || !groupName) return ent
  const perms = loadGroupPerms(company.id)[groupName]
  if (!perms) return ent
  return new Set(perms.filter(id => ent.has(id)))
}

/** Ringkas untuk layar Estrada: status + isi langganan satu tenant. */
export function tenantSummary(co) {
  const state = licenseState(co)
  return {
    state, meta: LIC_STATE[state], days: daysToExpiry(co), license: licenseOf(co),
    package: companySub(co), menus: [...companyMenus(co)], quota: outletQuota(co),
  }
}
