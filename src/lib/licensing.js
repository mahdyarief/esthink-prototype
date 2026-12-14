esp.define("lib/licensing.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.STATUS_OPTIONS = exports.SCOPE_LABEL = exports.SALES_EMAIL = exports.PRODUCT_TAGS = exports.MENU_SCOPE = exports.MENU_LABEL = exports.MENU_CATALOG = exports.ESTHINK_INCLUDED = exports.DOMAIN_MODULES = exports.ALL_MENU_IDS = void 0;
exports.addCompany = addCompany;
exports.addSubscription = addSubscription;
exports.companyHasEsthink = void 0;
exports.companyMenus = companyMenus;
exports.companyProducts = companyProducts;
exports.companySub = companySub;
exports.hasEsthinkMenu = exports.domainsIn = exports.domainModuleById = void 0;
exports.loadCompanies = loadCompanies;
exports.loadSubscriptions = loadSubscriptions;
exports.menuScope = void 0;
exports.productOfMenus = productOfMenus;
exports.removeCompany = removeCompany;
exports.removeSubscription = removeSubscription;
exports.saveCompanies = saveCompanies;
exports.saveSubscriptions = saveSubscriptions;
exports.subById = subById;
exports.subByName = void 0;
exports.updateCompany = updateCompany;
exports.updateSubscription = updateSubscription;
var _licenses = require("./licenses");
// ============================================================================
// Subscription (PAKET) & Company Master — dikelola Estrada, lintas-tenant,
// disimpan global di localStorage.
//
// Model paket (grooming 26 Agu 2026):
//   • Satu paket = daftar menu dalam TIGA kelompok:
//       1. Shared / Platform  — fondasi bersama, hadir di ESOPT maupun ESTHINK
//       2. Modul Domain       — menentukan produk mana yang terbuka
//       3. Operasional        — dijual terpisah, dipakai lintas domain
//   • Satu company berlangganan TEPAT SATU paket. Tenant yang memakai ESOPT
//     dan ESTHINK sekaligus memakai paket gabungan (bundle) — bukan dua paket
//     yang harus dijumlahkan. Yang menyaring lebih lanjut adalah lisensinya.
//   • Paket TIDAK membawa angka kuota. Modul domain ESOPT tidak dibatasi
//     jumlah unit, dan kuota outlet ESTHINK datang dari LISENSI (3 outlet
//     bawaan Module License + Outlet Add-on) — lihat `lib/licenses.js`.
//   • Masa berlaku, aktivasi, dan cakupan modul juga milik lisensi, bukan paket.
// ============================================================================

const SUB_KEY = 'atlasone_subscriptions_v2';
const OLD_SUB_KEY = 'atlasone_subscriptions'; // katalog pra-kuota (v1)
const CO_KEY = 'atlasone_companies';
const uid = () => globalThis.crypto?.randomUUID?.() || 'x' + Math.random().toString(36).slice(2, 9);

// ── Katalog menu: tiga kelompok ─────────────────────────────────────────────
const MENU_CATALOG = exports.MENU_CATALOG = [{
  group: 'Shared / Platform',
  note: 'Fondasi bersama. Hadir di kedua produk dan dibutuhkan tenant ESTHINK-only juga.',
  items: [['dashboard', 'Dashboard'], ['alerts', 'Alert Center'], ['reports', 'Reports'], ['audit', 'Audit Log'], ['ai-chat', 'AI Chat'], ['noc', 'NOC Wallboard']]
}, {
  group: 'Modul Domain',
  note: 'Menentukan produk mana yang terbuka. Tanpa batas jumlah unit — kecuali ESTHINK yang dibatasi jumlah outlet.',
  items: [['it', 'IT Infrastructure'], ['fleet', 'Fleet & Vehicle'], ['manufacturing', 'Manufacturing'], ['healthcare', 'Healthcare'], ['building', 'Building'], ['retail', 'ESTHINK — Retail & F&B']]
}, {
  group: 'Operasional',
  note: 'Dijual terpisah, dipakai lintas domain — satu ticketing untuk seluruh modul.',
  items: [['ticketing', 'Ticketing'], ['finance', 'Financial Dashboard'], ['ai-analytics', 'AI & Analytics']]
}];
const ALL_MENU_IDS = exports.ALL_MENU_IDS = MENU_CATALOG.flatMap(g => g.items.map(i => i[0]));
const MENU_LABEL = exports.MENU_LABEL = Object.fromEntries(MENU_CATALOG.flatMap(g => g.items));
const STATUS_OPTIONS = exports.STATUS_OPTIONS = ['Aktif', 'Nonaktif', 'Expired'];

// Alamat tujuan pengajuan tenant (tambah outlet, perpanjangan, ubah paket).
// MVP: permintaan dikirim lewat email, bukan lewat modul tiket sendiri —
// tidak ada backend yang perlu dibuat dan suratnya mendarat di kotak yang
// memang sudah dipantau Internal Sales. [PLACEHOLDER — konfirmasi alamatnya]
const SALES_EMAIL = exports.SALES_EMAIL = 'sales@estrada.test';

// ── Modul domain ────────────────────────────────────────────────────────────
// `metered` hanya diisi untuk modul yang benar-benar dibatasi jumlah unitnya.
// Hari ini hanya ESTHINK: satu outlet = satu titik ukur dengan zona, kamera,
// dan agregasi hariannya sendiri, jadi outlet adalah satuan komersialnya.
const DOMAIN_MODULES = exports.DOMAIN_MODULES = [{
  id: 'it',
  label: 'IT Infrastructure',
  product: 'esopt',
  menu: 'it'
}, {
  id: 'fleet',
  label: 'Fleet & Vehicle',
  product: 'esopt',
  menu: 'fleet'
}, {
  id: 'manufacturing',
  label: 'Manufacturing',
  product: 'esopt',
  menu: 'manufacturing'
}, {
  id: 'healthcare',
  label: 'Healthcare',
  product: 'esopt',
  menu: 'healthcare'
}, {
  id: 'building',
  label: 'Building',
  product: 'esopt',
  menu: 'building'
}, {
  id: 'retail',
  label: 'ESTHINK — Retail & F&B',
  product: 'esthink',
  menu: 'retail',
  metered: 'outlet'
}];
const domainModuleById = id => DOMAIN_MODULES.find(m => m.id === id) || null;

// ── Menu ini terlihat di produk mana ────────────────────────────────────────
// 'both'    : dijual sekali, hadir di ESOPT maupun ESTHINK (layarnya boleh beda
//             — Alert Center ESOPT vs Alerts & Actions ESTHINK, misalnya).
// 'esopt'   : hanya muncul di shell ESOPT. Mencentangnya pada paket ESTHINK-only
//             tidak mengubah apa pun di layar pelanggan.
// 'esthink' : modul ESTHINK itu sendiri.
exports.domainModuleById = domainModuleById;
const MENU_SCOPE = exports.MENU_SCOPE = {
  dashboard: 'esopt',
  alerts: 'both',
  reports: 'both',
  audit: 'both',
  'ai-chat': 'both',
  noc: 'both',
  it: 'esopt',
  fleet: 'esopt',
  manufacturing: 'esopt',
  healthcare: 'esopt',
  building: 'esopt',
  retail: 'esthink',
  ticketing: 'both',
  finance: 'esopt',
  'ai-analytics': 'esopt'
};
const menuScope = id => MENU_SCOPE[id] || 'both';
exports.menuScope = menuScope;
const SCOPE_LABEL = exports.SCOPE_LABEL = {
  both: 'Keduanya',
  esopt: 'ESOPT',
  esthink: 'ESTHINK'
};

// Layar yang OTOMATIS ikut begitu modul ESTHINK dicentang — bukan menu yang
// dijual satuan, melainkan isi Domain Pack Retail & F&B itu sendiri.
const ESTHINK_INCLUDED = exports.ESTHINK_INCLUDED = ['Overview', 'Live Operations', 'Customer Flow', 'Service & Queue', 'Sales & Conversion', 'Experience (CSAT)', 'Benchmarking', 'Data & Administration (outlet, zona, sumber data, pemetaan kamera, import POS, users & roles, lisensi & kuota)'];
/** Modul domain yang tersentuh daftar menu ini. */
const domainsIn = (menus = []) => DOMAIN_MODULES.filter(m => menus.includes(m.menu));
exports.domainsIn = domainsIn;
const hasEsthinkMenu = (menus = []) => menus.includes('retail');

// ── Produk yang diwakili sebuah paket ───────────────────────────────────────
exports.hasEsthinkMenu = hasEsthinkMenu;
const PRODUCT_TAGS = exports.PRODUCT_TAGS = {
  esopt: {
    label: 'ESOPT',
    color: 'var(--cyan)'
  },
  esthink: {
    label: 'ESTHINK',
    color: '#8B5CF6'
  },
  bundle: {
    label: 'ESOPT + ESTHINK',
    color: 'var(--up)'
  },
  platform: {
    label: 'Shared / Add-on',
    color: 'var(--text-300)'
  }
};
/** Produk diturunkan dari isi paket — bukan field bebas yang bisa berselisih. */
function productOfMenus(menus = []) {
  const mods = domainsIn(menus);
  const has = p => mods.some(m => m.product === p);
  if (has('esopt') && has('esthink')) return 'bundle';
  if (has('esthink')) return 'esthink';
  if (has('esopt')) return 'esopt';
  return 'platform'; // paket shared/operasional murni
}

// ── Subscriptions ───────────────────────────────────────────────────────────
const P = (name, menus) => ({
  id: uid(),
  name,
  menus
});
// Paket demo Wave 2: tiga domain industri tanpa IT/Fleet, untuk presentasi
// Manufacturing / Healthcare / Building.
const WAVE2_SUB_NAME = 'ESOPT Wave 2 — Manufacturing, Healthcare, Building';
const WAVE2_SUB = () => P(WAVE2_SUB_NAME, ['dashboard', 'alerts', 'reports', 'audit', 'ai-chat', 'noc', 'manufacturing', 'healthcare', 'building', 'ticketing', 'finance', 'ai-analytics']);
function seedSubs() {
  return [
  // ESOPT — hanya menu; tidak ada batas jumlah device/kendaraan/mesin/aset/gedung.
  P('Starter — IT', ['dashboard', 'alerts', 'reports', 'it', 'ticketing']), P('Pro — IT + Fleet', ['dashboard', 'alerts', 'reports', 'ai-chat', 'noc', 'it', 'fleet', 'ticketing', 'ai-analytics', 'finance']), P('Enterprise ESOPT — Semua Domain', ALL_MENU_IDS.filter(id => id !== 'retail')), WAVE2_SUB(),
  // Bundle dua produk — dipakai tenant yang membeli ESOPT dan ESTHINK.
  P('Enterprise — ESOPT + ESTHINK', [...ALL_MENU_IDS]),
  // ESTHINK — MVP hanya satu Domain Pack (Retail & F&B). Kapasitas outlet
  // tidak dijual di paket: 3 outlet bawaan Module License + Outlet Add-on.
  P('ESTHINK — Retail & F&B (Domain Pack)', ['alerts', 'reports', 'audit', 'ai-chat', 'retail', 'ticketing', 'ai-analytics'])];
}

/** Paket v1 → padanannya di katalog sekarang. Dipakai saat migrasi company lama. */
const V1_ALIAS = {
  'Enterprise — Semua Modul': ['Enterprise — ESOPT + ESTHINK'],
  'ESTHINK Only — Retail & F&B': ['ESTHINK — Retail & F&B (Domain Pack)'],
  'ESTHINK Starter — 3 Outlet': ['ESTHINK — Retail & F&B (Domain Pack)'],
  'ESTHINK Growth — 10 Outlet': ['ESTHINK — Retail & F&B (Domain Pack)'],
  'ESTHINK Enterprise — 30 Outlet': ['ESTHINK — Retail & F&B (Domain Pack)']
};

/** Rapikan baris paket lama / hasil edit: produk diturunkan, sisa kolom kuota dibuang. */
const normalizeSub = s => {
  // Menu yang sudah dihapus dari katalog ikut dibuang, supaya paket lama tidak
  // menyimpan id yang tidak punya label lagi.
  const menus = (s.menus || []).filter(id => ALL_MENU_IDS.includes(id));
  const {
    quotas,
    limits,
    esthink,
    outlets,
    ...rest
  } = s; // peninggalan model lama
  return {
    ...rest,
    menus,
    product: productOfMenus(menus)
  };
};
function loadSubscriptions() {
  try {
    const r = localStorage.getItem(SUB_KEY);
    if (r) {
      const a = JSON.parse(r);
      if (Array.isArray(a)) return a.map(normalizeSub);
    }
  } catch {}
  const s = seedSubs();
  saveSubscriptions(s);
  return s;
}
function saveSubscriptions(list) {
  try {
    localStorage.setItem(SUB_KEY, JSON.stringify(list));
  } catch {}
}
function addSubscription(sub) {
  const next = [...loadSubscriptions(), normalizeSub({
    id: uid(),
    menus: [],
    ...sub
  })];
  saveSubscriptions(next);
  return next;
}
function updateSubscription(id, p) {
  const next = loadSubscriptions().map(s => s.id === id ? normalizeSub({
    ...s,
    ...p
  }) : s);
  saveSubscriptions(next);
  return next;
}
function removeSubscription(id) {
  const next = loadSubscriptions().filter(s => s.id !== id);
  saveSubscriptions(next);
  return next;
}
function subById(id) {
  return loadSubscriptions().find(s => s.id === id) || null;
}
const subByName = name => loadSubscriptions().find(s => s.name === name) || null;

// ── Companies ───────────────────────────────────────────────────────────────
// Company = identitas tenant + paket yang dibelinya. Masa berlaku, aktivasi,
// dan kapasitas outlet TIDAK di sini — semuanya milik record lisensi
// (`lib/licenses.js`), sesuai PRD ESOPT §3.4 & ESTHINK §2.5. `status` di sini
// murni administratif (tenant ditangguhkan/tidak).
exports.subByName = subByName;
function seedCompanies(subs) {
  const byName = n => subs.find(s => s.name === n)?.id;
  const bundle = byName('Enterprise — ESOPT + ESTHINK');
  const pro = byName('Pro — IT + Fleet');
  const esthink = byName('ESTHINK — Retail & F&B (Domain Pack)');
  // ID company demo sengaja TETAP (bukan uid acak): file lisensi contoh
  // menandatangani companyId, jadi file yang sama harus tetap cocok di browser
  // manapun yang memakai data seed ini.
  return [
  // Lintas Tol = contoh tenant DUA PRODUK → memakai paket bundle.
  {
    id: 'co-lintastol',
    name: 'PT Lintas Tol Tbk',
    adminEmail: 'admin@lintastol.test',
    phone: '021-5566789',
    address: 'Plaza Tol Taman Mini, Jakarta Timur',
    subscriptionId: bundle,
    status: 'Aktif'
  }, {
    id: 'co-andalan',
    name: 'PT Andalan Solusi',
    adminEmail: 'support@andalan.test',
    phone: '022-4455667',
    address: 'Bandung, Jawa Barat',
    subscriptionId: pro,
    status: 'Aktif'
  }, {
    id: 'co-kri',
    name: 'KRI Indonesia',
    adminEmail: 'store@kri.test',
    phone: '021-7788990',
    address: 'Kelapa Gading, Jakarta Utara',
    subscriptionId: esthink,
    status: 'Aktif'
  }, wave2Company(byName(WAVE2_SUB_NAME))];
}

// Tenant demo Wave 2 — satu company dengan Manufacturing, Healthcare, Building.
// Nama fiktif. ID tetap, sejalan dengan company demo lain.
const WAVE2_CO_ID = 'co-arunika';
const wave2Company = subId => ({
  id: WAVE2_CO_ID,
  name: 'PT Arunika Multi Industri',
  adminEmail: 'ops@arunika.test',
  phone: '021-8899001',
  address: 'Kawasan Industri Cikarang, Bekasi',
  subscriptionId: subId,
  status: 'Aktif'
});
/**
 * Browser yang sudah menyimpan katalog/company sebelum tenant Wave 2 ada tidak
 * akan melewati seed lagi. Paket dan company-nya ditambahkan sekali bila belum
 * ada — data yang sudah tersimpan tidak disentuh.
 */
function ensureWave2(list) {
  if (list.some(c => c.id === WAVE2_CO_ID)) return list;
  let sub = subByName(WAVE2_SUB_NAME);
  if (!sub) {
    addSubscription(WAVE2_SUB());
    sub = subByName(WAVE2_SUB_NAME);
  }
  const next = [...list, wave2Company(sub?.id ?? '')];
  saveCompanies(next);
  return next;
}

/** Nama paket v1 milik company lama — dibaca dari katalog v1 yang sengaja tidak dihapus. */
function v1SubName(id) {
  if (!id) return null;
  try {
    const a = JSON.parse(localStorage.getItem(OLD_SUB_KEY) || 'null');
    return Array.isArray(a) ? a.find(s => s.id === id)?.name || null : null;
  } catch {
    return null;
  }
}
/**
 * Satu company = satu paket. Bentuk lama (katalog v1 / daftar `subscriptionIds`)
 * dipetakan ke satu paket di katalog sekarang; kombinasi dua produk jatuh ke
 * paket bundle.
 */
function migrateCompany(c, subs) {
  const byId = Object.fromEntries(subs.map(s => [s.id, s]));
  const byName = n => subs.find(s => s.name === n)?.id;
  if (Array.isArray(c.subscriptionIds)) {
    const kept = c.subscriptionIds.filter(id => byId[id]);
    const {
      subscriptionIds,
      ...rest
    } = c;
    const twoProducts = kept.length > 1;
    return {
      ...rest,
      subscriptionId: twoProducts ? byName('Enterprise — ESOPT + ESTHINK') ?? kept[0] : kept[0] ?? ''
    };
  }
  if (c.subscriptionId && byId[c.subscriptionId]) return c;
  const name = v1SubName(c.subscriptionId);
  const names = V1_ALIAS[name] || (name ? [name] : []);
  const id = names.length > 1 ? byName('Enterprise — ESOPT + ESTHINK') : byName(names[0]);
  return {
    ...c,
    subscriptionId: id ?? ''
  };
}

// Company demo dibuat sebelum ID ditetapkan tetap masih memakai uid acak. File
// lisensi menandatangani companyId, jadi selama ID-nya acak, file contoh tidak
// akan pernah cocok. Diselaraskan sekali saat dimuat, berikut seluruh data yang
// menunjuk ID lama (lisensi, add-on, permission group).
const DEMO_IDS = {
  'PT Lintas Tol Tbk': 'co-lintastol',
  'PT Andalan Solusi': 'co-andalan',
  'KRI Indonesia': 'co-kri'
};
function alignDemoIds(list) {
  const moves = [];
  const next = list.map(c => {
    const want = DEMO_IDS[c.name];
    if (!want || c.id === want) return c;
    moves.push([c.id, want]);
    return {
      ...c,
      id: want
    };
  });
  if (!moves.length) return list;
  for (const [oldId, newId] of moves) {
    (0, _licenses.remapCompanyId)(oldId, newId);
    // Permission group disimpan per company id; kuncinya ikut dipindahkan.
    try {
      const perms = localStorage.getItem(`atlasone_group_perms_${oldId}`);
      if (perms !== null) {
        localStorage.setItem(`atlasone_group_perms_${newId}`, perms);
        localStorage.removeItem(`atlasone_group_perms_${oldId}`);
      }
    } catch {}
  }
  return next;
}
function loadCompanies() {
  try {
    const r = localStorage.getItem(CO_KEY);
    if (r) {
      const a = JSON.parse(r);
      if (Array.isArray(a)) {
        const subs = loadSubscriptions();
        const migrated = alignDemoIds(a.map(c => migrateCompany(c, subs)));
        if (migrated.some((c, i) => c !== a[i])) saveCompanies(migrated);
        const withWave2 = ensureWave2(migrated);
        (0, _licenses.ensureLicenseFor)(withWave2.find(c => c.id === WAVE2_CO_ID));
        return withWave2;
      }
    }
  } catch {}
  const c = seedCompanies(loadSubscriptions());
  saveCompanies(c);
  (0, _licenses.seedLicensesFor)(c); // lisensi demo menyusul company-nya, bukan sebaliknya
  (0, _licenses.ensureLicenseFor)(c.find(x => x.id === WAVE2_CO_ID));
  return c;
}
function saveCompanies(list) {
  try {
    localStorage.setItem(CO_KEY, JSON.stringify(list));
  } catch {}
}
function addCompany(co) {
  const next = [...loadCompanies(), {
    id: uid(),
    subscriptionId: '',
    status: 'Aktif',
    ...co
  }];
  saveCompanies(next);
  return next;
}
function updateCompany(id, p) {
  const next = loadCompanies().map(c => c.id === id ? {
    ...c,
    ...p
  } : c);
  saveCompanies(next);
  return next;
}
function removeCompany(id) {
  const next = loadCompanies().filter(c => c.id !== id);
  saveCompanies(next);
  return next;
}

// ── Paket milik satu company ────────────────────────────────────────────────
/** Paket yang dilanggan company ini (satu, atau null bila belum ditetapkan). */
function companySub(co) {
  return co ? loadSubscriptions().find(s => s.id === co.subscriptionId) || null : null;
}
/** Menu yang DIJUAL ke company ini. */
function companyMenus(co) {
  return new Set(companySub(co)?.menus || []);
}
/** Produk yang dijangkau paket-paket company ini. */
function companyProducts(co) {
  return [...new Set(domainsIn([...companyMenus(co)]).map(m => m.product))];
}
const companyHasEsthink = co => companyMenus(co).has('retail');
exports.companyHasEsthink = companyHasEsthink;
});
