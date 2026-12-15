// Dashboard Operasional hub — port of DashboardHub.jsx (view='ops') + Dashboard.jsx + FleetOps + embeds.
App.page('dashboard', async function (el, ctx) {
  var h = App.h, DS = null;
  await App.load('js/pages/esopt/platform/shared/dashboard-widgets.js');
  DS = window.DashboardShared;
  var FIN, API, PER, DT, TRIPS, COLD, LOC, MFG, HCOPS, HCAS, BLDOPS, BLDSYS, BLDMON;
  try {
    FIN = await App.lib('lib/finance.js'); API = await App.lib('lib/api.js'); PER = await App.lib('lib/periode.js');
    DT = await App.lib('lib/downtime.js'); TRIPS = await App.lib('lib/trips.js'); COLD = await App.lib('lib/coldchain.js');
    LOC = await App.lib('lib/locationHierarchy.js'); MFG = await App.lib('lib/mfgOee.js');
    HCOPS = await App.lib('lib/hcOps.js'); HCAS = await App.lib('lib/hcAssets.js');
    BLDOPS = await App.lib('lib/bldOps.js'); BLDSYS = await App.lib('lib/bldSystems.js'); BLDMON = await App.lib('lib/bldMonitor.js');
  } catch (e) { el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`); return function () {}; }

  var st = { mod: null, disposed: false, charts: new Set(), clock: null, poll: null, loadedAt: null };
  var it = { assets: [], alerts: [], tickets: [], mws: [], insights: undefined, finAssets: [], finEvents: [], finSlas: [], slaEvents: { events: [], windows: null }, finSettings: null, failed: [], loading: false };
  var fleet = { veh: null, drivers: [], range: 30, loaded: false };
  try { var rn = Number(localStorage.getItem('atlasone_fleetops_range')); if (DS.RANGES.indexOf(rn) >= 0) fleet.range = rn; } catch (e) {}

  var entitled = (ctx.state && ctx.state.entitled) || null;
  function tabs() { return entitled ? DS.MODULES.filter(function (m) { return entitled.has(m.menu); }) : DS.MODULES; }
  function pick(k) { var t = tabs(); return (k && t.some(function (x) { return x.key === k; })) ? k : null; }
  st.mod = pick(ctx.params && ctx.params._tab) || pick(ctx.params && ctx.params.module) || (tabs()[0] && tabs()[0].key) || 'IT Infrastructure';

  var HOUR = 3600000, DAY = 86400000, STALE_MIN = 5;
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var CURRENT_MONTH = PER.getPeriode(), AS_OF = PER.asOfPeriod(PER.getPeriode());

  function overlapMs(s, e, a, b) { var lo = Math.max(s, a), hi = Math.min(e, b); return hi > lo ? hi - lo : 0; }
  function isOpen(a) { return (a.status === 'firing' || a.status === 'ack') && !a.planned; }

  function itVm() {
    var assets = it.assets, alerts = it.alerts, finSettings = it.finSettings || FIN.DEFAULT_SETTINGS;
    var slasCalc = it.finSlas.map(function (c) { return FIN.withSlaFacts(c, it.slaEvents.events, AS_OF, it.slaEvents.windows); });
    var finAssetsH = (it.finAssets || []).map(function (r) {
      var reg = assets.find(function (a) { return a.code === r.asset_code; });
      return reg ? Object.assign({}, r, { health_status: reg.status }) : r;
    });
    var cfo = FIN.computeCfo({ assets: finAssetsH, events: (it.finEvents || []).filter(function (e) { return e.month === CURRENT_MONTH; }), slas: slasCalc, settings: finSettings, asOf: AS_OF });
    var overall = FIN.slaOverall(slasCalc);
    var openAlerts = alerts.filter(isOpen);
    var downSet = new Set(assets.filter(function (a) { return a.status === 'down'; }).map(function (a) { return a.code; }));
    openAlerts.forEach(function (al) { if (al.asset_code && DT.DOWNTIME_METRICS.indexOf(al.metric) >= 0) downSet.add(al.asset_code); });
    var codes = new Set(assets.map(function (a) { return a.code; }));
    var idleSet = new Set(finAssetsH.filter(function (r) { return codes.has(r.asset_code) && FIN.isInactive(finSettings, r, AS_OF); }).map(function (r) { return r.asset_code; }));
    downSet.forEach(function (c) { idleSet.delete(c); });
    var down = Array.from(downSet).filter(function (c) { return codes.has(c); }).length;
    var idle = idleSet.size;
    var ticketByAlert = {};
    (it.tickets || []).forEach(function (t) { var mt = /^\[ALERT (.+?)\]/.exec(t.title || ''); if (mt) ticketByAlert[mt[1]] = t.code; });
    var SEV_ORDER = { critical: 0, warning: 1, info: 2 };
    var now = Date.now();
    var trend, trendAvg = null;
    try {
      var counted = assets.filter(function (a) { return ['unknown', 'discovered'].indexOf(a.status) < 0; });
      var ccodes = new Set(counted.map(function (a) { return a.code; }));
      var downAlerts = alerts.filter(function (a) { return a.asset_code && ccodes.has(a.asset_code) && DT.DOWNTIME_METRICS.indexOf(a.metric) >= 0 && !a.planned && a.started_at; });
      var itWins = (it.mws || []).filter(function (m) { return (m.module || (m.scope === 'Armada' ? 'FLEET' : 'IT')) === 'IT'; });
      var today0 = new Date(new Date(now).setHours(0, 0, 0, 0)).getTime();
      trend = [];
      for (var i = 6; i >= 0; i--) {
        (function (i) {
          var s = today0 - i * DAY, e = Math.min(s + DAY, now);
          var sched = 0, downMs = 0;
          counted.forEach(function (asset) {
            var wins = itWins.filter(function (m) { return !m.target_code || m.target_code === asset.code; }).map(function (m) { return [new Date(m.from_ts).getTime(), new Date(m.to_ts).getTime()]; });
            var mwMs = wins.reduce(function (t, w) { return t + overlapMs(s, e, w[0], w[1]); }, 0);
            sched += (e - s) - mwMs;
            downAlerts.filter(function (x) { return x.asset_code === asset.code; }).forEach(function (al) {
              var a0 = new Date(al.started_at).getTime(), a1 = al.resolved_at ? new Date(al.resolved_at).getTime() : now;
              var o = overlapMs(s, e, a0, a1); if (!o) return;
              var inWin = wins.reduce(function (t, w) { return t + overlapMs(Math.max(s, a0), Math.min(e, a1), w[0], w[1]); }, 0);
              downMs += o - inWin;
            });
          });
          var d = new Date(s);
          trend.push({ d: d.getDate() + ' ' + BULAN[d.getMonth()], avail: sched > 0 ? Number(((sched - downMs) / sched * 100).toFixed(2)) : null, downH: Number((downMs / HOUR).toFixed(1)), n: counted.length, sched: sched, down: downMs });
        })(i);
      }
      var S = trend.reduce(function (t, p) { return t + p.sched; }, 0), Dd = trend.reduce(function (t, p) { return t + p.down; }, 0);
      trendAvg = S > 0 ? (S - Dd) / S * 100 : null;
    } catch (e) { trend = []; }
    var insights = it.insights;
    return {
      ts: new Date(), tenantName: ctx.tenantName, loadedAt: st.loadedAt, failed: it.failed,
      cfo: cfo, finSettings: finSettings, finSlasLen: it.finSlas.length,
      slaOverallPct: overall ? (overall.availability != null ? overall.availability : null) : null,
      slaTarget: overall ? overall.target : null,
      openCount: openAlerts.length,
      sevCount: { critical: openAlerts.filter(function (a) { return a.severity === 'critical'; }).length, warning: openAlerts.filter(function (a) { return a.severity === 'warning'; }).length, info: openAlerts.filter(function (a) { return a.severity === 'info'; }).length },
      assetStats: { total: assets.length, down: down, idle: idle, active: Math.max(0, assets.length - down - idle) },
      ticketByAlert: ticketByAlert,
      critRows: openAlerts.filter(function (a) { return a.severity === 'critical'; }).sort(function (x, y) { return new Date(x.started_at) - new Date(y.started_at); }).slice(0, 6),
      tickerItems: openAlerts.slice().sort(function (x, y) { return ((SEV_ORDER[x.severity] != null ? SEV_ORDER[x.severity] : 9) - (SEV_ORDER[y.severity] != null ? SEV_ORDER[y.severity] : 9)) || (new Date(y.started_at) - new Date(x.started_at)); }).slice(0, 8).map(function (a) { return { sev: a.severity === 'critical' ? 'down' : 'warn', msg: (a.device || '') + ' — ' + DS.metricText(a) + ' — ' + (a.site || '') }; }),
      trendPoints: trend, trendAvg: trendAvg,
      insights: insights, topInsights: insights == null ? [] : (insights || []).slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); }).slice(0, 3),
    };
  }

  function safe(p, name, failed) { return Promise.resolve(p).then(function (v) { return v; }).catch(function () { failed.push(name); return []; }); }

  async function loadIt() {
    if (it.loading || !ctx.tenantId) return;
    it.loading = true;
    var failed = [];
    try {
      var res = await Promise.all([
        safe(API.Assets.list(ctx.tenantId), 'Asset Registry', failed),
        safe(API.DeviceAlerts.list(ctx.tenantId), 'Alert Center', failed),
        safe(API.Tickets.list(ctx.tenantId), 'Ticketing', failed),
        safe(API.Maintenance.list(ctx.tenantId), 'Maintenance Window', failed),
        Promise.resolve(API.AiInsights.list(ctx.tenantId)).catch(function () { return null; }),
      ]);
      it.assets = res[0] || []; it.alerts = res[1] || []; it.tickets = res[2] || []; it.mws = res[3] || [];
      it.insights = res[4]; it.failed = failed.slice(); st.loadedAt = Date.now();
    } catch (e) {}
    it.loading = false;
    if (!st.disposed) render();
  }
  async function loadItFinance() {
    if (!ctx.tenantId) return;
    try {
      var res = await Promise.all([API.AssetFinancials.list(ctx.tenantId), API.DowntimeEvents.list(ctx.tenantId), API.SlaContracts.list(ctx.tenantId), DT.loadSlaInputs(ctx.tenantId, AS_OF), API.getFinanceSettings(ctx.tenantId)]);
      it.finAssets = res[0] || []; it.finEvents = res[1] || []; it.finSlas = res[2] || []; it.slaEvents = res[3] || { events: [], windows: null }; it.finSettings = res[4] || FIN.DEFAULT_SETTINGS;
    } catch (e) {}
    if (!st.disposed) render();
  }
  async function loadFleet() {
    if (!ctx.tenantId) return;
    try {
      var res = await Promise.all([API.Vehicles.list(ctx.tenantId).catch(function () { return []; }), API.Drivers.list(ctx.tenantId).catch(function () { return []; })]);
      fleet.veh = res[0] || []; fleet.drivers = res[1] || []; fleet.loaded = true;
    } catch (e) { fleet.veh = []; fleet.loaded = true; }
    if (!st.disposed) render();
  }

  var mfgSel = '';
  function mfgVm() {
    var nodes = LOC.loadDomainNodes(ctx.tenantId, 'MFG');
    if (!mfgSel) mfgSel = MFG.defaultNodeId(nodes);
    var selNode = nodes.find(function (n) { return n.id === mfgSel; }) || null;
    var leaves = MFG.leavesOf(nodes, mfgSel);
    var APQ = MFG.apqForNode(nodes, mfgSel);
    var OEE = MFG.oeeOf(APQ);
    var kidsRaw = selNode ? LOC.childrenOf(nodes, mfgSel) : [];
    var kids = kidsRaw.map(function (c) { return { id: c.id, name: c.name, v: MFG.oeeOf(MFG.apqForNode(nodes, c.id)) }; });
    var dt = leaves.reduce(function (s, l) { return s + 0.3 + (MFG.hash(l.name) % 22) / 10; }, 0);
    var micro = leaves.reduce(function (s, l) { return s + 3 + MFG.hash('m' + l.name) % 10; }, 0);
    var activeUnits = leaves.filter(function (l) { return MFG.hash('a' + l.name) % 5 !== 0; }).length;
    return {
      rows: LOC.flatten(nodes), sel: mfgSel, selNode: selNode, APQ: APQ, OEE: OEE,
      kids: kids, kidsLabel: kidsRaw.length ? LOC.levelLabel(kidsRaw[0].levelCode) : '',
      path: selNode ? LOC.pathOf(nodes, mfgSel) : [], leaves: leaves, shortName: (selNode && selNode.name) || '—',
      dt: dt, micro: micro, activeUnits: activeUnits, lossMul: leaves.length ? dt / 8.4 : 1,
    };
  }
  function hcVm() {
    var assets = HCOPS.loadReadiness(ctx.tenantId);
    function countOf(k) { return assets.filter(function (a) { return a.calc && a.calc.state === k; }).length; }
    var counts = {}; assets.forEach(function (a) { if (a.calc) counts[a.calc.state] = (counts[a.calc.state] || 0) + 1; });
    var RDIST = (HCAS.READINESS_STATES || []).map(function (stt) { var k = stt[0], l = stt[1], c = stt[3]; return [l, countOf(k), c]; });
    var total = assets.length;
    var readyPct = total ? Math.round(countOf('READY') / total * 100) : 0;
    var cold = HCOPS.coldSummary(ctx.tenantId);
    var compliance = HCOPS.calibrationCompliance(ctx.tenantId, assets) || 0;
    var devices = HCOPS.DeviceHealth.load(ctx.tenantId);
    var devicePct = devices.length ? Math.round(devices.filter(function (d) { return d.online; }).length / devices.length * 100) : 0;
    var coldPct = cold.total ? Math.round(cold.ok / cold.total * 100) : 0;
    var comps = [['Readiness', readyPct], ['Kalibrasi tepat waktu', compliance], ['Device online', devicePct], ['Cold-chain stabil', coldPct]];
    var portfolio = Math.round(comps.reduce(function (s, c) { return s + c[1]; }, 0) / comps.length);
    return { total: total, counts: counts, RDIST: RDIST, excursionCount: cold.excursion, comps: comps, portfolio: portfolio };
  }
  function bldVm() {
    var systems = BLDSYS.loadBldSystems(ctx.tenantId);
    var wos = BLDOPS.WorkOrders.load(ctx.tenantId);
    var scored = systems.map(function (s) { return { s: s, h: BLDOPS.healthOf(s, wos) }; });
    scored.sort(function (a, b) { return ((a.h.score != null ? a.h.score : 101) - (b.h.score != null ? b.h.score : 101)); });
    var withScore = scored.filter(function (x) { return x.h.score != null; });
    var avg = withScore.length ? Math.round(withScore.reduce(function (a, x) { return a + x.h.score; }, 0) / withScore.length) : null;
    var liftFault = (BLDMON.ELEVATORS || []).filter(function (e) { return e.status === 'Fault'; }).length;
    var pmLate = BLDOPS.PMs.load(ctx.tenantId).filter(function (p) { return BLDOPS.pmStatus(p, ctx.tenantId) === 'overdue'; }).length;
    var vacant = BLDOPS.Spaces.load(ctx.tenantId).filter(function (s) { return BLDOPS.spaceStatus(s, ctx.tenantId) === 'vacant'; }).length;
    return { systems: systems, scored: scored, avg: avg, liftFault: liftFault, pmLate: pmLate, vacant: vacant, BAND_C: BLDOPS.BAND_C };
  }

  function render() {
    if (st.disposed) return;
    DS.destroyAll(st.charts);
    var mod = st.mod, specs = [], body;
    var isIT = mod === 'IT Infrastructure';
    var isFleetOps = mod === 'Fleet & Vehicle';
    var Embed = (mod === 'Manufacturing' || mod === 'Healthcare' || mod === 'Building') ? mod : null;
    if (isIT) body = DS.renderItOps(FIN, itVm(), specs);
    else if (isFleetOps) {
      if (!fleet.loaded) body = h`<div class="card p-[15px] gap-0" style="padding:24px;font-size:12.5px;color:var(--text-300)">Memuat data armada…</div>`;
      else {
        var data = DS.fleetOpsData({ veh: fleet.veh, drivers: fleet.drivers, trips: TRIPS.loadTrips(ctx.tenantId), cmps: COLD.loadCompartments(ctx.tenantId), excs: COLD.loadExcursions(ctx.tenantId), range: fleet.range });
        body = h`<div>${DS.viewHtml(data, DS.rangeButtonsHtml(fleet.range), specs)}<div style="font-size:10.5px;color:var(--text-300);margin-top:10px;line-height:1.6">Status Bergerak, Idle, dan Offline dibaca dari telematika; Maintenance dibaca dari status administratif kendaraan. Kendaraan yang belum terpasang tracker tidak dihitung sebagai Offline. Kendaraan berstatus Out of Service dan Retired tidak termasuk dalam hitungan ini.</div></div>`;
      }
    } else if (Embed === 'Manufacturing') body = DS.manufacturingHtml(mfgVm());
    else if (Embed === 'Healthcare') body = DS.healthcareHtml(hcVm());
    else if (Embed === 'Building') body = DS.buildingHtml(bldVm());
    else body = h`<div style="padding:24px;color:var(--text-300);font-size:12.5px">Tidak ada data.</div>`;
    var showHeader = !isIT && !Embed && !isFleetOps;
    el.innerHTML = String(h`<div>${DS.moduleTabsHtml(tabs(), mod)}${showHeader ? h`<div class="page-hdr" style="margin-bottom:14px"><h1 class="page-title">Dashboard Operasional · ${mod}</h1><div class="page-sub">Ringkasan operasional per modul</div></div>` : ''}${body}</div>`);
    specs.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); });
    DS.mountCharts(st.charts, specs);
    var mfgSelect = el.querySelector('[data-action-select="mfg-node"]');
    if (mfgSelect) mfgSelect.value = mfgSel;
  }

  async function ackAlert(id) {
    var a = (it.alerts || []).find(function (x) { return String(x.id) === String(id); });
    if (!a || a.status === 'ack') return;
    try { await API.DeviceAlerts.update(a.id, { status: 'ack' }); loadIt(); } catch (e) {}
  }

  function onClick(e) {
    var t = e.target;
    var tab = t.closest && t.closest('[data-action="hub-tab"]');
    if (tab) { st.mod = tab.getAttribute('data-tab'); render(); if (st.mod === 'IT Infrastructure') loadIt(); if (st.mod === 'Fleet & Vehicle' && !fleet.loaded) loadFleet(); return; }
    var rg = t.closest && t.closest('[data-action="fleet-range"]');
    if (rg) { fleet.range = Number(rg.getAttribute('data-range')); try { localStorage.setItem('atlasone_fleetops_range', String(fleet.range)); } catch (err) {} render(); return; }
    var drill = t.closest && t.closest('[data-action="mfg-drill"]');
    if (drill) { mfgSel = drill.getAttribute('data-id'); render(); return; }
    var ack = t.closest && t.closest('[data-action="ack-alert"]');
    if (ack) { ackAlert(ack.getAttribute('data-id')); return; }
    var nav = t.closest && t.closest('[data-nav]');
    if (nav) { ctx.navigate(nav.getAttribute('data-nav')); return; }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var nav = e.target.getAttribute && e.target.getAttribute('data-nav');
    if (nav) { e.preventDefault(); ctx.navigate(nav); }
  }
  function onChange(e) {
    var s = e.target.closest && e.target.closest('[data-action-select="mfg-node"]');
    if (s) { mfgSel = s.value; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  el.addEventListener('change', onChange);

  st.clock = setInterval(function () {
    if (st.disposed) return;
    var clk = el.querySelector('[data-clock]');
    if (clk) clk.textContent = new Date().toLocaleTimeString('id-ID');
  }, 1000);
  st.poll = setInterval(function () { if (st.mod === 'IT Infrastructure' && !st.disposed) loadIt(); }, 30000);
  loadItFinance();
  if (st.mod === 'Fleet & Vehicle') loadFleet();
  render();
  loadIt();

  return function () {
    st.disposed = true;
    if (st.clock) clearInterval(st.clock);
    if (st.poll) clearInterval(st.poll);
    DS.destroyAll(st.charts);
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKey);
    el.removeEventListener('change', onChange);
  };
});
