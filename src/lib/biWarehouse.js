esp.define("lib/biWarehouse.js", function (require, module, exports) {
"use strict";
// ============================================================================
// Tujuan pipeline milik organisasi: koneksi DB Analitik, izin tulis, batas,
// pemakaian, dan isi tabel Raw/ODS/Mart. Semua koneksi adalah simulasi.
// Disimpan per organisasi karena pengaju dan penyetuju memakai akun berbeda.
// ============================================================================
const B = require("./biStudio.js");
const EVT = 'esthink-bi-studio-change';
const LAYERS = ['raw', 'ods', 'mart'];
const LAYER_LABEL = { raw: 'Raw', ods: 'ODS', mart: 'Mart' };
const DEFAULT_PORT = { postgres: '5432', mysql: '3306', mssql: '1433' };
exports.LAYERS = LAYERS;
exports.LAYER_LABEL = LAYER_LABEL;
exports.DEFAULT_PORT = DEFAULT_PORT;
const SSL_MODES = exports.SSL_MODES = [['allow', 'Allow'], ['prefer', 'Prefer'], ['require', 'Require'], ['verify-ca', 'Verify CA'], ['verify-full', 'Verify Full']];
const AUTH_PROVIDERS = exports.AUTH_PROVIDERS = [['azure-managed-identity', 'Azure Managed Identity'], ['aws-iam', 'AWS IAM'], ['oauth', 'OAuth']];
const DRIVER_AUTH_PROVIDERS = exports.DRIVER_AUTH_PROVIDERS = { postgres: ['azure-managed-identity', 'aws-iam', 'oauth'], mysql: ['aws-iam'] };
const MSSQL_AUTH_MODES = exports.MSSQL_AUTH_MODES = [['sql', 'Login SQL Server'], ['ad-service-principal', 'Azure AD · Service principal'], ['ad-service-principal-certificate', 'Azure AD · Service principal (sertifikat)'], ['ad-managed-identity', 'Azure AD · Managed identity']];
const ADVANCED_PLACEHOLDER = exports.ADVANCED_PLACEHOLDER = { postgres: 'prepareThreshold=0', mysql: 'tinyInt1isBit=false', mssql: 'trustServerCertificate=false' };
const LIMITS = { pipelines: 50, datasets: 100, runsPerDay: 500, rowsPerDataset: 5000000, queryTimeoutSec: 30, runTimeoutMin: 30 };
const LIMIT_MAX = Object.assign({}, LIMITS, { runTimeoutMin: 120 });
const SEED_TARGET = {
  id: 'conn-analitik', role: 'target', connector: 'postgres', name: 'DB Analitik',
  detail: 'analitik-db.contoh.internal:5432 / analitik', schemas: LAYERS,
  requestedBy: 'store@kri.test', write: { status: 'disetujui', by: 'admin2@kri.test', at: '20 Nov 2026 10:12' }, sim: 'ok'
};
const FULL = 'Penyimpanan penuh atau tidak tersedia. Perubahan tidak disimpan.';
const NOT_DATABASE = 'Tujuan harus berupa database: PostgreSQL, MySQL, atau SQL Server.';
const isDatabase = t => Object.prototype.hasOwnProperty.call(DEFAULT_PORT, t.connector);
const NO_ACCESS = 'Peran akun ini tidak memiliki akses untuk tindakan ini.';
const clone = B.clonePlain;
const fail = reason => ({ ok: false, reason });

function fmtAt(d) {
  const tanggal = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  return tanggal + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
exports.fmtAt = fmtAt;
function isoDay(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
exports.isoDay = isoDay;
const account = () => (B.currentAccountInfo() || {}).email || '';

// ── Simpanan organisasi ───────────────────────────────────────────────────────
function storeKey() {
  const info = B.currentAccountInfo();
  return info ? 'esthink_bi_studio_v1:shared:' + encodeURIComponent(info.tenantPart).replace(/%/g, '-') + ':warehouse' : null;
}
const UNDECIDED = '—';
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const optObj = x => x === undefined || isObj(x);
/** { text, raw, damaged }: damaged = ada isi, tetapi tidak terbaca atau bentuknya salah. */
function load() {
  const key = storeKey(), text = key ? localStorage.getItem(key) : null;
  if (text === null) return { text, raw: {}, damaged: false };
  let raw = null;
  try { raw = JSON.parse(text); } catch (e) { /* ditandai rusak di bawah */ }
  const ok = isObj(raw) && Array.isArray(raw.targets) && raw.targets.every(t => isObj(t) && t.id && isObj(t.write) && Array.isArray(t.schemas))
    && [raw.limits, raw.usage, raw.tables].every(optObj) && [(raw.usage || {}).pipelines, (raw.usage || {}).runs].every(optObj)
    && Object.values(raw.tables || {}).every(t => isObj(t) && Array.isArray(t.columns) && Array.isArray(t.rows));
  return ok ? { text, raw, damaged: false } : { text, raw: {}, damaged: true };
}
function read() {
  const { text, raw } = load();
  const targets = raw.targets || [], usage = raw.usage || {}, seed = clone(SEED_TARGET);
  // Persetujuan bawaan hanya untuk organisasi yang belum punya simpanan sama sekali.
  if (text !== null) seed.write = { status: 'diajukan', by: '', at: UNDECIDED };
  return Object.assign({
    targets: targets.some(t => t.id === SEED_TARGET.id) ? targets : [seed].concat(targets),
    limits: raw.limits || {},
    usage: { pipelines: usage.pipelines || {}, runs: usage.runs || {} },
    tables: raw.tables || {}
  }, raw.recovered ? { recovered: true } : {});
}
function put(key, text) {
  try {
    if (text == null) localStorage.removeItem(key); else localStorage.setItem(key, text);
  } catch (e) { return false; }
  window.dispatchEvent(new Event(EVT));
  return true;
}
function write(store) {
  const key = storeKey();
  if (!key) return fail('Tidak ada akun aktif.');
  const { text, damaged } = load();
  if (damaged) {
    const copies = Object.keys(localStorage).filter(k => k.indexOf(key + ':rusak-') === 0);
    try { if (!copies.some(k => localStorage.getItem(k) === text)) localStorage.setItem(key + ':rusak-' + B.uid('salinan'), text); }
    catch (e) { return fail('Data DB Analitik tidak terbaca dan salinannya gagal dibuat. Perubahan tidak disimpan.'); }
    store.recovered = true;
  }
  return put(key, JSON.stringify(store)) ? { ok: true } : fail(FULL);
}

/** Pesan bila simpanan organisasi rusak, sampai admin memutuskan izin tulisnya lagi. */
exports.damageNotice = () => load().damaged ? 'Data DB Analitik tidak terbaca. Izin tulis menunggu keputusan admin. Isi lama disalin sebelum ada penulisan baru.'
  : read().recovered && read().targets.some(t => t.write.at === UNDECIDED) ? 'Data DB Analitik pernah tidak terbaca. Isi lama sudah disalin. Izin tulis menunggu keputusan admin, lalu jalankan ulang pipeline.' : '';

// ── Tujuan dan izin tulis ─────────────────────────────────────────────────────
exports.targets = () => clone(read().targets);
const blockedReason = t => !isDatabase(t) ? 'Bukan database' : t.write.status === 'disetujui' ? '' : t.write.status === 'dicabut' ? 'Izin tulis dicabut' : 'Menunggu persetujuan admin';
exports.targetOptions = () => [{ connId: 'esthink', name: 'Dataset ESTHINK', schemas: [], disabled: false, reason: '' }]
  .concat(read().targets.map(t => ({ connId: t.id, name: t.name, schemas: t.schemas.slice(), disabled: !!blockedReason(t), reason: blockedReason(t) })));

function testWrite(target, sim) {
  const schemas = (target && target.schemas) || [];
  switch (sim || 'ok') {
    case 'ok': case 'stale': return { ok: true, text: 'Tes tulis berhasil di skema ' + schemas.join(', ') + ' (simulasi)' };
    case 'nowrite': return { ok: false, text: 'Akun database tidak punya izin tulis di skema ' + (schemas[0] || '-') + '.' };
    case 'badpass': return { ok: false, text: 'Kata sandi ditolak oleh server database.' };
    case 'tunnel': return { ok: false, text: 'Tunnel SSH gagal. Periksa host bastion, pengguna, dan rahasia SSH.' };
    case 'timeout': return { ok: false, text: 'Tes koneksi timeout setelah 30 detik.' };
    default: return { ok: false, text: 'Host tidak terjangkau. Tidak ada respons dari server database.' };
  }
}
exports.testWrite = testWrite;
function canWrite(connId, schema) {
  if (connId === 'esthink') return { ok: true, reason: '' };
  const t = read().targets.find(x => x.id === connId);
  if (!t) return fail('Koneksi ini bukan tujuan yang terdaftar.');
  if (blockedReason(t)) return fail(t.name + ': ' + blockedReason(t) + '.');
  if (schema && t.schemas.indexOf(schema) < 0) return fail(t.name + ' tidak mengizinkan skema ' + schema + '.');
  const test = testWrite(t, t.sim);
  return test.ok ? { ok: true, reason: '' } : fail(t.name + ': ' + test.text);
}
exports.canWrite = canWrite;

/** 'host:port/db' dari teks detail, untuk membandingkan sumber dan tujuan. Kosong bila bukan database. */
function dbKey(conn) {
  const m = /^\s*([^\s/:]+)(?::(\d+))?\s*\/\s*([^\s(·]+)/.exec(String((conn && conn.detail) || '').toLowerCase());
  return m ? m[1] + ':' + (m[2] || DEFAULT_PORT[conn.connector] || '') + '/' + m[3] : '';
}
/** Benar bila koneksi ini adalah database sumber, menurut id atau alamatnya. */
function isSourceDb(state, conn) {
  const key = dbKey(conn);
  return ((state && state.sources) || []).concat(B.BI_SOURCES_SEED)
    .some(s => s && s.role !== 'target' && (s.id === conn.id || (key && dbKey(s) === key)));
}
exports.isSourceDb = isSourceDb;
exports.SOURCE_AS_TARGET = 'Database ini terdaftar sebagai sumber. DB sumber tidak bisa menjadi tujuan.';

exports.requestTarget = (state, target) => {
  if (!B.can('source.edit')) return fail(NO_ACCESS);
  const t = target || {};
  if (!isDatabase(t)) return fail(NOT_DATABASE);
  const name = String(t.name || '').trim();
  const schemas = LAYERS.filter(s => (t.schemas || []).indexOf(s) >= 0);
  if (!name) return fail('Nama tujuan wajib diisi.');
  if (!schemas.length) return fail('Pilih minimal satu skema tujuan.');
  if (isSourceDb(state, t)) return fail(exports.SOURCE_AS_TARGET);
  const key = dbKey(t);
  if (!key) return fail('Host, port, dan nama database wajib diisi.');
  const store = read();
  const same = store.targets.find(x => dbKey(x) === key);
  if (same && same.write.status !== 'dicabut') return fail('Database ini sudah terdaftar sebagai tujuan "' + same.name + '".');
  // Hanya field yang dikenal yang disimpan, supaya kata sandi dari formulir tidak ikut.
  const rec = {
    id: same ? same.id : B.uid('conn'), role: 'target', connector: t.connector, name,
    detail: String(t.detail).trim(), schemas, requestedBy: account(),
    write: { status: 'diajukan', by: '', at: fmtAt(new Date()) }, sim: String(t.sim || 'ok')
  };
  store.targets = store.targets.filter(x => x !== same).concat([rec]);
  return write(store);
};
exports.decideTarget = (id, status) => {
  if (!B.can('studio.limits')) return fail(NO_ACCESS);
  if (status !== 'disetujui' && status !== 'dicabut') return fail('Keputusan tidak dikenal.');
  const store = read();
  const t = store.targets.find(x => x.id === id);
  if (!t) return fail('Tujuan tidak ditemukan.');
  if (status === 'disetujui' && !isDatabase(t)) return fail(NOT_DATABASE);
  if (status === 'disetujui' && t.requestedBy === account()) return fail('Pengaju tidak dapat menyetujui izin tulisnya sendiri.');
  t.write = { status, by: account(), at: fmtAt(new Date()) };
  return write(store);
};

// ── Batas dan pemakaian ───────────────────────────────────────────────────────
const limits = exports.limits = () => Object.assign({}, LIMITS, read().limits);
exports.setLimits = patch => {
  if (!B.can('studio.limits')) return fail(NO_ACCESS);
  const store = read();
  const next = Object.assign({}, store.limits);
  for (const k of Object.keys(patch || {})) {
    if (!Object.prototype.hasOwnProperty.call(LIMITS, k)) return fail('Batas tidak dikenal: ' + k);
    const n = /^\d+$/.test(String(patch[k]).trim()) ? Number(patch[k]) : 0;
    if (n < 1) return fail('Batas harus berupa bilangan bulat minimal 1.');
    if (n > LIMIT_MAX[k]) return fail('Batas maksimal ' + LIMIT_MAX[k].toLocaleString('id-ID') + '.');
    if (n === LIMITS[k]) delete next[k]; else next[k] = n;
  }
  store.limits = next;
  return write(store);
};
exports.usage = state => {
  const u = read().usage;
  const seed = new Set(B.seedStudio().datasets.map(d => d.id));
  return {
    // Akun ini dihitung dari state; tanpa simpanan ada satu pipeline contoh.
    pipelines: exports.pipelinesOfOthers() + (((state && state.pipelines) || []).length || 1),
    datasets: ((state && state.datasets) || []).filter(d => d && !seed.has(d.id)).length,
    runsToday: u.runs[isoDay(new Date())] || 0
  };
};
exports.pipelinesOfOthers = () => {
  const u = read().usage.pipelines;
  return Object.keys(u).filter(e => e !== account()).reduce((a, e) => a + u[e], 0);
};
exports.setPipelineCount = n => {
  if (!B.can('prep.edit')) return fail(NO_ACCESS);
  const store = read();
  if (store.usage.pipelines[account()] === n) return { ok: true };
  store.usage.pipelines[account()] = n;
  return write(store);
};

// ── Tabel DB Analitik ─────────────────────────────────────────────────────────
const tableKey = exports.tableKey = (connId, schema, table) => connId + '.' + schema + '.' + table;
exports.tables = filter => {
  const f = filter || {};
  return Object.values(read().tables)
    .filter(t => (!f.connId || t.connId === f.connId) && (!f.schema || t.schema === f.schema))
    .map(t => { const out = Object.assign({}, t, { rowCount: t.rows.length }); delete out.rows; return out; });
};
exports.readTable = (connId, schema, table) => {
  // Baris Raw/ODS/Mart belum disaring per outlet, jadi akun berlingkup outlet tidak boleh membacanya.
  if (B.scopeOf().all !== true) return fail('Akun dengan lingkup outlet tidak dapat membaca tabel DB Analitik langsung.');
  const t = read().tables[tableKey(connId, schema, table)];
  return t ? { ok: true, reason: '', table: t } : fail('Tabel ' + schema + '.' + table + ' belum ada. Jalankan pipeline yang mengisinya lebih dulu.');
};
/** Alasan tabel tidak boleh ditulis pipeline ini, atau '' bila boleh. Satu tabel satu penulis. */
const ownedByOther = exports.ownedByOther = (t, pipelineId, ownerEmail) =>
  t && (t.pipelineId !== pipelineId || t.ownerEmail !== ownerEmail)
    ? 'Tabel ' + t.schema + '.' + t.table + ' sudah ditulis oleh pipeline "' + t.pipelineName + '" milik ' + t.ownerEmail + '.' : '';
exports.writeTables = (tables, opts) => {
  if (!B.can('prep.edit')) return fail(NO_ACCESS);
  const key = storeKey();
  if (!key) return fail('Tidak ada akun aktif.');
  const store = read();
  for (const t of tables) {
    const id = tableKey(t.connId, t.schema, t.table);
    const allowed = t.connId === 'esthink' ? fail('Dataset ESTHINK tidak disimpan di DB Analitik.') : canWrite(t.connId, t.schema);
    if (!allowed.ok) return allowed;
    const owner = ownedByOther(store.tables[id], t.pipelineId, t.ownerEmail);
    if (owner) return fail(owner);
    // Baris dibatasi pada kolom terdaftar, supaya kolom yang sudah dibuang tidak ikut tersimpan.
    const columns = t.columns.filter(c => !c.pii);
    store.tables[id] = Object.assign({}, t, { columns, rows: t.rows.map(r => Object.fromEntries(columns.map(c => [c.name, r[c.name] === undefined ? null : r[c.name]]))) });
  }
  if (opts && opts.addRun) {
    const day = isoDay(new Date());
    store.usage.runs[day] = (store.usage.runs[day] || 0) + 1;
  }
  const before = localStorage.getItem(key);
  const res = write(store);
  return res.ok ? { ok: true, reason: '', undo: () => put(key, before) } : res;
};
});
