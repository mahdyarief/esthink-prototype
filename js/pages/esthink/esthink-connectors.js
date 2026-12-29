// esthink-connectors.js — "Registry Konektor": konektor perangkat dan sistem, gateway
// protokol, dan adapter generik. Semua contoh read-only. Dibuka dari tab
// Perangkat & Collector di Data & Administration.
App.page('esthink-connectors', async function (el) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  if (!SH.guardPage(el, 'source.edit', B)) return function () {};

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

  var disposed = false;
  var connDetailHandle = null;
  // filter registry konektor contoh (state lokal, reset saat unmount)
  var regF = { q: '', type: 'all', status: 'all', owner: 'all' };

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
      var pTone = p == null ? 'var(--text-300)' : p >= 99.5 ? 'var(--chart-2)' : 'var(--chart-3)';
      return h`<tr>
        <td><div style="font-weight:600">${c.name}</div><div style="font-size:11px;color:var(--text-300)">${c.vendor}</div></td>
        <td>${c.type}</td><td style="font-family:var(--font-mono);font-size:12px">${c.protocol}</td>
        <td><span class="badge" data-variant="secondary">${c.mode}</span></td>
        <td>${c.owner}</td>
        <td>${c.status === 'ok' ? SH.pill('Sehat', 'ok') : SH.pill('Perlu perhatian', 'warn')}</td>
        <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap">${c.lastSync}</td>
        <td><div style="font-size:12px">${c.site}<div style="font-size:11px;color:var(--text-300)">${c.zone} · ${c.sp}</div></div></td>
        <td style="text-align:right;font-family:var(--font-mono);font-size:12px;color:${pTone};white-space:nowrap" aria-label="Rekonsiliasi SIMRS ${pTxt}">${pTxt}</td>
        <td style="${SH.STICKY_TD};white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-detail="${c.key}">${App.icon('Eye', 12)} Detail</button><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-retry="${c.key}">${App.icon('RefreshCw', 12)} Simulasi retry</button></td>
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
      <div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Konektor</th><th>Tipe</th><th>Protokol</th><th>Mode</th><th>Pemilik</th><th>Status</th><th>Sinkron terakhir</th><th>Mapping Site / Zona / Service Point</th><th style="text-align:right">Rekonsiliasi vs SIMRS</th>${SH.ACTION_TH}</tr></thead><tbody>${bodyRows}</tbody></table></div>
      <div style="padding:10px 16px;font-size:11px;color:var(--text-300)">Menampilkan ${rows.length} konektor · retry dan dedup mengikuti kebijakan backoff dan dedup (simulasi di tombol Detail).</div>` });
  }
  function connDetailBody(c) {
    var p = pctRecon(c);
    var bar = SH.labelValue;
    return h`<div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"><span class="badge" data-variant="secondary">${c.mode}</span>${c.status === 'ok' ? SH.pill('Sehat', 'ok') : SH.pill('Perlu perhatian', 'warn')}<span class="badge" data-variant="outline">${c.type}</span></div>
      <div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
        ${bar('Vendor', c.vendor)}${bar('Protokol', h`<span style="font-family:var(--font-mono);font-size:12px">${c.protocol}</span>`)}
        ${bar('Pemilik', c.owner)}${bar('Sinkron terakhir', h`<span style="font-family:var(--font-mono);font-size:12px">${c.lastSync}</span>`)}
        ${bar('Mapping Site', c.site)}${bar('Zona / Service Point', c.zone + ' · ' + c.sp)}
      </div>
      <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`${c.note}` })}</div>
      <h3 style="font-size:13px;font-weight:600;margin:0 0 8px">Rekonsiliasi vs SIMRS (per hari)</h3>
      <div class="et-stack" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px">
        ${bar('Jumlah tercatat (sumber)', c.visits == null ? 'N/A' : c.visits.toLocaleString('id-ID'))}
        ${bar('Jumlah di SIMRS', c.simrsVisits == null ? 'N/A' : c.simrsVisits.toLocaleString('id-ID'))}
        ${bar('Tingkat rekonsiliasi', p == null ? 'N/A' : h`<span style="color:${p >= 99.5 ? 'var(--chart-2)' : 'var(--chart-3)'}">${String(p.toFixed(1)).replace('.', ',') + '%'}${p >= 99.5 ? ' (≥ 99,5%)' : ' (di bawah target 99,5%)'}</span>`)}
      </div>
      <h3 style="font-size:13px;font-weight:600;margin:0 0 8px">Retry &amp; deduplikasi (simulasi)</h3>
      <div class="et-stack" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px" data-conn-sim>
        ${bar('Percobaan ulang (retry)', c.retries + ' kali (backoff otomatis)')}
        ${bar('Duplikat dibuang (dedup)', c.dedup.toLocaleString('id-ID') + ' event')}
        ${bar('Kunci dedup', 'ID event sumber + timestamp')}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-conn-sim-retry="${c.key}">${App.icon('RefreshCw', 12)} Jalankan simulasi retry</button>
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-conn-sim-dedup="${c.key}">${App.icon('Layers', 12)} Jalankan simulasi dedup</button>
        <span class="badge" data-variant="secondary" aria-label="Read-only: tidak ada operasi tulis">${App.icon('Lock', 12)} Read-only</span>
      </div>
      <div data-conn-sim-out aria-live="polite" style="margin-top:12px;font-size:12px;color:var(--text-200);line-height:1.6"></div>
      <div style="margin-top:12px;font-size:11px;color:var(--text-300);line-height:1.6">Simulasi ini hanya mengubah tampilan lokal. Tidak ada data yang ditulis ke SIMRS, LIS, PACS, ERP, atau perangkat mana pun.</div>
    </div>`;
  }
  function openConnDetail(key, trigger) {
    var c = CONNECTORS.filter(function (x) { return x.key === key; })[0];
    if (!c) return;
    connDetailHandle = ui.drawer.open({ title: c.name, sub: c.vendor + ' · ' + c.protocol + ' · ' + c.mode, width: 640, body: connDetailBody(c), onClose: function () {
      connDetailHandle = null;
      SH.restoreFocus(el, trigger, '[data-conn-detail="' + key + '"]');
    } });
    if (connDetailHandle && connDetailHandle.el) {
      connDetailHandle.el.addEventListener('click', function (e) {
        var out = connDetailHandle && connDetailHandle.el.querySelector('[data-conn-sim-out]');
        var rb = e.target.closest && e.target.closest('[data-conn-sim-retry]');
        var db = e.target.closest && e.target.closest('[data-conn-sim-dedup]');
        if (!out) return;
        if (rb) { out.innerHTML = 'Simulasi retry: event gagal dikirim ulang dengan backoff otomatis (contoh: 1 dtk → 2 dtk → 4 dtk). Hasil simulasi: terkirim, tanpa menulis ke sumber. Duplikat setelah retry tetap dibuang oleh dedup.'; if (c.key === 'simrs') App.success('xplat-conn-sim-retry'); return; }
        if (db) { out.innerHTML = 'Simulasi dedup: ' + c.dedup.toLocaleString('id-ID') + ' event duplikat (kunci ID event + timestamp yang sama) diperiksa dan dibuang dalam simulasi ini. Jumlah kunjungan/resep yang direkonsiliasi tidak berubah.'; if (c.key === 'simrs') App.success('xplat-conn-sim-dedup'); return; }
      });
    }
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
  function gatewayPanel() {
    var protoOpts = [''].concat(OT_GW.map(function (g) { return g.proto; })).filter(function (v, i, a) { return a.indexOf(v) === i; })
      .map(function (v) { return h`<option value="${v}"${gapB.gwProto === v ? ' selected' : ''}>${v || 'Pilih protokol…'}</option>`; });
    var rows = gapB.gwOk ? OT_GW.filter(function (g) { return !gapB.gwProto || g.proto === gapB.gwProto; }).map(function (g) {
      return h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:12px">
        <strong style="min-width:210px">${g.name}</strong><span class="badge" data-variant="secondary">${g.proto}</span>
        <span>${g.site}</span><span>Polling ${g.poll}</span><span>${g.samples}</span><span class="badge badge-up">Read-only</span></div>`;
    }) : '';
    return ui.sectionCard({ title: 'Edge Protocol Gateway (simulasi read-only)', sub: 'OPC-UA, MQTT, Modbus TCP, BACnet/IP — hanya dibaca di browser ini. Tidak ada operasi tulis yang terekspos.', style: 'margin-bottom:16px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        ${fld('Protokol', h`<select class="select" data-gapb-gw-proto aria-label="Protokol gateway">${protoOpts}</select>`)}
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-gw-poll>${App.icon('RefreshCw', 12)} Polling read-only (simulasi)</button>
        <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-gapb-gw-write>Tulis ke PLC (simulasi uji)</button>
      </div>
      <div role="status" aria-live="polite" data-gapb-gw-out style="margin-top:10px;font-size:12px;line-height:1.6;color:var(--text-200)">${gapB.gwMsg}</div>
      ${gapB.gwWriteMsg ? h`<div role="alert" data-gapb-gw-write-out style="margin-top:8px;font-size:12px;color:var(--down)">${gapB.gwWriteMsg}</div>` : ''}
      ${rows ? h`<div style="display:grid;gap:6px;margin-top:10px" data-gapb-gw-rows>${rows}</div>` : ''}` });
  }
  function adapterPanel() {
    var sysOpts = ['', 'HRIS', 'Access Control', 'Leasing', 'OPEX'].map(function (v) { return h`<option value="${v}"${gapB.adSys === v ? ' selected' : ''}>${v || 'Pilih sistem…'}</option>`; });
    return ui.sectionCard({ title: 'Adapter REST/Webhook generik (simulasi)', sub: 'HRIS, Access Control, Leasing, OPEX — mapping, retry, dan dedup sesuai kebijakan backoff dan dedup. Payload contoh hanya diproses di browser ini.', style: 'margin-bottom:16px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        ${fld('Sistem sumber', h`<select class="select" data-gapb-ad-sys aria-label="Sistem sumber adapter">${sysOpts}</select>`)}
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-ad-run>${App.icon('Webhook', 12)} Jalankan adapter (simulasi)</button>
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
    render(); App.success('gap-b12-gw-poll');
  }
  function runGwWrite() {
    gapB.gwWriteMsg = 'Ditolak (simulasi): gateway read-only — permintaan tulis ke ' + (gapB.gwProto || 'perangkat') + ' ditolak dengan kode 403. Tidak ada endpoint tulis yang terekspos dan tidak ada perubahan pada perangkat.';
    render(); App.success('gap-b12-write-rejected');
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
    render(); App.success('gap-b14-adapter');
  }

  function render() {
    if (disposed) return;
    if (!SH.guardPage(el, 'source.edit', B)) return;
    el.innerHTML = String(SH.touchScope(ui.esthinkPage({
      title: 'Registry Konektor', domain: 'Data & Administration',
      subtitle: 'Registry konektor perangkat dan sistem contoh (read-only): SIMRS, LIS, PACS, ERP, CCTV, IoT, gateway, dan adapter.',
      body: h`${registrySection()}${gatewayPanel()}${adapterPanel()}`
    })));
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-gapb-gw-proto') != null) { gapB.gwProto = t.value; gapB.gwOk = false; if (t.value) gapB.gwMsg = ''; render(); return; }
    if (t.getAttribute('data-gapb-ad-sys') != null) { gapB.adSys = t.value; gapB.adDone = false; if (t.value) gapB.adMsg = ''; render(); return; }
    if (t.getAttribute('data-reg-q') != null) { regF.q = t.value; render(); if (String(t.value).trim().toLowerCase() === 'simrs' && el.querySelector('[data-conn-detail="simrs"]')) App.success('xplat-conn-filter'); var inp = el.querySelector('[data-reg-q]'); if (inp) { inp.focus(); try { inp.setSelectionRange(t.value.length, t.value.length); } catch (e2) {} } }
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
    if (cd) { openConnDetail(cd.getAttribute('data-conn-detail'), cd); if (cd.getAttribute('data-conn-detail') === 'simrs') App.success('xplat-conn-detail'); return; }
    var crt = t.closest && t.closest('[data-conn-retry]');
    if (crt) {
      var cc = CONNECTORS.filter(function (x) { return x.key === crt.getAttribute('data-conn-retry'); })[0];
      if (cc) { ui.toast('success', 'Simulasi retry ' + cc.name + ': ' + cc.retries + ' percobaan ulang dengan backoff otomatis; duplikat tetap dibuang (dedup)'); if (cc.key === 'simrs') App.success('xplat-conn-row-retry'); }
      return;
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();

  return function () {
    disposed = true;
    if (connDetailHandle) { try { connDetailHandle.close(); } catch (e) {} connDetailHandle = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
  };
});
