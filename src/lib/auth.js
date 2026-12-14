// ============================================================================
// Auth (prototype). No real backend — a small hardcoded account list decides
// the role. Session persists in localStorage. Super Admin = Estrada (pemilik
// produk); Company User = pengguna tenant.
// ============================================================================
// `group`  (company_user only) membatasi data yang terlihat ke grup itu + turunannya.
// `tenant` (company_user only) MENGUNCI user ke satu company. Aplikasi produk tidak
//          punya cara mengubahnya — inilah satu-satunya sumber tenant aktif.
//          Super Admin sengaja tenant:null — Estrada tidak memiliki tenant, dan hanya
//          bisa melihat data pelanggan lewat Sesi Dukungan (lib/shell.js).
export const ACCOUNTS = [
  { email:'admin@estrada.test',      password:'demo-admin', role:'super_admin',  name:'Estrada Admin', group:null, tenant:null },
  { email:'user@lintastol.test',  password:'demo-user',  role:'company_user', name:'Rudi Hartono',  group:'Core Network', tenant:'PT Lintas Tol Tbk' },
  { email:'ops@andalan.test',      password:'demo-user',  role:'company_user', name:'Dewi Anggraini', group:null, tenant:'PT Andalan Solusi' },
  { email:'store@kri.test',      password:'demo-user',  role:'company_user', name:'Bayu Saputra',   group:null, tenant:'KRI Indonesia' },
  { email:'manager@kri.test',    password:'demo-user',  role:'company_user', name:'Sari Puspita',   group:null, tenant:'KRI Indonesia', esthinkRole:'outlet_mgr', outlets:['OUT-04'] },
  { email:'exec@kri.test',       password:'demo-user',  role:'company_user', name:'Lina Kartika',   group:null, tenant:'KRI Indonesia', esthinkRole:'executive' },
  { email:'ops@arunika.test',      password:'demo-user',  role:'company_user', name:'Hendra Wijaya',  group:null, tenant:'PT Arunika Multi Industri' },
]

export const ROLE_META = {
  super_admin:  { label:'Super Admin',  initials:'SA' },
  company_user: { label:'Company User', initials:'CU' },
}

const KEY = 'atlasone_auth'

export function authenticate(email, password) {
  const e = String(email || '').trim().toLowerCase()
  const a = ACCOUNTS.find(x => x.email.toLowerCase() === e && x.password === password)
  return a ? { email: a.email, role: a.role, name: a.name, group: a.group ?? null, tenant: a.tenant ?? null, esthinkRole: a.esthinkRole ?? null, outlets: a.outlets ?? null } : null
}
export function loadAuth() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } }
export function saveAuth(session) { try { localStorage.setItem(KEY, JSON.stringify(session)) } catch {} }
export function clearAuth() { try { localStorage.removeItem(KEY) } catch {} }
