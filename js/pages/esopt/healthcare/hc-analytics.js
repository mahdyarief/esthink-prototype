// Healthcare · AI & Analytics — port of HEAD:src/screens/HcAnalytics.jsx. Static simulation data; Recharts line → App.ui.chart.
App.page('hc-analytics', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var TEMP_SERIES = [
    { t: '07:00', v: -79.8 }, { t: '08:00', v: -79.5 }, { t: '09:00', v: -79.1 }, { t: '10:00', v: -78.2 },
    { t: '11:00', v: -77.4 }, { t: '12:00', v: -76.5 }, { t: '13:00', v: -75.6 }, { t: '14:00', v: -74.9 },
    { t: '15:00', v: -74.5 }, { t: '16:00', v: -74.2 }
  ];
  var ANOMALIES = [
    { id: 'HAN-001', asset: 'Lab Freezer -80°', metric: 'temp.c', baseline: '-79,5°C', current: '-74,2°C', delta: 'excursion', confidence: 96, action: 'Cek pintu/kompresor' },
    { id: 'HAN-002', asset: 'HC-MON-04', metric: 'battery.pct', baseline: '90%', current: '34%', delta: '-56%', confidence: 88, action: 'Ganti/charge baterai' },
    { id: 'HAN-003', asset: 'HC-INF-11', metric: 'calib.drift', baseline: '±1%', current: '±3,4%', delta: 'drift', confidence: 83, action: 'Rekalibrasi' },
    { id: 'HAN-004', asset: 'Ward ICU', metric: 'utilization', baseline: '70%', current: '86%', delta: '+16%', confidence: 80, action: 'Realokasi alat' },
    { id: 'HAN-005', asset: 'HC-USG-03', metric: 'uptime', baseline: '99%', current: '71%', delta: '-28%', confidence: 77, action: 'Tinjau konektivitas' }
  ];
  var INSIGHTS = [
    { icon: '🔮', type: 'prediction', title: 'Prediksi kalibrasi jatuh tempo', body: '3 alat diprediksi keluar toleransi kalibrasi dalam 14 hari — jadwalkan lebih awal.', severity: 'warning' },
    { icon: '⚡', type: 'optimization', title: 'Alokasi ventilator', body: 'Ventilator idle di Bangsal B bisa dialihkan ke ICU (utilisasi 86%) via saran alokasi.', severity: 'info' },
    { icon: '🔗', type: 'correlation', title: 'Korelasi excursion & pintu', body: 'Excursion cold-chain berkorelasi kuat dengan durasi pintu terbuka > 3 menit.', severity: 'critical' },
    { icon: '📊', type: 'pattern', title: 'Pola utilisasi poli', body: 'Utilisasi USG memuncak Senin & Kamis pagi — pertimbangkan penjadwalan.', severity: 'info' }
  ];
  var predCount = INSIGHTS.filter(function (i) { return i.type === 'prediction'; }).length;
  var corrCount = INSIGHTS.filter(function (i) { return i.type === 'correlation'; }).length;
  var kpis = [
    { label: 'Anomali Terdeteksi', val: String(ANOMALIES.length), c: 'c-down', color: 'var(--down)' },
    { label: 'Insight Aktif', val: String(INSIGHTS.length), c: 'c-up', color: 'var(--up)' },
    { label: 'Prediksi Aktif', val: String(predCount), c: 'c-warn', color: 'var(--warn)' },
    { label: 'Korelasi Ditemukan', val: String(corrCount), c: 'c-cyan', color: 'var(--cyan)' }
  ];
  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div><h1 class="page-title">AI &amp; Analytics — Healthcare</h1><div class="page-sub">Anomali alat medis &amp; cold-chain, prediksi kalibrasi &amp; pola utilisasi</div></div>
      <span style="font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">Modul: <span class="badge badge-warn">Healthcare</span></span>
    </div>
    <div class="card p-[15px] gap-0" style="margin-bottom:16px;border-left:3px solid var(--warn);font-size:11.5px;color:var(--text-200)">Data contoh. Analitik baru bermakna setelah ada riwayat data beberapa bulan (rilis R3).</div>
    <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${icon('Brain', 40, { class: 'kpi-icon' })}</div>`; })}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-1">Suhu — Lab Freezer -80° (Hari Ini)</div>
        <div style="font-size:11px;color:var(--text-300);margin-bottom:12px">Rentang aman -85…-75°C · excursion terdeteksi 15:00 WIB</div>
        <div id="hc-analytics-temp" style="width:100%;height:150px"></div>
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
                  <span class="badge badge-${ins.severity === 'critical' ? 'critical' : ins.severity === 'warning' ? 'warn' : 'info'}">${ins.severity}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-300);line-height:1.5">${ins.body}</div>
              </div>
            </div>`;
          })}
        </div>
      </div>
    </div>
    <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
      <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Anomali Alat Medis Terdeteksi</span></div>
      <div class="table-container"><table class="table dtable">
        <thead><tr><th>ID</th><th>Aset</th><th>Metrik</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead>
        <tbody>${ANOMALIES.map(function (a) {
          return h`<tr>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td>
            <td style="font-weight:500;color:var(--text-100)">${a.asset}</td>
            <td style="font-family:var(--font-mono);font-size:11.5px">${a.metric}</td>
            <td style="font-family:var(--font-mono);font-size:12px">${a.baseline}</td>
            <td style="font-family:var(--font-mono);font-size:12px;color:var(--down);font-weight:700">${a.current}</td>
            <td style="font-family:var(--font-mono);font-size:12px;color:var(--down)">${a.delta}</td>
            <td><div style="display:flex;align-items:center;gap:6px">
              <div style="width:40px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${a.confidence}%;height:100%;background:${a.confidence > 95 ? 'var(--down)' : 'var(--warn)'};border-radius:2px"></div></div>
              <span style="font-family:var(--font-mono);font-size:11px">${a.confidence}%</span>
            </div></td>
            <td style="font-size:11.5px;color:var(--text-200)">${a.action}</td>
          </tr>`;
        })}</tbody>
      </table></div>
    </div>
  </div>`);
  var chartCleanup = null;
  var chartHost = el.querySelector('#hc-analytics-temp');
  if (chartHost && ui.chart) {
    var threshold = TEMP_SERIES.map(function () { return -75; });
    var pr = ui.chart(chartHost, {
      type: 'line',
      series: [
        { name: 'Suhu', data: TEMP_SERIES.map(function (p) { return p.v; }), color: 'var(--warn)' },
        { name: 'Batas atas', data: threshold, color: 'var(--down)', dashed: true }
      ],
      categories: TEMP_SERIES.map(function (p) { return p.t; }),
      height: 150,
      yFormatter: function (v) { return String(Math.round(v)) + '°C'; }
    });
    Promise.resolve(pr).then(function (destroy) { chartCleanup = destroy; });
  }
  return function () {
    if (chartCleanup) { try { chartCleanup(); } catch (e) {} chartCleanup = null; }
  };
});
