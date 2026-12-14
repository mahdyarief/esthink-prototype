esp.define("lib/adminPermissions.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.adminActionLabel = exports.BUILTIN_ADMIN_ROLES = exports.ADMIN_ROLE_PRESETS = exports.ADMIN_RESOURCE_GROUPS = exports.ADMIN_RESOURCES = exports.ADMIN_ACTIONS = void 0;
exports.adminPermSummary = adminPermSummary;
exports.canOpenSupport = void 0;
exports.getAdminPerms = getAdminPerms;
exports.isBuiltinRole = void 0;
exports.loadAdminRoles = loadAdminRoles;
exports.removeAdminRole = removeAdminRole;
exports.roleIdFrom = void 0;
exports.saveAdminRole = saveAdminRole;
// ============================================================================
// Peran & permission INTERNAL Estrada (Admin Console).
//
// Berbeda dari lib/permissions.js yang mengatur peran pelanggan di dalam satu
// tenant. Yang diatur di sini adalah orang Estrada sendiri: layar Admin Console
// mana yang boleh dibuka, dan siapa yang boleh membuka sesi dukungan ke data
// pelanggan. Karena itu daftar resource-nya = daftar menu Admin Console.
//
// Disimpan di localStorage (prototipe), satu map untuk seluruh platform — bukan
// per tenant, karena orang Estrada memang tidak dimiliki tenant manapun.
// ============================================================================
const KEY = 'atlasone_estrada_roleperms';
const ADMIN_ACTIONS = exports.ADMIN_ACTIONS = [{
  key: 'view',
  label: 'Lihat'
}, {
  key: 'edit',
  label: 'Ubah'
}, {
  key: 'open',
  label: 'Buka sesi'
}, {
  key: 'export',
  label: 'Ekspor'
}];
const adminActionLabel = k => ADMIN_ACTIONS.find(a => a.key === k)?.label ?? k;
exports.adminActionLabel = adminActionLabel;
const V = ['view'];
const VE = ['view', 'edit'];

// Satu resource = satu menu Admin Console. `id` sengaja sama dengan id nav di
// AdminApp.jsx supaya penyaringan menu nanti tinggal mencocokkan kunci.
const ADMIN_RESOURCES = exports.ADMIN_RESOURCES = [{
  key: 'overview',
  label: 'Ringkasan Platform',
  group: 'Ringkasan',
  actions: V
}, {
  key: 'company',
  label: 'Company Master',
  group: 'Pelanggan',
  actions: VE
}, {
  key: 'subs',
  label: 'Subscription / Paket',
  group: 'Pelanggan',
  actions: VE
}, {
  key: 'licenses',
  label: 'Lisensi & Aktivasi',
  group: 'Pelanggan',
  actions: VE
}, {
  key: 'co-users',
  label: 'Users & Roles Company',
  group: 'Pelanggan',
  actions: VE
}, {
  key: 'ai-limit',
  label: 'Kuota & Pemakaian AI',
  group: 'AI',
  actions: VE
}, {
  key: 'ai-pkg',
  label: 'Package AI Analytics',
  group: 'AI',
  actions: VE
}, {
  key: 'health',
  label: 'Kesehatan Tenant',
  group: 'Operasional Platform',
  actions: V
},
// 'open' adalah izin yang paling berat di layar ini: membuka sesi dukungan
// berarti bisa melihat data operasional pelanggan. Sengaja dipisah dari 'view'
// supaya seseorang bisa memantau daftar sesi tanpa boleh memulai sesi.
{
  key: 'support-sessions',
  label: 'Sesi Dukungan',
  group: 'Operasional Platform',
  actions: ['view', 'open']
}, {
  key: 'audit',
  label: 'Audit Platform',
  group: 'Operasional Platform',
  actions: ['view', 'export']
}, {
  key: 'staff',
  label: 'Pengguna Estrada',
  group: 'Internal',
  actions: VE
}];
const ADMIN_RESOURCE_GROUPS = exports.ADMIN_RESOURCE_GROUPS = [...new Set(ADMIN_RESOURCES.map(r => r.group))];

// Empat peran bawaan. Tidak bisa dihapus: menghapusnya akan menyisakan akun
// yang menunjuk ke peran yang tidak ada lagi.
const BUILTIN_ADMIN_ROLES = exports.BUILTIN_ADMIN_ROLES = [{
  id: 'super_admin',
  label: 'Super Admin',
  hint: 'Seluruh Admin Console + membuka sesi dukungan'
}, {
  id: 'support',
  label: 'Support',
  hint: 'Membuka sesi dukungan, tidak mengubah lisensi'
}, {
  id: 'sales',
  label: 'Sales Engineer',
  hint: 'Melihat company & paket, tanpa sesi dukungan'
}, {
  id: 'readonly',
  label: 'Read-only',
  hint: 'Hanya melihat ringkasan platform'
}];
const isBuiltinRole = id => BUILTIN_ADMIN_ROLES.some(r => r.id === id);
exports.isBuiltinRole = isBuiltinRole;
const rowFor = (res, keys) => Object.fromEntries(res.actions.filter(a => keys.includes(a)).map(a => [a, true]));
const buildPerms = spec => Object.fromEntries(ADMIN_RESOURCES.map(r => [r.key, rowFor(r, spec[r.key] || [])]));

// Preset mengikuti kalimat yang sudah dipakai di layar: Super Admin dan Support
// boleh membuka sesi dukungan, Sales Engineer dan Read-only tidak.
const ADMIN_ROLE_PRESETS = exports.ADMIN_ROLE_PRESETS = {
  super_admin: buildPerms(Object.fromEntries(ADMIN_RESOURCES.map(r => [r.key, r.actions]))),
  support: buildPerms({
    overview: ['view'],
    company: ['view'],
    subs: ['view'],
    licenses: ['view'],
    'co-users': ['view', 'edit'],
    'ai-limit': ['view'],
    'ai-pkg': ['view'],
    health: ['view'],
    'support-sessions': ['view', 'open'],
    audit: ['view'],
    staff: []
  }),
  sales: buildPerms({
    overview: ['view'],
    company: ['view', 'edit'],
    subs: ['view', 'edit'],
    licenses: ['view'],
    'co-users': [],
    'ai-limit': ['view'],
    'ai-pkg': ['view'],
    health: [],
    'support-sessions': [],
    audit: [],
    staff: []
  }),
  readonly: buildPerms({
    overview: ['view'],
    health: ['view']
  })
};
const emptyPerms = () => Object.fromEntries(ADMIN_RESOURCES.map(r => [r.key, {}]));
function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function saveAll(map) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {}
}

/** Daftar peran internal: bawaan + peran buatan sendiri yang tersimpan. */
function loadAdminRoles() {
  const stored = loadAll();
  const custom = Object.entries(stored).filter(([id]) => !isBuiltinRole(id)).map(([id, v]) => ({
    id,
    label: v.label || id,
    hint: v.hint || ''
  }));
  return [...BUILTIN_ADMIN_ROLES, ...custom];
}

/** Permission satu peran. Peran bawaan yang belum pernah disunting memakai preset. */
function getAdminPerms(roleId) {
  const stored = loadAll()[roleId];
  const base = stored?.perms || ADMIN_ROLE_PRESETS[roleId] || emptyPerms();
  // Lengkapi resource yang ditambahkan setelah data ini tersimpan.
  const out = {
    ...base
  };
  // Data lama menyimpan Sesi Dukungan di kunci 'support'; kuncinya kini sama
  // dengan id nav AdminApp ('support-sessions').
  if (out.support && !out['support-sessions']) out['support-sessions'] = out.support;
  delete out.support;
  ADMIN_RESOURCES.forEach(r => {
    if (!out[r.key]) out[r.key] = {};
  });
  return JSON.parse(JSON.stringify(out));
}
function saveAdminRole(roleId, {
  label,
  hint,
  perms
}) {
  const all = loadAll();
  all[roleId] = {
    label,
    hint,
    perms
  };
  saveAll(all);
}
function removeAdminRole(roleId) {
  if (isBuiltinRole(roleId)) return false;
  const all = loadAll();
  delete all[roleId];
  saveAll(all);
  return true;
}

/** Ringkasan untuk daftar peran: berapa izin aktif dan berapa layar terbuka. */
function adminPermSummary(perms) {
  let count = 0,
    screens = 0;
  ADMIN_RESOURCES.forEach(r => {
    const row = perms[r.key] || {};
    count += r.actions.filter(a => row[a]).length;
    if (row.view) screens++;
  });
  return {
    count,
    screens,
    total: ADMIN_RESOURCES.length
  };
}

/** Boleh membuka sesi dukungan? Dipakai untuk menandai peran berisiko tinggi. */
const canOpenSupport = perms => !!perms?.['support-sessions']?.open;

/** Id peran baru dari labelnya: huruf kecil, spasi jadi garis bawah. */
exports.canOpenSupport = canOpenSupport;
const roleIdFrom = label => label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'peran_baru';
exports.roleIdFrom = roleIdFrom;
});
