// Business Health — Growth & Efficiency — port of HEAD:BusinessHealth.jsx (BhGrowth)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js. Add-on key matches React useAdvanced.
// Confidence band via K1 rangeBand (80% rentang keyakinan, React Area band=[lo,hi]).
App.page('esthink-x-bh-growth', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  var ADDON_KEY = 'atlasone_esthink_bh_advanced';
  var adv = false;
  try { adv = localStorage.getItem(ADDON_KEY) === '1'; } catch (e) { adv = false; }
  function setAdv(v) { adv = v; try { localStorage.setItem(ADDON_KEY, v ? '1' : '0'); } catch (e) { /* */ } render(); }
  function lockHtml() {
    return h`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px dashed var(--border-base);border-radius:8px;background:var(--bg-overlay)">
      ${App.icon('Lock', 16, { style: 'color:var(--text-300)' })}
      <div style="flex:1;font-size:12px;color:var(--text-200)">Bagian ini termasuk add-on <b>Business Health Advanced</b>. Hubungi Estrada untuk mengaktifkannya.</div>
      <button type="button" class="btn-sm-outline" data-action="bh-addon-enable">Simulasikan add-on aktif</button>
    </div>`;
  }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      ${ui.sectionCard({ title: 'Budget vs actual (bulan berjalan)', sub: '(Aktual − anggaran) ÷ anggaran. Hijau = favorable, merah = unfavorable.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${X.BH_BUDGET.map(function (b) {
            var v = (b.actual - b.budget) / b.budget * 100;
            var fav = b.kind === 'rev' ? v >= 0 : v <= 0;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${fav ? 'var(--up)' : 'var(--down)'}">
              <div style="font-size:12.5px;font-weight:600">${b.account}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0;color:${fav ? 'var(--up)' : 'var(--down)'}">${v >= 0 ? '+' : ''}${X.pct(v)}</div>
              <div style="font-size:11.5px;color:var(--text-300)">Aktual ${X.rp(b.actual)} · anggaran ${X.rp(b.budget)}</div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Proyeksi pendapatan 3 bulan (Rp M)', sub: 'Model statistik dengan rentang keyakinan 80% dan backtest; bukan output LLM (ADR-37)', style: 'margin-top:14px', body: h`
        ${!adv ? lockHtml() : h`<div data-xbhg-chart style="min-height:220px"></div>
          <div style="font-size:11px;color:var(--text-300)">Backtest 6 bulan: MAPE 4,1%. <button type="button" class="btn-sm-ghost" data-action="bh-addon-disable">Kembalikan ke tanpa add-on</button></div>`}` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Growth & Efficiency', domain: 'Business Health', subtitle: 'Pertumbuhan pendapatan, budget vs actual, dan proyeksi 3 bulan', actions: shared.studioButton('tpl-fin-health'), body: body }));
    if (adv) {
      var months = X.BH_TREND.map(function (t) { return t.m; }).concat(X.BH_PROJECTION.map(function (p) { return p.m; }));
      var nulls = X.BH_PROJECTION.map(function () { return null; });
      var leadNulls = X.BH_TREND.map(function () { return null; });
      var bandLo = X.BH_TREND.map(function (t) { return t.rev; }).concat(X.BH_PROJECTION.map(function (p) { return p.lo; }));
      var bandHi = X.BH_TREND.map(function (t) { return t.rev; }).concat(X.BH_PROJECTION.map(function (p) { return p.hi; }));
      shared.mountChart(charts, el.querySelector('[data-xbhg-chart]'), {
        type: 'combo', height: 220, legend: true,
        categories: months,
        series: [
          { name: 'Aktual', type: 'line', data: X.BH_TREND.map(function (t) { return t.rev; }).concat(nulls) },
          { name: 'Proyeksi', type: 'line', dashed: true, data: leadNulls.concat(X.BH_PROJECTION.map(function (p) { return p.p; })) }
        ],
        colors: ['#0ea5e9', '#8b5cf6'],
        rangeBand: { name: 'Rentang keyakinan 80%', lower: bandLo, upper: bandHi, color: '#c4b5fd', opacity: 0.25 },
        yaxis: { min: 8, max: 14 }
      }, function () { return disposed; });
    }
  }
  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="bh-addon-enable"]')) { setAdv(true); return; }
    if (e.target.closest && e.target.closest('[data-action="bh-addon-disable"]')) { setAdv(false); return; }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); };
});
