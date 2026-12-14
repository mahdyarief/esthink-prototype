// Lumora BI Management Dashboard — replaces HEAD:src/screens/LumoraDashboard.jsx
// Libs: lib/api.js (getSeries, RetailAlerts)
// Tabs: none. Filters: site selector (client-side only, as in React).
App.page('lumora-dashboard', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var API;
  try { API = await App.lib('lib/api.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var alertFromDB = function (a) { return { id: a.code, zone: a.zone, type: a.type, detail: a.detail, ts: a.ts, sev: a.severity }; };
  var SITES = ['Mall Kelapa Gading — Toko Utama', 'Plaza Senayan — Outlet B2', 'Lippo Mall Puri — Gerai F&B'];

  var state = {
    site: SITES[0],
    siteOpen: false,
    hourlyVisitors: [],
    funnelData: [],
    topZones: [],
    activeAlerts: [],
    loaded: false
  };

  var chartDestroy = null, disposed = false, chartSeq = 0;

  var totalVisitors = 1842, conversion = '15.6%', avgDwell = '5m 48s';

  function kpi(list) {
    return list.map(function (k) {
      return h`<div class="kpi ${k.c}">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value" style="color:${k.color};font-size:${k.val.length > 6 ? 18 : 24}px">${k.val}</div>
        <div style="font-size:10px;color:var(--text-300);margin-top:2px">${k.sub}</div>
        ${App.icon('Users', 40, { class: 'kpi-icon' })}
      </div>`;
    });
  }

  function alertRow(a) {
    var critical = a.sev === 'critical';
    return h`<div style="display:flex;align-items:center;gap:12px;padding:10px 16px;background:${critical ? 'var(--down-dim)' : 'var(--warn-dim)'};border:1px solid ${critical ? 'rgba(220,38,38,.2)' : 'rgba(245,158,11,.2)'};border-radius:var(--radius)">
      ${App.icon('AlertTriangle', 14, { style: 'color:' + (critical ? 'var(--down)' : 'var(--warn)') + ';flex-shrink:0' })}
      <div style="flex:1">
        <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${a.zone}</span>
        <span style="font-size:11px;font-family:var(--font-mono);color:${critical ? 'var(--down)' : 'var(--warn)'};margin-left:8px">${a.type}</span>
        <span style="font-size:11.5px;color:var(--text-200);margin-left:12px">${a.detail}</span>
      </div>
      <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.ts}</span>
      <button class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="font-size:11px;opacity:.5;cursor:not-allowed">Acknowledge</button>
    </div>`;
  }

  function funnelRows() {
    var f = state.funnelData || [];
    return f.map(function (row, i) {
      var pct = f[0] && f[0].value ? Math.round(row.value / f[0].value * 100) : 0;
      var dropPct = i > 0 && f[i - 1].value ? Math.round((1 - row.value / f[i - 1].value) * 100) : null;
      return h`<div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px">
          <span style="color:var(--text-200);font-weight:500">${row.name}</span>
          <div style="display:flex;gap:10px;align-items:center">
            ${dropPct ? h`<span style="font-size:10px;color:var(--down)">▼ ${dropPct}% drop</span>` : ''}
            <span style="font-family:var(--font-mono);color:var(--text-100);font-weight:600">${row.value.toLocaleString('id-ID')}</span>
          </div>
        </div>
        <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden">
          <div style="width:${pct}%;height:100%;background:${row.fill};border-radius:4px;transition:width .4s"></div>
        </div>
      </div>`;
    });
  }

  function zoneRows() {
    return (state.topZones || []).map(function (z) {
      var status = '';
      if (z.status === 'queue') status = h`<span class="badge badge-critical">Antrian</span>`;
      else if (z.status === 'normal') status = h`<span class="badge badge-up">Normal</span>`;
      else if (z.status === 'low') status = h`<span class="badge badge-warn">Traffic Rendah</span>`;
      return h`<tr>
        <td style="font-weight:500;color:var(--text-100)">${z.zone}</td>
        <td style="font-family:var(--font-mono);font-size:12px">${z.visitors}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:var(--warn)">${z.dwell}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:${parseFloat(z.conv) > 30 ? 'var(--up)' : 'var(--text-100)'}">${z.conv}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">${z.revenue}</td>
        <td>${status}</td>
      </tr>`;
    });
  }

  function render() {
    if (disposed) return;
    el.innerHTML = String(h`<div class="esthink-theme">
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:10px;font-weight:700;letter-spacing:0.08em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:2px 8px;border-radius:4px">ESTHINK</span>
            <span style="font-size:10px;color:var(--text-300)">Retail & F&B</span>
          </div>
          <h1 class="page-title">BI Management Dashboard</h1>
          <div class="page-sub">Analitik jumlah pengunjung & tingkat konversi toko secara real-time</div>
        </div>
        <div style="position:relative">
          <button class="btn-sm-outline" data-action="toggle-site-menu" style="min-width:260px;justify-content:space-between">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px">${state.site}</span>
            <span style="margin-left:4px">▾</span>
          </button>
          ${state.siteOpen ? h`<div style="position:absolute;top:calc(100% + 6px);right:0;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);min-width:280px;z-index:50;box-shadow:var(--shadow-md)">
            ${SITES.map(function (s) {
              return h`<div data-action="pick-site" data-site="${s}" style="padding:9px 14px;font-size:12px;cursor:pointer;color:${s === state.site ? 'var(--cyan)' : 'var(--text-200)'};background:${s === state.site ? 'var(--cyan-dim)' : 'transparent'}">${s}</div>`;
            })}
          </div>` : ''}
        </div>
      </div>

      <div class="g4 mb-4">
        ${kpi([
          { label: 'Pengunjung Hari Ini', val: totalVisitors.toLocaleString('id-ID'), sub: '+12% vs kemarin', c: 'c-cyan', color: 'var(--cyan)' },
          { label: 'Conversion Rate', val: conversion, sub: 'vs baseline 14.2%', c: 'c-up', color: 'var(--up)' },
          { label: 'Avg Dwell Time', val: avgDwell, sub: 'vs target 5m 00s', c: 'c-warn', color: 'var(--warn)' },
          { label: 'Status Antrian', val: '1 SPIKE', sub: 'Checkout 1 kritis', c: 'c-down', color: 'var(--down)' }
        ])}
      </div>

      ${state.activeAlerts.length ? h`<div style="margin-bottom:16px;display:flex;flex-direction:column;gap:6px">
        ${state.activeAlerts.map(alertRow)}
      </div>` : ''}

      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Tren Pengunjung — Hari Ini per Jam</div>
          <div data-chart="hourly" style="min-height:180px;height:180px"></div>
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Conversion Funnel — Hari Ini</div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">${funnelRows()}</div>
          <div style="margin-top:12px;padding:8px 12px;background:var(--bg-overlay);border-radius:6px;font-size:11.5px">
            <span style="color:var(--text-300)">Conversion rate: </span>
            <span style="color:var(--up);font-weight:700;font-family:var(--font-mono)">${conversion}</span>
            <span style="color:var(--text-300);margin-left:16px">Revenue: </span>
            <span style="color:var(--cyan);font-weight:700">Rp 69.2jt</span>
          </div>
        </div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
          <span class="sect-lbl">Performa per Zona — Hari Ini</span>
          <span style="font-size:11px;color:var(--text-300)">Update terakhir: 14:24 WIB</span>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr>
            <th>Zona</th><th>Pengunjung</th><th>Avg Dwell</th>
            <th>Conversion</th><th>Revenue</th><th>Status</th>
          </tr></thead>
          <tbody>${zoneRows()}</tbody>
        </table></div>
      </div>
    </div>`);

    drawChart();
  }

  function drawChart() {
    var seq = ++chartSeq;
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
    if (!state.hourlyVisitors.length) return;
    var target = el.querySelector('[data-chart="hourly"]');
    if (!target) return;
    ui.chart(target, {
      type: 'area',
      height: 180,
      categories: state.hourlyVisitors.map(function (d) { return d.t; }),
      series: [{ name: 'Pengunjung', data: state.hourlyVisitors.map(function (d) { return d.v; }) }],
      colors: ['#5821B6'],
      yFormatter: function (v) { return String(v); }
    }).then(function (destroy) {
      if (disposed || seq !== chartSeq) { try { destroy(); } catch (e) {} return; }
      chartDestroy = destroy;
    }).catch(function () {});
  }

  function onClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t || !el.contains(t)) return;
    var action = t.getAttribute('data-action');
    if (action === 'toggle-site-menu') { state.siteOpen = !state.siteOpen; render(); }
    else if (action === 'pick-site') { state.site = t.getAttribute('data-site'); state.siteOpen = false; render(); }
  }
  el.addEventListener('click', onClick);

  render();

  var tenantId = ctx.tenantId;
  if (tenantId) {
    Promise.all([
      API.getSeries(tenantId, 'lumora.hourly'),
      API.getSeries(tenantId, 'lumora.funnel'),
      API.getSeries(tenantId, 'lumora.topzones'),
      API.RetailAlerts.list(tenantId)
    ]).then(function (r) {
      if (disposed) return;
      state.hourlyVisitors = r[0] || [];
      state.funnelData = r[1] || [];
      state.topZones = r[2] || [];
      state.activeAlerts = (r[3] || []).map(alertFromDB);
      state.loaded = true;
      render();
    }).catch(function () { /* React: catch(()=>{}) — blank sections, no error card */ });
  }

  return function () {
    disposed = true;
    el.removeEventListener('click', onClick);
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
  };
});
