// Jalankan dengan node tests/rest-api-source.cjs, tanpa server atau dependensi.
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

const api = B.BI_CONNECTORS.find(c => c.key === 'api');
assert.equal(api.status, 'ready');
assert.match(api.desc, /simulasi/i);
assert.ok(B.BI_CONNECTORS.filter(c => c.key !== 'mongo' && c.key !== 'api').every(c => c.status === 'ready' || c.status === 'soon'));
assert.ok(!B.BI_CONNECTORS.some(c => c.key === 'mongo'));
assert.ok(!B.BI_CONNECTORS.some(c => /mongo/i.test(c.name + ' ' + c.desc)));
assert.ok(B.BI_CONNECTORS.find(c => c.key === 'elastic').status === 'soon');
assert.deepEqual(B.DB_TYPE_SOON.map(c => c.key), ['mongo']);
assert.match(B.DB_TYPE_SOON[0].desc, /Menyusul/);
assert.deepEqual(B.BI_CONNECTORS.filter(c => Object.prototype.hasOwnProperty.call(W.DEFAULT_PORT, c.key)).map(c => c.key), ['postgres', 'mysql', 'mssql']);
assert.equal(B.isScheduleOnlyConnector('api'), true);
assert.equal(B.isScheduleOnlyConnector('gsheet'), true);
assert.equal(B.isScheduleOnlyConnector('file'), true);
assert.equal(B.isScheduleOnlyConnector('postgres'), false);
assert.equal(B.isFileLikeConnector('api'), false);

assert.match(B.restValidate({ restUrl: 'http://api.contoh.co.id/v1/orders', restAuthMode: 'api-key', restHeader: 'X-API-Key', restSecret: 'x' }), /HTTPS/);
assert.match(B.restValidate({ restUrl: 'https://api.contoh.co.id/v1/orders', restAuthMode: 'api-key', restHeader: '', restSecret: 'x' }), /header/);
assert.match(B.restValidate({ restUrl: 'https://api.contoh.co.id/v1/orders', restAuthMode: 'bearer', restSecret: '' }), /Bearer/);
assert.equal(B.restValidate({ restUrl: 'https://api.contoh.co.id/v1/orders', restAuthMode: 'api-key', restHeader: 'X-API-Key', restSecret: 'x', restPagination: 'page', restPageParam: 'page', restPageSize: '100' }), '');
assert.equal(B.restEndpointUrl(B.REST_SAMPLE.url), 'https://api.perusahaan.co.id/v1/orders');
assert.match(B.restSourceDetail(B.REST_SAMPLE.url), /simulasi, read-only/);

const parsed = B.restParsePairs('Accept: application/json\nAuthorization: Bearer rahasia\nX-API-Key: rahasia\nCookie: sesi=1\nupdated_since=2026-11-25');
const safe = B.restSafePairs(parsed);
assert.deepEqual(safe, [{ key: 'Accept', value: 'application/json' }, { key: 'updated_since', value: '2026-11-25' }]);
assert.ok(!JSON.stringify(safe).includes('rahasia'));

assert.equal(B.restPreviewResult('ok').state, 'ready');
assert.equal(B.restPreviewResult('empty').state, 'empty');
assert.equal(B.restPreviewResult('cors').state, 'error');
assert.match(B.restPreviewResult('cors').message, /CORS/);
assert.match(B.restPreviewResult('error').message, /500/);
assert.match(B.restMappingError([{ path: 'a', name: 'x', type: 'text' }, { path: 'b', name: 'x', type: 'text' }]), /unik/);
assert.match(B.restMappingError([]), /minimal satu kolom/);
const src = {
  id: 'src-rest-1', connector: 'api', name: 'REST API · Order Eksternal',
  detail: B.restSourceDetail(B.REST_SAMPLE.url),
  tables: ['rest_orders'], mode: 'Terjadwal', schedule: 'Setiap 1 jam', lastSync: '25 Nov 2026 14:36',
  status: 'ok', owner: 'Org Admin', sim: 'ok', restSimulated: true,
  restEndpoint: B.restEndpointUrl(B.REST_SAMPLE.url), restAuthMode: 'api-key', restAuthHeader: 'X-API-Key',
  restParams: safe.slice(1), restHeaders: safe.slice(0, 1),
  restPagination: { mode: 'page', pageParam: 'page', sizeParam: 'per_page', pageSize: 100 },
  restRoot: 'data', restTableId: 'rest_orders', restTableName: 'orders',
  restMapping: B.restDefaultMapping().filter(x => x.include)
};
const table = B.restTableForSource(src);
assert.equal(table.id, 'rest_orders');
assert.equal(table.rows.length, 6);
assert.equal(table.columns.length, 8);
assert.ok(table.columns.some(c => c.name === 'jumlah' && c.type === 'number'));
assert.ok(table.columns.some(c => c.name === 'tanggal' && c.type === 'date'));
assert.equal(table.rows[0].outlet_id, 'O-KGF');
assert.equal(table.rows[0].kota, 'Jakarta');
assert.equal(table.rows[0].date, '2026-11-24');
assert.ok(!JSON.stringify(src).includes('kunci-contoh'));
assert.equal(B.restTableForSource(Object.assign({}, src, { id: 'src-rest-2', restTableId: 'rest_orders_2' })).id, 'rest_orders_2');

const state = B.seedStudio();
state.sources = state.sources.concat([src]);
B.syncModelTables(state);
assert.ok(B.BI_TABLES.rest_orders);
assert.equal(B.questionTable(src, 'rest_orders'), 'rest_orders');
assert.ok(B.BI_DIMS.find(d => d.id === 'tanggal').tables.includes('rest_orders'));
assert.ok(B.BI_DIMS.find(d => d.id === 'outlet').tables.includes('rest_orders'));
assert.ok(B.questionSources(state).some(s => s.id === src.id));
const catalog = P.sourceCatalog(state);
const conn = catalog.find(c => c.connId === src.id);
assert.ok(conn && conn.tables.some(t => t.table === 'rest_orders' && t.rowCount === 6));

const metrics = B.questionMetrics(state, 'rest_orders', { sourceId: src.id, table: 'rest_orders' });
const sumJumlah = metrics.find(m => m.col === 'jumlah' && m.agg === 'sum');
assert.ok(sumJumlah);
const q = { id: 'q-rest', name: 'Total order per outlet', base: 'rest_orders', table: 'rest_orders', sourceId: src.id, dims: ['outlet'], measures: [sumJumlah.id], filters: {}, kind: 'builder' };
const run = B.runQuestion(q, state);
assert.equal(run.rows.length, 6);
assert.equal(run.rows.reduce((a, r) => a + Number(r[sumJumlah.id] || 0), 0), 4310000);
const byDate = B.runQuestion(Object.assign({}, q, { dims: ['tanggal'] }), state);
assert.equal(byDate.rows.length, 2);
assert.equal(byDate.rows.reduce((a, r) => a + Number(r[sumJumlah.id] || 0), 0), 4310000);
const model = B.questionToModel(q, state, { id: 'ds-rest', mode: 'Live' });
assert.ok(model);
assert.equal(model.dataset.mode, 'Terjadwal');
assert.equal(model.dataset.cacheSec, null);

const pipe = {
  id: 'pl-rest', name: 'REST ke ODS', ownerEmail: 'qa@example.test', owner: 'QA', status: 'Draf', version: 0, schedule: 'Manual',
  published: null, versions: [], updatedAt: '',
  nodes: [
    { id: 'source-1', kind: 'source', inputs: [], config: { connId: src.id, table: 'rest_orders', saveRaw: false, rawDays: 30 } },
    { id: 'site-1', kind: 'site', inputs: ['source-1'], config: { mode: 'outlet', col: 'outlet_id' } },
    { id: 'check-1', kind: 'check', inputs: ['site-1'], config: { rules: [{ rule: 'tidakKosong', col: 'id', act: 'hentikan' }, { rule: 'master', col: 'outlet_id', act: 'hentikan' }] } },
    { id: 'target-1', kind: 'target', inputs: ['check-1'], config: {} }
  ],
  target: { connId: 'conn-analitik', layer: 'ods', table: 'ods_order_api', mode: 'ganti', keys: [], grain: 'per order' }
};
let state2 = P.savePipeline(state, pipe);
const published = P.publish(state2, pipe.id);
assert.equal(published.ok, true, published.reason);
assert.deepEqual(published.issues.filter(i => i.level === 'galat'), []);
state2 = published.state;
let savedState = state2;
const studio = {
  get() { return savedState; },
  update(fn) { const next = fn(savedState); if (!next || next.ok === false) return false; savedState = next; return true; }
};
const ran = P.runPublished(studio, pipe.id, { trigger: 'Manual' });
assert.equal(ran.ok, true, ran.reason);
assert.equal(ran.runs[0].status, 'Sukses');
const ods = W.readTable('conn-analitik', 'ods', 'ods_order_api');
assert.equal(ods.ok, true, ods.reason);
assert.equal(ods.table.rows.length, 6);
assert.equal(ods.table.rows.reduce((a, r) => a + Number(r.jumlah || 0), 0), 4310000);

const blockedPipe = Object.assign({}, pipe, {
  id: 'pl-rest-esthink', name: 'REST ke ESTHINK',
  nodes: pipe.nodes.map(n => Object.assign({}, n)),
  target: { connId: 'esthink', layer: '', table: 'rest_dataset', mode: 'ganti', keys: [], grain: '' }
});
const blocked = P.publish(P.savePipeline(state2, blockedPipe), blockedPipe.id);
assert.equal(blocked.ok, false);
assert.match(blocked.reason, /DB Analitik eksternal|DB ESTHINK/);

const badTarget = W.requestTarget(state2, { connector: 'api', name: 'API Tujuan', detail: 'x', sim: 'ok' });
assert.equal(badTarget.ok, false);
assert.match(badTarget.reason, /Tujuan harus berupa database/);
assert.equal(W.requestTarget(state2, { connector: 'postgres', name: 'SQL Tujuan', detail: 'db.test:5432 / x', schemas: ['ods'], sim: 'ok' }).ok, true);

assert.deepEqual(model.dataset.tables, ['mdl_ds-rest']);

const reopened = B.seedStudio();
reopened.sources = reopened.sources.concat([JSON.parse(JSON.stringify(src))]);
B.syncModelTables(reopened);
assert.ok(B.BI_TABLES.rest_orders);
assert.equal(B.runQuestion(q, reopened).rows.reduce((a, r) => a + Number(r[sumJumlah.id] || 0), 0), 4310000);

console.log('OK: katalog tanpa MongoDB, REST siap, validasi, redaksi rahasia, state pratinjau, tabel JSON, Question tanggal/outlet, Model Terjadwal, buka ulang, pipeline ODS eksternal, tolak target ESTHINK/API');
