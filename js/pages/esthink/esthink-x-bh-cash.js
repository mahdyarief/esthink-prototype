// Business Health — Cash & Working Capital — port of HEAD:BusinessHealth.jsx (BhCash)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bh-cash', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  function ratio(v, dp) { return v == null || isNaN(v) ? 'N/A' : v.toFixed(dp == null ? 2 : dp).replace('.', ','); }
  function div(a, b) { return b > 0 ? a / b : null; }

  // Tren kas simulasi 6 bulan (Rp M) konsisten dekat OCF berjalan.
  var CASH_TREND = [8.1, 8.6, 8.9, 9.2, 9.6, 10.2];
  var TREND_MON = X.BH_TREND.map(function (t) { return t.m; });
  // Estimasi dampak pergeseran bucket (simulasi lokal, FR-Q09): nilai kas terikat per hari CCC.
  var SHIFT_ACTIONS = {
    ar: 'Prioritaskan penagihan bucket 61+ hari; tawarkan syarat bayar lebih cepat ke pelanggan besar (tanpa data pribadi individu).',
    ap: 'Jadwalkan pembayaran bucket mendesak; negosiasikan termin lebih panjang (tanpa data pribadi individu).'
  };

  var st = { partial: true, days: X.BH_CASH.days || 30, shiftPct: 10, shiftKind: 'ar' };

  function cloneAging(kind) { return X.BH_AGING[kind].map(function (r) { return { b: r.b, v: r.v }; }); }
  function shifted(kind) {
    var rows = cloneAging(kind), p = Math.min(90, Math.max(0, Number(st.shiftPct) || 0)) / 100;
    var moved = 0;
    for (var i = 0; i < rows.length - 1; i++) { var m = Math.round(rows[i].v * p); rows[i].v -= m; rows[i + 1].v += m; moved += m; }
    return { rows: rows, moved: moved };
  }

  var DICT = [
    ['Arus kas operasional (OCF)', 'Kas bersih dari aktivitas operasi.', 'Kas masuk operasi − kas keluar operasi', 'Laporan arus kas — aktivitas operasi (akuntansi)', 'v3'],
    ['Cash conversion ratio', 'Kemampuan laba bersih menjadi kas operasi.', 'OCF ÷ Laba bersih', 'Arus kas operasi; Laba bersih (Penjualan; beban)', 'v3'],
    ['DSO', 'Rata-rata hari penagihan piutang.', 'Piutang rata-rata ÷ Pendapatan kredit × hari', 'Piutang usaha (1-xxxx); Pendapatan kredit', 'v3'],
    ['DIO', 'Rata-rata hari persediaan terikat.', 'Persediaan ÷ HPP × hari', 'Persediaan (1-2xxx); Harga Pokok Penjualan (5-xxxx)', 'v3'],
    ['DPO', 'Rata-rata hari pembayaran utang.', 'Utang usaha rata-rata ÷ HPP × hari', 'Utang usaha (2-xxxx); Harga Pokok Penjualan', 'v3'],
    ['Cash conversion cycle', 'Hari kas terikat dalam siklus operasi.', 'DSO + DIO − DPO', 'Indikator turunan dari DSO/DIO/DPO', 'v3']
  ];

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var B = X.BH_BS, d = Number(st.days) || 0;
    var dso = div(B.arAvg, B.creditRevenue) == null ? null : B.arAvg / B.creditRevenue * d;
    var dio = div(B.inventory, X.BH_PL.cogs) == null ? null : B.inventory / X.BH_PL.cogs * d;
    var dpo = div(B.apAvg, X.BH_PL.cogs) == null ? null : B.apAvg / X.BH_PL.cogs * d;
    var ccc = (dso == null || dio == null || dpo == null) ? null : dso + dio - dpo;
    var ccr = X.BH_PL.netIncome > 0 ? X.BH_CASH.ocf / X.BH_PL.netIncome : null;
    var sh = shifted(st.shiftKind);
    var last = sh.rows[sh.rows.length - 1], first = cloneAging(st.shiftKind)[0];
    var kindLabel = st.shiftKind === 'ar' ? 'Piutang (AR)' : 'Utang (AP)';
    var alertOn = sh.moved > 0 && (st.shiftPct >= 25 || last.v > (cloneAging(st.shiftKind)[sh.rows.length - 1].v || 0));

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Tren kas konsisten dengan laporan arus kas; OCF ditampilkan pada periode yang sama — periode parsial diberi label eksplisit.' })}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" aria-label="Status periode">
        <span class="badge badge-warn">Periode November 2026: Terbuka${st.partial ? ' — parsial (bulan belum penuh)' : ''}</span>
        <span class="badge badge-up">Periode Oktober 2026: Tertutup</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:12px">
        ${ui.kpiCard({ label: 'Arus kas operasional', value: X.rp(X.BH_CASH.ocf), sub: st.partial ? 'periode parsial — label estimasi untuk proyeksi bulan penuh' : 'periode penuh', icon: 'Wallet' })}
        ${ui.kpiCard({ label: 'Cash conversion ratio', value: ccr == null ? 'N/A' : ratio(ccr), sub: 'arus kas operasional ÷ laba bersih', na: ccr == null })}
        ${ui.kpiCard({ label: 'DSO', value: dso == null ? 'N/A' : Math.round(dso) + ' hari', sub: 'piutang ÷ pendapatan kredit × hari', na: dso == null })}
        ${ui.kpiCard({ label: 'DIO', value: dio == null ? 'N/A' : Math.round(dio) + ' hari', sub: 'persediaan ÷ HPP × hari', na: dio == null })}
        ${ui.kpiCard({ label: 'DPO', value: dpo == null ? 'N/A' : Math.round(dpo) + ' hari', sub: 'utang usaha ÷ HPP × hari', na: dpo == null })}
        ${ui.kpiCard({ label: 'Cash conversion cycle', value: ccc == null ? 'N/A' : Math.round(ccc) + ' hari', sub: 'DSO + DIO − DPO', tone: 'warn', na: ccc == null })}
      </div>

      ${ui.sectionCard({ title: 'Tren arus kas operasional', sub: '6 bulan terakhir (simulasi, konsisten dengan laporan arus kas). Label parsial: bulan berjalan November 2026.' + (st.partial ? ' Periode parsial.' : ''), style: 'margin-top:14px', body: h`
        <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:10px">
          ${ui.field({ label: 'Hari dalam periode (untuk DSO/DIO/DPO)', span: 1, control: h`<input type="number" min="0" class="input" data-qc-days aria-label="Hari dalam periode" value="${d || ''}">` })}
          ${ui.field({ label: 'Periode parsial', span: 1, hint: 'centang bila bulan belum penuh', control: h`<input type="checkbox" data-qc-partial aria-label="Periode parsial"${st.partial ? ' checked' : ''} style="width:18px;height:18px;margin-top:6px">` })}
        </div>
        <div data-qc-trend style="min-height:190px"></div>
        <div style="font-size:11px;color:var(--text-300)">OCF bulan terakhir pada tren ≈ ${X.rp(CASH_TREND[CASH_TREND.length - 1] * 1e9)}; angka KPI di atas dari laporan arus kas akuntansi (${X.rp(X.BH_CASH.ocf)}). Penyebut 0 → N/A.</div>` })}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-top:14px">
        ${ui.sectionCard({ title: 'Aging piutang (AR)', sub: 'Nilai per bucket umur', body: h`<div data-qc-ar style="min-height:180px"></div>` })}
        ${ui.sectionCard({ title: 'Aging utang (AP)', sub: 'Nilai per bucket umur', body: h`<div data-qc-ap style="min-height:180px"></div>` })}
      </div>

      ${ui.sectionCard({ title: 'Simulasi pergeseran bucket aging', sub: 'Estimasi dampak lokal: geser sebagian nilai ke bucket lebih tua. Bukan perubahan data akuntansi. Alert muncul bila pergeseran ≥25% atau bucket >90 hari bertambah.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Jenis aging', span: 1, control: h`<select class="select" data-qc-shift-kind aria-label="Jenis aging">${h`<option value="ar"${st.shiftKind === 'ar' ? ' selected' : ''}>Piutang (AR)</option><option value="ap"${st.shiftKind === 'ap' ? ' selected' : ''}>Utang (AP)</option>`}</select>` })}
          ${ui.field({ label: 'Persentase bergeser ke bucket lebih tua (%)', span: 1, control: h`<input type="number" min="0" max="90" class="input" data-qc-shift-pct aria-label="Persentase pergeseran bucket" value="${st.shiftPct}">` })}
        </div>
        ${alertOn ? h`<div role="alert" style="display:flex;gap:10px;align-items:center;border:1px solid var(--border-base);border-left:3px solid var(--warn);border-radius:6px;padding:10px 14px;font-size:12.5px;margin-top:10px">${App.icon('AlertTriangle', 15, { style: 'color:var(--warn);flex-shrink:0' })}<span><b>Alert pergeseran ${kindLabel}: estimasi ${X.rp(sh.moved)}</b> bergeser ke bucket lebih tua (bucket &gt;90 hari menjadi ${X.rp(last.v)}). Tindakan lokal yang disarankan: ${SHIFT_ACTIONS[st.shiftKind]}</span></div>` : h`<div style="font-size:12px;color:var(--text-300);margin-top:10px">Tidak ada alert pada pergeseran ini. Estimasi bergeser: ${X.rp(sh.moved)} · bucket &gt;90 hari: ${X.rp(last.v)}.</div>`}
        <table class="table" style="margin-top:12px"><thead><tr><th>Bucket</th><th style="text-align:right">Sebelum (Rp)</th><th style="text-align:right">Sesudah simulasi (Rp)</th><th style="text-align:right">Selisih</th></tr></thead>
        <tbody>${sh.rows.map(function (r, i) { var before = cloneAging(st.shiftKind)[i].v; return h`<tr><td>${r.b}</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(before)}</td><td style="text-align:right;font-family:var(--font-mono)">${X.rp(r.v)}</td><td style="text-align:right;font-family:var(--font-mono);color:${r.v > before ? 'var(--down)' : 'var(--text-300)'}">${r.v === before ? '—' : (r.v > before ? '+' : '−') + X.rp(Math.abs(r.v - before))}</td></tr>`; })}</tbody></table>
        <div style="font-size:11px;color:var(--text-300);margin-top:6px">Semua nilai berbasis bucket agregat — tanpa data pribadi pelanggan/pemasok individu.</div>` })}

      ${ui.sectionCard({ title: 'Kamus rumus kas & modal kerja', sub: 'Definisi, formula, sumber akun, dan versi per KPI (FR-Q13).', style: 'margin-top:14px', body: h`
        <table class="table"><thead><tr><th>KPI</th><th>Definisi</th><th>Formula</th><th>Sumber akun</th><th>Versi</th></tr></thead>
        <tbody>${DICT.map(function (r) { return h`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td style="font-family:var(--font-mono)">${r[2]}</td><td>${r[3]}</td><td><span class="badge badge-up">${r[4]}</span></td></tr>`; })}</tbody></table>` })}`;

    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Cash & Working Capital', domain: 'Business Health', subtitle: 'Arus kas, DSO/DIO/DPO/CCC, tren kas, serta aging piutang dan utang', actions: shared.studioButton('tpl-fin-kas'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-qc-trend]'), {
      type: 'line', height: 190, legend: false,
      categories: TREND_MON,
      series: [{ name: 'OCF (Rp M)', data: CASH_TREND.slice() }],
      colors: ['#0ea5e9'], yFormatter: function (v) { return v + ' M'; }
    }, function () { return disposed; });
    shared.mountChart(charts, el.querySelector('[data-qc-ar]'), {
      type: 'bar', height: 180, legend: false,
      categories: X.BH_AGING.ar.map(function (r) { return r.b; }),
      series: [{ name: 'Rp M', data: X.BH_AGING.ar.map(function (r) { return r.v / 1e9; }) }],
      colors: ['#0ea5e9'], yFormatter: function (v) { return v + ' M'; }
    }, function () { return disposed; });
    shared.mountChart(charts, el.querySelector('[data-qc-ap]'), {
      type: 'bar', height: 180, legend: false,
      categories: X.BH_AGING.ap.map(function (r) { return r.b; }),
      series: [{ name: 'Rp M', data: X.BH_AGING.ap.map(function (r) { return r.v / 1e9; }) }],
      colors: ['#8b5cf6'], yFormatter: function (v) { return v + ' M'; }
    }, function () { return disposed; });
  }
  function onChange(e) {
    var t = e.target, a = function (n) { return t.getAttribute ? t.getAttribute(n) : null; };
    if (a('data-qc-days') != null) st.days = Math.max(0, Number(t.value) || 0);
    else if (a('data-qc-partial') != null) st.partial = !!t.checked;
    else if (a('data-qc-shift-kind') != null) st.shiftKind = t.value === 'ap' ? 'ap' : 'ar';
    else if (a('data-qc-shift-pct') != null) st.shiftPct = Math.max(0, Math.min(90, Number(t.value) || 0));
    else return;
    render();
    if (st.shiftPct === 45 && st.shiftKind === 'ar') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbh-shift' }));
    else if (a('data-qc-partial') != null && st.partial) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbh-partial' }));
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
