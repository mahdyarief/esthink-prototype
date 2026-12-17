// Efisiensi SDM & Tempat Tidur — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcEfficiency)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js.
// Package M: KPI TT dengan TT=0 → N/A, sel staf <5 disembunyikan (suppress), cakupan staf
// estimasi berlabel + confidence, usia klaim per penjamin, margin agregat per unit (metode
// alokasi berlabel, disetujui finance RS — bukan indikator mutu klinis), rekonsiliasi billing.
App.page('esthink-x-hc-eff', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  // ── Keadaan lokal halaman (reset saat unmount). Angka tambahan = SIMULASI. ──
  var unitSel = ''; // '' = semua unit; kunci "Unit|Shift"
  var bedsOverride = null; // null = pakai X.HC_WARD.beds; angka memicu uji TT=0 → N/A
  var touchedBeds = false; // true hanya sesudah pengguna mengubah Uji TT; dipulihkan ke 120 pada langkah yang sama
  // Cakupan staf estimasi (simulasi): label estimasi + confidence, BUKAN individual scoring.
  var COVERAGE = {
    'Rawat Jalan|Pagi': { est: 'Estimasi — cakupan 96%', conf: 'Confidence tinggi' },
    'Rawat Jalan|Siang': { est: 'Estimasi — cakupan 88%', conf: 'Confidence sedang' },
    'Rawat Inap|Pagi': { est: 'Roster HRIS — cakupan 100%', conf: 'Confidence tinggi' },
    'Rawat Inap|Malam': { est: 'Estimasi — cakupan 91%', conf: 'Confidence sedang' },
    'IGD|Pagi': { est: 'Estimasi — cakupan 84%', conf: 'Confidence sedang' },
    'IGD|Malam': { est: 'Tersembunyi — sel < 5 staf disuppress', conf: '—' }
  };
  // Usia klaim per penjamin (simulasi) + rekonsiliasi billing ≥ 99,5%.
  var CLAIM_AGE = [
    { payer: 'BPJS Kesehatan', b0_30: 335, b31_60: 172, b61_90: 64, b90: 39 },
    { payer: 'Asuransi Swasta', b0_30: 68, b31_60: 34, b61_90: 12, b90: 6 },
    { payer: 'Umum / Tunai', b0_30: 0, b31_60: 0, b61_90: 0, b90: 0 }
  ]; // juta Rp
  var RECON = { billingRp: 3257000000, dimuatRp: 3253000000 }; // simulasi; % dihitung
  // Margin agregat per unit (simulasi). Metode alokasi berlabel; disetujui finance RS.
  var MARGIN = [
    { unit: 'Rawat Inap', revenue: 2140000000, biaya: 1580000000 },
    { unit: 'Rawat Jalan', revenue: 640000000, biaya: 512000000 },
    { unit: 'IGD', revenue: 310000000, biaya: 356000000 },
    { unit: 'Penunjang', revenue: 180000000, biaya: 121000000 }
  ];

  function covOf(s) { return COVERAGE[s.unit + '|' + s.shift] || { est: 'Estimasi — cakupan tidak diketahui', conf: 'Confidence rendah' }; }
  function fmtRp(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
  function marginPct(m) { return m.revenue === 0 ? null : (m.revenue - m.biaya) / m.revenue * 100; }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var W = X.HC_WARD;
    var beds = bedsOverride == null ? W.beds : bedsOverride;
    var borNa = !beds;
    var revPerBed = borNa ? null : W.revPerBed;
    var claimTotal = X.HC_CLAIMS.reduce(function (a, c) { return a + c.diajukan; }, 0);
    var pendDisp = X.HC_CLAIMS.reduce(function (a, c) { return a + c.pending + c.dispute; }, 0);
    var reconPct = RECON.billingRp ? RECON.dimuatRp / RECON.billingRp * 100 : 0;
    var reconOk = reconPct >= 99.5;
    var staffRows = X.HC_STAFF.filter(function (s) { return !unitSel || (s.unit + '|' + s.shift) === unitSel; });
    var visibleStaff = staffRows.filter(function (s) { return s.staff >= 5; });
    var suppressed = staffRows.filter(function (s) { return s.staff < 5; });
    var totalMarginRev = MARGIN.reduce(function (a, m) { return a + m.revenue; }, 0);
    var totalMargin = MARGIN.reduce(function (a, m) { return a + (m.revenue - m.biaya); }, 0);

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual. Angka cakupan, usia klaim, dan margin di bawah adalah simulasi.' })}
      <div class="card" style="padding:12px 16px;margin-top:12px;display:flex;flex-direction:row;justify-content:flex-start;gap:12px;flex-wrap:wrap;align-items:end">
        <label style="font-size:11px;color:var(--text-300)">Unit & shift
          <select aria-label="Pilih unit dan shift" class="select" style="width:auto;min-width:220px;display:block;margin-top:4px" data-xhceff-unit>
            <option value="">Semua unit & shift</option>
            ${X.HC_STAFF.map(function (s) { var k = s.unit + '|' + s.shift; return h`<option value="${k}"${unitSel === k ? ' selected' : ''}>${s.unit} — ${s.shift}</option>`; })}
          </select></label>
        <label style="font-size:11px;color:var(--text-300)">Uji TT tersedia (simulasi)
          <input aria-label="Jumlah TT tersedia untuk simulasi" class="input" type="number" min="0" step="1" value="${beds}" style="width:120px;display:block;margin-top:4px" data-xhceff-beds>
        </label>
        <span style="font-size:11px;color:var(--text-300);flex-basis:100%">Isi 0 untuk melihat BOR dan pendapatan per TT menjadi N/A. Formula & denominator tampil pada metodologi tiap KPI.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'BOR', value: borNa ? 'N/A' : X.pct(W.bor), na: borNa, sub: borNa ? 'TT = 0 → BOR tidak terdefinisi' : beds + ' TT · ideal 60–85%', tone: borNa ? 'down' : 'up', icon: 'BedDouble', methodology: X.METH.bor })}
        ${ui.kpiCard({ label: 'ALOS', value: String(W.alos).replace('.', ',') + ' hari', sub: 'n = ' + W.alosSample + ' pasien keluar · denominator: pasien keluar periode', icon: 'BedDouble', methodology: X.METH.alos })}
        ${ui.kpiCard({ label: 'Discharge-to-bed-ready', value: String(W.dischargeDelayH).replace('.', ',') + ' jam', sub: 'median TT siap − instruksi pulang (event discharge & admisi SIMRS)', tone: 'warn', quality: 'partial', methodology: { formula: 'Timestamp TT tersedia − timestamp instruksi pulang; median per encounter discharge', coverage: 'Pasien keluar dengan event discharge & admisi lengkap', freshness: 'Harian', caveat: 'Alert bila melewati threshold discharge yang berlaku (pengaturan lokal halaman antrean).' } })}
        ${ui.kpiCard({ label: 'Pendapatan per TT', value: revPerBed == null ? 'N/A' : X.rp(revPerBed), na: revPerBed == null, sub: borNa ? 'TT = 0 → pendapatan per TT tidak terdefinisi' : 'bulan berjalan · denominator ' + beds + ' TT', icon: 'Wallet', methodology: X.METH.revPerBed })}
        ${ui.kpiCard({ label: 'Biaya SDM per pasien', value: X.rp(W.sdmPerPx), sub: 'agregat unit (HRIS) · sel < 5 staf disuppress', icon: 'Users', methodology: X.METH.sdmPerPx })}
        ${ui.kpiCard({ label: 'Klaim pending + dispute', value: X.pct(pendDisp / claimTotal * 100), sub: X.rp(pendDisp) + ' dari ' + X.rp(claimTotal), tone: 'warn', icon: 'HeartPulse' })}
        ${ui.kpiCard({ label: 'Sel staf disembunyikan', value: String(suppressed.length), sub: 'sel < 5 orang per unit/shift disuppress (minimum cell size 5)', tone: suppressed.length ? 'warn' : 'up', icon: 'EyeOff' })}
      </div>
      ${ui.sectionCard({ title: 'Rasio tenaga per pasien per shift', sub: 'Roster HRIS ÷ pasien per shift. Sel dengan < 5 staf disembunyikan. Cakupan berlabel estimasi + confidence — agregat unit/shift, bukan penilaian individu.', body: h`
        ${visibleStaff.length ? h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
          ${visibleStaff.map(function (s) {
            var ratio = s.patients / s.staff, cv = covOf(s);
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${ratio > 6 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${s.unit}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-bottom:6px">Shift ${s.shift}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700">1 : ${ratio.toFixed(1).replace('.', ',')}</div>
              <div style="font-size:10.5px;color:var(--text-300)">${s.staff} staf · ${s.patients} pasien</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">${cv.est} · ${cv.conf}. Bukan individual scoring.</div>
            </div>`;
          })}
        </div>` : ui.emptyState({ title: 'Tidak ada sel staf yang tampil', hint: 'Semua sel pada filter ini < 5 staf dan disuppress, atau belum ada data.' })}
        ${suppressed.length ? h`<div style="font-size:11.5px;color:var(--text-300);margin-top:10px;line-height:1.6">Disembunyikan (${suppressed.length} sel): ${suppressed.map(function (s) { return s.unit + ' ' + s.shift + ' (' + covOf(s).est + ')'; }).join('; ')}. Nilai tidak ditampilkan karena sel di bawah minimum 5 orang.</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Piutang klaim per penjamin', sub: 'Agregat per penjamin/periode tanpa identitas pasien. Rekonsiliasi dengan modul billing wajib ≥ 99,5%.', style: 'margin-top:14px', body: h`<div data-xhceff-chart style="min-height:220px"></div>
        <div style="font-size:12px;color:${reconOk ? 'var(--text-200)' : 'var(--down)'};margin-top:10px;line-height:1.6">Rekonsiliasi billing (simulasi): dimuat ${fmtRp(RECON.dimuatRp)} dari ${fmtRp(RECON.billingRp)} di modul billing = ${reconPct.toFixed(1).replace('.', ',')}% ${reconOk ? '— memenuhi ≥ 99,5%.' : '— di bawah 99,5%, perlu tindak lanjut.'}</div>` })}
      ${ui.sectionCard({ title: 'Usia klaim per penjamin (simulasi, Rp juta)', sub: 'Bucket usia piutang klaim pending + dispute. Agregat tanpa identitas pasien.', style: 'margin-top:14px', body: h`
        ${ui.table({ columns: [{ title: 'Penjamin', key: 'payer' }, { title: '0–30 hari', key: 'b0_30', align: 'right' }, { title: '31–60 hari', key: 'b31_60', align: 'right' }, { title: '61–90 hari', key: 'b61_90', align: 'right' }, { title: '> 90 hari', key: 'b90', align: 'right' }], rows: CLAIM_AGE })}` })}
      ${ui.sectionCard({ title: 'Margin agregat per unit (simulasi)', sub: 'Metode alokasi disetujui finance RS — label metode: alokasi biaya bersama proporsional pendapatan unit. Bukan indikator mutu klinis.', style: 'margin-top:14px', body: h`
        ${ui.table({ columns: [{ title: 'Unit', key: 'unit' }, { title: 'Pendapatan agregat', render: function (m) { return fmtRp(m.revenue); }, align: 'right' }, { title: 'Biaya teralokasi', render: function (m) { return fmtRp(m.biaya); }, align: 'right' }, { title: 'Margin', render: function (m) { var v = marginPct(m); return v == null ? 'N/A' : String(Math.round(v * 10) / 10).replace('.', ',') + '% (' + fmtRp(m.revenue - m.biaya) + ')'; }, align: 'right' }], rows: MARGIN })}
        <div style="font-size:11.5px;color:var(--text-300);margin-top:8px;line-height:1.6">Total margin agregat semua unit: ${fmtRp(totalMargin)} dari pendapatan ${fmtRp(totalMarginRev)}. Formula: (pendapatan unit − biaya teralokasi unit) ÷ pendapatan unit × 100%. Metode alokasi harus disetujui finance RS sebelum dipakai di luar prototipe.</div>` })}
      ${ui.sectionCard({ title: 'Simulasi piutang dan margin', sub: 'Fase 2 · Data contoh lokal. Agregat per penjamin/periode tanpa identitas pasien; metode alokasi berlabel, proposal DP-25/DP-27 tetap terbuka.', style: 'margin-top:14px;gap:0', body: h`
        <div class="hc-task"><div class="hc-purpose"><strong>Piutang</strong><span>Periksa nilai klaim menurut penjamin.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Penjamin
            <select aria-label="Pilih penjamin (agregat)" class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapm-payer>
              <option value="">Pilih penjamin</option>
              ${X.HC_CLAIMS.map(function (c) { return h`<option value="${c.payer}">${c.payer}</option>`; })}
            </select></label>
          <button type="button" class="btn-sm-outline" data-gapm-ar-show>Tampilkan piutang</button>
        </div>
        <div data-gapm-ar-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6"></div>
        <div data-gapm-recon-out style="font-size:12px;color:${reconOk ? 'var(--text-200)' : 'var(--down)'};margin-top:8px;line-height:1.6"></div>
        <div class="hc-task"><div class="hc-purpose"><strong>Margin</strong><span>Lihat pendapatan dan alokasi biaya per unit.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Unit layanan
            <select aria-label="Pilih unit layanan untuk margin" class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapm-margin-unit>
              <option value="">Pilih unit</option>
              ${MARGIN.map(function (m) { return h`<option value="${m.unit}">${m.unit}</option>`; })}
            </select></label>
          <button type="button" class="btn-sm-outline" data-gapm-margin-show>Tampilkan margin</button>
        </div>
        <div data-gapm-margin-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">Metode alokasi: alokasi biaya bersama proporsional pendapatan unit — berlabel, harus disetujui finance RS (DP-25, proposal terbuka). Margin bukan indikator mutu klinis.</div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Efisiensi SDM & Tempat Tidur', domain: 'Healthcare', subtitle: 'Biaya SDM per pasien, rasio tenaga, BOR/ALOS, pendapatan per TT, discharge delay, klaim, dan margin per unit', actions: shared.studioButton('tpl-hc-efisiensi'), body: body }));
    shared.mountChart(charts, el.querySelector('[data-xhceff-chart]'), {
      type: 'bar', height: 220, legend: true, stacked: true,
      categories: X.HC_CLAIMS.map(function (c) { return c.payer; }),
      series: [
        { name: 'Dibayar', data: X.HC_CLAIMS.map(function (c) { return c.dibayar / 1e6; }) },
        { name: 'Pending', data: X.HC_CLAIMS.map(function (c) { return c.pending / 1e6; }) },
        { name: 'Dispute', data: X.HC_CLAIMS.map(function (c) { return c.dispute / 1e6; }) }
      ],
      colors: ['#10b981', '#f59e0b', '#ef4444'],
      yFormatter: function (v) { return v + ' jt'; }
    }, function () { return disposed; });
  }
  function onChange(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-xhceff-unit')) { unitSel = t.value; render(); if (unitSel === 'IGD|Malam' && bedsOverride === 120 && touchedBeds) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xhc-tt-restore' })); if (unitSel === 'IGD|Pagi') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-staff-pagi' })); else if (unitSel === 'IGD|Malam') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-staff-malang' })); }

  }
  function onInput(e) {
    var t = e.target;
    if (t.getAttribute && t.hasAttribute('data-xhceff-beds')) {
      var v = Number(t.value);
      bedsOverride = isNaN(v) ? null : Math.max(0, Math.round(v));
      touchedBeds = true;
      render();
      if (bedsOverride === 0) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xhc-tt-zero' }));
    }
  }
  function onClick(e) {
    function has(sel) { return e.target.closest ? !!e.target.closest(sel) : false; }
    if (has('[data-gapm-ar-show]')) {
      var ps = el.querySelector('[data-gapm-payer]');
      var pv = ps ? ps.value : '';
      var out = el.querySelector('[data-gapm-ar-out]');
      var rout = el.querySelector('[data-gapm-recon-out]');
      if (!pv) { if (out) out.textContent = 'Pilih penjamin dulu (agregat per penjamin/periode, tanpa identitas pasien).'; return; }
      var row = null;
      X.HC_CLAIMS.forEach(function (c) { if (c.payer === pv) row = c; });
      if (!row) { if (out) out.textContent = 'Penjamin tidak ditemukan pada data contoh.'; return; }
      var pend = row.pending + row.dispute;
      var dso = row.diajukan ? Math.round(pend / row.diajukan * 90) : 0;
      if (out) out.textContent = 'Piutang ' + row.payer + ' (simulasi, agregat tanpa identitas pasien): diajukan ' + fmtRp(row.diajukan) + ', pending+dispute ' + fmtRp(pend) + ', dibayar ' + fmtRp(row.dibayar) + '. DSO RS contoh ≈ ' + dso + ' hari (pending+dispute ÷ diajukan × 90 hari). Status dan aging per periode tampil pada tabel usia klaim di atas.';
      var W2 = X.HC_WARD;
      var reconPct2 = RECON.billingRp ? RECON.dimuatRp / RECON.billingRp * 100 : 0;
      if (rout) rout.textContent = 'Rekonsiliasi billing (simulasi): ' + reconPct2.toFixed(1).replace('.', ',') + '% ' + (reconPct2 >= 99.5 ? 'memenuhi ≥ 99,5%.' : 'di bawah 99,5%.');
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-ar-payer' }));
      return;
    }
    if (has('[data-gapm-margin-show]')) {
      var ms = el.querySelector('[data-gapm-margin-unit]');
      var mv = ms ? ms.value : '';
      var mout = el.querySelector('[data-gapm-margin-out]');
      if (!mv) { if (mout) mout.textContent = 'Pilih unit layanan dulu. Metode alokasi berlabel harus disetujui finance RS; margin bukan indikator mutu klinis.'; return; }
      var mrow = null;
      MARGIN.forEach(function (m) { if (m.unit === mv) mrow = m; });
      if (!mrow) { if (mout) mout.textContent = 'Unit tidak ditemukan pada data contoh.'; return; }
      var pct = marginPct(mrow);
      if (mout) mout.textContent = 'Margin ' + mrow.unit + ' (simulasi): pendapatan ' + fmtRp(mrow.revenue) + ' − biaya teralokasi ' + fmtRp(mrow.biaya) + ' = ' + (pct == null ? 'N/A' : String(Math.round(pct * 10) / 10).replace('.', ',') + '%') + '. Metode alokasi: biaya bersama proporsional pendapatan unit — berlabel, menunggu persetujuan finance RS (DP-25 terbuka). Bukan indikator mutu klinis.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-margin-unit' }));
      return;
    }
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick);
  render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('change', onChange); el.removeEventListener('input', onInput); el.removeEventListener('click', onClick); };
});
