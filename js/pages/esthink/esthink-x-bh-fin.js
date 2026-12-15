// Business Health — Financial Health — port of HEAD:BusinessHealth.jsx (BhFinancialHealth)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js.
App.page('esthink-x-bh-fin', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  await App.load('js/pages/esthink/components/financial-analysis.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  function ratio(v, dp) { return v == null || isNaN(v) ? 'N/A' : v.toFixed(dp == null ? 2 : dp).replace('.', ','); }
  function div(a, b) { return b > 0 ? a / b : null; }

  // Kamus rumus versi simulasi lokal. Perubahan versi dicatat di audit log halaman ini.
  var st = { version: 'v3', audit: [
    { at: '2026-12-01 09:00 (simulasi)', text: 'Kamus rumus versi v3 diterbitkan — disetujui Finance klien.' },
    { at: '2026-11-30 23:59 (simulasi)', text: 'Periode Oktober 2026 ditutup (closed) di sistem akuntansi.' }
  ] };

  function dictRows(ver) {
    var ann = ver === 'v3';
    return [
      ['Gross profit margin', 'Margin laba kotor atas pendapatan.', '(Pendapatan − HPP) ÷ Pendapatan', 'Penjualan Barang; Harga Pokok Penjualan'],
      ['Net profit margin', 'Margin laba bersih atas pendapatan.', 'Laba bersih ÷ Pendapatan', 'Penjualan Barang; beban operasional (6-xxxx)'],
      ['EBITDA margin', 'Margin EBITDA; ukuran non-IFRS.', 'EBITDA ÷ Pendapatan', 'Penjualan Barang; HPP; beban operasional'],
      ['Current ratio', 'Kemampuan membayar liabilitas jangka pendek.', 'Aset lancar ÷ Liabilitas jangka pendek', 'Aset lancar (1-xxxx); Liabilitas JP (2-xxxx)'],
      ['Quick ratio', 'Likuiditas tanpa persediaan.', '(Aset lancar − Persediaan) ÷ Liabilitas jangka pendek', 'Aset lancar; Persediaan (1-2xxx); Liabilitas JP'],
      ['Debt to equity', 'Struktur pendanaan utang terhadap ekuitas.', 'Total liabilitas ÷ Ekuitas', 'Liabilitas (2-xxxx); Ekuitas (3-xxxx)'],
      ['ROA', 'Imbal hasil atas rata-rata aset.' + (ann ? ' Dianualisasi ×12 dari laba periode.' : ' Versi v2: tanpa annualisasi.'), 'Laba bersih ' + (ann ? '× 12 ' : '') + '÷ Rata-rata total aset', 'Laba bersih; Total aset rata-rata (1-xxxx)'],
      ['ROE', 'Imbal hasil atas rata-rata ekuitas.' + (ann ? ' Dianualisasi ×12 dari laba periode.' : ' Versi v2: tanpa annualisasi.'), 'Laba bersih ' + (ann ? '× 12 ' : '') + '÷ Rata-rata ekuitas', 'Laba bersih; Ekuitas rata-rata (3-xxxx)']
    ];
  }

  function canDetailFin() {
    var auth = (ctx && ctx.state && ctx.state.auth) || {};
    var r = auth.esthinkRole ? String(auth.esthinkRole).trim().toLowerCase() : '';
    return r === 'finance' || r === 'executive';
  }
  function render() {
    if (disposed) return;
    var B = X.BH_BS, P = X.BH_PL, ann = st.version === 'v3';
    var cards = [
      ['Gross profit margin', div(P.revenue - P.cogs, P.revenue), 'pct', 'laba kotor ÷ pendapatan'],
      ['Net profit margin', div(P.netIncome, P.revenue), 'pct', 'laba bersih ÷ pendapatan'],
      ['EBITDA margin', div(P.ebitda, P.revenue), 'pct', 'ukuran non-IFRS'],
      ['Current ratio', div(B.currentAssets, B.currentLiab), 'ratio', 'aset lancar ÷ liabilitas jangka pendek'],
      ['Quick ratio', div(B.currentAssets - B.inventory, B.currentLiab), 'ratio', '(aset lancar − persediaan) ÷ liabilitas JP'],
      ['Debt to equity', div(B.totalLiab, B.equity), 'ratio', 'total liabilitas ÷ ekuitas'],
      ['ROA' + (ann ? ' (annualized)' : ' (v2)'), div(P.netIncome * (ann ? 12 : 1), B.totalAssetsAvg), 'pct', 'laba bersih ÷ rata-rata total aset'],
      ['ROE' + (ann ? ' (annualized)' : ' (v2)'), div(P.netIncome * (ann ? 12 : 1), B.equityAvg), 'pct', 'laba bersih ÷ rata-rata ekuitas']
    ];
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing.' })}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" aria-label="Status periode">
        <span class="badge badge-warn">Periode November 2026: Terbuka (parsial — belum tutup buku)</span>
        <span class="badge badge-up">Periode Oktober 2026: Tertutup</span>
        <span class="badge badge-unknown">Kamus rumus: ${st.version}${ann ? ' (aktif)' : ' (arsip — bukan versi aktif)'}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-top:12px">
        ${cards.map(function (c) { return ui.kpiCard({ label: c[0], value: c[2] === 'pct' ? (c[1] == null ? 'N/A' : X.pct(c[1] * 100)) : ratio(c[1]), sub: c[3], icon: 'Scale', na: c[1] == null }); })}
      </div>
      ${ui.sectionCard({ title: 'Kamus rumus keuangan', sub: 'Setiap KPI: definisi dan formula; sumber akun hanya tampil untuk Finance/Executive (tersamar untuk peran lain), dan versi. Beralih versi hanya mengubah tampilan simulasi lokal dan dicatat di audit log di bawah.', style: 'margin-top:14px', body: h`
        <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:12px">
          ${ui.field({ label: 'Versi kamus yang ditampilkan', span: 1, control: h`<select class="select" data-qf-version aria-label="Versi kamus rumus">${h`<option value="v3"${ann ? ' selected' : ''}>v3 — aktif (disetujui Finance klien)</option><option value="v2"${ann ? '' : ' selected'}>v2 — arsip (ROA/ROE tanpa annualisasi)</option>`}</select>` })}
        </div>
        <table class="table"><thead><tr><th>KPI</th><th>Definisi</th><th>Formula</th><th>Sumber akun</th><th>Versi</th></tr></thead>
        <tbody>${dictRows(st.version).map(function (r) { return h`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td style="font-family:var(--font-mono)">${r[2]}</td><td>${canDetailFin() ? r[3] : '•••• tersamar (bukan Finance/Executive)'}</td><td><span class="badge ${ann ? 'badge-up' : 'badge-unknown'}">${st.version}</span></td></tr>`; })}</tbody></table>
        <div style="font-size:11px;color:var(--text-300);margin-top:8px">Sumber angka: pemetaan COA dan trial balance sistem akuntansi. Penyebut kosong (0/tidak terkonfigurasi) menampilkan N/A.</div>` })}
      ${ui.sectionCard({ title: 'Audit log perubahan kamus (simulasi lokal)', sub: 'Catatan lokal halaman ini — bukan log audit server. Perubahan versi di atas menambahkan entri baru.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:6px">${st.audit.map(function (a) { return h`<div style="display:flex;gap:10px;font-size:12px;border:1px solid var(--border-base);border-radius:6px;padding:8px 12px"><span style="font-family:var(--font-mono);color:var(--text-300);flex-shrink:0">${a.at}</span><span>${a.text}</span></div>`; })}</div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Financial Health', domain: 'Business Health', subtitle: 'Rasio profitabilitas, likuiditas, dan solvabilitas', actions: shared.studioButton('tpl-fin-health'), body: body })) + '<div data-gap-q-box style="margin-top:14px"></div>';
    if (window.FinGap) window.FinGap.mount(el.querySelector('[data-gap-q-box]'), ctx);
  }
  function onChange(e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-qf-version') != null && t.value !== st.version) {
      st.version = t.value;
      st.audit.unshift({ at: 'Simulasi lokal (perubahan tampilan)', text: 'Versi kamus yang ditampilkan diganti ke ' + st.version + ' oleh Finance Analyst (simulasi).' });
      render();
    }
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
