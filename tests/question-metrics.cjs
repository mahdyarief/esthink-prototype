// Jalankan dengan node tests/question-metrics.cjs, tanpa server atau dependensi.
const assert = require('node:assert/strict');
const modules = {};
global.esp = { define(name, init) {
  const mod = { exports: {} };
  init(path => modules[path.replace('./', 'lib/')], mod, mod.exports);
  modules[name] = mod.exports;
} };
global.window = { App: { state: { auth: { email: 'qa@example.test', esthinkRole: 'analyst', tenant: 'test' } } } };
require('../src/lib/biDomainData.js');
require('../src/lib/intelFilter.js');
require('../src/lib/biStudio.js');
const B = modules['lib/biStudio.js'];
const state = B.seedStudio();
const metrics = table => B.questionMetrics(state, table);
const query = (base, measures) => B.runQuestion({ base, measures }, state);
assert.ok(B.runQuestion(state.questions[0], state).rows.length);
for (const [base, col] of [['transactions', 'trx'], ['visits', 'visitors'], ['attendance', 'staff_present']]) {
  const catalog = metrics(base);
  const ops = name => catalog.filter(m => m.generated && m.col === name);
  for (const name of ['outlet_id', 'date']) assert.deepEqual(ops(name).map(m => m.agg), ['count', 'distinct']);
  const ids = ops(col).map(m => m.id);
  const row = query(base, ids).rows[0];
  const values = B.BI_TABLES[base].rows.map(r => r[col]);
  const sum = values.reduce((a,b) => a+b, 0);
  assert.deepEqual(ids.map(id => row[id]), [sum, sum/values.length, Math.min(...values), Math.max(...values), values.length, new Set(values).size]);
}
const hr = metrics('attendance');
assert.ok(hr.some(m => m.id === 'staf_hadir'));
assert.ok(!hr.some(m => /pendapatan|revenue/i.test(m.label + m.sql)));
assert.deepEqual(B.questionExample(B.BI_TABLES.attendance, [], hr, { metric:'pendapatan' }).measures,
  ['agg:attendance:staff_planned:sum']);
const draft = { sourceId:'src-pg-hris', table:'public.absensi_harian', base:'attendance' };
assert.deepEqual(B.draftTable(state, draft), { source:draft.sourceId, table:'attendance' });
assert.equal(B.draftTable(state, { ...draft, base:'transactions' }), null);
const selected = { source:'src-esthink', table:'transactions' };
assert.deepEqual(B.studioTable(state, selected), { ...selected, base:'transactions' });
assert.equal(B.studioTable(state, { ...selected, source:'unknown' }), null);
const pos = metrics('transactions');
const count = pos.find(m => m.generated && m.sql === 'COUNT(trx)');
const sumTrx = pos.find(m => m.generated && m.sql === 'SUM(trx)');
assert.equal(count.label, 'Baris berisi nilai · COUNT(trx)');
assert.equal(sumTrx.label, 'Total transaksi · SUM(trx)');
assert.deepEqual(pos.filter(m => m.aggregationId === sumTrx.id).map(m => m.id), ['transaksi']);
assert.ok(!pos.some(m => m.aggregationId === count.id));
// Dua koneksi memakai skema simulasi yang sama. ID agregasi tidak membuktikan asal.
const origin = { sourceId:'src-esthink', table:'transaksi_pos_harian' };
const alias = { sourceId:'src-other', table:'public.penjualan_harian' };
const legacy = Object.freeze({ id:'legacy', a:sumTrx.id, b:count.id, op:'/', status:'Certified' });
const scoped = { ...legacy, id:'scoped', sourceId:origin.sourceId, sourceTable:origin.table };
const other = { ...legacy, id:'other-source', sourceId:alias.sourceId, sourceTable:alias.table };
const one = { ...state, sources:state.sources.filter(s => s.id === origin.sourceId),
  calcs:[...state.calcs, legacy, scoped, other, { ...legacy, id:'nested', a:'legacy' }] };
const two = { ...one, sources:[...one.sources, { id:alias.sourceId, tables:[alias.table] }] };
const formulas = (st, ctx) => B.questionMetrics(st, 'transactions', ctx)
  .filter(m => ['legacy', 'scoped', 'other-source', 'nested'].includes(m.id)).map(m => m.id);
assert.deepEqual(formulas(one, origin), ['legacy', 'scoped', 'nested']);
const roundTrip = [origin, alias, origin].map(ctx => formulas(two, ctx));
assert.deepEqual(roundTrip, [['scoped'], ['other-source'], ['scoped']]);
assert.deepEqual(formulas({ ...two, sources:two.sources.slice(1) }, alias), ['other-source']);
const bound = { ...two, calcs:[scoped, { ...legacy, a:'scoped' }] };
assert.deepEqual(formulas(bound, origin), ['scoped', 'legacy']);
assert.deepEqual(formulas(bound, alias), []);
assert.ok(B.runQuestion({ ...alias, base:'transactions', measures:['legacy'] }, two).error);
assert.ok(B.runQuestion({ ...origin, base:'transactions', measures:['scoped'] }, two).rows.length);
assert.deepEqual(formulas(one, origin), ['legacy', 'scoped', 'nested']);
console.log('OK: asal / pindah / kembali', roundTrip);
const day = '2026-11-01';
const flagship = B.runQuestion({
  base: 'transactions', range: { from: day, to: day },
  filters: { outlet: ['Kelapa Gading Flagship'] }, measures: [count.id, sumTrx.id]
}, state).rows[0];
assert.deepEqual([flagship[count.id], flagship[sumTrx.id]], [3, 380]);

const table = B.BI_TABLES.transactions;
const basic = B.questionExample(table, [], metrics(table.id), { basic:1 });
assert.deepEqual(basic.measures, ['agg:transactions:trx:sum']);
assert.deepEqual(B.questionExample(table, [], metrics(table.id), { metric:'transaksi' }).measures, ['transaksi']);
const counts = metrics(table.id).filter(m => m.generated && m.col === 'date');
assert.deepEqual(B.questionExample(table, [], counts, { basic:1 }).measures, [counts[0].id]);
table.columns.push({ name: 'bonus', type: 'number' });
table.rows.forEach((r,i) => r.bonus = [null, 0, 4, 4][i % 4]);
const custom = { ...state, measures: [
  { id: 'other', table: 'visits', col: 'bonus', label: 'Total bonus' },
  { id: 'local', table: 'transactions', col: 'bonus', label: 'Angka' },
  { id: 'rows', table: 'transactions', col: 'bonus', agg: 'count', label: 'Total bonus' }
] };
const defs = B.questionMetrics(custom, 'transactions');
assert.ok(!defs.some(m => m.id === 'other'));
const inputs = metrics('transactions').filter(m => m.col === 'bonus');
const ids = inputs.map(m => m.id);
assert.equal(defs.find(m => m.id === 'local').aggregationId, ids[0]);
assert.equal(defs.find(m => m.id === 'rows').aggregationId, ids[4]);
assert.equal(inputs[0].label, 'Total bonus · SUM(bonus)');
const row = query('transactions', ids).rows[0];
assert.equal(row[ids[4]], table.rows.filter(r => r.bonus != null).length);
assert.equal(row[ids[5]], 2);
assert.equal(row[ids[1]], row[ids[0]] / row[ids[4]]);
assert.ok(query('visits', ids).error);
const sql = B.parseSelect('SELECT AVG(bonus), COUNT(DISTINCT bonus) FROM transactions', 'transactions', 'transactions');
assert.deepEqual(sql.measures, [ids[1], ids[5]]);
const calc = { id: 'ratio', label: 'Rasio', a: ids[0], b: 'transaksi', op:'/', scale: 100, status:'Draft', createdBy:'qa@example.test' };
state.calcs.push(calc, { ...calc, id:'cycle', a:'cycle' });
assert.ok(query('transactions', ['cycle']).error);
assert.ok(query('transactions', ['konversi']).error);
const q = { id:'q', base:'transactions', table:'transactions', dims:['outlet'], measures:['ratio', ids[5]] };
const preview = B.runQuestion(JSON.parse(JSON.stringify(q)), state);
assert.ok(preview.rows.length);
const model = B.questionToModel(q, state, { id:'test' });
const widget = B.questionWidget({ ...q, order:{ id:'ratio', desc:true }, limit:2 }, model);
assert.deepEqual(widget.questionOrder, [{ id:'test__ratio', desc:true }]);
assert.equal(widget.topN, 2);
assert.deepEqual(widget.values, model.measures.map(m => m.id));
state.datasets.push(model.dataset);
state.questions.push(q);
state.measures.push(...model.measures);
B.syncModelTables(state);
const dash = B.runQuery({ dims:q.dims, measures:model.measures.map(m => m.id), measureDefs:state.measures, calcDefs:state.calcs });
assert.deepEqual(dash.rows.map(r => r.test__ratio), preview.rows.map(r => r.ratio));
const total = dash.total(dash.rows);
assert.equal(total['test__' + ids[5]], 2);
assert.equal(total.test__ratio, row[ids[0]] / table.rows.reduce((sum, r) => sum + r.trx, 0) * 100);
calc.createdBy = 'other@example.test';
assert.ok(B.runQuestion(q, state).error);
calc.status = 'Reviewed';
assert.ok(B.runQuestion(q, state).rows.length);
table.columns.pop();
assert.ok(B.runQuestion(q, state).error);
console.log('OK: legacy, metadata, aggregates, SQL, formulas, status, model and dashboard totals');
