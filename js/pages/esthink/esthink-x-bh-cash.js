// Business Health — Cash & Working Capital — port of HEAD:BusinessHealth.jsx (BhCash)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bh-cash', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  function ratio(v, dp) { return v.toFixed(dp == null ? 2 : dp).replace('.', ','); }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var B = X.BH_BS, d = X.BH_CASH.days;
    var dso = B.arAvg / B.creditRevenue * d, dio = B.inventory / X.BH_PL.cogs * d, dpo = B.apAvg / X.BH_PL.cogs * d;
    var ccr = X.BH_PL.netIncome > 0 ? X.BH_CASH.ocf / X.BH_PL.netIncome : null;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Arus kas operasional', value: X.rp(X.BH_CASH.ocf), icon: 'Wallet' })}
        ${ui.kpiCard({ label: 'Cash conversion ratio', value: ccr == null ? 'N/A' : ratio(ccr), sub: 'arus kas operasional ÷ laba bersih', na: ccr == null })}
        ${ui.kpiCard({ label: 'DSO', value: Math.round(dso) + ' hari', sub: 'piutang ÷ pendapatan kredit × hari' })}
        ${ui.kpiCard({ label: 'DIO', value: Math.round(dio) + ' hari', sub: 'persediaan ÷ HPP × hari' })}
        ${ui.kpiCard({ label: 'DPO', value: Math.round(dpo) + ' hari', sub: 'utang usaha ÷ HPP × hari' })}
        ${ui.kpiCard({ label: 'Cash conversion cycle', value: Math.round(dso + dio - dpo) + ' hari', sub: 'DSO + DIO − DPO', tone: 'warn' })}
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
        ${ui.sectionCard({ title: 'Aging piutang (AR)', sub: 'Nilai per bucket umur', body: h`<div data-xbh-ar style="min-height:180px"></div>` })}
        ${ui.sectionCard({ title: 'Aging utang (AP)', sub: 'Nilai per bucket umur', body: h`<div data-xbh-ap style="min-height:180px"></div>` })}
      </div>`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Cash & Working Capital', domain: 'Business Health', subtitle: 'Arus kas, DSO/DIO/DPO/CCC, serta aging piutang dan utang', actions: shared.studioButton('tpl-fin-kas'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-xbh-ar]'), {
      type: 'bar', height: 180, legend: false,
      categories: X.BH_AGING.ar.map(function (r) { return r.b; }),
      series: [{ name: 'Rp M', data: X.BH_AGING.ar.map(function (r) { return r.v / 1e9; }) }],
      colors: ['#0ea5e9'], yFormatter: function (v) { return v + ' M'; }
    }, function () { return disposed; });
    shared.mountChart(charts, el.querySelector('[data-xbh-ap]'), {
      type: 'bar', height: 180, legend: false,
      categories: X.BH_AGING.ap.map(function (r) { return r.b; }),
      series: [{ name: 'Rp M', data: X.BH_AGING.ap.map(function (r) { return r.v / 1e9; }) }],
      colors: ['#8b5cf6'], yFormatter: function (v) { return v + ' M'; }
    }, function () { return disposed; });
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); };
});
