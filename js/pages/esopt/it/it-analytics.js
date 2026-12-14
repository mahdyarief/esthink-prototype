// AI & Analytics — port of HEAD:src/screens/ITAnalytics.jsx (+ AiPackageBadge.jsx).
// Libs: lib/api.js (getSeries, AiAnomalies, AiInsights), lib/format.js (fmtHM),
// lib/aiPackages.js (ANALYSIS_BY_KEY, classifyPkg, classifyInsight, loadTier,
// activeAnalyses, NO_TIER).
App.page('it-analytics', async function (el, ctx) {
  var h = App.h;
  var API, FMT, PKG;
  try {
    API = await App.lib('lib/api.js');
    FMT = await App.lib('lib/format.js');
    PKG = await App.lib('lib/aiPackages.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var ICON = { prediction: '🔮', pattern: '📊', optimization: '⚡', correlation: '🔗' };
  var INSIGHT_ANCHOR = new Date('2026-05-24T10:00:00+07:00').getTime();
  function relTs(iso) {
    if (!iso) return '';
    var hr = Math.round((INSIGHT_ANCHOR - new Date(iso).getTime()) / 3600000);
    return hr < 24 ? Math.max(0, hr) + ' jam lalu' : Math.round(hr / 24) + ' hari lalu';
  }
  function anomFromDB(a) {
    return {
      id: a.code, device: a.device, metric: a.metric, baseline: a.baseline,
      current: a.current_val, delta: a.delta, confidence: a.confidence, action: a.action,
      detected: a.detected_at ? FMT.fmtHM(a.detected_at) + ' WIB' : '—',
      pkg: PKG.classifyPkg(a.metric),
    };
  }
  function insFromDB(i) {
    return { icon: ICON[i.type] || '📊', type: i.type, title: i.title, body: i.body, severity: i.severity, ts: relTs(i.ts) };
  }

  var st = {
    disposed: false,
    anomalies: [],
    allInsights: [],
    anomalyData: [],
    pkgFilter: 'all',
    tier: PKG.loadTier(ctx.tenantId),
    badgeOpen: false,
    charts: new Set(),
    chartPromises: [],
  };
  function lowestTierWith(k) {
    var hit = null;
    PKG.TIERS.forEach(function (t) { if (!hit && t.analyses.indexOf(k) !== -1) hit = t; });
    return hit ? hit.name : undefined;
  }
  function destroyCharts() {
    st.chartPromises.forEach(function (p) { if (p && p.destroy) { try { p.destroy(); } catch (e) {} } });
    st.chartPromises = [];
    st.charts.forEach(function (d) { try { d(); } catch (e) {} });
    st.charts.clear();
  }

  function render() {
    if (st.disposed) return;
    destroyCharts();
    var itAnalyses = PKG.activeAnalyses(st.tier, 'it');
    if (st.tier === PKG.NO_TIER.key) {
      el.innerHTML = String(h`<div class="card" style="padding:48px 24px;text-align:center;max-width:520px;margin:40px auto">
        ${App.icon('Brain', 32, { style: 'color:var(--text-300);margin-bottom:12px' })}
        <div style="font-size:15px;font-weight:700;color:var(--text-100);margin-bottom:6px">AI Analytics belum aktif</div>
        <div style="font-size:12.5px;color:var(--text-300);line-height:1.55">Fitur AI Analytics belum aktif untuk company Anda. Hubungi admin company atau Estrada.</div>
      </div>`);
      return;
    }
    var tierSet = {};
    itAnalyses.forEach(function (k) { tierSet[k] = true; });
    var scoped = st.anomalies.filter(function (a) { return tierSet[a.pkg]; });
    var visible = scoped.filter(function (a) { return st.pkgFilter === 'all' || a.pkg === st.pkgFilter; });
    var insights = st.allInsights.filter(function (i) { return tierSet[PKG.classifyInsight(i)]; });
    var onSet = {};
    PKG.activeAnalyses(st.tier, 'it').forEach(function (k) { onSet[k] = true; });
    var allPkg = PKG.ANALYSES.filter(function (a) { return a.module === 'it'; });
    var tierName = (PKG.TIER_BY_KEY[st.tier] || {}).name || st.tier;
    var KPI = [
      { label: 'Anomali Terdeteksi', val: String(scoped.length), c: 'c-down', color: 'var(--down)' },
      { label: 'Insight Aktif', val: String(insights.length), c: 'c-up', color: 'var(--up)' },
      { label: 'Prediksi Aktif', val: String(insights.filter(function (i) { return i.type === 'prediction'; }).length), c: 'c-warn', color: 'var(--warn)' },
      { label: 'Korelasi Ditemukan', val: String(insights.filter(function (i) { return i.type === 'correlation'; }).length), c: 'c-cyan', color: 'var(--cyan)' },
    ];
    var insightRows = insights.map(function (ins) {
      var sevCls = ins.severity === 'critical' ? 'badge-critical' : ins.severity === 'warning' ? 'badge-warn' : 'badge-info';
      return h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px">
        <span style="font-size:16px">${ins.icon}</span>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${ins.title}</span>
            <span class="badge ${sevCls}">${ins.severity}</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${ins.body}</div>
          <div style="font-size:10px;color:var(--text-300);margin-top:4px;font-family:var(--font-mono)">${ins.ts}</div>
        </div>
      </div>`;
    });
    var anomalyRows = visible.length === 0
      ? h`<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada anomali untuk jenis analisa ini.</td></tr>`
      : visible.map(function (a) {
        return h`<tr>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td>
          <td style="font-weight:500;color:var(--text-100)">${a.device}</td>
          <td style="font-family:var(--font-mono);font-size:11.5px">${a.metric}</td>
          <td><span class="badge badge-cyan" style="font-size:9.5px">${(PKG.ANALYSIS_BY_KEY[a.pkg] || {}).name || '—'}</span></td>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.detected}</td>
          <td style="font-family:var(--font-mono);font-size:12px">${a.baseline}</td>
          <td style="font-family:var(--font-mono);font-size:12px;color:var(--down);font-weight:700">${a.current}</td>
          <td style="font-family:var(--font-mono);font-size:12px;color:var(--down)">${a.delta}</td>
          <td><div style="display:flex;align-items:center;gap:6px">
            <div style="width:40px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${a.confidence}%;height:100%;background:${a.confidence > 95 ? 'var(--down)' : 'var(--warn)'};border-radius:2px"></div></div>
            <span style="font-family:var(--font-mono);font-size:11px">${a.confidence}%</span>
          </div></td>
          <td style="font-size:11.5px;color:var(--text-200)">${a.action}</td>
        </tr>`;
      });

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">AI &amp; Analytics</h1>
          <div class="page-sub">Deteksi anomali, prediksi kapasitas, &amp; analisis akar masalah otomatis berbasis AI</div>
        </div>
        <span style="position:relative;font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">Paket:
          <button type="button" class="badge badge-cyan" data-action="toggle-badge" aria-expanded="${st.badgeOpen ? 'true' : 'false'}" style="cursor:pointer;border:none">${tierName}</button>
          ${st.badgeOpen ? h`<div role="dialog" aria-label="Isi paket Anda" class="card" style="position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:280px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.18)">
            <div style="font-size:12.5px;font-weight:700;color:var(--text-100);margin-bottom:8px">Isi paket Anda</div>
            <div style="display:grid;gap:6px">
              ${allPkg.map(function (a) {
                var on = !!onSet[a.key];
                return h`<div style="display:flex;align-items:flex-start;gap:7px;font-size:12px">
                  ${on ? App.icon('Check', 12, { style: 'color:var(--up);margin-top:2px;flex:none' }) : App.icon('Lock', 12, { style: 'color:var(--text-300);margin-top:2px;flex:none' })}
                  <div>
                    <div style="color:${on ? 'var(--text-100)' : 'var(--text-300)'}">${a.name}</div>
                    <div style="font-size:10.5px;color:var(--text-300)">${on ? 'tiap ' + a.window : 'Tersedia di paket ' + lowestTierWith(a.key) + ' — hubungi Estrada'}</div>
                  </div>
                </div>`;
              })}
            </div>
          </div>` : ''}
        </span>
      </div>

      <div class="g4 mb-4">
        ${KPI.map(function (k) {
          return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${App.icon('Brain', 40, { class: 'kpi-icon' })}</div>`;
        })}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-1">Anomali CPU — FW-JKT-02 (Hari Ini)</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:12px">Baseline: ~45% · Anomali terdeteksi 08:34 WIB</div>
          <div data-chart="anom" style="width:100%;height:150px"></div>
        </div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">AI Insights</span></div>
          <div style="overflow-y:auto;max-height:220px">${insightRows}</div>
        </div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between">
          <span class="sect-lbl">Anomali Terdeteksi Hari Ini</span>
          <select class="select w-full" data-filter="pkg" aria-label="Filter jenis analisa" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:5px 9px;font-size:11.5px;color:var(--text-100);cursor:pointer;width:auto">
            <option value="all">Semua jenis analisa</option>
            ${itAnalyses.map(function (k) { return h`<option value="${k}" ${k === st.pkgFilter ? 'selected' : ''}>${(PKG.ANALYSIS_BY_KEY[k] || {}).name || ''}</option>`; })}
          </select>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>ID</th><th>Device</th><th>Metrik</th><th>Jenis Analisa</th><th>Deteksi</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead>
          <tbody>${anomalyRows}</tbody>
        </table></div>
      </div>
    </div>`);

    var node = el.querySelector('[data-chart="anom"]');
    if (node && !st.disposed) {
      if (st.anomalyData && st.anomalyData.length) {
        var p = App.ui.chart(node, {
          type: 'line',
          categories: st.anomalyData.map(function (x) { return x.t; }),
          height: 150,
          legend: false,
          colors: ['var(--warn)'],
          yFormatter: function (v) { return v + '%'; },
          yaxis: { min: 0, max: 110 },
          annotations: { y: [{ value: 90, label: 'Threshold', color: '#DC2626' }] },
          series: [{ name: 'CPU', data: st.anomalyData.map(function (x) { return x.v; }) }],
        });
        st.chartPromises.push(p);
        if (p && p.then) p.then(function (destroy) {
          if (st.disposed || !document.body.contains(node)) { try { destroy(); } catch (e) {} return; }
          if (destroy) st.charts.add(destroy);
        }).catch(function () {});
      }
    }
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (t && t.getAttribute('data-action') === 'toggle-badge') { st.badgeOpen = !st.badgeOpen; render(); return; }
    if (st.badgeOpen && !(e.target.closest && e.target.closest('[role="dialog"][aria-label="Isi paket Anda"]'))) {
      st.badgeOpen = false;
      render();
    }
  }
  function onChange(e) {
    if (st.disposed) return;
    var s = e.target.closest ? e.target.closest('[data-filter="pkg"]') : null;
    if (s) { st.pkgFilter = s.value; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  if (ctx.tenantId) {
    Promise.all([
      API.AiAnomalies.list(ctx.tenantId),
      API.AiInsights.list(ctx.tenantId),
      API.getSeries(ctx.tenantId, 'anomaly.series'),
    ]).then(function (r) {
      if (st.disposed) return;
      st.anomalies = (r[0] || []).map(anomFromDB);
      st.allInsights = (r[1] || []).map(insFromDB);
      st.anomalyData = r[2] || [];
      render();
    }).catch(function () {});
  }
  render();
  return function () {
    st.disposed = true;
    destroyCharts();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
