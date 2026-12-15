// Finance gap console (FR-Q01..Q04, Q10..Q13) — halaman baru, simulasi lokal.
// Semua aksi hanya membaca/menghitung contoh simulasi di browser. Tidak ada
// koneksi ERP nyata, tidak ada penjurnalan/closing, tidak ada jawaban LLM.
// Angka inti dari lib/esthinkExpansion.js (BH_PL/BH_BS/BH_TREND/COA_MAP).
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui, X = null, Xp = null, host = null;
  var LSKEY = null, LSOK = false;
  function identityOf(ctx) {
    var email = ctx && ctx.state && ctx.state.auth && ctx.state.auth.email;
    var tenant = ctx && (ctx.tenantId || ctx.tenantName);
    if (!email || !tenant) return null;
    return { tenant: String(tenant), user: String(email) };
  }
  function lsInit(ctx) {
    var id = identityOf(ctx);
    if (!id) { LSKEY = null; LSOK = false; return false; }
    LSKEY = 'esthink:fin-gap:' + encodeURIComponent(id.tenant) + ':' + encodeURIComponent(id.user) + ':v1';
    try { LSOK = !!window.localStorage; } catch (e) { LSOK = false; }
    return true;
  }
  function lsLoad() {
    if (!LSOK || !LSKEY) return null;
    try { var r = window.localStorage.getItem(LSKEY); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }
  function lsSave() {
    if (!LSOK || !LSKEY) return false;
    try {
      window.localStorage.setItem(LSKEY, JSON.stringify({
        dictVersion: ST.dictVersion, dictAudit: ST.dictAudit,
        weights: ST.weights, approved: ST.approved,
        mapAssign: ST.mapAssign, mapVersion: ST.mapVersion,
        ratioPeriod: ST.period, savedAt: 'simulasi-lokal'
      }));
      return true;
    } catch (e) { return false; }
  }
  function lsApply(d) {
    if (!d) return;
    if (typeof d.dictVersion === 'string') ST.dictVersion = d.dictVersion;
    if (d.dictAudit instanceof Array) ST.dictAudit = d.dictAudit.filter(function (a) { return a && a.text; }).slice(0, 8);
    if (d.weights instanceof Array && d.weights.length === 5 && X) ST.weights = d.weights.map(function (w, i) { var base = X.BH_COMPONENTS[i]; return { key: base.key, label: base.label, weight: Math.max(0, Math.min(100, Number(w) || 0)), score: base.score }; });
    if (d.approved) ST.approved = d.approved;
    if (d.mapAssign && typeof d.mapAssign === 'object') { for (var k in d.mapAssign) ST.mapAssign[k] = d.mapAssign[k]; }
    if (typeof d.mapVersion === 'string') ST.mapVersion = d.mapVersion;
  }

  function defaultSTfn() {
    return {
    period: '', ratioMsg: '', ratioDone: false, kpiDetail: '',
    connSource: '', connMsg: '', connDone: false, writeBlocked: '', roDone: false,
    mapDate: '', mapMsg: '', mapDone: false, mapAssign: { '6-9100': '', '7-1000': '' }, mapVersion: 'v3',
    dictKpi: 'Gross profit margin', dictNote: '', dictMsg: '', dictVersion: 'v3',
    dictAudit: [{ at: '2026-12-01 09:00 (simulasi)', text: 'Kamus rumus v3 diterbitkan — disetujui Finance klien.' }],
    weights: null, healthMsg: '', approved: null,
    projModel: '', projMsg: '', projDone: false, projMetric: 'Pendapatan',
    rbacMsg: '', rbacDone: false, accessLog: [], siteScope: '', siteMsg: '', siteDone: false,
    aiQ: '', aiAnswers: []
    };
  }
  var ST = defaultSTfn();
  var KPI_DICT = [
    ['Gross profit margin', 'Margin laba kotor atas pendapatan.', '(Pendapatan − HPP) ÷ Pendapatan', 'Penjualan Barang (4-1000); Harga Pokok Penjualan (5-1000)'],
    ['Net profit margin', 'Margin laba bersih atas pendapatan.', 'Laba bersih ÷ Pendapatan', 'Laba bersih; Pendapatan (4-xxxx)'],
    ['EBITDA margin', 'Margin EBITDA terhadap pendapatan; ukuran non-IFRS.', 'EBITDA ÷ Pendapatan', 'EBITDA; Pendapatan (4-xxxx)'],
    ['Current ratio', 'Kemampuan membayar liabilitas jangka pendek.', 'Aset lancar ÷ Liabilitas jangka pendek', 'Aset lancar (1-xxxx); Liabilitas jangka pendek (2-xxxx)'],
    ['Quick ratio', 'Likuiditas tanpa persediaan.', '(Aset lancar − Persediaan) ÷ Liabilitas jangka pendek', 'Aset lancar; Persediaan (1-2xxx); Liabilitas JP'],
    ['Debt to equity', 'Struktur pendanaan utang terhadap ekuitas.', 'Total liabilitas ÷ Ekuitas', 'Liabilitas (2-xxxx); Ekuitas (3-xxxx)'],
    ['ROA', 'Imbal hasil atas rata-rata aset, diannualisasi ×12 dari laba periode.', 'Laba bersih × 12 ÷ Rata-rata total aset', 'Laba bersih; Total aset rata-rata (1-xxxx)'],
    ['ROE', 'Imbal hasil atas rata-rata ekuitas, diannualisasi ×12 dari laba periode.', 'Laba bersih × 12 ÷ Rata-rata ekuitas', 'Laba bersih; Ekuitas rata-rata (3-xxxx)']
  ];
  var PROJ = [
    { m: 'Des 2026', rev: 12.1, revLo: 11.4, revHi: 12.8, net: 1.22, netLo: 1.08, netHi: 1.36, cash: 1.35, cashLo: 1.18, cashHi: 1.52, dso: 16, dsoLo: 13, dsoHi: 19 },
    { m: 'Jan 2027', rev: 11.6, revLo: 10.7, revHi: 12.5, net: 1.17, netLo: 1.00, netHi: 1.34, cash: 1.28, cashLo: 1.09, cashHi: 1.47, dso: 17, dsoLo: 14, dsoHi: 21 },
    { m: 'Feb 2027', rev: 11.9, revLo: 10.8, revHi: 13.0, net: 1.20, netLo: 1.02, netHi: 1.39, cash: 1.32, cashLo: 1.12, cashHi: 1.53, dso: 16, dsoLo: 12, dsoHi: 20 }
  ];
  var BACKTEST = { 'Pendapatan': 'MAPE 4,1%', 'Laba bersih': 'MAPE 5,3%', 'Kas operasional': 'MAPE 4,8%', 'DSO': 'MAPE 6,2%' };
  var GL_ROWS = [
    ['4-1000 Penjualan Barang', 5200000000], ['5-1000 Harga Pokok Penjualan', 3400000000],
    ['6-1100 Gaji & Tunjangan', 980000000], ['1-1200 Piutang Usaha', 5100000000],
    ['2-1100 Utang Usaha', 3900000000], ['1-2000 Persediaan', 2100000000]
  ];
  var OWN_SITE = 'Mall Kelapa Gading';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function ok(ev) { window.dispatchEvent(new CustomEvent('et:success', { detail: ev })); }
  function rp(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
  function pct1(v) { return (v == null || isNaN(v)) ? 'N/A' : v.toFixed(1).replace('.', ',') + '%'; }
  function ratioRows() {
    var P = X.BH_PL, B = X.BH_BS;
    var prevRev = P.prevRevenue, prevNet = P.prevNet;
    var rows = [
      ['Gross profit margin', (P.revenue - P.cogs) / P.revenue * 100, (prevRev - 6900000000) / prevRev * 100, 42, 'pct', '(Pendapatan − HPP) ÷ Pendapatan', 'Penjualan Barang; HPP'],
      ['Net profit margin', P.netIncome / P.revenue * 100, prevNet / prevRev * 100, 12, 'pct', 'Laba bersih ÷ Pendapatan', 'Laba bersih; Pendapatan'],
      ['EBITDA margin', P.ebitda / P.revenue * 100, 1950000000 / prevRev * 100, 18, 'pct', 'EBITDA ÷ Pendapatan (non-IFRS)', 'EBITDA; Pendapatan'],
      ['Current ratio', B.currentAssets / B.currentLiab, 8900000000 / 6000000000, 1.6, 'x', 'Aset lancar ÷ Liabilitas JP', 'Aset lancar; Liabilitas JP'],
      ['Quick ratio', (B.currentAssets - B.inventory) / B.currentLiab, (8900000000 - 2000000000) / 6000000000, 1.2, 'x', '(Aset lancar − Persediaan) ÷ Liabilitas JP', 'Aset lancar; Persediaan; Liabilitas JP'],
      ['Debt to equity', B.totalLiab / B.equity, 14000000000 / 10600000000, 1.4, 'x', 'Total liabilitas ÷ Ekuitas', 'Liabilitas; Ekuitas'],
      ['ROA', P.netIncome * 12 / B.totalAssetsAvg * 100, prevNet * 12 / 24800000000 * 100, 5.5, 'pct', 'Laba bersih ×12 ÷ Rata-rata total aset', 'Laba bersih; Total aset'],
      ['ROE', P.netIncome * 12 / B.equityAvg * 100, prevNet * 12 / 10800000000 * 100, 13, 'pct', 'Laba bersih ×12 ÷ Rata-rata ekuitas', 'Laba bersih; Ekuitas']
    ];
    return rows.map(function (r) {
      var fmt = r[4] === 'pct' ? function (v) { return pct1(v); } : function (v) { return v.toFixed(2).replace('.', ',') + 'x'; };
      var delta = r[1] - r[2];
      var vsTarget = r[0] === 'Debt to equity' ? (r[1] <= r[3] ? 'Sesuai target (maks 1,40x)' : 'Di atas target') : (r[1] >= r[3] ? 'Di atas target ' + fmt(r[3]) : 'Di bawah target ' + fmt(r[3]));
      return { name: r[0], val: fmt(r[1]), prev: fmt(r[2]), delta: (r[4] === 'pct' ? pct1(Math.abs(delta)) : Math.abs(delta).toFixed(2).replace('.', ',')) , target: fmt(r[3]), formula: r[5], source: r[6], vs: vsTarget, up: delta >= 0 };
    });
  }
  function healthCalc(list) {
    var total = list.reduce(function (a, c) { return a + (Number(c.weight) || 0); }, 0);
    var score = Math.round(list.reduce(function (a, c) { return a + (Number(c.weight) || 0) * c.score; }, 0) / 100);
    return { total: total, score: score, band: X.healthBand(score) };
  }
  function activeRole(ctx) {
    var auth = (ctx && ctx.state && ctx.state.auth) || {};
    return auth.esthinkRole ? String(auth.esthinkRole).trim().toLowerCase() : '';
  }
  function outletScope(ctx) {
    var auth = (ctx && ctx.state && ctx.state.auth) || {};
    var outlets = Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v).trim(); }).filter(Boolean) : [];
    return { scoped: outlets.length > 0 || activeRole(ctx) === 'outlet_mgr', outlets: outlets };
  }
  function mappedSite(ctx) {
    if (!X || !X.BH_SITES) return null;
    var o = outletScope(ctx);
    if (!o.outlets.length) return null;
    for (var i = 0; i < X.BH_SITES.length; i++) {
      var s = X.BH_SITES[i];
      var id = s.outletId || s.outlet || s.id;
      if (id && o.outlets.indexOf(String(id)) >= 0) return s;
    }
    return null;
  }
  var CURCTX = null;
  function isSiteBlocked(ctx) { return outletScope(ctx).scoped && !mappedSite(ctx); }
  function canDetailNow() {
    if (outletScope(CURCTX).scoped) return false;
    var r = activeRole(CURCTX);
    return r === 'finance' || r === 'executive';
  }

  function render() {
    if (disposed || !host) return;
    if (!ST.weights) ST.weights = X.BH_COMPONENTS.map(function (c) { return { key: c.key, label: c.label, weight: c.weight, score: c.score }; });
    var ratios = ratioRows();
    var hc = healthCalc(ST.weights);
    var role = activeRole(CURCTX);
    var scoped = outletScope(CURCTX).scoped;
    var scopedOutlets = outletScope(CURCTX).outlets;
    var mapped = scoped ? mappedSite(CURCTX) : null;
    var siteBlocked = scoped && !mapped;
    var canDetail = !scoped && (role === 'finance' || role === 'executive');
    var dictRow = KPI_DICT.filter(function (d) { return d[0] === (ST.kpiDetail || ST.dictKpi); })[0] || KPI_DICT[0];
    var periodBadge = ST.period === 'nov'
      ? h`<span class="badge badge-warn">Periode November 2026: Terbuka (parsial)</span>`
      : (ST.period === 'okt' ? h`<span class="badge badge-up">Periode Oktober 2026: Tertutup</span>` : h`<span class="badge badge-unknown">Pilih periode untuk status open/closed</span>`);
    var mapCats = ['Pendapatan', 'HPP', 'Beban SDM', 'Beban Utilitas', 'Beban Operasional Lain', 'Pendapatan Lain-lain', 'Aset Lancar', 'Liabilitas Jangka Pendek'];
    var exceptions = canDetail ? ['6-9100', '7-1000'].filter(function (c) { return !ST.mapAssign[c]; }) : [];
    var projBody = ST.projDone ? h`<div data-gapq-proj-result style="display:grid;gap:8px;font-size:12.5px">
      <div><span class="badge badge-warn">Proyeksi</span> Model statistik deret waktu — <strong>tidak dihasilkan oleh LLM</strong> [Rekomendasi AI]. Rentang keyakinan 80% tampil per metrik.</div>
      <table class="table"><thead><tr><th>Bulan</th><th>Pendapatan (Rp M)</th><th>Laba bersih (Rp M)</th><th>Kas operasional (Rp M)</th><th>DSO (hari)</th></tr></thead>
      <tbody>${PROJ.map(function (p) { return h`<tr data-gapq-proj-row="${p.m}"><td><b>${p.m}</b></td><td>${String(p.rev).replace('.', ',')} (${String(p.revLo).replace('.', ',')}–${String(p.revHi).replace('.', ',')})</td><td>${String(p.net).replace('.', ',')} (${String(p.netLo).replace('.', ',')}–${String(p.netHi).replace('.', ',')})</td><td>${String(p.cash).replace('.', ',')} (${String(p.cashLo).replace('.', ',')}–${String(p.cashHi).replace('.', ',')})</td><td>${p.dso} (${p.dsoLo}–${p.dsoHi})</td></tr>`; })}</tbody></table>
      <div>Backtest 6 bulan: ${Object.keys(BACKTEST).map(function (k) { return k + ' ' + BACKTEST[k]; }).join(' · ')}. Metrik terpilih <strong>${esc(ST.projMetric)}</strong>: ${esc(BACKTEST[ST.projMetric] || '')} pada rentang 80%.</div></div>` : '';
    var dictDetail = ST.kpiDetail ? h`<div data-gapq-dict-result style="font-size:12.5px;border:1px solid var(--border-base);border-radius:6px;padding:10px 14px">
      <strong>${dictRow[0]}</strong> (${esc(ST.dictVersion)}) — ${dictRow[1]}<br>Formula: <span style="font-family:var(--font-mono)">${dictRow[2]}</span><br>Sumber akun: ${canDetail ? dictRow[3] : '•••• (tersamar untuk peran bukan Finance/Executive)'}</div>` : '';
    var aiBody = ST.aiAnswers.length ? h`<div data-gapq-ai-result style="display:grid;gap:8px;font-size:12.5px">${ST.aiAnswers.map(function (a) { return h`<div style="border:1px solid var(--border-base);border-radius:6px;padding:10px 14px"><strong>${esc(a.q)}</strong><br>${a.pre} <b>${a.cite}</b> ${a.post}</div>`; })}</div>` : '';

    host.innerHTML = String(h`
      ${ui.inlineNotice({ tone: 'info', body: 'Konsol keuangan simulasi (FR-Q). Semua tombol hanya membaca dan menghitung contoh di browser ini. Tidak ada koneksi ERP nyata, tidak ada penjurnalan atau closing. Proposal/versi di bawah tetap simulasi lokal — bukan keputusan resmi.' })}
      ${siteBlocked ? h`<div data-gapq-site-blocked role="alert" style="margin-top:14px">${ui.sectionCard({ title: 'Modul keuangan terbatas — pemetaan outlet tidak tersedia', sub: 'Fail-closed untuk sesi terbatas-outlet.', body: h`<div style="font-size:12.5px;display:grid;gap:8px"><div><strong>Tidak ada record site yang memetakan outlet terdaftar sesi ini.</strong> Karena itu modul ini tidak menampilkan pendapatan site, tidak menampilkan angka organisasi, dan tidak membuat assignment site apa pun. Hanya uji RBAC tersamar dan jejak akses lokal yang tersedia di bawah.</div><div style="color:var(--text-300)">Pemetaan outlet ke site harus disediakan oleh data induk; sampai saat itu akses tetap tertutup.</div></div>` })}</div>` : ''}
      ${siteBlocked ? '' : h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:14px">
      ${ui.sectionCard({ title: 'Rasio keuangan vs periode lalu & target (FR-Q04)', sub: 'GPM, NPM, EBITDA margin, current ratio, quick ratio, DER, ROA, ROE. Formula dan sumber akun terlihat per rasio.', body: h`
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;font-size:12.5px">
          <label>Periode<select class="select" style="width:auto;min-width:190px;display:block;margin-top:4px" data-gapq-period aria-label="Periode rasio">
            <option value="">Pilih periode…</option>
            <option value="nov"${ST.period === 'nov' ? ' selected' : ''}>November 2026 (terbuka, parsial)</option>
            <option value="okt"${ST.period === 'okt' ? ' selected' : ''}>Oktober 2026 (tertutup)</option>
          </select></label>
          <button type="button" class="btn-sm" data-gapq-ratio-btn>Hitung rasio (simulasi)</button>
        </div>
        <div style="margin-top:8px">${periodBadge}</div>
        <div role="status" data-gapq-ratio-msg>${esc(ST.ratioMsg)}</div>
        ${ST.ratioDone ? h`<div data-gapq-ratio-result style="display:grid;gap:6px;font-size:12px;margin-top:8px">
          ${ratios.map(function (r) { return h`<div data-gapq-ratio="${r.name}" style="display:flex;gap:8px;flex-wrap:wrap;border:1px solid var(--border-base);border-radius:6px;padding:8px 10px">
            <strong style="min-width:130px">${r.name}</strong><span style="font-family:var(--font-mono);font-weight:700">${r.val}</span>
            <span>vs lalu ${r.prev} (${r.up ? '▲' : '▼'} ${r.delta})</span><span>Target ${r.target}</span><span class="badge ${r.vs.indexOf('Di bawah') === 0 ? 'badge-warn' : 'badge-up'}">${r.vs}</span>
            <span style="color:var(--text-300);flex-basis:100%">Formula: ${r.formula} · Sumber akun: ${r.source}</span></div>`; })}
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <label>KPI untuk rincian<select class="select" style="width:auto;min-width:180px;display:block;margin-top:4px" data-gapq-kpi aria-label="KPI rincian rasio">
              ${KPI_DICT.map(function (d) { return h`<option${ST.kpiDetail === d[0] ? ' selected' : ''}>${d[0]}</option>`; })}
            </select></label>
            <button type="button" class="btn-sm-outline" data-gapq-kpi-btn>Lihat formula & sumber akun (simulasi)</button>
          </div>${dictDetail}</div>` : ''}` })}
      ${canDetail ? ui.sectionCard({ title: 'Konektor Accounting/ERP read-only (FR-Q01)', sub: 'GL/trial balance, AR/AP aging, persediaan, anggaran. Saldo identik dengan trial balance sumber; tanpa operasi tulis.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <label>Sumber ERP<select class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapq-conn-source aria-label="Sumber ERP">
            <option value="">Pilih sumber…</option>
            <option value="erp"${ST.connSource === 'erp' ? ' selected' : ''}>ERP Finance (contoh uji)</option>
            <option value="csv"${ST.connSource === 'csv' ? ' selected' : ''}>Trial balance CSV (contoh uji)</option>
          </select></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn-sm" data-gapq-conn-btn>Sinkronkan trial balance (simulasi, read-only)</button>
            <button type="button" class="btn-sm-outline" data-gapq-write-btn>Uji: coba tulis jurnal (simulasi)</button>
            <button type="button" class="btn-sm" data-gapq-ro-btn>Jalankan uji read-only (simulasi)</button>
          </div>
          <div role="status" data-gapq-conn-msg>${esc(ST.connMsg)}</div>
          <div role="status" data-gapq-write-msg>${esc(ST.writeBlocked)}</div>
          ${ST.roDone ? h`<div data-gapq-ro-result>Uji selesai: <strong>0 operasi tulis/penjurnalan</strong> tersedia; mode konektor tetap <strong>read-only</strong> (ADR-36 [PROPOSED]). Saldo tidak berubah.</div>` : ''}
          ${ST.connDone ? h`<div data-gapq-conn-result style="display:grid;gap:6px">
            ${GL_ROWS.map(function (r2) { return h`<div data-gapq-gl-row="${r2[0]}" style="display:flex;gap:10px;flex-wrap:wrap"><strong style="min-width:200px">${r2[0]}</strong><span>Sumber ${rp(r2[1])}</span><span>ESTHINK ${rp(r2[1])}</span><span class="badge badge-up">Selisih Rp 0</span></div>`; })}
            <div>AR aging total ${rp(5100000000)} · AP aging total ${rp(3900000000)} · Persediaan ${rp(2100000000)} · Anggaran Nov 2026 terkonfigurasi per akun.</div>
            <div>Tie-out trial balance: <strong>100%</strong> — saldo per akun & periode identik dengan sumber (contoh simulasi).</div></div>` : ''}` }) : ui.sectionCard({ title: 'Konektor Accounting/ERP read-only (FR-Q01) — Terkunci', sub: 'Rincian akun hanya Finance/Executive (fail-closed).', body: h`<div data-gapq-locked style="font-size:12.5px;display:grid;gap:8px"><div><strong>Bagian ini terkunci untuk peran sesi ini.</strong> Rincian GL/trial balance, AR/AP aging, dan persediaan hanya untuk Finance/Executive.</div><div style="color:var(--text-300)">Gunakan sesi Executive untuk menjalankan bab FR-Q01. Tidak ada kode akun, saldo, atau exception yang ditampilkan di sini.</div></div>` })}
${canDetail ? ui.sectionCard({ title: 'Mapping COA ke laporan standar — IFRS/PSAK (FR-Q02)', sub: 'Akun aktif terpetakan; yang belum tampil sebagai exception. Mapping berversi & effective-dated (contoh lokal).', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <label>Tanggal berlaku<input type="date" class="input" style="width:auto;display:block;margin-top:4px" data-gapq-map-date aria-label="Tanggal berlaku mapping" value="${esc(ST.mapDate)}"></label>
            <button type="button" class="btn-sm" data-gapq-map-date-btn>Terapkan tanggal (simulasi)</button>
          </div>
          <div role="status" data-gapq-map-msg>${esc(ST.mapMsg)}</div>
          ${ST.mapDone ? h`<div data-gapq-map-result style="display:grid;gap:8px">
            <div><span class="badge badge-up">Versi aktif ${esc(ST.mapVersion)}</span> Berlaku mulai 1 Nov 2026 (contoh simulasi) · exception saat ini: <strong>${exceptions.length}</strong></div>
            ${['6-9100 Beban Lain-lain Operasional', '7-1000 Pendapatan Bunga'].map(function (lab) {
              var code = lab.slice(0, 6);
              return h`<label style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><strong style="min-width:210px">${esc(lab)}</strong>
                <select class="select" style="width:auto;min-width:200px" data-gapq-map-assign="${code}" aria-label="Kategori ${code}">
                  <option value="">— exception, pilih kategori —</option>
                  ${mapCats.map(function (c2) { return h`<option${ST.mapAssign[code] === c2 ? ' selected' : ''}>${c2}</option>`; })}
                </select>${ST.mapAssign[code] ? h`<span class="badge badge-up">Terpetakan</span>` : h`<span class="badge badge-warn">Exception</span>`}</label>`;
            })}
            <div><button type="button" class="btn-sm" data-gapq-map-save>Simpan mapping versi baru (lokal, simulasi)</button></div>
            <div data-gapq-map-status>${exceptions.length ? 'Akun aktif terpetakan: ' + (9 - exceptions.length) + ' dari 9 — exception harus nol untuk 100%.' : 'Akun aktif 100% terpetakan (contoh simulasi). Versi ' + esc(ST.mapVersion) + ' adalah draf lokal; persetujuan resmi tetap terbuka.'}</div></div>` : ''}` }) : ui.sectionCard({ title: 'Mapping COA ke laporan standar — IFRS/PSAK (FR-Q02) — Terkunci', sub: 'Rincian akun hanya Finance/Executive (fail-closed).', body: h`<div data-gapq-locked style="font-size:12.5px;display:grid;gap:8px"><div><strong>Bagian ini terkunci untuk peran sesi ini.</strong> Daftar akun, exception, dan kategori mapping hanya untuk Finance/Executive.</div><div style="color:var(--text-300)">Gunakan sesi Executive untuk menjalankan bab FR-Q02. Tidak ada kode akun atau exception yang ditampilkan di sini.</div></div>` })}
${ui.sectionCard({ title: 'Financial metric dictionary (FR-Q13)', sub: 'Satu definisi angka lintas divisi: definisi, formula, sumber akun, versi. Perubahan tercatat di audit log lokal.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <label>Isi catatan perubahan<input type="text" class="input" style="width:200px;display:block;margin-top:4px" data-gapq-dict-note aria-label="Catatan perubahan kamus" value="${esc(ST.dictNote)}" placeholder="mis. Uji kamus Q"></label>
            <button type="button" class="btn-sm" data-gapq-dict-btn>Tambah versi kamus (simulasi lokal)</button>
          </div>
          <div role="status" data-gapq-dict-msg>${esc(ST.dictMsg)}</div>
          <div>Versi kamus aktif (simulasi): <strong data-gapq-dict-version>${esc(ST.dictVersion)}</strong></div>
          <table class="table"><thead><tr><th>KPI</th><th>Definisi</th><th>Formula</th><th>Sumber akun</th></tr></thead>
          <tbody>${KPI_DICT.map(function (d) { return h`<tr><td><b>${d[0]}</b></td><td>${d[1]}</td><td style="font-family:var(--font-mono)">${d[2]}</td><td>${canDetail ? d[3] : '•••• tersamar (bukan Finance/Executive)'}</td></tr>`; })}</tbody></table>
          <div style="display:grid;gap:6px" data-gapq-dict-audit>${ST.dictAudit.map(function (a) { return h`<div style="font-size:11.5px;border:1px solid var(--border-base);border-radius:6px;padding:6px 10px"><span style="font-family:var(--font-mono);color:var(--text-300)">${esc(a.at)}</span> ${esc(a.text)}</div>`; })}</div></div>` })}
      ${ui.sectionCard({ title: 'Skor Kesehatan Bisnis 0–100 (FR-Q03)', sub: 'Profitabilitas, likuiditas, solvabilitas, efisiensi modal kerja, pertumbuhan. Bobot dapat dikonfigurasi; persetujuan CFO klien tetap simulasi lokal.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div data-gapq-health-score style="font-family:var(--font-mono);font-size:28px;font-weight:700">${hc.score} <span style="font-size:13px">${hc.band[0]} (Sehat ≥70 · Waspada 50–69 · Kritis <50)</span></div>
          ${ST.weights.map(function (c, i) { return h`<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center" data-gapq-w-row>
            <strong style="min-width:170px">${esc(c.label)}</strong><span>nilai ${c.score}</span>
            <label>Bobot %<input type="number" min="0" max="100" step="1" class="input" style="width:90px" value="${c.weight}" data-gapq-w="${i}" aria-label="Bobot ${esc(c.label)}"></label>
            <span>kontribusi ${(c.weight * c.score / 100).toFixed(1).replace('.', ',')}</span></div>`; })}
          <div>Total bobot: <strong data-gapq-health-total>${hc.total}%</strong> ${hc.total === 100 ? h`<span class="badge badge-up">Tepat 100%</span>` : h`<span class="badge badge-warn">Harus 100% — persetujuan ditolak</span>`}</div>
          ${ST.approved ? h`<div data-gapq-health-approved>Bobot disetujui (simulasi CFO klien): total ${ST.approved.total}% · skor ${ST.approved.score} · ${ST.approved.band[0]}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn-sm" data-gapq-health-approve>Setujui bobot ini (simulasi CFO klien)</button>
            <button type="button" class="btn-sm-outline" data-gapq-health-recalc>Hitung ulang skor (simulasi)</button>
            <button type="button" class="btn-sm-outline" data-gapq-health-reset>Kembalikan bobot awal</button>
          </div>
          <div role="status" data-gapq-health-msg>${esc(ST.healthMsg)}</div></div>` })}
      ${ui.sectionCard({ title: 'Proyeksi 3 bulan berbasis deret waktu (FR-Q10)', sub: 'Pendapatan, laba bersih, kas, DSO. Add-on Business Health Advanced (ADR-38) — simulasi lokal di sini. Label proyeksi selalu tampil.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <label>Metode<select class="select" style="width:auto;min-width:260px;display:block;margin-top:4px" data-gapq-proj-model aria-label="Metode proyeksi">
            <option value="">Pilih metode…</option>
            <option value="ts"${ST.projModel === 'ts' ? ' selected' : ''}>Model statistik deret waktu (bukan LLM)</option>
            <option value="manual"${ST.projModel === 'manual' ? ' selected' : ''}>Input manual Finance (contoh)</option>
          </select></label>
          <div><button type="button" class="btn-sm" data-gapq-proj-btn>Hasilkan proyeksi 3 bulan (simulasi)</button></div>
          <div role="status" data-gapq-proj-msg>${esc(ST.projMsg)}</div>${projBody}
          ${ST.projDone ? h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <label>Metrik backtest<select class="select" style="width:auto;min-width:170px;display:block;margin-top:4px" data-gapq-proj-metric aria-label="Metrik proyeksi">
              ${Object.keys(BACKTEST).map(function (m) { return h`<option${ST.projMetric === m ? ' selected' : ''}>${m}</option>`; })}
            </select></label>
            <button type="button" class="btn-sm-outline" data-gapq-proj-detail-btn>Lihat rentang & backtest (simulasi)</button></div>
          <div role="status" data-gapq-proj-detail-msg>${esc(ST.projDetailMsg || '')}</div>` : ''}</div>` })}
      ${scoped ? ui.sectionCard({ title: 'RBAC data keuangan (FR-Q12) — cakupan outlet (fail-closed)', sub: 'Tidak ada data site yang tampil tanpa pemetaan outlet ke site.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>Peran aktif sesi ini: <strong>${esc(role || 'pengguna site (outlet_mgr/tanpa peran ESTHINK)')}</strong> — rincian akun <strong>ditolak</strong> (fail-closed).</div>
          <div>Outlet terdaftar: <strong>${esc(scopedOutlets.join(', ') || 'tidak tersedia')}</strong>. Tidak ada record site yang memetakan outlet ini, jadi tidak ada assignment site yang dibuat. Angka pendapatan site dan angka organisasi tidak tampil di modul ini untuk peran terbatas-outlet.</div>
          <div><button type="button" class="btn-sm" data-gapq-rbac-btn>Jalankan uji RBAC (simulasi)</button></div>
          <div role="status" data-gapq-rbac-msg>${esc(ST.rbacMsg)}</div>
          ${ST.rbacDone ? h`<div data-gapq-rbac-result>Kode &amp; saldo akun ditampilkan tersamar (••••). Akses ditolak tercatat di jejak akses lokal. Tetap lokal di Edge — tidak ada data yang keluar (simulasi).</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <label>Cakupan site<select class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapq-site aria-label="Cakupan site RBAC">
              <option value="">Pilih site…</option>
              ${X.BH_SITES.map(function (s) { return h`<option${ST.siteScope === s.site ? ' selected' : ''}>${s.site}</option>`; })}
            </select></label>
            <button type="button" class="btn-sm-outline" data-gapq-site-btn>Terapkan cakupan site (simulasi)</button>
          </div>
          <div role="status" data-gapq-site-msg>${esc(ST.siteMsg)}</div>
          <div style="display:grid;gap:4px;font-size:11.5px" data-gapq-access-log>${ST.accessLog.map(function (a) { return h`<div>${esc(a)}</div>`; })}</div></div>` }) : ui.sectionCard({ title: 'RBAC data keuangan (FR-Q12)', sub: 'Detail akun hanya Finance/Executive. Site Manager hanya site-nya. Akses diaudit lokal; di Edge tetap lokal.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div>Peran aktif sesi ini: <strong>${esc(role || 'pengguna site (outlet_mgr/tanpa peran ESTHINK)')}</strong> — ${canDetail ? 'rincian akun diizinkan.' : h`rincian akun <strong>ditolak</strong> (fail-closed); hanya agregat aman tampil.`}</div>
          <div><button type="button" class="btn-sm" data-gapq-rbac-btn>Jalankan uji RBAC (simulasi)</button></div>
          <div role="status" data-gapq-rbac-msg>${esc(ST.rbacMsg)}</div>
          ${ST.rbacDone ? h`<div data-gapq-rbac-result>${canDetail ? 'Rincian akun terbuka untuk peran Finance/Executive (simulasi).' : 'Kode & saldo akun ditampilkan tersamar (••••). Site Manager hanya melihat agregat site sendiri; akses ditolak tercatat di jejak akses.'} Tetap lokal di Edge — tidak ada data yang keluar (simulasi).</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <label>Cakupan site<select class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapq-site aria-label="Cakupan site RBAC">
              <option value="">Pilih site…</option>
              ${X.BH_SITES.map(function (s) { return h`<option${ST.siteScope === s.site ? ' selected' : ''}>${s.site}</option>`; })}
            </select></label>
            <button type="button" class="btn-sm-outline" data-gapq-site-btn>Terapkan cakupan site (simulasi)</button>
          </div>
          <div role="status" data-gapq-site-msg>${esc(ST.siteMsg)}</div>
          ${ST.siteDone ? h`<div data-gapq-site-result>Site Anda: <strong>${esc(OWN_SITE)}</strong> — pendapatan ${rp(X.BH_SITES[0].revenue)}, margin langsung ${pct1((X.BH_SITES[0].revenue - X.BH_SITES[0].direct) / X.BH_SITES[0].revenue * 100)}. Site lain tersembunyi.</div>` : ''}
          <div style="display:grid;gap:4px;font-size:11.5px" data-gapq-access-log>${ST.accessLog.map(function (a) { return h`<div>${esc(a)}</div>`; })}</div></div>` })}
      ${ui.sectionCard({ title: 'AI insight & AI Chat keuangan (FR-Q11)', sub: 'Angka dari Metric Engine dengan sitasi ke laporan laba rugi/neraca/arus kas. Menolak saran investasi/kredit.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
            <label style="flex:1;min-width:220px">Pertanyaan<input type="text" class="input" style="display:block;margin-top:4px" data-gapq-ai-q aria-label="Pertanyaan AI keuangan" value="${esc(ST.aiQ)}" placeholder="mis. Mengapa GPM berubah vs Okt?"></label>
            <button type="button" class="btn-sm" data-gapq-ai-send>Kirim pertanyaan (simulasi)</button>
          </div>
          <div role="status" data-gapq-ai-msg>${esc(ST.aiMsg)}</div>${aiBody}</div>` })}
      </div>`}
      ${siteBlocked ? h`<div style="display:grid;gap:14px;margin-top:14px">${ui.sectionCard({ title: 'RBAC data keuangan (FR-Q12) — cakupan outlet (fail-closed)', sub: 'Tidak ada data site yang tampil tanpa pemetaan outlet ke site.', body: h`<div style="font-size:12.5px;display:grid;gap:10px"><div>Peran aktif sesi ini: <strong>${esc(role || 'pengguna site (outlet_mgr/tanpa peran ESTHINK)')}</strong> — rincian akun <strong>ditolak</strong> (fail-closed).</div><div>Outlet terdaftar: <strong>${esc(scopedOutlets.join(', ') || 'tidak tersedia')}</strong>. Tidak ada record site yang memetakan outlet ini, jadi tidak ada assignment site yang dibuat.</div><div><button type="button" class="btn-sm" data-gapq-rbac-btn>Jalankan uji RBAC (simulasi)</button></div><div role="status" data-gapq-rbac-msg>${esc(ST.rbacMsg)}</div>${ST.rbacDone ? h`<div data-gapq-rbac-result>Kode &amp; saldo akun ditampilkan tersamar (••••). Akses ditolak tercatat di jejak akses lokal. Tetap lokal di Edge — tidak ada data yang keluar (simulasi).</div>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label>Cakupan site<select class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapq-site aria-label="Cakupan site RBAC"><option value="">Pilih site…</option>${X.BH_SITES.map(function (s) { return h`<option${ST.siteScope === s.site ? ' selected' : ''}>${s.site}</option>`; })}</select></label><button type="button" class="btn-sm-outline" data-gapq-site-btn>Terapkan cakupan site (simulasi)</button></div><div role="status" data-gapq-site-msg>${esc(ST.siteMsg)}</div><div style="display:grid;gap:4px;font-size:11.5px" data-gapq-access-log>${ST.accessLog.map(function (a) { return h`<div>${esc(a)}</div>`; })}</div></div>` })}</div>` : ''}`);
  }
  var disposed = false;
  function val(sel) { var n = host.querySelector(sel); return n ? n.value : ''; }
  function onInput(e) {
    var t = e.target; if (!t.getAttribute) return;
    if (t.hasAttribute('data-gapq-dict-note')) ST.dictNote = t.value;
    if (t.hasAttribute('data-gapq-ai-q')) ST.aiQ = t.value;
    if (t.hasAttribute('data-gapq-w')) {
      var i = Number(t.getAttribute('data-gapq-w'));
      var v = parseFloat(String(t.value).replace(',', '.'));
      if (ST.weights && ST.weights[i]) ST.weights[i].weight = isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0;
    }
  }
  function onChange(e) {
    var t = e.target; if (!t.getAttribute) return;
    if (t.hasAttribute('data-gapq-period')) ST.period = t.value;
    if (t.hasAttribute('data-gapq-conn-source')) ST.connSource = t.value;
    if (t.hasAttribute('data-gapq-proj-model')) ST.projModel = t.value;
    if (t.hasAttribute('data-gapq-proj-metric')) ST.projMetric = t.value;
    if (t.hasAttribute('data-gapq-site')) ST.siteScope = t.value;
    if (t.hasAttribute('data-gapq-map-assign') && canDetailNow()) ST.mapAssign[t.getAttribute('data-gapq-map-assign')] = t.value;
    if (t.hasAttribute('data-gapq-map-date')) ST.mapDate = t.value;
    if (t.hasAttribute('data-gapq-kpi')) ST.kpiDetail = t.value;
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
    if (t.hasAttribute('data-gapq-ratio-btn')) {
      if (isSiteBlocked(CURCTX)) { ST.ratioMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini. Angka rasio organisasi tidak tampil (simulasi).'; ST.ratioDone = false; render(); return; }
      ST.period = val('[data-gapq-period]') || ST.period;
      if (!ST.period) { ST.ratioMsg = 'Belum tersimpan: pilih periode (Oktober tertutup / November terbuka) dahulu.'; ST.ratioDone = false; render(); return; }
      ST.ratioDone = true; ST.ratioMsg = 'Rasio dihitung lokal (simulasi) untuk periode ' + (ST.period === 'nov' ? 'November 2026 (terbuka, parsial)' : 'Oktober 2026 (tertutup)') + '.'; render(); ok('gap-q04-ratios'); return;
    }
    if (t.hasAttribute('data-gapq-kpi-btn')) {
      ST.kpiDetail = val('[data-gapq-kpi]') || ST.kpiDetail || 'Gross profit margin';
      if (!ST.ratioDone) { ST.ratioMsg = 'Hitung rasio dahulu (simulasi).'; render(); return; }
      render(); ok('gap-q04-detail'); return;
    }
    if (t.hasAttribute('data-gapq-conn-btn')) {
      if (!canDetailNow()) { ST.connMsg = 'Ditolak: rincian ERP hanya Finance/Executive (simulasi).'; render(); return; }
      ST.connSource = val('[data-gapq-conn-source]') || ST.connSource;
      if (!ST.connSource) { ST.connMsg = 'Belum tersimpan: pilih sumber ERP dahulu.'; ST.connDone = false; render(); return; }
      ST.connDone = true; ST.connMsg = 'Trial balance contoh disinkronkan read-only (simulasi).'; render(); ok('gap-q01-sync'); return;
    }
    if (t.hasAttribute('data-gapq-write-btn')) {
      if (!canDetailNow()) { ST.writeBlocked = 'Ditolak: rincian ERP hanya Finance/Executive (simulasi).'; render(); return; }
      ST.writeBlocked = 'Ditolak: konektor ini read-only — tidak ada operasi tulis/penjurnalan yang tersedia (simulasi).'; render(); return;
    }
    if (t.hasAttribute('data-gapq-ro-btn')) {
      if (!canDetailNow()) { ST.connMsg = 'Ditolak: rincian ERP hanya Finance/Executive (simulasi).'; render(); return; }
      ST.roDone = true; ST.writeBlocked = ST.writeBlocked || 'Uji tulis ditolak pada sesi ini.'; render(); ok('gap-q01-readonly'); return;
    }
    if (t.hasAttribute('data-gapq-map-date-btn')) {
      if (!canDetailNow()) { ST.mapMsg = 'Ditolak: mapping COA hanya Finance/Executive (simulasi).'; render(); return; }
      ST.mapDate = val('[data-gapq-map-date]') || ST.mapDate;
      if (!ST.mapDate || ST.mapDate < '2026-01-01') { ST.mapMsg = 'Tidak ada versi mapping pada tanggal ini — pilih tanggal mulai 1 Jan 2026. Langkah tidak maju.'; ST.mapDone = false; render(); return; }
      ST.mapDone = true; ST.mapVersion = ST.mapDate < '2026-07-01' ? 'v2' : ST.mapVersion;
      ST.mapMsg = 'Versi aktif pada ' + ST.mapDate + ': ' + ST.mapVersion + ' (contoh simulasi).'; render(); ok('gap-q02-date'); return;
    }
    if (t.hasAttribute('data-gapq-map-save')) {
      if (!canDetailNow()) { ST.mapMsg = 'Ditolak: mapping COA hanya Finance/Executive (simulasi).'; render(); return; }
      ST.mapAssign['6-9100'] = val('[data-gapq-map-assign="6-9100"]') || ST.mapAssign['6-9100'];
      ST.mapAssign['7-1000'] = val('[data-gapq-map-assign="7-1000"]') || ST.mapAssign['7-1000'];
      if (!ST.mapAssign['6-9100'] || !ST.mapAssign['7-1000']) { ST.mapMsg = 'Belum tersimpan: kedua exception harus dipilih kategorinya dahulu (IFRS/PSAK).'; render(); return; }
      ST.mapVersion = 'v4'; ST.mapMsg = 'Mapping v4 draf lokal tersimpan (simulasi); akun aktif 100% terpetakan. Persetujuan resmi tetap terbuka.';
      lsSave(); render(); ok('gap-q02-map'); return;
    }
    if (t.hasAttribute('data-gapq-dict-btn')) {
      if (isSiteBlocked(CURCTX)) { ST.dictMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini (simulasi).'; render(); return; }
      ST.dictNote = val('[data-gapq-dict-note]');
      if (!String(ST.dictNote).trim()) { ST.dictMsg = 'Belum tersimpan: isi catatan perubahan kamus dahulu.'; render(); return; }
      ST.dictVersion = ST.dictVersion === 'v3' ? 'v4' : 'v' + (parseInt(ST.dictVersion.slice(1), 10) + 1);
      ST.dictAudit.unshift({ at: 'Simulasi lokal (perubahan kamus)', text: 'Kamus rumus ' + ST.dictVersion + ' — ' + ST.dictNote.trim() });
      ST.dictMsg = 'Versi kamus ' + ST.dictVersion + ' tercatat di audit log lokal (simulasi).'; ST.dictNote = ''; lsSave(); render(); ok('gap-q13-version'); return;
    }
    if (t.hasAttribute('data-gapq-health-approve')) {
      if (isSiteBlocked(CURCTX)) { ST.healthMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini (simulasi).'; render(); return; }
      var hc = healthCalc(ST.weights || []);
      if (hc.total !== 100) { ST.healthMsg = 'Belum dapat disetujui: total bobot harus tepat 100% (sekarang ' + hc.total + '%). Langkah tidak maju.'; render(); return; }
      ST.approved = { total: hc.total, score: hc.score, band: hc.band };
      ST.healthMsg = 'Bobot ditandai disetujui CFO klien (simulasi lokal) — skor ' + hc.score + ' · ' + hc.band[0] + '.'; lsSave(); render(); ok('gap-q03-approve'); return;
    }
    if (t.hasAttribute('data-gapq-health-recalc')) {
      var hc2 = healthCalc(ST.weights || []);
      ST.healthMsg = 'Skor dihitung ulang lokal (simulasi): ' + hc2.score + ' · ' + hc2.band[0] + ' (total bobot ' + hc2.total + '%).'; render(); ok('gap-q03-recalc'); return;
    }
    if (t.hasAttribute('data-gapq-health-reset')) {
      ST.weights = X.BH_COMPONENTS.map(function (c) { return { key: c.key, label: c.label, weight: c.weight, score: c.score }; });
      ST.healthMsg = 'Bobot dikembalikan ke awal contoh (simulasi).'; render(); return;
    }
    if (t.hasAttribute('data-gapq-proj-btn')) {
      if (isSiteBlocked(CURCTX)) { ST.projMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini. Proyeksi organisasi tidak dihasilkan (simulasi).'; ST.projDone = false; render(); return; }
      ST.projModel = val('[data-gapq-proj-model]') || ST.projModel;
      if (!ST.projModel) { ST.projMsg = 'Belum tersimpan: pilih metode deret waktu dahulu. Proyeksi tidak dihasilkan.'; ST.projDone = false; render(); return; }
      ST.projDone = true; ST.projMsg = 'Proyeksi 3 bulan dihasilkan model statistik deret waktu (simulasi; bukan LLM).'; render(); ok('gap-q10-generate'); return;
    }
    if (t.hasAttribute('data-gapq-proj-detail-btn')) {
      ST.projMetric = val('[data-gapq-proj-metric]') || ST.projMetric;
      ST.projDetailMsg = ST.projMetric + ': ' + (BACKTEST[ST.projMetric] || '') + ' pada backtest 6 bulan; rentang keyakinan 80% tampil di tabel proyeksi.';
      render(); ok('gap-q10-detail'); return;
    }
    if (t.hasAttribute('data-gapq-rbac-btn')) {
      var role2 = activeRole(CURCTX);
      var scoped2 = outletScope(CURCTX).scoped;
      var can2 = !scoped2 && (role2 === 'finance' || role2 === 'executive');
      ST.rbacDone = true;
      ST.rbacMsg = scoped2 ? 'Akses rincian ditolak: sesi terbatas-outlet (simulasi); tidak ada pemetaan outlet ke site, jadi tidak ada angka site/organisasi. Akses diaudit lokal.' : (can2 ? 'Akses rincian diizinkan untuk Finance/Executive (simulasi); akses diaudit lokal.' : 'Akses rincian ditolak: peran aktif bukan Finance/Executive (simulasi); hanya agregat aman. Akses diaudit lokal.');
      ST.accessLog = [can2 ? 'Rincian akun dibuka — Finance/Executive terverifikasi (simulasi).' : 'Rincian akun ditolak — peran aktif tidak terbukti Finance/Executive (simulasi).', 'Di Edge tetap lokal: jejak akses tidak keluar dari browser (simulasi).'].concat(ST.accessLog).slice(0, 4);
      render(); ok('gap-q12-rbac'); return;
    }
    if (t.hasAttribute('data-gapq-site-btn')) {
      if (isSiteBlocked(CURCTX)) { ST.siteMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini — tidak ada assignment site yang dibuat (simulasi).'; ST.siteDone = false; render(); return; }
      ST.siteScope = val('[data-gapq-site]') || ST.siteScope;
      if (!ST.siteScope) { ST.siteMsg = 'Belum tersimpan: pilih site dahulu.'; ST.siteDone = false; render(); return; }
      if (ST.siteScope !== OWN_SITE) { ST.siteMsg = 'Di luar cakupan site Anda: Site Manager hanya melihat site-nya (' + OWN_SITE + '). Langkah tidak maju.'; ST.siteDone = false; render(); return; }
      ST.siteDone = true; ST.siteMsg = 'Cakupan site diterapkan lokal (simulasi).'; render(); ok('gap-q12-site'); return;
    }
    if (t.hasAttribute('data-gapq-ai-send')) {
      if (isSiteBlocked(CURCTX)) { ST.aiMsg = 'Ditolak: tidak ada pemetaan outlet ke site untuk sesi terbatas-outlet ini. Jawaban angka organisasi tidak diberikan (simulasi).'; render(); return; }
      var q = String(val('[data-gapq-ai-q]') || ST.aiQ || '').trim();
      if (!q) { ST.aiMsg = 'Belum tersimpan: tulis pertanyaan dahulu.'; render(); return; }
      ST.aiQ = '';
      if (/investasi|kredit|saham|pinjaman/i.test(q)) {
        ST.aiMsg = 'Ditolak (simulasi): AI Chat keuangan tidak dapat memberi saran investasi/kredit. Angka hanya dari Metric Engine dengan sitasi laporan.';
        ST.aiAnswers.push({ q: q, pre: 'Penolakan:', cite: 'tidak memberi saran investasi/kredit.', post: 'Silakan tanya perubahan angka dengan sitasi.' });
        render(); return;
      }
      if (/neraca|der|debt to equity|utang terhadap ekuitas/i.test(q)) {
        ST.aiAnswers.push({ q: q, pre: 'DER = 1,32x (total liabilitas Rp 14,8 M ÷ ekuitas Rp 11,2 M) — angka Metric Engine. Sitasi:', cite: 'Neraca 30 Nov 2026', post: '(periode terbuka, parsial).' });
        ST.aiMsg = 'Dijawab dari Metric Engine dengan sitasi neraca (simulasi).'; render(); ok('gap-q11-citation'); return;
      }
      if (/gpm|margin kotor|laba kotor/i.test(q)) {
        ST.aiAnswers.push({ q: q, pre: 'GPM = 40,0% ((pendapatan Rp 11,8 M − HPP Rp 7,08 M) ÷ Rp 11,8 M) vs Okt 38,9% — angka Metric Engine. Sitasi:', cite: 'Laporan laba rugi Nov 2026', post: 'vs Okt 2026.' });
        ST.aiMsg = 'Dijawab dari Metric Engine dengan sitasi laba rugi (simulasi).'; render(); ok('gap-q11-answer'); return;
      }
      ST.aiAnswers.push({ q: q, pre: 'Kas operasional Rp 1,43 M (Metric Engine). Sitasi:', cite: 'Laporan arus kas Nov 2026', post: '(periode parsial).' });
      ST.aiMsg = 'Dijawab dari Metric Engine dengan sitasi arus kas (simulasi).'; render(); ok('gap-q11-answer'); return;
    }
  }
  var lastIdentityKey = null;
  function mount(box, ctx) {
    host = box; CURCTX = ctx; disposed = false;
    // While the guided-journey guide is active it floats at the bottom
    // (collapsed toggle on mobile); extra bottom padding on this host lets
    // the user scroll the last control clear of it instead of it staying
    // blocked behind the toggle at maximum scroll.
    try { if (window.ETDemo && window.ETDemo.active) box.style.paddingBottom = '190px'; } catch (e) {}
    var idNow = identityOf(ctx);
    var idKey = idNow ? idNow.tenant + '|' + idNow.user : null;
    if (idKey !== lastIdentityKey) { ST = defaultSTfn(); lastIdentityKey = idKey; }
    var hasId = lsInit(ctx);
    if (hasId) lsApply(lsLoad());
    box.removeEventListener('input', onInput); box.removeEventListener('change', onChange); box.removeEventListener('click', onClick);
    box.addEventListener('input', onInput); box.addEventListener('change', onChange); box.addEventListener('click', onClick);
    if (X) { render(); return; }
    Xp = Xp || App.lib('lib/esthinkExpansion.js');
    Xp.then(function (lib) { X = lib; if (host === box) render(); })
      .catch(function (e) { if (host === box) box.innerHTML = String(ui.errorState({ message: e.message })); });
  }
  window.FinGap = { mount: mount };
})();
