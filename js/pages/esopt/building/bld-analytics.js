// Building · AI & Analytics — port of HEAD:src/screens/BldAnalytics.jsx.
// Libs: lib/bldOps.js (computeBldFinance, Spaces, spaceStatus, utilText,
// recommendations), lib/api.js (getFinanceSettings). Helpers: building-ui.js.
// Recharts LineChart -> App.ui.chart (line; demand threshold as dashed series —
// the kit has no reference-line option).
App.page('bld-analytics', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, API;
  try {
    OPS = await App.lib('lib/bldOps.js');
    API = await App.lib('lib/api.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi, rp = BldUi.rp;
  var tenantId = ctx.tenantId || null;
  var ACTION_C = { 'Ganti': 'badge-critical', 'Perbaiki': 'badge-warn', 'Inspeksi': 'badge-warn', 'Retrofit hemat energi': 'badge-info', 'Optimalkan ruang': 'badge-info', 'Expand kapasitas': 'badge-warn', 'Pertahankan': 'badge-up' };
  var SEV_C = { Kritis: 'var(--down)', Tinggi: 'var(--warn)', Sedang: 'var(--text-200)', Info: 'var(--text-300)' };
  var ENERGY_SERIES = [
    { t: '07:00', v: 98 }, { t: '08:00', v: 132 }, { t: '09:00', v: 171 }, { t: '10:00', v: 188 },
    { t: '11:00', v: 196 }, { t: '12:00', v: 210 }, { t: '13:00', v: 224 }, { t: '14:00', v: 241 },
    { t: '15:00', v: 238 }, { t: '16:00', v: 229 },
  ];
  var ANOMALIES = [
    { id: 'BAN-001', asset: 'AHU-DC-01', metric: 'temp.c', baseline: '22,0°C', current: '27,8°C', delta: '+5,8°C', confidence: 95, action: 'Cek cooling DC' },
    { id: 'BAN-002', asset: 'ESC-01', metric: 'drive.fault', baseline: 'none', current: 'E-042', delta: 'fault', confidence: 97, action: 'WO-B-001 dibuat otomatis' },
    { id: 'BAN-003', asset: 'Chiller Plant', metric: 'kw.total', baseline: '190 kW', current: '241 kW', delta: '+27%', confidence: 82, action: 'Audit beban puncak' },
    { id: 'BAN-004', asset: 'Lantai 5 · Meeting', metric: 'co2.ppm', baseline: '650 ppm', current: '1.080 ppm', delta: '+66%', confidence: 84, action: 'Tambah fresh air' },
    { id: 'BAN-005', asset: 'Basement B2', metric: 'leak.sensor', baseline: 'kering', current: 'genangan', delta: 'alarm', confidence: 90, action: 'Kirim teknisi' },
  ];
  var SIM_INSIGHTS = [
    { icon: '🔮', type: 'prediction', title: 'Prediksi risiko gagal chiller', body: 'CHLR-01 diproyeksikan perlu servis dalam ± 3 minggu dari tren arus & suhu supply; kamera CAM-B1-01 mendeteksi korosi flensa pipa chilled water.', severity: 'warning', ref: 'Predictive Maintenance Engine · Building system health' },
    { icon: '🔗', type: 'correlation', title: 'Suhu ruang panel naik bersamaan lonjakan beban', body: 'Kenaikan suhu Ruang Panel LVMDP berulang bersamaan lonjakan beban listrik sekitar 14:00 WIB.', severity: 'warning', ref: 'Meter energi EM-A-MAIN · sensor suhu ruang panel' },
    { icon: '🔗', type: 'correlation', title: 'Okupansi & beban energi', body: 'Beban energi berkorelasi kuat dengan okupansi Lantai 3 & 5 — dasar demand control.', severity: 'info', ref: 'Space Utilization (FIN-L1-BLD-02) · Building Energy Cost (FIN-L1-BLD-01)' },
  ];
  var TYPE_L = { prediction: 'Prediction', correlation: 'Correlation', pattern: 'Insight' };
  function jt(n) { return n == null ? 'N/A' : n >= 1e6 ? 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : rp(n); }

  var st = { fin: null, chartDestroy: null, chartSeq: 0 };
  var disposed = false;

  function render() {
    if (disposed) return;
    st.chartSeq++;
    if (st.chartDestroy) { try { st.chartDestroy(); } catch (e) {} st.chartDestroy = null; }
    var fin = st.fin;
    var INSIGHTS = SIM_INSIGHTS.slice();
    var recs = [];
    if (fin) {
      var f = OPS.computeBldFinance(tenantId, fin);
      var vac = OPS.Spaces.load(tenantId).filter(function (z) { return OPS.spaceStatus(z, tenantId) === 'vacant'; });
      var derived = vac.map(function (z) {
        return { icon: '📊', type: 'pattern', title: 'Zona konsisten vacant: ' + z.zone, body: OPS.utilText(z) + ' selama ' + z.lowDays + ' hari berturut-turut (' + z.usableM2 + ' m² usable) — ' + rp(Number(z.usableM2) * f.vacantRate) + '/bulan.', severity: 'warning', ref: 'Vacant Space Cost (FIN-L2-BLD-01) · Space Utilization (FIN-L1-BLD-02)' };
      }).concat(f.per.filter(function (p) { return p.waste > 0; }).map(function (p) {
        return { icon: '⚡', type: 'pattern', title: 'Pemborosan energi: ' + p.building, body: 'Energy Cost ' + Math.round(100 * p.waste / p.baseline) + '% di atas baseline — ' + rp(p.waste) + ' pada periode berjalan.', severity: 'warning', ref: 'Energy Waste vs Baseline (FIN-L2-BLD-02)' };
      }));
      INSIGHTS = derived.concat(SIM_INSIGHTS);
      recs = OPS.recommendations(tenantId, fin);
    }
    var predCount = INSIGHTS.filter(function (i) { return i.type === 'prediction'; }).length;
    var corrCount = INSIGHTS.filter(function (i) { return i.type === 'correlation'; }).length;
    var kpis = [
      { label: 'Anomali Terdeteksi', val: String(ANOMALIES.length), c: 'c-down', color: 'var(--down)' },
      { label: 'Insight Aktif', val: String(INSIGHTS.filter(function (i) { return i.type === 'pattern'; }).length), c: 'c-up', color: 'var(--up)' },
      { label: 'Prediksi Aktif', val: String(predCount), c: 'c-warn', color: 'var(--warn)' },
      { label: 'Korelasi Ditemukan', val: String(corrCount), c: 'c-cyan', color: 'var(--cyan)' },
    ];
    var hasHeld = recs.some(function (r) { return r.held; });

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">AI & Analytics — Building</h1><div class="page-sub">Anomali, pola, prediksi, korelasi, dan rekomendasi untuk gedung</div></div><span style="font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">Modul: <span class="badge badge-warn">Building</span></span></div>
      <div class="g4 mb-4">${kpis.map(function (k) {
        return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${icon('Brain', 40, { class: 'kpi-icon' })}</div>`;
      })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-1">Beban Listrik — Gedung A (kW · hari ini, simulasi)</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:12px">Beban puncak 14:00 WIB · threshold demand 220 kW</div>
          <div data-chart-slot style="min-height:150px"></div>
        </div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">AI Insights</span></div>
          <div style="overflow-y:auto;max-height:220px">${fin ? INSIGHTS.map(function (ins) {
            return h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px"><span style="font-size:16px">${ins.icon}</span><div style="flex:1"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${ins.title}</span><span class="badge badge-${ins.severity === 'critical' ? 'critical' : ins.severity === 'warning' ? 'warn' : 'info'}">${ins.severity}</span></div><div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${ins.body}</div><div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px">${TYPE_L[ins.type]} · sumber: ${ins.ref}</div></div></div>`;
          }) : h`<div style="padding:24px;text-align:center;color:var(--text-300);font-size:12px">Memuat…</div>`}</div>
        </div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Rekomendasi — bagian AI Insight (berbasis aturan)</span></div>
        ${hasHeld ? h`<div style="margin:12px 16px 0;padding:10px 12px;border:1px solid var(--down);border-radius:8px;font-size:12px;color:var(--down);display:flex;gap:8px;align-items:flex-start">${icon('PauseCircle', 15, { style: 'flex-shrink:0;margin-top:1px' })} Rekomendasi pengurangan biaya ditahan sampai compliance minimum sistem life-safety terpenuhi.</div>` : ''}
        <div class="table-container"><table class="table dtable" style="margin-top:8px">
          <thead><tr><th>Aksi</th><th>Target</th><th>Alasan</th><th>Metric / formula sumber</th><th style="text-align:right">Dampak (Rp/bln)</th><th>Prioritas</th><th>Status</th></tr></thead>
          <tbody>
            ${fin ? recs.map(function (r) {
              return h`<tr style="opacity:${r.held ? 0.6 : 1}"><td><span class="badge ${ACTION_C[r.action] || 'badge-info'}" style="font-size:9px">${r.action}</span></td><td style="font-size:12px;color:var(--text-100);font-weight:500">${r.target}</td><td style="font-size:11.5px;color:var(--text-200);max-width:340px">${r.why}</td><td style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${r.metric}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${r.impact ? jt(r.impact) : '—'}</td><td style="font-size:11px;font-weight:600;color:${SEV_C[r.sev]}">${r.sev}</td><td style="font-size:10.5px;color:${r.held ? 'var(--down)' : 'var(--up)'};max-width:200px">${r.held ? r.heldNote : 'Siap ditindaklanjuti'}</td></tr>`;
            }) : h`<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Memuat…</td></tr>`}
          </tbody></table></div>
        <div style="padding:0 16px 10px">${BldUi.sourceNote('aturan: compliance/PM life-safety bermasalah → Inspeksi (Kritis); health Buruk & usia ≥ 80% umur desain → Ganti, selain itu Perbaiki; zona vacant → Optimalkan ruang; Energy Cost di atas baseline → Retrofit; health Baik → Pertahankan. Tidak ada aksi otomatis — rekomendasi mengikuti Recommendation Object (PRD 16.2). Rule usulan (B-09).')}</div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Anomali Sistem Gedung Terdeteksi</span></div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>ID</th><th>Aset</th><th>Metrik</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead>
          <tbody>${ANOMALIES.map(function (a) {
            return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td><td style="font-weight:500;color:var(--text-100)">${a.asset}</td><td style="font-family:var(--font-mono);font-size:11.5px">${a.metric}</td><td style="font-family:var(--font-mono);font-size:12px">${a.baseline}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--down);font-weight:700">${a.current}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--down)">${a.delta}</td><td><div style="display:flex;align-items:center;gap:6px"><div style="width:40px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${a.confidence}%;height:100%;background:${a.confidence > 95 ? 'var(--down)' : 'var(--warn)'};border-radius:2px"></div></div><span style="font-family:var(--font-mono);font-size:11px">${a.confidence}%</span></div></td><td style="font-size:11.5px;color:var(--text-200)">${a.action}</td></tr>`;
          })}</tbody></table></div>
      </div>
    </div>`);

    var slot = el.querySelector('[data-chart-slot]');
    if (slot) {
      var seq = ++st.chartSeq;
      App.ui.chart(slot, {
        type: 'line', height: 150,
        categories: ENERGY_SERIES.map(function (r) { return r.t; }),
        series: [
          { name: 'Beban', color: 'var(--warn)', data: ENERGY_SERIES.map(function (r) { return r.v; }) },
          { name: 'Demand', color: 'var(--down)', dashed: true, data: ENERGY_SERIES.map(function () { return 220; }) },
        ],
        yTitle: 'kW',
      }).then(function (destroy) {
        if (disposed || seq !== st.chartSeq) { try { destroy(); } catch (e) {} return; }
        st.chartDestroy = destroy;
      }).catch(function () {});
    }
  }

  render();
  API.getFinanceSettings(tenantId).then(function (d) {
    if (disposed) return;
    st.fin = d || {};
    render();
  }).catch(function () {
    if (disposed) return;
    st.fin = {};
    render();
  });
  return function cleanup() {
    disposed = true;
    st.chartSeq++;
    if (st.chartDestroy) { try { st.chartDestroy(); } catch (e) {} st.chartDestroy = null; }
  };
});
