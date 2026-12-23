// Esthink Live Operations — replaces HEAD:src/screens/esthink/LiveOps.jsx
// Libs: lib/esthinkData.js, lib/esthinkAlerts.js (store read), lib/api.js (Tickets.list)
App.page('esthink-liveops', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  var E1 = window.EsthinkIntel, D, AL;
  try { D = await App.lib('lib/esthinkData.js'); AL = await App.lib('lib/esthinkAlerts.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var SRC_TYPE = { vision: 'Vision', pos: 'POS', csat: 'CSAT', iot: 'IoT', kds: 'KDS', crm: 'CRM' };
  var TICKET_STAGE = { New: 'Baru', Open: 'Diterima', Acknowledged: 'Diterima', Investigating: 'Dikerjakan', 'In Progress': 'Dikerjakan', Resolved: 'Menunggu Approval', 'Pending Approval': 'Menunggu Approval' };
  var st = { outlet: 'OUT-01', tickets: [] };
  var mock = E1.mockLoad('ok', 650);
  var chartDestroy = null, poll = null, disposed = false;
  // Tickets (best-effort, mirrors useEffect)
  (async function () {
    if (!ctx.tenantId) return;
    try {
      var api = await App.lib('lib/api.js');
      var d = await api.Tickets.list(ctx.tenantId);
      if (!disposed) { st.tickets = (d || []).filter(function (t) { return t.module === 'ESTHINK' && t.status !== 'Closed'; }); render(); }
    } catch (e) {}
  })();
  function fmtId(n) { return Number(n).toLocaleString('id-ID'); }
  function targetBar(label, actual, target, pct) {
    var clamped = Math.min(Math.max(pct, 0), 100);
    var color = pct >= 100 ? 'var(--up)' : pct >= 80 ? 'var(--cyan)' : 'var(--warn)';
    return h`<div><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:5px"><span style="color:var(--text-200);font-weight:500">${label}</span><span style="font-family:var(--font-mono);color:var(--text-100)">${actual} <span style="color:var(--text-300)">/ ${target}</span><span style="color:${color};margin-left:8px">${Math.round(pct)}%</span></span></div><div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${clamped}%;height:100%;background:${color};border-radius:4px;transition:width .4s"></div></div></div>`;
  }
  function queueBadge(s) {
    if (s === 'critical') return h`<span class="badge badge-critical">KRITIS</span>`;
    if (s === 'warn') return h`<span class="badge badge-warn">PERINGATAN</span>`;
    return h`<span class="badge badge-up">NORMAL</span>`;
  }
  function render() {
    if (disposed) return;
    var o = D.outletById(st.outlet);
    var isSetup = o && (o.status === 'setup' || o.zones === 0);
    var live = D.LIVE_TODAY[st.outlet] || D.LIVE_TODAY['OUT-01'];
    var seed = Math.max(D.activeOutlets().findIndex(function (x) { return x.id === st.outlet; }), 0) + 2;
    var outletQueues = (D.QUEUES || []).filter(function (q) { return q.outletId === st.outlet; });
    var openAlerts = E1.readAlerts(D, AL).filter(function (a) { return a.outletId === st.outlet && ['open', 'acknowledged'].indexOf(a.status) >= 0; });
    var capacity = o ? o.capacity : null;
    var occPct = capacity ? Math.round(live.occNow / capacity * 100) : null;
    var occTone = occPct == null ? 'text' : occPct > 85 ? 'down' : occPct > 70 ? 'warn' : 'cyan';
    var visitorsPct = Math.round(live.visitors / live.visitorsTarget * 100);
    var criticalQueue = outletQueues.some(function (q) { return q.status === 'critical'; });
    var loading = mock.isLoading(), error = mock.isError(), ready = mock.isReady();
    var sources = D.DATA_SOURCES || [];
    var body;
    if (isSetup) {
      body = ui.sectionCard({ body: ui.emptyState({ icon: 'Radio', title: 'Outlet dalam proses setup — sumber data belum aktif', hint: 'Selesaikan koneksi connector (Vision/POS) dan pemetaan zona sebelum KPI live dapat ditampilkan untuk outlet ini.', action: h`<button type="button" class="btn-sm-outline" data-action="intel-src">Buka Perangkat & Collector ${App.icon('ArrowRight', 12)}</button>` }) });
    } else {
      var queueBody = loading ? h`<table class="table"><thead><tr><th>Service Point</th><th>Antrian</th><th>Avg Tunggu</th><th>Status</th></tr></thead>${ui.tableSkeleton({ cols: 4, rows: 3 })}</table>`
        : outletQueues.length === 0 ? ui.emptyState({ icon: 'ListChecks', title: 'Tidak ada antrean aktif', hint: 'Semua service point di outlet ini berada di bawah threshold.' })
        : h`<table class="table"><thead><tr><th>Service Point</th><th>Antrian</th><th>Avg Tunggu</th><th>Status</th></tr></thead><tbody>${outletQueues.map(function (q) { return h`<tr data-action="intel-queue" style="cursor:pointer"><td style="font-weight:500;color:var(--text-100)">${q.sp}<div style="font-size:10.5px;color:var(--text-300)">${q.zone}</div></td><td><span style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:${q.length > 10 ? 'var(--down)' : q.length > 5 ? 'var(--warn)' : 'var(--up)'}">${q.length}</span><span style="font-size:10px;color:var(--text-300);margin-left:3px">org</span></td><td style="font-family:var(--font-mono);font-size:12px;color:${q.status !== 'ok' ? 'var(--down)' : 'var(--text-200)'}">${q.avgWait}</td><td>${queueBadge(q.status)}</td></tr>`; })}</tbody></table>`;
      var alertBody = loading ? h`<table class="table">${ui.tableSkeleton({ cols: 3, rows: 3 })}</table>`
        : openAlerts.length === 0 ? ui.emptyState({ title: 'Tidak ada alert aktif', hint: 'Semua KPI outlet ini dalam batas normal.' })
        : h`<div>${openAlerts.map(function (a, i) { return h`<div style="display:flex;align-items:center;gap:12px;padding:11px 16px;border-bottom:${i < openAlerts.length - 1 ? '1px solid var(--border-dim)' : 'none'}">${ui.severityBadge(a.severity)}<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:500;color:var(--text-100)">${a.rule} · ${a.zone}</div><div style="font-size:11px;color:var(--text-300);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.metric} ${a.current} (thr ${a.threshold}) · ${a.createdAt}</div></div><div style="display:flex;align-items:center;gap:8px;flex-shrink:0">${ui.alertStatusBadge(a.status)}<button type="button" class="btn-sm-outline" data-action="intel-open-alert" data-id="${a.id}">Buka</button></div></div>`; })}</div>`;
      var ticketBody = loading ? h`<table class="table">${ui.tableSkeleton({ cols: 3, rows: 3 })}</table>`
        : st.tickets.length === 0 ? ui.emptyState({ title: 'Tidak ada tiket berjalan', hint: 'Tiket ESTHINK yang belum Selesai muncul di sini.' })
        : h`<div>${st.tickets.slice(0, 5).map(function (t, i, arr) { return h`<div role="button" tabindex="0" data-action="intel-ticket" data-code="${t.code || ''}" style="display:flex;align-items:center;gap:12px;padding:11px 16px;cursor:pointer;border-bottom:${i < arr.length - 1 ? '1px solid var(--border-dim)' : 'none'}"><span class="badge badge-info">${TICKET_STAGE[t.status] || t.status}</span><div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:500;color:var(--text-100);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.title}</div><div style="font-size:11px;color:var(--text-300)">${t.code} · ${t.assignee || 'Belum ditugaskan'}</div></div><div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);flex-shrink:0">${t.priority}</div></div>`; })}</div>`;
      var srcBody = loading ? h`<div style="height:64px"></div>`
        : sources.length === 0 ? ui.emptyState({ icon: 'Wifi', title: 'Belum ada sumber data', hint: 'Hubungkan connector di Data & Administration, tab Perangkat & Collector.' })
        : h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px">${sources.map(function (s) { return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:11px 13px;background:var(--bg-surface)"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:8px"><span style="font-size:11.5px;font-weight:600;color:var(--text-100);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.name || SRC_TYPE[s.type] || s.type}</span>${ui.sourceStatusBadge(s.status)}</div><div style="font-size:11px;color:var(--text-300);margin-bottom:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${SRC_TYPE[s.type] || s.type} · ${s.vendor}</div>${ui.freshnessDot(s.freshnessSec)}</div>`; })}</div>`;
      body = h`${h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Pengunjung Hari Ini', value: fmtId(live.visitors), tone: 'cyan', icon: 'Users', sub: h`<span style="color:${visitorsPct >= 90 ? 'var(--up)' : 'var(--warn)'}">${visitorsPct}%</span> dari target ${fmtId(live.visitorsTarget)}`, methodology: D.METHODOLOGY.visitors, quality: 'good', freshnessSec: 12 })}${ui.kpiCard({ label: 'Current Occupancy', value: occPct == null ? undefined : occPct + '%', na: occPct == null, tone: occTone, icon: 'Gauge', sub: capacity ? fmtId(live.occNow) + ' / ' + fmtId(capacity) + ' kapasitas' : 'Kapasitas belum diisi', methodology: D.METHODOLOGY.occupancy, quality: capacity ? 'good' : 'insufficient', freshnessSec: 12 })}${ui.kpiCard({ label: 'Antrean Aktif', value: String(outletQueues.length), tone: criticalQueue ? 'down' : 'warn', icon: 'ListChecks', sub: outletQueues.length ? h`${outletQueues.filter(function (q) { return q.status === 'critical'; }).length} kritis · <span role="button" tabindex="0" data-action="intel-queue" style="color:var(--cyan);cursor:pointer">Service & Queue</span>` : 'Tidak ada antrean aktif' })}${ui.kpiCard({ label: 'Alert Aktif', value: String(openAlerts.length), tone: 'down', icon: 'AlertTriangle', sub: openAlerts.length ? 'perlu tindakan · SLA berjalan' : 'semua alert tertangani' })}</div>`}${ui.sectionCard({ title: 'Today vs Target', sub: (o ? o.name : '') + ' · progres terhadap target harian', style: 'margin-bottom:16px', body: loading ? h`<div style="height:96px"></div>` : error ? ui.errorState({ retryAction: 'intel-retry' }) : h`<div style="display:flex;flex-direction:column;gap:14px">${targetBar('Pengunjung', fmtId(live.visitors), fmtId(live.visitorsTarget), visitorsPct)}${targetBar('Revenue', 'Rp ' + live.revenue.toLocaleString('id-ID') + 'jt', 'Rp ' + live.revenueTarget + 'jt', live.revenue / live.revenueTarget * 100)}${targetBar('Conversion', live.conv.toLocaleString('id-ID') + '%', live.convTarget.toLocaleString('id-ID') + '%', live.conv / live.convTarget * 100)}</div>` })}<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:16px;margin-bottom:16px">${ui.sectionCard({ title: 'Live Traffic — Hari Ini', sub: 'pengunjung & transaksi per jam', actions: ui.methodologyTip(D.METHODOLOGY.visitors), body: h`${loading ? h`<div style="height:200px"></div>` : error ? ui.errorState({ retryAction: 'intel-retry' }) : h`<div data-e1-chart style="min-height:200px"></div>`}<div style="display:flex;gap:16px;justify-content:center;margin-top:6px">${[['Pengunjung', '#5821B6'], ['Transaksi', '#2DD4BF']].map(function (p) { return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px"><div style="width:10px;height:10px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span></div>`; })}</div>` })}${ui.sectionCard({ title: 'Live Queue Snapshot', sub: 'antrean aktif per service point', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="intel-queue">Detail ${App.icon('ArrowRight', 12)}</button>`, body: queueBody })}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">${ui.sectionCard({ title: 'Alert Aktif', sub: 'open · acknowledged', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="intel-alerts">Alert & Actions ${App.icon('ArrowRight', 12)}</button>`, body: alertBody })}${ui.sectionCard({ title: 'Tiket Berjalan', sub: 'tiket ESTHINK yang belum Selesai', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="intel-tickets">Lihat Tiket ${App.icon('ArrowRight', 12)}</button>`, body: ticketBody })}</div>${ui.sectionCard({ title: 'Kesehatan Sumber Data', sub: 'status connector & freshness seluruh source', actions: h`<button type="button" class="btn-sm-outline" data-action="intel-refresh">${App.icon('RefreshCw', 12)} Segarkan</button>`, body: h`${sources.some(function (s) { return s.status !== 'active'; }) ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: h`Sebagian sumber tidak <b>active</b> — KPI yang bergantung pada sumber tersebut dapat ditandai <b>PARTIAL/INSUFFICIENT</b> hingga koneksi pulih.` })}</div>` : ''}${srcBody}` })}`;
    }
    el.innerHTML = String(ui.esthinkPage({ title: 'Live Operations', subtitle: 'Kondisi outlet hari ini — traffic, occupancy, antrean, alert, dan tiket berjalan', actions: h`<span data-e1-outletwrap>${ui.outletFilter({ outlets: D.activeOutlets(), value: st.outlet, allowAll: false })}</span>`, body: body }));
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
    if (!isSetup && ready) {
      var cEl = el.querySelector('[data-e1-chart]');
      var data = D.hourlyTraffic(seed);
      if (cEl) ui.chart(cEl, { type: 'area', height: 200, legend: false, categories: data.map(function (s) { return s.t; }), series: [{ name: 'Pengunjung', data: data.map(function (s) { return s.v; }) }, { name: 'Transaksi', data: data.map(function (s) { return s.tx; }) }], colors: ['#5821B6', '#2DD4BF'] }).then(function (d) { if (!disposed) chartDestroy = d; }).catch(function () {});
    }
  }
  function restartPoll() { if (poll) clearInterval(poll); poll = setInterval(function () { if (mock.isReady()) { render(); clearInterval(poll); } }, 100); }
  function onOutlet(e) {
    var t = e.target.closest && e.target.closest('[data-e1-outletwrap]');
    if (t && e.detail) { st.outlet = e.detail.value; render(); }
  }
  function onClick(e) {
    var q = function (sel) { return e.target.closest && e.target.closest(sel); };
    if (q('[data-action="intel-retry"]')) { mock.reload(); render(); restartPoll(); return; }
    if (q('[data-action="intel-src"]')) { ctx.navigate('esthink-admin', { _tab: 'devices' }); return; }
    if (q('[data-action="intel-queue"]')) { ctx.navigate('esthink-queue'); return; }
    if (q('[data-action="intel-alerts"]')) { ctx.navigate('esthink-alerts'); return; }
    var oa = q('[data-action="intel-open-alert"]'); if (oa) { ctx.navigate('esthink-alerts', { alertId: oa.getAttribute('data-id') }); return; }
    if (q('[data-action="intel-tickets"]')) { ctx.navigate('ticket-all', { module: 'ESTHINK' }); return; }
    var tk = q('[data-action="intel-ticket"]'); if (tk) { ctx.navigate('ticket-all', { ticketCode: tk.getAttribute('data-code') }); return; }
    if (q('[data-action="intel-refresh"]')) { mock.reload(); render(); ui.toast('success', 'Data live outlet disegarkan'); restartPoll(); }
  }
  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute) {
      var a = e.target.getAttribute('data-action');
      if (a === 'intel-queue') { e.preventDefault(); ctx.navigate('esthink-queue'); }
      if (a === 'intel-ticket') { e.preventDefault(); ctx.navigate('ticket-all', { ticketCode: e.target.getAttribute('data-code') }); }
    }
  }
  el.addEventListener('click', onClick); el.addEventListener('keydown', onKey); el.addEventListener('va3:outlet-change', onOutlet);
  render(); restartPoll();
  return function () { disposed = true; mock.destroy(); if (poll) clearInterval(poll); if (chartDestroy) try { chartDestroy(); } catch (e) {} el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); el.removeEventListener('va3:outlet-change', onOutlet); };
});
