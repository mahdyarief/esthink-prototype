esp.define("lib/auth.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.ROLE_META = exports.ACCOUNTS = void 0;
exports.authenticate = authenticate;
exports.clearAuth = clearAuth;
exports.loadAuth = loadAuth;
exports.saveAuth = saveAuth;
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
const ACCOUNTS = exports.ACCOUNTS = [{
  email: 'admin@estrada.test',
  password: 'demo-admin',
  role: 'super_admin',
  name: 'Estrada Admin',
  group: null,
  tenant: null
}, {
  email: 'user@lintastol.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Rudi Hartono',
  group: 'Core Network',
  tenant: 'PT Lintas Tol Tbk'
}, {
  email: 'ops@andalan.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Dewi Anggraini',
  group: null,
  tenant: 'PT Andalan Solusi'
}, {
  email: 'store@kri.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Bayu Saputra',
  group: null,
  tenant: 'KRI Indonesia'
}, {
  email: 'admin2@kri.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Rina Kusuma',
  group: null,
  tenant: 'KRI Indonesia'
}, {
  email: 'analyst@kri.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Anisa Rahma',
  group: null,
  tenant: 'KRI Indonesia',
  esthinkRole: 'analyst'
}, {
  email: 'manager@kri.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Sari Puspita',
  group: null,
  tenant: 'KRI Indonesia',
  esthinkRole: 'outlet_mgr',
  outlets: ['OUT-04']
}, {
  email: 'exec@kri.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Lina Kartika',
  group: null,
  tenant: 'KRI Indonesia',
  esthinkRole: 'executive'
}, {
  email: 'ops@arunika.test',
  password: 'demo-user',
  role: 'company_user',
  name: 'Hendra Wijaya',
  group: null,
  tenant: 'PT Arunika Multi Industri'
}];
const ROLE_META = exports.ROLE_META = {
  super_admin: {
    label: 'Super Admin',
    initials: 'SA'
  },
  company_user: {
    label: 'Company User',
    initials: 'CU'
  }
};
const KEY = 'atlasone_auth';
function authenticate(email, password) {
  const e = String(email || '').trim().toLowerCase();
  const a = ACCOUNTS.find(x => x.email.toLowerCase() === e && x.password === password);
  return a ? {
    email: a.email,
    role: a.role,
    name: a.name,
    group: a.group ?? null,
    tenant: a.tenant ?? null,
    esthinkRole: a.esthinkRole ?? null,
    outlets: a.outlets ?? null
  } : null;
}
function loadAuth() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
function saveAuth(session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
  } catch {}
}
function clearAuth() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
});
