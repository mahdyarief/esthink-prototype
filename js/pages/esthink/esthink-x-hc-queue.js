// Antrean & Okupansi Unit — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcQueue)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js (studio button/chart tracking).
App.page('esthink-x-hc-queue', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [], site = '';

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var rows = X.HC_POLI.filter(function (p) { return !site || p.site === site; });
    var over = rows.filter(function (p) { return p.median > 60; }).length;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Poli melewati target', value: over + ' / ' + rows.length, sub: 'median tunggu > 60 menit', tone: over ? 'warn' : 'up', icon: 'Clock', methodology: X.METH.waitOpd })}
        ${ui.kpiCard({ label: 'Tunggu obat jadi', value: X.HC_PHARMACY.jadi.median + ' mnt', sub: 'target ≤ ' + X.HC_PHARMACY.jadi.target + ' mnt', tone: 'up', icon: 'Pill', methodology: X.METH.pharmacy })}
        ${ui.kpiCard({ label: 'Tunggu obat racikan', value: X.HC_PHARMACY.racikan.median + ' mnt', sub: 'target ≤ ' + X.HC_PHARMACY.racikan.target + ' mnt', tone: 'warn', icon: 'Pill', methodology: X.METH.pharmacy })}
        ${ui.kpiCard({ label: 'Waktu tanggap IGD', value: String(X.HC_IGD.median).replace('.', ',') + ' mnt', sub: 'target ≤ ' + X.HC_IGD.target + ' mnt · ' + X.HC_IGD.visitsToday + ' kunjungan hari ini', tone: 'up', icon: 'Siren', methodology: X.METH.igd })}
      </div>
      ${ui.sectionCard({ title: 'Waktu tunggu rawat jalan per poli', sub: 'Median dan P90 (menit). Garis = target SPM 60 menit [PROPOSED].', body: h`<div data-xhc-chart style="min-height:240px"></div>` })}
      ${ui.sectionCard({ title: 'Antrean live & okupansi ruang tunggu', sub: 'Hitungan antrean dari SIMRS atau metadata Vision per service point', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${rows.map(function (p) {
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${p.median > 60 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600;color:var(--text-100)">${p.poli}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">${p.site}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <div><div style="font-size:10px;color:var(--text-300)">Antrean</div><div style="font-family:var(--font-mono);font-size:18px;font-weight:700">${p.queue}</div></div>
                <div><div style="font-size:10px;color:var(--text-300)">Ruang tunggu</div><div style="font-family:var(--font-mono);font-size:18px;font-weight:700;color:${p.waitRoom > 85 ? 'var(--down)' : 'var(--text-100)'}">${p.waitRoom}%</div></div>
              </div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:8px">Sumber: ${p.source} · ${p.measured ? 'terukur' : 'proxy'}</div>
            </div>`;
          })}
        </div>` })}`;
    var actions = h`<select aria-label="Pilih site" class="select" style="width:auto;min-width:200px" data-xhc-site>
      <option value="">Semua site</option>
      ${X.HC_SITES.map(function (s) { return h`<option${site === s ? ' selected' : ''}>${s}</option>`; })}
    </select>${shared.studioButton('tpl-hc-antrean')}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Antrean & Okupansi Unit', domain: 'Healthcare', subtitle: 'Waktu tunggu per poli dibandingkan SPM RS, antrean live, dan okupansi ruang tunggu', actions: actions, body: body }));
    // Target SPM 60 via K1 annotations (React ReferenceLine y=60).
    shared.mountChart(charts, el.querySelector('[data-xhc-chart]'), {
      type: 'bar', height: 240, legend: true,
      categories: rows.map(function (r) { return r.poli; }),
      series: [
        { name: 'Median', data: rows.map(function (r) { return r.median; }) },
        { name: 'P90', data: rows.map(function (r) { return r.p90; }) }
      ],
      colors: ['#0ea5e9', '#c4b5fd'],
      annotations: { y: [{ value: 60, label: 'Target SPM 60', color: '#ef4444' }] }
    }, function () { return disposed; });
  }
  function onChange(e) {
    if (e.target.closest && e.target.closest('[data-xhc-site]')) { site = e.target.value; render(); }
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  render();
  return function () {
    disposed = true; shared.destroyCharts(charts);
    el.removeEventListener('change', onChange); el.removeEventListener('click', onClick);
  };
});
