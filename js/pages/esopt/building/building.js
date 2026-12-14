// Building · Overview — port of HEAD:src/screens/Building.jsx.
// Libs: lib/bldSystems.js (loadBldSystems), lib/bldOps.js (healthOf, BAND_C, PMs,
// pmStatus, Spaces, spaceStatus, WorkOrders), lib/bldMonitor.js (ELEVATORS, via
// BldBms re-export in React). Energy split/total constants ported from
// HEAD:src/screens/BldEnergy.jsx exports (BLDENERGY, bldEnergyTotal).
App.page('building', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var SYS, OPS, MON;
  try {
    SYS = await App.lib('lib/bldSystems.js');
    OPS = await App.lib('lib/bldOps.js');
    MON = await App.lib('lib/bldMonitor.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var BLDENERGY = [
    ['HVAC', 1120, 'var(--cyan)'], ['Lighting', 312, 'var(--warn)'], ['Elevator', 148, 'var(--up)'], ['Plug & Lainnya', 262, 'var(--text-300)'],
  ];
  function bldEnergyTotal() { return BLDENERGY.reduce(function (s, r) { return s + r[1]; }, 0); }
  var disposed = false;

  function render() {
    if (disposed) return;
    var systems = SYS.loadBldSystems(tenantId);
    var liftFault = (MON.ELEVATORS || []).filter(function (e) { return e.status === 'Fault'; }).length;
    var wos = OPS.WorkOrders.load(tenantId);
    var scored = systems.map(function (s) { return { s: s, h: OPS.healthOf(s, wos) }; });
    var withScore = scored.filter(function (x) { return x.h.score != null; });
    var avg = withScore.length ? Math.round(withScore.reduce(function (a, x) { return a + x.h.score; }, 0) / withScore.length) : null;
    var pmLate = OPS.PMs.load(tenantId).filter(function (p) { return OPS.pmStatus(p, tenantId) === 'overdue'; }).length;
    var vacant = OPS.Spaces.load(tenantId).filter(function (s) { return OPS.spaceStatus(s, tenantId) === 'vacant'; }).length;

    var kpis = [
      { l: 'Sistem Gedung', v: String(systems.length), c: 'var(--text-100)', ic: 'Building2', nav: 'bld-bms' },
      { l: 'Health Rata-rata', v: avg == null ? 'N/A' : String(avg), c: avg == null ? 'var(--text-300)' : avg >= 70 ? 'var(--up)' : 'var(--warn)', ic: 'HeartPulse', nav: 'bld-finance' },
      { l: 'Elevator Fault', v: String(liftFault), c: liftFault ? 'var(--down)' : 'var(--up)', ic: 'Gauge', nav: 'bld-bms' },
      { l: 'PM Terlambat', v: String(pmLate), c: pmLate ? 'var(--down)' : 'var(--up)', ic: 'CalendarClock', nav: 'bld-maintenance' },
      { l: 'Zona Vacant', v: String(vacant), c: vacant ? 'var(--warn)' : 'var(--up)', ic: 'Layers', nav: 'bld-spaces' },
      { l: 'Energi Hari Ini', v: bldEnergyTotal().toLocaleString('id-ID') + ' kWh', c: 'var(--warn)', ic: 'Zap', nav: 'bld-energy' },
    ];
    var sorted = scored.slice().sort(function (a, b) { return (a.h.score == null ? 101 : a.h.score) - (b.h.score == null ? 101 : b.h.score); });

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Overview</h1><div class="page-sub">Kesehatan sistem gedung & skor</div></div></div>
      <div class="g4 mb-4" style="grid-template-columns:repeat(auto-fit, minmax(160px, 1fr))">${kpis.map(function (k) {
        return h`<div class="kpi" role="button" tabindex="0" data-action="overview-nav" data-nav="${k.nav}" style="cursor:pointer"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c};${k.v.length > 6 ? 'font-size:17px' : ''}">${k.v}</div>${icon(k.ic, 40, { class: 'kpi-icon' })}</div>`;
      })}</div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3">Kesehatan & Skor Sistem Gedung</div>
        ${sorted.length === 0 ? h`<div style="font-size:12px;color:var(--text-300)">Belum ada sistem di System Registry.</div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">${sorted.map(function (x) {
          var s = x.s, hh = x.h;
          return h`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)"><span style="font-family:var(--font-mono);color:var(--cyan)">${s.code}</span> · ${s.type} <span style="color:var(--text-300);font-size:10.5px">${hh.worst ? '— terlemah: ' + hh.worst : ''}</span></span><span style="font-family:var(--font-mono);color:${OPS.BAND_C[hh.band]};font-weight:600">${hh.score == null ? 'N/A' : hh.score} · ${hh.band}</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${hh.score == null ? 0 : hh.score}%;height:100%;background:${OPS.BAND_C[hh.band]};border-radius:3px"></div></div></div>`;
        })}</div>
        <div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:4px">Sumber: System Registry — kondisi inspeksi (35%), kegagalan 12 bln dari Work Order (25%), usia vs umur desain (20%), jam operasi vs rated (20%). Rincian faktor di Finansial & Rekomendasi → Health & Replacement Priority.</div>
      </div>
    </div>`);
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="overview-nav"]') : null;
    if (t) App.navigate(t.getAttribute('data-nav'));
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest ? e.target.closest('[data-action="overview-nav"]') : null;
    if (t) { e.preventDefault(); App.navigate(t.getAttribute('data-nav')); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKey);
  };
});
