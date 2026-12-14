// Efisiensi SDM & Tempat Tidur — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcEfficiency)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-hc-eff', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var W = X.HC_WARD;
    var claimTotal = X.HC_CLAIMS.reduce(function (a, c) { return a + c.diajukan; }, 0);
    var pendDisp = X.HC_CLAIMS.reduce(function (a, c) { return a + c.pending + c.dispute; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'BOR', value: X.pct(W.bor), sub: W.beds + ' TT · ideal 60–85%', tone: 'up', icon: 'BedDouble', methodology: X.METH.bor })}
        ${ui.kpiCard({ label: 'ALOS', value: String(W.alos).replace('.', ',') + ' hari', sub: 'n = ' + W.alosSample + ' pasien keluar', icon: 'BedDouble', methodology: X.METH.alos })}
        ${ui.kpiCard({ label: 'Discharge-to-bed-ready', value: String(W.dischargeDelayH).replace('.', ',') + ' jam', sub: 'median TT siap − instruksi pulang', tone: 'warn', quality: 'partial' })}
        ${ui.kpiCard({ label: 'Pendapatan per TT', value: X.rp(W.revPerBed), sub: 'bulan berjalan', icon: 'Wallet', methodology: X.METH.revPerBed })}
        ${ui.kpiCard({ label: 'Biaya SDM per pasien', value: X.rp(W.sdmPerPx), sub: 'agregat unit (HRIS)', icon: 'Users', methodology: X.METH.sdmPerPx })}
        ${ui.kpiCard({ label: 'Klaim pending + dispute', value: X.pct(pendDisp / claimTotal * 100), sub: X.rp(pendDisp) + ' dari ' + X.rp(claimTotal), tone: 'warn', icon: 'HeartPulse' })}
      </div>
      ${ui.sectionCard({ title: 'Rasio tenaga per pasien per shift', sub: 'Roster HRIS ÷ pasien per shift. Sinyal pendukung, bukan dasar penjadwalan otomatis.', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
          ${X.HC_STAFF.map(function (s) {
            var ratio = s.patients / s.staff;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${ratio > 6 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${s.unit}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-bottom:6px">Shift ${s.shift}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700">1 : ${ratio.toFixed(1).replace('.', ',')}</div>
              <div style="font-size:10.5px;color:var(--text-300)">${s.staff} staf · ${s.patients} pasien</div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Piutang klaim per penjamin', sub: 'Agregat tanpa identitas pasien', style: 'margin-top:14px', body: h`<div data-xhceff-chart style="min-height:220px"></div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Efisiensi SDM & Tempat Tidur', domain: 'Healthcare', subtitle: 'Biaya SDM per pasien, rasio tenaga, BOR/ALOS, pendapatan per TT, dan discharge delay', actions: shared.studioButton('tpl-hc-efisiensi'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-xhceff-chart]'), {
      type: 'bar', height: 220, legend: true, stacked: true,
      categories: X.HC_CLAIMS.map(function (c) { return c.payer; }),
      series: [
        { name: 'Dibayar', data: X.HC_CLAIMS.map(function (c) { return c.dibayar / 1e6; }) },
        { name: 'Pending', data: X.HC_CLAIMS.map(function (c) { return c.pending / 1e6; }) },
        { name: 'Dispute', data: X.HC_CLAIMS.map(function (c) { return c.dispute / 1e6; }) }
      ],
      colors: ['#10b981', '#f59e0b', '#ef4444'],
      yFormatter: function (v) { return v + ' jt'; }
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
