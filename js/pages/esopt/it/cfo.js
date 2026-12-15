// CFO dashboard (standalone) — port of CFODashboard.jsx.
App.page('cfo', async function (el, ctx) {
  var h = App.h, DS = null;
  await App.load('js/pages/esopt/platform/shared/dashboard-widgets.js');
  DS = window.DashboardShared;
  var FIN, API, PER, DT, FC, DSPL;
  try {
    FIN = await App.lib('lib/finance.js'); API = await App.lib('lib/api.js'); PER = await App.lib('lib/periode.js');
    DT = await App.lib('lib/downtime.js'); FC = await App.lib('lib/finCosts.js'); DSPL = await App.lib('lib/displaySettings.js');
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

  var st = { disposed: false, charts: new Set(), periode: PER.getPeriode(), disabledSlas: new Set() };
  var finRows = null, registry = [], tickets = [], maintenance = [], events = [], slas = [], settings = null, slaInputs = { events: [], windows: null };

  function slaKey(c) { return c.id != null ? String(c.id) : (c.service || ''); }
  function vm() {
    var periode = st.periode, AS_OF = PER.asOfPeriod(periode), CURRENT_MONTH = PER.getPeriode();
    var months6 = lastMonths(CURRENT_MONTH, 6);
    var s = settings || FIN.DEFAULT_SETTINGS;
    var assetsAll = (finRows || []).filter(function (r) { return (r.module || 'IT') === 'IT'; });
    var registryByCode = {};
    (registry || []).forEach(function (r) { registryByCode[r.code] = r; });
    function monthsFrom(d) { var x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); }
    var slasCalc = (slas || []).map(function (c) { return FIN.withSlaFacts(c, slaInputs.events || [], AS_OF, slaInputs.windows); });
    var enabledSlas = slasCalc.filter(function (c) { return !st.disabledSlas.has(slaKey(c)); });
    var assetsCalc = FIN.withBookValue(assetsAll, registryByCode, s, AS_OF);
    var maps = FC.costMaps({ tickets: tickets || [], maintenance: maintenance || [], periode: periode, costs: FC.loadIncidentCosts(ctx.tenantId), assets: registry || [], vehicles: [] });
    var recovery = Object.values(maps.itRecovery || {}).reduce(function (a, b) { return a + b; }, 0);
    var mwIT = Object.values(maps.itMaint || {}).reduce(function (a, b) { return a + b; }, 0);
    var totalMaintenanceMtd = (maintenance || []).filter(function (w) { return monthsFrom(w.from_ts) === CURRENT_MONTH; }).reduce(function (a, w) { return a + Number(w.monthly_cost || 0); }, 0) + mwIT;
    var totalInvestasi = assetsCalc.reduce(function (n, r) { return n + (r.book_computed ? Number(r.book_value || 0) : 0); }, 0);
    var per = FC.periodStatus(ctx.tenantId, periode);
    var mtdEvents = (events || []).filter(function (e) { return e.month === CURRENT_MONTH; });
    var cfo = FIN.computeCfo({ assets: assetsCalc, events: mtdEvents, slas: enabledSlas, settings: s, asOf: AS_OF, recovery: recovery });
    var itf = FIN.computeItFinance({ finRows: assetsCalc, registryByCode: registryByCode, events: mtdEvents, settings: s, asOf: AS_OF, recoveryByAsset: maps.itRecovery, maintByAsset: maps.itMaint });
    var noBook = assetsCalc.filter(function (r) { return !r.book_computed; }).length;
    var noUtil = assetsCalc.filter(function (r) { return r.utilization_pct == null; }).length;
    var whyBook = noBook ? noBook + ' aset belum punya data pembelian (Harga/Tanggal Beli) di Asset Registry' : '';
    var whyUtil = noUtil ? noUtil + ' aset tanpa data utilisasi dari monitoring' : '';
    var topAssets = itf.perAsset.slice().sort(function (a, b) { return b.tco - a.tco; }).slice(0, 10).map(function (a) { var reg = registryByCode[a.asset_code]; return { name: (reg && (reg.code || reg.name)) || a.asset_code, code: a.asset_code, cost: jt2(a.tco) }; });
    var downtimeTrend = months6.map(function (mo) {
      var evs = (events || []).filter(function (e) { return e.month === mo.month && !e.planned; });
      var val = evs.reduce(function (a, e) { return a + FIN.downtimeLoss(e, s) + Number(e.recovery_cost || 0); }, 0);
      return { bulan: mo.label, val: jt2(val), month: mo.month };
    });
    var cur = downtimeTrend[5] ? downtimeTrend[5].val : 0, prev = downtimeTrend[4] ? downtimeTrend[4].val : 0;
    var dtDelta = prev > 0 ? Math.round((cur - prev) / prev * 100) : 0;
    var showSlaSection = true;
    try { var dd = DSPL.loadDisplay(ctx.tenantId); showSlaSection = dd ? dd.showSlaSection !== false : true; } catch (e) {}
    var noSla = slasCalc.length === 0;
    var slaRows = slasCalc.map(function (c) {
      return Object.assign({}, c, { enabled: !st.disabledSlas.has(slaKey(c)), cukup: FIN.slaSufficient(c), siap: !!(c.scope_ref && c.period_start && c.period_end) });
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

  function render() {
    if (st.disposed) return;
    DS.destroyAll(st.charts);
    var specs = [];
    var body = DS.renderItFinance(FIN, vm(), specs);
    el.innerHTML = String(body);
    specs.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); });
    DS.mountCharts(st.charts, specs);
  }
  function onPeriodeChange() { st.periode = PER.getPeriode(); if (!st.disposed) render(); }
  var unsub = null;
  try { unsub = PER.onPeriodeChange(onPeriodeChange); } catch (e) {}

  async function reloadSla() { try { slaInputs = await DT.loadSlaInputs(ctx.tenantId, PER.asOfPeriod(st.periode)); } catch (e) {} }

  function onClick(e) {
    var det = e.target.closest && e.target.closest('[data-action="sla-detail"]');
    if (det) {
      var rows = vm().slaBermasalah, idx = Number(det.getAttribute('data-idx')), r = rows[idx];
      if (r) App.ui.modal.open({ title: r.service, sub: 'Rincian eksposur penalti SLA · ' + vm().periodeLabelStr, width: 460, body: DS.slaDetailBody(FIN, r) });
    }
  }
  async function onChange(e) {
    var sel = e.target.closest && e.target.closest('[data-periode-select]');
    if (sel) { PER.setPeriode(sel.value); st.periode = sel.value; await reloadSla(); render(); return; }
    var tg = e.target.closest && e.target.closest('[data-action="sla-toggle"]');
    if (tg) { var k = tg.getAttribute('data-key'); if (tg.checked) st.disabledSlas.delete(k); else st.disabledSlas.add(k); render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);

  (async function () {
    if (!ctx.tenantId) { render(); return; }
    try {
      var res = await Promise.all([API.AssetFinancials.list(ctx.tenantId), API.Assets.list(ctx.tenantId), API.Tickets.list(ctx.tenantId), API.Maintenance.list(ctx.tenantId), API.DowntimeEvents.list(ctx.tenantId), API.SlaContracts.list(ctx.tenantId), API.getFinanceSettings(ctx.tenantId)]);
      finRows = res[0] || []; registry = res[1] || []; tickets = res[2] || []; maintenance = res[3] || []; events = res[4] || []; slas = res[5] || []; settings = res[6] || FIN.DEFAULT_SETTINGS;
      await reloadSla();
    } catch (e) {}
    if (!st.disposed) render();
  })();
  render();

  return function () {
    st.disposed = true;
    if (unsub) { try { unsub(); } catch (e) {} }
    DS.destroyAll(st.charts);
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
