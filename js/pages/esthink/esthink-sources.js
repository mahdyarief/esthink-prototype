// esthink-sources.js — ESTHINK Analytics Studio "Sumber Data & Connector" (navId esthink-sources).
// Replaces HEAD bi/BiSources.jsx (AnalyticsSources + Wizard + TablePreview).
// Libs: lib/biStudio.js. Note: router SUB_TO_HUB maps esthink-sources -> esthink-admin
// tab "sources", where the same section also lives inside the admin hub; this file is
// the standalone route target at js/pages/esthink/esthink-sources.js.
App.page('esthink-sources', async function (el, ctx) {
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

  var disposed = false, timers = [];
  var studio = SH.createStudio(B, function () { render(); });
  var wiz = null, wizHandle = null, detailHandle = null;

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
        ${ui.sectionCard({ title: 'Katalog konektor analitik', sub: 'Database umum lebih dulu; konektor lain menyusul', body: h`<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px">${catalog}</div>` })}
      </div>`
    }));
  }

  function onClick(e) {
    var t = e.target;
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
  render();

  return function () {
    disposed = true;
    timers.forEach(function (tm) { clearTimeout(tm); });
    studio.dispose();
    if (wizHandle) { try { wizHandle.close(); } catch (e) {} wizHandle = null; }
    if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
    el.removeEventListener('click', onClick);
  };
});
