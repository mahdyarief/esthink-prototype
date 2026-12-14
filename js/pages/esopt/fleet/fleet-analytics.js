// AI & Analytics — Fleet. Port of HEAD:src/screens/FleetAnalytics.jsx.
// Lib: lib/aiPackages.js. AiPackageBadge / AiInactive inlined from
// HEAD:src/components/AiPackageBadge.jsx.
App.page('fleet-analytics', async function (el, ctx) {
  var h = App.h;
  var AI = null;
  try {
    AI = await App.lib('lib/aiPackages.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;

  var IDLE_SERIES = [
    { t: '07:00', v: 6 }, { t: '08:00', v: 10 }, { t: '09:00', v: 14 }, { t: '10:00', v: 22 },
    { t: '11:00', v: 30 }, { t: '12:00', v: 41 }, { t: '13:00', v: 48 }, { t: '14:00', v: 55 },
    { t: '15:00', v: 52 }, { t: '16:00', v: 58 },
  ];
  var ALL_ANOMALIES = [
    { id: 'FAN-001', vehicle: 'B 1122 JMT', metric: 'engine.dtc', baseline: 'none', current: 'P0301', delta: 'misfire', confidence: 94, action: 'Buat WO korektif', pkg: 'fleet-health' },
    { id: 'FAN-002', vehicle: 'L 7788 JMT', metric: 'idle.pct', baseline: '12%', current: '55%', delta: '+43%', confidence: 88, action: 'Tinjau perilaku idle', pkg: 'fleet-efficiency' },
    { id: 'FAN-003', vehicle: 'BK 6677 JMT', metric: 'fuel.level', baseline: '—', current: '5%', delta: 'kritis', confidence: 97, action: 'Isi BBM segera', pkg: 'fleet-efficiency' },
    { id: 'FAN-004', vehicle: 'D 5566 JMT', metric: 'harsh.braking', baseline: '5/hari', current: '17/hari', delta: '+12', confidence: 82, action: 'Coaching driver', pkg: 'fleet-driver' },
    { id: 'FAN-005', vehicle: 'B 3344 JMT', metric: 'fuel.eff', baseline: '9.2 km/l', current: '7.1 km/l', delta: '-23%', confidence: 79, action: 'Cek tekanan ban/muatan', pkg: 'fleet-efficiency' },
  ];
  var ALL_INSIGHTS = [
    { icon: '🔮', type: 'prediction', title: 'Prediksi servis rem', body: 'L 7788 JMT diprediksi perlu servis rem dalam ~9 hari berdasarkan pola harsh braking.', severity: 'warning', pkg: 'fleet-health' },
    { icon: '⚡', type: 'optimization', title: 'Idle berlebih Surabaya', body: 'Idle armada Surabaya naik 18% minggu ini — potensi boros BBM ± Rp 2,4 jt/bulan.', severity: 'warning', pkg: 'fleet-efficiency' },
    { icon: '🔗', type: 'correlation', title: 'Korelasi DTC & odometer', body: 'DTC mesin lebih sering muncul pada kendaraan dengan odometer > 150.000 km.', severity: 'critical', pkg: 'fleet-health' },
    { icon: '📊', type: 'pattern', title: 'Pola konsumsi BBM', body: 'Konsumsi BBM konsisten memuncak pada rute Jakarta–Surabaya sore hari.', severity: 'info', pkg: 'fleet-efficiency' },
  ];

  var st = { disposed: false, badgeOpen: false };
  var chartDestroy = null;

  var tier = AI.loadTier(tenantId);
  var onKeys = AI.activeAnalyses(tier, 'fleet') || [];
  var on = {};
  onKeys.forEach(function (k) { on[k] = true; });
  var ANOMALIES = ALL_ANOMALIES.filter(function (a) { return on[a.pkg]; });
  var INSIGHTS = ALL_INSIGHTS.filter(function (i) { return on[i.pkg]; });
  var predCount = INSIGHTS.filter(function (i) { return i.type === 'prediction'; }).length;
  var corrCount = INSIGHTS.filter(function (i) { return i.type === 'correlation'; }).length;

  function lowestTierWith(k) {
    var hit = null;
    (AI.TIERS || []).forEach(function (t) { if (!hit && t.analyses.indexOf(k) >= 0) hit = t; });
    return hit ? hit.name : '';
  }

  function renderBadge() {
    var node = el.querySelector('[data-fa-badge]');
    if (!node) return;
    var all = (AI.ANALYSES || []).filter(function (a) { return a.module === 'fleet'; });
    var tierName = (AI.TIER_BY_KEY && AI.TIER_BY_KEY[tier] && AI.TIER_BY_KEY[tier].name) || tier;
    node.innerHTML = String(h`<span style="position:relative;font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">
      Paket:
      <button type="button" class="badge badge-cyan" data-action="toggle-badge" aria-expanded="${st.badgeOpen ? 'true' : 'false'}" style="cursor:pointer;border:none">${tierName}</button>
      ${st.badgeOpen ? h`<div role="dialog" aria-label="Isi paket Anda" class="card" style="position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:280px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.18)">
        <div style="font-size:12.5px;font-weight:700;color:var(--text-100);margin-bottom:8px">Isi paket Anda</div>
        <div style="display:grid;gap:6px">
          ${all.map(function (a) {
            var active = !!on[a.key];
            return h`<div style="display:flex;align-items:flex-start;gap:7px;font-size:12px">
              ${active ? App.icon('Check', 12, { style: 'color:var(--up);margin-top:2px;flex:none' }) : App.icon('Lock', 12, { style: 'color:var(--text-300);margin-top:2px;flex:none' })}
              <div>
                <div style="color:${active ? 'var(--text-100)' : 'var(--text-300)'}">${a.name}</div>
                <div style="font-size:10.5px;color:var(--text-300)">${active ? 'tiap ' + a.window : 'Tersedia di paket ' + lowestTierWith(a.key) + ' — hubungi Estrada'}</div>
              </div>
            </div>`;
          })}
        </div>
      </div>` : ''}
    </span>`);
  }

  function renderInactive() {
    el.innerHTML = String(h`<div class="card" style="padding:48px 24px;text-align:center;max-width:520px;margin:40px auto">
      ${App.icon('Brain', 32, { style: 'color:var(--text-300);margin-bottom:12px' })}
      <div style="font-size:15px;font-weight:700;color:var(--text-100);margin-bottom:6px">AI Analytics belum aktif</div>
      <div style="font-size:12.5px;color:var(--text-300);line-height:1.55">Fitur AI Analytics belum aktif untuk company Anda. Hubungi admin company atau Estrada.</div>
    </div>`);
  }

  function sevBadge(s) {
    var c = s === 'critical' ? 'badge-critical' : s === 'warning' ? 'badge-warn' : 'badge-info';
    return h`<span class="badge ${c}">${s}</span>`;
  }

  function renderShell() {
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">AI &amp; Analytics — Fleet</h1>
          <div class="page-sub">Deteksi anomali telematik, prediksi maintenance, &amp; analisis pola armada berbasis AI</div>
        </div>
        <div data-fa-badge></div>
      </div>
      <div class="g4 mb-4">
        ${[
          ['Anomali Terdeteksi', String(ANOMALIES.length), 'c-down', 'var(--down)'],
          ['Insight Aktif', String(INSIGHTS.length), 'c-up', 'var(--up)'],
          ['Prediksi Aktif', String(predCount), 'c-warn', 'var(--warn)'],
          ['Korelasi Ditemukan', String(corrCount), 'c-cyan', 'var(--cyan)'],
        ].map(function (k) {
          return h`<div class="kpi ${k[2]}"><div class="kpi-label">${k[0]}</div><div class="kpi-value" style="color:${k[3]}">${k[1]}</div>${App.icon('Brain', 40, { class: 'kpi-icon' })}</div>`;
        })}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-1">Idle Time — Armada Surabaya (Hari Ini)</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:12px">Baseline idle: ~12% · Anomali idle terdeteksi 14:00 WIB</div>
          <div data-fa-idlechart style="height:150px"></div>
        </div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">AI Insights</span></div>
          <div style="overflow-y:auto;max-height:220px">
            ${INSIGHTS.map(function (ins) {
              return h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px">
                <span style="font-size:16px">${ins.icon}</span>
                <div style="flex:1">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                    <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${ins.title}</span>
                    ${sevBadge(ins.severity)}
                  </div>
                  <div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${ins.body}</div>
                </div>
              </div>`;
            })}
          </div>
        </div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Anomali Armada Terdeteksi</span></div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>ID</th><th>Kendaraan</th><th>Metrik</th><th>Jenis Analisa</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead>
          <tbody>
            ${ANOMALIES.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada anomali untuk jenis analisa di paket Anda.</td></tr>` : ''}
            ${ANOMALIES.map(function (a) {
              var ana = AI.ANALYSIS_BY_KEY && AI.ANALYSIS_BY_KEY[a.pkg];
              return h`<tr>
                <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td>
                <td style="font-weight:500;color:var(--text-100)">${a.vehicle}</td>
                <td style="font-family:var(--font-mono);font-size:11.5px">${a.metric}</td>
                <td><span class="badge badge-cyan" style="font-size:9.5px">${(ana && ana.name) || '—'}</span></td>
                <td style="font-family:var(--font-mono);font-size:12px">${a.baseline}</td>
                <td style="font-family:var(--font-mono);font-size:12px;color:var(--down);font-weight:700">${a.current}</td>
                <td style="font-family:var(--font-mono);font-size:12px;color:var(--down)">${a.delta}</td>
                <td><div style="display:flex;align-items:center;gap:6px"><div style="width:40px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${a.confidence}%;height:100%;background:${a.confidence > 95 ? 'var(--down)' : 'var(--warn)'};border-radius:2px"></div></div><span style="font-family:var(--font-mono);font-size:11px">${a.confidence}%</span></div></td>
                <td style="font-size:11.5px;color:var(--text-200)">${a.action}</td>
              </tr>`;
            })}
          </tbody>
        </table></div>
      </div>
    </div>`);
  }

  function mountChart() {
    var node = el.querySelector('[data-fa-idlechart]');
    if (!node) return;
    App.ui.chart(node, {
      type: 'line',
      categories: IDLE_SERIES.map(function (d) { return d.t; }),
      height: 150,
      series: [{ name: 'Idle', data: IDLE_SERIES.map(function (d) { return d.v; }) }],
      colors: ['var(--warn)'],
      yaxis: [{ min: 0, max: 70, labels: { style: { fontSize: '9px' } } }],
      xaxis: { labels: { style: { fontSize: '9px', fontFamily: 'var(--font-mono)' } } },
      stroke: { curve: 'smooth', width: 2 },
      markers: { size: 0, hover: { size: 0 } },
      chart: { height: 150, type: 'line', toolbar: { show: false } },
      annotations: { yaxis: [
        { y: 40, borderColor: 'var(--down)', strokeDashArray: 4, label: { text: 'Threshold', style: { color: 'var(--down)', fontSize: '9px' } } },
      ]},
      tooltip: { theme: 'dark', y: { formatter: function (v) { return v + '%'; } } },
    }).then(function (d) { if (typeof d === 'function') chartDestroy = d; }).catch(function () { /* chart wrapper handles */ });
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (t && t.getAttribute('data-action') === 'toggle-badge') {
      st.badgeOpen = !st.badgeOpen;
      renderBadge();
    }
  }

  if (tier === AI.NO_TIER.key) {
    renderInactive();
  } else {
    renderShell();
    renderBadge();
    mountChart();
  }
  el.addEventListener('click', onClick);

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    if (chartDestroy) { try { chartDestroy(); } catch (e) { /* gone */ } chartDestroy = null; }
  };
});
