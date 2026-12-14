// Energi & Pendapatan Sewa — port of HEAD:src/screens/esthink/expansion/Building.jsx (BldEnergyRevenue)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bld-energy', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var F = X.BLD_FIN, noi = F.opRevenue - F.opex;
    var kwh = X.BLD_FLOORS.reduce(function (a, f) { return a + f.kwh; }, 0);
    var m2 = X.BLD_FLOORS.reduce(function (a, f) { return a + f.m2; }, 0);
    var waste = X.BLD_FLOORS.reduce(function (a, f) { return a + f.lowOccWasteKwh; }, 0);
    var body = h`
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:14px">
        ${ui.kpiCard({ label: 'EUI (hari ini)', value: (kwh / m2).toFixed(2).replace('.', ',') + ' kWh/m²', sub: X.num(kwh) + ' kWh · ' + X.num(m2) + ' m² terkondisi', icon: 'Zap', methodology: X.METH.eui })}
        ${ui.kpiCard({ label: 'Pemborosan zona sepi', value: X.num(waste) + ' kWh', sub: 'HVAC/lighting aktif saat okupansi rendah', tone: 'warn', icon: 'Zap' })}
        ${ui.kpiCard({ label: 'Sewa per m²', value: X.rp(F.rentRevenue / F.nlaLeased), sub: 'NLA tersewa ' + X.num(F.nlaLeased) + ' m²', icon: 'Coins', methodology: X.METH.rentM2 })}
        ${ui.kpiCard({ label: 'Leased occupancy', value: X.pct(F.nlaLeased / F.nlaTotal * 100), sub: 'NLA tersewa ÷ total NLA', icon: 'Receipt' })}
        ${ui.kpiCard({ label: 'OPEX per pengunjung', value: X.rp(F.opex / F.visitors), sub: X.num(F.visitors) + ' pengunjung' })}
        ${ui.kpiCard({ label: 'Collection rate', value: X.pct(F.collected / F.billed * 100), sub: 'tagihan diterima ÷ jatuh tempo', tone: 'warn' })}
        ${ui.kpiCard({ label: 'NOI', value: X.rp(noi), sub: X.rp(noi / F.nlaTotal) + ' per m² · tanpa bunga & penyusutan', tone: 'up', methodology: X.METH.noi })}
      </div>
      ${ui.sectionCard({ title: 'Pemborosan energi per lantai', sub: 'kWh saat okupansi di bawah ambang sementara HVAC/lighting aktif (pre-cooling terjadwal dikecualikan)', body: h`<div data-xbld-chart style="min-height:210px"></div>` })}
      ${ui.sectionCard({ title: 'Efisiensi chiller', sub: 'kW listrik ÷ refrigeration ton (kW/RT); lebih rendah lebih efisien', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
          ${X.BLD_CHILLERS.map(function (c) {
            var v = c.rt ? c.kw / c.rt : null;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${v == null ? 'var(--border-base)' : v > 0.75 ? 'var(--warn)' : 'var(--up)'}">
              <div style="display:flex;justify-content:space-between"><span style="font-size:12.5px;font-weight:600">${c.id}</span>${App.icon('Snowflake', 14, { style: 'color:var(--cyan)' })}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:6px">${v == null ? 'N/A' : v.toFixed(2).replace('.', ',') + ' kW/RT'}</div>
              <div style="font-size:10.5px;color:var(--text-300)">${v == null ? 'Chiller tidak beroperasi' : X.num(c.kw) + ' kW · ' + X.num(c.rt) + ' RT'}</div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Aging tunggakan tenant', sub: 'Nilai tunggakan per bucket umur. Entitas komersial saja.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${X.BLD_AGING.map(function (t) {
            var tot = t.b0 + t.b30 + t.b60 + t.b90;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${t.b90 ? 'var(--down)' : t.b60 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${t.tenant}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0 6px">${X.rp(tot)}</div>
              ${[['0–30', t.b0], ['31–60', t.b30], ['61–90', t.b60], ['> 90', t.b90]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>${kv[0]} hari</span><span style="font-family:var(--font-mono);color:${kv[1] && kv[0] === '> 90' ? 'var(--down)' : 'var(--text-100)'}">${kv[1] ? X.rp(kv[1]) : '—'}</span></div>`;
              })}
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Energi & Pendapatan Sewa', domain: 'Building', subtitle: 'EUI, pemborosan zona, efisiensi chiller, sewa per m², OPEX per pengunjung, collection, dan NOI · bulan berjalan', actions: shared.studioButton('tpl-bld-energi'), body: body }));
    // Per-bar colours via K1 distributed (React Cell: waste >100 red, else cyan).
    shared.mountChart(charts, el.querySelector('[data-xbld-chart]'), {
      type: 'bar', height: 210, legend: false,
      categories: X.BLD_FLOORS.map(function (f) { return f.floor; }),
      series: [{ name: 'kWh terbuang', data: X.BLD_FLOORS.map(function (f) { return f.lowOccWasteKwh; }) }],
      distributed: X.BLD_FLOORS.map(function (f) { return f.lowOccWasteKwh > 100 ? '#ef4444' : '#0ea5e9'; })
    }, function () { return disposed; });
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); };
});
