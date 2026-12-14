// Status Lini & K3 Live — port of HEAD:src/screens/esthink/expansion/Manufacturing.jsx (MfgLineLive)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-mfg-live', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var STATE = { RUN: ['Berjalan', 'var(--up)'], IDLE: ['Idle', 'var(--warn)'], DOWN: ['Down', 'var(--down)'] };

  function render() {
    if (disposed) return;
    var down = X.MFG_LINES.filter(function (l) { return l.state === 'DOWN'; }).length;
    var intrusions = X.MFG_LINES.reduce(function (a, l) { return a + l.intrusion; }, 0);
    var outTotal = X.MFG_LINES.reduce(function (a, l) { return a + l.output; }, 0);
    var tgtTotal = X.MFG_LINES.reduce(function (a, l) { return a + l.target; }, 0);
    var ppeValid = X.MFG_PPE_ZONES.reduce(function (a, z) { return a + z.valid; }, 0);
    var ppeOk = X.MFG_PPE_ZONES.reduce(function (a, z) { return a + z.ok; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data mesin dibaca dari PLC/MES lewat gateway read-only. ESTHINK tidak mengirim perintah ke mesin.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Lini down', value: down + ' / ' + X.MFG_LINES.length, tone: down ? 'down' : 'up', icon: 'Factory', freshnessSec: 20 })}
        ${ui.kpiCard({ label: 'Output vs target (shift)', value: X.pct(outTotal / tgtTotal * 100), sub: X.num(outTotal) + ' dari ' + X.num(tgtTotal) + ' unit', tone: 'warn', icon: 'Gauge' })}
        ${ui.kpiCard({ label: 'Kepatuhan APD', value: X.pct(ppeOk / ppeValid * 100), sub: X.num(ppeValid) + ' observasi valid', icon: 'HardHat', methodology: X.METH.ppe })}
        ${ui.kpiCard({ label: 'Intrusi zona bahaya', value: String(intrusions), sub: 'saat mesin aktif · tanpa identitas', tone: intrusions ? 'down' : 'up', icon: 'ShieldAlert' })}
      </div>
      ${ui.sectionCard({ title: 'Status lini', sub: 'State mesin dari PLC/MES, output terhadap target shift, dan cakupan operator', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${X.MFG_LINES.map(function (l) {
            var pair = STATE[l.state], lab = pair[0], col = pair[1], p = l.output / l.target * 100;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${col}">
              <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:12.5px;font-weight:600">${l.line}</span><span style="font-size:10px;font-weight:700;color:${col};text-transform:uppercase">${lab}</span></div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:8px">${X.num(l.output)}<span style="font-size:12px;color:var(--text-300)"> / ${X.num(l.target)}</span></div>
              <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:6px 0"><div style="width:${Math.min(100, p)}%;height:100%;background:${col}"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300)"><span>Operator ${l.operators}</span><span>APD ${l.ppe}%</span><span style="color:${l.intrusion ? 'var(--down)' : ''}">Intrusi ${l.intrusion}</span></div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Kepatuhan APD per zona', sub: 'Observasi patuh ÷ observasi valid. Agregat zona, tanpa identitas pekerja.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.MFG_PPE_ZONES.map(function (z) {
            var v = z.ok / z.valid * 100;
            return h`<div style="display:grid;grid-template-columns:160px 1fr 70px;gap:10px;align-items:center;font-size:12px">
              <span>${z.zone}</span>
              <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${v}%;height:100%;background:${v < 90 ? 'var(--warn)' : 'var(--up)'}"></div></div>
              <span style="font-family:var(--font-mono);text-align:right;font-weight:700">${X.pct(v)}</span>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Status Lini & K3 Live', domain: 'Manufacturing', subtitle: 'State mesin, output vs target, kepatuhan APD per zona, dan intrusi zona bahaya · Pabrik Cikarang', actions: shared.studioButton('tpl-mfg-mutu'), body: body }));
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
