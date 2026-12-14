// Manufacturing · Condition Monitoring — port of HEAD:src/screens/MfgCondition.jsx (Recharts -> App.ui.chart).
// No libs. Simulated time-series per sensor (deterministic, as in the React screen).
App.page('mfg-condition', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var MACHINES = ['MC-EXTR-01', 'MC-INJ-02', 'MC-CNC-03', 'MC-WELD-05'];
  var T = []; for (var i = 0; i < 24; i++) T.push((i < 10 ? '0' : '') + i + ':00');
  function wave(base, amp, period, slope) { slope = slope || 0; return T.map(function (t, i) { return +(base + Math.sin(i / period) * amp + i * slope).toFixed(2); }); }
  var SENSORS = {
    'MC-WELD-05': [
      { key: 'vib', label: 'Getaran RMS', unit: 'mm/s', color: 'var(--down)', threshold: 5, series: wave(2.2, 0.5, 4, 0.22) },
      { key: 'temp', label: 'Suhu Bearing', unit: '°C', color: 'var(--warn)', threshold: 75, series: wave(58, 3, 6, 0.7) },
      { key: 'rpm', label: 'Spindle RPM', unit: 'rpm', color: 'var(--cyan)', threshold: null, series: wave(1450, 40, 3) },
      { key: 'cur', label: 'Arus Motor', unit: 'A', color: 'var(--up)', threshold: 32, series: wave(24, 2, 5, 0.15) }
    ],
    default: [
      { key: 'vib', label: 'Getaran RMS', unit: 'mm/s', color: 'var(--cyan)', threshold: 5, series: wave(2.4, 0.4, 4) },
      { key: 'temp', label: 'Suhu Bearing', unit: '°C', color: 'var(--warn)', threshold: 75, series: wave(56, 2.5, 6) },
      { key: 'rpm', label: 'Spindle RPM', unit: 'rpm', color: 'var(--cyan)', threshold: null, series: wave(1500, 30, 3) },
      { key: 'cur', label: 'Arus Motor', unit: 'A', color: 'var(--up)', threshold: 32, series: wave(22, 1.5, 5) }
    ]
  };
  var st = { machine: 'MC-WELD-05' };
  var destroys = [], disposed = false;
  function render() {
    destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
    var sensors = SENSORS[st.machine] || SENSORS.default;
    var alarm = st.machine === 'MC-WELD-05';
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Condition Monitoring</h1><div class="page-sub">Time-series sensor per mesin (getaran · suhu · RPM · arus)</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">
        <label style="display:flex;align-items:center;gap:8px"><span style="font-size:12px;color:var(--text-300)">Mesin:</span><select class="select w-full" data-field="cond-machine" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12.5px;color:var(--text-100);cursor:pointer">${MACHINES.map(function (m) { return h`<option value="${m}"${m === st.machine ? ' selected' : ''}>${m}</option>`; })}</select></label>
        <div style="display:flex;gap:18px;margin-left:auto;flex-wrap:wrap">${sensors.map(function (s) {
          var last = s.series[s.series.length - 1];
          var over = s.threshold != null && last > s.threshold;
          return h`<div style="text-align:right"><div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em">${s.label}</div><div style="font-family:var(--font-mono);font-size:17px;font-weight:700;color:${over ? 'var(--down)' : s.color}">${last} <span style="font-size:10px;color:var(--text-300)">${s.unit}</span></div></div>`;
        })}</div>
      </div>
      ${alarm ? h`<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:9px 14px;background:var(--down-dim);border:1px solid rgba(220,38,38,.2);border-radius:8px">${icon('AlertTriangle', 14, { style: 'color:var(--down)' })}<span style="font-size:12px;color:var(--text-200)"><b style="color:var(--down)">${st.machine}</b> — getaran melewati threshold 5 mm/s sejak 13:00. Tren naik → indikasi kerusakan bearing.</span></div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">${sensors.map(function (s) {
        return h`<div class="card p-[15px] gap-0"><div class="sect-lbl mb-1" style="display:flex;align-items:center;gap:6px">${icon('Activity', 13, { style: 'color:' + s.color })} ${s.label} (${s.unit})</div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:10px">${s.threshold != null ? 'Threshold: ' + s.threshold + ' ' + s.unit : 'Tanpa threshold'}</div><div data-cond-chart="${s.key}"></div></div>`;
      })}</div></div>`);
    sensors.forEach(function (s) {
      var node = el.querySelector('[data-cond-chart="' + s.key + '"]');
      if (!node) return;
      var series = [{ name: s.label, data: s.series }];
      if (s.threshold != null) series.push({ name: 'thr', data: T.map(function () { return s.threshold; }), dashed: true, color: 'var(--down)', type: 'line' });
      var p = App.ui.chart(node, {
        type: 'line', height: 140, categories: T,
        series: series,
        colors: [s.color],
        yFormatter: function (v) { return v + ' ' + s.unit; }
      });
      if (p && p.then) p.then(function (d) { if (typeof d === 'function') { if (disposed) d(); else destroys.push(d); } }).catch(function () {});
    });
  }
  function onChange(e) {
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'cond-machine') { st.machine = c.value; render(); }
  }
  el.addEventListener('change', onChange);
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('change', onChange);
    destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
  };
});
