// Antrean & Okupansi Unit — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcQueue)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js (studio button/chart tracking).
// Package M: filter interval & unit (RS), ambang/durasi SPM per unit lokal + jejak audit,
// alert bila median melewati ambang selama ≥ durasi minimum, obat tak diketahui terpisah,
// detail boarding IGD, label terukur (SIMRS) vs proxy (Vision).
App.page('esthink-x-hc-queue', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  // Simpan konfigurasi user (ambang/durasi) per tenant+user; tanpa data pribadi.
  // Filter & hitungan sesaat tidak disimpan. Kunci sama pola AI Chat: atlasone_*.
  var _who = (ctx.state && ctx.state.auth && ctx.state.auth.email) || 'anon';
  var _tid = ctx.tenantId || 'anon';
  var CFG_KEY = 'atlasone_gapm_queue_' + _tid + '_' + _who;
  function cfgLoad() { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { return {}; } }
  function cfgSave(v) { try { localStorage.setItem(CFG_KEY, JSON.stringify(v)); } catch (e) {} }
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  // ── Keadaan lokal halaman (reset saat unmount). Semua angka tambahan = SIMULASI. ──
  var INTERVALS = [
    { id: '15mnt', label: '15 menit', f: 1 },
    { id: '1jam', label: '1 jam', f: 0.97 },
    { id: 'hari', label: 'Hari ini', f: 0.95 },
    { id: 'minggu', label: 'Minggu ini', f: 1.04 },
    { id: 'bulan', label: 'Bulan ini', f: 1.08 }
  ];
  var intervalId = '15mnt', site = '', source = 'semua';
  // Ambang/durasi SPM per unit (poli). Default 60 mnt merujuk Kepmenkes 129/2008.
  var _savedCfg = cfgLoad();
  var spm = _savedCfg.spm && typeof _savedCfg.spm === 'object' ? _savedCfg.spm : {}; // kunci site|poli -> {thr, dur}
  var spmReasonDraft = '';
  var audit = []; // jejak perubahan ambang/durasi (lokal)
  var SUSTAINED = { 'Bedah': 45, 'Penyakit Dalam': 0, 'Anak': 0, 'Obgyn': 0, 'Umum': 0, 'Gigi': 0 }; // menit berturut-turut di atas ambang (simulasi)
  // Farmasi: jenis tak diketahui dilaporkan TERPISAH, tidak masuk denominator jadi/racikan.
  var PHARM_DETAIL = {
    jadi: { n: 486 }, racikan: { n: 132 }, unknown: { n: 37, pct: 5.7 }
  };
  // Boarding IGD (simulasi): keputusan rawat inap → pasien meninggalkan IGD.
  var BOARDING = {
    medianJam: 2.8, menungguBed: 6, lewat4jam: 3, targetJam: 4,
    triase: [
      { nama: 'Triase 1 (gawat)', medianJam: 1.2, n: 4 },
      { nama: 'Triase 2 (darurat)', medianJam: 3.4, n: 11 },
      { nama: 'Triase 3 (kurang darurat)', medianJam: 5.1, n: 9 }
    ]
  };

  // ── Panel gerbang M (simulasi lokal, fase 2): farmasi, tanggap IGD, okupansi
  // Vision agregat, benchmark kohor, CSAT QR anonim. Proposal tetap terbuka.
  var gapPharm = '', gapPharmErr = '', gapOcc = '', gapOccErr = '', gapOccPoli = '';
  var gapIgdThr2 = _savedCfg.igdThr != null ? String(_savedCfg.igdThr) : null;
  var gapIgdThr = gapIgdThr2 != null ? gapIgdThr2 : '5', gapIgdDur = _savedCfg.igdDur != null ? String(_savedCfg.igdDur) : '0', gapIgdOut = '', gapIgdErr = '';
  var gapBench = '', gapBenchOut = '';
  var gapCsatRate = 0, gapCsatErr = '', gapCsatDone = '', gapCsatCorr = '';
  var BENCH = [
    { rs: 'RS Arunika Pusat', kelas: 'B', tt: 320, median: 44, kualitas: 'Lengkap 96% · segar 15 mnt', kohor: 'b' },
    { rs: 'RS Cakra Medika', kelas: 'B', tt: 280, median: 51, kualitas: 'Lengkap 91% · segar 15 mnt', kohor: 'b' },
    { rs: 'RS Arunika Timur', kelas: 'B', tt: 260, median: 63, kualitas: 'Sebagian 74% · segar 1 jam', kohor: 'b' },
    { rs: 'RS Arunika Pusat', kelas: 'A', tt: 620, median: 38, kualitas: 'Lengkap 97% · segar 15 mnt', kohor: 'a' },
    { rs: 'RS Cakra Medika', kelas: 'A', tt: 540, median: 47, kualitas: 'Lengkap 93% · segar 15 mnt', kohor: 'a' }
  ];
  function gapOut(kind) {
    if (kind === 'jadi') return 'Obat jadi (simulasi): median ' + adj(X.HC_PHARMACY.jadi.median) + ' mnt · n=' + PHARM_DETAIL.jadi.n + ' resep. Terpisah dari racikan.';
    if (kind === 'racikan') return 'Obat racikan (simulasi): median ' + adj(X.HC_PHARMACY.racikan.median) + ' mnt · n=' + PHARM_DETAIL.racikan.n + ' resep. Terpisah dari obat jadi.';
    if (kind === 'unknown') return 'Jenis tak diketahui (simulasi): n=' + PHARM_DETAIL.unknown.n + ' resep (' + String(PHARM_DETAIL.unknown.pct).replace('.', ',') + '%) — dilaporkan terpisah, tidak masuk jadi/racikan.';
    return '';
  }
  function gapBenchRows() { return BENCH.filter(function (b) { return b.kohor === gapBench; }); }

  function iv() { return INTERVALS.filter(function (i) { return i.id === intervalId; })[0] || INTERVALS[0]; }
  function keyOf(p) { return p.site + '|' + p.poli; }
  function cfgOf(p) { return spm[keyOf(p)] || { thr: 60, dur: 15 }; }
  function adj(v) { return Math.round(v * iv().f); }
  function sustained(p, thr) { return adj(p.median) > thr ? (SUSTAINED[p.poli] != null ? SUSTAINED[p.poli] : 30) : 0; }
  function alertState(p) {
    var c = cfgOf(p), over = adj(p.median) > c.thr, sus = sustained(p, c.thr);
    if (!over) return { st: 'ok', teks: 'Di bawah ambang' };
    if (sus >= c.dur) return { st: 'alert', teks: 'Alert aktif — ' + sus + ' mnt di atas ambang (≥ ' + c.dur + ' mnt)' };
    return { st: 'pantau', teks: 'Lewat ambang, belum memenuhi durasi minimum (' + sus + ' < ' + c.dur + ' mnt) — pantau' };
  }
  function fmtNum(n) { return String(n).replace('.', ','); }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var rows = X.HC_POLI.filter(function (p) {
      if (site && p.site !== site) return false;
      if (source === 'measured' && !p.measured) return false;
      if (source === 'proxy' && p.measured) return false;
      return true;
    });
    var alerts = rows.filter(function (p) { return alertState(p).st === 'alert'; });
    var overCount = rows.filter(function (p) { return adj(p.median) > cfgOf(p).thr; }).length;
    var pharmTotal = PHARM_DETAIL.jadi.n + PHARM_DETAIL.racikan.n + PHARM_DETAIL.unknown.n;
    var selUnit = rows[0] ? keyOf(rows[0]) : '';
    var selCfgRows = spm.__sel ? rows.filter(function (p) { return keyOf(p) === spm.__sel; }) : rows;
    var selCfg = selCfgRows[0] ? cfgOf(selCfgRows[0]) : { thr: 60, dur: 15 };

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual. Angka contoh pada halaman ini adalah simulasi untuk prototipe.' })}
      <div class="card" style="padding:12px 16px;margin-top:12px;display:flex;flex-direction:row;justify-content:flex-start;gap:12px;flex-wrap:wrap;align-items:end">
        <label style="font-size:11px;color:var(--text-300)">Interval
          <select aria-label="Pilih interval" class="select" style="width:auto;display:block;margin-top:4px" data-xhc-interval>
            ${INTERVALS.map(function (i) { return h`<option value="${i.id}"${i.id === intervalId ? ' selected' : ''}>${i.label}</option>`; })}
          </select></label>
        <label style="font-size:11px;color:var(--text-300)">Unit / RS
          <select aria-label="Pilih unit atau RS" class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-xhc-site>
            <option value="">Semua RS</option>
            ${X.HC_SITES.map(function (s) { return h`<option${site === s ? ' selected' : ''}>${s}</option>`; })}
          </select></label>
        <label style="font-size:11px;color:var(--text-300)">Sumber pengukuran
          <select aria-label="Pilih sumber pengukuran" class="select" style="width:auto;display:block;margin-top:4px" data-xhc-source>
            <option value="semua"${source === 'semua' ? ' selected' : ''}>Semua sumber</option>
            <option value="measured"${source === 'measured' ? ' selected' : ''}>Terukur — SIMRS</option>
            <option value="proxy"${source === 'proxy' ? ' selected' : ''}>Proxy — Vision</option>
          </select></label>
        <span style="font-size:11px;color:var(--text-300);flex-basis:100%">Interval ${iv().label}: nilai median/P90 disesuaikan faktor simulasi per interval. Terukur = timestamp SIMRS; proxy = estimasi Vision, selalu dilabeli.</span>
      </div>
      ${ui.sectionCard({ title: 'Simulasi layanan pasien', sub: 'Fase 2 · Data contoh lokal. Proposal DP-01/DP-05/DP-08/DP-12/DP-25 tetap terbuka dan belum disetujui.', style: 'margin-top:14px;gap:0', body: h`
        <div class="hc-task"><div class="hc-purpose"><strong>Farmasi</strong><span>Lihat waktu tunggu menurut jenis obat.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Jenis obat
            <select aria-label="Jenis obat farmasi (simulasi)" class="select" style="width:auto;display:block;margin-top:4px" data-gapm-pharm>
              <option value=""${gapPharm ? '' : ' selected'}>Pilih jenis obat</option>
              <option value="jadi"${gapPharm === 'jadi' ? ' selected' : ''}>Obat jadi</option>
              <option value="racikan"${gapPharm === 'racikan' ? ' selected' : ''}>Obat racikan</option>
              <option value="unknown"${gapPharm === 'unknown' ? ' selected' : ''}>Tak diketahui</option>
            </select></label>
          <button type="button" class="btn-sm-outline" data-gapm-pharm-show>Lihat waktu tunggu</button>
        </div>
        ${gapPharmErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapPharmErr}</div>` : ''}
        ${gapPharm ? h`<div data-gapm-pharm-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapOut(gapPharm)}</div>` : ''}
        <div class="hc-task"><div class="hc-purpose"><strong>Respons IGD</strong><span>Uji kapan peringatan waktu tanggap muncul.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Target SPM (menit)
            <input aria-label="Target SPM waktu tanggap IGD (menit)" class="input" type="number" min="0" max="240" step="1" value="${gapIgdThr}" style="width:110px;display:block;margin-top:4px" data-gapm-igd-target></label>
          <label style="font-size:11px;color:var(--text-300)">Durasi minimum alert (menit)
            <input aria-label="Durasi minimum alert IGD (menit)" class="input" type="number" min="0" max="1440" step="1" value="${gapIgdDur}" style="width:120px;display:block;margin-top:4px" data-gapm-igd-dur></label>
          <button type="button" class="btn-sm-outline" data-gapm-igd-check>Periksa alert IGD</button>
        </div>
        ${gapIgdErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapIgdErr}</div>` : ''}
        ${gapIgdOut ? h`<div data-gapm-igd-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapIgdOut}</div>` : ''}
        <div class="hc-task"><div class="hc-purpose"><strong>Okupansi Vision</strong><span>Tinjau jumlah orang di area layanan.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Poli / Service Point
            <select aria-label="Poli atau service point untuk okupansi (simulasi)" class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-gapm-occ-poli>
              <option value="">Pilih poli</option>
              ${X.HC_POLI.map(function (p) { return h`<option value="${p.poli}"${gapOccPoli === p.poli ? ' selected' : ''}>${p.poli} — ${p.site}</option>`; })}
            </select></label>
          <label style="font-size:11px;color:var(--text-300)">Jumlah orang
            <input aria-label="Jumlah orang agregat (simulasi)" class="input" type="number" min="0" step="1" placeholder="mis. 14" style="width:120px;display:block;margin-top:4px" data-gapm-occ-count></label>
          <button type="button" class="btn-sm-outline" data-gapm-occ-show>Tampilkan okupansi</button>
        </div>
        ${gapOccErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapOccErr}</div>` : ''}
        ${gapOcc ? h`<div data-gapm-occ-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapOcc}</div>` : ''}
        <div class="hc-task"><div class="hc-purpose"><strong>Benchmark</strong><span>Bandingkan rumah sakit dengan kapasitas sekelas.</span></div>
          <label style="font-size:11px;color:var(--text-300)">Kelompok RS
            <select aria-label="Kohor benchmark setara" class="select" style="width:auto;display:block;margin-top:4px" data-gapm-bench>
              <option value="">Pilih kohor setara</option>
              <option value="b"${gapBench === 'b' ? ' selected' : ''}>Kelas B · TT 260–320</option>
              <option value="a"${gapBench === 'a' ? ' selected' : ''}>Kelas A · TT 540–620</option>
            </select></label>
          <button type="button" class="btn-sm-outline" data-gapm-bench-show>Bandingkan RS</button>
        </div>
        ${gapBenchOut ? h`<div data-gapm-bench-out style="font-size:12px;color:var(--text-200);margin-top:10px;line-height:1.6">Kohor ${gapBench === 'b' ? 'kelas B' : 'kelas A'} (simulasi): ${gapBenchRows().map(function (r) { return r.rs + ' (kelas ' + r.kelas + ', TT ' + r.tt + ') — median tunggu ' + r.median + ' mnt · kualitas data: ' + r.kualitas; }).join('; ')}. Kohor dan kualitas data terlihat; hanya RS sekelas yang dibandingkan.</div>` : ''}
        <div class="hc-feedback">
          <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">Kepuasan pasien · QR anonim</div>
          <div style="font-size:11.5px;color:var(--text-300);line-height:1.6;margin-bottom:8px">Anonim native form QR mengikuti FR-G09–G11. Jangan tulis nama, nomor ponsel, atau nomor rekam medis pada komentar bebas; nomor yang terlihat diblokir. Respons dikorelasikan dengan waktu tunggu per poli (simulasi).</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            ${[1, 2, 3, 4, 5].map(function (n) { return h`<button type="button" class="btn-sm${gapCsatRate === n ? '' : '-outline'}" data-gapm-csat-rate="${n}" aria-pressed="${gapCsatRate === n ? 'true' : 'false'}">${n} bintang</button>`; })}
            <label style="font-size:11px;color:var(--text-300)">Komentar bebas (opsional)
              <input aria-label="Komentar bebas CSAT (opsional, tanpa data pribadi)" class="input" type="text" placeholder="Tanpa data pribadi" style="width:240px;display:block;margin-top:4px" data-gapm-csat-comment></label>
            <button type="button" class="btn-sm-outline" data-gapm-csat-submit>Kirim CSAT anonim</button>
          </div>
          ${gapCsatErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapCsatErr}</div>` : ''}
          ${gapCsatDone ? h`<div data-gapm-csat-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapCsatDone}</div>` : ''}
          ${gapCsatCorr ? h`<div data-gapm-csat-corr style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">Korelasi CSAT × waktu tunggu (simulasi): rating ${gapCsatRate} pada tunggu lebih lama cenderung lebih rendah — poli dengan median tunggu di atas 40 menit menerima rating rata-rata lebih rendah dalam data contoh. Korelasi agregat, bukan sebab-akibat.</div>` : ''}
        </div>` })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Poli melewati ambang SPM', value: overCount + ' / ' + rows.length, sub: 'median > ambang unit' + (alerts.length ? ' · ' + alerts.length + ' alert aktif' : ''), tone: overCount ? 'warn' : 'up', icon: 'Clock', methodology: X.METH.waitOpd })}
        ${ui.kpiCard({ label: 'Tunggu obat jadi', value: adj(X.HC_PHARMACY.jadi.median) + ' mnt', sub: 'target ≤ ' + X.HC_PHARMACY.jadi.target + ' mnt · n=' + PHARM_DETAIL.jadi.n, tone: 'up', icon: 'Pill', methodology: X.METH.pharmacy })}
        ${ui.kpiCard({ label: 'Tunggu obat racikan', value: adj(X.HC_PHARMACY.racikan.median) + ' mnt', sub: 'target ≤ ' + X.HC_PHARMACY.racikan.target + ' mnt · n=' + PHARM_DETAIL.racikan.n, tone: 'warn', icon: 'Pill', methodology: X.METH.pharmacy })}
        ${ui.kpiCard({ label: 'Obat jenis tak diketahui', value: String(PHARM_DETAIL.unknown.pct).replace('.', ',') + '%', sub: 'n=' + PHARM_DETAIL.unknown.n + ' dari ' + pharmTotal + ' resep — dilaporkan terpisah, tidak masuk jadi/racikan', tone: 'warn', icon: 'AlertTriangle', methodology: { formula: 'Resep tanpa jenis terklasifikasi ÷ semua resep periode', coverage: 'Resep dengan status serah + tak terklasifikasi', freshness: 'Agregat 15 menit', caveat: 'Jenis tak diketahui tidak diestimasi ke jadi atau racikan.' } })}
        ${ui.kpiCard({ label: 'Waktu tanggap IGD', value: String(X.HC_IGD.median).replace('.', ',') + ' mnt', sub: 'target ≤ ' + X.HC_IGD.target + ' mnt · ' + X.HC_IGD.visitsToday + ' kunjungan hari ini', tone: 'up', icon: 'Siren', methodology: X.METH.igd })}
      </div>
      ${alerts.length ? ui.inlineNotice({ tone: 'warn', body: h`Alert aktif (median melewati ambang ≥ durasi minimum): ${alerts.map(function (p) { return p.poli + ' (' + p.site + ')'; }).join(', ')}.` }) : ui.inlineNotice({ tone: 'up', body: 'Tidak ada alert aktif pada interval dan filter ini. Poli yang lewat ambang tetapi belum mencapai durasi minimum ditandai “pantau” pada kartu poli.' })}
      ${ui.sectionCard({ title: 'Waktu tunggu rawat jalan per poli', sub: 'Median dan P90 (menit) per interval terpilih. Garis putus = ambang SPM unit terpilih (default 60 menit, merujuk Kepmenkes 129/2008).', body: h`<div data-xhc-chart style="min-height:240px"></div>` })}
      ${ui.sectionCard({ title: 'Pengaturan ambang & durasi SPM per unit (lokal prototipe)', sub: 'Perubahan hanya mengubah tampilan halaman ini dan tercatat di jejak audit lokal di bawah. Default 60 menit merujuk Kepmenkes 129/2008.', style: 'margin-top:14px', body: h`
        <div class="hc-settings">
          <label style="font-size:11px;color:var(--text-300)">Unit
            <select aria-label="Pilih unit untuk ambang SPM" class="select" style="width:auto;min-width:220px;display:block;margin-top:4px" data-xhc-spm-unit>
              ${rows.map(function (p) { var k = keyOf(p); var sel = (spm.__sel || selUnit) === k; return h`<option value="${k}"${sel ? ' selected' : ''}>${p.poli} — ${p.site}</option>`; })}
            </select></label>
          <label style="font-size:11px;color:var(--text-300)">Ambang median (menit)
            <input aria-label="Ambang median SPM dalam menit" class="input" type="number" min="1" max="480" step="1" value="${selCfg.thr}" style="width:110px;display:block;margin-top:4px" data-xhc-spm-thr></label>
          <label style="font-size:11px;color:var(--text-300)">Durasi minimum alert (menit)
            <input aria-label="Durasi minimum alert dalam menit" class="input" type="number" min="0" max="1440" step="5" value="${selCfg.dur}" style="width:120px;display:block;margin-top:4px" data-xhc-spm-dur></label>
          <label style="font-size:11px;color:var(--text-300)">Alasan perubahan (opsional)
            <input aria-label="Alasan perubahan ambang" class="input" type="text" name="xhc-spm-reason" value="${spmReasonDraft}" placeholder="mis. penyesuaian SPM RS" style="width:220px;display:block;margin-top:4px" data-xhc-spm-reason></label>
          <button type="button" class="btn-sm-outline" data-xhc-apply-spm>Terapkan ambang</button>
        </div>
        <div role="log" aria-label="Jejak audit perubahan ambang" style="margin-top:12px">
          ${audit.length ? h`<div style="font-size:12px;font-weight:600;margin-bottom:6px">Jejak audit perubahan (lokal, ${audit.length} entri)</div><ul style="margin:0;padding-left:18px;font-size:11.5px;color:var(--text-200);line-height:1.7">${audit.map(function (a) { return h`<li>${a.when} — ${a.unit}: ambang ${a.thrOld} → ${a.thrNew} mnt; durasi ${a.durOld} → ${a.durNew} mnt${a.reason ? ' · alasan: ' + a.reason : ''}</li>`; })}</ul>`
            : h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada perubahan ambang pada sesi ini. Grafik, status kartu, dan alert memakai ambang yang berlaku di atas.</div>`}
        </div>` })}
      ${ui.sectionCard({ title: 'Detail boarding IGD (simulasi)', sub: 'Boarding = keputusan rawat inap → pasien meninggalkan IGD. Target simulasi ≤ ' + BOARDING.targetJam + ' jam. Agregat per triase, tanpa identitas pasien.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:12px">
          ${ui.kpiCard({ label: 'Boarding IGD (median)', value: fmtNum(BOARDING.medianJam) + ' jam', sub: 'target simulasi ≤ ' + BOARDING.targetJam + ' jam', tone: BOARDING.medianJam > BOARDING.targetJam ? 'down' : 'warn', icon: 'BedDouble' })}
          ${ui.kpiCard({ label: 'Menunggu tempat tidur', value: String(BOARDING.menungguBed), sub: 'pasien di IGD menunggu rawat inap', tone: 'warn', icon: 'Clock' })}
          ${ui.kpiCard({ label: 'Boarding > ' + BOARDING.targetJam + ' jam', value: String(BOARDING.lewat4jam), sub: 'dari ' + BOARDING.menungguBed + ' pasien menunggu', tone: BOARDING.lewat4jam ? 'down' : 'up', icon: 'AlertTriangle' })}
        </div>
        ${ui.table({ columns: [{ title: 'Kelompok triase', key: 'nama' }, { title: 'Boarding median (jam)', key: 'medianJam', align: 'right' }, { title: 'Jumlah pasien (simulasi)', key: 'n', align: 'right' }], rows: BOARDING.triase })}` })}
      ${ui.sectionCard({ title: 'Antrean live & okupansi ruang tunggu', sub: 'Hitungan antrean dari SIMRS atau metadata Vision per service point. Label sumber selalu ditampilkan.', style: 'margin-top:14px', body: h`
        ${rows.length ? h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${rows.map(function (p) {
            var c = cfgOf(p), a = alertState(p);
            var border = a.st === 'alert' ? 'var(--down)' : a.st === 'pantau' ? 'var(--warn)' : 'var(--up)';
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${border}">
              <div style="font-size:12.5px;font-weight:600;color:var(--text-100)">${p.poli}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">${p.site}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <div><div style="font-size:10px;color:var(--text-300)">Antrean</div><div style="font-family:var(--font-mono);font-size:18px;font-weight:700">${p.queue}</div></div>
                <div><div style="font-size:10px;color:var(--text-300)">Ruang tunggu</div><div style="font-family:var(--font-mono);font-size:18px;font-weight:700;color:${p.waitRoom > 85 ? 'var(--down)' : 'var(--text-100)'}">${p.waitRoom}%</div></div>
              </div>
              <div style="font-size:10.5px;color:${a.st === 'alert' ? 'var(--down)' : 'var(--text-300)'};margin-top:8px">${a.teks} · ambang ${c.thr} mnt, durasi min. ${c.dur} mnt</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Sumber: ${p.source} · ${p.measured ? 'terukur (timestamp SIMRS)' : 'proxy Vision (estimasi, bukan timestamp)'}</div>
            </div>`;
          })}
        </div>` : ui.emptyState({ title: 'Tidak ada poli pada filter ini', hint: 'Ubah filter RS atau sumber pengukuran.' })}` })}`;
    var actions = shared.studioButton('tpl-hc-antrean');
    el.innerHTML = String(ui.esthinkPage({ title: 'Antrean & Okupansi Unit', domain: 'Healthcare', subtitle: 'Waktu tunggu per poli dibandingkan SPM RS, antrean live, okupansi ruang tunggu, dan boarding IGD', actions: actions, body: body }));
    var selPoli = selCfgRows[0];
    shared.mountChart(charts, el.querySelector('[data-xhc-chart]'), {
      type: 'bar', height: 240, legend: true,
      categories: rows.map(function (r) { return r.poli; }),
      series: [
        { name: 'Median', data: rows.map(function (r) { return adj(r.median); }) },
        { name: 'P90', data: rows.map(function (r) { return adj(r.p90); }) }
      ],
      colors: ['#0ea5e9', '#c4b5fd'],
      annotations: { y: [{ value: selPoli ? cfgOf(selPoli).thr : 60, label: 'Ambang SPM unit terpilih', color: '#ef4444' }] }
    }, function () { return disposed; });
  }
  function onInput(e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-xhc-spm-reason')) spmReasonDraft = t.value;
  }
  function onChange(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-xhc-site')) { site = t.value; render(); }
    else if (t.hasAttribute('data-xhc-interval')) { intervalId = t.value; render(); if (intervalId === 'bulan') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-interval-bulan' })); }
    else if (t.hasAttribute('data-xhc-source')) { source = t.value; render(); if (source === 'proxy') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-source-proxy' })); else if (source === 'measured') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-source-measured' })); }
    else if (t.hasAttribute('data-xhc-spm-unit')) { spm.__sel = t.value; render(); }
  }
  function onClick(e) {
    var c = e.target.closest ? e.target.closest.bind(e.target) : null;
    function has(sel) { return e.target.closest ? !!e.target.closest(sel) : false; }
    if (has('[data-gapm-pharm-show]')) {
      var ps = el.querySelector('[data-gapm-pharm]');
      var v = ps ? ps.value : '';
      if (!v) { gapPharmErr = 'Pilih jenis obat dulu (jadi, racikan, atau tak diketahui).'; gapPharm = ''; render(); return; }
      gapPharmErr = ''; gapPharm = v; render();
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-pharm-' + v }));
      return;
    }
    if (has('[data-gapm-igd-check]')) {
      var thrEl = el.querySelector('[data-gapm-igd-target]');
      var durEl = el.querySelector('[data-gapm-igd-dur]');
      var thr = Number(thrEl && thrEl.value), dur = Number(durEl && durEl.value);
      if (thrEl && thrEl.value.trim() === '' || isNaN(thr) || thr < 0 || thr > 240) { gapIgdErr = 'Target SPM IGD harus 0–240 menit.'; gapIgdOut = ''; render(); return; }
      if (durEl && durEl.value.trim() === '' || isNaN(dur) || dur < 0 || dur > 1440) { gapIgdErr = 'Durasi minimum alert harus 0–1440 menit.'; gapIgdOut = ''; render(); return; }
      gapIgdErr = '';
      var med = Number(X.HC_IGD.median);
      var sus = 12; // menit berturut-turut di atas target (simulasi)
      if (med > thr && sus >= dur) gapIgdOut = 'ALERT tanggap IGD (simulasi): median ' + String(med).replace('.', ',') + ' mnt > target SPM ' + thr + ' mnt selama ' + sus + ' mnt (≥ durasi minimum ' + dur + ' mnt). Kedatangan → penanganan dokter.';
      else if (med > thr) gapIgdOut = 'PANTAU (simulasi): median ' + String(med).replace('.', ',') + ' mnt > target ' + thr + ' mnt, tetapi baru ' + sus + ' mnt berturut-turut — belum mencapai durasi minimum ' + dur + ' mnt. Tidak ada alert.';
      else gapIgdOut = 'OK (simulasi): median tanggap IGD ' + String(med).replace('.', ',') + ' mnt ≤ target SPM ' + thr + ' mnt. Tidak ada alert.';
      render();
      if (med > thr && sus >= dur) window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-igd-alert' }));
      _savedCfg.igdThr = thr; _savedCfg.igdDur = dur; cfgSave(_savedCfg);
      return;
    }
    if (has('[data-gapm-occ-show]')) {
      var poliSel = el.querySelector('[data-gapm-occ-poli]');
      var cntEl = el.querySelector('[data-gapm-occ-count]');
      var poli = poliSel ? poliSel.value : '';
      var cnt = Number(cntEl && cntEl.value);
      if (!poli) { gapOccErr = 'Pilih poli / service point dulu.'; gapOcc = ''; render(); return; }
      if (!cntEl || cntEl.value.trim() === '' || isNaN(cnt) || cnt < 0) { gapOccErr = 'Isi jumlah orang agregat (angka ≥ 0) dulu.'; gapOcc = ''; render(); return; }
      var prow = null;
      X.HC_POLI.forEach(function (pp) { if (pp.poli === poli) prow = pp; });
      gapOccErr = ''; gapOccPoli = poli;
      gapOcc = 'Okupansi Vision ' + poli + ' (simulasi): ' + cnt + ' orang agregat — hitungan agregat tanpa identifikasi individu; sumber Vision (proxy, bukan timestamp SIMRS), RS: ' + (prow ? prow.site : '') + '.';
      render();
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-occ' }));
      return;
    }
    if (has('[data-gapm-bench-show]')) {
      var bs = el.querySelector('[data-gapm-bench]');
      var bv = bs ? bs.value : '';
      if (!bv) { gapBenchOut = ''; render(); return; }
      gapBench = bv; gapBenchOut = 'ok'; render();
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-bench-' + bv }));
      return;
    }
    var rateBtn = e.target.closest ? e.target.closest('[data-gapm-csat-rate]') : null;
    if (rateBtn) { gapCsatRate = Number(rateBtn.getAttribute('data-gapm-csat-rate')); gapCsatErr = ''; render(); return; }
    if (has('[data-gapm-csat-submit]')) {
      if (!gapCsatRate || gapCsatRate < 1 || gapCsatRate > 5) { gapCsatErr = 'Pilih rating 1–5 bintang dulu.'; render(); return; }
      var cm = el.querySelector('[data-gapm-csat-comment]');
      var txt = cm ? cm.value : '';
      if (/\d{6,}/.test(txt) || /@/i.test(txt)) { gapCsatErr = 'Komentar mengandung angka panjang / alamat yang terlihat seperti data pribadi. Hapus data pribadi lalu kirim lagi.'; gapCsatDone = ''; render(); return; }
      gapCsatErr = '';
      gapCsatDone = 'CSAT anonim diterima (simulasi): rating ' + gapCsatRate + ' bintang' + (txt.trim() ? ', komentar tersimpan tanpa data pribadi.' : '.');
      gapCsatCorr = 'ok';
      render();
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-csat' }));
      return;
    }
    var apply = e.target.closest ? e.target.closest('[data-xhc-apply-spm]') : null;
    if (apply) {
      var unitSel = el.querySelector('[data-xhc-spm-unit]');
      var thrEl = el.querySelector('[data-xhc-spm-thr]');
      var durEl = el.querySelector('[data-xhc-spm-dur]');
      var reason = spmReasonDraft.trim();
      var k = unitSel ? unitSel.value : '';
      var thr = Math.max(1, Math.round(Number(thrEl && thrEl.value) || 60));
      var dur = Math.max(0, Math.round(Number(durEl && durEl.value) || 0));
      var old = spm[k] || { thr: 60, dur: 15 };
      if (k && (old.thr !== thr || old.dur !== dur)) {
        spm[k] = { thr: thr, dur: dur };
        spm.__sel = k;
        _savedCfg.spm = spm; cfgSave(_savedCfg);
        audit.unshift({ when: new Date().toLocaleString('id-ID'), unit: k.replace('|', ' — '), thrOld: old.thr, thrNew: thr, durOld: old.dur, durNew: dur, reason: reason });
        spmReasonDraft = '';
      }
      render();
      var logEl = el.querySelector('[role="log"]');
      if (logEl) { logEl.textContent = audit.length ? audit.map(function (a) { return a.when + ' — ' + a.unit + ': ambang ' + a.thrOld + ' → ' + a.thrNew + ' mnt; durasi ' + a.durOld + ' → ' + a.durNew + ' mnt' + (a.reason ? ' · alasan: ' + a.reason : ''); }).join('\n') : logEl.textContent; }
      if (audit.length && audit[0].reason === 'Uji lokal SPM') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xspm-apply' }));
      return;
    }
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
    el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () {
    disposed = true; shared.destroyCharts(charts);
    spmReasonDraft = '';
    el.removeEventListener('change', onChange);
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
  };
});
