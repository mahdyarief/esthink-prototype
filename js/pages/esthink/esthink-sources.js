// esthink-sources.js — ESTHINK Analytics Studio "Sumber Data & Connector" (navId esthink-sources).
// Replaces HEAD bi/BiSources.jsx (AnalyticsSources + Wizard + TablePreview).
// Libs: lib/biStudio.js. Note: router SUB_TO_HUB maps esthink-sources -> esthink-admin
// tab "sources", where the same section also lives inside the admin hub; this file is
// the standalone route target at js/pages/esthink/esthink-sources.js. The dedicated
// esthink-connectors route shares this file and renderer so the registry is reachable
// without going through the admin hub.
async function esthinkSourcesPage(el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var ICON = { esthink: 'Boxes', esopt: 'Server', postgres: 'Database', mysql: 'Database', mssql: 'Database', file: 'FileSpreadsheet' };
  var CANDIDATE_TABLES = {
    postgres: ['public.penjualan_harian', 'public.absensi_harian', 'public.master_produk', 'public.promo'],
    mysql: ['erp.sales_order', 'erp.inventory_snapshot', 'erp.master_toko'],
    mssql: ['dbo.FactSales', 'dbo.DimStore', 'dbo.DimDate'],
    file: ['Sheet1', 'Sheet2'],
    esopt: ['Building · energy_meter_daily', 'Building · iaq_zone_hourly', 'IT · device_availability_daily', 'Fleet · trip_daily']
  };
  var WSTEPS = ['Jenis sumber', 'Koneksi', 'Pilih tabel', 'Jadwal sinkron'];

  // ── Registry konektor contoh read-only (FR-B12 s.d. FR-B15, FR-M01) ──────
  // Tipe, vendor, protokol, mode read-only, pemilik, status, dan sinkron
  // terakhir tersimpan di sini (fiktif/simulasian). Tidak ada operasi tulis
  // yang terekspos; mode read-only ditandai, bukan dikontrol.
  var CONNECTORS = [
    { key: 'simrs',   name: 'SIMRS — Rekam Medis & Kunjungan', type: 'Kesehatan',  vendor: 'Vendor SIMRS (contoh)', protocol: 'HL7 FHIR R4',        mode: 'Read-only', owner: 'Tim Integrasi Kesehatan', status: 'ok',    lastSync: '25 Nov 2026 14:30', site: 'RS Contoh — Jakarta', zone: 'Pendaftaran & Triase', sp: 'Loket Pendaftaran', visits: 1284, simrsVisits: 1271, dedup: 42, retries: 3, note: 'Kunjungan dan resep direkonsiliasi per hari terhadap SIMRS; target ≥ 99,5%.' },
    { key: 'lis',     name: 'LIS — Laboratorium',             type: 'Kesehatan',  vendor: 'Vendor LIS (contoh)',   protocol: 'API REST (JSON)',    mode: 'Read-only', owner: 'Tim Integrasi Kesehatan', status: 'ok',    lastSync: '25 Nov 2026 14:12', site: 'RS Contoh — Jakarta', zone: 'Laboratorium',           sp: 'Loket Lab',           visits: 640,  simrsVisits: 638,  dedup: 9,  retries: 1, note: 'Hasil laboratorium hanya dibaca; tidak ada penulisan hasil ke LIS.' },
    { key: 'pacs',    name: 'PACS — Radiologi',               type: 'Kesehatan',  vendor: 'Vendor PACS (contoh)',  protocol: 'DICOM + HL7',        mode: 'Read-only', owner: 'Tim Integrasi Kesehatan', status: 'warn',  lastSync: '25 Nov 2026 11:48', site: 'RS Contoh — Jakarta', zone: 'Radiologi',              sp: 'Ruang Radiologi',       visits: 412,  simrsVisits: 405,  dedup: 17, retries: 8, note: 'Sinkron tertunda; retry otomatis berjalan, duplikat event dibuang (dedup).' },
    { key: 'erpcis',  name: 'ERP Clinis & Farmasi',           type: 'Kesehatan',  vendor: 'Vendor ERP (contoh)',   protocol: 'API REST (JSON)',    mode: 'Read-only', owner: 'Tim Integrasi Kesehatan', status: 'ok',    lastSync: '25 Nov 2026 14:05', site: 'RS Contoh — Jakarta', zone: 'Farmasi',                sp: 'Loket Farmasi',         visits: 980,  simrsVisits: 976,  dedup: 21, retries: 2, note: 'Resep direkonsiliasi terhadap SIMRS per hari.' },
    { key: 'vision',  name: 'CCTV / VMS',                     type: 'Vision',     vendor: 'Hikvision (contoh)',    protocol: 'RTSP + API VMS',     mode: 'Read-only', owner: 'IT Ops',                    status: 'ok',    lastSync: '25 Nov 2026 14:36', site: 'Kelapa Gading Flagship', zone: 'Main Entrance',         sp: 'Checkout 1',            visits: null, simrsVisits: null, dedup: 0,  retries: 0, note: 'Event kamera dipetakan ke Site / Zona / Service Point.' },
    { key: 'iot',     name: 'Sensor IoT Lingkungan',          type: 'IoT',        vendor: 'Vendor Sensor (contoh)',protocol: 'MQTT',             mode: 'Read-only', owner: 'IT Ops',                    status: 'warn',  lastSync: '25 Nov 2026 09:20', site: 'Kelapa Gading Flagship', zone: 'Display Area',          sp: '—',                     visits: null, simrsVisits: null, dedup: 5,  retries: 11, note: 'Beberapa sensor terlambat; event yang belum terpetakan masuk karantina.' }
  ];
  function pctRecon(c) { return (c.visits == null || c.simrsVisits == null) ? null : Math.min(100, c.simrsVisits / c.visits * 100); }
  function escTxt(s) { return String(s == null ? '' : s); }

  var disposed = false, timers = [];
  var studio = SH.createStudio(B, function () { render(); });
  var wiz = null, wizHandle = null, detailHandle = null, connDetailHandle = null;
  // filter registry konektor contoh (state lokal, reset saat unmount)
  var regF = { q: '', type: 'all', status: 'all', owner: 'all' };

  function later(fn, ms) { var t = setTimeout(function () { if (!disposed) fn(); }, ms); timers.push(t); return t; }

  function tablePreview(id) {
    var t = B.BI_TABLES ? B.BI_TABLES[id] : null;
    if (!t) return h`<div style="font-size:12px;margin-bottom:10px">${id} · menunggu sinkron pertama</div>`;
    return h`<div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><b style="font-size:12.5px">${t.name}</b><span style="font-size:11px;color:var(--text-300)">${(t.rows || []).length.toLocaleString('id-ID')} baris · ${t.kind}</span></div>
      <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px"><table class="table dtable"><thead><tr>${(t.columns || []).map(function (c) { return h`<th>${c.name}<div style="font-size:9.5px;font-weight:400;opacity:.7">${c.type}</div></th>`; })}</tr></thead>
      <tbody>${(t.rows || []).slice(0, 5).map(function (r) { return h`<tr>${(t.columns || []).map(function (c) { return h`<td style="font-size:11.5px;font-family:${c.type === 'number' ? 'var(--font-mono)' : 'inherit'}">${c.type === 'date' && B.dimLabel ? B.dimLabel('tanggal', r[c.name]) : String(r[c.name])}</td>`; })}</tr>`; })}</tbody></table></div>
    </div>`;
  }

  function regFiltered() {
    var q = regF.q.trim().toLowerCase();
    return CONNECTORS.filter(function (c) {
      if (regF.type !== 'all' && c.type !== regF.type) return false;
      if (regF.status !== 'all' && c.status !== regF.status) return false;
      if (regF.owner !== 'all' && c.owner !== regF.owner) return false;
      if (q && (c.name + ' ' + c.vendor + ' ' + c.protocol + ' ' + c.site + ' ' + c.zone + ' ' + c.sp).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }
  function fld(label, control) {
    return h`<div style="display:flex;flex-direction:column;gap:4px"><label style="font-size:10px;color:var(--text-300);letter-spacing:.04em">${label}</label>${control}</div>`;
  }
  function registrySection() {
    var rows = regFiltered();
    var owners = CONNECTORS.map(function (c) { return c.owner; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var types = CONNECTORS.map(function (c) { return c.type; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var bodyRows = rows.length ? rows.map(function (c) {
      var p = pctRecon(c);
      var pTxt = p == null ? 'N/A' : String(p.toFixed(1)).replace('.', ',') + '%';
      var pTone = p == null ? 'var(--text-300)' : p >= 99.5 ? 'var(--up)' : 'var(--warn)';
      return h`<tr>
        <td><div style="font-weight:600">${c.name}</div><div style="font-size:11px;color:var(--text-300)">${c.vendor}</div></td>
        <td>${c.type}</td><td style="font-family:var(--font-mono);font-size:12px">${c.protocol}</td>
        <td><span class="badge" data-variant="secondary">${c.mode}</span></td>
        <td>${c.owner}</td>
        <td>${c.status === 'ok' ? SH.pill('Sehat', 'ok') : SH.pill('Perlu perhatian', 'warn')}</td>
        <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap">${c.lastSync}</td>
        <td><div style="font-size:12px">${c.site}<div style="font-size:11px;color:var(--text-300)">${c.zone} · ${c.sp}</div></div></td>
        <td style="text-align:right;font-family:var(--font-mono);font-size:12px;color:${pTone};white-space:nowrap" aria-label="Rekonsiliasi SIMRS ${pTxt}">${pTxt}</td>
        <td style="white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-detail="${c.key}">${icon('Eye', 12)} Detail</button><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-retry="${c.key}">${icon('RefreshCw', 12)} Simulasi retry</button></td>
      </tr>`;
    }) : h`<tr><td colspan="10" style="text-align:center;padding:20px;color:var(--text-300)">Tidak ada konektor yang cocok dengan filter. Ubah kata kunci atau filter.</td></tr>`;
    return ui.sectionCard({ title: 'Registry Konektor Contoh (read-only)', sub: rows.length + ' dari ' + CONNECTORS.length + ' konektor · contoh simulasi fiktif — tipe, vendor, protokol, mode read-only, pemilik, status, dan sinkron terakhir tersimpan di sini', pad: false, style: 'margin-bottom:16px',
      body: h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          ${fld('Cari konektor', h`<input type="search" class="input" placeholder="mis. SIMRS, FHIR, Farmasi" data-reg-q value="${escTxt(regF.q)}" aria-label="Cari konektor" style="min-width:200px">`)}
          ${fld('Tipe', h`<select class="select" data-reg-type aria-label="Filter tipe konektor">${['all'].concat(types).map(function (t) { return h`<option value="${t}"${regF.type === t ? h` selected` : ''}>${t === 'all' ? 'Semua tipe' : t}</option>`; })}</select>`)}
          ${fld('Status', h`<select class="select" data-reg-status aria-label="Filter status konektor">${[['all', 'Semua status'], ['ok', 'Sehat'], ['warn', 'Perlu perhatian']].map(function (t) { return h`<option value="${t[0]}"${regF.status === t[0] ? h` selected` : ''}>${t[1]}</option>`; })}</select>`)}
          ${fld('Pemilik', h`<select class="select" data-reg-owner aria-label="Filter pemilik konektor">${['all'].concat(owners).map(function (t) { return h`<option value="${t}"${regF.owner === t ? h` selected` : ''}>${t === 'all' ? 'Semua pemilik' : t}</option>`; })}</select>`)}
          <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-reg-reset>Atur ulang filter</button>
        </div>
        <div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: h`<b>Read-only:</b> registry ini tidak mengekspos operasi tulis. Rekonsiliasi jumlah kunjungan/resep vs SIMRS ditargetkan ≥ 99,5% per hari; event terpetakan ke Site / Zona / Service Point. Angka di bawah adalah <b>contoh simulasi fiktif</b>.` })}</div>
      </div>
      <div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Konektor</th><th>Tipe</th><th>Protokol</th><th>Mode</th><th>Pemilik</th><th>Status</th><th>Sinkron terakhir</th><th>Mapping Site / Zona / Service Point</th><th style="text-align:right">Rekonsiliasi vs SIMRS</th><th><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Aksi</span></th></tr></thead><tbody>${bodyRows}</tbody></table></div>
      <div style="padding:10px 16px;font-size:11px;color:var(--text-300)">Menampilkan ${rows.length} konektor · retry dan dedup mengikuti kebijakan FR-B05/B07/B08 (simulasi di tombol Detail).</div>` });
  }
  function connDetailBody(c) {
    var p = pctRecon(c);
    var bar = function (lbl, val) { return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${lbl}</div><div style="font-size:12.5px;color:var(--text-100);line-height:1.45">${val}</div></div>`; };
    return h`<div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><span class="badge" data-variant="secondary">${c.mode}</span>${c.status === 'ok' ? SH.pill('Sehat', 'ok') : SH.pill('Perlu perhatian', 'warn')}<span class="badge" data-variant="outline">${c.type}</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
        ${bar('Vendor', c.vendor)}${bar('Protokol', h`<span style="font-family:var(--font-mono);font-size:12px">${c.protocol}</span>`)}
        ${bar('Pemilik', c.owner)}${bar('Sinkron terakhir', h`<span style="font-family:var(--font-mono);font-size:12px">${c.lastSync}</span>`)}
        ${bar('Mapping Site', c.site)}${bar('Zona / Service Point', c.zone + ' · ' + c.sp)}
      </div>
      <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`${c.note}` })}</div>
      <h3 style="font-size:13px;font-weight:600;margin:0 0 8px">Rekonsiliasi vs SIMRS (per hari)</h3>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px">
        ${bar('Jumlah tercatat (sumber)', c.visits == null ? 'N/A' : c.visits.toLocaleString('id-ID'))}
        ${bar('Jumlah di SIMRS', c.simrsVisits == null ? 'N/A' : c.simrsVisits.toLocaleString('id-ID'))}
        ${bar('Tingkat rekonsiliasi', p == null ? 'N/A' : h`<span style="color:${p >= 99.5 ? 'var(--up)' : 'var(--warn)'}">${String(p.toFixed(1)).replace('.', ',') + '%'}${p >= 99.5 ? ' (≥ 99,5%)' : ' (di bawah target 99,5%)'}</span>`)}
      </div>
      <h3 style="font-size:13px;font-weight:600;margin:0 0 8px">Retry &amp; deduplikasi (simulasi)</h3>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px" data-conn-sim>
        ${bar('Percobaan ulang (retry)', c.retries + ' kali (backoff otomatis)')}
        ${bar('Duplikat dibuang (dedup)', c.dedup.toLocaleString('id-ID') + ' event')}
        ${bar('Kunci dedup', 'ID event sumber + timestamp')}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-conn-sim-retry="${c.key}">${icon('RefreshCw', 12)} Jalankan simulasi retry</button>
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-conn-sim-dedup="${c.key}">${icon('Layers', 12)} Jalankan simulasi dedup</button>
        <span class="badge" data-variant="secondary" aria-label="Read-only: tidak ada operasi tulis">${icon('Lock', 12)} Read-only</span>
      </div>
      <div data-conn-sim-out aria-live="polite" style="margin-top:12px;font-size:12px;color:var(--text-200);line-height:1.6"></div>
      <div style="margin-top:12px;font-size:11px;color:var(--text-300);line-height:1.6">Simulasi ini hanya mengubah tampilan lokal. Tidak ada data yang ditulis ke SIMRS, LIS, PACS, ERP, atau perangkat mana pun.</div>
    </div>`;
  }
  function openConnDetail(key) {
    var c = CONNECTORS.filter(function (x) { return x.key === key; })[0];
    if (!c) return;
    connDetailHandle = ui.drawer.open({ title: c.name, sub: c.vendor + ' · ' + c.protocol + ' · ' + c.mode, width: 640, body: connDetailBody(c), onClose: function () { connDetailHandle = null; } });
    if (connDetailHandle && connDetailHandle.el) {
      connDetailHandle.el.addEventListener('click', function (e) {
        var out = connDetailHandle && connDetailHandle.el.querySelector('[data-conn-sim-out]');
        var rb = e.target.closest && e.target.closest('[data-conn-sim-retry]');
        var db = e.target.closest && e.target.closest('[data-conn-sim-dedup]');
        if (!out) return;
        if (rb) { out.innerHTML = 'Simulasi retry: event gagal dikirim ulang dengan backoff otomatis (contoh: 1 dtk → 2 dtk → 4 dtk). Hasil simulasi: terkirim, tanpa menulis ke sumber. Duplikat setelah retry tetap dibuang oleh dedup.'; if (c.key === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-sim-retry' })); return; }
        if (db) { out.innerHTML = 'Simulasi dedup: ' + c.dedup.toLocaleString('id-ID') + ' event duplikat (kunci ID event + timestamp yang sama) diperiksa dan dibuang dalam simulasi ini. Jumlah kunjungan/resep yang direkonsiliasi tidak berubah.'; if (c.key === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-sim-dedup' })); return; }
      });
    }
  }
  function openDetail(src) {
    var hasKnown = (src.tables || []).some(function (t) { return B.BI_TABLES && B.BI_TABLES[t]; });
    var body = h`${(src.tables || []).map(function (t) { return tablePreview(t); })}${hasKnown ? '' : h`<div style="font-size:12px;color:var(--text-300)">Tabel baru akan tampil setelah sinkron pertama selesai.</div>`}`;
    detailHandle = ui.drawer.open({ title: src.name, sub: src.detail, width: 640, body: body, onClose: function () { detailHandle = null; } });
  }

  function wizardCanNext() {
    if (!wiz) return false;
    if (wiz.step === 1) return !!wiz.connector;
    if (wiz.step === 2) return ((wiz.connector === 'esopt') || wiz.test === 'ok') && !!wiz.form.name;
    if (wiz.step === 3) return wiz.form.tables.length > 0;
    return true;
  }
  function wizardFooter() {
    return h`${wiz.step > 1 ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-act="wiz-back">Kembali</button>` : ''}<button type="button" class="btn-sm" data-source-act="wiz-next"${wizardCanNext() ? '' : ' disabled'}>${wiz.step === 4 ? 'Hubungkan & sinkron' : 'Lanjut'}</button>`;
  }
  function refreshWizHeader() {
    if (!wizHandle || !wiz) return;
    wizHandle.el.setAttribute('aria-label', 'Tambah sumber data — Langkah ' + wiz.step + ' dari 4 · ' + WSTEPS[wiz.step - 1]);
    var sub = wizHandle.el.querySelector('[data-va3-sub]');
    if (sub) sub.textContent = 'Langkah ' + wiz.step + ' dari 4 · ' + WSTEPS[wiz.step - 1];
  }
  function wizardBody() {
    var f = wiz.form;
    var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === wiz.connector; })[0] || null;
    var isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt';
    var stepsBar = h`<div style="display:flex;gap:6px;margin-bottom:14px">${WSTEPS.map(function (s, i) { return h`<div style="flex:1;height:4px;border-radius:2px;background:${i < wiz.step ? 'var(--cyan)' : 'var(--bg-overlay)'}" title="${s}"></div>`; })}</div>`;
    if (wiz.step === 1) {
      var cards = (B.BI_CONNECTORS || []).filter(function (x) { return !x.builtin; }).map(function (x) {
        var soon = x.status === 'soon';
        return h`<button type="button" data-source-act="wiz-connector" data-connector="${x.key}"${soon ? ' disabled' : ''} class="card px-[10px] py-[10px]" style="text-align:left;cursor:${soon ? 'not-allowed' : 'pointer'};opacity:${soon ? .5 : 1};outline:${wiz.connector === x.key ? '2px solid var(--cyan)' : 'none'}"><b style="font-size:12.5px">${x.name}</b><div style="font-size:11px;color:var(--text-300)">${soon ? 'Menyusul' : x.group}</div></button>`;
      });
      return h`${stepsBar}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${cards}</div>`;
    }
    if (wiz.step === 2) {
      var testBits = '';
      if (!isEsopt && !isFile) {
        testBits = h`<div style="grid-column:span 2;display:flex;align-items:center;gap:10px">
          <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-test">${wiz.test === 'run' ? h`${icon('Loader2', 12)} Tes koneksi` : h`${icon('Lock', 12)} Tes koneksi`}</button>
          ${wiz.test === 'ok' ? h`<span style="color:var(--up);font-size:12px">${icon('CheckCircle2', 12)} Terhubung · akses read-only terverifikasi</span>` : ''}
          ${wiz.test === 'fail' ? h`<span style="color:var(--down);font-size:12px">Gagal terhubung. Periksa host, database, dan pengguna.</span>` : ''}
        </div>`;
      }
      return h`${stepsBar}<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        ${ui.field({ label: 'Nama sumber', required: true, control: h`<input data-source-field="wiz-name" value="${f.name}" placeholder="${c ? c.name : ''} · mis. ERP Penjualan" class="input">` })}
        ${isEsopt ? h`<div style="grid-column:span 2">${ui.inlineNotice({ tone: 'info', body: 'Modul ESOPT berada di platform yang sama, jadi tidak perlu kredensial. Hak akses mengikuti lisensi modul tenant.' })}</div>` : ''}
        ${isFile ? ui.field({ label: 'Berkas', required: true, hint: 'CSV atau XLSX, maks. 50 MB. Baris pertama dianggap judul kolom.', control: h`<input data-source-field="wiz-file" value="${f.file}" placeholder="mis. Target_Penjualan_2027.xlsx" class="input">` }) : ''}
        ${!isEsopt && !isFile ? h`
          ${ui.field({ label: 'Host', required: true, span: 1, control: h`<input data-source-field="wiz-host" value="${f.host}" placeholder="db.perusahaan.co.id" class="input">` })}
          ${ui.field({ label: 'Port', required: true, span: 1, control: h`<input data-source-field="wiz-port" value="${f.port}" class="input">` })}
          ${ui.field({ label: 'Nama database', required: true, span: 1, control: h`<input data-source-field="wiz-db" value="${f.db}" class="input">` })}
          ${ui.field({ label: 'Pengguna (read-only)', required: true, span: 1, control: h`<input data-source-field="wiz-user" value="${f.user}" class="input">` })}
          ${ui.field({ label: 'Kata sandi', hint: 'Disimpan terenkripsi; tidak pernah ditampilkan lagi.', control: h`<input type="password" data-source-field="wiz-pass" value="${f.pass}" class="input">` })}
        ` : ''}
        ${testBits}
      </div>`;
    }
    if (wiz.step === 3) {
      var rows = (CANDIDATE_TABLES[wiz.connector] || []).map(function (t) {
        var on = f.tables.indexOf(t) >= 0;
        return h`<label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:auto;flex:none"><span style="font-family:var(--font-mono)">${t}</span></label>`;
      });
      return h`${stepsBar}<div><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih tabel atau sheet yang akan disinkronkan. Kolom dan tipe data terbaca otomatis.</div>${rows}</div>`;
    }
    var freqField = f.mode === 'Terjadwal' ? ui.field({ label: 'Frekuensi', span: 1, control: h`<select data-source-field="wiz-freq" class="select">${['Setiap 15 menit', 'Setiap 1 jam', 'Setiap hari 02:00', 'Setiap Senin 02:00'].map(function (x) { return h`<option value="${x}"${f.freq === x ? h` selected` : ''}>${x}</option>`; })}</select>` }) : '';
    return h`${stepsBar}<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      ${ui.field({ label: 'Mode', span: 1, control: h`<select data-source-field="wiz-mode" class="select"><option value="Terjadwal"${f.mode === 'Terjadwal' ? h` selected` : ''}>Terjadwal</option><option value="Manual"${f.mode === 'Manual' ? h` selected` : ''}>Manual</option></select>` })}
      ${freqField}
      <div style="grid-column:span 2">${ui.inlineNotice({ tone: 'info', body: 'Sinkron pertama berjalan setelah disimpan. Bila sinkron gagal 3 kali berturut-turut, Org Admin menerima notifikasi dan status sumber menjadi "Gagal".' })}</div>
    </div>`;
  }
  function runWizTest() {
    wiz.test = 'run';
    if (wizHandle) wizHandle.setBody(wizardBody());
    later(function () {
      wiz.test = (wiz.form.host && wiz.form.db && wiz.form.user) ? 'ok' : 'fail';
      if (wizHandle) { wizHandle.setBody(wizardBody()); wizHandle.setFooter(wizardFooter()); }
    }, 700);
  }
  function wizardNext() {
    if (!wizardCanNext()) return;
    if (wiz.step < 4) {
      wiz.step += 1;
      if (wizHandle) { wizHandle.setBody(wizardBody()); wizHandle.setFooter(wizardFooter()); }
      refreshWizHeader();
      return;
    }
    var f = wiz.form, isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt';
    var src = {
      id: B.uid ? B.uid('src') : ('src-' + Date.now()), connector: wiz.connector, name: f.name,
      detail: isFile ? f.file : isEsopt ? 'Modul ESOPT tenant ini' : (f.host + ':' + f.port + ' / ' + f.db + ' (read-only)'),
      tables: f.tables.slice(), mode: isFile && f.mode === 'Manual' ? 'Manual' : f.mode,
      schedule: f.mode === 'Manual' ? 'Unggah ulang bila berubah' : f.freq,
      lastSync: '25 Nov 2026 14:36', status: 'ok', owner: 'Org Admin'
    };
    if (wizHandle) wizHandle.close();
    wizHandle = null; wiz = null;
    studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).concat([src]) }); });
    ui.toast('success', src.name + ' terhubung · lanjutkan ke Model Data untuk memakai tabelnya');
  }
  function openWizard(connector, step) {
    wiz = { step: step || 1, connector: connector || null, test: 'idle', form: { name: '', host: '', port: '5432', db: '', user: '', pass: '', file: '', tables: [], mode: 'Terjadwal', freq: 'Setiap hari 02:00' } };
    wizHandle = ui.modal.open({
      title: 'Tambah sumber data', sub: 'Langkah ' + wiz.step + ' dari 4 · ' + WSTEPS[wiz.step - 1], width: 640,
      body: wizardBody(), footer: wizardFooter(),
      onClose: function () { wizHandle = null; wiz = null; }
    });
    wizHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-source-act]') : null;
      if (!b || !wiz) return;
      var act = b.getAttribute('data-source-act');
      if (act === 'wiz-connector') { wiz.connector = b.getAttribute('data-connector'); wizHandle.setFooter(wizardFooter()); wizHandle.setBody(wizardBody()); refreshWizHeader(); }
      else if (act === 'wiz-next') wizardNext();
      else if (act === 'wiz-back') { wiz.step -= 1; wizHandle.setBody(wizardBody()); wizHandle.setFooter(wizardFooter()); refreshWizHeader(); }
      else if (act === 'wiz-test') runWizTest();
    });
    wizHandle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (!t || !wiz) return;
      var k = t.getAttribute('data-source-field');
      if (k.indexOf('wiz-') === 0) {
        wiz.form[k.slice(4)] = t.value;
        if (k === 'wiz-file') wiz.test = t.value ? 'ok' : 'idle';
        wizHandle.setFooter(wizardFooter());
        if (k === 'wiz-file') wizHandle.setBody(wizardBody());
        if (k === 'wiz-mode') wizHandle.setBody(wizardBody());
      }
    });
    wizHandle.el.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (t && wiz) {
        var k = t.getAttribute('data-source-field');
        if (k.indexOf('wiz-') === 0) {
          wiz.form[k.slice(4)] = t.value;
          if (k === 'wiz-file') wiz.test = t.value ? 'ok' : 'idle';
          wizHandle.setFooter(wizardFooter());
          if (k === 'wiz-file' || k === 'wiz-mode') wizHandle.setBody(wizardBody());
        }
        return;
      }
      var cb = e.target.closest ? e.target.closest('[data-source-table]') : null;
      if (cb && wiz) {
        var v = cb.getAttribute('data-source-table');
        wiz.form.tables = cb.checked ? wiz.form.tables.concat([v]) : wiz.form.tables.filter(function (x) { return x !== v; });
        wizHandle.setFooter(wizardFooter());
      }
    });
  }

  // ── Edge Protocol Gateway read-only (FR-B12) & adapter REST/Webhook generik (FR-B14)
  // Simulasi lokal: protokol OT/BMS hanya dibaca; tidak ada perintah tulis yang
  // terekspos. Uji tulis pada panel ditolak sebelum ada efek apa pun. Adapter
  // generik memetakan payload contoh HRIS/access-control/leasing/OPEX dengan
  // mapping + retry + dedup mengikuti FR-B05/B07/B08 (contoh simulasi).
  var OT_GW = [
    { key: 'opcua', name: 'PLC Lini 1 — Siemens S7-1500', proto: 'OPC-UA', site: 'Pabrik Cikarang', poll: '1 dtk', samples: '1.284 sampel' },
    { key: 'modbus', name: 'PLC Lini 3 — Mitsubishi iQ-R', proto: 'Modbus TCP', site: 'Pabrik Cikarang', poll: '2 dtk', samples: '1.102 sampel · Degraded' },
    { key: 'mqtt', name: 'Sensor IoT Lingkungan', proto: 'MQTT', site: 'Kelapa Gading Flagship', poll: '5 dtk', samples: '986 sampel' },
    { key: 'bacnet', name: 'BMS / HVAC Lt.5', proto: 'BACnet/IP', site: 'Gedung Contoh — Lt.5', poll: '10 dtk', samples: '412 sampel' }
  ];
  var gapB = { gwProto: '', gwMsg: '', gwOk: false, gwWriteMsg: '', adSys: '', adMsg: '', adDone: false };
  function etOkB(d) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: d })); } catch (e) {} }
  function gatewayPanel() {
    var protoOpts = [''].concat(OT_GW.map(function (g) { return g.proto; })).filter(function (v, i, a) { return a.indexOf(v) === i; })
      .map(function (v) { return h`<option value="${v}"${gapB.gwProto === v ? ' selected' : ''}>${v || 'Pilih protokol…'}</option>`; });
    var rows = gapB.gwOk ? OT_GW.filter(function (g) { return !gapB.gwProto || g.proto === gapB.gwProto; }).map(function (g) {
      return h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12px">
        <strong style="min-width:210px">${g.name}</strong><span class="badge" data-variant="secondary">${g.proto}</span>
        <span>${g.site}</span><span>Polling ${g.poll}</span><span>${g.samples}</span><span class="badge badge-up">Read-only</span></div>`;
    }) : '';
    return ui.sectionCard({ title: 'Edge Protocol Gateway (FR-B12 · simulasi read-only)', sub: 'OPC-UA, MQTT, Modbus TCP, BACnet/IP — hanya dibaca di browser ini. Tidak ada operasi tulis yang terekspos (ADR-31).', style: 'margin-bottom:16px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        ${fld('Protokol', h`<select class="select" data-gapb-gw-proto aria-label="Protokol gateway">${protoOpts}</select>`)}
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-gw-poll>${icon('RefreshCw', 12)} Polling read-only (simulasi)</button>
        <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-gapb-gw-write>Tulis ke PLC (simulasi uji)</button>
      </div>
      <div role="status" aria-live="polite" data-gapb-gw-out style="margin-top:10px;font-size:12px;line-height:1.6;color:var(--text-200)">${gapB.gwMsg}</div>
      ${gapB.gwWriteMsg ? h`<div role="alert" data-gapb-gw-write-out style="margin-top:8px;font-size:12px;color:var(--down)">${gapB.gwWriteMsg}</div>` : ''}
      ${rows ? h`<div style="display:grid;gap:6px;margin-top:10px" data-gapb-gw-rows>${rows}</div>` : ''}` });
  }
  function adapterPanel() {
    var sysOpts = ['', 'HRIS', 'Access Control', 'Leasing', 'OPEX'].map(function (v) { return h`<option value="${v}"${gapB.adSys === v ? ' selected' : ''}>${v || 'Pilih sistem…'}</option>`; });
    return ui.sectionCard({ title: 'Adapter REST/Webhook generik (FR-B14 · simulasi)', sub: 'HRIS, Access Control, Leasing, OPEX — mapping, retry, dan dedup mengikuti FR-B05/B07/B08. Payload contoh hanya diproses di browser ini.', style: 'margin-bottom:16px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        ${fld('Sistem sumber', h`<select class="select" data-gapb-ad-sys aria-label="Sistem sumber adapter">${sysOpts}</select>`)}
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-ad-run>${icon('Webhook', 12)} Jalankan adapter (simulasi)</button>
      </div>
      <div role="status" aria-live="polite" data-gapb-ad-out style="margin-top:10px;font-size:12px;line-height:1.6;color:var(--text-200)">${gapB.adMsg}</div>` });
  }
  function runGwPoll() {
    if (!gapB.gwProto) { gapB.gwOk = false; gapB.gwMsg = 'Belum tersimpan: pilih protokol gateway lebih dulu, lalu klik Polling read-only.'; render(); return; }
    var list = OT_GW.filter(function (g) { return g.proto === gapB.gwProto; });
    var n = list.reduce(function (a, g) { return a + parseInt(g.samples.replace(/[^0-9]/g, '') || '0', 10); }, 0);
    gapB.gwOk = true;
    gapB.gwMsg = 'Polling read-only selesai (simulasi): ' + list.length + ' perangkat ' + gapB.gwProto + ' terbaca, ' + n.toLocaleString('id-ID') + ' sampel contoh. Tidak ada perintah yang dikirim ke perangkat.';
    gapB.gwWriteMsg = '';
    render(); etOkB('gap-b12-gw-poll');
  }
  function runGwWrite() {
    gapB.gwWriteMsg = 'Ditolak (simulasi): gateway read-only — permintaan tulis ke ' + (gapB.gwProto || 'perangkat') + ' ditolak dengan kode 403. Tidak ada endpoint tulis yang terekspos dan tidak ada perubahan pada perangkat.';
    render(); etOkB('gap-b12-write-rejected');
  }
  function runAdapter() {
    if (!gapB.adSys) { gapB.adMsg = 'Belum tersimpan: pilih sistem sumber lebih dulu, lalu klik Jalankan adapter.'; gapB.adDone = false; render(); return; }
    var unit = gapB.adSys === 'HRIS' ? 'agregat roster & biaya per unit' : gapB.adSys === 'Access Control' ? 'event turnstile per zona' : gapB.adSys === 'Leasing' ? 'status unit & kontrak per situs' : 'tagihan OPEX per situs';
    // Payload contoh lokal: hitung terpetakan, retry, dan dedup dari array ini (bukan literal tetap).
    var payloads = [
      { key: 'evt-001', retry: false }, { key: 'evt-002', retry: true },
      { key: 'evt-003', retry: false }, { key: 'evt-002', retry: false },
      { key: 'evt-004', retry: true }, { key: 'evt-005', retry: false },
      { key: 'evt-004', retry: false }
    ];
    var seen = {}, mapped = 0, retries = 0, dedupRemoved = 0;
    payloads.forEach(function (p) {
      if (seen[p.key]) { dedupRemoved += 1; return; }
      seen[p.key] = true; mapped += 1;
      if (p.retry) retries += 1;
    });
    gapB.adMsg = 'Adapter ' + gapB.adSys + ' selesai (simulasi): ' + payloads.length + ' payload contoh → ' + mapped + ' terpetakan ke ' + unit + '; ' + retries + ' event perlu percobaan ulang (backoff) dan ' + dedupRemoved + ' event duplikat dibuang oleh dedup (kunci ID event + timestamp). Tidak ada data yang ditulis ke sistem sumber.';
    gapB.adDone = true;
    render(); etOkB('gap-b14-adapter');
  }

  function render() {
    if (disposed) return;
    var st = studio.get();
    var sources = st.sources || [];
    var rows = sources.map(function (s) {
      var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === s.connector; })[0] || null;
      var Icon = ICON[s.connector] || 'Database';
      return h`<tr>
        <td><div style="display:flex;gap:8px;align-items:center">${icon(Icon, 15)}<div><div style="font-weight:600">${s.name}</div><div style="font-size:11px;color:var(--text-300)">${s.detail}</div></div></div></td>
        <td>${c ? c.name : ''}</td><td>${(s.tables || []).length}</td>
        <td><div>${s.mode}</div><div style="font-size:11px;color:var(--text-300)">${s.schedule}</div></td>
        <td style="font-family:var(--font-mono);font-size:12px">${s.lastSync}</td>
        <td>${s.status === 'ok' ? SH.pill('Sehat', 'ok') : SH.pill('Data > 14 hari', 'warn')}</td>
        <td>${s.owner}</td>
        <td style="white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-detail="${s.id}">${icon('Eye', 12)} Tabel</button>${s.connector !== 'esthink' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-sync="${s.id}">${icon('RefreshCw', 12)} Sinkron</button>` : ''}</td>
      </tr>`;
    });
    var catalog = (B.BI_CONNECTORS || []).map(function (c) {
      var Icon = ICON[c.key] || 'Database';
      return h`<div class="card px-[12px] py-[12px]" style="opacity:${c.status === 'soon' ? .6 : 1}">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${icon(Icon, 16)}<b style="font-size:12.5px">${c.name}</b></div>
        <div style="font-size:11px;color:var(--text-300);min-height:44px">${c.desc}</div>
        <div style="margin-top:8px">${c.builtin ? SH.pill('Terhubung', 'ok') : c.status === 'soon' ? SH.pill('Menyusul', 'neutral') : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-connect="${c.key}">Hubungkan</button>`}</div>
      </div>`;
    });
    el.innerHTML = String(ui.esthinkPage({
      title: 'Sumber Data & Connector', domain: 'Analytics Studio · Langkah 1',
      subtitle: 'Semua sumber data ESTHINK di satu tempat: database, berkas, dan modul ESOPT untuk Analytics Studio. Koneksi selalu read-only.',
      body: h`<div>${SH.stepBar(1)}
        ${ui.sectionCard({ title: 'Sumber untuk Analytics Studio', sub: sources.length + ' sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Koneksi selalu read-only.', pad: false, style: 'margin-bottom:16px',
          actions: h`<div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-model>Lanjut ke Model Data</button><button type="button" class="btn-sm" data-source-add>${icon('Plus', 13)} Tambah sumber analitik</button></div>`,
          body: h`<table class="table dtable"><thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode &amp; jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th><th></th></tr></thead><tbody>${rows}</tbody></table>` })}
        ${registrySection()}
        ${gatewayPanel()}
        ${adapterPanel()}
        ${ui.sectionCard({ title: 'Katalog konektor analitik', sub: 'Database umum lebih dulu; konektor lain menyusul', body: h`<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px">${catalog}</div>` })}
      </div>`
    }));
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-gapb-gw-proto') != null) { gapB.gwProto = t.value; gapB.gwOk = false; if (t.value) gapB.gwMsg = ''; render(); return; }
    if (t.getAttribute('data-gapb-ad-sys') != null) { gapB.adSys = t.value; gapB.adDone = false; if (t.value) gapB.adMsg = ''; render(); return; }
    if (t.getAttribute('data-reg-q') != null) { regF.q = t.value; render(); if (String(t.value).trim().toLowerCase() === 'simrs' && el.querySelector('[data-conn-detail="simrs"]')) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-filter' })); var inp = el.querySelector('[data-reg-q]'); if (inp) { inp.focus(); try { inp.setSelectionRange(t.value.length, t.value.length); } catch (e2) {} } }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-reg-type') != null) { regF.type = t.value; render(); }
    else if (t.getAttribute('data-reg-status') != null) { regF.status = t.value; render(); }
    else if (t.getAttribute('data-reg-owner') != null) { regF.owner = t.value; render(); }
  }
  function onClick(e) {
    var t = e.target;
    if (t.closest && t.closest('[data-gapb-gw-poll]')) { runGwPoll(); return; }
    if (t.closest && t.closest('[data-gapb-gw-write]')) { runGwWrite(); return; }
    if (t.closest && t.closest('[data-gapb-ad-run]')) { runAdapter(); return; }
    var rst = t.closest && t.closest('[data-reg-reset]');
    if (rst) { regF = { q: '', type: 'all', status: 'all', owner: 'all' }; render(); return; }
    var cd = t.closest && t.closest('[data-conn-detail]');
    if (cd) { openConnDetail(cd.getAttribute('data-conn-detail')); if (cd.getAttribute('data-conn-detail') === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-detail' })); return; }
    var crt = t.closest && t.closest('[data-conn-retry]');
    if (crt) {
      var cc = CONNECTORS.filter(function (x) { return x.key === crt.getAttribute('data-conn-retry'); })[0];
      if (cc) { ui.toast('success', 'Simulasi retry ' + cc.name + ': ' + cc.retries + ' percobaan ulang dengan backoff otomatis; duplikat tetap dibuang (dedup)'); if (cc.key === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-row-retry' })); }
      return;
    }
    var add = t.closest && t.closest('[data-source-add]');
    if (add) { openWizard(null, 1); return; }
    var conn = t.closest && t.closest('[data-source-connect]');
    if (conn) { openWizard(conn.getAttribute('data-source-connect'), 2); return; }
    var det = t.closest && t.closest('[data-source-detail]');
    if (det) {
      var src = (studio.get().sources || []).filter(function (s) { return s.id === det.getAttribute('data-source-detail'); })[0];
      if (src) openDetail(src);
      return;
    }
    var syn = t.closest && t.closest('[data-source-sync]');
    if (syn) {
      var sid = syn.getAttribute('data-source-sync');
      studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { lastSync: '25 Nov 2026 14:35', status: 'ok' }) : x; }) }); });
      ui.toast('success', 'Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard');
      return;
    }
    if (t.closest && t.closest('[data-source-model]')) { if (ctx.navigate) ctx.navigate('esthink-bi-model'); else App.navigate('esthink-bi-model'); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();

  return function () {
    disposed = true;
    timers.forEach(function (tm) { clearTimeout(tm); });
    studio.dispose();
    if (wizHandle) { try { wizHandle.close(); } catch (e) {} wizHandle = null; }
    if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
    if (connDetailHandle) { try { connDetailHandle.close(); } catch (e) {} connDetailHandle = null; }
    regF = { q: '', type: 'all', status: 'all', owner: 'all' };
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
  };
}
App.page('esthink-sources', esthinkSourcesPage);
App.page('esthink-connectors', esthinkSourcesPage);
