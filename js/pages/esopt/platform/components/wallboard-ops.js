// Wallboard ops shared — port of HEAD:src/screens/OpsWallboard.jsx (PRD Wallboard v1.0).
// Libs: lib/api.js, lib/finance.js, lib/downtime.js, lib/periode.js, lib/telegraf.js,
// lib/coldchain.js, lib/trips.js, lib/documents.js, lib/integrationHealth.js.
// Exposes window.WallboardOps.mount(el, ctx).
(function () {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  function escAttr(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

  var COL = { crit: 'var(--down)', warn: 'var(--warn)', ok: 'var(--up)', maint: '#3B82F6', unk: '#94A3B8', neutral: 'var(--text-100)' };
  var REFRESH_MS = 30000;
  var NEW_MIN = 2, RESOLVED_SHOW_MIN = 5, UNRESPONDED_MIN = 15, LATE_RISK_MIN = 15, DOC_SOON_DAYS = 30;
  var ROW_H = 42, HEAD_H = 32, FOOT_H = 28;
  var TILE_H = 84, TILE_MIN_W = 200, TILE_GAP = 10;
  var CITY_XY = {
    'Medan': [120, 90], 'Pontianak': [400, 140], 'Jakarta Pusat': [328, 232], 'Cikarang': [350, 236], 'Bandung': [362, 252],
    'Surabaya': [482, 240], 'Balikpapan': [540, 150], 'Makassar': [624, 205], 'Ambon': [690, 190], 'Jayapura': [786, 168],
  };
  var SITE_C = { down: COL.crit, warn: COL.warn, ok: COL.ok, unknown: COL.unk };
  var SITE_L = { down: 'DOWN', warn: 'GANGGUAN', ok: 'NORMAL', unknown: 'UNKNOWN' };
  var FL_GROUPS = [
    { key: 'moving', label: 'Bergerak', color: COL.ok, statuses: ['moving'] },
    { key: 'idle', label: 'Idle', color: COL.warn, statuses: ['idle'] },
    { key: 'offline', label: 'Offline', color: COL.crit, statuses: ['offline'] },
  ];

  function minsFrom(iso) {
    if (!iso) return null;
    var t = (Date.now() - new Date(String(iso).replace(' ', 'T')).getTime()) / 60000;
    return isNaN(t) ? null : t;
  }
  function fmtDur(min) {
    if (min == null || isNaN(min)) return '—';
    if (min < 1) return '<1m';
    if (min < 60) return Math.round(min) + 'm';
    var hh = Math.floor(min / 60);
    if (hh < 24) return hh + 'j ' + String(Math.round(min % 60)).padStart(2, '0') + 'm';
    return Math.floor(hh / 24) + ' hari ' + (hh % 24) + 'j';
  }
  function fmtClock(iso) {
    if (!iso) return '—';
    var d = new Date(String(iso).replace(' ', 'T'));
    var hm = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? hm : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ' ' + hm;
  }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function isGateway(d) { return /router|firewall/i.test(d.type || '') || /WAN|CORE|VSAT|RTR|FW-/i.test(d.name || ''); }
  function groupOf(st) {
    for (var i = 0; i < FL_GROUPS.length; i++) if (FL_GROUPS[i].statuses.indexOf(st) !== -1) return FL_GROUPS[i];
    return null;
  }
  function xyOf(name, i) {
    var p = CITY_XY[name];
    if (p) return p;
    i = i || 0;
    return [200 + ((i * 97) % 500), 120 + ((i * 53) % 160)];
  }
  var sevRank = function (s) { var m = { critical: 0, warning: 1, info: 2 }; return s in m ? m[s] : 9; };
  var METRIC_LABEL = { device_unreachable: 'Tidak merespons', cpu_utilization: 'CPU', memory_usage_percent: 'Memori', disk_usage_percent: 'Disk', interface_status: 'Interface', bgp_peer_state: 'BGP peer' };
  function alertMsg(a) { return [METRIC_LABEL[a.metric] || a.metric, a.metric_row, a.value && a.value !== 'DOWN' ? a.value : null].filter(Boolean).join(' '); }

  function mount(el, ctx) {
    if (el.firstElementChild && el.firstElementChild.classList && el.firstElementChild.classList.contains('noc-layout')) {
      if (window.WallboardOps._teardown) { try { window.WallboardOps._teardown(); } catch (e) {} window.WallboardOps._teardown = null; }
    }
    var tenantId = ctx.tenantId || null;
    var module = (ctx.route && ctx.route.module) || 'all';
    var API = null, FIN = null, DT = null, PER = null, TEL = null, CC = null, TRIPS = null, DOCS = null, IH = null;
    var st = {
      view: module, tv: false, rotate: false,
      d: { assets: [], vehicles: [], alerts: [], sites: [], sla: [], mws: [], ints: [], tickets: [], drivers: [], downtime: [] },
      local: { agents: [], cmps: [], excs: [], trips: [], vdocs: {} },
      loadedAt: null, online: true, disposed: false,
      clockTimer: null, refreshTimer: null, rotateTimer: null,
      ros: [], box: new Map(),
    };
    var loadSeq = 0;

    function loadLibs() {
      return App.lib('lib/api.js').then(function (m) { API = m; return App.lib('lib/finance.js'); })
        .then(function (m) { FIN = m; return App.lib('lib/downtime.js'); })
        .then(function (m) { DT = m; return App.lib('lib/periode.js'); })
        .then(function (m) { PER = m; return App.lib('lib/telegraf.js'); })
        .then(function (m) { TEL = m; return App.lib('lib/coldchain.js'); })
        .then(function (m) { CC = m; return App.lib('lib/trips.js'); })
        .then(function (m) { TRIPS = m; return App.lib('lib/documents.js'); })
        .then(function (m) { DOCS = m; return App.lib('lib/integrationHealth.js'); })
        .then(function (m) { IH = m; });
    }
    function load() {
      if (!tenantId || st.disposed) return;
      var seq = ++loadSeq;
      function safe(p) { return Promise.resolve(p).then(function (x) { return x || []; }).catch(function () { return null; }); }
      Promise.all([
        safe(API.Assets.list(tenantId)), safe(API.Vehicles.list(tenantId)), safe(API.DeviceAlerts.list(tenantId)),
        safe(API.Sites.list(tenantId)), safe(API.SlaContracts.list(tenantId)), safe(API.Maintenance.list(tenantId)),
        safe(API.Integrations.list(tenantId)), safe(API.Tickets.list(tenantId)), safe(API.Drivers.list(tenantId)), safe(API.DowntimeEvents.list(tenantId)),
      ]).then(function (r) {
        if (st.disposed || seq !== loadSeq) return;
        var ok = r[0] !== null;
        st.online = ok;
        if (!ok) { render(); return; }
        st.d = { assets: r[0], vehicles: r[1] || [], alerts: r[2] || [], sites: r[3] || [], sla: r[4] || [], mws: r[5] || [], ints: r[6] || [], tickets: r[7] || [], drivers: r[8] || [], downtime: r[9] || [] };
        st.local = { agents: TEL.loadAgents(tenantId), cmps: CC.loadCompartments(tenantId), excs: CC.loadExcursions(tenantId), trips: TRIPS.loadTrips(tenantId), vdocs: DOCS.loadAll(tenantId, 'vehicle') };
        st.loadedAt = Date.now();
        render();
      });
    }

    function vm() {
      var now = Date.now();
      var d = st.d, local = st.local;
      function inWindow(m) { return new Date(m.from_ts).getTime() <= now && now <= new Date(m.to_ts).getTime(); }
      var itMW = d.mws.filter(function (m) { return String(m.module).toUpperCase() === 'IT' && inWindow(m); });
      var fleetMW = d.mws.filter(function (m) { return String(m.module).toUpperCase() === 'FLEET' && inWindow(m); });
      function inItMW(code) { return code && itMW.some(function (m) { return m.target_code === code; }); }
      var liveAlerts = d.alerts.filter(function (a) { return a.status === 'firing' || a.status === 'ack'; });
      var suppressed = liveAlerts.filter(function (a) { return inItMW(a.asset_code); });
      var itAlerts = liveAlerts.filter(function (a) { return !inItMW(a.asset_code); });
      var recentResolved = d.alerts.filter(function (a) { return a.status === 'resolved' && !a.planned && minsFrom(a.resolved_at) != null && minsFrom(a.resolved_at) <= RESOLVED_SHOW_MIN; });
      function ticketFor(name) { return name && d.tickets.find(function (t) { return t.status !== 'Closed' && t.status !== 'Resolved' && (t.asset === name || String(t.title || '').includes(name)); }); }
      var deviceMap = new Map();
      d.assets.filter(function (a) { return a.status !== 'discovered'; }).forEach(function (a) {
        deviceMap.set(a.name || a.code, { name: a.name || a.code, code: a.code, type: a.type, site: a.site || 'Tanpa site', crit: a.criticality || (isGateway(a) ? 'Tinggi' : 'Normal'), raw: a.status });
      });
      liveAlerts.forEach(function (al) {
        if (al.device && !deviceMap.has(al.device)) deviceMap.set(al.device, { name: al.device, code: al.asset_code, type: /WAN|VSAT/.test(al.device) ? 'Router' : '—', site: al.site || 'Tanpa site', crit: '—', raw: null });
      });
      var devices = Array.from(deviceMap.values()).map(function (dv) {
        var mine = liveAlerts.filter(function (a) { return a.device === dv.name; });
        var unreachable = mine.find(function (a) { return a.metric === 'device_unreachable'; });
        var ag = TEL.agentForAsset({ code: dv.code, site: dv.site }, local.agents);
        var s = 'up', since = null, note = null;
        if (inItMW(dv.code)) { s = 'maint'; note = 'Jendela maintenance'; }
        else if (ag && ag.status !== 'online') { s = 'unknown'; note = 'Kolektor ' + ag.name + ' tidak mengirim data'; }
        else if (unreachable || dv.raw === 'down') { s = 'down'; since = (unreachable && unreachable.started_at) || null; }
        else if (mine.length) s = 'warn';
        return Object.assign({}, dv, { st: s, since: since, note: note, ticket: ticketFor(dv.name) });
      });
      var links = itAlerts.filter(function (a) { return a.metric === 'interface_status'; }).map(function (a) {
        return { name: a.device + ' · ' + (a.metric_row || 'link'), type: 'Link', site: a.site, crit: '—', st: 'down', since: a.started_at, ticket: ticketFor(a.device) };
      });
      var downDevices = devices.filter(function (x) { return x.st === 'down'; });
      var unknownDevices = devices.filter(function (x) { return x.st === 'unknown'; });
      var monitored = devices.filter(function (x) { return x.st !== 'maint'; });
      var siteNames = Array.from(new Set(d.sites.filter(function (s) { return s.active !== false; }).map(function (s) { return s.name; }).concat(devices.map(function (x) { return x.site; }))));
      var sites = siteNames.map(function (name) {
        var ds = devices.filter(function (x) { return x.site === name; });
        var cnt = { up: 0, warn: 0, down: 0, maint: 0, unknown: 0 };
        ds.forEach(function (x) { cnt[x.st]++; });
        var alertsHere = itAlerts.filter(function (a) { return a.site === name; }).length;
        var s = 'ok';
        if (ds.length && cnt.unknown === ds.length) s = 'unknown';
        else if (ds.some(function (x) { return x.st === 'down' && isGateway(x); })) s = 'down';
        else if (cnt.down || alertsHere) s = 'warn';
        var elapsed = Math.max(1, (now - new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()) / 60000);
        var countedHere = ds.filter(function (x) { return x.st !== 'maint' && x.st !== 'unknown'; });
        var downMin = countedHere.filter(function (x) { return x.st === 'down'; }).reduce(function (n, x) { return n + Math.min(elapsed, x.since ? minsFrom(x.since) : elapsed); }, 0);
        var avail = countedHere.length ? (1 - downMin / (countedHere.length * elapsed)) * 100 : null;
        return { name: name, st: s, cnt: cnt, total: ds.length, alerts: alertsHere, avail: avail };
      }).sort(function (a, b) {
        return (['down', 'warn', 'unknown', 'ok'].indexOf(a.st) - ['down', 'warn', 'unknown', 'ok'].indexOf(b.st))
          || (b.cnt.down - a.cnt.down) || (b.alerts - a.alerts) || ((a.avail == null ? 101 : a.avail) - (b.avail == null ? 101 : b.avail));
      });
      var sitesHit = sites.filter(function (s) { return s.st === 'down' || s.st === 'warn'; });
      var dayStart = new Date(new Date(now).setHours(0, 0, 0, 0)).getTime();
      var elapsedToday = Math.max(1, (now - dayStart) / 60000);
      var counted = devices.filter(function (x) { return x.st !== 'maint' && x.st !== 'unknown'; });
      var downToday = counted.filter(function (x) { return x.st === 'down'; }).reduce(function (n, x) { return n + Math.min(elapsedToday, x.since ? minsFrom(x.since) : elapsedToday); }, 0)
        + d.alerts.filter(function (a) { return a.status === 'resolved' && !a.planned && a.metric === 'device_unreachable' && new Date(a.resolved_at).getTime() > dayStart; })
          .reduce(function (n, a) { return n + (new Date(a.resolved_at).getTime() - Math.max(dayStart, new Date(a.started_at).getTime())) / 60000; }, 0);
      var availToday = counted.length ? (1 - downToday / (counted.length * elapsedToday)) * 100 : null;
      var availTarget = ((d.sla.find(function (s) { return /availability/i.test(s.service); }) || d.sla[0] || {}).target_pct) != null ? ((d.sla.find(function (s) { return /availability/i.test(s.service); }) || d.sla[0] || {}).target_pct) : 99.5;
      var slaAsOf = PER.asOfPeriod(PER.getPeriode());
      var slaDowntime = DT.mergeDowntime(d.downtime, DT.downtimeFromAlerts(d.alerts, slaAsOf));
      var slaCalc = d.sla.map(function (s) {
        var c = FIN.withSlaFacts(s, slaDowntime, slaAsOf, d.mws);
        return Object.assign({}, c, { projected: FIN.slaProjected(c, slaAsOf) });
      });
      var slaAtRisk = slaCalc.filter(function (c) { return FIN.slaRisk(c, slaAsOf) !== 'ok'; });
      var slaGap = slaAtRisk.reduce(function (m, c) { return Math.max(m, Number(c.target_pct) - Number(c.projected)); }, 0);
      var discoveredCount = d.assets.filter(function (a) { return a.status === 'discovered'; }).length;
      var ipCount = d.assets.reduce(function (m, a) { if (a.ip) m.set(a.ip, (m.get(a.ip) || 0) + 1); return m; }, new Map());
      var ipConflicts = Array.from(ipCount.values()).filter(function (n) { return n > 1; }).length;
      function sevCount(sev) { return itAlerts.filter(function (a) { return a.severity === sev; }).length; }
      var itCrit = sevCount('critical'), itWarn = sevCount('warning'), itInfo = sevCount('info');
      var weekStart = now - 7 * 86400000;
      var topMap = new Map();
      d.alerts.filter(function (a) { return !a.planned && (a.metric === 'device_unreachable' || a.metric === 'interface_status'); }).forEach(function (a) {
        var s = Math.max(weekStart, new Date(a.started_at).getTime());
        var e = a.resolved_at ? new Date(a.resolved_at).getTime() : now;
        if (e <= s) return;
        var key = a.metric === 'interface_status' ? a.device + ' · ' + (a.metric_row || 'link') : a.device;
        var cur = topMap.get(key) || { name: key, site: a.site, min: 0, events: 0 };
        cur.min += (e - s) / 60000; cur.events++;
        topMap.set(key, cur);
      });
      var topDowntime = Array.from(topMap.values()).sort(function (a, b) { return b.min - a.min; }).slice(0, 5);
      var itBanner = itCrit ? 'crit' : (itWarn || downDevices.length || links.length) ? 'warn' : 'ok';

      var today = ymd(new Date(now));
      var trips = local.trips.filter(function (t) { return t.status !== 'cancelled'; });
      var activeTrips = trips.filter(function (t) { return t.status === 'in_transit'; });
      function tripOf(v) { return activeTrips.find(function (t) { return t.plate === v.plate; }); }
      var vehicles = d.vehicles.map(function (v) {
        var s = v.status || 'offline';
        return Object.assign({}, v, { st: s, group: groupOf(s), noSignal: s === 'offline', trip: tripOf(v) });
      });
      var vByPlate = new Map(vehicles.map(function (v) { return [v.plate, v]; }));
      var vByCode = new Map(vehicles.map(function (v) { return [v.code, v]; }));
      var groupCount = {};
      FL_GROUPS.forEach(function (g) { groupCount[g.key] = vehicles.filter(function (v) { return v.group && v.group.key === g.key; }).length; });
      var tripRows = activeTrips.map(function (t) {
        var toArrive = -minsFrom(t.arrive);
        var state = toArrive < 0 ? 'late' : toArrive <= LATE_RISK_MIN ? 'risk' : 'ontime';
        return Object.assign({}, t, { state: state, lateMin: toArrive < 0 ? -toArrive : 0 });
      });
      var lateTrips = tripRows.filter(function (t) { return t.state === 'late'; });
      var dispatch = trips.filter(function (t) { return t.status === 'scheduled' && String(t.depart).slice(0, 10) <= today; }).map(function (t) {
        var v = vByPlate.get(t.plate);
        var missing = [];
        if (!t.plate) missing.push('Kendaraan');
        else if (v && fleetMW.some(function (m) { return m.target_code === v.code; })) missing.push('Kendaraan sedang perawatan');
        else if (v && v.engine_status === 'DTC') missing.push('Kendaraan bermasalah (DTC)');
        else if (v && v.group && v.group.key === 'offline') missing.push('Kendaraan offline');
        if (!t.driver) missing.push('Driver');
        return Object.assign({}, t, { missing: missing, overdue: minsFrom(t.depart) > 0 });
      }).filter(function (t) { return t.missing.length; });
      var cmps = local.cmps.filter(function (c) { return c.active; });
      var cmpRows = cmps.map(function (c) {
        var v = vByCode.get(c.vehicle);
        var s = CC.statusOf(c);
        var exc = local.excs.find(function (e) { return e.compartment === c.code && e.status === 'open'; });
        var door = s === 'stale' ? 'SENSOR_OFFLINE' : !c.door_mac ? 'UNKNOWN' : String(c.door || 'unknown').toUpperCase();
        return Object.assign({}, c, { v: v, st: s, door: door, excMin: exc ? (exc.duration_min != null ? exc.duration_min : minsFrom(exc.start)) : null });
      });
      var ccOut = cmpRows.filter(function (c) { return c.st === 'excursion'; });
      var ccDoor = cmpRows.filter(function (c) { return c.door === 'OPEN'; });
      var ccStale = cmpRows.filter(function (c) { return c.st === 'stale'; });
      var ccIn = cmpRows.filter(function (c) { return c.st === 'ok' || c.st === 'warn'; });
      function fleetTicket(plate) { return plate && d.tickets.find(function (t) { return t.module === 'Fleet' && t.status !== 'Closed' && String(t.title || '').includes(plate); }); }
      var exceptions = vehicles.filter(function (v) { return v.engine_status === 'DTC'; }).map(function (v) { return { sev: 'critical', type: 'Kerusakan', detail: 'Kode gangguan mesin (DTC)', v: v, since: null }; })
        .concat(ccDoor.filter(function (c) { return c.v && c.v.group && c.v.group.key === 'moving'; }).map(function (c) { return { sev: 'critical', type: 'Pintu dibuka tanpa izin', detail: c.name + ' terbuka saat perjalanan', v: c.v, since: null }; }))
        .concat(ccOut.map(function (c) { return { sev: 'critical', type: 'Suhu di luar rentang', detail: c.temp + '°C (rentang ' + c.min + '–' + c.max + '°C)', v: c.v, sinceMin: c.excMin }; }))
        .concat(lateTrips.map(function (t) { return { sev: 'warning', type: 'Keterlambatan', detail: t.code + ' ' + t.route_from + ' → ' + t.route_to, v: vByPlate.get(t.plate) || { plate: t.plate, driver: t.driver }, sinceMin: t.lateMin }; }))
        .concat(vehicles.filter(function (v) { return v.noSignal; }).map(function (v) { return { sev: 'warning', type: 'Tanpa sinyal', detail: 'Posisi tidak diperbarui', v: v, since: null }; }))
        .concat(vehicles.filter(function (v) { return v.engine_status === 'WARN' && !v.noSignal; }).map(function (v) { return { sev: 'warning', type: 'Peringatan mesin', detail: 'Indikator mesin perlu dicek', v: v, since: null }; }));
      exceptions = exceptions.map(function (e) {
        return Object.assign({}, e, { ticket: fleetTicket(e.v && e.v.plate), durMin: e.sinceMin != null ? e.sinceMin : (e.since ? minsFrom(e.since) : null) });
      }).sort(function (a, b) { return a.sev === b.sev ? ((b.durMin == null ? -1 : b.durMin) - (a.durMin == null ? -1 : a.durMin)) : a.sev === 'critical' ? -1 : 1; });
      var docRows = [];
      Object.keys(local.vdocs || {}).forEach(function (code) {
        (local.vdocs[code] || []).filter(function (x) { return x.expiry; }).forEach(function (x) {
          docRows.push({ who: (vByCode.get(code) && vByCode.get(code).plate) || code, type: x.type, expiry: x.expiry });
        });
      });
      d.drivers.filter(function (r) { return r.sim_expiry && r.master_status !== 'Nonaktif'; }).forEach(function (r) {
        docRows.push({ who: r.name, type: 'SIM', expiry: r.sim_expiry });
      });
      docRows = docRows.map(function (x) { return Object.assign({}, x, { days: Math.floor((new Date(x.expiry).getTime() - now) / 86400000) }); });
      var docExpired = docRows.filter(function (x) { return x.days < 0; });
      var docSoon = docRows.filter(function (x) { return x.days >= 0 && x.days <= DOC_SOON_DAYS; });
      var fleetBanner = exceptions.some(function (e) { return e.sev === 'critical'; }) ? 'crit' : exceptions.length ? 'warn' : 'ok';

      var intRows = d.ints.filter(function (i) { return i.enabled !== false; }).map(function (i) { return Object.assign({}, i, { hs: IH.statusOf(i) }); });
      function badInts(dom) { return intRows.filter(function (i) { return (i.domain === dom || i.domain === 'Lintas domain') && (i.hs === 'failed' || i.hs === 'alert'); }); }
      var agentsDown = local.agents.filter(function (a) { return a.status !== 'online'; });
      var telemFailed = intRows.find(function (i) { return i.domain === 'Fleet' && i.category === 'Telematika' && i.hs === 'failed'; });
      var staleIT = badInts('IT').map(function (i) { return i.name + ' (' + (i.hs === 'failed' ? 'Gagal' : 'Alert') + ')'; }).concat(agentsDown.map(function (a) { return a.name + ' offline'; }));
      var staleFL = badInts('Fleet').map(function (i) { return i.name + ' (' + (i.hs === 'failed' ? 'Gagal' : 'Alert') + ')'; }).concat(ccStale.map(function (c) { return 'sensor ' + ((c.v && c.v.plate) || c.vehicle) + ' diam'; }));

      var rank = { ok: 0, warn: 1, crit: 2 };
      var view = st.view;
      var bannerKey = view === 'it' ? itBanner : view === 'fleet' ? fleetBanner : (rank[itBanner] >= rank[fleetBanner] ? itBanner : fleetBanner);
      var allCrit = itCrit + exceptions.filter(function (e) { return e.sev === 'critical'; }).length;
      var cause = view === 'it'
        ? [itCrit && itCrit + ' alert Critical', itWarn && itWarn + ' Warning', downDevices.length && downDevices.length + ' perangkat down'].filter(Boolean)
        : view === 'fleet'
          ? [exceptions.filter(function (e) { return e.sev === 'critical'; }).length && exceptions.filter(function (e) { return e.sev === 'critical'; }).length + ' exception Critical', exceptions.filter(function (e) { return e.sev === 'warning'; }).length && exceptions.filter(function (e) { return e.sev === 'warning'; }).length + ' Warning', groupCount.offline && groupCount.offline + ' kendaraan offline'].filter(Boolean)
          : [allCrit && allCrit + ' Critical lintas domain', downDevices.length && downDevices.length + ' perangkat down', groupCount.offline && groupCount.offline + ' kendaraan offline'].filter(Boolean);
      var staleNow = view === 'it' ? staleIT : view === 'fleet' ? staleFL : staleIT.concat(staleFL);
      var tickerIT = itAlerts.map(function (a) { return { sev: a.severity, msg: [a.device, a.metric_row, a.value, a.site].filter(Boolean).join(' — ') }; });
      var tickerFL = exceptions.map(function (e) { return { sev: e.sev, msg: [(e.v && e.v.plate), e.type, e.detail].filter(Boolean).join(' — ') }; });
      var ticker = view === 'it' ? tickerIT : view === 'fleet' ? tickerFL : tickerIT.filter(function (t) { return t.sev === 'critical'; }).concat(tickerFL.filter(function (t) { return t.sev === 'critical'; })).concat(tickerIT.filter(function (t) { return t.sev !== 'critical'; })).concat(tickerFL.filter(function (t) { return t.sev !== 'critical'; }));
      var title = view === 'it' ? 'IT Infrastructure Wallboard' : view === 'fleet' ? 'Fleet & Vehicle Wallboard' : 'NOC Wallboard';
      return {
        now: now, itAlerts: itAlerts, suppressed: suppressed, recentResolved: recentResolved, ticketFor: ticketFor,
        devices: devices, links: links, downDevices: downDevices, unknownDevices: unknownDevices, monitored: monitored,
        sites: sites, sitesHit: sitesHit, availToday: availToday, availTarget: availTarget,
        slaAtRisk: slaAtRisk, slaGap: slaGap, discovered: discoveredCount, ipConflicts: ipConflicts,
        itCrit: itCrit, itWarn: itWarn, itInfo: itInfo, topDowntime: topDowntime, itBanner: itBanner,
        vehicles: vehicles, groupCount: groupCount, tripRows: tripRows, lateTrips: lateTrips, dispatch: dispatch,
        cmpRows: cmpRows, ccOut: ccOut, ccDoor: ccDoor, ccStale: ccStale, ccIn: ccIn,
        exceptions: exceptions, docExpired: docExpired, docSoon: docSoon, fleetBanner: fleetBanner,
        telemFailed: telemFailed, bannerKey: bannerKey, cause: cause, staleNow: staleNow, ticker: ticker, title: title,
      };
    }

    function drillHtml(navId) { return st.tv ? '' : ' data-action="wallboard-drill" data-nav="' + escAttr(navId) + '"'; }
    function sevHtml(s) {
      var c = s === 'critical' ? COL.crit : s === 'warning' ? COL.warn : 'var(--cyan)';
      return h`<span style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:11.5px;font-weight:800;letter-spacing:.05em;color:#fff;background:${c}">${s === 'critical' ? 'CRIT' : s === 'warning' ? 'WARN' : 'INFO'}</span>`;
    }
    function handlingHtml(a) {
      if (a.acked_by) return h`<span style="color:var(--text-200)">Ditangani ${a.acked_by}</span>`;
      var late = a.severity === 'critical' && minsFrom(a.started_at) > UNRESPONDED_MIN;
      return h`<span style="color:${late ? COL.crit : COL.warn};font-weight:700">${late ? 'Belum direspons' : 'Belum ditangani'}</span>`;
    }
    function kpiHtml(o) {
      var c = o.tone ? COL[o.tone] : COL.neutral;
      var titleAttr = o.title ? ' title="' + escAttr(o.title) + '"' : '';
      return h`<div ${App.raw(drillHtml(o.nav))} title="${escAttr(o.title || '')}"${titleAttr ? App.raw(titleAttr) : ''} style="background:var(--bg-surface);border:1px solid var(--border-base);border-top:3px solid ${o.tone ? c : 'var(--border-base)'};border-radius:8px;padding:12px 14px;cursor:${o.nav && !st.tv ? 'pointer' : 'default'};min-width:0">
        <div style="font-family:var(--font-mono);font-size:12.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${o.label}</div>
        <div style="display:flex;align-items:baseline;gap:6px;margin:6px 0 4px">
          <span style="font-family:var(--font-display);font-size:clamp(26px, 2.1vw, 44px);font-weight:800;color:${c};line-height:1;white-space:nowrap">${o.value}</span>
          ${o.unit ? h`<span style="font-size:14px;color:var(--text-300);white-space:nowrap">${o.unit}</span>` : ''}
        </div>
        <div style="font-size:13.5px;color:var(--text-300);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${o.sub}</div>
      </div>`;
    }
    function domainStripHtml(name, status, crit, warn2, main, mainLabel, viewKey) {
      var c = status === 'crit' ? COL.crit : status === 'warn' ? COL.warn : COL.ok;
      return h`<div ${App.raw(st.tv ? '' : 'data-action="wallboard-view" data-view="' + escAttr(viewKey) + '"')} style="display:flex;align-items:center;gap:16px;background:var(--bg-surface);border:1px solid var(--border-base);border-left:6px solid ${c};border-radius:8px;padding:14px 18px;cursor:${st.tv ? 'default' : 'pointer'}">
        <div style="min-width:0">
          <div style="font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--text-100)">${name}</div>
          <div style="font-family:var(--font-mono);font-size:11px;font-weight:800;color:${c};letter-spacing:.08em">${status === 'crit' ? 'KRITIS' : status === 'warn' ? 'GANGGUAN' : 'NORMAL'}</div>
        </div>
        <div style="display:flex;gap:18px;margin-left:auto">
          ${[[crit, 'Critical', crit ? COL.crit : COL.neutral], [warn2, 'Warning', warn2 ? COL.warn : COL.neutral], [main, mainLabel, 'var(--text-100)']].map(function (b) {
            return h`<div style="text-align:center"><div style="font-family:var(--font-display);font-size:34px;font-weight:800;color:${b[2]};line-height:1">${b[0]}</div><div style="font-size:13px;color:var(--text-300);margin-top:4px;white-space:nowrap">${b[1]}</div></div>`;
          })}
        </div>
      </div>`;
    }
    function panelHtml(o) {
      var age = o.ageSec != null ? h`<div style="margin-left:auto;font-size:10.5px;color:var(--text-300);white-space:nowrap">${o.ageSec < 60 ? o.ageSec + ' dtk lalu' : Math.round(o.ageSec / 60) + ' mnt lalu'}</div>` : '';
      return h`<div style="${o.span ? 'grid-row:span ' + o.span + ';' : ''}background:var(--bg-surface);border:1px solid var(--border-base);border-radius:8px;padding:10px 14px;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:8px;opacity:${o.dim ? 0.55 : 1};filter:${o.dim ? 'grayscale(1)' : 'none'}">
        <div style="display:flex;align-items:baseline;gap:8px;flex-shrink:0">
          <div style="font-family:var(--font-mono);font-size:14px;font-weight:700;color:var(--text-100);text-transform:uppercase;letter-spacing:.08em;white-space:nowrap">${o.title}</div>
          ${o.sub ? h`<div style="font-size:13px;color:${o.dim ? COL.crit : 'var(--text-300)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${o.sub}</div>` : ''}
          ${age}
        </div>
        <div style="flex:1;min-height:0;display:flex;flex-direction:column">${o.body}</div>
      </div>`;
    }
    function tableHtml(id, cols, rows, empty, widths, more, noMore) {
      var box = st.box.get(id) || { w: 0, h: 0 };
      var fit = Math.floor((box.h - HEAD_H) / ROW_H);
      if (rows.length > fit && !noMore) fit = Math.floor((box.h - HEAD_H - FOOT_H) / ROW_H);
      var shown = box.h ? rows.slice(0, Math.max(0, fit)) : rows.slice(0, 4);
      var hidden = rows.length - shown.length;
      if (!rows.length) {
        return h`<div data-wallboard-box="${escAttr(id)}" style="flex:1;min-height:0;overflow:hidden"><div style="padding:10px 4px;font-size:13px;color:var(--text-300);display:flex;align-items:center;gap:6px">${icon('CheckCircle', 15, { style: 'color:' + COL.ok })}${empty}</div></div>`;
      }
      return h`<div data-wallboard-box="${escAttr(id)}" style="flex:1;min-height:0;overflow:hidden">
        <div class="table-container"><table class="table" style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:15px">
          ${widths ? h`<colgroup>${widths.map(function (w) { return h`<col style="width:${w}%">`; })}</colgroup>` : ''}
          <thead><tr style="height:${HEAD_H}px">${cols.map(function (c) { return h`<th style="text-align:left;padding:0 8px;font-size:12px;font-weight:600;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid var(--border-base);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c}</th>`; })}</tr></thead>
          <tbody>
            ${shown.map(function (r) {
              return h`<tr data-action="${escAttr(r.onClick ? 'wallboard-drill' : '')}" ${r.onClick ? App.raw('data-nav="' + escAttr(r.onClick) + '"') : ''} ${r.title ? App.raw('title="' + escAttr(r.title) + '"') : ''} style="height:${ROW_H}px;cursor:${r.onClick ? 'pointer' : 'default'};opacity:${r.resolved ? 0.5 : 1};text-decoration:${r.resolved ? 'line-through' : 'none'};animation:${r.isNew ? 'blink 1.2s infinite' : 'none'}">
                ${r.cells.map(function (c) { return h`<td style="padding:0 8px;border-bottom:1px solid var(--border-dim);color:var(--text-200);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c}</td>`; })}
              </tr>`;
            })}
          </tbody>
        </table></div>
        ${hidden > 0 && !noMore ? h`<div style="height:${FOOT_H}px;display:flex;align-items:center;font-size:13.5px;font-weight:600;color:var(--text-300);padding-left:8px">+${hidden} lainnya${more ? ' · ' + more : ''}</div>` : ''}
      </div>`;
    }
    function siteGridHtml(v) {
      var box = st.box.get('site-grid') || { w: 0, h: 0 };
      var cols = Math.max(1, Math.floor((box.w + TILE_GAP) / (TILE_MIN_W + TILE_GAP)));
      var cap = Math.max(1, cols * Math.max(1, Math.floor((box.h + TILE_GAP) / (TILE_H + TILE_GAP))));
      var problem = v.sites.filter(function (s) { return s.st !== 'ok'; });
      var normal = v.sites.filter(function (s) { return s.st === 'ok'; });
      var needSummary = normal.length > 0 || problem.length > cap;
      var room = box.h ? (needSummary ? cap - 1 : cap) : 6;
      var shown = problem.slice(0, Math.max(0, room));
      var rest = problem.slice(shown.length);
      function restLine() {
        if (!rest.length) return 'dari ' + v.sites.length + ' site';
        return '+' + rest.length + ' bermasalah tidak tampil: ' + ['down', 'warn', 'unknown'].map(function (k) {
          var n = rest.filter(function (s) { return s.st === k; }).length;
          return n ? n + ' ' + SITE_L[k].toLowerCase() : null;
        }).filter(Boolean).join(' · ');
      }
      return h`<div data-wallboard-box="site-grid" style="flex:1;min-height:0;overflow:hidden;display:grid;grid-template-columns:repeat(${cols}, minmax(0,1fr));grid-auto-rows:${TILE_H}px;gap:${TILE_GAP}px;align-content:start">
        ${shown.map(function (s) {
          var c = SITE_C[s.st];
          var parts = [['down', s.cnt.down, COL.crit], ['warn', s.cnt.warn, COL.warn], ['unknown', s.cnt.unknown, COL.unk], ['maint', s.cnt.maint, COL.maint]].filter(function (p) { return p[1]; });
          return h`<div ${App.raw(drillHtml('sites'))} title="${escAttr(s.name + ' · ' + s.cnt.up + ' up · ' + s.cnt.warn + ' warning · ' + s.cnt.down + ' down · ' + s.cnt.maint + ' maintenance · ' + s.cnt.unknown + ' unknown')}" style="border:1px solid var(--border-base);border-left:5px solid ${c};border-radius:7px;padding:7px 10px;background:var(--bg-overlay);cursor:${st.tv ? 'default' : 'pointer'};min-width:0;display:flex;flex-direction:column;justify-content:space-between">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px">
              <b style="font-size:17px;color:var(--text-100);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s.name}</b>
              <span style="font-family:var(--font-mono);font-size:11.5px;font-weight:800;color:${c}">${SITE_L[s.st]}</span>
            </div>
            <div style="display:flex;align-items:baseline;gap:10px;font-size:14px;color:var(--text-300);white-space:nowrap;overflow:hidden">
              <span><b style="color:var(--text-200)">${s.cnt.up}</b>/${s.total} up</span>
              ${parts.map(function (p) { return h`<span style="color:${p[2]};font-weight:700">${p[1]} ${p[0] === 'unknown' ? 'unk' : p[0]}</span>`; })}
              <span style="margin-left:auto">${s.avail == null ? '—' : s.avail.toFixed(1) + '%'}</span>
            </div>
          </div>`;
        })}
        ${needSummary ? h`<div ${App.raw(drillHtml('sites'))} style="border:1px solid var(--border-base);border-left:5px solid ${rest.length ? COL.warn : COL.ok};border-radius:7px;padding:7px 10px;background:var(--bg-overlay);display:flex;flex-direction:column;justify-content:space-between;min-width:0">
          <div style="display:flex;align-items:baseline;gap:6px;white-space:nowrap">
            <b style="font-family:var(--font-display);font-size:22px;color:var(--up)">${normal.length}</b>
            <span style="font-size:14px;color:var(--text-200)">site normal</span>
          </div>
          <div style="font-size:13px;color:var(--text-300);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${restLine()}</div>
        </div>` : ''}
      </div>`;
    }
    function groupBarHtml(v) {
      var counts = v.groupCount, total = v.vehicles.length;
      return h`<div>
        <div style="display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--bg-overlay);margin:2px 0 5px">
          ${FL_GROUPS.map(function (g) { return counts[g.key] ? h`<div style="width:${counts[g.key] / Math.max(1, total) * 100}%;background:${g.color}"></div>` : ''; })}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:2px 8px">
          ${FL_GROUPS.filter(function (g) { return counts[g.key]; }).map(function (g) {
            return h`<span style="white-space:nowrap"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${g.color};margin-right:3px"></span>${counts[g.key]} ${g.label.toLowerCase()}</span>`;
          })}
        </div>
      </div>`;
    }
    function miniMapHtml(o) {
      var svg = '';
      function circ(cx, cy, r, fill, stroke) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1.2"' : '') + '/>'; }
      var g = '';
      if (o.showSites) {
        g += o.sites.map(function (s, i) {
          var xy = xyOf(s.name, i); var c = SITE_C[s.st];
          return '<g>' + circ(xy[0], xy[1], 11, c, null).replace('fill="' + c + '"', 'fill="' + c + '" fill-opacity="0.18" stroke="' + c + '" stroke-width="1.5"')
            + (s.alerts > 0 ? '<text x="' + (xy[0] + 10) + '" y="' + (xy[1] - 9) + '" style="font-size:10px;font-weight:700;fill:' + c + '">' + s.alerts + '</text>' : '')
            + '<text x="' + xy[0] + '" y="' + (xy[1] + 22) + '" text-anchor="middle" style="font-size:9.5px;fill:#475569">' + escAttr(s.name) + '</text></g>';
        }).join('');
      }
      if (o.showVehicles) {
        g += o.vehicles.map(function (veh, i) {
          var base = xyOf(veh.site, i);
          var x = base[0] + ((i * 23) % 40) - 20, y = base[1] - 14 - ((i * 11) % 18);
          var c = veh.noSignal ? COL.unk : (veh.group ? veh.group.color : COL.unk);
          var title = escAttr((veh.plate || '') + ' · ' + (veh.driver || '—') + ' · ' + ((veh.group && veh.group.label) || veh.st) + (veh.noSignal ? ' · tanpa sinyal' : '') + (veh.trip ? ' · ' + veh.trip.code : ''));
          return '<g><rect x="' + (x - 5) + '" y="' + (y - 5) + '" width="10" height="10" rx="2" fill="' + c + '" stroke="#fff" stroke-width="1.2" transform="rotate(45 ' + x + ' ' + y + ')"><title>' + title + '</title></rect>'
            + ((veh.engine_status === 'DTC' || veh.noSignal) ? '<text x="' + (x + 7) + '" y="' + (y - 6) + '" style="font-size:10px;font-weight:800;fill:' + (veh.noSignal ? COL.unk : COL.crit) + '">' + (veh.noSignal ? '?' : '!') + '</text>' : '') + '</g>';
        }).join('');
      }
      svg = '<svg viewBox="40 30 790 250" preserveAspectRatio="xMidYMid meet" style="flex:1;min-height:0;width:100%;height:100%;display:block">'
        + '<path d="M 60,60 L 180,50 L 215,85 L 240,125 L 220,157 L 180,170 L 140,160 L 105,133 L 72,103 Z" fill="#D2DCEA" />'
        + '<path d="M 290,220 L 400,215 L 500,225 L 540,238 L 545,256 L 525,266 L 450,268 L 360,260 L 288,250 Z" fill="#D2DCEA" />'
        + '<path d="M 365,95 L 510,85 L 548,107 L 565,143 L 556,190 L 515,205 L 448,210 L 390,196 L 362,160 Z" fill="#D2DCEA" />'
        + '<path d="M 598,138 L 640,128 L 672,142 L 688,168 L 678,198 L 658,218 L 642,208 L 618,182 L 600,158 Z" fill="#D2DCEA" />'
        + '<path d="M 720,140 L 820,132 L 820,210 L 800,230 L 760,222 L 735,192 L 726,165 Z" fill="#D2DCEA" />'
        + g + '</svg>';
      var legend = '';
      if (o.showSites) legend += [['Normal', COL.ok], ['Gangguan', COL.warn], ['Down', COL.crit], ['Unknown', COL.unk]].map(function (e) { return '<span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + e[1] + ';margin-right:3px"></span>Site ' + e[0].toLowerCase() + '</span>'; }).join('');
      if (o.showVehicles) legend += FL_GROUPS.map(function (g) { return '<span><span style="display:inline-block;width:7px;height:7px;background:' + g.color + ';transform:rotate(45deg);margin-right:4px"></span>' + g.label + '</span>'; }).join('');
      if (o.showVehicles) legend += '<span><b style="color:' + COL.unk + '">?</b> tanpa sinyal · <b style="color:' + COL.crit + '">!</b> exception</span>';
      legend += '<span style="margin-left:auto;font-style:italic">Posisi ilustratif</span>';
      return h`<div style="flex:1;min-height:0;display:flex;flex-direction:column;position:relative;background:#EAF1F8;border-radius:7px;border:1px solid var(--border-base);overflow:hidden">
        ${App.raw(svg)}
        <div style="display:flex;flex-wrap:wrap;gap:3px 10px;padding:6px 8px;font-size:10px;color:#475569;background:rgba(255,255,255,.75)">${App.raw(legend)}</div>
      </div>`;
    }

    function render() {
      if (st.disposed || !API) return;
      var v = vm();
      var now = v.now;
      var B = {
        crit: { label: 'KRITIS', color: COL.crit, bg: 'var(--down-dim)', iconName: 'AlertTriangle' },
        warn: { label: 'GANGGUAN', color: COL.warn, bg: 'var(--warn-dim)', iconName: 'AlertTriangle' },
        ok: { label: 'NORMAL', color: COL.ok, bg: 'var(--up-dim)', iconName: 'CheckCircle' },
      }[v.bannerKey];
      var ageSec = st.loadedAt ? Math.max(0, Math.round((now - st.loadedAt) / 1000)) : null;
      var freshness = st.online ? 'Diperbarui ' + (ageSec == null ? '—' : ageSec < 60 ? ageSec + ' dtk' : fmtDur(ageSec / 60)) + ' lalu' : 'Koneksi terputus — data terakhir ' + (st.loadedAt ? new Date(st.loadedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '—');

      var body = '';
      if (st.view === 'all') {
        var critRows = v.itAlerts.filter(function (a) { return a.severity === 'critical'; }).map(function (a) {
          return { k: a.code, onClick: st.tv ? null : 'alert-center', isNew: minsFrom(a.started_at) <= NEW_MIN, handled: a.acked_by ? 1 : 0, sortMin: minsFrom(a.started_at),
            cells: ['IT', (a.device || '—') + ' · ' + (a.site || '—'), alertMsg(a), fmtDur(minsFrom(a.started_at)), handlingHtml(a), (v.ticketFor(a.device) && v.ticketFor(a.device).code) || '—'] };
        }).concat(v.exceptions.filter(function (e) { return e.sev === 'critical'; }).map(function (e, i) {
          return { k: 'fx' + i, onClick: st.tv ? null : 'fleet-registry', handled: e.ticket && e.ticket.assignee ? 1 : 0, sortMin: e.durMin != null ? e.durMin : 0,
            cells: ['Fleet', ((e.v && e.v.plate) || '—') + ' · ' + ((e.v && e.v.driver) || '—'), e.type + ' — ' + e.detail, fmtDur(e.durMin),
              (e.ticket && e.ticket.assignee) ? 'Ditangani ' + e.ticket.assignee : h`<span style="color:${COL.crit};font-weight:700">Belum ditangani</span>`, (e.ticket && e.ticket.code) || '—'] };
        })).sort(function (a, b) { return (a.handled - b.handled) || ((b.sortMin || 0) - (a.sortMin || 0)); });
        body = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;flex-shrink:0">
            ${domainStripHtml('IT Infrastructure', v.itBanner, v.itCrit, v.itWarn, v.downDevices.length + ' / ' + v.monitored.length, 'perangkat down', 'it')}
            ${domainStripHtml('Fleet & Vehicle', v.fleetBanner, v.exceptions.filter(function (e) { return e.sev === 'critical'; }).length, v.exceptions.filter(function (e) { return e.sev === 'warning'; }).length, v.groupCount.offline + ' / ' + v.vehicles.length, 'kendaraan offline', 'fleet')}
          </div>
          <div style="flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);grid-template-rows:minmax(0,1fr);grid-auto-flow:column dense;gap:12px">
            ${panelHtml({ title: 'Perlu tindakan sekarang', sub: 'Alert Critical aktif · belum ditangani di atas', ageSec: ageSec, body: tableHtml('all-crit', ['Domain', 'Objek', 'Pesan', 'Durasi', 'Penanganan', 'Tiket'], critRows, 'Tidak ada alert Critical aktif', [8, 26, 24, 12, 19, 11], 'lihat Alert Center', false) })}
            ${panelHtml({ title: 'Peta gabungan', sub: 'Site IT dan kendaraan', ageSec: ageSec, body: miniMapHtml({ sites: v.sites, vehicles: v.vehicles, showSites: true, showVehicles: true }) })}
          </div>`;
      } else if (st.view === 'it') {
        var itRows = v.itAlerts.slice().sort(function (a, b) { return sevRank(a.severity) - sevRank(b.severity) || (minsFrom(b.started_at) - minsFrom(a.started_at)); }).map(function (a) {
          return { k: a.code, onClick: st.tv ? null : 'alert-center', isNew: minsFrom(a.started_at) <= NEW_MIN,
            cells: [sevHtml(a.severity), a.device, a.site, alertMsg(a), fmtDur(minsFrom(a.started_at)), handlingHtml(a), (v.ticketFor(a.device) && v.ticketFor(a.device).code) || '—'] };
        }).concat(v.recentResolved.map(function (a) {
          return { k: a.code, resolved: true, cells: [sevHtml(a.severity), a.device, a.site, alertMsg(a), 'Selesai', '—', '—'] };
        }));
        body = h`<div style="display:grid;grid-template-columns:repeat(6, minmax(0,1fr));gap:12px;flex-shrink:0">
            ${kpiHtml({ label: 'Alert aktif', value: v.itCrit + v.itWarn + v.itInfo, tone: v.itCrit ? 'crit' : v.itWarn ? 'warn' : null, nav: 'alert-center', sub: h`<b style="color:${COL.crit}">${v.itCrit} Critical</b> · <b style="color:${COL.warn}">${v.itWarn} Warning</b> · ${v.itInfo} Info` })}
            ${kpiHtml({ label: 'Perangkat down', value: String(v.downDevices.length), unit: '/ ' + v.monitored.length, tone: v.downDevices.length ? 'crit' : null, nav: 'registry', sub: v.links.length + ' link down · ' + v.unknownDevices.length + ' Unknown · ' + v.devices.filter(function (x) { return x.st === 'maint'; }).length + ' Maintenance' })}
            ${kpiHtml({ label: 'Site terdampak', value: String(v.sitesHit.length), unit: '/ ' + v.sites.length, tone: v.sites.some(function (s) { return s.st === 'down'; }) ? 'crit' : v.sitesHit.length ? 'warn' : null, nav: 'sites', sub: v.sites.filter(function (s) { return s.st === 'down'; }).length + ' down · ' + v.sites.filter(function (s) { return s.st === 'warn'; }).length + ' gangguan · ' + v.sites.filter(function (s) { return s.st === 'unknown'; }).length + ' unknown' })}
            ${kpiHtml({ label: 'Availability hari ini', value: v.availToday == null ? '—' : v.availToday.toFixed(2) + '%', tone: v.availToday != null && v.availToday < v.availTarget ? 'warn' : null, sub: 'Target ' + v.availTarget + '% · sejak 00:00' })}
            ${kpiHtml({ label: 'Kontrak SLA berisiko', value: v.slaAtRisk.length, unit: '/ ' + st.d.sla.length, tone: v.slaAtRisk.length ? 'warn' : null, nav: 'sla-contracts', sub: v.slaAtRisk.length ? 'Selisih terbesar ' + v.slaGap.toFixed(2) + ' poin' : 'Semua proyeksi ≥ target' })}
            ${kpiHtml({ label: 'Discovery & konflik IP', value: v.discovered, tone: v.ipConflicts ? 'warn' : null, nav: 'ip-management', sub: 'kandidat menunggu review · ' + v.ipConflicts + ' konflik IP' })}
          </div>
          <div style="flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);grid-template-rows:minmax(0,1.35fr) minmax(0,1fr);grid-auto-flow:column dense;gap:12px">
            ${panelHtml({ title: 'Alert aktif', sub: v.suppressed.length ? v.suppressed.length + ' alert ditekan (maintenance)' : 'Severity tertinggi dan terlama di atas', ageSec: ageSec, span: 2, body: tableHtml('it-alerts', ['Sev', 'Perangkat', 'Site', 'Pesan', 'Durasi', 'Penanganan', 'Tiket'], itRows, 'Tidak ada alert aktif', [8, 19, 15, 17, 13, 18, 10], 'lihat Alert Center', false) })}
            ${panelHtml({ title: 'Site bermasalah', sub: 'Terburuk di atas · site normal dihitung saja', ageSec: ageSec, body: siteGridHtml(v) })}
            ${panelHtml({ title: 'Downtime teratas · 7 hari', sub: 'Di luar maintenance', body: tableHtml('it-downtime', ['Perangkat / link', 'Site', 'Total', 'Kali'], v.topDowntime.map(function (r) { return { k: r.name, cells: [r.name, r.site || '—', fmtDur(r.min), r.events] }; }), 'Tidak ada downtime 7 hari terakhir', [42, 24, 22, 12], '', true) })}
          </div>`;
      } else {
        var dispatchTitle = v.dispatch.map(function (t) { return t.code + ' · ' + t.route_to + ' · kurang ' + t.missing.join(', '); }).join('\n');
        var dispatchLongest = v.dispatch.length ? Math.max.apply(null, v.dispatch.map(function (t) { return Math.max(0, minsFrom(t.depart) || 0); })) : 0;
        body = h`<div style="display:grid;grid-template-columns:repeat(6, minmax(0,1fr));gap:12px;flex-shrink:0">
            ${kpiHtml({ label: 'Status armada', value: v.groupCount.moving, unit: '/ ' + v.vehicles.length + ' bergerak', tone: v.groupCount.offline ? 'crit' : null, nav: 'fleet-registry', sub: groupBarHtml(v) })}
            ${kpiHtml({ label: 'Trip aktif', value: v.tripRows.length, tone: v.lateTrips.length ? 'warn' : null, nav: 'fleet-trips', sub: v.tripRows.filter(function (t) { return t.state === 'ontime'; }).length + ' tepat · ' + v.tripRows.filter(function (t) { return t.state === 'risk'; }).length + ' berisiko · ' + v.lateTrips.length + ' terlambat' })}
            ${kpiHtml({ label: 'Antrean dispatch', value: v.dispatch.length, tone: v.dispatch.some(function (t) { return t.overdue; }) ? 'crit' : v.dispatch.length ? 'warn' : null, nav: 'fleet-trips', title: dispatchTitle, sub: v.dispatch.length ? v.dispatch.filter(function (t) { return t.overdue; }).length + ' lewat jadwal · terlama ' + fmtDur(dispatchLongest) : 'Semua trip hari ini siap' })}
            ${kpiHtml({ label: 'Exception aktif', value: v.exceptions.length, tone: v.exceptions.some(function (e) { return e.sev === 'critical'; }) ? 'crit' : v.exceptions.length ? 'warn' : null, sub: v.exceptions.filter(function (e) { return e.sev === 'critical'; }).length + ' Critical · ' + v.exceptions.filter(function (e) { return e.sev === 'warning'; }).length + ' Warning' })}
            ${kpiHtml({ label: 'Cold chain', value: v.ccIn.length, unit: '/ ' + v.cmpRows.length + ' dalam rentang', tone: v.ccOut.length ? 'crit' : (v.ccDoor.length || v.ccStale.length) ? 'warn' : null, nav: 'fleet-coldchain', sub: v.ccOut.length + ' di luar rentang · ' + v.ccDoor.length + ' pintu terbuka · ' + v.ccStale.length + ' sensor diam' })}
            ${kpiHtml({ label: 'Compliance dokumen', value: v.docExpired.length, unit: 'kedaluwarsa', tone: v.docExpired.length ? 'crit' : v.docSoon.length ? 'warn' : null, nav: 'fleet-registry', title: v.docExpired.concat(v.docSoon).map(function (x) { return x.who + ' · ' + x.type + ' · ' + x.expiry; }).join('\n'), sub: v.docSoon.length + ' habis ≤ ' + DOC_SOON_DAYS + ' hari' })}
          </div>
          <div style="flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);grid-template-rows:minmax(0,1.6fr) minmax(0,1fr);grid-auto-flow:column dense;gap:12px">
            ${panelHtml({ title: 'Peta armada', sub: v.telemFailed ? 'Posisi tidak diperbarui sejak ' + fmtClock(v.telemFailed.last_success_at) : 'Abu-abu = tanpa sinyal', ageSec: ageSec, dim: !!v.telemFailed, span: 2, body: miniMapHtml({ vehicles: v.vehicles, showVehicles: true }) })}
            ${panelHtml({ title: 'Exception aktif', sub: 'Critical dan terlama di atas', ageSec: ageSec, span: 2, body: tableHtml('fleet-exceptions', ['Jenis', 'Kendaraan', 'Keterangan', 'Durasi'], v.exceptions.map(function (e, i) {
              return { k: 'e' + i, onClick: st.tv ? null : 'fleet-registry', title: ((e.v && e.v.driver) || '—') + (e.ticket ? ' · ' + e.ticket.code : ''), cells: [h`<span>${sevHtml(e.sev)} <b>${e.type}</b></span>`, (e.v && e.v.plate) || '—', e.detail, fmtDur(e.durMin)] };
            }), 'Tidak ada exception aktif', [30, 18, 38, 14], 'lihat Fleet Registry', false) })}
          </div>`;
      }

      var tickerItems = v.ticker;
      el.innerHTML = String(h`<div class="noc-layout" style="display:flex;flex-direction:column;height:100vh;overflow:hidden;background:var(--bg-base)">
        <div style="display:flex;align-items:center;gap:18px;padding:0 22px;height:72px;border-bottom:1px solid var(--border-base);background:var(--bg-surface);flex-shrink:0">
          <h1 style="font-family:var(--font-display);font-size:19px;font-weight:700;color:var(--text-100);white-space:nowrap">${v.title}</h1>
          <div style="display:flex;align-items:center;gap:10px;padding:7px 16px;border-radius:22px;background:${B.bg};border:1px solid ${B.color};min-width:150px;flex-shrink:1">
            ${icon(B.iconName, 16, { style: 'color:' + B.color + ';flex-shrink:0' })}
            <span style="font-family:var(--font-mono);font-size:16px;font-weight:800;color:${B.color};letter-spacing:.08em">${B.label}</span>
            ${v.cause.length > 0 ? h`<span style="font-size:15px;color:var(--text-200);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">· ${v.cause.join(' · ')}</span>` : ''}
          </div>
          ${v.staleNow.length > 0 ? h`<div title="${escAttr(v.staleNow.join('\n'))}" style="display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:16px;background:var(--bg-overlay);border:1px dashed ${COL.unk};font-size:11.5px;color:var(--text-200);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px">
            ${icon('CloudOff', 13, { style: 'color:' + COL.unk + ';flex-shrink:0' })} Sebagian data tertunda: ${v.staleNow.slice(0, 2).join(', ')}${v.staleNow.length > 2 ? ' +' + (v.staleNow.length - 2) : ''}
          </div>` : ''}
          <div style="margin-left:auto;text-align:right">
            <div style="font-family:var(--font-mono);font-size:26px;font-weight:600;color:var(--text-100);line-height:1">${new Date(now).toLocaleTimeString('id-ID')}</div>
            <div style="font-family:var(--font-mono);font-size:9.5px;color:${st.online ? 'var(--text-300)' : COL.crit};margin-top:3px">${freshness}</div>
          </div>
          ${st.tv ? h`<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-200);cursor:pointer;white-space:nowrap">
            <input class="input" type="checkbox" data-action="wallboard-rotate" ${st.rotate ? 'checked' : ''}> ${icon('Repeat', 12)} Rotasi 30 dtk
          </label>` : ''}
          <button type="button" class="btn-sm-ghost" data-action="wallboard-toggle-tv" style="display:flex;align-items:center;gap:5px">${icon('Monitor', 13)}${st.tv ? 'Keluar Mode TV' : 'Mode TV'}</button>
          ${!st.tv ? h`<button type="button" class="btn-sm-ghost" data-action="wallboard-exit" style="display:flex;align-items:center;gap:5px">${icon('X', 13)}Keluar</button>` : ''}
        </div>

        <div style="flex:1;overflow:hidden;padding:14px;display:flex;flex-direction:column;gap:12px;min-height:0">${body}</div>

        <div style="height:40px;background:var(--bg-surface);border-top:1px solid var(--border-base);display:flex;align-items:center;overflow:hidden;flex-shrink:0">
          <div style="padding:0 14px;height:100%;display:flex;align-items:center;gap:6px;font-family:var(--font-mono);font-size:10px;font-weight:700;letter-spacing:.1em;color:${tickerItems.length ? COL.crit : COL.ok};border-right:1px solid var(--border-base);white-space:nowrap">
            <span class="dot ${tickerItems.length ? 'down' : 'up'}" style="width:6px;height:6px"></span>ALERT AKTIF
          </div>
          <div style="overflow:hidden;flex:1">
            ${tickerItems.length === 0 ? h`<div style="padding:0 16px;font-size:12px;color:var(--text-300)">Tidak ada alert aktif</div>` : h`<div style="display:flex;gap:44px;animation:ticker ${Math.max(20, tickerItems.length * 5)}s linear infinite;white-space:nowrap;width:max-content">
              ${tickerItems.concat(tickerItems).map(function (t) {
                return h`<span style="display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);font-size:14px;color:var(--text-200)"><span class="dot ${t.sev === 'critical' ? 'down' : t.sev === 'warning' ? 'warn' : 'up'}" style="width:6px;height:6px"></span>${t.msg}</span>`;
              })}
            </div>`}
          </div>
        </div>
      </div>`);
      observeBoxes();
    }

    function observeBoxes() {
      st.ros.forEach(function (ro) { try { ro.disconnect(); } catch (e) {} });
      st.ros = [];
      if (typeof ResizeObserver === 'undefined') return;
      el.querySelectorAll('[data-wallboard-box]').forEach(function (node) {
        var id = node.getAttribute('data-wallboard-box');
        var ro = new ResizeObserver(function () {
          var r = node.getBoundingClientRect();
          var cur = st.box.get(id) || { w: 0, h: 0 };
          if (cur.w === r.width && cur.h === r.height) return;
          st.box.set(id, { w: r.width, h: r.height });
          render();
        });
        ro.observe(node);
        st.ros.push(ro);
      });
    }
    function applyRotate() {
      if (st.rotateTimer) { clearInterval(st.rotateTimer); st.rotateTimer = null; }
      if (st.tv && st.rotate) {
        var order = ['all', 'it', 'fleet'];
        st.rotateTimer = setInterval(function () {
          if (st.disposed) return;
          var i = order.indexOf(st.view);
          st.view = order[(i + 1) % order.length];
          render();
        }, 30000);
      }
    }
    function setTv(next) {
      st.tv = next;
      if (!next) st.rotate = false;
      try {
        if (next) { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); }
        else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
      } catch (e) {}
      applyRotate();
      render();
    }
    function onFullscreenChange() {
      if (!document.fullscreenElement && st.tv) { st.tv = false; st.rotate = false; applyRotate(); render(); }
    }
    function cleanup() {
      st.disposed = true;
      if (st.clockTimer) clearInterval(st.clockTimer);
      if (st.refreshTimer) clearInterval(st.refreshTimer);
      if (st.rotateTimer) clearInterval(st.rotateTimer);
      st.ros.forEach(function (ro) { try { ro.disconnect(); } catch (e) {} });
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      if (window.WallboardOps._teardown === cleanup) window.WallboardOps._teardown = null;
      if (st.tv) { try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) {} }
    }
    window.WallboardOps._teardown = cleanup;

    function onClick(e) {
      if (st.disposed) return;
      var t = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!t) return;
      var act = t.getAttribute('data-action');
      if (act === 'wallboard-exit') { if (ctx.navigate) ctx.navigate('dashboard'); return; }
      if (act === 'wallboard-toggle-tv') { setTv(!st.tv); return; }
      if (act === 'wallboard-drill') { var nav = t.getAttribute('data-nav'); if (nav && ctx.navigate) ctx.navigate(nav); return; }
      if (act === 'wallboard-view') { var view2 = t.getAttribute('data-view'); if (view2) { st.view = view2; render(); } }
    }
    function onChange(e) {
      if (st.disposed) return;
      var t = e.target.closest ? e.target.closest('[data-action="wallboard-rotate"]') : null;
      if (t) { st.rotate = !!t.checked; applyRotate(); }
    }

    return loadLibs().then(function () {
      el.style.minHeight = '100vh';
      el.addEventListener('click', onClick);
      el.addEventListener('change', onChange);
      document.addEventListener('fullscreenchange', onFullscreenChange);
      render();
      st.clockTimer = setInterval(function () { if (!st.disposed) render(); }, 1000);
      load();
      st.refreshTimer = setInterval(load, REFRESH_MS);
      return cleanup;
    }).catch(function (err) {
      el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${err && err.message ? err.message : err}</div>`);
      return function () {};
    });
  }

  window.WallboardOps = { mount: mount, _teardown: null };
})();
