// Tes kecil Explore: pengelompokan minggu (metrik rasio + pergantian tahun),
// Top N (rankRows), dan pulihnya parameter alamat Explore.
// Jalankan: node tests/explore-interval.cjs  (tanpa server atau dependensi).
const assert = require('node:assert/strict');
const modules = {};
global.esp = {
  define(name, init) {
    const mod = { exports: {} };
    init(path => modules[path.replace('./', 'lib/')], mod, mod.exports);
    modules[name] = mod.exports;
  }
};
global.window = { App: { state: { auth: { email: 'qa@example.test', esthinkRole: 'analyst', tenant: 'test' } } } };
require('../src/lib/biDomainData.js');
require('../src/lib/intelFilter.js');
require('../src/lib/biStudio.js');
const B = modules['lib/biStudio.js'];
const IF = modules['lib/intelFilter.js'];
const st = B.seedStudio();
const ds = st.datasets.find(d => d.id === 'ds-kinerja') || st.datasets[0];
const defs = { measureDefs: st.measures, calcDefs: st.calcs };
const run = (dims, measures, from, to, filters) =>
  B.runQuery({ dims, measures, filters: filters || {}, from, to, ...defs });

// ── 1. Minggu: pengelompokan, label, dan periode parsial ────────────────────
assert.ok(B.BI_DIMS.some(d => d.id === 'minggu'), 'dimensi minggu terdaftar');
assert.equal(B.INTERVAL_BY_TIME_DIM.minggu, '1w');
assert.equal(B.TIME_DIM_BY_INTERVAL['1w'], 'minggu');

const NOV_FROM = '2026-11-01', NOV_TO = '2026-11-25';
const weeks = run(['minggu'], ['pendapatan', 'transaksi', 'atv'], NOV_FROM, NOV_TO);
assert.deepEqual(
  weeks.rows.map(r => r.minggu),
  ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'],
  'rentang 1–25 Nov menghasilkan 4 minggu Minggu–Sabtu'
);
// Metrik rasio dihitung ulang dari pembilang/penyebut minggu itu, bukan rata-rata harian.
for (const r of weeks.rows) {
  assert.ok(r.transaksi > 0);
  assert.ok(Math.abs(r.atv - r.pendapatan / r.transaksi) < 1e-6, 'atv mingguan = pendapatan/transaksi minggu itu');
}
const partial = B.partialBucketKeys('minggu', weeks.rows.map(r => r.minggu), NOV_FROM, NOV_TO);
assert.deepEqual([...partial], ['2026-11-22'], 'hanya minggu terakhir yang terpotong rentang/hari ini');
assert.equal(B.isPartialBucket('minggu', '2026-11-15', NOV_FROM, NOV_TO), false);
assert.equal(B.isPartialBucket('bulan', '2026-11', NOV_FROM, NOV_TO), true, 'November belum penuh sampai tanggal 25');

// ── 2. Pergantian tahun: satu minggu melintasi 2026 → 2027 ──────────────────
const sunday = IF.weekStartISO('2027-01-01'); // Jumat 1 Jan 2027 → Minggu 27 Des 2026
assert.equal(sunday, '2026-12-27');
const span = B.bucketSpan('minggu', sunday);
assert.equal(span.from, '2026-12-27');
assert.equal(span.to, '2027-01-02');
// Baris sintetis dengan rasio harian yang sangat berbeda: rata-rata harian (55)
// harus kalah dari rasio gabungan (200/11 ≈ 18,18).
const tx = B.BI_TABLES.transactions;
tx.rows.push({ date: sunday, outlet_id: 'O-T', kategori: 'T', trx: 1, revenue: 100, qty: 1 });
tx.rows.push({ date: IF.addDays(sunday, 3), outlet_id: 'O-T', kategori: 'T', trx: 10, revenue: 100, qty: 1 });
const cross = run(['minggu'], ['pendapatan', 'transaksi', 'atv'], sunday, IF.addDays(sunday, 6));
const g = cross.rows.find(r => r.minggu === sunday);
assert.ok(g, 'kelompok minggu lintas tahun muncul');
assert.equal(g.pendapatan, 200);
assert.equal(g.transaksi, 11);
assert.ok(Math.abs(g.atv - 200 / 11) < 1e-9, 'rasio mingguan dari total pembilang/penyebut');
assert.ok(Math.abs(g.atv - 55) > 1, 'bukan rata-rata rasio harian');

// ── 3. Top N + urutan (rankRows), dipakai visual, tabel, dan CSV ─────────────
const data = [{ v: 10 }, { v: 30 }, { v: 20 }, { v: null }, { v: 5 }];
assert.deepEqual(B.rankRows(data, { sort: 'desc', topN: 3, measure: 'v' }).map(r => r.v), [30, 20, 10]);
assert.deepEqual(B.rankRows(data, { sort: 'asc', topN: 2, measure: 'v' }).map(r => r.v), [5, 10]);
assert.deepEqual(B.rankRows(data, { topN: 2 }).map(r => r.v), [10, 30], 'tanpa urutan, Top N memotong urutan asli');
assert.equal(data.length, 5, 'rankRows tidak mengubah array sumber');

// ── 4. Pulihnya parameter alamat (exploreParams ↔ readExploreParams) ────────
const view = {
  dataset: ds.id, row: 'outlet', col: null, measures: ['pendapatan', 'transaksi'],
  range: { from: '2026-11-01', to: '2026-11-25' }, filters: {},
  interval: '1w', compare: 'prev', sort: 'desc', topN: 5
};
const params = B.exploreParams(view);
assert.equal(params.interval, '1w');
assert.equal(params.banding, 'prev');
assert.equal(params.urut, 'desc');
assert.equal(params.top, '5');
const back = B.readExploreParams(params, st);
assert.equal(back.dataset, ds.id);
assert.equal(back.row, 'outlet');
assert.deepEqual(back.measures, ['pendapatan', 'transaksi']);
assert.equal(back.interval, '1w');
assert.equal(back.compare, 'prev');
assert.equal(back.sort, 'desc');
assert.equal(back.topN, 5);
assert.equal(back.range.from, '2026-11-01');

// Nilai baru yang tidak valid jatuh ke bawaan.
const bad = B.readExploreParams({
  model: ds.id, baris: 'outlet', interval: '99x', banding: 'aneh', urut: 'samping', top: '99'
}, st);
assert.equal(bad.interval, null);
assert.equal(bad.compare, null);
assert.equal(bad.sort, 'none');
assert.equal(bad.topN, 0);

// Tautan lama tanpa parameter baru tetap terbaca (interval/compare null → bawaan halaman).
const oldLink = B.readExploreParams({
  model: ds.id, baris: 'bulan', ukuran: 'pendapatan', dari: '2026-11-01', sampai: '2026-11-25'
}, st);
assert.equal(oldLink.row, 'bulan');
assert.deepEqual(oldLink.measures, ['pendapatan']);
assert.equal(oldLink.interval, null);
assert.equal(oldLink.compare, null);
assert.equal(oldLink.sort, 'none');
assert.equal(oldLink.topN, 0);

console.log('explore-interval: semua assertion lolos.');
