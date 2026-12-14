esp.define("lib/permissions.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.actionLabel = exports.RESOURCE_GROUPS = exports.RESOURCES = exports.ESTHINK_ROLE_PRESETS = exports.ESTHINK_RESOURCES = exports.ACTIONS = void 0;
exports.canEditAiLimit = canEditAiLimit;
exports.canExportNms = canExportNms;
exports.defaultPermsFor = defaultPermsFor;
exports.getRolePerms = getRolePerms;
exports.isTechnicianRole = void 0;
exports.permSummary = permSummary;
exports.permsFromEsthinkPreset = permsFromEsthinkPreset;
exports.presetActions = presetActions;
exports.renameRolePerms = renameRolePerms;
exports.resourcesForMenus = resourcesForMenus;
exports.setRolePerms = setRolePerms;
// ============================================================================
// RBAC permission (prototype) — permission per role, disimpan localStorage per
// tenant. Model: setiap HALAMAN/menu = resource, dengan daftar AKSI yang relevan
// (mis. Dashboard hanya "Lihat", registry punya CRUD, Reports bisa Ekspor).
// ============================================================================
const KEY = tid => `atlasone_roleperms_${tid ?? 'anon'}`;
const ACTIONS = exports.ACTIONS = [{
  key: 'view',
  label: 'Lihat'
}, {
  key: 'create',
  label: 'Tambah'
}, {
  key: 'edit',
  label: 'Ubah'
}, {
  key: 'delete',
  label: 'Hapus'
}, {
  key: 'export',
  label: 'Ekspor'
}];
const actionLabel = k => ACTIONS.find(a => a.key === k)?.label || k;

// Preset aksi
exports.actionLabel = actionLabel;
const V = ['view'];
const VE = ['view', 'edit'];
const VX = ['view', 'export'];
const CRUD = ['view', 'create', 'edit', 'delete'];
const CRUDX = ['view', 'create', 'edit', 'delete', 'export'];

// Semua halaman dikelompokkan per section (seperti sidebar).
const RESOURCES = exports.RESOURCES = [
// Dashboard
{
  key: 'dashboard',
  label: 'Dashboard Operasional',
  group: 'Dashboard',
  actions: V
}, {
  key: 'cfo',
  label: 'Dashboard Finansial',
  group: 'Dashboard',
  actions: V
}, {
  key: 'cfo_exec',
  label: 'CFO Dashboard',
  group: 'Dashboard',
  actions: V
},
// Platform / Monitoring
{
  key: 'alerts',
  label: 'Alert Center',
  group: 'Platform',
  actions: VE
}, {
  key: 'reports',
  label: 'Reports',
  group: 'Platform',
  actions: VX
}, {
  key: 'audit',
  label: 'Audit Log',
  group: 'Platform',
  actions: VX
}, {
  key: 'aichat',
  label: 'AI Chat',
  group: 'Platform',
  actions: V
}, {
  key: 'noc',
  label: 'NOC Wallboard',
  group: 'Platform',
  actions: V
},
// IT Infrastructure
{
  key: 'topology',
  label: 'Network Topology',
  group: 'IT Infrastructure',
  actions: V
}, {
  key: 'it_devicemap',
  label: 'Device Map (IT)',
  group: 'IT Infrastructure',
  actions: V
}, {
  key: 'servers',
  label: 'Servers & Applications',
  group: 'IT Infrastructure',
  actions: CRUD
}, {
  key: 'assets_it',
  label: 'Asset Registry (IT)',
  group: 'IT Infrastructure',
  actions: CRUDX
}, {
  key: 'capacity',
  label: 'Capacity',
  group: 'IT Infrastructure',
  actions: V
}, {
  key: 'nms',
  label: 'Monitoring Perangkat',
  group: 'IT Infrastructure',
  actions: VX
}, {
  key: 'ipam',
  label: 'IP Management',
  group: 'IT Infrastructure',
  actions: CRUD
}, {
  key: 'ssl',
  label: 'SSL Certificates',
  group: 'IT Infrastructure',
  actions: CRUD
}, {
  key: 'analytics_it',
  label: 'AI & Analytics (IT)',
  group: 'IT Infrastructure',
  actions: V
},
// Fleet & Vehicle
{
  key: 'livemap',
  label: 'Live Map',
  group: 'Fleet & Vehicle',
  actions: V
}, {
  key: 'trips',
  label: 'Trip Management',
  group: 'Fleet & Vehicle',
  actions: CRUD
}, {
  key: 'fleet_reg',
  label: 'Fleet Registry',
  group: 'Fleet & Vehicle',
  actions: CRUD
}, {
  key: 'drivers',
  label: 'Driver Master',
  group: 'Fleet & Vehicle',
  actions: CRUD
},
// Manufacturing
{
  key: 'mfg_machines',
  label: 'Machine Registry',
  group: 'Manufacturing',
  actions: CRUD
}, {
  key: 'mfg_prod',
  label: 'Production & Quality',
  group: 'Manufacturing',
  actions: VE
}, {
  key: 'mfg_monitor',
  label: 'Condition / Energy / Analytics',
  group: 'Manufacturing',
  actions: V
},
// Healthcare
{
  key: 'hc_registry',
  label: 'Asset Registry & Allocation',
  group: 'Healthcare',
  actions: CRUD
}, {
  key: 'hc_monitor',
  label: 'Readiness / Cold-Chain / Analytics',
  group: 'Healthcare',
  actions: V
},
// Building
{
  key: 'bld_registry',
  label: 'Asset Registry',
  group: 'Building',
  actions: CRUD
}, {
  key: 'bld_monitor',
  label: 'BMS / Energy / Analytics',
  group: 'Building',
  actions: V
},
// Ticketing
{
  key: 'tickets',
  label: 'Ticketing',
  group: 'Ticketing',
  actions: CRUD
},
// Settings
{
  key: 'sites',
  label: 'Sites',
  group: 'Settings',
  actions: CRUD
}, {
  key: 'devprofiles',
  label: 'Device Profile Type',
  group: 'Settings',
  actions: CRUD
}, {
  key: 'loc_hierarchy',
  label: 'Hierarki Lokasi',
  group: 'Settings',
  actions: CRUD
}, {
  key: 'groups',
  label: 'Group / Departemen',
  group: 'Settings',
  actions: CRUD
}, {
  key: 'ai_limit_settings',
  label: 'Setting AI Limit',
  group: 'Settings',
  actions: VE
}, {
  key: 'telegraf',
  label: 'Agent Management',
  group: 'Settings',
  actions: CRUD
}, {
  key: 'finance_set',
  label: 'Pengaturan Keuangan',
  group: 'Settings',
  actions: VE
}, {
  key: 'sla_contracts',
  label: 'Kontrak SLA',
  group: 'Settings',
  actions: CRUDX
}, {
  key: 'users',
  label: 'Users & Roles',
  group: 'Settings',
  actions: CRUD
},
// ── ESTHINK — Retail & F&B ────────────────────────────────────────────────
// Satu resource per LAYAR, seperti bagian ESOPT di atas. Cakupan "outlet mana"
// TIDAK diatur di sini: itu penugasan outlet per user (FR-A05), dimensi
// terpisah dari "boleh buka halaman apa".
{
  key: 'es_overview',
  label: 'Overview',
  group: 'ESTHINK · Intelligence',
  actions: V
}, {
  key: 'es_liveops',
  label: 'Live Operations',
  group: 'ESTHINK · Intelligence',
  actions: V
}, {
  key: 'es_flow',
  label: 'Customer Flow',
  group: 'ESTHINK · Intelligence',
  actions: VX
}, {
  key: 'es_queue',
  label: 'Service & Queue',
  group: 'ESTHINK · Intelligence',
  actions: VX
}, {
  key: 'es_sales',
  label: 'Sales & Conversion',
  group: 'ESTHINK · Intelligence',
  actions: VX
}, {
  key: 'es_experience',
  label: 'Experience (CSAT)',
  group: 'ESTHINK · Intelligence',
  actions: VX
}, {
  key: 'es_benchmark',
  label: 'Benchmarking',
  group: 'ESTHINK · Intelligence',
  actions: VX
}, {
  key: 'es_alerts',
  label: 'Alerts (ack & resolve)',
  group: 'ESTHINK · Decision & Action',
  actions: VE
}, {
  key: 'es_rules',
  label: 'Alert Rules & Threshold',
  group: 'ESTHINK · Decision & Action',
  actions: CRUD
}, {
  key: 'es_reports',
  label: 'Reports & Penjadwalan',
  group: 'ESTHINK · Decision & Action',
  actions: ['view', 'create', 'export']
}, {
  key: 'es_outlets',
  label: 'Outlets & Domain Pack',
  group: 'ESTHINK · Data & Administration',
  actions: CRUDX
}, {
  key: 'es_zones',
  label: 'Zona & Service Point',
  group: 'ESTHINK · Data & Administration',
  actions: CRUD
}, {
  key: 'es_sources',
  label: 'Sumber Data & Connector',
  group: 'ESTHINK · Data & Administration',
  actions: CRUD
}, {
  key: 'es_mapping',
  label: 'Pemetaan Kamera → Zona',
  group: 'ESTHINK · Data & Administration',
  actions: CRUD
}, {
  key: 'es_import',
  label: 'Import POS & KDS',
  group: 'ESTHINK · Data & Administration',
  actions: ['view', 'create']
}, {
  key: 'es_survey',
  label: 'Survey Builder & Form Publik',
  group: 'ESTHINK · Data & Administration',
  actions: CRUD
}, {
  key: 'es_users',
  label: 'Users & Roles ESTHINK',
  group: 'ESTHINK · Data & Administration',
  actions: CRUD
}, {
  key: 'es_license',
  label: 'Lisensi & Kuota Outlet',
  group: 'ESTHINK · Data & Administration',
  actions: VE
}, {
  key: 'es_audit',
  label: 'Audit Log ESTHINK',
  group: 'ESTHINK · Data & Administration',
  actions: VX
}];

// ── Preset per role ESTHINK (PRD §16) ───────────────────────────────────────
// Menerjemahkan matriks kapabilitas PRD menjadi izin per layar, supaya role
// baru tidak perlu dicentang satu per satu dan tidak melenceng dari PRD.
// 'full' = seluruh aksi resource · 'view' = lihat saja · 'edit' = lihat + ubah ·
// 'export' = lihat + ekspor · null/absen = tidak boleh dibuka.
const ES_KEYS = RESOURCES.filter(r => r.key.startsWith('es_')).map(r => r.key);
const semua = mode => Object.fromEntries(ES_KEYS.map(k => [k, mode]));
const ESTHINK_ROLE_PRESETS = exports.ESTHINK_ROLE_PRESETS = {
  org_admin: {
    label: 'Organization Admin',
    scope: 'Semua outlet',
    perms: semua('full')
  },
  outlet_mgr: {
    label: 'Outlet Manager',
    scope: 'Outlet ditugaskan',
    perms: {
      ...semua('view'),
      es_alerts: 'edit',
      es_reports: 'export',
      es_outlets: 'edit',
      es_zones: 'edit',
      es_users: null,
      es_audit: null,
      es_license: 'view',
      es_sources: null,
      es_mapping: null,
      es_import: null,
      es_survey: 'view',
      es_rules: 'view'
    }
  },
  ops: {
    label: 'Operations',
    scope: 'Outlet ditugaskan',
    perms: {
      ...semua('view'),
      es_alerts: 'edit',
      es_reports: 'export',
      es_users: null,
      es_audit: null,
      es_license: null,
      es_sources: null,
      es_mapping: null,
      es_import: null,
      es_outlets: 'view',
      es_zones: 'view',
      es_survey: 'view',
      es_rules: 'view'
    }
  },
  commercial: {
    label: 'Commercial',
    scope: 'Outlet ditugaskan',
    perms: {
      ...semua('view'),
      es_alerts: 'edit',
      es_reports: 'export',
      es_users: null,
      es_audit: null,
      es_license: null,
      es_sources: null,
      es_mapping: null,
      es_import: 'full',
      es_outlets: 'view',
      es_zones: 'view',
      es_survey: 'view',
      es_rules: 'view'
    }
  },
  cx: {
    label: 'CX Manager',
    scope: 'Outlet ditugaskan',
    perms: {
      ...semua('view'),
      es_alerts: 'edit',
      es_reports: 'export',
      es_survey: 'full',
      es_users: null,
      es_audit: null,
      es_license: null,
      es_sources: null,
      es_mapping: null,
      es_import: null,
      es_outlets: 'view',
      es_zones: 'view',
      es_rules: 'view'
    }
  },
  executive: {
    label: 'Executive Viewer',
    scope: 'Semua outlet (baca)',
    perms: {
      ...semua('view'),
      es_rules: null,
      es_sources: null,
      es_mapping: null,
      es_import: null,
      es_survey: null,
      es_users: null,
      es_audit: null,
      es_license: 'view'
    }
  },
  it_viewer: {
    label: 'IT Viewer',
    scope: 'Kesehatan data saja',
    perms: {
      es_overview: 'view',
      es_sources: 'view',
      es_mapping: 'view',
      es_alerts: 'view',
      es_reports: 'view',
      es_audit: 'view'
    }
  }
};

/** Aksi yang berlaku untuk satu resource pada satu preset. */
function presetActions(roleId, resourceKey) {
  const mode = ESTHINK_ROLE_PRESETS[roleId]?.perms?.[resourceKey];
  const res = RESOURCES.find(r => r.key === resourceKey);
  if (!mode || !res) return [];
  if (mode === 'full') return res.actions;
  if (mode === 'view') return res.actions.filter(a => a === 'view');
  if (mode === 'edit') return res.actions.filter(a => a === 'view' || a === 'edit');
  if (mode === 'export') return res.actions.filter(a => a === 'view' || a === 'export');
  return [];
}
const ESTHINK_RESOURCES = exports.ESTHINK_RESOURCES = RESOURCES.filter(r => r.key.startsWith('es_'));

/**
 * Matriks izin lengkap dari satu preset ESTHINK, siap dipakai layar Users & Roles.
 *
 * Tanpa ini, membuat role "Outlet Manager" berarti mencentang belasan halaman
 * satu per satu, dan hasilnya hampir pasti melenceng dari matriks PRD §16.
 */
function permsFromEsthinkPreset(roleId) {
  const perms = {};
  RESOURCES.forEach(r => {
    perms[r.key] = {};
  });
  ES_KEYS.forEach(k => presetActions(roleId, k).forEach(a => {
    perms[k][a] = true;
  }));
  return perms;
}

// Resource → menu yang menjualnya. Dipakai menyaring pohon izin mengikuti paket
// tenant: yang tidak dibeli tidak perlu muncul sebagai centangan, karena
// mencentangnya tidak akan membuka apa pun. Resource tanpa entri (Settings)
// selalu tampil — itu fondasi platform, bukan modul yang dijual.
// Nilai berupa array berarti SEMUA menu itu harus dimiliki: layar AI & Analytics
// (IT) butuh modul IT sekaligus add-on analytics, dan tanpa syarat ganda ini
// tenant ESTHINK-only ikut melihat section IT hanya karena membeli analytics.
const RESOURCE_MENU = {
  dashboard: 'dashboard',
  cfo: 'finance',
  cfo_exec: 'finance',
  sla_contracts: 'finance',
  alerts: 'alerts',
  reports: 'reports',
  audit: 'audit',
  aichat: 'ai-chat',
  noc: 'noc',
  topology: 'it',
  it_devicemap: 'it',
  servers: 'it',
  assets_it: 'it',
  capacity: 'it',
  nms: 'it',
  ipam: 'it',
  ssl: 'it',
  analytics_it: ['it', 'ai-analytics'],
  livemap: 'fleet',
  trips: 'fleet',
  fleet_reg: 'fleet',
  drivers: 'fleet',
  mfg_machines: 'manufacturing',
  mfg_prod: 'manufacturing',
  mfg_monitor: 'manufacturing',
  hc_registry: 'healthcare',
  hc_monitor: 'healthcare',
  bld_registry: 'building',
  bld_monitor: 'building',
  tickets: 'ticketing',
  ...Object.fromEntries(RESOURCES.filter(r => r.key.startsWith('es_')).map(r => [r.key, 'retail']))
};

/**
 * Resource yang relevan untuk paket satu tenant.
 *
 * Tenant yang hanya beli ESTHINK tidak perlu melihat puluhan baris izin IT,
 * Fleet, dan Manufacturing yang tidak akan pernah bisa dibuka; tenant Pro
 * (IT + Fleet) juga tidak perlu melihat baris Manufacturing dan Healthcare.
 * `menus` null berarti Estrada tanpa company — tidak difilter.
 */
function resourcesForMenus(menus) {
  if (!menus) return RESOURCES;
  return RESOURCES.filter(r => {
    const m = RESOURCE_MENU[r.key];
    if (!m) return true;
    return Array.isArray(m) ? m.every(id => menus.has(id)) : menus.has(m);
  });
}

// Urutan section untuk render tree.
const RESOURCE_GROUPS = exports.RESOURCE_GROUPS = [...new Set(RESOURCES.map(r => r.group))];
const resByKey = Object.fromEntries(RESOURCES.map(r => [r.key, r]));
const fullRow = r => {
  const o = {};
  r.actions.forEach(a => o[a] = true);
  return o;
};
const viewRow = r => r.actions.includes('view') ? {
  view: true
} : {};

// Default permission dari nama role (Admin=penuh, lainnya=lihat halaman yang bisa dilihat).
function defaultPermsFor(roleName = '') {
  const n = roleName.toLowerCase();
  const admin = n.includes('super') || n.includes('admin');
  const perms = {};
  RESOURCES.forEach(r => {
    perms[r.key] = admin ? fullRow(r) : viewRow(r);
  });
  // Monitoring Perangkat: semua peran boleh ekspor kecuali Technician
  // (PRD Monitoring Perangkat §3).
  if (!admin && !isTechnicianRole(roleName)) perms.nms = {
    view: true,
    export: true
  };
  return perms;
}

/**
 * Boleh mengubah Setting AI Limit? Mengikuti matriks permission tenant bila
 * peran itu sudah punya baris 'ai_limit_settings' (PRD B); tanpa itu Company Admin (peran
 * admin / company_user di prototype) boleh ubah, peran lain hanya lihat.
 */
function canEditAiLimit(tid, roleName = '') {
  if (!roleName || /super|admin/i.test(roleName)) return true;
  const row = getRolePerms(tid, roleName)?.ai_limit_settings;
  if (row && Object.keys(row).length && (row.edit || roleName !== 'company_user')) return !!row.edit;
  return roleName === 'company_user';
}

/** Peran teknisi lapangan: lihat saja di Monitoring Perangkat. */
const isTechnicianRole = (roleName = '') => /technician|teknisi/i.test(roleName);

/**
 * Boleh ekspor di Monitoring Perangkat? Mengikuti matriks permission tenant
 * bila peran itu sudah punya baris 'nms'; tanpa itu memakai bawaan PRD.
 */
exports.isTechnicianRole = isTechnicianRole;
function canExportNms(tid, roleName = '') {
  if (!roleName || /super|admin/i.test(roleName)) return true;
  const row = getRolePerms(tid, roleName)?.nms;
  if (row && Object.keys(row).length) return !!row.export;
  return !isTechnicianRole(roleName);
}
function loadAll(tid) {
  try {
    return JSON.parse(localStorage.getItem(KEY(tid)) || '{}') || {};
  } catch {
    return {};
  }
}
function saveAll(tid, map) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(map));
  } catch {}
}
function getRolePerms(tid, roleName) {
  const all = loadAll(tid);
  if (all[roleName]) {
    const p = all[roleName];
    RESOURCES.forEach(r => {
      if (!p[r.key]) p[r.key] = {};
    }); // lengkapi resource baru
    return p;
  }
  const def = defaultPermsFor(roleName);
  all[roleName] = def;
  saveAll(tid, all);
  return def;
}
function setRolePerms(tid, roleName, perms) {
  const all = loadAll(tid);
  all[roleName] = perms;
  saveAll(tid, all);
  return perms;
}
function renameRolePerms(tid, oldName, newName) {
  if (oldName === newName) return;
  const all = loadAll(tid);
  if (all[oldName]) {
    all[newName] = all[oldName];
    delete all[oldName];
    saveAll(tid, all);
  }
}
// Ringkasan: jumlah izin aktif & halaman yang bisa dilihat.
function permSummary(perms) {
  let count = 0,
    resources = 0;
  RESOURCES.forEach(r => {
    const row = perms[r.key] || {};
    count += r.actions.filter(a => row[a]).length;
    if (row.view) resources++;
  });
  return {
    count,
    resources
  };
}
});
