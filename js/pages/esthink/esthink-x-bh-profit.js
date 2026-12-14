// Business Health — Profitability — port of HEAD:BusinessHealth.jsx (BhProfitability)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js. Add-on key matches React useAdvanced.
App.page('esthink-x-bh-profit', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var ADDON_KEY = 'atlasone_esthink_bh_advanced';
  var adv = false;
  try { adv = localStorage.getItem(ADDON_KEY) === '1'; } catch (e) { adv = false; }
  function setAdv(v) { adv = v; try { localStorage.setItem(ADDON_KEY, v ? '1' : '0'); } catch (e) { /* storage unavailable */ } render(); }

  function lockHtml() {
    return h`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px dashed var(--border-base);border-radius:8px;background:var(--bg-overlay)">
      ${App.icon('Lock', 16, { style: 'color:var(--text-300)' })}
      <div style="flex:1;font-size:12px;color:var(--text-200)">Bagian ini termasuk add-on <b>Business Health Advanced</b>. Hubungi Estrada untuk mengaktifkannya.</div>
      <button type="button" class="btn-sm-outline" data-action="bh-addon-enable">Simulasikan add-on aktif</button>
    </div>`;
  }

  function render() {
    if (disposed) return;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Gross profit margin', value: X.pct((X.BH_PL.revenue - X.BH_PL.cogs) / X.BH_PL.revenue * 100) })}
        ${ui.kpiCard({ label: 'EBITDA margin', value: X.pct(X.BH_PL.ebitda / X.BH_PL.revenue * 100), sub: 'ukuran non-IFRS' })}
        ${ui.kpiCard({ label: 'Net profit margin', value: X.pct(X.BH_PL.netIncome / X.BH_PL.revenue * 100) })}
      </div>
      ${ui.sectionCard({ title: 'Profit per site', sub: 'Pendapatan site − biaya langsung − alokasi biaya bersama · metode alokasi: proporsional pendapatan (v2)', body: h`
        ${!adv ? lockHtml() : h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${X.BH_SITES.map(function (x) {
            var profit = x.revenue - x.direct - x.shared;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${profit < 0 ? 'var(--down)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${x.site}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0;color:${profit < 0 ? 'var(--down)' : 'var(--text-100)'}">${X.rp(Math.abs(profit))}${profit < 0 ? ' rugi' : ''}</div>
              ${[['Pendapatan', x.revenue], ['Biaya langsung', x.direct], ['Alokasi bersama', x.shared]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>${kv[0]}</span><span style="font-family:var(--font-mono)">${X.rp(kv[1])}</span></div>`;
              })}
            </div>`;
          })}
        </div>`}
        ${adv ? h`<div style="margin-top:10px"><button type="button" class="btn-sm-ghost" data-action="bh-addon-disable">Kembalikan ke tanpa add-on</button></div>` : ''}` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Profitability', domain: 'Business Health', subtitle: 'Margin, profit per site, dan metode alokasi biaya bersama', actions: shared.studioButton('tpl-fin-health'), body: body }));
  }
  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="bh-addon-enable"]')) { setAdv(true); return; }
    if (e.target.closest && e.target.closest('[data-action="bh-addon-disable"]')) { setAdv(false); return; }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
