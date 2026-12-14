// Servers & Applications — port of HEAD:src/screens/ServersApps.jsx (Recharts -> App.ui.chart combo).
// Libs: lib/api.js (Assets). Monitoring view over Asset Registry; measurements simulated deterministically.
App.page('servers', async function (el, ctx) {
  var h = App.h;
  var API = null;
  try {
    API = await App.lib('lib/api.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var tenantId = ctx.tenantId || null;
  var initTab = ctx.params && (ctx.params._tab === 'apps' || ctx.params._tab === 'servers') ? ctx.params._tab : 'servers';

  var HOURS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'];
  function seedOf(code) {
    var n = 7;
    var s = String(code);
    for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
    return n;
  }
  function rnd(seed, i, lo, hi) { return lo + ((Math.sin(seed + i * 12.9898) * 43758.5453) % 1 + 1) % 1 * (hi - lo); }

  // Pengukuran server. CPU mengikuti kolom util dari polling bila ada.
  function measureServer(a) {
    var s = seedOf(a.id);
    var cpu = a.util != null ? Math.round(a.util) : Math.round(rnd(s, 1, 15, 80));
    var down = a.status === 'down';
    return {
      cpu: down ? 0 : cpu,
      mem: down ? 0 : Math.round(rnd(s, 2, 35, 90)),
      disk: Math.round(rnd(s, 3, 30, 88)),
      uptime: down ? '—' : (Math.round(rnd(s, 4, 3, 180)) + ' hari'),
      status: down ? 'down' : (cpu >= 90 ? 'warn' : 'up'),
      hourly: HOURS.map(function (t, i) { return down ? null : Math.max(2, Math.min(99, Math.round(cpu + rnd(s, 10 + i, -14, 14)))); }),
    };
  }

  // Pengukuran satu endpoint. RPS & error rate hanya ada bila aplikasi Web mengekspos metrics.
  function measureEndpoint(app, ep, i) {
    var s = seedOf(app.id + '-' + i);
    var latency = Math.round(rnd(s, 1, ep.kind === 'db' ? 2 : 40, ep.kind === 'db' ? 12 : 260));
    var hasMetrics = ep.kind === 'web' && app.app_metrics && app.app_metrics.on;
    var err = hasMetrics ? +rnd(s, 3, 0, 2.4).toFixed(2) : null;
    return {
      target: ep.kind === 'db' ? ((ep.protocol || 'TCP') + ' ' + ep.host + ':' + ep.port) : ((ep.method || 'GET') + ' ' + ep.url),
      latency: latency,
      rps: hasMetrics ? Math.round(rnd(s, 2, 20, 900)) : null,
      err: err,
      status: latency > 200 || (err != null && err > 1) ? 'warn' : 'up',
    };
  }

  function barHtml(val) {
    var warn = 75, crit = 90;
    var color = val > crit ? 'var(--down)' : val >= warn ? 'var(--warn)' : 'var(--up)';
    return h`<div style="display:flex;align-items:center;gap:8"><div style="flex:1;height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${val}%;height:100%;background:${color};border-radius:3px;transition:width .4s ease"></div></div><span style="font-family:var(--font-mono);font-size:11px;color:${color};min-width:32px;text-align:right">${val}%</span></div>`;
  }
  function naHtml() { return h`<span style="color:var(--text-300);font-family:var(--font-mono);font-size:11px" title="Metrics endpoint tidak dikonfigurasi">n/a</span>`; }
  var latColor = function (ms) { return ms > 200 ? 'var(--down)' : ms > 100 ? 'var(--warn)' : 'var(--up)'; };
  var errColor = function (e) { return e > 1 ? 'var(--down)' : e > 0.1 ? 'var(--warn)' : 'var(--up)'; };
  var tdCenter = 'text-align:center;padding:32px;color:var(--text-300);font-size:12px';

  var st = {
    disposed: false,
    tab: initTab, selUuid: null, site: 'Semua',
    assets: null, err: null, openApp: null,
    charts: new Set(), chartPromises: [],
  };
  function destroyCharts() {
    st.chartPromises.forEach(function (p) { try { if (p.destroy) p.destroy(); } catch (e) {} });
    st.charts.forEach(function (d) { try { d(); } catch (e) {} });
    st.chartPromises = []; st.charts.clear();
  }

  function derive() {
    var all = st.assets || [];
    var serverRows = all.filter(function (a) { return a.type === 'Server' && a.status !== 'decom'; }).map(function (a) {
      return Object.assign({}, a, measureServer(a));
    });
    var appRows = all.filter(function (a) { return a.type === 'Application' && a.status !== 'decom'; }).map(function (a) {
      var eps = (a.app_endpoints || []).map(function (ep, i) { return measureEndpoint(a, ep, i); });
      var rpsList = eps.map(function (e) { return e.rps; }).filter(function (v) { return v != null; });
      var errEps = eps.filter(function (e) { return e.err != null; });
      return Object.assign({}, a, {
        eps: eps,
        latency: eps.length ? Math.max.apply(null, eps.map(function (e) { return e.latency; })) : null,
        rps: rpsList.length ? rpsList.reduce(function (t, v) { return t + v; }, 0) : null,
        // Error rate aplikasi = rata-rata tertimbang RPS, bukan rata-rata biasa.
        err: errEps.length ? +(errEps.reduce(function (t, e) { return t + e.err * e.rps; }, 0) / errEps.reduce(function (t, e) { return t + e.rps; }, 0)).toFixed(2) : null,
        status: eps.some(function (e) { return e.status !== 'up'; }) ? 'warn' : 'up',
      });
    });
    var sites = ['Semua'].concat(Array.from(new Set(serverRows.map(function (s) { return s.site; }).filter(Boolean))).sort());
    var shownServers = serverRows.filter(function (s) { return st.site === 'Semua' || s.site === st.site; });
    var live = shownServers.filter(function (s) { return s.status !== 'down'; });
    var cpuTrend = HOURS.map(function (t, i) {
      var vals = live.map(function (s) { return s.hourly[i]; }).filter(function (v) { return v != null; });
      return {
        t: t,
        avg: vals.length ? Math.round(vals.reduce(function (x, v) { return x + v; }, 0) / vals.length) : null,
        max: vals.length ? Math.max.apply(null, vals) : null,
      };
    });
    function avgOf(k) { return live.length ? (Math.round(live.reduce(function (n, s) { return n + (s[k] || 0); }, 0) / live.length) + '%') : '—'; }
    var selRow = st.selUuid ? (serverRows.find(function (s) { return s._uuid === st.selUuid; }) || null) : null;
    return { serverRows: serverRows, appRows: appRows, sites: sites, shownServers: shownServers, live: live, cpuTrend: cpuTrend, avgOf: avgOf, selRow: selRow };
  }

  function mountChart(d) {
    var host = el.querySelector('[data-chart="sv-cpu"]');
    if (!host || !App.ui || typeof App.ui.chart !== 'function') return;
    var p = App.ui.chart(host, {
      type: 'combo',
      categories: HOURS,
      height: 140,
      legend: true,
      yaxis: [{ min: 0, max: 100 }],
      yFormatter: function (v) { return v == null ? '—' : v + '%'; },
      series: [
        { name: 'Rata-rata semua server', type: 'area', color: '#FFB800', data: d.cpuTrend.map(function (r) { return r.avg; }) },
        { name: 'Server tertinggi', type: 'line', dashed: true, color: '#DC2626', data: d.cpuTrend.map(function (r) { return r.max; }) },
      ],
    });
    st.chartPromises.push(p);
    if (p && p.then) p.then(function (dd) { if (!st.disposed) st.charts.add(dd); }).catch(function () {});
  }

  function render() {
    if (st.disposed) return;
    destroyCharts();
    var d = derive();
    var kpis = [
      { label: 'Server UP', val: d.shownServers.filter(function (s) { return s.status === 'up'; }).length + '/' + d.shownServers.length, c: 'c-up', color: 'var(--up)' },
      { label: 'Warning', val: d.shownServers.filter(function (s) { return s.status === 'warn'; }).length, c: 'c-warn', color: 'var(--warn)' },
      { label: 'CPU Avg', val: d.avgOf('cpu'), c: 'c-cyan', color: 'var(--cyan)' },
      { label: 'Memory Avg', val: d.avgOf('mem'), c: 'c-warn', color: 'var(--warn)' },
    ];
    var loadingRow = h`<tr><td colspan="9" style="${tdCenter}">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;

    var body;
    if (st.tab === 'servers') {
      var serverRowsHtml;
      if (st.assets === null) {
        serverRowsHtml = loadingRow;
      } else if (d.shownServers.length === 0) {
        serverRowsHtml = h`<tr><td colspan="9" style="${tdCenter}">Belum ada aset bertipe Server di Asset Registry.</td></tr>`;
      } else {
        serverRowsHtml = d.shownServers.map(function (s) {
          var on = st.selUuid === s._uuid;
          return h`<tr data-action="sv-sel" data-uuid="${s._uuid}"${on ? h` class="selected"` : ''} style="cursor:pointer"><td><span class="dot ${s.status}" style="margin-left:6px"></span></td><td><div style="font-weight:500;color:var(--text-100)">${s.name}</div><div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${s.id} · ${s.ip}</div></td><td>${s.srv_role ? h`<span class="badge badge-cyan">${s.srv_role}</span>` : h`<span style="color:var(--text-300)">—</span>`}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${s.os || '—'}</td><td style="color:var(--text-200)">${s.site}</td><td style="min-width:120px">${barHtml(s.cpu)}</td><td style="min-width:120px">${barHtml(s.mem)}</td><td style="min-width:120px">${barHtml(s.disk)}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${s.uptime}</td></tr>`;
        });
      }
      body = h`<div class="table-container"><table class="table dtable">
        <thead><tr><th>Status</th><th>Server</th><th>Tipe Server</th><th>OS</th><th>Site</th><th>CPU</th><th>Memory</th><th>Disk</th><th>Uptime</th></tr></thead>
        <tbody>${serverRowsHtml}</tbody>
      </table></div>`;
    } else {
      var appRowsHtml;
      if (st.assets === null) {
        appRowsHtml = loadingRow;
      } else if (d.appRows.length === 0) {
        appRowsHtml = h`<tr><td colspan="9" style="${tdCenter}">Belum ada aset bertipe Application di Asset Registry.</td></tr>`;
      } else {
        appRowsHtml = d.appRows.map(function (a) {
          var open = st.openApp === a._uuid;
          var detail = '';
          if (open) {
            var note = a.eps.some(function (e) { return e.rps == null; })
              ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.5">${a.app_subtype === 'Database' ? 'Cek TCP hanya mengukur latency dan ketersediaan port — RPS dan error rate tidak tersedia.' : 'RPS dan error rate muncul setelah metrics endpoint diisi di Asset Registry.'}</div>` : '';
            detail = h`<tr><td></td><td colspan="8" style="padding:4px 12px 12px;background:var(--bg-overlay)"><div class="table-container"><table class="table dtable" style="background:transparent"><thead><tr><th>Status</th><th>Endpoint</th><th>Latency</th><th>RPS</th><th>Error Rate</th></tr></thead><tbody>${a.eps.map(function (e) { return h`<tr><td><span class="dot ${e.status}" style="margin-left:6px"></span></td><td class="mono" style="font-size:11px;color:var(--cyan);word-break:break-all">${e.target}</td><td><span style="font-family:var(--font-mono);font-size:12px;color:${latColor(e.latency)}">${e.latency} ms</span></td><td>${e.rps != null ? h`<span style="font-family:var(--font-mono);font-size:12px">${e.rps.toLocaleString('id-ID')}</span>` : naHtml()}</td><td>${e.err != null ? h`<span style="font-family:var(--font-mono);font-size:12px;color:${errColor(e.err)}">${e.err}%</span>` : naHtml()}</td></tr>`; })}</tbody></table></div>${note}</td></tr>`;
          }
          return h`<tr data-action="sv-app" data-uuid="${a._uuid}" style="cursor:pointer" aria-expanded="${open}"><td>${icon('ChevronRight', 14, { style: 'color:var(--text-300);transform:' + (open ? 'rotate(90deg)' : 'none') + ';transition:transform var(--t-fast)' })}</td><td><span class="dot ${a.status}" style="margin-left:6px"></span></td><td><div style="font-weight:500;color:var(--text-100)">${a.name}</div><div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${a.id} · ${a.site}</div></td><td><span class="badge badge-cyan">${a.app_subtype || '—'}</span></td><td><span style="font-size:11px;background:var(--bg-overlay);padding:2px 6px;border-radius:4px;font-family:var(--font-mono)">${a.app_runtime || '—'}</span></td><td class="mono" style="font-size:12px">${a.eps.length}</td><td>${a.latency != null ? h`<span style="font-family:var(--font-mono);font-size:12px;color:${latColor(a.latency)}">${a.latency} ms</span>` : naHtml()}</td><td>${a.rps != null ? h`<span style="font-family:var(--font-mono);font-size:12px">${a.rps.toLocaleString('id-ID')}</span>` : naHtml()}</td><td>${a.err != null ? h`<span style="font-family:var(--font-mono);font-size:12px;color:${errColor(a.err)}">${a.err}%</span>` : naHtml()}</td></tr>${detail}`;
        });
      }
      body = h`<div class="table-container"><table class="table dtable">
        <thead><tr><th style="width:28px"></th><th>Status</th><th>Aplikasi</th><th>Tipe</th><th>Runtime</th><th>Endpoint</th><th title="Latency endpoint terlambat">Latency</th><th title="Jumlah seluruh endpoint">RPS</th><th title="Rata-rata tertimbang RPS">Error Rate</th></tr></thead>
        <tbody>${appRowsHtml}</tbody>
      </table></div>`;
    }

    var tabBtns = [['servers', 'Servers (' + d.serverRows.length + ')'], ['apps', 'Applications (' + d.appRows.length + ')']].map(function (kv) {
      var on = st.tab === kv[0];
      return h`<button type="button" data-action="sv-tab" data-tab="${kv[0]}" aria-pressed="${on}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);transition:all var(--t-fast);margin-bottom:-1px">${kv[1]}</button>`;
    });
    var siteBtns = '';
    if (st.tab === 'servers') {
      siteBtns = h`<div style="margin-left:auto;display:flex;gap:6px;padding:8px 0">${d.sites.map(function (s) { return h`<button type="button" class="${st.site === s ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="sv-site" data-site="${s}" aria-pressed="${st.site === s}">${s === 'Semua' ? 'All Sites' : s}</button>`; })}</div>`;
    }

    var drawer = '';
    if (d.selRow) {
      var sel = d.selRow;
      var rows = [['IP Address', sel.ip], ['OS', sel.os || '—'], ['Site', sel.site], ['Tipe Server', sel.srv_role || '—'], ['Fisik / VM', sel.virt || '—'], ['Uptime', sel.uptime]].map(function (lv) {
        return h`<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border-dim)"><span style="font-size:12px;color:var(--text-300)">${lv[0]}</span><span style="font-size:12px;color:var(--text-100);font-family:var(--font-mono)">${lv[1]}</span></div>`;
      });
      var resRows = [['CPU', sel.cpu], ['Memory', sel.mem], ['Disk', sel.disk]].map(function (lv) {
        var v = lv[1];
        return h`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-300)">${lv[0]}</span><span style="font-family:var(--font-mono);color:${v >= 90 ? 'var(--down)' : v >= 80 ? 'var(--warn)' : 'var(--up)'}">${v}%</span></div>${barHtml(v)}</div>`;
      });
      drawer = h`<div style="position:fixed;inset:0;z-index:80" data-action="sv-overlay-close"><div data-stop="drawer" style="position:absolute;right:0;top:0;bottom:0;width:360px;background:var(--bg-elevated);border-left:1px solid var(--border-base);animation:slideRight .2s ease;padding:24px;overflow-y:auto"><div style="display:flex;justify-content:space-between;margin-bottom:16px"><span class="badge badge-${sel.status === 'up' ? 'up' : sel.status === 'warn' ? 'warn' : 'critical'}">${String(sel.status || '').toUpperCase()}</span><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="sv-sel-close">✕</button></div><div style="font-size:16px;font-weight:700;margin-bottom:4px">${sel.name}</div><div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);margin-bottom:20px">${sel.id}</div>${rows}<div style="margin-top:16px"><div class="sect-lbl mb-2">Resource Usage</div>${resRows}</div></div></div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Servers &amp; Applications</h1>
          <div class="page-sub">${d.serverRows.filter(function (s) { return s.status === 'up'; }).length}/${d.serverRows.length} server UP ·&nbsp;${d.appRows.filter(function (a) { return a.status === 'up'; }).length}/${d.appRows.length} aplikasi sehat · sumber: Asset Registry</div>
        </div>
        <button type="button" class="btn-sm-outline" data-action="sv-refresh">${icon('RefreshCw', 13)} Refresh</button>
      </div>

      <div class="g4 mb-4">
        ${kpis.map(function (k) { return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${icon('Server', 40, { class: 'kpi-icon' })}</div>`; })}
      </div>

      <div class="card p-[15px] gap-0 mb-4">
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px">
          <div class="sect-lbl">CPU Server — Hari Ini${st.site !== 'Semua' ? ' · ' + st.site : ''}</div>
          <span style="font-size:10.5px;color:var(--text-300)">Rata-rata = jumlah CPU ${d.live.length} server yang hidup ÷ ${d.live.length} · per jam</span>
        </div>
        <div data-chart="sv-cpu"></div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-dim);padding:0 16px">${tabBtns}${siteBtns}</div>
        <div style="overflow-x:auto">${body}</div>
      </div>
      ${drawer}
    </div>`);
    mountChart(d);
  }

  function load() {
    if (!tenantId || st.disposed) return;
    st.assets = null; st.err = null;
    render();
    API.Assets.list(tenantId)
      .then(function (rows) {
        if (st.disposed) return;
        st.assets = (rows || []).map(function (a) { return Object.assign({}, a, { _uuid: a.id, id: a.code }); });
        render();
      })
      .catch(function (e) {
        if (st.disposed) return;
        st.err = e && e.message ? e.message : String(e);
        render();
      });
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'sv-refresh') { load(); return; }
    if (act === 'sv-tab') { st.tab = t.getAttribute('data-tab'); render(); return; }
    if (act === 'sv-site') { st.site = t.getAttribute('data-site'); render(); return; }
    if (act === 'sv-sel') {
      var uuid = t.getAttribute('data-uuid');
      st.selUuid = st.selUuid === uuid ? null : uuid;
      render(); return;
    }
    if (act === 'sv-app') {
      var au = t.getAttribute('data-uuid');
      st.openApp = st.openApp === au ? null : au;
      render(); return;
    }
    if (act === 'sv-sel-close') { st.selUuid = null; render(); return; }
    if (act === 'sv-overlay-close') {
      if (!e.target.closest('[data-stop]')) { st.selUuid = null; render(); }
    }
  }

  el.addEventListener('click', onClick);
  render();
  load();

  return function cleanup() {
    st.disposed = true;
    st.selUuid = null;
    destroyCharts();
    el.removeEventListener('click', onClick);
  };
});
