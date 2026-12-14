// Okupansi & Utilitas Live — port of HEAD:src/screens/esthink/expansion/Building.jsx (BldOccupancyLive)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
App.page('esthink-x-bld-live', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var IEQ = { co2: 1000, tmin: 20, tmax: 26, rhmin: 40, rhmax: 60 };
  function ieqBad(f) { return f.co2 > IEQ.co2 || f.temp < IEQ.tmin || f.temp > IEQ.tmax || f.rh < IEQ.rhmin || f.rh > IEQ.rhmax; }

  function render() {
    if (disposed) return;
    var occ = X.BLD_FLOORS.reduce(function (a, f) { return a + f.occ; }, 0);
    var cap = X.BLD_FLOORS.reduce(function (a, f) { return a + f.cap; }, 0);
    var cars = X.BLD_PARKING.filter(function (p) { return p.area.indexOf('Motor') === -1; });
    var pUsed = cars.reduce(function (a, p) { return a + p.used; }, 0);
    var pCap = cars.reduce(function (a, p) { return a + p.cap; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Status HVAC dibaca dari BMS secara read-only. ESTHINK tidak mengubah setpoint atau jadwal. Plat nomor kendaraan tidak disimpan.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Okupansi gedung', value: X.num(occ), sub: X.pct(occ / cap * 100) + ' dari kapasitas', icon: 'Users', freshnessSec: 30 })}
        ${ui.kpiCard({ label: 'Lantai IEQ di luar ambang', value: String(X.BLD_FLOORS.filter(ieqBad).length), sub: 'CO₂ ≤ 1000 ppm · suhu 20–26°C', tone: 'warn', icon: 'Wind' })}
        ${ui.kpiCard({ label: 'Utilisasi parkir mobil', value: X.pct(pUsed / pCap * 100), sub: X.num(pUsed) + ' / ' + X.num(pCap) + ' slot', icon: 'Car' })}
      </div>
      ${ui.sectionCard({ title: 'Kondisi per lantai', sub: 'Okupansi dari turnstile/Vision, HVAC dan IEQ dari BMS', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${X.BLD_FLOORS.map(function (f) {
            var bad = ieqBad(f), p = f.occ / f.cap * 100;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${bad ? 'var(--warn)' : 'var(--up)'}">
              <div style="display:flex;justify-content:space-between"><span style="font-size:12.5px;font-weight:600">${f.floor}</span><span style="font-size:10px;font-weight:700;color:${f.hvac === 'ON' ? 'var(--up)' : 'var(--text-300)'}">HVAC ${f.hvac}</span></div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:6px">${X.num(f.occ)}<span style="font-size:12px;color:var(--text-300)"> / ${X.num(f.cap)}</span></div>
              <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:6px 0"><div style="width:${Math.min(100, p)}%;height:100%;background:var(--cyan)"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300)">
                <span style="color:${f.co2 > IEQ.co2 ? 'var(--down)' : ''}">CO₂ ${f.co2}</span>
                <span style="color:${f.temp > IEQ.tmax || f.temp < IEQ.tmin ? 'var(--down)' : ''}">${String(f.temp).replace('.', ',')}°C</span>
                <span style="color:${f.rh > IEQ.rhmax || f.rh < IEQ.rhmin ? 'var(--down)' : ''}">RH ${f.rh}%</span>
              </div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Parkir', sub: 'Kendaraan terparkir ÷ kapasitas slot', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.BLD_PARKING.map(function (p) {
            var v = p.used / p.cap * 100;
            return h`<div style="display:grid;grid-template-columns:150px 1fr 120px;gap:10px;align-items:center;font-size:12px">
              <span>${p.area}</span>
              <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${v}%;height:100%;background:${v > 85 ? 'var(--warn)' : 'var(--cyan)'}"></div></div>
              <span style="font-family:var(--font-mono);text-align:right">${X.num(p.used)} / ${X.num(p.cap)}</span>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Okupansi & Utilitas Live', domain: 'Building', subtitle: 'Okupansi per lantai, status HVAC, IEQ, dan parkir · Mall Kelapa Gading', actions: shared.studioButton('tpl-bld-okupansi'), body: body }));
  }
  function onClick(e) { var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); } }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
