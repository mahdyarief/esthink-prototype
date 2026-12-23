// ESTHINK Data & Administration hub — replaces HEAD:src/screens/esthink/hubs.jsx (AdminHub)
// for the sources / import / mapping tabs: DataSources.jsx, DataImport.jsx, CameraMapping.jsx,
// plus bi/BiSources.jsx (Analytics Sources section inside DataSources).
// Libs: lib/esthinkData.js, lib/esthinkHealth.js, lib/esthinkSites.js, lib/biStudio.js.
// useMockLoad + useStudio hooks ported inline (local store mirrored to localStorage by biStudio).
// Outlets / zones / license / audit tabs live in js/pages/esthink/components/admin-<tab>.js helpers
// (window.AdminOutletsTab / AdminZonesTab / AdminLicenseTab / AdminAuditTab), loaded
// with App.load on first entry and mounted with an env object; disposed on tab switch.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  var TYPE_ICON = { vision: 'Camera', pos: 'CreditCard', csat: 'MessageSquare', iot: 'Radio', kds: 'Utensils', crm: 'Megaphone', simrs: 'Stethoscope', hris: 'Users', ot: 'Cpu', erp: 'Database', bms: 'Building2', access: 'DoorOpen', leasing: 'Receipt' };
  var AUTH_METHODS = {
    api: { label: 'API', hint: 'Kunci/token yang diterbitkan VMS atau vendor.', fields: [{ k: 'apiKey', label: 'API Key', placeholder: 'kunci dari VMS/vendor', secret: true }] },
    basic: { label: 'Basic', hint: 'HTTP Basic Auth — kredensial dikirim pada header setiap permintaan.', fields: [{ k: 'basicUser', label: 'Username', placeholder: 'cth. esthink-svc' }, { k: 'basicPass', label: 'Password', placeholder: '••••••••', secret: true }] },
    userpass: { label: 'Username & Password', hint: 'Login ke endpoint vendor lebih dulu, lalu memakai session/token hasil login.', fields: [{ k: 'username', label: 'Username', placeholder: 'cth. admin' }, { k: 'password', label: 'Password', placeholder: '••••••••', secret: true }] }
  };
  var STATUS_BADGE_MAP = { mapped: 'badge-up', unmapped: 'badge-unknown' };
  var STATUS_LABEL_MAP = { mapped: 'Mapped', unmapped: 'Unmapped' };
  var ANALYTICS_ICON = { esthink: 'Boxes', esopt: 'Server', postgres: 'Database', mysql: 'Database', mssql: 'Database', file: 'FileSpreadsheet' };
  var SEED_BATCHES = [
    { id: 'BATCH-0189', source: 'pos', outlet: 'OUT-01', period: '2026-08-19', rows: 1284, rejected: 0, status: 'applied', at: '2026-08-20 06:12', by: 'Rahmat Hidayat' },
    { id: 'BATCH-0188', source: 'kds', outlet: 'OUT-01', period: '2026-08-19', rows: 1190, rejected: 12, status: 'partial', at: '2026-08-20 06:10', by: 'Rahmat Hidayat' },
    { id: 'BATCH-0187', source: 'pos', outlet: 'OUT-04', period: '2026-08-19', rows: 402, rejected: 0, status: 'applied', at: '2026-08-20 05:58', by: 'Sari Puspita' },
    { id: 'BATCH-0186', source: 'kds', outlet: 'OUT-05', period: '2026-08-18', rows: 0, rejected: 318, status: 'rejected', at: '2026-08-19 07:30', by: 'Sari Puspita' },
    { id: 'BATCH-0185', source: 'pos', outlet: 'OUT-05', period: '2026-08-18', rows: 318, rejected: 0, status: 'applied', at: '2026-08-19 07:24', by: 'Sari Puspita' }
  ];
  var IMPORT_STATUS_META = {
    applied: { label: 'Diterapkan', badge: 'badge-up', icon: 'CheckCircle2' },
    partial: { label: 'Sebagian', badge: 'badge-warn', icon: 'AlertTriangle' },
    rejected: { label: 'Ditolak', badge: 'badge-critical', icon: 'XCircle' }
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function today() { return new Date().toISOString().slice(0, 10); }
  function buatToken() { return 'COL-' + Math.random().toString(36).slice(2, 8).toUpperCase() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }
  function domainOf(s) { return (s && s.domain) || 'retail'; }
  function errMsg(e) { return (e && e.message) || String(e); }

  App.page('esthink-admin', async function (el, ctx) {
    var D, H, S, B, W, P, SH, TC, WIZ = null;
    try {
      D = await App.lib('lib/esthinkData.js');
      H = await App.lib('lib/esthinkHealth.js');
      S = await App.lib('lib/esthinkSites.js');
      B = await App.lib('lib/biStudio.js');
      await App.load('js/pages/esthink/shared/bi-studio.js');
      SH = window.__biStudio; SH.setB(B);
      await App.load('js/pages/esthink/components/source-wizard.js');
      WIZ = window.__sourceWizard;
      await App.load('js/pages/esthink/components/target-connections.js');
      TC = window.__targetConnections;
      W = await App.lib('lib/biWarehouse.js');
      P = await App.lib('lib/biPipeline.js');
    } catch (e) {
      el.innerHTML = String(ui.errorState({ message: errMsg(e) }));
      return function () {};
    }
    var OUTLETS = D.OUTLETS || [];
    var role = (ctx.state && ctx.state.role) || (ctx.state && ctx.state.auth && ctx.state.auth.role) || '';
    var allowed = ctx.state ? ctx.state.allowed : null;
    var isImportAdmin = role === 'super_admin' || role === 'company_user';
    var canSourceEdit = canAction('source.edit');

    var ALL_TAB_DEFS = [
      { id: 'sources', label: 'Sumber Data' },
      { id: 'import', label: 'Import POS & KDS' },
      { id: 'mapping', label: 'Pemetaan Kamera' },
      { id: 'outlets', label: 'Site & Domain Pack' },
      { id: 'zones', label: 'Zona & Service Point' },
      { id: 'license', label: 'Lisensi & Kuota' },
      { id: 'studio', label: 'Batas Studio' },
      { id: 'audit', label: 'Audit Log', menu: 'audit' }
    ];
    var tabDefs = ALL_TAB_DEFS.filter(function (d) {
      if (d.id === 'sources' && !canSourceEdit) return false;
      if (d.id === 'studio' && !canAction('studio.limits')) return false;
      return (!d.menu || !allowed || (typeof allowed.has === 'function' ? allowed.has(d.menu) : true));
    });
    function normTab(id) {
      if (id === 'camera') return 'mapping';
      if (id === 'sources' && !canSourceEdit) return 'sources';
      if (id === 'studio') return 'studio'; // tanpa hak, tabnya menampilkan "Tidak ada akses"
      return tabDefs.some(function (d) { return d.id === id; }) ? id : (tabDefs[0] ? tabDefs[0].id : 'import');
    }
    var explicitTab = (ctx.params && ctx.params._tab) || (ctx.query && ctx.query._tab) || '';
    var hashNow = String(location.hash || '');
    var sourceAliasHash = /^#\/esthink-sources(?:\?|$)/.test(hashNow);
    var fromStudio = sourceAliasHash || /[?&]_tab=sources(?:&|$)/.test(hashNow)
      || (ctx.params && ctx.params._tab === 'sources') || (ctx.query && ctx.query._tab === 'sources');
    var wantTab;
    if (explicitTab) wantTab = explicitTab;
    else if (!canSourceEdit && !sourceAliasHash) wantTab = (tabDefs[0] ? tabDefs[0].id : 'import');
    else wantTab = 'sources';
    var STICKY_TD = 'position:sticky;right:0;background:var(--bg-surface);z-index:1';
    var STICKY_TH = 'right:0;z-index:2';

    var disposers = [], timers = [];
    var disposed = false;
    function later(fn, ms) { var t = setTimeout(function () { if (!disposed) fn(); }, ms); timers.push(t); return t; }
    function track(handle) { if (handle) disposers.push(handle); return handle; }
    function closeHandle(handle) {
      if (!handle) return;
      var i = disposers.indexOf(handle);
      if (i >= 0) disposers.splice(i, 1);
      try { handle.close(); } catch (e) {}
    }
    function toast(kind, msg) { if (ui.toast) ui.toast(kind, msg); }
    function canAction(a) { try { return !!(B && typeof B.can === 'function' && B.can(a)); } catch (e) { return false; } }
    function requireSourceEdit() {
      if (canAction('source.edit')) return true;
      toast('error', 'Peran akun aktif tidak berhak menambah atau mengubah sumber data.');
      return false;
    }
    function initialSourceTab() {
      var raw = (ctx.params && (ctx.params._sub || ctx.params.sub)) || (ctx.query && (ctx.query._sub || ctx.query.sub)) || '';
      var sub = String(raw || '').trim().toLowerCase();
      if (sub === 'analitik' || sub === 'perangkat') return sub;
      return fromStudio ? 'analitik' : 'perangkat';
    }

    // ---- per-tab state (React mounts only the active tab, so state resets on tab switch) ----
    var st = { tab: normTab(wantTab), sourceTab: initialSourceTab() };
    // ---- studio store bersama (shared/bi-studio.js); onChange hanya merender tab sources ----
    var studio = SH.createStudio(B, function () {
      if (disposed) return;
      if (st.tab === 'sources') render();
    });
    function freshSourcesState() {
      return {
        mock: 'loading',
        sources: clone(D.DATA_SOURCES || []).concat(clone(S.DOMAIN_SOURCES_SEED || [])),
        collectors: clone(D.COLLECTORS || []).concat(clone(S.DOMAIN_COLLECTORS || [])),
        domainFilter: 'all', typeFilter: 'all', detailId: null, testing: null,
        form: null, errors: {}, colForm: { name: '', catatan: '' }, colErrors: {}, enrolled: null,
        csvResult: null
      };
    }
    function freshForm() {
      return { domain: 'retail', site: '', type: 'vision', name: '', vendor: (D.SOURCE_VENDORS || [])[0] || '', auth: 'api', apiKey: '', basicUser: '', basicPass: '', username: '', password: '', endpoint: '', owner: '', collectorId: ((D.COLLECTORS || [])[0] || {}).id || null };
    }
    function freshImportState() { return { mock: 'loading', batches: clone(SEED_BATCHES), filterSource: 'all', expanded: null, form: { outlet: '', period: '', file: '' }, result: null, modal: null }; }
    function freshMappingState() { return { mock: 'loading', mappings: clone(D.CHANNEL_MAPPINGS || []), mapTab: 'all', targetId: null, form: { outletId: '', zoneId: '', spId: '', effective: today() }, errors: {} }; }
    var srcSt = freshSourcesState();
    var impSt = freshImportState();
    var mapSt = freshMappingState();
    var detailHandle = null, modalHandle = null, wizHandle = null, analyticsDetailHandle = null;

    function armMock(getState) {
      later(function () { var s = getState(); if (s) { s.mock = 'ready'; render(); } }, 650);
    }
    armMock(function () { return srcSt; });
    armMock(function () { return impSt; });
    armMock(function () { return mapSt; });

    function enterTab(id) {
      st.tab = normTab(id);
      closeDialogs();
      disposeHelper();
      if (st.tab === 'sources') { srcSt = freshSourcesState(); armMock(function () { return srcSt; }); }
      if (st.tab === 'import') { impSt = freshImportState(); armMock(function () { return impSt; }); }
      if (st.tab === 'mapping') { mapSt = freshMappingState(); armMock(function () { return mapSt; }); }
      render();
    }
    function closeDialogs() {
      [detailHandle, modalHandle, wizHandle, analyticsDetailHandle].forEach(closeHandle);
      detailHandle = modalHandle = wizHandle = analyticsDetailHandle = null;
    }

    // ---------- shared helpers ----------
    function collectorStateOf(c) { return H.collectorState(c); }
    function effStatus(src, list) {
      var col = (list || []).filter(function (c) { return c.id === src.collectorId; })[0] || null;
      if (!col && D.collectorById) { try { col = D.collectorById(src.collectorId); } catch (e) {} }
      return H.sourceState(src, col || undefined);
    }
    function typeLabelOf(s) { try { return S.sourceTypeDef(domainOf(s), s.type).label; } catch (e) { return s.type; } }
    function packName(key) { try { var p = S.packOf(key); return p ? p.name : key; } catch (e) { return key; } }
    function metaCell(label, value, mono, color) {
      return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:13px;font-weight:600;color:${color || 'var(--text-100)'};font-family:${mono ? 'var(--font-mono)' : 'inherit'}">${value == null ? '' : value}</div></div>`;
    }
    function pill(text, tone) {
      var cls = { ok: 'badge-up', warn: 'badge-warn', bad: 'badge-critical', neutral: 'badge-unknown' }[tone || 'neutral'] || 'badge-unknown';
      return h`<span class="badge ${cls}">${text}</span>`;
    }
    function navigateTo(id, params) { if (ctx.navigate) ctx.navigate(id, params); else App.navigate(id, params); }
    function setSourceTab(id) {
      var next = id === 'analitik' ? 'analitik' : 'perangkat';
      if (st.sourceTab === next) return;
      st.sourceTab = next;
      try {
        var hsh = String(location.hash || '');
        var base = hsh.split('?')[0] || '#/esthink-admin';
        var qs = hsh.indexOf('?') >= 0 ? hsh.slice(hsh.indexOf('?') + 1) : '';
        var sp = new URLSearchParams(qs);
        sp.set('_tab', 'sources');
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

    function pageShell(title, subtitle, actions, body) {
      return ui.esthinkPage({ title: title, subtitle: subtitle, actions: actions, tabs: tabDefs.map(function (d) { return { id: d.id, label: d.label }; }), activeTab: st.tab, body: body });
    }

    // ================= SOURCES TAB =================
    function effQuality(src) { try { return H.qualityState(src.okPct, src.sampleEvents); } catch (e) { return null; } }
    function srcStats() {
      return {
        total: srcSt.sources.length,
        issues: srcSt.sources.filter(function (s) { return ['error', 'stale', 'offline'].indexOf(effStatus(s, srcSt.collectors)) >= 0; }).length,
        unknown: srcSt.sources.filter(function (s) { return effStatus(s, srcSt.collectors) === 'unknown'; }).length
      };
    }
    function testConn(id) {
      var src = srcSt.sources.filter(function (x) { return x.id === id; })[0];
      if (!src) return;
      var col = srcSt.collectors.filter(function (c) { return c.id === src.collectorId; })[0] || null;
      if (col && collectorStateOf(col) !== 'online') {
        toast('error', col.status === 'pending'
          ? col.name + ' belum pernah melapor — pasang agen di lapangan dan daftarkan dengan token-nya lebih dulu.'
          : 'Uji tidak dapat dijalankan — ' + col.name + ' sedang offline. Periksa Collector lebih dulu, bukan perangkatnya.');
        return;
      }
      srcSt.testing = id; render();
      later(function () {
        srcSt.testing = null; render();
        if (src.status === 'error' || src.status === 'offline') toast('error', (col ? col.name : 'Collector') + ' melapor: gagal — ' + (src.error || 'perangkat tidak merespons'));
        else toast('success', col ? col.name + ' melapor: perangkat merespons normal' : 'Koneksi langsung berhasil — perangkat merespons normal');
        if (detailHandle && srcSt.detailId === id) refreshDetailDrawer();
      }, 1300);
    }
    function saveSource() {
      if (!requireSourceEdit()) return;
      var f = srcSt.form, errs = {};
      if (!String(f.name || '').trim()) errs.name = 'Nama source wajib diisi';
      else if (srcSt.sources.some(function (x) { return String(x.name || '').toLowerCase() === String(f.name).trim().toLowerCase(); })) errs.name = 'Nama sudah dipakai source lain';
      if (!String(f.vendor || '').trim()) errs.vendor = 'Vendor wajib diisi';
      if (f.domain !== 'retail' && !f.site) { var p = S.packOf(f.domain); errs.site = p.site + ' wajib dipilih'; }
      if (!String(f.endpoint || '').trim()) errs.endpoint = 'Endpoint/URL wajib diisi';
      if (!String(f.owner || '').trim()) errs.owner = 'Owner wajib diisi';
      AUTH_METHODS[f.auth].fields.forEach(function (fl) { if (!String(f[fl.k] || '').trim()) errs[fl.k] = fl.label + ' wajib diisi'; });
      srcSt.errors = errs;
      if (Object.keys(errs).length) { if (modalHandle) modalHandle.setBody(sourceFormBody()); return; }
      srcSt.testing = 'new';
      if (modalHandle) modalHandle.setFooter(sourceModalFooter());
      later(function () {
        srcSt.testing = null;
        var id = 'SRC-' + String(srcSt.sources.length + 12);
        var aman = {}; Object.keys(f).forEach(function (k) { if (['apiKey', 'basicUser', 'basicPass', 'username', 'password'].indexOf(k) < 0) aman[k] = f[k]; });
        aman.auth = AUTH_METHODS[f.auth].label; aman.name = String(f.name).trim(); aman.id = id;
        aman.status = 'active'; aman.lastSync = 'baru saja'; aman.freshnessSec = 5; aman.okPct = 100; aman.sampleEvents = 0;
        aman.channels = 0; aman.mapped = 0; aman.quarantined = 0;
        srcSt.sources.push(aman);
        closeHandle(modalHandle); modalHandle = null;
        var colBaru = srcSt.collectors.filter(function (c) { return c.id === f.collectorId; })[0] || null;
        toast('success', colBaru ? 'Source ditambahkan · diuji lewat ' + colBaru.name : 'Source ditambahkan · diuji lewat koneksi langsung');
        render();
      }, 1400);
    }
    function pickDomain(d) {
      var t = S.sourceTypesOf(d)[0];
      var f = srcSt.form;
      f.domain = d; f.type = t.id; f.vendor = t.vendors[0] || ''; f.site = ''; f.auth = t.system ? 'userpass' : 'api';
      f.collectorId = d === 'retail' ? ((D.COLLECTORS || [])[0] || {}).id : null;
    }
    function pickType(id) {
      var t = S.sourceTypeDef(srcSt.form.domain, id);
      srcSt.form.type = id; srcSt.form.vendor = t.vendors[0] || ''; srcSt.form.auth = t.system ? 'userpass' : 'api';
    }
    function openAddSource() {
      if (!requireSourceEdit()) return;
      srcSt.form = freshForm(); srcSt.errors = {};
      if (srcSt.domainFilter !== 'all' && srcSt.domainFilter !== 'retail') {
        var t = S.sourceTypesOf(srcSt.domainFilter)[0];
        srcSt.form = freshForm();
        srcSt.form.domain = srcSt.domainFilter; srcSt.form.type = t.id; srcSt.form.vendor = t.vendors[0];
        srcSt.form.auth = t.system ? 'userpass' : 'api'; srcSt.form.collectorId = null;
      }
      modalHandle = track(ui.modal.open({
        title: 'Tambah Data Source', sub: 'Connection test dijalankan otomatis saat menyimpan',
        body: sourceFormBody(), footer: sourceModalFooter(),
        onClose: function () { modalHandle = null; srcSt.testing = srcSt.testing === 'new' ? null : srcSt.testing; }
      }));
      wireModalForm(modalHandle, {
        onAction: function (act) {
          if (act === 'modal-close') closeHandle(modalHandle);
          else if (act === 'save-source') saveSource();
        },
        onField: function (k, v) {
          if (k === '__domain') pickDomain(v);
          else if (k === '__type') pickType(v);
          else if (k === '__collector') srcSt.form.collectorId = v || null;
          else srcSt.form[k] = v;
          if (k === '__domain' || k === '__type' || k === '__collector') modalHandle.setBody(sourceFormBody());
        }
      });
    }
    function sourceModalFooter() {
      var busy = srcSt.testing === 'new';
      return h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm" data-admin-action="save-source"${busy ? ' disabled' : ''} style="min-width:150px;justify-content:center">${busy ? h`${App.icon('RefreshCw', 13, { class: 'spin' })} Menguji koneksi…` : 'Simpan & Uji Koneksi'}</button>`;
    }
    function sourceFormBody() {
      var f = srcSt.form, errs = srcSt.errors;
      var formTypes = S.sourceTypesOf(f.domain);
      var formType = S.sourceTypeDef(f.domain, f.type);
      var formSites = f.domain === 'retail' ? [] : (S.loadSites ? S.loadSites() : []).filter(function (x) { return x.pack === f.domain && x.status !== 'locked'; });
      var pack = f.domain !== 'retail' ? S.packOf(f.domain) : null;
      var nameHint = f.type === 'vision' ? 'Dipakai sebagai label di Pemetaan Kamera.' : undefined;
      var namePh = f.type === 'vision' ? 'cth. CCTV Kelapa Gading' : ('cth. ' + String(formType.label).split(' (')[0] + ' ' + (f.site || '')).trim();
      var vendorOpts = (formType.vendors && formType.vendors.length ? formType.vendors : (D.SOURCE_VENDORS || []));
      var parts = [];
      parts.push(ui.field({ label: 'Domain', span: 1, hint: 'Menentukan tipe sumber yang tersedia.', control: h`<select aria-label="Domain" class="select" data-admin-field="__domain">${(S.SITE_PACKS || []).map(function (p) { return h`<option value="${p.key}"${p.key === f.domain ? ' selected' : ''}>${p.name}</option>`; })}</select>` }));
      parts.push(ui.field({ label: 'Tipe Source', span: 1, control: h`<select aria-label="Tipe Source" class="select" data-admin-field="__type">${formTypes.map(function (t) { return h`<option value="${t.id}"${t.id === f.type ? ' selected' : ''}>${t.label}</option>`; })}</select>` }));
      if (f.domain !== 'retail') {
        parts.push(ui.field({ label: pack.site, span: 1, required: true, error: errs.site, hint: formSites.length ? 'Dari tab Site & Domain Pack.' : ('Belum ada ' + pack.plural + ' terdaftar; daftarkan dulu di tab Site & Domain Pack.'), control: h`<select aria-label="${pack.site}" class="select" data-admin-field="site"><option value=""${!f.site ? ' selected' : ''}>— pilih —</option>${formSites.map(function (x) { return h`<option value="${x.name}"${x.name === f.site ? ' selected' : ''}>${x.name}</option>`; })}</select>` }));
      }
      parts.push(ui.field({ label: 'Nama Source', span: f.domain === 'retail' ? 2 : 1, required: true, error: errs.name, hint: nameHint, control: h`<input placeholder="${namePh}" value="${f.name || ''}" data-admin-field="name" class="input">` }));
      if (formType.note) parts.push(h`<div style="grid-column:1 / -1;margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: formType.note })}</div>`);
      parts.push(ui.field({ label: formType.system ? 'Protokol / mode koneksi' : 'Vendor / Model', required: true, error: errs.vendor, control: h`<select aria-label="Vendor atau protokol" class="select" data-admin-field="vendor">${vendorOpts.map(function (v) { return h`<option value="${v}"${v === f.vendor ? ' selected' : ''}>${v}</option>`; })}</select>` }));
      parts.push(ui.field({ label: 'Auth Method', span: 1, hint: AUTH_METHODS[f.auth].hint, control: h`<select class="select" data-admin-field="auth">${Object.keys(AUTH_METHODS).map(function (k) { return h`<option value="${k}"${k === f.auth ? ' selected' : ''}>${AUTH_METHODS[k].label}</option>`; })}</select>` }));
      parts.push(ui.field({ label: 'Collector', span: 1, hint: 'Opsional. Kosongkan bila ESTHINK dapat menghubungi perangkat/VMS secara langsung.', control: h`<select class="select" data-admin-field="__collector"><option value=""${!f.collectorId ? ' selected' : ''}>— Tanpa Collector (koneksi langsung) —</option>${srcSt.collectors.map(function (c) { var cst = collectorStateOf(c); return h`<option value="${c.id}"${c.id === f.collectorId ? ' selected' : ''}>${c.name}${cst !== 'online' ? ' (' + String(H.COLLECTOR_STATE[cst].label).toLowerCase() + ')' : ''}</option>`; })}</select>` }));
      parts.push(ui.field({ label: 'Owner', span: 1, required: true, error: errs.owner, control: h`<input placeholder="cth. IT Ops" value="${f.owner || ''}" data-admin-field="owner" class="input">` }));
      parts.push(ui.field({ label: 'Endpoint / URL', required: true, error: errs.endpoint, hint: formType.system ? 'Alamat sistem atau gateway yang dihubungi Collector. Koneksi selalu read-only.' : 'Host perangkat atau VMS yang dihubungi Collector.', control: h`<input placeholder="host:port atau https://…" value="${f.endpoint || ''}" data-admin-field="endpoint" class="input">` }));
      AUTH_METHODS[f.auth].fields.forEach(function (fl) {
        parts.push(ui.field({ label: fl.label, span: 1, required: true, error: errs[fl.k], hint: fl.secret ? 'Disimpan terenkripsi dan tidak pernah ditampilkan kembali.' : undefined, control: h`<input type="${fl.secret ? 'password' : 'text'}" placeholder="${fl.placeholder}" value="${f[fl.k] || ''}" data-admin-field="${fl.k}" class="input">` }));
      });
      return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">${parts}</div>`;
    }
    function wireModalForm(handle, opts) {
      if (!handle) return;
      handle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (opts.onAction) opts.onAction(act, b, e);
      });
      handle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (t && opts.onField) opts.onField(t.getAttribute('data-admin-field'), t.value);
      });
      handle.el.addEventListener('change', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (t && opts.onField) opts.onField(t.getAttribute('data-admin-field'), t.value);
        if (t && opts.onChange) opts.onChange(t.getAttribute('data-admin-field'), t);
      });
    }
    function tokenPanel(data, lanjutan) {
      return h`
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
          ${ui.statCell({ label: 'Collector', value: data.name, mono: false })}
          ${ui.statCell({ label: 'ID', value: data.id })}
        </div>
        <div class="sect-lbl" style="margin-bottom:6px">Enrollment Token</div>
        <div style="display:flex;align-items:center;gap:8px;background:var(--bg-overlay);border-radius:8px;padding:11px 13px;margin-bottom:8px">
          <code style="flex:1;font-family:var(--font-mono);font-size:12.5px;color:var(--text-100)">${data.token}</code>
          <button type="button" class="btn-sm-ghost" data-admin-action="copy-token">Salin</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--chart-3);margin-bottom:14px">${App.icon('Clock', 13)} Berlaku 1 jam sejak diterbitkan. Lewat itu, terbitkan ulang dari kolom Aksi pada daftar Collector.</div>
        <div class="sect-lbl" style="margin-bottom:6px">Installer Agen</div>
        <div style="display:flex;align-items:center;gap:12px;background:var(--bg-overlay);border-radius:8px;padding:12px 13px;margin-bottom:12px">
          ${App.icon('Server', 20, { style: 'color:var(--cyan);flex-shrink:0' })}
          <div style="flex:1;min-width:0"><div style="font-size:12.5px;color:var(--text-100);font-family:var(--font-mono)">esthink-collector-setup.exe</div><div style="font-size:11px;color:var(--text-300);margin-top:2px">Windows x64 · dipasang di server milik pelanggan</div></div>
          <button type="button" class="btn-sm-outline" data-admin-action="unduh-installer">${App.icon('Download', 13)} Unduh</button>
        </div>
        ${ui.inlineNotice({ tone: 'warn', body: h`Token hanya ditampilkan sekali dan berlaku 1 jam. Jangan dikirim lewat kanal yang tidak aman — siapa pun yang memegangnya dapat mendaftarkan agen atas nama tenant ini. Status Collector tetap <b>Menunggu pendaftaran</b> sampai heartbeat pertama masuk.` })}
        ${lanjutan ? h`<div style="margin-top:12px;font-size:11.5px;color:var(--text-300);line-height:1.7">Langkah berikutnya: pasang installer di jaringan pelanggan, masukkan token di atas, lalu buka<b> Tambah Source</b> dan pilih Collector ini.</div>` : ''}`;
    }
    function openCollectorModal() {
      if (!requireSourceEdit()) return;
      srcSt.colForm = { name: '', catatan: '' }; srcSt.colErrors = {}; srcSt.enrolled = null;
      modalHandle = track(ui.modal.open({
        title: 'Tambah Collector', sub: 'Collector adalah service yang dipasang di jaringan pelanggan',
        body: collectorFormBody(), footer: collectorFooter(false),
        onClose: function () { modalHandle = null; }
      }));
      wireCollectorModal(modalHandle);
    }
    function collectorFooter(enrolled) {
      return enrolled
        ? h`<button type="button" class="btn-sm" data-admin-action="modal-close">Selesai</button>`
        : h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm" data-admin-action="daftar-collector">Daftarkan &amp; Terbitkan Token</button>`;
    }
    function collectorFormBody() {
      return h`
        <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`Yang dibuat di sini adalah <b>pendaftarannya</b>, bukan agennya. Host dan versi terisi sendiri saat agen melapor pertama kali. Source dihubungkan dari sisi Source — satu Collector dapat menangani beberapa Source, termasuk yang berada di outlet berbeda.` })}</div>
        ${ui.field({ label: 'Nama Collector', required: true, error: srcSt.colErrors.name, hint: 'Biasanya mengikuti lokasi jaringan tempat agen dipasang.', control: h`<input placeholder="cth. Collector Gudang Pusat" value="${srcSt.colForm.name || ''}" data-admin-field="colName" class="input">` })}
        ${ui.field({ label: 'Catatan', hint: 'Opsional — mis. letak server atau PIC di lapangan.', control: h`<input placeholder="cth. Rack lantai 2, PIC Pak Hadi" value="${srcSt.colForm.catatan || ''}" data-admin-field="colCatatan" class="input">` })}`;
    }
    function wireCollectorModal(handle) {
      if (!handle) return;
      handle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') closeHandle(handle);
        else if (act === 'daftar-collector') daftarkanCollector(handle);
        else if (act === 'copy-token') toast('success', 'Token disalin');
        else if (act === 'unduh-installer') toast('success', 'Mengunduh installer agen');
      });
      handle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'colName') { srcSt.colForm.name = t.value; if (srcSt.colErrors.name) { srcSt.colErrors = {}; handle.setBody(collectorFormBody()); } }
        if (k === 'colCatatan') srcSt.colForm.catatan = t.value;
      });
    }
    function daftarkanCollector(handle) {
      if (!requireSourceEdit()) return;
      var errs = {};
      if (!String(srcSt.colForm.name || '').trim()) errs.name = 'Nama Collector wajib diisi';
      else if (srcSt.collectors.some(function (c) { return String(c.name).toLowerCase() === String(srcSt.colForm.name).trim().toLowerCase(); })) errs.name = 'Nama sudah dipakai Collector lain';
      srcSt.colErrors = errs;
      if (Object.keys(errs).length) { handle.setBody(collectorFormBody()); return; }
      var baru = { id: 'COL-' + String(srcSt.collectors.length + 1).padStart(2, '0'), name: String(srcSt.colForm.name).trim(), catatan: String(srcSt.colForm.catatan || '').trim(), host: '—', version: '—', status: 'pending', heartbeatSec: null, lastHeartbeat: 'belum pernah melapor' };
      srcSt.collectors.push(baru);
      srcSt.enrolled = clone(baru); srcSt.enrolled.token = buatToken();
      handle.el.setAttribute('aria-label', 'Collector Terdaftar');
      var titleEl = handle.el.querySelector('[data-va3-title]') || handle.el.querySelector('h2, [id^="va3-title"]');
      if (titleEl) titleEl.textContent = 'Collector Terdaftar';
      handle.setBody(tokenPanel(srcSt.enrolled, true));
      handle.setFooter(collectorFooter(true));
      render();
    }
    function openTokenModal(col) {
      if (!requireSourceEdit()) return;
      var cst = collectorStateOf(col);
      srcSt.enrolled = clone(col); srcSt.enrolled.token = buatToken(); srcSt.enrolled.terbitUlang = cst !== 'pending';
      modalHandle = track(ui.modal.open({
        title: srcSt.enrolled.terbitUlang ? 'Terbitkan Ulang Token' : 'Token Pendaftaran', sub: srcSt.enrolled.name,
        body: tokenPanel(srcSt.enrolled, false),
        footer: h`<button type="button" class="btn-sm" data-admin-action="modal-close">Tutup</button>`,
        onClose: function () { modalHandle = null; }
      }));
      modalHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') closeHandle(modalHandle);
        else if (act === 'copy-token') toast('success', 'Token disalin');
        else if (act === 'unduh-installer') toast('success', 'Mengunduh installer agen');
      });
    }
    function openCsvModal() {
      if (!requireSourceEdit()) return;
      srcSt.csvResult = null;
      modalHandle = track(ui.modal.open({
        title: 'Import CSV POS (Fallback)', sub: 'Template tervalidasi · error row dapat diunduh · idempotent',
        body: csvBody(), footer: h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Tutup</button><button type="button" class="btn-sm" data-admin-action="run-csv">Validasi &amp; Import</button>`,
        onClose: function () { modalHandle = null; }
      }));
      modalHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') closeHandle(modalHandle);
        else if (act === 'run-csv') { if (!requireSourceEdit()) return; srcSt.csvResult = { loading: true }; modalHandle.setBody(csvBody()); later(function () { srcSt.csvResult = { total: 420, accepted: 414, errors: 6 }; if (modalHandle) modalHandle.setBody(csvBody()); }, 1100); }
        else if (act === 'unduh-error-rows') toast('info', 'Mengunduh error rows');
      });
    }
    function csvBody() {
      var r = srcSt.csvResult;
      return h`
        <div style="border:1.5px dashed var(--border-bright);border-radius:8px;padding:24px;text-align:center;margin-bottom:12px">
          ${App.icon('FileText', 26, { style: 'color:var(--text-300);margin-bottom:8px' })}
          <div style="font-size:12.5px;color:var(--text-200)">Tarik file <b>.csv</b> POS ke sini atau <span style="color:var(--cyan);text-decoration:underline;cursor:pointer">pilih file</span></div>
          <div style="font-size:11px;color:var(--text-300);margin-top:4px">transaksi_pos_2026-08.csv · gunakan template resmi</div>
        </div>
        ${r && r.loading ? h`<div style="text-align:center;color:var(--text-300);font-size:12px">${App.icon('RefreshCw', 14, { class: 'spin', style: 'vertical-align:-2px' })} Memvalidasi baris…</div>` : ''}
        ${r && !r.loading ? h`<div>
            <div style="display:flex;gap:10px">
              ${ui.statCell({ label: 'Total baris', value: r.total })}
              ${ui.statCell({ label: 'Diterima', value: r.accepted, color: 'var(--chart-2)' })}
              ${ui.statCell({ label: 'Error', value: r.errors, color: 'var(--down)' })}
            </div>
            <div style="margin-top:10px">${ui.inlineNotice({ tone: r.errors ? 'warn' : 'up', body: r.errors ? h`${r.errors} baris ditolak (order mode kosong / timestamp invalid). <b data-admin-action="unduh-error-rows" style="cursor:pointer;text-decoration:underline">Unduh error rows</b>` : 'Semua baris valid & diimport.' })}</div>
          </div>` : ''}`;
    }
    function detailBody(src) {
      var col = srcSt.collectors.filter(function (c) { return c.id === src.collectorId; })[0] || null;
      var tdef = S.sourceTypeDef(domainOf(src), src.type);
      var pack = S.packOf(domainOf(src));
      var q = effQuality(src);
      var logs = [
        ['14:24:02', src.status === 'active' ? 'OK · 128 events' : 'RETRY (backoff 8s)'],
        ['14:23:54', src.status === 'error' ? '401 Unauthorized' : 'OK · 131 events'],
        ['14:23:46', 'OK · 126 events']
      ];
      return h`
        <div style="display:flex;gap:8px;margin-bottom:14px">${ui.sourceStatusBadge(effStatus(src, srcSt.collectors))}${q ? ui.qualityBadge(q) : h`<span class="badge badge-unknown">Quality N/A</span>`}</div>
        ${col && col.status === 'offline' ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'down', body: h`<b>${col.name} tidak melapor sejak ${col.lastHeartbeat}.</b> Status perangkat ini tidak dapat dipastikan dan uji koneksi tidak dapat dijalankan sampai Collector kembali terhubung.` })}</div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
          ${ui.statCell({ label: 'Domain Pack', value: pack && pack.name, mono: false })}
          ${ui.statCell({ label: (pack && pack.site) || 'Site', value: src.site || (domainOf(src) === 'retail' ? 'Ditentukan per channel' : '—'), mono: false })}
          ${ui.statCell({ label: 'Collector', value: col ? col.name : 'Tanpa Collector (koneksi langsung)', mono: false })}
          ${ui.statCell({ label: 'Endpoint', value: src.endpoint })}
          ${ui.statCell({ label: 'Auth', value: src.auth })}
          ${ui.statCell({ label: 'Owner', value: src.owner, mono: false })}
          ${ui.statCell({ label: tdef.system ? 'Protokol / mode' : 'Vendor / Model', value: src.vendor, mono: false })}
          ${ui.statCell({ label: 'Last success', value: src.status === 'error' ? 'gagal' : src.lastSync, color: src.status === 'error' ? 'var(--down)' : undefined })}
          ${ui.statCell({ label: tdef.system ? (tdef.unit + ' terpetakan') : 'Channels mapped', value: String(src.mapped) + '/' + String(src.channels) })}
        </div>
        ${tdef.note ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: tdef.note })}</div>` : ''}
        ${src.error ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'down', body: h`<b>Error:</b> ${src.error}` })}</div>` : ''}
        ${src.note ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: src.note })}</div>` : ''}
        ${src.quarantined > 0 ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: h`${src.quarantined} channel dikarantina — event tidak masuk KPI hingga dipetakan. <b data-admin-action="petakan-sekarang" style="cursor:pointer;text-decoration:underline">Petakan sekarang</b>` })}</div>` : ''}
        <div class="sect-lbl" style="margin-bottom:8px">Retry / Ingestion Log</div>
        <div style="background:var(--bg-overlay);border-radius:8px;padding:6px 0">
          ${logs.map(function (row) { var bad = row[1].indexOf('401') >= 0 || row[1].indexOf('RETRY') >= 0; return h`<div class="stat-row" style="padding:6px 13px"><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${row[0]}</span><span style="font-size:11.5px;color:${bad ? 'var(--down)' : 'var(--text-200)'};font-family:var(--font-mono)">${row[1]}</span></div>`; })}
        </div>`;
    }
    function detailFooter(src) {
      var busy = srcSt.testing === src.id;
      return h`${src.type === 'vision' ? h`<button type="button" class="btn-sm-outline" data-admin-action="buka-mapping">Buka Mapping</button>` : ''}<button type="button" class="btn-sm" data-admin-action="test-detail"${busy ? ' disabled' : ''}>${busy ? h`${App.icon('RefreshCw', 13, { class: 'spin' })} Menguji…` : h`${App.icon('Zap', 13)} Connection Test`}</button>`;
    }
    function restoreFocus(trigger, sel) {
      var target = trigger && trigger.isConnected ? trigger : (sel ? el.querySelector(sel) : null);
      if (target && typeof target.focus === 'function') { try { target.focus(); } catch (e) {} }
    }
    function openDetail(src, trigger) {
      srcSt.detailId = src.id;
      detailHandle = track(ui.drawer.open({
        title: src.name || src.vendor || '', sub: typeLabelOf(src) + ' · ' + src.id, width: 480,
        body: detailBody(src), footer: detailFooter(src),
        onClose: function () {
          detailHandle = null; srcSt.detailId = null;
          restoreFocus(trigger, '[data-admin-action="open-detail"][data-source-id="' + src.id + '"]');
        }
      }));
      detailHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'buka-mapping' || act === 'petakan-sekarang') { closeHandle(detailHandle); detailHandle = null; navigateTo('esthink-mapping'); }
        else if (act === 'test-detail') testConn(src.id);
      });
    }
    function refreshDetailDrawer() {
      var src = srcSt.sources.filter(function (x) { return x.id === srcSt.detailId; })[0];
      if (detailHandle && src) { detailHandle.setBody(detailBody(src)); detailHandle.setFooter(detailFooter(src)); }
    }

    function renderSources() {
      if (disposed) return;
      if (!SH.guardPage(el, 'source.edit', B)) return;
      var editOk = canAction('source.edit');
      var srcTab = st.sourceTab === 'analitik' ? 'analitik' : 'perangkat';
      var stats = srcStats();
      var colOffline = srcSt.collectors.filter(function (c) { return collectorStateOf(c) === 'offline'; });
      var onlineCount = srcSt.collectors.filter(function (c) { return collectorStateOf(c) === 'online'; }).length;
      var inDomain = srcSt.domainFilter === 'all' ? srcSt.sources : srcSt.sources.filter(function (s) { return domainOf(s) === srcSt.domainFilter; });
      var filtered = srcSt.typeFilter === 'all' ? inDomain : inDomain.filter(function (s) { return s.type === srcSt.typeFilter; });
      var seen = {};
      var typeChoices = [];
      inDomain.forEach(function (s) { if (!seen[s.type]) { seen[s.type] = true; typeChoices.push([s.type, typeLabelOf(s)]); } });

      var collectorRows = srcSt.collectors.map(function (c) {
        var handled = srcSt.sources.filter(function (x) { return x.collectorId === c.id; });
        var cst = collectorStateOf(c), telat = cst !== 'online';
        var meta = H.COLLECTOR_STATE[cst] || { cls: 'badge-unknown', label: cst };
        return h`<tr>
          <td><div style="display:flex;align-items:center;gap:7px">${App.icon('Server', 14, { style: 'color:' + (telat ? 'var(--down)' : 'var(--cyan)') })}<div><div style="font-weight:500;color:var(--text-100);font-size:12.5px">${c.name}</div><div style="font-size:10.5px;color:var(--text-300)"><span style="font-family:var(--font-mono)">${c.id}</span>${c.catatan ? ' · ' + c.catatan : ''}</div></div></div></td>
          <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${c.host}</td>
          <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${c.version}</td>
          <td><span style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:${telat ? 'var(--down)' : 'var(--chart-2)'};font-family:var(--font-mono)">${App.icon('HeartPulse', 12)} ${c.lastHeartbeat}</span></td>
          <td style="font-size:11.5px;color:var(--text-200)">${handled.length === 0 ? h`<span style="color:var(--text-300)">belum ada</span>` : h`<span><b style="font-family:var(--font-mono)">${handled.length}</b> · ${handled.map(function (x) { return x.name; }).join(', ')}</span>`}</td>
          <td><span class="badge ${meta.cls}">${meta.label}</span></td>
          <td style="${STICKY_TD};white-space:nowrap">${editOk ? h`<button type="button" class="btn-sm-ghost" title="Terbitkan token pendaftaran" aria-label="Terbitkan token pendaftaran" data-admin-action="collector-token" data-collector-id="${c.id}">${App.icon('KeyRound', 13)}</button>` : ''}<button type="button" class="btn-sm-ghost" title="Unduh installer agen (.exe)" aria-label="Unduh installer agen (.exe)" data-admin-action="collector-download" data-collector-id="${c.id}">${App.icon('Download', 13)}</button></td>
        </tr>`;
      });

      var sourceRows;
      if (srcSt.mock === 'loading') sourceRows = ui.tableSkeleton(11, 6);
      else if (filtered.length === 0) sourceRows = h`<tbody><tr><td colspan="11">${ui.emptyState({ icon: 'Radio', title: 'Belum ada source pada filter ini', hint: 'Tambahkan connector untuk mulai mengingest data.' })}</td></tr></tbody>`;
      else sourceRows = h`<tbody>${filtered.map(function (s) {
          var Icon = TYPE_ICON[s.type] || 'Radio';
          var col = srcSt.collectors.filter(function (c) { return c.id === s.collectorId; })[0] || null;
          var q = effQuality(s);
          var pack = S.packOf(domainOf(s));
          return h`<tr data-admin-action="open-detail" data-source-id="${s.id}" style="cursor:pointer" tabindex="0">
            <td><div style="display:flex;align-items:center;gap:7px">${App.icon(Icon, 14, { style: 'color:var(--cyan)' })}<span style="font-size:11px;color:var(--text-300);text-transform:uppercase;font-family:var(--font-mono)" title="${typeLabelOf(s)}">${s.type}</span></div></td>
            <td style="font-weight:500;color:var(--text-100);font-size:12.5px">${s.name || '—'}</td>
            <td style="font-size:11.5px"><span class="tag" style="font-size:10px">${pack ? pack.name : ''}</span><div style="color:var(--text-300);margin-top:2px">${s.site || (domainOf(s) === 'retail' ? 'per channel (Pemetaan Kamera)' : '—')}</div></td>
            <td style="font-size:11.5px">${col ? h`<span style="display:inline-flex;align-items:center;gap:5px;color:${collectorStateOf(col) !== 'online' ? 'var(--down)' : 'var(--text-200)'}">${App.icon('Server', 12)} ${String(col.name).replace('Collector ', '')}</span>` : h`<span style="color:var(--text-300)" title="Dihubungi langsung oleh ESTHINK, tanpa agen di jaringan pelanggan">Koneksi langsung</span>`}</td>
            <td style="font-size:12px;color:var(--text-200)">${s.vendor}</td>
            <td style="font-size:11.5px;color:var(--text-300);font-family:var(--font-mono)">${s.auth}</td>
            <td>${ui.sourceStatusBadge(effStatus(s, srcSt.collectors))}</td>
            <td>${ui.freshnessDot(s.freshnessSec, s.lastSync)}</td>
            <td style="font-family:var(--font-mono);font-size:11.5px">${s.mapped}/${s.channels}${s.quarantined ? h`<span style="color:var(--chart-3)"> · ${s.quarantined} Q</span>` : ''}</td>
            <td>${q ? ui.qualityBadge(q, true) : h`<span style="font-size:11px;color:var(--text-300)" title="${'Sampel < ' + H.THRESHOLDS.quality.minSample + ' event dalam ' + H.THRESHOLDS.quality.windowMin + ' menit'}">N/A</span>`}</td>
            <td style="${STICKY_TD}"><button type="button" class="btn-sm-ghost" title="Connection test" data-admin-action="test-source" data-source-id="${s.id}" aria-label="Connection test" ${srcSt.testing === s.id ? 'disabled' : ''}>${srcSt.testing === s.id ? App.icon('RefreshCw', 13, { class: 'spin' }) : App.icon('Zap', 13)}</button></td>
          </tr>`;
        })}</tbody>`;

      var domainChips = [{ id: 'all', label: 'Semua domain', count: srcSt.sources.length }].concat((S.SITE_PACKS || []).map(function (p) { return { id: p.key, label: p.name, count: srcSt.sources.filter(function (s) { return domainOf(s) === p.key; }).length }; }));

      var actions = srcTab === 'perangkat' && editOk
        ? h`<button type="button" class="btn-sm-outline" data-admin-action="open-csv">${App.icon('Upload', 13)} Import CSV POS</button><button type="button" class="btn-sm-outline" data-admin-action="open-collector">${App.icon('Server', 13)} Tambah Collector</button><button type="button" class="btn-sm" data-admin-action="open-add-source">${App.icon('Plus', 13)} Tambah Source</button>`
        : '';

      var analyticsSec = renderAnalyticsSources();
      var deviceBody = h`<div role="tabpanel" id="source-panel-perangkat" data-source-panel="perangkat">
        <div class="g4 mb-4">
          ${ui.kpiCard({ label: 'Collector', value: onlineCount + '/' + srcSt.collectors.length, tone: colOffline.length ? 'down' : 'up', sub: 'melapor / terdaftar' })}
          ${ui.kpiCard({ label: 'Total Source', value: String(stats.total), tone: 'cyan', sub: 'perangkat terdaftar' })}
          ${ui.kpiCard({ label: 'Bermasalah', value: String(stats.issues), tone: 'down', sub: 'error / stale — perangkat' })}
          ${ui.kpiCard({ label: 'Status Tidak Diketahui', value: String(stats.unknown), tone: 'warn', sub: 'collector-nya sedang putus' })}
        </div>
        <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`${App.icon('ShieldCheck', 13, { style: 'display:inline;vertical-align:-2px;margin-right:4px' })}Credential source dienkripsi dan tidak pernah ditampilkan di UI/log. ESTHINK mengonsumsi <b>metadata analytics</b>, bukan raw video/stream. Sistem OT, BMS, SIMRS, dan ERP dibaca <b>read-only</b>; identitas pasien dihapus di connector.` })}</div>
        ${colOffline.length ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'down', body: h`<b>${colOffline.map(function (c) { return c.name; }).join(', ')} tidak melapor.</b> Source yang ditanganinya ditandai “Tidak diketahui”, bukan error — kondisi perangkatnya belum tentu bermasalah. Perbaiki Collector lebih dulu.` })}</div>` : ''}
        ${ui.sectionCard({ title: 'Collector', sub: 'Agen di jaringan pelanggan. Satu Collector menangani beberapa Source — bisa lintas outlet atau site — dan heartbeat-nya dipantau terpisah dari status perangkat. Source yang dapat dihubungi langsung tidak wajib memakai Collector.', pad: false, style: 'margin-bottom:16px', body: h`
          <table class="table dtable"><thead><tr><th>Collector</th><th>Host</th><th>Versi</th><th>Heartbeat</th><th>Source Ditangani</th><th>Status</th><th style="${STICKY_TH}">Aksi</th></tr></thead><tbody>${collectorRows}</tbody></table>
          <div style="padding:10px 14px;border-top:1px solid var(--border-dim);font-size:11.5px;color:var(--text-300);line-height:1.7">Heartbeat dikirim agen tiap ${H.THRESHOLDS.collector.heartbeatSec} detik. Melapor bila detak terakhir ≤ ${H.THRESHOLDS.collector.lateSec} dtk; terlambat bila ≤ ${H.THRESHOLDS.collector.offlineSec} dtk (satu detak terlewat, masih wajar); lebih dari itu dianggap tidak melapor. Heartbeat hanya menyatakan agennya hidup — bukan jaminan datanya segar; kesegaran data dinilai per Source di tabel bawah.</div>` })}
        ${ui.sectionCard({ title: 'Source', sub: 'Konfigurasi koneksi ke satu perangkat atau sistem, dijalankan oleh Collector yang menanganinya. Filter per Domain Pack.', pad: false, body: h`
          <div role="group" aria-label="Filter domain" style="display:flex;gap:6px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--border-dim)">
            ${domainChips.map(function (t) { var on = srcSt.domainFilter === t.id; return h`<button type="button" class="btn-sm-ghost" data-admin-action="domain-chip" data-domain="${t.id}" aria-pressed="${on ? 'true' : 'false'}" style="border:1px solid var(--border-base);background:${on ? 'rgba(99,102,241,.12)' : 'transparent'};color:${on ? '#4F46E5' : 'var(--text-200)'};font-weight:${on ? 700 : 500}">${t.label} <span style="color:var(--text-300);font-weight:400;font-family:var(--font-mono);font-size:10.5px">${t.count}</span></button>`; })}
          </div>
          <table class="table dtable"><thead><tr><th>Tipe</th><th>Nama Source</th><th>Domain · Site</th><th>Collector</th><th>Vendor / Protokol</th><th>Auth</th><th>Status</th><th>Last Sync</th><th>Channel / tag</th><th>Quality</th><th style="${STICKY_TH}">Aksi</th></tr></thead>${sourceRows}</table>`,
          actions: h`<select aria-label="Filter tipe source" class="select" data-admin-field="type-filter" style="width:auto;min-width:190px;padding:5px 8px"><option value="all"${srcSt.typeFilter === 'all' ? ' selected' : ''}>Semua tipe</option>${typeChoices.map(function (tc) { return h`<option value="${tc[0]}"${tc[0] === srcSt.typeFilter ? ' selected' : ''}>${tc[1]}</option>`; })}</select>` })}
      </div>`;
      var analyticsBody = h`<div role="tabpanel" id="source-panel-analitik" data-source-panel="analitik">${analyticsSec}</div>`;
      var body = h`
        ${SH.stepBar(1)}
        ${sourceTabsHtml(srcTab)}
        ${srcTab === 'analitik' ? analyticsBody : deviceBody}`;

      var subtitle = srcTab === 'analitik'
        ? 'Sumber analitik untuk Analytics Studio: database, berkas, dan modul ESOPT. Sumber hanya dibaca; tujuan ditulis setelah disetujui admin.'
        : 'Collector & Source perangkat di satu tempat. Koneksi selalu read-only.';
      el.innerHTML = String(h`<div data-esthink-page-scope><style>@media (max-width:600px){[data-esthink-page-scope] button{min-height:44px}[data-esthink-page-scope] button:has(>svg:only-child){min-width:44px}}</style>${pageShell('Sumber Data & Connector', subtitle, actions, body)}</div>`);
    }

    // ---- Analytics Sources section (bi/BiSources.jsx) ----
    function renderAnalyticsSources() {
      var editOk = canAction('source.edit');
      var canQ = canAction('question.create');
      var sources = studio.get().sources || [];
      var rows = sources.map(function (s) {
        var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === s.connector; })[0] || null;
        var Icon = ANALYTICS_ICON[s.connector] || 'Database';
        var meta = simMeta(s);
        return h`<tr>
          <td><div style="display:flex;gap:8px;align-items:center">${App.icon(Icon, 15, { style: 'color:var(--cyan)' })}<div><div style="font-weight:600;display:flex;gap:6px;align-items:center">${s.name}${s.ssh ? h`<span class="badge" data-variant="secondary" style="font-size:9.5px">SSH</span>` : ''}</div><div style="font-size:11px;color:var(--text-300)">${s.detail}</div></div></div></td>
          <td>${c ? c.name : ''}</td><td>${(s.tables || []).length}</td>
          <td><div>${s.mode}</div><div style="font-size:11px;color:var(--text-300)">${s.mode === 'Live' ? 'Cache ' + cacheLabel(s.cacheSec) : s.schedule}</div></td>
          <td style="font-family:var(--font-mono);font-size:12px">${s.lastSync}</td>
          <td data-source-status="${meta.key}">${pill(meta.label, meta.tone)}</td>
          <td>${s.owner}</td>
          <td style="${STICKY_TD};white-space:nowrap"><button type="button" class="btn-sm-ghost" data-admin-action="analytics-detail" data-source-id="${s.id}">${App.icon('Eye', 12)} Tabel</button>${editOk && s.connector !== 'esthink' && s.mode !== 'Live' ? h`<button type="button" class="btn-sm-ghost" data-admin-action="analytics-sync" data-source-id="${s.id}">${App.icon('RefreshCw', 12)} Sinkron</button>` : ''}</td>
        </tr>`;
      });
      var catalog = (B.BI_CONNECTORS || []).map(function (c) {
        var Icon = ANALYTICS_ICON[c.key] || 'Database';
        return h`<div class="card px-[12px] py-[12px]" style="opacity:${c.status === 'soon' ? .6 : 1}">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${App.icon(Icon, 16, { style: 'color:var(--cyan)' })}<b style="font-size:12.5px">${c.name}</b></div>
          <div style="font-size:11px;color:var(--text-300);min-height:44px">${c.desc}</div>
          <div style="margin-top:8px">${c.builtin ? pill('Terhubung', 'ok') : c.status === 'soon' ? h`<span class="badge badge-unknown">Menyusul</span>` : editOk ? h`<button type="button" class="btn-sm-outline" data-admin-action="analytics-connect" data-connector="${c.key}">Hubungkan</button>` : ''}</div>
        </div>`;
      });
      return h`<div style="margin-top:16px">
        ${ui.sectionCard({ title: 'Sumber untuk Analytics Studio', sub: sources.length + ' sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Sumber hanya dibaca.', pad: false, style: 'margin-bottom:16px', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode &amp; jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th><th style="${STICKY_TH}"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Aksi</span></th></tr></thead><tbody>${rows}</tbody></table></div>`, actions: h`<div style="display:flex;gap:6px;flex-wrap:wrap">${canQ ? h`<button type="button" class="btn-sm-ghost" data-admin-action="analytics-model">Lanjut ke Question</button>` : ''}${editOk ? h`<button type="button" class="btn-sm" data-admin-action="analytics-add">${App.icon('Plus', 13)} Tambah sumber analitik</button>` : ''}</div>` })}
        ${TC.html(W, B)}
        ${ui.sectionCard({ title: 'Katalog konektor analitik', sub: 'Database umum lebih dulu; konektor lain menyusul', body: h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">${catalog}</div>` })}
      </div>`;
    }
    function analyticsTableFor(id) {
      if (B.resolveTable) {
        var rid = B.resolveTable(id);
        return rid && B.BI_TABLES ? B.BI_TABLES[rid] : null;
      }
      return B.BI_TABLES ? B.BI_TABLES[id] : null;
    }
    function analyticsTablePreview(id) {
      var t = analyticsTableFor(id);
      if (!t) return h`<div style="font-size:12px;margin-bottom:10px">${id} · menunggu sinkron pertama</div>`;
      return h`<div style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><b style="font-size:12.5px">${t.name}</b><span style="font-size:11px;color:var(--text-300)">${t.rows ? t.rows.length + ' baris contoh' : ''}</span></div>
        <div style="overflow-x:auto"><table class="table dtable"><thead><tr>${(t.columns || []).map(function (c) { return h`<th>${c.name}<div style="font-size:9.5px;font-weight:400;opacity:.7">${c.type}</div></th>`; })}</tr></thead>
        <tbody>${(t.rows || []).slice(0, 5).map(function (r) { return h`<tr>${(t.columns || []).map(function (c) { return h`<td style="font-size:11.5px;font-family:${c.type === 'number' ? 'var(--font-mono)' : 'inherit'}">${c.type === 'date' && B.dimLabel ? B.dimLabel('tanggal', r[c.name]) : String(r[c.name])}</td>`; })}</tr>`; })}</tbody></table></div>
      </div>`;
    }
    function analyticsConnectionSummary(src) {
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
        ${cell('Status', pill(meta.label, meta.tone))}
      </div>`;
    }
    function analyticsDetailBody(src) {
      var columns = TC.sourceColumns(P, studio.get(), src);
      var isBranch = columns.length > 0 && !(src.tables || []).some(function (t) { return analyticsTableFor(t); });
      var hasKnown = isBranch || (src.tables || []).some(function (t) { return analyticsTableFor(t); });
      var opts = WIZ && WIZ.SIM_OPTIONS ? WIZ.SIM_OPTIONS : [['ok', 'Sehat']];
      var curKey = simMeta(src).key;
      return h`<div>
        ${isBranch ? columns : (src.tables || []).map(function (t) { return analyticsTablePreview(t); })}
        ${hasKnown ? '' : h`<div style="font-size:12px;color:var(--text-300);margin-bottom:10px">Tabel baru akan tampil setelah sinkron pertama selesai.</div>`}
        ${analyticsConnectionSummary(src)}
        ${ui.field({ label: 'Simulasikan kondisi', span: 1, hint: 'Menulis kondisi simulasi sumber ini di tabel.', control: h`<select class="select" data-source-sim>${opts.map(function (x) { return h`<option value="${x[0]}"${curKey === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
        <div style="font-size:11px;color:var(--text-300);line-height:1.5">Ringkasan koneksi tidak memuat kata sandi atau kunci rahasia.</div>
      </div>`;
    }
    function openAnalyticsDetail(src, trigger) {
      analyticsDetailHandle = track(ui.drawer.open({ title: src.name, sub: src.detail, width: 640, body: analyticsDetailBody(src), onClose: function () {
        analyticsDetailHandle = null;
        restoreFocus(trigger, '[data-admin-action="analytics-detail"][data-source-id="' + src.id + '"]');
      } }));
      var hnd = analyticsDetailHandle;
      hnd.el.addEventListener('change', function (e) {
        var sel = e.target.closest ? e.target.closest('[data-source-sim]') : null;
        if (!sel) return;
        if (!requireSourceEdit()) return;
        var sid = src.id, val = sel.value;
        var saved = studio.update(function (s) {
          return Object.assign({}, s, {
            sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { sim: val }) : x; })
          });
        }) !== false;
        if (!saved) return;
        var cur = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
        if (cur) hnd.setBody(analyticsDetailBody(cur));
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
        toast: function (kind, msg) { if (kind === 'success' && !saveOk) return; toast(kind, msg); },
        onSave: function (src) {
          saveOk = false;
          if (!canAction('source.edit')) { toast('error', 'Peran akun aktif tidak berhak menambah atau mengubah sumber data.'); return false; }
          saveOk = studio.update(function (s) {
            return Object.assign({}, s, { sources: (s.sources || []).concat([src]) });
          }) !== false;
          return saveOk;
        },
        onClose: function () { wizHandle = null; }
      });
    }

    // ================= IMPORT TAB =================
    var SOURCES_SPEC = {
      pos: {
        id: 'pos', label: 'POS — Transaksi Penjualan', version: 'POS-FNB v1',
        hint: 'Struk/bill per transaksi. Dipakai untuk Sales & Conversion, Revenue per Visitor, Order Mix, Party Size.',
        columns: [
          ['transaction_id', true, 'ID transaksi unik per outlet; tidak boleh ganda dalam satu berkas'],
          ['outlet_code', true, 'Kode outlet — terdaftar di Outlet Master dan sama dengan outlet batch'],
          ['transaction_time', true, 'ISO 8601 dengan zona waktu, mis. 2026-09-28T10:00:00+07:00; tanggalnya = periode batch'],
          ['order_mode', true, 'dine_in | takeaway | drive_thru | delivery | unknown — isi unknown bila tidak diketahui'],
          ['status', true, 'completed | void | refund — hanya completed yang dihitung sebagai transaksi'],
          ['net_amount', true, 'gross − discount, sebelum pajak & service charge (angka tanpa pemisah ribuan)'],
          ['gross_amount', true, 'Nilai sebelum diskon & pajak'],
          ['discount_amount', false, 'Kosong = 0'],
          ['tax_amount', false, 'Untuk rekonsiliasi dengan laporan POS; tidak masuk revenue'],
          ['currency', false, 'ISO 4217, mis. IDR. Kosong = mata uang outlet'],
          ['item_count', true, 'Jumlah item dalam transaksi'],
          ['party_size', false, 'Jumlah tamu — hanya dibaca untuk dine_in'],
          ['order_id', 'cond', 'Wajib bila outlet memakai KDS — kunci gabung ke order_id KDS'],
          ['terminal_id', false, 'ID terminal kasir'],
          ['service_point_code', false, 'Kode service point (mis. kasir) — untuk metrik Served'],
          ['zone_code', false, 'Area tempat transaksi terjadi (mis. dining indoor/outdoor)'],
          ['category', false, 'Kategori utama transaksi — disimpan, belum dipakai di KPI'],
          ['cashier_id', false, 'Disimpan untuk rekonsiliasi; tidak ditampilkan per individu']
        ]
      },
      kds: {
        id: 'kds', label: 'KDS — Order, Meja & Drive-thru', version: 'KDS-FNB v2',
        hint: 'Stempel waktu per order. Dipakai untuk Order-to-Pickup, Table Utilization, dan Drive-thru Cycle Time.',
        columns: [
          ['order_id', true, 'ID order unik per outlet — dicocokkan ke order_id pada data POS'],
          ['outlet_code', true, 'Kode outlet — terdaftar di Outlet Master dan sama dengan outlet batch'],
          ['service_point_code', true, 'Kode service point terdaftar — nilai contoh REPLACE_WITH_… ditolak'],
          ['order_received_ts', true, 'Waktu order diterima (ISO 8601 + zona waktu)'],
          ['pickup_ts', 'cond', 'Waktu order diambil pelanggan. Isi minimal satu dari pickup_ts / ready_ts / service_complete_ts'],
          ['status', true, 'completed | cancelled — cancelled disimpan, tidak dihitung'],
          ['prep_start_ts', false, 'Waktu mulai disiapkan'],
          ['ready_ts', 'cond', 'Waktu order siap'],
          ['order_mode', false, 'Sama dengan POS; bila berbeda, nilai POS yang dipakai'],
          ['party_size', false, 'Dipakai bila POS kosong'],
          ['table_id', false, 'Meja — harus terdaftar di master meja outlet'],
          ['table_seats', false, 'Kursi meja; bila beda dengan master, nilai master dipakai'],
          ['occupied_start_ts', false, 'Meja mulai terisi — berpasangan dengan occupied_end_ts'],
          ['occupied_end_ts', false, 'Meja kosong kembali'],
          ['lane_enter_ts', false, 'Kendaraan masuk lajur drive-thru'],
          ['service_complete_ts', 'cond', 'Layanan drive-thru selesai'],
          ['station', false, 'Stasiun dapur, mis. grill / beverage'],
          ['transaction_id', false, 'Referensi cadangan ke POS bila order_id POS kosong']
        ]
      }
    };
    function outletNameOf(code) {
      var o = OUTLETS.filter(function (x) { return x.code === code || x.id === code; })[0];
      return o ? o.name : code;
    }
    function fmtId(n) { return Number(n || 0).toLocaleString('id-ID'); }
    function openImportModal(source) {
      impSt.modal = source;
      impSt.form = { outlet: OUTLETS[0] ? OUTLETS[0].code : '', period: '2026-08-20', file: '' };
      impSt.result = null;
      var spec = SOURCES_SPEC[source];
      modalHandle = track(ui.modal.open({
        title: 'Import ' + spec.label, sub: 'Unggah berkas .csv atau .xlsx hasil ekspor dari sistem tenant', width: 620,
        body: importModalBody(), footer: importModalFooter(),
        onClose: function () { modalHandle = null; impSt.modal = null; }
      }));
      modalHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') closeHandle(modalHandle);
        else if (act === 'validate-import') validateImport();
        else if (act === 'apply-import') applyImport();
        else if (act === 'unduh-ditolak') toast('success', 'Berkas baris tertolak diunduh.');
      });
      modalHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'imp-file') { impSt.form.file = t.value; impSt.result = null; modalHandle.setBody(importModalBody()); modalHandle.setFooter(importModalFooter()); }
        else if (k === 'imp-period') { impSt.form.period = t.value; impSt.result = null; modalHandle.setFooter(importModalFooter()); }
      });
      modalHandle.el.addEventListener('change', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'imp-outlet') { impSt.form.outlet = t.value; impSt.result = null; modalHandle.setBody(importModalBody()); modalHandle.setFooter(importModalFooter()); }
      });
    }
    function importModalFooter() {
      if (!impSt.result) {
        var dis = (!impSt.form.outlet || !impSt.form.period || !impSt.form.file);
        return h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm" data-admin-action="validate-import"${dis ? ' disabled' : ''}>Validasi Berkas</button>`;
      }
      return h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm" data-admin-action="apply-import"${impSt.result.accepted === 0 ? ' disabled' : ''}>${App.icon('CheckCircle2', 13)} Terapkan ${fmtId(impSt.result.accepted)} baris</button>`;
    }
    function importModalBody() {
      var f = impSt.form, spec = SOURCES_SPEC[impSt.modal], r = impSt.result;
      var head = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${ui.field({ label: 'Outlet', required: true, control: h`<select class="select" data-admin-field="imp-outlet">${OUTLETS.map(function (o) { return h`<option value="${o.code}"${o.code === f.outlet ? ' selected' : ''}>${o.name} (${o.code})</option>`; })}</select>` })}
        ${ui.field({ label: 'Periode (tanggal transaksi)', required: true, control: h`<input type="date" value="${f.period || ''}" data-admin-field="imp-period" class="input">` })}
      </div>
      ${ui.field({ label: 'Berkas', required: true, hint: "Prototype: ketik nama berkas untuk mensimulasikan unggahan. Sisipkan kata 'error' untuk melihat penanganan baris tertolak.", control: h`<input placeholder="mis. ${impSt.modal === 'kds' ? 'KDS' : 'POS'}-fnb-2026-08-20-v1.xlsx" value="${f.file || ''}" data-admin-field="imp-file" class="input">` })}`;
      if (!r && spec) {
        var wajib = spec.columns.filter(function (c) { return c[1] === true; }).map(function (c) { return c[0]; }).join(', ');
        head = h`${head}${ui.inlineNotice({ tone: 'info', body: h`Kolom wajib: ${wajib}.${impSt.modal === 'kds' ? ' Isi minimal satu dari pickup_ts, ready_ts, atau service_complete_ts.' : ''} Satu berkas hanya untuk <b>satu outlet dan satu tanggal</b> sesuai pilihan di atas. Baris yang tidak memenuhi akan ditolak dan dapat diunduh untuk diperbaiki.` })}`;
      }
      if (r) {
        head = h`${head}<div style="margin-top:4px">
          ${r.replaces ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: h`Periode ini sudah pernah diunggah pada batch <b>${r.replaces}</b>. Melanjutkan akan<b> menggantikan</b> batch tersebut, bukan menambah data baru.` })}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
            ${metaCell('Baris terbaca', fmtId(r.total), true)}
            ${metaCell('Valid', fmtId(r.accepted), true, 'var(--chart-2)')}
            ${metaCell('Ditolak', r.rejected ? fmtId(r.rejected) : '—', true, r.rejected ? 'var(--down)' : undefined)}
          </div>
          ${r.rejected > 0 ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: h`${r.rejected} baris tidak lolos validasi. <b data-admin-action="unduh-ditolak" style="cursor:pointer;text-decoration:underline">Unduh baris tertolak</b> — perbaiki lalu unggah ulang periode yang sama.` })}</div>` : ''}
          ${r.accepted === 0 ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'down', body: 'Tidak ada baris valid — berkas tidak dapat diterapkan.' })}</div>` : ''}
        </div>`;
      }
      return head;
    }
    function validateImport() {
      var f = impSt.form;
      if (!f.outlet || !f.period || !f.file) return;
      var total = 200 + Math.round(String(f.file).length * 7);
      var rejected = String(f.file).toLowerCase().indexOf('error') >= 0 ? Math.round(total * 0.12) : 0;
      var replaces = impSt.batches.filter(function (b) { return b.source === impSt.modal && b.outlet === f.outlet && b.period === f.period; })[0] || null;
      impSt.result = { total: total, rejected: rejected, accepted: total - rejected, replaces: replaces ? replaces.id : null };
      modalHandle.setBody(importModalBody()); modalHandle.setFooter(importModalFooter());
    }
    function applyImport() {
      var r = impSt.result, f = impSt.form, source = impSt.modal;
      if (!r) return;
      var status = r.accepted === 0 ? 'rejected' : r.rejected > 0 ? 'partial' : 'applied';
      var next = { id: 'BATCH-' + String(190 + impSt.batches.length).padStart(4, '0'), source: source, outlet: f.outlet, period: f.period, rows: r.accepted, rejected: r.rejected, status: status, at: '2026-08-20 09:15', by: 'Rahmat Hidayat' };
      impSt.batches = [next].concat(impSt.batches.filter(function (x) { return !(x.source === source && x.outlet === f.outlet && x.period === f.period); }));
      closeHandle(modalHandle); modalHandle = null;
      toast(status === 'rejected' ? 'error' : status === 'partial' ? 'info' : 'success', r.replaces
        ? 'Batch ' + r.replaces + ' digantikan — ' + r.accepted + ' baris diterapkan.'
        : r.accepted + ' baris diterapkan' + (r.rejected ? ', ' + r.rejected + ' ditolak' : '') + '.');
      render();
    }
    function reqBadge(req) {
      if (req === true) return h`<span class="badge badge-critical" style="font-size:9px">WAJIB</span>`;
      if (req === 'cond') return h`<span class="badge badge-warn" style="font-size:9px">BERSYARAT</span>`;
      return h`<span style="font-size:10.5px;color:var(--text-300)">opsional</span>`;
    }
    function renderImport() {
      var rows = impSt.filterSource === 'all' ? impSt.batches : impSt.batches.filter(function (b) { return b.source === impSt.filterSource; });
      var kpi = {
        applied: impSt.batches.filter(function (b) { return b.status === 'applied'; }).length,
        partial: impSt.batches.filter(function (b) { return b.status === 'partial'; }).length,
        rejected: impSt.batches.filter(function (b) { return b.status === 'rejected'; }).length,
        rowsTotal: impSt.batches.reduce(function (s, b) { return s + b.rows; }, 0)
      };
      var specCards = [SOURCES_SPEC.pos, SOURCES_SPEC.kds].map(function (s) {
        return ui.sectionCard({
          title: s.label, sub: s.hint + ' · Template ' + s.version + ', ' + s.columns.length + ' kolom',
          actions: h`<button type="button" class="btn-sm-ghost" data-admin-action="unduh-template" data-template="${s.version}">${App.icon('Download', 12)} Template</button>`,
          body: h`<table class="table dtable" style="background:transparent"><thead><tr><th>Kolom</th><th style="width:80px">Wajib</th><th>Keterangan</th></tr></thead><tbody>${s.columns.map(function (c) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${c[0]}</td><td>${reqBadge(c[1])}</td><td style="font-size:11.5px;color:var(--text-300)">${c[2]}</td></tr>`; })}</tbody></table>`
        });
      });
      var historyBody;
      if (impSt.mock === 'loading') {
        historyBody = h`<table class="table dtable"><thead><tr><th style="width:28px"></th><th>Batch</th><th>Sumber</th><th>Outlet</th><th>Periode</th><th>Baris</th><th>Status</th><th>Diunggah</th><th>Aksi</th></tr></thead>${ui.tableSkeleton(9, 4)}</table>`;
      } else {
        var bodyRows = [];
        if (rows.length === 0) bodyRows.push(h`<tr><td colspan="9" style="padding:0">${ui.emptyState({ icon: 'FileSpreadsheet', title: 'Belum ada batch', hint: 'Unggah berkas POS atau KDS untuk mulai mengisi data ESTHINK.' })}</td></tr>`);
        rows.forEach(function (b) {
          var meta = IMPORT_STATUS_META[b.status], open = impSt.expanded === b.id;
          bodyRows.push(h`<tr>
            <td><button type="button" class="btn-sm-ghost" data-admin-action="toggle-batch" data-batch-id="${b.id}" aria-label="${open ? 'Tutup detail' : 'Lihat detail batch'}" style="padding:2px 4px">${App.icon(open ? 'ChevronDown' : 'ChevronRight', 13)}</button></td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${b.id}</td>
            <td><span class="tag" style="font-size:9.5px">${String(b.source).toUpperCase()}</span></td>
            <td style="font-size:12px;color:var(--text-100)">${outletNameOf(b.outlet)}</td>
            <td style="font-family:var(--font-mono);font-size:11px">${b.period}</td>
            <td style="font-family:var(--font-mono);font-size:11.5px">${fmtId(b.rows)}${b.rejected > 0 ? h`<span style="color:var(--down)"> · ${fmtId(b.rejected)} ditolak</span>` : ''}</td>
            <td><span class="badge ${meta.badge}">${App.icon(meta.icon, 10)} ${meta.label}</span></td>
            <td style="font-size:11px;color:var(--text-300)"><div style="font-family:var(--font-mono)">${b.at}</div><div>${b.by}</div></td>
            <td><div style="display:flex;gap:5px">
              ${b.rejected > 0 ? h`<button type="button" class="btn-sm-ghost" title="Unduh baris yang ditolak" aria-label="Unduh baris yang ditolak" data-admin-action="unduh-baris-tolak" data-batch-id="${b.id}" style="padding:3px 8px">${App.icon('Download', 12)}</button>` : ''}
              <button type="button" class="btn-sm-ghost" title="Tarik kembali batch ini" aria-label="Tarik kembali batch ini" data-admin-action="rollback-batch" data-batch-id="${b.id}" ${isImportAdmin ? '' : 'disabled'} style="padding:3px 8px;color:var(--down)">${App.icon('Trash2', 12)}</button>
            </div></td>
          </tr>`);
          if (open) {
            bodyRows.push(h`<tr><td colspan="9" style="background:var(--bg-overlay);padding:12px 16px">
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;font-size:11.5px">
                ${metaCell('Kunci idempotensi', b.source + '·' + b.outlet + '·' + b.period, true)}
                ${metaCell('Baris diterima', fmtId(b.rows), true)}
                ${metaCell('Baris ditolak', b.rejected ? fmtId(b.rejected) : '—', true)}
                ${metaCell('Diunggah oleh', b.by, false)}
              </div>
              ${b.rejected > 0 ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: h`${fmtId(b.rejected)} baris ditolak — penyebab tersering: <b>order_mode</b> atau <b>status</b> di luar daftar nilai, timestamp tanpa zona waktu, <b>net_amount</b> tidak sama dengan gross − discount, atau kode outlet/service point tidak terdaftar. Unduh berkas penolakan, perbaiki, lalu unggah ulang periode yang sama.` })}</div>` : ''}
              ${b.status === 'rejected' ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'down', body: h`Seluruh baris ditolak — tidak ada data periode ini di ESTHINK. KPI outlet terkait ditandai <b>PARTIAL</b> sampai batch valid diunggah.` })}</div>` : ''}
            </td></tr>`);
          }
        });
        historyBody = h`<table class="table dtable"><thead><tr><th style="width:28px"></th><th>Batch</th><th>Sumber</th><th>Outlet</th><th>Periode</th><th>Baris</th><th>Status</th><th>Diunggah</th><th>Aksi</th></tr></thead><tbody>${bodyRows}</tbody></table>`;
      }
      var actions = isImportAdmin ? h`<div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" data-admin-action="open-import" data-source="kds">${App.icon('Upload', 13)} Import KDS</button><button type="button" class="btn-sm" data-admin-action="open-import" data-source="pos">${App.icon('Upload', 13)} Import POS</button></div>` : '';
      var body = h`
        <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`<b>Tanpa integrasi langsung.</b> Tenant mengekspor data dari sistem POS/KDS miliknya, lalu mengunggahnya ke sini per outlet per hari. ESTHINK tidak menyimpan kredensial dan tidak mengakses sistem kasir maupun dapur. Satu batch dikunci oleh kombinasi <b>sumber + outlet + periode</b> — unggah ulang periode yang sama akan <b>menggantikan</b> batch sebelumnya, bukan menambah duplikat.` })}</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${ui.kpiCard({ label: 'Batch diterapkan', value: kpi.applied, tone: 'up', icon: 'CheckCircle2' })}
          ${ui.kpiCard({ label: 'Sebagian ditolak', value: kpi.partial, tone: 'warn', icon: 'AlertTriangle' })}
          ${ui.kpiCard({ label: 'Batch ditolak', value: kpi.rejected, tone: 'down', icon: 'XCircle' })}
          ${ui.kpiCard({ label: 'Total baris masuk', value: fmtId(kpi.rowsTotal), tone: 'cyan', icon: 'FileSpreadsheet' })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">${specCards}</div>
        ${ui.sectionCard({ title: 'Riwayat Import', sub: 'Setiap batch dapat ditarik kembali (rollback) bila datanya keliru', pad: false, body: historyBody, actions: h`<select aria-label="Filter sumber" class="select" data-admin-field="import-filter" style="width:190px;padding:5px 10px;cursor:pointer"><option value="all"${impSt.filterSource === 'all' ? ' selected' : ''}>Semua sumber</option><option value="pos"${impSt.filterSource === 'pos' ? ' selected' : ''}>POS</option><option value="kds"${impSt.filterSource === 'kds' ? ' selected' : ''}>KDS</option></select>` })}
        <div style="margin-top:12px;font-size:11.5px;color:var(--text-300);line-height:1.7">${App.icon('Clock', 12, { style: 'vertical-align:-2px;margin-right:5px' })}Data yang belum diunggah membuat KPI outlet terkait ditandai <b>PARTIAL</b>, bukan dihitung sebagai nol — supaya angka rendah karena data belum masuk tidak terbaca sebagai penurunan performa.</div>`;
      el.innerHTML = String(pageShell('Import Data (POS & KDS)', 'ESTHINK mengonsumsi berkas, bukan terhubung langsung ke sistem POS/KDS tenant', actions, body));
    }

    // ================= MAPPING TAB =================
    function devStateOf(m) {
      var src = (D.DATA_SOURCES || []).filter(function (x) { return x.id === m.sourceId; })[0] || null;
      var col = src ? (D.COLLECTORS || []).filter(function (c) { return c.id === src.collectorId; })[0] || null : null;
      var stt = 'unknown';
      try { stt = src ? H.sourceState(src, col || undefined) : 'unknown'; } catch (e) {}
      try { return H.channelState(m, stt); } catch (e) { return 'unknown'; }
    }
    function mappingLabelOf(m) {
      if (!m.outletId) return '—';
      var outlet = OUTLETS.filter(function (o) { return o.id === m.outletId; })[0] || null;
      var zone = m.zoneId ? (D.zonesForOutlet(m.outletId) || []).filter(function (z) { return z.id === m.zoneId; })[0] || null : null;
      var sp = m.spId ? (D.servicePointsForOutlet(m.outletId) || []).filter(function (s) { return s.id === m.spId; })[0] || null : null;
      var parts = [];
      if (outlet) parts.push(outlet.name);
      if (zone) parts.push(zone.name);
      if (sp) parts.push(sp.name);
      return parts.join(' › ') || '—';
    }
    function openMapModal(ch) {
      mapSt.errors = {};
      mapSt.targetId = ch.id;
      mapSt.form = { outletId: ch.outletId || '', zoneId: ch.zoneId || '', spId: ch.spId || '', effective: today() };
      modalHandle = track(ui.modal.open({
        title: 'Petakan Channel — ' + ch.raw, sub: ch.reason || 'Pilih outlet, zona, dan service point tujuan', width: 520,
        body: mappingFormBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm" data-admin-action="save-mapping">Simpan Mapping</button>`,
        onClose: function () { modalHandle = null; mapSt.targetId = null; }
      }));
      modalHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') closeHandle(modalHandle);
        else if (act === 'save-mapping') saveMapping();
      });
      modalHandle.el.addEventListener('change', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'map-outlet') { mapSt.form.outletId = t.value; mapSt.form.zoneId = ''; mapSt.form.spId = ''; modalHandle.setBody(mappingFormBody()); }
        else if (k === 'map-zone') mapSt.form.zoneId = t.value;
        else if (k === 'map-sp') mapSt.form.spId = t.value;
        else if (k === 'map-effective') mapSt.form.effective = t.value;
      });
      modalHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'map-effective') mapSt.form.effective = t.value;
      });
    }
    function mappingFormBody() {
      var f = mapSt.form, errs = mapSt.errors;
      var zoneOpts = f.outletId ? (D.zonesForOutlet(f.outletId) || []) : [];
      var spOpts = f.outletId ? (D.servicePointsForOutlet(f.outletId) || []) : [];
      return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
        ${ui.field({ label: 'Outlet', required: true, span: 2, error: errs.outletId, control: h`<select class="select" data-admin-field="map-outlet"><option value=""${!f.outletId ? ' selected' : ''}>— pilih outlet —</option>${OUTLETS.map(function (o) { return h`<option value="${o.id}"${o.id === f.outletId ? ' selected' : ''}>${o.name}</option>`; })}</select>` })}
        ${ui.field({ label: 'Zona', required: true, span: 1, error: errs.zoneId, hint: !f.outletId ? 'pilih outlet dulu' : undefined, control: h`<select class="select" data-admin-field="map-zone"${!f.outletId ? ' disabled' : ''}><option value=""${!f.zoneId ? ' selected' : ''}>— pilih zona —</option>${zoneOpts.map(function (z) { return h`<option value="${z.id}"${z.id === f.zoneId ? ' selected' : ''}>${z.name}</option>`; })}</select>` })}
        ${ui.field({ label: 'Service Point', span: 1, hint: 'opsional', control: h`<select class="select" data-admin-field="map-sp"${!f.outletId ? ' disabled' : ''}><option value=""${!f.spId ? ' selected' : ''}>— tidak ada —</option>${spOpts.map(function (s) { return h`<option value="${s.id}"${s.id === f.spId ? ' selected' : ''}>${s.name}</option>`; })}</select>` })}
        ${ui.field({ label: 'Effective date', span: 2, control: h`<input type="date" value="${f.effective || ''}" data-admin-field="map-effective" class="input">` })}
      </div>`;
    }
    function saveMapping() {
      var errs = {};
      if (!mapSt.form.outletId) errs.outletId = 'Outlet wajib dipilih';
      if (!mapSt.form.zoneId) errs.zoneId = 'Zona wajib dipilih';
      mapSt.errors = errs;
      if (Object.keys(errs).length) { modalHandle.setBody(mappingFormBody()); return; }
      mapSt.mappings = mapSt.mappings.map(function (m) {
        if (m.id !== mapSt.targetId) return m;
        var o = clone(m);
        o.outletId = mapSt.form.outletId; o.zoneId = mapSt.form.zoneId; o.spId = mapSt.form.spId || null;
        o.status = 'mapped'; o.effective = mapSt.form.effective; delete o.reason;
        return o;
      });
      closeHandle(modalHandle); modalHandle = null;
      toast('success', 'Channel dipetakan');
      render();
    }
    function renderMapping() {
      var counts = {
        total: mapSt.mappings.length,
        mapped: mapSt.mappings.filter(function (m) { return m.status === 'mapped'; }).length,
        unmapped: mapSt.mappings.filter(function (m) { return m.status === 'unmapped'; }).length,
        bermasalah: mapSt.mappings.filter(function (m) { return ['no_signal', 'error', 'unknown'].indexOf(devStateOf(m)) >= 0; }).length
      };
      var filtered = mapSt.mapTab === 'all' ? mapSt.mappings : mapSt.mappings.filter(function (m) { return m.status === mapSt.mapTab; });
      var tableBody;
      if (mapSt.mock === 'loading') tableBody = ui.tableSkeleton(7, 5);
      else if (filtered.length === 0) tableBody = h`<tbody><tr><td colspan="7">${ui.emptyState({ icon: 'Video', title: 'Tidak ada channel pada status ini', hint: 'Coba pilih tab status lain.' })}</td></tr></tbody>`;
      else tableBody = h`<tbody>${filtered.map(function (m) {
          var src = (D.DATA_SOURCES || []).filter(function (s) { return s.id === m.sourceId; })[0] || null;
          var dst = devStateOf(m);
          var dmeta = H.CHANNEL_STATE[dst] || { cls: 'badge-unknown', label: dst };
          var title = m.deviceError || (m.lastEventSec == null ? 'Belum pernah menerima event' : 'Event terakhir ' + H.fmtDurasi(m.lastEventSec) + ' lalu');
          return h`<tr>
            <td style="font-family:var(--font-mono);font-size:12px;color:var(--text-100)">${m.raw}</td>
            <td style="font-size:12px;color:var(--text-100)" title="${src ? (src.vendor || '') : ''}">${src ? (src.name || m.sourceId) : m.sourceId}${src && src.vendor ? h`<div style="font-size:10.5px;color:var(--text-300)">${src.vendor}</div>` : ''}</td>
            <td><span class="badge ${dmeta.cls}" title="${title}">${dmeta.label}</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${m.lastEventSec == null ? 'belum ada event' : H.fmtDurasi(m.lastEventSec) + ' lalu'}</div></td>
            <td style="font-size:12px;color:${m.outletId ? 'var(--text-100)' : 'var(--text-300)'}">${mappingLabelOf(m)}</td>
            <td><span class="badge ${STATUS_BADGE_MAP[m.status] || 'badge-unknown'}">${STATUS_LABEL_MAP[m.status] || m.status}</span></td>
            <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${m.effective || '—'}</td>
            <td><button type="button" class="btn-sm-outline" data-admin-action="open-map" data-channel-id="${m.id}">${App.icon('MapPin', 12)} Petakan</button></td>
          </tr>`;
        })}</tbody>`;
      var body = h`
        <div class="g4 mb-4">
          ${ui.kpiCard({ label: 'Total Channel', value: String(counts.total), tone: 'cyan', icon: 'Video' })}
          ${ui.kpiCard({ label: 'Mapped', value: String(counts.mapped), tone: 'up', icon: 'CheckCircle2' })}
          ${ui.kpiCard({ label: 'Unmapped', value: String(counts.unmapped), tone: 'warn', icon: 'Ban' })}
          ${ui.kpiCard({ label: 'Device Bermasalah', value: String(counts.bermasalah), tone: 'down', icon: 'SignalLow', sub: 'tidak ada sinyal / error' })}
        </div>
        <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: h`Event dari channel <b>unmapped</b> tidak masuk KPI sampai pemetaan outlet/zona valid. Status device terpisah: channel yang sudah dipetakan pun tidak menghasilkan data bila perangkatnya tidak mengirim sinyal.` })}</div>
        <div class="fbar">${ui.tabs({ id: 'mapping-status-tabs', value: mapSt.mapTab, tabs: [{ id: 'all', label: 'Semua', count: counts.total }, { id: 'mapped', label: 'Mapped', count: counts.mapped }, { id: 'unmapped', label: 'Unmapped', count: counts.unmapped }] })}</div>
        ${ui.sectionCard({ title: 'Daftar Channel', pad: false, body: h`
          <table class="table dtable"><thead><tr><th>Raw Channel</th><th>Nama Source</th><th>Status Device</th><th>Mapping saat ini</th><th>Status Mapping</th><th>Effective</th><th></th></tr></thead>${tableBody}</table>
          <div style="padding:10px 14px;border-top:1px solid var(--border-dim);font-size:11.5px;color:var(--text-300);line-height:1.75"><b>Status device</b> — Aktif: ada event ≤ ${H.THRESHOLDS.channel.noSignalSec / 60} menit terakhir · Tidak ada sinyal: lewat dari itu atau belum pernah mengirim · Error: perangkat/VMS melaporkan gangguan (mis. video loss) · Tidak diketahui: Collector yang menangani Source-nya sedang tidak melapor, sehingga kondisi perangkat belum dapat dipastikan.<br><b>Status mapping</b> — hanya Mapped atau Unmapped. Kondisi perangkat tidak pernah mengubah status mapping.</div>` })}`;
      el.innerHTML = String(pageShell('Pemetaan Kamera ke Zona', 'Petakan channel ke outlet, zona, dan service point. Status mapping dan kondisi perangkat dinilai terpisah.', '', body));
    }

    // ---- helper tabs (outlets/zones/license/audit) ----
    var HELPER_TABS = {
      outlets: { file: 'js/pages/esthink/components/admin-outlets.js', global: 'AdminOutletsTab' },
      zones: { file: 'js/pages/esthink/components/admin-zones.js', global: 'AdminZonesTab' },
      studio: { file: 'js/pages/esthink/components/admin-studio-limits.js', global: 'AdminStudioLimitsTab' },
      license: { file: 'js/pages/esthink/components/admin-license.js', global: 'AdminLicenseTab' },
      audit: { file: 'js/pages/esthink/components/admin-audit.js', global: 'AdminAuditTab' }
    };
    var helperDispose = null, helperTab = null, helperMountSeq = 0;
    function disposeHelper() {
      helperMountSeq++;
      if (helperDispose) { try { helperDispose(); } catch (e) {} helperDispose = null; }
      helperTab = null;
    }
    function helperEnv() {
      return {
        libs: { D: D, S: S, B: B, W: W, SH: SH }, tenantName: ctx.tenantName || null, role: role,
        isDisposed: function () { return disposed; },
        pageShell: pageShell, toast: toast, track: track, closeHandle: closeHandle, navigateTo: navigateTo
      };
    }
    async function mountHelper(tab) {
      if (helperTab === tab) return;
      var def = HELPER_TABS[tab];
      if (!def) return;
      var seq = ++helperMountSeq;
      helperTab = tab;
      el.innerHTML = String(pageShell((tabDefs.filter(function (d) { return d.id === tab; })[0] || {}).label || '', '', ui.tableSkeleton(5, 6)));
      try {
        await App.load(def.file);
        if (disposed || seq !== helperMountSeq || st.tab !== tab) return;
        var tabObj = window[def.global];
        if (!tabObj || typeof tabObj.mount !== 'function') throw new Error('Helper tab ' + tab + ' tidak tersedia');
        helperDispose = await tabObj.mount(el, helperEnv());
      } catch (e) {
        if (!disposed && seq === helperMountSeq && st.tab === tab) el.innerHTML = String(ui.errorState({ message: errMsg(e) }));
      }
    }

    function render() {
      if (disposed) return;
      if (st.tab === 'sources') renderSources();
      else if (st.tab === 'import') renderImport();
      else if (st.tab === 'mapping') renderMapping();
      else if (HELPER_TABS[st.tab]) { mountHelper(st.tab); }
    }

    // ---------- page delegation ----------
    function onClick(e) {
      var pageTab = e.target.closest ? e.target.closest('[data-va3-page-tab]') : null;
      if (pageTab) { var tid = pageTab.getAttribute('data-va3-page-tab'); if (tid !== st.tab) enterTab(tid); return; }
      var stepBtn = e.target.closest ? e.target.closest('[data-bi-step]') : null;
      if (stepBtn) {
        var stTab = stepBtn.getAttribute('data-bi-step-tab');
        navigateTo(stepBtn.getAttribute('data-bi-step'), stTab ? { _tab: stTab } : undefined);
        return;
      }
      var tabBtn = e.target.closest ? e.target.closest('[data-va3-tab]') : null;
      if (tabBtn && st.tab === 'mapping') { mapSt.mapTab = tabBtn.getAttribute('data-va3-tab'); render(); return; }
      var subBtn = e.target.closest ? e.target.closest('[data-source-tab]') : null;
      if (subBtn && st.tab === 'sources') { setSourceTab(subBtn.getAttribute('data-source-tab')); return; }
      if (st.tab === 'sources' && TC.onClick(e, { openWizard: function () { openWizard(null, 1, 'target'); }, navigate: navigateTo })) return;
      var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-admin-action');

      if (st.tab === 'sources') {
        if (act === 'open-csv') { if (requireSourceEdit()) openCsvModal(); }
        else if (act === 'open-collector') { if (requireSourceEdit()) openCollectorModal(); }
        else if (act === 'open-add-source') { if (requireSourceEdit()) openAddSource(); }
        else if (act === 'domain-chip') { srcSt.domainFilter = b.getAttribute('data-domain'); srcSt.typeFilter = 'all'; render(); }
        else if (act === 'collector-token') { if (!requireSourceEdit()) return; var c1 = srcSt.collectors.filter(function (c) { return c.id === b.getAttribute('data-collector-id'); })[0]; if (c1) openTokenModal(c1); }
        else if (act === 'collector-download') { var c2 = srcSt.collectors.filter(function (c) { return c.id === b.getAttribute('data-collector-id'); })[0]; toast('success', 'Mengunduh esthink-collector-' + (c2 && c2.version !== '—' ? c2.version : 'latest') + '-setup.exe'); }
        else if (act === 'test-source') { e.stopPropagation(); testConn(b.getAttribute('data-source-id')); }
        else if (act === 'open-detail') { var s = srcSt.sources.filter(function (x) { return x.id === b.getAttribute('data-source-id'); })[0]; if (s) openDetail(s, b); }
        else if (act === 'analytics-detail') { var s2 = (studio.get().sources || []).filter(function (x) { return x.id === b.getAttribute('data-source-id'); })[0]; if (s2) openAnalyticsDetail(s2, b); }
        else if (act === 'analytics-sync') {
          if (!requireSourceEdit()) return;
          var sid = b.getAttribute('data-source-id');
          var curSrc = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
          if (curSrc && simOf(curSrc) !== 'ok') { toast('error', syncFailMessage(curSrc)); return; }
          var savedSync = studio.update(function (s) {
            return Object.assign({}, s, {
              sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { lastSync: '25 Nov 2026 14:35', status: 'ok' }) : x; })
            });
          }) !== false;
          if (savedSync) toast('success', 'Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard');
        }
        else if (act === 'analytics-model') { if (!canAction('question.create')) { toast('error', 'Peran akun aktif tidak berhak membuka Question.'); return; } navigateTo('esthink-bi-question'); }
        else if (act === 'analytics-add') { if (requireSourceEdit()) openWizard(null, 1); }
        else if (act === 'analytics-connect') { if (requireSourceEdit()) openWizard(b.getAttribute('data-connector'), 2); }
      } else if (st.tab === 'import') {
        if (act === 'open-import') openImportModal(b.getAttribute('data-source'));
        else if (act === 'unduh-template') toast('success', 'Template ' + b.getAttribute('data-template') + ' diunduh (sheet ' + (b.getAttribute('data-template') || '').split(' ')[0].toUpperCase() + ' + Petunjuk, contoh 1 baris).');
        else if (act === 'toggle-batch') { var bid = b.getAttribute('data-batch-id'); impSt.expanded = impSt.expanded === bid ? null : bid; render(); }
        else if (act === 'unduh-baris-tolak') { var bb = impSt.batches.filter(function (x) { return x.id === b.getAttribute('data-batch-id'); })[0]; if (bb) toast('success', bb.rejected + ' baris ditolak dari ' + bb.id + ' diunduh sebagai CSV.'); }
        else if (act === 'rollback-batch') {
          if (!isImportAdmin) return;
          var rb = impSt.batches.filter(function (x) { return x.id === b.getAttribute('data-batch-id'); })[0];
          if (rb) { impSt.batches = impSt.batches.filter(function (x) { return x.id !== rb.id; }); toast('info', 'Batch ' + rb.id + ' ditarik kembali — data periode ' + rb.period + ' dihapus dari ESTHINK.'); render(); }
        }
      } else if (st.tab === 'mapping') {
        if (act === 'open-map') { var ch = mapSt.mappings.filter(function (m) { return m.id === b.getAttribute('data-channel-id'); })[0]; if (ch) openMapModal(ch); }
      }
    }
    function onKeydown(e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-admin-action') === 'open-detail') {
        e.preventDefault();
        var s = srcSt.sources.filter(function (x) { return x.id === e.target.getAttribute('data-source-id'); })[0];
        if (s) openDetail(s, e.target);
      }
    }
    function onChange(e) {
      var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
      if (!t) return;
      var k = t.getAttribute('data-admin-field');
      if (k === 'type-filter' && st.tab === 'sources') { srcSt.typeFilter = t.value; render(); }
      else if (k === 'import-filter' && st.tab === 'import') { impSt.filterSource = t.value; render(); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKeydown);
    el.addEventListener('change', onChange);

    render();

    return function cleanup() {
      disposed = true;
      try { studio.dispose(); } catch (e) {}
      disposeHelper();
      timers.forEach(clearTimeout);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKeydown);
      el.removeEventListener('change', onChange);
      closeDialogs();
    };
  });
})();
