// Healthcare · Overview (readiness + health score) — port of HEAD:src/screens/Healthcare.jsx.
// Libs: lib/hcAssets.js (READINESS_STATES), lib/hcOps.js (loadReadiness, calibrationCompliance, coldSummary, DeviceHealth).
App.page('healthcare', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HA, HO;
  try {
    HA = await App.lib('lib/hcAssets.js');
    HO = await App.lib('lib/hcOps.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var assets = HO.loadReadiness(tenantId);
  function countOf(k) { var n = 0; assets.forEach(function (a) { if (a.calc.state === k) n++; }); return n; }
  var RDIST = HA.READINESS_STATES.map(function (s) { return [s[1], countOf(s[0]), s[3]]; });
  var total = assets.length;
  var readyPct = total ? Math.round(countOf('READY') / total * 100) : 0;
  var cold = HO.coldSummary(tenantId);
  var excursionCount = cold.excursion;
  var compliance = HO.calibrationCompliance(tenantId, assets);
  if (compliance == null) compliance = 0;
  var devices = HO.DeviceHealth.load(tenantId);
  var devicePct = devices.length ? Math.round(devices.filter(function (d) { return d.online; }).length / devices.length * 100) : 0;
  var coldPct = cold.total ? Math.round(cold.ok / cold.total * 100) : 0;
  var comps = [['Readiness', readyPct], ['Kalibrasi tepat waktu', compliance], ['Device online', devicePct], ['Cold-chain stabil', coldPct]];
  var portfolio = Math.round(comps.reduce(function (s, c) { return s + c[1]; }, 0) / comps.length);
  function tone(v) { return v >= 80 ? 'var(--up)' : v >= 60 ? 'var(--warn)' : 'var(--down)'; }
  function barRow(label, rightHtml, pct, color, bold) {
    return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${label}</span><span style="font-family:var(--font-mono);color:${color}${bold ? ';font-weight:600' : ''}">${rightHtml}</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${color};border-radius:3px"></div></div></div>`;
  }
  var kpis = [
    { l: 'Total Aset Medis', v: String(total), c: 'var(--text-100)', ic: 'Boxes' },
    { l: 'Ready', v: String(countOf('READY')), c: 'var(--up)', ic: 'HeartPulse' },
    { l: 'Tunggu Kalibrasi', v: String(countOf('WAITING_CALIBRATION')), c: 'var(--warn)', ic: 'AlertTriangle' },
    { l: 'Cold-chain Excursion', v: String(excursionCount), c: excursionCount ? 'var(--down)' : 'var(--up)', ic: 'Thermometer' }
  ];
  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Healthcare · Overview</h1><div class="page-sub">Readiness alat medis &amp; health score</div></div></div>
    <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
      <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Distribusi Readiness Alat</div>
        ${RDIST.map(function (r) { var pct = total ? Math.round(r[1] / total * 100) : 0; return barRow(r[0], h`${r[1]} · ${pct}%`, pct, r[2], false); })}
      </div>
      <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Health Score Portofolio</div>
        <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:14px"><span style="font-family:var(--font-display);font-size:40px;font-weight:800;color:${tone(portfolio)}">${portfolio}</span><span style="font-size:11.5px;color:var(--text-300)">rata-rata sementara; formula Health Score menunggu keputusan Estrada</span></div>
        ${comps.map(function (c) { var col = tone(c[1]); return barRow(c[0], h`${c[1]}`, c[1], col, true); })}
        ${ui.sourceNote(h`checklist, Kalibrasi &amp; PM, device health dari connector, dan sensor cold chain.`)}
      </div>
    </div>
  </div>`);
  return function () {};
});
