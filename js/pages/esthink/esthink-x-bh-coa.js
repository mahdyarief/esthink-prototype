// COA Mapping — port of HEAD:BusinessHealth.jsx (BhCoaMapping)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-bh-coa', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var X;
  await App.load('js/pages/esthink/components/financial-analysis.js');
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var CATS = ['Pendapatan', 'HPP', 'Beban SDM', 'Beban Utilitas', 'Beban Operasional Lain', 'Pendapatan Lain-lain', 'Aset Lancar', 'Liabilitas Jangka Pendek'];
  var rows = X.COA_MAP.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; });
  // Contoh simulasi lokal (bukan trial balance nyata): saldo contoh per kode akun,
  // tanggal berlaku versi mapping. Hilang saat halaman ditutup.
  var SAMPLE_BALANCE = { '4-1000': 5200000000, '4-2000': 2100000000, '5-1000': 3400000000, '6-1100': 980000000, '6-2300': 420000000, '6-9100': 260000000, '1-1200': 3100000000, '2-1100': 2700000000, '7-1000': 85000000 };
  var VERSIONS = [
    { v: 'v2', from: '2026-01-01', to: '2026-06-30', label: 'v2 · 1 Jan – 30 Jun 2026' },
    { v: 'v3', from: '2026-07-01', to: '', label: 'v3 · mulai 1 Jul 2026' }
  ];
  var effDate = '2026-11-01';
  var accessTrail = [];

  function activeRole() {
    var st = (ctx && ctx.state) || {};
    var auth = st.auth || {};
    // esthinkRole adalah peran ESTHINK aktif; auth.role generik (company_user)
    // hanya cadangan bila esthinkRole absen. Jika esthinkRole ada (mis.
    // executive/outlet_mgr), nilai itu yang dipakai sepenuhnya — outlet_mgr
    // dan peran tak dikenal tidak mendapat rincian.
    var r = auth.esthinkRole || null; // fail-closed: esthinkRole only; no generic-role fallback
    return r ? String(r).trim().toLowerCase() : '';
  }
  // Gagal tertutup: rincian akun hanya untuk Finance/Executive yang terbukti dari konteks aktif.
  // Tidak ada peran baru dan tidak ada pemilih peran di UI.
  var canDetail = (function () { var r = activeRole(); return r === 'finance' || r === 'executive'; })();
  function logAccess(action, result) { accessTrail.push({ action: action, result: result }); }
  if (!accessTrail.length) logAccess(canDetail ? 'Rincian akun dibuka' : 'Rincian akun ditolak — ditampilkan agregat aman saja', canDetail ? 'Finance/Executive terverifikasi dari konteks aktif' : 'Peran aktif tidak terbukti sebagai Finance/Executive');

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function statusMeta(s) {
    if (s === 'mapped') return ['var(--up)', 'Terpetakan'];
    if (s === 'exception') return ['var(--warn)', 'Exception'];
    return ['var(--down)', 'Belum'];
  }
  function activeVersion(date) {
    for (var i = VERSIONS.length - 1; i >= 0; i--) {
      if (date >= VERSIONS[i].from && (!VERSIONS[i].to || date <= VERSIONS[i].to)) return VERSIONS[i];
    }
    return null;
  }
  function rpNum(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }

  function render() {
    if (disposed) return;
    var issues = rows.filter(function (r) { return r.status !== 'mapped'; }).length;
    var mapped = rows.filter(function (r) { return r.status === 'mapped'; }).length;
    var tbTotal = rows.reduce(function (a, r) { return a + (SAMPLE_BALANCE[r.code] || 0); }, 0);
    var mappedTotal = rows.reduce(function (a, r) { return a + (r.status === 'mapped' ? (SAMPLE_BALANCE[r.code] || 0) : 0); }, 0);
    var openTotal = tbTotal - mappedTotal;
    var ver = activeVersion(effDate);
    var body = h`
      ${ui.inlineNotice({ tone: issues ? 'warn' : 'info', body: issues ? (issues + ' akun belum dipetakan atau berstatus exception. Angka Business Health ditandai "sebagian" sampai semua akun terpetakan.') : 'Semua akun sudah dipetakan.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Akun aktif', value: String(rows.length), sub: 'semua akun sumber pada contoh ini', icon: 'Layers' })}
        ${ui.kpiCard({ label: 'Terpetakan', value: X.pct(rows.length ? mapped / rows.length * 100 : 0), sub: mapped + ' dari ' + rows.length + ' akun', tone: mapped === rows.length ? 'up' : 'warn', icon: 'Link2' })}
        ${ui.kpiCard({ label: 'Exception / belum terpetakan', value: String(issues), sub: 'ditampilkan sebagai exception, bukan disembunyikan', tone: issues ? 'warn' : 'up', icon: 'AlertTriangle' })}
      </div>
      ${canDetail ? h`
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">
        ${rows.map(function (r, i) {
          var meta = statusMeta(r.status);
          return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${meta[0]}" data-coa-row>
            <div style="display:flex;justify-content:space-between">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${esc(r.code)}</span>
              <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:${meta[0]}">${meta[1]}</span>
            </div>
            <div style="font-size:12.5px;font-weight:600;margin:4px 0 8px">${r.name}</div>
            <select aria-label="Kategori ${r.name}" data-coa-index="${i}" class="select" style="width:100%">
              <option value="">— pilih kategori laporan —</option>
              ${CATS.map(function (c) { return h`<option${r.category === c ? ' selected' : ''}>${c}</option>`; })}
            </select>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">Versi ${esc(r.version)} · berlaku mulai 1 Jul 2026 (contoh simulasi) · saldo contoh ${rpNum(SAMPLE_BALANCE[r.code] || 0)}</div>
          </div>`;
        })}
      </div>` : h`
      ${ui.sectionCard({ title: 'Rincian akun terkunci', sub: 'Fail-closed: rincian akun hanya untuk Finance/Executive yang terbukti dari konteks aktif.', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px" data-coa-locked>
          <div>Rincian per akun (kode, nama, kategori, dan saldo contoh) disembunyikan. Peran aktif sesi ini tidak terbukti sebagai Finance/Executive, jadi halaman hanya menampilkan agregat aman di atas.</div>
          <div style="color:var(--text-300)">Tidak ada akses baru yang diberikan halaman ini; tidak ada pengguna yang dapat menaikkan perannya sendiri di sini. Buka halaman ini dengan sesi Finance/Executive untuk melihat rincian.</div>
        </div>` })}`}
      ${ui.sectionCard({ title: 'Versi mapping bertanggal (simulasi)', sub: 'Mapping berversi dan effective-dated. Tanggal hanya mengubah versi aktif yang ditampilkan pada contoh lokal ini.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <label>Lihat versi aktif pada tanggal
            <input type="date" class="input" style="width:auto;display:block;margin-top:4px" value="${esc(effDate)}" data-coa-effdate aria-label="Tanggal berlaku versi mapping">
          </label>
          <div data-coa-version-active>${ver ? h`<span class="badge badge-up">Versi aktif ${esc(ver.v)}</span> ${esc(ver.label)} · contoh simulasi` : h`<span class="badge badge-warn">Tidak ada versi pada tanggal ini</span> pilih tanggal mulai 1 Jan 2026`}</div>
          <div style="color:var(--text-300)">${canDetail ? 'Mengubah kategori pada kartu di atas hanya mengubah contoh lokal sesi ini (status contoh: terpetakan/belum), bukan versi resmi.' : 'Perubahan kategori tidak tersedia tanpa rincian akun.'}</div>
        </div>` })}
      ${ui.sectionCard({ title: 'Rekonsiliasi dengan trial balance (simulasi)', sub: 'Tie-out dihitung dari saldo contoh lokal; bukan trial balance nyata. Tidak ada operasi tulis atau penjurnalan.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px;font-size:12.5px" data-coa-recon>
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span>Total saldo contoh (trial balance simulasi)</span><strong style="font-family:var(--font-mono)">${rpNum(tbTotal)}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span>Terpetakan ke kategori laporan</span><strong style="font-family:var(--font-mono)">${rpNum(mappedTotal)}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span>Belum terpetakan / exception</span><strong style="font-family:var(--font-mono)">${rpNum(openTotal)}</strong></div>
          <div>Tie-out contoh: <strong>${X.pct(tbTotal ? mappedTotal / tbTotal * 100 : 0)}</strong> terpetakan${openTotal ? ' — selisih harus nol untuk tie-out 100%; selesaikan exception dulu.' : ' — cocok dengan trial balance contoh.'}</div>
          <div style="color:var(--text-300)">ESTHINK hanya membaca hasil pemetaan; halaman ini tidak menjurnal dan tidak melakukan closing.${canDetail ? '' : ' Nilai rupiah per akun tidak ditampilkan tanpa akses rincian; angka di atas adalah agregat contoh.'}</div>
        </div>` })}
      ${ui.sectionCard({ title: 'Jejak akses (sesi ini)', sub: 'Catatan akses lokal pada halaman ini saja; hilang saat halaman ditutup. Audit resmi berada di sistem pencatatan akses.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:6px;font-size:12px" data-coa-trail>
          ${accessTrail.map(function (t) { return h`<div>${esc(t.action)} — <span style="color:var(--text-300)">${esc(t.result)}</span></div>`; })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'COA Mapping', domain: 'Business Health', subtitle: 'Memetakan akun sumber ke kategori laporan Business Health · versi pemetaan v3 · rincian hanya Finance/Executive', body: body })) + '<div data-gap-q-box style="margin-top:14px"></div>';
    if (window.FinGap) window.FinGap.mount(el.querySelector('[data-gap-q-box]'), ctx);
  }
  function onChange(e) {
    if (!e.target.closest) return;
    var dateEl = e.target.closest('[data-coa-effdate]');
    if (dateEl) { effDate = dateEl.value || effDate; render(); return; }
    if (!canDetail) return;
    var sel = e.target.closest('[data-coa-index]');
    if (!sel) return;
    var i = Number(sel.getAttribute('data-coa-index'));
    rows[i].category = sel.value;
    rows[i].status = sel.value ? 'mapped' : 'unmapped';
    logAccess('Kategori akun diubah (contoh lokal)', rows[i].code);
    render();
  }
  el.addEventListener('change', onChange); render();
  return function () { disposed = true; el.removeEventListener('change', onChange); };
});
