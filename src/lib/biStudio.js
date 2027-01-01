esp.define("lib/biStudio.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.dashDomain = exports.NO_AXIS_NEEDED = exports.BI_VISUALS = exports.BI_TODAY = exports.BI_TABLES = exports.BI_SOURCES_SEED = exports.BI_RELATIONS = exports.BI_OUTLETS = exports.BI_MEASURES_SEED = exports.BI_DRILL = exports.BI_DOMAIN_TEMPLATES = exports.BI_DOMAINS = exports.BI_DIMS = exports.BI_CONNECTORS = exports.BI_CALCS_SEED = void 0;
exports.PREP_MIN_WIDTH = 1024;
exports.PREP_WIDTH_HINT = 'Untuk menyusun alur di Data Preparation, gunakan layar dengan lebar minimal ' + exports.PREP_MIN_WIDTH + ' px.';
exports.dimLabel = dimLabel;
// Cara hitung angka dasar, dipakai Model Data dan Metric Builder.
exports.MEASURE_AGGS = [['sum', 'Dijumlahkan'], ['avg', 'Dirata-rata'], ['max', 'Nilai terbesar'], ['min', 'Nilai terkecil'], ['count', 'Dihitung barisnya']];
// Pilihan jadwal dan cache sumber, dipakai wizard sumber dan Model Data.
exports.GSHEET_ACCESS_MODES = [['service-account', 'Akun layanan (service account)'], ['oauth', 'Akun Google (OAuth)']];
exports.GSHEET_SERVICE_ACCOUNT = 'esthink-reader@esthink-analytics.iam.gserviceaccount.com';
exports.GSHEET_SAMPLE_ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
exports.GSHEET_SAMPLE = {
  id: exports.GSHEET_SAMPLE_ID,
  url: 'https://docs.google.com/spreadsheets/d/' + exports.GSHEET_SAMPLE_ID + '/edit',
  title: 'Target Penjualan 2027',
  tabs: [{
    name: 'Penjualan_Harian',
    rows: 1240,
    cols: 8,
    headers: ['tanggal', 'outlet_id', 'kategori', 'trx', 'revenue', 'qty', 'region', 'format']
  }, {
    name: 'Target_Outlet',
    rows: 36,
    cols: 4,
    headers: ['bulan', 'outlet_id', 'target_revenue', 'region']
  }, {
    name: 'Master_Produk',
    rows: 128,
    cols: 6,
    headers: ['sku', 'produk', 'kategori', 'harga', 'aktif', 'supplier']
  }]
};
exports.GSHEET_TEST_OPTIONS = [['ok', 'Berhasil'], ['unshared', 'Belum dibagikan ke akun'], ['notfound', 'Spreadsheet tidak ditemukan'], ['quota', 'Kuota API terlampaui']];
exports.GSHEET_TEST_RESULT = {
  ok: ['ok', 'Terhubung · spreadsheet terbaca (read-only)'],
  unshared: ['fail', 'Akses ditolak (403) · belum ada izin baca. Bagikan spreadsheet ke akun layanan sebagai Viewer, atau hubungkan ulang akun Google.'],
  notfound: ['fail', 'Spreadsheet tidak ditemukan (404) · periksa tautan atau ID spreadsheet.'],
  quota: ['fail', 'Kuota Google Sheets API terlampaui (429) · coba lagi setelah beberapa menit.']
};
function parseSpreadsheetId(input) {
  const raw = String(input == null ? '' : input).trim();
  if (!raw) return '';
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(raw);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{20,}$/.test(raw) ? raw : '';
}
exports.parseSpreadsheetId = parseSpreadsheetId;

// ── REST API simulasi read-only ───────────────────────────────────────────────
// Data dan aturan REST ada di sini; wizard dan halaman hanya membacanya.
// Tidak ada request HTTP nyata dan nilai rahasia tidak pernah disimpan.
exports.REST_AUTH_MODES = [['api-key', 'API Key'], ['bearer', 'Bearer token']];
exports.REST_PAGINATION_MODES = [['none', 'Tanpa paginasi'], ['page', 'Nomor halaman'], ['offset', 'Offset & limit'], ['cursor', 'Cursor']];
exports.COLUMN_TYPES = [['text', 'Teks'], ['number', 'Angka'], ['date', 'Tanggal']];
exports.REST_TEST_OPTIONS = [['ok', 'Berhasil'], ['unauthorized', 'Autentikasi ditolak (401)'], ['forbidden', 'Akses ditolak (403)'], ['notfound', 'Endpoint tidak ditemukan (404)'], ['timeout', 'Timeout'], ['ratelimit', 'Batas permintaan (429)'], ['cors', 'Diblokir CORS di browser']];
exports.REST_PREVIEW_OPTIONS = [['ok', 'Berhasil'], ['empty', 'Data kosong'], ['cors', 'Diblokir CORS'], ['error', 'Server gagal (500)']];
exports.REST_TEST_RESULT = {
  ok: ['ok', 'Terhubung · endpoint HTTPS GET terbaca (read-only, simulasi).'],
  unauthorized: ['fail', 'Autentikasi ditolak (401) · periksa API Key atau Bearer token (simulasi).'],
  forbidden: ['fail', 'Akses ditolak (403) · kredensial tidak punya izin baca (simulasi).'],
  notfound: ['fail', 'Endpoint tidak ditemukan (404) · periksa URL (simulasi).'],
  timeout: ['fail', 'Tes koneksi timeout setelah 30 detik (simulasi).'],
  ratelimit: ['fail', 'Batas permintaan API terlampaui (429) · coba lagi nanti (simulasi).'],
  cors: ['fail', 'Diblokir CORS · browser menolak respons lintas domain. Server harus mengizinkan origin ini atau gunakan backend; prototipe tidak membuat proxy (simulasi).']
};
exports.restPreviewResult = (sim, root) => {
  const label = String(root || 'data');
  if (sim === 'empty') return { state: 'empty', message: 'Respons berhasil (200) tetapi daftar data pada root "' + label + '" kosong. Periksa parameter kueri, root data, atau filter endpoint.' };
  if (sim === 'cors') return { state: 'error', message: 'Diblokir CORS: browser menolak membaca respons lintas domain karena header Access-Control-Allow-Origin tidak mengizinkan origin ini. Prototipe tidak membuat proxy; minta server mengizinkan origin atau sediakan backend pembaca di implementasi nyata (simulasi).' };
  if (sim === 'error') return { state: 'error', message: 'Gagal memuat pratinjau: server mengembalikan status 500. Periksa endpoint lalu coba lagi (simulasi).' };
  return { state: 'ready', message: '' };
};
const REST_SAMPLE_RECORDS = [{
  id: 'ORD-20261124-01', tanggal: '2026-11-24', outlet_id: 'O-KGF', kanal: 'web', status: 'selesai', jumlah: 1250000, item: 14, pelanggan: { kota: 'Jakarta' }
}, {
  id: 'ORD-20261124-02', tanggal: '2026-11-24', outlet_id: 'O-KMG', kanal: 'aplikasi', status: 'selesai', jumlah: 640000, item: 7, pelanggan: { kota: 'Jakarta' }
}, {
  id: 'ORD-20261124-03', tanggal: '2026-11-24', outlet_id: 'O-SNP', kanal: 'web', status: 'batal', jumlah: 310000, item: 3, pelanggan: { kota: 'Jakarta' }
}, {
  id: 'ORD-20261125-01', tanggal: '2026-11-25', outlet_id: 'O-PIM', kanal: 'web', status: 'selesai', jumlah: 980000, item: 11, pelanggan: { kota: 'Jakarta' }
}, {
  id: 'ORD-20261125-02', tanggal: '2026-11-25', outlet_id: 'O-TNJ', kanal: 'aplikasi', status: 'selesai', jumlah: 720000, item: 9, pelanggan: { kota: 'Surabaya' }
}, {
  id: 'ORD-20261125-03', tanggal: '2026-11-25', outlet_id: 'O-DGO', kanal: 'web', status: 'selesai', jumlah: 410000, item: 5, pelanggan: { kota: 'Bandung' }
}];
exports.REST_SAMPLE_RESPONSE = {
  data: REST_SAMPLE_RECORDS,
  meta: { page: 1, per_page: 100, total: REST_SAMPLE_RECORDS.length, next_page: 2 }
};
exports.REST_SAMPLE = {
  url: 'https://api.perusahaan.co.id/v1/orders?updated_since=2026-11-25',
  authMode: 'api-key', header: 'X-API-Key', secret: 'kunci-contoh-simulasi',
  params: [{ key: 'updated_since', value: '2026-11-25' }],
  headers: [{ key: 'Accept', value: 'application/json' }, { key: 'X-Request-Source', value: 'esthink-studio' }],
  pagination: { mode: 'page', pageParam: 'page', sizeParam: 'per_page', pageSize: 100 },
  root: 'data', table: 'orders', records: REST_SAMPLE_RECORDS
};
exports.REST_DEFAULT_MAPPING = [
  { path: 'id', name: 'id', type: 'text', include: true },
  { path: 'tanggal', name: 'tanggal', type: 'date', include: true },
  { path: 'outlet_id', name: 'outlet_id', type: 'text', include: true },
  { path: 'kanal', name: 'kanal', type: 'text', include: true },
  { path: 'status', name: 'status', type: 'text', include: true },
  { path: 'jumlah', name: 'jumlah', type: 'number', include: true },
  { path: 'item', name: 'item', type: 'number', include: true },
  { path: 'pelanggan.kota', name: 'kota', type: 'text', include: true }
];
function restPathValue(obj, path) {
  return String(path == null ? '' : path).split('.').reduce((cur, part) => (cur != null && typeof cur === 'object' ? cur[part] : undefined), obj);
}
exports.restDefaultMapping = () => (exports.REST_DEFAULT_MAPPING || []).map(x => Object.assign({}, x));
/** Pemetaan kolom untuk form edit: field yang tidak dipakai tetap tampil dengan include false. */
exports.restMappingForEdit = source => {
  const saved = Array.isArray(source && source.restMapping) ? source.restMapping : null;
  if (!saved) return exports.restDefaultMapping();
  const byPath = new Map();
  saved.forEach(item => {
    if (item && item.path != null) byPath.set(String(item.path), item);
  });
  const out = exports.REST_DEFAULT_MAPPING.map(def => {
    const hit = byPath.get(String(def.path));
    if (!hit) return Object.assign({}, def, { include: false });
    byPath.delete(String(def.path));
    return {
      path: def.path,
      name: String(hit.name == null ? def.name : hit.name).trim() || def.name,
      type: hit.type === 'number' || hit.type === 'date' ? hit.type : 'text',
      include: true
    };
  });
  byPath.forEach(item => {
    if (!item || item.path == null) return;
    out.push({
      path: String(item.path),
      name: String(item.name == null ? '' : item.name).trim() || String(item.path),
      type: item.type === 'number' || item.type === 'date' ? item.type : 'text',
      include: true
    });
  });
  return out;
};
exports.restValueAt = restPathValue;
function restParsePairs(text) {
  const out = [];
  String(text == null ? '' : text).split(/\r?\n/).forEach(line => {
    const s = line.trim();
    if (!s || s.charAt(0) === '#') return;
    const i = s.search(/[=:]/);
    if (i < 1) return;
    const key = s.slice(0, i).trim(), value = s.slice(i + 1).trim();
    if (key) out.push({ key, value });
  });
  return out;
}
exports.restParsePairs = restParsePairs;
exports.restPairLines = list => (list || []).map(x => x.key + '=' + (x.value == null ? '' : x.value)).join('\n');
function restSensitiveKey(key) {
  const k = String(key || '').trim().toLowerCase();
  return ['authorization', 'cookie', 'set-cookie', 'proxy-authorization'].indexOf(k) >= 0 || /(api[-_ ]?key|token|secret|password|passwd|session)/.test(k);
}
exports.restSensitiveKey = restSensitiveKey;
exports.restSafePairs = list => (list || []).filter(x => x && String(x.key || '').trim() && !restSensitiveKey(x.key))
  .map(x => ({ key: String(x.key).trim(), value: String(x.value == null ? '' : x.value) }));
exports.restEndpointUrl = raw => {
  try {
    const u = new URL(String(raw == null ? '' : raw).trim());
    return u.protocol === 'https:' && u.hostname ? u.origin + u.pathname.replace(/\/+$/, '') || (u.origin + u.pathname) : '';
  } catch (e) { return ''; }
};
exports.restSourceDetail = raw => {
  const base = exports.restEndpointUrl(raw);
  return (base || String(raw == null ? '' : raw).trim()) + ' · REST API (simulasi, read-only)';
};
exports.restValidate = f => {
  const raw = String((f && f.restUrl) || '').trim();
  if (!raw) return 'Endpoint HTTPS wajib diisi.';
  let u;
  try { u = new URL(raw); } catch (e) { return 'Endpoint tidak valid. Gunakan URL HTTPS lengkap.'; }
  if (u.protocol !== 'https:') return 'Endpoint wajib memakai HTTPS (metode GET).';
  if (!u.hostname) return 'Endpoint tidak valid: host wajib diisi.';
  const mode = f.restAuthMode === 'bearer' ? 'bearer' : 'api-key';
  if (mode === 'api-key' && !String(f.restHeader || '').trim()) return 'Nama header API Key wajib diisi.';
  if (!String(f.restSecret || '').trim()) return (mode === 'bearer' ? 'Bearer token' : 'API Key') + ' dummy wajib diisi (tidak disimpan).';
  const p = String(f.restPagination || 'page');
  if (!exports.REST_PAGINATION_MODES.some(x => x[0] === p)) return 'Jenis paginasi tidak dikenal.';
  if (p !== 'none') {
    if (!String(f.restPageParam || '').trim()) return 'Nama parameter halaman/cursor wajib diisi.';
    const size = Number(f.restPageSize);
    if (!Number.isFinite(size) || size < 1 || Math.floor(size) !== size) return 'Ukuran halaman minimal 1.';
  }
  return '';
};
exports.restMappingError = map => {
  const list = (map || []).filter(x => x && x.include !== false);
  if (!list.length) return 'Pilih minimal satu kolom untuk dipetakan.';
  if (list.some(x => !String(x.name || '').trim())) return 'Nama kolom tidak boleh kosong.';
  const names = list.map(x => String(x.name).trim());
  if (new Set(names).size !== names.length) return 'Nama kolom harus unik.';
  if (list.some(x => ['text', 'number', 'date'].indexOf(x.type) < 0)) return 'Tipe kolom tidak dikenal.';
  return '';
};
function restMappingColumns(map) {
  if (exports.restMappingError(map)) return [];
  return (map || []).filter(x => x && x.include !== false).map(x => ({ path: String(x.path || ''), name: String(x.name).trim(), label: String(x.name).trim(), type: x.type }));
}
function restRowsForMapping(map, records) {
  const cols = restMappingColumns(map);
  const list = Array.isArray(records) ? records : ((exports.REST_SAMPLE && exports.REST_SAMPLE.records) || []);
  const dateCol = cols.find(c => c.type === 'date');
  return list.map(rec => {
    const row = {};
    cols.forEach(c => { const v = restPathValue(rec, c.path); row[c.name] = v == null ? '' : v; });
    // Dimensi Tanggal/Bulan/Hari Question membaca properti date; kolom tanggal bisa bernama lain.
    if (dateCol && row[dateCol.name] != null && dateCol.name !== 'date') row.date = row[dateCol.name];
    return row;
  });
}
exports.restPreviewTable = map => {
  const cols = restMappingColumns(map);
  return { columns: cols.map(c => ({ name: c.name, type: c.type })), rows: restRowsForMapping(map) };
};
function restTableFromSource(source) {
  if (!source || source.connector !== 'api') return null;
  const map = source.restMapping || exports.REST_DEFAULT_MAPPING;
  const cols = restMappingColumns(map);
  if (!cols.length) return null;
  const slug = String(source.restTableName || 'data').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'data';
  const id = source.restTableId || ('rest_' + slug);
  return {
    id, source: source.id, name: source.restTableName || 'data',
    label: source.name + ' · ' + (source.restTableName || 'data'),
    kind: 'fakta', rows: restRowsForMapping(map), columns: cols, restSimulated: true
  };
}
exports.restTableForSource = restTableFromSource;
function restEnsureTable(source) {
  const t = restTableFromSource(source);
  if (!t) return null;
  BI_TABLES[t.id] = t;
  if (typeof BI_DIMS !== 'undefined' && Array.isArray(BI_DIMS)) {
    const names = t.columns.map(c => String(c.name).toLowerCase());
    const hasDate = t.columns.some(c => c.type === 'date');
    BI_DIMS.forEach(d => {
      const ok = (d.id === 'outlet' && names.indexOf('outlet_id') >= 0)
        || ((d.id === 'tanggal' || d.id === 'bulan' || d.id === 'hari') && hasDate)
        || (d.from && ['tanggal', 'bulan', 'hari', 'outlet'].indexOf(d.id) < 0 && names.indexOf(String(d.from).toLowerCase()) >= 0);
      if (ok && Array.isArray(d.tables) && d.tables.indexOf(t.id) < 0) d.tables.push(t.id);
    });
  }
  return t;
}
exports.restEnsureTable = restEnsureTable;

function isFileLikeConnector(key) {
  const k = String(key == null ? '' : key).toLowerCase();
  return k === 'file' || k === 'gsheet';
}
exports.isFileLikeConnector = isFileLikeConnector;
function isScheduleOnlyConnector(key) {
  const k = String(key == null ? '' : key).toLowerCase();
  return isFileLikeConnector(k) || k === 'api';
}
exports.isScheduleOnlyConnector = isScheduleOnlyConnector;
exports.SYNC_OPTIONS = ['Setiap 15 menit', 'Setiap 1 jam', 'Setiap hari 02:00', 'Setiap Senin 02:00'];
exports.FREQ_OPTIONS = ['Harian', 'Mingguan', 'Bulanan']; // jadwal kirim laporan dan dashboard
exports.CACHE_OPTIONS = [[60, '60 detik'], [300, '5 menit'], [900, '15 menit']];
exports.dimSort = void 0;
exports.normOutletKey = normOutletKey;
exports.studioScopeKey = studioScopeKey;
exports.clonePlain = clonePlain;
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
var _intelFilter = require("./intelFilter.js");
exports.DEFAULT_RANGE = _biDomainData.DEFAULT_RANGE;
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
  desc: 'Unggah berkas CSV atau Excel; tiap unggahan menjadi versi baru.',
  status: 'ready'
}, {
  key: 'gsheet',
  group: 'Berkas',
  name: 'Google Sheets',
  desc: 'Baca spreadsheet lewat Google Sheets API. Pilih tab sebagai tabel; sinkron terjadwal atau manual.',
  status: 'ready'
}, {
  key: 'api',
  group: 'Lainnya',
  name: 'REST API',
  desc: 'Sumber read-only simulasi: endpoint HTTPS GET, API Key/Bearer, paginasi, pratinjau JSON, dan pemetaan kolom.',
  status: 'ready'
}, {
  key: 'elastic',
  group: 'Database',
  name: 'Elasticsearch',
  desc: 'Menyusul setelah database umum.',
  status: 'soon'
}];
// Jenis Database yang belum aktif; hanya tampil sebagai pilihan nonaktif di wizard sumber.
exports.DB_TYPE_SOON = [{
  key: 'mongo',
  name: 'MongoDB',
  desc: 'Menyusul setelah database umum.'
}];

// ── Sumber data terhubung & tabelnya ──────────────────────────────────────────
function gsheetSeedSources() {
  const tabs = exports.GSHEET_SAMPLE.tabs.slice(0, 2).map(t => ({
    name: t.name, rows: t.rows, cols: t.cols, headers: t.headers.slice()
  }));
  const total = tabs.reduce((sum, t) => sum + t.rows, 0);
  return [{
    id: 'src-gsheet-target',
    connector: 'gsheet',
    name: 'Google Sheets · Target 2027',
    detail: exports.GSHEET_SAMPLE.title + ' · ' + tabs.length + ' tab · ' + total.toLocaleString('id-ID') + ' baris',
    tables: tabs.map(t => t.name),
    mode: 'Terjadwal',
    schedule: 'Setiap hari 02:00',
    lastSync: '25 Nov 2026 06:00',
    status: 'ok',
    owner: 'Commercial',
    spreadsheetId: exports.GSHEET_SAMPLE.id,
    spreadsheetUrl: exports.GSHEET_SAMPLE.url,
    spreadsheetTitle: exports.GSHEET_SAMPLE.title,
    accessMode: 'service-account',
    serviceAccount: exports.GSHEET_SERVICE_ACCOUNT,
    gsheetTabs: tabs
  }];
}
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
    rows: _biDomainData.withHistory(visits),
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('zona', 'text'), col('visitors', 'number')]
  },
  transactions: {
    id: 'transactions',
    source: 'src-esthink',
    name: 'transaksi_pos_harian',
    label: 'Transaksi POS (import)',
    kind: 'fakta',
    // Tunjungan Plaza turun di November: cerita demo "pendapatan turun, cari penyebabnya".
    rows: _biDomainData.withHistory(transactions, r => r.outlet_id === 'O-TNJ' ? { trx: 1.45, revenue: 1.45, qty: 1.45 } : null),
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('kategori', 'text'), col('trx', 'number', 'transaksi'), col('revenue', 'number'), col('qty', 'number')]
  },
  energy: {
    id: 'energy',
    source: 'src-esopt-bld',
    name: 'energy_meter_daily',
    label: 'Meter energi harian',
    kind: 'fakta',
    rows: _biDomainData.withHistory(energy),
    columns: [col('date', 'date'), col('outlet_id', 'text'), col('kwh', 'number'), col('energy_cost', 'number')]
  },
  attendance: {
    id: 'attendance',
    source: 'src-pg-hris',
    name: 'public.absensi_harian',
    label: 'Absensi staf (HRIS)',
    kind: 'fakta',
    rows: _biDomainData.withHistory(attendance),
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
  detail: 'Target_Penjualan.xlsx · 1.240 baris',
  tables: ['targets'],
  mode: 'Manual',
  schedule: 'Unggah ulang bila berubah',
  lastSync: '3 Nov 2026 09:12',
  status: 'warn',
  owner: 'Commercial',
  activeVersionId: 'v2',
  fileName: 'Target_Penjualan.xlsx',
  rowCount: 1240,
  sha256: '9f2c4a7d1e6b8035c1f9a2d4e7b6038a5c2e9f1d4a7b8c3e6f2d9a1b4c7e8f3a',
  schemaFingerprint: 'k7m2p9',
  versions: [{
    id: 'v1',
    versionId: 'ver-1',
    uploadedAt: '1 Okt 2026 10:05',
    uploadedAtIso: '2026-10-01T03:05:00.000Z',
    uploadedBy: 'commercial@kri.test',
    fileName: 'Target_Penjualan_2026.xlsx',
    size: 168960,
    sha256: '4b8e1c6d2f9a7035e1d4c7b0a3f6e9d2c5b8a1f4e7d0c3b6a9f2e5d8c1b4a7f0',
    rowCount: 1180,
    schemaFingerprint: 'k7m2p9',
    validation: { total: 1204, valid: 1180, rejected: 24 },
    status: 'archived',
    headers: ['bulan', 'outlet', 'target'],
    previewRows: [['Okt 2026', 'O-KGF', '125000000'], ['Okt 2026', 'O-KMG', '89000000']],
    failedRows: [{ line: 18, reason: 'Nilai bukan angka pada kolom target: n/a', vals: ['Nov 2026', 'O-KGF', 'n/a'] }]
  }, {
    id: 'v2',
    versionId: 'ver-2',
    uploadedAt: '3 Nov 2026 09:12',
    uploadedAtIso: '2026-11-03T02:12:00.000Z',
    uploadedBy: 'commercial@kri.test',
    fileName: 'Target_Penjualan.xlsx',
    size: 176128,
    sha256: '9f2c4a7d1e6b8035c1f9a2d4e7b6038a5c2e9f1d4a7b8c3e6f2d9a1b4c7e8f3a',
    rowCount: 1240,
    schemaFingerprint: 'k7m2p9',
    validation: { total: 1264, valid: 1240, rejected: 24 },
    status: 'active',
    headers: ['bulan', 'outlet', 'target'],
    previewRows: [['Nov 2026', 'O-KGF', '131000000'], ['Nov 2026', 'O-KMG', '93500000']],
    failedRows: [
      { line: 42, reason: 'Nilai bukan angka pada kolom target: -', vals: ['Des 2026', 'O-KMG', '-'] },
      { line: 97, reason: 'Jumlah kolom tidak sama dengan judul (2 vs 3)', vals: ['Des 2026', 'O-KGF'] }
    ]
  }]
}, ...gsheetSeedSources(), ...[1, 2, 3].map(n => ({
  id: 'src-cabang-' + n,
  role: 'source',
  unit: 'cabang',
  connector: n === 2 ? 'mysql' : 'postgres',
  name: 'DB Cabang ' + n,
  detail: `cabang${n}-db.contoh.internal:${n === 2 ? 3306 : 5432} / pos (read-only)`,
  tables: ['pos.transaksi_cabang_' + n],
  mode: 'Terjadwal',
  schedule: 'Setiap hari 02:00',
  lastSync: '25 Nov 2026 02:00',
  status: 'ok',
  owner: 'Org Admin'
}))];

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
  // Minggu kalender (Minggu–Sabtu), kunci = tanggal Minggu. Definisi awal minggu
  // memakai intelFilter.weekStartISO supaya sama dengan interval grafik.
  id: 'minggu',
  label: 'Minggu',
  kind: 'date',
  from: 'week',
  tables: ['visits', 'transactions', 'energy', 'attendance', ..._biDomainData.DOMAIN_DAILY]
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
  minggu: 'tanggal',
  ..._biDomainData.DOMAIN_DRILL
};
const BI_MEASURES_SEED = exports.BI_MEASURES_SEED = [{
  id: 'pengunjung',
  unit: 'pengunjung',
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
  unit: 'transaksi',
  label: 'Transaksi',
  table: 'transactions',
  col: 'trx',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'qty',
  unit: 'item',
  label: 'Item terjual',
  table: 'transactions',
  col: 'qty',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'kwh',
  unit: 'kWh',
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
  unit: 'hari-orang',
  label: 'Staf hadir (hari-orang)',
  table: 'attendance',
  col: 'staff_present',
  agg: 'sum',
  fmt: 'int'
}, {
  id: 'staf_rencana',
  unit: 'hari-orang',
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
const UNKNOWN_ROLE_LABEL = 'Peran lain';
const KNOWN_ROLE_LABELS = {
  'Organization Admin': true, 'Outlet Manager': true, 'Operations': true, 'Commercial': true,
  'CX Manager': true, 'Executive Viewer': true, 'IT Viewer': true, 'Data Analyst': true,
  'Metric Owner': true, 'Implementer': true, 'Auditor/DPO': true
};
function isKnownRoleLabel(label) {
  return !!KNOWN_ROLE_LABELS[String(label || '')];
}
function esthinkRoleLabel(role) {
  const r = String(role || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (r === 'company_user' || r === 'company user' || r === 'org_admin' || r === 'org admin' || r === 'organization_admin' || r === 'organization admin' || r === 'super_admin' || r === 'super admin') return 'Organization Admin';
  if (r === 'outlet_mgr' || r === 'outlet_manager' || r === 'outlet manager' || r === 'site_mgr' || r === 'site_manager' || r === 'site manager') return 'Outlet Manager';
  if (r === 'executive' || r === 'executive_viewer' || r === 'executive viewer') return 'Executive Viewer';
  if (r === 'ops' || r === 'operations' || r === 'domain_ops' || r === 'domain ops') return 'Operations';
  if (r === 'commercial') return 'Commercial';
  if (r === 'cx' || r === 'cx_manager' || r === 'cx manager') return 'CX Manager';
  if (r === 'it_viewer' || r === 'it viewer') return 'IT Viewer';
  if (r === 'analyst' || r === 'analis' || r === 'data_analyst' || r === 'data analyst' || r === 'business_analyst' || r === 'business analyst') return 'Data Analyst';
  if (r === 'metric_owner' || r === 'metric owner') return 'Metric Owner';
  if (r === 'implementer' || r === 'internal_implementer' || r === 'internal implementer') return 'Implementer';
  if (r === 'auditor' || r === 'dpo' || r === 'auditor/dpo' || r === 'auditor / dpo' || r === 'auditor_dpo' || r === 'auditor dpo') return 'Auditor/DPO';
  return UNKNOWN_ROLE_LABEL;
}
exports.esthinkRoleLabel = esthinkRoleLabel;
function currentAccountInfo() {
  try {
    const st = (typeof window !== 'undefined' && window.App && window.App.state) || null;
    if (!st) return null;
    const auth = st.auth || {};
    const email = String(auth.email || '').trim().toLowerCase();
    const roleRaw = String(auth.esthinkRole || auth.role || st.role || '').trim().toLowerCase();
    const support = st.support || null;
    const tenant = st.tenant || null;
    const tenantPart = String((support && (support.tenantId ?? support.tenantName)) || (tenant && (tenant.id ?? tenant.name)) || st.tenantName || (auth && auth.tenant) || '').trim();
    const outlets = Array.isArray(auth.outlets) ? auth.outlets.map(v => String(v).trim()).filter(Boolean).sort() : [];
    if (!email || !roleRaw || !tenantPart) return null;
    const roleLabel = esthinkRoleLabel(auth.esthinkRole || roleRaw || '');
    return { email, roleRaw, roleLabel, tenantPart, outlets };
  } catch { return null; }
}
exports.currentAccountInfo = currentAccountInfo;
// ── Lingkup akun & batas outlet (gelombang 2) ───────────────────────────────
const APP_OUTLET_FALLBACK = [
  { id: 'OUT-01', code: 'KG-FLG', name: 'Kelapa Gading Flagship' },
  { id: 'OUT-02', code: 'PS-STR', name: 'Plaza Senayan Store' },
  { id: 'OUT-03', code: 'GI-SPM', name: 'Grand Indonesia Supermarket' },
  { id: 'OUT-04', code: 'KL-KMG', name: 'Kopi Lumbung — Kemang' },
  { id: 'OUT-05', code: 'QB-BTR', name: 'QSR Bintaro Drive-Thru' },
  { id: 'OUT-06', code: 'BS-SNP', name: 'Bistro Senopati' },
  { id: 'OUT-07', code: 'BD-PVJ', name: 'Bandung Paris van Java' },
  { id: 'OUT-08', code: 'SB-TJG', name: 'Surabaya Tunjungan Café' }
];
function normOutletKey(v) {
  return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}
function outletMasterList() {
  try {
    if (typeof window !== 'undefined' && window.App && typeof window.App.libSync === 'function') {
      const D = window.App.libSync('lib/esthinkData.js');
      if (D && Array.isArray(D.OUTLETS) && D.OUTLETS.length) return D.OUTLETS;
    }
  } catch (e) { /* belum dimuat */ }
  return APP_OUTLET_FALLBACK;
}
function buildOutletScope(rawOutlets) {
  const outlets = [];
  rawOutlets.forEach(v => { if (v && outlets.indexOf(v) < 0) outlets.push(v); });
  const names = [];
  const addName = n => { if (n && names.indexOf(n) < 0) names.push(n); };
  const master = outletMasterList();
  outlets.forEach(raw => {
    const rk = normOutletKey(raw);
    const low = String(raw).trim().toLowerCase();
    const m = master.find(o => o && (normOutletKey(o.id) === rk || normOutletKey(o.code) === rk || normOutletKey(o.name) === rk || String(o.id || '').trim().toLowerCase() === low || String(o.name || '').trim().toLowerCase() === low)) || null;
    const bi = BI_OUTLETS.find(o => {
      if (!o) return false;
      const nk = normOutletKey(o.outlet);
      const ik = normOutletKey(o.outlet_id);
      if (ik === rk || nk === rk) return true;
      if (!m) return false;
      return nk === normOutletKey(m.name) || nk === normOutletKey(m.id) || nk === normOutletKey(m.code);
    }) || null;
    if (bi) addName(bi.outlet);
    else if (m) addName(m.name);
  });
  return { all: false, outlets, names };
}
function userAuthSource(user) {
  if (user && user.auth && typeof user.auth === 'object') return user.auth;
  if (user && typeof user === 'object') return user;
  const info = currentAccountInfo();
  if (!info) return null;
  return Object.assign({ outlets: info.outlets }, typeof window !== 'undefined' && window.App && window.App.state && window.App.state.auth ? window.App.state.auth : {});
}
function scopeOf(user) {
  if (user != null) {
    const src = userAuthSource(user);
    if (!src) return { all: false, outlets: [], names: [] };
    const raw = String(src.esthinkRole || src.role || '').trim().toLowerCase();
    const roleLabel = src.roleLabel ? String(src.roleLabel) : esthinkRoleLabel(src.esthinkRole || src.role || '');
    if (!isKnownRoleLabel(roleLabel)) return { all: false, outlets: [], names: [] };
    const outs = Array.isArray(src.outlets) ? src.outlets.map(v => String(v).trim()).filter(Boolean) : [];
    const limited = raw === 'outlet_mgr' || raw === 'outlet_manager' || raw === 'outlet manager' || roleLabel === 'Outlet Manager' || outs.length > 0;
    return limited ? buildOutletScope(outs) : { all: true };
  }
  const info = currentAccountInfo();
  if (!info) return { all: false, outlets: [], names: [] };
  if (!isKnownRoleLabel(info.roleLabel)) return { all: false, outlets: [], names: [] };
  const limited = info.roleRaw === 'outlet_mgr' || info.roleRaw === 'outlet_manager' || info.roleRaw === 'outlet manager' || info.roleLabel === 'Outlet Manager' || info.outlets.length > 0;
  return limited ? buildOutletScope(info.outlets.slice()) : { all: true };
}
exports.scopeOf = scopeOf;
function outletKeySetOfScope(scope) {
  const keys = new Set();
  const add = v => { const k = normOutletKey(v); if (k) keys.add(k); };
  const rawAll = (scope.outlets || []).concat(scope.names || []);
  const master = outletMasterList();
  rawAll.forEach(v => add(v));
  rawAll.forEach(raw => {
    const rk = normOutletKey(raw);
    const low = String(raw).trim().toLowerCase();
    master.forEach(o => {
      if (!o) return;
      if (normOutletKey(o.id) === rk || normOutletKey(o.code) === rk || normOutletKey(o.name) === rk || String(o.id || '').trim().toLowerCase() === low || String(o.name || '').trim().toLowerCase() === low) {
        add(o.id); add(o.code); add(o.name);
      }
    });
    BI_OUTLETS.forEach(o => {
      if (!o) return;
      if (normOutletKey(o.outlet) === rk || normOutletKey(o.outlet_id) === rk || String(o.outlet || '').trim().toLowerCase() === low) {
        add(o.outlet_id); add(o.outlet);
      }
    });
    if (!master.length) return;
  });
  // Cocokkan nama master (mis. Kopi Lumbung — Kemang) ke nama BI (Kopi Lumbung Kemang).
  keys.forEach(k => {
    BI_OUTLETS.forEach(o => {
      if (o && normOutletKey(o.outlet) === k) add(o.outlet_id);
    });
  });
  return keys;
}
function builtinTableSiteDim(tid) {
  if (!builtinTableSiteDim._cache) {
    const cache = {};
    try {
      const addDs = ds => {
        if (!ds || !Array.isArray(ds.tables)) return;
        (ds.tables || []).forEach(t => { if (t && !(t in cache)) cache[t] = ds.siteDim || null; });
      };
      (seedStudio().datasets || []).forEach(addDs);
    } catch (e) {}
    builtinTableSiteDim._cache = cache;
  }
  return builtinTableSiteDim._cache[tid] || null;
}
function tableSiteInfo(t) {
  if (!t || typeof t !== 'object') return { mapped: false, orgData: false, siteDim: null, siteColumn: null };
  const orgData = orgDataOf(t);
  let siteDim = t.siteDim || null;
  let siteColumn = t.siteColumn || null;
  let mapped = t.siteMapped;
  if (!siteDim && !siteColumn) {
    siteDim = t.id ? builtinTableSiteDim(t.id) : null;
    if (!siteDim && Array.isArray(t.columns)) {
      const names = t.columns.map(c => String(c && c.name || '').trim().toLowerCase());
      if (names.indexOf('outlet_id') >= 0 || names.indexOf('outlet') >= 0) siteDim = 'outlet';
      else if (names.indexOf('rs') >= 0) siteDim = 'rs';
      else if (names.indexOf('plant') >= 0) siteDim = 'plant';
      else if (names.indexOf('gedung') >= 0) siteDim = 'gedung';
      else if (names.indexOf('unit_bisnis') >= 0) siteDim = 'unit_bisnis';
    }
  }
  if (mapped === undefined) mapped = true;
  if (!siteDim && !siteColumn && Array.isArray(t.columns)) {
    const names = t.columns.map(c => String(c && c.name || '').trim().toLowerCase());
    if (names.indexOf('outlet_id') >= 0 || names.indexOf('outlet') >= 0) siteDim = 'outlet';
  }
  const hasSite = !!(siteDim || siteColumn);
  return { mapped: !!mapped && hasSite, orgData, siteDim, siteColumn, column: scopeColumnOf(t, siteDim, siteColumn) };
}
/** Satu kolom yang menentukan outlet sebuah baris. Kolom outlet lain di baris yang sama tidak ikut membuka akses. */
function scopeColumnOf(t, siteDim, siteColumn) {
  if (siteColumn || !siteDim) return siteColumn;
  if (siteDim === 'outlet') return (t.columns || []).some(c => c && c.name === 'outlet_id') ? 'outlet_id' : 'outlet';
  const dd = DIM_BY_ID[siteDim] || BI_DIMS.find(x => x && x.id === siteDim);
  return dd && dd.from || siteDim;
}
function rowAllowedByScope(info, row, keys) {
  if (info.orgData) return true;
  const k = info.mapped && row ? normOutletKey(row[info.column]) : '';
  return !!k && keys.has(k);
}
/** Nama kolom teks yang isinya outlet, dikenali dari nilainya. known(nilai) = kode tambahan yang juga dianggap outlet. */
function outletColumnsOf(columns, rows, known) {
  const keys = new Set();
  BI_OUTLETS.forEach(o => [o.outlet_id, o.outlet].forEach(v => keys.add(normOutletKey(v))));
  outletMasterList().forEach(o => o && [o.id, o.code, o.name].forEach(v => { const k = normOutletKey(v); if (k) keys.add(k); }));
  return (columns || []).filter(c => c.type !== 'number' && c.type !== 'date'
    && [...new Set((rows || []).map(r => r[c.name]))].some(v => keys.has(normOutletKey(v)) || !!known && known(v))).map(c => c.name);
}
exports.outletColumnsOf = outletColumnsOf;
/** Data organisasi hanya bila ditandai dan tidak punya kolom outlet. */
function orgDataOf(ds) {
  return !!(ds && !ds.siteColumn && (ds.orgData === true || String(ds.orgData).toLowerCase() === 'true'));
}
exports.orgDataOf = orgDataOf;
function encScope(v) { return encodeURIComponent(String(v)).replace(/%/g, '-'); }
function studioScopeKey() {
  const info = currentAccountInfo();
  if (!info) return null;
  return KEY + ':' + encScope(info.tenantPart) + ':' + encScope(info.email) + ':' + encScope(info.roleRaw) + ':' + encScope(info.outlets.join(','));
}
function sharedScopeKey() {
  const info = currentAccountInfo();
  if (!info) return null;
  return KEY + ':shared:' + encScope(info.tenantPart);
}
/** Yang boleh dilihat penerima: draf dan versi lama tetap milik pembuatnya. */
function stripDashboardDraft(dash) {
  if (!dash || typeof dash !== 'object') return dash;
  const out = Object.assign({}, dash);
  delete out.draft;
  delete out.versions;
  return out;
}
function dashboardIsPublished(dash) {
  if (!dash) return false;
  if (dash.status === 'Draf') return false;
  if (dash.status === 'Terbit') return true;
  if (dash.kind === 'template') return true;
  return false;
}
function sharedRoleAllows(dash, info) {
  const roles = dash && dash.share && Array.isArray(dash.share.roles) ? dash.share.roles : [];
  if (!roles.length) return false;
  const mine = String(info.roleLabel || '').trim().toLowerCase();
  return roles.some(r => String(r || '').trim().toLowerCase() === mine);
}
function sharedDashboardVisible(dash, info) {
  if (!dash || !info) return false;
  const owner = String(dash.ownerEmail || '').trim().toLowerCase();
  if (owner && owner === info.email) return true;
  return sharedRoleAllows(dash, info);
}
exports.sharedDashboardVisible = sharedDashboardVisible;
function dashboardVisibleTo(dash, info) {
  if (!info || !dash) return true;
  const owner = String(dash.ownerEmail || '').trim().toLowerCase();
  if (owner) return sharedDashboardVisible(dash, info);
  // Template dan dashboard bawaan/legacy tanpa pemilik tetap terlihat seperti sebelumnya.
  return true;
}
const SHARED_DEF_CATS = ['datasets', 'questions', 'measures', 'calcs'];
let _seedDefIdSets = null;
function seedDefinitionSets() {
  if (!_seedDefIdSets) {
    _seedDefIdSets = {
      datasets: new Set(['ds-kinerja', ...(((_biDomainData && _biDomainData.DOMAIN_DATASETS) || []).map(d => d && d.id).filter(Boolean))]),
      questions: new Set(['q-kehadiran-staf']),
      measures: new Set([...BI_MEASURES_SEED, ...((_biDomainData && _biDomainData.DOMAIN_MEASURES) || [])].map(m => m && m.id).filter(Boolean)),
      calcs: new Set([...BI_CALCS_SEED, ...((_biDomainData && _biDomainData.DOMAIN_CALCS) || [])].map(c => c && c.id).filter(Boolean))
    };
  }
  return _seedDefIdSets;
}
function normalizeSharedStore(raw) {
  if (Array.isArray(raw)) return { dashboards: raw.slice(), datasets: [], questions: [], measures: [], calcs: [] };
  const o = raw && typeof raw === 'object' ? raw : {};
  const out = { dashboards: Array.isArray(o.dashboards) ? o.dashboards.slice() : [] };
  SHARED_DEF_CATS.forEach(cat => { out[cat] = Array.isArray(o[cat]) ? o[cat].slice() : []; });
  return out;
}
function readSharedStoreData() {
  const k = sharedScopeKey();
  if (!k) return normalizeSharedStore({});
  try { return normalizeSharedStore(JSON.parse(localStorage.getItem(k) || 'null')); } catch {/* abaikan */}
  return normalizeSharedStore({});
}
function writeSharedStoreData(store) {
  const k = sharedScopeKey();
  if (!k) return false;
  try {
    const j = JSON.stringify(normalizeSharedStore(store));
    const old = localStorage.getItem(k);
    if (old === j) return true;
    localStorage.setItem(k, j);
    return true;
  } catch (e) { return false; }
}
function readSharedDashboards() { return readSharedStoreData().dashboards; }
function writeSharedDashboards(list) {
  const s = readSharedStoreData();
  s.dashboards = Array.isArray(list) ? list : [];
  return writeSharedStoreData(s);
}
function defsMapFromItems(items) {
  const m = new Map();
  (items || []).forEach(it => { if (it && it.id != null) m.set(it.id, it); });
  return m;
}
function isOwnDef(item, mine) {
  const ow = String((item && item.ownerEmail) || '').trim().toLowerCase();
  return !ow || ow === mine;
}
function mergeSharedDef(item, sd) {
  const merged = Object.assign({}, item);
  if (!sd) return merged;
  const iv = Number(item && item.version) || 1;
  const sv = Number(sd.version) || 1;
  if (sv >= iv) {
    ['status', 'submitted', 'version', 'history'].forEach(k => { if (sd[k] !== undefined) merged[k] = sd[k]; });
  }
  if (sv > iv) {
    ['label', 'methodNote', 'a', 'op', 'b', 'scale', 'fmt', 'desc', 'createdBy'].forEach(k => { if (sd[k] !== undefined) merged[k] = sd[k]; });
  }
  return merged;
}
function sharedRecordRemainsShared(sd) {
  if (!sd) return false;
  const st = String(sd.status || '');
  if (st === 'Reviewed' || sd.submitted) return true;
  if (st === 'Certified') {
    const hist = Array.isArray(sd.history) ? sd.history : [];
    return hist.some(e => e && (e.to === 'Reviewed' || e.to === 'Certified'));
  }
  return false;
}
function makeDefRemaps(state, sharedStore, mine) {
  const renames = { datasets: {}, questions: {}, measures: {}, calcs: {} };
  const taken = new Set();
  SHARED_DEF_CATS.forEach(cat => {
    ((sharedStore && sharedStore[cat]) || []).forEach(it => { if (it && it.id != null) taken.add(String(it.id)); });
    if (state && Array.isArray(state[cat])) state[cat].forEach(it => { if (it && it.id != null) taken.add(String(it.id)); });
    const seeds = seedDefinitionSets()[cat];
    if (seeds) seeds.forEach(id => taken.add(String(id)));
  });
  let any = false;
  SHARED_DEF_CATS.forEach(cat => {
    const sharedMap = defsMapFromItems(sharedStore && sharedStore[cat]);
    const arr = state && Array.isArray(state[cat]) ? state[cat] : [];
    arr.forEach(item => {
      if (!item || item.id == null) return;
      const sd = sharedMap.get(item.id);
      if (!sd) return;
      const sOwner = String(sd.ownerEmail || '').trim().toLowerCase();
      if (!sOwner || sOwner === mine) return;
      if (!isOwnDef(item, mine)) return;
      let nid;
      do { nid = String(item.id) + '-' + uid('r'); } while (taken.has(nid));
      taken.add(nid);
      renames[cat][item.id] = nid;
      any = true;
    });
  });
  return any ? renames : null;
}
function applyDefRenames(state, renames) {
  if (!state || !renames || typeof state !== 'object') return state;
  const metricMap = Object.assign({}, renames.measures || {}, renames.calcs || {});
  const dsRen = renames.datasets || {};
  const qRen = renames.questions || {};
  const has = (o, k) => k != null && Object.prototype.hasOwnProperty.call(o, k);
  const tableRen = {};
  Object.keys(dsRen).forEach(old => { tableRen['mdl_' + old] = 'mdl_' + dsRen[old]; });
  const dimRen = {};
  if (Array.isArray(state.datasets)) {
    state.datasets.forEach(d => {
      if (!d || !d.id || !has(dsRen, d.id)) return;
      const newId = dsRen[d.id];
      const oldPrefix = 'df_' + _slugModelCol(d.id) + '_';
      const newPrefix = 'df_' + _slugModelCol(newId) + '_';
      (Array.isArray(d.modelColumns) ? d.modelColumns : []).forEach(c => {
        if (!c || !c.dimId) return;
        const did = String(c.dimId);
        if (did.indexOf(oldPrefix) === 0) dimRen[did] = newPrefix + did.slice(oldPrefix.length);
      });
    });
  }
  const mapDim = id => has(dimRen, id) ? dimRen[id] : id;
  const mapMetric = id => has(metricMap, id) ? metricMap[id] : id;
  const mapTable = t => has(tableRen, t) ? tableRen[t] : t;
  const mapFilters = f => {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return f;
    let changed = false;
    const nf = {};
    Object.keys(f).forEach(k => {
      const nk = mapDim(k);
      if (nk !== k) changed = true;
      nf[nk] = f[k];
    });
    return changed ? nf : f;
  };
  const out = Object.assign({}, state);
  if (Array.isArray(state.measures)) {
    out.measures = state.measures.map(m => {
      if (!m || typeof m !== 'object') return m;
      const nid = has(renames.measures, m.id) ? renames.measures[m.id] : null;
      const nt = has(tableRen, m.table) ? tableRen[m.table] : null;
      if (!nid && !nt) return m;
      const cp = Object.assign({}, m);
      if (nid) cp.id = nid;
      if (nt) cp.table = nt;
      return cp;
    });
  }
  if (Array.isArray(state.calcs)) {
    out.calcs = state.calcs.map(c => {
      if (!c || typeof c !== 'object') return c;
      const nid = has(renames.calcs, c.id) ? renames.calcs[c.id] : null;
      const na = has(metricMap, c.a) ? metricMap[c.a] : null;
      const nb = has(metricMap, c.b) ? metricMap[c.b] : null;
      if (!nid && !na && !nb) return c;
      const cp = Object.assign({}, c);
      if (nid) cp.id = nid;
      if (na) cp.a = na;
      if (nb) cp.b = nb;
      return cp;
    });
  }
  if (Array.isArray(state.questions)) {
    out.questions = state.questions.map(q => {
      if (!q || typeof q !== 'object') return q;
      let cp = null;
      if (has(qRen, q.id)) cp = Object.assign({}, cp || q, { id: qRen[q.id] });
      if (Array.isArray(q.measures) && q.measures.some(id => has(metricMap, id))) cp = Object.assign({}, cp || q, { measures: q.measures.map(mapMetric) });
      if (q.filters && typeof q.filters === 'object') {
        const nf = mapFilters(q.filters);
        if (nf !== q.filters) cp = Object.assign({}, cp || q, { filters: nf });
      }
      if (Array.isArray(q.exclude) && q.exclude.length) cp = Object.assign({}, cp || q, { exclude: q.exclude.map(mapDim) });
      if (q.order && q.order.id) cp = Object.assign({}, cp || q, { order: Object.assign({}, q.order, { id: mapDim(mapMetric(q.order.id)) }) });
      return cp || q;
    });
  }
  if (Array.isArray(state.datasets)) {
    out.datasets = state.datasets.map(d => {
      if (!d || typeof d !== 'object') return d;
      let cp = null;
      if (has(dsRen, d.id)) cp = Object.assign({}, cp || d, { id: dsRen[d.id] });
      if (Array.isArray(d.tables) && d.tables.some(t => has(tableRen, t))) cp = Object.assign({}, cp || d, { tables: d.tables.map(mapTable) });
      if (has(qRen, d.questionId)) cp = Object.assign({}, cp || d, { questionId: qRen[d.questionId] });
      if (Array.isArray(d.modelColumns)) {
        let ch = false;
        const cols = d.modelColumns.map(c => {
          if (!c || typeof c !== 'object') return c;
          const nid = c.measureId != null && has(metricMap, c.measureId) ? metricMap[c.measureId] : null;
          const nd = c.dimId != null && has(dimRen, c.dimId) ? dimRen[c.dimId] : null;
          if (!nid && !nd) return c;
          ch = true;
          const cc = Object.assign({}, c);
          if (nid) cc.measureId = nid;
          if (nd) cc.dimId = nd;
          return cc;
        });
        if (ch) cp = Object.assign({}, cp || d, { modelColumns: cols });
      }
      if (d.siteDim != null && has(dimRen, d.siteDim)) cp = Object.assign({}, cp || d, { siteDim: dimRen[d.siteDim] });
      if (Array.isArray(d.columns) && d.columns.some(c => c && c.id != null && has(dimRen, c.id))) {
        cp = Object.assign({}, cp || d, { columns: d.columns.map(c => (c && c.id != null && has(dimRen, c.id)) ? Object.assign({}, c, { id: dimRen[c.id] }) : c) });
      }
      return cp || d;
    });
  }
  if (Array.isArray(state.dashboards)) {
    const mapVisual = v => {
      if (!v || typeof v !== 'object') return v;
      let cp = null;
      if (Array.isArray(v.axis) && v.axis.some(d => has(dimRen, d))) cp = Object.assign({}, cp || v, { axis: v.axis.map(mapDim) });
      if (Array.isArray(v.legend) && v.legend.some(d => has(dimRen, d))) cp = Object.assign({}, cp || v, { legend: v.legend.map(mapDim) });
      if (v.filters && typeof v.filters === 'object') {
        const nf = mapFilters(v.filters);
        if (nf !== v.filters) cp = Object.assign({}, cp || v, { filters: nf });
      }
      if (Array.isArray(v.values) && v.values.some(id => has(metricMap, id))) cp = Object.assign({}, cp || v, { values: v.values.map(mapMetric) });
      return cp || v;
    };
    const mapDash = obj => {
      if (!obj || typeof obj !== 'object') return obj;
      let cp = null;
      if (has(dsRen, obj.dataset)) cp = Object.assign({}, cp || obj, { dataset: dsRen[obj.dataset] });
      if (Array.isArray(obj.visuals)) {
        let ch = false;
        const nv = obj.visuals.map(v => { const nv2 = mapVisual(v); if (nv2 !== v) ch = true; return nv2; });
        if (ch) cp = Object.assign({}, cp || obj, { visuals: nv });
      }
      if (Array.isArray(obj.slicers) && obj.slicers.some(d => has(dimRen, d))) cp = Object.assign({}, cp || obj, { slicers: obj.slicers.map(mapDim) });
      if (obj.filters && typeof obj.filters === 'object') {
        const nf = mapFilters(obj.filters);
        if (nf !== obj.filters) cp = Object.assign({}, cp || obj, { filters: nf });
      }
      return cp || obj;
    };
    out.dashboards = state.dashboards.map(d => {
      if (!d || typeof d !== 'object') return d;
      let cp = mapDash(d);
      if (d.draft && typeof d.draft === 'object') {
        const nd = mapDash(d.draft);
        if (nd !== d.draft) cp = Object.assign({}, cp || d, { draft: nd });
      }
      return cp || d;
    });
  }
  if (Array.isArray(state.pipelineRuns)) {
    out.pipelineRuns = state.pipelineRuns.map(r => (r && has(dsRen, r.datasetId)) ? Object.assign({}, r, { datasetId: dsRen[r.datasetId] }) : r);
  }
  return out;
}
function collectSharedDefinitionRefs(dashboards, maps) {
  const need = { datasets: new Set(), questions: new Set(), measures: new Set(), calcs: new Set() };
  const addVal = (id, seen) => {
    if (id == null || id === '') return;
    const key = String(id);
    if (seen.has(key)) return;
    seen.add(key);
    if (maps.calcs.has(key)) {
      need.calcs.add(key);
      const c = maps.calcs.get(key) || {};
      addVal(c.a, seen);
      addVal(c.b, seen);
      return;
    }
    if (maps.measures.has(key)) need.measures.add(key);
  };
  (dashboards || []).forEach(d => {
    if (!d) return;
    const dsId = d.dataset;
    if (dsId != null && maps.datasets.has(dsId)) {
      need.datasets.add(dsId);
      const ds = maps.datasets.get(dsId) || {};
      const tables = Array.isArray(ds.tables) ? ds.tables : [];
      if (ds.origin === 'question' && ds.questionId != null && maps.questions.has(ds.questionId)) {
        need.questions.add(ds.questionId);
        const q = maps.questions.get(ds.questionId);
        let qms = [];
        try { qms = effectiveQuestionFields(q).measures || []; } catch (e) { qms = Array.isArray(q && q.measures) ? q.measures : []; }
        qms.forEach(id => addVal(id, new Set()));
      }
      maps.measures.forEach((m, mid) => { if (m && tables.indexOf(m.table) >= 0) addVal(mid, new Set()); });
    }
    (Array.isArray(d.visuals) ? d.visuals : []).forEach(v => {
      (v && Array.isArray(v.values) ? v.values : []).forEach(id => addVal(id, new Set()));
    });
  });
  return need;
}
function computeRevokedModels(state) {
  const st = state && typeof state === 'object' ? state : {};
  const visible = new Set();
  (Array.isArray(st.datasets) ? st.datasets : []).forEach(d => { if (d && d.id != null) visible.add(String(d.id)); });
  let seedDs = null;
  try { seedDs = seedDefinitionSets().datasets; } catch (e) { seedDs = null; }
  const revoked = [];
  const add = id => {
    if (id == null || id === '') return;
    const s = String(id);
    if (visible.has(s) || (seedDs && seedDs.has(s))) return;
    if (revoked.indexOf(s) < 0) revoked.push(s);
  };
  (Array.isArray(st.dashboards) ? st.dashboards : []).forEach(d => {
    if (!d || typeof d !== 'object') return;
    add(d.dataset);
    if (d.draft && typeof d.draft === 'object') add(d.draft.dataset);
  });
  return revoked;
}
function modelAccess(state, dsId) {
  if (!state || typeof state !== 'object' || dsId == null || dsId === '') return 'missing';
  const id = String(dsId);
  const ds = Array.isArray(state.datasets) ? state.datasets.find(d => d && String(d.id) === id) : null;
  if (ds) {
    if (ds.revoked === true || String(ds.revoked).toLowerCase() === 'true' || ds.access === 'revoked') return 'revoked';
    return 'ok';
  }
  const rv = state.revokedModels;
  if (Array.isArray(rv) && rv.some(x => String(x) === id)) return 'revoked';
  if (rv && typeof rv === 'object' && Object.prototype.hasOwnProperty.call(rv, id)) return 'revoked';
  const referenced = Array.isArray(state.dashboards) && state.dashboards.some(d => d && typeof d === 'object' && (String(d.dataset) === id || (d.draft && typeof d.draft === 'object' && String(d.draft.dataset) === id)));
  if (referenced) return 'revoked';
  return 'missing';
}
exports.modelAccess = modelAccess;
// Riwayat versi disimpan per akun, bukan per peran atau outlet, supaya tidak terpecah saat perannya berubah.
// Tidak di simpanan bersama: penerima tidak boleh melihat versi lama.
const versionStoreKey = info => KEY + ':versi:' + encScope(info.tenantPart) + ':' + encScope(info.email);
function readVersions(info) {
  try { return JSON.parse(localStorage.getItem(versionStoreKey(info))) || {}; } catch { return {}; }
}
function loadStudio() {
  const info = currentAccountInfo();
  const k = studioScopeKey();
  if (!k || !info) return null;
  let personal = null;
  try {
    personal = JSON.parse(localStorage.getItem(k) || 'null');
  } catch {/* abaikan */}
  const sharedStore = readSharedStoreData();
  const mine = info.email;
  const sharedAll = sharedStore.dashboards.map(stripDashboardDraft).filter(d => d && d.id);
  const sharedVisible = sharedAll.filter(d => sharedDashboardVisible(d, info));
  const sharedDefMaps = {};
  SHARED_DEF_CATS.forEach(cat => { sharedDefMaps[cat] = defsMapFromItems(sharedStore[cat]); });
  const extraReviewed = { datasets: new Set(), questions: new Set(), measures: new Set(), calcs: new Set() };
  let extraAny = false;
  ['measures', 'calcs'].forEach(cat => {
    (sharedStore[cat] || []).forEach(it => {
      if (it && it.id != null && maySeeReviewedDef(it, info)) {
        extraReviewed[cat].add(it.id);
        extraAny = true;
      }
    });
  });
  if (!personal && !sharedVisible.length && !extraAny) return null;
  let renames = null;
  if (personal) {
    try { renames = makeDefRemaps(personal, sharedStore, mine); } catch (e) { renames = null; }
  }
  let personalBase = personal;
  if (personal && renames) {
    try { personalBase = applyDefRenames(personal, renames); } catch (e) { personalBase = personal; renames = null; }
  }
  const base = personalBase ? Object.assign({}, personalBase) : {};
  const personalOut = personalBase ? Object.assign({}, personalBase) : null;
  let personalDirty = !!(personal && renames);
  const sharedById = new Map(sharedVisible.map(d => [d.id, d]));
  const personalDashes = Array.isArray(base.dashboards) ? base.dashboards : [];
  const out = [];
  const seen = new Set();
  personalDashes.forEach(pd => {
    if (!pd || !pd.id) return;
    const owner = String(pd.ownerEmail || '').trim().toLowerCase();
    const sd = sharedById.get(pd.id);
    if (owner && owner !== mine && sd) return;
    if (sd) {
      const merged = Object.assign({}, stripDashboardDraft(pd), sd);
      if (owner === mine || !owner) {
        if (pd.draft && typeof pd.draft === 'object') merged.draft = pd.draft;
      } else {
        delete merged.draft;
      }
      out.push(merged);
    } else {
      const cp = stripDashboardDraft(pd);
      if (pd.draft && (owner === mine || !owner)) cp.draft = pd.draft;
      out.push(cp);
    }
    seen.add(pd.id);
  });
  sharedVisible.forEach(sd => { if (!seen.has(sd.id)) out.push(stripDashboardDraft(sd)); });
  let versions = readVersions(info);
  if (renames) {
    versions = Object.fromEntries(Object.entries(versions).map(([id, list]) => {
      const isi = applyDefRenames({ datasets: personal.datasets, dashboards: list.map(v => v.isi) }, renames).dashboards;
      return [id, list.map((v, i) => ({ ...v, isi: isi[i] }))];
    }));
    try { localStorage.setItem(versionStoreKey(info), JSON.stringify(versions)); } catch (e) {}
  }
  out.forEach(d => {
    const owner = String(d.ownerEmail || '').trim().toLowerCase();
    if (versions[d.id] && (!owner || owner === mine)) d.versions = versions[d.id];
  });
  base.dashboards = out.filter(d => dashboardVisibleTo(d, info));
  const visibleRefs = collectSharedDefinitionRefs(sharedVisible, sharedDefMaps);
  // BR-GL-01: hak objek (salinan/terbit akun lain) tidak boleh melampaui hak data.
  // Dataset milik akun lain hanya digabung bila dashboard terbit pemilik dataset
  // itu sendiri yang terlihat oleh peran akun aktif.
  const allowedVisibleDatasets = new Set();
  sharedVisible.forEach(d => {
    if (!d) return;
    const dOwner = String(d.ownerEmail || '').trim().toLowerCase();
    collectSharedDefinitionRefs([d], sharedDefMaps).datasets.forEach(id => {
      const dsDef = sharedDefMaps.datasets.get(id);
      const dsOwner = String(dsDef && dsDef.ownerEmail || '').trim().toLowerCase();
      if (!dOwner || !dsOwner || dOwner === dsOwner) allowedVisibleDatasets.add(id);
    });
  });
  visibleRefs.datasets.forEach(id => { if (!allowedVisibleDatasets.has(id)) visibleRefs.datasets.delete(id); });
  SHARED_DEF_CATS.forEach(cat => {
    extraReviewed[cat].forEach(id => visibleRefs[cat].add(id));
  });
  SHARED_DEF_CATS.forEach(cat => {
    const personalArr = Array.isArray(base[cat]) ? base[cat] : [];
    const outDefs = [];
    const seenIds = new Set();
    personalArr.forEach(item => {
      if (!item || item.id == null) { outDefs.push(item); return; }
      const id = item.id;
      const sd = sharedDefMaps[cat].get(id) || null;
      const owner = String(item.ownerEmail || '').trim().toLowerCase();
      if (owner && owner !== mine) return;
      if (sd) {
        const sdOwner = String(sd.ownerEmail || '').trim().toLowerCase();
        if (sdOwner && sdOwner !== mine) return;
        const merged = cat === 'datasets' ? Object.assign({}, item, sd) : mergeSharedDef(item, sd);
        outDefs.push(merged);
        if (personalOut && Array.isArray(personalOut[cat]) && (merged.status !== item.status || merged.version !== item.version || JSON.stringify(merged.history || []) !== JSON.stringify(item.history || []))) {
          personalOut[cat] = personalOut[cat].map(x => x && x.id === id ? mergeSharedDef(x, sd) : x);
          personalDirty = true;
        }
      } else {
        outDefs.push(Object.assign({}, item));
      }
      seenIds.add(id);
    });
    visibleRefs[cat].forEach(id => {
      if (seenIds.has(id)) return;
      const sd = sharedDefMaps[cat].get(id);
      if (!sd) return;
      outDefs.push(Object.assign({}, sd));
      seenIds.add(id);
    });
    base[cat] = outDefs;
  });
  if (personalDirty && personalOut) {
    try { localStorage.setItem(k, JSON.stringify(personalOut)); } catch (e) {}
  }
  base.revokedModels = computeRevokedModels(base);
  return markCalcsDraft(markModelMeasuresDraft(base));
}
function saveStudio(state) {
  const info = currentAccountInfo();
  const k = studioScopeKey();
  if (!k || !info) return false;
  const sharedKey = sharedScopeKey();
  const sharedStore = readSharedStoreData();
  const mine = info.email;
  let srcState = state && typeof state === 'object' ? state : {};
  if (Object.prototype.hasOwnProperty.call(srcState, 'ok')) {
    if (srcState.ok === false) return false;
    srcState = Object.assign({}, srcState);
    delete srcState.ok;
  }
  try {
    const ren = makeDefRemaps(srcState, sharedStore, mine);
    if (ren) srcState = applyDefRenames(srcState, ren);
  } catch (e) {}
  const sharedMap = new Map((sharedStore.dashboards || []).filter(d => d && d.id).map(d => [d.id, stripDashboardDraft(d)]));
  const sharedIdsBefore = new Set(sharedMap.keys());
  const personalDashes = [];
  const ownPublishedIds = new Set();
  const versions = readVersions(info);
  const stateDashes = Array.isArray(srcState.dashboards) ? srcState.dashboards : [];
  stateDashes.forEach(d => {
    if (!d || !d.id) return;
    const owner = String(d.ownerEmail || '').trim().toLowerCase();
    if (owner && owner !== mine) {
      if (sharedIdsBefore.has(d.id)) return; // dashboard bersama akun lain: jangan disimpan di state pribadi ini
      return;
    }
    const copy = Object.assign({}, d);
    const published = dashboardIsPublished(copy);
    if (published && !copy.ownerEmail && copy.status === 'Terbit') copy.ownerEmail = mine;
    if (published && String(copy.ownerEmail || '').trim().toLowerCase() === mine) {
      ownPublishedIds.add(copy.id);
      const rec = stripDashboardDraft(copy);
      rec.ownerEmail = mine;
      sharedMap.set(copy.id, rec);
    }
    if (copy.versions) versions[copy.id] = copy.versions;
    delete copy.versions;
    personalDashes.push(copy);
  });
  for (const [id, rec] of Array.from(sharedMap.entries())) {
    if (String(rec.ownerEmail || '').trim().toLowerCase() === mine && !ownPublishedIds.has(id)) sharedMap.delete(id);
  }
  const seedSets = seedDefinitionSets();
  const existingDefMaps = {};
  const otherOwnedSets = {};
  SHARED_DEF_CATS.forEach(cat => {
    const map = new Map();
    const other = new Set();
    (sharedStore[cat] || []).forEach(it => {
      if (!it || it.id == null) return;
      map.set(it.id, Object.assign({}, it));
      const ow = String(it.ownerEmail || '').trim().toLowerCase();
      if (ow && ow !== mine) other.add(it.id);
    });
    existingDefMaps[cat] = map;
    otherOwnedSets[cat] = other;
  });
  const personalDefs = {};
  const candidateMaps = {};
  SHARED_DEF_CATS.forEach(cat => {
    const arr = Array.isArray(srcState[cat]) ? srcState[cat] : [];
    const pArr = [];
    const cand = new Map();
    existingDefMaps[cat].forEach((it, id) => cand.set(id, it));
    arr.forEach(item => {
      if (!item || item.id == null) { pArr.push(item); return; }
      const id = item.id;
      const ow = String(item.ownerEmail || '').trim().toLowerCase();
      if (otherOwnedSets[cat].has(id) || (ow && ow !== mine)) return;
      const cp = Object.assign({}, item);
      pArr.push(cp);
      cand.set(id, cp);
    });
    personalDefs[cat] = pArr;
    candidateMaps[cat] = cand;
  });
  const allSharedDashes = Array.from(sharedMap.values());
  const required = collectSharedDefinitionRefs(allSharedDashes, candidateMaps);
  ['measures', 'calcs'].forEach(cat => {
    (personalDefs[cat] || []).forEach(it => {
      if (it && it.id != null && String(it.status || '') === 'Reviewed') required[cat].add(it.id);
    });
  });
  SHARED_DEF_CATS.forEach(cat => {
    const personalIds = new Set((personalDefs[cat] || []).map(it => it && it.id).filter(id => id != null));
    existingDefMaps[cat].forEach((it, id) => {
      const ow = String(it.ownerEmail || '').trim().toLowerCase();
      if (ow && ow !== mine) required[cat].add(id);
      else if (sharedRecordRemainsShared(it) && personalIds.has(id)) required[cat].add(id);
    });
  });
  const nextSharedDefs = {};
  SHARED_DEF_CATS.forEach(cat => {
    const out = [];
    required[cat].forEach(id => {
      if (id == null || (seedSets[cat] && seedSets[cat].has(id))) return;
      const existing = existingDefMaps[cat].get(id) || null;
      const existingOwner = existing ? String(existing.ownerEmail || '').trim().toLowerCase() : '';
      const fromCand = candidateMaps[cat].get(id);
      let rec = null;
      if (existingOwner && existingOwner !== mine) {
        rec = Object.assign({}, existing);
      } else if (fromCand) {
        const mergedCand = mergeSharedDef(fromCand, existing);
        if (cat === 'datasets' && existing && !Array.isArray(mergedCand.modelRows) && Array.isArray(existing.modelRows)) mergedCand.modelRows = existing.modelRows;
        rec = Object.assign({}, mergedCand);
        rec.ownerEmail = mine;
        const pArr = personalDefs[cat];
        for (let i = 0; i < pArr.length; i++) {
          if (pArr[i] && pArr[i].id === id) pArr[i] = Object.assign({}, mergedCand, { ownerEmail: mine });
        }
      } else if (existing) {
        rec = Object.assign({}, existing);
      }
      if (rec) out.push(rec);
    });
    nextSharedDefs[cat] = out;
  });
  const sharedDatasetIds = new Set((nextSharedDefs.datasets || []).map(d => d && d.id).filter(id => id != null));
  if (Array.isArray(personalDefs.datasets)) {
    personalDefs.datasets = personalDefs.datasets.map(d => {
      if (d && d.id != null && sharedDatasetIds.has(d.id) && Array.isArray(d.modelRows)) {
        const c = Object.assign({}, d);
        delete c.modelRows;
        return c;
      }
      return d;
    });
  }
  const cleanPersonal = Object.assign({}, srcState, { dashboards: personalDashes });
  SHARED_DEF_CATS.forEach(cat => { cleanPersonal[cat] = personalDefs[cat]; });
  if (Array.isArray(cleanPersonal.datasets)) cleanPersonal.datasets = cleanPersonal.datasets.map(d => { if (d && typeof d === 'object' && 'sourceFile' in d) { const c = Object.assign({}, d); delete c.sourceFile; return c; } return d; });
  const nextStore = {
    dashboards: Array.from(sharedMap.values()),
    datasets: nextSharedDefs.datasets,
    questions: nextSharedDefs.questions,
    measures: nextSharedDefs.measures,
    calcs: nextSharedDefs.calcs
  };
  let ok = true;
  let prevPersonal = null;
  let didWritePersonal = false;
  const vk = versionStoreKey(info);
  let prevVersions = null;
  try {
    prevVersions = localStorage.getItem(vk);
    const jv = JSON.stringify(versions);
    if (jv !== (prevVersions || '{}')) localStorage.setItem(vk, jv);
    prevPersonal = localStorage.getItem(k);
    const jp = JSON.stringify(cleanPersonal);
    if (prevPersonal !== jp) { localStorage.setItem(k, jp); didWritePersonal = true; }
  } catch (e) { ok = false; }
  if (ok && sharedKey) {
    try {
      const j = JSON.stringify(nextStore);
      const old = localStorage.getItem(sharedKey);
      const hasContent = nextStore.dashboards.length || nextStore.datasets.length || nextStore.questions.length || nextStore.measures.length || nextStore.calcs.length;
      if ((hasContent || old != null) && old !== j) {
        if (writeSharedStoreData(nextStore) === false) ok = false;
      }
    } catch (e) { ok = false; }
  }
  if (!ok) {
    try {
      if (prevVersions == null) localStorage.removeItem(vk);
      else localStorage.setItem(vk, prevVersions);
    } catch (e) {}
  }
  if (!ok && didWritePersonal) {
    try {
      if (prevPersonal == null) localStorage.removeItem(k);
      else localStorage.setItem(k, prevPersonal);
    } catch (e) {}
  }
  return ok;
}

// ── Kontrak bersama Studio (pemakai, status, draf, lineage) ──────────────────
function dashContent(dash) {
  if (!dash || typeof dash !== 'object') return {};
  const out = Object.assign({}, dash);
  delete out.draft;
  delete out.versions;
  return out;
}
function clonePlain(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
function editable(dash) {
  if (!dash || typeof dash !== 'object') return {};
  const base = dash.draft && typeof dash.draft === 'object' ? dash.draft : dashContent(dash);
  return clonePlain(base);
}
function saveDraft(dash, isi) {
  const next = Object.assign({}, dash || {});
  const content = isi && typeof isi === 'object' ? clonePlain(isi) : {};
  if (dashboardIsPublished(dash)) {
    delete content.draft;
    next.draft = content;
    return next;
  }
  const merged = Object.assign({}, next, content);
  delete merged.draft;
  merged.status = 'Draf';
  if (dash && dash.id) merged.id = dash.id;
  return merged;
}
// Bukan isi dashboard: tidak ikut diurungkan dan tidak ikut dipulihkan, supaya versi lama tidak mengubah siapa yang boleh melihat.
const DASH_SETTINGS = ['id', 'kind', 'owner', 'ownerEmail', 'status', 'version', 'versions', 'updated', 'draft', 'share', 'schedule', 'pinned', 'archived'];
const MAX_VERSIONS = 20;
/** Isi dashboard saja. Kuncinya diurutkan supaya dua isi yang sama selalu menghasilkan teks yang sama. */
function dashSnapshot(dash) {
  return clonePlain(Object.fromEntries(Object.keys(dash).filter(k => !DASH_SETTINGS.includes(k)).sort().map(k => [k, dash[k]])));
}
function applySnapshot(dash, isi) {
  return { ...Object.fromEntries(DASH_SETTINGS.filter(k => k in dash).map(k => [k, dash[k]])), ...clonePlain(isi) };
}
/** Versi terbit, lama ke baru: [{ no, at, by, note, isi }]. Dashboard yang terbit sebelum ada riwayat dihitung sebagai versi 1. */
function versionsOf(dash) {
  if (dash?.versions?.length) return dash.versions;
  return dashboardIsPublished(dash) ? [{ no: 1, at: dash.updated, by: dash.owner, note: '', isi: dashSnapshot(dash) }] : [];
}
Object.assign(exports, { dashSnapshot, applySnapshot, versionsOf, MAX_VERSIONS, dashboardIsPublished });
/** info: { at, by, note } untuk riwayat versi. */
function publishDraft(dash, isi, info) {
  const content = isi && typeof isi === 'object' ? clonePlain(isi) : {};
  const next = Object.assign({}, dashContent(dash), content);
  delete next.draft;
  if (dash && dash.id) next.id = dash.id;
  if (!next.ownerEmail && dash && dash.ownerEmail) next.ownerEmail = dash.ownerEmail;
  next.status = 'Terbit';
  if (content.pinned === undefined && dash && dash.pinned !== undefined) next.pinned = dash.pinned;
  const lama = versionsOf(dash);
  next.versions = [...lama, { no: (lama.at(-1)?.no || 0) + 1, ...info, isi: dashSnapshot(next) }].slice(-MAX_VERSIONS);
  return next;
}
exports.editable = editable;
exports.saveDraft = saveDraft;
exports.publishDraft = publishDraft;

function measureDefById(state, id) {
  const st = state || {};
  const m = (st.measures || []).find(x => x && x.id === id) || null;
  if (m) return { def: m, kind: 'measure' };
  const c = (st.calcs || []).find(x => x && x.id === id) || null;
  if (c) return { def: c, kind: 'metric' };
  return null;
}
// Format angka tidak membedakan energi dari jumlah baris pada model pipeline.
function metricUnit(state, id, depth = 0) {
  const m = measureDefById(state, id)?.def;
  if (!m) return { unit: 'int', money: false };
  // Rasio mempertahankan kedua satuan meski tampil sebagai Rupiah atau Persen.
  if (depth < 6 && ['+', '-', '/'].includes(m.op)) {
    const a = metricUnit(state, m.a, depth + 1);
    const b = metricUnit(state, m.b, depth + 1);
    if (m.op === '/') {
      const denominator = b.unit.includes('/') ? '(' + b.unit + ')' : b.unit;
      return { unit: a.unit + '/' + denominator, money: a.money && !b.money };
    }
    if (a.unit === b.unit) return a;
  }
  let unit = m.unit || BI_MEASURES_SEED.find(seed => seed.id === id)?.unit;
  if (!unit && (m.agg === 'count' || m.col === 'rows')) unit = 'jumlah baris';
  if (!unit && /^kwh(?:_|$)/i.test(m.col)) unit = 'kWh';
  unit = unit || m.fmt || 'int';
  return { unit, money: unit === 'idr' };
}
exports.additionUnit = (state, id, depth) => metricUnit(state, id, depth).unit;

function measureStatus(state, measureId) {
  const hit = measureDefById(state, measureId);
  if (!hit) return 'missing';
  return hit.def.status || 'Certified';
}
exports.measureStatus = measureStatus;

function calcDependents(state, id) {
  const calcs = (state && state.calcs) || [];
  const out = new Set();
  const visit = target => {
    calcs.forEach(c => {
      if (!c || !c.id || c.id === id) return;
      if ((c.a === target || c.b === target) && !out.has(c.id)) {
        out.add(c.id);
        visit(c.id);
      }
    });
  };
  visit(id);
  return out;
}
function usersOf(state, kind, id) {
  const st = state || {};
  const out = [];
  const seen = new Set();
  const add = (k, uid, name) => {
    if (uid == null) return;
    const key = k + ':' + String(uid);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind: k, id: uid, name: String(name == null || name === '' ? uid : name) });
  };
  const k = String(kind || '').trim().toLowerCase();
  if (k === 'measure' || k === 'metric' || k === 'calc') {
    const closure = new Set([id]);
    const deps = calcDependents(st, id);
    deps.forEach(cid => closure.add(cid));
    deps.forEach(cid => {
      const c = (st.calcs || []).find(x => x && x.id === cid);
      if (c) add('metric', c.id, c.label || c.id);
    });
    (st.dashboards || []).forEach(d => {
      if (!d) return;
      const visuals = [].concat(d.visuals || [], (d.draft && d.draft.visuals) || []);
      const uses = visuals.some(v => v && Array.isArray(v.values) && v.values.some(vid => closure.has(vid)));
      if (uses) add('dashboard', d.id, d.name || d.id);
    });
    (st.questions || []).forEach(q => {
      if (!q) return;
      try {
        const fields = effectiveQuestionFields(q);
        if ((fields.measures || []).some(mid => closure.has(mid))) add('question', q.id, q.name || q.id);
      } catch (e) {}
    });
    const baseHit = measureDefById(st, id);
    const baseMeasure = baseHit && baseHit.kind === 'measure' ? baseHit.def : null;
    (st.datasets || []).forEach(ds => {
      if (!ds || !Array.isArray(ds.tables)) return;
      let uses = false;
      if (baseMeasure && baseMeasure.table && ds.tables.indexOf(baseMeasure.table) >= 0) uses = true;
      if (uses) add('model', ds.id, ds.name || ds.id);
    });
  } else if (k === 'model') {
    (st.dashboards || []).forEach(d => {
      if (!d) return;
      const uses = d.dataset === id || (d.draft && d.draft.dataset === id);
      if (uses) add('dashboard', d.id, d.name || d.id);
    });
  } else if (k === 'question') {
    (st.datasets || []).forEach(ds => {
      if (ds && (ds.questionId === id || (ds.origin === 'question' && ds.questionId === id))) add('model', ds.id, ds.name || ds.id);
    });
  }
  return out;
}
exports.usersOf = usersOf;

function draftMeasuresOf(state, dash) {
  const st = state || {};
  const out = [];
  const outSeen = new Set();
  const visited = new Set();
  const defOf = id => {
    const m = (st.measures || []).find(x => x && x.id === id);
    if (m) return { def: m, isCalc: false };
    const c = (st.calcs || []).find(x => x && x.id === id);
    if (c) return { def: c, isCalc: true };
    return null;
  };
  const collect = id => {
    if (id == null || visited.has(id)) return;
    visited.add(id);
    const hit = defOf(id);
    if (!hit) return;
    if (String(hit.def.status || 'Certified') === 'Draft' && !outSeen.has(id)) {
      outSeen.add(id);
      out.push({ id: hit.def.id, name: hit.def.label || hit.def.id });
    }
    if (hit.isCalc && (hit.def.a != null || hit.def.b != null)) {
      collect(hit.def.a);
      collect(hit.def.b);
    }
  };
  ((dash && dash.visuals) || []).forEach(v => {
    if (v && Array.isArray(v.values)) v.values.forEach(collect);
  });
  return out;
}
exports.draftMeasuresOf = draftMeasuresOf;

function uncertifiedOf(state, dash) {
  const st = state || {};
  const out = [];
  const outSeen = new Set();
  const visited = new Set();
  const collect = id => {
    if (id == null || visited.has(id)) return;
    visited.add(id);
    const hit = measureDefById(st, id);
    if (!hit) {
      if (!outSeen.has(id)) {
        outSeen.add(id);
        out.push({ id: id, name: String(id), status: 'missing' });
      }
      return;
    }
    const def = hit.def;
    const status = String(def.status || 'Certified');
    if (status !== 'Certified' && !outSeen.has(id)) {
      outSeen.add(id);
      out.push({ id: def.id, name: def.label || def.id, status: status });
    }
    if (hit.kind === 'metric' && (def.a != null || def.b != null)) {
      collect(def.a);
      collect(def.b);
    }
  };
  ((dash && dash.visuals) || []).forEach(v => {
    if (v && Array.isArray(v.values)) v.values.forEach(collect);
  });
  return out;
}
exports.uncertifiedOf = uncertifiedOf;

function tablesUsedByDash(st, dash, ds) {
  const out = new Set();
  const mMap = new Map();
  (st.measures || []).forEach(m => { if (m && m.id != null) mMap.set(m.id, m); });
  const cMap = new Map();
  (st.calcs || []).forEach(c => { if (c && c.id != null) cMap.set(c.id, c); });
  const walk = (id, seen) => {
    if (id == null || seen.has(id)) return;
    seen.add(id);
    if (cMap.has(id)) {
      const c = cMap.get(id);
      walk(c.a, seen);
      walk(c.b, seen);
      return;
    }
    const m = mMap.get(id);
    if (m && m.table) out.add(m.table);
  };
  (Array.isArray(dash && dash.visuals) ? dash.visuals : []).forEach(v => {
    (v && Array.isArray(v.values) ? v.values : []).forEach(id => walk(id, new Set()));
  });
  if (!out.size && ds && Array.isArray(ds.tables)) ds.tables.forEach(t => out.add(t));
  return Array.from(out);
}
function failingSources(state, dash) {
  const st = state || {};
  if (!dash) return [];
  const dashDsId = dash.dataset;
  const ds = (st.datasets || []).find(d => d && d.id === dashDsId)
    || (dash.draft && (st.datasets || []).find(d => d && d.id === dash.draft.dataset)) || null;
  if (!ds) return [];
  const overall = freshness(ds, st);
  const candidates = [];
  const pushSrc = sid => {
    if (sid == null) return;
    const s = (st.sources || []).find(x => x && x.id === sid);
    if (s && candidates.indexOf(s) < 0) candidates.push(s);
  };
  if (ds.sourceId) pushSrc(ds.sourceId);
  tablesUsedByDash(st, dash, ds).forEach(tid => {
    const table = BI_TABLES[tid];
    if (table && table.source) pushSrc(table.source);
  });
  const out = [];
  const seen = new Set();
  candidates.forEach(s => {
    if (seen.has(s.id)) return;
    seen.add(s.id);
    const probe = Object.assign({}, ds, { sourceId: s.id });
    let fr = null;
    try { fr = freshness(probe, st); } catch (e) { fr = null; }
    if (fr && fr.kind === 'failed') {
      out.push({ id: s.id, name: s.name || s.id, reason: fr.text || (overall && overall.text) || '' });
    }
  });
  if (!out.length && !candidates.length && overall && overall.kind === 'failed') {
    const fallbackId = ds.sourceId || (candidates[0] && candidates[0].id) || ds.id;
    const src = candidates.find(s => s.id === ds.sourceId) || candidates[0] || null;
    out.push({ id: fallbackId, name: (src && (src.name || src.id)) || ds.name || fallbackId, reason: overall.text || '' });
  }
  return out;
}
exports.failingSources = failingSources;

function lineageNodeId(kind, id, parentId) {
  const k = String(kind || '').trim().toLowerCase();
  const idS = id == null ? '' : String(id);
  if (k === 'widget' || k === 'visual') return 'w:' + (parentId == null ? '' : String(parentId)) + ':' + idS;
  if (k === 'source' || k === 'sumber') return 's:' + idS;
  if (k === 'table' || k === 'tabel') return 't:' + idS;
  if (k === 'dataset' || k === 'model') return 'd:' + idS;
  if (k === 'metric' || k === 'measure' || k === 'metrik' || k === 'calc') return 'm:' + idS;
  if (k === 'question') return 'q:' + idS;
  if (k === 'pipeline') return 'p:' + idS;
  return idS;
}
exports.lineageNodeId = lineageNodeId;

let _seedDashIdSet = null;
function seedDashboardIdSet() {
  if (!_seedDashIdSet) {
    _seedDashIdSet = new Set();
    try {
      (seedDashboards() || []).forEach(d => { if (d && d.id) _seedDashIdSet.add(d.id); });
      ((_biDomainData && _biDomainData.domainDashboards) ? _biDomainData.domainDashboards() : []).forEach(d => { if (d && d.id) _seedDashIdSet.add(d.id); });
    } catch (e) {}
  }
  return _seedDashIdSet;
}
function canEditDashboard(dash) {
  if (!dash || typeof dash !== 'object') return false;
  if (dash.kind === 'template' || dash.owner === 'Estrada (template)') return false;
  const info = currentAccountInfo();
  if (!info) return false;
  const owner = String(dash.ownerEmail || '').trim().toLowerCase();
  if (owner) return owner === info.email;
  if (dash.id && seedDashboardIdSet().has(dash.id)) return false;
  return dash.status === 'Draf' || dash.kind === 'custom' || !dash.kind;
}
exports.canEditDashboard = canEditDashboard;
function roleProfileOf(user) {
  let src = user;
  if (src && src.auth) src = src.auth;
  let raw = '', label = '', outlets = [];
  if (src && typeof src === 'object' && (src.esthinkRole !== undefined || src.role !== undefined || src.roleLabel !== undefined || src.outlets !== undefined)) {
    raw = String(src.esthinkRole || src.role || '').trim().toLowerCase();
    if (src.roleLabel) label = String(src.roleLabel);
    else if (raw) label = esthinkRoleLabel(src.esthinkRole || src.role || '');
    outlets = Array.isArray(src.outlets) ? src.outlets.map(v => String(v).trim()).filter(Boolean) : [];
  } else if (user == null) {
    const info = currentAccountInfo();
    if (!info) return { raw: '', label: '', outlets: [], limited: false, missing: true, known: false };
    raw = info.roleRaw; label = info.roleLabel; outlets = info.outlets.slice();
  } else {
    return { raw: '', label: '', outlets: [], limited: false, missing: true, known: false };
  }
  const known = isKnownRoleLabel(label);
  const limited = raw === 'outlet_mgr' || raw === 'outlet_manager' || raw === 'outlet manager' || label === 'Outlet Manager' || outlets.length > 0;
  return { raw, label, outlets, limited, missing: false, known };
}
function roleHasToken(p, tokens) {
  const s = (String(p.raw || '') + ' ' + String(p.label || '')).toLowerCase();
  return tokens.some(t => s.indexOf(t) >= 0);
}
function can(userOrAction, maybeAction) {
  let action = '', user = null;
  if (typeof userOrAction === 'string' && maybeAction == null) { action = userOrAction; user = null; }
  else if (typeof maybeAction === 'string') { action = maybeAction; user = userOrAction; }
  else if (typeof userOrAction === 'string') { action = userOrAction; user = null; }
  else return false;
  const p = roleProfileOf(user);
  if (p.missing || !p.known) return false;
  const special = roleHasToken(p, ['analyst', 'analis', 'implementer', 'metric_owner', 'metric owner', 'auditor', 'dpo']);
  const orgAdmin = p.label === 'Organization Admin' && !special;
  const itViewer = p.label === 'IT Viewer';
  const auditor = roleHasToken(p, ['auditor', 'dpo']) && !orgAdmin;
  const canPrep = orgAdmin || roleHasToken(p, ['analyst', 'analis', 'implementer']);
  const canPipeline = canPrep || itViewer;
  const canMetricCreate = orgAdmin || roleHasToken(p, ['analyst', 'analis', 'metric_owner', 'metric owner', 'implementer']);
  const canMetricCertify = orgAdmin || roleHasToken(p, ['metric_owner', 'metric owner']);
  const canQCreate = canPrep && !p.limited;
  const canSql = roleHasToken(p, ['analyst', 'analis']) && !p.limited;
  const canDash = !itViewer && !auditor;
  const canLineageView = !!p.known;
  const canLineageExport = orgAdmin || roleHasToken(p, ['auditor', 'dpo']);
  switch (String(action || '').trim()) {
    case 'prep.view': return canPrep;
    case 'prep.edit': return canPrep;
    case 'pipeline.view': return canPipeline;
    case 'metric.create': return canMetricCreate;
    case 'metric.certify': return canMetricCertify;
    case 'model.edit': return canPrep;
    case 'question.create': return canQCreate;
    case 'question.sql': return canSql;
    case 'source.edit': return canPrep;
    case 'studio.limits': return orgAdmin;
    case 'dashboard.create': return canDash;
    case 'explore.use': return canDash;
    case 'lineage.view': return canLineageView;
    case 'lineage.export': return canLineageExport;
    default: return false;
  }
}
exports.can = can;
function isMetricCreator(m) {
  const me = currentAccountInfo()?.email;
  return !!(me && m && [m.createdBy, m.ownerEmail].some(email => String(email || '').trim().toLowerCase() === me));
}
exports.isMetricCreator = isMetricCreator;
function canCertify(state, metric) {
  const info = currentAccountInfo();
  if (!info) return { ok: false, reason: 'Tidak ada akun aktif.' };
  let m = metric && typeof metric === 'object' ? metric : null;
  if (m && m.id != null && m.createdBy == null && state) {
    const hit = measureDefById(state, m.id);
    if (hit) m = Object.assign({}, hit.def, m);
  }
  if (!m) {
    const hit = measureDefById(state || {}, metric);
    m = hit ? hit.def : null;
  }
  if (!m) return { ok: false, reason: 'Metrik tidak ditemukan.' };
  if (!can('metric.certify')) return { ok: false, reason: 'Hanya Organization Admin atau Metric Owner yang dapat meninjau dan mensertifikasi metrik.' };
  const creator = String(m.createdBy || '').trim().toLowerCase();
  if (creator && creator === info.email) return { ok: false, reason: 'Pembuat metrik tidak dapat meninjau atau mensertifikasi metriknya sendiri.' };
  return { ok: true, reason: '' };
}
exports.canCertify = canCertify;
function guardPage(el, aksi) {
  if (can(aksi)) return true;
  try {
    if (typeof window !== 'undefined' && window.__biStudio && typeof window.__biStudio.guardPage === 'function') {
      return window.__biStudio.guardPage(el, aksi, { can: can });
    }
  } catch (e) {}
  try {
    if (el) el.innerHTML = '<div data-bi-no-access="1" style="padding:24px;font-size:13px">Tidak ada akses ke halaman ini. <a href="#/esthink-bi-dash" class="btn-sm" data-bi-go-dashboard>Ke Dashboard</a></div>';
  } catch (e) {}
  return false;
}
exports.guardPage = guardPage;
function maySeeReviewedDef(it, info) {
  if (!it || !info) return false;
  const status = String(it.status || '');
  if (status === 'Reviewed' || it.submitted) return canCertify(null, it).ok;
  if (status === 'Certified') {
    const hist = Array.isArray(it.history) ? it.history : [];
    if (!hist.some(e => e && (e.to === 'Reviewed' || e.to === 'Certified'))) return false;
    return canCertify(null, it).ok;
  }
  return false;
}
function metricStatusResult(stateObj, ok, reason) {
  const out = Object.assign({}, stateObj && typeof stateObj === 'object' ? stateObj : {});
  try { Object.defineProperty(out, 'ok', { value: !!ok, enumerable: true, configurable: true, writable: true }); } catch (e) { out.ok = !!ok; }
  if (reason != null && reason !== '') {
    try { Object.defineProperty(out, 'reason', { value: String(reason), enumerable: false, configurable: true }); } catch (e) {}
  }
  try { Object.defineProperty(out, 'state', { value: out, enumerable: false, configurable: true }); } catch (e) {}
  return out;
}
/** entry.submitted: metrik tetap Draft tetapi diajukan, jadi terlihat oleh peninjau. */
function setMetricStatus(state, metricId, status, entry) {
  const st = state || {};
  const info = currentAccountInfo();
  if (!info) return metricStatusResult(st, false, 'Tidak ada akun aktif.');
  const hit = measureDefById(st, metricId);
  if (!hit) return metricStatusResult(st, false, 'Metrik tidak ditemukan.');
  const def = hit.def;
  const cat = hit.kind === 'measure' ? 'measures' : 'calcs';
  const shared = readSharedStoreData();
  const existing = (shared[cat] || []).find(x => x && x.id === metricId) || null;
  let permDef = def;
  if (!permDef.createdBy && existing && existing.createdBy) permDef = Object.assign({}, permDef, { createdBy: existing.createdBy });
  const creator = String(permDef.createdBy || '').trim().toLowerCase();
  const ownerEmail = String(permDef.ownerEmail || (existing && existing.ownerEmail) || '').trim().toLowerCase();
  const isOwner = (creator && creator === info.email) || (ownerEmail && ownerEmail === info.email);
  if (status === 'Certified' || status === 'Reviewed') {
    const chk = canCertify(st, permDef);
    if (!chk.ok) return metricStatusResult(st, false, chk.reason);
  } else if (!isOwner) {
    const chk = canCertify(st, permDef);
    if (!chk.ok) return metricStatusResult(st, false, chk.reason || 'Anda tidak berhak mengubah status metrik ini.');
  }
  const defVersion = Number(def.version) || 1;
  const sharedVersion = existing ? (Number(existing.version) || 1) : 0;
  const nextVersion = Math.max(defVersion, sharedVersion) + 1;
  const baseHistory = (existing && sharedVersion > defVersion && Array.isArray(existing.history))
    ? existing.history
    : (Array.isArray(def.history) ? def.history : []);
  let histEntry = null;
  if (entry && typeof entry === 'object') {
    histEntry = Object.assign({}, entry);
    if (histEntry.by && histEntry.by !== info.email && !histEntry.byLabel) histEntry.byLabel = histEntry.by;
    histEntry.by = info.email;
    histEntry.byEmail = info.email;
    if (!histEntry.byRole) histEntry.byRole = info.roleLabel;
  }
  const nextHistory = histEntry ? baseHistory.concat([histEntry]) : baseHistory.slice();
  const submitted = status === 'Draft' && !!(entry && entry.submitted);
  const nextDef = Object.assign({}, def, { status: status, submitted: submitted, version: nextVersion, history: nextHistory });
  let sharedOk = true;
  if (existing) {
    const updated = Object.assign({}, existing, { status: status, submitted: submitted, version: nextVersion, history: nextHistory });
    shared[cat] = shared[cat].map(x => x && x.id === metricId ? updated : x);
    sharedOk = writeSharedStoreData(shared) !== false;
  } else if (status && (status !== 'Draft' || submitted)) {
    const rec = Object.assign({}, nextDef, { ownerEmail: nextDef.ownerEmail || def.createdBy || info.email });
    shared[cat] = (shared[cat] || []).concat([rec]);
    sharedOk = writeSharedStoreData(shared) !== false;
  }
  if (!sharedOk) return metricStatusResult(st, false, 'Penyimpanan penuh atau tidak tersedia — status metrik tidak tersimpan.');
  const out = Object.assign({}, st);
  out[cat] = (st[cat] || []).map(x => x && x.id === metricId ? nextDef : x);
  return metricStatusResult(out, true);
}
exports.setMetricStatus = setMetricStatus;

exports.loadStudioShared = readSharedDashboards;
exports.saveStudioShared = writeSharedDashboards;
function reconcileSharedDefinitions(state) {
  const info = currentAccountInfo();
  if (!info || !state) return state;
  const store = readSharedStoreData();
  const mine = info.email;
  let cur = state;
  try {
    const renames = makeDefRemaps(state, store, mine);
    if (renames) cur = applyDefRenames(state, renames);
  } catch (e) {}
  const out = Object.assign({}, cur);
  SHARED_DEF_CATS.forEach(cat => {
    const arr = Array.isArray(cur[cat]) ? cur[cat] : [];
    const map = defsMapFromItems(store[cat]);
    let changed = false;
    const next = arr.map(item => {
      if (!item || item.id == null) return item;
      const sd = map.get(item.id);
      if (!sd) return item;
      const sOwner = String(sd.ownerEmail || '').trim().toLowerCase();
      const iOwner = String(item.ownerEmail || '').trim().toLowerCase();
      if (sOwner && sOwner !== mine) {
        if (iOwner && iOwner !== mine) {
          changed = true;
          return Object.assign({}, sd);
        }
        return item;
      }
      if (!sOwner || sOwner === mine) {
        const merged = mergeSharedDef(item, sd);
        if (merged.status !== item.status || merged.version !== item.version || JSON.stringify(merged.history || []) !== JSON.stringify(item.history || []) || merged.label !== item.label || merged.methodNote !== item.methodNote) {
          changed = true;
          return merged;
        }
      }
      return item;
    });
    out[cat] = changed ? next : arr;
  });
  return out;
}
exports.reconcileSharedDefinitions = reconcileSharedDefinitions;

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
const BULAN = exports.BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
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
    case 'minggu':
      return row.date ? _intelFilter.weekStartISO(String(row.date).slice(0, 10)) : undefined;
    case 'hari':
      return row.date ? String(new Date(row.date + 'T00:00:00').getDay()) : undefined;
    case 'outlet':
      return o.outlet;
    case 'region':
      return o.region;
    case 'format':
      return o.format;
    default: {
      const dd = BI_DIMS.find(x => x.id === dimId);
      return row[dd && dd.from ? dd.from : dimId];
    }
  }
}
function dimLabel(dimId, v) {
  if (v == null) return '—';
  if (dimId === 'tanggal') return fmtDate(v);
  if (dimId === 'bulan') return monthLabel(v);
  if (dimId === 'minggu') return 'Mg ' + fmtDate(v);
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

// ── Interval waktu Explorer (hari/minggu/bulan) ──────────────────────────────
// Satu sumber hubungan id interval intelFilter ↔ dimensi waktu BI.
const TIME_BUCKET_DIMS = exports.TIME_BUCKET_DIMS = ['tanggal', 'minggu', 'bulan'];
const TIME_DIM_BY_INTERVAL = exports.TIME_DIM_BY_INTERVAL = { '1d': 'tanggal', '1w': 'minggu', '1mo': 'bulan' };
const INTERVAL_BY_TIME_DIM = exports.INTERVAL_BY_TIME_DIM = { tanggal: '1d', minggu: '1w', bulan: '1mo' };
exports.isTimeBucketDim = id => TIME_BUCKET_DIMS.indexOf(id) >= 0;
/** Rentang kalender utuh satu kelompok waktu. → { from, to } ISO inklusif. */
function bucketSpan(dimId, key) {
  const k = String(key == null ? '' : key).slice(0, 10);
  if (dimId === 'minggu') {
    const from = _intelFilter.weekStartISO(k);
    const d = new Date(from + 'T00:00:00Z');
    const to = new Date(d.getTime() + 6 * 86400000).toISOString().slice(0, 10);
    return { from, to };
  }
  if (dimId === 'bulan') {
    const y = +k.slice(0, 4), m = +k.slice(5, 7);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
  }
  return { from: k, to: k }; // tanggal: satu hari
}
exports.bucketSpan = bucketSpan;
/** Minggu/bulan dianggap parsial bila rentang terpilih atau hari ini memotongnya. */
function isPartialBucket(dimId, key, from, to, today = BI_TODAY) {
  if (dimId !== 'minggu' && dimId !== 'bulan') return false;
  const s = bucketSpan(dimId, key);
  return (!!from && s.from < from) || (!!to && s.to > to) || (!!today && s.to > today);
}
exports.isPartialBucket = isPartialBucket;
/** Kumpulan kunci kelompok yang parsial untuk sebuah dimensi waktu. */
function partialBucketKeys(dimId, keys, from, to, today = BI_TODAY) {
  const out = new Set();
  (keys || []).forEach(k => { if (k != null && isPartialBucket(dimId, k, from, to, today)) out.add(String(k)); });
  return out;
}
exports.partialBucketKeys = partialBucketKeys;

// Format angka tidak membedakan jumlah transaksi, orang, dan energi.
exports.metricUnitErrors = (def, a, b, state = { measures: [a, b] }, add = () => {}) => {
  const error = (field, message) => {
    add(field, message);
    return [message];
  };
  const { unit: left, money: moneyA } = metricUnit(state, a?.id);
  const { unit: right, money: moneyB } = metricUnit(state, b?.id);
  const label = u => u.replace(/\bidr\b/g, 'Rupiah');
  if (def.op === '+' && left !== right)
    return error('b', 'Tidak dapat menjumlahkan ' + label(left) + ' dengan ' + label(right) + '. Pilih metrik B dengan satuan yang sama dengan A.');
  if (def.op === '-' && left !== right)
    return error('b', 'Satuan A dan B tidak sama untuk tambah/kurang (' + label(left) + ' dan ' + label(right) + ')');
  if (def.op === '*' && moneyA && moneyB)
    return error('b', 'Perkalian dua Rupiah tidak valid satuannya');
  const monetary = def.op === '/' ? moneyA && !moneyB : moneyA || moneyB;
  if (def.fmt === 'idr' && !monetary)
    return error('fmt', 'Hasil bukan Rupiah. Pilih Desimal atau, untuk rasio, Persen dengan skala 100.');
  if (def.op === '/' && def.fmt === 'pct' && Number(def.scale) !== 100)
    return error('scale', 'Format Persen untuk rasio butuh skala 100');
  return [];
};

// Kolom tanggal bisa berganti nama saat pipeline mengelompokkan data.
function dateKey(columns) {
  const dates = (columns || []).filter(c => c.type === 'date');
  return (dates.find(c => c.name === 'date') || dates[0])?.name;
}
function includeDate(span, date) {
  if (!date) return;
  if (!span.from || date < span.from) span.from = date;
  if (!span.to || date > span.to) span.to = date;
}
function dataRange(rows, columns) {
  const key = dateKey(columns), span = {};
  if (key) rows.forEach(row => includeDate(span, row[key]?.slice(0, 10)));
  return span.from ? span : null;
}
exports.dataRange = dataRange;
exports.initialPeriod = span => {
  const d = exports.DEFAULT_RANGE;
  return span && (span.to < d.from || span.from > d.to) ? span : d;
};
function inPeriod(date, from, to) {
  return !(from || to) || !!date && (!from || date >= from) && (!to || date <= to);
}
exports.periodRows = (rows, columns, period) => {
  const key = dateKey(columns);
  return key ? rows.filter(row => inPeriod(row[key]?.slice(0, 10), period.from, period.to)) : rows;
};
function timeMode(tables) {
  const timed = tables.filter(id => dateKey(BI_TABLES[id]?.columns) || BI_TABLES[id]?.rows[0]?.month);
  return !timed.length ? 'fixed' : timed.length === tables.length ? 'dated' : 'mixed';
}
exports.timeMode = timeMode;
exports.reportTime = (dash, state) => {
  const ids = (dash.visuals || []).flatMap(v => v.values || []);
  const tables = ids.flatMap(id => tablesOfMeasure(id, state.measures, state.calcs));
  return timeMode(tables.length ? tables : state.datasets.find(d => d.id === dash.dataset)?.tables || []);
};
exports.periodLabel = span => span?.from ? span.from + ' – ' + span.to : 'tanggal tidak diketahui';
exports.coverageLabel = stats => (stats || []).map(x =>
  (x.fixed ? 'Seluruh data · ' : '') + (x.from || x.fixed ? exports.periodLabel(x) + ' · ' : '') +
  x.count.toLocaleString('id-ID') + ' baris' + (x.fixed ? ' tanpa tanggal' : '') +
  (x.aggregations.length ? ' · ' + x.aggregations.join(', ') : '')
).join(' | ');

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
  function bindFormula(id, node, table) {
    if (!node.op) mById[id] = { ...node, id, table };
    else {
      cById[id] = { ...node, id, a: id + ':a', b: id + ':b' };
      bindFormula(id + ':a', node.a, table);
      bindFormula(id + ':b', node.b, table);
    }
  }
  const base = new Set();
  const need = id => {
    if (mById[id]?.formula) {
      const m = mById[id];
      delete mById[id];
      bindFormula(id, m.formula, m.table);
    }
    if (mById[id]) base.add(id);else if (cById[id]) {
      need(cById[id].a);
      need(cById[id].b);
    }
  };
  measures.forEach(need);
  const groups = new Map();
  const notes = new Set();
  const scope = scopeOf();
  const limited = !!(scope && scope.all === false);
  const scopeKeys = limited ? outletKeySetOfScope(scope) : null;
  const tableInfoCache = new Map();
  const infoForTable = t => {
    if (!t) return null;
    if (!tableInfoCache.has(t)) tableInfoCache.set(t, tableSiteInfo(t));
    return tableInfoCache.get(t);
  };
  if (limited) {
    for (const mid of base) {
      const m = mById[mid];
      const t = m ? BI_TABLES[m.table] : null;
      if (!t) continue;
      const info = infoForTable(t);
      if (!info || (!info.orgData && !info.mapped)) return { rows: [], notes: [], denied: true };
    }
  }
  const stats = new Map();
  const mode = timeMode([...base].map(id => mById[id].table));
  // Jangan menggabungkan pembilang terfilter dengan penyebut sepanjang waktu.
  if (mode === 'mixed' && (from || to)) return { rows: [], mixed: true, notes: [], total: () => ({}) };
  const fm = from?.slice(0, 7),
    tm = to?.slice(0, 7);
  for (const mid of base) {
    const m = mById[mid];
    const t = BI_TABLES[m.table];
    if (!t) return { rows: [], notes: [], denied: true };
    const info = limited ? infoForTable(t) : null;
    const keyDate = dateKey(t.columns);
    // Dua ukuran pada baris yang sama dihitung sekali, kecuali cakupan zonanya berbeda.
    const scopeId = JSON.stringify([m.table, m.filterZone]);
    const firstMeasure = !stats.has(scopeId);
    if (firstMeasure) stats.set(scopeId, {
      fixed: mode === 'fixed', ...(mode === 'fixed' && t.inputRange), count: 0, aggregations: []
    });
    const stat = stats.get(scopeId);
    stat.aggregations.push(aggregationSql(m));
    const usable = dims.filter(d => BI_DIMS.find(x => x.id === d)?.tables.includes(m.table));
    if (usable.length < dims.length) notes.add(`${m.label} tidak punya ${dims.filter(d => !usable.includes(d)).map(d => BI_DIMS.find(x => x.id === d)?.label).join(', ')}`);
    for (const row of t.rows) {
      if (limited && info && !rowAllowedByScope(info, row, scopeKeys)) continue;
      if (m.filterZone && row.zona && row.zona !== m.filterZone) continue;
      const date = keyDate && row[keyDate]?.slice(0, 10);
      if (keyDate && !inPeriod(date, from, to)) continue;
      if (!keyDate && row.month && (fm && row.month < fm || tm && row.month > tm)) continue;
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
      if (firstMeasure) {
        stat.count++;
        includeDate(stat, date || row.month);
      }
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
      if (v == null) continue;
      if (m.agg === 'distinct') {
        (a.unique ||= new Set()).add(v);
      } else if (m.agg === 'count') {
        a.n++;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        a.sum += v;
        a.n++;
        a.max = Math.max(a.max, v);
        a.min = Math.min(a.min, v);
      }
    }
  }
  const val = (acc, id) => {
    if (mById[id]) {
      const a = acc[id];
      if (!a) return null;
      const ag = mById[id].agg;
      if (ag === 'distinct') return a.unique?.size || 0;
      if (ag === 'count') return a.n;
      if (!a.n) return null;
      return ag === 'avg' ? a.sum / a.n : ag === 'max' || ag === 'min' ? a[ag] : a.sum;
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
  // Total baris tertentu dari hasil ini, dihitung dari kelompoknya, bukan dengan menjumlahkan angka yang tampil.
  const total = list => {
    const acc = {};
    list.forEach(r => Object.entries((groups.get(r._k) || { _acc: {} })._acc).forEach(([id, a]) => {
      const t = acc[id] || (acc[id] = { sum: 0, n: 0, max: -Infinity, min: Infinity });
      if (a.unique) a.unique.forEach(v => (t.unique ||= new Set()).add(v));
      t.sum += a.sum;
      t.n += a.n;
      t.max = Math.max(t.max, a.max);
      t.min = Math.min(t.min, a.min);
    }));
    return Object.fromEntries(measures.map(id => [id, val(acc, id)]));
  };
  return {
    rows,
    coverage: [...stats.values()],
    notes: [...notes],
    denied: false,
    total
  };
}

// ── Pembanding periode ────────────────────────────────────────────────────────
/** Apakah tabel punya data untuk seluruh periode pembanding. Tabel bulanan hanya bisa membandingkan bulan utuh yang tidak beririsan. */
function tableCovers(t, now, past) {
  const first = k => t.rows.reduce((a, r) => r[k] && (!a || r[k] < a) ? r[k] : a, '');
  const date = first(dateKey(t.columns));
  if (date) return date <= past.from;
  const month = first('month');
  const span = r => (r.to.slice(0, 4) - r.from.slice(0, 4)) * 12 + (r.to.slice(5, 7) - r.from.slice(5, 7));
  return !!month && month <= past.from.slice(0, 7) && past.to.slice(0, 7) < now.from.slice(0, 7) && span(now) === span(past);
}
/** Filter Tanggal atau Bulan dijadikan batas periode, supaya yang digeser adalah periode yang benar-benar tampil.
 *  → null bila filternya tidak bisa menjadi satu periode. */
function periodOf({ filters = {}, from, to }) {
  const rest = { ...filters };
  for (const [id, vals] of Object.entries(filters)) {
    if (!vals?.length || id === 'hari' || BI_DIMS.find(d => d.id === id)?.kind !== 'date') continue;
    const v = String(vals[0]);
    if (vals.length > 1 || !['tanggal', 'bulan'].includes(id)) return null;
    const first = id === 'bulan' ? v + '-01' : v;
    const last = id === 'bulan' ? new Date(Date.UTC(v.slice(0, 4), v.slice(5, 7), 0)).toISOString().slice(0, 10) : v;
    if (first > from) from = first;
    if (last < to) to = last;
    delete rest[id];
  }
  return from <= to ? { filters: rest, from, to } : null;
}
/** Query yang sama pada periode pembanding. compare: id dari COMPARISONS di intelFilter.
 *  → null bila tanpa pembanding; values[id] null bila data periode itu tidak lengkap. now: periode yang dibandingkan. */
function comparePeriod(query, compare) {
  const now = periodOf(query) || query, bisa = now !== query;
  const range = _intelFilter.comparisonRange(now.from, now.to, compare);
  if (!range) return null;
  query = { ...query, ...now };
  const past = runQuery({ ...query, ...range });
  const covered = !bisa ? [] : query.measures.filter(id => {
    const tables = tablesOfMeasure(id, query.measureDefs, query.calcDefs);
    return tables.length && tables.every(t => BI_TABLES[t] && tableCovers(BI_TABLES[t], query, range));
  });
  const total = past.denied ? {} : past.total(past.rows);
  return {
    ...range,
    now: { from: now.from, to: now.to },
    rows: past.rows.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !query.measures.includes(k) || covered.includes(k)))),
    values: Object.fromEntries(query.measures.map(id => [id, covered.includes(id) && total[id] != null ? total[id] : null]))
  };
}
exports.comparePeriod = comparePeriod;
/** Pembanding bawaan sebuah dashboard. Disimpan di isi dashboard sebagai `compare`, dan bisa diganti lewat alamat saat dilihat. */
exports.dashCompare = dash => dash?.compare || 'prev';
/** Selisih dua periode: poin persen untuk ukuran persen, selain itu persen. */
exports.changeOf = (def, now, past) => now == null || past == null ? null : def.fmt === 'pct' ? now - past : _intelFilter.delta(now, past);
const NAIK_BURUK = new Set(['kwh', 'biaya_energi', 'energi_vs_pendapatan',
  'hc_menit_tunggu', 'hc_lewat_spm', 'hc_biaya_unit', 'hc_menit_tahap', 'hc_menit_discharge', 'hc_biaya_sdm', 'hc_menit_tanggap', 'hc_kasus_boarding', 'hc_menit_boarding',
  'hc_tunggu', 'hc_pct_lewat_spm', 'hc_menit_per_tahap', 'hc_alos', 'hc_discharge', 'hc_pasien_per_perawat', 'hc_sdm_per_pasien', 'hc_tanggap', 'hc_boarding',
  'mf_scrap', 'mf_detik_siklus', 'mf_biaya_material', 'mf_biaya_labor', 'mf_biaya_overhead', 'mf_biaya_total', 'mf_menit_down', 'mf_kejadian_down', 'mf_biaya_down', 'mf_intrusi', 'mf_stok_lambat',
  'mf_scrap_rate', 'mf_siklus_takt', 'mf_cpu', 'mf_cost_variance', 'mf_mttr', 'mf_dio',
  'bd_kwh', 'bd_kwh_boros', 'bd_co2', 'bd_kwh_chiller', 'bd_tunggakan', 'bd_opex', 'bd_eui', 'bd_kwh_per_orang', 'bd_pct_boros', 'bd_kw_rt', 'bd_opex_per_pengunjung',
  'fin_hpp', 'fin_opex', 'fin_beban_lain', 'fin_saldo_piutang', 'fin_biaya', 'fin_biaya_vs_anggaran', 'fin_der', 'fin_dso', 'fin_dio']);
const NAIK_NETRAL = new Set(['target', 'staf_rencana', 'hc_klaim',
  'hc_pasien_tahap', 'hc_tt_tersedia', 'hc_tt_terisi', 'hc_pasien_keluar', 'hc_hari_rawat', 'hc_perawat', 'hc_kasus_igd', 'hc_staf_jadwal', 'hc_bor',
  'mf_menit_rencana', 'mf_output_ideal', 'mf_target', 'mf_detik_takt', 'mf_op_standar', 'mf_biaya_standar', 'mf_cpu_standar', 'mf_deteksi_apd', 'mf_nilai_stok', 'mf_hpp_bulan', 'mf_coverage_op',
  'bd_kapasitas_jam', 'bd_luas', 'bd_footfall_base', 'bd_kap_fas', 'bd_puncak', 'bd_rt', 'bd_ditagih',
  'fin_ang_pendapatan', 'fin_ang_biaya', 'fin_persediaan', 'fin_piutang', 'fin_liab_lancar', 'fin_utang_usaha', 'fin_total_aset', 'fin_total_liab', 'fin_dampak', 'fin_dpo']);
/** Arti kenaikan satu ukuran: 'baik', 'buruk', atau 'netral'. Ukuran buatan pengguna netral karena artinya tidak diketahui. */
exports.riseMeaning = id => NAIK_BURUK.has(id) ? 'buruk'
  : NAIK_NETRAL.has(id) || ![...BI_MEASURES_SEED, ...BI_CALCS_SEED, ..._biDomainData.DOMAIN_MEASURES, ..._biDomainData.DOMAIN_CALCS].some(m => m.id === id) ? 'netral' : 'baik';

// ── Telusur dari grafik ───────────────────────────────────────────────────────
/** Dimensi yang bisa merinci semua ukuran ini. Tingkat berikutnya di BI_DRILL lebih dulu. */
exports.breakoutDims = ({ measures, measureDefs, calcDefs, used = [] }) => {
  const tables = [...new Set(measures.flatMap(id => tablesOfMeasure(id, measureDefs, calcDefs)))];
  const next = used.map(d => BI_DRILL[d]);
  return !tables.length ? [] : BI_DIMS.filter(d => !used.includes(d.id) && tables.every(t => d.tables.includes(t)))
    .sort((a, b) => next.includes(b.id) - next.includes(a.id));
};
/** Grafik otomatis: garis untuk waktu, batang untuk kategori (FSD EX-02). */
exports.autoVisual = dims => (BI_DIMS.find(d => d.id === dims[0]) || {}).kind === 'date' ? 'line' : 'bar';
/** Baris di balik angka, satu daftar per ukuran dasar, serinci semua dimensi modelnya. Dibaca lewat runQuery, bukan
 *  dari baris tabel: model hasil Question menyimpan baris tabel asalnya, yang bisa lebih rinci daripada yang dibagikan. */
exports.sourceRows = ({ measures, filters, from, to, measureDefs, calcDefs, limit = 200 }) => {
  if (!can('explore.use')) return { denied: true, lists: [] };
  const base = new Set();
  const need = (id, depth = 0) => {
    const m = measureDefs.find(x => x.id === id), c = calcDefs.find(x => x.id === id);
    if (m) base.add(m); else if (c && depth < 6) [c.a, c.b].forEach(x => need(x, depth + 1));
  };
  measures.forEach(id => need(id));
  const lists = [...base].map(m => {
    const own = BI_DIMS.filter(d => d.tables.includes(m.table));
    const dims = own.filter(d => d.id !== 'hari' && (d.id !== 'bulan' || !own.some(x => x.id === 'tanggal')));
    const res = runQuery({ dims: dims.map(d => d.id), measures: [m.id], filters, from, to, measureDefs, calcDefs });
    return res.denied ? null : { measure: m, table: BI_TABLES[m.table].label, dims, count: res.rows.length, rows: res.rows.slice(0, limit) };
  });
  return lists.includes(null) ? { denied: true, lists: [] } : { denied: false, lists };
};

// ── Tampilan di alamat ────────────────────────────────────────────────────────
// Satu bentuk untuk dashboard dan Explore, supaya tautan membuka tampilan yang sama.
/** view: { range, compare, filters: { dim: [nilai] }, cross: { dim, value } } → parameter alamat. */
exports.viewParams = ({ range, compare, filters = {}, cross }) => ({
  dari: range.from,
  sampai: range.to,
  ...(compare ? { banding: compare } : {}),
  ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v?.length).map(([d, v]) => ['f.' + d, String(v[0])])),
  ...(cross ? { ['pilih.' + cross.dim]: String(cross.value) } : {})
});
/** Kebalikannya. Nilai di luar dimensi yang diizinkan atau di luar cakupan akun dibuang dan dilaporkan di `dropped`. */
exports.readViewParams = (params, dims) => {
  const iso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(new Date(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const { dari, sampai, banding } = params || {};
  const out = {
    range: iso(dari) && iso(sampai) && dari <= sampai && sampai <= BI_TODAY ? { from: dari, to: sampai } : null,
    compare: _intelFilter.COMPARISONS.some(c => c.id === banding) ? banding : null,
    filters: {},
    cross: null,
    dropped: []
  };
  out.badRange = !!(dari || sampai) && !out.range;
  Object.entries(params || {}).forEach(([k, v]) => {
    const [, jenis, dim] = /^(f|pilih)\.(.+)$/.exec(k) || [];
    if (!jenis) return;
    const known = dims.includes(dim) ? exports.valueFromText(dim, v) : undefined;
    if (known === undefined) out.dropped.push(dimLabelOf(dim));
    else if (jenis === 'f') out.filters[dim] = [known];
    else out.cross = { dim, value: known };
  });
  return out;
};
const MAX_EXPLORE_MEASURES = exports.MAX_EXPLORE_MEASURES = 5;
const EXPLORE_INTERVALS = ['1d', '1w', '1mo'];
const EXPLORE_SORTS = ['none', 'desc', 'asc'];
const EXPLORE_TOPNS = [5, 10];
/** Tampilan Explore → parameter alamat. Pilihan baru (interval, banding, urut, top) ikut tersimpan. */
exports.exploreParams = ({ dataset, row, col, measures, range, filters, interval, compare, sort, topN }) => ({
  model: dataset,
  ...(row ? { baris: row } : {}),
  ...(col ? { kolom: col } : {}),
  ukuran: (measures || []).slice(0, MAX_EXPLORE_MEASURES).join(','),
  ...(interval ? { interval } : {}),
  ...exports.viewParams({ range, filters, compare }),
  ...(sort && sort !== 'none' ? { urut: sort } : {}),
  ...(topN ? { top: String(topN) } : {})
});
/** Kebalikannya. → null bila model tidak ada atau akun ini tidak boleh membukanya.
 *  Nilai baru yang tidak valid jatuh ke bawaan; tautan lama tanpa parameter baru tetap jalan. */
exports.readExploreParams = (params, st) => {
  const ds = st.datasets.find(d => d.id === (params || {}).model);
  if (!ds || modelAccess(st, ds.id) !== 'ok') return null;
  const F = fieldsOf(ds, st.measures, st.calcs);
  const dims = F.dims.map(d => d.id), ids = [...F.measures, ...F.calcs].map(m => m.id);
  const pick = v => dims.includes(v) ? v : null;
  const top = +(params || {}).top;
  return {
    ...exports.readViewParams(params, dims),
    dataset: ds.id,
    row: pick(params.baris),
    col: params.kolom !== params.baris ? pick(params.kolom) : null,
    measures: [...new Set(String(params.ukuran || '').split(','))].filter(id => ids.includes(id)).slice(0, MAX_EXPLORE_MEASURES),
    interval: EXPLORE_INTERVALS.includes((params || {}).interval) ? params.interval : null,
    sort: EXPLORE_SORTS.includes((params || {}).urut) ? params.urut : 'none',
    topN: EXPLORE_TOPNS.includes(top) ? top : 0
  };
};
const dimLabelOf = id => (BI_DIMS.find(d => d.id === id) || { label: 'tidak dikenal' }).label;

// ── Widget baru ke dashboard yang sudah ada ───────────────────────────────────
const MAX_WIDGETS = 12;
/** Alasan dashboard tidak bisa ditambah widget lagi; kosong bila masih muat. */
const widgetLimit = exports.widgetLimit = dash => (dash.visuals || []).length >= MAX_WIDGETS ? `Maksimal ${MAX_WIDGETS} visual per dashboard (batas performa).` : '';
/** Tambah satu widget ke draf dashboard. → { dash } atau { error } dengan alasan yang bisa ditampilkan. */
exports.addWidget = (dash, visual, dsId) => {
  if (!canEditDashboard(dash)) return { error: 'Anda tidak bisa mengedit dashboard ini.' };
  const isi = editable(dash);
  if (isi.dataset !== dsId) return { error: 'Dashboard ini memakai model data lain.' };
  if (widgetLimit(isi)) return { error: widgetLimit(isi) };
  return { dash: saveDraft(dash, { ...isi, visuals: [...(isi.visuals || []), visual] }) };
};
/** Nilai asli dari teks atribut atau alamat; 'null' berarti nilai kosong. → undefined bila tidak ada di cakupan akun. */
exports.valueFromText = (dimId, text) => text === 'null' ? null : distinctValues(dimId).find(v => String(v) === String(text));
function distinctValues(dimId) {
  const set = new Set();
  const d = BI_DIMS.find(x => x.id === dimId);
  const scope = scopeOf();
  const limited = !!(scope && scope.all === false);
  const scopeKeys = limited ? outletKeySetOfScope(scope) : null;
  for (const tid of d?.tables || []) {
    const t = BI_TABLES[tid];
    if (!t) continue;
    const info = limited ? tableSiteInfo(t) : null;
    if (limited && (!info || (!info.orgData && !info.mapped))) continue;
    for (const r of t.rows) {
      if (limited && !rowAllowedByScope(info, r, scopeKeys)) continue;
      const v = dimValue(dimId, r);
      if (v != null) set.add(v);
    }
  }
  return [...set].sort(dimSort(dimId));
}

// ── Question, Model dari Question, SQL read-only, kesegaran ──────────────────
const MAX_QUESTION_ROWS = exports.MAX_QUESTION_ROWS = 10000;
const SQL_TABLE_ALIASES = {
  [exports.GSHEET_SAMPLE.tabs[0].name.toLowerCase()]: 'transactions',
  [exports.GSHEET_SAMPLE.tabs[1].name.toLowerCase()]: 'targets',
  'public.penjualan_harian': 'transactions',
  'erp.sales_order': 'transactions',
  'dbo.factsales': 'transactions',
  'public.absensi_harian': 'attendance',
  'building · energy_meter_daily': 'energy'
};
const DIM_DESCENDANTS = {
  tanggal: ['bulan', 'hari'],
  outlet: ['region', 'format']
};
const COUNT_OPS = ['count', 'distinct'];
const NUMBER_OPS = ['sum', 'avg', 'min', 'max', ...COUNT_OPS];
const SQL_WRITE_WORDS = {
  insert: 1,
  update: 1,
  delete: 1,
  drop: 1,
  alter: 1,
  truncate: 1,
  create: 1,
  grant: 1,
  revoke: 1,
  merge: 1,
  replace: 1,
  call: 1,
  exec: 1,
  execute: 1,
  copy: 1,
  vacuum: 1,
  attach: 1,
  detach: 1,
  pragma: 1,
  commit: 1,
  rollback: 1
};
function normSqlTableName(name) {
  return String(name == null ? '' : name).trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*·\s*/g, ' · ');
}
function resolveTable(name) {
  if (name == null) return null;
  const raw = String(name).trim();
  if (!raw) return null;
  if (Object.prototype.hasOwnProperty.call(BI_TABLES, raw)) return raw;
  const lower = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(BI_TABLES, lower)) return lower;
  const norm = normSqlTableName(raw);
  if (SQL_TABLE_ALIASES[norm]) {
    const aliasId = SQL_TABLE_ALIASES[norm];
    return BI_TABLES[aliasId] ? aliasId : null;
  }
  for (const t of Object.values(BI_TABLES)) {
    if (t && t.name && normSqlTableName(t.name) === norm) return t.id;
  }
  return null;
}
exports.resolveTable = resolveTable;
// Data dan Sheet1 adalah nama generik dari wizard unggah. Cocokkan skema
// versi aktif sebelum menawarkan simulasi dari katalog.
exports.questionTable = function (source, entry) {
  if (source && source.connector === 'api') {
    const id = source.restTableId || ((source.tables || [])[0]) || ((typeof restTableFromSource === 'function' && restTableFromSource(source) || {}).id);
    const raw = String(entry == null ? '' : entry);
    if (id && (raw === id || raw === String(source.restTableName || '') || raw === '')) {
      if (!BI_TABLES[id] || BI_TABLES[id].source !== source.id) restEnsureTable(source);
      return BI_TABLES[id] && BI_TABLES[id].source === source.id ? id : null;
    }
  }
  const known = resolveTable(entry);
  if (known || source.connector !== 'file') return known;
  const active = (source.versions || []).find(v => source.activeVersionId ? v.id === source.activeVersionId : v.status === 'active');
  const aliases = { bulan: 'month', tanggal: 'date', target: 'target_revenue', outlet: 'outlet_id' };
  const headers = new Set(((active && active.headers) || []).map(h => {
    const key = String(h).trim().toLowerCase();
    return aliases[key] || key;
  }));
  const match = Object.values(BI_TABLES).find(t => t.kind === 'fakta' && t.columns?.length &&
    t.columns.every(c => headers.has(c.name)));
  return match ? match.id : null;
};
// Mart hasil Prep dapat berasal dari koneksi tujuan yang bukan sumber langsung.
function questionSources(state) {
  const sources = (state?.sources || []).filter(s => s.role !== 'target');
  const outputs = new Map();
  for (const d of state?.datasets || []) {
    if (!d.pipelineId || !d.sourceId || !d.tables?.[0] || modelAccess(state, d.id) !== 'ok') continue;
    if (sources.some(s => s.id === d.sourceId)) continue;
    if (!outputs.has(d.sourceId)) outputs.set(d.sourceId, { id: d.sourceId, name: d.location?.connName || d.name, tables: [] });
    outputs.get(d.sourceId).tables.push(d.tables[0]);
  }
  return sources.concat([...outputs.values()]);
}
exports.questionSources = questionSources;

// Validasi pasangan dari URL sebelum menggunakan alias tabel simulasi.
exports.studioTable = function (state, selection) {
  const src = questionSources(state).find(s => s.id === selection?.source);
  const table = selection?.table;
  if (!src?.tables?.includes(table)) return null;
  const base = exports.questionTable(src, table);
  return base && BI_TABLES[base] ? { source: src.id, table, base } : null;
};
// Draf menyimpan nama fisik tabel, sedangkan pemilih memakai ID atau alias koneksi.
exports.draftTable = function (state, draft) {
  const src = questionSources(state).find(s => s.id === draft?.sourceId);
  const table = src?.tables?.find(entry => exports.questionTable(src, entry) === draft.base &&
    (entry === draft.table || BI_TABLES[entry]?.name === draft.table));
  return table ? { source: src.id, table } : null;
};
exports.questionExample = function (table, dims, measures, params) {
  const groups = ['outlet', 'tanggal', 'bulan'].map(id => dims.find(d => d.id === id))
    .filter(Boolean).slice(0, 2);
  if (!groups.length && dims.length) groups.push(dims[0]);
  const basic = measures.find(m => m.generated && m.agg === 'sum') || measures.find(m => m.generated);
  const measure = measures.find(m => m.id === params?.metric) || basic || measures[0];
  const subject = measure ? measure.label : table.label;
  const by = groups.map(d => d.label).join(' dan ');
  return {
    name: subject + (by ? ' per ' + by : ''),
    desc: by ? `Bandingkan ${subject} menurut ${by}.` : `Ringkasan ${subject} dari ${table.label}.`,
    dims: groups.map(d => d.id),
    measures: measure ? [measure.id] : []
  };
};
function baseMeasureDefs() {
  return [...BI_MEASURES_SEED, ...((_biDomainData && _biDomainData.DOMAIN_MEASURES) || [])];
}
function baseMeasuresForTable(baseId) {
  return baseMeasureDefs().filter(m => m && m.table === baseId);
}
function aggregationSql(m) {
  return m.agg === 'distinct' ? 'COUNT(DISTINCT ' + m.col + ')' : (m.agg || 'sum').toUpperCase() + '(' + m.col + ')';
}

// ID stabil agar Question lama tetap berupa daftar ID, tanpa menyalin katalog ke penyimpanan.
function questionMetrics(state, table, context) {
  const matches = m => !context || ((!m.sourceId || m.sourceId === context.sourceId) &&
    (!m.sourceTable || m.sourceTable === context.table));
  // ID agregasi hanya menyimpan skema simulasi. Untuk rumus pengguna lama,
  // cocokkan asal yang tersisa hanya bila ada satu pasangan sumber dan tabel.
  let origins;
  function formulaMatches(c, a, b) {
    if (!context?.sourceId || (c.sourceId && c.sourceTable) || seedDefinitionSets().calcs.has(c.id)) return true;
    // Operand yang sudah lolos seleksi dapat mengikat rumus ke koneksi asal.
    if ([a, b].some(m => m.sourceId && m.sourceTable)) return true;
    // Alias yang tersisa setelah koneksi asli dihapus bukan bukti asal.
    if (!c.sourceId && !c.sourceTable && BI_TABLES[table]?.source !== context.sourceId) return false;
    origins ??= questionSources(state).flatMap(src => (src.tables || [])
      .filter(entry => exports.questionTable(src, entry) === table)
      .map(entry => ({ sourceId: src.id, table: BI_TABLES[entry]?.name || entry })));
    const candidates = origins.filter(o => (!c.sourceId || o.sourceId === c.sourceId) &&
      (!c.sourceTable || o.table === c.sourceTable));
    return candidates.length === 1 && candidates[0].sourceId === context.sourceId &&
      candidates[0].table === context.table;
  }
  const columns = BI_TABLES[table]?.columns || [];
  const allowed = new Map();
  const generated = [];
  const aggregationId = (col, agg) => ['agg', table, col, agg].map(encodeURIComponent).join(':');
  for (const c of columns) {
    const ops = c.type === 'number' ? NUMBER_OPS : COUNT_OPS;
    allowed.set(c.name, ops);
    for (const agg of ops) {
      const id = aggregationId(c.name, agg);
      const fmt = COUNT_OPS.includes(agg) ? 'int' : agg === 'avg' ? 'dec' : c.fmt || 'dec';
      const sql = aggregationSql({ agg, col: c.name });
      const label = agg === 'sum' ? 'Total ' + (c.label || c.name) + ' · ' + sql
        : agg === 'count' ? 'Baris berisi nilai · ' + sql : sql;
      generated.push({ id, table, col: c.name, agg, label, sql, fmt, generated: true });
    }
  }
  const defs = new Map();
  const visible = m => !m.status || ['Reviewed', 'Certified'].includes(m.status) ||
    (m.status === 'Draft' && can('metric.create') && isMetricCreator(m));
  for (const m of new Map([...baseMeasureDefs(), ...(state?.measures || [])].map(m => [m.id, m])).values()) {
    if (!m.generated && m.table === table && allowed.get(m.col)?.includes(m.agg || 'sum') && matches(m) && visible(m)) {
      defs.set(m.id, { ...m, sql: aggregationSql(m), aggregationId: aggregationId(m.col, m.agg || 'sum') });
    }
  }
  const byColumn = new Map(generated.map(m => [m.id, m]));
  const calcs = new Map((state?.calcs || BI_CALCS_SEED).map(c => [c.id, c]));
  const levels = new Map();
  function resolve(id, depth = 0) {
    if (byColumn.has(id)) return byColumn.get(id);
    if (defs.has(id)) return defs.get(id);
    const c = calcs.get(id);
    if (!c || depth >= 6 || !matches(c) || !visible(c) || !['+', '-', '*', '/'].includes(c.op)) return;
    const a = resolve(c.a, depth + 1), b = resolve(c.b, depth + 1);
    const level = 1 + Math.max(levels.get(c.a) || 0, levels.get(c.b) || 0);
    const scale = Number(c.scale ?? 1);
    if (!a || !b || level > 6 || !Number.isFinite(scale) || scale <= 0 || !formulaMatches(c, a, b)) return;
    levels.set(id, level);
    const rhs = c.op === '/' ? 'NULLIF(' + b.sql + ', 0)' : b.sql;
    const expr = '(' + a.sql + ' ' + c.op + ' ' + rhs + ')';
    const sql = scale === 1 ? expr : '(' + expr + ' * ' + scale + ')';
    const def = { ...c, sql };
    defs.set(id, def);
    return def;
  }
  for (const id of calcs.keys()) resolve(id);
  return [...defs.values(), ...generated];
}
exports.questionMetrics = questionMetrics;

function expandQuestionDims(dims) {
  const out = [];
  const add = id => {
    if (!id || out.indexOf(id) >= 0) return;
    if (!BI_DIMS.some(d => d.id === id)) return;
    out.push(id);
  };
  (dims || []).forEach(id => {
    add(id);
    (DIM_DESCENDANTS[id] || []).forEach(add);
  });
  return out;
}
/** Filter Question penyusun. Dimensi di question.exclude berarti "bukan": diubah jadi daftar nilai sisanya saat dijalankan, supaya nilai baru ikut masuk. */
function questionFilters(question) {
  const filters = question.filters && typeof question.filters === 'object' ? question.filters : {};
  const exclude = (Array.isArray(question.exclude) ? question.exclude : []).filter(id => Array.isArray(filters[id]) && filters[id].length);
  if (!exclude.length) return filters;
  const out = Object.assign({}, filters);
  exclude.forEach(id => {
    const all = new Set(distinctValues(id));
    ((BI_TABLES[question.base] || {}).rows || []).forEach(row => { const v = dimValue(id, row); if (v != null) all.add(v); });
    const not = new Set(filters[id].map(String));
    // Baris yang nilainya kosong ikut tersaring, sama seperti NOT IN di SQL.
    out[id] = [...all].filter(v => !not.has(String(v)));
    // Daftar kosong berarti "tanpa filter" di runQuery, jadi bila semua nilai dikecualikan dipakai nilai yang mustahil cocok.
    if (!out[id].length) out[id] = ['\u0000tidak ada'];
  });
  return out;
}
function effectiveQuestionFields(question) {
  let dims = Array.isArray(question.dims) ? question.dims.slice() : [];
  let measures = Array.isArray(question.measures) ? question.measures.slice() : [];
  let filters = questionFilters(question);
  if (question.kind === 'sql') {
    const parsed = parseSelect(question.sql, question.table, question.base);
    if (parsed.ok) {
      dims = parsed.dims.slice();
      measures = parsed.measures.slice();
      filters = parsed.filters;
    }
  }
  return { dims, measures, filters };
}
// Urutkan menurut metrik pertama lalu potong Top N pada baris hasil. Dipakai
// bersama oleh visual, tabel, CSV Explore, dan visual tersimpan supaya angkanya
// sama. Baris waktu tidak memakai ini (sumbu waktu tetap kronologis).
function rankRows(rows, { sort = 'none', topN = 0, measure = null } = {}) {
  let out = rows;
  if (measure && sort && sort !== 'none') {
    const desc = sort === 'desc';
    out = out.slice().sort((a, b) => desc
      ? ((b[measure] == null ? -Infinity : b[measure]) - (a[measure] == null ? -Infinity : a[measure]))
      : ((a[measure] == null ? Infinity : a[measure]) - (b[measure] == null ? Infinity : b[measure])));
  }
  if (topN > 0) out = out.slice(0, topN);
  return out;
}
exports.rankRows = rankRows;
function sortQuestionRows(rows, order, dims) {
  // Nilai kosong selalu di akhir, ke arah mana pun diurutkan.
  const keys = order.map(o => ({ ...o, compare: o.by || (dims.includes(o.id) ? dimSort(o.id) : (a, b) => a - b) }));
  if (keys.length) rows = rows.slice().sort((a, b) => {
    for (const { id, desc, compare } of keys) {
      if ((a[id] == null) !== (b[id] == null)) return a[id] == null ? 1 : -1;
      const c = a[id] == null ? 0 : compare(a[id], b[id]);
      if (c) return desc ? -c : c;
    }
    return 0;
  });
  return rows;
}
exports.sortQuestionRows = sortQuestionRows;

function runQuestion(question, state, opts) {
  opts = opts || {};
  if (!question) return { rows: [], notes: [], truncated: false, error: 'Question tidak ditemukan.' };
  let dims, measures, filters, order = [], limit = null;
  if (question.kind === 'sql') {
    const parsed = parseSelect(question.sql, question.table, question.base);
    if (!parsed.ok) return { rows: [], notes: [], truncated: false, error: parsed.reason };
    dims = parsed.dims;
    measures = parsed.measures;
    filters = parsed.filters;
    order = parsed.order;
    limit = parsed.limit;
  } else {
    dims = Array.isArray(question.dims) ? question.dims.slice() : [];
    measures = Array.isArray(question.measures) ? question.measures.slice() : [];
    filters = questionFilters(question);
    const o = question.order;
    if (o && (dims.indexOf(o.id) >= 0 || measures.indexOf(o.id) >= 0)) order = [{ id: o.id, desc: !!o.desc, by: dims.indexOf(o.id) >= 0 ? dimSort(o.id) : (a, b) => a - b }];
    limit = Number(question.limit) || null;
  }
  const catalog = questionMetrics(state, question.base || resolveTable(question.table), question);
  if (!measures.length || measures.some(id => !catalog.some(m => m.id === id))) {
    return { rows: [], notes: [], truncated: false, error: 'Metrik tidak tersedia untuk tabel atau akun ini. Pilih ulang metrik.' };
  }
  const measureDefs = catalog.filter(m => m.table);
  const calcDefs = catalog.filter(m => !m.table);
  let res;
  try {
    res = runQuery({
      dims,
      measures,
      filters,
      from: opts.from || question.range?.from,
      to: opts.to || question.range?.to,
      measureDefs,
      calcDefs
    });
  } catch (e) {
    return { rows: [], notes: [], truncated: false, error: (e && e.message) || 'Query gagal dijalankan.' };
  }
  let rows = res.rows || [];
  rows = sortQuestionRows(rows, order, dims);
  if (limit && limit > 0) rows = rows.slice(0, limit);
  let truncated = false; // dihitung setelah batas baris, supaya "dipotong" hanya muncul bila memang terpotong di batas sistem
  if (rows.length > MAX_QUESTION_ROWS) {
    rows = rows.slice(0, MAX_QUESTION_ROWS);
    truncated = true;
  }
  return { rows, coverage: res.coverage, notes: res.notes || [], truncated, error: null, denied: !!res.denied };
}
exports.runQuestion = runQuestion;
function sqlFail(reason) {
  return {
    ok: false,
    reason
  };
}
function tokenizeSql(sql) {
  const tokens = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      i += 2;
      while (i < n && sql[i] !== '\n' && sql[i] !== '\r') i++;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i = Math.min(n, i + 2);
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      let val = '';
      let closed = false;
      while (j < n) {
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            val += "'";
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        val += sql[j];
        j++;
      }
      if (!closed) return { error: 'Tanda kutip string tidak ditutup.' };
      tokens.push({ type: 'string', value: val });
      i = j;
      continue;
    }
    if (ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      let val = '';
      let closed = false;
      while (j < n) {
        if (sql[j] === quote) {
          if (sql[j + 1] === quote) {
            val += quote;
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        val += sql[j];
        j++;
      }
      if (!closed) return { error: 'Tanda kutip identifier tidak ditutup.' };
      tokens.push({ type: 'ident', value: val });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      tokens.push({ type: 'word', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[0-9]/.test(sql[j])) j++;
      tokens.push({ type: 'number', value: sql.slice(i, j) });
      i = j;
      continue;
    }
    tokens.push({ type: 'punct', value: ch });
    i++;
  }
  return { tokens };
}
function readSqlIdent(tokens, start) {
  let pos = start;
  let token = tokens[pos];
  if (!token || (token.type !== 'word' && token.type !== 'ident')) return null;
  let name = token.value;
  pos++;
  while (tokens[pos] && tokens[pos].type === 'punct' && tokens[pos].value === '.' && tokens[pos + 1] && (tokens[pos + 1].type === 'word' || tokens[pos + 1].type === 'ident')) {
    name += '.' + tokens[pos + 1].value;
    pos += 2;
  }
  return { name, pos };
}
function splitSqlTopLevel(tokens, sepValue) {
  const out = [];
  let cur = [];
  let depth = 0;
  for (const tk of tokens) {
    if (tk.type === 'punct' && tk.value === '(') depth++;
    else if (tk.type === 'punct' && tk.value === ')') depth--;
    if (depth === 0 && tk.type === 'punct' && tk.value === sepValue) {
      out.push(cur);
      cur = [];
    } else cur.push(tk);
  }
  out.push(cur);
  return out;
}
function splitSqlByAnd(tokens) {
  const out = [];
  let cur = [];
  let depth = 0;
  for (const tk of tokens) {
    if (tk.type === 'punct' && tk.value === '(') depth++;
    else if (tk.type === 'punct' && tk.value === ')') depth--;
    if (depth === 0 && tk.type === 'word' && tk.value.toLowerCase() === 'and') {
      out.push(cur);
      cur = [];
    } else cur.push(tk);
  }
  out.push(cur);
  return out;
}
function sqlTableHasColumn(baseId, colName) {
  const t = BI_TABLES[baseId];
  if (!t) return false;
  const low = String(colName == null ? '' : colName).toLowerCase();
  return (t.columns || []).some(c => String(c.name).toLowerCase() === low);
}
function resolveSqlColumn(name, baseId) {
  const candidates = [name];
  if (name.indexOf('.') >= 0) candidates.push(name.split('.').pop());
  for (const cand of candidates) {
    const low = String(cand).toLowerCase();
    if (low === 'outlet_id' && sqlTableHasColumn(baseId, 'outlet_id') && BI_DIMS.some(d => d.id === 'outlet')) {
      return {
        kind: 'dim',
        dimId: 'outlet',
        col: cand,
        outletIdColumn: true
      };
    }
    const dim = BI_DIMS.find(d => (String(d.from || '').toLowerCase() === low || String(d.id).toLowerCase() === low) && sqlTableHasColumn(baseId, d.from || d.id));
    if (dim) return {
      kind: 'dim',
      dimId: dim.id,
      col: cand,
      dim
    };
    const meas = baseMeasuresForTable(baseId).filter(m => String(m.col || '').toLowerCase() === low);
    if (meas.length) return {
      kind: 'measure',
      col: cand,
      measures: meas
    };
  }
  return null;
}
function sqlColumnInTable(name, baseT) {
  const low = String(name).split('.').pop().toLowerCase();
  return (baseT.columns || []).some(c => String(c.name).toLowerCase() === low);
}
function parseSqlSelectList(tokens, baseId, baseT, tableLabel) {
  const parts = splitSqlTopLevel(tokens, ',');
  const dims = [];
  const measures = [];
  const plainCols = [];
  const aggCols = [];
  if (!parts.length) return sqlFail('Daftar kolom SELECT kosong.');
  for (const part of parts) {
    if (!part.length) return sqlFail('Ada kolom kosong pada SELECT.');
    let t = part.slice();
    if (t.length >= 3 && t[t.length - 2].type === 'word' && t[t.length - 2].value.toLowerCase() === 'as' && (t[t.length - 1].type === 'word' || t[t.length - 1].type === 'ident')) {
      t = t.slice(0, -2);
    } else if (t.length >= 2 && (t[t.length - 1].type === 'word' || t[t.length - 1].type === 'ident') && !(t[t.length - 2].type === 'punct' && t[t.length - 2].value === '.')) {
      const prev = t[t.length - 2];
      if (prev.type === 'punct' && prev.value === ')') t = t.slice(0, -1);
      else if (prev.type === 'word' || prev.type === 'ident') t = t.slice(0, -1);
    }
    if (!t.length) return sqlFail('Ekspresi SELECT tidak valid.');
    const firstLow = t[0].type === 'word' ? t[0].value.toLowerCase() : '';
    if (firstLow !== 'distinct' && NUMBER_OPS.includes(firstLow)) {
      if (!(t[1] && t[1].type === 'punct' && t[1].value === '(')) return sqlFail(`Fungsi ${t[0].value.toUpperCase()} harus memakai kurung.`);
      let depth = 0;
      let close = -1;
      for (let i = 1; i < t.length; i++) {
        if (t[i].type === 'punct' && t[i].value === '(') depth++;
        else if (t[i].type === 'punct' && t[i].value === ')') {
          depth--;
          if (depth === 0) {
            close = i;
            break;
          }
        }
      }
      if (close < 0) return sqlFail('Tanda kurung fungsi tidak seimbang.');
      if (close !== t.length - 1) return sqlFail('Ekspresi agregasi hanya boleh berisi satu kolom.');
      const argTokens = t.slice(2, close);
      if (argTokens.length === 1 && argTokens[0].type === 'punct' && argTokens[0].value === '*') return sqlFail(`${t[0].value.toUpperCase()}(*) tidak didukung; sebutkan kolom ukuran.`);
      const distinct = firstLow === 'count' && argTokens[0]?.type === 'word' && argTokens[0].value.toLowerCase() === 'distinct';
      const argIdent = readSqlIdent(argTokens, distinct ? 1 : 0);
      if (!argIdent || argIdent.pos !== argTokens.length) return sqlFail(`Argumen ${t[0].value.toUpperCase()} harus berupa satu kolom.`);
      const agg = distinct ? 'distinct' : firstLow;
      const name = argIdent.name.split('.').pop().toLowerCase();
      const m = questionMetrics(null, baseId).find(m => m.col?.toLowerCase() === name && (m.agg || 'sum') === agg);
      if (!m) return sqlFail('Agregasi tidak sesuai dengan kolom ' + argIdent.name + ' pada tabel ' + tableLabel + '.');
      if (measures.indexOf(m.id) < 0) measures.push(m.id);
      aggCols.push(firstLow);
    } else if (t[0].type === 'word' && t[1] && t[1].type === 'punct' && t[1].value === '(') {
      return sqlFail(`Fungsi "${t[0].value}" tidak didukung; gunakan SUM/AVG/COUNT/MIN/MAX.`);
    } else {
      const ident = readSqlIdent(t, 0);
      if (!ident || ident.pos !== t.length) return sqlFail('Ekspresi kolom pada SELECT tidak didukung.');
      const resv = resolveSqlColumn(ident.name, baseId);
      if (!resv) {
        if (sqlColumnInTable(ident.name, baseT)) return sqlFail(`Kolom "${ident.name}" tidak dapat dipakai sebagai dimensi atau ukuran.`);
        return sqlFail(`Kolom "${ident.name}" tidak dikenal pada tabel ${tableLabel}.`);
      }
      if (resv.kind === 'measure') return sqlFail(`Kolom metrik "${ident.name}" harus memakai fungsi agregasi (SUM/AVG/COUNT/MIN/MAX).`);
      if (dims.indexOf(resv.dimId) < 0) dims.push(resv.dimId);
      plainCols.push({
        raw: String(resv.col || ident.name).split('.').pop().toLowerCase(),
        dimId: resv.dimId
      });
    }
  }
  return {
    ok: true,
    dims,
    measures,
    plainCols,
    aggCols
  };
}
function parseSqlGroupBy(tokens, baseId) {
  const parts = splitSqlTopLevel(tokens, ',');
  const cols = [];
  const dimIds = [];
  if (!tokens.length) return sqlFail('GROUP BY tidak boleh kosong.');
  for (const part of parts) {
    if (!part.length) return sqlFail('Ada kolom kosong pada GROUP BY.');
    let t = part.slice();
    if (t.length >= 2 && t[t.length - 1].type === 'word' && ['asc', 'desc'].indexOf(t[t.length - 1].value.toLowerCase()) >= 0) t = t.slice(0, -1);
    const ident = readSqlIdent(t, 0);
    if (!ident || ident.pos !== t.length) return sqlFail('GROUP BY hanya mendukung nama kolom.');
    const resv = resolveSqlColumn(ident.name, baseId);
    if (!resv) return sqlFail(`Kolom "${ident.name}" tidak dikenal pada GROUP BY.`);
    if (resv.kind !== 'dim') return sqlFail(`GROUP BY hanya mendukung kolom dimensi ("${ident.name}" bukan dimensi).`);
    cols.push(String(resv.col || ident.name).split('.').pop().toLowerCase());
    if (dimIds.indexOf(resv.dimId) < 0) dimIds.push(resv.dimId);
  }
  return {
    ok: true,
    cols,
    dimIds
  };
}
function parseSqlWhere(tokens, baseId) {
  const filters = {};
  if (!tokens.length) return sqlFail('Kondisi WHERE kosong.');
  for (const tk of tokens) {
    if (tk.type === 'word' && tk.value.toLowerCase() === 'or') return sqlFail('WHERE hanya mendukung kondisi AND.');
  }
  const parts = splitSqlByAnd(tokens);
  for (const part of parts) {
    if (!part.length) return sqlFail('Kondisi WHERE tidak lengkap.');
    const ident = readSqlIdent(part, 0);
    if (!ident) return sqlFail("WHERE hanya mendukung kolom = 'nilai' dengan AND.");
    let p = ident.pos;
    if (!(part[p] && part[p].type === 'punct' && part[p].value === '=')) return sqlFail("WHERE hanya mendukung operator = dengan nilai string.");
    p++;
    if (!(part[p] && (part[p].type === 'string' || part[p].type === 'number')) || p !== part.length - 1) return sqlFail("WHERE hanya mendukung kolom = 'nilai' dengan AND.");
    const resv = resolveSqlColumn(ident.name, baseId);
    if (!resv) return sqlFail(`Kolom "${ident.name}" tidak dikenal pada WHERE.`);
    if (resv.kind !== 'dim') return sqlFail(`WHERE hanya mendukung kolom dimensi ("${ident.name}" bukan dimensi).`);
    let val = String(part[p].value);
    if (resv.dimId === 'outlet') {
      const hit = OUTLET_BY_ID[val] || Object.values(BI_OUTLETS).find(o => String(o.outlet_id).toLowerCase() === val.toLowerCase() || String(o.outlet).toLowerCase() === val.toLowerCase());
      if (hit) val = hit.outlet;
    }
    if (!filters[resv.dimId]) filters[resv.dimId] = [];
    if (filters[resv.dimId].indexOf(val) < 0) filters[resv.dimId].push(val);
  }
  return {
    ok: true,
    filters
  };
}
function parseSelect(sql, tableName, sampleBase) {
  if (sql == null || String(sql).trim() === '') return sqlFail('Query kosong.');
  const lex = tokenizeSql(String(sql));
  if (lex.error) return sqlFail(lex.error);
  let tokens = lex.tokens;
  if (!tokens.length) return sqlFail('Query kosong.');
  if (tokens[tokens.length - 1].type === 'punct' && tokens[tokens.length - 1].value === ';') tokens = tokens.slice(0, -1);
  if (!tokens.length) return sqlFail('Query kosong.');
  if (tokens.some(tk => tk.type === 'punct' && tk.value === ';')) return sqlFail('Hanya satu pernyataan SELECT yang diizinkan.');
  for (const tk of tokens) {
    if (tk.type === 'word' && SQL_WRITE_WORDS[tk.value.toLowerCase()]) return sqlFail(`Kata tulis "${tk.value.toUpperCase()}" tidak diizinkan; hanya SELECT.`);
  }
  if (tokens[0].type !== 'word' || tokens[0].value.toLowerCase() !== 'select') return sqlFail('Hanya pernyataan SELECT yang diizinkan.');
  let selectCount = 0;
  for (const tk of tokens) if (tk.type === 'word' && tk.value.toLowerCase() === 'select') selectCount++;
  if (selectCount > 1) return sqlFail('Subquery tidak didukung.');
  for (const tk of tokens) {
    if (tk.type !== 'word') continue;
    const w = tk.value.toLowerCase();
    if (['join', 'union', 'intersect', 'except'].indexOf(w) >= 0) return sqlFail('JOIN dan subquery tidak didukung.');
  }
  // Hanya nama generik unggahan yang memerlukan pemetaan skema dari Question.
  const baseId = resolveTable(tableName) || (['Data', 'Sheet1'].includes(tableName) && sampleBase);
  if (!baseId || !BI_TABLES[baseId]) return sqlFail(`Tabel "${tableName == null ? '' : tableName}" tidak dikenal.`);
  const baseT = BI_TABLES[baseId];
  const tableLabel = String(tableName || baseT.name || baseId);
  const marks = {};
  let depth = 0;
  for (let i = 1; i < tokens.length; i++) {
    const tk = tokens[i];
    if (tk.type === 'punct' && tk.value === '(') depth++;
    else if (tk.type === 'punct' && tk.value === ')') {
      depth--;
      if (depth < 0) return sqlFail('Tanda kurung tidak seimbang.');
    }
    if (depth === 0 && tk.type === 'word') {
      const w = tk.value.toLowerCase();
      if (['from', 'where', 'group', 'order', 'limit'].indexOf(w) >= 0) {
        if (marks[w] !== undefined) return sqlFail(`Klausa ${w.toUpperCase()} ganda tidak didukung.`);
        marks[w] = i;
      }
    }
  }
  if (depth !== 0) return sqlFail('Tanda kurung tidak seimbang.');
  if (marks.from === undefined) return sqlFail('Query harus memiliki klausa FROM.');
  const orderRank = ['from', 'where', 'group', 'order', 'limit'];
  const ordered = Object.keys(marks).map(k => ({
    k,
    i: marks[k]
  })).sort((a, b) => a.i - b.i);
  let lastRank = -1;
  for (const o of ordered) {
    const rank = orderRank.indexOf(o.k);
    if (rank < lastRank) return sqlFail('Urutan klausa SQL tidak valid.');
    lastRank = rank;
  }
  const clauseEnd = key => {
    let end = tokens.length;
    for (const o of ordered) if (o.i > marks[key] && o.i < end) end = o.i;
    return end;
  };
  const selectTokens = tokens.slice(1, marks.from);
  if (!selectTokens.length) return sqlFail('Daftar kolom SELECT kosong.');
  const fromTokens = tokens.slice(marks.from + 1, clauseEnd('from'));
  if (!fromTokens.length) return sqlFail('Klausa FROM tidak memiliki tabel.');
  if (fromTokens.some(tk => tk.type === 'punct' && (tk.value === ',' || tk.value === '('))) return sqlFail('Query hanya boleh memakai satu tabel.');
  const fromIdent = readSqlIdent(fromTokens, 0);
  if (!fromIdent) return sqlFail('Nama tabel pada FROM tidak valid.');
  let fp = fromIdent.pos;
  if (fp < fromTokens.length) {
    if (fromTokens[fp].type === 'word' && fromTokens[fp].value.toLowerCase() === 'as') {
      fp++;
      if (fp < fromTokens.length && (fromTokens[fp].type === 'word' || fromTokens[fp].type === 'ident')) fp++;
      else return sqlFail('Alias tabel setelah AS tidak valid.');
    } else if (fromTokens[fp].type === 'word' || fromTokens[fp].type === 'ident') {
      if (['where', 'group', 'order', 'limit', 'join', 'on', 'inner', 'left', 'right', 'full', 'cross'].indexOf(fromTokens[fp].value.toLowerCase()) >= 0) return sqlFail('FROM hanya boleh berisi satu tabel.');
      fp++;
    }
  }
  if (fp !== fromTokens.length) return sqlFail('FROM hanya boleh berisi satu tabel.');
  const fromName = fromIdent.name;
  const fromLow = fromName.toLowerCase();
  const allowedFrom = fromLow === String(tableName || '').toLowerCase() || fromLow === String(baseT.name || '').toLowerCase() || fromLow === String(baseId).toLowerCase() || resolveTable(fromName) === baseId;
  if (!allowedFrom) return sqlFail(`Query harus memakai tabel ${tableLabel}.`);
  const selRes = parseSqlSelectList(selectTokens, baseId, baseT, tableLabel);
  if (!selRes.ok) return sqlFail(selRes.reason);
  let groupBy = {
    ok: true,
    cols: [],
    dimIds: []
  };
  if (marks.group !== undefined) {
    const afterGroup = tokens.slice(marks.group + 1, clauseEnd('group'));
    if (!(afterGroup[0] && afterGroup[0].type === 'word' && afterGroup[0].value.toLowerCase() === 'by')) return sqlFail('Klausa GROUP harus diikuti BY.');
    groupBy = parseSqlGroupBy(afterGroup.slice(1), baseId);
    if (!groupBy.ok) return sqlFail(groupBy.reason);
  }
  const order = [];
  if (marks.order !== undefined) {
    const afterOrder = tokens.slice(marks.order + 1, clauseEnd('order'));
    if (!(afterOrder[0] && afterOrder[0].type === 'word' && afterOrder[0].value.toLowerCase() === 'by')) return sqlFail('Klausa ORDER harus diikuti BY.');
    const orderTokens = afterOrder.slice(1);
    if (!orderTokens.length) return sqlFail('ORDER BY tidak boleh kosong.');
    for (const item of splitSqlTopLevel(orderTokens, ',')) {
      let t = item.slice();
      const last = t.length >= 2 && t[t.length - 1].type === 'word' ? t[t.length - 1].value.toLowerCase() : '';
      if (last === 'asc' || last === 'desc') t = t.slice(0, -1);
      const ident = readSqlIdent(t, 0);
      if (!ident || ident.pos !== t.length) return sqlFail('ORDER BY hanya mendukung nama kolom.');
      const resv = resolveSqlColumn(ident.name, baseId);
      if (!resv) return sqlFail(`Kolom "${ident.name}" tidak dikenal pada ORDER BY. Pakai nama kolom asal, bukan alias.`);
      const id = resv.kind === 'dim' ? resv.dimId : resv.measures[0].id;
      if (!selRes.dims.includes(id) && !selRes.measures.includes(id)) return sqlFail(`Kolom "${ident.name}" pada ORDER BY harus ada di SELECT.`);
      order.push({ id, desc: last === 'desc', by: resv.kind === 'dim' ? dimSort(id) : (a, b) => a - b });
    }
  }
  let filters = {};
  if (marks.where !== undefined) {
    const wres = parseSqlWhere(tokens.slice(marks.where + 1, clauseEnd('where')), baseId);
    if (!wres.ok) return sqlFail(wres.reason);
    filters = wres.filters;
  }
  let limit = null;
  if (marks.limit !== undefined) {
    const lt = tokens.slice(marks.limit + 1, clauseEnd('limit'));
    if (lt.length !== 1 || lt[0].type !== 'number') return sqlFail('LIMIT harus bilangan bulat positif.');
    const n = Number(lt[0].value);
    if (!Number.isInteger(n) || n <= 0) return sqlFail('LIMIT harus bilangan bulat positif.');
    limit = n;
  }
  const requireGroup = selRes.aggCols.length > 0 || marks.group !== undefined;
  if (requireGroup) {
    for (const pc of selRes.plainCols) {
      if (groupBy.cols.indexOf(pc.raw) < 0 && groupBy.dimIds.indexOf(pc.dimId) < 0) {
        return sqlFail(`Kolom "${pc.raw}" harus ada di GROUP BY atau memakai fungsi agregasi.`);
      }
    }
  }
  return {
    ok: true,
    dims: selRes.dims,
    measures: selRes.measures,
    filters,
    order,
    limit
  };
}
exports.parseSelect = parseSelect;
exports.questionWidget = function (question, model) {
  const { dims, measures } = effectiveQuestionFields(question);
  const values = model.measures.map(m => m.id);
  const sql = question.kind === 'sql' && parseSelect(question.sql, question.table, question.base);
  const order = sql ? sql.order : question.order ? [question.order] : [];
  const questionOrder = order.map(({ id, desc }) => ({ id: values[measures.indexOf(id)] || id, desc }));
  const type = !dims.length && values.length === 1 ? 'kpi' : 'table';
  return { id: uid('v'), title: question.name, type, axis: dims, legend: [], values,
    w: 12, h: type === 'kpi' ? 1 : 2, filters: {}, sort: 'none', questionOrder, topN: (sql || question).limit || 0, labels: false };
};

function questionToModel(question, state, opts) {
  opts = opts || {};
  if (!question) return null;
  const fields = effectiveQuestionFields(question);
  const modelId = opts.id || uid('ds');
  const mdlTable = 'mdl_' + modelId;
  const source = ((state && state.sources) || []).find(s => s && s.id === question.sourceId) || null;
  const info = currentAccountInfo();
  const ownerEmail = String(opts.ownerEmail || question.ownerEmail || (info && info.email) || '').trim().toLowerCase();
  // REST API, berkas, dan Google Sheets tidak pernah memakai mode Live.
  const mode = opts.mode === 'Terjadwal' || isScheduleOnlyConnector(source && source.connector) ? 'Terjadwal' : 'Live';
  const sourceCache = source && source.cacheSec != null ? Number(source.cacheSec) : NaN;
  const wantedCache = opts.cacheSec != null ? Number(opts.cacheSec) : sourceCache;
  const cacheSec = mode === 'Live' ? (isFinite(wantedCache) && wantedCache > 0 ? wantedCache : 60) : null;
  const schedule = mode === 'Terjadwal' ? (opts.schedule || (source && source.schedule) || 'Setiap hari 02:00') : null;
  const siteMapped = fields.dims.indexOf('outlet') >= 0;
  const regDims = expandQuestionDims(fields.dims);
  const columns = [];
  regDims.forEach(dimId => {
    const dim = BI_DIMS.find(d => d.id === dimId);
    if (!dim) return;
    columns.push({
      id: dim.id,
      label: dim.label,
      type: dim.kind === 'date' ? 'date' : 'text',
      desc: ''
    });
  });
  const measures = [];
  const catalog = new Map(questionMetrics(state, question.base || resolveTable(question.table), question).map(m => [m.id, m]));
  if (fields.measures.some(id => !catalog.has(id))) return null;
  // Simpan operand bersama Model agar rasio dihitung ulang pada granularitas dashboard.
  function formula(id) {
    const m = catalog.get(id);
    return m.table ? { col: m.col, agg: m.agg, filterZone: m.filterZone, label: m.label }
      : { op: m.op, scale: m.scale, a: formula(m.a), b: formula(m.b) };
  }
  fields.measures.forEach(mid => {
    const baseM = catalog.get(mid);
    const newId = modelId + '__' + mid;
    const modelMeasure = Object.assign({}, baseM.table ? baseM : {
      label: baseM.label, fmt: baseM.fmt, desc: baseM.desc, formula: formula(mid)
    }, {
      id: newId,
      table: mdlTable,
      status: 'Draft'
    });
    if (ownerEmail) {
      if (!modelMeasure.createdBy) modelMeasure.createdBy = ownerEmail;
      if (!modelMeasure.ownerEmail) modelMeasure.ownerEmail = ownerEmail;
    }
    measures.push(modelMeasure);
    columns.push({
      id: newId,
      label: baseM.label || mid,
      type: 'number',
      desc: baseM.desc || ''
    });
  });
  const dataset = {
    id: modelId,
    name: opts.name || question.name || 'Model dari Question',
    desc: opts.desc || '',
    domain: opts.domain || 'Retail & F&B',
    siteDim: 'outlet',
    siteMapped,
    range: opts.range || question.range || { ...exports.DEFAULT_RANGE },
    version: 1,
    status: 'Terbit',
    updated: '25 Nov 2026',
    owner: opts.owner || question.owner || 'Org Admin',
    tables: [mdlTable],
    rls: siteMapped,
    origin: 'question',
    questionId: question.id,
    sourceId: question.sourceId,
    mode,
    cacheSec,
    schedule,
    certified: false,
    columns
  };
  if (ownerEmail) dataset.ownerEmail = ownerEmail;
  return {
    dataset,
    measures
  };
}
exports.questionToModel = questionToModel;
function _slugModelCol(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kolom';
}
function _ownerSlugOfEmail(email) {
  return String(email || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function _ownerEmailFromModelId(id) {
  const s = String(id || '');
  if (!s) return '';
  const accounts = authAccountsList();
  for (let i = 0; i < accounts.length; i++) {
    const a = accounts[i];
    if (!a || !a.email) continue;
    const slug = _ownerSlugOfEmail(a.email);
    if (!slug) continue;
    if (s === slug || s.slice(-(slug.length + 1)) === '-' + slug) return String(a.email).trim().toLowerCase();
  }
  return '';
}
function modelOwnerEmailOf(ds, state) {
  if (!ds || typeof ds !== 'object') return '';
  let ow = String(ds.ownerEmail || '').trim().toLowerCase();
  if (ow) return ow;
  if (ds.origin === 'question' && state && Array.isArray(state.questions)) {
    const q = state.questions.find(x => x && x.id === ds.questionId);
    if (q && q.ownerEmail) return String(q.ownerEmail).trim().toLowerCase();
  }
  try {
    const shared = readSharedStoreData();
    const hit = (shared.datasets || []).find(d => d && d.id === ds.id);
    if (hit && hit.ownerEmail) return String(hit.ownerEmail).trim().toLowerCase();
  } catch (e) {}
  const fromId = _ownerEmailFromModelId(ds.id);
  if (fromId) return fromId;
  const info = currentAccountInfo();
  return info && info.email ? info.email : '';
}
function applyMeasureOwner(m, owner) {
  if (!m || typeof m !== 'object') return m;
  const ow = String(owner || '').trim().toLowerCase();
  if (!ow) return m;
  let changed = false;
  if (!m.createdBy) { m.createdBy = ow; changed = true; }
  if (!m.ownerEmail) { m.ownerEmail = ow; changed = true; }
  return changed;
}
function syncModelTables(state) {
  Object.keys(BI_TABLES).forEach(k => {
    if (k.indexOf('mdl_') === 0 || k.indexOf('rest_') === 0) delete BI_TABLES[k];
  });
  for (let i = BI_DIMS.length - 1; i >= 0; i--) {
    if (BI_DIMS[i] && BI_DIMS[i]._dyn) BI_DIMS.splice(i, 1);
  }
  BI_DIMS.forEach(d => {
    if (Array.isArray(d.tables)) d.tables = d.tables.filter(t => String(t).indexOf('mdl_') !== 0 && String(t).indexOf('rest_') !== 0);
  });
  ((state && state.sources) || []).forEach(s => {
    if (s && s.connector === 'api') { try { restEnsureTable(s); } catch (e) { /* tabel REST tidak terbentuk */ } }
  });
  const datasets = (state && state.datasets) || [];
  const questions = (state && state.questions) || [];
  datasets.forEach(ds => {
    if (!ds || !ds.id) return;
    if (ds.origin === 'question') {
      const mdlId = 'mdl_' + ds.id;
      const q = questions.find(x => x && x.id === ds.questionId);
      if (!q) return;
      const baseId = q.base || resolveTable(q.table);
      const baseT = baseId ? BI_TABLES[baseId] : null;
      if (!baseT) return;
      const owner = modelOwnerEmailOf(ds, state);
      if (owner && !ds.ownerEmail) ds.ownerEmail = owner;
      const fields = effectiveQuestionFields(q);
      const filters = fields.filters || {};
      // Question yang kemudian memuat Outlet tidak lagi data organisasi.
      if (orgDataOf(ds) && Array.isArray(fields.dims) && fields.dims.indexOf('outlet') >= 0) Object.assign(ds, { siteColumn: 'outlet_id', siteMapped: true });
      const rows = (baseT.rows || []).filter(row => {
        for (const fd of Object.keys(filters)) {
          const vals = filters[fd];
          if (!Array.isArray(vals) || !vals.length) continue;
          if (vals.indexOf(dimValue(fd, row)) < 0) return false;
        }
        return true;
      });
      const columns = (baseT.columns || []).map(c => ({
        name: c.name,
        type: c.type,
        label: c.label
      }));
      BI_TABLES[mdlId] = {
        id: mdlId,
        source: q.sourceId || ds.sourceId || baseT.source,
        name: q.table || baseT.name,
        label: ds.name || q.name || baseT.label || mdlId,
        kind: 'fakta',
        rows,
        columns,
        siteDim: ds.siteDim || 'outlet',
        siteColumn: ds.siteColumn || null,
        siteMapped: ds.siteMapped !== undefined ? !!ds.siteMapped : (Array.isArray(fields.dims) && fields.dims.indexOf('outlet') >= 0),
        orgData: orgDataOf(ds)
      };
      if (Array.isArray(state.measures)) state.measures.forEach(m => {
        if (m && m.table === mdlId) {
          if (!m.status) m.status = 'Draft';
          applyMeasureOwner(m, owner);
        }
      });
      expandQuestionDims(fields.dims).forEach(dimId => {
        const dim = BI_DIMS.find(d => d.id === dimId);
        if (dim && dim.tables.indexOf(mdlId) < 0) dim.tables.push(mdlId);
      });
      return;
    }
    if (!Array.isArray(ds.modelColumns) || !Array.isArray(ds.modelRows)) return;
    const mdlId = (Array.isArray(ds.tables) && ds.tables[0] && String(ds.tables[0]).indexOf('mdl_') === 0) ? ds.tables[0] : ('mdl_' + ds.id);
    ds.tables = [mdlId];
    if (!state || typeof state !== 'object') return;
    if (!Array.isArray(state.measures)) state.measures = [];
    const owner = modelOwnerEmailOf(ds, state);
    if (owner && !ds.ownerEmail) ds.ownerEmail = owner;
    const cols = ds.modelColumns;
    const tableCols = cols.map(c => ({
      name: String(c.name),
      type: c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text',
      label: c.label || c.name
    }));
    // Tanda organisasi tidak berlaku untuk data yang punya kolom outlet, juga data yang tersimpan sebelum aturan ini.
    if (orgDataOf(ds)) { const found = outletColumnsOf(tableCols, ds.modelRows); if (found.length) ds.siteColumn = found.includes('outlet_id') ? 'outlet_id' : found[0]; }
    BI_TABLES[mdlId] = {
      id: mdlId,
      source: ds.sourceId || 'src-esthink',
      name: ds.tableName || ds.name || mdlId,
      label: ds.tableLabel || ds.name || mdlId,
      kind: 'fakta',
      inputRange: ds.inputRange,
      rows: ds.modelRows,
      columns: tableCols,
      siteDim: ds.siteDim || null,
      siteColumn: ds.siteColumn || null,
      siteMapped: false,
      orgData: orgDataOf(ds)
    };
    const expectedMeasures = new Set();
    // Mart memakai dimensi acuan bersama untuk Tanggal dan Outlet, bukan salinannya sendiri.
    const sharedDims = Array.isArray(ds.sharedDims) ? ds.sharedDims : [];
    const sharedCols = [sharedDims.includes('tanggal') && 'date', sharedDims.includes('outlet') && 'outlet_id'];
    BI_DIMS.forEach(d => { if (sharedDims.includes(d.id)) d.tables.push(mdlId); });
    cols.forEach((c, ci) => {
      if (sharedCols.includes(c.name)) return;
      const slug = _slugModelCol(c.name || c.label || ('col' + ci));
      if (c.type === 'number') {
        const mid = c.measureId || (ds.id + '__' + slug), agg = c.agg || 'sum';
        let m = state.measures.find(x => x && x.id === mid);
        // autoAgg = agregasi yang dipasang otomatis; bila berbeda dari agg, pengguna sudah mengubahnya.
        const touched = !!m && (m.agg || 'sum') !== (m.autoAgg || 'sum');
        if ((agg === 'none' || agg === 'ulang') && !touched) { delete c.measureId; return; }
        c.measureId = mid;
        expectedMeasures.add(mid);
        if (m && !touched) {
          m.agg = agg;
          if (agg === 'sum') delete m.autoAgg; else m.autoAgg = agg;
        }
        if (!m) {
          m = { id: mid, label: c.label || c.name, table: mdlId, col: c.name, agg, ...(agg === 'sum' ? {} : { autoAgg: agg }), fmt: c.fmt || 'int', status: 'Draft' };
          applyMeasureOwner(m, owner);
          state.measures.push(m);
        } else {
          m.table = mdlId;
          m.col = c.name;
          if (!m._labelTouched) m.label = c.label || c.name;
          if (!m.status) m.status = 'Draft';
          applyMeasureOwner(m, owner);
        }
      } else {
        const did = c.dimId || ('df_' + _slugModelCol(ds.id) + '_' + slug);
        c.dimId = did;
        let dim = BI_DIMS.find(x => x.id === did);
        if (!dim) {
          dim = { id: did, label: c.label || c.name, kind: c.type === 'date' ? 'date' : 'text', from: c.name, tables: [], _dyn: true };
          BI_DIMS.push(dim);
        }
        dim.label = c.label || c.name;
        dim.from = c.name;
        dim.kind = c.type === 'date' ? 'date' : 'text';
        dim.tables = [mdlId];
      }
    });
    state.measures = state.measures.filter(m => !(m && m.table === mdlId && !m.generated && !expectedMeasures.has(m.id)));
    const siteCol = ds.siteColumn ? cols.find(c => String(c.name).trim().toLowerCase() === String(ds.siteColumn).trim().toLowerCase() || String(c.label || '').trim().toLowerCase() === String(ds.siteColumn).trim().toLowerCase()) : null;
    ds.siteMapped = !!siteCol && !!siteCol.dimId;
    ds.rls = ds.siteMapped;
    if (siteCol && siteCol.dimId) ds.siteDim = siteCol.dimId;
    else {
      const firstDim = cols.find(c => c.type !== 'number' && c.dimId);
      ds.siteDim = firstDim ? firstDim.dimId : 'outlet';
    }
    if (sharedCols.includes('outlet_id')) Object.assign(ds, { siteDim: 'outlet', siteColumn: 'outlet_id', siteMapped: true, rls: true });
    if (BI_TABLES[mdlId]) {
      BI_TABLES[mdlId].siteColumn = siteCol ? siteCol.name : ds.siteColumn || null;
      BI_TABLES[mdlId].siteDim = ds.siteDim || null;
      BI_TABLES[mdlId].siteMapped = !!ds.siteMapped;
      BI_TABLES[mdlId].orgData = orgDataOf(ds);
    }
  });
  return state;
}
exports.syncModelTables = syncModelTables;

// ── Draf Model Data ───────────────────────────────────────────────────────────
// Perubahan model disimpan di dataset.modelDraft = { agg, label, desc } per id, dan baru berlaku saat diterbitkan.
const MODEL_LIVE = {
  agg: (state, ds, id) => ((state.measures || []).find(m => m.id === id) || {}).agg || 'sum',
  label: (state, ds, id) => ((ds.columns || []).find(c => c.id === id) || {}).label || '',
  desc: (state, ds, id) => ((ds.columns || []).find(c => c.id === id) || {}).desc || ''
};
const withDataset = (state, id, fn) => ({ ...state, datasets: state.datasets.map(d => d.id === id ? fn(d) : d) });
exports.modelDraftCount = ds => Object.values(ds.modelDraft || {}).reduce((n, x) => n + Object.keys(x).length, 0);
/** Catat satu perubahan; nilai yang kembali sama dengan versi terbit dihapus dari draf. */
exports.editModel = (state, dsId, field, id, value) => withDataset(state, dsId, ds => {
  const part = { ...(ds.modelDraft || {})[field], [id]: value };
  if (value === MODEL_LIVE[field](state, ds, id)) delete part[id];
  return { ...ds, modelDraft: { ...ds.modelDraft, [field]: part } };
});
exports.discardModelDraft = (state, dsId) => withDataset(state, dsId, ({ modelDraft, ...ds }) => ds);
/** Keadaan setelah draf diterapkan, tanpa menaikkan versi. Dipakai juga untuk pratinjau. */
exports.applyModelDraft = (state, dsId) => {
  const { agg = {}, label = {}, desc = {} } = (state.datasets.find(d => d.id === dsId) || {}).modelDraft || {};
  const next = withDataset(exports.discardModelDraft(state, dsId), dsId, ds => ds.columns ? { ...ds, columns: ds.columns.map(c => ({ ...c, label: label[c.id] ?? c.label, desc: desc[c.id] ?? c.desc })) } : ds);
  return { ...next, measures: (state.measures || []).map(m => agg[m.id] || label[m.id] ? { ...m, agg: agg[m.id] || m.agg, label: label[m.id] || m.label } : m) };
};
exports.publishModel = (state, dsId) => withDataset(exports.applyModelDraft(state, dsId), dsId, ds => ({ ...ds, version: (ds.version || 1) + 1, status: 'Terbit', updated: '25 Nov 2026' }));
function freshness(datasetOrSource, state) {
  const obj = datasetOrSource || {};
  const sources = (state && state.sources) || [];
  const isSource = sources.indexOf(obj) >= 0 || obj.connector !== undefined || obj.lastSync !== undefined || (obj.id && /^src-/.test(obj.id) && !obj.origin);
  let candidateSources = [];
  if (isSource) candidateSources = [obj];
  else if (obj.sourceId) {
    const found = sources.find(s => s && s.id === obj.sourceId) || null;
    if (found) candidateSources = [found];
  }
  if (!candidateSources.length && Array.isArray(obj.tables)) {
    const seenSrc = new Set();
    for (const tid of obj.tables) {
      const t = BI_TABLES[tid];
      const found = t ? sources.find(s => s && s.id === t.source) : null;
      if (found && !seenSrc.has(found.id)) {
        seenSrc.add(found.id);
        candidateSources.push(found);
      }
    }
  }
  const evalOne = src => {
    const sim = (src && src.sim) || obj.sim || 'ok';
    const mode = obj.mode || (isSource && src ? src.mode : '') || '';
    const scheduled = String(mode).toLowerCase() === 'terjadwal';
    const atRaw = String((src && src.lastSync) || obj.lastSync || '25 Nov 2026 14.30');
    const atFmt = atRaw.replace(/:/g, '.');
    if (scheduled) {
      if (sim === 'stale') return {
        kind: 'stale',
        at: atRaw,
        text: `Data lama. Menampilkan data terakhir per ${atFmt}`
      };
      if (sim === 'down' || sim === 'tunnel' || sim === 'timeout') {
        const why = sim === 'timeout' ? 'query timeout' : sim === 'tunnel' ? 'tunnel SSH putus' : 'sumber tidak terjangkau';
        return {
          kind: 'ok',
          at: atRaw,
          text: `Data per ${atFmt}. Sinkron berikutnya akan gagal: ${why}.`
        };
      }
      return {
        kind: 'ok',
        at: atRaw,
        text: `Data per ${atFmt}`
      };
    }
    if (sim === 'down' || sim === 'tunnel') return {
      kind: 'stale',
      at: atRaw,
      text: `Sumber tidak terjangkau. Menampilkan data terakhir per ${atFmt}`
    };
    if (sim === 'timeout') return {
      kind: 'failed',
      at: atRaw,
      text: 'Query dihentikan setelah 30 detik'
    };
    if (sim === 'stale') return {
      kind: 'stale',
      at: atRaw,
      text: `Data lama. Menampilkan data terakhir per ${atFmt}`
    };
    return {
      kind: 'ok',
      at: atRaw,
      text: `Data per ${atFmt}`
    };
  };
  if (!candidateSources.length) return evalOne(null);
  let best = null;
  let bestRank = -1;
  candidateSources.forEach(src => {
    const r = evalOne(src);
    const rank = r.kind === 'failed' ? 3 : r.kind === 'stale' ? 2 : 1;
    if (rank > bestRank) {
      best = r;
      bestRank = rank;
    }
  });
  return best || evalOne(null);
}
exports.freshness = freshness;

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
exports.visual = V;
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
const pinnedDashboards = st => (st?.dashboards || []).filter(d => d.pinned && d.status !== 'Draf' && !d.archived);
exports.pinnedDashboards = pinnedDashboards;
function seedQuestions() {
  return [{
    id: 'q-kehadiran-staf',
    name: 'Kehadiran staf per outlet',
    desc: 'Jumlah staf hadir dan terjadwal per outlet per hari dari HRIS.',
    kind: 'builder',
    sourceId: 'src-pg-hris',
    table: 'public.absensi_harian',
    base: 'attendance',
    dims: ['outlet', 'tanggal'],
    measures: ['staf_hadir', 'staf_rencana'],
    filters: {},
    sql: '',
    updated: '25 Nov 2026',
    owner: 'Org Admin'
  }];
}
function withSourceDefaults(src) {
  if (!src || typeof src !== 'object') return src;
  const out = Object.assign({}, src);
  if (out.ssh === undefined) out.ssh = null;
  if (!out.sim) out.sim = 'ok';
  if (!out.role) out.role = 'source';
  return out;
}
/** Gabungkan hasil ubah wizard ke sumber yang sama; metadata dan riwayat berkas lama tetap. */
exports.mergeEditedSource = (original, next) => {
  if (!original || typeof original !== 'object') return next;
  if (!next || typeof next !== 'object') return original;
  const out = Object.assign({}, original, next);
  out.id = original.id;
  ['owner', 'status', 'sim', 'role', 'unit'].forEach(k => {
    if (original[k] !== undefined) out[k] = original[k];
  });
  if (!Array.isArray(next.versions)) {
    if (original.lastSync !== undefined) out.lastSync = original.lastSync;
    if (Array.isArray(original.versions)) {
      out.versions = original.versions;
      ['activeVersionId', 'fileName', 'rowCount', 'sha256', 'schemaFingerprint'].forEach(k => {
        if (original[k] !== undefined) out[k] = original[k];
      });
      if (original.detail !== undefined) out.detail = original.detail;
    }
  }
  return out;
};
function seedStudio() {
  return {
    sources: [...BI_SOURCES_SEED, ..._biDomainData.DOMAIN_SOURCES].map(withSourceDefaults),
    questions: seedQuestions(),
    datasets: [{
      id: 'ds-kinerja',
      name: 'Kinerja Outlet',
      domain: 'Retail & F&B',
      siteDim: 'outlet',
      range: Object.assign({}, _biDomainData.DEFAULT_RANGE),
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
/** Metrik turunan buatan pengguna tanpa status (dulu disimpan Report Builder) belum pernah diperiksa, jadi Draft. */
function markCalcsDraft(state) {
  const seeds = seedDefinitionSets().calcs, unchecked = c => c && c.id && !c.status && !seeds.has(c.id);
  if (!state || !Array.isArray(state.calcs) || !state.calcs.some(unchecked)) return state;
  const me = currentAccountInfo()?.email;
  return { ...state, calcs: state.calcs.map(c => unchecked(c) ? { ...c, status: 'Draft', createdBy: c.createdBy || c.ownerEmail || me } : c) };
}
/** Ukuran pada Model buatan pengguna (tabel mdl_*) tanpa status menjadi Draft dan
 * tanpa pembuat diisi createdBy/ownerEmail dari pemilik modelnya (termasuk state lama). */
function markModelMeasuresDraft(state) {
  if (!state || !Array.isArray(state.measures)) return state;
  const ownerByTable = {};
  (Array.isArray(state.datasets) ? state.datasets : []).forEach(ds => {
    if (!ds || !ds.id) return;
    const owner = modelOwnerEmailOf(ds, state);
    if (!owner) return;
    (Array.isArray(ds.tables) ? ds.tables : []).forEach(t => {
      if (t != null && String(t).indexOf('mdl_') === 0) ownerByTable[String(t)] = owner;
    });
    if (!ownerByTable['mdl_' + ds.id]) ownerByTable['mdl_' + ds.id] = owner;
  });
  let changed = false;
  const next = state.measures.map(m => {
    if (!m || typeof m !== 'object') return m;
    const isModelTable = typeof m.table === 'string' && m.table.indexOf('mdl_') === 0;
    if (!isModelTable) return m;
    const owner = ownerByTable[m.table] || '';
    const needStatus = !m.status;
    const needCreator = !!owner && !m.createdBy;
    const needOwner = !!owner && !m.ownerEmail;
    if (!needStatus && !needCreator && !needOwner) return m;
    changed = true;
    const cp = Object.assign({}, m);
    if (needStatus) cp.status = 'Draft';
    if (needCreator) cp.createdBy = owner;
    if (needOwner) cp.ownerEmail = owner;
    return cp;
  });
  if (!changed) return state;
  const out = Object.assign({}, state);
  out.measures = next;
  return out;
}
/** State lama di localStorage dilengkapi bawaan baru (model, ukuran, template domain) tanpa menimpa buatan pengguna. */
function mergeSeed(state) {
  if (!state) return null;
  const seed = seedStudio();
  const add = (cur = [], base) => [...cur, ...base.filter(b => !cur.some(c => c.id === b.id))];
  const info = currentAccountInfo();
  const dashboards = add(state.dashboards, seed.dashboards).filter(d => dashboardVisibleTo(d, info));
  const merged = {
    ...state,
    sources: add(state.sources, seed.sources).map(withSourceDefaults),
    questions: add(state.questions, seed.questions),
    datasets: add((state.datasets || []).map(d => ({
      ...seed.datasets.find(x => x.id === d.id),
      ...d
    })), seed.datasets),
    measures: add(state.measures, seed.measures),
    calcs: add(state.calcs, seed.calcs),
    dashboards
  };
  merged.revokedModels = computeRevokedModels(merged);
  return markCalcsDraft(markModelMeasuresDraft(merged));
}

// ── Jadwal pusat & riwayat simulasi (gelombang 2) ────────────────────────────
function authAccountsList() {
  try {
    if (typeof require === 'function') {
      const A = require('./auth.js');
      if (A && Array.isArray(A.ACCOUNTS)) return A.ACCOUNTS;
    }
  } catch (e) {}
  try {
    if (typeof window !== 'undefined' && window.App) {
      if (window.App.state && Array.isArray(window.App.state.accounts)) return window.App.state.accounts;
      if (window.App.libs && window.App.libs.auth && Array.isArray(window.App.libs.auth.ACCOUNTS)) return window.App.libs.auth.ACCOUNTS;
    }
  } catch (e) {}
  return [];
}
function currentTenantNames() {
  const names = [];
  const push = v => { if (v != null && String(v).trim()) names.push(String(v).trim()); };
  try {
    const st = typeof window !== 'undefined' && window.App ? window.App.state : null;
    if (!st) return names;
    const auth = st.auth || {};
    push(auth.tenant);
    if (st.tenant) { push(st.tenant.name); push(st.tenant.id); }
    if (st.support) { push(st.support.tenantName); push(st.support.tenantId); }
    push(st.tenantName);
  } catch (e) {}
  return names;
}
function recipientAllowedForDash(dash, email, info) {
  const em = String(email == null ? '' : email).trim().toLowerCase();
  if (!em) return false;
  const accounts = authAccountsList();
  const acc = accounts.find(a => a && String(a.email || '').trim().toLowerCase() === em) || null;
  if (!acc) return true; // email simulasi tak dikenal
  if (acc.tenant) {
    const names = currentTenantNames();
    if (!names.length || names.indexOf(String(acc.tenant).trim()) < 0) return false;
  }
  const owner = String(dash && dash.ownerEmail || '').trim().toLowerCase();
  if (owner && owner === em) return true;
  if (!owner) return true; // template/bawaan tanpa pemilik terlihat semua peran
  const roleLabel = esthinkRoleLabel(acc.esthinkRole || acc.role || '');
  const roles = dash && dash.share && Array.isArray(dash.share.roles) ? dash.share.roles : [];
  return roles.some(r => String(r || '').trim().toLowerCase() === roleLabel.toLowerCase());
}
function filterScheduleRecipients(dash, to, info) {
  const kept = [], dropped = [], seen = new Set();
  (Array.isArray(to) ? to : (to == null || to === '' ? [] : [to])).forEach(raw => {
    const email = String(raw == null ? '' : raw).trim();
    if (!email) return;
    const k = email.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    if (recipientAllowedForDash(dash, email, info)) kept.push(email);
    else dropped.push(email);
  });
  return { kept, dropped };
}
function scheduleHistoryFor(sched, recipients) {
  const raw = Array.isArray(sched && sched.history) ? sched.history : [];
  if (raw.length) return raw.map(h => Object.assign({ at: h.at || '', recipients: (h.recipients || recipients || []).slice(), status: h.status || 'Terkirim' }, h, { simulated: true }));
  const base = new Date((BI_TODAY || '2026-11-25') + 'T00:00:00');
  const time = String((sched && sched.time) || '07:00');
  const freq = String((sched && sched.freq) || 'Mingguan').toLowerCase();
  const stepDays = freq === 'harian' ? 1 : freq === 'bulanan' ? 30 : 7;
  const fmtAt = d => String(d.getDate()).padStart(2, '0') + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() + ' ' + time;
  const out = [];
  for (let i = 1; i <= 2; i++) {
    const d = new Date(base.getTime() - i * stepDays * 86400000);
    out.push({ at: fmtAt(d), recipients: recipients.slice(), status: 'Terkirim', simulated: true });
  }
  return out;
}
function studioVisibleStateForSchedule() {
  let loaded = null;
  try { loaded = loadStudio(); } catch (e) { loaded = null; }
  let merged = null;
  try { merged = loaded ? mergeSeed(loaded) : mergeSeed({}); } catch (e) { merged = null; }
  return merged || seedStudio();
}
function emitScheduleChange() {
  try {
    if (typeof window !== 'undefined' && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent('esthink-bi-studio-change', { detail: { external: true, source: 'schedule' } }));
    }
  } catch (e) {}
}
function allSchedules() {
  const st = studioVisibleStateForSchedule();
  const info = currentAccountInfo();
  const out = [];
  (st.dashboards || []).forEach(dash => {
    if (!dash || !dash.schedule) return;
    const sched = dash.schedule;
    const flt = filterScheduleRecipients(dash, sched.to, info);
    const recipients = flt.kept.slice();
    const status = sched.status || 'Aktif';
    const outSched = Object.assign({}, sched, {
      freq: sched.freq || 'Mingguan',
      time: sched.time || '07:00',
      to: recipients.slice(),
      status: status
    });
    delete outSched.history;
    out.push({
      dashboardId: dash.id,
      dashboardName: dash.name || dash.id,
      dashboardOwner: dash.owner || '',
      dashboardDomain: dash.domain || '',
      schedule: outSched,
      recipients: recipients.slice(),
      status: status,
      simulated: true,
      history: scheduleHistoryFor(sched, recipients)
    });
  });
  return out;
}
exports.allSchedules = allSchedules;
function setSchedule(dashId, jadwal) {
  const info = currentAccountInfo();
  if (!info) return { ok: false, reason: 'Tidak ada akun aktif.' };
  const st = studioVisibleStateForSchedule();
  const dash = (st.dashboards || []).find(d => d && d.id === dashId) || null;
  if (!dash) return { ok: false, reason: 'Dashboard tidak ditemukan.' };
  const owner = String(dash.ownerEmail || '').trim().toLowerCase();
  if (owner && owner !== info.email) return { ok: false, reason: 'Dashboard milik akun lain tidak dapat diubah.' };
  let nextSched = null;
  let dropped = [];
  if (jadwal != null) {
    if (typeof jadwal !== 'object') return { ok: false, reason: 'Jadwal tidak valid.' };
    const unc = uncertifiedOf(st, dash);
    if (unc.length) return { ok: false, reason: 'Metrik belum Certified: ' + unc.map(x => x.name).join(', ') + '.' };
    const rawTo = Array.isArray(jadwal.to) ? jadwal.to : (typeof jadwal.to === 'string' ? [jadwal.to] : []);
    const flt = filterScheduleRecipients(dash, rawTo, info);
    dropped = flt.dropped.slice();
    if (rawTo.length && !flt.kept.length) return { ok: false, reason: 'Penerima tidak memiliki akses ke dashboard ini.', droppedRecipients: dropped };
    if (!flt.kept.length) return { ok: false, reason: 'Minimal satu penerima diperlukan.', droppedRecipients: dropped };
    const oldSched = dash.schedule || {};
    nextSched = Object.assign({}, oldSched, jadwal, {
      freq: jadwal.freq || oldSched.freq || 'Mingguan',
      time: jadwal.time || oldSched.time || '07:00',
      to: flt.kept.slice(),
      status: jadwal.status || oldSched.status || 'Aktif'
    });
    if (jadwal.day === undefined) {
      if (oldSched.day === undefined) delete nextSched.day;
      else nextSched.day = oldSched.day;
    }
  }
  const nextDash = Object.assign({}, dash, { schedule: nextSched });
  const nextState = Object.assign({}, st, {
    dashboards: (st.dashboards || []).map(d => d && d.id === dashId ? nextDash : d)
  });
  let saved = false;
  try { saved = saveStudio(nextState) !== false; } catch (e) { saved = false; }
  if (!saved) return { ok: false, reason: 'Penyimpanan gagal.' };
  emitScheduleChange();
  return {
    ok: true,
    schedule: nextSched ? Object.assign({}, nextSched, { to: (nextSched.to || []).slice() }) : null,
    droppedRecipients: dropped
  };
}
exports.setSchedule = setSchedule;

// ── Field per model data ──────────────────────────────────────────────────────
// Report hanya menawarkan dimensi & ukuran dari tabel di model yang dipakainya.
function fieldsOf(ds, measureDefs, calcDefs) {
  const tables = ds?.tables || [];
  const ms = measureDefs.filter(m => tables.includes(m.table));
  const ok = new Set(ms.map(m => m.id));
  const cById = Object.fromEntries(calcDefs.map(c => [c.id, c]));
  const inDs = (id, depth = 0) => ok.has(id) || depth < 6 && !!cById[id] && inDs(cById[id].a, depth + 1) && inDs(cById[id].b, depth + 1);
  const colById = {};
  (ds && Array.isArray(ds.columns) ? ds.columns : []).forEach(c => {
    if (c && c.id) colById[c.id] = c;
  });
  const dims = BI_DIMS.filter(d => d.tables.some(t => tables.includes(t))).map(d => {
    const c = colById[d.id];
    return c && c.label ? Object.assign({}, d, { label: c.label }) : d;
  });
  const measures = ms.map(m => {
    const c = colById[m.id];
    const withLabel = c && c.label ? Object.assign({}, m, { label: c.label }) : m;
    if (String(withLabel.status || 'Certified') === 'Draft') {
      return Object.assign({}, withLabel, { status: 'Draft', label: (withLabel.label || withLabel.id) + ' · Draft' });
    }
    return withLabel;
  });
  const calcs = calcDefs.filter(c => inDs(c.id)).map(c => {
    if (String(c.status || 'Certified') === 'Draft') {
      return Object.assign({}, c, { status: 'Draft', label: (c.label || c.id) + ' · Draft' });
    }
    return c;
  });
  return {
    dims,
    measures,
    calcs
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
