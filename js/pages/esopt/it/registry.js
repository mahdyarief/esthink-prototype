// Asset Registry — CMDB. Port of HEAD:src/screens/AssetRegistry.jsx (+ components/ComplianceDocs.jsx for the detail Compliance tab).
// AssetQr.jsx is not used by AssetRegistry (used by BldMobile/BldRegistry); RootParentTab.jsx belongs to NetworkTopology, not this route — see DONE report.
// Libs (App.lib): lib/api.js, lib/backupHistory.js, lib/deviceProfiles.js, lib/assetImport.js, lib/vendors.js,
// lib/utilization.js, lib/finance.js, lib/periode.js, lib/groups.js, lib/monitorTemplates.js,
// lib/deviceTelemetry.js, lib/telegraf.js, lib/locationHierarchy.js, lib/documents.js.
App.page('registry', async function (el, ctx) {
  var h = App.h;
  var API, BH, PROFILES, IMP, VEND, UTIL, FIN, PER, GROUPS, MT, DT, TEL, LOC, DOCS;
  try {
    API = await App.lib('lib/api.js'); BH = await App.lib('lib/backupHistory.js');
    PROFILES = await App.lib('lib/deviceProfiles.js'); IMP = await App.lib('lib/assetImport.js');
    VEND = await App.lib('lib/vendors.js'); UTIL = await App.lib('lib/utilization.js');
    FIN = await App.lib('lib/finance.js'); PER = await App.lib('lib/periode.js');
    GROUPS = await App.lib('lib/groups.js'); MT = await App.lib('lib/monitorTemplates.js');
    DT = await App.lib('lib/deviceTelemetry.js'); TEL = await App.lib('lib/telegraf.js');
    LOC = await App.lib('lib/locationHierarchy.js'); DOCS = await App.lib('lib/documents.js');
  } catch (e) { el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`); return function () {}; }

  var tenantId = ctx.tenantId;
  var role = (ctx.state && ctx.state.auth && ctx.state.auth.role) || (ctx.state && ctx.state.role) || '';
  var user = (ctx.state && ctx.state.auth) || null;

  const SERVER_TYPES = ['App Server', 'DB Server', 'Web Server', 'Cache', 'Storage'];
  const STATUSES = ['all', 'active', 'down', 'saturated', 'underutil', 'discovered'];
  const DETAIL_TABS = ['Overview', 'Telemetri', 'Syslog', 'Finansial', 'Compliance', 'Riwayat'];
  const INP_D = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';
  const DISC_HOSTS = [{ n: 2, sys: 'rtr-edge' }, { n: 10, sys: 'dsw-core' }, { n: 20, sys: 'fw-dmz' }, { n: 35, sys: 'srv-app' }, { n: 50, sys: 'ap-lt2' }, { n: 117, sys: null }, { n: 240, sys: 'asw-floor' }];

  function defaultEndpoint(subtype) {
    return subtype === 'Database'
      ? { kind: 'db', protocol: 'TCP', host: '', port: '', timeout: '3' }
      : { kind: 'web', url: '', method: 'GET', expect_status: '200', contains: '', timeout: '5', follow_redirects: false, headers: '', auth_token: '' };
  }
  function emptyForm() {
    return {
      name: '', type: 'Router', vendor: '', model: '', ip: '', site: '', group: '', hier_site: '', loc_node: '', probe_agent: '', lifecycle: 'production',
      serial_number: '', purchase_date: '', purchase_price_idr: '', useful_life_months: '', warranty_start: '', warranty_end: '',
      monitor_template: 'Router', monitor_agent: 'SNMP', protocol: 'SNMP', profileId: '',
      snmp_version: 'v2c', snmp_community: '',
      snmp_user: '', snmp_seclevel: 'authPriv', snmp_auth_proto: 'SHA', snmp_auth_pass: '', snmp_priv_proto: 'AES', snmp_priv_pass: '',
      os: '', hostname: '', srv_role: 'App Server', virt: 'Physical',
      app_subtype: 'Web', app_server: '', app_runtime: '',
      app_endpoints: [defaultEndpoint('Web')],
      app_metrics_on: false, app_metrics_url: '', app_metrics_auth: 'None', app_metrics_token: '', app_metrics_user: '', app_metrics_pass: '',
      app_metrics_adv: false, app_metrics_counter: 'http_requests_total', app_metrics_label: 'status',
    };
  }
  const fromDB = function (a) {
    var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    o._uuid = a.id; o.id = a.code; o.util = a.util == null ? null : Number(a.util); o.group = a.group != null ? a.group : (a.grup != null ? a.grup : null);
    return o;
  };
  function idr(n) { return (n == null || n === '') ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID'); }
  function monthsBetween(iso, to) {
    if (!iso) return null;
    var d = new Date(iso + 'T00:00:00Z');
    if (isNaN(d.getTime())) return null;
    var m = (to.getUTCFullYear() - d.getUTCFullYear()) * 12 + (to.getUTCMonth() - d.getUTCMonth());
    if (to.getUTCDate() < d.getUTCDate()) m -= 1;
    return Math.max(0, m);
  }
  function isWebApp(a) { return ((a.app_subtype || a.app_category || 'Web') !== 'Database'); }
  function headerNames(raw) { return String(raw || '').split('\n').map(function (l) { return l.split(':')[0].trim(); }).filter(Boolean); }
  function metricsAuthLabel(m) {
    if (!m || m.auth === 'None' || !m.auth) return 'Tanpa autentikasi';
    var who = (m.auth === 'Basic auth' && m.user) ? ' · ' + m.user : '';
    return m.auth + who + (m.has_secret ? ' · kredensial tersimpan' : ' · kredensial belum diisi');
  }
  function assetProtocol(a) { return a.protocol || (a.monitor_agent === 'SNMP' ? 'SNMP' : a.monitor_agent === 'ICMP' ? 'ICMP' : a.monitor_agent === 'Docker' ? 'REST API' : '—'); }
  function discBase(t) { var m = String(t).match(/(\d+)\.(\d+)\.(\d+)\./); return m ? m[1] + '.' + m[2] + '.' + m[3] : '10.7.0'; }
  function parseCSVLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === ';') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out.map(function (s) { return s.trim(); });
  }
  var STATUS_BADGE = {
    active: h`<span class="badge badge-up">Active</span>`,
    down: h`<span class="badge badge-down">Down</span>`,
    saturated: h`<span class="badge badge-critical">Saturated</span>`,
    underutil: h`<span class="badge badge-warn">Underutil</span>`,
    discovered: h`<span class="badge badge-info">Discovered</span>`,
    decom: h`<span class="badge badge-unknown">Decom</span>`,
  };
  function statusBadge(s) { return STATUS_BADGE[s] || STATUS_BADGE.active; }

  var st = {
    disposed: false, rows: null, err: null, search: '', filterType: 'all', filterSite: 'all', filterStatus: 'all', filterGroup: 'all',
    selected: [], detail: null, detailTab: 'Overview', editing: null, showForm: false, busy: false,
    form: emptyForm(), snmpTest: 'idle', snmpTestMsg: '',
    finByCode: {}, finSettings: null, auditRows: [], backupJobs: [],
    managedGroups: [], assignMap: {}, agents: [], probeMap: {}, hierNodes: [], siteRows: [],
    showDiscover: false, discTarget: '10.7.0.0/24', discPhase: 'idle', discProgress: 0, discRows: [], discPick: [], regRows: [], regErr: '',
    discSnmp: { version: 'v2c', community: '', user: '', seclevel: 'authPriv', auth_proto: 'SHA', priv_proto: 'AES' },
    showImport: false, importRows: [], importErr: '', importBusy: false, importDone: '',
    docs: [], docType: 'Lainnya', docExpiry: '', _lastVersions: [], _focusSel: null,
  };
  var discTimer = null, snmpTimer = null;
  var _trapRelease = null;
  function _syncTrap() {
    if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
    if (st.disposed) return;
    var panel = el.querySelector('[role="dialog"][aria-modal="true"]');
    if (panel && App.ui && typeof App.ui.trapFocus === 'function') _trapRelease = App.ui.trapFocus(panel);
  }

  function all() { return st.rows || []; }
  function grpOf(a) { return a.id in st.assignMap ? st.assignMap[a.id] : (a.group != null ? a.group : null); }
  function hierSiteOfAgent(agentName) {
    var ag = null;
    st.agents.forEach(function (g) { if (g.name === agentName) ag = g; });
    return LOC.siteNodeForAgent(st.hierNodes, ag, st.siteRows);
  }
  function probeOf(a) {
    if (a.id in st.probeMap) return st.probeMap[a.id];
    if (a.probe_agent) return a.probe_agent;
    var found = null;
    st.agents.forEach(function (g) { if (!found && g.site === a.site) found = g; });
    return found ? found.name : null;
  }
  var scopeGroup = role === 'company_user' ? ((user && user.group) || null) : null;
  function scopeNames() {
    if (!scopeGroup) return null;
    var g = GROUPS.findByName(st.managedGroups, scopeGroup);
    return g ? new Set(GROUPS.groupAndDescendantNames(st.managedGroups, g.id)) : new Set([scopeGroup]);
  }
  function scopedRows() {
    var sn = scopeNames();
    var rows = all();
    return sn ? rows.filter(function (a) { return sn.has(grpOf(a)); }) : rows;
  }
  function groupFilterNames() {
    if (st.filterGroup === 'all') return null;
    var g = GROUPS.findByName(st.managedGroups, st.filterGroup);
    return new Set(g ? GROUPS.groupAndDescendantNames(st.managedGroups, g.id) : [st.filterGroup]);
  }
  function filteredRows() {
    var sn = scopeNames(), gfn = groupFilterNames(), q = st.search.toLowerCase();
    return all().filter(function (a) {
      if (sn && !sn.has(grpOf(a))) return false;
      if (st.search && a.name.toLowerCase().indexOf(q) < 0 && a.id.toLowerCase().indexOf(q) < 0) return false;
      if (st.filterType !== 'all' && a.type !== st.filterType) return false;
      if (st.filterSite !== 'all' && a.site !== st.filterSite) return false;
      if (gfn && !gfn.has(grpOf(a))) return false;
      if (st.filterStatus !== 'all' && a.status !== st.filterStatus) return false;
      return true;
    });
  }
  function itProfilesFor(type) { return PROFILES.usableProfilesForType(tenantId, 'it', type); }

  function load() {
    if (!tenantId) return;
    API.Assets.list(tenantId).then(function (d) { if (!st.disposed) { st.rows = (d || []).map(fromDB); afterLoad(); } }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
    API.AssetFinancials.list(tenantId).then(function (d) {
      var m = {}; (d || []).forEach(function (f) { m[f.asset_code] = f; });
      st.finByCode = m;
    }).catch(function () {});
    API.getFinanceSettings(tenantId).then(function (d) { st.finSettings = d || null; }).catch(function () {});
    API.AuditLogs.list(tenantId).then(function (d) { st.auditRows = d || []; }).catch(function () {});
    API.BackupJobs.list(tenantId).then(function (d) { st.backupJobs = d || []; }).catch(function () {});
  }
  function afterLoad() {
    // Deep link dari pencarian global (FR-SPF-026): navParams.assetCode / assetTab.
    var code = ctx.params && ctx.params.assetCode;
    if (code && all().length) {
      var a = null;
      all().forEach(function (x) { if (!a && x.id === code) a = x; });
      if (a) { st.detail = a; st.detailTab = (ctx.params.assetTab || 'Overview'); loadDocs(); }
    }
    render();
  }
  function loadLocal() {
    st.managedGroups = GROUPS.loadGroups(tenantId);
    st.assignMap = GROUPS.loadAssignments(tenantId, 'asset');
    st.agents = TEL.loadAgents(tenantId);
    st.probeMap = GROUPS.loadAssignments(tenantId, 'probe');
    st.hierNodes = LOC.loadNodes(tenantId);
    API.Sites.list(tenantId).then(function (r) { st.siteRows = r || []; }).catch(function () {});
  }
  function loadDocs() {
    if (!st.detail) { st.docs = []; return; }
    var types = DOCS.DOC_TYPES['asset'] || ['Lainnya'];
    if (types.indexOf(st.docType) < 0) st.docType = types[0];
    st.docs = DOCS.docsFor(tenantId, 'asset', st.detail.id) || [];
  }

  // ---------- small render helpers ----------
  function infoRow(label, val, mono) {
    return h`<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border-dim);gap:12px">
      <span style="font-size:12px;color:var(--text-300);flex-shrink:0">${label}</span>
      <span style="font-family:${mono ? 'var(--font-mono)' : 'var(--font-body)'};font-size:12.5px;color:var(--text-100);text-align:right">${val}</span></div>`;
  }
  function field(label, control) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  function optList(values, current, labelFn) {
    return values.map(function (v) {
      var lab = labelFn ? labelFn(v) : v;
      return h`<option value="${v}"${v === current ? h` selected` : ''}>${lab}</option>`;
    });
  }
  function appSecHead(n, title, sub) {
    return h`<div style="display:flex;align-items:center;gap:10px;margin-top:12px;margin-bottom:4px">
      <span style="width:22px;height:22px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:var(--cyan-dim);color:var(--cyan);font-size:11px;font-weight:700;font-family:var(--font-mono)">${n}</span>
      <div><div style="font-size:13px;font-weight:600;color:var(--text-100)">${title}</div>${sub ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:1px">${sub}</div>` : ''}</div></div>`;
  }
  function vendorHint(type, vendor) {
    var lvl = VEND.supportOf(type, vendor);
    if (!lvl) return '';
    var m = VEND.SUPPORT[lvl];
    return h`<div style="font-size:10.5px;color:var(--text-300);margin-top:-8px;display:flex;align-items:center;gap:6px">
      <span style="width:7px;height:7px;border-radius:50%;background:${m.tone};flex-shrink:0"></span>
      <span>${vendor}: <b style="color:var(--text-200)">${m.label}</b>${lvl === 'api' ? h`<span> — pemantauan penuh butuh kanal vendor, bukan SNMP saja.</span>` : ''}${lvl === 'full' ? h`<span> — termasuk config backup otomatis.</span>` : ''}</span></div>`;
  }
  function metricBarDetail(label, val, unit) {
    var color = val >= 90 ? 'var(--down)' : val >= 75 ? 'var(--warn)' : val < 5 ? 'rgba(255,184,0,.6)' : 'var(--cyan)';
    return h`<div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:12px"><span style="color:var(--text-300)">${label}</span><span class="mono" style="color:${color};font-weight:600">${val}${unit}</span></div>
      <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="height:100%;width:${val}%;background:${color};border-radius:3px;transition:width .5s ease"></div></div></div>`;
  }

  // ---------- main list ----------
  function kpiStrip() {
    var scoped = scopedRows();
    var defs = [
      { key: 'active', label: 'Active', color: 'var(--up)', c: 'c-up' },
      { key: 'saturated', label: 'Saturated', color: 'var(--down)', c: 'c-down' },
      { key: 'underutil', label: 'Underutil', color: 'var(--warn)', c: 'c-warn' },
      { key: 'down', label: 'Down', color: 'var(--down)', c: 'c-down' },
    ];
    return h`<div class="g4 mb-4">${defs.map(function (k) {
      var n = 0; scoped.forEach(function (a) { if (a.status === k.key) n++; });
      var active = st.filterStatus === k.key;
      return h`<div class="kpi ${k.c}" data-action="kpi-filter" data-status="${k.key}" role="button" tabindex="0" aria-label="Filter status: ${k.label}" style="cursor:pointer;box-shadow:${active ? 'inset 0 0 0 2px ' + k.color : 'none'}">
        <div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${n}</div>${App.icon('Database', 40, { class: 'kpi-icon' })}</div>`;
    })}</div>`;
  }
  function sitesList() { var s = ['all']; all().forEach(function (a) { if (s.indexOf(a.site) < 0) s.push(a.site); }); return s; }
  function typesList() { var s = ['all']; all().forEach(function (a) { if (s.indexOf(a.type) < 0) s.push(a.type); }); return s; }
  function filtersBar() {
    return h`<div class="fbar">
      <div style="position:relative;flex:1;min-width:200px">
        <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${App.icon('Search', 13)}</span>
        <input class="input" aria-label="Cari aset" data-field="search" value="${st.search}" placeholder="Cari nama atau ID aset..." style="padding-left:32px"/>
      </div>
      <select class="select w-full" aria-label="Filter tipe" data-filter="type">${optList(typesList(), st.filterType, function (t) { return t === 'all' ? 'Semua Tipe' : t; })}</select>
      <select class="select w-full" aria-label="Filter lokasi" data-filter="site">${optList(sitesList(), st.filterSite, function (s) { return s === 'all' ? 'Semua Lokasi' : s; })}</select>
      <select class="select w-full" aria-label="Filter status" data-filter="status">${optList(STATUSES, st.filterStatus, function (s) { return s === 'all' ? 'Semua Status' : s.charAt(0).toUpperCase() + s.slice(1); })}</select>
    </div>`;
  }
  function bulkBar() {
    if (!st.selected.length) return '';
    return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 14px;margin-bottom:12px;background:var(--cyan-dim);border:1px solid rgba(0,207,255,.2);border-radius:var(--radius);animation:fadeIn .2s ease">
      <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${st.selected.length} aset dipilih</span>
      <button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="margin-left:8px;opacity:.5;cursor:not-allowed">${App.icon('Download', 12)} Ekspor</button>
      <button type="button" class="btn-sm-ghost" style="margin-left:auto" data-action="clear-selected">Batal</button></div>`;
  }
  function utilCell(a) {
    var u = UTIL.utilizationOf(a);
    if (!u) return h`<span style="color:var(--text-300);font-size:11px">—</span>`;
    var title = 'Beban tertinggi dari ' + u.candidates.map(function (c) { return c.label + ' ' + c.pct + '%'; }).join(' · ');
    return h`<div title="${title}"><div style="display:flex;align-items:center;gap:7px">
      <div style="width:52px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="height:100%;width:${u.pct}%;background:${UTIL.utilColor(u.pct)};border-radius:2px"></div></div>
      <span class="mono" style="font-size:11px;color:${u.pct > 90 ? 'var(--down)' : u.pct < 5 ? 'var(--warn)' : 'var(--text-300)'}">${u.pct}%</span></div>
      <div style="font-size:9.5px;color:var(--text-300);margin-top:2px">${u.label}</div></div>`;
  }
  function tableCard() {
    var filtered = filteredRows();
    var allSel = st.selected.length === filtered.length && filtered.length > 0;
    var body;
    if (st.rows === null) {
      body = h`<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
    } else if (!filtered.length) {
      body = h`<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada aset</td></tr>`;
    } else {
      body = filtered.map(function (a) {
        var lc = a.lifecycle === 'eol' ? 'var(--warn)' : a.lifecycle === 'staging' ? 'var(--info)' : 'var(--text-300)';
        return h`<tr${st.selected.indexOf(a._uuid) >= 0 ? h` class="selected"` : ''} data-action="open-detail" data-uuid="${a._uuid}" tabindex="0" aria-label="Buka detail ${a.name}">
          <td><input class="input" type="checkbox" aria-label="Pilih aset" data-action="toggle-row" data-uuid="${a._uuid}"${st.selected.indexOf(a._uuid) >= 0 ? h` checked` : ''} style="width:14px;height:14px;cursor:pointer"/></td>
          <td><span class="mono" style="color:var(--text-300);font-size:11px">${a.id}</span></td>
          <td><span style="color:var(--text-100);font-weight:500">${a.name}</span></td>
          <td><span class="tag">${a.type}</span></td>
          <td><span style="font-size:12px">${a.vendor} ${a.model}</span></td>
          <td><span class="mono" style="font-size:11.5px">${a.ip}</span></td>
          <td>${a.site}</td>
          <td>${a.loc_node ? h`<span style="font-size:12px;color:var(--text-200)">${a.loc_node}</span>` : h`<span style="color:var(--text-300);font-size:11px">—</span>`}</td>
          <td>${statusBadge(a.status)}</td>
          <td><span style="font-family:var(--font-mono);font-size:10.5px;color:${lc}">${a.lifecycle}</span></td>
          <td>${utilCell(a)}</td>
          <td><span style="font-size:11.5px;color:var(--text-300)">${a.seen}</span></td></tr>`;
      });
    }
    return h`<div class="card p-[15px] gap-0" style="padding:0px;overflow:hidden">
      <div style="overflow-x:auto;max-height:60vh;overflow-y:auto"><div class="table-container"><table class="table dtable">
        <thead><tr>
          <th style="width:32px"><input class="input" type="checkbox" aria-label="Pilih semua aset" data-action="toggle-all"${allSel ? h` checked` : ''} style="width:14px;height:14px;cursor:pointer"/></th>
          <th>ID</th><th>Nama</th><th>Tipe</th><th>Vendor / Model</th><th>IP</th><th>Lokasi</th><th>Hierarki</th><th>Status</th><th>Lifecycle</th><th>Utilisasi</th><th>Last Seen</th>
        </tr></thead><tbody>${body}</tbody></table></div></div>
      <div style="padding:10px 16px;border-top:1px solid var(--border-dim);display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)">
        <span>Menampilkan ${filtered.length} dari ${all().length} aset</span>
        <button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="export-csv" title="Kolomnya sama dengan template import — file bisa diedit lalu di-import kembali" ${filtered.length ? '' : 'disabled'}>${App.icon('Download', 11)} Export CSV</button>
      </div></div>`;
  }

  // ---------- add/edit form ----------
  function lifeNote(f) {
    var pol = FIN.assetLifePolicy(st.finSettings, f.type);
    var pakai = f.useful_life_months === '' ? pol.months : Number(f.useful_life_months);
    var depr = (f.purchase_price_idr !== '' && pakai) ? Math.round(Number(f.purchase_price_idr) / pakai) : null;
    return h`<div style="font-size:11px;color:var(--text-300);margin-top:-6px;line-height:1.55">
      Dasar depresiasi aset ini. Kosongkan untuk mengikuti kebijakan tipe <b>${f.type}</b> (${pol.months} bulan) yang diatur di Pengaturan Keuangan — begitu kebijakannya berubah, aset ini ikut berubah. Isi hanya bila aset ini memang menyimpang.
      ${depr != null ? h`<span> Dengan ${pakai} bulan, depresiasinya <b>${idr(depr)}/bulan</b> (garis lurus).</span>` : ''}</div>`;
  }
  function formBody() {
    var f = st.form, isApp = f.type === 'Application', isSrv = f.type === 'Server', editing = st.editing;
    var itProfiles = isApp ? [] : itProfilesFor(f.type);
    var prof = null; itProfiles.forEach(function (x) { if (x.id === f.profileId) prof = x; });
    var hs = null; st.hierNodes.forEach(function (n) { if (n.id === f.hier_site) hs = n; });

    var hierBlock;
    if (!f.probe_agent) {
      hierBlock = h`<div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Site mengikuti probe agent (Telegraf) — sekaligus menentukan config agent mana yang di-update, dan cabang Hierarki Lokasi yang bisa dipilih.</div>`;
    } else if (hs) {
      hierBlock = h`<div style="font-size:11px;color:var(--up);margin-top:-8px;line-height:1.5">Hierarki: <b>${hs.name}</b> (dari agent)</div>
        ${field('Hierarki Lokasi', h`<select class="select w-full" data-form="loc_node"><option value=""${!f.loc_node ? h` selected` : ''}>— langsung di ${hs.name} —</option>${LOC.nodesUnderSite(st.hierNodes, hs.id).slice(1).map(function (n) { return h`<option value="${n.name}"${f.loc_node === n.name ? h` selected` : ''}>${'  '.repeat(n.depth - 1)}${n.name} · ${LOC.levelLabel(n.levelCode, 'id')}</option>`; })}</select>`)}`;
    } else {
      hierBlock = h`<div style="font-size:11px;color:var(--warn);margin-top:-8px;line-height:1.5">Agent ini belum terhubung ke site mana pun di Hierarki Lokasi. Tambahkan site-nya di Settings ▸ Hierarki Lokasi.</div>`;
    }

    var deviceBlock = '';
    if (!isApp) {
      deviceBlock = h`
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${field('Vendor *', h`<select class="select w-full" data-form="vendor"><option value="">— Pilih vendor —</option>${VEND.vendorsForType(f.type, f.vendor).map(function (v) { return h`<option value="${v.name}"${f.vendor === v.name ? h` selected` : ''}>${v.name}${v.legacy ? ' (data lama)' : ''}</option>`; })}</select>`)}
          ${field('Model', h`<input class="input" data-form="model" value="${f.model}" placeholder="mis. ASR-1001-X"/>`)}
        </div>
        ${vendorHint(f.type, f.vendor)}
        ${field('Device Profile Type * · ' + f.type, h`<select class="select w-full" data-form="profileId"><option value="">${itProfiles.length ? '— pilih device profile type —' : '— belum ada profil siap pakai untuk ' + f.type + ' —'}</option>${itProfiles.map(function (p) { return h`<option value="${p.id}"${f.profileId === p.id ? h` selected` : ''}>${p.name} · ${p.code}</option>`; })}</select>`)}
        ${prof ? h`<div style="font-size:11px;color:var(--up);margin-top:-8px;line-height:1.5">${prof.channels.length} mapping metric diwarisi dari profil ini.</div>` : h`<div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Hanya profil berstatus Aktif dengan pemetaan lengkap untuk tipe <b>${f.type}</b> yang ditampilkan.</div>`}
        ${field('IP Address *', h`<input class="input" data-form="ip" value="${f.ip}" placeholder="mis. 10.0.0.1"/>`)}`;
    }

    var monitoringBlock;
    if (!isApp) {
      var v3Block = '';
      if (f.snmp_version === 'v3') {
        var authFields = f.snmp_seclevel !== 'noAuthNoPriv'
          ? h`${field('Auth Protocol', h`<select class="select w-full" data-form="snmp_auth_proto">${optList(['SHA', 'SHA-256', 'MD5'], f.snmp_auth_proto)}</select>`)}
             ${field('Auth Password', h`<input class="input" type="password" data-form="snmp_auth_pass" value="${f.snmp_auth_pass}" placeholder="••••••••" autocomplete="new-password"/>`)}` : '';
        var privFields = f.snmp_seclevel === 'authPriv'
          ? h`${field('Privacy Protocol', h`<select class="select w-full" data-form="snmp_priv_proto">${optList(['AES', 'AES-256', 'DES'], f.snmp_priv_proto)}</select>`)}
             ${field('Privacy Password', h`<input class="input" type="password" data-form="snmp_priv_pass" value="${f.snmp_priv_pass}" placeholder="••••••••" autocomplete="new-password"/>`)}` : '';
        v3Block = h`<div style="display:flex;flex-direction:column;gap:14px;padding:12px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
          <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em">Kredensial SNMPv3</div>
          ${field('Username (Security Name)', h`<input class="input" data-form="snmp_user" value="${f.snmp_user}" placeholder="mis. nms-monitor"/>`)}
          ${field('Security Level', h`<select class="select w-full" data-form="snmp_seclevel">${optList(['noAuthNoPriv', 'authNoPriv', 'authPriv'], f.snmp_seclevel)}</select>`)}
          ${authFields}${privFields}</div>`;
      }
      monitoringBlock = h`
        ${field('Metode Monitoring', h`<select class="select w-full" data-form="monitor_agent" disabled style="opacity:.75;cursor:default"><option value="SNMP">SNMP</option></select>`)}
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Untuk saat ini seluruh perangkat dipantau lewat SNMP.</div>
        ${field('Versi SNMP *', h`<select class="select w-full" data-form="snmp_version">${optList(['v2c', 'v3'], f.snmp_version)}</select>`)}
        ${f.snmp_version === 'v2c' ? field('SNMP Community', h`<input class="input" data-form="snmp_community" value="${f.snmp_community}" placeholder="mis. public / jm-ro-2026"/>`) : ''}
        ${v3Block}
        <div style="display:flex;align-items:center;gap:10px;margin-top:2px;flex-wrap:wrap">
          <button type="button" class="btn-sm-outline" data-action="test-snmp" ${st.snmpTest === 'testing' ? 'disabled' : ''}>${App.icon('Wifi', 13)} ${st.snmpTest === 'testing' ? 'Menguji…' : 'Cek Koneksi SNMP'}</button>
          ${st.snmpTest === 'ok' ? h`<span style="font-size:11.5px;color:var(--up)">✓ ${st.snmpTestMsg}</span>` : ''}
          ${st.snmpTest === 'fail' ? h`<span style="font-size:11.5px;color:var(--down)">✕ ${st.snmpTestMsg}</span>` : ''}
          ${st.snmpTest === 'idle' ? h`<span style="font-size:11px;color:var(--text-300)">Uji kredensial sebelum menyimpan (disarankan untuk aset hasil discovery).</span>` : ''}
        </div>`;
    } else {
      monitoringBlock = h`<div style="font-size:11.5px;color:var(--text-300);line-height:1.55;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
        Application tidak dipolling lewat SNMP. Kesehatannya diukur dari endpoint di bawah —<b> HTTP</b> untuk Web, <b>TCP/UDP</b> untuk Database — jadi metodenya mengikuti tipe aplikasi.</div>`;
    }

    var serverBlock = '';
    if (isSrv) {
      serverBlock = h`
        <div class="sect-lbl" style="margin-top:4px">Spesifikasi Server</div>
        ${field('Hostname', h`<input class="input" data-form="hostname" value="${f.hostname}" placeholder="mis. app-db-01"/>`)}
        ${field('Sistem Operasi', h`<input class="input" data-form="os" value="${f.os}" placeholder="mis. Ubuntu 22.04 LTS"/>`)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${field('Tipe Server', h`<select class="select w-full" data-form="srv_role">${optList(SERVER_TYPES, f.srv_role)}</select>`)}
          ${field('Fisik / VM', h`<select class="select w-full" data-form="virt">${optList(['Physical', 'VM', 'Container'], f.virt)}</select>`)}
        </div>`;
    }

    var appBlock = '';
    if (isApp) {
      var web = f.app_subtype === 'Web';
      var eps = f.app_endpoints.map(function (ep, i) {
        var epFields;
        if (web) {
          epFields = h`
            ${field('URL', h`<input class="input" data-ep="${i}:url" value="${ep.url || ''}" placeholder="https://app.internal/health"/>`)}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              ${field('Method', h`<select class="select w-full" data-ep="${i}:method">${optList(['GET', 'HEAD', 'POST'], ep.method || 'GET')}</select>`)}
              ${field('Expected status code', h`<input class="input" type="number" data-ep="${i}:expect_status" value="${ep.expect_status || ''}" placeholder="200"/>`)}
            </div>
            ${field('Response must contain (opsional, disarankan)', h`<input class="input" data-ep="${i}:contains" value="${ep.contains || ''}" placeholder="mis. teks unik pada response sehat"/>`)}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end">
              ${field('Response timeout (detik)', h`<input class="input" type="number" data-ep="${i}:timeout" value="${ep.timeout || ''}" placeholder="5"/>`)}
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);padding:8px 0"><input type="checkbox" data-ep-check="${i}:follow_redirects"${ep.follow_redirects ? h` checked` : ''} role="switch" class="input"/> Follow redirects</label>
            </div>
            ${field('Request headers (opsional)', h`<textarea class="textarea" data-ep="${i}:headers" rows="2" placeholder="Nama-Header: nilai (satu per baris)" style="width:100%;resize:vertical;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:7px 9px;font-size:12px;color:var(--text-100);font-family:var(--font-mono)">${ep.headers || ''}</textarea>`)}
            ${field('Authentication token (opsional)', h`<input class="input" type="password" data-ep="${i}:auth_token" value="${ep.auth_token || ''}" placeholder="ditangani aman" autocomplete="new-password"/>`)}`;
        } else {
          epFields = h`
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              ${field('Protocol', h`<select class="select w-full" data-ep="${i}:protocol">${optList(['TCP', 'UDP'], ep.protocol || 'TCP')}</select>`)}
              ${field('Timeout (detik)', h`<input class="input" type="number" data-ep="${i}:timeout" value="${ep.timeout || ''}" placeholder="3"/>`)}
            </div>
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
              ${field('Host', h`<input class="input" data-ep="${i}:host" value="${ep.host || ''}" placeholder="db.internal"/>`)}
              ${field('Port', h`<input class="input" type="number" data-ep="${i}:port" value="${ep.port || ''}" placeholder="5432"/>`)}
            </div>`;
        }
        return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">Endpoint #${i + 1}</span>
          ${f.app_endpoints.length > 1 ? h`<button type="button" class="btn-sm-ghost" data-action="remove-endpoint" data-idx="${i}" style="font-size:11px;color:var(--down)">${App.icon('Trash2', 12)} Hapus</button>` : ''}</div>
          ${epFields}</div>`;
      });
      var metricsBlock = '';
      if (web) {
        var mCred = '';
        if (f.app_metrics_auth === 'Bearer token') mCred = field('Token', h`<input class="input" type="password" data-form="app_metrics_token" value="${f.app_metrics_token}" placeholder="disimpan terenkripsi" autocomplete="new-password"/>`);
        if (f.app_metrics_auth === 'Basic auth') mCred = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${field('Username', h`<input class="input" data-form="app_metrics_user" value="${f.app_metrics_user}"/>`)}${field('Password', h`<input class="input" type="password" data-form="app_metrics_pass" value="${f.app_metrics_pass}" autocomplete="new-password"/>`)}</div>`;
        metricsBlock = h`
          ${appSecHead('3', 'Metrics (opsional)', 'Membuka kolom Requests/sec & Error Rate')}
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200)"><input type="checkbox" data-form-check="app_metrics_on"${f.app_metrics_on ? h` checked` : ''} role="switch" class="input"/> Aplikasi mengekspos metrics endpoint</label>
          ${f.app_metrics_on ? h`<div style="display:flex;flex-direction:column;gap:10px;padding:12px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
            ${field('Metrics URL', h`<input class="input" data-form="app_metrics_url" value="${f.app_metrics_url}" placeholder="https://app.internal/metrics"/>`)}
            ${field('Metrics authentication', h`<select class="select w-full" data-form="app_metrics_auth">${optList(['None', 'Bearer token', 'Basic auth'], f.app_metrics_auth)}</select>`)}
            ${mCred}
            <button type="button" class="btn-sm-ghost" data-action="toggle-metrics-adv" style="align-self:flex-start;font-size:11.5px;color:var(--cyan)">${f.app_metrics_adv ? '▾' : '▸'} Pengaturan lanjutan</button>
            ${f.app_metrics_adv ? h`${field('Request counter name', h`<input class="input" data-form="app_metrics_counter" value="${f.app_metrics_counter}" placeholder="http_requests_total"/>`)}${field('Status label name', h`<select class="select w-full" data-form="app_metrics_label">${optList(['status', 'code'], f.app_metrics_label)}</select>`)}` : ''}
          </div>` : ''}`;
      }
      appBlock = h`
        ${appSecHead('1', 'Tentang Aplikasi')}
        ${field('Tipe Aplikasi', h`<select class="select w-full" data-form="app_subtype"${editing ? ' disabled' : ''}>${optList(['Web', 'Database'], f.app_subtype)}</select>`)}
        ${field('Server / Host', h`<input class="input" data-form="app_server" value="${f.app_server}" placeholder="mis. SRV-JKT-APP-01"/>`)}
        ${field('Runtime', h`<input class="input" list="app-runtime-suggest" data-form="app_runtime" value="${f.app_runtime}" placeholder="mis. Go, Java, PostgreSQL 16 — tulis 'unknown' bila tak yakin"/>`)}
        <datalist id="app-runtime-suggest">${['Go', 'Java', 'Node.js', 'Python', '.NET', 'PHP', 'PostgreSQL 16', 'MySQL 8', 'Redis 7', 'MongoDB 7', 'unknown'].map(function (o) { return h`<option value="${o}"></option>`; })}</datalist>
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Runtime diketik manual (mis. <span class="mono">unknown</span> bila ragu). Site & Probe diambil dari field Lokasi di atas.</div>
        ${appSecHead('2', 'Cara Menjangkau', f.app_endpoints.length > 1 ? 'Endpoint yang kami cek · ' + f.app_endpoints.length + ' endpoint' : 'Endpoint yang kami cek — bisa lebih dari satu')}
        ${eps}
        <button type="button" class="btn-sm-outline" data-action="add-endpoint" style="align-self:flex-start">${App.icon('Plus', 13)} Tambah endpoint</button>
        ${web ? h`<div style="font-size:11px;color:var(--text-300);line-height:1.5">Tips: pakai URL health-check tanpa login. Isi <b>Response must contain</b> agar cek memastikan aplikasi benar-benar sehat.</div>` : h`<div style="font-size:11px;color:var(--text-300);line-height:1.5">Form ini juga untuk apa pun tanpa antarmuka HTTP — message broker, cache, atau port tambahan milik aplikasi yang sudah didaftarkan.</div>`}
        ${metricsBlock}
        <div style="font-size:11px;color:var(--text-300);line-height:1.5"><b style="color:var(--text-200)">Tidak perlu diisi:</b> ID Aplikasi (dibuat platform) · Status, Latency, Availability, Requests/sec, Error Rate (diukur, bukan diinput) · Container/Docker monitoring (diaktifkan per-server, bukan per-aplikasi).</div>`;
    }

    return h`<div style="display:flex;flex-direction:column;gap:14px">
      ${field('Nama Aset *', h`<input class="input" data-form="name" value="${f.name}" placeholder="mis. Core-Router-JKT-01"/>`)}
      ${editing ? h`<div style="font-size:11px;color:var(--text-300);line-height:1.6;padding:9px 11px;background:var(--bg-overlay);border-radius:var(--radius)">ID aset <span class="mono">${editing.id}</span> tidak berubah. Mengubah IP, probe agent, atau kredensial SNMP berarti aset ini dipolling ulang dengan konfigurasi baru — angka historisnya tetap, tetapi sumbernya berganti.</div>` : ''}
      ${field('Tipe Aset *', h`<select class="select w-full" data-form="type"${editing ? ' disabled' : ''}>${optList(['Router', 'Firewall', 'Switch', 'Server', 'AP', 'Application'], f.type)}</select>`)}
      ${deviceBlock}
      <div class="sect-lbl" style="margin-top:4px">Lokasi</div>
      ${field('Site (dari Probe Agent) *', h`<select class="select w-full" data-form="probe_agent"><option value="">— Pilih site —</option>${st.agents.map(function (g) { return h`<option value="${g.name}"${f.probe_agent === g.name ? h` selected` : ''}>${g.site} - ${g.name}</option>`; })}</select>`)}
      ${hierBlock}
      <div class="sect-lbl" style="margin-top:4px">Monitoring</div>
      ${monitoringBlock}
      ${serverBlock}
      ${appBlock}
      ${field('Lifecycle', h`<select class="select w-full" data-form="lifecycle">${optList(['production', 'staging', 'eol'], f.lifecycle)}</select>`)}
      <div class="sect-lbl" style="margin-top:4px">Pembelian & Garansi</div>
      ${field('Serial Number', h`<input class="input" data-form="serial_number" value="${f.serial_number}" placeholder="mis. SN-CIS-204000-A"/>`)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${field('Tanggal Beli', h`<input class="input" type="date" data-form="purchase_date" value="${f.purchase_date}"/>`)}
        ${field('Harga Beli (Rp)', h`<input class="input" type="number" data-form="purchase_price_idr" value="${f.purchase_price_idr}" placeholder="mis. 18000000"/>`)}
      </div>
      ${field('Masa Manfaat (bulan)', h`<input class="input" type="number" min="1" data-form="useful_life_months" value="${f.useful_life_months}" placeholder="kosong = ikut kebijakan ${f.type} (${FIN.assetLifePolicy(st.finSettings, f.type).months} bulan)"/>`)}
      <div id="rg-life-note">${lifeNote(f)}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${field('Garansi Mulai', h`<input class="input" type="date" data-form="warranty_start" value="${f.warranty_start}"/>`)}
        ${field('Garansi s/d', h`<input class="input" type="date" data-form="warranty_end" value="${f.warranty_end}" min="${f.warranty_start || ''}"/>`)}
      </div>
      ${st.err ? h`<div style="font-size:12px;color:var(--down)">${st.err}</div>` : ''}
      <div style="display:flex;gap:10px;margin-top:6px">
        <button type="button" class="btn-primary" data-action="save-asset" ${st.busy ? 'disabled' : ''}>${editing ? App.icon('Check', 14) : App.icon('Plus', 14)} ${st.busy ? 'Menyimpan…' : (editing ? 'Simpan Perubahan' : 'Simpan Aset')}</button>
        <button type="button" class="btn-ghost" data-action="close-form" ${st.busy ? 'disabled' : ''}>Batal</button>
      </div></div>`;
  }
  function formDrawer() {
    if (!st.showForm) return '';
    var editing = st.editing;
    return h`<div class="so-back" data-action="close-form"></div>
    <div class="slide-over" role="dialog" aria-modal="true" aria-label="${editing ? 'Edit Aset' : 'Tambah Aset'}" tabindex="-1">
      <div class="so-hdr"><div>
        <h2 class="so-title">${editing ? 'Edit Aset' : 'Tambah Aset'}</h2>
        <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${editing ? h`<span>Mengubah <span class="mono">${editing.id}</span> · ID dan Tipe tidak dapat diubah</span>` : 'Daftarkan aset baru ke CMDB'}</div>
      </div><button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="close-form">${App.icon('X', 15)}</button></div>
      <div class="so-body">${formBody()}</div></div>`;
  }

  // ---------- detail drawer ----------
  function appEndpointCard(ep, i, total, web) {
    var db = ep.kind === 'db' || !web;
    var timeout = ep.timeout ? ep.timeout + ' detik' : '—';
    var heads = db ? [] : headerNames(ep.headers);
    var sehat;
    if (db) sehat = h`<span>port ${ep.port || '—'} menerima koneksi ${ep.protocol || 'TCP'}${ep.timeout ? ' dalam ' + ep.timeout + ' detik' : ''}</span>`;
    else sehat = h`<span>status ${ep.expect_status || '—'}${ep.contains ? h`<span> dan response memuat <span class="mono">${ep.contains}</span></span>` : ''}${ep.timeout ? ' dalam ' + ep.timeout + ' detik' : ''}</span>`;
    var inner;
    if (db) {
      inner = h`${infoRow('Host : Port', (ep.host || '—') + ':' + (ep.port || '—'), true)}${infoRow('Protokol', ep.protocol || 'TCP')}${infoRow('Timeout', timeout)}`;
    } else {
      inner = h`${infoRow('URL', ep.url || '—', true)}${infoRow('Method', ep.method || 'GET', true)}${infoRow('Status diharapkan', ep.expect_status || '—', true)}${infoRow('Timeout', timeout)}${infoRow('Follow redirects', ep.follow_redirects ? 'Ya' : 'Tidak')}${infoRow('Response harus memuat', ep.contains ? h`<span class="mono">${ep.contains}</span>` : '— tidak diperiksa')}${infoRow('Request headers', heads.length ? h`<span class="mono" style="font-size:11px">${heads.join(', ')}</span>` : '— tidak ada')}${infoRow('Authentication token', ep.auth_token ? 'Ada — nilai disembunyikan' : '— tidak dipakai')}`;
    }
    return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:2px 10px 6px;margin:8px 0">
      <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;padding:8px 0 2px">Endpoint ${total > 1 ? '#' + (i + 1) + ' ' : ''}· ${db ? (ep.protocol || 'TCP') : (ep.method || 'GET')}</div>
      ${inner}${infoRow('Sehat bila', sehat)}</div>`;
  }
  function complianceBody() {
    var soon = 0;
    st.docs.forEach(function (d) { var x = DOCS.daysToExpiry(d.expiry); if (x != null && x <= 30) soon++; });
    function expiryBadge(iso) {
      var d = DOCS.daysToExpiry(iso);
      if (d == null) return h`<span class="badge">tanpa kedaluwarsa</span>`;
      if (d < 0) return h`<span class="badge badge-critical">Kedaluwarsa ${Math.abs(d)}h</span>`;
      if (d <= 30) return h`<span class="badge badge-warn">${d === 0 ? 'Hari ini' : d + ' hari lagi'}</span>`;
      return h`<span class="badge badge-up">Valid</span>`;
    }
    var list;
    if (!st.docs.length) {
      list = h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic;padding:8px 0">Belum ada dokumen. Unggah STNK/KIR/garansi/sertifikat/kalibrasi/sanitasi di sini.</div>`;
    } else {
      list = h`<div style="display:flex;flex-direction:column;gap:8px">${st.docs.map(function (d) {
        return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
          <span style="color:var(--cyan);flex-shrink:0;display:inline-flex">${App.icon('FileText', 16)}</span>
          <div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:2px"><span style="font-size:12px;font-weight:600;color:var(--text-100)">${d.type}</span>${expiryBadge(d.expiry)}</div>
          <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.name}${d.expiry ? ' · exp ' + d.expiry : ''} · diunggah ${d.uploaded}</div></div>
          <button type="button" class="btn-sm-ghost" aria-label="Hapus ${d.type}" data-action="doc-remove" data-id="${d.id}" title="Hapus dokumen" style="flex-shrink:0;color:var(--down)">${App.icon('Trash2', 13)}</button></div>`;
      })}</div>`;
    }
    return h`<div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><span class="sect-lbl">Dokumen Compliance (${st.docs.length})</span>${soon > 0 ? h`<span class="badge badge-warn">${soon} perlu perhatian</span>` : ''}</div>
      <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
        <select class="select" aria-label="Jenis dokumen" data-doc="type" style="flex:1 1 120px">${optList(DOCS.DOC_TYPES['asset'] || ['Lainnya'], st.docType)}</select>
        <input class="input" aria-label="Tanggal kedaluwarsa" type="date" data-doc="expiry" value="${st.docExpiry}" style="flex:1 1 130px" title="Kedaluwarsa (opsional)"/>
        <input type="file" data-file="doc" style="display:none"/>
        <button type="button" class="btn-sm-outline" data-action="doc-pick" style="display:flex;align-items:center;gap:5px;white-space:nowrap">${App.icon('Upload', 12)} Unggah File</button>
      </div>
      ${list}</div>`;
  }
  function detailBody() {
    var d = st.detail, tab = st.detailTab;
    if (tab === 'Overview') {
      var monBlock;
      if (d.type === 'Application') {
        var web = isWebApp(d), eps = d.app_endpoints || [], mtr = d.app_metrics;
        monBlock = h`${infoRow('Metode', web ? 'HTTP check' : 'Cek port TCP / UDP')}
          ${eps.length === 0 ? infoRow('Endpoint', '— belum ada endpoint yang dicek') : eps.map(function (ep, i) { return appEndpointCard(ep, i, eps.length, web); })}
          ${web ? h`${infoRow('Metrics (RPS / Error Rate)', mtr && mtr.on ? 'Aktif' : 'n/a — tidak dikonfigurasi')}${mtr && mtr.on ? h`${infoRow('Metrics URL', mtr.url || '—', true)}${infoRow('Metrics auth', metricsAuthLabel(mtr))}${infoRow('Counter / label', (mtr.counter || 'http_requests_total') + ' · ' + (mtr.label || 'status'), true)}` : ''}` : ''}`;
      } else {
        monBlock = h`${infoRow('Template', d.monitor_template || MT.templateForType(d.type) || '—')}${infoRow('Metode', d.monitor_agent || 'SNMP')}${infoRow('Protokol', h`<span class="tag">${assetProtocol(d)}</span>`)}${infoRow('Versi SNMP', d.snmp_version || '—', true)}${(d.snmp_version || 'v2c') === 'v3' ? h`${infoRow('Username', d.snmp_user || '—', true)}${infoRow('Security Level', d.snmp_seclevel || '—', true)}${infoRow('Auth / Priv', (d.snmp_auth_proto || '—') + ' / ' + (d.snmp_priv_proto || '—'), true)}` : infoRow('SNMP Community', d.snmp_community || '—', true)}`;
      }
      var agentDefault = ''; st.agents.forEach(function (g) { if (!agentDefault && g.site === d.site) agentDefault = g.name; });
      var probeVal = d.id in st.probeMap ? st.probeMap[d.id] : (d.probe_agent != null ? d.probe_agent : '');
      return h`<div style="display:flex;flex-direction:column;gap:0">
        ${infoRow('ID Aset', d.id, true)}${infoRow('Nama', d.name)}${infoRow('Tipe', d.type)}
        ${d.type === 'Application' ? h`${infoRow('Tipe Aplikasi', d.app_subtype || d.app_category || '—')}${infoRow('Server / Host', d.app_server || '—', true)}${infoRow('Runtime', d.app_runtime || '—')}${infoRow('Endpoint', (d.app_endpoints && d.app_endpoints.length) ? d.app_endpoints.length + ' endpoint — rincian di Monitoring' : '— belum ada endpoint')}`
          : h`${infoRow('Vendor', d.vendor)}${infoRow('Model', d.model)}${infoRow('Serial Number', d.serial_number || '—', true)}${infoRow('IP Address', d.ip, true)}${infoRow('Hostname', d.hostname ? h`<span class="mono">${d.hostname}</span>` : h`<span style="color:var(--text-300)">— belum diisi</span>`)}${d.type === 'Server' ? h`${infoRow('Peran Server', d.srv_role || '—')}${infoRow('Fisik / VM', d.virt || '—')}${infoRow('Sistem Operasi', d.os || '—')}` : ''}`}
        ${infoRow('Lokasi', d.site)}
        <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border-dim);gap:12px">
          <span style="font-size:12px;color:var(--text-300);flex-shrink:0">Probe Agent</span>
          <select class="select w-full" data-detail-probe${st.busy ? ' disabled' : ''} style="max-width:190px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:5px 8px;font-size:12px;color:var(--text-100);cursor:pointer">
            <option value=""${!probeVal ? h` selected` : ''}>Otomatis by site (${agentDefault || '—'})</option>
            ${st.agents.map(function (g) { return h`<option value="${g.name}"${probeVal === g.name ? h` selected` : ''}>${g.name} · ${g.site}</option>`; })}
          </select></div>
        ${infoRow('Status', statusBadge(d.status))}${infoRow('Lifecycle', d.lifecycle)}
        <div style="margin-top:6px;margin-bottom:2px"><span class="sect-lbl">Monitoring</span></div>
        ${monBlock}
        ${infoRow('Tanggal Beli', d.purchase_date || '—')}
        ${infoRow('Garansi', d.warranty_end ? (d.warranty_start ? d.warranty_start + ' ' : '') + 's/d ' + d.warranty_end : '—')}
        ${infoRow('Tags', (d.tags && d.tags.length) ? h`<span style="display:flex;gap:4px;flex-wrap:wrap">${d.tags.map(function (t) { return h`<span class="tag">${t}</span>`; })}</span>` : '—')}
      </div>`;
    }
    if (tab === 'Telemetri') {
      if (d.util === null || d.util === undefined) {
        return h`<div style="color:var(--text-300);text-align:center;padding:40px 0px;font-size:13px">Belum ada data telemetri untuk aset ini</div>`;
      }
      var u = UTIL.utilizationOf(d);
      return h`<div>
        ${u ? h`${metricBarDetail('Utilisasi (live) · ' + u.label, u.pct, '%')}
          <div style="font-size:10.5px;color:var(--text-300);line-height:1.6;margin:-4px 0px 10px">Beban tertinggi di antara sumber daya aset ini:${u.candidates.map(function (c) { return h`<span style="margin-left:6px;${c.kind === u.kind ? 'color:var(--text-100)' : ''}">${c.label} ${c.pct}%${c.kind === u.kind ? ' ←' : ''}</span>`; })}
          <div style="margin-top:3px">Sumber: <span class="mono">${UTIL.SOURCE_METRIC[u.kind]}</span></div></div>` : ''}
        ${infoRow('Lokasi', d.site)}${infoRow('IP Address', d.ip, true)}${infoRow('Status', statusBadge(d.status))}${infoRow('Terakhir terlihat', d.seen || '—', true)}
        <div class="divider"></div>
        <div style="font-size:11.5px;color:var(--text-300);padding:6px 0px;line-height:1.6">Grafik riwayat CPU, memori, latensi, dan packet loss ada di tab <b>Monitoring</b>; trafik per port ada di tab <b>Interface</b>.</div></div>`;
    }
    if (tab === 'Syslog') {
      var seed = 7; var idStr = String(d.id || 'x');
      for (var i = 0; i < idStr.length; i++) seed = ((seed * 31 + idStr.charCodeAt(i)) >>> 0);
      var SEV = [['INFO', 'var(--text-300)'], ['WARN', 'var(--warn)'], ['ERROR', 'var(--down)'], ['NOTICE', 'var(--cyan)']];
      var MSGS = ['sshd: Accepted publickey for admin', 'kernel: CPU throttling detected', 'systemd: service restarted', 'nginx: upstream timed out', 'cron: job completed', 'auth: failed login attempt'];
      var logs = [];
      for (var j = 0; j < 6; j++) {
        var hh = (seed >> j) & 0x7fffffff; var sev = SEV[hh % SEV.length];
        logs.push({ time: (8 + hh % 12) + ':' + String(hh % 60).padStart(2, '0'), sev: sev[0], col: sev[1], msg: MSGS[hh % MSGS.length], fac: ['auth', 'kern', 'daemon', 'cron'][hh % 4] });
      }
      return h`<div>
        <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">${SEV.map(function (s) { return h`<span class="tag" style="font-size:9.5px;color:${s[1]}">${s[0]}</span>`; })}<span style="margin-left:auto;font-size:10.5px;color:var(--text-300)">via Syslog collector</span></div>
        ${logs.map(function (l) { return h`<div style="display:flex;align-items:baseline;gap:10px;padding:7px 0px;border-bottom:1px solid var(--border-dim)"><span class="mono" style="font-size:11px;color:var(--text-300);width:44px">${l.time}</span><span class="mono" style="font-size:10px;color:${l.col};font-weight:700;width:52px">${l.sev}</span><span class="mono" style="font-size:10px;color:var(--text-300);width:56px">${l.fac}</span><span style="flex:1;font-size:11.5px;color:var(--text-200)">${l.msg}</span></div>`; })}
        <div style="font-size:10.5px;color:var(--text-300);font-style:italic;padding-top:8px">Syslog = kanal event/log (beda dari metrik Telegraf). Timeout & retensi diatur di collector.</div></div>`;
    }
    if (tab === 'Finansial') {
      var fin = st.finByCode[d.id];
      var price = d.purchase_price_idr;
      var life = FIN.usefulLifeMonths(d, st.finSettings);
      var asOf = PER.asOfPeriod(PER.getPeriode());
      var ageM = monthsBetween(d.purchase_date, asOf);
      var deprMonth = (price && life.months) ? Math.round(price / life.months) : null;
      var bv = FIN.assetBookValue(d, st.finSettings, asOf);
      var bookValue = bv ? bv.book : (fin && fin.book_value != null ? Number(fin.book_value) : null);
      var under = d.status === 'underutil';
      return h`<div>
        ${infoRow('Harga Beli', idr(price), true)}${infoRow('Tanggal Beli', d.purchase_date || '—')}${infoRow('Usia (bulan)', ageM != null ? ageM : '—')}
        ${infoRow('Masa Manfaat', life.months + ' bulan' + (life.standard ? (life.configured ? ' · kebijakan ' + d.type : ' · bawaan produk (' + d.type + ')') : ' · khusus aset ini'))}
        ${infoRow('Nilai Buku (per ' + PER.asOfLabel(PER.getPeriode()) + ')', idr(bookValue), true)}
        ${infoRow('Depresiasi/Bulan', idr(deprMonth), true)}
        ${infoRow('Kontrak Pemeliharaan', d.maintenance_contract_idr != null ? idr(d.maintenance_contract_idr) + '/thn' : '—', true)}
        ${price == null ? h`<div style="font-size:11.5px;color:var(--text-300);padding:8px 0px">Data finansial aset ini belum diisi.</div>` : ''}
        <div class="divider"></div>
        <div style="background:${under ? 'var(--warn-dim)' : 'var(--bg-overlay)'};border:1px solid ${under ? 'rgba(255,184,0,.2)' : 'var(--border-dim)'};border-radius:var(--radius);padding:14px;margin-top:8px">
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.08em">${under ? '⚠ Rekomendasi' : 'Status Finansial'}</div>
          <div style="font-size:13px;color:${under ? 'var(--warn)' : 'var(--text-100)'}">${under ? 'Aset ini menghasilkan beban' + (deprMonth != null ? ' ' + idr(deprMonth) + '/bulan' : '') + ' tanpa nilai bisnis yang terukur. Pertimbangkan dekomisi atau realokasi.' : 'Aset beroperasi dalam parameter normal. Tidak ada tindakan finansial yang diperlukan.'}</div>
        </div></div>`;
    }
    if (tab === 'Compliance') return complianceBody();
    if (tab === 'Riwayat') {
      var jobs = st.backupJobs.filter(function (j) { return j.asset === d.id; });
      var versions = BH.versionsOfAsset(tenantId, d.id, jobs.map(function (j) { return { id: j.code, asset: j.asset }; }));
      st._lastVersions = versions;
      var history = st.auditRows.filter(function (r) { return r.object_id === d.id; }).slice().sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
      var verBlock;
      if (jobs.length === 0) {
        verBlock = h`<div style="font-size:12px;color:var(--text-300);line-height:1.7;padding:4px 0px">Aset ini belum punya backup job.${ctx.navigate ? h`<button type="button" class="btn-sm-outline" style="margin-left:10px" data-action="goto-backup">Buat di Backup & DR ${App.icon('ExternalLink', 11)}</button>` : ''}</div>`;
      } else if (versions.length === 0) {
        verBlock = h`<div style="font-size:12px;color:var(--text-300);padding:4px 0px">Job <span class="mono">${jobs.map(function (j) { return j.code; }).join(', ')}</span> belum punya versi tersimpan.</div>`;
      } else {
        verBlock = h`<div style="display:flex;flex-direction:column;gap:7px">${versions.map(function (v) {
          var vst = BH.VERSION_STATUS[v.status] || BH.VERSION_STATUS.success;
          var job = null; jobs.forEach(function (j) { if (j.code === v.jobId) job = j; });
          return h`<div style="display:flex;align-items:center;gap:9px;padding:8px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
            <span class="badge ${vst.badge}" style="font-size:9.5px;flex-shrink:0">${vst.label}</span>
            <div style="flex:1;min-width:0"><div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${v.ts}</div>
            ${v.note ? h`<div style="font-size:10.5px;line-height:1.5;margin-top:2px;color:${v.status === 'failed' ? 'var(--down)' : 'var(--text-300)'}">${v.note}</div>` : ''}</div>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);flex-shrink:0">${v.size}</span>
            ${(v.content && job) ? h`<button type="button" class="btn-sm-ghost" title="Unduh hasil backup ini (.cfg)" data-action="download-config" data-job="${job.code}" data-vid="${v.id}" style="padding:2px 6px;flex-shrink:0">${App.icon('Download', 12)}</button>` : h`<span style="width:24px;flex-shrink:0"></span>`}
          </div>`;
        })}</div>`;
      }
      return h`<div style="display:flex;flex-direction:column;gap:20px">
        <div>
          <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px">
            <span style="color:var(--cyan);display:inline-flex">${App.icon('HardDrive', 13)}</span>
            <span style="font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Riwayat Backup Config</span>
            <span style="flex:1;height:1px;background:var(--border-dim)"></span>
            ${jobs.length > 0 && ctx.navigate ? h`<button type="button" class="btn-sm-ghost" style="padding:2px 7px;flex-shrink:0" data-action="manage-job" data-job="${jobs[0].code}">Kelola Job ${App.icon('ExternalLink', 11)}</button>` : ''}
          </div>
          ${verBlock}
        </div>
        <div>
          <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px">
            <span style="color:var(--text-300);display:inline-flex">${App.icon('RotateCcw', 13)}</span>
            <span style="font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Riwayat Perubahan Aset</span>
            <span style="flex:1;height:1px;background:var(--border-dim)"></span>
          </div>
          ${history.length === 0 ? h`<div style="font-size:12px;color:var(--text-300);padding:4px 0px">Belum ada perubahan tercatat untuk aset ini.</div>`
            : h`<div style="display:flex;flex-direction:column;gap:10px">${history.map(function (hh) {
              return h`<div style="display:flex;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--border-dim)">
                <div style="width:4px;background:var(--cyan-dim);border-radius:2px;flex-shrink:0"></div>
                <div style="flex:1"><div style="font-size:12.5px;color:var(--text-100);margin-bottom:3px">${hh.detail || hh.action}</div>
                <div style="display:flex;gap:12px;font-size:11px;color:var(--text-300)"><span class="mono">${String(hh.ts).slice(0, 16).replace('T', ' ')}</span><span>oleh ${hh.actor_user || 'system'}</span></div></div></div>`;
            })}</div>`}
        </div></div>`;
    }
    return '';
  }
  function detailDrawer() {
    if (!st.detail) return '';
    var d = st.detail;
    return h`<div class="so-back" data-action="close-detail"></div>
    <div class="slide-over" role="dialog" aria-modal="true" aria-label="Detail aset" tabindex="-1">
      <div class="so-hdr"><div>
        <h2 class="so-title">${d.name}</h2>
        <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${d.id} · ${d.vendor} ${d.model}</div>
      </div>
      <div style="display:flex;gap:6px;align-items:center">
        ${DT.isMonitored(d) && ctx.navigate ? h`<button type="button" class="btn-sm-outline" data-action="goto-nms" style="display:flex;align-items:center;gap:5px">${App.icon('Activity', 13)} Monitoring</button>` : ''}
        <button type="button" class="btn-sm-outline" data-action="edit-detail" style="display:flex;align-items:center;gap:5px">${App.icon('Pencil', 13)} Edit</button>
        <button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="close-detail">${App.icon('X', 15)}</button>
      </div></div>
      <div class="so-tabs">${DETAIL_TABS.map(function (t) { return h`<button type="button" class="so-tab${st.detailTab === t ? ' active' : ''}" data-action="detail-tab" data-tab="${t}">${t}</button>`; })}</div>
      <div class="so-body">${detailBody()}</div></div>`;
  }

  // ---------- discovery modal ----------
  function regMissing(r) {
    var m = [];
    if (!r.name.trim()) m.push('nama');
    if (!r.vendor) m.push('vendor');
    if (!r.profileId) m.push('profil');
    if (!r.probe_agent) m.push('agent');
    else if (!hierSiteOfAgent(r.probe_agent)) m.push('hierarki');
    return m;
  }
  function discoveryModal() {
    if (!st.showDiscover) return '';
    var phase = st.discPhase;
    return h`<div style="position:fixed;inset:0px;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px" data-action="disc-backdrop">
      <div role="dialog" aria-modal="true" aria-label="Device Discovery" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:${phase === 'register' ? 1120 : 640}px;max-width:96vw;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)">
        <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
          <div><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">Device Discovery</h2><div style="font-size:11px;color:var(--text-300);margin-top:2px">${phase === 'register' ? 'Langkah 3 dari 3 · Lengkapi ' + st.regRows.length + ' aset lalu simpan' : phase === 'done' ? 'Langkah 2 dari 3 · Pilih IP yang akan didaftarkan' : 'Langkah 1 dari 3 · Masukkan IP range dan kredensial SNMP'}</div></div>
          <button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="close-discover">${App.icon('X', 14)}</button>
        </div>
        <div style="padding:18px 20px;overflow-y:auto">
          ${phase !== 'register' ? h`<div>
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
              <label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">IP Range *</span><input class="input" data-disc="target" value="${st.discTarget}" placeholder="10.7.0.0/24 atau 10.7.0.1-10.7.0.254" style="${INP_D}"${phase === 'scanning' ? ' disabled' : ''}/></label>
              <label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Versi SNMP *</span><select class="select w-full" data-disc="version" style="${INP_D}"${phase === 'scanning' ? ' disabled' : ''}>${optList(['v2c', 'v3'], st.discSnmp.version)}</select></label>
            </div>
            ${st.discSnmp.version === 'v2c' ? h`<label style="display:flex;flex-direction:column;gap:6px;margin-top:10px"><span style="font-size:12px;color:var(--text-300)">SNMP Community *</span><input class="input" data-disc="community" value="${st.discSnmp.community}" placeholder="mis. jm-ro-2026" style="${INP_D}"${phase === 'scanning' ? ' disabled' : ''}/></label>`
              : h`<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px"><label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Username *</span><input class="input" data-disc="user" value="${st.discSnmp.user}" placeholder="nms-monitor" style="${INP_D}"/></label><label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Security Level</span><select class="select w-full" data-disc="seclevel" style="${INP_D}">${optList(['noAuthNoPriv', 'authNoPriv', 'authPriv'], st.discSnmp.seclevel)}</select></label><label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Auth / Privacy</span><input class="input" value="${st.discSnmp.auth_proto} / ${st.discSnmp.priv_proto}" readonly style="${INP_D};opacity:.7"/></label></div>`}
            <div style="display:flex;justify-content:flex-end;margin-top:12px"><button type="button" class="btn-sm-primary" data-action="start-discover"${phase === 'scanning' ? ' disabled' : ''}>${App.icon('Radar', 13)} ${phase === 'scanning' ? 'Memindai…' : phase === 'done' ? 'Scan ulang' : 'Scan'}</button></div></div>` : ''}
          ${phase === 'scanning' ? h`<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-200);margin-bottom:5px"><span>Ping sweep + SNMP get ${st.discTarget}…</span><span class="mono">${st.discProgress}%</span></div><div style="height:7px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${st.discProgress}%;height:100%;background:var(--cyan);border-radius:4px;transition:width .2s"></div></div></div>` : ''}
          ${phase === 'done' ? h`<div><div style="margin:16px 0px 8px;font-size:11.5px;color:var(--text-300)"><b style="color:var(--up)">${st.discRows.length}</b> perangkat siap didaftarkan</div>
            <div style="border:1px solid var(--border-dim);border-radius:8px;overflow:hidden"><div class="table-container"><table class="table dtable"><thead><tr><th style="width:30px"><input class="input" type="checkbox" aria-label="Pilih semua kandidat" data-action="disc-toggle-all"${(st.discRows.length && st.discRows.every(function (r) { return st.discPick.indexOf(r.ip) >= 0; })) ? h` checked` : ''}${st.discRows.length ? '' : ' disabled'} style="width:auto"/></th><th>IP</th><th>Ping</th><th>sysName</th></tr></thead>
            <tbody>${st.discRows.map(function (r) { return h`<tr><td><input class="input" type="checkbox" aria-label="Pilih ${r.ip}" data-action="disc-toggle" data-ip="${r.ip}"${st.discPick.indexOf(r.ip) >= 0 ? h` checked` : ''} style="width:auto"/></td><td class="mono" style="font-size:12px;color:var(--cyan)">${r.ip}</td><td class="mono" style="font-size:11px;color:var(--up)">● ${r.latency} ms</td><td class="mono" style="font-size:11px">${r.sysName || '—'}</td></tr>`; })}</tbody></table></div></div>
            <div style="margin-top:8px;font-size:11px;color:var(--text-300);line-height:1.5">Yang ditampilkan hanya IP yang menjawab SNMP dan belum terdaftar sebagai aset. Host yang membalas ping tetapi tidak menjawab SNMP tidak ditampilkan, karena tanpa jawaban SNMP tidak ada metric yang bisa dipolling. Bila perangkat yang dicari tidak muncul, periksa kredensial, apakah SNMP sudah aktif, dan ACL perangkat.</div></div>` : ''}
          ${phase === 'register' ? discoveryRegisterBlock() : ''}
          ${st.regErr ? h`<div style="margin-top:10px;font-size:12px;color:var(--down)">${st.regErr}</div>` : ''}
        </div>
        <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;gap:8px">
          ${phase === 'register' ? h`<button type="button" class="btn-sm-ghost" data-action="disc-back"${st.busy ? ' disabled' : ''}>← Kembali ke hasil scan</button>` : h`<span style="font-size:11px;color:var(--text-300)">${st.discPick.length ? st.discPick.length + ' IP dipilih' : ''}</span>`}
          <div style="display:flex;gap:8px">
            <button type="button" class="btn-sm-outline" data-action="close-discover"${st.busy ? ' disabled' : ''}>Tutup</button>
            ${phase === 'done' ? h`<button type="button" class="btn-sm-primary" data-action="disc-to-register"${st.discPick.length ? '' : ' disabled'}>${App.icon('Plus', 13)} Daftarkan${st.discPick.length ? ' (' + st.discPick.length + ')' : ''}</button>` : ''}
            ${phase === 'register' ? h`<button type="button" class="btn-sm-primary" data-action="disc-save"${(st.busy || !st.regRows.length) ? ' disabled' : ''}>${App.icon('Check', 13)} ${st.busy ? 'Menyimpan…' : 'Simpan ' + st.regRows.length + ' aset'}</button>` : ''}
          </div></div>
      </div></div>`;
  }
  function discoveryRegisterBlock() {
    var rows = st.regRows.map(function (r, i) {
      var miss = regMissing(r);
      function bs(k) { return miss.indexOf(k) >= 0 ? 'border:1px solid var(--down);' : ''; }
      var profs = PROFILES.usableProfilesForType(tenantId, 'it', r.type);
      var hs = hierSiteOfAgent(r.probe_agent);
      var hierCell;
      if (!r.probe_agent) hierCell = h`<span style="font-size:11px;color:var(--text-300)">pilih agent dulu</span>`;
      else if (!hs) hierCell = h`<span style="font-size:11px;color:var(--down)">agent belum terhubung ke hierarki</span>`;
      else hierCell = h`<select class="select w-full" data-reg="${i}:loc_node" style="${INP_D};padding:5px 7px;font-size:11.5px;min-width:160px"><option value=""${!r.loc_node ? h` selected` : ''}>${hs.name}</option>${LOC.nodesUnderSite(st.hierNodes, hs.id).slice(1).map(function (n) { return h`<option value="${n.name}"${r.loc_node === n.name ? h` selected` : ''}>${'  '.repeat(n.depth - 1)}${n.name}</option>`; })}</select>`;
      return h`<tr>
        <td class="mono" style="font-size:11.5px;color:var(--cyan);white-space:nowrap">${r.ip}</td>
        <td><input class="input" data-reg="${i}:name" value="${r.name}" style="${INP_D};padding:5px 7px;font-size:11.5px;${bs('nama')}min-width:140px"/></td>
        <td><select class="select w-full" data-reg="${i}:type" style="${INP_D};padding:5px 7px;font-size:11.5px;min-width:100px">${optList(['Router', 'Firewall', 'Switch', 'Server', 'AP'], r.type)}</select></td>
        <td><select class="select w-full" data-reg="${i}:vendor" style="${INP_D};padding:5px 7px;font-size:11.5px;${bs('vendor')}min-width:110px"><option value="">— vendor —</option>${VEND.vendorsForType(r.type, r.vendor).map(function (v) { return h`<option value="${v.name}"${r.vendor === v.name ? h` selected` : ''}>${v.name}</option>`; })}</select></td>
        <td><select class="select w-full" data-reg="${i}:profileId" style="${INP_D};padding:5px 7px;font-size:11.5px;${bs('profil')}min-width:150px"><option value="">${profs.length ? '— profil —' : '— tidak ada profil —'}</option>${profs.map(function (p) { return h`<option value="${p.id}"${r.profileId === p.id ? h` selected` : ''}>${p.name}</option>`; })}</select></td>
        <td><select class="select w-full" data-reg="${i}:probe_agent" style="${INP_D};padding:5px 7px;font-size:11.5px;${bs('agent')}min-width:150px"><option value="">— site —</option>${st.agents.map(function (g) { return h`<option value="${g.name}"${r.probe_agent === g.name ? h` selected` : ''}>${g.site} - ${g.name}</option>`; })}</select></td>
        <td>${hierCell}</td>
        <td><button type="button" class="btn-sm-ghost" aria-label="Keluarkan ${r.ip}" title="Keluarkan dari daftar" data-action="reg-remove" data-idx="${i}" style="color:var(--down);padding:3px 7px">${App.icon('Trash2', 12)}</button></td></tr>`;
    });
    return h`<div><div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:8px"><div class="table-container"><table class="table dtable" style="min-width:1060px">
      <thead><tr><th>IP</th><th>Nama *</th><th>Tipe Aset *</th><th>Vendor *</th><th>Device Profile *</th><th>Site (Agent) *</th><th>Hierarki Lokasi</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div></div>
      <div style="margin-top:10px;font-size:11px;color:var(--text-300);line-height:1.55">Kredensial SNMP (${st.discSnmp.version}) dari langkah 1 dipakai untuk semua aset ini. Hanya nama yang terisi dari sysName; tipe, vendor, dan profil dipilih di sini karena scan tidak bisa mengetahuinya.</div></div>`;
  }

  // ---------- import modal ----------
  function importModal() {
    if (!st.showImport) return '';
    var good = 0, bad = 0;
    st.importRows.forEach(function (r) { if (r._errs.length) bad++; else good++; });
    return h`<div style="position:fixed;inset:0px;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px" data-action="import-backdrop">
      <div role="dialog" aria-modal="true" aria-label="Import Aset" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:560px;max-width:94vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)">
        <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
          <div><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">Import Aset (CSV / Excel)</h2><div style="font-size:11px;color:var(--text-300);margin-top:2px">Daftar banyak aset sekaligus dari file — tiap baris bisa beda konfigurasi.</div></div>
          <button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="close-import">${App.icon('X', 14)}</button>
        </div>
        <div style="padding:18px 20px;overflow-y:auto">
          <ol style="margin:0px 0px 14px;padding-left:20px;font-size:12px;color:var(--text-200);line-height:1.9">
            <li><button type="button" class="btn-sm-outline" data-action="dl-template" style="font-size:11px">${App.icon('Download', 12)} Unduh template (.csv)</button> <button type="button" class="btn-sm-ghost" data-action="dl-example" style="font-size:11px">${App.icon('Download', 12)} Unduh contoh terisi (.xls)</button></li>
            <li>Isi tiap baris di Excel → <b>Save As CSV</b>. Contoh memuat keterangan tiap kolom dan satu baris untuk setiap tipe aset.</li>
            <li>Unggah file di bawah lalu klik <b>Import</b>.</li>
          </ol>
          <label style="display:block;border:1.5px dashed var(--border-base);border-radius:8px;padding:18px;text-align:center;cursor:pointer;font-size:12px;color:var(--text-300)">
            <input class="input" type="file" accept=".csv,text/csv" data-file="import" style="display:none"/>
            <span style="display:inline-flex;color:var(--text-300);margin-bottom:5px">${App.icon('Upload', 18)}</span><br/>Klik untuk pilih file CSV
          </label>
          ${st.importErr ? h`<div style="margin-top:10px;font-size:12px;color:var(--down)">${st.importErr}</div>` : ''}
          ${st.importDone ? h`<div style="margin-top:10px;font-size:12px;color:var(--up)">✓ ${st.importDone}</div>` : ''}
          ${st.importRows.length ? h`<div style="margin-top:12px">
            <div style="font-size:11.5px;color:var(--text-300);margin-bottom:6px"><b style="color:var(--up)">${good}</b> baris siap ·<b style="color:${bad ? 'var(--down)' : 'var(--text-300)'}"> ${bad}</b> perlu diperbaiki</div>
            <div style="border:1px solid var(--border-dim);border-radius:8px;overflow:auto;max-height:240px"><div class="table-container"><table class="table dtable">
              <thead><tr><th>Nama</th><th>Tipe</th><th>IP</th><th>Agent</th><th>Hasil cek</th></tr></thead>
              <tbody>${st.importRows.map(function (r) { return h`<tr><td>${r.nama || '—'}</td><td>${r.tipe || '—'}</td><td class="mono" style="font-size:11px">${r.ip || '—'}</td><td style="font-size:11px">${r.probe_agent || '—'}</td><td style="font-size:11px;color:${r._errs.length ? 'var(--down)' : 'var(--up)'}">${r._errs.length ? r._errs.join('; ') : '✓ siap'}</td></tr>`; })}</tbody>
            </table></div></div></div>` : ''}
        </div>
        <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="close-import">Tutup</button>
          <button type="button" class="btn-sm-primary" data-action="do-import"${(st.importBusy || !good) ? ' disabled' : ''}>${App.icon('Plus', 13)} Import${good ? ' (' + good + ')' : ''}</button>
        </div>
      </div></div>`;
  }

  function pageNode() {
    var scoped = scopedRows();
    var locCount = new Set(scoped.map(function (a) { return a.site; }).filter(Boolean)).size;
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Asset Registry — CMDB</h1><div class="page-sub">${scoped.length} aset terdaftar · ${locCount} lokasi</div></div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-outline" data-action="open-discover">${App.icon('Radar', 14)} Discover</button>
          <button type="button" class="btn-outline" data-action="open-import">${App.icon('Upload', 14)} Import</button>
          <button type="button" class="btn-primary" data-action="open-add">${App.icon('Plus', 14)} Tambah Aset</button>
        </div></div>
      <div id="rg-kpis">${kpiStrip()}</div>
      ${filtersBar()}
      <div id="rg-bulk">${bulkBar()}</div>
      <div id="rg-table">${tableCard()}</div>
      ${formDrawer()}${detailDrawer()}${discoveryModal()}${importModal()}
    </div>`;
  }
  function render() {
    if (st.disposed) return;
    el.innerHTML = String(pageNode());
    _syncTrap();
    if (st._focusSel) {
      var t = el.querySelector(st._focusSel);
      st._focusSel = null;
      if (t) try { t.focus(); } catch (e) {}
    }
  }
  function refreshTable() {
    var tw = el.querySelector('#rg-table'); if (tw) tw.innerHTML = String(tableCard());
    var bw = el.querySelector('#rg-bulk'); if (bw) bw.innerHTML = st.selected.length ? String(bulkBar()) : '';
    var kw = el.querySelector('#rg-kpis'); if (kw) kw.innerHTML = String(kpiStrip());
  }

  // ---------- actions ----------
  function openDetail(uuid) {
    var a = null; all().forEach(function (x) { if (x._uuid === uuid) a = x; });
    if (!a) return;
    st.detail = a; st.detailTab = 'Overview'; st.docExpiry = ''; loadDocs(); render();
  }
  function closeDetail() { st.detail = null; render(); }
  function openAdd() {
    st.editing = null; st.err = null;
    st.form = emptyForm(); st.form.group = scopeGroup || '';
    st.snmpTest = 'idle'; st.snmpTestMsg = ''; st.showForm = true; render();
  }
  function openEdit(a) {
    if (!a) return;
    st.editing = a; st.err = null; st.snmpTest = 'idle'; st.snmpTestMsg = '';
    var ef = emptyForm();
    var pr = PROFILES.usableProfilesForType(tenantId, 'it', a.type || '');
    var hsA = hierSiteOfAgent(probeOf(a) || '');
    st.form = Object.assign({}, ef, {
      name: a.name || '', type: a.type || 'Router', vendor: a.vendor || '', model: a.model || '',
      ip: a.ip || '', site: a.site || '',
      group: (a.id in st.assignMap ? st.assignMap[a.id] : (a.group != null ? a.group : '')),
      loc_node: a.loc_node || '',
      probe_agent: probeOf(a) || '',
      lifecycle: a.lifecycle || 'production',
      hier_site: a.hier_site || (hsA ? hsA.id : ''),
      serial_number: a.serial_number || '',
      purchase_date: a.purchase_date || '', purchase_price_idr: a.purchase_price_idr != null ? a.purchase_price_idr : '',
      useful_life_months: a.useful_life_months != null ? a.useful_life_months : '',
      warranty_start: a.warranty_start || '', warranty_end: a.warranty_end || '',
      monitor_agent: a.monitor_agent || 'SNMP', protocol: a.protocol || 'SNMP',
      profileId: a.device_profile_id || (pr.length === 1 ? pr[0].id : ''),
      snmp_version: a.snmp_version || 'v2c', snmp_community: a.snmp_community || '',
      snmp_user: a.snmp_user || '', snmp_seclevel: a.snmp_seclevel || 'authPriv',
      snmp_auth_proto: a.snmp_auth_proto || 'SHA', snmp_priv_proto: a.snmp_priv_proto || 'AES',
      os: a.os || '', hostname: a.hostname || '', srv_role: a.srv_role || ef.srv_role,
      virt: a.virt || ef.virt,
      app_subtype: a.app_subtype || ef.app_subtype, app_server: a.app_server || '',
      app_runtime: a.app_runtime || '', app_endpoints: a.app_endpoints || ef.app_endpoints,
      app_metrics_on: !!(a.app_metrics && a.app_metrics.on), app_metrics_url: (a.app_metrics && a.app_metrics.url) || '',
      app_metrics_auth: (a.app_metrics && a.app_metrics.auth) || 'None', app_metrics_user: (a.app_metrics && a.app_metrics.user) || '',
      app_metrics_token: '', app_metrics_pass: '',
      app_metrics_counter: (a.app_metrics && a.app_metrics.counter) || ef.app_metrics_counter,
      app_metrics_label: (a.app_metrics && a.app_metrics.label) || ef.app_metrics_label,
    });
    st.showForm = true; render();
  }
  function closeForm() { if (!st.busy) { st.showForm = false; st.editing = null; render(); } }
  function missingFields(f) {
    var isApp = f.type === 'Application', miss = [];
    if (!f.name.trim()) miss.push('Nama Aset');
    if (!isApp && !f.vendor) miss.push('Vendor');
    if (!isApp && !f.profileId) miss.push('Device Profile Type');
    if (!isApp && !f.ip.trim()) miss.push('IP Address');
    if (!f.probe_agent) miss.push('Site (Probe Agent)');
    else if (!f.hier_site) miss.push('agent yang terhubung ke Hierarki Lokasi');
    return miss;
  }
  function assetPayload() {
    var f = st.form, t = f.type, isApp = t === 'Application', isSrv = t === 'Server';
    var ag = null; st.agents.forEach(function (g) { if (g.name === f.probe_agent) ag = g; });
    var v3 = f.snmp_version === 'v3';
    return {
      name: f.name.trim(), type: t, vendor: f.vendor.trim(), model: f.model.trim(), ip: f.ip.trim(),
      site: (ag && ag.site) || f.site || '', hier_site: f.hier_site || null, loc_node: f.loc_node || null,
      probe_agent: f.probe_agent || null, lifecycle: f.lifecycle,
      serial_number: f.serial_number.trim() || null, purchase_date: f.purchase_date || null,
      purchase_price_idr: f.purchase_price_idr === '' ? null : Number(f.purchase_price_idr),
      useful_life_months: f.useful_life_months === '' ? null : Number(f.useful_life_months),
      warranty_start: f.warranty_start || null, warranty_end: f.warranty_end || null,
      os: isSrv ? (f.os.trim() || null) : null, hostname: isSrv ? (f.hostname.trim() || null) : null,
      srv_role: isSrv ? f.srv_role : null, virt: isSrv ? f.virt : null,
      app_subtype: isApp ? f.app_subtype : null, app_server: isApp ? (f.app_server.trim() || null) : null,
      app_runtime: isApp ? (f.app_runtime.trim() || null) : null, app_endpoints: isApp ? f.app_endpoints : null,
      app_metrics: isApp && f.app_subtype === 'Web'
        ? { on: f.app_metrics_on, url: f.app_metrics_url.trim(), auth: f.app_metrics_auth, has_secret: !!(f.app_metrics_token || f.app_metrics_pass), user: f.app_metrics_auth === 'Basic auth' ? f.app_metrics_user.trim() : null, counter: f.app_metrics_counter.trim() || 'http_requests_total', label: f.app_metrics_label || 'status' }
        : null,
      monitor_template: MT.templateForType(t), monitor_agent: isApp ? 'Endpoint' : 'SNMP',
      protocol: isApp ? (f.app_subtype === 'Web' ? 'HTTP' : 'TCP') : 'SNMP',
      device_profile_id: isApp ? null : (f.profileId || null),
      snmp_version: isApp ? null : f.snmp_version,
      snmp_community: !isApp && !v3 ? (f.snmp_community.trim() || null) : null,
      snmp_user: !isApp && v3 ? (f.snmp_user.trim() || null) : null,
      snmp_seclevel: !isApp && v3 ? f.snmp_seclevel : null,
      snmp_auth_proto: !isApp && v3 && f.snmp_seclevel !== 'noAuthNoPriv' ? f.snmp_auth_proto : null,
      snmp_priv_proto: !isApp && v3 && f.snmp_seclevel === 'authPriv' ? f.snmp_priv_proto : null,
    };
  }
  function createAsset() {
    if (st.busy) return;
    var miss = missingFields(st.form);
    if (miss.length) { st.err = 'Wajib diisi: ' + miss.join(', ') + '.'; render(); return; }
    st.busy = true; st.err = null; render();
    var f = st.form;
    API.nextCode(tenantId, 'assets', 'AST').then(function (code) {
      var payload = Object.assign({}, assetPayload(), { code: code, group: f.group.trim() || null, status: 'active', util: null, seen: 'baru saja' });
      return API.Assets.create(tenantId, payload).then(function () {
        if (f.group.trim()) st.assignMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'asset', code, f.group.trim()));
        if (f.probe_agent) st.probeMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'probe', code, f.probe_agent));
        st.showForm = false; st.busy = false; load();
      });
    }).catch(function (e) { st.busy = false; st.err = e.message; render(); });
  }
  function updateAsset() {
    if (st.busy || !st.editing) return;
    var miss = missingFields(st.form);
    if (miss.length) { st.err = 'Wajib diisi: ' + miss.join(', ') + '.'; render(); return; }
    st.busy = true; st.err = null; render();
    var editing = st.editing, f = st.form, patch = assetPayload();
    API.Assets.update(editing._uuid, patch).then(function () {
      if (f.group.trim()) st.assignMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'asset', editing.id, f.group.trim()));
      if (f.probe_agent) st.probeMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'probe', editing.id, f.probe_agent));
      st.showForm = false; st.editing = null; st.busy = false;
      if (st.detail && st.detail._uuid === editing._uuid) st.detail = Object.assign({}, st.detail, patch);
      load();
    }).catch(function (e) { st.busy = false; st.err = e.message; render(); });
  }
  function testSnmp() {
    var f = st.form;
    var cred = f.snmp_version === 'v3' ? f.snmp_user.trim() : f.snmp_community.trim();
    if (!cred) { st.snmpTest = 'fail'; st.snmpTestMsg = 'Kredensial kosong — isi community / user SNMP dulu.'; render(); return; }
    st.snmpTest = 'testing'; st.snmpTestMsg = ''; render();
    if (snmpTimer) clearTimeout(snmpTimer);
    snmpTimer = setTimeout(function () {
      if (st.disposed) return;
      st.snmpTest = 'ok';
      st.snmpTestMsg = 'Terhubung ke ' + (f.ip || 'host') + ' · sysName teridentifikasi · vendor/model terisi otomatis.';
      if (!f.vendor) f.vendor = 'Cisco';
      if (!f.model) f.model = 'Catalyst 2960';
      if (!f.name) f.name = 'Device ' + f.ip;
      render();
    }, 900);
  }
  function startDiscover() {
    var cred = st.discSnmp.version === 'v3' ? st.discSnmp.user.trim() : st.discSnmp.community.trim();
    if (!st.discTarget.trim()) { st.regErr = 'Isi IP range dulu.'; render(); return; }
    if (!cred) { st.regErr = st.discSnmp.version === 'v3' ? 'Isi username SNMPv3 dulu.' : 'Isi SNMP community dulu.'; render(); return; }
    st.regErr = '';
    if (discTimer) clearInterval(discTimer);
    st.discPhase = 'scanning'; st.discProgress = 0; st.discRows = []; st.discPick = []; render();
    discTimer = setInterval(function () {
      if (st.disposed) { clearInterval(discTimer); discTimer = null; return; }
      st.discProgress += 16;
      if (st.discProgress >= 100) {
        st.discProgress = 100;
        clearInterval(discTimer); discTimer = null;
        var base = discBase(st.discTarget);
        var known = new Set(all().map(function (a) { return a.ip; }).filter(Boolean));
        st.discRows = DISC_HOSTS.map(function (hh) {
          var ip = base + '.' + hh.n;
          return { ip: ip, latency: (hh.n % 25) + 2, registered: known.has(ip), snmp: !!hh.sys, sysName: hh.sys ? hh.sys + '-' + hh.n : '' };
        }).filter(function (r) { return !r.registered && r.snmp; });
        st.discPhase = 'done';
      }
      render();
    }, 200);
  }
  function toRegister() {
    var agentOfRange = st.agents.length ? st.agents[0].name : '';
    var type = 'Switch';
    var prof = PROFILES.usableProfilesForType(tenantId, 'it', type);
    st.regRows = st.discRows.filter(function (r) { return st.discPick.indexOf(r.ip) >= 0; }).map(function (r) {
      return { ip: r.ip, name: r.sysName || 'Device ' + r.ip, type: type, vendor: '', profileId: prof.length === 1 ? prof[0].id : '', probe_agent: agentOfRange, loc_node: '' };
    });
    st.regErr = ''; st.discPhase = 'register'; render();
  }
  function saveRegistered() {
    var badCount = 0;
    st.regRows.forEach(function (r) { if (regMissing(r).length) badCount++; });
    if (badCount) { st.regErr = badCount + ' baris belum lengkap — lengkapi kolom yang ditandai merah.'; render(); return; }
    st.busy = true; st.regErr = ''; render();
    var rows = st.regRows.slice(), chain = Promise.resolve();
    rows.forEach(function (r) {
      chain = chain.then(function () {
        return API.nextCode(tenantId, 'assets', 'AST').then(function (code) {
          var ag = null; st.agents.forEach(function (g) { if (g.name === r.probe_agent) ag = g; });
          var hs = hierSiteOfAgent(r.probe_agent);
          return API.Assets.create(tenantId, {
            code: code, name: r.name.trim(), type: r.type, vendor: r.vendor, model: '', ip: r.ip,
            site: ag ? ag.site : '', probe_agent: r.probe_agent,
            hier_site: hs ? hs.id : null, loc_node: r.loc_node || null,
            group: scopeGroup || null, status: 'active', lifecycle: 'production', util: null, seen: 'baru saja',
            monitor_template: MT.templateForType(r.type), monitor_agent: 'SNMP', protocol: 'SNMP',
            device_profile_id: r.profileId, snmp_version: st.discSnmp.version,
            snmp_community: st.discSnmp.version === 'v2c' ? st.discSnmp.community.trim() : null,
            snmp_user: st.discSnmp.version === 'v3' ? st.discSnmp.user.trim() : null,
            snmp_seclevel: st.discSnmp.version === 'v3' ? st.discSnmp.seclevel : null,
          }).then(function () {
            if (r.probe_agent) st.probeMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'probe', code, r.probe_agent));
            if (scopeGroup) st.assignMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'asset', code, scopeGroup));
          });
        });
      });
    });
    chain.then(function () {
      st.busy = false; st.showDiscover = false; st.regRows = []; st.discPick = []; st.discPhase = 'idle'; load();
    }).catch(function (e) { st.busy = false; st.regErr = e.message; render(); });
  }
  function importCtx() {
    var allProfiles = PROFILES.loadProfiles(tenantId);
    var agentByName = {}; st.agents.forEach(function (g) { agentByName[g.name] = g; });
    return {
      profileByCode: Object.fromEntries(allProfiles.map(function (p) { return [p.code, p]; })),
      agentByName: agentByName,
      siteOfAgent: hierSiteOfAgent,
      nodesUnder: function (siteId) { return LOC.nodesUnderSite(st.hierNodes, siteId); },
      existingIps: new Set(all().map(function (a) { return a.ip; }).filter(Boolean)),
    };
  }
  function onImportFile(file) {
    st.importErr = ''; st.importDone = '';
    var reader = new FileReader();
    reader.onload = function () {
      var lines = String(reader.result).split(/\r?\n/).filter(function (l) { return l.trim(); });
      if (lines.length < 2) { st.importErr = 'File kosong / tidak ada baris data.'; st.importRows = []; render(); return; }
      var headers = parseCSVLine(lines[0].replace(/^\ufeff/, '')).map(function (hh) { return IMP.HEADER_MAP[hh.toLowerCase().replace(/\s*\*$/, '')] || null; });
      if (headers.indexOf('nama') < 0) { st.importErr = 'Header tidak dikenali. Pakai template atau file contoh.'; st.importRows = []; render(); return; }
      var ictx = importCtx(), rows = [];
      for (var i = 1; i < lines.length; i++) {
        var cells = parseCSVLine(lines[i]), rec = {};
        headers.forEach(function (k, idx) { if (k) rec[k] = (cells[idx] != null ? cells[idx] : '').trim(); });
        if (!rec.nama && !rec.ip) continue;
        if (rec.nama === 'Nama aset') continue;
        rec._errs = IMP.validateRow(rec, ictx);
        rows.push(rec);
      }
      if (!rows.length) st.importErr = 'Tidak ada baris data. Pastikan header sesuai template.';
      st.importRows = rows; render();
    };
    reader.readAsText(file);
  }
  function doImport() {
    var good = st.importRows.filter(function (r) { return !r._errs.length; });
    if (st.importBusy || !good.length) return;
    st.importBusy = true; st.importErr = ''; render();
    var ictx = importCtx(), n = 0, chain = Promise.resolve();
    good.forEach(function (r) {
      chain = chain.then(function () {
        return API.nextCode(tenantId, 'assets', 'AST').then(function (code) {
          var isApp = r.tipe === 'Application';
          var ag = ictx.agentByName[r.probe_agent];
          var v3 = r.snmp_version === 'v3';
          var hsA = ictx.siteOfAgent(r.probe_agent);
          return API.Assets.create(tenantId, {
            code: code, name: r.nama, type: r.tipe, vendor: r.vendor || '', model: r.model || '', ip: r.ip || '',
            site: ag ? ag.site : '', probe_agent: r.probe_agent,
            hier_site: hsA ? hsA.id : null, loc_node: r.hierarki_lokasi || null,
            group: scopeGroup || null, status: 'active', lifecycle: r.lifecycle || 'production', util: null, seen: 'baru saja',
            monitor_template: MT.templateForType(r.tipe), monitor_agent: isApp ? 'Endpoint' : 'SNMP', protocol: isApp ? 'HTTP' : 'SNMP',
            device_profile_id: isApp ? null : ((ictx.profileByCode[r.device_profile] || {}).id || null),
            snmp_version: isApp ? null : r.snmp_version,
            snmp_community: !isApp && !v3 ? (r.snmp_community || null) : null,
            snmp_user: !isApp && v3 ? (r.snmp_user || null) : null,
            serial_number: r.serial_number || null, purchase_date: r.tanggal_beli || null,
            purchase_price_idr: r.harga_beli ? Number(r.harga_beli) : null,
          }).then(function () {
            if (r.probe_agent) st.probeMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'probe', code, r.probe_agent));
            if (scopeGroup) st.assignMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'asset', code, scopeGroup));
            n++;
          });
        });
      });
    });
    chain.then(function () {
      var skipped = st.importRows.length - n;
      st.importDone = n + ' aset berhasil di-import.' + (skipped ? ' ' + skipped + ' baris dilewati karena belum lengkap.' : '');
      st.importRows = []; st.importBusy = false; load();
    }).catch(function (e) { st.importBusy = false; st.importErr = 'Gagal import: ' + e.message; render(); });
  }
  function assignProbeOne(a, agentName) {
    st.probeMap = Object.assign({}, GROUPS.setAssignment(tenantId, 'probe', a.id, agentName || null));
    if (st.detail && st.detail._uuid === a._uuid) {
      var nd = Object.assign({}, st.detail); nd.probe_agent = agentName || null; st.detail = nd;
    }
  }
  function exportAssets() {
    var allProfiles = PROFILES.loadProfiles(tenantId);
    IMP.downloadAssetExport(filteredRows(), {
      profileCode: function (id) { var found = ''; allProfiles.forEach(function (p) { if (p.id === id) found = p.code; }); return found; },
      probeOf: probeOf,
    });
  }

  // ---------- events ----------
  function closestAction(t) { return t && t.closest ? t.closest('[data-action]') : null; }
  function onClick(e) {
    var actEl = closestAction(e.target);
    if (!actEl) return;
    // Row checkbox (toggle-row) and header checkbox (toggle-all) sit inside
    // sortable/clickable rows: toggle selection without opening the detail.
    if (actEl.getAttribute('data-action') === 'toggle-row') { e.stopPropagation(); }
    var action = actEl.getAttribute('data-action');
    switch (action) {
      case 'open-add': openAdd(); break;
      case 'open-discover': st.discPhase = 'idle'; st.discRows = []; st.discPick = []; st.regRows = []; st.regErr = ''; st.showDiscover = true; render(); break;
      case 'open-import': st.importRows = []; st.importErr = ''; st.importDone = ''; st.showImport = true; render(); break;
      case 'close-form': closeForm(); break;
      case 'close-detail': closeDetail(); break;
      case 'close-discover': if (!st.busy) { st.showDiscover = false; render(); } break;
      case 'close-import': st.showImport = false; render(); break;
      case 'disc-backdrop': if (e.target === actEl && !st.busy) { st.showDiscover = false; render(); } break;
      case 'import-backdrop': if (e.target === actEl) { st.showImport = false; render(); } break;
      case 'open-detail': openDetail(actEl.getAttribute('data-uuid')); break;
      case 'toggle-row': {
        e.preventDefault();
        var uuid = actEl.getAttribute('data-uuid'), ix = st.selected.indexOf(uuid);
        if (ix >= 0) st.selected.splice(ix, 1); else st.selected.push(uuid);
        refreshTable(); break;
      }
      case 'toggle-all': toggleAll(actEl); break;
      case 'clear-selected': st.selected = []; refreshTable(); break;
      case 'kpi-filter': {
        var s = actEl.getAttribute('data-status');
        st.filterStatus = st.filterStatus === s ? 'all' : s;
        render(); break;
      }
      case 'export-csv': exportAssets(); break;
      case 'save-asset': if (st.editing) updateAsset(); else createAsset(); break;
      case 'test-snmp': testSnmp(); break;
      case 'add-endpoint': st.form.app_endpoints.push(defaultEndpoint(st.form.app_subtype)); render(); break;
      case 'remove-endpoint': st.form.app_endpoints.splice(Number(actEl.getAttribute('data-idx')), 1); render(); break;
      case 'toggle-metrics-adv': st.form.app_metrics_adv = !st.form.app_metrics_adv; render(); break;
      case 'detail-tab': st.detailTab = actEl.getAttribute('data-tab'); if (st.detailTab === 'Compliance') loadDocs(); render(); break;
      case 'edit-detail': { var dd = st.detail; st.detail = null; openEdit(dd); break; }
      case 'goto-nms': if (ctx.navigate && st.detail) ctx.navigate('nms', { assetCode: st.detail.id }); break;
      case 'manage-job': if (ctx.navigate) ctx.navigate('backup', { jobId: actEl.getAttribute('data-job') }); break;
      case 'goto-backup': if (ctx.navigate) ctx.navigate('backup'); break;
      case 'download-config': {
        var jobCode = actEl.getAttribute('data-job'), vid = actEl.getAttribute('data-vid');
        var ver = null; st._lastVersions.forEach(function (v) { if (String(v.id) === vid) ver = v; });
        var job = null; st.backupJobs.forEach(function (j) { if (j.code === jobCode) job = j; });
        if (job && ver && st.detail) BH.downloadConfig(Object.assign({}, job, { asset: st.detail.id }), ver);
        break;
      }
      case 'doc-pick': { var fi = el.querySelector('input[data-file="doc"]'); if (fi) fi.click(); break; }
      case 'doc-remove': st.docs = DOCS.removeDoc(tenantId, 'asset', st.detail.id, actEl.getAttribute('data-id')); render(); break;
      case 'dl-template': IMP.downloadAssetTemplate(); break;
      case 'dl-example': IMP.downloadAssetExample(); break;
      case 'do-import': doImport(); break;
      case 'start-discover': startDiscover(); break;
      case 'disc-toggle': {
        var ip = actEl.getAttribute('data-ip'), di = st.discPick.indexOf(ip);
        if (di >= 0) st.discPick.splice(di, 1); else st.discPick.push(ip);
        render(); break;
      }
      case 'disc-toggle-all': {
        var allOn = st.discRows.length > 0 && st.discRows.every(function (r) { return st.discPick.indexOf(r.ip) >= 0; });
        st.discPick = allOn ? [] : st.discRows.map(function (r) { return r.ip; });
        render(); break;
      }
      case 'disc-to-register': toRegister(); break;
      case 'disc-back': st.discPhase = 'done'; st.regErr = ''; render(); break;
      case 'disc-save': saveRegistered(); break;
      case 'reg-remove': st.regRows.splice(Number(actEl.getAttribute('data-idx')), 1); render(); break;
    }
  }
  function toggleAll(actEl) {
    if (actEl.checked) st.selected = filteredRows().map(function (a) { return a._uuid; });
    else st.selected = [];
    refreshTable();
  }
  function setFormField(key, val) {
    var f = st.form;
    if (key === 'type') {
      var stillValid = VEND.vendorsForType(val).some(function (v) { return v.name === f.vendor; });
      f.type = val; f.vendor = stillValid ? f.vendor : ''; f.profileId = '';
      if (val === 'Application') { /* endpoints stay */ }
      st._focusSel = '[data-form="type"]'; render(); return;
    }
    if (key === 'probe_agent') {
      var ag = null; st.agents.forEach(function (g) { if (g.name === val) ag = g; });
      var hs = hierSiteOfAgent(val);
      f.probe_agent = val; f.site = ag ? ag.site : ''; f.hier_site = hs ? hs.id : ''; f.loc_node = '';
      st._focusSel = '[data-form="probe_agent"]'; render(); return;
    }
    if (key === 'app_subtype') {
      f.app_subtype = val; f.app_endpoints = [defaultEndpoint(val)]; f.app_metrics_on = false;
      st._focusSel = '[data-form="app_subtype"]'; render(); return;
    }
    f[key] = val;
    if (key === 'useful_life_months' || key === 'purchase_price_idr') {
      var note = el.querySelector('#rg-life-note');
      if (note) note.innerHTML = String(lifeNote(f));
      return;
    }
    if (key === 'snmp_version' || key === 'snmp_seclevel') {
      st._focusSel = '[data-form="' + key + '"]'; render(); return;
    }
    if (FAKE_SELECT_FIELDS[key]) { st._focusSel = '[data-form="' + key + '"]'; render(); }
  }
  var FAKE_SELECT_FIELDS = { vendor: 1, profileId: 1, loc_node: 1, lifecycle: 1, srv_role: 1, virt: 1, snmp_auth_proto: 1, snmp_priv_proto: 1, app_metrics_auth: 1, app_metrics_label: 1, app_metrics_counter: 1, group: 1 };
  function onChange(e) {
    var t = e.target;
    var fileKind = t.getAttribute && t.getAttribute('data-file');
    if (fileKind === 'import') { var f1 = t.files && t.files[0]; if (f1) onImportFile(f1); t.value = ''; return; }
    if (fileKind === 'doc') {
      var f2 = t.files && t.files[0]; t.value = '';
      if (f2 && st.detail) {
        st.docs = DOCS.addDoc(tenantId, 'asset', st.detail.id, { type: st.docType, name: f2.name, expiry: st.docExpiry || null });
        st.docExpiry = ''; render();
      }
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-filter')) {
      var fk = t.getAttribute('data-filter');
      if (fk === 'type') st.filterType = t.value;
      if (fk === 'site') st.filterSite = t.value;
      if (fk === 'status') st.filterStatus = t.value;
      render(); return;
    }
    if (t.hasAttribute && t.hasAttribute('data-form')) { setFormField(t.getAttribute('data-form'), t.value); return; }
    if (t.hasAttribute && t.hasAttribute('data-form-check')) { st.form[t.getAttribute('data-form-check')] = !!t.checked; render(); return; }
    if (t.hasAttribute && t.hasAttribute('data-ep')) {
      var p = t.getAttribute('data-ep').split(':');
      st.form.app_endpoints[Number(p[0])][p[1]] = t.value; return;
    }
    if (t.hasAttribute && t.hasAttribute('data-ep-check')) {
      var p2 = t.getAttribute('data-ep-check').split(':');
      st.form.app_endpoints[Number(p2[0])][p2[1]] = !!t.checked; return;
    }
    if (t.hasAttribute && t.hasAttribute('data-reg')) {
      var p3 = t.getAttribute('data-reg').split(':');
      var ri = Number(p3[0]), rk = p3[1], r = st.regRows[ri];
      if (!r) return;
      if (rk === 'type') {
        var pr = PROFILES.usableProfilesForType(tenantId, 'it', t.value);
        var still = VEND.vendorsForType(t.value).some(function (v) { return v.name === r.vendor; });
        r.type = t.value; r.vendor = still ? r.vendor : ''; r.profileId = pr.length === 1 ? pr[0].id : '';
        st._focusSel = '[data-reg="' + ri + ':type"]'; render(); return;
      }
      if (rk === 'probe_agent') { r.probe_agent = t.value; r.loc_node = ''; st._focusSel = '[data-reg="' + ri + ':probe_agent"]'; render(); return; }
      r[rk] = t.value; render(); return;
    }
    if (t.hasAttribute && t.hasAttribute('data-disc')) {
      var dk = t.getAttribute('data-disc');
      if (dk === 'target') st.discTarget = t.value;
      else st.discSnmp[dk] = t.value;
      if (dk === 'version') render();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-doc')) {
      if (t.getAttribute('data-doc') === 'type') st.docType = t.value;
      if (t.getAttribute('data-doc') === 'expiry') st.docExpiry = t.value;
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-detail-probe')) {
      if (st.detail) { assignProbeOne(st.detail, t.value); render(); }
      return;
    }
    // data-action checkboxes (toggle-row/toggle-all/disc-toggle/disc-toggle-all)
    // are handled in onClick via closest(); the native click already flipped
    // the checked state, and handled state is re-rendered from st.
  }
  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-field') && t.getAttribute('data-field') === 'search') {
      st.search = t.value;
      var tw = el.querySelector('#rg-table'); if (tw) tw.innerHTML = String(tableCard());
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-form')) {
      var k = t.getAttribute('data-form');
      // Only text-like inputs reach here without change semantics; selects fire input too in some browsers.
      if (t.tagName.toLowerCase() !== 'select') setFormField(k, t.value);
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-ep') && t.tagName.toLowerCase() !== 'select') {
      var p = t.getAttribute('data-ep').split(':');
      st.form.app_endpoints[Number(p[0])][p[1]] = t.value; return;
    }
    if (t.hasAttribute && t.hasAttribute('data-reg') && t.tagName.toLowerCase() !== 'select') {
      var p3 = t.getAttribute('data-reg').split(':');
      var r = st.regRows[Number(p3[0])];
      if (r) r[p3[1]] = t.value;
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-disc')) {
      var dk = t.getAttribute('data-disc');
      if (dk === 'target') st.discTarget = t.value; else if (t.tagName.toLowerCase() !== 'select') st.discSnmp[dk] = t.value;
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-doc') && t.tagName.toLowerCase() !== 'select') {
      st.docExpiry = t.value; return;
    }
  }
  function onKeydown(e) {
    var t = e.target;
    if (e.key === 'Escape') {
      if (st.showForm) { closeForm(); return; }
      if (st.detail) { closeDetail(); return; }
      if (st.showDiscover && !st.busy) { st.showDiscover = false; render(); return; }
      if (st.showImport) { st.showImport = false; render(); return; }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute && t.getAttribute('data-action') === 'open-detail') {
      e.preventDefault(); openDetail(t.getAttribute('data-uuid')); return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute && t.getAttribute('data-action') === 'kpi-filter') {
      e.preventDefault();
      var s = t.getAttribute('data-status');
      st.filterStatus = st.filterStatus === s ? 'all' : s;
      render();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeydown);

  loadLocal();
  render();
  load();

  return function cleanup() {
    st.disposed = true;
    if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
    if (discTimer) { clearInterval(discTimer); discTimer = null; }
    if (snmpTimer) { clearTimeout(snmpTimer); snmpTimer = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeydown);
  };
});
