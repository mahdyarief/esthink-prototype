// Business Health — Financial Health — port of HEAD:BusinessHealth.jsx (BhFinancialHealth)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bh-fin', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  function ratio(v, dp) { return v.toFixed(dp == null ? 2 : dp).replace('.', ','); }

  function render() {
    if (disposed) return;
    var B = X.BH_BS, P = X.BH_PL;
    var cards = [
      ['Gross profit margin', X.pct((P.revenue - P.cogs) / P.revenue * 100), 'laba kotor ÷ pendapatan'],
      ['Net profit margin', X.pct(P.netIncome / P.revenue * 100), 'laba bersih ÷ pendapatan'],
      ['EBITDA margin', X.pct(P.ebitda / P.revenue * 100), 'ukuran non-IFRS'],
      ['Current ratio', ratio(B.currentAssets / B.currentLiab), 'aset lancar ÷ liabilitas jangka pendek'],
      ['Quick ratio', ratio((B.currentAssets - B.inventory) / B.currentLiab), '(aset lancar − persediaan) ÷ liabilitas JP'],
      ['Debt to equity', ratio(B.totalLiab / B.equity), 'total liabilitas ÷ ekuitas'],
      ['ROA (annualized)', X.pct(P.netIncome * 12 / B.totalAssetsAvg * 100), 'laba bersih ÷ rata-rata total aset'],
      ['ROE (annualized)', X.pct(P.netIncome * 12 / B.equityAvg * 100), 'laba bersih ÷ rata-rata ekuitas']
    ];
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-top:14px">
        ${cards.map(function (c) { return ui.kpiCard({ label: c[0], value: c[1], sub: c[2], icon: 'Scale' }); })}
      </div>`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Financial Health', domain: 'Business Health', subtitle: 'Rasio profitabilitas, likuiditas, dan solvabilitas', actions: shared.studioButton('tpl-fin-health'), body: body }));
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
