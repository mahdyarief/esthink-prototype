// Lumora Queue Monitor — replaces HEAD:src/screens/LumoraQueue.jsx
// Libs: lib/api.js (getSeries, Queues, QueueSpikes, RetailRecos)
// Helper: lumora-queue-trend-chart.js (grouped bars + threshold line)
// Tabs: Status Live / Riwayat Spike (in-page, as in React).
App.page('lumora-queue', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var API;
  try { API = await App.lib('lib/api.js'); await App.load('js/pages/esthink/components/lumora-queue-trend-chart.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var queueFromDB = function (q) {
    return { id: q.code, zone: q.zone, camera: q.camera, length: q.length, avgWait: q.avg_wait,
      maxWait: q.max_wait, sla: q.sla_target, score: q.score, status: q.status,
      served: q.served, abandoned: q.abandoned };
  };
  var spikeFromDB = function (s) { return { id: s.code, zone: s.zone, ts: s.ts, length: s.length, resolved: s.resolved }; };
  var qRecoFromDB = function (r) { return { zone: r.zone, action: r.body, urgency: r.urgency }; };

  function scoreColor(s) { return s > 70 ? 'var(--down)' : s > 40 ? 'var(--warn)' : 'var(--up)'; }
  function statusBadge(s) {
    if (s === 'critical') return h`<span class="badge badge-critical">KRITIS</span>`;
    if (s === 'warn') return h`<span class="badge badge-warn">PERINGATAN</span>`;
    if (s === 'ok') return h`<span class="badge badge-up">NORMAL</span>`;
    return '';
  }

  var state = { tab: 'live', queues: [], trend: [], recos: [], spikes: [] };
  var disposed = false, chartDestroy = null, chartSeq = 0;

  function render() {
    if (disposed) return;
    var Q = state.queues;
    var critical = Q.filter(function (q) { return q.status === 'critical'; }).length;
    var totalServed = Q.reduce(function (s, q) { return s + q.served; }, 0);
    var totalAbandoned = Q.reduce(function (s, q) { return s + q.abandoned; }, 0);
    var abandonRate = (totalServed + totalAbandoned) ? (totalAbandoned / (totalServed + totalAbandoned) * 100).toFixed(1) : '0.0';

    var kpis = [
      { label: 'Zona Antrian Aktif', val: Q.length, c: 'c-cyan', color: 'var(--cyan)' },
      { label: 'Status Kritis', val: critical, c: 'c-down', color: 'var(--down)' },
      { label: 'Total Served', val: totalServed, c: 'c-up', color: 'var(--up)' },
      { label: 'Abandonment Rate', val: abandonRate + '%', c: 'c-warn', color: 'var(--warn)' }
    ];

    var recoRows = state.recos.map(function (r, i) {
      return h`<div style="padding:10px 16px;border-bottom:${i < state.recos.length - 1 ? '1px solid var(--border-dim)' : 'none'}">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
          <span style="font-size:12px;font-weight:600;color:var(--text-100)">${r.zone}</span>
          ${r.urgency === 'critical' ? h`<span class="badge badge-critical">Segera</span>` : ''}
          ${r.urgency === 'warn' ? h`<span class="badge badge-warn">Perhatian</span>` : ''}
          ${r.urgency === 'info' ? h`<span class="badge badge-cyan">Monitor</span>` : ''}
        </div>
        <div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${r.action}</div>
      </div>`;
    });

    var liveRows = Q.slice().sort(function (a, b) { return b.score - a.score; }).map(function (q) {
      return h`<tr>
        <td style="font-weight:500;color:var(--text-100)">${q.zone}</td>
        <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${q.camera}</td>
        <td>
          <span style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:${q.length > 10 ? 'var(--down)' : q.length > 5 ? 'var(--warn)' : 'var(--up)'}">${q.length}</span>
          <span style="font-size:10px;color:var(--text-300);margin-left:3px">orang</span>
        </td>
        <td style="font-family:var(--font-mono);font-size:12px;color:${q.status !== 'ok' ? 'var(--down)' : 'var(--up)'}">${q.avgWait}</td>
        <td style="font-family:var(--font-mono);font-size:12px">${q.maxWait}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)">${q.sla}</td>
        <td>
          <div style="display:flex;align-items:center;gap:6px">
            <div style="width:44px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden">
              <div style="width:${q.score}%;height:100%;background:${scoreColor(q.score)};border-radius:2px"></div>
            </div>
            <span style="font-family:var(--font-mono);font-size:11px;color:${scoreColor(q.score)}">${q.score}</span>
          </div>
        </td>
        <td style="font-family:var(--font-mono);font-size:12px;color:var(--up)">${q.served}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:${q.abandoned > 10 ? 'var(--down)' : 'var(--text-200)'}">${q.abandoned}</td>
        <td>${statusBadge(q.status)}</td>
      </tr>`;
    });

    var spikeRows = state.spikes.map(function (s) {
      return h`<tr>
        <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${s.id}</td>
        <td style="font-weight:500;color:var(--text-100)">${s.zone}</td>
        <td style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)">${s.ts} WIB</td>
        <td><span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--down)">${s.length} orang</span></td>
        <td>${s.resolved ? h`<span class="badge badge-up">Resolved</span>` : h`<span class="badge badge-critical">Active</span>`}</td>
      </tr>`;
    });

    el.innerHTML = String(h`<div class="esthink-theme">
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:10px;font-weight:700;letter-spacing:0.08em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:2px 8px;border-radius:4px">ESTHINK</span>
            <span style="font-size:10px;color:var(--text-300)">Retail & F&B</span>
          </div>
          <h1 class="page-title">Queue Monitor</h1>
          <div class="page-sub">${critical} antrean kritis · pemantauan panjang antrean kasir & layanan secara real-time</div>
        </div>
        ${critical > 0 ? h`<div style="display:flex;align-items:center;gap:8px;background:var(--down-dim);border:1px solid rgba(220,38,38,.2);border-radius:var(--radius);padding:8px 14px">
          ${App.icon('AlertTriangle', 14, { style: 'color:var(--down)' })}
          <span style="font-size:12.5px;color:var(--down);font-weight:500">${critical} antrian perlu tindakan segera</span>
        </div>` : ''}
      </div>

      <div class="g4 mb-4">
        ${kpis.map(function (k) {
          return h`<div class="kpi ${k.c}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            ${App.icon('Clock', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Tren Panjang Antrian — Hari Ini (Top 3 Zona)</div>
          <div data-chart="queue-trend" style="min-height:170px;height:170px"></div>
          <div style="display:flex;gap:14px;margin-top:6px;justify-content:center">
            ${[['Checkout 1', 'var(--down)'], ['F&B Counter', 'var(--warn)'], ['Kasir 2', 'var(--cyan)']].map(function (p) {
              return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px">
                <div style="width:10px;height:10px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span>
              </div>`;
            })}
          </div>
        </div>

        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:6px">
            ${App.icon('UserCheck', 13, { style: 'color:#5821B6' })}
            <span class="sect-lbl">Rekomendasi Staf AI</span>
          </div>
          <div style="padding:8px 0">${recoRows}</div>
        </div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;border-bottom:1px solid var(--border-dim);padding:0 16px">
          ${[['live', 'Status Live'], ['history', 'Riwayat Spike']].map(function (t) {
            return h`<button data-action="set-tab" data-tab="${t[0]}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${state.tab === t[0] ? '2px solid #5821B6' : '2px solid transparent'};color:${state.tab === t[0] ? '#818CF8' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);margin-bottom:-1px">${t[1]}</button>`;
          })}
        </div>

        ${state.tab === 'live' ? h`<div class="table-container"><table class="table dtable">
          <thead><tr>
            <th>Zona</th><th>Camera</th><th>Antrian</th><th>Avg Tunggu</th>
            <th>Max Tunggu</th><th>SLA</th><th>Bottleneck Score</th><th>Served</th><th>Abandoned</th><th>Status</th>
          </tr></thead>
          <tbody>${liveRows}</tbody>
        </table></div>` : h`<div class="table-container"><table class="table dtable">
          <thead><tr><th>ID</th><th>Zona</th><th>Waktu Spike</th><th>Panjang Antrian</th><th>Status</th></tr></thead>
          <tbody>${spikeRows}</tbody>
        </table></div>`}
      </div>
    </div>`);

    drawChart();
  }

  function drawChart() {
    var seq = ++chartSeq;
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
    var target = el.querySelector('[data-chart="queue-trend"]');
    if (!target || !state.trend.length) return;
    App.lumoraQueueTrendChart(target, {
      height: 170,
      categories: state.trend.map(function (d) { return d.t; }),
      series: [
        { name: 'Checkout 1', data: state.trend.map(function (d) { return d.q1; }), color: 'var(--down)' },
        { name: 'F&B Counter', data: state.trend.map(function (d) { return d.q5; }), color: 'var(--warn)' },
        { name: 'Kasir 2', data: state.trend.map(function (d) { return d.q2; }), color: 'var(--cyan)' }
      ],
      threshold: 10,
      thresholdLabel: 'Threshold'
    }).then(function (destroy) {
      if (disposed || seq !== chartSeq) { try { destroy(); } catch (e) {} return; }
      chartDestroy = destroy;
    }).catch(function () {});
  }

  function onClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t || !el.contains(t)) return;
    if (t.getAttribute('data-action') === 'set-tab') { state.tab = t.getAttribute('data-tab'); render(); }
  }
  el.addEventListener('click', onClick);

  render();

  var tenantId = ctx.tenantId;
  if (tenantId) {
    Promise.all([
      API.Queues.list(tenantId),
      API.getSeries(tenantId, 'lumora.queue.trend'),
      API.RetailRecos.list(tenantId),
      API.QueueSpikes.list(tenantId)
    ]).then(function (r) {
      if (disposed) return;
      state.queues = (r[0] || []).map(queueFromDB);
      state.trend = r[1] || [];
      state.recos = (r[2] || []).filter(function (x) { return x.screen === 'queue'; }).map(qRecoFromDB);
      state.spikes = (r[3] || []).map(spikeFromDB);
      render();
    }).catch(function () { /* React: catch(()=>{}) — empty sections, no error card */ });
  }

  return function () {
    disposed = true;
    el.removeEventListener('click', onClick);
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
  };
});
