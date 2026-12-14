esp.define("lib/biStudio.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.dashDomain = exports.NO_AXIS_NEEDED = exports.BI_VISUALS = exports.BI_TODAY = exports.BI_TABLES = exports.BI_SOURCES_SEED = exports.BI_RELATIONS = exports.BI_OUTLETS = exports.BI_MEASURES_SEED = exports.BI_DRILL = exports.BI_DOMAIN_TEMPLATES = exports.BI_DOMAINS = exports.BI_DIMS = exports.BI_CONNECTORS = exports.BI_CALCS_SEED = void 0;
exports.dimLabel = dimLabel;
exports.dimSort = void 0;
exports.distinctValues = distinctValues;
exports.fieldsOf = fieldsOf;
exports.fmtDate = void 0;
exports.fmtValue = fmtValue;
exports.insightFor = insightFor;
exports.loadStudio = loadStudio;
exports.mergeSeed = mergeSeed;
exports.pinnedDashboards = void 0;
exports.runQuery = runQuery;
exports.saveStudio = saveStudio;
exports.seedDashboards = seedDashboards;
exports.seedStudio = seedStudio;
exports.tablesOfMeasure = tablesOfMeasure;
exports.uid = void 0;
var _biDomainData = require("./biDomainData.js");
// ============================================================================
// ESTHINK Analytics Studio (Wave 2) — data contoh, model data, dan mesin query.
// Alur end-to-end (MoM weekly 24 Nov 2026):
//   1. Sumber data  : ESTHINK bawaan, modul ESOPT, database umum (PostgreSQL,
//                     MySQL, SQL Server), dan berkas CSV/Excel.
//   2. Model data   : tabel dipilih, field diberi peran (dimensi/ukuran/tanggal),
//                     relasi antar tabel, ukuran hitung, keamanan baris per outlet.
//   3. Report       : visual dibangun dari field model (seret ke Sumbu/Nilai/Legenda).
//   4. Dashboard    : report dipublikasikan, dibagikan per role, dijadwalkan.
//   5. Tindak lanjut: alert per visual → Ticketing, AI Insight, ekspor.
// Semua data di file ini sintetis untuk prototype.
// ============================================================================

// ── Master outlet (tabel dimensi bersama) ─────────────────────────────────────
const BI_OUTLETS = exports.BI_OUTLETS = [{
  outlet_id: 'O-KGF',
  outlet: 'Kelapa Gading Flagship',
  region: 'Jakarta',
  format: 'Retail',
  luas_m2: 820
}, {
  outlet_id: 'O-KMG',
  outlet: 'Kopi Lumbung Kemang',
  region: 'Jakarta',
  format: 'F&B',
  luas_m2: 240
}, {
  outlet_id: 'O-SNP',
  outlet: 'Senopati Store',
  region: 'Jakarta',
  format: 'Retail',
  luas_m2: 410
}, {
  outlet_id: 'O-PIM',
  outlet: 'Pondok Indah Mall',
  region: 'Jakarta',
  format: 'Retail',
  luas_m2: 650
}, {
  outlet_id: 'O-TNJ',
  outlet: 'Tunjungan Plaza',
  region: 'Surabaya',
  format: 'Retail',
  luas_m2: 560
}, {
  outlet_id: 'O-DGO',
  outlet: 'Kopi Lumbung Dago',
  region: 'Bandung',
  format: 'F&B',
  luas_m2: 190
}];
const OUTLET_BY_ID = Object.fromEntries(BI_OUTLETS.map(o => [o.outlet_id, o]));

// ── Generator data contoh (deterministik) ─────────────────────────────────────
function rng(seed) {
  let s = seed;
  return () => (s = s * 16807 % 2147483647) / 2147483647;
}
const R = rng(42);
const DAYS = 30;
const BI_TODAY = exports.BI_TODAY = '2026-11-25';
const dayList = (() => {
  const out = [];
  const end = new Date(BI_TODAY + 'T00:00:00');
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(d.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
})();
const SCALE = {
  'O-KGF': 1.6,
  'O-KMG': .7,
  'O-SNP': 1,
  'O-PIM': 1.3,
  'O-TNJ': 1.1,
  'O-DGO': .55
};
const weekend = d => [0, 6].includes(new Date(d + 'T00:00:00').getDay());
const visits = [],
  transactions = [],
  energy = [],
  attendance = [];
for (const d of dayList) {
  for (const o of BI_OUTLETS) {
    const k = SCALE[o.outlet_id] * (weekend(d) ? 1.35 : 1);
    const zones = o.format === 'F&B' ? ['Entrance', 'Order Counter', 'Dine-in'] : ['Entrance', 'Checkout', 'Fitting Room'];
    zones.forEach((z, zi) => visits.push({
      date: d,
      outlet_id: o.outlet_id,
      zona: z,
      visitors: Math.round((zi === 0 ? 900 : 380) * k * (.85 + R() * .3))
    }));
    const cats = o.format === 'F&B' ? ['Kopi', 'Non-kopi', 'Makanan'] : ['Fashion', 'Aksesoris', 'Kecantikan'];
    cats.forEach(c => {
      const trx = Math.round(70 * k * (.7 + R() * .6));
      const basket = o.format === 'F&B' ? 52000 + R() * 18000 : 210000 + R() * 120000;
      transactions.push({
        date: d,
        outlet_id: o.outlet_id,
        kategori: c,
        trx,
        revenue: Math.round(trx * basket),
        qty: Math.round(trx * (1.2 + R()))
      });
    });
    const kwh = Math.round(o.luas_m2 * (o.format === 'F&B' ? 1.15 : .62) * (.9 + R() * .25));
    energy.push({
      date: d,
      outlet_id: o.outlet_id,
      kwh,
      energy_cost: Math.round(kwh * 1699.53)
    });
    const planned = Math.round((o.format === 'F&B' ? 9 : 14) * SCALE[o.outlet_id]);
    attendance.push({
      date: d,
      outlet_id: o.outlet_id,
      staff_planned: planned,
      staff_present: Math.max(1, planned - (R() < .25 ? Math.ceil(R() * 3) : 0))
    });
  }
}
const targets = BI_OUTLETS.flatMap(o => ['2026-10', '2026-11'].map(m => ({
  month: m,
  outlet_id: o.outlet_id,
  target_revenue: Math.round(SCALE[o.outlet_id] * (o.format === 'F&B' ? 95e6 : 620e6))
})));

// ── Katalog konektor ──────────────────────────────────────────────────────────
const BI_CONNECTORS = exports.BI_CONNECTORS = [{
  key: 'esthink',
  group: 'Platform',
  name: 'ESTHINK (bawaan)',
  desc: 'Vision, import POS & KDS, CSAT. Sudah terhubung otomatis.',
  status: 'ready',
  builtin: true
}, {
  key: 'esopt',
  group: 'Platform',
  name: 'Modul ESOPT',
  desc: 'IT, Fleet, Building, Manufacturing, Healthcare. Data aset dan operasional dari ESOPT.',
  status: 'ready'
}, {
  key: 'postgres',
  group: 'Database',
  name: 'PostgreSQL',
  desc: 'Koneksi read-only. Collector disediakan lebih dulu.',
  status: 'ready'
}, {
  key: 'mysql',
  group: 'Database',
  name: 'MySQL',
  desc: 'Koneksi read-only. Collector disediakan lebih dulu.',
  status: 'ready'
}, {
  key: 'mssql',
  group: 'Database',
  name: 'SQL Server',
  desc: 'Koneksi read-only. Collector disediakan lebih dulu.',
  status: 'ready'
}, {
  key: 'file',
  group: 'Berkas',
  name: 'CSV / Excel',
  desc: 'Unggah sekali atau ambil terjadwal dari folder bersama.',
  status: 'ready'
}, {
  key: 'gsheet',
  group: 'Berkas',
  name: 'Google Sheets',
  desc: 'Menyusul.',
  status: 'soon'
}, {
  key: 'api',
  group: 'Lainnya',
  name: 'REST API',
  desc: 'Menyusul.',
  status: 'soon'
}, {
  key: 'elastic',
  group: 'Database',
  name: 'Elasticsearch',
  desc: 'Menyusul setelah database umum.',
  status: 'soon'
}, {
  key: 'mongo',
  group: 'Database',
  name: 'MongoDB',
  desc: 'Menyusul setelah database umum.',
  status: 'soon'
}];

// ── Sumber data terhubung & tabelnya ──────────────────────────────────────────
const col = (name, type, label) => ({
  name,
  type,
  label: label || name
});
const BI_TABLES = exports.BI_TABLES = {
  outlets: {
    id: 'outlets',
    source: 'src-esthink',
    name: 'outlets',
    label: 'Master outlet',
    kind: 'dimensi',
    rows: BI_OUTLETS,
    columns: [col('outlet_id', 'text'), col('outlet', 'text'), col('region', 'text'), col('format', 'text'), col('luas_m2', 'number')]
  },
  visits: {
    id: 'visits',
    source: 'src-esthink',
    name: 'kunjungan_zona_harian',
    label: 'Kunjungan per zona (Vision)',
    kind: 'fakta',
    rows: visits,
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('zona', 'text'), col('visitors', 'number')]
  },
  transactions: {
    id: 'transactions',
    source: 'src-esthink',
    name: 'transaksi_pos_harian',
    label: 'Transaksi POS (import)',
    kind: 'fakta',
    rows: transactions,
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('kategori', 'text'), col('trx', 'number'), col('revenue', 'number'), col('qty', 'number')]
  },
  energy: {
    id: 'energy',
    source: 'src-esopt-bld',
    name: 'energy_meter_daily',
    label: 'Meter energi harian',
    kind: 'fakta',
    rows: energy,
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('kwh', 'number'), col('energy_cost', 'number')]
  },
  attendance: {
    id: 'attendance',
    source: 'src-pg-hris',
    name: 'public.absensi_harian',
    label: 'Absensi staf (HRIS)',
    kind: 'fakta',
    rows: attendance,
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('staff_planned', 'number'), col('staff_present', 'number')]
  },
  targets: {
    id: 'targets',
    source: 'src-xls-target',
    name: 'Target_Penjualan.xlsx › Sheet1',
    label: 'Target penjualan bulanan',
    kind: 'fakta',
    rows: targets,
    columns: [col('month', 'text'), col('outlet_id', 'text'), col('target_revenue', 'number')]
  },
  ..._biDomainData.DOMAIN_TABLES
};
const BI_SOURCES_SEED = exports.BI_SOURCES_SEED = [{
  id: 'src-esthink',
  connector: 'esthink',
  name: 'ESTHINK (bawaan)',
  detail: 'Vision · Import POS & KDS · CSAT',
  tables: ['outlets', 'visits', 'transactions'],
  mode: 'Otomatis',
  schedule: 'Real-time / setiap import',
  lastSync: '25 Nov 2026 14:30',
  status: 'ok',
  owner: 'Sistem'
}, {
  id: 'src-esopt-bld',
  connector: 'esopt',
  name: 'ESOPT · Building',
  detail: 'Energy & Environment',
  tables: ['energy'],
  mode: 'Terjadwal',
  schedule: 'Setiap 1 jam',
  lastSync: '25 Nov 2026 14:00',
  status: 'ok',
  owner: 'Org Admin'
}, {
  id: 'src-pg-hris',
  connector: 'postgres',
  name: 'PostgreSQL · HRIS',
  detail: 'hris-db.internal:5432 / hris_prod (read-only)',
  tables: ['attendance'],
  mode: 'Terjadwal',
  schedule: 'Setiap hari 02:00',
  lastSync: '25 Nov 2026 02:00',
  status: 'ok',
  owner: 'Org Admin'
}, {
  id: 'src-xls-target',
  connector: 'file',
  name: 'Excel · Target penjualan',
  detail: 'Target_Penjualan.xlsx · diunggah 3 Nov 2026',
  tables: ['targets'],
  mode: 'Manual',
  schedule: 'Unggah ulang bila berubah',
  lastSync: '3 Nov 2026 09:12',
  status: 'warn',
  owner: 'Commercial'
}];

// ── Model data (dataset) ──────────────────────────────────────────────────────
// Dimensi: diambil dari kolom tabel atau turunan tanggal. Ukuran: agregasi kolom
// angka di satu tabel fakta. Ukuran hitung: rumus antar ukuran (rasio dihitung dari
// total, bukan rata-rata rasio).
const BI_DIMS = exports.BI_DIMS = [{
  id: 'tanggal',
  label: 'Tanggal',
  kind: 'date',
  from: 'date',
  tables: ['visits', 'transactions', 'energy', 'attendance', ..._biDomainData.DOMAIN_DAILY]
}, {
  id: 'bulan',
  label: 'Bulan',
  kind: 'date',
  from: 'month',
  tables: ['visits', 'transactions', 'energy', 'attendance', 'targets', ..._biDomainData.DOMAIN_MONTHLY]
}, {
  id: 'hari',
  label: 'Hari dalam minggu',
  kind: 'date',
  from: 'weekday',
  tables: ['visits', 'transactions', 'energy', 'attendance', ..._biDomainData.DOMAIN_DAILY]
}, {
  id: 'outlet',
  label: 'Outlet',
  kind: 'text',
  from: 'outlet',
  tables: ['visits', 'transactions', 'energy', 'attendance', 'targets']
}, {
  id: 'region',
  label: 'Region',
  kind: 'text',
  from: 'region',
  tables: ['visits', 'transactions', 'energy', 'attendance', 'targets']
}, {
  id: 'format',
  label: 'Format outlet',
  kind: 'text',
  from: 'format',
  tables: ['visits', 'transactions', 'energy', 'attendance', 'targets']
}, {
  id: 'kategori',
  label: 'Kategori produk',
  kind: 'text',
  from: 'kategori',
  tables: ['transactions']
}, {
  id: 'zona',
  label: 'Zona',
  kind: 'text',
  from: 'zona',
  tables: ['visits']
}, ..._biDomainData.DOMAIN_DIMS];
const DIM_BY_ID = Object.fromEntries(BI_DIMS.map(d => [d.id, d]));
// Drill-down: dimensi berikutnya saat satu nilai diklik dalam mode drill.
const BI_DRILL = exports.BI_DRILL = {
  region: 'outlet',
  format: 'outlet',
  outlet: 'zona',
  bulan: 'tanggal',
  ..._biDomainData.DOMAIN_DRILL
};
const BI_MEASURES_SEED = exports.BI_MEASURES_SEED = [{
  id: 'pengunjung',
  label: 'Pengunjung',
  table: 'visits',
  col: 'visitors',
  agg: 'sum',
  fmt: 'int',
  filterZone: 'Entrance'
}, {
  id: 'pendapatan',
  label: 'Pendapatan',
  table: 'transactions',
  col: 'revenue',
  agg: 'sum',
  fmt: 'idr'
}, {
  id: 'transaksi',
  label: 'Transaksi',
  table: 'transactions',
  col: 'trx',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'qty',
  label: 'Item terjual',
  table: 'transactions',
  col: 'qty',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'kwh',
  label: 'Energi (kWh)',
  table: 'energy',
  col: 'kwh',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'biaya_energi',
  label: 'Biaya energi',
  table: 'energy',
  col: 'energy_cost',
  agg: 'sum',
  fmt: 'idr'
}, {
  id: 'staf_hadir',
  label: 'Staf hadir (hari-orang)',
  table: 'attendance',
  col: 'staff_present',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'staf_rencana',
  label: 'Staf terjadwal (hari-orang)',
  table: 'attendance',
  col: 'staff_planned',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'target',
  label: 'Target pendapatan',
  table: 'targets',
  col: 'target_revenue',
  agg: 'sum',
  fmt: 'idr'
}];
const BI_CALCS_SEED = exports.BI_CALCS_SEED = [{
  id: 'konversi',
  label: 'Konversi',
  a: 'transaksi',
  op: '/',
  b: 'pengunjung',
  scale: 100,
  fmt: 'pct',
  desc: 'Transaksi ÷ Pengunjung × 100'
}, {
  id: 'rpv',
  label: 'Pendapatan per pengunjung',
  a: 'pendapatan',
  op: '/',
  b: 'pengunjung',
  scale: 1,
  fmt: 'idr',
  desc: 'Pendapatan ÷ Pengunjung'
}, {
  id: 'atv',
  label: 'Rata-rata nilai transaksi',
  a: 'pendapatan',
  op: '/',
  b: 'transaksi',
  scale: 1,
  fmt: 'idr',
  desc: 'Pendapatan ÷ Transaksi'
}, {
  id: 'energi_vs_pendapatan',
  label: 'Biaya energi / pendapatan',
  a: 'biaya_energi',
  op: '/',
  b: 'pendapatan',
  scale: 100,
  fmt: 'pct',
  desc: 'Biaya energi ÷ Pendapatan × 100'
}, {
  id: 'kehadiran',
  label: 'Kehadiran staf',
  a: 'staf_hadir',
  op: '/',
  b: 'staf_rencana',
  scale: 100,
  fmt: 'pct',
  desc: 'Staf hadir ÷ Staf terjadwal × 100'
}, {
  id: 'capaian_target',
  label: 'Capaian target',
  a: 'pendapatan',
  op: '/',
  b: 'target',
  scale: 100,
  fmt: 'pct',
  desc: 'Pendapatan ÷ Target × 100 (per bulan)'
}];
const BI_RELATIONS = exports.BI_RELATIONS = [{
  from: 'visits',
  to: 'outlets',
  key: 'outlet_id',
  card: 'N:1'
}, {
  from: 'transactions',
  to: 'outlets',
  key: 'outlet_id',
  card: 'N:1'
}, {
  from: 'energy',
  to: 'outlets',
  key: 'outlet_id',
  card: 'N:1'
}, {
  from: 'attendance',
  to: 'outlets',
  key: 'outlet_id',
  card: 'N:1'
}, {
  from: 'targets',
  to: 'outlets',
  key: 'outlet_id',
  card: 'N:1'
}];

// ── Penyimpanan lokal (prototype) ─────────────────────────────────────────────
// Kunci dibatasi per tenant aktif + akun + peran ESTHINK + outlet, dibaca dari
// window.App.state (state router: tenant, auth, support). Tanpa satu pun unsur
// wajib itu, kembali ke memori saja (load null, save no-op) — jangan menulis ke
// kunci bersama lama (esthink_bi_studio_v1) dan jangan mengimpor datanya.
const KEY = 'esthink_bi_studio_v1'; // kunci lama tanpa scope: dibiarkan utuh, tak pernah dibaca/ditulis lagi
function studioScopeKey() {
  try {
    const st = (typeof window !== 'undefined' && window.App && window.App.state) || null;
    if (!st) return null;
    const auth = st.auth || {};
    const email = String(auth.email || '').trim().toLowerCase();
    const role = String(auth.esthinkRole || auth.role || st.role || '').trim().toLowerCase();
    const support = st.support || null;
    const tenant = st.tenant || null;
    const tenantPart = String((support && (support.tenantId ?? support.tenantName)) || (tenant && (tenant.id ?? tenant.name)) || st.tenantName || (auth && auth.tenant) || '').trim();
    const outlets = Array.isArray(auth.outlets) ? auth.outlets.map(v => String(v).trim()).filter(Boolean).sort() : [];
    if (!email || !role || !tenantPart) return null;
    const enc = v => encodeURIComponent(String(v)).replace(/%/g, '-');
    return KEY + ':' + enc(tenantPart) + ':' + enc(email) + ':' + enc(role) + ':' + enc(outlets.join(','));
  } catch { return null; }
}
function loadStudio() {
  const k = studioScopeKey();
  if (!k) return null;
  try {
    const s = JSON.parse(localStorage.getItem(k) || 'null');
    if (s) return s;
  } catch {/* abaikan */}
  return null;
}
function saveStudio(state) {
  const k = studioScopeKey();
  if (!k) return;
  try {
    const clean = Object.assign({}, state);
    if (Array.isArray(clean.datasets)) clean.datasets = clean.datasets.map(d => { if (d && typeof d === 'object' && 'sourceFile' in d) { const c = Object.assign({}, d); delete c.sourceFile; return c; } return d; });
    localStorage.setItem(k, JSON.stringify(clean));
  } catch {/* abaikan */}
}

// ── Utilitas format ───────────────────────────────────────────────────────────
const nf = new Intl.NumberFormat('id-ID');
function fmtValue(v, fmt) {
  if (v == null || Number.isNaN(v)) return '—';
  if (fmt === 'idr') {
    const a = Math.abs(v);
    if (a >= 1e9) return `Rp${(v / 1e9).toFixed(2).replace('.', ',')} M`;
    if (a >= 1e6) return `Rp${(v / 1e6).toFixed(1).replace('.', ',')} jt`;
    return `Rp${nf.format(Math.round(v))}`;
  }
  if (fmt === 'pct') return `${v.toFixed(1).replace('.', ',')}%`;
  if (fmt === 'min') return `${v.toFixed(1).replace('.', ',')} mnt`;
  if (fmt === 'hari') return `${v.toFixed(1).replace('.', ',')} hari`;
  if (fmt === 'x') return `${v.toFixed(2).replace('.', ',')}×`;
  if (fmt === 'dec') return v.toFixed(2).replace('.', ',');
  return nf.format(Math.round(v));
}
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const monthLabel = m => `${BULAN[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const fmtDate = d => `${+d.slice(8, 10)} ${BULAN[+d.slice(5, 7) - 1]}`;
exports.fmtDate = fmtDate;
function dimValue(dimId, row) {
  const o = OUTLET_BY_ID[row.outlet_id] || {};
  switch (dimId) {
    case 'tanggal':
      return row.date;
    case 'bulan':
      return row.month || row.date?.slice(0, 7);
    case 'hari':
      return row.date ? String(new Date(row.date + 'T00:00:00').getDay()) : undefined;
    case 'outlet':
      return o.outlet;
    case 'region':
      return o.region;
    case 'format':
      return o.format;
    default:
      return row[dimId];
  }
}
function dimLabel(dimId, v) {
  if (v == null) return '—';
  if (dimId === 'tanggal') return fmtDate(v);
  if (dimId === 'bulan') return monthLabel(v);
  if (dimId === 'hari') return HARI[+v];
  return v;
}
const sortKey = (dimId, v) => dimId === 'hari' ? (+v + 6) % 7 : DIM_BY_ID[dimId]?.order ? String(DIM_BY_ID[dimId].order.indexOf(v) + 1).padStart(3, '0') : v;
const dimSort = dimId => (a, b) => String(sortKey(dimId, a)).localeCompare(String(sortKey(dimId, b)), 'id', {
  numeric: true
});

// ── Mesin query ───────────────────────────────────────────────────────────────
// query({ dims:[id], measures:[id], filters:{ dimId:[values] }, from, to, measureDefs, calcDefs })
// → { rows:[{ _k, [dim]:value, [measure]:number|null }], notes:[...] }
exports.dimSort = dimSort;
function runQuery({
  dims = [],
  measures = [],
  filters = {},
  from,
  to,
  measureDefs,
  calcDefs
}) {
  const mById = Object.fromEntries(measureDefs.map(m => [m.id, m]));
  const cById = Object.fromEntries(calcDefs.map(c => [c.id, c]));
  const base = new Set();
  const need = id => {
    if (mById[id]) base.add(id);else if (cById[id]) {
      need(cById[id].a);
      need(cById[id].b);
    }
  };
  measures.forEach(need);
  const groups = new Map();
  const notes = new Set();
  const fm = from?.slice(0, 7),
    tm = to?.slice(0, 7);
  for (const mid of base) {
    const m = mById[mid];
    const t = BI_TABLES[m.table];
    const usable = dims.filter(d => BI_DIMS.find(x => x.id === d)?.tables.includes(m.table));
    if (usable.length < dims.length) notes.add(`${m.label} tidak punya ${dims.filter(d => !usable.includes(d)).map(d => BI_DIMS.find(x => x.id === d)?.label).join(', ')}`);
    for (const row of t.rows) {
      if (m.filterZone && row.zona && row.zona !== m.filterZone) continue;
      if (row.date && (from && row.date < from || to && row.date > to)) continue;
      if (row.month && (fm && row.month < fm || tm && row.month > tm)) continue;
      let skip = false;
      for (const [fd, vals] of Object.entries(filters)) {
        if (!vals?.length) continue;
        if (!BI_DIMS.find(x => x.id === fd)?.tables.includes(m.table)) continue;
        if (!vals.includes(dimValue(fd, row))) {
          skip = true;
          break;
        }
      }
      if (skip) continue;
      if (usable.length < dims.length) continue;
      const key = dims.map(d => dimValue(d, row)).join('§');
      if (!groups.has(key)) groups.set(key, {
        _k: key,
        ...Object.fromEntries(dims.map(d => [d, dimValue(d, row)])),
        _acc: {}
      });
      const acc = groups.get(key)._acc;
      const v = row[m.col];
      const a = acc[mid] || (acc[mid] = {
        sum: 0,
        n: 0,
        max: -Infinity,
        min: Infinity
      });
      a.sum += v;
      a.n += 1;
      a.max = Math.max(a.max, v);
      a.min = Math.min(a.min, v);
    }
  }
  const val = (acc, id) => {
    if (mById[id]) {
      const a = acc[id];
      if (!a) return null;
      const ag = mById[id].agg;
      return ag === 'avg' ? a.sum / a.n : ag === 'count' ? a.n : ag === 'max' ? a.max : ag === 'min' ? a.min : a.sum;
    }
    const c = cById[id];
    if (!c) return null;
    const x = val(acc, c.a),
      y = val(acc, c.b);
    if (x == null || y == null) return null;
    if (c.op === '/') return y ? x / y * (c.scale || 1) : null;
    if (c.op === '-') return (x - y) * (c.scale || 1);
    if (c.op === '+') return (x + y) * (c.scale || 1);
    if (c.op === '*') return x * y * (c.scale || 1);
    return null;
  };
  const rows = [...groups.values()].map(g => {
    const r = {
      _k: g._k
    };
    dims.forEach(d => {
      r[d] = g[d];
    });
    measures.forEach(id => {
      r[id] = val(g._acc, id);
    });
    return r;
  });
  if (dims[0]) {
    const by = dimSort(dims[0]);
    rows.sort((a, b) => by(a[dims[0]], b[dims[0]]));
  }
  return {
    rows,
    notes: [...notes]
  };
}
function distinctValues(dimId) {
  const set = new Set();
  const d = BI_DIMS.find(x => x.id === dimId);
  for (const tid of d?.tables || []) for (const r of BI_TABLES[tid].rows) {
    const v = dimValue(dimId, r);
    if (v != null) set.add(v);
  }
  return [...set].sort(dimSort(dimId));
}

// ── Jenis visual ──────────────────────────────────────────────────────────────
// wells: axis (dimensi utama), legend (dimensi kedua), values (ukuran)
const BI_VISUALS = exports.BI_VISUALS = [{
  id: 'kpi',
  label: 'Kartu KPI',
  wells: {
    axis: 0,
    legend: 0,
    values: 1
  }
}, {
  id: 'bar',
  label: 'Batang',
  wells: {
    axis: 1,
    legend: 1,
    values: 3
  }
}, {
  id: 'hbar',
  label: 'Batang horizontal',
  wells: {
    axis: 1,
    legend: 0,
    values: 2
  }
}, {
  id: 'stacked',
  label: 'Batang bertumpuk',
  wells: {
    axis: 1,
    legend: 1,
    values: 3
  }
}, {
  id: 'line',
  label: 'Garis',
  wells: {
    axis: 1,
    legend: 1,
    values: 3
  }
}, {
  id: 'area',
  label: 'Area',
  wells: {
    axis: 1,
    legend: 1,
    values: 2
  }
}, {
  id: 'combo',
  label: 'Kombinasi batang + garis',
  wells: {
    axis: 1,
    legend: 0,
    values: 2
  }
}, {
  id: 'donut',
  label: 'Donat',
  wells: {
    axis: 1,
    legend: 0,
    values: 1
  }
}, {
  id: 'scatter',
  label: 'Sebaran (scatter)',
  wells: {
    axis: 1,
    legend: 0,
    values: 2
  }
}, {
  id: 'table',
  label: 'Tabel',
  wells: {
    axis: 2,
    legend: 0,
    values: 6
  }
}, {
  id: 'matrix',
  label: 'Matriks (pivot)',
  wells: {
    axis: 1,
    legend: 1,
    values: 1
  }
}, {
  id: 'heatmap',
  label: 'Peta panas',
  wells: {
    axis: 1,
    legend: 1,
    values: 1
  }
}, {
  id: 'gauge',
  label: 'Gauge (nilai terhadap batas)',
  wells: {
    axis: 0,
    legend: 0,
    values: 1
  }
}, {
  id: 'funnel',
  label: 'Funnel (corong)',
  wells: {
    axis: 1,
    legend: 0,
    values: 5
  }
}, {
  id: 'denah',
  label: 'Denah zona (skematis)',
  wells: {
    axis: 1,
    legend: 0,
    values: 1
  }
}, {
  id: 'text',
  label: 'Teks / catatan',
  wells: {
    axis: 0,
    legend: 0,
    values: 0
  }
}];
// Visual tanpa sumbu: satu angka (atau beberapa ukuran) untuk seluruh filter.
const NO_AXIS_NEEDED = exports.NO_AXIS_NEEDED = ['kpi', 'gauge', 'text', 'table', 'funnel'];

// ── Dashboard & report contoh ─────────────────────────────────────────────────
let _n = 0;
const uid = p => `${p}-${Date.now().toString(36)}-${(++_n).toString(36)}`;
exports.uid = uid;
const V = (type, title, axis, values, legend = [], w = 6, h = 2, extra = {}) => ({
  id: uid('v'),
  type,
  title,
  axis,
  legend,
  values,
  w,
  h,
  filters: {},
  sort: 'none',
  topN: 0,
  labels: false,
  ...extra
});
function seedDashboards() {
  return [{
    id: 'dash-kinerja',
    name: 'Kinerja Outlet · Retail & F&B',
    kind: 'template',
    domain: 'Retail & F&B',
    dataset: 'ds-kinerja',
    owner: 'Estrada (template)',
    updated: '25 Nov 2026',
    share: {
      roles: ['Organization Admin', 'Outlet Manager', 'Operations', 'Commercial', 'Executive Viewer']
    },
    schedule: null,
    slicers: ['outlet', 'tanggal'],
    visuals: [V('kpi', 'Pendapatan', [], ['pendapatan'], [], 3, 1), V('kpi', 'Pengunjung', [], ['pengunjung'], [], 3, 1), V('kpi', 'Konversi', [], ['konversi'], [], 3, 1), V('kpi', 'Capaian target', [], ['capaian_target'], [], 3, 1), V('combo', 'Pengunjung vs konversi per hari', ['tanggal'], ['pengunjung', 'konversi'], [], 8, 2), V('donut', 'Pendapatan per kategori', ['kategori'], ['pendapatan'], [], 4, 2), V('hbar', 'Pendapatan per outlet', ['outlet'], ['pendapatan'], [], 6, 2, {
      sort: 'desc'
    }), V('table', 'Ringkasan per outlet', ['outlet'], ['pengunjung', 'transaksi', 'konversi', 'pendapatan', 'capaian_target'], [], 6, 2, {
      sort: 'desc'
    })]
  }, {
    id: 'dash-energi',
    name: 'Energi vs Pendapatan · Building × Retail',
    kind: 'template',
    domain: 'Building (Wave 2)',
    dataset: 'ds-kinerja',
    owner: 'Estrada (template)',
    updated: '25 Nov 2026',
    share: {
      roles: ['Organization Admin', 'Operations', 'Executive Viewer']
    },
    schedule: {
      freq: 'Mingguan',
      day: 'Senin',
      time: '07:00',
      to: ['ops@contoh.co.id']
    },
    slicers: ['outlet', 'tanggal', 'region'],
    visuals: [V('kpi', 'Biaya energi', [], ['biaya_energi'], [], 4, 1), V('kpi', 'Biaya energi / pendapatan', [], ['energi_vs_pendapatan'], [], 4, 1), V('kpi', 'Energi (kWh)', [], ['kwh'], [], 4, 1), V('scatter', 'Pendapatan vs biaya energi per outlet', ['outlet'], ['pendapatan', 'biaya_energi'], [], 6, 2), V('bar', 'Biaya energi / pendapatan per outlet', ['outlet'], ['energi_vs_pendapatan'], [], 6, 2, {
      sort: 'desc',
      alert: {
        op: '>',
        value: 2.5
      }
    }), V('heatmap', 'kWh per outlet per hari', ['outlet'], ['kwh'], ['hari'], 12, 2)]
  }, {
    id: 'dash-staf',
    name: 'Kehadiran Staf × Konversi',
    kind: 'custom',
    domain: 'Retail & F&B',
    dataset: 'ds-kinerja',
    owner: 'Citra Lestari',
    updated: '24 Nov 2026',
    share: {
      roles: ['Organization Admin', 'Operations']
    },
    schedule: null,
    slicers: ['outlet', 'tanggal'],
    visuals: [V('line', 'Kehadiran staf vs konversi', ['tanggal'], ['kehadiran', 'konversi'], [], 8, 2), V('kpi', 'Kehadiran staf', [], ['kehadiran'], [], 4, 1), V('kpi', 'Rata-rata nilai transaksi', [], ['atv'], [], 4, 1), V('matrix', 'Konversi per outlet × hari', ['outlet'], ['konversi'], ['hari'], 12, 2)]
  }];
}
// Template domain v3.0 sekarang berupa dashboard sungguhan (lihat biDomainData.js),
// jadi tidak ada lagi kartu "Menunggu".
const BI_DOMAIN_TEMPLATES = exports.BI_DOMAIN_TEMPLATES = [];
const BI_DOMAINS = exports.BI_DOMAINS = ['Retail & F&B', 'Healthcare', 'Manufacturing', 'Building', 'Business Health'];
/** Domain sebuah dashboard, dipakai galeri dan menu Intelligence ("Building (Wave 2)" → "Building"). */
const dashDomain = d => BI_DOMAINS.find(x => String(d?.domain || '').startsWith(x)) || 'Retail & F&B';
/** Dashboard yang ditampilkan di menu Intelligence: ditandai `pinned` dan sudah terbit (bukan draf). */
exports.dashDomain = dashDomain;
const pinnedDashboards = st => (st?.dashboards || []).filter(d => d.pinned && d.status !== 'Draf');
exports.pinnedDashboards = pinnedDashboards;
function seedStudio() {
  return {
    sources: [...BI_SOURCES_SEED, ..._biDomainData.DOMAIN_SOURCES],
    datasets: [{
      id: 'ds-kinerja',
      name: 'Kinerja Outlet',
      domain: 'Retail & F&B',
      siteDim: 'outlet',
      range: {
        from: '2026-11-01',
        to: '2026-11-25'
      },
      version: 3,
      status: 'Terbit',
      updated: '24 Nov 2026',
      owner: 'Org Admin',
      tables: ['outlets', 'visits', 'transactions', 'energy', 'attendance', 'targets'],
      rls: true
    }, ..._biDomainData.DOMAIN_DATASETS],
    measures: [...BI_MEASURES_SEED, ..._biDomainData.DOMAIN_MEASURES],
    calcs: [...BI_CALCS_SEED, ..._biDomainData.DOMAIN_CALCS],
    dashboards: [...seedDashboards(), ...(0, _biDomainData.domainDashboards)()]
  };
}
/** State lama di localStorage dilengkapi bawaan baru (model, ukuran, template domain) tanpa menimpa buatan pengguna. */
function mergeSeed(state) {
  if (!state) return null;
  const seed = seedStudio();
  const add = (cur = [], base) => [...cur, ...base.filter(b => !cur.some(c => c.id === b.id))];
  return {
    ...state,
    sources: add(state.sources, seed.sources),
    datasets: add((state.datasets || []).map(d => ({
      ...seed.datasets.find(x => x.id === d.id),
      ...d
    })), seed.datasets),
    measures: add(state.measures, seed.measures),
    calcs: add(state.calcs, seed.calcs),
    dashboards: add(state.dashboards, seed.dashboards)
  };
}

// ── Field per model data ──────────────────────────────────────────────────────
// Report hanya menawarkan dimensi & ukuran dari tabel di model yang dipakainya.
function fieldsOf(ds, measureDefs, calcDefs) {
  const tables = ds?.tables || [];
  const ms = measureDefs.filter(m => tables.includes(m.table));
  const ok = new Set(ms.map(m => m.id));
  const cById = Object.fromEntries(calcDefs.map(c => [c.id, c]));
  const inDs = (id, depth = 0) => ok.has(id) || depth < 6 && !!cById[id] && inDs(cById[id].a, depth + 1) && inDs(cById[id].b, depth + 1);
  return {
    dims: BI_DIMS.filter(d => d.tables.some(t => tables.includes(t))),
    measures: ms,
    calcs: calcDefs.filter(c => inDs(c.id))
  };
}
/** Tabel yang dipakai sebuah ukuran/ukuran hitung (untuk mengecek dimensi yang bisa memecahnya). */
function tablesOfMeasure(id, measureDefs, calcDefs, depth = 0) {
  const m = measureDefs.find(x => x.id === id);
  if (m) return [m.table];
  const c = calcDefs.find(x => x.id === id);
  if (!c || depth > 6) return [];
  return [...new Set([...tablesOfMeasure(c.a, measureDefs, calcDefs, depth + 1), ...tablesOfMeasure(c.b, measureDefs, calcDefs, depth + 1)])];
}

// ── Insight otomatis (pengganti AI untuk prototype) ───────────────────────────
function insightFor(visual, rows, measureDefs, calcDefs) {
  const all = [...measureDefs, ...calcDefs];
  const m = all.find(x => x.id === visual.values[0]);
  const dim = ['gauge', 'kpi'].includes(visual.type) ? null : visual.axis[0];
  if (!m || !rows.length) return null;
  if (!dim) return `${m.label} pada rentang terpilih: ${fmtValue(rows[0][m.id], m.fmt)}.`;
  const vals = rows.filter(r => r[m.id] != null);
  if (!vals.length) return null;
  const hi = vals.reduce((a, b) => b[m.id] > a[m.id] ? b : a),
    lo = vals.reduce((a, b) => b[m.id] < a[m.id] ? b : a);
  const avg = vals.reduce((s, r) => s + r[m.id], 0) / vals.length;
  return `${m.label} tertinggi di ${dimLabel(dim, hi[dim])} (${fmtValue(hi[m.id], m.fmt)}) dan terendah di ${dimLabel(dim, lo[dim])} (${fmtValue(lo[m.id], m.fmt)}). Rata-rata ${fmtValue(avg, m.fmt)}.`;
}
});
