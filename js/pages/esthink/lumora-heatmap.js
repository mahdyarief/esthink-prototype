// Lumora Heatmap & Footfall — replaces HEAD:src/screens/LumoraHeatmap.jsx
// Libs: lib/api.js (Zones, ZoneMetrics). Floor-plan overlay is plain divs (no chart lib).
// Filters: period buttons (client-side), metric overlay, zone selection detail panel.
App.page('lumora-heatmap', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var API;
  try { API = await App.lib('lib/api.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var PERIODS = ['Hari Ini', 'Kemarin', 'Minggu Ini', '30 Hari Terakhir'];
  var METRICS = ['Pengunjung', 'Dwell Time', 'Kepadatan'];
  var ZONE_TYPE_LABEL = { entrance: 'Entrance', display: 'Display', fnb: 'F&B', service: 'Layanan', checkout: 'Checkout' };

  var zoneFromDB = function (z, m) {
    return {
      id: z.code, name: z.name, type: z.type,
      x: Number(z.x), y: Number(z.y), w: Number(z.w), h: Number(z.h),
      visitors: m && m.visitors != null ? m.visitors : 0,
      dwell: m && m.dwell_sec != null ? m.dwell_sec : 0,
      density: m && m.density_pct != null ? m.density_pct : 0
    };
  };

  function densityColor(d, metric) {
    if (metric === 'Dwell Time') return d > 600 ? 'rgba(245,158,11,0.65)' : d > 300 ? 'rgba(245,158,11,0.35)' : 'rgba(245,158,11,0.12)';
    if (metric === 'Pengunjung') {
      var pct = Math.min(d, 100);
      return pct > 70 ? 'rgba(88,33,182,0.65)' : pct > 40 ? 'rgba(88,33,182,0.35)' : 'rgba(88,33,182,0.12)';
    }
    return d > 70 ? 'rgba(220,38,38,0.65)' : d > 40 ? 'rgba(220,38,38,0.35)' : 'rgba(220,38,38,0.12)';
  }
  function fmtMetric(z, metric) {
    if (metric === 'Pengunjung') return z.visitors + ' org';
    if (metric === 'Dwell Time') return Math.floor(z.dwell / 60) + 'm ' + (z.dwell % 60) + 's';
    return z.density + '%';
  }

  var state = { period: PERIODS[0], metric: METRICS[0], sel: null, zones: [] };
  var disposed = false;

  function sortedZones() {
    var list = state.zones.slice();
    if (state.metric === 'Pengunjung') list.sort(function (a, b) { return b.visitors - a.visitors; });
    else if (state.metric === 'Dwell Time') list.sort(function (a, b) { return b.dwell - a.dwell; });
    else list.sort(function (a, b) { return b.density - a.density; });
    return list;
  }

  function render() {
    if (disposed) return;
    var ZONES = state.zones;
    var totalVisitors = ZONES.reduce(function (s, z) { return s + z.visitors; }, 0);
    var avgDwell = ZONES.length ? Math.round(ZONES.reduce(function (s, z) { return s + z.dwell; }, 0) / ZONES.length) : 0;
    var hotZone = ZONES.length ? ZONES.slice().sort(function (a, b) { return b.density - a.density; })[0] : null;
    var sel = state.sel;

    var kpis = [
      { label: 'Total Pengunjung', val: totalVisitors.toLocaleString('id-ID'), color: '#818CF8' },
      { label: 'Zona Terpanas', val: hotZone ? hotZone.name : '—', color: 'var(--down)', small: true },
      { label: 'Rata-rata Dwell', val: Math.floor(avgDwell / 60) + 'm ' + (avgDwell % 60) + 's', color: 'var(--warn)' },
      { label: 'Zona Aktif', val: ZONES.length, color: 'var(--cyan)' }
    ];

    var overlays = ZONES.map(function (z) {
      var selected = sel && sel.id === z.id;
      var d = state.metric === 'Pengunjung' ? z.visitors / 10 : state.metric === 'Dwell Time' ? z.dwell : z.density;
      return h`<div data-action="select-zone" data-zone="${z.id}" role="button" tabindex="0" aria-label="Pilih zona ${z.name}" style="position:absolute;left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%;background:${densityColor(d, state.metric)};border:1px solid ${selected ? '#818CF8' : 'rgba(255,255,255,.15)'};border-radius:3px;cursor:pointer;transition:all .2s;box-shadow:${selected ? '0 0 0 2px #5821B6' : 'none'};display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1px">
        <span style="font-size:${Math.min(z.w, z.h) * 0.18}px;color:rgba(255,255,255,.9);font-weight:600;text-align:center;line-height:1.2;padding:0 2px;word-break:break-word">${z.name}</span>
        <span style="font-size:${Math.min(z.w, z.h) * 0.15}px;color:rgba(255,255,255,.7);font-family:monospace">${fmtMetric(z, state.metric)}</span>
      </div>`;
    });

    var ranking = sortedZones().map(function (z, i) {
      return h`<div data-action="select-zone" data-zone="${z.id}" role="button" tabindex="0" aria-label="Pilih zona ${z.name}" style="padding:10px 16px;border-bottom:1px solid var(--border-dim);cursor:pointer;display:flex;align-items:center;gap:10px">
        <div style="width:20px;height:20px;border-radius:50%;flex-shrink:0;background:${i === 0 ? '#5821B6' : i === 1 ? 'rgba(88,33,182,.5)' : 'var(--bg-overlay)'};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:${i < 2 ? '#fff' : 'var(--text-100)'}">${i + 1}</div>
        <div style="flex:1">
          <div style="font-size:12.5px;color:var(--text-100);font-weight:500">${z.name}</div>
          <div style="font-size:11px;color:var(--text-300)">${ZONE_TYPE_LABEL[z.type]} · ${z.id}</div>
        </div>
        <div style="text-align:right">
          <div style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:#818CF8">${fmtMetric(z, state.metric)}</div>
          <div style="font-size:10px;color:var(--text-300)">kepadatan ${z.density}%</div>
        </div>
      </div>`;
    });

    var detailCells = sel ? [
      ['Tipe', ZONE_TYPE_LABEL[sel.type]],
      ['Zone ID', sel.id],
      ['Pengunjung', sel.visitors + ' orang'],
      ['Avg Dwell', Math.floor(sel.dwell / 60) + 'm ' + (sel.dwell % 60) + 's'],
      ['Kepadatan', sel.density + '%'],
      ['Kapasitas', Math.round(sel.density * 50 / 100) + '/50 org']
    ] : [];

    el.innerHTML = String(h`<div class="esthink-theme">
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:10px;font-weight:700;letter-spacing:0.08em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:2px 8px;border-radius:4px">ESTHINK</span>
            <span style="font-size:10px;color:var(--text-300)">Retail & F&B</span>
          </div>
          <h1 class="page-title">Heatmap & Footfall</h1>
          <div class="page-sub">Visualisasi kepadatan pengunjung per zona — ${state.period}</div>
        </div>
        <div style="display:flex;gap:8px">
          ${PERIODS.map(function (p) {
            return h`<button data-action="set-period" data-period="${p}" class="${state.period === p ? 'btn-sm-primary' : 'btn-sm-outline'}">${p}</button>`;
          })}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
        ${kpis.map(function (k) {
          return h`<div class="card p-[15px] gap-0" style="padding:12px 16px">
            <div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div>
            <div style="font-size:${k.small ? 14 : 20}px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div>
          </div>`;
        })}
      </div>

      <div style="display:flex;gap:8px;margin-bottom:14px;align-items:center">
        ${App.icon('Layers', 13, { style: 'color:var(--text-300)' })}
        <span style="font-size:11.5px;color:var(--text-300)">Metrik overlay:</span>
        ${METRICS.map(function (m) {
          return h`<button data-action="set-metric" data-metric="${m}" class="${state.metric === m ? 'btn-sm-primary' : 'btn-sm-outline'}">${m}</button>`;
        })}
      </div>

      <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0" style="padding:16px">
          <div class="sect-lbl mb-3" style="display:flex;justify-content:space-between">
            <span>Floor Plan — Mall Kelapa Gading</span>
            <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">Skala 1:200</span>
          </div>
          <div style="position:relative;width:100%;padding-bottom:70%;background:#1E1B4B;border-radius:8px;border:1px solid #2A2660;overflow:hidden">
            <svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <rect x="8" y="8" width="86" height="88" rx="1" fill="none" stroke="var(--border-base)" stroke-width="0.5"></rect>
              <line x1="52" y1="8" x2="52" y2="65" stroke="var(--border-dim)" stroke-width="0.3"></line>
              <line x1="8" y1="65" x2="94" y2="65" stroke="var(--border-dim)" stroke-width="0.3"></line>
              <line x1="80" y1="30" x2="80" y2="65" stroke="var(--border-dim)" stroke-width="0.3"></line>
              <line x1="8" y1="30" x2="94" y2="30" stroke="var(--border-dim)" stroke-width="0.3"></line>
              <text x="44" y="5.5" text-anchor="middle" font-size="3" fill="rgba(255,255,255,.45)" font-family="monospace">LANTAI 1 — DENAH ZONA</text>
            </svg>
            ${overlays}
            <div style="position:absolute;bottom:8px;left:8px;display:flex;gap:8px;align-items:center">
              ${[['Rendah', 'rgba(88,33,182,0.12)'], ['Sedang', 'rgba(88,33,182,0.35)'], ['Tinggi', 'rgba(88,33,182,0.65)']].map(function (p) {
                return h`<div style="display:flex;align-items:center;gap:4px">
                  <div style="width:12px;height:8px;background:${p[1]};border:1px solid rgba(255,255,255,.2);border-radius:2px"></div>
                  <span style="font-size:8px;color:rgba(255,255,255,.6)">${p[0]}</span>
                </div>`;
              })}
            </div>
          </div>
        </div>

        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          ${!sel ? h`<div>
              <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)">
                <span class="sect-lbl">Ranking Zona — ${state.metric}</span>
              </div>
              <div style="overflow-y:auto;max-height:400px">${ranking}</div>
            </div>`
            : h`<div>
              <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
                <span class="sect-lbl">${sel.name}</span>
                <button class="btn-sm-ghost" data-action="clear-zone">✕</button>
              </div>
              <div style="padding:16px">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
                  ${detailCells.map(function (c) {
                    return h`<div style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px">
                      <div style="font-size:10px;color:var(--text-300);margin-bottom:2px">${c[0]}</div>
                      <div style="font-size:12.5px;font-family:var(--font-mono);color:var(--text-100);font-weight:500">${c[1]}</div>
                    </div>`;
                  })}
                </div>
                <div style="margin-top:4px">
                  <div style="font-size:11.5px;color:var(--text-300);margin-bottom:6px">Tingkat Kepadatan</div>
                  <div style="height:10px;background:var(--bg-overlay);border-radius:5px;overflow:hidden">
                    <div style="width:${sel.density}%;height:100%;border-radius:5px;background:${sel.density > 70 ? 'var(--down)' : sel.density > 40 ? '#5821B6' : 'var(--up)'}"></div>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-300);margin-top:3px">
                    <span>0%</span><span style="color:#818CF8;font-weight:700">${sel.density}%</span><span>100%</span>
                  </div>
                </div>
              </div>
            </div>`}
        </div>
      </div>
    </div>`);
  }

  function findZone(id) {
    for (var i = 0; i < state.zones.length; i++) if (state.zones[i].id === id) return state.zones[i];
    return null;
  }

  function selectZone(z) {
    state.sel = state.sel && state.sel.id === z.id ? null : z;
    render();
  }

  function onClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t || !el.contains(t)) return;
    var action = t.getAttribute('data-action');
    if (action === 'set-period') { state.period = t.getAttribute('data-period'); render(); }
    else if (action === 'set-metric') { state.metric = t.getAttribute('data-metric'); render(); }
    else if (action === 'clear-zone') { state.sel = null; render(); }
    else if (action === 'select-zone') {
      var z = findZone(t.getAttribute('data-zone'));
      if (z) selectZone(z);
    }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest('[data-action="select-zone"]');
    if (!t || !el.contains(t)) return;
    e.preventDefault();
    var z = findZone(t.getAttribute('data-zone'));
    if (z) selectZone(z);
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);

  render();

  var tenantId = ctx.tenantId;
  if (tenantId) {
    Promise.all([API.Zones.list(tenantId), API.ZoneMetrics.list(tenantId)]).then(function (r) {
      if (disposed) return;
      var byCode = {};
      (r[1] || []).forEach(function (x) { byCode[x.zone_code] = x; });
      state.zones = (r[0] || []).map(function (z) { return zoneFromDB(z, byCode[z.code]); });
      render();
    }).catch(function () { /* React: catch(()=>{}) — empty zones, no error card */ });
  }

  return function () {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKey);
  };
});
