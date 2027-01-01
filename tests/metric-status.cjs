// Aturan status metrik. Jalankan dengan node tests/metric-status.cjs, tanpa server atau dependensi.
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
const P = modules['lib/biPipeline.js'];
const auth = (email, esthinkRole) => ({ email, esthinkRole, tenant: 'KRI' });
const as = a => { global.window.App.state.auth = a; };
const analyst = auth('analyst@kri.test', 'analyst'), admin = auth('store@kri.test', 'org_admin');
const load = () => B.mergeSeed(B.loadStudio() || B.seedStudio());
const get = id => load().calcs.find(c => c.id === id);
const move = (id, to, entry) => { const next = B.setMetricStatus(load(), id, to, { note: '', ...entry }); if (next.ok !== false) { delete next.ok; B.saveStudio(next); } return next; };

as(analyst);
B.saveStudio({ ...load(), calcs: load().calcs.concat(
  { id: 'm-uji', label: 'Uji', a: 'pendapatan', op: '/', b: 'pengunjung', scale: 1, fmt: 'idr', status: 'Draft', version: 1, createdBy: analyst.email },
  { id: 'calc-lama', label: 'Lama', a: 'pendapatan', op: '-', b: 'pengunjung', scale: 1, fmt: 'idr' }) });
assert.equal(get('calc-lama').status, 'Draft', 'metrik tanpa status belum pernah diperiksa');
assert.equal(get('calc-lama').createdBy, analyst.email);
assert.equal(get('konversi').status || 'Certified', 'Certified', 'metrik bawaan tetap Certified');
assert.equal(move('m-uji', 'Reviewed').ok, false, 'pembuat tidak meninjau metriknya sendiri');
as(admin); assert.equal(get('m-uji'), undefined, 'Draft hanya terlihat oleh pembuatnya');
as(analyst); move('m-uji', 'Draft', { submitted: true }); assert.equal(get('m-uji').submitted, true);
as(admin); assert.equal(get('m-uji').submitted, true, 'yang diajukan terlihat oleh peninjau');
move('m-uji', 'Draft'); as(analyst); assert.equal(get('m-uji').submitted, false, 'dikembalikan ke pembuat');
move('m-uji', 'Draft', { submitted: true }); move('m-uji', 'Draft');
as(admin); assert.equal(get('m-uji'), undefined, 'pengajuan yang ditarik hilang dari peninjau');
as(analyst); move('m-uji', 'Draft', { submitted: true });
as(admin); assert.notEqual(move('m-uji', 'Reviewed').ok, false); assert.notEqual(move('m-uji', 'Certified').ok, false);
as(analyst); assert.deepEqual([get('m-uji').status, get('m-uji').submitted], ['Certified', false]);

const t = P.buildModelTableFromRows(['tanggal', 'jumlah'], [['25/11/2026', '3'], ['1-11-2026', '4']]);
assert.deepEqual(t.rows.map(r => r.tanggal), ['2026-11-25', '2026-11-01']);
assert.deepEqual(t.range, { from: '2026-11-01', to: '2026-11-25' });
console.log('metric-status lulus');
