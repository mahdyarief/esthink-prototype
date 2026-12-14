// Package AI Analytics — port of HEAD:src/screens/AnalyticsPackages.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/aiPackages.js (TIERS, ANALYSIS_BY_KEY, loadTier, saveTier).
App.page('ai-packages', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var Lib;
  try { Lib = await App.lib('lib/aiPackages.js'); } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var st = { tier: Lib.loadTier(tenantId) };

  function render() {
    var cards = Lib.TIERS.map(function (t) {
      var active = st.tier === t.key;
      var analyses = t.analyses.map(function (k) {
        var a = Lib.ANALYSIS_BY_KEY[k];
        return h`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span style="font-size:12px;color:var(--text-200)">${a.name}</span><span style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);background:var(--bg-overlay);border:1px solid var(--border-dim);padding:1px 6px;border-radius:4px">${a.window}</span></div>`;
      });
      var badge = active
        ? h`<span class="badge badge-cyan" style="font-size:9px">${icon('Check', 9)} Aktif</span>`
        : h`<span style="font-size:10px;color:var(--text-300)">Pilih</span>`;
      return h`<div data-action="ai-package-pick" data-tier="${t.key}" role="button" tabindex="0" aria-pressed="${active ? 'true' : 'false'}" class="card p-[15px] gap-0" style="cursor:pointer;border:1px solid ${active ? 'var(--cyan)' : 'var(--border-dim)'};box-shadow:${active ? '0 0 0 2px var(--cyan-dim)' : 'var(--shadow-md)'}"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px"><div style="display:flex;align-items:center;gap:8px">${icon('Brain', 15, { style: 'color:var(--cyan)' })}<span style="font-size:14px;font-weight:700;color:var(--text-100)">${t.name}</span></div>${badge}</div><div style="font-size:11.5px;color:var(--text-300);margin-bottom:10px;line-height:1.5">${t.desc}</div><div style="font-size:10px;color:var(--text-300);margin-bottom:6px;text-transform:uppercase;letter-spacing:.06em">Jenis Analisa (${t.analyses.length})</div><div style="display:flex;flex-direction:column;gap:6px">${analyses}</div></div>`;
    });
    el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Package AI Analytics</h1><div class="page-sub">Pilih tier package — menentukan jenis analisa yang aktif di menu AI &amp; Analytics (per tenant)</div></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">${cards}</div><div style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:11.5px;color:var(--text-300)">${icon('Brain', 13, { style: 'color:var(--cyan)' })} Anomali di menu AI &amp; Analytics hanya menampilkan jenis analisa dari tier aktif.</div></div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="ai-package-pick"]') : null;
    if (!t) return;
    st.tier = t.getAttribute('data-tier'); Lib.saveTier(tenantId, st.tier); render();
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest ? e.target.closest('[data-action="ai-package-pick"]') : null;
    if (!t) return;
    e.preventDefault();
    st.tier = t.getAttribute('data-tier'); Lib.saveTier(tenantId, st.tier); render();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); };
});
