// Jalankan dengan node tests/prep-steps.cjs, tanpa server atau dependensi.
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
['intelFilter', 'biDomainData', 'biStudio', 'biWarehouse', 'biBranchData', 'format', 'biPipeline'].forEach(f => require('../src/lib/' + f + '.js'));
const B = modules['lib/biStudio.js'], P = modules['lib/biPipeline.js'];
const state = B.seedStudio();
B.syncModelTables(state);

const SALES = { connId: 'src-esthink', table: 'transactions' };
const STAFF = { connId: B.BI_TABLES.attendance.source, table: 'attendance' };
const STAFF_NAME = B.BI_TABLES.attendance.label;
const node = (p, id) => p.nodes.find(n => n.id === id);
const inputs = (p, id) => node(p, id).inputs;
const start = () => P.fromTemplate('kosong');
const toDb = p => Object.assign(p, { target: { connId: 'conn-analitik', layer: 'ods', table: 'ods_uji', mode: 'ganti', keys: [], grain: '' } });
const issues = (p, code) => P.validate(state, p).filter(i => !code || i.code === code);
const bad = p => issues(p).filter(i => i.level === 'galat');
const items = o => [].concat(...o.groups.map(g => g.items));
const item = (o, kind) => items(o).find(i => i.kind === kind);

let total = 0, passed = 0;
function test(name, fn) {
  total++;
  try { fn(); passed++; } catch (e) { console.error('GAGAL: ' + name + '\n' + e.stack); }
}

test('alur awal sah, dan masukan fungsi tidak diubah', () => {
  const p = start(), text = JSON.stringify(p);
  assert.deepEqual(issues(p), []);
  P.addSource(p, STAFF); P.addNode(p, 'filter', 'source-1'); P.stepOptions(state, p, 'source-1');
  assert.equal(JSON.stringify(p), text);
});
test('sumber dihapus: satu galat; ditambah lagi: mengisi celah', () => {
  const p = P.removeNode(start(), 'source-1');
  assert.deepEqual(issues(p).map(i => [i.code, i.fix]), [['tanpa-sumber', { type: 'source', label: 'Tambah sumber' }]]);
  const r = P.addSource(p, SALES);
  assert.deepEqual(inputs(r.pipeline, 'site-1'), [r.nodeId]);
  assert.equal(node(r.pipeline, r.nodeId).config.saveRaw, false);
  assert.deepEqual(issues(r.pipeline), []);
});
test('alur kosong ke DB: saveRaw aktif dan sumber masuk ke Tujuan', () => {
  const p = toDb(P.removeNode(P.removeNode(start(), 'source-1'), 'site-1'));
  assert.deepEqual(bad(p).map(i => i.code), ['tanpa-sumber']);
  const r = P.addSource(p, SALES);
  assert.deepEqual(inputs(r.pipeline, 'target-1'), [r.nodeId]);
  assert.equal(node(r.pipeline, r.nodeId).config.saveRaw, true);
});
test('sumber kedua lepas: satu peringatan dengan fix gabungan', () => {
  const r = P.addSource(start(), STAFF), list = issues(r.pipeline);
  assert.deepEqual(inputs(r.pipeline, 'site-1'), ['source-1']);
  assert.deepEqual(list.map(i => [i.nodeId, i.code, i.level]), [[r.nodeId, 'lepas', 'peringatan']]);
  assert.deepEqual(list[0].fix, { type: 'step', kind: 'join', afterId: 'site-1', withId: r.nodeId, label: 'Gabungkan kolom dengan ' + STAFF_NAME });
  const f = P.applyFix(state, r.pipeline, list[0].fix);
  assert.deepEqual(inputs(f.pipeline, f.nodeId), ['site-1', r.nodeId]);
  assert.deepEqual(inputs(f.pipeline, 'target-1'), [f.nodeId]);
});
test('cabang lepas berisi beberapa langkah: peringatan hanya di ujungnya', () => {
  const s = P.addSource(start(), STAFF), r = P.addNode(s.pipeline, 'filter', s.nodeId);
  assert.deepEqual(inputs(r.pipeline, r.nodeId), [s.nodeId]);
  assert.deepEqual(issues(r.pipeline).map(i => [i.nodeId, i.code]), [[r.nodeId, 'lepas']]);
});
test('addNode mengambil alih semua penerima', () => {
  const p = start();
  p.nodes.splice(2, 0, { id: 'filter-1', kind: 'filter', inputs: ['source-1'], config: { logic: 'dan', conds: [] } });
  const r = P.addNode(p, 'dedup', 'source-1');
  assert.deepEqual([inputs(r.pipeline, 'site-1'), inputs(r.pipeline, 'filter-1'), inputs(r.pipeline, r.nodeId)], [[r.nodeId], [r.nodeId], ['source-1']]);
});
test('addNode menolak tanpa mengubah pipeline', () => {
  const p = start();
  [['filter', 'target-1'], ['filter', 'tidak-ada'], ['filter', undefined], ['source', 'source-1'], ['target', 'source-1'], ['asing', 'source-1'],
    ['join', 'site-1', 'target-1'], ['join', 'site-1', 'tidak-ada'], ['join', 'site-1', 'site-1']]
    .forEach(a => assert.deepEqual(P.addNode(p, ...a), { pipeline: p, nodeId: null }, a.join()));
});
test('join dari sisi lepas: kiri tetap yang terpakai', () => {
  const s = P.addSource(start(), STAFF), a = P.addNode(s.pipeline, 'join', s.nodeId, 'site-1'), b = P.addNode(s.pipeline, 'join', 'site-1', s.nodeId);
  assert.deepEqual(inputs(a.pipeline, a.nodeId), ['site-1', s.nodeId]);
  assert.deepEqual(inputs(a.pipeline, 'target-1'), [a.nodeId]);
  assert.deepEqual(a, b);
});
test('lingkaran ditolak dan tidak disarankan', () => {
  const p = start();
  assert.deepEqual(P.addNode(p, 'join', 'source-1', 'site-1'), { pipeline: p, nodeId: null });
  p.nodes.splice(2, 0, { id: 'filter-1', kind: 'filter', inputs: ['site-1'], config: { logic: 'dan', conds: [] } });
  assert.equal(P.addNode(p, 'union', 'site-1', 'filter-1').nodeId, null);
  assert.deepEqual(P.stepOptions(state, p, 'site-1').suggested, []);
  assert.equal(item(P.stepOptions(state, p, 'site-1'), 'join').disabled, true);
  assert.equal(issues(p, 'lepas')[0].fix, undefined);
});
test('sumber dan Tujuan terpisah: satu galat, lalu cukup fix sampai terbit', () => {
  let p = toDb(start());
  p.nodes = p.nodes.filter(n => n.id !== 'site-1'); node(p, 'target-1').inputs = [];
  node(p, 'source-1').config.saveRaw = false;
  assert.deepEqual(bad(p).map(i => [i.nodeId, i.code, i.fix.type, i.fix.from, i.fix.to]), [['target-1', 'masukan-kurang', 'connect', 'source-1', 'target-1']]);
  assert.match(bad(p)[0].fix.label, /^Sambungkan .+ ke Tujuan$/);
  assert.equal(issues(p, 'lepas').length, 0);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
  p = P.applyFix(state, p, bad(p)[0].fix).pipeline;
  assert.deepEqual(bad(p).map(i => [i.code, i.fix.kind]), [['belum-petakan', 'site']]);
  const s = P.applyFix(state, p, bad(p)[0].fix); p = s.pipeline;
  assert.deepEqual(bad(p).map(i => [i.nodeId, i.code]), [[s.nodeId, 'config-kurang']]);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
  node(p, s.nodeId).config.col = 'outlet_id';
  assert.deepEqual(issues(p).map(i => [i.code, i.fix.kind]), [['tanpa-periksa', 'check']]);
  p = P.applyFix(state, p, issues(p)[0].fix).pipeline;
  assert.deepEqual(issues(p), []);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, true);
});
test('langkah pada ujung lepas mengisi celah', () => {
  const p = start(); node(p, 'site-1').inputs = [];
  assert.deepEqual(issues(p).map(i => [i.nodeId, i.code]), [['site-1', 'masukan-kurang']]);
  const r = P.addNode(p, 'filter', 'source-1');
  assert.deepEqual([inputs(r.pipeline, r.nodeId), inputs(r.pipeline, 'site-1')], [['source-1'], [r.nodeId]]);
});
test('dua cabang lepas dengan celah digabung lalu mengisi celah', () => {
  let p = start(); node(p, 'site-1').inputs = [];
  p.nodes.push({ id: 'source-2', kind: 'source', inputs: [], config: Object.assign({}, STAFF) });
  assert.equal(issues(p).length, 1);
  const r = P.addNode(p, 'join', 'source-1', 'source-2');
  assert.deepEqual([inputs(r.pipeline, r.nodeId), inputs(r.pipeline, 'site-1')], [['source-1', 'source-2'], [r.nodeId]]);
});
test('celah tanpa ujung lepas: fix sumber, dan sumber menjadi masukan kedua', () => {
  const p = P.addNode(start(), 'union', 'site-1').pipeline;
  assert.deepEqual(issues(p).map(i => [i.nodeId, i.code, i.fix.type]), [['union-1', 'masukan-kurang', 'source']]);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
  const r = P.addSource(p, SALES);
  assert.deepEqual(inputs(r.pipeline, 'union-1'), ['site-1', r.nodeId]);
});
test('dua cabang lepas: satu peringatan per cabang; saran union dan join, maksimal 3', () => {
  let p = P.addSource(P.addSource(start(), SALES).pipeline, STAFF).pipeline;
  assert.deepEqual(issues(p).map(i => i.code), ['lepas', 'lepas']);
  p = P.removeNode(p, 'site-1');
  const s = P.stepOptions(state, p, 'source-1').suggested;
  assert.deepEqual(s.map(x => [x.kind, x.withId]), [['site', undefined], ['union', 'source-2'], ['join', 'source-3']]);
  assert.equal(s[0].reason, 'Outlet belum dipetakan');
  assert.equal(s[2].label, 'Gabungkan kolom dengan ' + STAFF_NAME);
  assert.equal(item(P.stepOptions(state, p, 'source-1'), 'join').withId, 'source-2');
  // Dari cabang lepas hanya ujung alur terpakai yang disarankan.
  assert.deepEqual(P.stepOptions(state, p, 'source-3').suggested.filter(x => x.withId).map(x => x.withId), ['source-1']);
  p = P.addSource(P.addSource(p, STAFF).pipeline, STAFF).pipeline;
  assert.equal(P.stepOptions(state, p, 'source-1').suggested.filter(x => x.withId).length, 3);
});
test('saran site dan check mengikuti alur', () => {
  const p = toDb(start());
  assert.deepEqual(P.stepOptions(state, p, 'source-1').suggested, []);
  assert.deepEqual(P.stepOptions(state, p, 'site-1').suggested, [{ kind: 'check', label: 'Periksa', reason: 'Belum ada pemeriksaan sebelum DB Analitik' }]);
  const c = P.addNode(p, 'check', 'site-1');
  assert.deepEqual(P.stepOptions(state, c.pipeline, c.nodeId).suggested, []);
  assert.deepEqual(P.stepOptions(state, start(), 'site-1').suggested, []);
});
test('grup langkah: tanpa Sumber, Tujuan kosong, gabungan butuh sumber kedua', () => {
  const p = start(), o = P.stepOptions(state, p, 'site-1');
  ['target-1', '', undefined].forEach(id => assert.deepEqual(P.stepOptions(state, p, id), { suggested: [], groups: [] }));
  assert.deepEqual(items(o).map(i => i.kind).sort(), P.KINDS.map(k => k.kind).filter(k => k !== 'source' && k !== 'target').sort());
  assert.deepEqual(o.groups.map(g => g.group), ['Bersihkan', 'Gabungkan', 'Ringkas', 'Periksa']);
  assert.deepEqual([item(o, 'join').disabled, item(o, 'join').reason, item(o, 'filter').disabled], [true, 'Butuh sumber kedua', false]);
});
test('batas jumlah langkah dan gabungan', () => {
  let p = start();
  for (let i = 0; i < 5; i++) { const s = P.addSource(p, SALES); p = P.addNode(s.pipeline, 'union', p.nodes.at(-1).inputs[0], s.nodeId).pipeline; }
  p = P.addSource(p, STAFF).pipeline;
  const end = p.nodes.at(-1).inputs[0], o = P.stepOptions(state, p, end);
  assert.deepEqual([item(o, 'join').disabled, item(o, 'join').reason, item(o, 'filter').disabled], [true, 'Maksimal 5 langkah gabungan', false]);
  assert.ok(!o.suggested.some(x => x.withId));
  while (p.nodes.length < 30) p = P.addNode(p, 'filter', 'source-1').pipeline;
  assert.ok(items(P.stepOptions(state, p, end)).every(i => i.disabled && i.reason === 'Maksimal 30 langkah'));
});
test('applyFix step join mengisi kunci outlet; fix rusak tidak mengubah apa pun', () => {
  const s = P.addSource(start(), SALES), m = P.addNode(s.pipeline, 'site', s.nodeId);
  node(m.pipeline, m.nodeId).config.col = 'outlet_id';
  const r = P.applyFix(state, m.pipeline, { type: 'step', kind: 'join', afterId: 'site-1', withId: m.nodeId });
  assert.deepEqual(node(r.pipeline, r.nodeId).config.on, [{ left: 'outlet_id', right: 'outlet_id' }, { left: 'date', right: 'date' }]);
  assert.deepEqual(bad(r.pipeline), []);
  const p = start();
  assert.deepEqual(P.applyFix(state, p, { type: 'connect', from: 'tidak-ada', to: 'site-1' }), { pipeline: p, nodeId: null });
  assert.deepEqual(P.applyFix(state, p, { type: 'source' }), { pipeline: p, nodeId: null });
});
test('dua sumber belum dipetakan: gabung, petakan keduanya, pasangkan kunci, terbit', () => {
  let p = P.addSource(P.removeNode(start(), 'site-1'), STAFF).pipeline;
  const fix = code => { const i = issues(p, code)[0]; assert.ok(i && i.fix, code); const r = P.applyFix(state, p, i.fix); assert.ok(r.nodeId, code); p = r.pipeline; return r.nodeId; };
  const join = fix('lepas');
  const list = issues(p, 'gabung-belum-petakan');
  assert.deepEqual(list.map(i => i.fix), [
    { type: 'step', kind: 'site', afterId: 'source-1', label: 'Petakan outlet ' + B.BI_TABLES.transactions.label },
    { type: 'step', kind: 'site', afterId: 'source-2', label: 'Petakan outlet ' + STAFF_NAME }]);
  assert.equal(issues(p, 'belum-petakan').length, 0);
  const left = fix('gabung-belum-petakan');
  assert.deepEqual([inputs(p, left), inputs(p, join)], [['source-1'], [left, 'source-2']]);
  // Langkah yang baru ditambah dan belum diisi tidak menawarkan langkah kedua untuk masukan yang sama.
  assert.deepEqual(issues(p, 'gabung-belum-petakan').map(i => i.fix.afterId), ['source-2']);
  const right = fix('gabung-belum-petakan');
  assert.deepEqual([inputs(p, right), inputs(p, join)], [['source-2'], [left, right]]);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
  node(p, left).config.col = node(p, right).config.col = 'outlet_id';
  assert.deepEqual(issues(p).map(i => [i.nodeId, i.level, i.code, i.fix]), [[join, 'galat', 'kunci-outlet', { type: 'keys', nodeId: join, label: 'Pasangkan kunci outlet' }]]);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
  assert.equal(fix('kunci-outlet'), join);
  assert.deepEqual(node(p, join).config.on, [{ left: 'outlet_id', right: 'outlet_id' }, { left: 'date', right: 'date' }]);
  assert.deepEqual(issues(p), []);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, true);
  const run = P.runPipelineGraph(state, p);
  assert.equal(run.rows.length, 1044);
  assert.equal(run.rows.reduce((a, x) => a + x.revenue, 0), 20014154012);
  assert.ok(run.nodes[join].warnings.some(w => /berulang/.test(w)));
  node(p, join).config.on.pop();
  assert.ok(P.runPipelineGraph(state, p).nodes[join].warnings.includes('Kunci tidak unik, kemungkinan duplikasi'));
});
test('pairOutletKeys tidak menimpa kunci pengguna, dan tanggal hanya ikut kunci outlet', () => {
  const s = P.addSource(start(), STAFF), m = P.addNode(s.pipeline, 'site', s.nodeId);
  const j = P.addNode(m.pipeline, 'join', 'site-1', m.nodeId), on = v => { node(j.pipeline, j.nodeId).config.on = v; return node(P.pairOutletKeys(state, j.pipeline, j.nodeId), j.nodeId).config.on; };
  const outlet = { left: 'outlet_id', right: 'outlet_id' }, mine = { left: 'date', right: 'staff_planned' };
  assert.deepEqual(on([{ left: '', right: '' }]), [{ left: '', right: '' }]); // kanan belum dipetakan
  node(j.pipeline, m.nodeId).config.col = 'outlet_id';
  assert.deepEqual(on([mine]), [outlet, mine]);
  assert.deepEqual(on([outlet]), [{ left: 'date', right: 'date' }, outlet]);
});
test('tanggal beda nama ikut dipasangkan; tanpa tanggal ada peringatan dengan perbaikan', () => {
  const s = P.addSource(P.fromTemplate('cabang-ods'), STAFF), m = P.addNode(s.pipeline, 'site', s.nodeId);
  node(m.pipeline, m.nodeId).config.col = 'outlet_id';
  const j = P.addNode(m.pipeline, 'join', node(m.pipeline, 'target-1').inputs[0], m.nodeId);
  let p = P.pairOutletKeys(state, j.pipeline, j.nodeId);
  assert.ok(node(p, j.nodeId).config.on.some(k => k.left === 'tanggal' && k.right === 'date'));
  assert.equal(P.runPipelineGraph(state, p).rows.length, 350);
  node(p, j.nodeId).config.on = node(p, j.nodeId).config.on.filter(k => k.left !== 'tanggal');
  const i = issues(p).find(x => x.code === 'kunci-tanggal');
  assert.deepEqual([i.level, i.fix.label], ['peringatan', 'Pasangkan tanggal']);
  p = P.applyFix(state, p, i.fix).pipeline;
  assert.deepEqual(issues(p), []);
  assert.equal(P.runPipelineGraph(state, p).rows.length, 350);
});
test('perbaikan DB Analitik: outlet dipetakan sebelum Periksa', () => {
  let p = P.removeNode(start(), 'site-1');
  Object.assign(p.target, { connId: 'conn-analitik', layer: 'ods', table: 'uji', mode: 'ganti', keys: [] });
  assert.equal(issues(p).find(i => i.code === 'tanpa-periksa').fix, undefined);
  const viaCheck = P.addNode(p, 'check', 'source-1').pipeline; // Periksa ditambah lebih dulu
  const f = q => P.applyFix(state, q, issues(q).find(i => i.code === 'belum-petakan').fix);
  assert.deepEqual(node(f(viaCheck).pipeline, 'check-1').inputs, ['site-1']);
  p = f(p).pipeline; node(p, 'site-1').config.col = 'outlet_id';
  p = P.applyFix(state, p, issues(p).find(i => i.code === 'tanpa-periksa').fix).pipeline;
  assert.deepEqual([node(p, 'check-1').inputs, node(p, 'target-1').inputs], [['site-1'], ['check-1']]);
});
test('kunci terisi sebagian tetap galat sendiri; fix keys hanya untuk join', () => {
  const s = P.addSource(start(), SALES), m = P.addNode(s.pipeline, 'site', s.nodeId);
  node(m.pipeline, m.nodeId).config.col = 'outlet_id';
  const j = P.addNode(m.pipeline, 'join', 'site-1', m.nodeId);
  node(j.pipeline, j.nodeId).config.on = [{ left: 'date', right: '' }];
  assert.deepEqual(bad(j.pipeline).map(i => i.code), ['config-kurang', 'kunci-outlet']);
  assert.equal(P.applyFix(state, j.pipeline, { type: 'keys', nodeId: 'site-1' }).nodeId, null);
});
test('templat tetap tanpa isu baru dan siklus tetap satu galat', () => {
  const ods = P.fromTemplate('cabang-ods');
  assert.deepEqual(issues(ods), []);
  // ods-sales membaca tabel yang bentuknya berasal dari cabang-ods.
  assert.deepEqual(P.validate(P.savePipeline(state, ods), P.fromTemplate('ods-sales')), []);
  const p = start(); node(p, 'site-1').inputs = ['site-1'];
  assert.deepEqual(issues(p).map(i => i.code), ['siklus']);
  assert.equal(P.publish(P.savePipeline(state, p), p.id).ok, false);
});

console.log('prep-steps: ' + passed + '/' + total + ' lulus.');
if (passed !== total) process.exitCode = 1;
