// Jalankan dengan node tests/model-data.cjs, tanpa server atau dependensi.
const assert = require('node:assert/strict');
const modules = {};
global.esp = { define(name, init) {
  const mod = { exports: {} };
  init(path => modules[path.replace('./', 'lib/')], mod, mod.exports);
  modules[name] = mod.exports;
} };
const store = new Map();
global.localStorage = {
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(k, String(v)); },
  removeItem(k) { store.delete(k); },
  key(i) { return Array.from(store.keys())[i] || null; },
  get length() { return store.size; }
};
global.Event = function (type) { this.type = type; };
global.window = {
  App: { state: { auth: { email: 'qa@example.test', esthinkRole: 'analyst', tenant: 'test' } } },
  dispatchEvent() {}, addEventListener() {}, removeEventListener() {},
  location: { hash: '' }, history: { replaceState() {} }
};
require('../src/lib/intelFilter.js');
require('../src/lib/biDomainData.js');
require('../src/lib/biStudio.js');
require('../src/lib/biWarehouse.js');
require('../src/lib/biBranchData.js');
require('../src/lib/format.js');
require('../src/lib/biPipeline.js');
const B = modules['lib/biStudio.js'];
const W = modules['lib/biWarehouse.js'];
const P = modules['lib/biPipeline.js'];
const base = () => B.mergeSeed(B.seedStudio());
const aggOf = (s, id) => s.measures.find(m => m.id === id).agg;

// Draf model: baru berlaku saat terbit, hilang bila dikembalikan atau dibatalkan.
let s = B.editModel(base(), 'ds-kinerja', 'agg', 'pendapatan', 'avg');
const ds = () => s.datasets.find(d => d.id === 'ds-kinerja'), v = ds().version;
assert.deepEqual([aggOf(s, 'pendapatan'), B.modelDraftCount(ds())], ['sum', 1]);
assert.equal(aggOf(B.applyModelDraft(s, 'ds-kinerja'), 'pendapatan'), 'avg');
assert.equal(B.modelDraftCount(B.editModel(s, 'ds-kinerja', 'agg', 'pendapatan', 'sum').datasets.find(d => d.id === 'ds-kinerja')), 0);
const dropped = B.discardModelDraft(s, 'ds-kinerja');
assert.deepEqual([aggOf(dropped, 'pendapatan'), dropped.datasets.find(d => d.id === 'ds-kinerja').modelDraft], ['sum', undefined]);
s = B.publishModel(s, 'ds-kinerja');
assert.deepEqual([aggOf(s, 'pendapatan'), B.modelDraftCount(ds()), ds().version, aggOf(s, 'transaksi')], ['avg', 0, v + 1, 'sum']);

// Label dan deskripsi kolom Model dari Question ikut ke metriknya.
s = base(); s.datasets.push({ id: 'q1', version: 1, tables: [], columns: [{ id: 'mx', label: 'Lama', desc: '' }] }); s.measures.push({ id: 'mx', label: 'Lama', agg: 'sum' });
s = B.publishModel(B.editModel(B.editModel(s, 'q1', 'label', 'mx', 'Baru'), 'q1', 'desc', 'mx', 'Ket'), 'q1');
assert.deepEqual([s.datasets.find(d => d.id === 'q1').columns[0], s.measures.find(m => m.id === 'mx').label], [{ id: 'mx', label: 'Baru', desc: 'Ket' }, 'Baru']);

// Angka yang terbaca teks; kode, nol di depan, dan isi campuran bukan angka.
const T = name => ({ name, type: 'text' });
assert.deepEqual(P.numericTextColumns([T('nilai'), T('kode_pos'), T('telp'), T('campur'), T('kosong'), { name: 'n', type: 'number' }],
  [{ nilai: '292000', kode_pos: '12345', telp: '0812', campur: '1', kosong: '', n: 1 }, { nilai: '1.500,5', kode_pos: '2', telp: '0813', campur: 'x', kosong: null, n: 2 }]), ['nilai']);
assert.deepEqual(P.numericTextColumns([T('nilai')], Array.from({ length: 20 }, (_, i) => ({ nilai: i ? '100' : 'salah' }))), ['nilai']);

// Perbaikan tipe disisipkan sebelum Periksa dan tidak menggandakan langkah.
let p = P.fromTemplate('cabang-ods');
assert.equal(P.castToNumber(base(), p, ['nilai']).nodeId, null);
p.nodes.find(n => n.kind === 'cast').config.cols = [{ col: 'tanggal', type: 'date' }];
const r = P.castToNumber(base(), p, ['nilai', 'jumlah', 'kategori_salah']), n = id => r.pipeline.nodes.find(x => x.id === id);
assert.deepEqual([n('check-1').inputs, n(r.nodeId).inputs, n(r.nodeId).config.cols.map(c => c.col).sort()], [[r.nodeId], ['site-1'], ['jumlah', 'nilai']]);
assert.equal(P.runPipelineGraph(base(), r.pipeline).rows.length, 350);
const again = P.castToNumber(base(), r.pipeline, ['no_transaksi']);
assert.deepEqual([again.nodeId, again.pipeline.nodes.length], [r.nodeId, r.pipeline.nodes.length]);
console.log('OK: draf dan terbit model, angka terbaca teks, perbaikan tipe');
