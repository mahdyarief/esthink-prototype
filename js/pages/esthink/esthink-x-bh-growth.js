// Business Health — Growth & Efficiency — port of HEAD:BusinessHealth.jsx (BhGrowth)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js. Add-on key matches React useAdvanced.
// Confidence band via K1 rangeBand (80% rentang keyakinan, React Area band=[lo,hi]).
App.page('esthink-x-bh-growth', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  var ADDON_KEY = 'atlasone_esthink_bh_advanced';
  var adv = false;
  try { adv = localStorage.getItem(ADDON_KEY) === '1'; } catch (e) { adv = false; }
  function setAdv(v) { adv = v; try { localStorage.setItem(ADDON_KEY, v ? '1' : '0'); } catch (e) { /* */ } render(); }
  function lockHtml(note) {
    return h`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px dashed var(--border-base);border-radius:8px;background:var(--bg-overlay)">
      ${App.icon('Lock', 16, { style: 'color:var(--text-300)' })}
      <div style="flex:1;font-size:12px;color:var(--text-200)">${note || 'Bagian ini termasuk add-on <b>Business Health Advanced</b>. Terkunci tanpa add-on aktif mengikuti status Module License — jalur upgrade: hubungi Estrada untuk mengaktifkan add-on.'}</div>
      <button type="button" class="btn-sm-outline" data-action="bh-addon-enable">Simulasikan add-on aktif</button>
    </div>`;
  }

  // Ambang varians per akun (FR-Q08) + detail estimasi dampak ke tindakan lokal (FR-Q09).
  var DEFAULT_THR = { 'Pendapatan': 3, 'HPP': 5, 'Beban SDM': 5, 'Beban utilitas': 10, 'Beban pemasaran': 10 };
  var IMPACT = {
    'Pendapatan': 'Tinjau pipeline penjualan bulan berjalan; percepat penagihan agar pendapatan stimulan tidak tertunda ke bulan berikut.',
    'HPP': 'Periksa harga beli & stok; jejak selisih ke pembelian/penggunaan bahan bulan ini.',
    'Beban SDM': 'Tinjau lembur dan rekrutmen; konfirmasi ke HR mengenai mutasi/biaya tambahan.',
    'Beban utilitas': 'Bandingkan tagihan utilitas dengan pemakaian; periksa kebocoran/konsumsi abnormal.',
    'Beban pemasaran': 'Tinjau kampanye berjalan; geser anggaran yang belum terpakai ke kuartal berikut.'
  };
  var st = { thr: {}, done: {} };
  X.BH_BUDGET.forEach(function (b) { st.thr[b.account] = DEFAULT_THR[b.account] == null ? 5 : DEFAULT_THR[b.account]; });

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var flagged = X.BH_BUDGET.map(function (b) {
      var v = b.budget > 0 ? (b.actual - b.budget) / b.budget * 100 : null;
      var fav = v == null ? null : (b.kind === 'rev' ? v >= 0 : v <= 0);
      var thr = Number(st.thr[b.account]) || 0;
      var breach = v != null && Math.abs(v) > thr;
      var impact = v == null ? null : Math.abs(b.actual - b.budget);
      return { b: b, v: v, fav: fav, thr: thr, breach: breach, impact: impact };
    });
    var breachRows = flagged.filter(function (r) { return r.breach; });

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka — bulan berjalan dapat berubah sampai tutup buku.' })}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" aria-label="Status periode">
        <span class="badge badge-warn">Periode November 2026: Terbuka (parsial — bulan berjalan)</span>
        <span class="badge badge-up">Periode Oktober 2026: Tertutup</span>
      </div>
      ${ui.sectionCard({ title: 'Budget vs actual (bulan berjalan)', sub: '(Aktual − anggaran) ÷ anggaran. Favorable/unfavorable mengikuti jenis akun: pendapatan naik favorable; beban naik unfavorable. Ambang dapat diatur per akun.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${flagged.map(function (r) {
            var b = r.b, tone = r.v == null ? 'var(--text-300)' : r.fav ? 'var(--up)' : 'var(--down)';
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${r.breach ? 'var(--warn)' : tone}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="font-size:12.5px;font-weight:600">${b.account}</span><span class="badge ${r.v == null ? 'badge-unknown' : r.fav ? 'badge-up' : 'badge-down'}">${r.v == null ? 'N/A' : r.fav ? 'Favorable' : 'Unfavorable'}</span></div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0;color:${tone}">${r.v == null ? 'N/A' : (r.v >= 0 ? '+' : '−') + X.pct(Math.abs(r.v))}</div>
              <div style="font-size:11.5px;color:var(--text-300)">Aktual ${X.rp(b.actual)} · anggaran ${b.budget > 0 ? X.rp(b.budget) : 'belum dikonfigurasi (N/A)'} · jenis: ${b.kind === 'rev' ? 'pendapatan' : 'beban'}</div>
              <label style="display:block;font-size:10.5px;color:var(--text-300);margin-top:8px">Ambang varians (%) — sesudah ambang ini akun ditandai<input type="number" min="0" class="input" data-qg-thr="${b.account}" aria-label="Ambang varians ${b.account}" value="${r.thr}" style="margin-top:2px"></label>
              ${r.breach ? h`<div style="font-size:11px;color:var(--warn);margin-top:6px">Di luar ambang ${String(r.thr).replace('.', ',')}% — lihat detail dampak di bawah.</div>` : ''}
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Detail estimasi dampak & tindakan lokal', sub: 'Label estimasi: dampak = |aktual − anggaran| pada bulan berjalan; tindakan bersifat lokal/manual — tidak mengubah data akuntansi.', style: 'margin-top:14px', body: breachRows.length ? h`
        <div style="display:grid;gap:8px">${breachRows.map(function (r) {
          var done = !!st.done[r.b.account];
          return h`<div style="display:flex;gap:10px;align-items:flex-start;border:1px solid var(--border-base);border${done ? '-top' : '-left'}:3px solid ${done ? 'var(--up)' : 'var(--warn)'};border-radius:6px;padding:10px 14px;font-size:12.5px">
            ${App.icon(done ? 'CheckCircle2' : 'AlertTriangle', 15, { style: 'color:' + (done ? 'var(--up)' : 'var(--warn)') + ';flex-shrink:0;margin-top:1px' })}
            <div style="flex:1">
              <div><b>${r.b.account}</b> — estimasi dampak <b>${X.rp(r.impact)}</b> (varians ${(r.v >= 0 ? '+' : '−') + X.pct(Math.abs(r.v))}, ambang ${String(r.thr).replace('.', ',')}%, ${r.fav ? 'favorable' : 'unfavorable'}). Rumus: |aktual − anggaran|; asumsi: angka bulan berjalan (simulasi).</div>
              <div style="color:var(--text-300);margin-top:3px">Tindakan lokal: ${IMPACT[r.b.account] || 'Periksa penyebab varians dengan pemilik akun.'}</div>
            </div>
            <button type="button" class="btn-sm-outline" data-qg-done="${r.b.account}" aria-pressed="${done}">${done ? 'Sudah ditindaklanjuti' : 'Tandai ditindaklanjuti'}</button>
          </div>`;
        })}</div>` : ui.emptyState({ title: 'Tidak ada akun di luar ambang', hint: 'Semua akun berada dalam ambang varians yang diatur. Naikkan/turunkan ambang per akun untuk melihat alert.' }) })}
      ${ui.sectionCard({ title: 'Proyeksi pendapatan 3 bulan (Rp M)', sub: 'Model statistik dengan rentang keyakinan 80% dan backtest; bukan output LLM (ADR-37). Proyeksi opsional tetap terkunci tanpa add-on — tidak diperluas.', style: 'margin-top:14px', body: h`
        ${!adv ? lockHtml() : h`<div data-qg-chart style="min-height:220px"></div>
          <div style="font-size:11px;color:var(--text-300)">Backtest 6 bulan: MAPE 4,1%. <button type="button" class="btn-sm-ghost" data-action="bh-addon-disable">Kembalikan ke tanpa add-on</button></div>`}` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Business Health — Growth & Efficiency', domain: 'Business Health', subtitle: 'Pertumbuhan pendapatan, budget vs actual per akun, ambang varians, dan proyeksi 3 bulan', actions: shared.studioButton('tpl-fin-health'), body: body }));
    if (adv) {
      var months = X.BH_TREND.map(function (t) { return t.m; }).concat(X.BH_PROJECTION.map(function (p) { return p.m; }));
      var nulls = X.BH_PROJECTION.map(function () { return null; });
      var leadNulls = X.BH_TREND.map(function () { return null; });
      var bandLo = X.BH_TREND.map(function (t) { return t.rev; }).concat(X.BH_PROJECTION.map(function (p) { return p.lo; }));
      var bandHi = X.BH_TREND.map(function (t) { return t.rev; }).concat(X.BH_PROJECTION.map(function (p) { return p.hi; }));
      shared.mountChart(charts, el.querySelector('[data-qg-chart]'), {
        type: 'combo', height: 220, legend: true,
        categories: months,
        series: [
          { name: 'Aktual', type: 'line', data: X.BH_TREND.map(function (t) { return t.rev; }).concat(nulls) },
          { name: 'Proyeksi', type: 'line', dashed: true, data: leadNulls.concat(X.BH_PROJECTION.map(function (p) { return p.p; })) }
        ],
        colors: ['#0ea5e9', '#8b5cf6'],
        rangeBand: { name: 'Rentang keyakinan 80%', lower: bandLo, upper: bandHi, color: '#c4b5fd', opacity: 0.25 },
        yaxis: { min: 8, max: 14 }
      }, function () { return disposed; });
    }
  }
  function onChange(e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-qg-thr') != null) { st.thr[t.getAttribute('data-qg-thr')] = Math.max(0, Number(t.value) || 0); render(); if (st.thr[t.getAttribute('data-qg-thr')] === 0 && el.querySelector('[data-qg-done]')) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbh-thr' })); }
  }
  function onClick(e) {
    var doneBtn = e.target.closest && e.target.closest('[data-qg-done]');
    if (doneBtn) { var k = doneBtn.getAttribute('data-qg-done'); st.done[k] = !st.done[k]; render(); if (st.done[k]) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbh-done' })); return; }
    if (e.target.closest && e.target.closest('[data-action="bh-addon-enable"]')) { setAdv(true); return; }
    if (e.target.closest && e.target.closest('[data-action="bh-addon-disable"]')) { setAdv(false); return; }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
