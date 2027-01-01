esp.define("lib/biPipeline.js", function (require, module, exports) {
"use strict";
// ============================================================================
// Mesin pipeline Analytics Studio: katalog langkah, hitungan, pemeriksaan,
// terbit, jalankan, kesehatan, dan asal angka. Yang menulis simpanan hanya
// runPublished. Semua koneksi adalah simulasi.
// ============================================================================
const B = require("./biStudio.js");
const W = require("./biWarehouse.js");
const D = require("./biBranchData.js");
const { num } = require("./format.js");

const clone = B.clonePlain;
const blank = v => v == null || String(v).trim() === '';
const NO_ACCESS = 'Peran akun ini tidak memiliki akses untuk tindakan ini.';
const ON_DATA = 'Saat data baru masuk';
const MAX_NODES = 30, MAX_COMBINE = 5, MAX_CHAIN = 3, MAX_PAIRS = 500, MAX_REJECTS = 200, MAX_SAMPLE = 500;
const account = () => (B.currentAccountInfo() || {}).email || '';
const accountName = () => { try { return window.App.state.auth.name || account(); } catch (e) { return account(); } };
const fmtAt = exports.fmtAt = W.fmtAt;

const KINDS = exports.KINDS = [
  ['source', 'Sumber', 'Database', 0, 0], ['filter', 'Filter baris', 'Filter', 1, 1, 'Bersihkan'],
  ['columns', 'Pilih kolom', 'ListChecks', 1, 1, 'Bersihkan'], ['cast', 'Ubah tipe', 'Type', 1, 1, 'Bersihkan'],
  ['clean', 'Bersihkan teks', 'Eraser', 1, 1, 'Bersihkan'], ['dedup', 'Hapus duplikat', 'Copy', 1, 1, 'Bersihkan'],
  ['fill', 'Isi nilai kosong', 'Droplet', 1, 1, 'Bersihkan'], ['map', 'Cocokkan kode', 'ArrowLeftRight', 1, 1, 'Bersihkan'],
  ['join', 'Gabungkan kolom', 'Link2', 2, 2, 'Gabungkan'], ['union', 'Gabungkan baris', 'Combine', 2, 10, 'Gabungkan'],
  ['aggregate', 'Agregasi', 'Group', 1, 1, 'Ringkas'], ['derive', 'Kolom turunan', 'Calculator', 1, 1, 'Ringkas'],
  ['site', 'Petakan outlet', 'MapPin', 1, 1, 'Gabungkan'], ['check', 'Periksa', 'ShieldCheck', 1, 1, 'Periksa'],
  ['target', 'Tujuan', 'HardDrive', 1, 1]
].map(([kind, label, icon, min, max, group]) => ({ kind, label, icon, min, max, group })); // group: kelompok di menu tambah langkah
const KIND = Object.fromEntries(KINDS.map(k => [k.kind, k]));

// ── Unggahan dan model lama (dipindah apa adanya dari shared/bi-studio.js) ────
function parseNumericText(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v == null ? '' : v).trim();
  if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
  var n = Number(s);
  return isFinite(n) ? n : null;
}
const CODE_NAME = /(^|_)(id|kode|no|nomor|telepon|hp|nik)(_|$)/i;
/** Kolom teks yang isinya angka (minimal 90%). Kode dan nomor, juga yang berawalan nol, memang teks. */
exports.numericTextColumns = (columns, rows) => columns.filter(c => {
  if (c.type !== 'text' || CODE_NAME.test(c.name)) return false;
  const vals = rows.map(r => r[c.name]).filter(v => !blank(v));
  // Beberapa isi yang salah tetap dianggap kolom angka: justru itu yang membuatnya terbaca teks.
  return vals.length > 0 && vals.filter(v => !/^0\d/.test(String(v).trim()) && parseNumericText(v) !== null).length >= vals.length * .9;
}).map(c => c.name);
function isDateValue(v) { var s = String(v == null ? '' : v).trim(); return /^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s); }
function buildModelTableFromRows(colNames, rawMatrix) {
  var cols = colNames.map(function (n) { return { name: String(n), label: String(n), type: 'text' }; });
  cols.forEach(function (c, j) {
    var values = rawMatrix.map(function (r) { return r[j]; }).filter(function (v) { return v != null && String(v).trim() !== ''; });
    var allNum = values.length > 0 && values.every(function (v) { return parseNumericText(v) !== null; });
    var allDate = values.length > 0 && values.every(isDateValue);
    if (allDate) c.type = 'date';
    else if (allNum) c.type = 'number';
    else c.type = 'text';
  });
  var rows = rawMatrix.map(function (raw) {
    var o = {};
    cols.forEach(function (c, j) {
      if (c.type === 'number') o[c.name] = parseNumericText(raw[j]);
      else {
        var text = String(raw[j] == null ? '' : raw[j]).trim();
        // Tanggal 31/12/2026 disimpan 2026-12-31 supaya bisa diurutkan dan disaring per periode.
        o[c.name] = c.type === 'date' && !/^\d{4}/.test(text) ? parseDateText(text) || text : text;
      }
    });
    return o;
  });
  var siteCol = null;
  for (var ci = 0; ci < cols.length; ci++) {
    if (/outlet|site|cabang|toko/i.test(cols[ci].name)) { siteCol = cols[ci].name; break; }
  }
  return { cols: cols, rows: rows, range: B.dataRange(rows, cols) || { ...B.DEFAULT_RANGE }, siteColumn: siteCol };
}
function modelTableFromObjects(keys, rowObjects) {
  var cols = keys.map(function (k) { return String(k); });
  var matrix = (rowObjects || []).map(function (r) { return cols.map(function (k) { return r ? r[k] : ''; }); });
  return buildModelTableFromRows(cols, matrix);
}
function modelTableFromUpload(headers, piiCols, validRows, preferredSite) {
  var keepIdx = [];
  (headers || []).forEach(function (_h, i) { if (!(piiCols && piiCols[i])) keepIdx.push(i); });
  var cols = keepIdx.map(function (i) { return String(headers[i] || '').trim(); });
  var matrix = (validRows || []).map(function (r) {
    return keepIdx.map(function (i) { return r && r.vals ? r.vals[i] : r[i]; });
  });
  var built = buildModelTableFromRows(cols, matrix);
  if (preferredSite != null) {
    var pref = String(headers[preferredSite] == null ? '' : headers[preferredSite]).trim();
    if (pref && built.cols.some(function (c) { return c.name === pref; })) built.siteColumn = pref;
  }
  return built;
}
Object.assign(exports, { parseNumericText, buildModelTableFromRows, modelTableFromObjects, modelTableFromUpload });

// ── Nilai ─────────────────────────────────────────────────────────────────────
function parseDateText(v) {
  const s = String(v == null ? '' : v).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(s), dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  const p = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2].padStart(2, '0'), dmy[1].padStart(2, '0')] : null;
  if (!p) return null;
  const out = p.join('-'), d = new Date(out + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === out ? out : null;
}
/** Bandingkan dua nilai sebagai waktu, angka, tanggal, lalu teks. */
function compare(a, b) {
  const stamp = v => /^\d{4}-\d{2}-\d{2}[T ]\d/.test(String(v)) ? Date.parse(v) : NaN;
  for (const f of [stamp, v => parseNumericText(v) ?? NaN]) {
    const x = f(a), y = f(b);
    if (!isNaN(x) && !isNaN(y)) return x - y;
  }
  const x = parseDateText(a) || String(a), y = parseDateText(b) || String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
const normKey = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, '');
const MASTER = new Map(), OUTLET_KEYS = new Map();
B.BI_OUTLETS.forEach(o => [o.outlet_id, o.outlet].forEach(k => { MASTER.set(normKey(k), o.outlet_id); OUTLET_KEYS.set(normKey(k), o.outlet_id); }));
Object.keys(D.OUTLET_ALIAS).forEach(k => OUTLET_KEYS.set(normKey(k), D.OUTLET_ALIAS[k]));
const keyOf = (row, cols) => JSON.stringify(cols.map(c => row[c]));

// ── Sumber ────────────────────────────────────────────────────────────────────
const SIM_ERROR = { down: 'sumber tidak terjangkau', tunnel: 'tunnel SSH putus' };
const splitTable = t => { const i = String(t).indexOf('.'); return [String(t).slice(0, i), String(t).slice(i + 1)]; };
const publicCols = cols => cols.filter(c => !c.pii).map(c => Object.assign({ name: c.name, label: c.label || c.name, type: c.type }, c.fmt ? { fmt: c.fmt } : {}, c.agg ? { agg: c.agg } : {}, c.outlet ? { outlet: c.outlet } : {}));
/** Tandai kolom yang isinya outlet (`outlet: true`), dikenali dari nilainya, bukan dari namanya. */
const isOutlet = v => OUTLET_KEYS.has(normKey(v));
function flagOutlets(cols, rows) {
  const found = B.outletColumnsOf(cols, rows, isOutlet);
  return cols.map(c => found.indexOf(c.name) >= 0 && !c.outlet ? Object.assign({}, c, { outlet: true }) : c);
}
const warehouseTable = (connId, table) => {
  const [schema, name] = splitTable(table);
  return W.tables({ connId, schema }).find(t => t.table === name) || null;
};
const isWarehouse = connId => W.targets().some(t => t.id === connId);

/** Keterangan tabel sumber tanpa barisnya; null bila koneksi atau tabel tidak dikenal. */
function describeSource(state, connId, table, trail) {
  if (!connId || !table) return null;
  const target = W.targets().find(t => t.id === connId);
  if (target) {
    const t = warehouseTable(connId, table);
    if (t) { const r = W.readTable(connId, t.schema, t.table); return { conn: target, columns: flagOutlets(publicCols(t.columns), r.ok ? r.table.rows : []), siteColumn: t.siteColumn, warehouse: t }; }
    // Tabel belum pernah diisi: ambil bentuknya dari pipeline akun ini yang menulisnya.
    const seen = trail || [];
    const maker = pipelinesOf(state).find(p => seen.indexOf(p.id) < 0 && p.target.connId === connId && p.target.layer + '.' + p.target.table === table);
    if (!maker) return null;
    const shape = shapeOf(state, maker, seen.concat([maker.id]));
    const end = shape[(maker.nodes.find(n => n.kind === 'target') || {}).id];
    return end ? { conn: target, columns: end.columns, siteColumn: end.siteColumn, warehouse: null } : null;
  }
  const conn = ((state && state.sources) || []).concat(B.BI_SOURCES_SEED).find(s => s && s.id === connId);
  const branch = D.BRANCH_TABLES.find(t => t.connId === connId && t.table === table);
  if (branch) return { conn: conn || { id: connId, name: 'DB Cabang ' + connId.slice(-1), unit: 'cabang', sim: 'ok' }, columns: flagOutlets(publicCols(branch.columns), branch.rows), dropped: branch.columns.filter(c => c.pii).map(c => c.name), rows: branch.rows };
  const selected = B.studioTable(state || { sources: [] }, { source: connId, table });
  const t = B.BI_TABLES[selected?.base || table];
  if (!t || (!selected && t.source !== connId)) return null;
  return { conn: conn || { id: connId, name: connId, sim: 'ok' }, columns: flagOutlets(publicCols(t.columns), t.rows), dropped: t.columns.filter(c => c.pii).map(c => c.name), siteColumn: t.siteColumn || null, rows: t.rows };
}
/** Satu-satunya jalan membaca baris sumber. Kolom data pribadi dibuang di sini, tanpa pilihan. */
function readSource(state, connId, table) {
  const no = (error, conn) => ({ ok: false, error, rows: [], columns: [], dropped: [], name: (conn && conn.name) || connId, unit: (conn && conn.unit) || 'sumber' });
  if (!B.can('prep.view') || B.scopeOf().all !== true) return no(NO_ACCESS);
  const d = describeSource(state, connId, table);
  if (!d) return no('Tabel ' + (table || '') + ' tidak ditemukan.');
  const base = { ok: true, error: '', columns: d.columns, dropped: d.dropped || [], name: d.conn.name, unit: d.conn.unit || 'sumber', siteColumn: d.siteColumn || null, coverage: null, lineage: null };
  const why = d.conn.sim === 'timeout' ? 'query dihentikan setelah ' + W.limits().queryTimeoutSec + ' detik' : SIM_ERROR[d.conn.sim];
  if (why) return Object.assign(base, { ok: false, error: d.conn.name + ' tidak terbaca: ' + why + '.', rows: [] });
  let rows = d.rows;
  if (!rows) {
    const [schema, name] = splitTable(table);
    const r = W.readTable(connId, schema, name);
    if (!r.ok) return Object.assign(base, { ok: false, error: r.reason, rows: [] });
    rows = r.table.rows;
    base.coverage = r.table.coverage || null;
    base.lineage = r.table.lineage || null;
  }
  base.rows = rows.map(r => { const o = {}; d.columns.forEach(c => { o[c.name] = r[c.name]; }); return o; });
  return base;
}
exports.readSource = readSource;

exports.sourceCatalog = state => {
  const desc = (table, t) => ({ table, label: t.label || table, rowCount: t.rowCount != null ? t.rowCount : t.rows.length, columns: t.columns.map(c => ({ name: c.name, label: c.label || c.name, type: c.type, pii: !!c.pii })) });
  const out = ((state && state.sources) || []).filter(s => s && s.role !== 'target').map(s => {
    const tables = D.BRANCH_TABLES.filter(t => t.connId === s.id).map(t => desc(t.table, t))
      .concat(Object.values(B.BI_TABLES).filter(t => t.source === s.id && t.id.indexOf('mdl_') !== 0).map(t => desc(t.id, t)));
    (s.tables || []).forEach(entry => {
      if (tables.some(t => t.table === entry)) return;
      const base = B.questionTable(s, entry);
      const t = base && B.BI_TABLES[base];
      if (t && entry !== t.id) tables.push(desc(entry, t));
      else if (t && !tables.some(x => x.table === t.id)) tables.push(desc(t.id, t));
    });
    return { connId: s.id, name: s.name, connector: s.connector, sim: s.sim || 'ok', tables };
  });
  W.targets().forEach(c => out.push({
    connId: c.id, name: c.name, connector: c.connector, sim: c.sim || 'ok',
    tables: W.tables({ connId: c.id }).filter(t => t.schema !== 'raw').map(t => desc(t.schema + '.' + t.table, Object.assign({}, t, { label: t.schema + '.' + t.table })))
  }));
  return out.filter(c => c.tables.length);
};

// ── Langkah ───────────────────────────────────────────────────────────────────
// Tiap langkah punya:
//   init()               config awal
//   issues(c, has, ins)  [{ code, text }] config yang belum benar; has(col) = kolom masuk ada
//   shape(c, ins)        kolom keluar { columns, siteColumn, orgData }
//   run(c, ins, io)      baris keluar; io mencatat removed, reject(row, alasan), warn(teks), check(...)
// ins = [{ columns, siteColumn, orgData, rows, label }]
const OPS = ['=', '!=', '>', '<', 'antara', 'berisi', 'kosong', 'terisi'];
const NUM_FNS = ['sum', 'avg', 'count', 'distinct'];
const NONPRINT = /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060\uFEFF]/g;
const need = text => ({ code: 'config-kurang', text });
const lost = (has, cols) => cols.filter(c => !blank(c) && !has(c)).map(c => ({ code: 'kolom-hilang', text: 'Kolom ' + c + ' tidak ada di data yang masuk.' }));
const dupes = names => names.filter((n, i) => names.indexOf(n) !== i);
const colOf = (cols, name) => cols.find(c => c.name === name) || { name, label: name, type: 'text' };
const putCol = (cols, col) => cols.some(c => c.name === col.name) ? cols.map(c => c.name === col.name ? col : c) : cols.concat([col]);
// Cara menjumlahkan ulang isi kolom di dashboard: 'sum' (tidak ditulis), 'min', 'max', 'none' = tidak bisa,
// atau 'ulang' = nilainya berulang setelah Gabungkan kolom: jumlah salah, tetapi min dan max tetap sah.
const aggOf = c => c.agg || 'sum';
const withAgg = (col, agg) => Object.assign({}, col, { agg: agg === 'sum' ? undefined : agg });
function aggregatedAgg(fn, col) {
  if (fn === 'count') return 'sum';
  if (fn === 'avg' || fn === 'distinct' || aggOf(col) === 'none') return 'none';
  return fn === 'sum' && aggOf(col) === 'ulang' ? 'ulang' : fn;
}
function derivedAgg(c, cols, legacy) {
  const a = aggOf(colOf(cols, c.a)), b = c.bIsNumber ? 'sum' : aggOf(colOf(cols, c.b));
  if (a === 'none' || b === 'none') return 'none';
  // Rasio per baris tidak bisa dijumlahkan. Langkah lama dibiarkan supaya ukuran di dashboard lama tidak hilang.
  if (c.op === '/' && !c.bIsNumber) return legacy ? 'sum' : 'none';
  if (a === 'ulang' || b === 'ulang') return 'ulang';
  if (a === 'sum' && b === 'sum') return 'sum';
  return c.bIsNumber && (c.op === '+' || c.op === '-' || parseNumericText(c.b) > 0) ? a : 'none';
}
const same = ins => ({ columns: ins[0].columns, siteColumn: ins[0].siteColumn, orgData: ins[0].orgData });
/** Kolom outlet yang membuat data tidak bisa disebut data organisasi. */
const outletNames = i => i.siteColumn ? [i.siteColumn] : i.columns.filter(c => c.outlet).map(c => c.name);
const stillOutlet = names => 'Data ini punya kolom outlet (' + names.join(', ') + '), jadi selalu disaring per outlet. Petakan kolom itu, atau ringkas dulu semua outlet lewat Agregasi.';
const condReady = c => !!c.col && (c.op === 'kosong' || c.op === 'terisi' || c.val !== '' && c.val != null && (c.op !== 'antara' || !blank(c.val2)));

function matchCond(c, row) {
  const v = row[c.col];
  switch (c.op) {
    case '=': return String(v) === String(c.val);
    case '!=': return String(v) !== String(c.val);
    case '>': return !blank(v) && compare(v, c.val) > 0;
    case '<': return !blank(v) && compare(v, c.val) < 0;
    case 'antara': return !blank(v) && compare(v, c.val) >= 0 && compare(v, c.val2) <= 0;
    case 'berisi': return String(v == null ? '' : v).toLowerCase().indexOf(String(c.val).toLowerCase()) >= 0;
    case 'kosong': return blank(v);
    default: return !blank(v);
  }
}
/** Nama kolom kanan setelah digabung; yang bentrok mendapat akhiran _2. */
function rightNames(left, right) {
  const used = new Set(left.map(c => c.name));
  return right.map(c => { let n = c.name; while (used.has(n)) n += '_2'; used.add(n); return n; });
}

const STEP = {
  source: {
    init: () => ({ connId: '', table: '', saveRaw: false, rawDays: 30 }),
    issues: c => !c.connId || !c.table ? [need('Pilih koneksi dan tabel sumber.')]
      : c.saveRaw && !(Number.isInteger(Number(c.rawDays)) && Number(c.rawDays) >= 1) ? [need('Masa simpan Raw minimal 1 hari.')] : []
  },
  filter: {
    init: () => ({ logic: 'dan', conds: [{ col: '', op: '=', val: '' }] }),
    issues: (c, has) => (c.conds || []).length && c.conds.every(x => condReady(x) && OPS.indexOf(x.op) >= 0) ? lost(has, c.conds.map(x => x.col)) : [need('Lengkapi kolom, operator, dan nilai setiap kondisi.')],
    shape: (c, ins) => same(ins),
    run: (c, ins, io) => {
      const conds = (c.conds || []).filter(condReady);
      const out = !conds.length ? ins[0].rows : ins[0].rows.filter(r => c.logic === 'atau' ? conds.some(x => matchCond(x, r)) : conds.every(x => matchCond(x, r)));
      io.removed = ins[0].rows.length - out.length;
      return out;
    }
  },
  columns: {
    init: () => ({ keep: [] }),
    issues: (c, has) => {
      const keep = c.keep || [], twice = dupes(keep.map(k => k.as || k.col));
      return !keep.length || keep.some(k => !k.col) ? [need('Pilih minimal satu kolom.')] : twice.length ? [need('Nama kolom ' + twice[0] + ' dipakai dua kali.')] : lost(has, keep.map(k => k.col));
    },
    shape: (c, ins) => {
      const site = c.keep.find(k => k.col === ins[0].siteColumn);
      return { columns: c.keep.map(k => { const x = colOf(ins[0].columns, k.col); return Object.assign({}, x, k.as && k.as !== k.col ? { name: k.as, label: k.as } : {}); }), siteColumn: site ? site.as || site.col : null, orgData: ins[0].orgData };
    },
    run: (c, ins) => ins[0].rows.map(r => Object.fromEntries(c.keep.map(k => [k.as || k.col, r[k.col]])))
  },
  cast: {
    init: () => ({ cols: [], onError: 'tolak' }),
    issues: (c, has) => !(c.cols || []).length || c.cols.some(x => !x.col || ['text', 'number', 'date'].indexOf(x.type) < 0) ? [need('Pilih kolom dan tipe barunya.')] : lost(has, c.cols.map(x => x.col)),
    shape: (c, ins) => Object.assign(same(ins), { columns: ins[0].columns.map(col => { const x = c.cols.find(y => y.col === col.name); return x ? Object.assign({}, col, { type: x.type }) : col; }) }),
    run: (c, ins, io) => ins[0].rows.map(r => {
      const o = Object.assign({}, r);
      for (const x of c.cols) {
        if (blank(r[x.col])) { o[x.col] = null; continue; }
        const v = x.type === 'number' ? parseNumericText(r[x.col]) : x.type === 'date' ? parseDateText(r[x.col]) : String(r[x.col]);
        if (v === null && c.onError !== 'kosong') return io.reject(r, (x.type === 'number' ? 'Nilai bukan angka: ' : 'Tanggal tidak dikenali: ') + x.col);
        o[x.col] = v;
      }
      return o;
    }).filter(Boolean)
  },
  clean: {
    init: () => ({ cols: [], trim: true, letter: '' }),
    issues: (c, has) => !(c.cols || []).length ? [need('Pilih kolom teks yang dibersihkan.')] : lost(has, c.cols),
    shape: (c, ins) => same(ins),
    run: (c, ins) => ins[0].rows.map(r => {
      const o = Object.assign({}, r);
      c.cols.forEach(k => {
        if (typeof o[k] !== 'string') return;
        let s = o[k].replace(NONPRINT, '');
        if (c.trim) s = s.trim();
        o[k] = c.letter === 'atas' ? s.toUpperCase() : c.letter === 'bawah' ? s.toLowerCase() : s;
      });
      return o;
    })
  },
  dedup: {
    init: () => ({ keys: [], order: '', keep: 'terakhir' }),
    issues: (c, has) => !(c.keys || []).length ? [need('Pilih kolom kunci duplikat.')] : lost(has, c.keys.concat([c.order])),
    shape: (c, ins) => same(ins),
    run: (c, ins, io) => {
      const at = new Map(), out = [];
      ins[0].rows.forEach(r => {
        // Baris tanpa kunci tidak bisa disebut duplikat; aturan "tidak kosong" yang menanganinya.
        const k = c.keys.every(x => blank(r[x])) ? null : keyOf(r, c.keys);
        if (k === null || !at.has(k)) { if (k !== null) at.set(k, out.length); out.push(r); return; }
        const i = at.get(k), d = c.order ? compare(r[c.order], out[i][c.order]) : 0;
        if (c.keep === 'pertama' ? d < 0 : d >= 0) out[i] = r;
        io.removed++;
      });
      return out;
    }
  },
  fill: {
    init: () => ({ col: '', how: 'nilai', value: '' }),
    issues: (c, has, ins) => !c.col || c.how === 'nilai' && blank(c.value) ? [need('Pilih kolom dan nilai penggantinya.')]
      : c.how === 'nilai' && colOf(ins[0].columns, c.col).type === 'number' && parseNumericText(c.value) === null ? [need('Nilai pengganti kolom ' + c.col + ' harus angka.')]
      : c.how === 'sebelumnya' && ins[0].columns.length && !ins[0].siteColumn && !ins[0].orgData ? [need('Nilai baris sebelumnya hanya diambil dari outlet yang sama. Petakan outlet dulu, sebelum langkah ini.')] : lost(has, [c.col]),
    shape: (c, ins) => Object.assign(same(ins), { columns: ins[0].columns.map(x => x.name === c.col && !x.outlet && c.how === 'nilai' && isOutlet(c.value) ? Object.assign({}, x, { outlet: true }) : x) }),
    run: (c, ins) => {
      const isNum = colOf(ins[0].columns, c.col).type === 'number';
      const fixed = c.how === 'nol' ? (isNum ? 0 : '0') : isNum ? parseNumericText(c.value) : c.value;
      const site = ins[0].siteColumn, last = new Map(); // nilai terakhir per outlet, supaya angka outlet lain tidak tersalin
      return ins[0].rows.map(r => {
        const k = site ? r[site] : null;
        if (!blank(r[c.col])) { last.set(k, r[c.col]); return r; }
        return Object.assign({}, r, { [c.col]: c.how === 'sebelumnya' ? (last.has(k) ? last.get(k) : null) : fixed });
      });
    }
  },
  map: {
    init: () => ({ col: '', as: '', pairs: [], onMiss: 'tolak', value: '' }),
    issues: (c, has) => !c.col || !(c.pairs || []).length || c.pairs.some(p => blank(p[0])) ? [need('Pilih kolom dan isi minimal satu pasangan kode.')]
      : c.pairs.length > MAX_PAIRS ? [need('Pasangan kode maksimal ' + MAX_PAIRS + '.')] : lost(has, [c.col]),
    shape: (c, ins) => {
      const as = c.as || c.col;
      return Object.assign(same(ins), { columns: putCol(ins[0].columns, withAgg(Object.assign({ name: as, label: as, type: 'text' }, c.pairs.some(p => isOutlet(p[1])) || c.onMiss === 'default' && isOutlet(c.value) ? { outlet: true } : {}), aggOf(colOf(ins[0].columns, c.col)))), siteColumn: as === ins[0].siteColumn ? null : ins[0].siteColumn });
    },
    run: (c, ins, io) => {
      const m = new Map(c.pairs.map(p => [String(p[0]).trim(), p[1]]));
      return ins[0].rows.map(r => {
        const k = String(r[c.col] == null ? '' : r[c.col]).trim();
        if (!m.has(k) && c.onMiss !== 'default') return io.reject(r, 'Kode tidak ada di daftar: ' + c.col);
        return Object.assign({}, r, { [c.as || c.col]: m.has(k) ? m.get(k) : c.value });
      }).filter(Boolean);
    }
  },
  join: {
    init: () => ({ type: 'left', on: [{ left: '', right: '' }] }),
    issues: (c, has, ins) => {
      if (!(c.on || []).length || c.on.some(k => !k.left || !k.right)) return [need('Pilih kolom kunci kiri dan kanan.')];
      const inCols = i => n => !ins[i] || ins[i].columns.some(x => x.name === n);
      return lost(inCols(0), c.on.map(k => k.left)).concat(lost(inCols(1), c.on.map(k => k.right)));
    },
    shape: (c, ins) => {
      const names = rightNames(ins[0].columns, ins[1].columns);
      const right = ins[1].columns.map((x, i) => Object.assign({}, x, names[i] !== x.name ? { name: names[i], label: x.label + ' (2)' } : {}));
      const rs = ins[1].columns.findIndex(x => x.name === ins[1].siteColumn);
      // Kolom outlet dari sisi kanan hanya sah pada inner join; pada join kiri nilainya bisa kosong.
      return { columns: ins[0].columns.concat(right), siteColumn: ins[0].siteColumn || (c.type === 'inner' && rs >= 0 ? names[rs] : null), orgData: ins.every(i => i.orgData) };
    },
    run: (c, ins, io) => {
      const [L, R] = ins, names = rightNames(L.columns, R.columns), index = new Map();
      const key = (r, side) => c.on.some(k => blank(r[k[side]])) ? null : JSON.stringify(c.on.map(k => String(r[k[side]])));
      R.rows.forEach(r => { const k = key(r, 'right'); if (k !== null) index.has(k) ? index.get(k).push(r) : index.set(k, [r]); });
      const max = W.limits().rowsPerDataset, out = [], used = new Set();
      let leftTwice = false, rightTwice = false;
      L.rows.forEach(l => {
        const hit = index.get(key(l, 'left')) || (c.type === 'inner' ? [] : [{}]);
        if (!hit.length) io.removed++;
        if (hit.length > 1) leftTwice = true;
        hit.forEach(r => {
          if (used.has(r)) rightTwice = true;
          used.add(r);
          const o = Object.assign({}, l);
          R.columns.forEach((x, i) => { o[names[i]] = r[x.name] === undefined ? null : r[x.name]; });
          out.push(o);
        });
        if (out.length > max) throw new Error('Hasil gabungan melebihi batas ' + num(max) + ' baris.');
      });
      if (out.length > 2 * L.rows.length) io.warn('Kunci tidak unik, kemungkinan duplikasi');
      const repeat = (side, from, to, keys) => {
        const nums = io.columns.slice(from, to).filter(x => x.type === 'number' && aggOf(x) === 'sum' && keys.indexOf(x.name) < 0).map(x => x.name);
        io.columns = io.columns.map((x, i) => i >= from && i < to && aggOf(x) === 'sum' ? withAgg(x, 'ulang') : x);
        if (nums.length) io.warn('Satu baris ' + side + ' dipakai di beberapa baris hasil, jadi nilai ' + nums.join(', ') + ' berulang. Kolom itu tidak dibuatkan metrik otomatis karena jumlahnya terhitung berkali-kali. Supaya bisa dijumlahkan, ringkas dulu masukan yang lebih rinci sampai satu baris per kunci, baru gabungkan.');
      };
      const at = L.columns.length;
      if (leftTwice) repeat('kiri', 0, at, c.on.map(k => k.left));
      if (rightTwice) repeat('kanan', at, io.columns.length, c.on.map(k => names[R.columns.findIndex(x => x.name === k.right)]));
      return out;
    }
  },
  union: {
    init: () => ({ tag: '' }),
    issues: (c, has, ins) => {
      const types = {}, out = [];
      ins.forEach(i => i.columns.forEach(x => {
        if (types[x.name] && types[x.name] !== x.type) out.push(need('Tipe kolom ' + x.name + ' berbeda antar masukan. Samakan dengan langkah Ubah tipe.'));
        types[x.name] = x.type;
      }));
      if (c.tag && types[c.tag]) out.push(need('Nama kolom asal ' + c.tag + ' sudah dipakai.'));
      return out;
    },
    shape: (c, ins) => {
      const columns = [];
      ins.forEach(i => i.columns.forEach(x => {
        const at = columns.findIndex(y => y.name === x.name);
        if (at < 0) { columns.push(x); return; }
        const pair = [aggOf(columns[at]), aggOf(x)];
        if (pair[0] !== pair[1]) columns[at] = withAgg(columns[at], pair.every(a => a === 'sum' || a === 'ulang') ? 'ulang' : 'none');
        if (x.outlet) columns[at] = Object.assign({}, columns[at], { outlet: columns[at].outlet === 'ringkas' ? 'ringkas' : x.outlet });
      }));
      if (c.tag) columns.push({ name: c.tag, label: c.tag, type: 'text' });
      return { columns, siteColumn: ins.every(i => i.siteColumn === ins[0].siteColumn) ? ins[0].siteColumn : null, orgData: ins.every(i => i.orgData) };
    },
    run: (c, ins, io) => [].concat(...ins.map(i => i.rows.map(r => {
      const o = {};
      io.columns.forEach(x => { o[x.name] = x.name === c.tag ? i.label : r[x.name] === undefined ? null : r[x.name]; });
      return o;
    })))
  },
  aggregate: {
    init: () => ({ by: [{ col: '', as: '' }], aggs: [{ fn: 'sum', col: '', as: '', label: '', fmt: 'int' }] }),
    issues: (c, has) => {
      const by = c.by || [], aggs = c.aggs || [];
      if (!by.length || by.some(b => !b.col) || !aggs.length || aggs.some(a => !a.as || !a.col && a.fn !== 'count')) return [need('Lengkapi kolom kelompok dan perhitungannya.')];
      const twice = dupes(by.map(b => b.as || b.col).concat(aggs.map(a => a.as)));
      return twice.length ? [need('Nama kolom ' + twice[0] + ' dipakai dua kali.')] : lost(has, by.map(b => b.col).concat(aggs.map(a => a.col)));
    },
    shape: (c, ins) => {
      const site = c.by.find(b => b.col === ins[0].siteColumn);
      return {
        columns: c.by.map(b => Object.assign({}, colOf(ins[0].columns, b.col), b.as && b.as !== b.col ? { name: b.as, label: b.as } : {}))
          .concat(c.aggs.map(a => withAgg(Object.assign({ name: a.as, label: a.label || a.as, type: NUM_FNS.indexOf(a.fn) >= 0 ? 'number' : colOf(ins[0].columns, a.col).type }, a.fmt ? { fmt: a.fmt } : {}, (a.fn === 'min' || a.fn === 'max') && colOf(ins[0].columns, a.col).outlet ? { outlet: 'ringkas' } : {}), aggregatedAgg(a.fn, colOf(ins[0].columns, a.col))))),
        siteColumn: site ? site.as || site.col : null, orgData: ins[0].orgData
      };
    },
    run: (c, ins, io) => {
      const groups = new Map(), by = c.by.map(b => b.col);
      ins[0].rows.forEach(r => { const k = keyOf(r, by); groups.has(k) ? groups.get(k).push(r) : groups.set(k, [r]); });
      c.aggs.forEach(a => { if (a.fn === 'avg' && colOf(ins[0].columns, a.col).fmt === 'pct') io.warn('Rata-rata dari kolom persen ' + a.col + ' bisa menyesatkan. Hitung ulang dari pembilang dan penyebutnya.'); });
      c.aggs.filter(a => colOf(io.columns, a.as).agg === 'none').forEach(a => io.warn('Kolom ' + a.as + (a.fn === 'avg' ? ' berisi rata-rata' : a.fn === 'distinct' ? ' berisi hitungan nilai unik' : ' berasal dari rata-rata, nilai unik, atau rasio')
        + ', jadi tidak bisa dijumlahkan dan tidak dibuatkan metrik otomatis. ' + (a.fn === 'distinct' ? 'Untuk rata-rata, simpan' : 'Simpan') + ' jumlah dan hitungannya, lalu buat metrik pembagian di Metric Builder.'));
      c.aggs.filter(a => colOf(io.columns, a.as).agg === 'ulang').forEach(a => io.warn('Nilai ' + a.col + ' berulang setelah Gabungkan kolom, jadi jumlah ' + a.as + ' terhitung berkali-kali dan tidak dibuatkan metrik otomatis. Ringkas dulu masukan yang lebih rinci sampai satu baris per kunci, baru gabungkan.'));
      const calc = (a, rows) => {
        if (a.fn === 'count') return rows.length;
        const vals = rows.map(r => r[a.col]).filter(v => !blank(v));
        if (a.fn === 'distinct') return new Set(vals.map(String)).size;
        if (a.fn === 'min' || a.fn === 'max') return vals.length ? vals.reduce((m, v) => (compare(v, m) > 0) === (a.fn === 'max') ? v : m) : null;
        const nums = vals.map(parseNumericText).filter(v => v !== null), total = nums.reduce((s, v) => s + v, 0);
        return a.fn === 'avg' ? (nums.length ? total / nums.length : null) : total;
      };
      return Array.from(groups.values(), rows => Object.fromEntries(
        c.by.map(b => [b.as || b.col, rows[0][b.col]]).concat(c.aggs.map(a => [a.as, calc(a, rows)]))));
    }
  },
  derive: {
    init: () => ({ as: '', a: '', op: '/', b: '', bIsNumber: false }),
    issues: (c, has) => !String(c.as || '').trim() || !c.a || blank(c.b) || ['+', '-', '*', '/'].indexOf(c.op) < 0 ? [need('Lengkapi nama kolom dan rumusnya.')]
      : c.bIsNumber && parseNumericText(c.b) === null ? [need('Nilai pembanding rumus harus angka.')] : lost(has, c.bIsNumber ? [c.a] : [c.a, c.b]),
    shape: (c, ins, legacy) => Object.assign(same(ins), { columns: putCol(ins[0].columns, withAgg({ name: c.as, label: c.as, type: 'number' }, derivedAgg(c, ins[0].columns, legacy))), siteColumn: c.as === ins[0].siteColumn ? null : ins[0].siteColumn }),
    run: (c, ins, io) => {
      if (colOf(io.columns, c.as).agg === 'none') io.warn('Kolom ' + c.as + ' tidak bisa dijumlahkan, jadi tidak dibuatkan metrik otomatis. Simpan kolom jumlahnya, lalu buat rumus ini di Metric Builder.');
      if (colOf(io.columns, c.as).agg === 'ulang') io.warn('Kolom ' + c.as + ' memakai nilai yang berulang setelah Gabungkan kolom, jadi tidak dibuatkan metrik otomatis.');
      return ins[0].rows.map(r => {
        const a = parseNumericText(r[c.a]), b = parseNumericText(c.bIsNumber ? c.b : r[c.b]);
        const v = a === null || b === null || c.op === '/' && b === 0 ? null : c.op === '+' ? a + b : c.op === '-' ? a - b : c.op === '*' ? a * b : a / b;
        return Object.assign({}, r, { [c.as]: v === null ? null : Math.round(v * 100) / 100 });
      });
    }
  },
  site: {
    init: () => ({ mode: 'outlet', col: '' }),
    issues: (c, has, ins) => {
      if (c.mode === 'organisasi') { const names = ins[0] ? outletNames(ins[0]) : []; return names.length ? [{ code: 'punya-outlet', text: stillOutlet(names) }] : []; }
      if (!c.col) return [need('Pilih kolom outlet, atau tandai sebagai data organisasi.')];
      // Nilai outlet terkecil atau terbesar tidak mewakili semua baris yang diringkas.
      return ins[0] && colOf(ins[0].columns, c.col).outlet === 'ringkas' ? [{ code: 'outlet-ringkas', text: 'Kolom ' + c.col + ' adalah hasil Terkecil atau Terbesar, bukan outlet setiap baris. Masukkan kolom outlet ke kelompok Agregasi.' }] : lost(has, [c.col]);
    },
    shape: (c, ins) => c.mode === 'organisasi' ? Object.assign(same(ins), { orgData: true }) : {
      columns: ins[0].columns.filter(x => x.name === c.col || x.name !== 'outlet_id').map(x => x.name === c.col ? { name: 'outlet_id', label: c.col === 'outlet_id' ? x.label : 'Outlet', type: 'text', outlet: true } : x),
      siteColumn: 'outlet_id', orgData: false
    },
    run: (c, ins, io) => {
      if (c.mode === 'organisasi') {
        const names = B.outletColumnsOf(ins[0].columns, ins[0].rows, isOutlet);
        if (names.length) throw new Error(stillOutlet(names));
        return ins[0].rows;
      }
      return ins[0].rows.map(r => {
        const id = OUTLET_KEYS.get(normKey(r[c.col]));
        if (!id) return io.reject(r, 'Kode outlet tidak ditemukan');
        const o = {};
        io.columns.forEach(x => { o[x.name] = x.name === 'outlet_id' ? id : r[x.name]; });
        return o;
      }).filter(Boolean);
    }
  },
  check: {
    init: () => ({ rules: [{ rule: 'jumlahBaris', min: 1, max: '', act: 'hentikan' }] }),
    issues: (c, has) => {
      const rules = c.rules || [];
      const bad = r => ['hentikan', 'peringatkan'].indexOf(r.act) < 0 || (r.rule === 'tidakKosong' || r.rule === 'master' ? !r.col : r.rule === 'unik' ? !(r.cols || []).length
        : r.rule === 'rentang' ? !r.col || badRange(r) : r.rule === 'jumlahBaris' ? badRange(r) : r.rule !== 'semuaSumber');
      return !rules.length || rules.some(bad) ? [need('Lengkapi setiap aturan pemeriksaan.')] : lost(has, [].concat(...rules.map(r => r.cols || [r.col])));
    },
    shape: (c, ins) => same(ins),
    run: (c, ins, io) => { c.rules.forEach(r => { const x = evalRule(r, ins[0].rows, io.sources); io.check(r, x.ok, x.text); }); return ins[0].rows; }
  },
  target: { init: () => ({}), issues: () => [], shape: (c, ins) => same(ins), run: (c, ins) => ins[0].rows }
};
const badRange = r => blank(r.min) && blank(r.max) || [r.min, r.max].some(v => !blank(v) && parseNumericText(v) === null);
const inRange = (n, r) => (blank(r.min) || n >= parseNumericText(r.min)) && (blank(r.max) || n <= parseNumericText(r.max));
const rangeText = r => blank(r.max) ? 'minimal ' + num(parseNumericText(r.min)) : blank(r.min) ? 'maksimal ' + num(parseNumericText(r.max)) : num(parseNumericText(r.min)) + ' sampai ' + num(parseNumericText(r.max));
function evalRule(r, rows, sources) {
  const say = (bad, title, unit) => ({ ok: !bad, text: title + (bad ? ': ' + num(bad) + ' ' + unit : ': lolos') });
  switch (r.rule) {
    case 'tidakKosong': return say(rows.filter(x => blank(x[r.col])).length, 'Kolom ' + r.col + ' tidak kosong', 'baris kosong');
    case 'unik': return say(rows.length - new Set(rows.map(x => keyOf(x, r.cols))).size, 'Kunci ' + r.cols.join(', ') + ' unik', 'baris ganda');
    case 'master': return say(rows.filter(x => !MASTER.has(normKey(x[r.col]))).length, 'Kolom ' + r.col + ' ada di master outlet', 'baris tidak dikenal');
    // Nilai kosong bukan urusan rentang; aturan "tidak kosong" yang menanganinya.
    case 'rentang': return say(rows.filter(x => { if (blank(x[r.col])) return false; const n = parseNumericText(x[r.col]); return n === null || !inRange(n, r); }).length, 'Kolom ' + r.col + ' ' + rangeText(r), 'baris di luar rentang');
    case 'jumlahBaris': return { ok: inRange(rows.length, r), text: 'Jumlah baris ' + rangeText(r) + ': ' + num(rows.length) + ' baris' };
    default: {
      const miss = sources.filter(s => !s.ok);
      return { ok: !miss.length, text: 'Semua sumber masuk: ' + (sources.length - miss.length) + ' dari ' + sources.length + ' terbaca' + (miss.length ? '. ' + miss.map(s => s.error).join(' ') : '') };
    }
  }
}

// ── Graf ──────────────────────────────────────────────────────────────────────
const nodeOf = (p, id) => p.nodes.find(n => n.id === id);
const targetNode = p => p.nodes.find(n => n.kind === 'target');
/** Urutan hitung menuju `endId` (masukan lebih dulu); null bila ada siklus. */
function orderTo(p, endId) {
  const state = {}, out = [];
  const visit = id => {
    const n = nodeOf(p, id);
    if (!n || state[id] === 2) return true;
    if (state[id] === 1) return false;
    state[id] = 1;
    if (!(n.inputs || []).every(visit)) return false;
    state[id] = 2;
    out.push(n);
    return true;
  };
  return visit(endId) ? out : null;
}
const inputCountOk = n => (n.inputs || []).length >= KIND[n.kind].min && (n.inputs || []).length <= KIND[n.kind].max;
const upstream = (p, id) => orderTo(p, id) || [];
/** Alur yang sampai ke Tujuan, termasuk Tujuan. */
const usedNodes = p => upstream(p, (targetNode(p) || {}).id);
const lacksInput = (p, n) => n.inputs.filter(i => nodeOf(p, i)).length < KIND[n.kind].min;
/** Celah: langkah pertama di alur Tujuan yang masukannya kurang. */
const gapOf = p => usedNodes(p).find(n => lacksInput(p, n));
/** Ujung lepas: langkah di luar alur Tujuan yang tidak menjadi masukan langkah lain. */
function looseEnds(p) {
  const used = usedNodes(p);
  return p.nodes.filter(n => n.kind !== 'target' && used.indexOf(n) < 0 && !p.nodes.some(x => x.inputs.indexOf(n.id) >= 0));
}
const sourcesOf = (p, id) => upstream(p, id).filter(n => n.kind === 'source');
const EMPTY = { columns: [], siteColumn: null, orgData: false };
// Tanda organisasi tidak ikut dari tabel sumber; pipeline berikutnya harus memilihnya sendiri.
const pickSource = d => ({ columns: d.columns, siteColumn: d.siteColumn || null, orgData: false });

/** Config yang belum benar pada satu node, terhadap kolom yang masuk. */
const configIssues = (n, ins) => STEP[n.kind].issues(n.config || {}, col => ins.some(i => i.columns.some(c => c.name === col)), ins);
/** Langkah dilewati bila config belum lengkap. Langkah hasil migrasi tetap dihitung walau kolomnya hilang, sama seperti mesin lama. */
const skips = (n, ins) => configIssues(n, ins).some(i => i.code === 'config-kurang' || !n.legacy);

/** Kolom keluar setiap node tanpa menghitung baris. */
function shapeOf(state, p, trail) {
  const out = {};
  p.nodes.forEach(n => (orderTo(p, n.id) || []).forEach(x => {
    if (out[x.id]) return;
    if (x.kind === 'source') { const d = describeSource(state, x.config.connId, x.config.table, trail || [p.id]); out[x.id] = d ? pickSource(d) : EMPTY; return; }
    const ins = (x.inputs || []).map(i => out[i] || EMPTY);
    out[x.id] = !ins.length ? EMPTY : !inputCountOk(x) || skips(x, ins) ? same(ins) : STEP[x.kind].shape(x.config, ins, x.legacy);
  }));
  return out;
}
exports.columnsAt = (state, pipeline, nodeId) => {
  const n = nodeOf(pipeline, nodeId);
  if (!n) return [];
  const shape = shapeOf(state, pipeline), out = [];
  // `input` = urutan masukan, supaya panel Gabungkan kolom dapat memisahkan kiri dan kanan.
  (n.inputs || []).forEach((id, i) => ((shape[id] || EMPTY).columns).forEach(c => {
    if (n.kind === 'join' || !out.some(x => x.name === c.name)) out.push(Object.assign({}, c, { input: i }));
  }));
  return out;
};

const lineageMerge = list => {
  const nodes = [], edges = [];
  list.forEach(l => {
    ((l && l.nodes) || []).forEach(n => { if (!nodes.some(x => x.id === n.id)) nodes.push(n); });
    ((l && l.edges) || []).forEach(e => { if (!edges.some(x => x[0] === e[0] && x[1] === e[1])) edges.push(e); });
  });
  return { nodes, edges };
};
const rawConn = p => p.target.connId && p.target.connId !== 'esthink' ? p.target.connId : 'conn-analitik';
const rawTableName = c => (D.BRANCH_TABLES.find(t => t.connId === c.connId && t.table === c.table) || {}).raw
  || (c.connId.replace(/^src-/, '') + '_' + c.table).toLowerCase().replace(/[^a-z0-9]+/g, '_');
const savesRaw = c => !!c.saveRaw && !isWarehouse(c.connId);
const wrapVersion = p => p.name + ' · v' + (p.version || 0);

/** Asal angka sampai node pipeline ini; simpul tujuan ditambahkan saat menulis. */
function lineageOf(p, reads) {
  const me = 'p:' + p.id, parts = [], ownDrops = [];
  reads.forEach(({ node, read }) => {
    const c = node.config, note = read.dropped.length ? 'Kolom data pribadi dihapus: ' + read.dropped.join(', ') : '';
    if (isWarehouse(c.connId)) {
      const id = 't:' + c.connId + '.' + c.table;
      parts.push(read.lineage, { nodes: [{ id, type: 'table', label: c.table, note: '' }], edges: [[id, me]] });
      return;
    }
    const src = { id: 's:' + c.connId, type: 'source', label: read.name, note: '' };
    if (savesRaw(c)) {
      const raw = rawTableName(c), id = 't:' + W.tableKey(rawConn(p), 'raw', raw);
      parts.push({ nodes: [src, { id, type: 'table', label: 'raw.' + raw, note }], edges: [[src.id, id], [id, me]] });
    } else {
      if (note && ownDrops.indexOf(note) < 0) ownDrops.push(note);
      parts.push({ nodes: [src], edges: [[src.id, me]] });
    }
  });
  return lineageMerge(parts.concat([{ nodes: [{ id: me, type: 'pipeline', label: wrapVersion(p), note: ownDrops.join('. ') }], edges: [] }]));
}
function coverageOf(reads, rejected) {
  const parts = reads.map(({ read }) => read.coverage || { ok: read.ok ? 1 : 0, total: 1, unit: read.unit, missing: read.ok ? [] : [read.name], rejected: 0 });
  const sum = k => parts.reduce((a, x) => a + x[k], 0);
  return {
    ok: sum('ok'), total: sum('total'), unit: parts.length && parts.every(x => x.unit === 'cabang') ? 'cabang' : 'sumber',
    missing: Array.from(new Set([].concat(...parts.map(x => x.missing)))), rejected: sum('rejected') + rejected
  };
}
/** Sumber yang gagal boleh dilewati hanya bila pembuat pipeline memilih "peringatkan" untuk aturan semuaSumber. */
const allowsMissing = p => {
  const t = targetNode(p);
  return ((t && orderTo(p, t.id)) || []).some(n => n.kind === 'check' && ((n.config || {}).rules || []).some(r => r.rule === 'semuaSumber' && r.act === 'peringatkan'));
};

function evaluate(state, p, untilNode) {
  const endId = untilNode || (targetNode(p) || {}).id, order = endId ? orderTo(p, endId) : [];
  const nodes = {}, tables = {}, rejects = [], checks = [], reads = [];
  let error = order ? '' : 'Susunan langkah membentuk lingkaran.', rejected = 0;
  // Semua sumber dibaca lebih dulu agar aturan semuaSumber mengetahui yang gagal.
  (order || []).filter(n => n.kind === 'source').forEach(node => reads.push({ node, read: readSource(state, node.config.connId, node.config.table) }));
  const sources = reads.map(({ node, read }) => ({ connId: node.config.connId, name: read.name, unit: read.unit, ok: read.ok, rows: read.rows.length, error: read.error }));
  (order || []).forEach(n => {
    const io = { removed: 0, rejected: 0, reasons: {}, warnings: [], sources, columns: [],
      warn: t => { io.warnings.push(t); },
      reject: (row, why) => {
        io.rejected++; rejected++;
        io.reasons[why] = (io.reasons[why] || 0) + 1;
        if (rejects.length < MAX_REJECTS) rejects.push({ nodeId: n.id, alasan: why, baris: Object.assign({}, row) });
        return null;
      },
      check: (r, ok, text) => {
        checks.push({ nodeId: n.id, rule: r.rule, act: r.act, ok, text });
        if (ok) return;
        if (r.act === 'hentikan') io.stop = io.stop || text; else io.warn(text);
      }
    };
    let shape = EMPTY, rows = [], nodeError = '', halted = false, dropped = [], label = '';
    const ins = (n.inputs || []).map(i => tables[i]).filter(Boolean);
    const count = ins.reduce((a, i) => a + i.rows.length, 0);
    if (n.kind === 'source') {
      const { read } = reads.find(r => r.node === n);
      shape = pickSource(read); rows = read.rows; dropped = read.dropped; label = read.name; nodeError = read.error;
    } else {
      label = Array.from(new Set(ins.map(i => i.label))).join(' + ');
      halted = ins.some(i => i.halted);
      if (!inputCountOk(n) || !ins.length) { nodeError = 'Masukan langkah ' + KIND[n.kind].label + ' belum lengkap.'; halted = true; }
      else if (skips(n, ins)) {
        shape = same(ins); rows = ins[0].rows;
        const why = configIssues(n, ins)[0].text;
        if (n.legacy) io.warn(why); else { nodeError = why; halted = true; }
      } else {
        shape = STEP[n.kind].shape(n.config, ins, n.legacy); io.columns = shape.columns;
        if (!halted) {
          // Gabungkan kolom baru tahu nilai mana yang berulang setelah barisnya dipasangkan.
          try { rows = STEP[n.kind].run(n.config, ins, io); shape = Object.assign({}, shape, { columns: io.columns }); }
          catch (e) { nodeError = e.message; }
          if (io.stop) nodeError = 'Pemeriksaan gagal. ' + io.stop + '.';
          halted = !!nodeError;
        }
      }
      if (halted) rows = [];
      if (nodeError && !error) error = nodeError;
    }
    const span = B.dataRange(rows, shape.columns);
    const inputRange = span || (ins.length === 1 && rows.length && (n.kind === 'aggregate' || rows.length === count) ? ins[0].inputRange : null);
    tables[n.id] = { inputRange, span, columns: shape.columns, siteColumn: shape.siteColumn, orgData: shape.orgData, rows, label, halted };
    nodes[n.id] = { in: count, out: rows.length, removed: io.removed, rejected: io.rejected, reasons: io.reasons, warnings: io.warnings, dropped, error: nodeError, columns: shape.columns, sample: rows.slice(0, MAX_SAMPLE) };
  });
  const failed = sources.filter(s => !s.ok);
  if (!error && !sources.length) error = 'Pipeline belum punya sumber.';
  if (failed.length && (failed.length === sources.length || !allowsMissing(p))) error = failed.map(s => s.error).join(' ');
  const end = tables[endId] || Object.assign({ rows: [] }, EMPTY);
  return {
    tables, reads,
    result: {
      inputRange: end.inputRange, span: end.span, nodes, columns: end.columns, rows: end.rows, rejects, checks, sources,
      coverage: coverageOf(reads, rejected), siteColumn: end.siteColumn, orgData: end.orgData, lineage: lineageOf(p, reads),
      status: error ? 'Gagal' : rejected || failed.length ? 'Sebagian' : 'Sukses', error
    }
  };
}
exports.runPipelineGraph = (state, pipeline, opts) => evaluate(state, migrate(pipeline), opts && opts.untilNode).result;

// ── Bentuk pipeline ───────────────────────────────────────────────────────────
const PIPE_SEED = { id: 'pl-energi', name: 'Energi per outlet (Retail)', table: 'energy', schedule: 'Setiap hari 03:00', steps: [{ kind: 'aggregate', by: 'outlet_id', daily: true, sum: 'kwh' }] };
const mk = (id, kind, inputs, config) => ({ id, kind, inputs, config });
const content = p => ({ name: p.name, schedule: p.schedule, nodes: p.nodes, target: p.target });

function migrateStep(s, id, prev) {
  const n = s.kind === 'filter' ? mk(id, 'filter', [prev], { logic: 'dan', conds: [{ col: s.col || '', op: '=', val: s.val === '' ? '' : String(s.val) }] })
    : s.kind === 'derive' ? mk(id, 'derive', [prev], { as: s.name || '', a: s.a || '', op: '/', b: s.b || '', bIsNumber: false })
    : mk(id, 'aggregate', [prev], { by: [{ col: s.by || '', as: s.by || '' }, ...(s.daily ? [{ col: 'date', as: 'date' }] : [])], aggs: [{ fn: 'sum', col: s.sum || '', as: s.sum || '', label: '', fmt: '' }, { fn: 'count', col: '', as: 'rows', label: '', fmt: '' }] });
  n.legacy = true;
  return n;
}
function migrate(p) {
  if (p && Array.isArray(p.nodes)) return p;
  const table = B.BI_TABLES[p.table], steps = p.steps || [];
  const nodes = [mk('source', 'source', [], { connId: table ? table.source : '', table: p.table || '', saveRaw: false, rawDays: 30 })];
  steps.forEach((s, i) => nodes.push(migrateStep(s, 'langkah-' + (i + 1), nodes[nodes.length - 1].id)));
  const out = {
    id: p.id, name: p.name || 'Pipeline', ownerEmail: account(), owner: accountName(), status: 'Terbit', version: 1, schedule: p.schedule || 'Manual',
    nodes, target: { connId: 'esthink', layer: '', table: p.name || 'Pipeline', mode: 'ganti', keys: [], grain: '' },
    published: null, versions: [{ version: 1, at: '', by: account() }], updatedAt: '', legacy: { table: p.table, steps: clone(steps) }
  };
  const last = nodes[nodes.length - 1].id;
  const keepsOutlet = !!table && table.columns.some(c => c.name === 'outlet_id') && steps.every(s => s.kind !== 'aggregate' || !s.by || !s.sum || s.by === 'outlet_id');
  if (keepsOutlet) nodes.push(mk('site', 'site', [last], { mode: 'outlet', col: 'outlet_id' }));
  nodes.push(mk('target', 'target', [nodes[nodes.length - 1].id], {}));
  // `migrated` hilang saat terbit ulang; selama ada, pipeline tanpa kolom outlet tetap bisa dijalankan.
  out.published = Object.assign({ version: 1, at: '', by: account(), migrated: true }, clone(content(out)));
  return out;
}
exports.migrate = migrate;
const storedPipelines = state => state && state.pipelines && state.pipelines.length ? state.pipelines : [PIPE_SEED];
function pipelinesOf(state) { return storedPipelines(state).map(migrate); }
exports.pipelinesOf = pipelinesOf;
exports.modelParams = (state, pipe) => {
  const ds = pipe && state.datasets.find(d => d.pipelineId === pipe.id);
  return ds ? { open: ds.id } : {};
};

exports.TEMPLATES = [{ id: 'cabang-ods', name: 'Gabungkan cabang ke ODS' }, { id: 'ods-sales', name: 'ODS ke Mart Sales' }, { id: 'kosong', name: 'Kosong' }];
exports.fromTemplate = id => {
  if (id === 'contoh-cabang') {
    // Langkah pembersihannya sama dengan templat cabang; bedanya diringkas lalu langsung menjadi dataset ESTHINK.
    const p = exports.fromTemplate('cabang-ods'), t = targetNode(p), name = 'Penjualan 3 cabang (contoh)';
    p.nodes.filter(n => n.kind === 'source').forEach(n => { n.config.saveRaw = false; });
    p.nodes.splice(-1, 0, mk('aggregate-1', 'aggregate', t.inputs, {
      by: [{ col: 'tanggal', as: 'date' }, { col: 'outlet_id', as: 'outlet_id' }, { col: 'cabang', as: 'cabang' }, { col: 'kategori', as: 'kategori' }],
      aggs: [{ fn: 'sum', col: 'nilai', as: 'pendapatan', label: 'Pendapatan cabang', fmt: 'idr' }, { fn: 'count', col: '', as: 'transaksi', label: 'Transaksi cabang', fmt: 'int' },
        { fn: 'sum', col: 'jumlah', as: 'item', label: 'Item cabang', fmt: 'int' }] }));
    t.inputs = ['aggregate-1'];
    return Object.assign(p, { id: 'pl-contoh-cabang-' + ownerSlug(account()), name, target: { connId: 'esthink', layer: '', table: name, mode: 'ganti', keys: [], grain: 'per outlet per kategori per hari' } });
  }
  const stop = r => Object.assign(r, { act: 'hentikan' });
  let name, schedule, nodes, target;
  if (id === 'cabang-ods') {
    name = 'Gabungkan cabang ke ODS'; schedule = 'Setiap hari 03:00';
    nodes = [1, 2, 3].map(n => mk('source-' + n, 'source', [], { connId: 'src-cabang-' + n, table: 'pos.transaksi_cabang_' + n, saveRaw: true, rawDays: 30 })).concat([
      mk('union-1', 'union', ['source-1', 'source-2', 'source-3'], { tag: 'cabang' }),
      mk('dedup-1', 'dedup', ['union-1'], { keys: ['no_transaksi'], order: 'diubah_pada', keep: 'terakhir' }),
      mk('cast-1', 'cast', ['dedup-1'], { cols: [{ col: 'tanggal', type: 'date' }, { col: 'jumlah', type: 'number' }, { col: 'nilai', type: 'number' }], onError: 'tolak' }),
      mk('site-1', 'site', ['cast-1'], { mode: 'outlet', col: 'kode_outlet' }),
      mk('check-1', 'check', ['site-1'], { rules: [
        stop({ rule: 'tidakKosong', col: 'no_transaksi' }), stop({ rule: 'unik', cols: ['no_transaksi'] }), stop({ rule: 'master', col: 'outlet_id' }),
        stop({ rule: 'rentang', col: 'nilai', min: 1, max: 50000000 }), stop({ rule: 'jumlahBaris', min: 1, max: 100000 }), stop({ rule: 'semuaSumber' })] }),
      mk('target-1', 'target', ['check-1'], {})]);
    target = { connId: 'conn-analitik', layer: 'ods', table: 'ods_penjualan', mode: 'upsert', keys: ['no_transaksi'], grain: 'per transaksi' };
  } else if (id === 'ods-sales') {
    name = 'ODS ke Mart Sales'; schedule = ON_DATA;
    nodes = [
      mk('source-1', 'source', [], { connId: 'conn-analitik', table: 'ods.ods_penjualan', saveRaw: false, rawDays: 30 }),
      mk('aggregate-1', 'aggregate', ['source-1'], { by: [{ col: 'tanggal', as: 'date' }, { col: 'outlet_id', as: 'outlet_id' }], aggs: [
        { fn: 'sum', col: 'nilai', as: 'pendapatan', label: 'Pendapatan cabang', fmt: 'idr' }, { fn: 'count', col: '', as: 'transaksi', label: 'Transaksi cabang', fmt: 'int' },
        { fn: 'sum', col: 'jumlah', as: 'item', label: 'Item cabang', fmt: 'int' }] }),
      mk('check-1', 'check', ['aggregate-1'], { rules: [stop({ rule: 'unik', cols: ['date', 'outlet_id'] }), stop({ rule: 'master', col: 'outlet_id' }), stop({ rule: 'jumlahBaris', min: 1, max: '' })] }),
      mk('target-1', 'target', ['check-1'], {})];
    target = { connId: 'conn-analitik', layer: 'mart', table: 'fakta_sales_harian', mode: 'ganti', keys: ['date', 'outlet_id'], grain: 'per outlet per hari' };
  } else {
    name = 'Pipeline baru'; schedule = 'Manual';
    nodes = [
      mk('source-1', 'source', [], { connId: 'src-esthink', table: 'transactions', saveRaw: false, rawDays: 30 }),
      mk('site-1', 'site', ['source-1'], { mode: 'outlet', col: 'outlet_id' }), mk('target-1', 'target', ['site-1'], {})];
    target = { connId: 'esthink', layer: '', table: name, mode: 'ganti', keys: [], grain: '' };
  }
  return { id: B.uid('pl'), name, ownerEmail: account(), owner: accountName(), status: 'Draf', version: 0, schedule, nodes, target, published: null, versions: [], updatedAt: fmtAt(new Date()) };
};

exports.fromSelection = (state, params) => {
  const selected = B.studioTable(state, params);
  if (!selected) return null;
  const p = exports.fromTemplate('kosong');
  const t = B.BI_TABLES[selected.base];
  p.name = p.target.table = 'Hasil ' + t.label;
  Object.assign(p.nodes[0].config, { connId: selected.source, table: selected.table });
  if (t.siteColumn) p.nodes[1].config.col = t.siteColumn;
  return p;
};

/** Tambahkan node sebelum Tujuan dalam daftar; sambungannya diatur pemanggil. */
function insertNode(p, kind, inputs) {
  let i = 1;
  while (nodeOf(p, kind + '-' + i)) i++;
  const n = mk(kind + '-' + i, kind, inputs, STEP[kind].init()), t = targetNode(p);
  p.nodes.splice(t ? p.nodes.indexOf(t) : p.nodes.length, 0, n);
  return n;
}
exports.addSource = (pipeline, { connId, table }) => {
  const p = clone(pipeline), gap = gapOf(p), n = insertNode(p, 'source', []);
  Object.assign(n.config, { connId, table, saveRaw: p.target.connId !== 'esthink' });
  if (gap) gap.inputs.push(n.id);
  return { pipeline: p, nodeId: n.id };
};
/** Sisipkan langkah setelah `afterId`; `withId` = masukan kedua untuk gabungan. nodeId null bila tidak bisa. */
exports.addNode = (pipeline, kind, afterId, withId) => {
  const no = { pipeline, nodeId: null }, p = clone(pipeline);
  const usable = id => { const n = nodeOf(p, id); return !!n && n.kind !== 'target'; };
  if (!KIND[kind] || kind === 'source' || kind === 'target' || !usable(afterId)) return no;
  const second = KIND[kind].min > 1 ? withId : null;
  if (second && (!usable(second) || second === afterId)) return no;
  const used = usedNodes(p).map(n => n.id);
  const swap = second && used.indexOf(afterId) < 0 && used.indexOf(second) >= 0;
  const at = swap ? second : afterId, inputs = !second ? [at] : [at, swap ? afterId : second];
  const gap = looseEnds(p).some(n => n.id === at) ? gapOf(p) : null;
  const n = insertNode(p, kind, inputs);
  p.nodes.forEach(x => { if (x !== n) x.inputs = x.inputs.map(y => y === at ? n.id : y); });
  // Cabang yang bercabang dari celah itu sendiri tidak bisa mengisinya.
  if (gap && upstream(p, n.id).indexOf(gap) < 0) gap.inputs.push(n.id);
  return orderTo(p, n.id) ? { pipeline: p, nodeId: n.id } : no;
};
/** Jadikan kolom teks ini angka di akhir alur, sebelum Periksa. nodeId null bila tidak ada yang perlu diubah. */
exports.castToNumber = (state, pipeline, names) => {
  const last = nodeOf(pipeline, (targetNode(pipeline) || { inputs: [] }).inputs[0]), endId = last && (last.kind === 'check' ? last.inputs[0] : last.id);
  const cols = ((endId && shapeOf(state, pipeline)[endId]) || EMPTY).columns.filter(c => c.type === 'text' && names.indexOf(c.name) >= 0).map(c => ({ col: c.name, type: 'number' }));
  if (!cols.length) return { pipeline, nodeId: null };
  const r = nodeOf(pipeline, endId).kind === 'cast' ? { pipeline: clone(pipeline), nodeId: endId } : exports.addNode(pipeline, 'cast', endId);
  const config = r.nodeId && nodeOf(r.pipeline, r.nodeId).config;
  if (config) config.cols = config.cols.filter(x => !cols.some(c => c.col === x.col)).concat(cols);
  return r;
};
exports.removeNode = (pipeline, id) => {
  const p = clone(pipeline), gone = nodeOf(p, id);
  if (!gone || gone.kind === 'target') return p;
  p.nodes = p.nodes.filter(n => n !== gone);
  p.nodes.forEach(n => {
    if (n.inputs.indexOf(id) < 0) return;
    const next = [].concat(...n.inputs.map(x => x === id ? gone.inputs : [x]));
    n.inputs = Array.from(new Set(next)).slice(0, KIND[n.kind].max);
  });
  return p;
};
exports.setInputs = (pipeline, id, ids) => {
  const p = clone(pipeline), n = nodeOf(p, id), no = reason => ({ ok: false, reason, pipeline });
  if (!n) return no('Langkah tidak ditemukan.');
  const next = Array.from(new Set(ids));
  if (next.some(x => !nodeOf(p, x) || nodeOf(p, x).kind === 'target')) return no('Masukan tidak ditemukan.');
  if (next.length > KIND[n.kind].max) return no('Langkah ' + KIND[n.kind].label + ' menerima maksimal ' + KIND[n.kind].max + ' masukan.');
  n.inputs = next;
  return orderTo(p, id) ? { ok: true, reason: '', pipeline: p } : no('Sambungan ini membuat lingkaran.');
};

const sameContent = (a, b) => JSON.stringify(content(a)) === JSON.stringify(content(b));
function withPipeline(state, p) {
  const list = storedPipelines(state), i = list.findIndex(x => x.id === p.id);
  return Object.assign({}, state, { pipelines: i < 0 ? list.concat([p]) : list.map((x, j) => j === i ? p : x) });
}
exports.savePipeline = (state, pipeline) => {
  if (!B.can('prep.edit')) return state;
  const p = clone(migrate(pipeline)), old = pipelinesOf(state).find(x => x.id === p.id);
  // Nama dataset mengikuti nama pipeline selama belum diberi nama sendiri.
  if (p.target.connId === 'esthink' && (blank(p.target.table) || old && p.target.table === old.name)) p.target.table = p.name;
  p.status = p.published && sameContent(p, p.published) ? 'Terbit' : 'Draf';
  p.updatedAt = fmtAt(new Date());
  return withPipeline(state, p);
};

// ── Validasi ──────────────────────────────────────────────────────────────────
/** Panjang rantai pipeline yang mengisi sebuah tabel, dan apakah pipeline `id` ada di dalamnya. */
function chainOf(state, connId, table, id, seen) {
  if (!isWarehouse(connId)) return { depth: 0, loop: false };
  const maker = pipelinesOf(state).find(x => x.target.connId === connId && x.target.layer + '.' + x.target.table === table);
  if (maker && (maker.id === id || seen.indexOf(maker.id) >= 0)) return { depth: 1, loop: true };
  if (maker) {
    const up = maker.nodes.filter(n => n.kind === 'source').map(n => chainOf(state, n.config.connId, n.config.table, id, seen.concat([maker.id])));
    return { depth: 1 + Math.max(0, ...up.map(x => x.depth)), loop: up.some(x => x.loop) };
  }
  // Ditulis akun lain: pakai asal angka yang menempel pada tabelnya.
  const t = warehouseTable(connId, table), lin = (t && t.lineage) || { nodes: [], edges: [] };
  const depth = nid => (nid.indexOf('p:') === 0 ? 1 : 0) + Math.max(0, ...lin.edges.filter(e => e[1] === nid).map(e => depth(e[0])));
  return { depth: depth('t:' + connId + '.' + table), loop: lin.nodes.some(n => n.id === 'p:' + id) };
}
const ownerSlug = email => String(email || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anon';
const datasetIdOf = p => 'ds-pipe-' + (String(p.id == null ? '' : p.id).replace(/[^A-Za-z0-9_-]/g, '-') || 'pipeline') + '-' + ownerSlug(account());

const dateCols = x => x.columns.filter(c => c.type === 'date').map(c => c.name);
/** Pasangan tanggal untuk kunci join: yang namanya sama, atau satu-satunya tanggal di tiap sisi. */
function datePairs(ins, on) {
  const [L, R] = ins.map(dateCols), same = L.filter(c => R.includes(c)).map(c => ({ left: c, right: c }));
  const all = same.length ? same : L.length === 1 && R.length === 1 ? [{ left: L[0], right: R[0] }] : [];
  return all.filter(d => !on.some(k => k.left === d.left || k.right === d.right));
}
/**
 * Hak lihat hasil join mengikuti satu kolom outlet, jadi setiap masukan harus jelas haknya lebih dulu,
 * dan dua masukan per outlet harus dipasangkan pada outlet yang sama.
 */
function joinAccess(p, n, shape) {
  const ins = n.inputs.map(i => shape[i] || EMPTY), out = [];
  if (ins.some(i => !i.columns.length)) return out;
  ins.forEach((x, i) => {
    if (x.siteColumn || x.orgData && !outletNames(x).length) return;
    const from = Array.from(new Set((orderTo(p, n.inputs[i]) || []).filter(s => s.kind === 'source').map(s => s.config.table))).join(', ');
    out.push({ code: 'gabung-belum-petakan', input: n.inputs[i], text: 'Masukan ' + (i ? 'kanan' : 'kiri') + ' (' + from + ') belum dipetakan. Tambahkan langkah Petakan outlet pada masukan itu sebelum Gabungkan kolom, lalu pilih kolom outletnya atau tandai data organisasi.' });
  });
  const [l, r] = ins.map(i => i.siteColumn);
  const paired = l && r && n.config.on.some(k => k.left === l && k.right === r), dates = ins.map(dateCols);
  if (paired && dates.every(d => d.length) && !n.config.on.some(k => dates[0].includes(k.left) && dates[1].includes(k.right))) out.push({ code: 'kunci-tanggal', level: 'peringatan', fixable: datePairs(ins, n.config.on).length > 0, text: 'Tanggal kedua masukan belum dipasangkan. Setiap baris bisa tergabung dengan semua tanggal di outlet yang sama, sehingga angkanya berlipat.' });
  if (l && r && !paired) out.push({ code: 'kunci-outlet', text: 'Kedua masukan berisi data per outlet. Tambahkan kunci ' + l + ' (kiri) dan ' + r + ' (kanan), supaya angka outlet lain tidak ikut tergabung.' });
  return out;
}
/** Isi pasangan kunci outlet, beserta tanggalnya, bila kedua masukan Gabungkan kolom sudah dipetakan. */
exports.pairOutletKeys = (state, pipeline, id) => {
  const p = clone(pipeline), n = nodeOf(p, id);
  if (!n || n.kind !== 'join' || n.inputs.length !== 2) return p;
  const shape = shapeOf(state, p), ins = n.inputs.map(i => shape[i] || EMPTY), [left, right] = ins.map(i => i.siteColumn), on = (n.config.on || []).filter(k => k.left || k.right);
  if (!left || !right) return p;
  // Tanpa tanggal, data harian terpasang ke semua hari di outlet yang sama dan angkanya berlipat.
  n.config.on = (on.some(k => k.left === left && k.right === right) ? [] : [{ left, right }]).concat(datePairs(ins, on), on);
  return p;
};

// ── Saran langkah ─────────────────────────────────────────────────────────────
/** Nama sumber yang dibaca pengguna. */
function sourceName(state, c) {
  const conn = ((state && state.sources) || []).concat(B.BI_SOURCES_SEED).find(s => s && s.id === c.connId);
  return conn && conn.unit === 'cabang' && c.table ? conn.name : (B.BI_TABLES[c.table] || {}).label || c.table;
}
exports.sourceName = sourceName;
const sourceNames = (state, p, id) => Array.from(new Set(sourcesOf(p, id).map(n => sourceName(state, n.config)).filter(Boolean))).join(', ');
const countCombine = p => p.nodes.filter(n => KIND[n.kind].min > 1).length;
/** Alasan langkah jenis ini tidak bisa ditambah lagi; kosong bila bisa. */
const limitReason = (p, kind) => p.nodes.length >= MAX_NODES ? 'Maksimal ' + MAX_NODES + ' langkah'
  : KIND[kind].min > 1 && countCombine(p) >= MAX_COMBINE ? 'Maksimal ' + MAX_COMBINE + ' langkah gabungan' : '';
/** Cabang yang bisa digabung dengan `afterId`: [{ kind, label, reason, withId }]. */
function mergesFor(state, p, shape, afterId) {
  const isUsed = usedNodes(p).some(n => n.id === afterId), end = !isUsed && ((targetNode(p) || {}).inputs || [])[0];
  const names = id => JSON.stringify((shape[id] || EMPTY).columns.map(c => c.name).sort());
  return (end ? [end] : looseEnds(p).map(n => n.id))
    .filter(id => sourcesOf(p, id).length && exports.addNode(p, 'join', afterId, id).nodeId)
    .map(id => {
      const kind = names(id) === names(afterId) ? 'union' : 'join';
      return { kind, label: KIND[kind].label + ' dengan ' + (sourceNames(state, p, id) || 'sumber lain'), reason: (isUsed ? 'Cabang itu' : 'Langkah ini') + ' belum terhubung ke Tujuan', withId: id };
    });
}
exports.stepOptions = (state, pipeline, afterId) => {
  const p = migrate(pipeline), after = nodeOf(p, afterId), t = targetNode(p);
  if (!after || after.kind === 'target') return { suggested: [], groups: [] };
  const shape = shapeOf(state, p), out = shape[afterId] || EMPTY, merges = mergesFor(state, p, shape, afterId), suggested = [];
  const suggest = (kind, reason) => suggested.push({ kind, label: KIND[kind].label, reason });
  // orderTo memuat node itu sendiri, jadi langkah site yang belum diisi tidak disarankan dua kali.
  if (!out.siteColumn && !out.orgData && !p.nodes.some(n => n.kind === 'site' && upstream(p, n.id).indexOf(after) >= 0)) suggest('site', 'Outlet belum dipetakan');
  suggested.push(...merges.slice(0, 3));
  if (p.target.connId !== 'esthink' && t && t.inputs.indexOf(afterId) >= 0 && !usedNodes(p).some(n => n.kind === 'check')) suggest('check', 'Belum ada pemeriksaan sebelum DB Analitik');
  const steps = KINDS.filter(k => k.kind !== 'source' && k.kind !== 'target');
  return {
    suggested: suggested.filter(x => !limitReason(p, x.kind)),
    groups: Array.from(new Set(steps.map(k => k.group)), group => ({ group, items: steps.filter(k => k.group === group).map(({ kind, label, icon, min }) => {
      const reason = limitReason(p, kind) || (min > 1 && !merges.length ? 'Butuh sumber kedua' : '');
      return Object.assign({ kind, label, icon, disabled: !!reason, reason }, min > 1 && merges.length ? { withId: merges[0].withId } : {});
    }) }))
  };
};
/** Jalankan `fix` dari validate (connect, step, dan keys). nodeId null bila tidak bisa. */
exports.applyFix = (state, pipeline, fix) => {
  const p = migrate(pipeline);
  let r = { pipeline: p, nodeId: null };
  if (fix.type === 'step') r = exports.addNode(p, fix.kind, fix.afterId, fix.withId);
  else if (fix.type === 'keys' && (nodeOf(p, fix.nodeId) || {}).kind === 'join') r.nodeId = fix.nodeId;
  else if (fix.type === 'connect' && nodeOf(p, fix.to)) {
    const set = exports.setInputs(p, fix.to, nodeOf(p, fix.to).inputs.filter(i => nodeOf(p, i)).concat([fix.from]));
    r = { pipeline: set.pipeline, nodeId: set.ok ? fix.to : null };
  }
  return r.nodeId ? { pipeline: exports.pairOutletKeys(state, r.pipeline, r.nodeId), nodeId: r.nodeId } : r;
};

const needsText = k => 'Langkah ' + k.label + ' butuh ' + k.min + (k.max > k.min ? ' sampai ' + k.max : '') + ' masukan.';
function validate(state, pipeline) {
  const p = migrate(pipeline), T = p.target || {}, out = [];
  const add = (nodeId, code, text, level, fix) => { out.push(Object.assign({ nodeId, level: level || 'galat', code, text }, fix ? { fix } : {})); };
  const targets = p.nodes.filter(n => n.kind === 'target'), t = targets[0];
  const isDb = T.connId !== 'esthink', steps = p.nodes.length;
  const cyclic = p.nodes.some(n => !orderTo(p, n.id));
  if (cyclic) add(null, 'siklus', 'Susunan langkah membentuk lingkaran.');
  if (targets.length !== 1 || !T.connId) add(null, 'tanpa-tujuan', 'Pipeline harus punya tepat satu tujuan.');
  if (steps > MAX_NODES) add(null, 'langkah-lebih', 'Maksimal ' + MAX_NODES + ' langkah. Sekarang ' + steps + '.');
  const combine = countCombine(p);
  if (combine > MAX_COMBINE) add(null, 'gabung-lebih', 'Maksimal ' + MAX_COMBINE + ' langkah gabungan. Sekarang ' + combine + '.');
  const used = cyclic ? [] : usedNodes(p), sources = used.filter(n => n.kind === 'source');
  const shape = cyclic ? {} : shapeOf(state, p), hasSource = p.nodes.some(n => n.kind === 'source');
  const gaps = used.filter(n => lacksInput(p, n)), gap = gaps[0], addSourceFix = { type: 'source', label: 'Tambah sumber' };
  const stepFix = (kind, afterId, label) => afterId && !limitReason(p, kind) ? { type: 'step', kind, afterId, label: label || 'Tambah langkah ' + KIND[kind].label } : null;
  if (cyclic) { /* sudah dilaporkan sebagai siklus */ }
  else if (!hasSource) add(null, 'tanpa-sumber', 'Pipeline belum punya sumber.', 'galat', addSourceFix);
  else if (gap) {
    const from = looseEnds(p).find(n => sourcesOf(p, n.id).length && upstream(p, n.id).indexOf(gap) < 0), k = KIND[gap.kind];
    const name = from && (sourceNames(state, p, from.id) || KIND[from.kind].label);
    if (from) add(gap.id, 'masukan-kurang', name + ' belum tersambung ke ' + k.label + '.', 'galat', { type: 'connect', from: from.id, to: gap.id, label: 'Sambungkan ' + name + ' ke ' + k.label });
    else add(gap.id, 'masukan-kurang', needsText(k), 'galat', addSourceFix);
  } else {
    const merges = t ? mergesFor(state, p, shape, t.inputs[0]) : [];
    looseEnds(p).forEach(n => {
      const m = merges.find(x => x.withId === n.id);
      add(n.id, 'lepas', (sourceNames(state, p, n.id) || 'Langkah ' + KIND[n.kind].label) + ' belum terhubung ke Tujuan.', 'peringatan',
        m && !limitReason(p, m.kind) ? { type: 'step', kind: m.kind, afterId: t.inputs[0], withId: n.id, label: m.label } : null);
    });
  }
  const restSource = sources.some(n => {
    const src = ((state && state.sources) || []).concat(B.BI_SOURCES_SEED).find(s => s && s.id === n.config.connId);
    return src && src.connector === 'api';
  });
  if (restSource && !isDb) add(t && t.id, 'rest-esthink', 'Sumber REST API hanya bisa disinkronkan ke DB Analitik eksternal (ODS/Mart), bukan DB ESTHINK.');

  // Langkah Petakan outlet yang masih galat sudah dilaporkan pada langkahnya.
  const siteBad = id => upstream(p, id).some(n => n.kind === 'site' && out.some(i => i.nodeId === n.id && i.level === 'galat'));
  used.forEach(n => {
    // Akibat celah tidak dilaporkan lagi: kolom yang masuk memang belum lengkap.
    const waiting = upstream(p, n.id).some(x => gaps.indexOf(x) >= 0);
    if (gaps.indexOf(n) >= 0 || !hasSource) return;
    if (!inputCountOk(n) || n.inputs.some(i => !nodeOf(p, i))) { add(n.id, 'masukan-kurang', needsText(KIND[n.kind])); return; }
    const access = n.kind === 'join' && !waiting ? joinAccess(p, n, shape).filter(i => !i.input || !siteBad(i.input)) : [];
    // Kunci yang masih kosong terisi oleh perbaikan kunci-outlet, jadi cukup satu isu.
    const keysPending = access.some(i => i.code === 'kunci-outlet') && n.config.on.every(k => !k.left === !k.right);
    configIssues(n, n.inputs.map(i => shape[i])).filter(i => i.code === 'config-kurang' ? !keysPending : !waiting).forEach(i => add(n.id, i.code, i.text, n.legacy ? 'peringatan' : 'galat'));
    access.forEach(i => add(n.id, i.code, i.text, i.level, i.input
      ? stepFix('site', i.input, KIND.site.label + ' ' + (sourceNames(state, p, i.input) || KIND[nodeOf(p, i.input).kind].label))
      : i.code === 'kunci-outlet' ? { type: 'keys', nodeId: n.id, label: 'Pasangkan kunci outlet' }
      : i.fixable ? { type: 'keys', nodeId: n.id, label: 'Pasangkan tanggal' } : null));
    if (n.kind !== 'source' || !n.config.connId || !n.config.table) return;
    const c = n.config;
    if (!describeSource(state, c.connId, c.table, [p.id])) add(n.id, 'kolom-hilang', 'Tabel ' + c.table + ' tidak ditemukan. Pilih tabel lain atau jalankan pipeline yang mengisinya.');
    if (!savesRaw(c)) return;
    const w = W.canWrite(rawConn(p), 'raw'), raw = rawTableName(c);
    if (!w.ok) add(n.id, 'izin-tulis', w.reason);
    const taken = W.ownedByOther(warehouseTable(rawConn(p), 'raw.' + raw), p.id, account());
    if (taken) add(n.id, 'tabel-milik-lain', taken + ' Matikan "Simpan salinan asli ke Raw" atau pakai pipeline itu.');
  });

  const chains = sources.map(n => chainOf(state, n.config.connId, n.config.table, p.id, []));
  if (chains.some(c => c.loop) || isDb && sources.some(n => n.config.connId === T.connId && n.config.table === T.layer + '.' + T.table)) add(null, 'siklus', 'Pipeline ini membaca tabel yang berasal dari hasilnya sendiri.');
  else if (1 + Math.max(0, ...chains.map(c => c.depth)) > MAX_CHAIN) add(null, 'rantai-lebih', 'Rantai maksimal ' + MAX_CHAIN + ' pipeline berurutan.');

  if (t && T.connId) {
    const end = shape[t.id] || EMPTY, keys = T.keys || [];
    if (isDb) {
      const conn = W.targets().find(x => x.id === T.connId);
      if (W.isSourceDb(state, conn || { id: T.connId })) add(t.id, 'tujuan-sumber', W.SOURCE_AS_TARGET);
      else {
        const w = T.layer === 'ods' || T.layer === 'mart' ? W.canWrite(T.connId, T.layer) : null;
        if (!w) add(t.id, 'config-kurang', 'Pilih lapisan tujuan ODS atau Mart.');
        else if (!w.ok) add(t.id, 'izin-tulis', w.reason);
      }
      if (!/^[a-z][a-z0-9_]*$/.test(T.table || '')) add(t.id, 'config-kurang', 'Nama tabel hanya huruf kecil, angka, dan garis bawah.');
      const full = T.layer + '.' + T.table;
      const mine = pipelinesOf(state).find(x => x.id !== p.id && x.published && x.published.target.connId === T.connId && x.published.target.layer + '.' + x.published.target.table === full);
      const taken = W.ownedByOther(warehouseTable(T.connId, full), p.id, account()) || (mine ? 'Tabel ' + full + ' sudah ditulis oleh pipeline "' + mine.name + '".' : '');
      if (taken) add(t.id, 'tabel-milik-lain', taken);
    }
    if (['ganti', 'tambah', 'upsert'].indexOf(T.mode) < 0 || !isDb && T.mode !== 'ganti') add(t.id, 'config-kurang', 'Pilih cara tulis yang sesuai tujuan.');
    if (T.mode !== 'ganti' && !keys.length) add(t.id, 'kunci-kosong', 'Pilih kolom kunci untuk cara tulis ini.');
    if (!gap && end.columns.length) lost(k => end.columns.some(c => c.name === k), keys).forEach(i => add(t.id, i.code, i.text));
    const mapPending = siteBad(t.id) || out.some(i => i.code === 'gabung-belum-petakan');
    const unmapped = end.columns.length && !end.siteColumn && !end.orgData, last = nodeOf(p, t.inputs[0]);
    // Outlet dipetakan sebelum Periksa, supaya yang diperiksa adalah data akhir.
    if (!gap && !mapPending && unmapped) add(t.id, 'belum-petakan', 'Petakan kolom outlet, atau tandai sebagai data organisasi di langkah Petakan outlet.', 'galat', stepFix('site', last.kind === 'check' ? last.inputs[0] : last.id));
    if (isDb && used.length && !used.some(n => n.kind === 'check')) add(null, 'tanpa-periksa', 'Tambahkan langkah Periksa sebelum menulis ke DB Analitik.', 'peringatan', unmapped ? null : stepFix('check', t.inputs[0]));
  }
  if (!p.published) {
    const L = W.limits(), own = pipelinesOf(state), count = W.pipelinesOfOthers() + own.length + (own.some(x => x.id === p.id) ? 0 : 1);
    const makesModel = !isDb || T.layer === 'mart', known = ((state && state.datasets) || []).some(d => d && d.id === datasetIdOf(p));
    if (count > L.pipelines) add(null, 'kuota', 'Batas ' + num(L.pipelines) + ' pipeline organisasi sudah tercapai.');
    if (makesModel && !known && W.usage(state).datasets >= L.datasets) add(null, 'kuota', 'Batas ' + num(L.datasets) + ' dataset sudah tercapai.');
  }
  return out;
}
exports.validate = validate;

exports.publish = (state, id) => {
  const no = (reason, issues) => ({ ok: false, reason, issues: issues || [], state });
  if (!B.can('prep.edit')) return no(NO_ACCESS);
  const found = pipelinesOf(state).find(x => x.id === id);
  if (!found) return no('Pipeline tidak ditemukan.');
  const issues = validate(state, found), bad = issues.find(i => i.level === 'galat');
  if (bad) return no(bad.text, issues);
  const p = clone(found), stamp = { version: (p.version || 0) + 1, at: fmtAt(new Date()), by: account() };
  Object.assign(p, { version: stamp.version, status: 'Terbit', updatedAt: stamp.at, versions: (p.versions || []).concat([stamp]) });
  p.published = Object.assign({}, stamp, clone(content(p)));
  return { ok: true, reason: '', issues, state: withPipeline(state, p) };
};

// ── Kesehatan dan dampak ──────────────────────────────────────────────────────
exports.healthText = h => {
  if (!h) return '';
  const part = h.ok + ' dari ' + h.total + ' ' + h.unit, missing = h.missing || [];
  if (h.kind === 'gagal') return 'Terdampak run gagal ' + h.at + '. Angka memakai data per ' + h.dataAt + '.' + (missing.length ? ' ' + part + ' terbaca.' : '');
  if (h.kind === 'sebagian') return part + ' terbarui. ' + missing.join(', ') + ' tidak terbaca pada ' + h.at + '.';
  return 'Data per ' + h.dataAt + ' · ' + part + (h.rejected ? ' · ' + num(h.rejected) + ' baris ditolak' : '');
};
const pipesIn = ds => ((ds.lineage && ds.lineage.nodes) || []).filter(n => n.type === 'pipeline').map(n => n.id.slice(2));
function refreshHealth(datasets, runs) {
  return datasets.map(ds => {
    if (!ds || !ds.runHealth) return ds;
    const bad = pipesIn(ds).map(id => runs.filter(r => r.pipeId === id).pop()).filter(r => r && r.status === 'Gagal').pop();
    const health = !bad ? ds.runHealth : Object.assign({}, ds.runHealth, { kind: 'gagal', at: bad.at, error: bad.error || '' },
      bad.coverage && bad.coverage.missing.length ? { ok: bad.coverage.ok, total: bad.coverage.total, unit: bad.coverage.unit, missing: bad.coverage.missing } : {});
    return Object.assign({}, ds, { health });
  });
}
exports.impactOf = (state, run) => {
  const st = state || {}, hit = (st.datasets || []).filter(d => d && (d.id === run.datasetId || d.pipelineId === run.pipeId || pipesIn(d).indexOf(run.pipeId) >= 0));
  const tables = new Set([].concat(...hit.map(d => d.tables || []))), ids = new Set(hit.map(d => d.id));
  const uses = d => d && (ids.has(d.dataset) || (d.visuals || []).some(v => (v.values || []).some(m => B.tablesOfMeasure(m, st.measures || [], st.calcs || []).some(t => tables.has(t)))));
  return { datasets: hit.map(d => ({ id: d.id, name: d.name })), dashboards: (st.dashboards || []).filter(d => uses(d) || uses(d && d.draft)).map(d => ({ id: d.id, name: d.name })) };
};

// ── Jalankan ──────────────────────────────────────────────────────────────────
function mergeRows(old, rows, mode, keys) {
  if (mode === 'ganti') return rows;
  const all = new Map(old.map(r => [keyOf(r, keys), r]));
  rows.forEach(r => { const k = keyOf(r, keys); if (mode === 'upsert' || !all.has(k)) all.set(k, r); });
  return Array.from(all.values());
}
function datasetRecord(p, res, at, old, sourceId) {
  const T = p.target, id = datasetIdOf(p), tableId = 'mdl_' + id, mart = T.connId !== 'esthink';
  const has = (n, type) => res.columns.some(c => c.name === n && (!type || c.type === type));
  // Pipeline lama menebak tipe dari isi, supaya id ukuran di dashboard lama tidak berubah.
  const legacy = p.legacy && !mart ? modelTableFromObjects(res.rows[0] ? Object.keys(res.rows[0]) : res.columns.map(c => c.name), res.rows) : null;
  if (legacy) legacy.cols.forEach(c => { const agg = colOf(res.columns, c.name).agg; if (agg) c.agg = agg; });
  const model = legacy || { cols: clone(res.columns), rows: res.rows, siteColumn: res.siteColumn, range: B.dataRange(res.rows, res.columns) || { ...B.DEFAULT_RANGE } };
  const dims = (has('date', 'date') ? ['tanggal', 'bulan', 'hari'] : []).concat(has('outlet_id') && res.siteColumn === 'outlet_id' ? ['outlet', 'region', 'format'] : []);
  const cov = res.coverage;
  const runHealth = { kind: cov.missing.length ? 'sebagian' : 'ok', at, dataAt: at, ok: cov.ok, total: cov.total, unit: cov.unit, missing: cov.missing, rejected: cov.rejected, error: '' };
  const end = 't:' + tableId;
  const rec = {
    id, name: mart ? p.name : T.table || p.name, desc: '', domain: 'Retail & F&B',
    siteDim: 'outlet', siteColumn: model.siteColumn, siteMapped: !!model.siteColumn, rls: !!model.siteColumn,
    inputRange: res.inputRange,
    range: res.span ? B.initialPeriod(res.span) : model.range, version: old ? (old.version || 1) + 1 : 1, status: 'Terbit', updated: '25 Nov 2026', owner: 'Pipeline',
    tables: [tableId], sourceId, origin: 'pipeline', pipelineId: p.id, certified: false,
    rows: model.rows.length, modelRows: model.rows, modelColumns: model.cols,
    location: { connId: T.connId, connName: mart ? connName(T.connId) : 'Dataset ESTHINK', schema: T.layer, table: T.table },
    pipelineVersion: p.version, refreshedAt: at, grain: T.grain || '', sharedDims: dims.length ? dims : undefined,
    lineage: lineageMerge([res.lineage, { nodes: [{ id: end, type: 'table', label: mart ? T.layer + '.' + T.table : T.table || p.name, note: T.grain || '' }], edges: [['p:' + p.id, end]] }]),
    runHealth, health: runHealth
  };
  // Pipeline lama tidak mengatur ini, jadi pilihan "data organisasi" di Model Data dipertahankan selama hasilnya tanpa kolom outlet.
  if (!legacy || res.orgData || model.siteColumn) rec.orgData = !!res.orgData;
  return rec;
}
const connName = id => (W.targets().find(t => t.id === id) || { name: id === 'esthink' ? 'Dataset ESTHINK' : id }).name;

/** Satu pipeline, tanpa penerusnya. { ok, reason, run?, wrote? } */
function runOne(studio, id, trigger) {
  const state = studio.get(), no = reason => ({ ok: false, reason });
  if (!B.can('prep.edit')) return no(NO_ACCESS);
  const saved = pipelinesOf(state).find(x => x.id === id);
  if (!saved) return no('Pipeline tidak ditemukan.');
  if (!saved.published) return no('Pipeline belum diterbitkan.');
  if (W.usage(state).runsToday >= W.limits().runsPerDay) return no('Batas ' + num(W.limits().runsPerDay) + ' run per hari sudah tercapai.');
  const pub = saved.published, p = Object.assign({}, saved, clone(content(pub)), { version: pub.version });
  const bad = validate(state, p).filter(i => i.level === 'galat' && !(i.code === 'belum-petakan' && pub.migrated));
  const denied = bad.find(i => i.code === 'izin-tulis'), other = bad.find(i => i.code !== 'izin-tulis');
  if (other) return no(other.text);

  const now = new Date(), at = fmtAt(now), T = p.target, isDb = T.connId !== 'esthink';
  const { tables, reads, result } = evaluate(state, p);
  const base = { pipelineId: p.id, pipelineName: p.name, version: p.version, ownerEmail: account(), updatedAt: at };
  let error = denied ? denied.text : result.error;
  const writes = denied ? [] : reads.filter(({ node, read }) => read.ok && savesRaw(node.config)).map(({ node, read }) => {
    const connId = rawConn(p), src = { id: 's:' + node.config.connId, type: 'source', label: read.name, note: '' }, table = rawTableName(node.config);
    const id = 't:' + W.tableKey(connId, 'raw', table);
    return Object.assign({ connId, connName: connName(connId), schema: 'raw', table, columns: read.columns, rows: tables[node.id].rows, siteColumn: null, keys: [], grain: 'salinan asli',
      expiresAt: W.isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(node.config.rawDays))),
      coverage: { ok: 1, total: 1, unit: read.unit, missing: [], rejected: 0 },
      lineage: { nodes: [src, { id, type: 'table', label: 'raw.' + table, note: read.dropped.length ? 'Kolom data pribadi dihapus: ' + read.dropped.join(', ') : '' }], edges: [[src.id, id]] } }, base);
  });

  let rows = result.rows, columns = result.columns;
  if (!error && isDb) {
    const old = W.readTable(T.connId, T.layer, T.table);
    if (old.ok && T.mode !== 'ganti') {
      // Baris lama ikut tersimpan, jadi sifat nilai berulangnya juga.
      columns = columns.map(c => aggOf(c) === 'sum' && old.table.columns.some(x => x.name === c.name && x.agg === 'ulang') ? withAgg(c, 'ulang') : c)
        .concat(old.table.columns.filter(c => !columns.some(x => x.name === c.name)));
      rows = mergeRows(old.table.rows, rows, T.mode, T.keys);
    } else rows = mergeRows([], rows, T.mode, T.keys);
  }
  const max = W.limits().rowsPerDataset;
  if (!error && rows.length > max) error = 'Hasil ' + num(rows.length) + ' baris melebihi batas ' + num(max) + ' baris per dataset.';
  if (!error && isDb) {
    const end = 't:' + W.tableKey(T.connId, T.layer, T.table);
    writes.push(Object.assign({ connId: T.connId, connName: connName(T.connId), schema: T.layer, table: T.table, columns, rows, siteColumn: result.siteColumn, keys: T.keys, grain: T.grain, coverage: result.coverage,
      lineage: lineageMerge([result.lineage, { nodes: [{ id: end, type: 'table', label: T.layer + '.' + T.table, note: T.grain || '' }], edges: [['p:' + p.id, end]] }]) }, base));
  }
  const dsId = datasetIdOf(p), makesModel = !error && (!isDb || T.layer === 'mart');
  const run = {
    id: B.uid('run'), pipe: p.name, pipeId: p.id, version: p.version, trigger, at, dur: '1 dtk',
    input: result.sources.reduce((a, s) => a + s.rows, 0), output: error ? 0 : result.rows.length, rej: Object.values(result.nodes).reduce((a, n) => a + n.rejected, 0),
    status: error ? 'Gagal' : result.status, datasetId: makesModel ? dsId : null, error: error || null,
    steps: orderTo(p, targetNode(p).id).map(n => { const s = result.nodes[n.id]; return { nodeId: n.id, kind: n.kind, label: KIND[n.kind].label, in: s.in, out: s.out, removed: s.removed, rejected: s.rejected, reasons: s.reasons, error: s.error }; }),
    sources: result.sources, checks: result.checks, rejects: result.rejects, coverage: result.coverage,
    target: { connName: connName(T.connId), layer: T.layer, table: T.table }
  };

  const written = W.writeTables(writes, { addRun: true });
  if (!written.ok) return no(written.reason);
  const saveRun = s => {
    const runs = (s.pipelineRuns || []).concat([run]);
    let datasets = (s.datasets || []).slice(), sources = s.sources;
    if (makesModel) {
      const i = datasets.findIndex(d => d && d.id === dsId), first = reads[0].node.config;
      const rec = datasetRecord(p, Object.assign({}, result, { rows, columns }), at, i < 0 ? null : datasets[i], isDb ? T.connId : first.connId);
      if (i < 0) datasets.push(rec); else datasets[i] = Object.assign({}, datasets[i], rec);
      sources = (sources || []).map(x => x && x.id === rec.sourceId && (x.tables || []).indexOf(rec.tables[0]) < 0 ? Object.assign({}, x, { tables: (x.tables || []).concat(rec.tables) }) : x);
    }
    return Object.assign({}, s, { datasets: refreshHealth(datasets, runs), sources, pipelineRuns: runs });
  };
  let stored = false;
  try { stored = studio.update(saveRun) !== false; } catch (e) { /* diperlakukan sama dengan gagal simpan */ }
  if (!stored) { written.undo(); return no('Penyimpanan penuh atau tidak tersedia. Run dibatalkan dan data lama dipertahankan.'); }
  return { ok: !error, reason: error || '', run, wrote: !error && isDb ? { connId: T.connId, table: T.layer + '.' + T.table } : null };
}

/** (tulis) Jalankan versi terbit, lalu pipeline terbit yang menunggu tabelnya. */
exports.runPublished = (studio, id, opts) => {
  const runs = [], skipped = [], done = [];
  const go = (pid, trigger, level) => {
    done.push(pid);
    const r = runOne(studio, pid, trigger);
    if (r.run) runs.push(r.run);
    if (r.wrote && level < MAX_CHAIN) {
      pipelinesOf(studio.get()).filter(x => x.published && x.published.schedule === ON_DATA && done.indexOf(x.id) < 0
        && x.published.nodes.some(n => n.kind === 'source' && n.config.connId === r.wrote.connId && n.config.table === r.wrote.table))
        .forEach(x => { const c = go(x.id, 'Data baru', level + 1); if (!c.run) skipped.push({ pipeId: x.id, name: x.name, reason: c.reason }); });
    }
    return r;
  };
  const first = go(id, (opts && opts.trigger) || 'Manual', 1);
  return { ok: first.ok, reason: first.reason, runs, skipped };
};
});
