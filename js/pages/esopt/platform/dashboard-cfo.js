// Dashboard Finansial hub — port of DashboardHub.jsx (view='cfo') + CFODashboard.jsx + FleetFinance.jsx + CfoView.
App.page('dashboard-cfo', async function (el, ctx) {
  var h = App.h, DS = null;
  await App.load('js/pages/esopt/platform/shared/dashboard-widgets.js');
  DS = window.DashboardShared;
  var FIN, API, PER, DT, FC, DSPL, TRIPS, COLD;
  try {
    FIN = await App.lib('lib/finance.js'); API = await App.lib('lib/api.js'); PER = await App.lib('lib/periode.js');
    DT = await App.lib('lib/downtime.js'); FC = await App.lib('lib/finCosts.js'); DSPL = await App.lib('lib/displaySettings.js');
    TRIPS = await App.lib('lib/trips.js'); COLD = await App.lib('lib/coldchain.js');
  } catch (e) { el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`); return function () {}; }

  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function lastMonths(ym, n) {
    var out = [], y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(y, m - 1 - i, 1), mm = String(d.getMonth() + 1).padStart(2, '0');
      out.push({ ym: d.getFullYear() + '-' + mm, label: BULAN[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2), month: d.getFullYear() + '-' + mm });
    }
    return out;
  }
  function jt2(v) { return +(v / 1e6).toFixed(1); }

  var st = { mod: null, disposed: false, charts: new Set(), periode: PER.getPeriode(), tab: 'vehicle', disabledSlas: new Set() };
  var it = { finRows: null, registry: [], tickets: [], maintenance: [], slaInputs: { events: [], windows: null }, settings: null, loaded: false };
  var fl = { vehicles: [], finRows: [], settings: null, series: [], budget: [], tickets: [], maintenance: [], trips: [], excursions: [], compartments: [], assets: [], loaded: false };

  var entitled = (ctx.state && ctx.state.entitled) || null;
  function tabs() { return entitled ? DS.MODULES.filter(function (m) { return entitled.has(m.menu); }) : DS.MODULES; }
  function pick(k) { var t = tabs(); return (k && t.some(function (x) { return x.key === k; })) ? k : null; }
  st.mod = pick(ctx.params && ctx.params._tab) || pick(ctx.params && ctx.params.module) || (tabs()[0] && tabs()[0].key) || 'IT Infrastructure';

  function slaKey(c) { return c.id != null ? String(c.id) : (c.service || ''); }
  function itVm() {
    var periode = st.periode, AS_OF = PER.asOfPeriod(periode), CURRENT_MONTH = PER.getPeriode();
    var months6 = lastMonths(CURRENT_MONTH, 6);
    var s = it.settings || FIN.DEFAULT_SETTINGS;
    var assetsAll = (it.finRows || []).filter(function (r) { return (r.module || 'IT') === 'IT'; });
    var registryByCode = {};
    (it.registry || []).forEach(function (r) { registryByCode[r.code] = r; });
    function monthsFrom(d) { var x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); }
    var slaEventsEv = (it.slaInputs && it.slaInputs.events) || [], slaEventsWin = it.slaInputs ? it.slaInputs.windows : null;
    var slasCalc = (it.slas || []).map(function (c) { return FIN.withSlaFacts(c, slaEventsEv, AS_OF, slaEventsWin); });
    var enabledSlas = slasCalc.filter(function (c) { return !st.disabledSlas.has(slaKey(c)); });
    var assetsCalc = FIN.withBookValue(assetsAll, registryByCode, s, AS_OF);
    var maps = FC.costMaps({ tickets: it.tickets || [], maintenance: it.maintenance || [], periode: periode, costs: FC.loadIncidentCosts(ctx.tenantId), assets: it.registry || [], vehicles: [] });
    var recovery = Object.values(maps.itRecovery || {}).reduce(function (a, b) { return a + b; }, 0);
    var mwIT = Object.values(maps.itMaint || {}).reduce(function (a, b) { return a + b; }, 0);
    var totalMaintenanceMtd = (it.maintenance || []).filter(function (w) { return monthsFrom(w.from_ts) === CURRENT_MONTH; }).reduce(function (a, w) { return a + Number(w.monthly_cost || 0); }, 0) + mwIT;
    var totalInvestasi = assetsCalc.reduce(function (n, r) { return n + (r.book_computed ? Number(r.book_value || 0) : 0); }, 0);
    var per = FC.periodStatus(ctx.tenantId, periode);
    var mtdEvents = (it.events || []).filter(function (e) { return e.month === CURRENT_MONTH; });
    var cfo = FIN.computeCfo({ assets: assetsCalc, events: mtdEvents, slas: enabledSlas, settings: s, asOf: AS_OF, recovery: recovery });
    var itf = FIN.computeItFinance({ finRows: assetsCalc, registryByCode: registryByCode, events: mtdEvents, settings: s, asOf: AS_OF, recoveryByAsset: maps.itRecovery, maintByAsset: maps.itMaint });
    var noBook = assetsCalc.filter(function (r) { return !r.book_computed; }).length;
    var noUtil = assetsCalc.filter(function (r) { return r.utilization_pct == null; }).length;
    var whyBook = noBook ? noBook + ' aset belum punya data pembelian (Harga/Tanggal Beli) di Asset Registry' : '';
    var whyUtil = noUtil ? noUtil + ' aset tanpa data utilisasi dari monitoring' : '';
    var topAssets = itf.perAsset.slice().sort(function (a, b) { return b.tco - a.tco; }).slice(0, 10).map(function (a) { var reg = registryByCode[a.asset_code]; return { name: (reg && (reg.code || reg.name)) || a.asset_code, code: a.asset_code, cost: jt2(a.tco) }; });
    var downtimeTrend = months6.map(function (mo) {
      var evs = (it.events || []).filter(function (e) { return e.month === mo.month && !e.planned; });
      var val = evs.reduce(function (a, e) { return a + FIN.downtimeLoss(e, s) + Number(e.recovery_cost || 0); }, 0);
      return { bulan: mo.label, val: jt2(val), month: mo.month };
    });
    var cur = downtimeTrend[5] ? downtimeTrend[5].val : 0, prev = downtimeTrend[4] ? downtimeTrend[4].val : 0;
    var dtDelta = prev > 0 ? Math.round((cur - prev) / prev * 100) : 0;
    var showSlaSection = true;
    try { var dd = DSPL.loadDisplay(ctx.tenantId); showSlaSection = dd ? dd.showSlaSection !== false : true; } catch (e) {}
    var noSla = slasCalc.length === 0;
    var slaRows = slasCalc.map(function (c) {
      var enabled = !st.disabledSlas.has(slaKey(c));
      var siap = !!(c.scope_ref && c.period_start && c.period_end);
      return Object.assign({}, c, { enabled: enabled, cukup: FIN.slaSufficient(c), siap: siap });
    });
    var slaBermasalah = slaRows.filter(function (r) { return r.risk !== 'ok' || !r.cukup || !r.siap; });
    return {
      periode: periode, periodeLabelStr: PER.periodeLabel(periode), periodeOptions: PER.periodeOptions(12),
      tenantName: ctx.tenantName, per: per, cfo: cfo, s: s, itf: itf, maps: maps,
      showSla: showSlaSection, noSla: noSla, slas: slasCalc, slasCalc: slasCalc, slaKey: slaKey,
      slaBermasalah: slaBermasalah, topAssets: topAssets, downtimeTrend: downtimeTrend,
      dtDelta: dtDelta, prevLabel: months6[4] ? months6[4].label : '',
      recovery: recovery, mwIT: mwIT, totalMaintenanceMtd: totalMaintenanceMtd, totalInvestasi: totalInvestasi,
      hiddenCost: cfo.inactiveBurden + itf.leakage, whyBook: whyBook, whyUtil: whyUtil,
    };
  }

  function flVm() {
    var periode = st.periode;
    var s = Object.assign({}, FIN.DEFAULT_SETTINGS, FIN.FLEET_DEFAULTS || {}, fl.settings || {});
    var AS_OF = PER.asOfPeriod(periode);
    var costRows = (fl.finRows || []).filter(function (r) { return r.module === 'FLEET'; });
    var maps = FC.costMaps({ tickets: fl.tickets || [], maintenance: fl.maintenance || [], periode: periode, costs: FC.loadIncidentCosts(ctx.tenantId), assets: [], vehicles: fl.vehicles || [] });
    var x = FIN.computeFleetFinance({ vehicles: fl.vehicles || [], finRows: fl.finRows || [], costRows: fl.assets ? fl.assets.filter(function (r) { return r.module === 'FLEET'; }) : [], trips: fl.trips || [], excursions: fl.excursions || [], compartments: fl.compartments || [], settings: s, asOf: AS_OF, periode: periode, extraMaint: maps.fleetMaint });
    var data = { series: fl.series || [], budget: fl.budget || [] };
    var maintBudget = null;
    (data.budget || []).forEach(function (b) { if (/pemeliharaan|servis/i.test(b.cat) && maintBudget == null) maintBudget = Number(b.budget) || null; });
    var budgetRows = (x.budgetRows || []).map(function (b) { return Object.assign({}, b, (b.cat === 'Servis & Sparepart' && maintBudget != null) ? { budget: maintBudget } : {}); });
    var budTotal = budgetRows.reduce(function (n, b) { return n + (b.budget != null ? Number(b.budget) : 0); }, 0);
    var realTotal = budgetRows.reduce(function (n, b) { return n + Number(b.real || 0); }, 0);
    var top5 = (x.rows || []).slice().sort(function (a, b) { return b.tco - a.tco; }).slice(0, 5).map(function (r) { return { name: r.plate, val: +(r.tco / 1e6).toFixed(2) }; });
    var tripRows = (x.tripRows || []).slice().sort(function (a, b) { return String(b.date) < String(a.date) ? -1 : String(b.date) > String(a.date) ? 1 : 0; });
    return { periode: periode, periodeLabelStr: PER.periodeLabel(periode), periodeOptions: PER.periodeOptions(12), per: FC.periodStatus(ctx.tenantId, periode), s: s, fl: x, maps: maps, data: data, budgetRows: budgetRows, budTotal: budTotal, realTotal: realTotal, top5: top5, tripRows: tripRows, tab: st.tab };
  }

  async function loadIt() {
    if (!ctx.tenantId || it.loaded) return;
    try {
      var res = await Promise.all([API.AssetFinancials.list(ctx.tenantId), API.Assets.list(ctx.tenantId), API.Tickets.list(ctx.tenantId), API.Maintenance.list(ctx.tenantId), API.DowntimeEvents.list(ctx.tenantId), API.SlaContracts.list(ctx.tenantId), API.getFinanceSettings(ctx.tenantId)]);
      it.finRows = res[0] || []; it.registry = res[1] || []; it.tickets = res[2] || []; it.maintenance = res[3] || []; it.events = res[4] || []; it.slas = res[5] || []; it.settings = res[6] || FIN.DEFAULT_SETTINGS; it.loaded = true;
      try { it.slaInputs = await DT.loadSlaInputs(ctx.tenantId, PER.asOfPeriod(st.periode)); } catch (e) {}
    } catch (e) { it.loaded = true; }
    if (!st.disposed) render();
  }
  async function loadFl() {
    if (!ctx.tenantId || fl.loaded) return;
    try {
      var res = await Promise.all([API.FleetFinancials.list(ctx.tenantId), API.getFinanceSettings(ctx.tenantId), API.getSeries(ctx.tenantId, 'fleet.fin.series').catch(function () { return null; }), API.getSeries(ctx.tenantId, 'fleet.budget').catch(function () { return null; }), API.Vehicles.list(ctx.tenantId), API.Tickets.list(ctx.tenantId), API.Maintenance.list(ctx.tenantId), API.AssetFinancials.list(ctx.tenantId)]);
      fl.finRows = res[0] || []; fl.settings = res[1] || null; fl.series = res[2] || []; fl.budget = res[3] || []; fl.vehicles = res[4] || []; fl.assets = res[5] || []; fl.tickets = res[6] || []; fl.maintenance = res[7] || [];
      fl.trips = TRIPS.loadTrips(ctx.tenantId); fl.excursions = COLD.loadExcursions(ctx.tenantId); fl.compartments = COLD.loadCompartments(ctx.tenantId); fl.loaded = true;
    } catch (e) { fl.loaded = true; }
    if (!st.disposed) render();
  }

  var HCOPS = null, HCAS = null;
  async function ensureHc() { if (!HCOPS) { HCOPS = await App.lib('lib/hcOps.js'); HCAS = await App.lib('lib/hcAssets.js'); } }

  function render() {
    if (st.disposed) return;
    DS.destroyAll(st.charts);
    var mod = st.mod, specs = [], body;
    var isIT = mod === 'IT Infrastructure';
    var isFleetFin = mod === 'Fleet & Vehicle';
    if (isIT) body = DS.renderItFinance(FIN, itVm(), specs);
    else if (isFleetFin) {
      if (!fl.loaded) body = h`<div style="padding:32px;font-size:12px;color:var(--text-300)">Memuat…</div>`;
      else body = DS.renderFleetFinance(FIN, flVm(), specs);
    } else if (mod === 'Healthcare') {
      body = h`<div style="padding:24px;color:var(--text-300);font-size:12.5px">Memuat…</div>`;
      ensureHc().then(function () { if (!st.disposed && st.mod === 'Healthcare') { var data = DS.hcCfoData(ctx.tenantId, HCOPS, HCAS); var sp2 = []; var b2 = DS.cfoViewHtml(data, sp2); DS.destroyAll(st.charts); sp2.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); }); el.innerHTML = String(h`<div>${DS.moduleTabsHtml(tabs(), st.mod)}${b2}</div>`); sp2.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); }); DS.mountCharts(st.charts, sp2); } });
    } else body = DS.cfoViewHtml(DS.CFO_RICH[mod], specs);
    var showHeader = !isIT && !isFleetFin && mod !== 'Manufacturing' && mod !== 'Healthcare' && mod !== 'Building';
    el.innerHTML = String(h`<div>${DS.moduleTabsHtml(tabs(), mod)}${showHeader ? h`<div class="page-hdr" style="margin-bottom:14px;display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px"><h1 class="page-title">Dashboard Finansial · ${mod}</h1><div class="page-sub">Ringkasan finansial per modul</div></div>` : ''}${body}</div>`);
    specs.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); });
    DS.mountCharts(st.charts, specs);
  }

  function onPeriodeChange() { st.periode = PER.getPeriode(); if (!st.disposed) render(); }
  var unsub = null;
  try { unsub = PER.onPeriodeChange(onPeriodeChange); } catch (e) {}

  function onClick(e) {
    var t = e.target;
    var tab = t.closest && t.closest('[data-action="hub-tab"]');
    if (tab) { st.mod = tab.getAttribute('data-tab'); render(); if (st.mod === 'IT Infrastructure') loadIt(); if (st.mod === 'Fleet & Vehicle') loadFl(); return; }
    var ft = t.closest && t.closest('[data-action="fleet-tab"]');
    if (ft) { st.tab = ft.getAttribute('data-tab'); render(); return; }
    var det = t.closest && t.closest('[data-action="sla-detail"]');
    if (det) {
      var vm = itVm(); var rows = vm.slaBermasalah; var idx = Number(det.getAttribute('data-idx')); var r = rows[idx];
      if (r) App.ui.modal.open({ title: r.service, sub: 'Rincian eksposur penalti SLA · ' + vm.periodeLabelStr, width: 460, body: DS.slaDetailBody(FIN, r) });
      return;
    }
    var nav = t.closest && t.closest('[data-nav]');
    if (nav) ctx.navigate(nav.getAttribute('data-nav'));
  }
  async function onChange(e) {
    var sel = e.target.closest && e.target.closest('[data-periode-select]');
    if (sel) { PER.setPeriode(sel.value); st.periode = sel.value; try { it.slaInputs = await DT.loadSlaInputs(ctx.tenantId, PER.asOfPeriod(st.periode)); } catch (err) {} render(); return; }
    var tg = e.target.closest && e.target.closest('[data-action="sla-toggle"]');
    if (tg) { var k = tg.getAttribute('data-key'); if (tg.checked) st.disabledSlas.delete(k); else st.disabledSlas.add(k); render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  loadIt(); loadFl();
  render();
  return function () {
    st.disposed = true;
    if (unsub) { try { unsub(); } catch (e) {} }
    DS.destroyAll(st.charts);
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
