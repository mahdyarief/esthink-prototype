// Network Topology — port of HEAD:src/screens/NetworkTopology.jsx (+ components/RootParentTab.jsx)
// Libs: lib/api.js (getSeries, Assets), lib/groups.js, lib/topoIcons.js, lib/wanEdge.js.
App.page('topology', async function (el, ctx) {
  var h = App.h;
  var API = null, GRP = null, ICO = null, WAN = null;
  try {
    API = await App.lib('lib/api.js');
    GRP = await App.lib('lib/groups.js');
    ICO = await App.lib('lib/topoIcons.js');
    WAN = await App.lib('lib/wanEdge.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var getSeries = API.getSeries, Assets = API.Assets;
  var SIGNALS = WAN.SIGNALS, MIN_CONFIDENCE = WAN.MIN_CONFIDENCE, confidenceLabel = WAN.confidenceLabel;
  var confidenceOf = WAN.confidenceOf, withDecisions = WAN.withDecisions, acceptedEdges = WAN.acceptedEdges;
  var loadDecisions = WAN.loadDecisions, decide = WAN.decide, togglePrimary = WAN.togglePrimary;
  var loadRoots = WAN.loadRoots, setRoot = WAN.setRoot, rootOf = WAN.rootOf, suggestRoot = WAN.suggestRoot;

  var tenantId = ctx.tenantId || null;
  var role = (ctx.state && ctx.state.role) || null;
  var user = (ctx.state && ctx.state.auth) || null;

  var statusColor = { up: '#14B8A6', warn: '#F59E0B', down: '#DC2626', unknown: '#64748B' };
  var statusSym = { up: '✓', warn: '!', down: '✕', unknown: '?' };
  var statusName = { up: 'UP', warn: 'WARN', down: 'DOWN', unknown: 'UNKNOWN' };
  var edgeColor = { up: '#CBD5E1', warn: 'rgba(245,158,11,.55)', down: 'rgba(220,38,38,.45)' };
  var TYPE_LABEL = { router: 'Router', fw: 'Firewall', switch: 'Switch', server: 'Server', ap: 'Access Point', ups: 'UPS', cloud: 'Cloud' };
  var L3 = { router: 0, fw: 1, cloud: 2 };
  function urutL3(a, b) { return ((L3[a.type] != null ? L3[a.type] : 9) - (L3[b.type] != null ? L3[b.type] : 9)) || a.label.localeCompare(b.label); }
  var statusDot = { up: 'var(--up)', warn: 'var(--warn)', down: 'var(--down)', unknown: 'var(--text-300)' };

  function nodePos(nodes, id) { return nodes.find(function (n) { return n.id === id; }); }
  function isApp(n) { return n.type === 'app'; }
  function isUnmanaged(n) { return n.managed === false; }
  function shortMac(mac) { return (mac || '').split(':').slice(-3).join(':'); }
  function displayName(n) { return !isUnmanaged(n) ? n.label : n.hostname || ((n.vendor || 'Perangkat') + ' · ' + (n.ip || shortMac(n.mac))); }
  var fmtBw = function (m) { return m >= 1000 ? ((m / 1000).toFixed(m % 1000 ? 1 : 0) + 'G') : (Math.round(m) + 'M'); };
  function fmtWaktu(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function nodeShape(type, status, size) {
    var c = statusColor[status] || statusColor.unknown;
    if (type === 'cloud') return h`<ellipse cx="0" cy="0" rx="${size}" ry="${size * 0.6}" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/>`;
    if (type === 'fw') return h`<polygon points="0,${-size} ${size * 0.8},${size * 0.5} ${-size * 0.8},${size * 0.5}" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/>`;
    if (type === 'server') return h`<rect x="${-size * 0.8}" y="${-size * 0.55}" width="${size * 1.6}" height="${size * 1.1}" rx="3" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/>`;
    if (type === 'router') return h`<g><line x1="0" y1="${-size * 0.7}" x2="0" y2="${-size}" stroke="${c}" stroke-width="1.5"/><line x1="0" y1="${size * 0.7}" x2="0" y2="${size}" stroke="${c}" stroke-width="1.5"/><line x1="${-size * 0.7}" y1="0" x2="${-size}" y2="0" stroke="${c}" stroke-width="1.5"/><line x1="${size * 0.7}" y1="0" x2="${size}" y2="0" stroke="${c}" stroke-width="1.5"/><circle cx="0" cy="0" r="${size * 0.7}" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/></g>`;
    if (type === 'ap') return h`<g><path d="M ${-size * 0.45},${size * 0.15} A ${size * 0.55},${size * 0.55} 0 0 1 ${size * 0.45},${size * 0.15}" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.9"/><path d="M ${-size * 0.72},${-size * 0.18} A ${size * 0.85},${size * 0.85} 0 0 1 ${size * 0.72},${-size * 0.18}" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.7"/><path d="M ${-size},${-size * 0.5} A ${size * 1.2},${size * 1.2} 0 0 1 ${size},${-size * 0.5}" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.5"/><circle cx="0" cy="${size * 0.42}" r="3.2" fill="${c}"/></g>`;
    if (type === 'ups') return h`<g><rect x="${-size * 0.8}" y="${-size * 0.55}" width="${size * 1.6}" height="${size * 1.1}" rx="3" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/><path d="M ${size * 0.12},${-size * 0.34} L ${-size * 0.16},${size * 0.04} L ${size * 0.01},${size * 0.04} L ${-size * 0.12},${size * 0.38} L ${size * 0.22},${-size * 0.06} L ${size * 0.03},${-size * 0.06} Z" fill="${c}" stroke="none"/></g>`;
    return h`<rect x="${-size}" y="${-size * 0.55}" width="${size * 2}" height="${size * 1.1}" rx="4" fill="#FFFFFF" stroke="${c}" stroke-width="1.5"/>`;
  }

  function edgeLabel(nodes, e) {
    var a = nodePos(nodes, e.from), b = nodePos(nodes, e.to);
    if (!a || !b) return null;
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    var es = e.status, util = e.util;
    var col = es === 'down' ? statusColor.down : es === 'warn' ? statusColor.warn : (util > 70 ? statusColor.warn : '#334155');
    var ms = (e.latency != null ? e.latency : (e.lat != null ? e.lat : null));
    var msCol = ms == null ? '#64748B' : ms > 100 ? '#DC2626' : ms > 50 ? '#F59E0B' : '#64748B';
    var bwv = (e.bw != null ? e.bw : (e.bandwidth != null ? e.bandwidth : (e.capacity != null ? e.capacity : 1000)));
    var cap = Number(bwv);
    var used = Math.round((Number(util) || 0) / 100 * cap);
    var bwLabel = fmtBw(used) + '/' + fmtBw(cap);
    var ec = edgeColor[es] || edgeColor.up;
    return h`<g><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${ec}" stroke-width="${es === 'down' ? 1 : util > 70 ? 2.5 : 1.5}" stroke-dasharray="${es === 'down' ? '6,4' : 'none'}"/>${es !== 'down' ? h`<g transform="translate(${mx},${my})"><rect x="-24" y="-9" width="48" height="16" rx="3" fill="#FFFFFF" stroke="${ec}"/><text text-anchor="middle" dy="4.5" style="font-size:8;fill:${col};font-weight:600;font-family:'IBM Plex Mono'">${bwLabel}</text>${ms != null ? h`<text x="28" dy="4.5" text-anchor="start" style="font-size:8;fill:${msCol};font-family:'IBM Plex Mono'">${ms}ms</text>` : ''}</g>` : ''}</g>`;
  }

  function rowHtml(label, val, mono) {
    return h`<div style="display:flex;justify-content:space-between;align-items:center;gap:8"><span style="font-size:11;color:var(--text-300);flex-shrink:0">${label}</span><span style="font-family:${mono ? 'var(--font-mono)' : 'var(--font-body)'};font-size:11.5;color:var(--text-100);text-align:right">${val}</span></div>`;
  }
  function metricBar(label, val, warn, crit) {
    var color = val >= crit ? 'var(--down)' : val >= warn ? 'var(--warn)' : 'var(--cyan)';
    return h`<div><div style="display:flex;justify-content:space-between;margin-bottom:5px;font-size:11px"><span style="color:var(--text-300)">${label}</span><span class="mono" style="color:${color};font-weight:600">${val}%</span></div><div style="height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="height:100%;width:${val}%;background:${color};border-radius:3px;transition:width .6s ease"></div></div></div>`;
  }

  var st = {
    NODES: [], EDGES: [], selected: null, activeTab: 'overview', groupFilter: 'all',
    groups: [], deviceIcons: {}, wanRows: [], wanDec: {}, wanWhy: false,
    assets: [], siteSel: '', roots: {}, pageTab: 'map', expanded: new Set(),
    // Root Parent tab
    rpQ: '', rpWizard: null, rpFlash: null, rpBusy: false,
  };
  var modalHandle = null;

  function loadAll() {
    if (!tenantId) return Promise.resolve();
    var p1 = getSeries(tenantId, 'topo.nodes').then(function (r) { st.NODES = r || []; }).catch(function () {});
    var p2 = getSeries(tenantId, 'topo.links').then(function (r) { st.EDGES = r || []; }).catch(function () {});
    var p3 = getSeries(tenantId, 'cap.wan').then(function (r) { st.wanRows = r || []; }).catch(function () {});
    var p4 = Assets.list(tenantId).then(function (r) { st.assets = r || []; }).catch(function () {});
    return Promise.all([p1, p2, p3, p4]);
  }

  // ---- derived values (mirror React useMemo chain) ----
  function derive() {
    var d = {};
    var managedRows = GRP.flattenTree(st.groups || []);
    var managedNames = new Set((st.groups || []).map(function (g) { return g.name; }));
    var dataOnlyGroups = Array.from(new Set(st.NODES.map(function (n) { return n.group; }).filter(Boolean))).filter(function (n) { return !managedNames.has(n); });
    d.managedRows = managedRows; d.dataOnlyGroups = dataOnlyGroups;

    var scopeGroup = role === 'company_user' ? ((user && user.group) || null) : null;
    d.scopeGroup = scopeGroup;
    var scopeNames = null;
    if (scopeGroup) {
      var g0 = GRP.findByName(st.groups, scopeGroup);
      scopeNames = new Set(g0 ? GRP.groupAndDescendantNames(st.groups, g0.id) : [scopeGroup]);
    }
    d.scopeNames = scopeNames;
    var filterNames = null;
    if (st.groupFilter !== 'all') {
      var g1 = GRP.findByName(st.groups, st.groupFilter);
      filterNames = new Set(g1 ? GRP.groupAndDescendantNames(st.groups, g1.id) : [st.groupFilter]);
    }
    d.filterNames = filterNames;
    function inScope(n) { return !scopeNames || scopeNames.has(n.group); }
    d.inScope = inScope;

    var byAsset = {};
    st.assets.forEach(function (a) { byAsset[a.name] = a.site; });
    st.NODES.forEach(function (n) { if (n.site) byAsset[n.label] = n.site; });
    d.siteOfLabel = byAsset;

    var dariNode = st.NODES.map(function (n) { return byAsset[n.label]; }).filter(Boolean);
    var dariWan = st.wanRows.map(function (r) { return r.site; });
    var siteOpts = Array.from(new Set(dariNode.concat(dariWan))).sort();
    d.siteOpts = siteOpts;

    var siteNodesAll = st.NODES.filter(function (n) {
      return !isApp(n) && inScope(n) && (!filterNames || filterNames.has(n.group)) && (!st.siteSel || byAsset[n.label] === st.siteSel);
    });
    d.unmanaged = siteNodesAll.filter(isUnmanaged);
    d.baseNodes = siteNodesAll.filter(function (n) { return !isUnmanaged(n); });
    d.nodeTanpaSite = st.NODES.filter(function (n) { return !byAsset[n.label]; }).map(function (n) { return n.label; });

    d.wanCand = withDecisions(st.wanRows, st.wanDec);
    d.wanAktif = acceptedEdges(d.wanCand);
    d.wanSite = d.wanCand.filter(function (r) { return r.site === st.siteSel; });
    d.wanSiteAktif = d.wanSite.filter(function (r) { return r.status === 'accepted' || r.status === 'review'; });
    d.wanSiteSaran = d.wanSite.filter(function (r) { return r.status === 'suggested'; });
    d.rootSite = rootOf(st.roots, st.siteSel);
    d.rootLabel = d.rootSite ? d.rootSite.asset : null;
    d.rootBelumTerdaftar = Boolean(d.rootLabel) && !st.assets.some(function (a) { return a.name === d.rootLabel; });
    d.rootSaran = suggestRoot(st.wanRows, st.siteSel);

    var nodeSite = st.NODES.filter(function (n) { return byAsset[n.label] === st.siteSel; });
    d.nodeSite = nodeSite;
    var terlihat = new Set(nodeSite.map(function (n) { return n.label; }));
    d.asetBelumTerlihat = st.assets.filter(function (a) { return a.site === st.siteSel && !terlihat.has(a.name); });

    var saranN = nodeSite.filter(function (n) { return d.rootSaran && n.label === d.rootSaran.device; });
    d.kandidat = {
      saran: saranN,
      kita: nodeSite.filter(function (n) { return n.registered !== false && saranN.indexOf(n) === -1; }).sort(urutL3),
      luar: nodeSite.filter(function (n) { return n.registered === false && saranN.indexOf(n) === -1; }).sort(urutL3),
    };

    var selNode = st.selected ? nodePos(st.NODES, st.selected) : null;
    d.ifaceSel = st.selected ? d.wanSite.filter(function (r) { return r.device === ((selNode) || {}).label; }).sort(function (a, b) { return b.conf - a.conf; }) : [];

    // Cloud per provider
    var byLabel = {};
    st.NODES.forEach(function (n) { byLabel[n.label] = n; });
    var dipakai = d.wanSiteAktif.filter(function (r) { return byLabel[r.device]; });
    var providers = Array.from(new Set(dipakai.map(function (r) { return r.provider || 'ISP'; })));
    var step = 880 / (providers.length + 1);
    var wanNodes = providers.map(function (p, i) {
      var first = dipakai.find(function (r) { return (r.provider || 'ISP') === p; });
      var dn = byLabel[first.device];
      return { id: 'wan-' + p, label: p, type: 'cloud', status: 'up', ip: '—', uptime: '—', vendor: 'ISP', cpu: null, mem: null, x: Math.round(step * (i + 1)), y: 52, group: dn ? dn.group : undefined, _wan: true };
    });
    var wanEdges = dipakai.map(function (r) {
      return { from: 'wan-' + (r.provider || 'ISP'), to: byLabel[r.device].id, util: r.util != null ? r.util : 0, status: r.status === 'review' ? 'warn' : 'up', bw: r.capacity };
    });
    d.wanVisible = wanNodes.filter(function (n) { return (!scopeNames || scopeNames.has(n.group)) && (!filterNames || filterNames.has(n.group)); });
    d.wanEdges = wanEdges;

    var linked = new Set();
    st.EDGES.concat(wanEdges).forEach(function (e) { linked.add(e.from); linked.add(e.to); });
    d.unmanaged.forEach(function (u) { linked.add(u.seen_on); });
    d.isolated = d.baseNodes.filter(function (n) { return !linked.has(n.id); });
    d.mapNodes = d.baseNodes.filter(function (n) { return linked.has(n.id); });
    var mapIds = new Set(d.mapNodes.map(function (n) { return n.id; }));
    d.mapIds = mapIds;

    // unmanaged clusters
    var byParent = {};
    d.unmanaged.filter(function (u) { return mapIds.has(u.seen_on); }).forEach(function (u) { (byParent[u.seen_on] = byParent[u.seen_on] || []).push(u); });
    var umNodes = [], umEdges = [], maxY = 500;
    Object.keys(byParent).forEach(function (pid) {
      var items = byParent[pid];
      var p = nodePos(d.mapNodes, pid);
      if (!p) return;
      if (items.length === 1) {
        umNodes.push(Object.assign({}, items[0], { x: p.x, y: p.y + 80, _solo: true }));
        umEdges.push({ from: pid, to: items[0].id });
        maxY = Math.max(maxY, p.y + 145);
        return;
      }
      if (!st.expanded.has(pid)) {
        var id = 'cl-' + pid;
        umNodes.push({ id: id, _cluster: true, parent: pid, items: items, x: p.x, y: p.y + 95 });
        umEdges.push({ from: pid, to: id });
        maxY = Math.max(maxY, p.y + 150);
        return;
      }
      var perRow = 8, gap = 92;
      items.forEach(function (u, i) {
        var row = Math.floor(i / perRow), col = i % perRow;
        var nRow = Math.min(perRow, items.length - row * perRow);
        var x = Math.min(840 - (nRow - 1) * gap, Math.max(45, p.x - ((nRow - 1) * gap) / 2)) + col * gap;
        var y = p.y + 115 + row * 90;
        umNodes.push(Object.assign({}, u, { x: x, y: y }));
        umEdges.push({ from: pid, to: u.id });
        maxY = Math.max(maxY, y + 60);
      });
    });
    d.umNodes = umNodes; d.umEdges = umEdges; d.canvasH = maxY;

    d.visibleNodes = d.mapNodes.concat(d.wanVisible);
    var visibleIds = new Set(d.visibleNodes.map(function (n) { return n.id; }));
    d.visibleEdges = st.EDGES.concat(wanEdges).filter(function (e) { return visibleIds.has(e.from) && visibleIds.has(e.to); });
    d.allDrawn = d.visibleNodes.concat(umNodes);

    var sel = null;
    if (st.selected) sel = nodePos(umNodes, st.selected) || nodePos(st.NODES, st.selected);
    d.sel = sel;
    d.selKind = !sel ? null : sel._cluster ? 'cluster' : isUnmanaged(sel) ? 'unmanaged' : d.isolated.some(function (n) { return n.id === sel.id; }) ? 'isolated' : 'device';
    d.dipantau = d.baseNodes.filter(function (n) { return n.registered !== false; });
    d.hitung = function (s) { return d.dipantau.filter(function (n) { return n.status === s; }).length; };

    // Root Parent tab data
    d.rootSites = Array.from(new Set(siteOpts.concat(st.assets.map(function (a) { return a.site; }).filter(Boolean)))).sort();
    return d;
  }

  function nodesOfSite(d, site) {
    return st.NODES.filter(function (n) { return d.inScope(n) && !isApp(n) && !isUnmanaged(n) && d.siteOfLabel[n.label] === site; });
  }

  function toggleCluster(pid) {
    if (st.expanded.has(pid)) st.expanded['delete'](pid); else st.expanded.add(pid);
  }
  function pilih(id) {
    var u = st.NODES.find(function (x) { return x.id === id; });
    if (u && isUnmanaged(u) && !st.expanded.has(u.seen_on)) toggleCluster(u.seen_on);
    st.selected = id; st.activeTab = 'overview';
  }

  // ---- render helpers ----
  function nodeSvg(n, d) {
    var selOn = st.selected === n.id;
    var isCloud = n.type === 'cloud';
    var dotX = isCloud ? 30 : 18, dotY = isCloud ? -14 : -16;
    var sc = statusColor[n.status] || statusColor.unknown;
    var shape = st.deviceIcons[n.type]
      ? h`<image href="${st.deviceIcons[n.type]}" x="${isCloud ? -34 : -22}" y="${isCloud ? -34 : -22}" width="${isCloud ? 68 : 44}" height="${isCloud ? 68 : 44}" preserveAspectRatio="xMidYMid meet" style="pointer-events:none"/>`
      : nodeShape(n.type, n.status, isCloud ? 34 : 22);
    return h`<g transform="translate(${n.x},${n.y})" data-action="top-node" data-id="${n.id}" tabindex="0" role="button" aria-label="${n.label}, status ${statusName[n.status] || n.status}" style="cursor:pointer">${shape}<circle cx="${dotX}" cy="${dotY}" r="4.5" fill="${sc}"${n.status === 'down' ? h` style="filter:drop-shadow(0 0 4px rgba(220,38,38,.8))"` : ''}/><text x="${dotX}" y="${dotY}" text-anchor="middle" dominant-baseline="central" style="font-size:6px;font-weight:800;fill:#0A0E16;font-family:sans-serif;pointer-events:none">${statusSym[n.status]}</text><text text-anchor="middle" y="${isCloud ? 28 : 32}" style="font-size:9.5px;fill:${selOn ? '#1E3ABA' : '#64748B'};font-family:'IBM Plex Mono';font-weight:${selOn ? 600 : 400}">${n.label}</text><text text-anchor="middle" y="${isCloud ? 38 : 42}" style="font-size:7.5px;fill:#64748B;font-family:'IBM Plex Mono';text-transform:uppercase;letter-spacing:0.05em">${n.type}</text>${n.cpu != null ? h`<text text-anchor="middle" y="${isCloud ? 50 : 53}" style="font-size:8.5px;fill:${n.cpu > 80 ? '#F59E0B' : '#64748B'};font-family:'IBM Plex Mono'">CPU ${n.cpu}%</text>` : ''}${n.registered === false ? h`<text text-anchor="middle" y="${isCloud ? 62 : 64}" style="font-size:7px;fill:#F59E0B;font-family:'IBM Plex Mono'">belum terdaftar</text>` : ''}${d.rootLabel === n.label ? h`<g transform="translate(-20,-20)"><circle r="6.5" fill="#FFFFFF" stroke="#1E3ABA" stroke-width="1.2"/><text text-anchor="middle" dominant-baseline="central" style="font-size:7px;font-weight:800;fill:#1E3ABA;font-family:sans-serif;pointer-events:none">R</text></g>` : ''}${selOn ? h`<circle cx="0" cy="0" r="${isCloud ? 38 : 28}" fill="none" stroke="#1E3ABA" stroke-width="1.5" stroke-dasharray="4,3" opacity="0.6"/>` : ''}</g>`;
  }

  function umNodeSvg(n) {
    var selOn = st.selected === n.id;
    if (n._cluster) {
      return h`<g transform="translate(${n.x},${n.y})" data-action="top-node" data-id="${n.id}" role="button" tabindex="0" aria-label="${n.items.length} perangkat belum terdaftar, klik untuk detail" style="cursor:pointer"><rect x="-62" y="-15" width="124" height="30" rx="15" fill="#F8FAFC" stroke="${selOn ? '#1E3ABA' : '#94A3B8'}" stroke-width="1.2" stroke-dasharray="4,3"/><text text-anchor="middle" dy="4" style="font-size:9.5px;fill:#475569;font-family:'IBM Plex Mono';font-weight:600">+${n.items.length} belum terdaftar</text></g>`;
    }
    var nm = displayName(n);
    return h`<g transform="translate(${n.x},${n.y})" data-action="top-node" data-id="${n.id}" role="button" tabindex="0" aria-label="${nm}, tidak dipantau" style="cursor:pointer"><circle r="14" fill="#F8FAFC" stroke="${selOn ? '#1E3ABA' : '#94A3B8'}" stroke-width="1.2" stroke-dasharray="3,2.5"/><text text-anchor="middle" dy="3.5" style="font-size:9px;fill:#94A3B8;font-weight:700">?</text><text text-anchor="middle" y="26" style="font-size:8.5px;fill:${selOn ? '#1E3ABA' : '#64748B'};font-family:'IBM Plex Mono';font-weight:${selOn ? 600 : 400}">${nm.length > 20 ? nm.slice(0, 19) + '…' : nm}</text><text text-anchor="middle" y="36" style="font-size:7px;fill:#94A3B8;font-family:'IBM Plex Mono';letter-spacing:0.05em">TIDAK DIPANTAU</text></g>`;
  }

  function unmanagedPanelHtml(sel, kind, d) {
    var parentId = kind === 'cluster' ? sel.parent : sel.seen_on;
    var parent = nodePos(st.NODES, parentId);
    var items = d.unmanaged.filter(function (u) { return u.seen_on === parentId; });
    function hdr(title, sub) {
      return h`<div style="padding:14px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:flex-start;justify-content:space-between;gap:8px"><div style="min-width:0"><div style="font-family:var(--font-display);font-size:13.5px;font-weight:700;word-break:break-word">${title}</div><div style="font-size:11px;color:var(--text-300);margin-top:2px">${sub}</div></div><button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="top-close-sel">${icon('X', 14)}</button></div>`;
    }
    if (kind === 'cluster') {
      return h`${hdr(h`${items.length} perangkat belum terdaftar`, h`Terlihat di ${parent ? parent.label : '—'}`)}<div style="padding:16px;display:flex;flex-direction:column;gap:10px"><div style="font-size:11px;color:var(--text-300);line-height:1.55">Perangkat ini hanya terbaca MAC-nya dari tabel switch. Tidak dipantau dan tidak punya status.</div><div style="display:flex;flex-direction:column;gap:4px;max-height:300px;overflow-y:auto">${items.map(function (u) { return h`<button type="button" data-action="top-node" data-id="${u.id}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;text-align:left;cursor:pointer;border-radius:var(--radius);background:var(--bg-overlay);border:1px solid var(--border-dim)"><span style="flex:1;min-width:0"><span style="display:block;font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${displayName(u)}</span><span style="display:block;font-size:10px;color:var(--text-300)">${u.mac} · ${u.port}</span></span>${icon('ChevronRight', 12, { style: 'color:var(--text-300)' })}</button>`; })}</div><button type="button" class="btn-sm-outline" style="justify-content:center" data-action="top-toggle-cluster" data-pid="${parentId}">${st.expanded.has(parentId) ? 'Ciutkan di peta' : 'Tampilkan semua di peta'}</button></div>`;
    }
    return h`${hdr(h`${displayName(sel)}`, 'Tidak dipantau · belum terdaftar')}<div style="padding:16px;display:flex;flex-direction:column;gap:12px">${rowHtml('MAC Address', sel.mac, true)}${rowHtml('Vendor', sel.vendor || '—', false)}${rowHtml('IP Address', sel.ip || '—', true)}${rowHtml('Terlihat di', (parent ? parent.label : '—') + ' · ' + (sel.port || '—'), true)}${rowHtml('Terakhir terlihat', sel.last_seen || '—', false)}${rowHtml('Status', h`<span class="badge badge-unknown">TIDAK DIPANTAU</span>`, false)}<div style="font-size:11px;color:var(--text-300);line-height:1.55;padding:8px 10px;background:var(--bg-overlay);border-radius:var(--radius)">Data di atas berasal dari tabel MAC switch. Daftarkan ke Asset Registry supaya perangkat ini dipantau dan punya status.</div><button type="button" class="btn-sm-primary" disabled title="Belum aktif — fase implementasi" style="justify-content:center;opacity:.6;cursor:not-allowed">Daftarkan ke Asset Registry</button></div>`;
  }

  function ifaceCard(r, d) {
    var aktif = r.status === 'accepted' || r.status === 'review';
    var confColor = r.conf >= 75 ? 'var(--up)' : r.conf >= MIN_CONFIDENCE ? 'var(--cyan)' : 'var(--text-300)';
    var utilColor = r.util > 85 ? 'var(--down)' : r.util > 70 ? 'var(--warn)' : 'var(--text-300)';
    var head = h`<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${r.iface}</span><span style="font-size:10.5px;color:var(--text-300)">${r.provider}</span><span style="margin-left:auto;font-family:var(--font-mono);font-size:10px;color:${utilColor}">${fmtBw(r.capacity)} · ${r.util}%</span></div><div style="display:flex;align-items:center;gap:6px;margin-top:5px"><div style="width:48px;height:4px;background:var(--bg-surface);border-radius:2px;overflow:hidden"><div style="width:${r.conf}%;height:100%;border-radius:2px;background:${confColor}"></div></div><span style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300)">${r.conf}% ${confidenceLabel(r.conf)}</span>${r.status === 'suggested' ? h`<span class="badge badge-cyan" style="font-size:8.5px">DISARANKAN</span>` : ''}${r.status === 'review' ? h`<span class="badge badge-warn" style="font-size:8.5px">PERLU DITINJAU</span>` : ''}<button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:9.5px;padding:2px 5px" data-action="top-wan-why" data-key="${r.key}">bukti</button></div>`;
    var bukti = '';
    if (st.wanWhy === r.key) {
      var sigs = r.signals || [];
      bukti = sigs.length
        ? h`<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">${sigs.map(function (c) { var sg = SIGNALS[c]; return h`<span title="${sg ? sg.label : ''}" style="font-size:9px;padding:1px 5px;border-radius:4px;cursor:help;background:var(--bg-surface);border:1px solid var(--border-dim);color:${sg && sg.strength === 'kuat' ? 'var(--cyan)' : 'var(--text-300)'}">${c}</span>`; })}</div>`
        : h`<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px"><span style="font-size:9.5px;color:var(--text-300)">tanpa bukti — penetapan manual</span></div>`;
    }
    var reviewNote = r.status === 'review' ? h`<div style="font-size:9.5px;color:var(--warn);margin-top:5px;line-height:1.45">Sinyal kunci hilang. Tag tidak dilepas otomatis — tinjau dulu.</div>` : '';
    var acts;
    if (aktif) {
      var prim = r.decision && r.decision.primary;
      acts = h`<div style="display:flex;gap:5px;margin-top:7px"><button type="button" class="btn-sm-ghost" style="font-size:10.5px" data-action="top-wan-primary" data-key="${r.key}">${icon('Star', 10, prim ? { style: 'color:var(--cyan);fill:var(--cyan)' } : {})}${prim ? 'Uplink utama' : 'Jadikan utama'}</button><button type="button" class="btn-sm-ghost" style="font-size:10.5px" data-action="top-wan-decide" data-key="${r.key}" data-dec="reset">${icon('RotateCcw', 10)}Lepas</button></div>`;
    } else if (r.status === 'rejected') {
      acts = h`<div style="display:flex;gap:5px;margin-top:7px"><button type="button" class="btn-sm-ghost" style="font-size:10.5px" data-action="top-wan-decide" data-key="${r.key}" data-dec="reset">${icon('RotateCcw', 10)}Batalkan tolak</button></div>`;
    } else {
      acts = h`<div style="display:flex;gap:5px;margin-top:7px"><button type="button" class="btn-sm-outline" style="flex:1;justify-content:center;font-size:10.5px" data-action="top-wan-decide" data-key="${r.key}" data-dec="accepted">${icon('Check', 10)}Tetapkan sebagai tepi WAN</button><button type="button" class="btn-sm-ghost" style="font-size:10.5px" title="Bukan tepi WAN" data-action="top-wan-decide" data-key="${r.key}" data-dec="rejected">${icon('Ban', 10)}</button></div>`;
    }
    return h`<div style="padding:7px 9px;border-radius:var(--radius);background:${aktif ? 'var(--cyan-dim)' : 'var(--bg-overlay)'};border:1px solid ${aktif ? 'rgba(30,58,186,.25)' : 'var(--border-dim)'}">${head}${bukti}${reviewNote}${acts}</div>`;
  }

  function sidePanelHtml(d) {
    var sel = d.sel, kind = d.selKind;
    if (kind === 'cluster' || kind === 'unmanaged') return unmanagedPanelHtml(sel, kind, d);
    if (sel) {
      var iniRoot = d.rootLabel === sel.label;
      var rootBlock = iniRoot
        ? h`<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span class="badge badge-cyan" style="font-size:9px">ROOT PARENT ${st.siteSel}</span></div>`
        : h`<button type="button" class="btn-sm-outline" style="width:100%;justify-content:center;font-size:10.5px" data-action="top-set-root" data-label="${sel.label}">${icon('Check', 10)}${d.rootSite ? 'Ganti root parent ke perangkat ini' : 'Jadikan root parent ' + st.siteSel}</button>`;
      var rootNote = (d.rootSite && !iniRoot) ? h`<div style="font-size:9.5px;color:var(--text-300);margin-top:5px;line-height:1.45">Root site sekarang ${d.rootLabel} — menetapkan perangkat ini akan menggantikannya. Satu site satu root.</div>` : '';
      var wanSection = d.ifaceSel.length === 0
        ? h`<div style="font-size:11px;color:var(--text-300);line-height:1.55">Tidak ada interface WAN terdeteksi pada perangkat ini. Perangkat tanpa uplink ISP tetap boleh jadi root site, tapi tidak punya tepi WAN untuk ditandai.</div>`
        : h`<div style="display:flex;flex-direction:column;gap:7px">${d.ifaceSel.map(function (r) { return ifaceCard(r, d); })}</div>`;
      var body;
      if (st.activeTab === 'overview') {
        body = h`<div style="display:flex;flex-direction:column;gap:12px">${rowHtml('IP Address', sel.ip, true)}${rowHtml('Status', h`<span class="badge badge-${sel.status}">${(sel.status || '').toUpperCase()}</span>`, false)}${rowHtml('Uptime', sel.uptime, true)}${rowHtml('Tipe', sel.type ? sel.type.charAt(0).toUpperCase() + sel.type.slice(1) : '', false)}${rowHtml('Vendor', sel.vendor, false)}${rowHtml('Lokasi', d.siteOfLabel[sel.label] || st.siteSel || '—', false)}${rowHtml('Polling', '60s SNMP v3', false)}${rowHtml('Terakhir OK', '2026-05-24 07:41', false)}${kind === 'isolated' ? h`<div style="display:flex;gap:7px;padding:8px 10px;font-size:11px;line-height:1.5;border-radius:var(--radius);background:var(--warn-dim);border:1px solid rgba(245,158,11,.35);color:var(--text-200)">${icon('Unplug', 13, { style: 'color:var(--warn);flex-shrink:0;margin-top:1px' })}<span>Link perangkat ini belum ditemukan discovery. Pastikan LLDP/CDP aktif di perangkat ini dan perangkat tetangganya.</span></div>` : ''}<div class="divider"></div><div><div style="font-size:10.5px;color:var(--text-300);letter-spacing:.04em;margin-bottom:6px">ROOT PARENT</div><div style="margin-bottom:12px">${rootBlock}${rootNote}</div><div style="font-size:10.5px;color:var(--text-300);letter-spacing:.04em;margin-bottom:6px">TEPI WAN</div>${wanSection}</div><div style="margin-top:4px;display:flex;gap:8px"><button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="flex:1;justify-content:center;font-size:11px;opacity:.5;cursor:not-allowed">Backup Config</button><button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="flex:1;justify-content:center;font-size:11px;opacity:.5;cursor:not-allowed">Ping</button></div></div>`;
      } else {
        body = sel.cpu != null
          ? h`<div style="display:flex;flex-direction:column;gap:12px">${metricBar('CPU', sel.cpu, 80, 90)}${metricBar('Memory', sel.mem, 80, 90)}${rowHtml('Latensi (avg)', sel.status === 'down' ? '—' : '4.2 ms', true)}${rowHtml('Packet Loss', sel.status === 'down' ? '100%' : '0.01%', true)}${rowHtml('InOctets', sel.status === 'down' ? '—' : '2.4 Gbps', true)}${rowHtml('OutOctets', sel.status === 'down' ? '—' : '1.8 Gbps', true)}</div>`
          : h`<div style="color:var(--text-300);font-size:12.5px;text-align:center;padding:24px 0">Tidak ada telemetri untuk node ini</div>`;
      }
      return h`<div style="padding:14px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between"><div><div style="font-family:var(--font-display);font-size:13.5px;font-weight:700">${sel.label}</div><div style="font-size:11px;color:var(--text-300);margin-top:2px">${sel.vendor}</div></div><button type="button" class="btn-icon-ghost" data-action="top-close-sel">${icon('X', 14)}</button></div><div style="padding:4px 0;border-bottom:1px solid var(--border-dim)">${['overview', 'telemetry'].map(function (t) { var on = st.activeTab === t; return h`<button type="button" data-action="top-dev-tab" data-tab="${t}" class="so-tab${on ? ' active' : ''}" style="font-size:11.5px;padding:8px 14px;background:none;border:none;border-bottom:2px solid ${on ? 'var(--cyan)' : 'transparent'};font-weight:${on ? 600 : 400}">${t === 'overview' ? 'Overview' : 'Telemetri'}</button>`; })}</div><div style="padding:16px">${body}</div>`;
    }
    var sumRows = [['Perangkat dipantau', d.dipantau.length], ['UP', d.hitung('up')], ['WARN', d.hitung('warn')], ['DOWN', d.hitung('down')], ['UNKNOWN', d.hitung('unknown')]].map(function (lv) {
      return h`<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:11.5px"><span style="color:var(--text-300)">${lv[0]}</span><span class="mono" style="color:var(--text-100)">${lv[1]}</span></div>`;
    });
    var extraRows = [['Belum terdaftar', d.unmanaged.length + d.baseNodes.filter(function (n) { return n.registered === false; }).length], ['Belum terhubung', d.isolated.length]].map(function (lv) {
      return h`<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:11.5px"><span style="color:var(--text-300)">${lv[0]}</span><span class="mono" style="color:${lv[1] ? 'var(--warn)' : 'var(--text-100)'}">${lv[1]}</span></div>`;
    });
    return h`<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;gap:10px;color:var(--text-300)">${icon('Info', 28, { style: 'opacity:.4' })}<div style="font-size:12.5px;text-align:center;line-height:1.6">Klik pada node<br/>untuk melihat detail perangkat</div><div class="divider w-full"></div><div style="font-size:11.5px;text-align:center"><div style="margin-bottom:8px">Ringkasan Jaringan</div>${sumRows}<div class="divider"></div>${extraRows}</div></div>`;
  }

  function mapHtml(d) {
    var legend = Object.keys(statusColor).map(function (s) {
      return h`<div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><div style="width:13px;height:13px;border-radius:50%;background:${statusColor[s]};display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#0A0E16">${statusSym[s]}</div><span style="color:var(--text-300);text-transform:capitalize">${statusName[s] || s}</span></div>`;
    });
    var ciut = '';
    var expandedPids = Array.from(new Set(d.umNodes.filter(function (n) { return !n._cluster && !n._solo; }).map(function (n) { return n.seen_on; })));
    ciut = expandedPids.map(function (pid) {
      var p = nodePos(d.mapNodes, pid);
      if (!p) return '';
      return h`<g transform="translate(${p.x + 40},${p.y + 62})" data-action="top-toggle-cluster" data-pid="${pid}" role="button" tabindex="0" style="cursor:pointer"><rect x="0" y="-9" width="46" height="18" rx="9" fill="#FFFFFF" stroke="#CBD5E1"/><text x="23" dy="3.5" text-anchor="middle" style="font-size:8.5px;fill:#475569">ciutkan</text></g>`;
    });
    var isolatedTray = '';
    if (d.isolated.length > 0) {
      isolatedTray = h`<div style="border-top:1px dashed var(--border-base);padding:10px 14px;background:var(--bg-overlay)"><div style="display:flex;align-items:center;gap:6px;font-size:11px;color:var(--text-300);margin-bottom:8px">${icon('Unplug', 12)}<b style="color:var(--text-200)">Belum terhubung (${d.isolated.length})</b><span>· terdaftar, tapi link-nya belum ditemukan discovery</span></div><div style="display:flex;gap:8px;flex-wrap:wrap">${d.isolated.map(function (n) { return h`<button type="button" data-action="top-node" data-id="${n.id}" style="display:inline-flex;align-items:center;gap:7px;padding:6px 10px;border-radius:var(--radius);cursor:pointer;background:var(--bg-surface);border:1px solid ${st.selected === n.id ? 'var(--cyan)' : 'var(--border-base)'}"><span style="width:7px;height:7px;border-radius:50%;background:${statusColor[n.status] || statusColor.unknown}"></span><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${n.label}</span><span style="font-size:10px;color:var(--text-300);text-transform:uppercase">${n.type}</span></button>`; })}</div></div>`;
    }
    return h`<div style="display:flex;gap:18px;margin-bottom:14px;flex-wrap:wrap">${legend}<div style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin-left:8px"><div style="width:20px;height:2px;background:rgba(245,158,11,.55)"></div><span style="color:var(--text-300)">&gt; 70% bandwidth</span></div><div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><div style="width:20px;height:2px;background:rgba(220,38,38,.45);border-top:2px dashed rgba(220,38,38,.45)"></div><span style="color:var(--text-300)">Link Down</span></div><div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><div style="width:13px;height:13px;border-radius:50%;border:1.2px solid #1E3ABA;background:#FFF;display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#1E3ABA">R</div><span style="color:var(--text-300)">Root parent</span></div><div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><div style="width:13px;height:13px;border-radius:50%;border:1.2px dashed #94A3B8;background:#F8FAFC"></div><span style="color:var(--text-300)">Tidak dipantau (belum terdaftar)</span></div></div><div style="display:flex;gap:14px"><div class="card p-[15px] gap-0" style="flex:1;padding:0;overflow:hidden;background:var(--bg-surface)"><svg viewBox="0 0 880 ${d.canvasH}" style="width:100%;height:auto;display:block;cursor:default"><defs><pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M 44 0 L 0 0 0 44" fill="none" stroke="rgba(100,116,139,0.06)" stroke-width="1"/></pattern></defs><rect width="880" height="${d.canvasH}" fill="url(#grid)"/>${d.visibleEdges.map(function (e) { return edgeLabel(d.visibleNodes, e); })}${d.umEdges.map(function (e) { var a = nodePos(d.allDrawn, e.from), b = nodePos(d.allDrawn, e.to); return a && b ? h`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="3,3"/>` : ''; })}${d.mapNodes.length === 0 ? h`<g><text x="440" y="230" text-anchor="middle" style="font-size:13px;fill:#64748B;font-family:'IBM Plex Mono'">Belum ada topologi untuk ${st.siteSel || 'site ini'}</text><text x="440" y="252" text-anchor="middle" style="font-size:10.5px;fill:#94A3B8">Penemuan LLDP/CDP belum melaporkan perangkat di site ini</text></g>` : ''}${d.visibleNodes.map(function (n) { return nodeSvg(n, d); })}${d.umNodes.map(function (n) { return umNodeSvg(n); })}${ciut}</svg>${isolatedTray}</div><div class="card p-[15px] gap-0" style="width:280px;flex-shrink:0;padding:0;overflow:hidden">${sidePanelHtml(d)}</div></div>`;
  }

  // ---- Root Parent tab ----
  function rpRows(d) {
    return d.rootSites.map(function (name) {
      var nodes = nodesOfSite(d, name);
      var r = st.roots[name] || null;
      var node = r ? nodes.find(function (n) { return n.label === r.asset; }) : null;
      return { name: name, nodes: nodes, root: r, node: node, registered: r ? st.assets.some(function (a) { return a.name === r.asset; }) : null };
    });
  }

  function rootTabHtml(d) {
    var rows = rpRows(d);
    var sudah = rows.filter(function (r) { return r.root; }).length;
    var q = (st.rpQ || '').toLowerCase();
    var tampil = rows.filter(function (r) { return !q || r.name.toLowerCase().indexOf(q) !== -1 || (r.root && r.root.asset.toLowerCase().indexOf(q) !== -1); });
    var bisaMulai = rows.some(function (r) { return !r.root && r.nodes.length; });
    var flash = '';
    if (st.rpFlash) {
      flash = h`<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;padding:9px 14px;font-size:12px;background:var(--up-dim);border:1px solid rgba(20,184,166,.35);border-radius:var(--radius);color:var(--text-200)">${icon('Check', 14, { style: 'color:var(--up)' })}<span>Root parent <b>${st.rpFlash.site}</b> ${st.rpFlash.edit ? 'diganti menjadi' : 'ditetapkan ke'} <b>${st.rpFlash.label}</b>.</span><button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-action="rp-peta" data-site="${st.rpFlash.site}" data-label="${st.rpFlash.label}">${icon('Map', 12)}Lihat di peta</button><button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="rp-flash-tutup">${icon('X', 13)}</button></div>`;
    }
    var bodyRows = tampil.map(function (r) {
      var rootCell = r.root
        ? h`<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span style="width:16px;height:16px;border-radius:50%;border:1.2px solid var(--cyan);color:var(--cyan);display:inline-flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:800">R</span><span style="font-family:var(--font-mono);font-size:12px;color:var(--text-100)">${r.root.asset}</span>${r.registered === false ? h`<span class="badge badge-warn" style="font-size:8.5px" title="Terlihat lewat discovery tapi tidak terdaftar di Asset Registry">BELUM TERDAFTAR</span>` : ''}${r.root.source === 'suggested' ? h`<span class="badge badge-cyan" style="font-size:8.5px">DARI SARAN</span>` : ''}</div>`
        : h`<span class="badge badge-warn" style="font-size:9px">BELUM DITETAPKAN</span>`;
      var ditetapkan = r.root
        ? h`<div style="display:flex;flex-direction:column;gap:1px"><span style="font-size:11.5px;color:var(--text-200)">${r.root.by}</span><span style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${fmtWaktu(r.root.at)}</span></div>`
        : h`<span style="color:var(--text-300)">—</span>`;
      var aksi = r.root
        ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="rp-peta" data-site="${r.name}" data-label="${r.root.asset}">${icon('Map', 12)}Peta</button><button type="button" class="btn-sm-outline" style="font-size:11px;margin-left:6px" data-action="rp-ubah" data-site="${r.name}">${icon('Pencil', 11)}Edit</button>`
        : h`<button type="button" class="btn-sm-outline" style="font-size:11px" data-action="rp-tetapkan" data-site="${r.name}"${r.nodes.length ? '' : ' disabled'} title="${r.nodes.length ? '' : 'Discovery belum menemukan perangkat di site ini'}">${icon('Plus', 11)}Tetapkan</button>`;
      return h`<tr><td><div style="display:flex;align-items:center;gap:6px">${icon('MapPin', 12, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="font-weight:600;color:var(--text-100);font-size:12.5px">${r.name}</span></div></td><td>${rootCell}</td><td style="font-size:12px;color:var(--text-200)">${r.node ? (TYPE_LABEL[r.node.type] || r.node.type) : '—'}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200)">${r.node && r.node.ip ? r.node.ip : '—'}</td><td style="font-size:12px;color:${r.nodes.length ? 'var(--text-200)' : 'var(--warn)'}">${r.nodes.length ? r.nodes.length + ' perangkat' : 'belum ada'}</td><td>${ditetapkan}</td><td style="text-align:right;white-space:nowrap">${aksi}</td></tr>`;
    });
    var emptyRow = tampil.length ? '' : h`<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--text-300);font-size:12.5px">${rows.length ? 'Tidak ada site yang cocok dengan pencarian.' : 'Belum ada site dengan hasil discovery.'}</td></tr>`;
    return h`<div><div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;flex-wrap:wrap"><div class="card" style="padding:10px 16px;display:flex;align-items:center;gap:14px"><div><div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em">Site dengan root parent</div><div style="font-family:var(--font-display);font-size:18px;font-weight:700">${sudah}<span style="font-size:13px;color:var(--text-300);font-weight:500"> / ${rows.length}</span></div></div><div style="width:120px;height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${rows.length ? (sudah / rows.length) * 100 : 0}%;height:100%;background:var(--cyan);border-radius:3px"></div></div></div><div style="position:relative;flex:1;min-width:200px;max-width:320px">${icon('Search', 13, { style: 'position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300)' })}<input class="input" type="search" data-field="rp-q" value="${st.rpQ || ''}" placeholder="Cari site atau perangkat…" aria-label="Cari site atau perangkat" style="width:100%;padding-left:30px"/></div><button type="button" class="btn-sm" style="margin-left:auto" data-action="rp-mulai"${bisaMulai ? '' : ' disabled'} title="${bisaMulai ? '' : 'Semua site yang punya hasil discovery sudah punya root parent'}">${icon('Plus', 13)}Tetapkan Root Parent</button></div>${flash}<div class="card p-0" style="overflow:hidden"><div class="table-container"><table class="table dtable"><thead><tr><th>Site</th><th>Root Parent</th><th>Tipe</th><th>IP Address</th><th>Node Discovery</th><th>Ditetapkan</th><th style="text-align:right">Aksi</th></tr></thead><tbody>${bodyRows}${emptyRow}</tbody></table></div></div><div style="font-size:11px;color:var(--text-300);margin-top:8px">Satu site satu root parent. Root parent bisa diganti lewat <b>Edit</b>, tapi tidak bisa dihapus.</div></div>`;
  }

  // ---- Root Parent wizard modal ----
  function wizState(d) {
    var w = st.rpWizard;
    if (!w) return null;
    var rows = rpRows(d);
    var row = rows.find(function (r) { return r.name === w.site; }) || null;
    var saran = w.site ? suggestRoot(st.wanRows, w.site) : null;
    var current = row && row.root ? row.root.asset : null;
    var siteOpsi = w.edit ? rows.filter(function (r) { return r.name === w.site; }) : rows.filter(function (r) { return r.nodes.length && !r.root; });
    var grup = [];
    if (row) {
      var s = row.nodes.filter(function (n) { return saran && n.label === saran.device; });
      var kita = row.nodes.filter(function (n) { return n.registered !== false && s.indexOf(n) === -1; }).sort(urutL3);
      var luar = row.nodes.filter(function (n) { return n.registered === false && s.indexOf(n) === -1; }).sort(urutL3);
      grup = [
        { key: 'saran', title: saran ? 'Disarankan sistem · keyakinan ' + confidenceOf(saran.signals) + '%' : '', items: s },
        { key: 'kita', title: 'Perangkat terdaftar', items: kita },
        { key: 'luar', title: 'Di luar jaringan kita (tanpa padanan aset)', items: luar },
      ].filter(function (g) { return g.items.length; });
    }
    var pickNode = row ? row.nodes.find(function (n) { return n.label === w.pick; }) : null;
    return { w: w, row: row, saran: saran, current: current, siteOpsi: siteOpsi, grup: grup, pickNode: pickNode || null };
  }

  function wizBodyHtml(ws) {
    var w = ws.w;
    var label = 'display:block;font-size:11.5px;font-weight:600;color:var(--text-200);margin-bottom:6px';
    var field = 'width:100%;padding:8px 10px;font-size:12.5px;border-radius:var(--radius);border:1px solid var(--border-base);background:var(--bg-surface);color:var(--text-100)';
    var siteOpts = ws.siteOpsi.map(function (r) { return h`<option value="${r.name}"${w.site === r.name ? ' selected' : ''}>${r.name} · ${r.nodes.length} perangkat</option>`; });
    var grup = ws.grup.map(function (g) {
      return h`<optgroup label="${g.title}">${g.items.map(function (n) { return h`<option value="${n.label}"${w.pick === n.label ? ' selected' : ''}>${n.label} · ${TYPE_LABEL[n.type] || n.type} · ${n.ip || '—'}${ws.current === n.label ? ' (saat ini)' : ''}</option>`; })}</optgroup>`;
    });
    var pickDetail = '';
    var pickWarn = '';
    if (ws.pickNode) {
      var pn = ws.pickNode;
      pickDetail = h`<div style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;padding:10px 12px;font-size:11.5px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)"><span style="color:var(--text-300)">Tipe</span><span>${TYPE_LABEL[pn.type] || pn.type}</span><span style="color:var(--text-300)">IP Address</span><span style="font-family:var(--font-mono)">${pn.ip || '—'}</span><span style="color:var(--text-300)">Vendor</span><span>${pn.vendor || '—'}</span><span style="color:var(--text-300)">Status</span><span style="display:inline-flex;align-items:center;gap:6px"><span style="width:7px;height:7px;border-radius:50%;background:${statusDot[pn.status] || statusDot.unknown}"></span>${(pn.status || 'unknown').toUpperCase()}</span></div>`;
      if (pn.registered === false) {
        pickWarn = h`<div style="display:flex;gap:7px;padding:8px 12px;font-size:11px;line-height:1.5;background:var(--warn-dim);border:1px solid rgba(245,158,11,.35);border-radius:var(--radius);color:var(--text-200)">${icon('AlertTriangle', 13, { style: 'color:var(--warn);flex-shrink:0;margin-top:1px' })}<span>${w.pick} bukan aset terdaftar — biasanya perangkat sisi ISP. Root parent umumnya perangkat kita yang menghadap WAN.</span></div>`;
      }
    }
    var hintSite = w.site ? ((ws.row ? ws.row.nodes.length : 0) + ' perangkat hasil discovery di ' + w.site + '.') : 'Daftar perangkat muncul setelah site dipilih.';
    var hintSaran = (!w.edit && ws.saran && w.site && w.pick === ws.saran.device) ? ' Terisi otomatis dari saran sistem.' : '';
    return h`<div style="display:flex;flex-direction:column;gap:16px"><div><label for="rp-site" style="${label}">Pilih Site <span style="color:var(--down)">*</span></label><select class="select" id="rp-site" data-field="rp-site"${w.edit ? ' disabled' : ''} style="${field};cursor:${w.edit ? 'not-allowed' : 'pointer'};opacity:${w.edit ? '.75' : '1'}"><option value="">— pilih site —</option>${siteOpts}</select>${w.edit ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:5px">Site tidak bisa diubah saat edit.</div>` : ''}</div><div><label for="rp-root" style="${label}">Pilih Root Parent <span style="color:var(--down)">*</span></label><select class="select" id="rp-root" data-field="rp-root"${w.site ? '' : ' disabled'} style="${field};cursor:${w.site ? 'pointer' : 'not-allowed'};opacity:${w.site ? '1' : '.6'}"><option value="">${w.site ? '— pilih perangkat hasil discovery —' : 'Pilih site terlebih dahulu'}</option>${grup}</select><div style="font-size:10.5px;color:var(--text-300);margin-top:5px">${hintSite}${hintSaran}</div></div>${pickDetail}${pickWarn}</div>`;
  }

  function wizFooterHtml(ws) {
    var w = ws.w;
    var mid = (w.edit && ws.current && w.pick && w.pick !== ws.current)
      ? h`<span style="font-size:11px;color:var(--text-300);margin-right:auto;align-self:center">${ws.current} → <b style="color:var(--text-100)">${w.pick}</b></span>` : '';
    var dis = (!w.site || !w.pick || w.pick === ws.current) ? ' disabled' : '';
    return h`${mid}<button type="button" class="btn-sm-outline" data-va3-action="rp-batal">Batal</button><button type="button" class="btn-sm" data-va3-action="rp-simpan"${dis}>${icon('Check', 12)}${w.edit ? 'Simpan Perubahan' : 'Tetapkan Root Parent'}</button>`;
  }

  function refreshWizard() {
    if (!modalHandle) return;
    var d = derive();
    var ws = wizState(d);
    if (!ws) return;
    modalHandle.setBody(wizBodyHtml(ws));
    if (modalHandle.setFooter) modalHandle.setFooter(wizFooterHtml(ws));
  }

  function closeWizard() { if (modalHandle) modalHandle.close(); }

  function openWizard(d) {
    var ws = wizState(d);
    if (!ws) return;
    var w = ws.w;
    modalHandle = App.ui.modal.open({
      title: w.edit ? 'Edit Root Parent' : 'Tetapkan Root Parent', width: 520,
      body: wizBodyHtml(ws), footer: wizFooterHtml(ws),
      onAction: function (act) {
        if (act === 'rp-batal') { closeWizard(); }
        else if (act === 'rp-simpan') { simpanWizard(); }
      },
      onClose: function () { modalHandle = null; st.rpWizard = null; },
    });
    modalHandle.el.addEventListener('change', onWizardChange);
  }

  function onWizardChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    var field = c.getAttribute('data-field');
    if (!field || !st.rpWizard) return;
    if (field === 'rp-site') {
      var saran = c.value ? suggestRoot(st.wanRows, c.value) : null;
      st.rpWizard.site = c.value;
      st.rpWizard.pick = c.value ? ((saran && saran.device) || '') : '';
    } else if (field === 'rp-root') {
      st.rpWizard.pick = c.value;
    } else return;
    refreshWizard();
  }

  function simpanWizard() {
    var w = st.rpWizard;
    if (!w || !w.site || !w.pick) return;
    var d = derive();
    var ws = wizState(d);
    if (ws && w.pick === ws.current) return;
    var saran = suggestRoot(st.wanRows, w.site);
    var source = (saran && saran.device === w.pick) ? 'suggested' : 'manual';
    st.roots = setRoot(tenantId, w.site, w.pick, user, source);
    st.rpFlash = { site: w.site, label: w.pick, edit: w.edit };
    st.rpWizard = null;
    closeWizard();
    render();
  }

  // ---- render ----
  function render() {
    var d = derive();
    if (!st.siteOptsCache || st.siteOptsCache.join('|') !== d.siteOpts.join('|')) {
      // keep siteSel valid (React useEffect on siteOpts)
      if (d.siteOpts.length && (!st.siteSel || d.siteOpts.indexOf(st.siteSel) === -1)) st.siteSel = d.siteOpts[0];
      st.siteOptsCache = d.siteOpts.slice();
      d = derive();
    }
    var rightControls = '';
    if (st.pageTab === 'map') {
      var groupOpts = d.managedRows.map(function (g) { return h`<option value="${g.name}"${st.groupFilter === g.name ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; });
      var dataOpts = d.dataOnlyGroups.map(function (n) { return h`<option value="${n}"${st.groupFilter === n ? ' selected' : ''}>${n}</option>`; });
      var siteOpts = d.siteOpts.map(function (x) { return h`<option value="${x}"${st.siteSel === x ? ' selected' : ''}>${x}</option>`; });
      rightControls = h`<div style="display:flex;gap:8px;align-items:center"><select class="select w-full" aria-label="Pilih site" data-field="top-site" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12px;color:var(--text-100);cursor:pointer;font-weight:600">${siteOpts}</select>${!d.scopeGroup ? h`<select class="select w-full" aria-label="Filter grup" data-field="top-group" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12px;color:var(--text-100);cursor:pointer"><option value="all"${st.groupFilter === 'all' ? ' selected' : ''}>Semua Grup</option>${groupOpts}${dataOpts}</select>` : ''}<button type="button" class="btn-sm-outline" data-action="top-refresh">${icon('RefreshCw', 13)}Refresh</button><button type="button" class="btn-sm-outline" data-action="top-fullscreen">${icon('Maximize', 13)}Fullscreen</button></div>`;
    }
    var belumRoot = d.rootSites.filter(function (s) { return !st.roots[s] && nodesOfSite(d, s).length; }).length;
    var tabs = h`<div class="so-tabs" role="tablist" style="padding:0;margin-bottom:16px">${[['map', 'Topologi'], ['root', 'Root Parent per Site']].map(function (kl) { var on = st.pageTab === kl[0]; return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="top-page-tab" data-tab="${kl[0]}" class="so-tab${on ? ' active' : ''}" style="background:none;border:none;border-bottom:2px solid ${on ? 'var(--cyan)' : 'transparent'};font-weight:${on ? 600 : 400}">${kl[1]}${kl[0] === 'root' && belumRoot ? h`<span class="badge badge-warn" style="font-size:8.5px;margin-left:6px">${belumRoot}</span>` : ''}</button>`; })}</div>`;
    var main = st.pageTab === 'root' ? rootTabHtml(d) : mapHtml(d);
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Network Topology${st.pageTab === 'map' && st.siteSel ? ' — ' + st.siteSel : ''}</h1><div class="page-sub">Peta koneksi antar perangkat jaringan secara real-time — penemuan otomatis (LLDP/CDP)</div></div>${rightControls}</div>${tabs}${main}</div>`);
  }

  function reload() {
    return loadAll().then(function () { render(); }).catch(function () { render(); });
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    var d = derive();
    if (act === 'top-node') { pilih(t.getAttribute('data-id')); render(); }
    else if (act === 'top-close-sel') { st.selected = null; render(); }
    else if (act === 'top-dev-tab') { st.activeTab = t.getAttribute('data-tab'); render(); }
    else if (act === 'top-page-tab') { st.pageTab = t.getAttribute('data-tab'); render(); }
    else if (act === 'top-toggle-cluster') { toggleCluster(t.getAttribute('data-pid')); render(); }
    else if (act === 'top-refresh') { reload(); }
    else if (act === 'top-fullscreen') {
      var card = el.querySelector('svg');
      var host = card ? card.closest('.card') : null;
      if (host && host.requestFullscreen) host.requestFullscreen().catch(function () {});
    }
    else if (act === 'top-wan-why') { var k = t.getAttribute('data-key'); st.wanWhy = (st.wanWhy === k ? false : k); render(); }
    else if (act === 'top-wan-primary') {
      var r1 = d.wanCand.find(function (r) { return r.key === t.getAttribute('data-key'); });
      if (r1) { st.wanDec = togglePrimary(tenantId, r1, user); render(); }
    }
    else if (act === 'top-wan-decide') {
      var r2 = d.wanCand.find(function (r) { return r.key === t.getAttribute('data-key'); });
      if (r2) { st.wanDec = decide(tenantId, r2, t.getAttribute('data-dec'), user); render(); }
    }
    else if (act === 'top-set-root') {
      st.roots = setRoot(tenantId, st.siteSel, t.getAttribute('data-label'), user, 'manual');
      render();
    }
    else if (act === 'rp-mulai') { st.rpFlash = null; st.rpWizard = { site: '', pick: '', edit: false }; render(); openWizard(derive()); }
    else if (act === 'rp-ubah') {
      var s3 = t.getAttribute('data-site');
      st.rpFlash = null;
      st.rpWizard = { site: s3, pick: (st.roots[s3] && st.roots[s3].asset) || '', edit: true };
      openWizard(derive());
    }
    else if (act === 'rp-tetapkan') {
      var s4 = t.getAttribute('data-site');
      st.rpFlash = null;
      var sg = suggestRoot(st.wanRows, s4);
      st.rpWizard = { site: s4, pick: (sg && sg.device) || '', edit: false };
      openWizard(derive());
    }
    else if (act === 'rp-flash-tutup') { st.rpFlash = null; render(); }
    else if (act === 'rp-peta') {
      st.pageTab = 'map';
      var sp = t.getAttribute('data-site'), lb = t.getAttribute('data-label');
      if (d.siteOpts.indexOf(sp) !== -1) st.siteSel = sp;
      st.groupFilter = 'all';
      var found = st.NODES.find(function (n) { return n.label === lb; });
      st.selected = found ? found.id : null;
      render();
    }
  }

  function onChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    var field = c.getAttribute('data-field');
    if (!field) return;
    if (field === 'top-site') { st.siteSel = c.value; st.selected = null; st.expanded = new Set(); render(); }
    else if (field === 'top-group') { st.groupFilter = c.value; render(); }
    else if (field === 'rp-q') { st.rpQ = c.value; render(); }
  }

  function onKeydown(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-action') === 'top-node') {
      e.preventDefault();
      pilih(e.target.getAttribute('data-id'));
      render();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('input', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-field') === 'rp-q') {
      st.rpQ = e.target.value;
      render();
      var inp = el.querySelector('[data-field="rp-q"]');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (err) { /* ignore */ } }
    }
  });

  st.groups = GRP.loadGroups(tenantId);
  st.deviceIcons = ICO.loadIcons(tenantId);
  st.wanDec = loadDecisions(tenantId);
  st.roots = loadRoots(tenantId);
  st.groupFilter = 'all';

  var p = ctx.params || {};
  if (p._tab === 'root') st.pageTab = 'root';

  render();
  loadAll().then(function () { render(); }).catch(function () { render(); });

  return function cleanup() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
    if (modalHandle) { try { modalHandle.close(); } catch (e) { /* ignore */ } modalHandle = null; }
  };
});
