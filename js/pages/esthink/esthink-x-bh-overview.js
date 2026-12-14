// Business Health — Overview — port of HEAD:BusinessHealth.jsx (BhOverview)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bh-overview', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  // Bobot pratinjau lokal (simulasi). Diubah hanya di sesi ini; tidak disetujui CFO di sini.
  var weights = X.BH_COMPONENTS.map(function (c) { return { key: c.key, label: c.label, weight: c.weight, score: c.score }; });
  var approved = null; // {weights, total, score, band} setelah "disetujui" simulasi oleh CFO klien
  var previewMsg = '';
  var weightsTouched = false;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function calc(list) {
    var total = list.reduce(function (a, c) { return a + (Number(c.weight) || 0); }, 0);
    var score = Math.round(list.reduce(function (a, c) { return a + (Number(c.weight) || 0) * c.score; }, 0) / 100);
    return { total: total, score: score, band: X.healthBand(score) };
  }
  function fmtBand(b) { return b[0] + ' · skor ' + b[2]; }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var cur = calc(weights);
    var s = cur.score, bandPair = cur.band, band = bandPair[0], tone = bandPair[1];
    var gpm = (X.BH_PL.revenue - X.BH_PL.cogs) / X.BH_PL.revenue * 100;
    var revGrowth = (X.BH_PL.revenue / X.BH_PL.prevRevenue - 1) * 100;
    var netGrowth = (X.BH_PL.netIncome / X.BH_PL.prevNet - 1) * 100;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.' })}
      <div style="display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:14px;margin:14px 0">
        ${ui.sectionCard({ title: 'Skor kesehatan bisnis', sub: 'Bobot disetujui CFO klien', body: h`
          <div style="text-align:center;padding:6px 0 10px">
            <div style="font-family:var(--font-mono);font-size:46px;font-weight:700;color:var(--${tone})" data-bh-score>${s}</div>
            <div style="font-size:12px;font-weight:700;color:var(--${tone});text-transform:uppercase" data-bh-band>${band}</div>
            ${approved ? h`<div style="font-size:11px;color:var(--text-300);margin-top:4px" data-bh-approved-note>Bobot yang disetujui: total ${approved.total}% · skor ${approved.score} · ${approved.band[0]} (simulasi persetujuan CFO klien)</div>` : h`<div style="font-size:11px;color:var(--text-300);margin-top:4px" data-bh-approved-note>Bobot saat ini adalah bobot awal contoh; perubahan pratinjau di bawah belum disetujui CFO klien.</div>`}
          </div>
          <div style="display:grid;gap:6px">
            ${weights.map(function (c) {
              return h`<div style="display:grid;grid-template-columns:1fr 40px 36px;gap:8px;align-items:center;font-size:11.5px"><span>${esc(c.label)}</span><span style="color:var(--text-300);text-align:right">${c.weight}%</span><span style="font-family:var(--font-mono);font-weight:700;text-align:right;color:var(--${X.healthBand(c.score)[1]})">${c.score}</span></div>`;
            })}
          </div>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:8px">Sehat ≥ 70 · Waspada 50–69 · Kritis &lt; 50. Bukan rating kredit.</div>` })}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-content:start">
          ${ui.kpiCard({ label: 'Pendapatan (MTD)', value: X.rp(X.BH_PL.revenue), sub: (revGrowth >= 0 ? '▲' : '▼') + ' ' + X.pct(Math.abs(revGrowth)) + ' vs Okt', tone: revGrowth >= 0 ? 'up' : 'down', icon: 'TrendingUp', methodology: X.METH.health })}
          ${ui.kpiCard({ label: 'Laba bersih', value: X.rp(X.BH_PL.netIncome), sub: (netGrowth >= 0 ? '▲' : '▼') + ' ' + X.pct(Math.abs(netGrowth)) + ' vs Okt', tone: netGrowth >= 0 ? 'up' : 'down' })}
          ${ui.kpiCard({ label: 'Gross profit margin', value: X.pct(gpm), sub: 'laba kotor ÷ pendapatan' })}
          ${ui.kpiCard({ label: 'Arus kas operasional', value: X.rp(X.BH_CASH.ocf), sub: 'kas bersih aktivitas operasi', icon: 'Wallet' })}
          <div style="grid-column:1 / -1">
            ${ui.sectionCard({ title: 'Tren pendapatan & biaya (Rp M)', sub: '6 bulan terakhir', body: h`<div data-xbh-chart style="min-height:180px"></div>` })}
          </div>
        </div>
      </div>
      ${ui.sectionCard({ title: 'Bobot komponen skor — pratinjau (simulasi)', sub: 'Total bobot harus tepat 100% sebelum dapat disetujui. Pratinjau tidak mengubah bobot resmi; persetujuan CFO klien adalah langkah terpisah di bawah.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px" data-bh-weights>
          <div style="display:grid;gap:8px">
            ${weights.map(function (c, i) {
              return h`<div style="display:grid;grid-template-columns:1fr 150px 150px;gap:10px;align-items:center" data-bh-weight-row>
                <span>${esc(c.label)}</span>
                <label>Bobot %<input type="number" min="0" max="100" step="1" class="input" style="width:110px" value="${c.weight}" data-bh-weight="${i}" aria-label="Bobot ${esc(c.label)} persen"></label>
                <span style="color:var(--text-300);font-size:11.5px">Kontribusi skor: <strong style="font-family:var(--font-mono);color:var(--text-100)">${((Number(c.weight) || 0) * c.score / 100).toFixed(1).replace('.', ',')}</strong></span>
              </div>`;
            })}
          </div>
          <div aria-live="polite" data-bh-weight-verdict>
            Total bobot: <strong>${cur.total}%</strong>
            ${cur.total === 100 ? h`<span class="badge badge-up">Tepat 100% — dapat diajukan untuk persetujuan CFO klien</span>` : h`<span class="badge badge-warn">Harus 100% (sekarang ${cur.total}%) — persetujuan tidak tersedia</span>`}
            <span style="color:var(--text-300)">Pratinjau skor dengan bobot ini: <strong style="font-family:var(--font-mono)">${cur.score}</strong> · ${fmtBand(cur.band)}${weightsTouched ? ' (pratinjau, belum disetujui)' : ''}</span>
          </div>
          ${previewMsg ? h`<div role="status" data-bh-preview-msg style="color:var(--text-200)">${esc(previewMsg)}</div>` : ''}
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn-sm-outline" data-bh-weight-reset>Kembalikan ke bobot awal contoh</button>
            <button type="button" class="btn-sm" data-bh-cfo-approve${cur.total === 100 ? '' : ' disabled'}>Setujui bobot ini (simulasi CFO klien)</button>
          </div>
          <div style="color:var(--text-300);font-size:11.5px">Pratinjau di halaman ini tidak menyetujui apa pun dan tidak mengubah skor resmi di sistem akuntansi. Tombol persetujuan hanya menandai simulasi persetujuan CFO klien pada sesi ini; skor yang ditampilkan tetap mengikuti bobot pratinjau.</div>
        </div>` })}
      ${ui.sectionCard({ title: 'Kinerja per site', sub: 'Pendapatan dan margin langsung per site (sebelum alokasi biaya bersama)', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${X.BH_SITES.map(function (x) {
            var m = (x.revenue - x.direct) / x.revenue * 100;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${m < 10 ? 'var(--warn)' : 'var(--up)'}" data-bh-site="${esc(x.site)}">
              <div style="font-size:12.5px;font-weight:600">${esc(x.site)}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0">${X.rp(x.revenue)}</div>
              <div style="font-size:11.5px;color:var(--text-300)">Margin langsung ${X.pct(m)}</div>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Overview', domain: 'Business Health', subtitle: 'Skor kesehatan bisnis dengan bobot komponen, KPI dibanding bulan lalu, tren pendapatan & biaya, dan kinerja per site', actions: shared.studioButton('tpl-fin-health'), body: body }));
    var trend = X.BH_TREND && X.BH_TREND.length ? X.BH_TREND : [];
    shared.mountChart(charts, el.querySelector('[data-xbh-chart]'), {
      type: 'line', height: 180, legend: true,
      categories: trend.map(function (t) { return t.m; }),
      series: [
        { name: 'Pendapatan', data: trend.map(function (t) { return t.rev; }) },
        { name: 'Biaya', data: trend.map(function (t) { return t.cost; }) }
      ],
      colors: ['#0ea5e9', '#f59e0b']
    }, function () { return disposed; });
  }
  function onInput(e) {
    if (!e.target.closest) return;
    var inp = e.target.closest('[data-bh-weight]');
    if (!inp) return;
    var i = Number(inp.getAttribute('data-bh-weight'));
    var v = parseFloat(String(inp.value).replace(',', '.'));
    weights[i].weight = isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0;
    weightsTouched = true;
    // Perbarui tanpa render ulang agar fokus input tidak hilang.
    renderWeightsOnly();
  }
  function renderWeightsOnly() {
    var host = el.querySelector('[data-bh-weights]');
    if (!host) { render(); return; }
    // Render ulang halaman, lalu fokuskan kembali input yang sama.
    var idx = weights.findIndex(function (c, i) { return document.activeElement === el.querySelector('[data-bh-weight="' + i + '"]'); });
    render();
    if (idx >= 0) { var n = el.querySelector('[data-bh-weight="' + idx + '"]'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) {} } }
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); return; }
    if (e.target.closest && e.target.closest('[data-bh-weight-reset]')) {
      weights = X.BH_COMPONENTS.map(function (c) { return { key: c.key, label: c.label, weight: c.weight, score: c.score }; });
      weightsTouched = false; previewMsg = 'Pratinjau dikembalikan ke bobot awal contoh (simulasi).'; render(); return;
    }
    if (e.target.closest && e.target.closest('[data-bh-cfo-approve]')) {
      var cur = calc(weights);
      if (cur.total !== 100) { previewMsg = 'Belum dapat disetujui: total bobot harus tepat 100% (sekarang ' + cur.total + '%).'; render(); return; }
      approved = { weights: weights.map(function (c) { return c.weight; }), total: cur.total, score: cur.score, band: cur.band };
      previewMsg = 'Simulasi: bobot ditandai disetujui CFO klien pada sesi ini — skor ' + cur.score + ' · ' + cur.band[0] + '. Tidak mengubah sistem akuntansi.';
      logLocal('Persetujuan CFO disimulasikan pada sesi ini (total bobot ' + cur.total + '%)');
      render();
    }
  }
  var localTrail = [];
  function logLocal(t) { localTrail.push(t); }
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick); render();
  return function () {
    disposed = true; shared.destroyCharts(charts);
    el.removeEventListener('input', onInput); el.removeEventListener('click', onClick);
  };
});
