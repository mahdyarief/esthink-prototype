// source-wizard.js — wizard dan katalog sumber analitik untuk esthink-sources.js.
// Loaded with App.load; exposes window.__sourceWizard.open(opts).
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var B0 = App.libSync('lib/biStudio.js'), W0 = App.libSync('lib/biWarehouse.js');

  var DEFAULT_PORT = W0.DEFAULT_PORT;
  var ICON = { esthink: 'Boxes', esopt: 'Server', file: 'FileSpreadsheet', gsheet: 'Grid3x3', api: 'Globe' };
  var WSTEPS = ['Jenis sumber', 'Koneksi', 'Pilih tabel', 'Mode data'];
  var REST_STEPS = ['Jenis sumber', 'Koneksi', 'Pratinjau JSON & kolom', 'Mode data'];
  var TARGET_WSTEPS = ['Koneksi', 'Pilih skema', 'Ringkasan'];
  var SCHEMAS = [['raw', W0.LAYER_LABEL.raw, 'Salinan data asli, tanpa kolom data pribadi'], ['ods', W0.LAYER_LABEL.ods, 'Data gabungan yang sudah dibersihkan'], ['mart', W0.LAYER_LABEL.mart, 'Tabel siap pakai untuk model dan dashboard']];
  var CANDIDATE_TABLES = {
    mysql: ['erp.sales_order', 'erp.inventory_snapshot', 'erp.master_toko'],
    mssql: ['dbo.FactSales', 'dbo.DimStore', 'dbo.DimDate'],
    file: ['Sheet1', 'Sheet2'],
    esopt: ['Building · energy_meter_daily', 'Building · iaq_zone_hourly', 'IT · device_availability_daily', 'Fleet · trip_daily']
  };
  // Hasil pembacaan skema PostgreSQL (information_schema) untuk prototipe.
  var PG_SCHEMAS = [
    { name: 'public', tables: ['penjualan_harian', 'absensi_harian', 'master_produk', 'promo'] },
    { name: 'penjualan', tables: ['faktur_penjualan', 'retur_penjualan', 'target_outlet'] },
    { name: 'keuangan', tables: ['jurnal_umum', 'neraca_saldo'] }
  ];
  var SIM_LABEL = { ok: 'Sehat', down: 'Koneksi gagal', tunnel: 'Tunnel SSH putus', timeout: 'Query timeout', stale: 'Data lama' };
  var SIM_OPTIONS = [['ok', 'Sehat'], ['down', 'Koneksi gagal'], ['tunnel', 'Tunnel SSH putus'], ['timeout', 'Query timeout'], ['stale', 'Data lama']];
  var SIM_TONE = { ok: 'ok', down: 'bad', tunnel: 'warn', timeout: 'warn', stale: 'warn' };
  var CACHE_OPTIONS = B0.CACHE_OPTIONS;
  var TEST_SIM = [['ok', 'Berhasil'], ['badpass', 'Kata sandi ditolak'], ['unreachable', 'Host tidak terjangkau'], ['tunnel', 'Tunnel SSH gagal'], ['timeout', 'Timeout']];
  var TEST_RESULT = {
    ok: ['ok', 'Terhubung · akses read-only terverifikasi'],
    badpass: ['fail', 'Kata sandi ditolak oleh server database.'],
    unreachable: ['fail', 'Host tidak terjangkau — tidak ada respons dari server database.'],
    tunnel: ['fail', 'Tunnel SSH gagal — periksa host bastion, pengguna, dan rahasia SSH.'],
    timeout: ['fail', 'Tes koneksi timeout setelah 30 detik.']
  };
  // Rahasia tidak pernah masuk objek sumber dan dikosongkan saat wizard ditutup atau disimpan.
  var SECRET_KEYS = ['pass', 'restSecret', 'sshSecret', 'sshPassphrase', 'sshKnownHosts', 'sslRootCert', 'sslClientCert', 'sslKey', 'sslKeyPassword', 'sslCert', 'adClientSecret', 'adClientCert', 'adClientCertPassword', 'adClientKey', 'adClientKeyPassword'];

  // Data contoh prototipe: formulir langsung terisi supaya alur demo tidak perlu mengetik.
  var SAMPLE_MOCK = 'sandi-contoh';
  var SAMPLE_COMMON = {
    sshHost: 'bastion.perusahaan.co.id', sshPort: '22', sshUser: 'svc_tunnel', sshSecret: SAMPLE_MOCK,
    sshPassphrase: 'passphrase-contoh', sshKnownHosts: 'bastion.perusahaan.co.id ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIContohKunciBastion',
    sslMode: 'require', sslRootCert: '-----BEGIN CERTIFICATE-----\nMIIContohSertifikatRootPerusahaan\n-----END CERTIFICATE-----',
    sslClientCert: '-----BEGIN CERTIFICATE-----\nMIIContohSertifikatKlien\n-----END CERTIFICATE-----',
    sslKey: '-----BEGIN PRIVATE KEY-----\nMIIEcontahKunciKlien\n-----END PRIVATE KEY-----', sslKeyPassword: SAMPLE_MOCK,
    sslCert: '-----BEGIN CERTIFICATE-----\nMIIContohSertifikatServerMySQL\n-----END CERTIFICATE-----',
    azureClientId: '11111111-2222-3333-4444-555555555555', oauthTokenUrl: 'https://auth.perusahaan.co.id/token',
    oauthTokenHeaders: '{"Authorization":"Bearer contoh-token"}',
    adClientId: '11111111-2222-3333-4444-555555555555', adClientSecret: SAMPLE_MOCK,
    adClientCert: '-----BEGIN CERTIFICATE-----\nMIIContohSertifikatEntra\n-----END CERTIFICATE-----', adClientCertPassword: SAMPLE_MOCK,
    adClientKey: '-----BEGIN PRIVATE KEY-----\nMIIEcontohKunciEntra\n-----END PRIVATE KEY-----', adClientKeyPassword: SAMPLE_MOCK,
    adManagedIdentityClientId: '11111111-2222-3333-4444-555555555555'
  };
  var SAMPLES = {
    postgres: { name: 'ERP Penjualan', host: 'db-pos.perusahaan.co.id', port: '5432', db: 'erp_penjualan', user: 'svc_readonly', pass: SAMPLE_MOCK, schemaFilter: 'public, penjualan', additionalOptions: 'prepareThreshold=0' },
    mysql: { name: 'ERP Toko', host: 'db-erp.perusahaan.co.id', port: '3306', db: 'erp', user: 'svc_readonly', pass: SAMPLE_MOCK, dbRole: 'reader', additionalOptions: 'tinyInt1isBit=false' },
    mssql: { name: 'Gudang Data', host: 'sql-dw.perusahaan.co.id', port: '1433', db: 'dw_analitik', user: 'svc_readonly', pass: SAMPLE_MOCK, instance: 'SQLEXPRESS', schemaFilter: 'dbo', additionalOptions: 'trustServerCertificate=false' },
    file: { name: 'Target Penjualan 2027' },
    gsheet: { name: 'Google Sheets · Target Penjualan 2027', gsheetAuth: 'service-account' },
    esopt: { name: 'Modul ESOPT' }
  };
  function sampleFields(connector) {
    var extra = SAMPLES[connector] || {};
    if (connector === 'gsheet' && sg()) extra = Object.assign({}, extra, { gsheetUrl: sg().sampleUrl() });
    if (connector === 'api' && sr()) extra = Object.assign({ name: 'REST API · Order Eksternal' }, extra, sr().sampleFields());
    return Object.assign({}, SAMPLE_COMMON, extra);
  }
  function applySample(form, connector) {
    var s = sampleFields(connector);
    Object.keys(s).forEach(function (k) { form[k] = s[k]; });
  }
  function blankForm(connector, targetOnly) {
    return {
      name: '', host: '', port: DEFAULT_PORT[connector] || DEFAULT_PORT.postgres, db: '', user: '', pass: '',
      role: targetOnly ? 'target' : 'source', schemas: W0.LAYERS.slice(), file: '', gsheetUrl: '', gsheetAuth: 'service-account', spreadsheetId: '', spreadsheetTitle: '', tables: [], mode: isDbType(connector) ? 'Live' : 'Terjadwal', cacheSec: 60, freq: 'Setiap hari 02:00',
      restUrl: '', restAuthMode: 'api-key', restHeader: 'X-API-Key', restSecret: '', restParams: '', restHeaders: '', restPagination: 'page', restPageParam: 'page', restSizeParam: 'per_page', restPageSize: '100', restRoot: 'data', restTable: 'orders', restPreviewSim: 'ok',
      ssh: false, sshHost: '', sshPort: '22', sshUser: '', sshAuth: 'key', sshSecret: '', sshPassphrase: '', sshKnownHosts: '', sim: 'ok',
      dbRole: '', schemaFilter: '', instance: '',
      ssl: true, sslMode: 'require', sslRootCert: '', sslUseClientAuth: false, sslClientCert: '', sslKey: '', sslKeyPassword: '', sslCert: '',
      useAuthProvider: false, authProvider: 'azure-managed-identity', azureClientId: '', oauthTokenUrl: '', oauthTokenHeaders: '',
      authMode: 'sql', adClientId: '', adClientSecret: '', adClientCert: '', adClientCertPassword: '', adClientKey: '', adClientKeyPassword: '', adManagedIdentityClientId: '',
      additionalOptions: '', jsonUnfolding: true, autoRunQueries: true, controlScheduling: false, metadataSyncSchedule: 'Setiap 1 jam', cacheFieldValuesSchedule: 'Setiap hari 02:00', refingerprint: false, advOpen: false
    };
  }
  function splitConnDetail(detail) {
    var raw = String(detail == null ? '' : detail).trim()
      .replace(/\s*\(read-only\)\s*$/i, '')
      .replace(/\s*·\s*SSH tunnel\s*$/i, '')
      .trim();
    var slash = raw.lastIndexOf(' / ');
    if (slash < 0) return { host: '', port: '', db: raw };
    var left = raw.slice(0, slash).trim(), db = raw.slice(slash + 3).trim();
    var colon = left.lastIndexOf(':');
    var host = colon > 0 ? left.slice(0, colon).trim() : left;
    var port = colon > 0 ? left.slice(colon + 1).trim() : '';
    if (port && !/^\d+$/.test(port)) { host = left; port = ''; }
    return { host: host, port: port, db: db };
  }
  function formFromSource(source) {
    var connector = source.connector;
    var f = blankForm(connector, false);
    f.name = String(source.name || '');
    var isDb = isDbType(connector);
    if (source.mode === 'Live' || source.mode === 'Terjadwal' || source.mode === 'Manual') f.mode = source.mode;
    else f.mode = isDb ? 'Live' : 'Terjadwal';
    if (source.mode === 'Live' && source.cacheSec) f.cacheSec = Number(source.cacheSec) || f.cacheSec;
    if (source.mode === 'Terjadwal' && source.schedule) f.freq = source.schedule;
    if (isDb) {
      var parts = splitConnDetail(source.detail);
      f.host = parts.host;
      f.port = parts.port || String(DEFAULT_PORT[connector] || '');
      f.db = parts.db;
      var o = source.options || {};
      if (o.ssl !== undefined) f.ssl = !!o.ssl;
      if (o.additionalOptions !== undefined) f.additionalOptions = String(o.additionalOptions);
      if (o.autoRunQueries !== undefined) f.autoRunQueries = !!o.autoRunQueries;
      if (o.controlScheduling !== undefined) f.controlScheduling = !!o.controlScheduling;
      if (o.metadataSyncSchedule !== undefined) f.metadataSyncSchedule = o.metadataSyncSchedule;
      if (o.cacheFieldValuesSchedule !== undefined) f.cacheFieldValuesSchedule = o.cacheFieldValuesSchedule;
      if (o.refingerprint !== undefined) f.refingerprint = !!o.refingerprint;
      if (o.jsonUnfolding !== undefined) f.jsonUnfolding = !!o.jsonUnfolding;
      if (o.useAuthProvider !== undefined) f.useAuthProvider = !!o.useAuthProvider;
      if (o.authProvider !== undefined) f.authProvider = o.authProvider;
      if (o.sslMode !== undefined) f.sslMode = o.sslMode;
      if (o.sslUseClientAuth !== undefined) f.sslUseClientAuth = !!o.sslUseClientAuth;
      if (o.authMode !== undefined) f.authMode = o.authMode;
      if (o.instance !== undefined) f.instance = String(o.instance || '');
      if (o.adClientId !== undefined) f.adClientId = String(o.adClientId || '');
      if (o.adManagedIdentityClientId !== undefined) f.adManagedIdentityClientId = String(o.adManagedIdentityClientId || '');
      if (o.role !== undefined) f.dbRole = String(o.role || '');
      if (o.schemaFilter !== undefined) f.schemaFilter = String(o.schemaFilter || '');
      f.role = 'source';
      if (source.ssh) {
        f.ssh = true;
        f.sshHost = String(source.ssh.host || '');
        f.sshPort = String(source.ssh.port || 22);
        f.sshUser = String(source.ssh.user || '');
        f.sshAuth = source.ssh.auth === 'password' ? 'password' : 'key';
      }
      if (connector !== 'mssql') ensureAuthProvider(f, connector);
    }
    if (connector === 'gsheet') {
      f.gsheetUrl = String(source.spreadsheetUrl || source.spreadsheetId || '');
      f.gsheetAuth = source.accessMode === 'oauth' ? 'oauth' : 'service-account';
      f.spreadsheetId = String(source.spreadsheetId || '');
      f.spreadsheetTitle = String(source.spreadsheetTitle || '');
    }
    if (connector === 'file') f.file = String(source.fileName || '');
    if (connector === 'api') {
      f.restUrl = String(source.restEndpoint || '');
      f.restAuthMode = source.restAuthMode === 'bearer' ? 'bearer' : 'api-key';
      f.restHeader = f.restAuthMode === 'api-key' ? (source.restAuthHeader || 'X-API-Key') : 'X-API-Key';
      f.restSecret = '';
      f.restParams = B0.restPairLines ? B0.restPairLines(source.restParams) : '';
      f.restHeaders = B0.restPairLines ? B0.restPairLines(source.restHeaders) : '';
      var pg = source.restPagination || {};
      var knownPag = (B0.REST_PAGINATION_MODES || []).some(function (x) { return x[0] === pg.mode; });
      f.restPagination = pg.mode && knownPag ? pg.mode : 'page';
      f.restPageParam = pg.pageParam || f.restPageParam;
      f.restSizeParam = pg.sizeParam || f.restSizeParam;
      f.restPageSize = String(pg.pageSize || 100);
      f.restRoot = String(source.restRoot || 'data');
      f.restTable = String(source.restTableName || 'orders');
    }
    f.tables = (source.tables || []).slice();
    return f;
  }
  function extraSavedTables(wiz, listed) {
    return (wiz.origTables || []).filter(function (t) { return listed.indexOf(t) < 0; });
  }

  function clearSecrets(f) { SECRET_KEYS.forEach(function (k) { f[k] = ''; }); }
  function authProviderOptions(connector) {
    var allowed = W0.DRIVER_AUTH_PROVIDERS[connector] || [];
    return W0.AUTH_PROVIDERS.filter(function (x) { return allowed.indexOf(x[0]) >= 0; });
  }
  function ensureAuthProvider(f, connector) {
    var pv = authProviderOptions(connector);
    if (pv.length && !pv.some(function (x) { return x[0] === f.authProvider; })) f.authProvider = pv[0][0];
  }
  function checkRow(key, label, text, checked) {
    return ui.field({ label: label, span: 1, control: h`<div style="display:flex;align-items:center;gap:8px;min-height:36px"><input type="checkbox" data-source-field="wiz-${key}"${checked ? ' checked' : ''} style="width:16px;height:16px;flex:none"><span style="font-size:12px;color:var(--text-200)">${text}</span></div>` });
  }

  function isTarget(wiz) { return isDbConnector(wiz.connector) && wiz.form.role === 'target'; }
  function stepNames(wiz) { return isTarget(wiz) ? TARGET_WSTEPS : (wiz.connector === 'api' ? REST_STEPS : WSTEPS); }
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
  // Hanya database SQL yang dikelola sebagai konektor database; REST API, ESOPT,
  // berkas, Google Sheets, dan MongoDB bukan konektor database di wizard ini.
  function isDbConnector(key) { return isDbType(key); }
  function sf() { return window.__sourceFile; }
  function sg() { return window.__sourceGsheet; }
  function sr() { return window.__sourceRest; }
  function actorName(B) {
    try {
      var i = B && typeof B.currentAccountInfo === 'function' ? B.currentAccountInfo() : null;
      if (i && i.email) return i.email;
      var email = App.state && App.state.auth && App.state.auth.email;
      if (email) return email;
    } catch (e) {}
    return 'Org Admin';
  }

  function isDbType(key) { return Object.prototype.hasOwnProperty.call(DEFAULT_PORT, key); }
  function dbTypes(B) { return (B && B.BI_CONNECTORS || []).filter(function (x) { return isDbType(x.key); }); }
  // Hanya pengelompokan tampilan: sumber tetap disimpan dengan id jenisnya (postgres, mysql, mssql).
  function catalogEntries(B) {
    var types = dbTypes(B), names = types.map(function (x) { return x.name; }).join(', ');
    return (B && B.BI_CONNECTORS || []).filter(function (x) { return !isDbType(x.key) || x === types[0]; }).map(function (x) {
      return x === types[0] ? { key: 'database', group: names, name: 'Database', desc: names + '. ' + x.desc, status: x.status } : x;
    });
  }

  /** Katalog konektor di Sumber Data. */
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

  function validateConnection(f, target, connector, editing) {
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
      if (!editing && !String(f.sshSecret || '').trim()) return (f.sshAuth === 'password' ? 'Kata sandi SSH' : 'Kunci privat') + ' wajib diisi.';
    }
    if (!String(f.db || '').trim()) return 'Nama database wajib diisi.';
    // Mode edit tidak menyimpan/menampilkan rahasia; kredensial tidak diwajibkan diisi ulang.
    if (editing) return '';
    if (connector === 'mssql') {
      if (f.authMode === 'sql') {
        if (!String(f.user || '').trim()) return 'Pengguna database wajib diisi.';
        if (!String(f.pass || '')) return 'Kata sandi database wajib diisi.';
      } else if (f.authMode === 'ad-service-principal') {
        if (!String(f.adClientId || '').trim()) return 'Client ID wajib diisi.';
        if (!String(f.adClientSecret || '')) return 'Client secret wajib diisi.';
      } else if (f.authMode === 'ad-service-principal-certificate') {
        if (!String(f.adClientId || '').trim()) return 'Client ID wajib diisi.';
        if (!String(f.adClientCert || '').trim()) return 'Sertifikat klien wajib diisi.';
      }
      return '';
    }
    if (!String(f.user || '').trim()) return 'Pengguna database wajib diisi.';
    if (f.useAuthProvider) {
      if (f.authProvider === 'azure-managed-identity' && !String(f.azureClientId || '').trim()) return 'Client ID wajib diisi.';
      if (f.authProvider === 'oauth' && !String(f.oauthTokenUrl || '').trim()) return 'Auth token URL wajib diisi.';
      return '';
    }
    if (!String(f.pass || '')) return 'Kata sandi database wajib diisi.';
    return '';
  }

  function validateGsheet(f) {
    var raw = String(f.gsheetUrl || '').trim();
    if (!raw) return 'URL atau ID spreadsheet wajib diisi.';
    if (!sg() || !sg().parseSpreadsheetId(raw)) return 'URL atau ID spreadsheet tidak valid. Tempel tautan docs.google.com/spreadsheets/d/… atau ID spreadsheet.';
    return '';
  }

  function discoverPostgresSchemas(f) {
    var wanted = String((f && f.schemaFilter) || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
    return PG_SCHEMAS.filter(function (sc) { return !wanted.length || wanted.indexOf(sc.name) >= 0; }).map(function (sc) {
      return { name: sc.name, tables: sc.tables.map(function (t) { return sc.name + '.' + t; }) };
    });
  }
  function schemaTableList(schemas) {
    return (schemas || []).reduce(function (acc, sc) { return acc.concat(sc.tables); }, []);
  }

  function restSlug(text) {
    return String(text == null ? '' : text).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'data';
  }
  function restTableIdFor(form) {
    var base = 'rest_' + restSlug(form && form.restTable);
    if (!B0.BI_TABLES || !B0.BI_TABLES[base]) return base;
    var n = 2;
    while (B0.BI_TABLES[base + '_' + n]) n++;
    return base + '_' + n;
  }
  function restMapReady(wiz) {
    if (wiz.connector !== 'api' || !sr()) return false;
    return !sr().mappingError(wiz.restMap);
  }
  function restConfigKey(form) {
    return [form.restUrl, form.restRoot, form.restAuthMode, form.restHeader, form.restSecret, form.restParams, form.restHeaders, form.restPagination, form.restPageParam, form.restSizeParam, form.restPageSize, form.restPreviewSim].map(function (v) { return String(v == null ? '' : v).trim(); }).join('|');
  }
  function restPreviewReady(wiz) {
    return wiz.connector === 'api' && wiz.restFetch === 'ready' && wiz.restKey === restConfigKey(wiz.form) && !!String(wiz.form.restTable || '').trim();
  }

  // Pilihan tabel jenis lain tetap diingat, tetapi hanya tabel milik jenis ini yang dipakai.
  function chosenTables(wiz) {
    var orig = wiz.origTables || [];
    if (wiz.connector === 'postgres') {
      if (wiz.schemaLoad !== 'done') return [];
      var all = schemaTableList(wiz.schemas);
      if (wiz.schemaScope === 'all') return all.concat(orig.filter(function (t) { return all.indexOf(t) < 0; }));
      var avail = all.concat(orig);
      return wiz.form.tables.filter(function (t) { return avail.indexOf(t) >= 0; });
    }
    if (wiz.connector === 'file') {
      var up = wiz.upload && wiz.upload.status === 'done' ? wiz.upload.data : null;
      if (!up || !sf()) return wiz.editing ? (wiz.form.tables || []).slice() : [];
      var knownFile = [sf().tableNameFor(up)];
      return wiz.form.tables.filter(function (t) { return knownFile.indexOf(t) >= 0 || orig.indexOf(t) >= 0; });
    }
    if (wiz.connector === 'gsheet') {
      if (wiz.tabsLoad !== 'done') return [];
      var knownTabs = (wiz.tabs || []).map(function (t) { return t.name; }).concat(orig);
      return wiz.form.tables.filter(function (t) { return knownTabs.indexOf(t) >= 0; });
    }
    if (wiz.connector === 'api') return restMapReady(wiz) && restPreviewReady(wiz) ? [wiz.restTableId || restTableIdFor(wiz.form)] : [];
    var known = (CANDIDATE_TABLES[wiz.connector] || []).concat(orig);
    return wiz.form.tables.filter(function (t) { return known.indexOf(t) >= 0; });
  }

  function wizardCanNext(wiz) {
    if (!wiz) return false;
    if (wiz.step === 1) return !!wiz.connector;
    var isEsopt = wiz.connector === 'esopt', isFile = wiz.connector === 'file', isGsheet = wiz.connector === 'gsheet', isApi = wiz.connector === 'api';
    if (wiz.step === 2) {
      if (!String(wiz.form.name || '').trim()) return false;
      if (isEsopt) return true;
      if (isFile) {
        if (wiz.editing && !(wiz.upload && wiz.upload.status === 'done')) return wiz.test !== 'fail';
        var up = wiz.upload && wiz.upload.status === 'done' ? wiz.upload.data : null;
        return !!(up && !up.fileError && up.valid.length > 0);
      }
      if (wiz.editing) {
        if (wiz.test === 'run' || wiz.test === 'fail') return false;
        if (isGsheet) return !validateGsheet(wiz.form);
        if (isApi) return !!(sr() && !sr().validate(Object.assign({}, wiz.form, { restSecret: wiz.form.restSecret || 'edit-placeholder' })));
        if (isDbConnector(wiz.connector)) return !validateConnection(wiz.form, false, wiz.connector, true);
        return true;
      }
      if (isGsheet || isApi) return wiz.test === 'ok';
      return wiz.test === 'ok';
    }
    if (wiz.step === 3) return (isTarget(wiz) ? wiz.form.schemas : chosenTables(wiz)).length > 0;
    return true;
  }

  function wizardTitle(wiz) {
    if (isTarget(wiz)) return 'Ajukan tujuan';
    return wiz.editing ? 'Ubah sumber data' : 'Tambah sumber data';
  }

  function wizardFooter(wiz) {
    var nextLabel = wiz.step === 4
      ? (isTarget(wiz) ? 'Ajukan ke admin' : (wiz.editing ? 'Simpan perubahan' : (wiz.form.mode === 'Terjadwal' ? 'Hubungkan & sinkron' : 'Hubungkan')))
      : 'Lanjut';
    return h`${wiz.step > firstStep(wiz) ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-act="wiz-back">Kembali</button>` : ''}${wiz.editing ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-cancel">Batal</button>` : ''}<button type="button" class="btn-sm" data-source-act="wiz-next"${wizardCanNext(wiz) ? '' : ' disabled'}>${nextLabel}</button>`;
  }

  function stepsBar(step, names) {
    return h`<style>@media (max-width:600px){[data-source-field]:not([type=checkbox]),[data-source-act]{min-height:44px}}</style><div style="display:flex;gap:6px;margin-bottom:14px">${names.map(function (s, i) { return h`<div style="flex:1;height:4px;border-radius:2px;background:${i < step ? 'var(--cyan)' : 'var(--bg-overlay)'}" title="${s}"></div>`; })}</div>`;
  }

  function testResultHtml(wiz) {
    if (wiz.test === 'run') return h`<div role="status" data-wiz-test-out style="font-size:12px;color:var(--text-200);display:flex;align-items:center;gap:6px">${App.icon('Loader2', 12)} Menguji koneksi…</div>`;
    if (wiz.test === 'ok') return h`<div role="status" data-wiz-test-out style="font-size:12px;color:var(--up);display:flex;align-items:center;gap:6px">${App.icon('CheckCircle2', 12)} ${wiz.testMsg || 'Terhubung'}</div>`;
    if (wiz.test === 'fail') return h`<div role="alert" data-wiz-test-out style="font-size:12px;color:var(--down);display:flex;align-items:flex-start;gap:6px;line-height:1.45">${App.icon('AlertTriangle', 12)} <span>${wiz.testMsg || 'Gagal terhubung.'}</span></div>`;
    return h`<div role="status" aria-live="polite" data-wiz-test-out></div>`;
  }

  function fileStepHtml(wiz) {
    var SF = sf(), up = wiz.upload || { status: 'idle' }, data = up.status === 'done' ? up.data : null;
    var preview = '';
    if (up.status === 'loading') {
      preview = h`<div role="status" data-wiz-file-loading style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);margin-top:10px">${App.icon('Loader2', 14)} Membaca dan memvalidasi ${up.name || 'berkas'}…</div>`;
    } else if (up.status === 'error') {
      preview = h`<div role="alert" data-wiz-file-error style="margin-top:10px">${ui.inlineNotice({ tone: 'down', body: up.error })}</div>`;
    } else if (data) {
      var piiCols = data.piiCols || [];
      var piiNames = data.headers.filter(function (_x, i) { return piiCols[i]; });
      var shownRows = data.valid.slice(0, 5).map(function (r) {
        return h`<tr>${data.headers.map(function (_c, ci) {
          var val = String((r.vals || [])[ci] == null ? '' : (r.vals || [])[ci]);
          return h`<td style="font-family:var(--font-mono);font-size:11.5px">${piiCols[ci] ? '•••' : val}</td>`;
        })}</tr>`;
      });
      preview = h`<div data-wiz-file-result style="margin-top:10px">
        <div style="font-size:12px"><b>${data.valid.length.toLocaleString('id-ID')} baris valid</b> · ${data.errors.length} baris ditolak · ${data.total} baris data · ${data.headers.length} kolom · ${SF.fmtSize(data.size)} · ${data.fmt}</div>
        ${piiNames.length ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:5px">Kolom yang tampak seperti data pribadi (${piiNames.join(', ')}) terdeteksi — nilainya disamarkan di pratinjau.</div>` : ''}
        ${data.valid.length ? '' : h`<div style="margin-top:8px">${ui.inlineNotice({ tone: 'warn', body: 'Tidak ada baris valid di berkas ini. Perbaiki baris yang ditolak lalu unggah ulang.' })}</div>`}
        ${data.valid.length ? h`<div style="overflow-x:auto;margin-top:8px;border:1px solid var(--border-dim);border-radius:6px"><table class="table dtable"><thead><tr>${data.headers.map(function (c) { return h`<th>${c}</th>`; })}</tr></thead><tbody>${shownRows}</tbody></table></div>` : ''}
        ${data.errors.length ? h`<div style="margin-top:8px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-file-errors">${App.icon('Download', 12)} Unduh baris ditolak (${data.errors.length})</button></div>` : ''}
      </div>`;
    }
    var existing = '';
    if (wiz.editing && SF) {
      var active = SF.activeVersion(wiz.editing);
      var editN = wiz.editing;
      existing = h`<div data-wiz-file-existing style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', body: (active
        ? 'Versi aktif saat ini: ' + (active.versionId || active.id) + ' · ' + (active.fileName || editN.fileName || '') + ' · ' + Number(active.rowCount || editN.rowCount || 0).toLocaleString('id-ID') + ' baris. '
        : 'Berkas saat ini: ' + (editN.fileName || editN.detail || '') + '. ') + 'Unggah berkas baru untuk menambah versi; kosongkan untuk tetap memakai versi aktif.' })}</div>`;
    }
    var drop = h`<div data-wiz-drop style="border:1px dashed var(--border-base);border-radius:8px;padding:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <label class="btn-sm-outline" data-variant="outline" data-size="sm" style="cursor:pointer;position:relative">${App.icon('Upload', 12)} Pilih berkas<input type="file" accept=".csv,.xlsx" data-source-file style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer" aria-label="Pilih berkas CSV atau XLSX"></label>
      <span style="font-size:11px;color:var(--text-300)">atau seret berkas CSV/XLSX ke sini · maks. 50 MB</span>
    </div>`;
    return h`<div style="grid-column:1/-1">${ui.field({ label: 'Berkas', required: !wiz.editing, span: 1, hint: 'CSV atau XLSX, maks. 50 MB. Baris pertama dianggap judul kolom. Setiap unggahan menjadi versi baru; versi lama tersimpan untuk rollback.', control: h`${existing}${drop}${preview}` })}</div>`;
  }

  function gsheetStepHtml(wiz) {
    var f = wiz.form, S = sg();
    if (!S) return '';
    var isOauth = f.gsheetAuth === 'oauth';
    return h`<div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
      ${ui.field({ label: 'URL atau ID spreadsheet', required: true, span: 1, hint: 'Tempel tautan Google Sheets atau ID spreadsheet. Daftar tab dan kolom dibaca lewat Google Sheets API v4.', control: h`<input data-source-field="wiz-gsheetUrl" value="${f.gsheetUrl || ''}" placeholder="https://docs.google.com/spreadsheets/d/…" class="input" autocomplete="off">` })}
      ${ui.field({ label: 'Metode akses', required: true, span: 1, hint: isOauth ? 'Izin baca atas nama akun Google pengguna (scope spreadsheets.readonly).' : 'Akun layanan milik platform membaca spreadsheet yang dibagikan kepadanya.', control: h`<select data-source-field="wiz-gsheetAuth" class="select">${S.accessModes().map(function (x) { return h`<option value="${x[0]}"${(f.gsheetAuth === 'oauth' ? 'oauth' : 'service-account') === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
      ${isOauth
        ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Setelah disimpan, pengguna diminta memberi izin baca Google Sheets (spreadsheets.readonly). Token OAuth disimpan di server, tidak masuk objek sumber.' })}</div>`
        : ui.field({ label: 'Email akun layanan', span: 1, hint: 'Bagikan spreadsheet ke email ini sebagai Viewer (hanya baca).', control: h`<input class="input" value="${S.serviceAccount()}" readonly aria-label="Email akun layanan Google" style="font-family:var(--font-mono);font-size:11px">` })}
    </div>`;
  }

  function restStepHtml(wiz) {
    var f = wiz.form, S = sr();
    if (!S) return '';
    var mode = f.restAuthMode === 'bearer' ? 'bearer' : 'api-key';
    var pag = S.paginationModes().some(function (x) { return x[0] === f.restPagination; }) ? f.restPagination : 'page';
    return h`<div style="grid-column:1/-1">
      <div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', body: 'Simulasi read-only: tidak ada request HTTP nyata, kredensial dummy tidak disimpan atau dicatat, dan data contoh tidak masuk DB ESTHINK.' })}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
        ${ui.field({ label: 'Endpoint HTTPS (GET)', required: true, span: 1, hint: 'Hanya URL HTTPS metode GET. Parameter ditulis terpisah di bawah.', control: h`<input data-source-field="wiz-restUrl" value="${f.restUrl || ''}" placeholder="https://api.perusahaan.co.id/v1/orders" class="input" autocomplete="off">` })}
        ${ui.field({ label: 'Metode autentikasi', required: true, span: 1, hint: 'Kredensial dummy hanya untuk simulasi.', control: h`<select data-source-field="wiz-restAuthMode" class="select">${S.authModes().map(function (x) { return h`<option value="${x[0]}"${mode === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
        ${mode === 'api-key' ? h`
          ${ui.field({ label: 'Header API Key', required: true, span: 1, hint: 'Nama header yang membawa kunci, mis. X-API-Key.', control: h`<input data-source-field="wiz-restHeader" value="${f.restHeader || ''}" placeholder="X-API-Key" class="input" autocomplete="off">` })}
          ${ui.field({ label: 'API Key (dummy)', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak masuk objek sumber.', control: h`<input type="password" data-source-field="wiz-restSecret" value="${f.restSecret || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
        ` : ui.field({ label: 'Bearer token (dummy)', required: true, span: 1, hint: 'Dikirim sebagai Authorization: Bearer <token> pada implementasi nyata nanti; dikosongkan saat ditutup atau disimpan.', control: h`<input type="password" data-source-field="wiz-restSecret" value="${f.restSecret || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
        ${ui.field({ label: 'Parameter kueri', span: 1, hint: 'Satu parameter per baris: nama=nilai. Nilai yang tampak rahasia tidak disimpan.', control: h`<textarea rows="2" data-source-field="wiz-restParams" class="textarea" style="resize:vertical">${f.restParams || ''}</textarea>` })}
        ${ui.field({ label: 'Header permintaan', span: 1, hint: 'Satu header per baris: nama=nilai. Header sensitif seperti Authorization dan Cookie tidak disimpan.', control: h`<textarea rows="2" data-source-field="wiz-restHeaders" class="textarea" style="resize:vertical">${f.restHeaders || ''}</textarea>` })}
        ${ui.field({ label: 'Paginasi', required: true, span: 1, control: h`<select data-source-field="wiz-restPagination" class="select">${S.paginationModes().map(function (x) { return h`<option value="${x[0]}"${pag === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
        ${pag !== 'none' ? ui.field({ label: pag === 'cursor' ? 'Parameter cursor' : 'Parameter halaman/offset', required: true, span: 1, control: h`<input data-source-field="wiz-restPageParam" value="${f.restPageParam || ''}" placeholder="${pag === 'cursor' ? 'cursor' : pag === 'offset' ? 'offset' : 'page'}" class="input" autocomplete="off">` }) : ''}
        ${pag !== 'none' ? ui.field({ label: pag === 'cursor' ? 'Parameter ukuran (opsional)' : 'Parameter ukuran halaman', span: 1, control: h`<input data-source-field="wiz-restSizeParam" value="${f.restSizeParam || ''}" placeholder="${pag === 'offset' ? 'limit' : 'per_page'}" class="input" autocomplete="off">` }) : ''}
        ${pag !== 'none' ? ui.field({ label: 'Ukuran halaman', required: true, span: 1, control: h`<input data-source-field="wiz-restPageSize" value="${f.restPageSize || ''}" placeholder="100" class="input" inputmode="numeric">` }) : ''}
      </div>
    </div>`;
  }

  function restPreviewStateHtml(wiz) {
    var f = wiz.form, S = sr();
    if (!S) return '';
    if (wiz.restFetch === 'loading') {
      return h`<div role="status" data-wiz-rest-loading style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);min-height:60px">${App.icon('Loader2', 14)} Memuat pratinjau JSON dari endpoint HTTPS GET (simulasi)…</div>`;
    }
    if (wiz.restFetch === 'empty') {
      return h`<div role="status" data-wiz-rest-empty>${ui.inlineNotice({ tone: 'warn', body: wiz.restError || 'Respons kosong.' })}<div style="margin-top:8px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-rest-preview">${App.icon('RefreshCw', 12)} Muat ulang pratinjau</button></div></div>`;
    }
    if (wiz.restFetch === 'error') {
      return h`<div role="alert" data-wiz-rest-error data-rest-error="${f.restPreviewSim === 'cors' ? 'cors' : 'other'}">${ui.inlineNotice({ tone: 'down', body: wiz.restError || 'Gagal memuat pratinjau.' })}<div style="margin-top:8px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-rest-preview">${App.icon('RefreshCw', 12)} Muat ulang pratinjau</button></div></div>`;
    }
    if (wiz.restFetch === 'ready' && wiz.restKey !== restConfigKey(f)) {
      return h`<div role="status" data-wiz-rest-loading style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);min-height:60px">${App.icon('Loader2', 14)} Konfigurasi berubah — memuat ulang pratinjau JSON (simulasi)…</div>`;
    }
    if (wiz.restFetch !== 'ready') return '';
    var map = wiz.restMap || (wiz.restMap = S.defaultMapping());
    var records = S.sampleRecords();
    var sampleFirst = records[0] || {};
    var err = S.mappingError(map);
    var ptable = S.previewTable(map);
    var pretty = JSON.stringify(S.previewResponse(), null, 2);
    return h`<div data-wiz-rest-ready style="display:grid;gap:12px">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;align-items:start">
        <div data-wiz-rest-preview>
          <div style="font-size:12px;font-weight:600;margin-bottom:4px">Pratinjau JSON (simulasi)</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Root data: <span style="font-family:var(--font-mono)">${f.restRoot || S.root()}</span> · ${records.length} baris contoh · paginasi ${S.paginationLabel(f.restPagination)}</div>
          <pre style="max-height:260px;overflow:auto;margin:0;padding:8px 10px;border:1px solid var(--border-dim);border-radius:6px;background:var(--bg-overlay);font-family:var(--font-mono);font-size:10.5px;line-height:1.5">${pretty}</pre>
        </div>
        <div>
          <div style="font-size:12px;font-weight:600;margin-bottom:4px">Pemetaan kolom</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Centang field yang dipakai, lalu atur nama kolom dan tipe datanya.</div>
          <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px">
            <table class="table dtable" data-wiz-rest-mapping>
              <thead><tr><th>Pakai</th><th>Field JSON</th><th>Kolom</th><th>Tipe</th><th>Contoh</th></tr></thead>
              <tbody>${map.map(function (item, i) {
                var sampleVal = S.valueAt(sampleFirst, item.path);
                var shown = sampleVal == null ? '—' : String(sampleVal);
                return h`<tr data-rest-map-row="${i}">
                  <td><input type="checkbox" data-rest-map-include="${i}"${item.include !== false ? ' checked' : ''} aria-label="Pakai field ${item.path}" style="width:16px;height:16px"></td>
                  <td style="font-family:var(--font-mono);font-size:11px;overflow-wrap:anywhere">${item.path}</td>
                  <td><input class="input" data-rest-map-name="${i}" value="${item.name || ''}" aria-label="Nama kolom ${item.path}" style="padding:4px 8px;min-width:100px"></td>
                  <td><select class="select" data-rest-map-type="${i}" aria-label="Tipe kolom ${item.path}" style="padding:4px 24px 4px 8px;min-width:90px">${B0.COLUMN_TYPES.map(function (t) { return h`<option value="${t[0]}"${(item.type || 'text') === t[0] ? ' selected' : ''}>${t[1]}</option>`; })}</select></td>
                  <td style="font-size:10.5px;color:var(--text-300);overflow-wrap:anywhere">${shown}</td>
                </tr>`;
              })}</tbody>
            </table>
          </div>
          <div role="alert" data-wiz-rest-map-error style="margin-top:6px;font-size:11.5px;color:var(--down);display:${err ? 'block' : 'none'}">${err}</div>
        </div>
      </div>
      <div data-wiz-rest-table>
        <div style="font-size:12px;font-weight:600;margin-bottom:4px">Pratinjau tabel dari JSON</div>
        <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">${ptable.columns.length} kolom · ${ptable.rows.length} baris contoh · tipe dari pemetaan</div>
        <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px">
          <table class="table dtable"><thead><tr>${ptable.columns.map(function (c) { return h`<th>${c.name}<div style="font-size:9.5px;font-weight:400;opacity:.7">${c.type}</div></th>`; })}</tr></thead>
          <tbody>${ptable.rows.slice(0, 6).map(function (row) { return h`<tr>${ptable.columns.map(function (c) { return h`<td style="font-size:11.5px;font-family:${c.type === 'number' ? 'var(--font-mono)' : 'inherit'}">${String(row[c.name] == null ? '' : row[c.name])}</td>`; })}</tr>`; })}</tbody></table>
        </div>
      </div>
    </div>`;
  }

  function restPreviewHtml(wiz) {
    var f = wiz.form, S = sr();
    if (!S) return '';
    var options = S.previewOptions ? S.previewOptions() : [['ok', 'Berhasil']];
    var sim = options.some(function (x) { return x[0] === (f.restPreviewSim || 'ok'); }) ? (f.restPreviewSim || 'ok') : 'ok';
    return h`<div data-wiz-rest-step style="display:grid;gap:12px">
      <div>${ui.inlineNotice({ tone: 'info', body: 'Pratinjau JSON dan pemetaan kolom memakai data contoh simulasi. Tidak ada request nyata ke endpoint; CORS ditampilkan sebagai simulasi.' })}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
        ${ui.field({ label: 'Nama tabel', required: true, span: 1, hint: 'Dipakai sebagai nama tabel sumber di pipeline, Question, dan Model.', control: h`<input data-source-field="wiz-restTable" value="${f.restTable || ''}" placeholder="orders" class="input" autocomplete="off">` })}
        ${ui.field({ label: 'Simulasikan hasil pratinjau', required: true, span: 1, hint: 'Memilih kondisi untuk menguji state loading, kosong, error, dan CORS.', control: h`<select data-source-field="wiz-restPreviewSim" class="select">${options.map(function (x) { return h`<option value="${x[0]}"${sim === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-rest-preview">${App.icon('RefreshCw', 12)} Muat ulang pratinjau</button>
        <span style="font-size:11px;color:var(--text-300);overflow-wrap:anywhere">${f.restUrl || ''}</span>
      </div>
      ${restPreviewStateHtml(wiz)}
    </div>`;
  }

  function wizardBody(wiz, B) {
    var f = wiz.form;
    var c = (B && B.BI_CONNECTORS || []).filter(function (x) { return x.key === wiz.connector; })[0] || null;
    var isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt', isGsheet = wiz.connector === 'gsheet', isDb = isDbConnector(wiz.connector), isApi = wiz.connector === 'api';
    var bar = stepsBar(stepNo(wiz), stepNames(wiz)), target = isTarget(wiz);

    if (wiz.step === 1) {
      var groupKey = isDbType(wiz.connector) ? 'database' : wiz.connector;
      var cards = catalogEntries(B).filter(function (x) { return !x.builtin; }).map(function (x) {
        var soon = x.status === 'soon', locked = wiz.editing && x.key !== groupKey, off = soon || locked;
        var on = x.key === (isDbType(wiz.connector) ? 'database' : wiz.connector);
        return h`<button type="button" data-source-act="wiz-connector" data-connector="${x.key}" aria-pressed="${on ? 'true' : 'false'}"${off ? ' disabled' : ''} class="card px-[10px] py-[10px]" style="text-align:left;cursor:${off ? 'not-allowed' : 'pointer'};opacity:${off ? .5 : 1};outline:${on ? '2px solid var(--cyan)' : 'none'}"><b style="font-size:12.5px">${x.name}</b><div style="font-size:11px;color:var(--text-300)">${soon ? 'Menyusul' : locked ? 'Jenis sumber terkunci saat mengubah' : x.group}</div></button>`;
      });
      return h`${bar}${wiz.editing ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', body: 'Mode edit: jenis sumber dikunci agar tabel, dependensi, dan pemetaan yang sudah ada tidak berubah.' })}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">${cards}</div>`;
    }

    if (wiz.step === 2) {
      var isMssql = wiz.connector === 'mssql';
      var sshBits = '';
      if (isDb) {
        sshBits = h`
          ${checkRow('ssh', 'Hubungkan lewat SSH tunnel', 'Pakai bastion / SSH tunnel', f.ssh)}
          ${f.ssh ? h`
            ${ui.field({ label: 'Host bastion', required: true, span: 1, control: h`<input data-source-field="wiz-sshHost" value="${f.sshHost || ''}" placeholder="bastion.perusahaan.co.id" class="input" autocomplete="off">` })}
            ${ui.field({ label: 'Port SSH', span: 1, hint: 'Opsional. Bawaan 22 bila dikosongkan.', control: h`<input data-source-field="wiz-sshPort" value="${f.sshPort || ''}" placeholder="22" class="input" inputmode="numeric">` })}
            ${ui.field({ label: 'Pengguna SSH', required: true, span: 1, control: h`<input data-source-field="wiz-sshUser" value="${f.sshUser || ''}" placeholder="svc_tunnel" class="input" autocomplete="off">` })}
            ${ui.field({ label: 'Metode SSH', span: 1, control: h`<select data-source-field="wiz-sshAuth" class="select"><option value="key"${f.sshAuth === 'key' ? ' selected' : ''}>Kunci privat</option><option value="password"${f.sshAuth === 'password' ? ' selected' : ''}>Kata sandi</option></select>` })}
            ${ui.field({ label: f.sshAuth === 'password' ? 'Kata sandi SSH' : 'Kunci privat', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak masuk objek ' + (target ? 'tujuan' : 'sumber') + '.', control: h`<input type="password" data-source-field="wiz-sshSecret" value="${f.sshSecret || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
            ${f.sshAuth === 'key' ? ui.field({ label: 'Passphrase kunci privat SSH', span: 1, hint: 'Opsional. Dikosongkan saat wizard ditutup atau disimpan.', control: h`<input type="password" data-source-field="wiz-sshPassphrase" value="${f.sshPassphrase || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` }) : ''}
            ${ui.field({ label: 'SSH known hosts', span: 1, hint: 'Opsional. Tempel isi berkas known_hosts.', control: h`<textarea rows="2" data-source-field="wiz-sshKnownHosts" class="textarea" style="resize:vertical" placeholder="host.example.com ssh-ed25519 AAAA…">${f.sshKnownHosts || ''}</textarea>` })}
          ` : ''}`;
      }
      var roleBits = isDb && wiz.connector !== 'postgres' ? ui.field({ label: isMssql ? 'Pengguna impersonation default' : 'Peran (opsional, diperlukan untuk impersonation koneksi)', span: 1, hint: isMssql ? 'Pengguna untuk menjalankan kueri sistem bila pengguna koneksi tidak dapat di-impersonate.' : 'Menimpa peran bawaan pengguna database.', control: h`<input data-source-field="wiz-dbRole" value="${f.dbRole || ''}" placeholder="user" class="input" autocomplete="off">` }) : '';
      var schemaFilterBits = isDb && !target && (wiz.connector === 'postgres' || isMssql) ? ui.field({ label: 'Skema (filter skema)', span: 1, hint: wiz.connector === 'postgres' ? 'Opsional. Batasi skema yang dibaca saat memilih tabel; pisahkan dengan koma. Kosongkan untuk semua skema.' : 'Opsional. Pisahkan dengan koma; kosongkan untuk semua skema.', control: h`<input data-source-field="wiz-schemaFilter" value="${f.schemaFilter || ''}" placeholder="${isMssql ? 'dbo' : 'public'}" class="input" autocomplete="off">` }) : '';

      var authBits = '';
      if (isDb) {
        if (isMssql) {
          var showSql = f.authMode === 'sql', showSp = f.authMode === 'ad-service-principal', showCert = f.authMode === 'ad-service-principal-certificate', showMi = f.authMode === 'ad-managed-identity';
          authBits = h`
            ${ui.field({ label: 'Nama instance database', span: 1, hint: 'Opsional. Kosongkan untuk instance bawaan.', control: h`<input data-source-field="wiz-instance" value="${f.instance || ''}" placeholder="N/A" class="input" autocomplete="off">` })}
            ${ui.field({ label: 'Metode autentikasi', required: true, span: 1, control: h`<select data-source-field="wiz-authMode" class="select">${W0.MSSQL_AUTH_MODES.map(function (x) { return h`<option value="${x[0]}"${f.authMode === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
            ${showSql ? h`
              ${ui.field({ label: target ? 'Pengguna (izin tulis)' : 'Pengguna (read-only)', required: true, span: 1, control: h`<input data-source-field="wiz-user" value="${f.user || ''}" placeholder="${target ? 'svc_writer' : 'svc_readonly'}" class="input" autocomplete="off">` })}
              ${ui.field({ label: 'Kata sandi', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak pernah ditampilkan lagi.', control: h`<input type="password" data-source-field="wiz-pass" value="${f.pass || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
            ` : ''}
            ${showSp || showCert ? ui.field({ label: 'Client ID', required: true, span: 1, hint: 'ID aplikasi (client) Entra service principal.', control: h`<input data-source-field="wiz-adClientId" value="${f.adClientId || ''}" placeholder="00000000-0000-0000-0000-000000000000" class="input" autocomplete="off">` }) : ''}
            ${showSp ? ui.field({ label: 'Client secret', required: true, span: 1, control: h`<input type="password" data-source-field="wiz-adClientSecret" value="${f.adClientSecret || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` }) : ''}
            ${showCert ? h`
              ${ui.field({ label: 'Sertifikat klien', required: true, span: 1, hint: 'Sertifikat service principal Microsoft Entra.', control: h`<textarea rows="2" data-source-field="wiz-adClientCert" class="textarea" style="resize:vertical">${f.adClientCert || ''}</textarea>` })}
              ${ui.field({ label: 'Kata sandi sertifikat', span: 1, control: h`<input type="password" data-source-field="wiz-adClientCertPassword" value="${f.adClientCertPassword || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
              ${ui.field({ label: 'Kunci klien', span: 1, hint: 'Hanya diperlukan jika kunci privat berada di berkas terpisah dari sertifikat.', control: h`<textarea rows="2" data-source-field="wiz-adClientKey" class="textarea" style="resize:vertical">${f.adClientKey || ''}</textarea>` })}
              ${ui.field({ label: 'Kata sandi kunci klien', span: 1, control: h`<input type="password" data-source-field="wiz-adClientKeyPassword" value="${f.adClientKeyPassword || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
            ` : ''}
            ${showMi ? ui.field({ label: 'Managed identity client ID', span: 1, hint: 'Opsional. Isi untuk managed identity milik pengguna; kosongkan untuk identity bawaan host.', control: h`<input data-source-field="wiz-adManagedIdentityClientId" value="${f.adManagedIdentityClientId || ''}" placeholder="00000000-0000-0000-0000-000000000000" class="input" autocomplete="off">` }) : ''}
          `;
        } else {
          var providers = authProviderOptions(wiz.connector);
          authBits = h`
            ${ui.field({ label: target ? 'Pengguna (izin tulis)' : 'Pengguna (read-only)', required: true, span: 1, control: h`<input data-source-field="wiz-user" value="${f.user || ''}" placeholder="${target ? 'svc_writer' : 'svc_readonly'}" class="input" autocomplete="off">` })}
            ${checkRow('useAuthProvider', 'Penyedia autentikasi', 'Pakai penyedia autentikasi (tanpa kata sandi database)', f.useAuthProvider)}
            ${f.useAuthProvider ? h`
              ${ui.field({ label: 'Penyedia autentikasi', required: true, span: 1, control: h`<select data-source-field="wiz-authProvider" class="select">${providers.map(function (x) { return h`<option value="${x[0]}"${f.authProvider === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
              ${f.authProvider === 'azure-managed-identity' ? ui.field({ label: 'Client ID', required: true, span: 1, control: h`<input data-source-field="wiz-azureClientId" value="${f.azureClientId || ''}" placeholder="00000000-0000-0000-0000-000000000000" class="input" autocomplete="off">` }) : ''}
              ${f.authProvider === 'oauth' ? h`
                ${ui.field({ label: 'Auth token URL', required: true, span: 1, control: h`<input data-source-field="wiz-oauthTokenUrl" value="${f.oauthTokenUrl || ''}" placeholder="https://auth.perusahaan.co.id/token" class="input" autocomplete="off">` })}
                ${ui.field({ label: 'Header permintaan token (JSON map)', span: 1, control: h`<input data-source-field="wiz-oauthTokenHeaders" value="${f.oauthTokenHeaders || ''}" placeholder='{"Authorization":"Bearer …"}' class="input" autocomplete="off">` })}
              ` : ''}
            ` : ui.field({ label: 'Kata sandi', required: true, span: 1, hint: 'Dikosongkan saat wizard ditutup atau disimpan; tidak pernah ditampilkan lagi.', control: h`<input type="password" data-source-field="wiz-pass" value="${f.pass || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
          `;
        }
      }

      var sslBits = '';
      if (isDb) {
        sslBits = h`
          ${checkRow('ssl', 'Gunakan koneksi aman (SSL)', 'Aktifkan SSL/TLS untuk koneksi database', f.ssl)}
          ${f.ssl ? h`
            ${wiz.connector === 'postgres' ? h`
              ${ui.field({ label: 'Mode SSL', span: 1, control: h`<select data-source-field="wiz-sslMode" class="select">${W0.SSL_MODES.map(function (x) { return h`<option value="${x[0]}"${f.sslMode === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
              ${(f.sslMode === 'verify-ca' || f.sslMode === 'verify-full') ? ui.field({ label: 'Sertifikat root SSL (PEM)', span: 1, control: h`<textarea rows="2" data-source-field="wiz-sslRootCert" class="textarea" style="resize:vertical">${f.sslRootCert || ''}</textarea>` }) : ''}
              ${checkRow('sslUseClientAuth', 'Autentikasi sertifikat klien', 'Gunakan sertifikat klien untuk autentikasi', f.sslUseClientAuth)}
              ${f.sslUseClientAuth ? h`
                ${ui.field({ label: 'Sertifikat klien SSL (PEM)', span: 1, control: h`<textarea rows="2" data-source-field="wiz-sslClientCert" class="textarea" style="resize:vertical">${f.sslClientCert || ''}</textarea>` })}
                ${ui.field({ label: 'Kunci klien SSL (PKCS-8/DER)', span: 1, control: h`<textarea rows="2" data-source-field="wiz-sslKey" class="textarea" style="resize:vertical">${f.sslKey || ''}</textarea>` })}
                ${ui.field({ label: 'Kata sandi kunci klien SSL', span: 1, control: h`<input type="password" data-source-field="wiz-sslKeyPassword" value="${f.sslKeyPassword || ''}" placeholder="${wiz.editing ? 'Tidak disimpan — isi ulang untuk uji' : '••••••••'}" class="input" autocomplete="off">` })}
              ` : ''}
            ` : ''}
            ${wiz.connector === 'mysql' ? ui.field({ label: 'Rantai sertifikat SSL server (PEM)', span: 1, control: h`<textarea rows="2" data-source-field="wiz-sslCert" class="textarea" style="resize:vertical">${f.sslCert || ''}</textarea>` }) : ''}
            ${isMssql ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'SQL Server selalu memakai enkripsi saat SSL aktif. Tambahkan trustServerCertificate=false di opsi JDBC tambahan untuk memverifikasi sertifikat.' })}</div>` : ''}
          ` : ''}`;
      }

      var advBits = '';
      if (isDb) {
        var advPlaceholder = W0.ADVANCED_PLACEHOLDER[wiz.connector] || '';
        advBits = h`<details data-wiz-adv${f.advOpen ? ' open' : ''} style="grid-column:1/-1;margin:2px 0 10px">
          <summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--cyan);padding:8px 0;min-height:36px">Opsi lanjutan</summary>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
            ${ui.field({ label: 'Opsi sambungan JDBC tambahan', span: 1, hint: 'Contoh: ' + advPlaceholder, control: h`<input data-source-field="wiz-additionalOptions" value="${f.additionalOptions || ''}" placeholder="${advPlaceholder}" class="input" autocomplete="off">` })}
            ${!isMssql ? checkRow('jsonUnfolding', 'Uraikan kolom JSON', 'Izinkan pembukaan kolom JSON menjadi field', f.jsonUnfolding) : ''}
            ${checkRow('autoRunQueries', 'Jalankan ulang kueri', 'Jalankan ulang kueri untuk eksplorasi sederhana', f.autoRunQueries)}
            ${checkRow('controlScheduling', 'Atur jadwal sinkron', 'Atur sendiri kapan sinkron dan pemindaian berjalan', f.controlScheduling)}
            ${f.controlScheduling ? h`
              ${ui.field({ label: 'Sinkronisasi database', span: 1, control: h`<select data-source-field="wiz-metadataSyncSchedule" class="select">${B0.SYNC_OPTIONS.map(function (x) { return h`<option value="${x}"${f.metadataSyncSchedule === x ? ' selected' : ''}>${x}</option>`; })}</select>` })}
              ${ui.field({ label: 'Pemindaian nilai filter', span: 1, control: h`<select data-source-field="wiz-cacheFieldValuesSchedule" class="select">${B0.SYNC_OPTIONS.map(function (x) { return h`<option value="${x}"${f.cacheFieldValuesSchedule === x ? ' selected' : ''}>${x}</option>`; })}</select>` })}
            ` : ''}
            ${checkRow('refingerprint', 'Refingerprint tabel berkala', 'Pindai nilai field tambahan saat sinkron agar binning lebih akurat', f.refingerprint)}
          </div>
        </details>`;
      }

      var simOptions = isGsheet
        ? (sg() ? sg().testOptions() : [['ok', 'Berhasil']])
        : isApi ? (sr() ? sr().testOptions() : [['ok', 'Berhasil']])
          : (target ? TEST_SIM.concat([['nowrite', 'Tidak punya izin tulis']]) : TEST_SIM);
      var testBits = isDb || isGsheet || isApi ? h`
        <div style="grid-column:1/-1;display:flex;flex-direction:column;gap:8px">
          ${ui.field({ label: 'Simulasikan hasil tes', span: 1, control: h`<select data-source-field="wiz-sim" class="select">${simOptions.map(function (x) { return h`<option value="${x[0]}"${f.sim === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-source-act="wiz-test"${wiz.test === 'run' ? ' disabled' : ''}>${wiz.test === 'run' ? h`${App.icon('Loader2', 12)} Menguji…` : h`${App.icon('Lock', 12)} Tes koneksi`}</button>
            ${testResultHtml(wiz)}
          </div>
        </div>` : '';
      var editHint = wiz.editing && !isFile ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: isApi
        ? 'Mode edit REST (simulasi): konfigurasi lama dimuat tanpa kredensial. API Key/Bearer tidak disimpan dan tidak ditampilkan; isi ulang hanya untuk menguji koneksi.'
        : isGsheet
          ? 'Mode edit: konfigurasi lama dimuat. Token OAuth dan akun layanan tetap dikelola server, bukan di objek sumber.'
          : 'Mode edit: rahasia (kata sandi, kunci, token) tidak disimpan dan tidak ditampilkan. Kredensial tidak perlu diisi ulang kecuali ingin menguji koneksi.' })}</div>` : '';
      return h`${bar}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
        ${editHint}
        ${isDb ? h`<div style="grid-column:1/-1">${ui.field({ label: 'Jenis database', span: 1, control: h`<select data-source-field="wiz-dbType" class="select"${wiz.editing ? ' disabled' : ''}>${dbTypes(B).map(function (x) { return h`<option value="${x.key}"${wiz.connector === x.key ? ' selected' : ''}>${x.name}</option>`; })}${!target && !wiz.targetOnly && B0.DB_TYPE_SOON ? B0.DB_TYPE_SOON.map(function (x) { return h`<option value="${x.key}" disabled>${x.name} (Menyusul)</option>`; }) : ''}</select>` })}</div>` : ''}
        ${isDb && !wiz.targetOnly ? h`<div style="grid-column:1/-1">${ui.field({ label: 'Kegunaan', span: 1, control: h`<select data-source-field="wiz-role" class="select"${wiz.editing ? ' disabled' : ''} style="max-width:100%"><option value="source"${target ? '' : ' selected'}>Sumber (hanya baca)</option><option value="target"${target ? ' selected' : ''}>Tujuan (boleh ditulis, perlu persetujuan admin)</option></select>` })}</div>` : ''}
        ${ui.field({ label: target ? 'Nama tujuan' : 'Nama sumber', required: true, span: 1, control: h`<input data-source-field="wiz-name" value="${f.name || ''}" placeholder="${target ? 'mis. Gudang Data' : (c ? c.name : '') + (isApi ? ' · mis. Order Eksternal' : ' · mis. ERP Penjualan')}" class="input">` })}
        ${isEsopt ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Modul ESOPT berada di platform yang sama, jadi tidak perlu kredensial. Hak akses mengikuti lisensi modul tenant.' })}</div>` : ''}
        ${isFile ? fileStepHtml(wiz) : ''}
        ${isGsheet ? gsheetStepHtml(wiz) : ''}
        ${isApi ? restStepHtml(wiz) : ''}
        ${isDb ? h`
          ${ui.field({ label: 'Host', required: true, span: 1, control: h`<input data-source-field="wiz-host" value="${f.host || ''}" placeholder="db.perusahaan.co.id" class="input" autocomplete="off">` })}
          ${ui.field({ label: 'Port', required: !isMssql, span: 1, hint: isMssql ? 'Kosongkan untuk dynamic port; port standar 1433.' : '', control: h`<input data-source-field="wiz-port" value="${f.port || ''}" placeholder="${DEFAULT_PORT[wiz.connector] || DEFAULT_PORT.postgres}" class="input" inputmode="numeric">` })}
          ${ui.field({ label: 'Nama database', required: true, span: 1, control: h`<input data-source-field="wiz-db" value="${f.db || ''}" placeholder="nama_db" class="input" autocomplete="off">` })}
          ${roleBits}
          ${schemaFilterBits}
          ${authBits}
          ${sslBits}
          ${sshBits}
          ${testBits}
          ${advBits}
        ` : ''}
        ${isDb ? '' : testBits}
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
      if (wiz.connector === 'api') return h`${bar}${restPreviewHtml(wiz)}`;
      if (wiz.connector === 'postgres') {
        if (wiz.schemaLoad !== 'done') {
          return h`${bar}<div role="status" data-wiz-schema-loading style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);min-height:60px">${App.icon('Loader2', 14)} Membaca skema dan tabel dari database…</div>`;
        }
        var schemas = wiz.schemas || [];
        if (!schemas.length) {
          return h`${bar}<div data-wiz-schema-empty>${ui.inlineNotice({ tone: 'warn', body: 'Tidak ada skema yang cocok dengan filter skema "' + String(f.schemaFilter || '').trim() + '". Kembali ke langkah Koneksi untuk memperbaiki filter atau kosongkan filter agar semua skema dibaca.' })}</div>`;
        }
        var allKnown = schemaTableList(schemas), totalTables = allKnown.length;
        var scopeBtn = function (key, label) {
          var on = wiz.schemaScope === key;
          return h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-act="wiz-scope" data-scope="${key}" aria-pressed="${on ? 'true' : 'false'}" style="border:1px solid var(--border-base);background:${on ? 'rgba(88,33,182,.10)' : 'transparent'};color:${on ? 'var(--cyan)' : 'var(--text-200)'};font-weight:${on ? 700 : 500}">${label}</button>`;
        };
        var head = h`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px">
          <div style="font-size:12px;color:var(--text-300)">${schemas.length} skema · ${totalTables} tabel terbaca dari database.</div>
          <div role="group" aria-label="Cakupan skema" style="display:flex;gap:6px;flex-wrap:wrap">${scopeBtn('all', 'Semua skema')}${scopeBtn('selected', 'Pilih tabel')}</div>
        </div>`;
        if (wiz.schemaScope === 'all') {
          return h`${bar}${head}<div data-wiz-schema-all>
            <div style="display:grid;gap:6px;margin-bottom:10px">${schemas.map(function (sc) {
              return h`<div style="border:1px solid var(--border-dim);border-radius:8px;padding:8px 10px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-family:var(--font-mono);font-size:12px">${sc.name}</b><span style="font-size:11px;color:var(--text-300)">${sc.tables.length} tabel</span></div>
                <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);overflow-wrap:anywhere;margin-top:3px">${sc.tables.map(function (t) { return t.slice(sc.name.length + 1); }).join(', ')}</div>
              </div>`;
            })}</div>
            <div style="font-size:12px;color:var(--text-300)">Semua ${totalTables} tabel dari ${schemas.length} skema akan dipakai. Kolom dan tipe data terbaca otomatis.</div>
          </div>`;
        }
        var pgExtra = extraSavedTables(wiz, allKnown);
        var pgExtraHtml = pgExtra.length ? h`<div data-wiz-schema-extra style="border:1px solid var(--border-dim);border-radius:8px;padding:8px 10px;margin-top:8px">
          <div style="font-size:11px;color:var(--text-300);margin-bottom:4px">Tabel tersimpan pada sumber ini</div>
          ${pgExtra.map(function (t) {
            var on = f.tables.indexOf(t) >= 0;
            return h`<label style="display:flex;gap:8px;align-items:center;padding:6px 4px;font-size:12px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono);overflow-wrap:anywhere">${t}</span></label>`;
          })}
        </div>` : '';
        return h`${bar}${head}<div data-wiz-schema-selected>
          <div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Centang skema untuk memilih semua tabelnya, atau centang tabel tertentu. Kolom dan tipe data terbaca otomatis.</div>
          ${schemas.map(function (sc) {
            return h`<div data-wiz-schema-group="${sc.name}" style="border-bottom:1px solid var(--border-dim);padding:6px 0 8px;margin-bottom:4px">
              <label style="display:flex;gap:8px;align-items:center;min-height:36px;font-size:12.5px;font-weight:600"><input type="checkbox" data-source-schema-all="${sc.name}" class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${sc.name}</span><span style="font-weight:400;font-size:11px;color:var(--text-300)">${sc.tables.length} tabel</span></label>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0 8px;padding-left:24px">${sc.tables.map(function (t) {
                var on = f.tables.indexOf(t) >= 0;
                return h`<label style="display:flex;gap:8px;align-items:center;padding:6px 4px;font-size:12px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono);overflow-wrap:anywhere">${t.slice(sc.name.length + 1)}</span></label>`;
              })}</div>
            </div>`;
          })}
          ${pgExtraHtml}
        </div>`;
      }
      if (wiz.connector === 'gsheet') {
        if (wiz.tabsLoad !== 'done') {
          return h`${bar}<div role="status" data-wiz-tabs-loading style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);min-height:60px">${App.icon('Loader2', 14)} Membaca tab dan kolom dari Google Sheets…</div>`;
        }
        var gTabs = wiz.tabs || [];
        if (!gTabs.length) {
          return h`${bar}<div data-wiz-tabs-empty>${ui.inlineNotice({ tone: 'warn', body: 'Spreadsheet ini tidak memiliki tab yang bisa dibaca. Periksa izin berbagi lalu kembali ke langkah Koneksi.' })}</div>`;
        }
        var gTotal = gTabs.reduce(function (acc, t) { return acc + (Number(t.rows) || 0); }, 0);
        var gExtra = extraSavedTables(wiz, gTabs.map(function (t) { return t.name; }));
        return h`${bar}<div data-wiz-gsheet-tabs>
          <div style="font-size:12px;color:var(--text-300);margin-bottom:8px"><b>${wiz.gsheetTitle || 'Spreadsheet Google'}</b> · ${gTabs.length} tab · ${gTotal.toLocaleString('id-ID')} baris. Pilih tab yang akan dipakai; baris pertama tiap tab dianggap judul kolom.</div>
          ${gTabs.map(function (tab) {
            var on = f.tables.indexOf(tab.name) >= 0;
            return h`<label style="display:flex;gap:8px;align-items:flex-start;padding:8px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px">
              <input type="checkbox" data-source-table="${tab.name}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none;margin-top:2px">
              <span><span style="font-family:var(--font-mono);font-weight:600">${tab.name}</span><span style="display:block;font-size:11px;color:var(--text-300)">${Number(tab.rows || 0).toLocaleString('id-ID')} baris · ${Number(tab.cols || 0)} kolom · ${(tab.headers || []).join(', ')}</span></span>
            </label>`;
          })}
          ${gExtra.map(function (t) {
            var on = f.tables.indexOf(t) >= 0;
            return h`<label style="display:flex;gap:8px;align-items:flex-start;padding:8px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px">
              <input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none;margin-top:2px">
              <span><span style="font-family:var(--font-mono);font-weight:600">${t}</span><span style="display:block;font-size:11px;color:var(--text-300)">Tab tersimpan pada sumber ini</span></span>
            </label>`;
          })}
        </div>`;
      }
      if (wiz.connector === 'file') {
        var upData = wiz.upload && wiz.upload.status === 'done' ? wiz.upload.data : null;
        if (!upData) {
          if (!wiz.editing) return h`${bar}<div>${ui.inlineNotice({ tone: 'warn', body: 'Unggah berkas terlebih dahulu di langkah Koneksi.' })}</div>`;
          var savedTables = (wiz.form.tables || []).length ? wiz.form.tables : (wiz.origTables || []);
          return h`${bar}<div data-wiz-file-existing-tables><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Tabel dari berkas yang sudah tersimpan. Kolom dan tipe data mengikuti versi aktif.</div>
            ${savedTables.map(function (t) {
              var on = f.tables.indexOf(t) >= 0;
              return h`<label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${t}</span></label>`;
            })}</div>`;
        }
        var ftable = sf().tableNameFor(upData);
        if (wiz.editing) {
          var fileKept = (wiz.origTables && wiz.origTables.length ? wiz.origTables : (f.tables || [ftable]));
          return h`${bar}<div><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Versi baru akan ditambahkan ke sumber ini. Tabel sumber tetap memakai nama yang sudah ada agar dependensi aman.</div>
            ${fileKept.map(function (t) {
              var on = f.tables.indexOf(t) >= 0;
              return h`<label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${t}</span><span style="font-size:11px;color:var(--text-300)">${upData.valid.length.toLocaleString('id-ID')} baris valid di versi baru</span></label>`;
            })}</div>`;
        }
        var fOn = f.tables.indexOf(ftable) >= 0;
        return h`${bar}<div><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Sheet atau tabel yang terbaca dari berkas. Kolom dan tipe data terbaca otomatis.</div>
          <label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${ftable}"${fOn ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${ftable}</span><span style="font-size:11px;color:var(--text-300)">${upData.valid.length.toLocaleString('id-ID')} baris valid</span></label></div>`;
      }
      var knownTables = CANDIDATE_TABLES[wiz.connector] || [];
      var rows = knownTables.concat(extraSavedTables(wiz, knownTables)).map(function (t) {
        var on = f.tables.indexOf(t) >= 0, extra = knownTables.indexOf(t) < 0;
        return h`<label style="display:flex;gap:8px;align-items:center;padding:7px 4px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-source-table="${t}"${on ? ' checked' : ''} class="input" style="width:16px;height:16px;flex:none"><span style="font-family:var(--font-mono)">${t}</span>${extra ? h`<span style="font-size:11px;color:var(--text-300)">Tabel tersimpan</span>` : ''}</label>`;
      });
      return h`${bar}<div><div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih tabel atau sheet yang akan dipakai. Kolom dan tipe data terbaca otomatis.</div>${rows}</div>`;
    }

    var allowed = isDb ? ['Live', 'Terjadwal', 'Manual'] : ['Terjadwal', 'Manual'];
    var modeLabel = { Live: 'Live + cache', Terjadwal: 'Terjadwal', Manual: 'Manual' };
    var modeField = ui.field({ label: 'Mode data', span: 1, control: h`<select data-source-field="wiz-mode" class="select">${allowed.map(function (m) { return h`<option value="${m}"${f.mode === m ? ' selected' : ''}>${modeLabel[m]}</option>`; })}</select>` });
    var cacheField = f.mode === 'Live' ? ui.field({ label: 'Durasi cache', span: 1, control: h`<select data-source-field="wiz-cache" class="select">${CACHE_OPTIONS.map(function (x) { return h`<option value="${x[0]}"${Number(f.cacheSec) === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` }) : '';
    var freqField = f.mode === 'Terjadwal' ? ui.field({ label: 'Frekuensi', span: 1, control: h`<select data-source-field="wiz-freq" class="select">${B0.SYNC_OPTIONS.map(function (x) { return h`<option value="${x}"${f.freq === x ? ' selected' : ''}>${x}</option>`; })}</select>` }) : '';
    var manualNote = f.mode === 'Manual' ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: isApi ? 'Sinkron manual dipicu Org Admin dari tabel Sumber Data; tidak ada sinkron otomatis.' : 'Data dimuat manual oleh Org Admin; tidak ada sinkron otomatis.' })}</div>` : '';
    var syncNote = f.mode === 'Terjadwal' ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: 'Sinkron pertama berjalan setelah disimpan. Bila sinkron gagal 3 kali berturut-turut, Org Admin menerima notifikasi dan status sumber menjadi "Gagal".' })}</div>` : '';
    var saveErrorNote = wiz.saveError ? h`<div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'down', body: h`${wiz.saveError}` })}</div>` : '';
    return h`${bar}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">
      ${saveErrorNote}
      ${modeField}
      ${cacheField}
      ${freqField}
      ${manualNote}
      <div style="grid-column:1/-1">${ui.inlineNotice({ tone: 'info', body: isApi ? 'REST API adalah sumber simulasi read-only. Tidak ada request HTTP nyata, kredensial tidak disimpan, dan data contoh tidak masuk DB ESTHINK. Sinkron manual/terjadwal menjalankan pipeline ke ODS DB Analitik eksternal.' : isGsheet ? 'Google Sheets disinkronkan lewat Google Sheets API (values.batchGet). Kuota API dibagi per proyek Google Cloud; mode Live + cache hanya untuk sumber database.' : 'Mode Live + cache dan Terjadwal tersedia untuk sumber database. Editor SQL di Question hanya untuk peran Data Analyst dengan akses seluruh outlet.' })}</div>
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
    var title = wizardTitle(wiz);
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

  function dbOptions(wiz) {
    var f = wiz.form, c = wiz.connector;
    var o = {
      ssl: !!f.ssl,
      additionalOptions: String(f.additionalOptions || '').trim(),
      autoRunQueries: !!f.autoRunQueries,
      controlScheduling: !!f.controlScheduling,
      metadataSyncSchedule: f.metadataSyncSchedule,
      cacheFieldValuesSchedule: f.cacheFieldValuesSchedule,
      refingerprint: !!f.refingerprint
    };
    if (c === 'mssql') {
      o.instance = String(f.instance || '').trim();
      o.authMode = f.authMode;
      o.adClientId = String(f.adClientId || '').trim();
      o.adManagedIdentityClientId = String(f.adManagedIdentityClientId || '').trim();
    } else {
      o.useAuthProvider = !!f.useAuthProvider;
      if (o.useAuthProvider) o.authProvider = f.authProvider;
      o.jsonUnfolding = !!f.jsonUnfolding;
    }
    if (c === 'postgres') { o.sslMode = f.sslMode; o.sslUseClientAuth = !!f.sslUseClientAuth; }
    if (c !== 'postgres') o.role = String(f.dbRole || '').trim();
    if (c === 'postgres' || c === 'mssql') o.schemaFilter = String(f.schemaFilter || '').trim();
    return o;
  }

  function buildSource(wiz, B) {
    var f = wiz.form, orig = wiz.editing || null;
    var isFile = wiz.connector === 'file', isEsopt = wiz.connector === 'esopt', isGsheet = wiz.connector === 'gsheet', isDb = isDbConnector(wiz.connector), isApi = wiz.connector === 'api';
    var fileUp = isFile && wiz.upload && wiz.upload.status === 'done' ? wiz.upload.data : null;
    var fileVersion = null, fileUpdated = null;
    if (fileUp && sf()) {
      if (orig) {
        fileVersion = sf().makeVersion(fileUp, actorName(B), { id: sf().nextVersionId(orig.versions) });
        fileUpdated = sf().addVersion(orig, fileVersion);
      } else {
        fileVersion = sf().makeVersion(fileUp, actorName(B), { id: 'v1' });
      }
    }
    var tables = chosenTables(wiz);
    var gsheetTabs = isGsheet
      ? (wiz.tabs || []).filter(function (t) { return tables.indexOf(t.name) >= 0; }).map(function (t) {
        return { name: t.name, rows: Number(t.rows) || 0, cols: Number(t.cols) || 0, headers: (t.headers || []).slice() };
      })
      : [];
    var gsheetId = isGsheet && sg() ? sg().parseSpreadsheetId(f.gsheetUrl) || formSpreadsheetId(f) : '';
    var srcMode = isApi ? (f.mode === 'Manual' ? 'Manual' : 'Terjadwal') : f.mode;
    var src = orig ? Object.assign({}, orig) : {};
    src.id = orig ? orig.id : (B && B.uid ? B.uid('src') : ('src-' + Date.now()));
    src.connector = wiz.connector;
    src.name = String(f.name || '').trim();
    src.detail = isFile ? (fileVersion ? sf().sourceDetailOf(fileVersion) : (orig && orig.detail ? orig.detail : String(f.file || '').trim()))
      : isGsheet ? (sg() ? sg().sourceDetailOf(wiz.gsheetTitle || (orig && orig.spreadsheetTitle) || 'Google Sheets', gsheetTabs) : String(f.gsheetUrl || '').trim())
      : isApi ? (sr() ? sr().sourceDetail(f.restUrl) : String(f.restUrl || '').trim())
      : isEsopt ? 'Modul ESOPT tenant ini'
        : connDetail(f) + ' (read-only)';
    src.tables = tables;
    src.mode = srcMode;
    src.schedule = srcMode === 'Manual' ? (isGsheet || isApi ? 'Sinkron manual bila perlu' : 'Unggah ulang bila berubah') : srcMode === 'Live' ? 'Cache ' + cacheLabel(f.cacheSec) : f.freq;
    src.lastSync = orig && !fileVersion ? (orig.lastSync || '25 Nov 2026 14:36') : fileVersion ? fileVersion.uploadedAt : '25 Nov 2026 14:36';
    src.status = orig && orig.status ? orig.status : 'ok';
    src.owner = orig && orig.owner ? orig.owner : 'Org Admin';
    src.ssh = isDb && f.ssh ? {
      host: String(f.sshHost || '').trim(),
      port: parseInt(f.sshPort, 10) || 22,
      user: String(f.sshUser || '').trim(),
      auth: f.sshAuth === 'password' ? 'password' : 'key'
    } : null;
    src.sim = orig && orig.sim ? orig.sim : 'ok';
    if (isDb) src.options = dbOptions(wiz);
    if (wiz.connector === 'postgres') {
      src.schemaScope = wiz.schemaScope;
      if (wiz.schemas) src.schemaList = wiz.schemas.map(function (x) { return x.name; });
      else if (!Array.isArray(src.schemaList)) src.schemaList = [];
    }
    if (isGsheet) {
      src.spreadsheetId = gsheetId;
      src.spreadsheetUrl = sg() && gsheetId ? sg().canonicalUrl(gsheetId) : String(f.gsheetUrl || '').trim();
      src.spreadsheetTitle = wiz.gsheetTitle || (orig && orig.spreadsheetTitle) || '';
      src.accessMode = f.gsheetAuth === 'oauth' ? 'oauth' : 'service-account';
      if (src.accessMode === 'service-account' && sg()) src.serviceAccount = sg().serviceAccount();
      src.gsheetTabs = gsheetTabs;
    }
    if (isApi) {
      var S = sr();
      var authMode = f.restAuthMode === 'bearer' ? 'bearer' : 'api-key';
      var pagMode = String(f.restPagination || 'page');
      var pageSize = Number(f.restPageSize);
      var parsePairs = function (text) { return S ? S.parsePairs(text) : B0.restParsePairs(text); };
      var safePairs = function (list) { return S ? S.safePairs(list) : B0.restSafePairs(list); };
      src.restSimulated = true;
      src.restEndpoint = S ? S.endpointUrl(f.restUrl) : B0.restEndpointUrl(f.restUrl);
      src.restAuthMode = authMode;
      src.restAuthHeader = authMode === 'bearer' ? 'Authorization' : String(f.restHeader || 'X-API-Key').trim();
      src.restParams = safePairs(parsePairs(f.restParams));
      src.restHeaders = safePairs(parsePairs(f.restHeaders));
      src.restPagination = {
        mode: pagMode,
        pageParam: pagMode === 'none' ? '' : String(f.restPageParam || '').trim(),
        sizeParam: pagMode === 'none' ? '' : String(f.restSizeParam || '').trim(),
        pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 100
      };
      src.restRoot = String(f.restRoot || 'data');
      src.restTableId = tables[0] || wiz.restTableId || restTableIdFor(f);
      src.restTableName = String(f.restTable || 'data').trim() || 'data';
      src.restMapping = (wiz.restMap || []).filter(function (x) { return x && x.include !== false; }).map(function (x) {
        return { path: String(x.path || ''), name: String(x.name || '').trim(), type: x.type === 'number' || x.type === 'date' ? x.type : 'text' };
      });
    }
    if (fileUpdated) {
      src.versions = fileUpdated.versions;
      src.activeVersionId = fileUpdated.activeVersionId;
      src.fileName = fileUpdated.fileName;
      src.rowCount = fileUpdated.rowCount;
      src.sha256 = fileUpdated.sha256;
      src.schemaFingerprint = fileUpdated.schemaFingerprint;
    } else if (fileVersion) {
      src.versions = [fileVersion];
      src.activeVersionId = fileVersion.id;
      src.fileName = fileVersion.fileName;
      src.rowCount = fileVersion.rowCount;
      src.sha256 = fileVersion.sha256;
      src.schemaFingerprint = fileVersion.schemaFingerprint;
    }
    if (srcMode === 'Live' && !isApi) src.cacheSec = Number(f.cacheSec) || 60;
    else if (orig) delete src.cacheSec;
    return src;
  }
  function formSpreadsheetId(f) {
    return String((f && (f.spreadsheetId || '')) || '').trim();
  }

  function open(opts) {
    opts = opts || {};
    var B = opts.libs && opts.libs.B, W = opts.libs && opts.libs.W;
    var toast = typeof opts.toast === 'function' ? opts.toast : ui.toast;
    var onSave = typeof opts.onSave === 'function' ? opts.onSave : function () {};
    var editing = opts.source && typeof opts.source === 'object' ? opts.source : null;
    var targetOnly = !editing && opts.role === 'target';
    var connector = editing ? editing.connector : (opts.connector === 'database' || targetOnly && !isDbType(opts.connector) ? 'postgres' : opts.connector || null);
    var form = editing ? formFromSource(editing) : blankForm(connector, targetOnly);
    if (!editing) {
      applySample(form, connector);
      if (isDbType(connector) && connector !== 'mssql') ensureAuthProvider(form, connector);
    }
    var editScope = editing && editing.connector === 'postgres' ? (editing.schemaScope === 'all' ? 'all' : 'selected') : 'all';
    var editRestMap = editing && connector === 'api'
      ? (B0.restMappingForEdit ? B0.restMappingForEdit(editing) : B0.restDefaultMapping())
      : (connector === 'api' && B0.restDefaultMapping ? B0.restDefaultMapping() : null);
    var wiz = {
      step: editing ? (opts.step || 1) : (targetOnly ? 2 : opts.step || 1),
      targetOnly: targetOnly, connector: connector, test: 'idle', testMsg: '', form: form, saveError: '',
      editing: editing, editingId: editing ? editing.id : null, origTables: editing ? (editing.tables || []).slice() : [],
      restTableId: editing ? (editing.restTableId || (editing.tables || [])[0] || '') : '',
      schemaLoad: 'idle', schemaKey: '', schemaScope: editScope, schemas: null, upload: { status: 'idle', name: '', data: null, error: '' }, tabsLoad: 'idle', tabsKey: '', tabs: null, gsheetTitle: '', restMap: editRestMap, restFetch: 'idle', restError: '', restKey: ''
    };
    var handle = null, timer = null, schemaTimer = null, tabsTimer = null, restTimer = null, schemaSeq = 0, tabsSeq = 0, uploadSeq = 0, restSeq = 0, closed = false;
    var dbType = isDbType(connector) ? connector : 'postgres', portTouched = false;

    function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
    function clearSchemaTimer() { if (schemaTimer) { clearTimeout(schemaTimer); schemaTimer = null; } }
    function clearTabsTimer() { if (tabsTimer) { clearTimeout(tabsTimer); tabsTimer = null; } }
    function clearRestTimer() { if (restTimer) { clearTimeout(restTimer); restTimer = null; } }
    function syncSchemaGroups() {
      if (!handle || !handle.el || wiz.step !== 3 || wiz.connector !== 'postgres' || wiz.schemaLoad !== 'done' || wiz.schemaScope !== 'selected') return;
      var boxes = handle.el.querySelectorAll('[data-source-schema-all]');
      for (var i = 0; i < boxes.length; i++) {
        var name = boxes[i].getAttribute('data-source-schema-all');
        var sc = (wiz.schemas || []).filter(function (x) { return x.name === name; })[0];
        if (!sc) continue;
        var on = sc.tables.filter(function (t) { return form.tables.indexOf(t) >= 0; }).length;
        boxes[i].checked = on > 0 && on === sc.tables.length;
        boxes[i].indeterminate = on > 0 && on < sc.tables.length;
      }
    }
    function renderBody() { if (handle) { handle.setBody(wizardBody(wiz, B)); syncSchemaGroups(); } }
    function renderFooter() { if (handle) handle.setFooter(wizardFooter(wiz)); }
    function syncRestMapError() {
      if (!handle || !handle.el) return;
      var box = handle.el.querySelector('[data-wiz-rest-map-error]');
      if (!box) return;
      var err = wiz.connector === 'api' && sr() ? sr().mappingError(wiz.restMap) : '';
      box.textContent = err;
      box.style.display = err ? 'block' : 'none';
    }
    function startRestPreview() {
      if (wiz.connector !== 'api' || !sr()) return;
      clearRestTimer();
      var seq = ++restSeq;
      var key = restConfigKey(form);
      wiz.restKey = key;
      wiz.restFetch = 'loading';
      wiz.restError = '';
      if (wiz.step === 3) { renderBody(); renderFooter(); }
      restTimer = setTimeout(function () {
        restTimer = null;
        if (closed || !handle || seq !== restSeq || restConfigKey(form) !== key) return;
        var res = sr() ? sr().previewResult(form.restPreviewSim || 'ok', form.restRoot || 'data') : { state: 'ready', message: '' };
        wiz.restFetch = res.state || 'ready';
        wiz.restError = res.message || '';
        if (wiz.step === 3) { renderBody(); renderFooter(); }
      }, 600);
    }
    function prepareRestStep() {
      if (wiz.connector !== 'api' || wiz.step !== 3) return;
      var key = restConfigKey(form);
      if (wiz.restFetch !== 'idle' && wiz.restKey === key && (wiz.restFetch !== 'loading' || restTimer)) return;
      startRestPreview();
    }

    function startSchemaLoad() {
      clearSchemaTimer();
      var seq = ++schemaSeq;
      wiz.schemaLoad = 'loading';
      wiz.schemas = null;
      schemaTimer = setTimeout(function () {
        schemaTimer = null;
        if (closed || !handle || seq !== schemaSeq) return;
        var list = discoverPostgresSchemas(form);
        wiz.schemas = list;
        wiz.schemaLoad = 'done';
        if (!wiz.editing) form.tables = schemaTableList(list);
        if (wiz.step === 3) { renderBody(); renderFooter(); }
      }, 600);
    }
    function prepareSchemaStep() {
      if (wiz.step !== 3 || isTarget(wiz) || wiz.connector !== 'postgres') return;
      var key = [form.host, form.port, form.db, form.schemaFilter].map(function (v) { return String(v || '').trim(); }).join('|');
      if (wiz.schemaLoad === 'done' && wiz.schemaKey === key) return;
      wiz.schemaKey = key;
      if (!wiz.editing) wiz.schemaScope = 'all';
      startSchemaLoad();
    }

    function startTabsLoad() {
      clearTabsTimer();
      var seq = ++tabsSeq;
      wiz.tabsLoad = 'loading';
      wiz.tabs = null;
      wiz.gsheetTitle = '';
      tabsTimer = setTimeout(function () {
        tabsTimer = null;
        if (closed || !handle || seq !== tabsSeq) return;
        var S = sg();
        if (!S) { wiz.tabsLoad = 'done'; wiz.tabs = []; renderBody(); renderFooter(); return; }
        var id = S.parseSpreadsheetId(form.gsheetUrl);
        var found = S.discoverTabs(id);
        wiz.tabs = found.tabs;
        wiz.gsheetTitle = found.title;
        form.spreadsheetId = id;
        form.spreadsheetTitle = found.title;
        wiz.tabsLoad = 'done';
        if (!wiz.editing) form.tables = found.tabs.map(function (t) { return t.name; });
        if (wiz.step === 3) { renderBody(); renderFooter(); }
      }, 600);
    }
    function prepareTabsStep() {
      if (wiz.step !== 3 || isTarget(wiz) || wiz.connector !== 'gsheet') return;
      var key = [form.gsheetUrl, form.gsheetAuth].map(function (v) { return String(v || '').trim(); }).join('|');
      if (wiz.tabsLoad === 'done' && wiz.tabsKey === key) return;
      wiz.tabsKey = key;
      startTabsLoad();
    }

    function handleWizardFile(file) {
      var SF = sf();
      if (!file || !SF) return;
      var seq = ++uploadSeq;
      wiz.upload = { status: 'loading', name: file.name, data: null, error: '' };
      if (!wiz.editing) form.file = '';
      form.tables = wiz.editing && (wiz.origTables || []).length ? wiz.origTables.slice() : [];
      renderBody(); renderFooter();
      SF.inspectFile(file).then(function (parsed) {
        if (closed || seq !== uploadSeq) return;
        if (parsed.fileError) {
          wiz.upload = { status: 'error', name: file.name, data: null, error: parsed.fileError };
          if (!wiz.editing) form.file = '';
          form.tables = wiz.editing && (wiz.origTables || []).length ? wiz.origTables.slice() : [];
          renderBody(); renderFooter(); return;
        }
        wiz.upload = { status: 'done', name: parsed.name, data: parsed, error: '' };
        form.file = parsed.name;
        form.fileSize = parsed.size;
        form.fileSha = parsed.sha256;
        form.fileRows = parsed.valid.length;
        form.fileRejected = parsed.errors.length;
        form.headers = parsed.headers;
        form.tables = wiz.editing && (wiz.origTables || []).length ? wiz.origTables.slice() : [SF.tableNameFor(parsed)];
        renderBody(); renderFooter();
      }).catch(function (e) {
        if (closed || seq !== uploadSeq) return;
        wiz.upload = { status: 'error', name: file.name, data: null, error: (e && e.message) || 'Berkas gagal dibaca.' };
        if (!wiz.editing) form.file = '';
        form.tables = wiz.editing && (wiz.origTables || []).length ? wiz.origTables.slice() : [];
        renderBody(); renderFooter();
      });
    }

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
      if (wiz.editing && key !== wiz.connector) return;
      if (isDbType(key)) {
        dbType = key;
        portTouched = false;
        applySample(form, key);
        if (key !== 'mssql') ensureAuthProvider(form, key);
      } else {
        applySample(form, key);
      }
      wiz.connector = key;
      wiz.saveError = '';
      clearSchemaTimer();
      clearTabsTimer();
      schemaSeq += 1;
      tabsSeq += 1;
      uploadSeq += 1;
      wiz.upload = { status: 'idle', name: '', data: null, error: '' };
      form.file = ''; form.tables = [];
      form.sim = 'ok';
      wiz.schemaLoad = 'idle'; wiz.schemaKey = ''; wiz.schemaScope = 'all'; wiz.schemas = null;
      wiz.tabsLoad = 'idle'; wiz.tabsKey = ''; wiz.tabs = null; wiz.gsheetTitle = '';
      wiz.restMap = key === 'api' && B0.restDefaultMapping ? B0.restDefaultMapping() : null;
      wiz.restFetch = 'idle'; wiz.restError = ''; wiz.restKey = '';
      if (key === 'api') form.mode = 'Terjadwal';
      cancelTest();
    }

    function runWizTest() {
      clearTimer();
      wiz.test = 'run'; wiz.testMsg = '';
      renderBody(); renderFooter();
      timer = setTimeout(function () {
        timer = null;
        if (closed || !handle) return;
        var isGsheet = wiz.connector === 'gsheet', isApi = wiz.connector === 'api';
        var err;
        if (isGsheet) err = validateGsheet(form);
        else if (isApi) {
          if (!sr()) err = 'Modul REST API belum siap.';
          else if (wiz.editing && !String(form.restSecret || '').trim()) err = sr().validate(Object.assign({}, form, { restSecret: 'edit-placeholder' }));
          else err = sr().validate(form);
        } else err = validateConnection(form, isTarget(wiz), wiz.connector, !!wiz.editing);
        if (err) { wiz.test = 'fail'; wiz.testMsg = err; }
        else if (isGsheet) {
          var gr = sg() ? sg().testResult(form.sim) : ['ok', 'Terhubung'];
          wiz.test = gr[0]; wiz.testMsg = gr[1];
        }
        else if (isApi) {
          var rr = sr() ? sr().testResult(form.sim) : ['ok', 'Terhubung (simulasi)'];
          wiz.test = rr[0]; wiz.testMsg = rr[1];
        }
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
      clearSecrets(form);
      toast('success', name + ' diajukan · menunggu persetujuan admin');
      if (handle) handle.close();
    }

    function wizardNext() {
      if (!wizardCanNext(wiz)) return;
      if (wiz.step < 4) {
        clearTimer();
        wiz.saveError = '';
        wiz.step += 1;
        prepareSchemaStep();
        prepareTabsStep();
        prepareRestStep();
        renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
        return;
      }
      if (B && typeof B.can === 'function' && !B.can('source.edit')) {
        wiz.saveError = window.__biStudio.sourceDenied(isTarget(wiz) ? 'target' : 'source');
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
      clearSecrets(form);
      toast('success', wiz.editing
        ? (wiz.connector === 'api' ? src.name + ' diperbarui (simulasi)' : src.name + ' diperbarui')
        : (wiz.connector === 'api' ? src.name + ' tersimpan (simulasi) · pilih sebagai sumber pipeline' : src.name + ' terhubung'));
      if (handle) handle.close();
    }

    handle = ui.modal.open({
      title: wizardTitle(wiz),
      sub: stepText(wiz),
      width: 640,
      body: wizardBody(wiz, B),
      footer: wizardFooter(wiz),
      onClose: function () {
        closed = true;
        clearTimer();
        clearSchemaTimer();
        clearTabsTimer();
        clearRestTimer();
        schemaSeq += 1;
        tabsSeq += 1;
        uploadSeq += 1;
        restSeq += 1;
        clearSecrets(form);
        handle = null;
        if (typeof opts.onClose === 'function') opts.onClose();
      }
    });
    if (wiz.step === 3) { prepareSchemaStep(); prepareTabsStep(); prepareRestStep(); renderBody(); renderFooter(); refreshWizHeader(handle, wiz); }

    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-source-act]') : null;
      if (!b || closed) return;
      var act = b.getAttribute('data-source-act');
      if (act === 'wiz-connector') {
        if (wiz.editing) return;
        var card = b.getAttribute('data-connector'), nextConnector = card === 'database' ? dbType : card;
        if (nextConnector !== wiz.connector) {
          form.mode = isDbConnector(nextConnector) ? 'Live' : 'Terjadwal';
          setConnector(nextConnector);
        }
        renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
        var cardEl = handle.el.querySelector('[data-source-act="wiz-connector"][data-connector="' + card + '"]');
        if (cardEl) cardEl.focus();
      } else if (act === 'wiz-next') wizardNext();
      else if (act === 'wiz-cancel') { if (handle) handle.close(); }
      else if (act === 'wiz-back') {
        clearTimer(); clearSchemaTimer(); clearTabsTimer(); clearRestTimer();
        schemaSeq += 1; tabsSeq += 1; restSeq += 1;
        // Saat kembali ke langkah 3, pakai pratinjau yang masih cocok dengan konfigurasi;
        // hasil lama dibuang bila konfigurasi berubah atau masih menggantung saat meninggalkan langkah 3.
        if (wiz.connector === 'api' && wiz.step === 3 && wiz.restFetch === 'loading') { wiz.restFetch = 'idle'; wiz.restKey = ''; }
        wiz.saveError = ''; wiz.step -= 1;
        prepareRestStep();
        renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
      }
      else if (act === 'wiz-rest-preview') { if (wiz.connector === 'api') { wiz.restKey = ''; startRestPreview(); } }
      else if (act === 'wiz-scope') {
        var scope = b.getAttribute('data-scope') === 'selected' ? 'selected' : 'all';
        if (scope !== wiz.schemaScope) { wiz.schemaScope = scope; renderBody(); renderFooter(); }
      }
      else if (act === 'wiz-test') runWizTest();
      else if (act === 'wiz-file-errors') {
        var up = wiz.upload && wiz.upload.status === 'done' ? wiz.upload.data : null;
        if (up && sf()) {
          var base = String(up.name || 'berkas').replace(/\.[^.]+$/, '');
          var content = sf().failedCsv({ headers: up.headers, failedRows: up.errors }, up.headers);
          ui.download('baris-ditolak-' + base + '.csv', '\ufeff' + content);
        }
      }
    });

    handle.el.addEventListener('dragover', function (e) {
      var dz = e.target.closest ? e.target.closest('[data-wiz-drop]') : null;
      if (!dz || closed) return;
      e.preventDefault();
      if (e.dataTransfer) { try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {} }
    });
    handle.el.addEventListener('drop', function (e) {
      var dz = e.target.closest ? e.target.closest('[data-wiz-drop]') : null;
      if (!dz || closed) return;
      e.preventDefault();
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleWizardFile(f);
    });

    handle.el.addEventListener('input', function (e) {
      var mapName = e.target.closest ? e.target.closest('[data-rest-map-name]') : null;
      if (mapName && !closed) {
        var mi = Number(mapName.getAttribute('data-rest-map-name'));
        if (wiz.restMap && wiz.restMap[mi]) {
          wiz.restMap[mi].name = mapName.value;
          syncRestMapError(); renderFooter();
        }
        return;
      }
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (!t || closed) return;
      var k = t.getAttribute('data-source-field');
      if (k.indexOf('wiz-') !== 0) return;
      // Select dan checkbox diurus di event change; di sini hanya isian teks.
      if (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type === 'checkbox')) return;
      var key = k.slice(4);
      form[key] = t.value;
      if (key === 'port') portTouched = !!t.value.trim();
      if (key !== 'name' && key !== 'file' && key !== 'restTable') cancelTest();
      renderFooter();
    });

    handle.el.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d && d.hasAttribute && d.hasAttribute('data-wiz-adv')) form.advOpen = !!d.open;
    }, true);

    handle.el.addEventListener('change', function (e) {
      var fileIn = e.target.closest ? e.target.closest('[data-source-file]') : null;
      if (fileIn && !closed) {
        var picked = fileIn.files && fileIn.files[0];
        if (picked) handleWizardFile(picked);
        fileIn.value = '';
        return;
      }
      var mapInc = e.target.closest ? e.target.closest('[data-rest-map-include]') : null;
      if (mapInc && !closed) {
        var incIdx = Number(mapInc.getAttribute('data-rest-map-include'));
        if (wiz.restMap && wiz.restMap[incIdx]) wiz.restMap[incIdx].include = !!mapInc.checked;
        renderBody(); renderFooter(); syncRestMapError();
        var incEl = handle.el.querySelector('[data-rest-map-include="' + incIdx + '"]');
        if (incEl) incEl.focus();
        return;
      }
      var mapType = e.target.closest ? e.target.closest('[data-rest-map-type]') : null;
      if (mapType && !closed) {
        var typeIdx = Number(mapType.getAttribute('data-rest-map-type'));
        if (wiz.restMap && wiz.restMap[typeIdx]) wiz.restMap[typeIdx].type = mapType.value === 'number' || mapType.value === 'date' ? mapType.value : 'text';
        renderBody(); renderFooter(); syncRestMapError();
        var typeEl = handle.el.querySelector('[data-rest-map-type="' + typeIdx + '"]');
        if (typeEl) typeEl.focus();
        return;
      }
      var mapNameCh = e.target.closest ? e.target.closest('[data-rest-map-name]') : null;
      if (mapNameCh && !closed) {
        var nameIdx = Number(mapNameCh.getAttribute('data-rest-map-name'));
        var nameHadFocus = document.activeElement === mapNameCh;
        if (wiz.restMap && wiz.restMap[nameIdx]) wiz.restMap[nameIdx].name = mapNameCh.value;
        renderBody(); renderFooter(); syncRestMapError();
        if (nameHadFocus) {
          var nameEl = handle.el.querySelector('[data-rest-map-name="' + nameIdx + '"]');
          if (nameEl) { nameEl.focus(); try { nameEl.setSelectionRange(nameEl.value.length, nameEl.value.length); } catch (err) {} }
        }
        return;
      }
      var t = e.target.closest ? e.target.closest('[data-source-field]') : null;
      if (t && !closed) {
        var k = t.getAttribute('data-source-field');
        if (k.indexOf('wiz-') === 0) {
          var key = k.slice(4);
          if (key === 'ssh') { form.ssh = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'role') {
            if (wiz.editing) return;
            form.role = t.value === 'target' ? 'target' : 'source';
            if (form.role === 'source' && form.sim === 'nowrite') form.sim = 'ok';
            cancelTest(); renderBody(); renderFooter(); refreshWizHeader(handle, wiz);
            var roleEl = handle.el.querySelector('[data-source-field="wiz-role"]');
            if (roleEl) roleEl.focus();
          }
          else if (key === 'dbType') {
            if (wiz.editing || !isDbType(t.value)) return;
            setConnector(t.value); renderBody(); renderFooter();
            var typeEl = handle.el.querySelector('[data-source-field="wiz-dbType"]');
            if (typeEl) typeEl.focus();
          }
          else if (key === 'sshAuth') { form.sshAuth = t.value === 'password' ? 'password' : 'key'; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'gsheetAuth') { form.gsheetAuth = t.value === 'oauth' ? 'oauth' : 'service-account'; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'restAuthMode') { form.restAuthMode = t.value === 'bearer' ? 'bearer' : 'api-key'; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'restPagination') { form.restPagination = t.value; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'restPreviewSim') {
            form.restPreviewSim = t.value || 'ok';
            wiz.restKey = '';
            if (wiz.step === 3) startRestPreview();
          }
          else if (key === 'mode') { form.mode = t.value; renderBody(); renderFooter(); }
          else if (key === 'cache') { form.cacheSec = Number(t.value) || 60; }
          else if (key === 'freq') { form.freq = t.value; }
          else if (key === 'sim') { form.sim = t.value; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'useAuthProvider') { form.useAuthProvider = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'authProvider') { form.authProvider = t.value; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'authMode') { form.authMode = t.value; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'ssl') { form.ssl = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'sslMode') { form.sslMode = t.value; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'sslUseClientAuth') { form.sslUseClientAuth = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'jsonUnfolding') { form.jsonUnfolding = !!t.checked; cancelTest(); }
          else if (key === 'autoRunQueries') { form.autoRunQueries = !!t.checked; cancelTest(); }
          else if (key === 'controlScheduling') { form.controlScheduling = !!t.checked; cancelTest(); renderBody(); renderFooter(); }
          else if (key === 'refingerprint') { form.refingerprint = !!t.checked; cancelTest(); }
          else if (key === 'metadataSyncSchedule') { form.metadataSyncSchedule = t.value; }
          else if (key === 'cacheFieldValuesSchedule') { form.cacheFieldValuesSchedule = t.value; }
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
      var scAll = e.target.closest ? e.target.closest('[data-source-schema-all]') : null;
      if (scAll && !closed) {
        var sname = scAll.getAttribute('data-source-schema-all');
        var schema = (wiz.schemas || []).filter(function (x) { return x.name === sname; })[0];
        if (!schema) return;
        var rest = form.tables.filter(function (t) { return schema.tables.indexOf(t) < 0; });
        form.tables = scAll.checked ? rest.concat(schema.tables) : rest;
        renderBody(); renderFooter();
        return;
      }
      var cb = e.target.closest ? e.target.closest('[data-source-table]') : null;
      if (cb && !closed) {
        var v = cb.getAttribute('data-source-table');
        form.tables = cb.checked ? form.tables.concat([v]) : form.tables.filter(function (x) { return x !== v; });
        syncSchemaGroups();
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
