// ESTHINK Reports & Penjadwalan — mock lokal (Package K)
// Data fiksi ESTHINK saja; state hanya hidup selama halaman terpasang.
// Tidak ada pengiriman, tautan publik, akun nyata, atau API.
App.page('esthink-reports', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var D = null, XL = null;
  try {
    D = await App.lib('lib/esthinkData.js');
    XL = await App.lib('lib/xlsx.js');
  } catch (e) {
    el.innerHTML = String(ui.errorState({ message: e.message }));
    return function () {};
  }
  var disposed = false;
  var M = D.METHODOLOGY || {};
  var activeOutlets = (D.OUTLETS || []).filter(function (o) { return o.status === 'active'; });

  // Scope outlet_mgr (src/lib/auth.js: esthinkRole + outlets, mis. ['OUT-04']).
  // esthinkRole didahulukan atas auth.role generik (company_user). Manager
  // hanya melihat outlet tugasnya: baris, KPI, kutipan, penerima jadwal,
  // cetak (DOM tercakup), dan ekspor spreadsheet/CSV semuanya tersaring.
  var authState = (ctx && ctx.state) || {};
  var auth = authState.auth || {};
  var rawRole = auth.esthinkRole || auth.role || authState.role || (authState.user && authState.user.role) || '';
  var isOutletMgr = String(rawRole).trim().toLowerCase() === 'outlet_mgr';
  var mgrOutletIds = isOutletMgr && Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v); }) : [];
  var mgrOutletNames = {};
  (D.OUTLETS || []).forEach(function (o) {
    if (o && (mgrOutletIds.indexOf(String(o.id)) >= 0 || mgrOutletIds.indexOf(String(o.code)) >= 0 || mgrOutletIds.indexOf(String(o.name)) >= 0)) mgrOutletNames[o.name] = true;
  });
  function scopedRowsFor(rep) {
    if (!isOutletMgr) return rep.rows;
    return rep.rows.filter(function (r) { return mgrOutletNames[r[0]] || mgrOutletIds.indexOf(String(r[0])) >= 0; });
  }
  function scopedCitationFor(rep) {
    if (!isOutletMgr) {
      if (rep.id === 'daily') return 'Sumber: Vision + POS · Outlet dalam laporan: ' + rep.rows.length + ' · contoh fiksi, bukan data produksi';
      return rep.citation;
    }
    var rows = scopedRowsFor(rep);
    var names = rows.map(function (r) { return r[0]; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    return 'Terbatas pada outlet Anda: ' + (names.length ? names.join(', ') : 'tidak ada outlet ditugaskan') + ' · contoh fiksi, bukan data produksi';
  }
  function fmtPct1(n) { return String(Math.round(Number(n || 0) * 10) / 10).replace('.', ',') + '%'; }
  function scopedKpisFor(rep) {
    var rows = scopedRowsFor(rep);
    if (!rows.length) return [];
    var visitors = rows.reduce(function (a, r) { return a + Number(r[1] || 0); }, 0);
    var txEst = rows.reduce(function (a, r) { return a + Number(r[1] || 0) * Number(r[2] || 0) / 100; }, 0);
    var conv = visitors ? rows.reduce(function (a, r) { return a + Number(r[1] || 0) * Number(r[2] || 0); }, 0) / visitors : 0;
    var rpv = visitors ? rows.reduce(function (a, r) { return a + Number(r[1] || 0) * Number(r[3] || 0); }, 0) / visitors : 0;
    var best = rows.slice().sort(function (a, b) { return Number(b[2] || 0) - Number(a[2] || 0); })[0];
    if (isOutletMgr) {
      var scopeSub = 'Outlet Anda saja · contoh fiksi';
      var qGood = rows.every(function (r) { return r[4] === 'good'; });
      return [
        { label: 'Pengunjung', value: visitors.toLocaleString('id-ID'), quality: 'good', methodology: M.visitors, sub: (best ? best[0] + ' · ' : '') + 'Σ baris Anda · ' + scopeSub },
        { label: 'Conversion Rate (terbobot)', value: fmtPct1(conv), quality: 'good', methodology: M.conversion, sub: 'Σ pengunjung × conversion ÷ Σ pengunjung · ' + scopeSub },
        { label: 'Revenue / Visitor (terbobot)', value: 'Rp ' + Math.round(rpv) + 'rb', quality: 'partial', methodology: M.rpv, sub: 'Σ pengunjung × RPV ÷ Σ pengunjung · ' + scopeSub },
        { label: 'Transaksi (estimasi)', value: String(Math.round(txEst)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), quality: qGood ? 'good' : 'partial', methodology: M.conversion, sub: 'Σ pengunjung × conversion dari baris Anda · ' + scopeSub }
      ];
    }
    var scopeSub = rows.length + ' outlet dalam laporan · contoh fiksi';
    var base = rep.kpis || [];
    function pick(label) { for (var i = 0; i < base.length; i++) if (base[i].label === label) return base[i]; return null; }
    if (rep.id === 'daily') return [
      { label: 'Pengunjung', value: visitors.toLocaleString('id-ID'), quality: 'good', methodology: M.visitors, sub: 'Σ baris laporan · ' + scopeSub },
      { label: 'Transaksi (estimasi)', value: String(Math.round(txEst)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), quality: 'good', methodology: M.conversion, sub: 'Estimasi dari baris: Σ pengunjung × conversion (fiksi)' },
      pick('Antrean melewati SLA') || { label: 'Antrean melewati SLA', value: '—', quality: 'partial', methodology: M.waitTime, sub: 'contoh fiksi' },
      pick('CSAT') || { label: 'CSAT', value: '—', quality: 'partial', methodology: M.csat, sub: 'contoh fiksi' }
    ];
    if (rep.id === 'weekly') return [
      { label: 'Pengunjung (7 hari)', value: visitors.toLocaleString('id-ID'), quality: 'good', methodology: M.visitors, sub: 'Σ baris laporan · ' + scopeSub },
      { label: 'Conversion Rate', value: fmtPct1(conv), quality: 'good', methodology: M.conversion, sub: 'Terbobot pengunjung dari baris (fiksi)' },
      { label: 'Revenue / Visitor', value: 'Rp ' + Math.round(rpv) + 'rb', quality: 'partial', methodology: M.rpv, sub: 'Terbobot pengunjung dari baris (fiksi)' },
      pick('CSAT rata-rata') || { label: 'CSAT rata-rata', value: '—', quality: 'partial', methodology: M.csat, sub: 'contoh fiksi' }
    ];
    if (rep.id === 'monthly') return [
      { label: 'Pengunjung (30 hari)', value: visitors.toLocaleString('id-ID'), quality: 'good', methodology: M.visitors, sub: 'Σ baris laporan · ' + scopeSub },
      { label: 'Outlet terbaik (conversion)', value: fmtPct1(best ? best[2] : 0), quality: 'good', methodology: M.conversion, sub: best ? best[0] + ' (fiksi)' : '—' },
      pick('Occupancy puncak') || { label: 'Occupancy puncak', value: '—', quality: 'partial', methodology: M.occupancy, sub: 'contoh fiksi' },
      pick('Alert ditutup tepat waktu') || { label: 'Alert ditutup tepat waktu', value: '—', quality: 'partial', methodology: M.csat, sub: 'contoh fiksi' }
    ];
    return base;
  }

  // Template laporan fiksi: nilai KPI contoh untuk outlet aktif.
  var REPORTS = [
    {
      id: 'daily', name: 'Daily Operations Report', audience: 'Outlet / Ops',
      period: 'Harian · hari sebelumnya', status: 'Draf — perlu review',
      citation: 'Sumber: Vision + POS · Outlet aktif: ' + activeOutlets.length + ' · contoh fiksi, bukan data produksi',
      methodology: M.conversion,
      kpis: [
        { label: 'Pengunjung', value: '5.324', quality: 'good', methodology: M.visitors, sub: 'Σ valid entry events · 6 outlet aktif (fiksi)' },
        { label: 'Transaksi', value: '812', quality: 'good', methodology: M.conversion, sub: 'POS net completed (fiksi)' },
        { label: 'Antrean melewati SLA', value: '3', quality: 'partial', methodology: M.waitTime, sub: 'Checkout Flagship · contoh fiksi' },
        { label: 'CSAT', value: '4,3', quality: 'partial', methodology: M.csat, sub: '412 respons valid (fiksi)' }
      ],
      rows: [
        ['Kelapa Gading Flagship', 1842, 15.6, 47, 'good'],
        ['Plaza Senayan Store', 1210, 14.2, 41, 'good'],
        ['Kopi Lumbung — Kemang', 612, 18.0, 38, 'good'],
        ['QSR Bintaro Drive-Thru', 940, 12.1, 29, 'good'],
        ['Grand Indonesia Supermarket', 2440, 11.8, 33, 'partial']
      ]
    },
    {
      id: 'weekly', name: 'Weekly Performance Report', audience: 'Ops / Commercial / CX',
      period: 'Mingguan · Senin–Minggu terakhir', status: 'Draf — perlu review',
      citation: 'Sumber: Vision + POS + CSAT · cohort Retail & F&B · contoh fiksi, bukan data produksi',
      methodology: M.rpv,
      kpis: [
        { label: 'Pengunjung (7 hari)', value: '37.240', quality: 'good', methodology: M.visitors, sub: 'Σ valid entry events (fiksi)' },
        { label: 'Conversion Rate', value: '15,2%', quality: 'good', methodology: M.conversion, sub: 'Transactions ÷ Visitors × 100% (fiksi)' },
        { label: 'Revenue / Visitor', value: 'Rp 47rb', quality: 'partial', methodology: M.rpv, sub: 'Net · POS (fiksi)' },
        { label: 'CSAT rata-rata', value: '4,2', quality: 'partial', methodology: M.csat, sub: 'Native + external; waspadai sampel rendah (fiksi)' }
      ],
      rows: [
        ['Kelapa Gading Flagship', 12900, 15.6, 47, 'good'],
        ['Plaza Senayan Store', 8420, 14.2, 41, 'good'],
        ['Grand Indonesia Supermarket', 17100, 11.8, 33, 'partial'],
        ['Kopi Lumbung — Kemang', 4210, 18.0, 38, 'good'],
        ['QSR Bintaro Drive-Thru', 6580, 12.1, 29, 'good']
      ]
    },
    {
      id: 'monthly', name: 'Monthly Executive Report', audience: 'Executive / Owner',
      period: 'Bulanan · bulan lengkap terakhir', status: 'Draf — menunggu review eksekutif',
      citation: 'Sumber: Vision + POS + CSAT + tindak lanjut alert · contoh fiksi, bukan data produksi',
      methodology: M.occupancy,
      kpis: [
        { label: 'Pengunjung (30 hari)', value: '152.880', quality: 'good', methodology: M.visitors, sub: 'Σ valid entry events (fiksi)' },
        { label: 'Outlet terbaik (conversion)', value: '18,0%', quality: 'good', methodology: M.conversion, sub: 'Kopi Lumbung — Kemang (fiksi)' },
        { label: 'Occupancy puncak', value: '78%', quality: 'partial', methodology: M.occupancy, sub: 'Occupancy ÷ capacity × 100% (fiksi)' },
        { label: 'Alert ditutup tepat waktu', value: '86%', quality: 'partial', methodology: M.csat, sub: 'Tindak lanjut tercatat (fiksi)' }
      ],
      rows: [
        ['Kelapa Gading Flagship', 55200, 15.6, 47, 'good'],
        ['Plaza Senayan Store', 36300, 14.2, 41, 'good'],
        ['Grand Indonesia Supermarket', 73200, 11.8, 33, 'partial'],
        ['Kopi Lumbung — Kemang', 18360, 18.0, 38, 'good'],
        ['QSR Bintaro Drive-Thru', 28200, 12.1, 29, 'good']
      ]
    }
  ];

  var ROLES = ['Outlet Manager', 'Operasional', 'Komersial', 'CX', 'Eksekutif'];
  var chatAnswer = null; // hasil AI Chat simulasi lokal; reset saat laporan diganti
  var state = {
    selected: 'daily',
    schedules: [
      { id: 'local-1', reportId: 'daily', freq: 'Harian', time: '06:00', tz: 'WIB (UTC+7)', role: 'Outlet Manager', status: 'Aktif' },
      { id: 'local-2', reportId: 'monthly', freq: 'Bulanan', time: '09:00', tz: 'WIB (UTC+7)', role: 'Eksekutif', status: 'Jeda' }
    ],
    seq: 3
  };

  function reportById(id) {
    for (var i = 0; i < REPORTS.length; i++) if (REPORTS[i].id === id) return REPORTS[i];
    return REPORTS[0];
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  function exportExcel(rep) {
    if (!XL || typeof XL.buildWorkbook !== 'function') {
      ui.toast ? ui.toast('down', 'Modul spreadsheet lokal tidak tersedia.') : null;
      return;
    }
    var columns = [
      { key: 'outlet', label: 'Outlet', width: 32 },
      { key: 'pengunjung', label: 'Pengunjung', type: 'number', fmt: 'int', width: 14 },
      { key: 'conversion', label: 'Conversion (%)', type: 'number', fmt: '1', width: 16 },
      { key: 'rpv', label: 'Revenue / Visitor (Rp ribu)', type: 'number', fmt: 'int', width: 22 },
      { key: 'kualitas', label: 'Kualitas data', width: 16 }
    ];
    var rows = scopedRowsFor(rep).map(function (r) {
      return { outlet: r[0], pengunjung: r[1], conversion: r[2], rpv: r[3], kualitas: r[4] };
    });
    var bytes = XL.buildWorkbook([
      { sheetName: 'Data', columns: columns, rows: rows },
      {
        sheetName: 'Info',
        columns: [{ key: 'f', label: 'Field', width: 18 }, { key: 'v', label: 'Isi', width: 90 }],
        rows: [
          { f: 'Laporan', v: rep.name },
          { f: 'Periode', v: rep.period },
          { f: 'Status', v: rep.status },
          { f: 'Sumber', v: scopedCitationFor(rep) },
          { f: 'Catatan', v: 'Contoh fiksi lokal. Tidak ada pengiriman atau tautan publik.' }
        ],
        filter: false,
        labelCol: true
      }
    ]);
    downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      'esthink-' + rep.id + '-contoh.xlsx');
  }

  function exportCSV(rep) {
    function esc(v) {
      var s = v == null ? '' : String(v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var head = ['Outlet', 'Pengunjung', 'Conversion (%)', 'Revenue / Visitor (Rp ribu)', 'Kualitas data'].map(esc).join(',');
    var body = scopedRowsFor(rep).map(function (r) { return r.map(esc).join(','); });
    downloadBlob(new Blob(['\ufeff' + [head].concat(body).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }),
      'esthink-' + rep.id + '-contoh.csv');
  }

  function jadwalLabel(s) {
    return s.freq + ' · ' + s.time + ' ' + s.tz;
  }

  function render() {
    if (disposed) return;
    var rep = reportById(state.selected);
    var chooser = h`<div style="display:flex;gap:8px;flex-wrap:wrap" role="group" aria-label="Pilih laporan">${REPORTS.map(function (r) {
      var on = r.id === state.selected;
      return h`<button type="button" data-action="rp-select" data-id="${r.id}" aria-pressed="${on ? 'true' : 'false'}" class="${on ? 'btn' : 'btn-sm-outline'}" data-variant="${on ? 'default' : 'outline'}" data-size="${on ? 'default' : 'sm'}">${r.name}</button>`;
    })}</div>`;
    var kpis = h`<div class="g4 mb-4">${scopedKpisFor(rep).map(function (k) {
      return ui.kpiCard({ label: k.label, value: k.value, quality: k.quality, methodology: k.methodology, sub: k.sub, tone: 'cyan', icon: 'FileText' });
    })}</div>`;
    var tableRows = scopedRowsFor(rep).map(function (r) {
      return h`<tr><td style="font-weight:500;color:var(--text-100)">${r[0]}</td><td style="font-family:var(--font-mono)">${Number(r[1]).toLocaleString('id-ID')}</td><td style="font-family:var(--font-mono)">${String(r[2]).replace('.', ',')}%</td><td style="font-family:var(--font-mono)">Rp ${r[3]}rb</td><td>${ui.qualityBadge(r[4], true)}</td></tr>`;
    });
    var visibleSchedules = isOutletMgr ? state.schedules.filter(function (s) { return s.role === 'Outlet Manager'; }) : state.schedules;
    var visibleRoles = isOutletMgr ? ['Outlet Manager'] : ROLES;
    var scheduleRows = visibleSchedules.map(function (s) {
      var rr = reportById(s.reportId);
      var paused = s.status === 'Jeda';
      return h`<tr data-testid="rp-schedule-row" data-id="${s.id}"><td style="font-weight:500;color:var(--text-100)">${rr.name}</td><td>${jadwalLabel(s)}</td><td>${s.role}</td><td>${ui.badge(s.status, paused ? 'warn' : 'up')}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap">${paused
        ? h`<button type="button" class="btn-sm-outline" data-action="rp-resume" data-id="${s.id}" aria-label="Lanjutkan jadwal ${rr.name}">${App.icon('Play', 12)} Lanjutkan</button>`
        : h`<button type="button" class="btn-sm-outline" data-action="rp-pause" data-id="${s.id}" aria-label="Jeda jadwal ${rr.name}">${App.icon('PauseCircle', 12)} Jeda</button>`}<button type="button" class="btn-sm-outline" data-action="rp-delete" data-id="${s.id}" aria-label="Hapus jadwal ${rr.name}">${App.icon('Trash2', 12)} Hapus</button></div></td></tr>`;
    });
    var scheduleBody = visibleSchedules.length
      ? h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>Laporan</th><th>Jadwal</th><th>Peran penerima</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${scheduleRows}</tbody></table></div>`
      : ui.emptyState({ title: 'Belum ada jadwal lokal', hint: 'Tambahkan jadwal dari formulir di bawah. Jadwal hanya tersimpan selama halaman ini terbuka.' });

    el.innerHTML = String(ui.esthinkPage({
      title: 'Reports & Penjadwalan',
      subtitle: 'Laporan ESTHINK contoh (fiksi) · cetak & ekspor lokal saja · tidak ada pengiriman atau tautan publik',
      actions: h`${App.icon('FileText', 18, { style: 'color:var(--text-300)' })}`,
      body: h`
        <div style="margin-bottom:12px">${chooser}</div>
        <div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'warn', icon: 'AlertTriangle', body: h`<b>${rep.name}</b> · ${rep.period} · ${ui.badge(rep.status, 'warn')} · <span data-testid="rp-citation">${scopedCitationFor(rep)}</span>` })}</div>
        ${kpis}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:16px;margin-bottom:16px">
          ${ui.sectionCard({
            title: 'Rincian outlet — ' + rep.name,
            sub: rep.audience + ' · ' + rep.period,
            actions: h`<button type="button" class="btn-sm-outline" data-action="rp-print">${App.icon('Printer', 12)} Cetak</button><button type="button" class="btn-sm-outline" data-action="rp-xlsx">${App.icon('Download', 12)} Excel (.xlsx)</button><button type="button" class="btn-sm-outline" data-action="rp-csv">${App.icon('Download', 12)} CSV</button>`,
            body: h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>Outlet</th><th>Pengunjung</th><th>Conversion</th><th>Revenue / Visitor</th><th>Kualitas</th></tr></thead><tbody>${tableRows}</tbody></table></div><div data-testid="rp-report-panel"></div>`
          })}
          ${ui.sectionCard({
            title: 'Kualitas & metodologi',
            sub: 'Formula, cakupan, kesegaran, caveat',
            actions: ui.methodologyTip(rep.methodology),
            body: h`<div style="font-size:12.5px;line-height:1.7;color:var(--text-200)"><div><b>Formula:</b> ${rep.methodology && rep.methodology.formula ? rep.methodology.formula : '—'}</div><div><b>Cakupan:</b> ${rep.methodology && rep.methodology.coverage ? rep.methodology.coverage : '—'}</div><div><b>Kesegaran:</b> ${rep.methodology && rep.methodology.freshness ? rep.methodology.freshness : '—'}</div>${rep.methodology && rep.methodology.caveat ? h`<div style="margin-top:8px">${ui.inlineNotice({ tone: 'warn', body: h`<b>Caveat:</b> ${rep.methodology.caveat}` })}</div>` : ''}<div style="margin-top:10px;font-size:11.5px;color:var(--text-300)">${scopedCitationFor(rep)}</div></div>`
          })}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:16px">
          ${ui.sectionCard({
            title: 'AI Chat laporan (simulasi lokal)',
            sub: 'Jawaban hanya dari metrik laporan terpilih · wajib sitasi sumber, tanpa sitasi ditandai tidak terverifikasi',
            body: h`<form data-testid="rp-chat-form" aria-label="Tanya AI Chat tentang laporan terpilih">
              <label style="display:block;font-size:11px;color:var(--text-300)">Pertanyaan tentang ${rep.name}<input class="input" name="question" data-testid="rp-chat-q" style="display:block;margin-top:4px" placeholder="cth. Berapa total pengunjung?" aria-label="Pertanyaan metrik"></label>
              <button type="submit" class="btn-sm-outline" data-variant="outline" data-size="sm" data-testid="rp-chat-ask" style="margin-top:8px">${App.icon('Sparkles', 12)} Tanyakan (simulasi)</button>
              <div role="status" aria-live="polite" data-testid="rp-chat-answer" style="margin-top:10px;font-size:12.5px;color:var(--text-200)">${chatAnswer	&& chatAnswer.report === rep.name
                ? (chatAnswer.kind === 'verified'
                    ? h`<div>${chatAnswer.text} ${ui.badge('terverifikasi', 'up')}</div><div style="margin-top:6px;font-size:11.5px;color:var(--text-300)">Sitasi: <span data-testid="rp-chat-citation">${chatAnswer.citation}</span> · ${chatAnswer.report} · ${chatAnswer.period}</div>`
                    : h`<div>${chatAnswer.text} ${ui.badge('tidak terverifikasi', 'warn')}</div>`)
                : 'Belum ada pertanyaan. Jawaban hanya dari metrik pada laporan terpilih.'}</div>
            </form>`
          })}
          ${ui.sectionCard({
            title: 'Jadwalkan laporan (lokal)',
            sub: 'Peran penerima terpilih saja · tanpa alamat email',
            body: h`<form data-testid="rp-schedule-form" aria-label="Formulir jadwal laporan">
              ${ui.field({ label: 'Laporan', span: 1, id: 'rp-f-report', control: h`<select id="rp-f-report" aria-label="Laporan untuk jadwal" class="select" name="reportId" data-testid="rp-f-report">${REPORTS.map(function (r) { return h`<option value="${r.id}"${r.id === state.selected ? ' selected' : ''}>${r.name}</option>`; })}</select>` })}
              ${ui.field({ label: 'Frekuensi', span: 1, id: 'rp-f-freq', control: h`<select id="rp-f-freq" aria-label="Frekuensi jadwal laporan" class="select" name="freq" data-testid="rp-f-freq">${['Harian', 'Mingguan', 'Bulanan'].map(function (f) { return h`<option value="${f}">${f}</option>`; })}</select>` })}
              ${ui.field({ label: 'Waktu', span: 1, id: 'rp-f-time', control: h`<input id="rp-f-time" aria-label="Waktu kirim jadwal laporan" class="input" type="time" name="time" value="06:00" data-testid="rp-f-time" required>` })}
              ${ui.field({ label: 'Zona waktu', span: 1, id: 'rp-f-tz', control: h`<select id="rp-f-tz" aria-label="Zona waktu jadwal laporan" class="select" name="tz" data-testid="rp-f-tz">${['WIB (UTC+7)', 'WITA (UTC+8)', 'WIT (UTC+9)'].map(function (z) { return h`<option value="${z}">${z}</option>`; })}</select>` })}
              ${ui.field({ label: 'Peran penerima', span: 2, id: 'rp-f-role', control: h`<select id="rp-f-role" aria-label="Peran penerima jadwal laporan" class="select" name="role" data-testid="rp-f-role">${visibleRoles.map(function (r) { return h`<option value="${r}">${r}</option>`; })}</select>`, hint: 'Penerima dibatasi pada peran terpilih; tidak ada pengiriman nyata di mock ini.' })}
              <button type="submit" class="btn" data-variant="default">${App.icon('CalendarClock', 14)} Simpan jadwal lokal</button>
              <div role="status" aria-live="polite" data-testid="rp-schedule-status" style="margin-top:10px;font-size:12px;color:var(--text-300)"></div>
            </form>`
          })}
          ${ui.sectionCard({
            title: 'Jadwal tersimpan di halaman ini',
            sub: 'Hanya contoh lokal · reset saat halaman ditutup',
            body: h`<div data-testid="rp-schedules">${scheduleBody}</div>`
          })}
        </div>`
    }));
  }

  // FR-I14 (simulasi lokal): jawaban AI hanya dari baris/KPI laporan
  // terpilih yang sudah tersaring per outlet. Pertanyaan tanpa metrik
  // yang dikenal, kosong, atau di luar cakupan ditandai tidak
  // terverifikasi dan tidak pernah membawa sitasi.
  function chatAnswerFor(q) {
    var rep = reportById(state.selected);
    var rows = scopedRowsFor(rep);
    var citation = scopedCitationFor(rep);
    var lower = String(q || '').toLowerCase();
    function unverified(reason) { return { kind: 'unverified', text: 'tidak terverifikasi — ' + reason, citation: '', report: rep.name, period: rep.period }; }
    function verified(text) { return { kind: 'verified', text: text, citation: citation, report: rep.name, period: rep.period }; }
    if (!String(q || '').trim()) return unverified('pertanyaan kosong; sebutkan metrik yang ditanyakan.');
    if (!rows.length) return unverified('tidak ada baris dalam cakupan outlet Anda untuk ' + rep.name + '.');
    var kpis = scopedKpisFor(rep);
    function kpiBy(substrs) {
      for (var i = 0; i < substrs.length; i++) {
        for (var j = 0; j < kpis.length; j++) if (kpis[j].label.toLowerCase().indexOf(substrs[i]) >= 0) return kpis[j];
      }
      return null;
    }
    if (/konversi|conversion/.test(lower)) {
      var best = rows.slice().sort(function (a, b) { return Number(b[2] || 0) - Number(a[2] || 0); })[0];
      return verified('Conversion tertinggi pada ' + rep.name + ' adalah ' + String(best[2]).replace('.', ',') + '% di ' + best[0] + ' (dari ' + rows.length + ' baris dalam cakupan).');
    }
    if (/pengunjung|kunjungan|visit/.test(lower)) {
      var tot = rows.reduce(function (a, r) { return a + Number(r[1] || 0); }, 0);
      return verified('Total pengunjung pada ' + rep.name + ' adalah ' + tot.toLocaleString('id-ID') + ' dari ' + rows.length + ' outlet dalam cakupan laporan.');
    }
    if (/transaksi/.test(lower)) {
      var tx = rows.reduce(function (a, r) { return a + Number(r[1] || 0) * Number(r[2] || 0) / 100; }, 0);
      return verified('Estimasi transaksi pada ' + rep.name + ' adalah ' + Math.round(tx).toLocaleString('id-ID') + ' (Σ pengunjung × conversion dari baris dalam cakupan, contoh fiksi).');
    }
    if (/rpv|revenue|pendapatan per/.test(lower)) {
      var vis = rows.reduce(function (a, r) { return a + Number(r[1] || 0); }, 0);
      var rpv = vis ? rows.reduce(function (a, r) { return a + Number(r[1] || 0) * Number(r[3] || 0); }, 0) / vis : 0;
      return verified('Revenue / Visitor terbobot pada ' + rep.name + ' adalah Rp ' + Math.round(rpv) + 'rb (Σ pengunjung × RPV ÷ Σ pengunjung, contoh fiksi).');
    }
    if (/csat|kepuasan/.test(lower)) {
      var ck = kpiBy(['csat']);
      if (!ck) return unverified(rep.name + ' tidak memuat metrik CSAT; metrik tersedia: ' + kpis.map(function (k) { return k.label; }).join(', ') + '.');
      return verified(ck.label + ' pada ' + rep.name + ' adalah ' + ck.value + '.');
    }
    if (/occupancy|okupansi/.test(lower)) {
      var ok2 = kpiBy(['occupancy']);
      if (!ok2) return unverified(rep.name + ' tidak memuat metrik Occupancy; metrik tersedia: ' + kpis.map(function (k) { return k.label; }).join(', ') + '.');
      return verified(ok2.label + ' pada ' + rep.name + ' adalah ' + ok2.value + '.');
    }
    if (/alert|sla|antrean/.test(lower)) {
      var ak = kpiBy(['sla', 'alert']);
      if (!ak) return unverified(rep.name + ' tidak memuat metrik alert/SLA; metrik tersedia: ' + kpis.map(function (k) { return k.label; }).join(', ') + '.');
      return verified(ak.label + ' pada ' + rep.name + ' adalah ' + ak.value + '.');
    }
    return unverified('pertanyaan tidak menyebut metrik pada ' + rep.name + '; metrik tersedia: ' + kpis.map(function (k) { return k.label; }).join(', ') + '.');
  }

  function etOk(d) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: d })); } catch (e) {} }

  function onSubmit(e) {
    var chatForm = e.target.closest && e.target.closest('[data-testid="rp-chat-form"]');
    if (chatForm) {
      e.preventDefault();
      var qd = new FormData(chatForm);
      var ans = chatAnswerFor(String(qd.get('question') || ''));
      chatAnswer = ans;
      render();
      if (ans.kind === 'verified' && ans.report === 'Daily Operations Report') etOk('gap-i14-cited');
      return;
    }
    var form = e.target.closest && e.target.closest('[data-testid="rp-schedule-form"]');
    if (!form) return;
    e.preventDefault();
    var fd = new FormData(form);
    var entry = {
      id: 'local-' + (state.seq++),
      reportId: String(fd.get('reportId') || state.selected),
      freq: String(fd.get('freq') || 'Harian'),
      time: String(fd.get('time') || '06:00'),
      tz: String(fd.get('tz') || 'WIB (UTC+7)'),
      role: isOutletMgr ? 'Outlet Manager' : String(fd.get('role') || ROLES[0]),
      status: 'Aktif'
    };
    state.schedules.push(entry);
    render();
    if (entry.reportId === 'weekly' && entry.freq === 'Mingguan' && entry.time === '09:45' && entry.tz === 'WIB (UTC+7)' && entry.role === 'Eksekutif') etOk('reports-schedule-saved');
    var st = el.querySelector('[data-testid="rp-schedule-status"]');
    if (st) st.textContent = 'Jadwal ' + reportById(entry.reportId).name + ' ditambahkan (lokal saja, tidak dikirim).';
  }

  function onClick(e) {
    var t = e.target.closest && e.target.closest('[data-action]');
    if (!t) return;
    var a = t.getAttribute('data-action');
    var id = t.getAttribute('data-id');
    if (a === 'rp-select') { state.selected = id; chatAnswer = null; render(); return; }
    if (a === 'rp-print') { window.print(); return; }
    if (a === 'rp-xlsx') { exportExcel(reportById(state.selected)); etOk('reports-export-xlsx'); return; }
    if (a === 'rp-csv') { exportCSV(reportById(state.selected)); etOk('reports-export-csv'); return; }
    if (a === 'rp-pause' || a === 'rp-resume' || a === 'rp-delete') {
      state.schedules = state.schedules.map(function (s) {
        if (s.id !== id) return s;
        if (a === 'rp-delete') return null;
        s.status = a === 'rp-pause' ? 'Jeda' : 'Aktif';
        return s;
      }).filter(Boolean);
      render();
      if (id === 'local-1' && a === 'rp-pause') etOk('reports-schedule-paused');
      if (id === 'local-1' && a === 'rp-resume') etOk('reports-schedule-resumed');
      if (a === 'rp-delete') etOk('reports-schedule-deleted');
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('submit', onSubmit);
  render();
  return function () {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('submit', onSubmit);
  };
});
