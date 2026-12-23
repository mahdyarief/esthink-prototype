// source-wizard.js — Analytics Studio data-source wizard shared by
// esthink-sources.js (connectors route) and esthink-admin.js (sources tab).
// Loaded with App.load; exposes window.__sourceWizard.open(opts).
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var DEFAULT_PORT = { postgres: '5432', mysql: '3306', mssql: '1433' };
  var ICON = { esthink: 'Boxes', esopt: 'Server', file: 'FileSpreadsheet' };
  var WSTEPS = ['Jenis sumber', 'Koneksi', 'Pilih tabel', 'Mode data'];
  var TARGET_WSTEPS = ['Koneksi', 'Pilih skema', 'Ringkasan'];
  var SCHEMAS = [['raw', 'Raw', 'Salinan data asli, tanpa kolom data pribadi'], ['ods', 'ODS', 'Data gabungan yang sudah dibersihkan'], ['mart', 'Mart', 'Tabel siap pakai untuk model dan dashboard']];
  var CANDIDATE_TABLES = {
    postgres: ['public.penjualan_harian', 'public.absensi_harian', 'public.master_produk', 'public.promo'],
    mysql: ['erp.sales_order', 'erp.inventory_snapshot', 'erp.master_toko'],
    mssql: ['dbo.FactSales', 'dbo.DimStore', 'dbo.DimDate'],
    file: ['Sheet1', 'Sheet2'],
    esopt: ['Building · energy_meter_daily', 'Building · iaq_zone_hourly', 'IT · device_availability_daily', 'Fleet · trip_daily']
  };
  var SIM_LABEL = { ok: 'Sehat', down: 'Koneksi gagal', tunnel: 'Tunnel SSH putus', timeout: 'Query timeout', stale: 'Data lama' };
  var SIM_OPTIONS = [['ok', 'Sehat'], ['down', 'Koneksi gagal'], ['tunnel', 'Tunnel SSH putus'], ['timeout', 'Query timeout'], ['stale', 'Data lama']];
  var SIM_TONE = { ok: 'ok', down: 'bad', tunnel: 'warn', timeout: 'warn', stale: 'warn' };
  var CACHE_OPTIONS = [[60, '60 detik'], [300, '5 menit'], [900, '15 menit']];
  var TEST_SIM = [['ok', 'Berhasil'], ['badpass', 'Kata sandi ditolak'], ['unreachable', 'Host tidak terjangkau'], ['tunnel', 'Tunnel SSH gagal'], ['timeout', 'Timeout']];
  var TEST_RESULT = {
    ok: ['ok', 'Terhubung · akses read-only terverifikasi'],
    badpass: ['fail', 'Kata sandi ditolak oleh server database.'],
    unreachable: ['fail', 'Host tidak terjangkau — tidak ada respons dari server database.'],
    tunnel: ['fail', 'Tunnel SSH gagal — periksa host bastion, pengguna, dan rahasia SSH.'],
    timeout: ['fail', 'Tes koneksi timeout setelah 30 detik.']
  };
  var CONN_KEYS = ['host', 'port', 'db', 'user', 'pass', 'file', 'sshHost', 'sshPort', 'sshUser', 'sshSecret'];

  function isTarget(wiz) { return isDbConnector(wiz.connector) && wiz.form.role === 'target'; }
  function stepNames(wiz) { return isTarget(wiz) ? TARGET_WSTEPS : WSTEPS; }
  // Tujuan selalu database, jadi wizard-nya mulai dari wiz.step 2 (Koneksi).
  function firstStep(wiz) { return isTarget(wiz) ? 2 : 1; }
  function stepNo(wiz) { return wiz.step - firstStep(wiz) + 1; }
  function stepText(wiz) { var names = stepNames(wiz); return 'Langkah ' + stepNo(wiz) + ' dari ' + names.length + ' · ' + names[stepNo(wiz) - 1]; }

  function simOf(source) { return (source && source.sim) || 'ok'; }
  function simMeta(source) {
    var k = simOf(source);
    if (!Object.prototype.hasOwnProperty.call(SIM_LABEL, k)) k = 'ok';
    if (k === 'ok' && source && source.status === 'warn') return { key: 'ok', label: 'Data > 14 hari', tone: 'warn' };
    return { key: k, label: SIM_LABEL[k], tone: SIM_TONE[k] };
  }
  function cacheLabel(sec) {
    var n = Number(sec) || 60;
    for (var i = 0; i < CACHE_OPTIONS.length; i++) if (CACHE_OPTIONS[i][0] === n) return CACHE_OPTIONS[i][1];
    return n >= 60 ? Math.round(n / 60) + ' menit' : n + ' detik';
  }
  function isDbConnector(key) { return !!key && key !== 'esopt' && key !== 'file'; }

  function isDbType(key) { return Object.prototype.hasOwnProperty.call(DEFAULT_PORT, key); }
  function dbTypes(B) { return (B && B.BI_CONNECTORS || []).filter(function (x) { return isDbType(x.key); }); }
  // Hanya pengelompokan tampilan: sumber tetap disimpan dengan id jenisnya (postgres, mysql, mssql).
  function catalogEntries(B) {
    var types = dbTypes(B), names = types.map(function (x) { return x.name; }).join(', ');
    return (B && B.BI_CONNECTORS || []).filter(function (x) { return !isDbType(x.key) || x === types[0]; }).map(function (x) {
      return x === types[0] ? { key: 'database', group: names, name: 'Database', desc: names + '. ' + x.desc, status: x.status } : x;
    });
  }

  /** Katalog konektor di Sumber Data, dipakai esthink-sources.js dan esthink-admin.js. */
  function catalogHtml(B, editOk) {
    var pill = window.__biStudio.pill;
    return ui.sectionCard({ title: 'Katalog konektor analitik', sub: 'Database umum lebih dulu; konektor lain menyusul', body: h`<div data-connector-catalog style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">${catalogEntries(B).map(function (c) {
      return h`<div class="card px-[12px] py-[12px]" data-connector-card="${c.key}" style="opacity:${c.status === 'soon' ? .6 : 1}">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${App.icon(ICON[c.key] || 'Database', 16, { style: 'color:var(--cyan)' })}<b style="font-size:12.5px">${c.name}</b></div>
        <div style="font-size:11px;color:var(--text-300);min-height:44px">${c.desc}</div>
        <div style="margin-top:8px">${c.builtin ? pill('Terhubung', 'ok') : c.status === 'soon' ? pill('Menyusul', 'neutral') : editOk ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-admin-action="analytics-connect" data-connector="${c.key}" aria-label="Hubungkan ${c.name}">Hubungkan</button>` : ''}</div>
      </div>`;
    })}</div>` });
  }

  function hostKind(host) {
    var v = String(host == null ? '' : host).trim().toLowerCase();
    if (!v) return 'empty';
    if (v.charAt(0) === '[' && v.charAt(v.length - 1) === ']') v = v.slice(1, -1);
    if (v === 'localhost' || v === '::1' || v === '0.0.0.0' || /^127\./.test(v) || /^169\.254\./.test(v)) return 'always';
    if (/^10\./.test(v) || /^192\.168\./.test(v)) return 'private';
    var m = /^172\.(\d+)\./.exec(v);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return 'private';
    return 'public';
  }

  function validateConnection(f, target) {
    var host = String(f.host || '').trim();
    if (!host) return 'Host wajib diisi.';
    var hk = hostKind(host);
    if (hk === 'always') return 'Host ' + host + ' tidak diizinkan: alamat loopback/link-local tidak boleh dipakai sebagai ' + (target ? 'tujuan' : 'sumber') + '.';
    if (hk === 'private' && !f.ssh) return 'Host ' + host + ' berada di rentang alamat privat. Aktifkan SSH tunnel untuk mengaksesnya.';
    if (f.ssh) {
      var bh = String(f.sshHost || '').trim();
      if (!bh) return 'Host bastion wajib diisi saat SSH tunnel aktif.';
      var bk = hostKind(bh);
      if (bk === 'always') return 'Host bastion ' + bh + ' tidak diizinkan: alamat loopback/link-local dilarang.';
      if (bk === 'private') return 'Host bastion ' + bh + ' memakai rentang alamat privat, yang ditolak untuk bastion.';
      if (!String(f.sshUser || '').trim()) return 'Pengguna SSH wajib diisi.';
      if (!String(f.sshPort == null ? '' : f.sshPort).trim()) return 'Port SSH wajib diisi.';
      if (!String(f.sshSecret || '').trim()) return (f.sshAuth === 'password' ? 'Kata sandi SSH' : 'Kunci privat') + ' wajib diisi.';
    }
    if (!String(f.db || '').trim()) return 'Nama database wajib diisi.';
    if (!String(f.user || '').trim()) return 'Pengguna database wajib diisi.';
    if (!String(f.pass || '')) return 'Kata sandi database wajib diisi.';
    return '';
  }

  // Pilihan tabel jenis lain tetap diingat, tetapi hanya tabel milik jenis ini yang dipakai.
  function chosenTables(wiz) {
    var known = CANDIDATE_TABLES[wiz.connector] || [];
    return wiz.form.tables.filter(function (t) { return known.indexOf(t) >= 0; });
  }

  function wizardCanNext(wiz) {
    if (!wiz) return false;
    if (wiz.step === 1) return !!wiz.connector;
    var isEsopt = wiz.connector === 'esopt', isFile = wiz.connector === 'file';
    if (wiz.step === 2) {
      if (!String(wiz.form.name || '').trim()) return false;
      if (isEsopt) return true;
      if (isFile) return !!String(wiz.form.file || '').trim();
      return wiz.test === 'ok';
    }
    if (wiz.step === 3) return (isTarget(wiz) ? wiz.form.schemas : chosenTables(wiz)).length > 0;
    return true;
  }

  function wizardFooter(wiz) {
    var nextLabel = wiz.step === 4 ? isTarget(wiz) ? 'Ajukan ke admin' : (wiz.form.mode === 'Terjadwal' ? 'Hubungkan & sinkron' : 'Hubungkan') : 'Lanjut';
    return h`${wiz.step > firstStep(wiz) ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-act="wiz-back">Kembali</button>` : ''}<button type="button" class="btn-sm" data-source-act="wiz-next"${wizardCanNext(wiz) ? '' : ' disabled'}>${nextLabel}</button>`;
  }

  function stepsBar(step, names) {
    return h`<style>@media (max-width:600px){[data-source-field]:not([type=checkbox]),[data-source-act]{min-height:44px}}</style><div style="display:flex;gap:6px;margin-bottom:14px">${names.map(function (s, i) { return h`<div style="flex:1;height:4px;border-radius:2px;background:${i < step ? 'var(--cyan)' : 'var(--bg-overlay)'}" title="${s}"></div>`; })}</div>`;
  }

  function testResultHtml(wiz) {
    if (wiz.test === 'run') return h`<div role="status" data-wiz-test-out style="font-size:12px;color:var(--text-200);display:flex;align-items:center;gap:6px">${icon('Loader2', 12)} Menguji koneksi…</div>`;
    if (wiz.test === 'ok') return h`<div role="status" data-wiz-test-out style="font-size:12px;color:var(--up);display:flex;align-items:center;gap:6px">${icon('CheckCircle2', 12)} ${wiz.testMsg || 'Terhubung'}</div>`;
    if (wiz.test === 'fail') return h`<div role="alert" data-wiz-test-out style="font-size:12px;color:var(--down);display:flex;align-items:flex-start;gap:6px;line-height:1.45">${icon('AlertTriangle', 12)} <span>${wiz.testMsg || 'Gagal terhubung.'}</span></div>`;
    return h`<div role="status" aria-live="polite" data-wiz-test-out></div>`;
  }

  function wizardBody(wiz, B) {
    var f = wiz.form;
    var c = (B && B.BI_CONNECTORS || []).filter(function (x) { return x.key === wiz.connector; })[0] || null;
    var isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt', isDb = isDbConnector(wiz.connector);
    var bar = stepsBar(stepNo(wiz), stepNames(wiz)), target = isTarget(wiz);

    if (wiz.step === 1) {
      var cards = catalogEntries(B).filter(function (x) { return !x.builtin; }).map(function (x) {
        var soon = x.status === 'soon', on = x.key === (isDbType(wiz.connector) ? 'database' : wiz.connector);
        return h`<button type="button" data-source-act="wiz-connector" data-connector="${x.key}" aria-pressed="${on ? 'true' : 'false'}"${soon ? ' disabled' : ''} class="card px-[10px] py-[10px]" style="text-align:left;cursor:${soon ? 'not-allowed' : 'pointer'};opacity:${soon ? .5 : 1};outline:${on ? '2px solid var(--cyan)' : 'none'}"><b style="font-size:12.5px">${x.name}</b><div style="font-size:11px;color:var(--text-300)">${soon ? 'Menyusul' : x.group}</div></button>`;
      });
      return h`${bar}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">${cards}</div>`;
    }

    if (wiz.step === 2) {
      var sshBits = '';
      if (isDb) {
        sshBits = h`
          ${ui.field({ label: 'Hubungkan lewat SSH tunnel', span: 1, control: h`<div style="display:flex;align-items:center;gap:8px;min-height:36px"><input type="checkbox" data-source-field="wiz-ssh"${f.ssh ? ' checked' : ''} style="width:16px;height:16px;flex:none"><span style="font-size:12px;color:var(--text-200)">Pakai bastion / SSH tunnel</span></div>` })}
          ${f.ssh ? h`
            ${ui.field({ label: 'Host bastion', required: true, span: 1, control: h`<input data-source-field="wiz-sshHost" value="${f.sshHost || ''}" placeholder="bastion.perusahaan.co.id" class="input" autocomplete="off">` })}
            ${ui.field({ label: 'Port SSH', required: true, span: 1, control: h`<input data-source-field="wiz-sshPort" value="${f.sshPort || '22'}" placeholder="22" class="input" inputmode="numeric">` })}
            ${ui.field({ label: 'Pengguna SSH', required: true, span: 1, control: h`<input data-source-field="wiz-sshUser" value="${f.sshUser || ''}" placeholder="svc_tunnel" class="input" autocomplete="off">` })}
            ${ui.field({ label: 'Metode SSH', span: 1, control: h`<select data-source-field="wiz-sshAuth" class="select"><option value="key"${f.sshAuth === 'key' ? ' selected' : ''}>Kunci privat</option><option value="password"${f.sshAuth === 'password' ? ' selected' : ''}>Kata sandi</option></select>` })}
            ${ui.field({ label: f.sshAuth === 'password' ? 'Kata sandi SSH' : 'Kunci privat', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak masuk objek ' + (target ? 'tujuan' : 'sumber') + '.', control: h`<input type="password" data-source-field="wiz-sshSecret" value="${f.sshSecret || ''}" placeholder="••••••••" class="input" autocomplete="off">` })}
          ` : ''}`;
      }
      var testBits = isDb ? h`
        <div style="grid-column:1/-1;display:flex;flex-direction:column;gap:8px">
          ${ui.field({ label: 'Simulasikan hasil tes', span: 1, control: h`<select data-source-field="wiz-sim" class="select">${(target ? TEST_SIM.concat([['nowrite', 'Tidak punya izin tulis']]) : TEST_SIM).map(function (x) { return h`<option value="${x[0]}"${f.sim === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-test"${wiz.test === 'run' ? ' disabled' : ''}>${wiz.test === 'run' ? h`${icon('Loader2', 12)} Menguji…` : h`${icon('Lock', 12)} Tes koneksi`}</button>
            ${testResultHtml(wiz)}
          </div>
        </div>` : '';
      return h`${bar}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
        ${isDb ? h`<div style="grid-column:1/-1">${ui.field({ label: 'Jenis database', span: 1, control: h`<select data-source-field="wiz-dbType" class="select">${dbTypes(B).map(function (x) { return h`<option value="${x.key}"${wiz.connector === x.key ? ' selected' : ''}>${x.name}</option>`; })}</select>` })}</div>` : ''}
        ${isDb && !wiz.targetOnly ? h`<div style="grid-column:1/-1">${ui.field({ label: 'Kegunaan', span: 1, control: h`<select data-source-field="wiz-role" class="select" style="max-width:100%"><option value="source"${target ? '' : ' selected'}>Sumber (hanya baca)</option><option value="target"${target ? ' selected' : ''}>Tujuan (boleh ditulis, perlu persetujuan admin)</option></select>` })}</div>` : ''}
        ${ui.field({ label: target ? 'Nama tujuan' : 'Nama sumber', required: true, span: 1, control: h`<input data-source-field="wiz-name" value="${f.name || ''}" placeholder="${target ? 'mis. Gudang Data' : (c ? c.name : '') + ' · mis. ERP Penjualan'}" class="input">` })}
        ${isEsopt ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Modul ESOPT berada di platform yang sama, jadi tidak perlu kredensial. Hak akses mengikuti lisensi modul tenant.' })}</div>` : ''}
        ${isFile ? ui.field({ label: 'Berkas', required: true, span: 1, hint: 'CSV atau XLSX, maks. 50 MB. Baris pertama dianggap judul kolom.', control: h`<input data-source-field="wiz-file" value="${f.file || ''}" placeholder="mis. Target_Penjualan_2027.xlsx" class="input">` }) : ''}
        ${isDb ? h`
          ${ui.field({ label: 'Host', required: true, span: 1, control: h`<input data-source-field="wiz-host" value="${f.host || ''}" placeholder="db.perusahaan.co.id" class="input" autocomplete="off">` })}
          ${ui.field({ label: 'Port', required: true, span: 1, control: h`<input data-source-field="wiz-port" value="${f.port || ''}" placeholder="${DEFAULT_PORT[wiz.connector] || '5432'}" class="input" inputmode="numeric">` })}
          ${ui.field({ label: 'Nama database', required: true, span: 1, control: h`<input data-source-field="wiz-db" value="${f.db || ''}" placeholder="nama_db" class="input" autocomplete="off">` })}
          ${ui.field({ label: target ? 'Pengguna (izin tulis)' : 'Pengguna (read-only)', required: true, span: 1, control: h`<input data-source-field="wiz-user" value="${f.user || ''}" placeholder="${target ? 'svc_writer' : 'svc_readonly'}" class="input" autocomplete="off">` })}
          ${ui.field({ label: 'Kata sandi', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak pernah ditampilkan lagi.', control: h`<input type="password" data-source-field="wiz-pass" value="${f.pass || ''}" placeholder="••••••••" class="input" autocomplete="off">` })}
          ${sshBits}
          ${testBits}
        ` : ''}
      </div>`;
    }

    if (target && wiz.step === 3) {
      return h`${bar}<div role="group" aria-label="Skema tujuan"><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih skema yang boleh ditulis pipeline di database ini.</div>${SCHEMAS.map(function (x) {
        return h`<label style="display:flex;gap:8px;align-items:center;min-height:44px;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-schema="${x[0]}"${f.schemas.indexOf(x[0]) >= 0 ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span><b>${x[1]}</b><span style="display:block;font-size:11px;color:var(--text-300)">${x[2]}</span></span></label>`;
      })}</div>`;
    }

    if (target) {
      var line = function (label, value) { return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:12.5px;color:var(--text-100);overflow-wrap:anywhere">${value}</div></div>`; };
      return h`${bar}<div style="display:grid;gap:12px">
        ${wiz.saveError ? h`<div role="alert" data-wiz-save-error>${ui.inlineNotice({ tone: 'down', body: h`${wiz.saveError}` })}</div>` : ''}
        ${line('Nama tujuan', f.name)}
        ${line('Database', (c ? c.name + ' · ' : '') + connDetail(f))}
        ${line('Skema', schemaNames(f.schemas))}
        ${line('Tes tulis', wiz.testMsg)}
        ${ui.inlineNotice({ tone: 'info', body: 'Pipeline baru bisa menulis ke database ini setelah admin lain menyetujui izin tulisnya. Kata sandi tidak disimpan.' })}
      </div>`;
    }

    if (wiz.step === 3) {
      var rows = (CANDIDATE_TABLES[wiz.connector] || []).map(function (t) {
        var on = f.tables.indexOf(t) >= 0;
        return h`<label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${t}</span></label>`;
      });
      return h`${bar}<div><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih tabel atau sheet yang akan dipakai. Kolom dan tipe data terbaca otomatis.</div>${rows}</div>`;
    }

    var allowed = isDb ? ['Live', 'Terjadwal', 'Manual'] : ['Terjadwal', 'Manual'];
    var modeLabel = { Live: 'Live + cache', Terjadwal: 'Terjadwal', Manual: 'Manual' };
    var modeField = ui.field({ label: 'Mode data', span: 1, control: h`<select data-source-field="wiz-mode" class="select">${allowed.map(function (m) { return h`<option value="${m}"${f.mode === m ? ' selected' : ''}>${modeLabel[m]}</option>`; })}</select>` });
    var cacheField = f.mode === 'Live' ? ui.field({ label: 'Durasi cache', span: 1, control: h`<select data-source-field="wiz-cache" class="select">${CACHE_OPTIONS.map(function (x) { return h`<option value="${x[0]}"${Number(f.cacheSec) === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` }) : '';
    var freqField = f.mode === 'Terjadwal' ? ui.field({ label: 'Frekuensi', span: 1, control: h`<select data-source-field="wiz-freq" class="select">${['Setiap 15 menit', 'Setiap 1 jam', 'Setiap hari 02:00', 'Setiap Senin 02:00'].map(function (x) { return h`<option value="${x}"${f.freq === x ? ' selected' : ''}>${x}</option>`; })}</select>` }) : '';
    var manualNote = f.mode === 'Manual' ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Data dimuat manual oleh Org Admin; tidak ada sinkron otomatis.' })}</div>` : '';
    var syncNote = f.mode === 'Terjadwal' ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Sinkron pertama berjalan setelah disimpan. Bila sinkron gagal 3 kali berturut-turut, Org Admin menerima notifikasi dan status sumber menjadi "Gagal".' })}</div>` : '';
    var saveErrorNote = wiz.saveError ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'down', body: h`${wiz.saveError}` })}</div>` : '';
    return h`${bar}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
      ${saveErrorNote}
      ${modeField}
      ${cacheField}
      ${freqField}
      ${manualNote}
      <div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Mode Live + cache dan Terjadwal tersedia untuk sumber database. Editor SQL di Question hanya untuk peran Data Analyst dengan akses seluruh outlet.' })}</div>
      ${syncNote}
    </div>`;
  }

  function connDetail(f) {
    return String(f.host || '').trim() + ':' + String(f.port || '').trim() + ' / ' + String(f.db || '').trim() + (f.ssh ? ' · SSH tunnel' : '');
  }
  function schemaNames(list) {
    return SCHEMAS.filter(function (x) { return (list || []).indexOf(x[0]) >= 0; }).map(function (x) { return x[1]; }).join(', ');
  }

  function refreshWizHeader(handle, wiz) {
    if (!handle || !handle.el) return;
    var txt = stepText(wiz);
    var title = isTarget(wiz) ? 'Ajukan tujuan' : 'Tambah sumber data';
    handle.el.setAttribute('aria-label', title + ' — ' + txt);
    var header = handle.el.querySelector('header');
    if (!header) return;
    var titleEl = header.querySelector('span[id]');
    if (titleEl) titleEl.textContent = title;
    var divs = header.querySelectorAll('div');
    for (var i = 0; i < divs.length; i++) {
      if (/^Langkah \d+ dari \d+/.test(divs[i].textContent || '')) { divs[i].textContent = txt; return; }
    }
  }

  function buildSource(wiz, B) {
    var f = wiz.form;
    var isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt', isDb = isDbConnector(wiz.connector);
    var src = {
      id: B && B.uid ? B.uid('src') : ('src-' + Date.now()),
      connector: wiz.connector,
      name: String(f.name || '').trim(),
      detail: isFile ? String(f.file || '').trim()
        : isEsopt ? 'Modul ESOPT tenant ini'
          : connDetail(f) + ' (read-only)',
      tables: chosenTables(wiz),
      mode: f.mode,
      schedule: f.mode === 'Manual' ? 'Unggah ulang bila berubah' : f.mode === 'Live' ? 'Cache ' + cacheLabel(f.cacheSec) : f.freq,
      lastSync: '25 Nov 2026 14:36',
      status: 'ok',
      owner: 'Org Admin',
      ssh: isDb && f.ssh ? {
        host: String(f.sshHost || '').trim(),
        port: parseInt(f.sshPort, 10) || 22,
        user: String(f.sshUser || '').trim(),
        auth: f.sshAuth === 'password' ? 'password' : 'key'
      } : null,
      sim: 'ok'
    };
    if (f.mode === 'Live') src.cacheSec = Number(f.cacheSec) || 60;
    return src;
  }

  function open(opts) {
    opts = opts || {};
    var B = opts.libs && opts.libs.B, W = opts.libs && opts.libs.W;
    var toast = typeof opts.toast === 'function' ? opts.toast : function (kind, msg) { if (ui.toast) ui.toast(kind, msg); };
    var onSave = typeof opts.onSave === 'function' ? opts.onSave : function () {};
    var targetOnly = opts.role === 'target';
    var connector = opts.connector === 'database' || targetOnly && !isDbType(opts.connector) ? 'postgres' : opts.connector || null;
    var initiallyDb = isDbConnector(connector);
    var form = {
      name: '', host: '', port: DEFAULT_PORT[connector] || '5432', db: '', user: '', pass: '',
      role: targetOnly ? 'target' : 'source', schemas: ['raw', 'ods', 'mart'], file: '', tables: [], mode: initiallyDb ? 'Live' : 'Terjadwal', cacheSec: 60, freq: 'Setiap hari 02:00',
      ssh: false, sshHost: '', sshPort: '22', sshUser: '', sshAuth: 'key', sshSecret: '', sim: 'ok'
    };
    var wiz = { step: targetOnly ? 2 : opts.step || 1, targetOnly: targetOnly, connector: connector, test: 'idle', testMsg: '', form: form, saveError: '' };
    var handle = null, timer = null, closed = false;
    var dbType = isDbType(connector) ? connector : 'postgres', portTouched = false;

    function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
    function renderBody() { if (handle) handle.setBody(wizardBody(wiz, B)); }
    function renderFooter() { if (handle) handle.setFooter(wizardFooter(wiz)); }

    function cancelTest() {
      clearTimer();
      if (wiz.test !== 'idle' || wiz.testMsg) {
        wiz.test = 'idle'; wiz.testMsg = '';
        var out = handle && handle.el ? handle.el.querySelector('[data-wiz-test-out]') : null;
        if (out) out.innerHTML = '';
        renderFooter();
      }
    }

    // Port bawaan mengikuti jenis, kecuali port sudah diisi sendiri.
    function setConnector(key) {
      if (isDbType(key)) {
        dbType = key;
        if (!portTouched) form.port = DEFAULT_PORT[key];
      }
      wiz.connector = key;
      wiz.saveError = '';
      cancelTest();
    }

    function runWizTest() {
      clearTimer();
      wiz.test = 'run'; wiz.testMsg = '';
      renderBody(); renderFooter();
      timer = setTimeout(function () {
        timer = null;
        if (closed || !handle) return;
        var err = validateConnection(form, isTarget(wiz));
        if (err) { wiz.test = 'fail'; wiz.testMsg = err; }
        else if (isTarget(wiz)) { var tw = W.testWrite({ schemas: form.schemas }, form.sim); wiz.test = tw.ok ? 'ok' : 'fail'; wiz.testMsg = tw.text; }
        else { var r = TEST_RESULT[form.sim] || TEST_RESULT.ok; wiz.test = r[0]; wiz.testMsg = r[1]; }
        renderBody(); renderFooter();
      }, 700);
    }

    function submitTarget() {
      clearTimer();
      var name = String(form.name || '').trim();
      var res = W.requestTarget(B.loadStudio(), { connector: wiz.connector, name: name, detail: connDetail(form), schemas: form.schemas.slice(), sim: 'ok' });
      if (!res.ok) { wiz.saveError = res.reason; renderBody(); renderFooter(); return; }
      form.pass = ''; form.sshSecret = '';
      toast('success', name + ' diajukan · menunggu persetujuan admin');
      if (handle) handle.close();
    }

    function wizardNext() {
      if (!wizardCanNext(wiz)) return;
      if (wiz.step < 4) {
        clearTimer();
        wiz.saveError = '';
        wiz.step += 1;
        renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
        return;
      }
      if (B && typeof B.can === 'function' && !B.can('source.edit')) {
        wiz.saveError = 'Peran akun aktif tidak memiliki akses ' + (isTarget(wiz) ? 'mengajukan tujuan.' : 'menambah atau mengubah sumber data.');
        renderBody(); renderFooter();
        return;
      }
      if (isTarget(wiz)) { submitTarget(); return; }
      var src = buildSource(wiz, B);
      wiz.saveError = '';
      clearTimer();
      var ret;
      try { ret = onSave(src); } catch (e) { ret = false; }
      var ok = ret !== false;
      if (ok && typeof ret !== 'boolean' && B && typeof B.loadStudio === 'function') {
        try {
          var savedState = B.loadStudio();
          ok = !!(savedState && (savedState.sources || []).some(function (x) { return x && x.id === src.id; }));
        } catch (e) { ok = false; }
      }
      if (!ok) {
        wiz.saveError = 'Sumber tidak tersimpan — penyimpanan penuh atau tidak tersedia. Coba lagi setelah ruang penyimpanan cukup.';
        renderBody(); renderFooter();
        return;
      }
      form.pass = ''; form.sshSecret = '';
      toast('success', src.name + ' terhubung · lanjutkan ke Question untuk membuat pertanyaan');
      if (handle) handle.close();
    }

    handle = ui.modal.open({
      title: isTarget(wiz) ? 'Ajukan tujuan' : 'Tambah sumber data',
      sub: stepText(wiz),
      width: 640,
      body: wizardBody(wiz, B),
      footer: wizardFooter(wiz),
      onClose: function () {
        closed = true;
        clearTimer();
        form.pass = ''; form.sshSecret = '';
        handle = null;
        if (typeof opts.onClose === 'function') opts.onClose();
      }
    });

    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-source-act]') : null;
      if (!b || closed) return;
      var act = b.getAttribute('data-source-act');
      if (act === 'wiz-connector') {
        var card = b.getAttribute('data-connector'), nextConnector = card === 'database' ? dbType : card;
        if (nextConnector !== wiz.connector) {
          form.mode = isDbConnector(nextConnector) ? 'Live' : 'Terjadwal';
          setConnector(nextConnector);
        }
        renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
        var cardEl = handle.el.querySelector('[data-source-act="wiz-connector"][data-connector="' + card + '"]');
        if (cardEl) cardEl.focus();
      } else if (act === 'wiz-next') wizardNext();
      else if (act === 'wiz-back') { clearTimer(); wiz.saveError = ''; wiz.step -= 1; renderBody(); renderFooter(); refreshWizHeader(handle, wiz); }
      else if (act === 'wiz-test') runWizTest();
    });

    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (!t || closed) return;
      var k = t.getAttribute('data-source-field');
      if (k.indexOf('wiz-') !== 0) return;
      var key = k.slice(4);
      if (key === 'ssh' || key === 'sshAuth' || key === 'sim' || key === 'mode' || key === 'cache' || key === 'freq' || key === 'role' || key === 'dbType') return;
      form[key] = t.value;
      if (key === 'port') portTouched = !!t.value.trim();
      if (CONN_KEYS.indexOf(key) >= 0) cancelTest();
      renderFooter();
    });

    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (t && !closed) {
        var k = t.getAttribute('data-source-field');
        if (k.indexOf('wiz-') === 0) {
          var key = k.slice(4);
          if (key === 'ssh') { form.ssh = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'role') {
            form.role = t.value === 'target' ? 'target' : 'source';
            if (form.role === 'source' && form.sim === 'nowrite') form.sim = 'ok';
            cancelTest(); renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
            var roleEl = handle.el.querySelector('[data-source-field="wiz-role"]');
            if (roleEl) roleEl.focus();
          }
          else if (key === 'dbType') {
            if (!isDbType(t.value)) return;
            setConnector(t.value); renderBody(); renderFooter();
            var typeEl = handle.el.querySelector('[data-source-field="wiz-dbType"]');
            if (typeEl) typeEl.focus();
          }
          else if (key === 'sshAuth') { form.sshAuth = t.value === 'password' ? 'password' : 'key'; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'mode') { form.mode = t.value; renderBody(); renderFooter(); }
          else if (key === 'cache') { form.cacheSec = Number(t.value) || 60; }
          else if (key === 'freq') { form.freq = t.value; }
          else if (key === 'sim') { form.sim = t.value; cancelTest(); renderBody(); renderFooter(); }
          return;
        }
      }
      var sc = e.target.closest ? e.target.closest('[data-source-schema]') : null;
      if (sc && !closed) {
        var id = sc.getAttribute('data-source-schema');
        form.schemas = SCHEMAS.map(function (x) { return x[0]; }).filter(function (x) { return x === id ? sc.checked : form.schemas.indexOf(x) >= 0; });
        // Hasil tes menyebut skema, jadi dihitung ulang untuk pilihan ini.
        if (form.schemas.length) wiz.testMsg = W.testWrite({ schemas: form.schemas }, form.sim).text;
        renderFooter();
        return;
      }
      var cb = e.target.closest ? e.target.closest('[data-source-table]') : null;
      if (cb && !closed) {
        var v = cb.getAttribute('data-source-table');
        form.tables = cb.checked ? form.tables.concat([v]) : form.tables.filter(function (x) { return x !== v; });
        renderFooter();
      }
    });

    return handle;
  }

  window.__sourceWizard = {
    open: open,
    simOf: simOf,
    simMeta: simMeta,
    cacheLabel: cacheLabel,
    ICON: ICON,
    catalogHtml: catalogHtml,
    SIM_OPTIONS: SIM_OPTIONS
  };
})();
