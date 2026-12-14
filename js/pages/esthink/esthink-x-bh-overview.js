// Business Health — Overview — port of HEAD:BusinessHealth.jsx (BhOverview)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bh-overview', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var s = X.healthScore(), bandPair = X.healthBand(s), band = bandPair[0], tone = bandPair[1];
    var gpm = (X.BH_PL.revenue - X.BH_PL.cogs) / X.BH_PL.revenue * 100;
    var revGrowth = (X.BH_PL.revenue / X.BH_PL.prevRevenue - 1) * 100;
    var netGrowth = (X.BH_PL.netIncome / X.BH_PL.prevNet - 1) * 100;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      <div style="display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:14px;margin:14px 0">
        ${ui.sectionCard({ title: 'Skor kesehatan bisnis', sub: 'Bobot disetujui CFO klien', body: h`
          <div style="text-align:center;padding:6px 0 10px">
            <div style="font-family:var(--font-mono);font-size:46px;font-weight:700;color:var(--${tone})">${s}</div>
            <div style="font-size:12px;font-weight:700;color:var(--${tone});text-transform:uppercase">${band}</div>
          </div>
          <div style="display:grid;gap:6px">
            ${X.BH_COMPONENTS.map(function (c) {
              return h`<div style="display:grid;grid-template-columns:1fr 40px 36px;gap:8px;align-items:center;font-size:11.5px"><span>${c.label}</span><span style="color:var(--text-300);text-align:right">${c.weight}%</span><span style="font-family:var(--font-mono);font-weight:700;text-align:right;color:var(--${X.healthBand(c.score)[1]})">${c.score}</span></div>`;
            })}
          </div>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:8px">Sehat ≥ 70 · Waspada 50–69 · Kritis &lt; 50. Bukan rating kredit.</div>` })}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-content:start">
          ${ui.kpiCard({ label: 'Pendapatan (MTD)', value: X.rp(X.BH_PL.revenue), sub: (revGrowth >= 0 ? '▲' : '▼') + ' ' + X.pct(Math.abs(revGrowth)) + ' vs Okt', tone: revGrowth >= 0 ? 'up' : 'down', icon: 'TrendingUp', methodology: X.METH.health })}
          ${ui.kpiCard({ label: 'Laba bersih', value: X.rp(X.BH_PL.netIncome), sub: (netGrowth >= 0 ? '▲' : '▼') + ' ' + X.pct(Math.abs(netGrowth)) + ' vs Okt', tone: netGrowth >= 0 ? 'up' : 'down' })}
          ${ui.kpiCard({ label: 'Gross profit margin', value: X.pct(gpm), sub: 'laba kotor ÷ pendapatan' })}
          ${ui.kpiCard({ label: 'Arus kas operasional', value: X.rp(X.BH_CASH.ocf), sub: 'kas bersih aktivitas operasi', icon: 'Wallet' })}
          <div style="grid-column:1 / -1">
            ${ui.sectionCard({ title: 'Tren pendapatan & biaya (Rp M)', sub: '6 bulan terakhir', body: h`<div data-xbh-chart style="min-height:180px"></div>` })}
          </div>
        </div>
      </div>
      ${ui.sectionCard({ title: 'Kinerja per site', sub: 'Pendapatan dan margin langsung per site (sebelum alokasi biaya bersama)', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${X.BH_SITES.map(function (x) {
            var m = (x.revenue - x.direct) / x.revenue * 100;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${m < 10 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${x.site}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0">${X.rp(x.revenue)}</div>
              <div style="font-size:11.5px;color:var(--text-300)">Margin langsung ${X.pct(m)}</div>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Overview', domain: 'Business Health', subtitle: 'Skor kesehatan bisnis, KPI dibanding bulan lalu, tren pendapatan & biaya, dan kinerja per site', actions: shared.studioButton('tpl-fin-health'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-xbh-chart]'), {
      type: 'line', height: 180, legend: true,
      categories: X.BH_TREND.map(function (t) { return t.m; }),
      series: [
        { name: 'Pendapatan', data: X.BH_TREND.map(function (t) { return t.rev; }) },
        { name: 'Biaya', data: X.BH_TREND.map(function (t) { return t.cost; }) }
      ],
      colors: ['#0ea5e9', '#f59e0b']
    }, function () { return disposed; });
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); };
});
