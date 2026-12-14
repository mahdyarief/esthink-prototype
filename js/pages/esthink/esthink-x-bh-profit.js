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

  // Metode alokasi biaya bersama (FR-Q07): transparan, berversi, disetujui Finance klien.
  var st = { method: 'v2' };
  function sitesWithMethod(method) {
    var pool = X.BH_SITES.reduce(function (a, x) { return a + x.shared; }, 0);
    var totRev = X.BH_SITES.reduce(function (a, x) { return a + x.revenue; }, 0);
    return X.BH_SITES.map(function (x) {
      var sharedAlloc = method === 'v1' ? pool / X.BH_SITES.length : (totRev > 0 ? pool * x.revenue / totRev : 0);
      return { site: x.site, revenue: x.revenue, direct: x.direct, shared: sharedAlloc, profit: x.revenue - x.direct - sharedAlloc };
    });
  }

  function lockHtml() {
    return h`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px dashed var(--border-base);border-radius:8px;background:var(--bg-overlay)">
      ${App.icon('Lock', 16, { style: 'color:var(--text-300)' })}
      <div style="flex:1;font-size:12px;color:var(--text-200)">Profit per site, metode alokasi, dan cek selisih konsolidasi termasuk add-on <b>Business Health Advanced</b>. Terkunci tanpa add-on aktif mengikuti status Module License — jalur upgrade: hubungi Estrada untuk mengaktifkan add-on.</div>
      <button type="button" class="btn-sm-outline" data-action="bh-addon-enable">Simulasikan add-on aktif</button>
    </div>`;
  }

  function render() {
    if (disposed) return;
    var P = X.BH_PL;
    var sites = sitesWithMethod(st.method);
    var totRev = sites.reduce(function (a, x) { return a + x.revenue; }, 0);
    var totDirect = sites.reduce(function (a, x) { return a + x.direct; }, 0);
    var totShared = sites.reduce(function (a, x) { return a + x.shared; }, 0);
    var totProfit = sites.reduce(function (a, x) { return a + x.profit; }, 0);
    var revDiff = totRev - P.revenue;
    var profitDiff = totProfit - P.netIncome;

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing.' })}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" aria-label="Status periode">
        <span class="badge badge-warn">Periode November 2026: Terbuka (parsial — bulan berjalan)</span>
        <span class="badge badge-up">Periode Oktober 2026: Tertutup</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-top:12px">
        ${ui.kpiCard({ label: 'Gross profit margin', value: P.revenue > 0 ? X.pct((P.revenue - P.cogs) / P.revenue * 100) : 'N/A', na: !(P.revenue > 0) })}
        ${ui.kpiCard({ label: 'EBITDA margin', value: P.revenue > 0 ? X.pct(P.ebitda / P.revenue * 100) : 'N/A', sub: 'ukuran non-IFRS', na: !(P.revenue > 0) })}
        ${ui.kpiCard({ label: 'Net profit margin', value: P.revenue > 0 ? X.pct(P.netIncome / P.revenue * 100) : 'N/A', na: !(P.revenue > 0) })}
      </div>
      ${ui.sectionCard({ title: 'Profit per site', sub: 'Pendapatan site − biaya langsung − alokasi biaya bersama. Metode alokasi, versi, dan cek selisih konsolidasi hanya tampil saat add-on Advanced aktif.', style: 'margin-top:14px', body: h`
        ${!adv ? lockHtml() : h`
        <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:12px">
          ${ui.field({ label: 'Metode alokasi biaya bersama', span: 1, hint: 'disetujui Finance klien (simulasi) untuk versi aktif', control: h`<select class="select" data-qp-method aria-label="Metode alokasi biaya bersama">${h`<option value="v2"${st.method === 'v2' ? ' selected' : ''}>v2 — proporsional pendapatan (aktif, disetujui Finance klien)</option><option value="v1"${st.method === 'v1' ? ' selected' : ''}>v1 — bagi rata per site (arsip, tidak disetujui)</option>`}</select>` })}
          <span class="badge ${st.method === 'v2' ? 'badge-up' : 'badge-unknown'}">Metode ${st.method} ${st.method === 'v2' ? '· aktif' : '· arsip'}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${sites.map(function (x) {
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${x.profit < 0 ? 'var(--down)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${x.site}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0;color:${x.profit < 0 ? 'var(--down)' : 'var(--text-100)'}">${X.rp(Math.abs(x.profit))}${x.profit < 0 ? ' rugi' : ''}</div>
              ${[['Pendapatan', x.revenue], ['Biaya langsung', x.direct], ['Alokasi bersama (' + st.method + ')', x.shared]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>${kv[0]}</span><span style="font-family:var(--font-mono)">${X.rp(kv[1])}</span></div>`;
              })}
            </div>`;
          })}
        </div>
        <div style="margin-top:14px;border:1px solid var(--border-base);border-radius:8px;padding:12px 14px">
          <div style="font-size:12.5px;font-weight:600;margin-bottom:8px">Cek selisih konsolidasi (Advanced saja)</div>
          <table class="table"><thead><tr><th>Pos</th><th style="text-align:right">Total site (Rp)</th><th style="text-align:right">Konsolidasi (Rp)</th><th style="text-align:right">Selisih</th></tr></thead>
          <tbody>
            <tr><td>Pendapatan</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(totRev)}</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(P.revenue)}</td><td style="text-align:right;font-family:var(--font-mono);color:${revDiff ? 'var(--warn)' : 'var(--up)'}">${revDiff ? (revDiff > 0 ? '+' : '−') + X.rp(Math.abs(revDiff)) : 'Rp 0 — sama'}</td></tr>
            <tr><td>Biaya langsung + alokasi bersama</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(totDirect + totShared)}</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(P.cogs + P.opex)}</td><td style="text-align:right;font-family:var(--font-mono);color:var(--text-200)">${(totDirect + totShared) - (P.cogs + P.opex) ? (totDirect + totShared > P.cogs + P.opex ? '+' : '−') + X.rp(Math.abs((totDirect + totShared) - (P.cogs + P.opex))) : 'Rp 0 — sama'}</td></tr>
            <tr><td><b>Profit site vs laba bersih konsolidasi</b></td><td style="text-align:right;font-family:var(--font-mono)"><b>${X.rp(totProfit)}</b></td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(P.netIncome)}</td><td style="text-align:right;font-family:var(--font-mono);color:${profitDiff ? 'var(--warn)' : 'var(--up)'}">${profitDiff ? (profitDiff > 0 ? '+' : '−') + X.rp(Math.abs(profitDiff)) : 'Rp 0 — sama'}</td></tr>
          </tbody></table>
          <div style="font-size:11px;color:var(--text-300);margin-top:8px">Target: total site = konsolidasi; selisih di atas ditampilkan apa adanya (simulasi). Selisih profit mencerminkan pos di luar definisi site (mis. bunga/pajak pada laba bersih) — bukan kesalahan hitung. Metode ${st.method}: ${st.method === 'v2' ? 'alokasi = total biaya bersama × (pendapatan site ÷ total pendapatan)' : 'alokasi = total biaya bersama ÷ jumlah site'}.</div>
        </div>`}
        ${adv ? h`<div style="margin-top:10px"><button type="button" class="btn-sm-ghost" data-action="bh-addon-disable">Kembalikan ke tanpa add-on</button></div>` : ''}` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Profitability', domain: 'Business Health', subtitle: 'Margin, profit per site, dan metode alokasi biaya bersama', actions: shared.studioButton('tpl-fin-health'), body: body }));
  }
  function onChange(e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-qp-method') != null) { st.method = t.value === 'v1' ? 'v1' : 'v2'; render(); }
  }
  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="bh-addon-enable"]')) { setAdv(true); if (adv) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbh-addon' })); return; }
    if (e.target.closest && e.target.closest('[data-action="bh-addon-disable"]')) { setAdv(false); return; }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
