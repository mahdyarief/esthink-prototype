// OEE & Biaya Downtime — port of HEAD:src/screens/esthink/expansion/Manufacturing.jsx (MfgOee)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-mfg-oee', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var rows = X.MFG_LINES.map(function (l) { return { l: l, o: X.oeeOf(l) }; });
    var plantOee = rows.reduce(function (a, r) { return a + r.o.oee; }, 0) / rows.length;
    var lostCost = X.MFG_LINES.reduce(function (a, l) { return a + Math.max(0, l.target - l.output) * l.margin; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data mesin dibaca dari PLC/MES lewat gateway read-only. ESTHINK tidak mengirim perintah ke mesin.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'OEE plant (rata-rata lini)', value: X.pct(plantOee * 100), icon: 'Gauge', methodology: X.METH.oee })}
        ${ui.kpiCard({ label: 'Unplanned downtime', value: X.MFG_PARETO.reduce(function (a, p) { return a + p.min; }, 0) + ' mnt', sub: 'hari ini, semua lini', tone: 'warn', icon: 'Timer' })}
        ${ui.kpiCard({ label: 'Estimasi biaya downtime', value: X.rp(lostCost), sub: 'output hilang × kontribusi margin', tone: 'down', icon: 'Coins', methodology: X.METH.dtCost })}
      </div>
      ${ui.sectionCard({ title: 'OEE per lini', sub: 'Availability × Performance × Quality', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${rows.map(function (r) {
            var l = r.l, o = r.o;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${o.oee < 0.6 ? 'var(--down)' : o.oee < 0.75 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${l.line}</div>
              <div style="font-family:var(--font-mono);font-size:22px;font-weight:700;margin:6px 0">${X.pct(o.oee * 100)}</div>
              ${[['Availability', o.A], ['Performance', o.P], ['Quality', o.Q]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>${kv[0]}</span><span style="font-family:var(--font-mono);color:var(--text-100)">${X.pct(kv[1] * 100)}</span></div>`;
              })}
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Pareto penyebab downtime', sub: 'Kode alasan dari MES atau catatan tindakan (menit, hari ini)', style: 'margin-top:14px', body: h`<div data-xmfgoee-chart style="min-height:220px"></div>` })}
      ${ui.sectionCard({ title: 'Keandalan lini (30 hari)', sub: 'MTBF dan MTTR; minimal 3 kegagalan, kurang dari itu N/A', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${X.MFG_RELIABILITY.map(function (r) {
            var ok = r.failures >= 3;
            return h`<div class="card" style="padding:12px 14px">
              <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">${r.line}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <div><div style="font-size:10px;color:var(--text-300)">MTBF</div><div style="font-family:var(--font-mono);font-size:16px;font-weight:700">${ok ? (r.runH / r.failures).toFixed(1).replace('.', ',') + ' j' : 'N/A'}</div></div>
                <div><div style="font-size:10px;color:var(--text-300)">MTTR</div><div style="font-family:var(--font-mono);font-size:16px;font-weight:700">${ok ? (r.repairH / r.failures).toFixed(1).replace('.', ',') + ' j' : 'N/A'}</div></div>
              </div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">${r.failures} kegagalan${ok ? '' : ' · di bawah minimum 3 event'}</div>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'OEE & Biaya Downtime', domain: 'Manufacturing', subtitle: 'OEE per komponen (ISO 22400-2), pareto downtime, MTBF/MTTR, dan estimasi biaya downtime', actions: shared.studioButton('tpl-mfg-oee'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-xmfgoee-chart]'), {
      type: 'bar', height: 220, legend: false, horizontal: true,
      categories: X.MFG_PARETO.map(function (p) { return p.reason; }),
      series: [{ name: 'Menit', data: X.MFG_PARETO.map(function (p) { return p.min; }) }],
      colors: ['#f59e0b']
    }, function () { return disposed; });
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); };
});
