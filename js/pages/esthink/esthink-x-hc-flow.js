// Alur Pasien — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcFlow)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-hc-flow', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;

  function render() {
    if (disposed) return;
    var late = X.HC_FLOW.filter(function (s) { return s.median > s.target; });
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: h`Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual.` })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Length of visit (median)', value: X.HC_LOV.median + ' mnt', sub: 'P90 ' + X.HC_LOV.p90 + ' mnt', icon: 'Clock', methodology: { formula: 'Keluar − registrasi per encounter key', coverage: 'Encounter dengan timestamp lengkap', freshness: 'Agregat 15 menit', caveat: 'Tahap tanpa timestamp ditandai incomplete.' } })}
        ${ui.kpiCard({ label: 'Tahap terlambat', value: String(late.length), sub: 'median di atas target tahap', tone: late.length ? 'warn' : 'up' })}
        ${ui.kpiCard({ label: 'Encounter incomplete', value: X.HC_LOV.incomplete + '%', sub: 'tahap tanpa timestamp', tone: 'warn', quality: 'partial' })}
      </div>
      ${ui.sectionCard({ title: 'Waktu per tahap alur', sub: 'Median menit per tahap dibandingkan target tahap', body: h`
        <div style="display:grid;gap:10px">
          ${X.HC_FLOW.map(function (s, i) {
            var isLate = s.median > s.target, w = Math.min(100, s.median / 45 * 100);
            return h`<div style="display:grid;grid-template-columns:28px 1fr 90px;gap:10px;align-items:center">
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)">${i + 1}</span>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-100)">${s.stage}</span><span style="color:var(--text-300)">target ${s.target} mnt</span></div>
                <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${w}%;height:100%;background:${isLate ? 'var(--warn)' : 'var(--cyan)'};border-radius:4px"></div></div>
              </div>
              <span style="font-family:var(--font-mono);font-size:14px;font-weight:700;text-align:right;color:${isLate ? 'var(--warn)' : 'var(--text-100)'}">${s.median} mnt</span>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Alur Pasien', domain: 'Healthcare', subtitle: 'Waktu per tahap, length of visit, dan tahap yang terlambat (rawat jalan)', actions: shared.studioButton('tpl-hc-antrean'), body: body }));
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
