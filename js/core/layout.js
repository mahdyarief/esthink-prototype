import './document-brief.js';
// ============================================================================
// VA2 — v2 layout: sidebars, topbar, Admin Console shell.
// Port of the product shell chrome of HEAD:src/App.jsx and the Admin Console
// chrome of HEAD:src/AdminApp.jsx, plus HEAD:src/components/GlobalSearch.jsx
// and HEAD:src/components/SupportBanner.jsx. Gating rules (can/inShell/
// allowed, productLicensed) follow HEAD:src/lib/shell.js. Same class names and
// inline styles as the React originals so assets/css/app.css renders it alike.
// Contract: App.layout.mount(rootEl, { shell }) ->
//   { outlet, update(activeNavId), setBadge(navId, n), destroy() }
// ============================================================================
(function (global) {
  'use strict';

  var App = global.App;

  // --- small helpers (fallback if App.h / App.css are not ready yet) -------
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function Trusted(s) { this.__html = String(s == null ? '' : s); }
  Trusted.prototype.toString = function () { return this.__html; };
  function valueToHtml(v) {
    if (v == null || v === false) return '';
    if (v instanceof Trusted) return v.__html;
    if (v && typeof v === 'object' && '__html' in v) return v.__html;
    if (Array.isArray(v)) return v.map(valueToHtml).join('');
    return esc(v);
  }
  function fallbackH(strings) {
    var out = '';
    for (var i = 0; i < strings.length; i++) {
      out += strings[i];
      if (i + 1 < arguments.length) out += valueToHtml(arguments[i + 1]);
    }
    return new Trusted(out);
  }
  function raw(s) { return App && typeof App.raw === 'function' ? App.raw(s) : new Trusted(s); }
  function H() { return (App && typeof App.h === 'function' ? App.h : fallbackH).apply(null, arguments); }
  function cssText(obj) {
    if (App && typeof App.css === 'function') return App.css(obj);
    return Object.keys(obj).map(function (k) {
      var v = obj[k];
      var prop = k.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
      return prop + ':' + (typeof v === 'number' ? v + 'px' : v);
    }).join(';');
  }
  // App.icon returns a Safe value per contract; wrap plain-string results
  // (older icons.js) with raw() so markup is never escaped. Never String() a
  // Safe value before it is interpolated (V2-CONTRACTS section 6).
  function icon(name, size, attrs) {
    var v;
    if (App && typeof App.icon === 'function') v = App.icon(name, size, attrs);
    else v = '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>';
    if (v && typeof v === 'object' && '__html' in v) return v;
    return raw(v == null ? '' : String(v));
  }
  function libSync(id) {
    try { return App && typeof App.libSync === 'function' ? App.libSync(id) : null; } catch (e) { return null; }
  }

  // --- PRODUCTS / shell helpers (HEAD:src/lib/shell.js) ---------------------
  var PRODUCTS = {
    admin:   { id: 'admin',   label: 'Admin Console', host: 'admin',   sub: 'Platform · lintas company' },
    esopt:   { id: 'esopt',   label: 'ESOPT',         host: 'esopt',   sub: 'Precision Performance' },
    esthink: { id: 'esthink', label: 'ESTHINK',       host: 'esthink', sub: 'Retail & F&B Intelligence' },
  };
  var ESOPT_MODULES = ['it', 'fleet', 'manufacturing', 'healthcare', 'building'];
  var CROSS_SHELL_MENUS = ['ai-chat', 'noc', 'ticketing', 'alerts', 'reports', 'audit'];
  var PLATFORM_NAV = new Set(['location-hierarchy', 'topo-groups', 'integrations', 'display-settings', 'users', 'alerts', 'audit-log']);

  function productLicensed(entitled, product) {
    if (!entitled) return true;
    if (product === 'esthink') return entitled.has('retail');
    return ESOPT_MODULES.some(function (m) { return entitled.has(m); });
  }
  function inShell(product, menuId) {
    if (product === 'esthink') return menuId === 'retail' || CROSS_SHELL_MENUS.indexOf(menuId) >= 0;
    return menuId !== 'retail';
  }
  function navInShell(product, navId) {
    var isEsthinkNav = navId.indexOf('esthink-') === 0;
    if (product === 'esthink') {
      return isEsthinkNav || PLATFORM_NAV.has(navId) || navId === 'chat' ||
        navId.indexOf('noc') === 0 || navId.indexOf('ticket-') === 0;
    }
    return !isEsthinkNav;
  }
  function shellHost(id) {
    var parts = location.hostname.split('.');
    if (PRODUCTS[parts[0]]) return [id].concat(parts.slice(1)).join('.');
    return location.hostname + '/?app=' + id;
  }
  function resolveShell() {
    var q = new URLSearchParams(location.search).get('app');
    if (q && PRODUCTS[q]) return q;
    var hst = location.hostname.split('.')[0];
    if (PRODUCTS[hst]) return hst;
    return null;
  }
  var MODE_LABEL = { read: 'hanya lihat', write: 'bisa ubah' };
  function elapsedLabel(s, now) {
    if (!s || !s.startedAt) return '';
    var total = Math.max(0, Math.floor(((now || Date.now()) - s.startedAt) / 1000));
    var hh = Math.floor(total / 3600), mm = Math.floor((total % 3600) / 60), ss = total % 60;
    var p = function (n) { return String(n).padStart(2, '0'); };
    return hh > 0 ? hh + ':' + p(mm) + ':' + p(ss) : mm + ':' + p(ss);
  }
  function startedAtLabel(s) {
    return s && s.startedAt ? new Date(s.startedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  }

  // --- breadcrumbs: bc arrays copied from NAV in HEAD:src/App.jsx ----------
  var BC = {
    'dashboard': ['Dashboard', 'Operasional'],
    'dashboard-cfo': ['Dashboard', 'Dashboard Finansial'],
    'cfo-exec': ['Dashboard', 'CFO Dashboard'],
    'alert-center': ['Platform', 'Alert Center'],
    'reports': ['Platform', 'Reports'],
    'audit-log': ['Platform', 'Audit Log'],
    'chat': ['AI Chat Interface'],
    'noc': ['NOC Wallboard', 'Semua'],
    'noc-it': ['NOC Wallboard', 'IT Infrastructure'],
    'noc-fleet': ['NOC Wallboard', 'Fleet & Vehicle'],
    'noc-mfg': ['NOC Wallboard', 'Manufacturing'],
    'noc-hc': ['NOC Wallboard', 'Healthcare'],
    'noc-bld': ['NOC Wallboard', 'Building'],
    'topology': ['IT Infrastructure', 'Monitoring', 'Network Topology'],
    'servers': ['IT Infrastructure', 'Monitoring', 'Servers & Apps'],
    'telegraf': ['Platform', 'Agent Management'],
    'registry': ['IT Infrastructure', 'Asset Intelligence', 'Registry'],
    'it-devicemap': ['IT Infrastructure', 'Monitoring', 'Device Map'],
    'capacity': ['IT Infrastructure', 'Asset Intelligence', 'Capacity'],
    'nms': ['IT Infrastructure', 'Monitoring', 'Monitoring Perangkat'],
    'ip-management': ['IT Infrastructure', 'Asset NMS', 'IP Management'],
    'ssl-certs': ['IT Infrastructure', 'Asset NMS', 'SSL Certificates'],
    'it-analytics': ['IT Infrastructure', 'AI & Analytics'],
    'cfo': ['IT Infrastructure', 'Financial Intelligence', 'Dashboard Finansial'],
    'fleet-map': ['Fleet & Vehicle', 'Monitoring', 'Live Map'],
    'fleet-registry': ['Fleet & Vehicle', 'Asset Intelligence', 'Fleet Registry'],
    'fleet-coldchain': ['Fleet & Vehicle', 'Cold-Chain Monitoring'],
    'fleet-trips': ['Fleet & Vehicle', 'Operations', 'Trip Management'],
    'driver-master': ['Fleet & Vehicle', 'Driver Master'],
    'driver': ['Fleet & Vehicle', 'Driver Behaviour'],
    'fleet-analytics': ['Fleet & Vehicle', 'AI & Analytics'],
    'manufacturing': ['Industri', 'Manufacturing', 'Overview'],
    'mfg-machines': ['Industri', 'Manufacturing', 'Machine Registry'],
    'mfg-condition': ['Industri', 'Manufacturing', 'Condition Monitoring'],
    'mfg-shift': ['Industri', 'Manufacturing', 'Shift Report'],
    'mfg-production': ['Industri', 'Manufacturing', 'Production & Quality'],
    'mfg-energy': ['Industri', 'Manufacturing', 'Energy & Cost'],
    'mfg-mobile': ['Industri', 'Manufacturing', 'Shop-Floor Mobile'],
    'mfg-reports': ['Industri', 'Manufacturing', 'Reports'],
    'mfg-analytics': ['Industri', 'Manufacturing', 'AI & Analytics'],
    'healthcare': ['Industri', 'Healthcare', 'Overview'],
    'hc-registry': ['Industri', 'Healthcare', 'Asset Registry & Allocation'],
    'hc-readiness': ['Industri', 'Healthcare', 'Readiness & Device Health'],
    'hc-coldchain': ['Industri', 'Healthcare', 'Cold-Chain & Facility'],
    'hc-mobile': ['Industri', 'Healthcare', 'Mobile'],
    'hc-reports': ['Industri', 'Healthcare', 'Reports'],
    'hc-analytics': ['Industri', 'Healthcare', 'AI & Analytics'],
    'hc-maintenance': ['Industri', 'Healthcare', 'Kalibrasi, PM & Biaya'],
    'hc-settings': ['Industri', 'Healthcare', 'Konfigurasi'],
    'building': ['Industri', 'Building', 'Overview'],
    'bld-registry': ['Industri', 'Building', 'Asset Registry'],
    'bld-bms': ['Industri', 'Building', 'BMS Monitoring'],
    'bld-energy': ['Industri', 'Building', 'Energy & Environment'],
    'bld-mobile': ['Industri', 'Building', 'Mobile Technician'],
    'bld-reports': ['Industri', 'Building', 'Reports'],
    'bld-analytics': ['Industri', 'Building', 'AI & Analytics'],
    'bld-compliance': ['Industri', 'Building', 'Compliance & Sertifikasi'],
    'bld-spaces': ['Industri', 'Building', 'Gedung & Ruang'],
    'bld-templates': ['Industri', 'Building', 'Template Ruang & Aset'],
    'bld-maintenance': ['Industri', 'Building', 'Maintenance Schedule'],
    'maint-schedule': ['Maintenance Schedule'],
    'bld-finance': ['Industri', 'Building', 'Finansial'],
    'bld-contracts': ['Industri', 'Building', 'Kontrak & Vendor'],
    'subscriptions': ['Lisensi', 'Subscription'],
    'company-master': ['Lisensi', 'Company Master'],
    'my-subscription': ['Langganan', 'Langganan Saya'],
    'sites': ['Settings', 'Sites'],
    'country-master': ['Settings', 'Country Master'],
    'locations': ['Settings', 'Location Master'],
    'device-profiles': ['Settings', 'Device Profile Type'],
    'finance-settings': ['Settings', 'Pengaturan Keuangan'],
    'sla-contracts': ['Settings', 'Kontrak SLA'],
    'ai-limit': ['Settings', 'Setting AI Limit'],
    'ai-packages': ['Settings', 'Package AI Analytics'],
    'display-settings': ['Settings', 'Display'],
    'location-hierarchy': ['Settings', 'Hierarki Lokasi'],
    'topo-groups': ['Settings', 'Group / Departemen'],
    'users': ['Settings', 'Users & Roles'],
    'alerts': ['Settings', 'Alert Rules'],
    'integrations': ['Settings', 'Integrations'],
    'backup': ['Settings', 'Backup & DR'],
    'ticket-all': ['Ticketing', 'Semua Tiket'],
    'ticket-progress': ['Ticketing', 'Sedang Dikerjakan'],
    'ticket-mine': ['Ticketing', 'Tugas Saya'],
    'ticket-reported': ['Ticketing', 'Laporan Saya'],
    'ticket-group': ['Ticketing', 'Antrian Group'],
    'lumora-dashboard': ['ESTHINK', 'BI Dashboard'],
    'lumora-heatmap': ['ESTHINK', 'Heatmap & Footfall'],
    'lumora-queue': ['ESTHINK', 'Queue Monitor'],
    'lumora-flow': ['ESTHINK', 'People Flow & Journey'],
    'esthink-overview': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Overview'],
    'esthink-liveops': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Live Operations'],
    'esthink-flow': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Customer Flow'],
    'esthink-queue': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Service & Queue'],
    'esthink-sales': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Sales & Conversion'],
    'esthink-experience': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Experience'],
    'esthink-benchmark': ['ESTHINK', 'Intelligence', 'Retail & F&B', 'Benchmarking'],
    'esthink-alerts': ['ESTHINK', 'Decision & Action', 'Alert & Actions'],
    'esthink-rules': ['ESTHINK', 'Decision & Action', 'Alert Rules'],
    'esthink-survey': ['ESTHINK', 'Experience Setup', 'Survey Builder'],
    'esthink-csat-form': ['ESTHINK', 'Experience Setup', 'Public Form (Preview)'],
    'esthink-outlets': ['ESTHINK', 'Data & Administration', 'Outlets & Domain Pack'],
    'esthink-zones': ['ESTHINK', 'Data & Administration', 'Zone & Service Point'],
    'esthink-sources': ['ESTHINK', 'Data & Administration', 'Sumber Data & Connector'],
    'esthink-connectors': ['ESTHINK', 'Data & Administration', 'Registry Konektor'],
    'esthink-import': ['ESTHINK', 'Data & Administration', 'Import POS & KDS'],
    'esthink-mapping': ['ESTHINK', 'Data & Administration', 'Pemetaan Kamera'],
    'esthink-license': ['ESTHINK', 'Data & Administration', 'Lisensi & Kuota'],
    'esthink-audit': ['ESTHINK', 'Data & Administration', 'Audit Log'],
    'esthink-admin': ['ESTHINK', 'Data & Administration'],
    'esthink-readiness': ['ESTHINK', 'Phase 2', 'Implementation Readiness'],
    'esthink-domainpack': ['ESTHINK', 'Phase 2', 'Domain Pack Builder'],
    'esthink-bi-question': ['ESTHINK', 'Analytics Studio', 'Question'],
    'esthink-bi-model': ['ESTHINK', 'Analytics Studio', 'Model Data'],
    'esthink-bi-builder': ['ESTHINK', 'Analytics Studio', 'Report Builder'],
    'esthink-bi-dash': ['ESTHINK', 'Analytics Studio', 'Dashboard'],
    'esthink-pinned': ['ESTHINK', 'Intelligence', 'Dashboard'],
    'esthink-bi-metric': ['ESTHINK', 'Analytics Studio', 'Metric Builder'],
    'esthink-bi-prep': ['ESTHINK', 'Analytics Studio', 'Data Preparation'],
    'esthink-bi-pipeline': ['ESTHINK', 'Analytics Studio', 'Pipeline Monitor'],
    'esthink-bi-lineage': ['ESTHINK', 'Analytics Studio', 'Lineage Explorer'],
    'esthink-bi-explore': ['ESTHINK', 'Analytics Studio', 'Explore'],
    'esthink-reports': ['ESTHINK', 'Analytics Studio', 'Reports & Penjadwalan'],
    'esthink-whitelabel': ['ESTHINK', 'Phase 2', 'White-label'],
    'esthink-savedviews': ['ESTHINK', 'Phase 2', 'Saved Views'],
    'esthink-configurator': ['ESTHINK', 'Phase 2', 'Sales Configurator'],
    'esthink-x-hc-queue': ['ESTHINK', 'Intelligence', 'Healthcare', 'Antrean & Okupansi Unit'],
    'esthink-x-hc-flow': ['ESTHINK', 'Intelligence', 'Healthcare', 'Alur Pasien'],
    'esthink-x-hc-eff': ['ESTHINK', 'Intelligence', 'Healthcare', 'Efisiensi SDM & TT'],
    'esthink-x-mfg-live': ['ESTHINK', 'Intelligence', 'Manufacturing', 'Status Lini & K3 Live'],
    'esthink-x-mfg-oee': ['ESTHINK', 'Intelligence', 'Manufacturing', 'OEE & Biaya Downtime'],
    'esthink-x-bld-live': ['ESTHINK', 'Intelligence', 'Building', 'Okupansi & Utilitas Live'],
    'esthink-x-bld-energy': ['ESTHINK', 'Intelligence', 'Building', 'Energi & Pendapatan Sewa'],
    'esthink-x-bh-overview': ['ESTHINK', 'Intelligence', 'Business Health', 'Overview'],
    'esthink-x-bh-fin': ['ESTHINK', 'Intelligence', 'Business Health', 'Financial Health'],
    'esthink-x-bh-profit': ['ESTHINK', 'Intelligence', 'Business Health', 'Profitability'],
    'esthink-x-bh-cash': ['ESTHINK', 'Intelligence', 'Business Health', 'Cash & Working Capital'],
    'esthink-x-bh-growth': ['ESTHINK', 'Intelligence', 'Business Health', 'Growth & Efficiency'],
    'esthink-x-bh-coa': ['ESTHINK', 'Intelligence', 'Business Health', 'COA Mapping'],
    'esthink-x-edge-pii': ['ESTHINK', 'Edge & Compliance', 'PII Policy'],
    'esthink-x-edge-ot': ['ESTHINK', 'Edge & Compliance', 'OT/BMS Gateway'],
    'esthink-x-edge-admin': ['ESTHINK', 'Edge & Compliance', 'Edge Administration'],
    'esthink-x-edge-ldap': ['ESTHINK', 'Edge & Compliance', 'Directory (LDAP/AD)'],
  };
  var SHOW_PHASE2 = false;
  var PHASE2_IDS = ['esthink-readiness', 'esthink-whitelabel', 'esthink-savedviews', 'esthink-configurator'];
  var HIDDEN_SEARCH = new Set(['esthink-pinned', 'locations', 'country-master', 'lumora-dashboard', 'lumora-heatmap', 'lumora-queue', 'lumora-flow', 'esthink-csat-form',
    'subscriptions', 'company-master', 'ai-packages'].concat(SHOW_PHASE2 ? [] : PHASE2_IDS));

  // Admin Console nav (HEAD:src/AdminApp.jsx). v2 route ids are prefixed 'admin/'.
  var ADMIN_SECTIONS = [
    { sect: 'Ringkasan', items: [
      { id: 'overview', label: 'Ringkasan Platform', icon: 'LayoutDashboard', bc: ['Admin Console', 'Ringkasan Platform'] },
    ] },
    { sect: 'Pelanggan', items: [
      { id: 'company', label: 'Company Master', icon: 'Building2', bc: ['Admin Console', 'Company Master'] },
      { id: 'subs', label: 'Subscription / Paket', icon: 'CreditCard', bc: ['Admin Console', 'Subscription'] },
      { id: 'licenses', label: 'Lisensi & Aktivasi', icon: 'KeyRound', bc: ['Admin Console', 'Lisensi & Aktivasi'] },
      { id: 'co-users', label: 'Users & Roles Company', icon: 'UserCog', bc: ['Admin Console', 'Users & Roles per Company'] },
    ] },
    { sect: 'AI', items: [
      { id: 'ai-limit', label: 'Kuota & Pemakaian AI', icon: 'Sliders', bc: ['Admin Console', 'Kuota & Pemakaian AI'] },
      { id: 'ai-pkg', label: 'Package AI Analytics', icon: 'Boxes', bc: ['Admin Console', 'Package AI Analytics'] },
    ] },
    { sect: 'Operasional Platform', items: [
      { id: 'health', label: 'Kesehatan Tenant', icon: 'Radio', bc: ['Admin Console', 'Kesehatan Tenant'] },
      { id: 'support-sessions', label: 'Sesi Dukungan', icon: 'KeyRound', bc: ['Admin Console', 'Sesi Dukungan'] },
      { id: 'audit', label: 'Audit Platform', icon: 'Archive', bc: ['Admin Console', 'Audit Platform'] },
    ] },
    { sect: 'Internal', items: [
      { id: 'staff', label: 'Pengguna Estrada', icon: 'Users', bc: ['Admin Console', 'Pengguna Estrada'] },
    ] },
  ];

  var OBJECT_TYPES = {
    asset: { label: 'Aset', nav: 'registry', menu: 'it' },
    alert: { label: 'Alert', nav: 'alert-center', menu: 'alerts' },
    ticket: { label: 'Work Order', nav: 'ticket-all', menu: 'ticketing' },
    ip: { label: 'Alamat IP', nav: 'ip-management', menu: 'it' },
    vehicle: { label: 'Kendaraan', nav: 'fleet-registry', menu: 'fleet' },
    machine: { label: 'Mesin', nav: 'mfg-machines', menu: 'manufacturing' },
    hcasset: { label: 'Alat Medis', nav: 'hc-registry', menu: 'healthcare' },
    page: { label: 'Halaman', nav: null, menu: null },
  };
  function STATUS_TONE(s) {
    var v = String(s || '').toLowerCase();
    if (/(down|critical|breakdown|firing|not_ready|offline|decom)/.test(v)) return 'var(--down)';
    if (/(warn|minor|degraded|idle|setup|maintenance|waiting|unregistered|grace)/.test(v)) return 'var(--warn)';
    if (/(up|ok|active|running|ready|closed|resolved|moving|used)/.test(v)) return 'var(--up)';
    return 'var(--text-300)';
  }
  function searchObjects(index, query, limit) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    var hit = function (o) {
      return [o.id, o.title, o.subtitle, o.location, o.extra].some(function (f) { return String(f == null ? '' : f).toLowerCase().indexOf(q) >= 0; });
    };
    var rank = function (o) {
      var id = String(o.id == null ? '' : o.id).toLowerCase();
      return id === q ? 0 : (id.indexOf(q) === 0 ? 1 : 2);
    };
    return (index || []).filter(hit).sort(function (a, b) { return rank(a) - rank(b); }).slice(0, limit || 12);
  }

  // --- pinned dashboards (HEAD:src/lib/biStudio.js) --------------------------
  var BI_DOMAINS = ['Retail & F&B', 'Healthcare', 'Manufacturing', 'Building', 'Business Health'];
  function dashDomain(d) {
    var found = BI_DOMAINS.find(function (x) { return String((d && d.domain) || '').indexOf(x) === 0; });
    return found || 'Retail & F&B';
  }
  function loadStudioState() {
    var m = libSync('lib/biStudio.js');
    if (m) {
      try {
        var st = m.mergeSeed ? (m.mergeSeed(m.loadStudio()) || m.seedStudio && m.seedStudio()) : (m.loadStudio && m.loadStudio());
        if (st) return st;
      } catch (e) { /* fall through */ }
    }
    try {
      var s = JSON.parse(localStorage.getItem('esthink_bi_studio_v1') || 'null');
      if (s) return s;
    } catch (e) { /* ignore */ }
    return null;
  }
  function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // --- aiActive (HEAD:src/lib/aiPackages.js): default tier 'standard' --------
  function aiActive(tid) {
    try {
      var keys = ['basic', 'standard', 'advanced'];
      var t = localStorage.getItem('atlasone_ai_tier_' + (tid == null ? 'anon' : tid));
      var key = keys.indexOf(t) >= 0 ? t : 'standard';
      return key !== 'none';
    } catch (e) { return true; }
  }

  function toSet(v) {
    if (!v) return null;
    if (v instanceof Set) return v;
    if (Array.isArray(v)) return new Set(v);
    return null;
  }

  // ==========================================================================
  App = global.App || (global.App = {});
  App.layout = {
    // NAV/BC maps are exposed for the router (routes.js) and tests.
    BC: BC,
    PRODUCTS: PRODUCTS,
    inShell: inShell,
    navInShell: navInShell,
    productLicensed: productLicensed,

    mount: function (rootEl, opts) {
      opts = opts || {};
      var st = App.state || {};
      var auth = st.auth || st.user || {};
      var role = auth.role || st.role || null;
      var isAdmin = st.isAdmin != null ? !!st.isAdmin : role === 'super_admin';
      var support = st.support || null;
      var tenantObj = st.tenant || null;
      var tenantId = (tenantObj && tenantObj.id) || st.tenantId || auth.tenantId || null;
      var tenantName = opts.tenantName || (tenantObj && tenantObj.name) || st.tenantName ||
        (!isAdmin ? auth.tenant : (support && support.tenantName)) || null;
      var allowed = toSet(st.allowed);
      var entitled = toSet(st.entitled);
      var meta = { label: isAdmin ? 'Super Admin' : 'Company User', initials: isAdmin ? 'SA' : 'CU' };
      if (auth.role === 'super_admin') meta = { label: 'Super Admin', initials: 'SA' };
      else if (auth.role === 'company_user') meta = { label: 'Company User', initials: 'CU' };

      var shell = opts.shell || st.shell || resolveShell() ||
        (isAdmin && !support ? 'admin' : 'esopt');
      var isAdminShell = shell === 'admin';
      var isEsopt = shell === 'esopt';
      var isEsthink = shell === 'esthink';
      var reviewMode = !isAdminShell && !productLicensed(entitled, shell) && !!support;

      function can(menuId) { return inShell(shell, menuId) && (!allowed || allowed.has(menuId)); }

      var HOME = isAdminShell ? 'admin/overview' : (isEsthink ? 'esthink-overview' : 'dashboard');
      var activeNav = HOME;
      var activeParams = null;
      var lang = st.lang || 'ID';
      var sidebarOpen = false;
      var userMenuOpen = false;
      var notifOpen = false;
      var langMenuOpen = false;
      var search = { q: '', open: false, hi: 0, loading: !!st.searchLoading, index: st.searchIndex || opts.searchIndex || [] };
      var badges = {};
      if (opts.badges) Object.keys(opts.badges).forEach(function (k) { badges[k] = opts.badges[k]; });
      if (badges['alert-center'] == null && can('alerts')) badges['alert-center'] = 7;
      var groupOpen = {}; // key = group label -> bool
      var destroyed = false;
      var supportTimer = null;
      var docBriefHandle = null;

      var studioChangeHandler = function () { renderSidebar(); };

      // Role-gated Analytics Studio menu uses the shared contract in
      // lib/biStudio.js (can(aksi)). Loaded on demand; fail closed until ready.
      var studioLib = null;
      var studioLibLoading = false;
      function readStudioLib() {
        if (studioLib) return studioLib;
        try {
          var m = libSync('lib/biStudio.js');
          if (m && typeof m.can === 'function') { studioLib = m; return m; }
        } catch (e) { /* belum dimuat */ }
        return null;
      }
      function requestStudioLib() {
        if (studioLib || studioLibLoading) return;
        studioLibLoading = true;
        try {
          if (App && typeof App.lib === 'function') {
            App.lib('lib/biStudio.js').then(function (m) {
              studioLibLoading = false;
              if (destroyed) return;
              if (m && typeof m.can === 'function') { studioLib = m; renderSidebar(); }
            }).catch(function () { studioLibLoading = false; });
          } else {
            studioLibLoading = false;
          }
        } catch (e) { studioLibLoading = false; }
      }
      function studioCan(action) {
        var m = readStudioLib();
        if (!m) { requestStudioLib(); return false; }
        try { return !!(typeof m.can === 'function' && m.can(action)); } catch (e) { return false; }
      }
      function currentHashTab() {
        try {
          var h = String(location.hash || '');
          var i = h.indexOf('?');
          if (i < 0) return '';
          return new URLSearchParams(h.slice(i + 1)).get('_tab') || '';
        } catch (e) { return ''; }
      }
      function studioSourcesActive() {
        return activeNav === 'esthink-admin' && currentHashTab() === 'sources' && studioCan('source.edit');
      }

      function bcFor(navId) {
        if (!navId) return [(PRODUCTS[shell] || {}).label || shell, 'Akses ditolak'];
        if (isAdminShell) {
          var id = navId.indexOf('admin/') === 0 ? navId.slice(6) : navId;
          for (var i = 0; i < ADMIN_SECTIONS.length; i++) {
            var items = ADMIN_SECTIONS[i].items;
            for (var j = 0; j < items.length; j++) if (items[j].id === id) return items[j].bc;
          }
          return ADMIN_SECTIONS[0].items[0].bc;
        }
        return BC[navId] || BC[HOME] || ['Dashboard'];
      }

      // ---------- sidebar fragments (builders return Safe h values) ----------
      // ESTHINK navigation provenance, independent of permissions and notification counts.
      function menuScope(id) {
        if (!isEsthink) return null;
        var extension = {
          'esthink-sales': 'Margin dan biaya SDM · FR-F12–F13',
          'esthink-alerts': 'Tindakan per domain · FR-I15',
          'esthink-admin': 'Lisensi dan format lokasi · FR-A15–A18',
          'esthink-reports': 'Jadwal dari Studio · FR-S04',
          'chat': 'Sitasi sumber · FR-I14'
        }[id];
        var epic = {
          hc: 'Healthcare · FR-M', mfg: 'Manufacturing · FR-N',
          bld: 'Building · FR-O', bh: 'Business Health · FR-Q',
          edge: 'Edge & Compliance · FR-P'
        }[id.split('-')[2]];
        var added = {
          'esthink-connectors': 'Konektor · FR-B12–B15',
          'esthink-sources': 'Konektor · FR-B12–B15',
          'esthink-domainpack': 'Domain Pack · FR-A15–A17',
          'esthink-pinned': 'Dashboard Studio · FR-S03–S04',
          'esthink-bi-explore': 'Explore · FR-S12–S13 (Should)'
        }[id] || (id.startsWith('esthink-bi-') ? 'Analytics Studio · FR-S' :
          id.startsWith('esthink-x-') ? epic : '');
        var existing = ['esthink-overview','esthink-liveops','esthink-flow','esthink-queue',
          'esthink-experience','esthink-benchmark','location-hierarchy','topo-groups','users'].includes(id)
          || id.startsWith('ticket-');
        if (!extension && !added && !existing) return null;
        var text = extension || added ? 'P2' : 'P1';
        var detail = extension ? 'Menu P1 dengan pengembangan P2 · ' + extension :
          added ? 'Fase 2 · ' + added : 'Fase 1 · Menu tersedia di frontend ESTHINK';
        return { text: text, detail: detail, html: H`<span class="badge" data-variant="${text === 'P2' ? 'default' : 'outline'}" data-menu-scope="${text}" title="${detail}" style="flex:none;font-size:10px;padding:1px 5px">${text}</span>` };
      }

      function navItemHtml(it) {
        var isActive = activeNav === it.navId ||
          (it.navId === 'esthink-sources' && studioSourcesActive()) ||
          (it.pinnedId != null && activeNav === 'esthink-pinned' && activeParams && activeParams.open === it.pinnedId);
        if (isActive && it.navId === 'esthink-admin' && studioSourcesActive()) isActive = false;
        var badge = it.pinnedId != null ? null : badges[it.navId];
        var ariaLabel = badge ? it.label + ', ' + badge + ' notifikasi' : it.label;
        var scope = menuScope(it.navId);
        if (scope) ariaLabel = it.label + ' · ' + scope.text + (badge ? ', ' + badge + ' notifikasi' : '');
        return H`<div class="nav-item${isActive ? ' active' : ''}" role="button" tabindex="0"${isActive ? raw(' aria-current="page"') : ''} aria-label="${ariaLabel}" data-nav="${it.navId}"${it.pinnedId != null ? raw(' data-pinned-open="' + esc(it.pinnedId) + '"') : ''}${it.sub ? raw(' style="' + cssText({ paddingLeft: 28, fontSize: 12, opacity: isActive ? 1 : 0.8 }) + '"') : ''}>${icon(it.icon, it.sub ? 13 : 15)}<span style="flex:1">${it.label}</span>${scope ? scope.html : ''}${badge ? H`<span class="nav-badge" aria-hidden="true">${badge}</span>` : ''}</div>`;
      }
      function navGroupHtml(g) {
        var ids = g.ids || [];
        var groupActiveId = g.groupActive || activeNav;
        var isAnyActive = ids.indexOf(groupActiveId) >= 0 || ids.indexOf(activeNav) >= 0;
        var key = g.label;
        if (groupOpen[key] == null) groupOpen[key] = !!(g.defaultOpen || isAnyActive);
        if (isAnyActive) groupOpen[key] = true; // React: useEffect opens group when a child becomes active
        var open = !!groupOpen[key];
        var chevronStyle = 'color:var(--text-300);transform:rotate(' + (open ? '90deg' : '0deg') + ');transition:transform .2s;flex-shrink:0';
        return H`<div class="nav-item${isAnyActive ? ' active' : ''}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}" data-group="${key}" style="cursor:pointer">${icon(g.icon, 15)}<span style="flex:1">${g.label}</span>${icon('ChevronRight', 11, { style: chevronStyle, 'aria-hidden': 'true' })}</div>${open ? H`<div style="border-left:1px solid var(--border-dim);margin-left:16px;margin-top:2px;margin-bottom:2px">${g.children}</div>` : ''}`;
      }
      function sectHtml(label, inner, style, labelStyle) {
        return H`<div class="nav-sect"${style ? raw(' style="' + esc(style) + '"') : ''}><span class="nav-sect-lbl"${labelStyle ? raw(' style="' + esc(labelStyle) + '"') : ''}>${label}</span>${inner}</div>`;
      }
      var GRADIENT_LBL = 'background:linear-gradient(90deg,#5821B6,#818CF8);-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-weight:700;letter-spacing:0.07em';
      var AUTO_SECT = 'margin-top:auto;border-top:1px solid var(--border-dim);padding-top:12px';

      function pinnedItems(dom) {
        var studio = loadStudioState();
        var pinned = studio ? (studio.dashboards || []).filter(function (d) { return d.pinned && d.status !== 'Draf'; }) : [];
        return pinned.filter(function (d) { return dashDomain(d) === dom; }).map(function (d) {
          var label = String(d.name || '').replace(new RegExp('^' + escapeRegExp(dom) + '\\s*·\\s*'), '');
          return navItemHtml({ icon: 'LayoutDashboard', label: label, navId: 'esthink-pinned', sub: true, pinnedId: d.id });
        });
      }
      function groupActiveFor(dom) {
        if (activeNav === 'esthink-pinned' && activeParams && activeParams.open) {
          var studio = loadStudioState();
          var pinned = studio ? (studio.dashboards || []).filter(function (d) { return d.pinned && d.status !== 'Draf'; }) : [];
          var pinOpen = pinned.find(function (d) { return d.id === activeParams.open; });
          if (pinOpen && dashDomain(pinOpen) === dom) return 'esthink-pinned';
        }
        return activeNav;
      }

      function productSidebarHtml() {
        var out = [];
        var I = function (iconName, label, navId, extra) {
          var o = { icon: iconName, label: label, navId: navId };
          if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
          return o;
        };
        function items(list) { return list.filter(Boolean).map(navItemHtml); }
        function group(g, list) { return navGroupHtml({ icon: g.icon, label: g.label, defaultOpen: g.defaultOpen, ids: g.ids, groupActive: g.groupActive, children: items(list) }); }

        if (isEsopt) {
          var platform = [];
          platform.push(group({ icon: 'LayoutDashboard', label: 'Dashboard', defaultOpen: true, ids: ['dashboard', 'dashboard-cfo'] }, [
            I('LayoutDashboard', 'Dashboard Operasional', 'dashboard', { sub: true }),
            I('DollarSign', 'Dashboard Finansial', 'dashboard-cfo', { sub: true }),
          ]));
          if (can('finance')) platform.push(navItemHtml(I('Landmark', 'CFO Dashboard', 'cfo-exec')));
          if (can('alerts')) platform.push(navItemHtml(I('Bell', 'Alert Center', 'alert-center')));
          if (can('it') || can('fleet') || can('building')) platform.push(navItemHtml(I('Wrench', 'Maintenance Schedule', 'maint-schedule')));
          if (can('reports')) platform.push(navItemHtml(I('FileText', 'Reports', 'reports')));
          if (can('audit')) platform.push(navItemHtml(I('Archive', 'Audit Log', 'audit-log')));
          if (can('ai-chat')) platform.push(navItemHtml(I('MessageSquare', 'AI Chat', 'chat')));
          if (can('it')) platform.push(navItemHtml(I('Antenna', 'Agent Management', 'telegraf')));
          if (can('noc')) {
            platform.push(group({ icon: 'Monitor', label: 'NOC Wallboard', ids: ['noc', 'noc-it', 'noc-fleet', 'noc-mfg', 'noc-hc', 'noc-bld'] }, [
              I('Monitor', 'Semua', 'noc', { sub: true }),
              can('it') ? I('Server', 'IT Infrastructure', 'noc-it', { sub: true }) : null,
              can('fleet') ? I('Truck', 'Fleet & Vehicle', 'noc-fleet', { sub: true }) : null,
              can('manufacturing') ? I('Factory', 'Manufacturing', 'noc-mfg', { sub: true }) : null,
              can('healthcare') ? I('HeartPulse', 'Healthcare', 'noc-hc', { sub: true }) : null,
              can('building') ? I('Building2', 'Building', 'noc-bld', { sub: true }) : null,
            ]));
          }
          out.push(sectHtml('Platform', platform));
        }

        if (can('it')) {
          out.push(sectHtml('IT Infrastructure', items([
            I('Radio', 'Network Topology', 'topology'),
            I('Server', 'Servers & Apps', 'servers'),
            I('Database', 'Asset Registry', 'registry'),
            I('MapPin', 'Device Map', 'it-devicemap'),
            I('Activity', 'Monitoring Perangkat', 'nms'),
            I('BarChart3', 'Capacity', 'capacity'),
            I('Network', 'IP Management', 'ip-management'),
            I('Lock', 'SSL Certificates', 'ssl-certs'),
            aiActive(tenantId) ? I('Brain', 'AI & Analytics', 'it-analytics') : null,
          ])));
        }

        if (can('fleet')) {
          out.push(sectHtml('Fleet & Vehicle', items([
            I('Map', 'Live Map', 'fleet-map'),
            I('Route', 'Trip Management', 'fleet-trips'),
            I('Truck', 'Fleet Registry', 'fleet-registry'),
            I('Snowflake', 'Cold-Chain', 'fleet-coldchain'),
            I('CreditCard', 'Driver Master', 'driver-master'),
            I('Activity', 'Driver Behaviour', 'driver'),
            aiActive(tenantId) ? I('Brain', 'AI & Analytics', 'fleet-analytics') : null,
          ])));
        }

        if (can('manufacturing') || can('healthcare') || can('building')) {
          var industri = [];
          if (can('manufacturing')) {
            industri.push(group({ icon: 'Factory', label: 'Manufacturing', ids: ['mfg-machines', 'mfg-condition', 'mfg-production', 'mfg-shift', 'mfg-energy', 'mfg-analytics'] }, [
              I('HardDrive', 'Machine Registry', 'mfg-machines', { sub: true }),
              I('Activity', 'Condition Monitoring', 'mfg-condition', { sub: true }),
              I('Boxes', 'Production & Quality', 'mfg-production', { sub: true }),
              I('ClipboardList', 'Shift Report', 'mfg-shift', { sub: true }),
              I('Zap', 'Energy & Cost', 'mfg-energy', { sub: true }),
              I('Brain', 'AI & Analytics', 'mfg-analytics', { sub: true }),
            ]));
          }
          if (can('healthcare')) {
            industri.push(group({ icon: 'HeartPulse', label: 'Healthcare', ids: ['hc-registry', 'hc-readiness', 'hc-maintenance', 'hc-coldchain', 'hc-analytics', 'hc-settings'] }, [
              I('Boxes', 'Asset Registry & Allocation', 'hc-registry', { sub: true }),
              I('Activity', 'Readiness & Device Health', 'hc-readiness', { sub: true }),
              I('ClipboardCheck', 'Kalibrasi, PM & Biaya', 'hc-maintenance', { sub: true }),
              I('Thermometer', 'Cold-Chain & Facility', 'hc-coldchain', { sub: true }),
              I('Brain', 'AI & Analytics', 'hc-analytics', { sub: true }),
              I('Sliders', 'Konfigurasi', 'hc-settings', { sub: true }),
            ]));
          }
          if (can('building')) {
            industri.push(group({ icon: 'Building2', label: 'Building', ids: ['bld-spaces', 'bld-templates', 'bld-registry', 'bld-mobile', 'bld-bms', 'bld-energy', 'bld-maintenance', 'bld-contracts', 'bld-compliance', 'bld-finance', 'bld-analytics'] }, [
              I('Layers', 'Gedung & Ruang', 'bld-spaces', { sub: true }),
              I('LayoutTemplate', 'Template Ruang & Aset', 'bld-templates', { sub: true }),
              I('Boxes', 'Asset Registry', 'bld-registry', { sub: true }),
              I('Smartphone', 'Mobile Technician', 'bld-mobile', { sub: true }),
              I('Monitor', 'BMS Monitoring', 'bld-bms', { sub: true }),
              I('Zap', 'Energy & Environment', 'bld-energy', { sub: true }),
              I('Wrench', 'Maintenance Schedule', 'bld-maintenance', { sub: true }),
              I('FileSignature', 'Kontrak & Vendor', 'bld-contracts', { sub: true }),
              I('ClipboardCheck', 'Compliance & Sertifikasi', 'bld-compliance', { sub: true }),
              I('Wallet', 'Finansial', 'bld-finance', { sub: true }),
              I('Brain', 'AI & Analytics', 'bld-analytics', { sub: true }),
            ]));
          }
          out.push(sectHtml('Industri', industri));
        }

        if (can('retail')) {
          var intel = [];
          intel.push(navGroupHtml({ icon: 'Store', label: 'Retail & F&B', defaultOpen: true, groupActive: groupActiveFor('Retail & F&B'), ids: ['esthink-pinned', 'esthink-overview', 'esthink-liveops', 'esthink-flow', 'esthink-queue', 'esthink-sales', 'esthink-experience', 'esthink-benchmark'],
            children: items([
              I('LayoutDashboard', 'Overview', 'esthink-overview', { sub: true }),
              I('Activity', 'Live Operations', 'esthink-liveops', { sub: true }),
              I('Thermometer', 'Customer Flow', 'esthink-flow', { sub: true }),
              I('Clock', 'Service & Queue', 'esthink-queue', { sub: true }),
              I('DollarSign', 'Sales & Conversion', 'esthink-sales', { sub: true }),
              I('Smile', 'Experience', 'esthink-experience', { sub: true }),
              I('BarChart3', 'Benchmarking', 'esthink-benchmark', { sub: true }),
            ]).concat(pinnedItems('Retail & F&B')) }));
          intel.push(navGroupHtml({ icon: 'HeartPulse', label: 'Healthcare', groupActive: groupActiveFor('Healthcare'), ids: ['esthink-pinned', 'esthink-x-hc-queue', 'esthink-x-hc-flow', 'esthink-x-hc-eff'],
            children: items([
              I('Clock', 'Antrean & Okupansi', 'esthink-x-hc-queue', { sub: true }),
              I('Route', 'Alur Pasien', 'esthink-x-hc-flow', { sub: true }),
              I('Users', 'Efisiensi SDM & TT', 'esthink-x-hc-eff', { sub: true }),
            ]).concat(pinnedItems('Healthcare')) }));
          intel.push(navGroupHtml({ icon: 'Factory', label: 'Manufacturing', groupActive: groupActiveFor('Manufacturing'), ids: ['esthink-pinned', 'esthink-x-mfg-live', 'esthink-x-mfg-oee'],
            children: items([
              I('Activity', 'Status Lini & K3', 'esthink-x-mfg-live', { sub: true }),
              I('BarChart3', 'OEE & Biaya Downtime', 'esthink-x-mfg-oee', { sub: true }),
            ]).concat(pinnedItems('Manufacturing')) }));
          intel.push(navGroupHtml({ icon: 'Building2', label: 'Building', groupActive: groupActiveFor('Building'), ids: ['esthink-pinned', 'esthink-x-bld-live', 'esthink-x-bld-energy'],
            children: items([
              I('Users', 'Okupansi & Utilitas', 'esthink-x-bld-live', { sub: true }),
              I('Zap', 'Energi & Sewa', 'esthink-x-bld-energy', { sub: true }),
            ]).concat(pinnedItems('Building')) }));
          intel.push(navGroupHtml({ icon: 'Landmark', label: 'Business Health', groupActive: groupActiveFor('Business Health'), ids: ['esthink-pinned', 'esthink-x-bh-overview', 'esthink-x-bh-fin', 'esthink-x-bh-profit', 'esthink-x-bh-cash', 'esthink-x-bh-growth', 'esthink-x-bh-coa'],
            children: items([
              I('LayoutDashboard', 'Overview', 'esthink-x-bh-overview', { sub: true }),
              I('Shield', 'Financial Health', 'esthink-x-bh-fin', { sub: true }),
              I('DollarSign', 'Profitability', 'esthink-x-bh-profit', { sub: true }),
              I('Wallet', 'Cash & Working Capital', 'esthink-x-bh-cash', { sub: true }),
              I('BarChart2', 'Growth & Efficiency', 'esthink-x-bh-growth', { sub: true }),
              I('List', 'COA Mapping', 'esthink-x-bh-coa', { sub: true }),
            ]).concat(pinnedItems('Business Health')) }));
          out.push(sectHtml('ESTHINK — INTELLIGENCE', intel, null, GRADIENT_LBL));

          var tools = [];
          if (can('alerts')) tools.push(navItemHtml(I('Bell', 'Alert & Actions', 'esthink-alerts')));
          tools.push(navItemHtml(I('Database', 'Data & Administration', 'esthink-admin')));
          tools.push(navItemHtml(I('Layers', 'Domain Pack Builder', 'esthink-domainpack')));
          var studioSections = [
            { label: 'Pakai', items: [
              { icon: 'LayoutDashboard', label: 'Dashboard', navId: 'esthink-bi-dash', action: 'dashboard.create' },
              { icon: 'List', label: 'Explore', navId: 'esthink-bi-explore', action: 'explore.use' },
              { icon: 'GitBranch', label: 'Lineage Explorer', navId: 'esthink-bi-lineage', action: 'lineage.view' },
              { icon: 'FileText', label: 'Reports & Penjadwalan', navId: 'esthink-reports', allowed: can('reports') },
            ] },
            { label: 'Siapkan data', items: [
              { icon: 'Database', label: 'Sumber Data', navId: 'esthink-sources', action: 'source.edit' },
              { icon: 'FileSearch', label: 'Question', navId: 'esthink-bi-question', action: 'question.create' },
              { icon: 'Sliders', label: 'Data Preparation', navId: 'esthink-bi-prep', action: 'prep.view' },
              { icon: 'Activity', label: 'Pipeline Monitor', navId: 'esthink-bi-pipeline', action: 'pipeline.view' },
            ] },
            { label: 'Susun', items: [
              { icon: 'Layers', label: 'Model Data', navId: 'esthink-bi-model', action: 'model.edit' },
              { icon: 'ClipboardCheck', label: 'Metric Builder', navId: 'esthink-bi-metric', action: 'metric.create' },
              { icon: 'BarChart3', label: 'Report Builder', navId: 'esthink-bi-builder', action: 'dashboard.create' },
            ] },
          ];
          var studioChildren = [];
          var studioIds = [];
          studioSections.forEach(function (sec) {
            var vis = sec.items.filter(function (it) {
              return it.allowed != null ? !!it.allowed : studioCan(it.action);
            });
            if (!vis.length) return;
            studioChildren.push(H`<div class="nav-sect-lbl" data-studio-group="${sec.label}" style="padding:9px 8px 2px 28px;margin-bottom:1px">${sec.label}</div>`);
            vis.forEach(function (it) {
              studioIds.push(it.navId);
              studioChildren.push(navItemHtml(I(it.icon, it.label, it.navId, { sub: true })));
            });
          });
          if (studioChildren.length) {
            tools.push(navGroupHtml({ icon: 'Layers', label: 'Analytics Studio', ids: studioIds, children: H`${studioChildren}` }));
          }
          if (can('ai-chat')) tools.push(navItemHtml(I('MessageSquare', 'AI Chat', 'chat')));
          tools.push(group({ icon: 'Lock', label: 'Edge & Compliance', ids: ['esthink-x-edge-pii', 'esthink-x-edge-ot', 'esthink-x-edge-admin', 'esthink-x-edge-ldap'] }, [
            I('Shield', 'PII Policy', 'esthink-x-edge-pii', { sub: true }),
            I('Network', 'OT/BMS Gateway', 'esthink-x-edge-ot', { sub: true }),
            I('HardDrive', 'Edge Administration', 'esthink-x-edge-admin', { sub: true }),
            I('Users', 'Directory (LDAP/AD)', 'esthink-x-edge-ldap', { sub: true }),
          ]));
          if (SHOW_PHASE2) {
            tools.push(group({ icon: 'Boxes', label: 'Phase 2 (nanti)', ids: PHASE2_IDS }, [
              I('ClipboardCheck', 'Impl. Readiness', 'esthink-readiness', { sub: true }),
              I('Palette', 'White-label', 'esthink-whitelabel', { sub: true }),
              I('Bookmark', 'Saved Views', 'esthink-savedviews', { sub: true }),
              I('Sliders', 'Sales Configurator', 'esthink-configurator', { sub: true }),
            ]));
          }
          out.push(sectHtml('ESTHINK — ALAT & ADMINISTRASI', tools, null, GRADIENT_LBL));
        }

        if (can('ticketing')) {
          out.push(sectHtml('Ticketing', group({ icon: 'ClipboardList', label: 'Tiket', defaultOpen: true, ids: ['ticket-all', 'ticket-progress', 'ticket-mine', 'ticket-reported', 'ticket-group'] }, [
            I('List', 'Semua Tiket', 'ticket-all', { sub: true }),
            I('Clock', 'Sedang Dikerjakan', 'ticket-progress', { sub: true }),
            I('User', 'Tugas Saya', 'ticket-mine', { sub: true }),
            I('FileText', 'Laporan Saya', 'ticket-reported', { sub: true }),
            I('Users', 'Antrian Group', 'ticket-group', { sub: true }),
          ])));
        }

        if (isEsthink) {
          out.push(sectHtml('Platform', items([
            I('Globe', 'Hierarki Lokasi', 'location-hierarchy'),
            I('Network', 'Group / Departemen', 'topo-groups'),
            I('Users', 'Users & Roles', 'users'),
            I('Shield', 'Integrations', 'integrations'),
          ]), AUTO_SECT));
        }

        if (isEsopt) {
          out.push(sectHtml('Settings', items([
            I('MapPin', 'Sites', 'sites'),
            I('DollarSign', 'Pengaturan Keuangan', 'finance-settings'),
            I('FileText', 'Kontrak SLA', 'sla-contracts'),
            I('Brain', 'Setting AI Limit', 'ai-limit'),
            I('Monitor', 'Display', 'display-settings'),
            I('Globe', 'Hierarki Lokasi', 'location-hierarchy'),
            I('Network', 'Group / Departemen', 'topo-groups'),
            I('Users', 'Users & Roles', 'users'),
            I('Zap', 'Alert Rules', 'alerts'),
            I('Shield', 'Integrations', 'integrations'),
            I('Antenna', 'Device Profile Type', 'device-profiles'),
            I('HardDrive', 'Backup & DR', 'backup'),
          ]), AUTO_SECT));
        }

        if (isEsopt && !isAdmin) {
          out.push(sectHtml('Langganan', items([I('CreditCard', 'Langganan Saya', 'my-subscription')])));
        }

        out.push(H`<div style="height:12px"></div>`);
        return H`${out}`;
      }

      function adminSidebarHtml() {
        var out = ADMIN_SECTIONS.map(function (sec) {
          var inner = sec.items.map(function (it) {
            return navItemHtml({ icon: it.icon, label: it.label, navId: 'admin/' + it.id });
          });
          return sectHtml(sec.sect, inner);
        });
        out.push(H`<div class="nav-sect" style="margin-top:auto;border-top:1px solid var(--border-dim);padding-top:12px"><div style="padding:0 14px 10px;font-size:11px;color:var(--text-300);line-height:1.55">Data operasional pelanggan tidak dirender di sini. Buka lewat<b style="color:var(--text-200)"> sesi dukungan</b> dari Company Master.</div></div>`);
        return H`${out}`;
      }

      function logoHtml() {
        if (isAdminShell) {
          return H`<div class="logo-area"><div class="logo-icon" style="background:var(--text-300)">E</div><div class="logo-text"><div class="logo-name" style="display:flex;align-items:center;gap:6px">ESTRADA<span style="font-size:8px;font-weight:700;letter-spacing:.07em;background:var(--bg-overlay);border:1px solid var(--border-base);color:var(--text-300);padding:1px 5px;border-radius:3px;line-height:1.6">ADMIN</span></div><div class="logo-sub">Platform · lintas company</div></div></div>`;
        }
        var name = isEsthink ? 'ESTHINK' : 'ESOPT';
        var chip = isEsthink ? H`<span style="font-size:8px;font-weight:700;letter-spacing:0.07em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:1px 5px;border-radius:3px;line-height:1.6">RETAIL &amp; F&amp;B</span>` : '';
        return H`<div class="logo-area"><div class="logo-icon">E</div><div class="logo-text"><div class="logo-name" style="display:flex;align-items:center;gap:6px">${name}${chip}</div><div class="logo-sub">${(PRODUCTS[shell] || {}).sub || ''}</div></div></div>`;
      }

      // ---------- support banner (HEAD:src/components/SupportBanner.jsx) -----
      function supportBannerHtml() {
        if (isAdminShell || !support) return '';
        var Ico = support.mode === 'write' ? 'Pencil' : 'Eye';
        return H`<div role="status" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:8px 16px;background:var(--warn-dim, rgba(217,119,6,.12));border-bottom:1px solid var(--warn, #D97706);font-size:12.5px;line-height:1.45">${icon('AlertTriangle', 15, { style: 'color:var(--warn, #D97706);flex:none', 'aria-hidden': 'true' })}<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0"><b style="color:var(--warn, #B45309);letter-spacing:.02em">${reviewMode ? 'MODE TINJAUAN' : 'SESI DUKUNGAN'}</b><span style="color:var(--text-100);font-weight:600">${support.tenantName || ''}</span><span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;border:1px solid var(--warn, #D97706);border-radius:20px;padding:1px 8px;color:var(--warn, #B45309)">${icon(Ico, 11, { 'aria-hidden': 'true' })} ${MODE_LABEL[support.mode] || support.mode || ''}</span>${reviewMode ? H`<span style="color:var(--text-300)">tenant ini tidak berlangganan produk ini — dibuka untuk peninjauan</span>` : ''}${support.reason ? H`<span style="color:var(--text-300)">· alasan: ${support.reason}</span>` : ''}</div><div style="margin-left:auto;display:flex;align-items:center;gap:10px;flex:none"><span data-support-timer style="font-family:var(--font-mono);font-size:11px;color:var(--warn, #B45309);border:1px solid var(--warn, #D97706);border-radius:4px;padding:2px 8px">berjalan ${elapsedLabel(support)} · mulai ${startedAtLabel(support)}</span><button type="button" class="btn-sm-ghost" data-action="end-support" style="gap:5px">${icon('X', 12, { 'aria-hidden': 'true' })} Akhiri sesi</button></div></div>`;
      }

      // ---------- global search (HEAD:src/components/GlobalSearch.jsx) -------
      function shellSearchItems() {
        return Object.keys(BC)
          .filter(function (id) { return !HIDDEN_SEARCH.has(id); })
          .filter(function (id) { return navInShell(shell, id); })
          .map(function (navId) {
            var bc = BC[navId];
            return { navId: navId, label: bc[bc.length - 1], group: bc.slice(0, -1).join(' · ') };
          });
      }
      function searchResults() {
        var s = search.q.trim().toLowerCase();
        if (!s) return [];
        var objects = searchObjects(search.index, s, 10);
        var pages = shellSearchItems()
          .filter(function (it) { return it.label.toLowerCase().indexOf(s) >= 0 || (it.group || '').toLowerCase().indexOf(s) >= 0; })
          .slice(0, 5)
          .map(function (it) { return { kind: 'page', id: it.navId, title: it.label, subtitle: it.group, navId: it.navId }; });
        return objects.concat(pages);
      }
      function searchResultsHtml() {
        if (!search.open || !search.q.trim()) return '';
        var results = searchResults();
        if (!results.length) {
          return H`<div style="padding:10px 12px;font-size:12px;color:var(--text-300)">${search.loading ? 'Memuat indeks pencarian…' : 'Tidak ada hasil untuk "' + search.q + '"'}</div>`;
        }
        return H`${results.map(function (r, i) {
          var meta = OBJECT_TYPES[r.kind] || OBJECT_TYPES.page;
          var bg = i === search.hi ? 'var(--bg-overlay)' : 'transparent';
          return H`<div role="option" aria-selected="${i === search.hi ? 'true' : 'false'}" tabindex="0" data-search-pick="${i}" class="search-result-row" style="padding:8px 12px;cursor:pointer;display:flex;align-items:center;gap:10px;background:${bg};border-bottom:1px solid var(--border-dim)"><span class="tag" style="font-size:9px;flex-shrink:0;min-width:64px;text-align:center">${meta.label}</span><div style="flex:1;min-width:0"><div class="search-result-title" style="font-size:12.5px;color:var(--text-100)">${r.title}${r.kind !== 'page' && r.id !== r.title ? H`<span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300);margin-left:6px">${r.id}</span>` : ''}</div>${r.subtitle ? H`<div class="search-result-sub" style="font-size:10.5px;color:var(--text-300)">${r.subtitle}</div>` : ''}</div><div style="flex-shrink:0;text-align:right">${r.status ? H`<div style="font-size:10px;font-weight:700;color:${STATUS_TONE(r.status)};text-transform:uppercase;letter-spacing:.03em">${r.status}</div>` : ''}${r.location ? H`<div style="font-size:10px;color:var(--text-300)">${r.location}</div>` : ''}</div></div>`;
        })}`;
      }

      // ---------- topbar ----------
      function breadcrumbHtml() {
        var bc = bcFor(activeNav);
        var parts = bc.map(function (b, i) {
          return H`<span class="flex items-center gap-1">${i > 0 ? H`<span class="bc-sep">/</span>` : ''}<span${i === bc.length - 1 ? raw(' class="bc-cur"') : ''}>${b}</span></span>`;
        });
        return H`${parts}`;
      }
      function userMenuHtml() {
        var pad = isAdminShell ? '2px 7px' : '3px 8px';
        var radius = isAdminShell ? '3px' : '999px';
        var emailStyle = isAdminShell
          ? 'font-size:11px;color:var(--text-300);margin-top:2px'
          : "font-size:11px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
        if (!isEsthink) return H`<div role="menu" aria-label="Menu pengguna" id="user-menu" class="user-menu" data-user-menu style="position:absolute;top:calc(100% + 8px);right:0;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);min-width:220px;z-index:50;box-shadow:var(--shadow-md);overflow:hidden${userMenuOpen ? '' : ';display:none'}"><div style="padding:12px 14px;border-bottom:1px solid var(--border-dim)"><div style="font-size:13px;font-weight:600;color:var(--text-100);overflow-wrap:anywhere">${auth.name || ''}</div><div${isAdminShell ? raw(' class="mono"') : ''} style="${emailStyle}">${auth.email || ''}</div>${tenantName || isAdminShell ? H`<div class="user-menu-tenant" style="font-size:11px;color:var(--cyan);margin-top:6px;overflow-wrap:anywhere">${tenantName || 'Lintas semua company'}</div>` : ''}<div style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;font-size:10.5px;color:var(--cyan);background:var(--cyan-dim);padding:${pad};border-radius:${radius}">${icon('Shield', 11, { 'aria-hidden': 'true' })} ${meta.label}</div></div><button type="button" role="menuitem" class="user-menu-item" data-action="logout" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:none;border:none;font:inherit;padding:11px 14px;font-size:12.5px;cursor:pointer;color:var(--down)">${icon('LogOut', 14, { 'aria-hidden': 'true' })} Keluar</button></div>`;
        return H`<div class="dropdown-menu" data-dropdown-menu-initialized="true" style="display:contents"><div role="menu" aria-label="Menu pengguna" id="user-menu" class="user-menu" data-popover data-popover-initialized="true" data-user-menu aria-hidden="${userMenuOpen ? 'false' : 'true'}" data-state="${userMenuOpen ? 'open' : 'closed'}" style="position:absolute;top:calc(100% + 8px);right:0;left:auto;width:min(280px,calc(100vw - 24px));max-width:calc(100vw - 24px)!important;min-width:0!important;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:var(--radius-md);min-width:0;box-sizing:border-box;z-index:50;box-shadow:var(--shadow-md);overflow:hidden${userMenuOpen ? '' : ';display:none'}"><div style="padding:12px 14px;border-bottom:1px solid var(--border)"><div style="font-size:13px;font-weight:600;color:var(--text-100);overflow-wrap:anywhere">${auth.name || ''}</div><div style="${emailStyle}">${auth.email || ''}</div>${tenantName ? H`<div class="user-menu-tenant" style="font-size:11px;color:var(--cyan);margin-top:6px;overflow-wrap:anywhere">${tenantName}</div>` : ''}<div style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;font-size:10.5px;color:var(--cyan);background:var(--cyan-dim);padding:${pad};border-radius:${radius}">${icon('Shield', 11, { 'aria-hidden': 'true' })} ${meta.label}</div></div><button type="button" role="menuitem" class="user-menu-item item" data-action="logout" style="display:flex;align-items:center;gap:8px;width:100%;min-height:44px;text-align:left;background:none;border:none;font:inherit;padding:11px 14px;font-size:12.5px;cursor:pointer;color:var(--down)">${icon('LogOut', 14, { 'aria-hidden': 'true' })} Keluar</button></div></div>`;
      }
      function topbarHtml() {
        var right = [];
        if (!isAdminShell) {
          var placeholder = isEsthink ? 'Cari outlet, zona, alert, laporan…' : undefined;
          right.push(H`<div class="topbar-search" data-search-root style="position:relative"><div class="topbar-search-box" style="display:flex;align-items:center;gap:6px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:5px 10px">${icon(search.loading ? 'Loader2' : 'Search', 13, { style: 'color:var(--text-300);flex-shrink:0' + (search.loading ? ';animation:spin 1s linear infinite' : ''), 'aria-hidden': 'true' })}<input class="input" data-search-input value="${search.q}" placeholder="${placeholder || 'Cari aset, tiket, IP, kendaraan…'}" aria-label="Pencarian global" aria-controls="topbar-search-results" aria-expanded="${search.open ? 'true' : 'false'}" style="background:none;border:none;outline:none;box-shadow:none;height:auto;padding:0;color:var(--text-100);font-size:12px;width:100%;min-width:0;flex:1"/></div><div role="listbox" aria-label="Hasil pencarian" id="topbar-search-results" class="topbar-search-results" data-search-results style="position:absolute;top:calc(100% + 6px);background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);max-height:420px;overflow-y:auto;z-index:60;box-shadow:var(--shadow-md)">${searchResultsHtml()}</div></div>`);
          right.push(H`<div class="tenant-pill topbar-tenant" style="cursor:default" title="${tenantName || ''}" aria-label="Company: ${tenantName || ''}">${icon('Globe', 13, { 'aria-hidden': 'true' })}<span class="topbar-tenant-name">${tenantName || ''}</span></div>`);
          var other = isEsopt ? 'esthink' : 'esopt';
          if (productLicensed(entitled, other)) {
            right.push(H`<button type="button" class="tenant-pill topbar-switch" style="border-style:dashed" data-action="switch-product" data-other="${other}" title="Buka ${shellHost(other)}" aria-label="Pindah ke ${PRODUCTS[other].label}">${icon('Layers', 13, { 'aria-hidden': 'true' })}<span style="font-size:11.5px">${PRODUCTS[other].label}</span></button>`);
          }
          if (isEsthink) {
            var notifCount = badges['esthink-alerts'] != null ? String(badges['esthink-alerts']) : (badges['alert-center'] != null ? String(badges['alert-center']) : '7');
            var panelStyle = 'position:absolute;top:calc(100% + 8px);right:0;left:auto;width:min(320px,calc(100vw - 24px));max-width:calc(100vw - 24px)!important;min-width:0!important;box-sizing:border-box;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:var(--radius-md);box-shadow:var(--shadow-md);z-index:60;overflow:hidden';
            right.push(H`<style>@media(max-width:700px){.topbar:has([data-notif-root]){grid-template-columns:auto minmax(0,1fr) auto auto auto auto auto!important}.topbar:has([data-notif-root]) .menu-btn{grid-column:1;grid-row:1}.topbar:has([data-notif-root]) .topbar-search{grid-column:2;grid-row:1}.topbar:has([data-notif-root]) [data-notif-root]{grid-column:3;grid-row:1}.topbar:has([data-notif-root]) [data-lang-root]{grid-column:4;grid-row:1}.topbar:has([data-notif-root]) .et-journeys-btn{grid-column:5;grid-row:1}.topbar:has([data-notif-root]) .topbar-user{grid-column:6;grid-row:1}.topbar:has([data-notif-root]) .topbar-tenant{grid-column:1/-1;grid-row:2}.topbar:has([data-notif-root]) .topbar-switch{grid-column:1/-1;grid-row:2;justify-self:stretch}.topbar:has([data-notif-root]) [data-notif-root] .alert-btn{grid-column:auto;grid-row:auto}.topbar:has([data-notif-root]) [data-lang-root] .lang-btn{grid-column:auto;grid-row:auto}#esthink-notif-panel{position:fixed!important;top:120px!important;left:12px!important;right:12px!important;width:auto!important;max-width:calc(100vw - 24px)!important;min-width:0!important}#esthink-lang-menu{max-width:calc(100vw - 24px)!important;min-width:0!important;width:min(220px,calc(100vw - 24px))!important}#user-menu{max-width:calc(100vw - 24px)!important;min-width:0!important;width:min(280px,calc(100vw - 24px))!important}}</style><div class="popover" data-popover-initialized="true" style="position:relative;display:inline-flex" data-notif-root><button type="button" class="btn alert-btn" data-variant="ghost" data-action="notif" aria-haspopup="true" aria-controls="esthink-notif-panel" aria-expanded="${notifOpen ? 'true' : 'false'}" aria-label="Notifikasi: ${notifCount} alert aktif">${icon('Bell', 16, { 'aria-hidden': 'true' })}${notifCount ? H`<span class="alert-badge-dot" aria-hidden="true">${notifCount}</span>` : ''}</button><div id="esthink-notif-panel" class="et-notif-panel" data-popover data-popover-initialized="true" data-notif-panel aria-hidden="${notifOpen ? 'false' : 'true'}" data-state="${notifOpen ? 'open' : 'closed'}" role="region" aria-label="Notifikasi ESTHINK" tabindex="-1" style="${panelStyle}${notifOpen ? '' : ';display:none'}"><div style="padding:12px 14px;border-bottom:1px solid var(--border)"><div style="font-size:13px;font-weight:600">Notifikasi</div><div style="font-size:11.5px;color:var(--muted-foreground);margin-top:2px">${notifCount} alert aktif untuk ${tenantName || 'perusahaan Anda'}</div></div><div style="padding:10px 14px;font-size:12.5px;line-height:1.55;color:var(--muted-foreground)">Buka Alert &amp; Actions untuk melihat antrean, lonjakan antrean, dan alert outlet.</div><div style="padding:0 14px 12px;display:flex;justify-content:flex-end"><button type="button" class="item" data-action="notif-open-alerts" style="width:auto;padding:8px 10px;border:none;background:none;font:inherit;font-size:12.5px;cursor:pointer;color:var(--cyan)">Buka Alert &amp; Actions</button></div></div></div>`);
            var langPanelStyle = 'position:absolute;top:calc(100% + 8px);right:0;left:auto;width:min(220px,calc(100vw - 24px));max-width:calc(100vw - 24px)!important;min-width:0!important;box-sizing:border-box;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:var(--radius-md);box-shadow:var(--shadow-md);z-index:60;overflow:hidden';
            right.push(H`<div class="dropdown-menu" data-dropdown-menu-initialized="true" style="position:relative;display:inline-flex" data-lang-root><button type="button" class="btn lang-btn" data-action="lang" aria-haspopup="menu" aria-controls="esthink-lang-menu" aria-expanded="${langMenuOpen ? 'true' : 'false'}" aria-label="Bahasa: ${lang}. Pilih bahasa">${lang}</button><div id="esthink-lang-menu" data-popover data-popover-initialized="true" data-lang-menu aria-hidden="${langMenuOpen ? 'false' : 'true'}" data-state="${langMenuOpen ? 'open' : 'closed'}" role="menu" aria-label="Pilih bahasa" style="${langPanelStyle}${langMenuOpen ? '' : ';display:none'}"><button type="button" role="menuitemradio" aria-checked="${lang === 'ID' ? 'true' : 'false'}" class="item" data-action="lang-set" data-lang="ID" style="display:flex;align-items:center;gap:8px;width:100%;min-height:44px;text-align:left;background:none;border:none;font:inherit;padding:11px 14px;font-size:12.5px;cursor:pointer">Bahasa Indonesia (ID)${lang === 'ID' ? H`<span data-lang-check style="margin-left:auto" aria-hidden="true">${icon('Check', 14)}</span>` : ''}</button><button type="button" role="menuitemradio" aria-checked="${lang === 'EN' ? 'true' : 'false'}" class="item" data-action="lang-set" data-lang="EN" style="display:flex;align-items:center;gap:8px;width:100%;min-height:44px;text-align:left;background:none;border:none;font:inherit;padding:11px 14px;font-size:12.5px;cursor:pointer">English (EN)${lang === 'EN' ? H`<span data-lang-check style="margin-left:auto" aria-hidden="true">${icon('Check', 14)}</span>` : ''}</button></div></div>`);
            right.push(H`<div style="position:relative;display:inline-flex" data-brief-root><button type="button" class="alert-btn et-docbrief-btn" data-action="document-brief" aria-label="Buka Document Brief" aria-haspopup="dialog" aria-controls="et-document-brief-drawer" title="Document Brief">${icon('FileText', 16, { 'aria-hidden': 'true' })}</button></div>`);
          } else {
            right.push(H`<button type="button" class="alert-btn" aria-label="Notifikasi: 7 alert aktif">${icon('Bell', 16, { 'aria-hidden': 'true' })}<span class="alert-badge-dot" aria-hidden="true">7</span></button>`);
            right.push(H`<button type="button" class="lang-btn" data-action="lang" aria-label="Bahasa: ${lang}. Ganti bahasa">${lang}</button>`);
          }
        } else {
          right.push(H`<div class="tenant-pill topbar-tenant" style="cursor:default" aria-label="Cakupan: lintas company">${icon('Shield', 13, { 'aria-hidden': 'true' })}<span style="font-size:11.5px">Lintas semua company</span></div>`);
          right.push(H`<div class="tenant-pill topbar-host" style="cursor:default" title="Alamat shell"><span class="mono topbar-host-name" style="font-size:10.5px">${shellHost('admin')}</span></div>`);
        }
        if (isEsthink) {
          // fix2: header ESTHINK saja. Pola lama beda di 701-900px dan di
          // <=700px menggeser kolom tanpa tambah kolom, jadi bertabrakan
          // dengan pencarian dan avatar. Pola baru: tambah kolom eksplisit
          // di kedua pita, tombol jalan di alur grid, menu turun di atas
          // konten (bukan menimpa tombol lain). Klik pakai assign, jadi
          // muat ulang penuh walau query ?app=esthink sama.
          right.push(H`<style>@media(max-width:900px){.topbar:has(.et-journeys-btn){grid-template-columns:auto minmax(0,1fr) auto auto auto auto}.topbar:has(.et-journeys-btn) .et-journeys-btn{grid-column:auto;grid-row:1}.topbar:has(.et-journeys-btn) .topbar-user{grid-column:auto;grid-row:1}}@media(max-width:700px){.topbar:has(.et-journeys-btn):not(:has([data-notif-root])) .topbar-search{grid-column:2}.topbar:has(.et-journeys-btn) .topbar-tenant{grid-column:1/-1;grid-row:2}.topbar:has(.et-journeys-btn) .topbar-switch{grid-column:3/-1;grid-row:2}}</style><a href="?app=esthink#/journeys" class="alert-btn et-journeys-btn" data-et-journeys-trigger aria-label="Perjalanan terpandu" title="Perjalanan terpandu" style="text-decoration:none;justify-content:center">${icon('Map', 16, { 'aria-hidden': 'true' })}</a>`);
        }
        right.push(H`<div class="topbar-user" style="position:relative" data-user-root><button type="button" class="${isEsthink ? 'btn btn-icon-ghost avatar' : 'avatar'}" data-action="user-menu"${isEsthink ? raw(' data-state="' + (userMenuOpen ? 'open' : 'closed') + '"') : ''} aria-haspopup="menu" aria-controls="user-menu" aria-expanded="${userMenuOpen ? 'true' : 'false'}" aria-label="Menu pengguna: ${auth.name || ''}">${isEsthink ? H`<span aria-hidden="true">${meta.initials}</span>` : meta.initials}</button>${userMenuHtml()}</div>`);
        return H`<div class="topbar"><button type="button" class="menu-btn" data-action="menu" aria-label="Buka menu navigasi" aria-expanded="false">${icon('Menu', 18, { 'aria-hidden': 'true' })}</button><div class="breadcrumb" data-breadcrumb>${breadcrumbHtml()}</div><div class="topbar-right">${right}</div></div>`;
      }

      // ---------- build DOM ----------
      var wrapClass = 'app-wrap' + (isEsthink ? ' esthink-theme' : '');
      rootEl.innerHTML = String(H`<div class="${wrapClass}"><a href="#main-content" class="skip-link">Lewati ke konten utama</a><div class="sidebar-backdrop" data-backdrop aria-hidden="true"></div><aside class="x-sidebar" data-sidebar aria-label="${isAdminShell ? 'Navigasi Admin Console' : 'Navigasi utama'}">${logoHtml()}<div data-sidebar-body>${isAdminShell ? adminSidebarHtml() : productSidebarHtml()}</div></aside><div class="main-area">${supportBannerHtml()}${topbarHtml()}<main class="content" id="main-content" tabindex="-1" data-outlet></main></div></div>`);

      var wrap = rootEl.firstElementChild;
      var sidebarEl = wrap.querySelector('[data-sidebar]');
      var sidebarBody = wrap.querySelector('[data-sidebar-body]');
      var backdropEl = wrap.querySelector('[data-backdrop]');
      var outlet = wrap.querySelector('[data-outlet]');
      var breadcrumbEl = wrap.querySelector('[data-breadcrumb]');
      var menuBtn = wrap.querySelector('[data-action="menu"]');
      var userMenuEl = wrap.querySelector('[data-user-menu]');
      var userBtn = wrap.querySelector('[data-action="user-menu"]');
      var notifBtn = wrap.querySelector('[data-action="notif"]');
      var notifPanel = wrap.querySelector('[data-notif-panel]');
      var notifRoot = wrap.querySelector('[data-notif-root]');
      var langBtn = wrap.querySelector('[data-action="lang"]');
      var langMenuEl = wrap.querySelector('[data-lang-menu]');
      var langRoot = wrap.querySelector('[data-lang-root]');
      var searchInput = wrap.querySelector('[data-search-input]');
      var searchResultsEl = wrap.querySelector('[data-search-results]');
      var searchRoot = wrap.querySelector('[data-search-root]');

      var p = PRODUCTS[shell];
      if (p) global.document.title = p.label + ' — ' + p.sub;

      function setSidebar(open) {
        sidebarOpen = open;
        sidebarEl.classList.toggle('open', open);
        backdropEl.classList.toggle('show', open);
        if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      function setUserMenu(open) {
        userMenuOpen = open;
        if (userMenuEl) { userMenuEl.style.display = open ? '' : 'none'; if (isEsthink) { userMenuEl.setAttribute('data-state', open ? 'open' : 'closed'); userMenuEl.setAttribute('aria-hidden', open ? 'false' : 'true'); } }
        if (userBtn) { userBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (isEsthink) userBtn.setAttribute('data-state', open ? 'open' : 'closed'); }
        if (open && isEsthink && userMenuEl) focusFirstMenuItem(userMenuEl);
      }
      function setNotif(open) {
        if (!isEsthink) return;
        notifOpen = open;
        if (open) { setLangMenu(false); setUserMenu(false); }
        if (notifPanel) { notifPanel.style.display = open ? '' : 'none'; notifPanel.setAttribute('data-state', open ? 'open' : 'closed'); notifPanel.setAttribute('aria-hidden', open ? 'false' : 'true'); }
        if (open && notifPanel) focusFirstMenuItem(notifPanel);
        if (notifBtn) notifBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      function setLangMenu(open) {
        if (!isEsthink) return;
        langMenuOpen = open;
        if (open) { setNotif(false); setUserMenu(false); }
        if (langMenuEl) { langMenuEl.style.display = open ? '' : 'none'; langMenuEl.setAttribute('data-state', open ? 'open' : 'closed'); langMenuEl.setAttribute('aria-hidden', open ? 'false' : 'true'); }
        if (open && langMenuEl) focusFirstMenuItem(langMenuEl);
        if (langBtn) langBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      function focusFirstMenuItem(panel) {
        if (!panel) return;
        var item = panel.querySelector('[role="menuitem"],[role="menuitemradio"],[data-action="notif-open-alerts"]');
        if (item && typeof item.focus === 'function') item.focus();
      }
      function syncLangAriaChecked() {
        if (!langMenuEl) return;
        langMenuEl.querySelectorAll('[data-action="lang-set"]').forEach(function (b) {
          var isSel = b.getAttribute('data-lang') === lang;
          b.setAttribute('aria-checked', isSel ? 'true' : 'false');
          var mark = b.querySelector('[data-lang-check]');
          if (isSel && !mark) {
            var sp = document.createElement('span');
            sp.setAttribute('data-lang-check', '');
            sp.setAttribute('aria-hidden', 'true');
            sp.style.cssText = 'margin-left:auto';
            sp.innerHTML = String(icon('Check', 14));
            b.appendChild(sp);
          } else if (!isSel && mark) { mark.remove(); }
        });
      }
      function closeHeaderPanels(refocus) {
        if (notifOpen) { setNotif(false); if (refocus && notifBtn) notifBtn.focus(); return true; }
        if (langMenuOpen) { setLangMenu(false); if (refocus && langBtn) langBtn.focus(); return true; }
        if (userMenuOpen) { setUserMenu(false); if (refocus && userBtn) userBtn.focus(); return true; }
        return false;
      }
      function renderSearchResults() {
        if (searchInput) searchInput.setAttribute('aria-expanded', search.open && !!search.q.trim() ? 'true' : 'false');
        if (searchResultsEl) searchResultsEl.innerHTML = String(searchResultsHtml());
      }
      function renderSidebar() {
        if (!sidebarBody || destroyed) return;
        var scrollTop = sidebarEl.scrollTop;
        sidebarBody.innerHTML = String(isAdminShell ? adminSidebarHtml() : productSidebarHtml());
        sidebarEl.scrollTop = scrollTop;
      }
      function doNavigate(navId, params) {
        if (isEsthink) closeHeaderPanels(false);
        if (docBriefHandle) { try { docBriefHandle.close(); } catch (e) { /* ignore */ } docBriefHandle = null; }
        setSidebar(false);
        if (opts.onNavigate) { opts.onNavigate(navId, params || null); return; }
        if (typeof App.navigate === 'function') { App.navigate(navId, params || null); return; }
        global.dispatchEvent(new global.CustomEvent('app:navigate', { detail: { navId: navId, params: params || null } }));
      }
      function emit(name, detail) {
        try { global.dispatchEvent(new global.CustomEvent(name, { detail: detail })); } catch (e) { /* ignore */ }
      }
      function doLogout() {
        setUserMenu(false);
        if (opts.onLogout) { opts.onLogout(); return; }
        if (typeof App.logout === 'function') { App.logout(); return; }
        emit('app:logout', {});
      }
      function pickSearch(idx) {
        var r = searchResults()[idx];
        if (!r) return;
        search.q = ''; search.open = false; search.hi = 0;
        if (searchInput) searchInput.value = '';
        renderSearchResults();
        doNavigate(r.navId, r.navParams || null);
      }
      function openDocumentBrief() {
        if (!isEsthink) return;
        if (docBriefHandle) { try { docBriefHandle.close(); } catch (e) { /* ignore */ } docBriefHandle = null; }
        var scope = menuScope(activeNav);
        var activeLabel = activeNav ? (BC[activeNav] ? BC[activeNav][BC[activeNav].length - 1] : activeNav) : 'Menu aktif';
        var builder = (App.documentBrief && typeof App.documentBrief.build === 'function') ? App.documentBrief.build : null;
        var body = builder ? builder(activeNav, scope, activeLabel) : H`<p style="font-size:12.5px;color:var(--text-200)">Belum dipetakan.</p>`;
        var handle = (App.ui && App.ui.drawer && typeof App.ui.drawer.open === 'function') ? App.ui.drawer.open({ title: 'Document Brief', sub: activeLabel, width: 520, body: body }) : null;
        docBriefHandle = handle;
        if (handle && handle.el) {
          handle.el.id = 'et-document-brief-drawer';
          var onclose = function () {
            if (docBriefHandle === handle) {
              docBriefHandle = null;
              var trigger = document.querySelector('[data-action="document-brief"]');
              if (trigger) trigger.focus({ preventScroll: true });
            }
            handle.el.removeEventListener('close', onclose); };
          handle.el.addEventListener('close', onclose);
        }
      }

      // ---------- events (delegated on wrap) ----------
      function onClick(e) {
        var t = e.target;
        // fix2: klik peta perjalanan. assign selalu muat ulang penuh,
        // walau alamat kini sudah ?app=esthink dan hanya hash berubah.
        var journeys = t.closest ? t.closest('[data-et-journeys-trigger]') : null;
        if (journeys) {
          e.preventDefault();
          var ju = new URL(location.href);
          ju.search = '?app=esthink';
          ju.hash = '#/journeys';
          location.assign(ju.toString());
          return;
        }
        var group = t.closest ? t.closest('[data-group]') : null;
        if (group) {
          var key = group.getAttribute('data-group');
          groupOpen[key] = !groupOpen[key];
          renderSidebar();
          var fresh = sidebarBody.querySelector('[data-group="' + CSS.escape(key) + '"]');
          if (fresh) fresh.focus();
          return;
        }
        var navEl = t.closest ? t.closest('[data-nav]') : null;
        if (navEl) {
          var params = null;
          var pinnedOpen = navEl.getAttribute('data-pinned-open');
          if (pinnedOpen) params = { open: pinnedOpen };
          doNavigate(navEl.getAttribute('data-nav'), params);
          return;
        }
        var act = t.closest ? t.closest('[data-action]') : null;
        if (act) {
          var action = act.getAttribute('data-action');
          if (action === 'menu') { setSidebar(!sidebarOpen); return; }
          if (action === 'user-menu') { setUserMenu(!userMenuOpen); if (userMenuOpen) { setNotif(false); setLangMenu(false); } return; }
          if (action === 'notif') { setNotif(!notifOpen); return; }
          if (action === 'notif-open-alerts') { setNotif(false); doNavigate('esthink-alerts', null); return; }
          if (action === 'document-brief') { openDocumentBrief(); return; }
          if (action === 'lang' && isEsthink) { setLangMenu(!langMenuOpen); return; }
          if (action === 'lang-set') {
            var nextLang = act.getAttribute('data-lang') === 'EN' ? 'EN' : 'ID';
            var changed = nextLang !== lang;
            lang = nextLang;
            if (langBtn) { langBtn.textContent = lang; langBtn.setAttribute('aria-label', 'Bahasa: ' + lang + '. Pilih bahasa'); }
            if (App.state) App.state.lang = lang;
            syncLangAriaChecked();
            setLangMenu(false);
            if (langBtn) langBtn.focus();
            if (changed) emit('app:lang', { lang: lang });
            return;
          }
          if (action === 'logout') { doLogout(); return; }
          if (action === 'lang') {
            lang = lang === 'ID' ? 'EN' : 'ID';
            act.textContent = lang;
            act.setAttribute('aria-label', 'Bahasa: ' + lang + '. Ganti bahasa');
            if (App.state) App.state.lang = lang;
            emit('app:lang', { lang: lang });
            return;
          }
          if (action === 'switch-product') {
            var otherShell = act.getAttribute('data-other');
            if (opts.onProductSwitch) { opts.onProductSwitch(otherShell); return; }
            emit('app:goto-shell', { shell: otherShell });
            return;
          }
          if (action === 'end-support') {
            if (opts.onEndSupport) { opts.onEndSupport(); return; }
            emit('app:end-support', {});
            return;
          }
        }
        var pick = t.closest ? t.closest('[data-search-pick]') : null;
        if (pick) { pickSearch(parseInt(pick.getAttribute('data-search-pick'), 10)); return; }
        if (t === backdropEl) { setSidebar(false); return; }
        // React: app-wrap onClick closes tenant/user menus (user container stops propagation)
        var userRoot = t.closest ? t.closest('[data-user-root]') : null;
        if (!userRoot && userMenuOpen) setUserMenu(false);
        if (isEsthink) {
          var nRoot = t.closest ? t.closest('[data-notif-root]') : null;
          if (!nRoot && notifOpen) setNotif(false);
          var lRoot = t.closest ? t.closest('[data-lang-root]') : null;
          if (!lRoot && langMenuOpen) setLangMenu(false);
        }
      }
      function onKeyDown(e) {
        var t = e.target;
        if (t === searchInput) {
          if (e.key === 'ArrowDown' && search.open && searchResults().length) {
            e.preventDefault();
            search.hi = Math.min(search.hi + 1, searchResults().length - 1);
            renderSearchResults();
          } else if (e.key === 'ArrowUp' && search.open && searchResults().length) {
            e.preventDefault();
            search.hi = Math.max(search.hi - 1, 0);
            renderSearchResults();
          } else if (e.key === 'Enter' && search.open && searchResults().length) {
            e.preventDefault(); pickSearch(search.hi);
          } else if (e.key === 'Escape') {
            search.open = false; renderSearchResults();
          }
          return;
        }
        var pick = t.closest ? t.closest('[data-search-pick]') : null;
        if (pick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickSearch(parseInt(pick.getAttribute('data-search-pick'), 10)); return; }
        if (isEsthink && (langMenuOpen || userMenuOpen || notifOpen)) {
          var openPanel = langMenuOpen ? langMenuEl : (userMenuOpen ? userMenuEl : notifPanel);
          var items = openPanel ? Array.prototype.slice.call(openPanel.querySelectorAll('[role="menuitem"],[role="menuitemradio"],[data-action="notif-open-alerts"]')) : [];
          var idx = items.indexOf(t);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
            if (items.length) {
              e.preventDefault();
              var next = idx;
              if (e.key === 'ArrowDown') next = idx < 0 ? 0 : Math.min(idx + 1, items.length - 1);
              else if (e.key === 'ArrowUp') next = idx < 0 ? items.length - 1 : Math.max(idx - 1, 0);
              else if (e.key === 'Home') next = 0;
              else if (e.key === 'End') next = items.length - 1;
              items[next].focus();
            }
            return;
          }
          if ((e.key === 'Tab') && idx >= 0 && ((e.key === 'Tab' && e.shiftKey && idx === 0) || (!e.shiftKey && idx === items.length - 1))) {
            if (closeHeaderPanels(true)) return;
          }
        }
        if (e.key === 'Escape') {
          if (search.open) { search.open = false; renderSearchResults(); }
          if (closeHeaderPanels(true)) return;
          if (sidebarOpen) setSidebar(false);
          return;
        }
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var group = t.closest ? t.closest('[data-group]') : null;
        if (group) {
          e.preventDefault();
          var key = group.getAttribute('data-group');
          groupOpen[key] = !groupOpen[key];
          renderSidebar();
          var fresh = sidebarBody.querySelector('[data-group="' + CSS.escape(key) + '"]');
          if (fresh) fresh.focus();
          return;
        }
        var navEl = t.closest ? t.closest('[data-nav]') : null;
        if (navEl) {
          e.preventDefault();
          var params = null;
          var pinnedOpen = navEl.getAttribute('data-pinned-open');
          if (pinnedOpen) params = { open: pinnedOpen };
          doNavigate(navEl.getAttribute('data-nav'), params);
          return;
        }
        var act = t.closest ? t.closest('[data-action="logout"]') : null;
        if (act) { e.preventDefault(); doLogout(); }
      }
      function onInput(e) {
        if (e.target !== searchInput) return;
        search.q = searchInput.value;
        search.open = true;
        search.hi = 0;
        renderSearchResults();
      }
      function onFocusIn(e) {
        if (e.target === searchInput) { search.open = true; renderSearchResults(); }
        if (isEsthink && (notifOpen || langMenuOpen || userMenuOpen)) {
          var t = e.target;
          var inside = (notifRoot && notifRoot.contains(t)) || (langRoot && langRoot.contains(t)) || (userBtn && wrap.querySelector('[data-user-root]') && wrap.querySelector('[data-user-root]').contains(t));
          if (!inside) closeHeaderPanels(false);
        }
      }
      function onDocMouseDown(e) {
        if (searchRoot && !searchRoot.contains(e.target)) {
          if (search.open) { search.open = false; renderSearchResults(); }
        }
        if (isEsthink) {
          if (notifRoot && !notifRoot.contains(e.target) && notifOpen) setNotif(false);
          if (langRoot && !langRoot.contains(e.target) && langMenuOpen) setLangMenu(false);
        }
      }
      wrap.addEventListener('click', onClick);
      wrap.addEventListener('keydown', onKeyDown);
      wrap.addEventListener('input', onInput);
      wrap.addEventListener('focusin', onFocusIn);
      global.document.addEventListener('mousedown', onDocMouseDown);
      global.addEventListener('esthink-bi-studio-change', studioChangeHandler);

      if (support && !isAdminShell) {
        supportTimer = setInterval(function () {
          var el = wrap.querySelector('[data-support-timer]');
          if (el) el.textContent = 'berjalan ' + elapsedLabel(support) + ' · mulai ' + startedAtLabel(support);
        }, 1000);
      }

      // Best-effort async data the React shell loaded itself (badges, search
      // index). All guarded: router/app may set these via setBadge instead.
      (function loadBadgesAndIndex() {
        if (!App || typeof App.lib !== 'function') return;
        try {
          App.lib('lib/esthinkData.js').then(function (m) {
            if (destroyed || !m || !Array.isArray(m.ALERTS)) return;
            var outlets = auth.outlets || null;
            var coreOnly = (auth.esthinkRole || 'org_admin') === 'it_viewer';
            var n = m.ALERTS.filter(function (a) {
              var s = a.status;
              var norm = (s === 'in_progress' || s === 'reopened') ? 'acknowledged' : (s === 'closed' ? 'resolved' : s);
              if (norm !== 'open') return false;
              if (outlets && outlets.indexOf(a.outletId) < 0) return false;
              if (coreOnly && !/Core/.test(a.ruleVersion || '')) return false;
              return true;
            }).length;
            if (n > 0) applyBadge('esthink-alerts', n);
          }).catch(function () { /* optional */ });
        } catch (e) { /* optional */ }
        try {
          if (tenantId && !opts.searchIndex) {
            App.lib('lib/globalSearch.js').then(function (m) {
              if (destroyed || !m || typeof m.collectSearchIndex !== 'function') return;
              search.loading = true;
              return m.collectSearchIndex(tenantId, can).then(function (ix) {
                if (destroyed) return;
                search.index = ix || [];
                search.loading = false;
                renderSearchResults();
              });
            }).catch(function () { /* optional */ });
          }
        } catch (e) { /* optional */ }
      })();

      function applyBadge(navId, n) {
        if (n == null || n === '' || n === 0 || n === false) delete badges[navId];
        else badges[navId] = n;
        var nodes = wrap.querySelectorAll('[data-nav="' + CSS.escape(navId) + '"]');
        nodes.forEach(function (el) {
          if (el.getAttribute('data-pinned-open')) return;
          var existing = el.querySelector('.nav-badge');
          var label = (el.getAttribute('aria-label') || '').split(', ')[0] ||
            (el.querySelector('span') ? el.querySelector('span').textContent : '');
          if (badges[navId] == null) {
            if (existing) existing.remove();
            el.setAttribute('aria-label', label);
          } else {
            if (!existing) {
              existing = global.document.createElement('span');
              existing.className = 'nav-badge';
              existing.setAttribute('aria-hidden', 'true');
              el.appendChild(existing);
            }
            existing.textContent = String(badges[navId]);
            el.setAttribute('aria-label', label + ', ' + badges[navId] + ' notifikasi');
          }
        });
      }

      return {
        outlet: outlet,
        update: function (activeNavId, params) {
          if (destroyed) return;
          if (!activeNavId || (params && params.denied)) {
            activeNav = null;
            activeParams = null;
            if (breadcrumbEl) breadcrumbEl.innerHTML = String(breadcrumbHtml());
            renderSidebar();
            setSidebar(false);
            return;
          }
          var id = String(activeNavId);
          if (isAdminShell && id.indexOf('admin/') !== 0) id = 'admin/' + id;
          activeNav = id;
          if (params && typeof params === 'object') activeParams = params;
          else if (activeNav !== 'esthink-pinned') activeParams = null;
          if (breadcrumbEl) breadcrumbEl.innerHTML = String(breadcrumbHtml());
          renderSidebar();
          setSidebar(false);
        },
        setBadge: function (navId, n) { if (!destroyed) applyBadge(navId, n); },
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          if (docBriefHandle) { try { docBriefHandle.close(); } catch (e) { /* ignore */ } docBriefHandle = null; }
          wrap.removeEventListener('click', onClick);
          wrap.removeEventListener('keydown', onKeyDown);
          wrap.removeEventListener('input', onInput);
          wrap.removeEventListener('focusin', onFocusIn);
          global.document.removeEventListener('mousedown', onDocMouseDown);
          global.removeEventListener('esthink-bi-studio-change', studioChangeHandler);
          if (supportTimer) clearInterval(supportTimer);
          rootEl.innerHTML = '';
        },
      };
    },
  };
})(window);
