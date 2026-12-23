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
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  if (!SH.guardPage(el, 'source.edit', B)) return function () {};
  await App.load('js/pages/esthink/components/source-wizard.js');
  await App.load('js/pages/esthink/components/target-connections.js');
  var WIZ = window.__sourceWizard, TC = window.__targetConnections;
  var W = await App.lib('lib/biWarehouse.js'), P = await App.lib('lib/biPipeline.js');
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var ICON = { esthink: 'Boxes', esopt: 'Server', postgres: 'Database', mysql: 'Database', mssql: 'Database', file: 'FileSpreadsheet' };
  var STICKY_TD = 'position:sticky;right:0;background:var(--bg-surface);z-index:1';
  var STICKY_TH = 'right:0;z-index:2';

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
  function canAction(a) { try { return !!(B && typeof B.can === 'function' && B.can(a)); } catch (e) { return false; } }
  function requireSourceEdit() {
    if (canAction('source.edit')) return true;
    if (ui.toast) ui.toast('error', 'Peran akun aktif tidak berhak menambah atau mengubah sumber data.');
    return false;
  }
  function initialSourceTab() {
    var raw = (ctx.params && (ctx.params._sub || ctx.params.sub)) || (ctx.query && (ctx.query._sub || ctx.query.sub)) || '';
    var sub = String(raw || '').trim().toLowerCase();
    if (sub === 'analitik' || sub === 'perangkat') return sub;
    var hash = String(location.hash || '');
    if (/^#\/esthink-sources(?:\?|$)/.test(hash) || ctx.navId === 'esthink-sources') return 'analitik';
    return 'perangkat';
  }
  var srcTab = initialSourceTab();
  function setSourceTab(id) {
    var next = id === 'analitik' ? 'analitik' : 'perangkat';
    if (srcTab === next) return;
    srcTab = next;
    try {
      var hsh = String(location.hash || '');
      var base = hsh.split('?')[0] || '#/esthink-connectors';
      var qs = hsh.indexOf('?') >= 0 ? hsh.slice(hsh.indexOf('?') + 1) : '';
      var sp = new URLSearchParams(qs);
      sp.delete('_tab');
      sp.set('_sub', next);
      history.replaceState(null, '', base + '?' + sp.toString());
    } catch (e) {}
    render();
  }
  function sourceTabsHtml(active) {
    var tab = function (id, label) {
      var on = active === id;
      return h`<button type="button" role="tab" id="source-tab-${id}" aria-selected="${on ? 'true' : 'false'}" aria-controls="source-panel-${id}" data-state="${on ? 'active' : 'inactive'}" data-source-tab="${id}" tabindex="${on ? 0 : -1}" style="flex:0 0 auto;padding:9px 15px;background:transparent;border:none;white-space:nowrap;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px">${label}</button>`;
    };
    return h`<div class="tabs" style="margin-bottom:14px;min-width:0;max-width:100%"><div role="tablist" data-variant="line" aria-orientation="horizontal" aria-label="Jenis sumber" style="display:flex;justify-content:flex-start;gap:2px;border-bottom:1px solid var(--border-dim);overflow-x:auto;width:100%;min-width:0;max-width:100%">${tab('perangkat', 'Perangkat')}${tab('analitik', 'Analitik')}</div></div>`;
  }

  var disposed = false;
  var studio = SH.createStudio(B, function () { render(); });
  var wizHandle = null, detailHandle = null, connDetailHandle = null;
  // filter registry konektor contoh (state lokal, reset saat unmount)
  var regF = { q: '', type: 'all', status: 'all', owner: 'all' };

  function simOf(s) { return WIZ ? WIZ.simOf(s) : ((s && s.sim) || 'ok'); }
  function simMeta(s) { return WIZ ? WIZ.simMeta(s) : { key: 'ok', label: 'Sehat', tone: 'ok' }; }
  function cacheLabel(sec) { return WIZ ? WIZ.cacheLabel(sec) : ((Number(sec) || 60) + ' detik'); }
  function syncFailMessage(s) {
    var meta = simMeta(s);
    if (meta.key === 'down') return 'Sinkron gagal · sumber tidak terjangkau.';
    if (meta.key === 'tunnel') return 'Sinkron gagal · tunnel SSH putus.';
    if (meta.key === 'timeout') return 'Sinkron gagal · query dihentikan setelah 30 detik.';
    if (meta.key === 'stale') return 'Sinkron gagal · data lama belum bisa disegarkan.';
    return 'Sinkron gagal · ' + meta.label + '.';
  }

  function tableFor(id) {
    if (B.resolveTable) {
      var rid = B.resolveTable(id);
      return rid && B.BI_TABLES ? B.BI_TABLES[rid] : null;
    }
    return B.BI_TABLES ? B.BI_TABLES[id] : null;
  }

  function tablePreview(id) {
    var t = tableFor(id);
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
        <td style="${STICKY_TD};white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-detail="${c.key}">${icon('Eye', 12)} Detail</button><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-conn-retry="${c.key}">${icon('RefreshCw', 12)} Simulasi retry</button></td>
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
      <div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Konektor</th><th>Tipe</th><th>Protokol</th><th>Mode</th><th>Pemilik</th><th>Status</th><th>Sinkron terakhir</th><th>Mapping Site / Zona / Service Point</th><th style="text-align:right">Rekonsiliasi vs SIMRS</th><th style="${STICKY_TH}"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Aksi</span></th></tr></thead><tbody>${bodyRows}</tbody></table></div>
      <div style="padding:10px 16px;font-size:11px;color:var(--text-300)">Menampilkan ${rows.length} konektor · retry dan dedup mengikuti kebijakan backoff dan dedup (simulasi di tombol Detail).</div>` });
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
        ${bar('Tingkat rekonsiliasi', p == null ? 'N/A' : h`<span style="color:${p >= 99.5 ? 'var(--chart-2)' : 'var(--chart-3)'}">${String(p.toFixed(1)).replace('.', ',') + '%'}${p >= 99.5 ? ' (≥ 99,5%)' : ' (di bawah target 99,5%)'}</span>`)}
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
  function restoreFocus(trigger, sel) {
    var target = trigger && trigger.isConnected ? trigger : (sel ? el.querySelector(sel) : null);
    if (target && typeof target.focus === 'function') { try { target.focus(); } catch (e) {} }
  }
  function openConnDetail(key, trigger) {
    var c = CONNECTORS.filter(function (x) { return x.key === key; })[0];
    if (!c) return;
    connDetailHandle = ui.drawer.open({ title: c.name, sub: c.vendor + ' · ' + c.protocol + ' · ' + c.mode, width: 640, body: connDetailBody(c), onClose: function () {
      connDetailHandle = null;
      restoreFocus(trigger, '[data-conn-detail="' + key + '"]');
    } });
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
  function connectionSummary(src) {
    var meta = simMeta(src);
    var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === src.connector; })[0] || null;
    var cell = function (label, value) {
      return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:12.5px;color:var(--text-100);line-height:1.45">${value}</div></div>`;
    };
    var sshTxt = src.ssh ? (src.ssh.host + ':' + src.ssh.port + ' · ' + src.ssh.user + ' · ' + (src.ssh.auth === 'password' ? 'Kata sandi' : 'Kunci privat')) : 'Tidak memakai SSH';
    var modeTxt = src.mode === 'Live' ? ('Live · cache ' + cacheLabel(src.cacheSec)) : (src.mode + (src.schedule ? ' · ' + src.schedule : ''));
    return h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px">
      ${cell('Konektor', c ? c.name : src.connector)}
      ${cell('Koneksi', src.detail)}
      ${cell('Mode & jadwal', modeTxt)}
      ${cell('SSH', sshTxt)}
      ${cell('Status', SH.pill(meta.label, meta.tone))}
    </div>`;
  }
  function detailBody(src) {
    var columns = TC.sourceColumns(P, studio.get(), src);
    var isBranch = columns.length > 0 && !(src.tables || []).some(function (t) { return tableFor(t); });
    var hasKnown = isBranch || (src.tables || []).some(function (t) { return tableFor(t); });
    var opts = WIZ && WIZ.SIM_OPTIONS ? WIZ.SIM_OPTIONS : [['ok', 'Sehat']];
    var curKey = simMeta(src).key;
    return h`<div>
      ${isBranch ? columns : (src.tables || []).map(function (t) { return tablePreview(t); })}
      ${hasKnown ? '' : h`<div style="font-size:12px;color:var(--text-300);margin-bottom:10px">Tabel baru akan tampil setelah sinkron pertama selesai.</div>`}
      ${connectionSummary(src)}
      ${ui.field({ label: 'Simulasikan kondisi', span: 1, hint: 'Menulis kondisi simulasi sumber ini di tabel.', control: h`<select class="select" data-source-sim>${opts.map(function (x) { return h`<option value="${x[0]}"${curKey === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
      <div style="font-size:11px;color:var(--text-300);line-height:1.5">Ringkasan koneksi tidak memuat kata sandi atau kunci rahasia.</div>
    </div>`;
  }
  function openDetail(src, trigger) {
    detailHandle = ui.drawer.open({ title: src.name, sub: src.detail, width: 640, body: detailBody(src), onClose: function () {
      detailHandle = null;
      restoreFocus(trigger, '[data-source-detail="' + src.id + '"]');
    } });
    detailHandle.el.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('[data-source-sim]') : null;
      if (!sel || !detailHandle) return;
      if (!requireSourceEdit()) return;
      var sid = src.id, val = sel.value;
      var saved = studio.update(function (s) {
        return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { sim: val }) : x; }) });
      }) !== false;
      if (!saved) return;
      var cur = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
      if (cur) detailHandle.setBody(detailBody(cur));
    });
  }

  function openWizard(connector, step, role) {
    if (!WIZ) return;
    if (!requireSourceEdit()) return;
    var saveOk = true;
    wizHandle = WIZ.open({
      connector: connector || null,
      step: step || 1,
      role: role,
      libs: { B: B, W: W },
      toast: function (kind, msg) { if (kind === 'success' && !saveOk) return; ui.toast(kind, msg); },
      onSave: function (src) {
        saveOk = false;
        if (!canAction('source.edit')) { if (ui.toast) ui.toast('error', 'Peran akun aktif tidak berhak menambah atau mengubah sumber data.'); return false; }
        saveOk = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).concat([src]) }); }) !== false;
        return saveOk;
      },
      onClose: function () { wizHandle = null; }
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
    return ui.sectionCard({ title: 'Edge Protocol Gateway (simulasi read-only)', sub: 'OPC-UA, MQTT, Modbus TCP, BACnet/IP — hanya dibaca di browser ini. Tidak ada operasi tulis yang terekspos.', style: 'margin-bottom:16px',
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
    return ui.sectionCard({ title: 'Adapter REST/Webhook generik (simulasi)', sub: 'HRIS, Access Control, Leasing, OPEX — mapping, retry, dan dedup sesuai kebijakan backoff dan dedup. Payload contoh hanya diproses di browser ini.', style: 'margin-bottom:16px',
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
    if (!SH.guardPage(el, 'source.edit', B)) return;
    var editOk = canAction('source.edit');
    var canQ = canAction('question.create');
    var active = srcTab === 'analitik' ? 'analitik' : 'perangkat';
    var st = studio.get();
    var sources = st.sources || [];
    var rows = sources.map(function (s) {
      var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === s.connector; })[0] || null;
      var Icon = ICON[s.connector] || 'Database';
      var meta = simMeta(s);
      return h`<tr>
        <td><div style="display:flex;gap:8px;align-items:center">${icon(Icon, 15)}<div><div style="font-weight:600;display:flex;gap:6px;align-items:center">${s.name}${s.ssh ? h`<span class="badge" data-variant="secondary" style="font-size:9.5px">SSH</span>` : ''}</div><div style="font-size:11px;color:var(--text-300)">${s.detail}</div></div></div></td>
        <td>${c ? c.name : ''}</td><td>${(s.tables || []).length}</td>
        <td><div>${s.mode}</div><div style="font-size:11px;color:var(--text-300)">${s.mode === 'Live' ? 'Cache ' + cacheLabel(s.cacheSec) : s.schedule}</div></td>
        <td style="font-family:var(--font-mono);font-size:12px">${s.lastSync}</td>
        <td data-source-status="${meta.key}">${SH.pill(meta.label, meta.tone)}</td>
        <td>${s.owner}</td>
        <td style="${STICKY_TD};white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-detail="${s.id}">${icon('Eye', 12)} Tabel</button>${editOk && s.connector !== 'esthink' && s.mode !== 'Live' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-sync="${s.id}">${icon('RefreshCw', 12)} Sinkron</button>` : ''}</td>
      </tr>`;
    });
    var catalog = (B.BI_CONNECTORS || []).map(function (c) {
      var Icon = ICON[c.key] || 'Database';
      return h`<div class="card px-[12px] py-[12px]" style="opacity:${c.status === 'soon' ? .6 : 1}">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${icon(Icon, 16)}<b style="font-size:12.5px">${c.name}</b></div>
        <div style="font-size:11px;color:var(--text-300);min-height:44px">${c.desc}</div>
        <div style="margin-top:8px">${c.builtin ? SH.pill('Terhubung', 'ok') : c.status === 'soon' ? SH.pill('Menyusul', 'neutral') : editOk ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-connect="${c.key}">Hubungkan</button>` : ''}</div>
      </div>`;
    });
    var analyticsBody = h`<div role="tabpanel" id="source-panel-analitik" data-source-panel="analitik">
      ${ui.sectionCard({ title: 'Sumber untuk Analytics Studio', sub: sources.length + ' sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Sumber hanya dibaca.', pad: false, style: 'margin-bottom:16px',
        actions: h`<div style="display:flex;gap:6px;flex-wrap:wrap">${canQ ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-model>Lanjut ke Question</button>` : ''}${editOk ? h`<button type="button" class="btn-sm" data-source-add>${icon('Plus', 13)} Tambah sumber analitik</button>` : ''}</div>`,
        body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode &amp; jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th><th style="${STICKY_TH}"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Aksi</span></th></tr></thead><tbody>${rows}</tbody></table></div>` })}
      ${TC.html(W, B)}
      ${ui.sectionCard({ title: 'Katalog konektor analitik', sub: 'Database umum lebih dulu; konektor lain menyusul', body: h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">${catalog}</div>` })}
    </div>`;
    var perangkatBody = h`<div role="tabpanel" id="source-panel-perangkat" data-source-panel="perangkat">
      ${registrySection()}
      ${gatewayPanel()}
      ${adapterPanel()}
    </div>`;
    el.innerHTML = String(h`<div data-esthink-page-scope><style>@media (max-width:600px){[data-esthink-page-scope] button{min-height:44px}[data-esthink-page-scope] button:has(>svg:only-child){min-width:44px}}</style>${ui.esthinkPage({
      title: 'Registry Konektor', domain: 'Analytics Studio · Langkah 1',
      subtitle: active === 'analitik'
        ? 'Sumber analitik untuk Analytics Studio: database, berkas, dan modul ESOPT. Sumber hanya dibaca; tujuan ditulis setelah disetujui admin.'
        : 'Registry konektor perangkat dan sistem contoh (read-only): SIMRS, LIS, PACS, ERP, CCTV, IoT, gateway, dan adapter.',
      body: h`<div>${SH.stepBar(1)}
        ${sourceTabsHtml(active)}
        ${active === 'analitik' ? analyticsBody : perangkatBody}
      </div>`
    })}</div>`);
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
    var subBtn = t.closest && t.closest('[data-source-tab]');
    if (subBtn) { setSourceTab(subBtn.getAttribute('data-source-tab')); return; }
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { var nav = ctx.navigate || App.navigate; var stTab = stepBtn.getAttribute('data-bi-step-tab'); nav(stepBtn.getAttribute('data-bi-step'), stTab ? { _tab: stTab } : undefined); return; }
    if (t.closest && t.closest('[data-gapb-gw-poll]')) { runGwPoll(); return; }
    if (t.closest && t.closest('[data-gapb-gw-write]')) { runGwWrite(); return; }
    if (t.closest && t.closest('[data-gapb-ad-run]')) { runAdapter(); return; }
    var rst = t.closest && t.closest('[data-reg-reset]');
    if (rst) { regF = { q: '', type: 'all', status: 'all', owner: 'all' }; render(); return; }
    var cd = t.closest && t.closest('[data-conn-detail]');
    if (cd) { openConnDetail(cd.getAttribute('data-conn-detail'), cd); if (cd.getAttribute('data-conn-detail') === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-detail' })); return; }
    var crt = t.closest && t.closest('[data-conn-retry]');
    if (crt) {
      var cc = CONNECTORS.filter(function (x) { return x.key === crt.getAttribute('data-conn-retry'); })[0];
      if (cc) { ui.toast('success', 'Simulasi retry ' + cc.name + ': ' + cc.retries + ' percobaan ulang dengan backoff otomatis; duplikat tetap dibuang (dedup)'); if (cc.key === 'simrs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-conn-row-retry' })); }
      return;
    }
    if (TC.onClick(e, { openWizard: function () { openWizard(null, 1, 'target'); }, navigate: ctx.navigate || App.navigate })) return;
    var add = t.closest && t.closest('[data-source-add]');
    if (add) { if (requireSourceEdit()) openWizard(null, 1); return; }
    var conn = t.closest && t.closest('[data-source-connect]');
    if (conn) { if (requireSourceEdit()) openWizard(conn.getAttribute('data-source-connect'), 2); return; }
    var det = t.closest && t.closest('[data-source-detail]');
    if (det) {
      var src = (studio.get().sources || []).filter(function (s) { return s.id === det.getAttribute('data-source-detail'); })[0];
      if (src) openDetail(src, det);
      return;
    }
    var syn = t.closest && t.closest('[data-source-sync]');
    if (syn) {
      if (!requireSourceEdit()) return;
      var sid = syn.getAttribute('data-source-sync');
      var curSrc = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
      if (curSrc && simOf(curSrc) !== 'ok') { ui.toast('error', syncFailMessage(curSrc)); return; }
      var savedSync = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { lastSync: '25 Nov 2026 14:35', status: 'ok' }) : x; }) }); }) !== false;
      if (savedSync) ui.toast('success', 'Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard');
      return;
    }
    if (t.closest && t.closest('[data-source-model]')) {
      if (!canAction('question.create')) { ui.toast('error', 'Peran akun aktif tidak berhak membuka Question.'); return; }
      if (ctx.navigate) ctx.navigate('esthink-bi-question'); else App.navigate('esthink-bi-question');
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();

  return function () {
    disposed = true;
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
