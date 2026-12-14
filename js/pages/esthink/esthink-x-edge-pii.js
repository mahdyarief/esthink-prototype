// PII Policy — port of HEAD:src/screens/esthink/expansion/EdgeCompliance.jsx (PiiPolicy)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-edge-pii', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  function badge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }

  function render() {
    if (disposed) return;
    var failed = X.PII_FIELDS.filter(function (f) { return f.test.indexOf('Lulus') !== 0; }).length;
    var quarantined = X.PII_QUARANTINE.reduce(function (a, q) { return a + q.records; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Baseline regulasi: UU 27/2022 PDP dan PMK 24/2022 RME. Record yang gagal di-scrub tidak masuk analitik dan dikarantina (ADR-30).' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Field diatur', value: String(X.PII_FIELDS.length), icon: 'ShieldCheck' })}
        ${ui.kpiCard({ label: 'Uji gagal', value: String(failed), tone: failed ? 'warn' : 'up', sub: 'perlu perbaikan aturan' })}
        ${ui.kpiCard({ label: 'Record dikarantina', value: String(quarantined), tone: quarantined ? 'warn' : 'up', sub: '7 hari terakhir' })}
      </div>
      ${ui.sectionCard({ title: 'Aturan per field', sub: 'Metode scrub dan hasil uji terakhir', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${X.PII_FIELDS.map(function (f) {
            var ok = f.test.indexOf('Lulus') === 0;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${ok ? 'var(--up)' : 'var(--warn)'}">
              <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:12.5px;font-weight:600">${f.field}</span>${badge(ok, f.test)}</div>
              <div style="font-size:11.5px;color:var(--text-200);margin-top:6px">${f.method}</div>
              <div style="font-size:11px;color:var(--text-300);margin-top:4px">Contoh hasil: <span style="font-family:var(--font-mono)">${f.sample}</span></div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Karantina', sub: 'Record yang ditahan karena gagal de-identifikasi', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.PII_QUARANTINE.map(function (q) {
            return h`<div class="card" style="padding:10px 14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;border-left:3px solid var(--warn)">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${q.at}</span>
              <span style="font-size:12px;flex:1">${q.reason}</span>
              <span style="font-size:11.5px;color:var(--text-300)">${q.source} · ${q.records} record</span>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'PII Policy', domain: 'Edge & Compliance', subtitle: 'Aturan de-identifikasi field di connector SIMRS, hasil uji, dan record yang dikarantina', body: body }));
  }
  render();
  return function () { disposed = true; };
});
