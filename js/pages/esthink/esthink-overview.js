// Esthink Overview — replaces HEAD:src/screens/esthink/Overview.jsx (+ IntelFilterBar.jsx)
// Libs: lib/esthinkData.js, lib/intelFilter.js, lib/esthinkAlerts.js (store read, no hook)
App.page('esthink-overview', async function (el, ctx) {
  var h = App.h, ui = App.ui, E1 = null;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  E1 = window.EsthinkIntel;
  var D, IF, AL;
  try { D = await App.lib('lib/esthinkData.js'); IF = await App.lib('lib/intelFilter.js'); AL = await App.lib('lib/esthinkAlerts.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var ROLE_VIEW = { super_admin: 'Executive Overview', executive: 'Executive Overview', company_user: 'Outlet Overview', outlet_mgr: 'Outlet Overview', ops: 'Operations', commercial: 'Sales & Conversion', cx: 'Experience' };
  var role = (ctx.state && ctx.state.auth && ctx.state.auth.role) || 'company_user';
  var f = E1.createIntelFilter(IF, { interval: true, comparison: 'full', seed: 2 });
  var mock = E1.mockLoad('ok', 650);
  var kills = [], chartDestroy = null, poll = null, disposed = false;
  function alerts() { return E1.readAlerts(D, AL).filter(function (a) { return ['open', 'acknowledged'].indexOf(a.status) >= 0; }); }
  function legend() { return h`<div style="display:flex;gap:16px;justify-content:center;margin-top:6px">${[['Pengunjung', '#5821B6'], ['Transaksi', '#2DD4BF']].map(function (p) { return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px"><div style="width:10px;height:10px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span></div>`; })}</div>`; }
  function render() {
    if (disposed) return;
    var kini = IF.ringkas(f.from, f.to, 2);
    var lalu = f.cmpRange ? IF.ringkas(f.cmpRange.from, f.cmpRange.to, 2) : null;
    var dVisitor = lalu ? IF.delta(kini.visitor, lalu.visitor) : null;
    var dConv = (lalu && kini.conv != null && lalu.conv != null) ? kini.conv - lalu.conv : null;
    var labelCmp = f.compare === 'week' ? 'minggu sebelumnya' : 'periode sebelumnya';
    var seri = IF.buildSeries(f.from, f.to, f.interval, 2);
    var roleView = ROLE_VIEW[role] || 'Executive Overview';
    var crit = alerts();
    var critCount = crit.filter(function (a) { return a.severity === 'critical'; }).length;
    var loading = mock.isLoading(), error = mock.isError(), ready = mock.isReady();
    var funnel = D.funnel || [];
    var nz = h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;font-size:11px;color:var(--text-300)"><span style="font-family:var(--font-mono);letter-spacing:.06em">NORTH-STAR</span>${['Traffic', 'Behavior', 'Service', 'Transaction', 'Experience', 'Action'].map(function (s, i) { return h`<span style="display:flex;align-items:center;gap:8px">${i > 0 ? App.icon('ChevronRight', 12, { style: 'color:var(--border-bright)' }) : ''}<span style="color:var(--text-200);font-weight:500">${s}</span></span>`; })}</div>`;
    var kpis = h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Pengunjung', value: kini.visitor.toLocaleString('id-ID'), tone: 'cyan', icon: 'Users', sub: h`${E1.deltaText(dVisitor)}${dVisitor != null ? ' vs ' + labelCmp : ''}`, methodology: D.METHODOLOGY.visitors, quality: 'good', freshnessSec: 12 })}${ui.kpiCard({ label: 'Conversion Rate', value: String(kini.conv.toFixed(1)).replace('.', ',') + '%', tone: 'up', icon: 'TrendingUp', sub: h`${E1.deltaText(dConv, { pp: true })}${dConv != null ? ' vs ' + labelCmp : ''}`, methodology: D.METHODOLOGY.conversion, quality: 'good' })}${ui.kpiCard({ label: 'Revenue / Visitor', value: 'Rp 47rb', tone: 'cyan', icon: 'ShoppingBag', sub: 'Net · 6 outlet aktif', methodology: D.METHODOLOGY.rpv, quality: 'partial' })}${ui.kpiCard({ label: 'Alert Kritis Aktif', value: String(critCount), tone: 'down', icon: 'AlertTriangle', sub: 'perlu tindakan · SLA berjalan' })}</div>`;
    var trendBody = loading ? h`<div style="height:200px"></div>` : error ? ui.errorState({ retryAction: 'intel-retry' }) : h`<div data-e1-chart style="min-height:200px"></div>`;
    var funnelRows = funnel.map(function (ff, i) {
      var pct = Math.round(ff.value / funnel[0].value * 100);
      var drop = i > 0 ? Math.round((1 - ff.value / funnel[i - 1].value) * 100) : null;
      return h`<div><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-200);font-weight:500">${ff.name}</span><div style="display:flex;gap:10px;align-items:center">${drop != null ? h`<span style="font-size:10px;color:var(--down)">▼ ${drop}%</span>` : ''}<span style="font-family:var(--font-mono);color:var(--text-100);font-weight:600">${ff.value.toLocaleString('id-ID')}</span></div></div><div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${ff.fill};border-radius:4px;transition:width .4s"></div></div></div>`;
    });
    var benchRows = (D.BENCHMARK || []).map(function (b) {
      return h`<tr data-action="intel-goto-benchmark" style="cursor:pointer"><td style="font-family:var(--font-mono);color:var(--text-300)">${b.rank != null ? b.rank : '—'}</td><td style="font-weight:500;color:var(--text-100);font-size:12.5px">${b.name}</td><td style="font-family:var(--font-mono);font-size:12px;color:${b.excluded ? 'var(--text-300)' : 'var(--cyan)'}">${b.conv != null ? b.conv + '%' : 'N/A'}</td><td style="font-family:var(--font-mono);font-size:12px">${b.rpv != null ? 'Rp ' + b.rpv + 'rb' : '—'}</td><td style="font-family:var(--font-mono);font-size:12px">${b.csat != null ? h`<span style="display:inline-flex;align-items:center;gap:3px">${App.icon('Star', 10, { style: 'color:var(--warn)' })}${b.csat}</span>` : '—'}</td><td>${ui.qualityBadge(b.quality, true)}</td></tr>`;
    });
    var alertBody;
    if (loading) alertBody = h`<table class="table">${ui.tableSkeleton({ cols: 3, rows: 4 })}</table>`;
    else if (crit.length === 0) alertBody = ui.emptyState({ title: 'Tidak ada exception aktif', hint: 'Semua KPI dalam batas normal.' });
    else alertBody = h`<div>${crit.slice(0, 4).map(function (a, i) { return h`<div role="button" tabindex="0" data-action="intel-open-alert" data-id="${a.id}" aria-label="Buka alert ${a.id}" style="display:flex;align-items:center;gap:12px;padding:11px 16px;cursor:pointer;border-bottom:${i < 3 ? '1px solid var(--border-dim)' : 'none'}">${ui.severityBadge(a.severity)}<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:500;color:var(--text-100)">${a.rule} · ${a.zone}</div><div style="font-size:11px;color:var(--text-300);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.outlet} · ${a.metric} ${a.current} (thr ${a.threshold})</div></div><div style="text-align:right;flex-shrink:0">${ui.alertStatusBadge(a.status)}<div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px">${a.createdAt}</div></div></div>`; })}</div>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Overview', subtitle: 'Ringkasan KPI, tren, dan prioritas lintas outlet · tampilan default: ' + roleView,
      body: h`${E1.intelBar({ f: f, outlets: D.OUTLETS, IF: IF })}${nz}${kpis}<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'warn', body: h`<b>Caveat metodologi:</b> denominator visitor pada KPI Retail masih dapat mencakup staff. Staff filtering aktif di 4 dari 6 outlet — KPI outlet lain diberi label ${ui.qualityBadge('partial', true)} hingga tervalidasi.` })}</div><div style="display:grid;grid-template-columns:1.5fr 1fr;gap:16px;margin-bottom:16px">${ui.sectionCard({ title: 'Tren Pengunjung & Transaksi', sub: IF.intervalById(f.interval).label.toLowerCase() + ' · ' + f.days + ' hari · ' + seri.length + ' titik', actions: ui.methodologyTip(D.METHODOLOGY.visitors), body: h`${trendBody}${!error ? legend() : ''}` })}${ui.sectionCard({ title: 'Funnel — Traffic ke Transaksi', actions: ui.methodologyTip(D.METHODOLOGY.conversion), body: h`<div style="display:flex;flex-direction:column;gap:9px;margin-top:2px">${funnelRows}</div><div style="margin-top:14px">${ui.aiNarrative({ cites: 'Funnel drop Queue→Transaction 53% · ALT-1042', body: h`Drop terbesar terjadi pada tahap <b>Queue/Service → Transaction (53%)</b>, terkonsentrasi di outlet Kelapa Gading (antrean Checkout melewati threshold). Menutup alert antrean berpotensi memulihkan sebagian transaksi.` })}</div>` })}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">${ui.sectionCard({ title: 'Prioritas — Exception Aktif', sub: 'diurutkan berdasarkan severity & impact', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="intel-open-alerts">Alert & Actions ${App.icon('ArrowRight', 12)}</button>`, body: alertBody })}${ui.sectionCard({ title: 'Ranking Outlet — Conversion (cohort Retail)', sub: 'hanya cohort sebanding; outlet quality rendah di-flag', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="intel-goto-benchmark">Benchmark ${App.icon('ArrowRight', 12)}</button>`, body: h`<table class="table"><thead><tr><th>#</th><th>Outlet</th><th>Conversion</th><th>RPV</th><th>CSAT</th><th>Quality</th></tr></thead><tbody>${benchRows}</tbody></table>` })}</div>`
    }));
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
    if (ready) {
      var cEl = el.querySelector('[data-e1-chart]');
      if (cEl) ui.chart(cEl, { type: 'area', height: 200, legend: false, categories: seri.map(function (s) { return s.t; }), series: [{ name: 'Pengunjung', data: seri.map(function (s) { return s.v; }) }, { name: 'Transaksi', data: seri.map(function (s) { return s.tx; }) }], colors: ['#5821B6', '#2DD4BF'] }).then(function (d) { if (!disposed) chartDestroy = d; }).catch(function () {});
    }
    E1.wireIntelBar(el, f, render);
  }
  function onClick(e) {
    var retry = e.target.closest && e.target.closest('[data-action="intel-retry"]');
    if (retry) { mock.reload(); render(); poll = setInterval(function () { if (mock.isReady()) { render(); clearInterval(poll); } }, 100); return; }
    var oa = e.target.closest && e.target.closest('[data-action="intel-open-alerts"]');
    if (oa) { ctx.navigate('esthink-alerts'); return; }
    var gb = e.target.closest && e.target.closest('[data-action="intel-goto-benchmark"]');
    if (gb) { ctx.navigate('esthink-benchmark'); return; }
    var al = e.target.closest && e.target.closest('[data-action="intel-open-alert"]');
    if (al) { ctx.navigate('esthink-alerts', { alertId: al.getAttribute('data-id') }); return; }
  }
  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-action') === 'intel-open-alert') { e.preventDefault(); ctx.navigate('esthink-alerts', { alertId: e.target.getAttribute('data-id') }); }
  }
  el.addEventListener('click', onClick); el.addEventListener('keydown', onKey);
  render();
  poll = setInterval(function () { if (mock.isReady()) { render(); clearInterval(poll); } }, 100);
  return function () { disposed = true; mock.destroy(); if (poll) clearInterval(poll); if (chartDestroy) try { chartDestroy(); } catch (e) {} el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); };
});
