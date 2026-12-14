// AI & Analytics — Manufacturing — port of HEAD:src/screens/MfgAnalytics.jsx (Recharts -> App.ui.chart).
// No libs. Simulated data, as in the React screen.
App.page('mfg-analytics', function (el, ctx) {
  var h = App.h, icon = App.icon;
  var VIB_SERIES = [
    { t: '07:00', v: 2.1 }, { t: '08:00', v: 2.3 }, { t: '09:00', v: 2.6 }, { t: '10:00', v: 3.0 },
    { t: '11:00', v: 3.6 }, { t: '12:00', v: 4.1 }, { t: '13:00', v: 4.9 }, { t: '14:00', v: 5.8 },
    { t: '15:00', v: 6.7 }, { t: '16:00', v: 7.4 }
  ];
  var ANOMALIES = [
    { id: 'MAN-001', asset: 'MC-WELD-05', metric: 'vibration.rms', baseline: '2,2 mm/s', current: '7,4 mm/s', delta: '+236%', confidence: 94, action: 'Ganti bearing (CBM)' },
    { id: 'MAN-002', asset: 'MC-INJ-02', metric: 'cycle.time', baseline: '12,4 s', current: '15,1 s', delta: '+22%', confidence: 81, action: 'Cek hidrolik' },
    { id: 'MAN-003', asset: 'MC-PACK-04', metric: 'microstop.rate', baseline: '4/jam', current: '18/jam', delta: '+14', confidence: 86, action: 'Audit feeder' },
    { id: 'MAN-004', asset: 'Line Machining C', metric: 'defect.rate', baseline: '1,1%', current: '2,4%', delta: '+1,3%', confidence: 78, action: 'Tinjau parameter' },
    { id: 'MAN-005', asset: 'MC-EXTR-01', metric: 'energy.intensity', baseline: '0,52 kWh/u', current: '0,71 kWh/u', delta: '+37%', confidence: 80, action: 'Cek beban/heater' }
  ];
  var INSIGHTS = [
    { icon: '🔮', type: 'prediction', title: 'Prediksi kegagalan bearing', body: 'MC-WELD-05 diprediksi breakdown dalam ~5 hari dari tren getaran (confidence 84%).', severity: 'critical' },
    { icon: '⚡', type: 'optimization', title: 'Setup/changeover terlalu lama', body: 'Rata-rata changeover Injection B 22 mnt di atas target 12 mnt — potensi +6% OEE (SMED).', severity: 'warning' },
    { icon: '🔗', type: 'correlation', title: 'Korelasi kecepatan & defect', body: 'Defect naik saat performance > 95% pada Machining C — indikasi over-speed.', severity: 'warning' },
    { icon: '📊', type: 'pattern', title: 'Pola micro-stop per shift', body: 'Micro-stop konsisten memuncak di shift-2 pada Packaging D.', severity: 'info' }
  ];
  var predCount = INSIGHTS.filter(function (i) { return i.type === 'prediction'; }).length;
  var corrCount = INSIGHTS.filter(function (i) { return i.type === 'correlation'; }).length;
  var destroys = [], disposed = false;
  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div><h1 class="page-title">AI &amp; Analytics — Manufacturing</h1><div class="page-sub">Anomali sensor OT, prediksi maintenance &amp; analisis pola produksi</div></div>
      <span style="font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">Modul: <span class="badge badge-warn">Manufacturing</span></span>
    </div>
    <div class="g4 mb-4">${[
      { label: 'Anomali Terdeteksi', val: String(ANOMALIES.length), c: 'c-down', color: 'var(--down)' },
      { label: 'Insight Aktif', val: String(INSIGHTS.length), c: 'c-up', color: 'var(--up)' },
      { label: 'Prediksi Aktif', val: String(predCount), c: 'c-warn', color: 'var(--warn)' },
      { label: 'Korelasi Ditemukan', val: String(corrCount), c: 'c-cyan', color: 'var(--cyan)' }
    ].map(function (k) { return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${icon('Brain', 40, { class: 'kpi-icon' })}</div>`; })}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-1">Getaran RMS — MC-WELD-05 (Hari Ini)</div>
        <div style="font-size:11px;color:var(--text-300);margin-bottom:12px">Baseline ~2,2 mm/s · threshold 5,0 mm/s terlampaui 13:00 WIB</div>
        <div data-analytics-chart></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">AI Insights</span></div>
        <div style="overflow-y:auto;max-height:220px">${INSIGHTS.map(function (ins) {
          return h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px"><span style="font-size:16px">${ins.icon}</span><div style="flex:1"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${ins.title}</span><span class="badge badge-${ins.severity === 'critical' ? 'critical' : ins.severity === 'warning' ? 'warn' : 'info'}">${ins.severity}</span></div><div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${ins.body}</div></div></div>`;
        })}</div>
      </div>
    </div>
    <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
      <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Anomali Mesin Terdeteksi</span></div>
      <div class="table-container"><table class="table dtable"><thead><tr><th>ID</th><th>Aset</th><th>Metrik</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead><tbody>
      ${ANOMALIES.map(function (a) {
        return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td><td style="font-weight:500;color:var(--text-100)">${a.asset}</td><td style="font-family:var(--font-mono);font-size:11.5px">${a.metric}</td><td style="font-family:var(--font-mono);font-size:12px">${a.baseline}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--down);font-weight:700">${a.current}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--down)">${a.delta}</td><td><div style="display:flex;align-items:center;gap:6px"><div style="width:40px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${a.confidence}%;height:100%;background:${a.confidence > 95 ? 'var(--down)' : 'var(--warn)'};border-radius:2px"></div></div><span style="font-family:var(--font-mono);font-size:11px">${a.confidence}%</span></div></td><td style="font-size:11.5px;color:var(--text-200)">${a.action}</td></tr>`;
      })}
      </tbody></table></div>
    </div></div>`);
  var node = el.querySelector('[data-analytics-chart]');
  if (node) {
    var p = App.ui.chart(node, {
      type: 'line', height: 150, categories: VIB_SERIES.map(function (d) { return d.t; }),
      series: [
        { name: 'Getaran', data: VIB_SERIES.map(function (d) { return d.v; }) },
        { name: 'Threshold', data: VIB_SERIES.map(function () { return 5; }), dashed: true, color: 'var(--down)', type: 'line' }
      ],
      colors: ['var(--warn)'],
      yaxis: { min: 0, max: 8 },
      yFormatter: function (v) { return v + ' mm/s'; }
    });
    if (p && p.then) p.then(function (d) { if (typeof d === 'function') { if (disposed) d(); else destroys.push(d); } }).catch(function () {});
  }
  return function cleanup() {
    disposed = true;
    destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
  };
});
