// Esthink Customer Flow — replaces HEAD:src/screens/esthink/CustomerFlow.jsx
// Libs: lib/esthinkData.js
App.page('esthink-flow', async function (el, ctx) {
  var h = App.h, ui = App.ui, D;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  var E1 = window.EsthinkIntel;
  try { D = await App.lib('lib/esthinkData.js'); } catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var hashId = function (id) { var x = 0; for (var i = 0; i < id.length; i++) x = (x * 31 + id.charCodeAt(i)) >>> 0; return x; };
  function median(arr) { var s = arr.slice().sort(function (a, b) { return a - b; }); var n = s.length; if (!n) return 0; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
  var PERIODS = [{ id: 'today', label: 'Hari Ini', factor: 1, pIdx: 0, prev: 0.92 }, { id: 'yest', label: 'Kemarin', factor: 0.9, pIdx: 1, prev: 0.84 }, { id: 'week', label: 'Minggu Ini', factor: 6.8, pIdx: 2, prev: 6.1 }, { id: 'm30', label: '30 Hari', factor: 27, pIdx: 3, prev: 24.4 }];
  var METRICS = ['Pengunjung', 'Dwell Time', 'Engagement', 'Kepadatan'];
  var METRIC_RGB = { 'Pengunjung': [88, 33, 182], 'Dwell Time': [245, 158, 11], 'Engagement': [45, 212, 191], 'Kepadatan': [220, 38, 38] };
  function zoneMetrics(zone, factor, pIdx) {
    var hh = hashId(zone.id);
    return { visitors: Math.round((120 + hh % 300) * factor), dwellSec: Math.round((180 + hh % 420) * (1 + pIdx * 0.02)), engagement: Math.min(98, (30 + hh % 55) + pIdx * 2), density: Math.min(99, Math.round((20 + hh % 70) * (0.9 + pIdx * 0.05))) };
  }
  function mVal(m, metric) { return metric === 'Pengunjung' ? m.visitors : metric === 'Dwell Time' ? m.dwellSec : metric === 'Engagement' ? m.engagement : m.density; }
  function fmtDwell(s) { return Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'; }
  function fmtMetric(m, metric) { return metric === 'Pengunjung' ? m.visitors + ' org' : metric === 'Dwell Time' ? fmtDwell(m.dwellSec) : (metric === 'Engagement' ? m.engagement : m.density) + '%'; }
  var initOutlet = (ctx.params && ctx.params.outletId) || (ctx.query && ctx.query.outletId) || 'OUT-01';
  var st = { outlet: initOutlet, periodId: 'today', metric: 'Pengunjung', selId: null };
  var mock = E1.mockLoad('ok', 650);
  var poll = null, disposed = false;
  function render() {
    if (disposed) return;
    var period = PERIODS.find(function (p) { return p.id === st.periodId; }) || PERIODS[0];
    var o = D.outletById(st.outlet);
    var rawZones = D.zonesForOutlet(st.outlet);
    var zones = rawZones.map(function (z) { var c = {}; Object.keys(z).forEach(function (k) { c[k] = z[k]; }); c.m = zoneMetrics(z, period.factor, period.pIdx); return c; });
    var sel = zones.find(function (z) { return z.id === st.selId; }) || null;
    var vals = zones.map(function (z) { return mVal(z.m, st.metric); });
    var minV = zones.length ? Math.min.apply(null, vals) : 0;
    var maxV = zones.length ? Math.max.apply(null, vals) : 1;
    function intensity(v) { return maxV === minV ? 0.5 : (v - minV) / (maxV - minV); }
    function cellBg(v) { var rgb = METRIC_RGB[st.metric]; return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.12 + intensity(v) * 0.55).toFixed(3) + ')'; }
    var totalVisitors = zones.reduce(function (s, z) { return s + z.m.visitors; }, 0);
    var prevVisitors = rawZones.reduce(function (s, z) { return s + Math.round((120 + hashId(z.id) % 300) * period.prev); }, 0);
    var visitorDelta = prevVisitors ? ((totalVisitors - prevVisitors) / prevVisitors * 100) : 0;
    var avgDwell = zones.length ? Math.round(zones.reduce(function (s, z) { return s + z.m.dwellSec; }, 0) / zones.length) : 0;
    var hot = zones.length ? zones.slice().sort(function (a, b) { return b.m.density - a.m.density; })[0] : null;
    var medVis = median(zones.map(function (z) { return z.m.visitors; }));
    var medDwe = median(zones.map(function (z) { return z.m.dwellSec; }));
    var hiTrafLoDwell = zones.filter(function (z) { return z.m.visitors >= medVis && z.m.dwellSec < medDwe; });
    var lowEng = zones.filter(function (z) { return z.m.engagement < 45; });
    var ranked = zones.slice().sort(function (a, b) { return mVal(b.m, st.metric) - mVal(a.m, st.metric); });
    var loading = mock.isLoading(), error = mock.isError(), ready = mock.isReady();
    var actions = h`<span data-e1-outletwrap>${ui.outletFilter({ outlets: D.OUTLETS, value: st.outlet, allowAll: false })}</span><div style="display:flex;gap:6px;flex-wrap:wrap">${PERIODS.map(function (p) { return h`<button type="button" data-action="intel-period" data-id="${p.id}" class="btn-sm${st.periodId === p.id ? '' : '-outline'}">${p.label}</button>`; })}</div>`;
    var body;
    if (loading) body = h`<div class="card" style="height:470px"></div>`;
    else if (error) body = ui.errorState({ retryAction: 'intel-retry' });
    else if (zones.length === 0) body = h`<div class="card" style="padding:0">${ui.emptyState({ icon: 'Layers', title: 'Belum ada zona untuk outlet ini', hint: (o ? o.name : 'Outlet') + ' belum memiliki denah zona. Buat zona di Zone Editor untuk mengaktifkan heatmap & footfall.', action: h`<button type="button" class="btn-sm" data-action="intel-zones">Buka Zone Editor ${App.icon('ArrowRight', 12)}</button>` })}</div>`;
    else {
      var zoneCells = zones.map(function (z) {
        var active = sel && sel.id === z.id;
        return h`<div role="button" tabindex="0" data-action="intel-zone" data-id="${z.id}" aria-label="Pilih zona ${z.name}" style="position:absolute;left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%;background:${cellBg(mVal(z.m, st.metric))};border:1px solid ${active ? '#818CF8' : 'rgba(255,255,255,.15)'};border-radius:3px;cursor:pointer;transition:all .2s;box-shadow:${active ? '0 0 0 2px #5821B6' : 'none'};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0 2px"><span style="font-size:${Math.min(z.w, z.h) * 0.16}px;color:rgba(255,255,255,.92);font-weight:600;text-align:center;line-height:1.2;word-break:break-word">${z.name}</span><span style="font-size:${Math.min(z.w, z.h) * 0.14}px;color:rgba(255,255,255,.72);font-family:monospace">${fmtMetric(z.m, st.metric)}</span></div>`;
      });
      var legend = [['Rendah', 0.12], ['Sedang', 0.35], ['Tinggi', 0.65]].map(function (la) {
        var rgb = METRIC_RGB[st.metric];
        return h`<div style="display:flex;align-items:center;gap:4px"><div style="width:12px;height:8px;background:rgba(${rgb[0]},${rgb[1]},${rgb[2]},${la[1]});border:1px solid rgba(255,255,255,.2);border-radius:2px"></div><span style="font-size:8px;color:rgba(255,255,255,.6)">${la[0]}</span></div>`;
      });
      var rightPane;
      if (!sel) {
        rightPane = h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Ranking Zona — ${st.metric}</span><div style="font-size:11px;color:var(--text-300);margin-top:3px">Klik zona pada denah atau baris untuk detail</div></div><div style="max-height:430px;overflow-y:auto">${ranked.map(function (z, i) { return h`<div role="button" tabindex="0" data-action="intel-zone" data-id="${z.id}" aria-label="Detail zona ${z.name}" style="padding:10px 16px;border-bottom:1px solid var(--border-dim);cursor:pointer;display:flex;align-items:center;gap:10px"><div style="width:20px;height:20px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;background:${i === 0 ? '#5821B6' : i === 1 ? 'rgba(88,33,182,.5)' : 'var(--bg-overlay)'};color:${i < 2 ? '#fff' : 'var(--text-100)'}">${i + 1}</div><div style="flex:1;min-width:0"><div style="font-size:12.5px;color:var(--text-100);font-weight:500">${z.name}</div><div style="font-size:11px;color:var(--text-300)">${D.ZONE_TYPES[z.type] || z.type} · ${z.id}</div></div><div style="text-align:right"><div style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:#818CF8">${fmtMetric(z.m, st.metric)}</div><div style="font-size:10px;color:var(--text-300)">kepadatan ${z.m.density}%</div></div></div>`; })}</div>`;
      } else {
        rightPane = h`<div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><span class="sect-lbl">${sel.name}</span><button type="button" class="btn-sm-ghost" aria-label="Tutup detail zona" data-action="intel-close-zone">✕</button></div><div style="padding:16px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">${ui.statCell({ label: 'Tipe', value: D.ZONE_TYPES[sel.type] || sel.type, mono: false })}${ui.statCell({ label: 'Zone ID', value: sel.id })}${ui.statCell({ label: 'Pengunjung', value: sel.m.visitors + ' org', color: '#818CF8' })}${ui.statCell({ label: 'Avg Dwell', value: fmtDwell(sel.m.dwellSec), color: 'var(--warn)' })}${ui.statCell({ label: 'Engagement', value: sel.m.engagement + '%', color: '#2DD4BF' })}${ui.statCell({ label: 'Kapasitas', value: sel.capacity + ' org' })}</div><div><div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300);margin-bottom:6px"><span>Tingkat Kepadatan</span><span style="color:#818CF8;font-weight:700;font-family:var(--font-mono)">${sel.m.density}%</span></div><div style="height:10px;background:var(--bg-overlay);border-radius:5px;overflow:hidden"><div style="width:${sel.m.density}%;height:100%;border-radius:5px;background:${sel.m.density > 70 ? 'var(--down)' : sel.m.density > 40 ? '#5821B6' : 'var(--up)'}"></div></div><div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-300);margin-top:3px"><span>0%</span><span>estimasi puncak</span><span>100%</span></div></div></div>`;
      }
      body = h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Total Pengunjung', value: totalVisitors.toLocaleString('id-ID'), tone: 'cyan', icon: 'Users', methodology: D.METHODOLOGY.visitors, quality: o ? o.quality : undefined, sub: h`<span style="color:${visitorDelta >= 0 ? 'var(--up)' : 'var(--down)'}">${visitorDelta >= 0 ? '▲' : '▼'} ${Math.abs(visitorDelta).toFixed(1)}%</span> vs periode sebelumnya` })}${ui.kpiCard({ label: 'Zona Terpanas', value: hot ? hot.name : '—', tone: 'down', icon: 'Flame', sub: hot ? h`kepadatan ${hot.m.density}% · ${D.ZONE_TYPES[hot.type] || hot.type}` : '' })}${ui.kpiCard({ label: 'Rata-rata Dwell', value: fmtDwell(avgDwell), tone: 'warn', icon: 'Clock', methodology: D.METHODOLOGY.waitTime, sub: zones.length + ' zona · ' + period.label.toLowerCase() })}${ui.kpiCard({ label: 'Zona Aktif', value: zones.length, tone: 'up', icon: 'Layers', sub: ((o && o.sources) || 0) + ' sumber data terhubung' })}</div><div style="display:flex;gap:8px;align-items:center;margin-bottom:14px;flex-wrap:wrap">${App.icon('Activity', 13, { style: 'color:var(--text-300)' })}<span style="font-size:11.5px;color:var(--text-300)">Metrik overlay:</span>${METRICS.map(function (m) { return h`<button type="button" data-action="intel-metric" data-id="${m}" class="btn-sm${st.metric === m ? '' : '-outline'}">${m}</button>`; })}</div><div class="g21" style="margin-bottom:16px;align-items:start"><div class="card" style="padding:16px"><div class="sect-lbl mb-3" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>Floor Plan — ${o ? o.name : ''}</span><div style="display:flex;align-items:center;gap:8px"><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${o ? o.code : ''}</span>${ui.methodologyTip(D.METHODOLOGY.visitors)}</div></div><div style="position:relative;width:100%;padding-bottom:68%;background:#1E1B4B;border-radius:8px;border:1px solid #2A2660;overflow:hidden"><svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 100 100" preserveAspectRatio="none"><rect x="6" y="4" width="88" height="92" rx="1" fill="none" stroke="var(--border-base)" stroke-width="0.5"/><line x1="6" y1="52" x2="94" y2="52" stroke="var(--border-dim)" stroke-width="0.3"/><line x1="38" y1="4" x2="38" y2="52" stroke="var(--border-dim)" stroke-width="0.3"/><line x1="66" y1="4" x2="66" y2="52" stroke="var(--border-dim)" stroke-width="0.3"/><line x1="54" y1="52" x2="54" y2="96" stroke="var(--border-dim)" stroke-width="0.3"/><text x="50" y="2.6" text-anchor="middle" font-size="2.6" fill="rgba(255,255,255,.4)" font-family="monospace">DENAH ZONA — LANTAI 1</text></svg>${zoneCells}<div style="position:absolute;bottom:8px;left:8px;display:flex;gap:8px;align-items:center">${legend}</div></div><div style="display:flex;gap:6px;align-items:flex-start;margin-top:10px;font-size:10.5px;color:var(--text-300);line-height:1.5">${App.icon('Info', 12, { style: 'flex-shrink:0;margin-top:1px' })}<span>Heatmap berasal dari metadata vision eksternal — ESTHINK tidak mengolah raw video. Overlay diwarnai berdasarkan metrik <b style="color:var(--text-200)">${st.metric}</b>, periode ${period.label.toLowerCase()}.</span></div></div><div class="card" style="padding:0;overflow:hidden">${rightPane}</div></div><div style="display:flex;flex-direction:column;gap:10px">${hiTrafLoDwell.length > 0 ? ui.inlineNotice({ tone: 'warn', body: h`<b>High-traffic / low-dwell:</b> ${hiTrafLoDwell.map(function (z) { return z.name; }).join(', ')} — traffic tinggi namun dwell time di bawah median. Indikasi zona hanya dilewati (pass-through); tinjau penempatan display & signage.` }) : ''}${lowEng.length > 0 ? ui.inlineNotice({ tone: 'info', body: h`<b>Low-engagement:</b> ${lowEng.map(function (z) { return z.name; }).join(', ')} — engagement di bawah 45%. Pengunjung kurang berinteraksi dengan area ini.` }) : ''}${hiTrafLoDwell.length === 0 && lowEng.length === 0 ? ui.inlineNotice({ tone: 'up', body: 'Tidak ada anomali dwell/engagement terdeteksi pada periode ini.' }) : ''}</div>`;
    }
    el.innerHTML = String(ui.esthinkPage({ title: 'Customer Flow', subtitle: 'Traffic per zona, dwell time, engagement, dan heatmap kepadatan', actions: actions, body: body }));
  }
  function restartPoll() { if (poll) clearInterval(poll); poll = setInterval(function () { if (mock.isReady()) { render(); clearInterval(poll); } }, 100); }
  function onOutlet(e) { var t = e.target.closest && e.target.closest('[data-e1-outletwrap]'); if (t && e.detail) { st.outlet = e.detail.value; st.selId = null; render(); } }
  function onClick(e) {
    var q = function (s) { return e.target.closest && e.target.closest(s); };
    if (q('[data-action="intel-retry"]')) { mock.reload(); render(); restartPoll(); return; }
    if (q('[data-action="intel-zones"]')) { ctx.navigate('esthink-zones'); return; }
    var p = q('[data-action="intel-period"]'); if (p) { st.periodId = p.getAttribute('data-id'); render(); return; }
    var m = q('[data-action="intel-metric"]'); if (m) { st.metric = m.getAttribute('data-id'); render(); return; }
    if (q('[data-action="intel-close-zone"]')) { st.selId = null; render(); return; }
    var z = q('[data-action="intel-zone"]'); if (z) { var id = z.getAttribute('data-id'); if (z.style.position === 'absolute') { st.selId = (st.selId === id ? null : id); } else { st.selId = id; } render(); }
  }
  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-action') === 'intel-zone') {
      e.preventDefault(); var id = e.target.getAttribute('data-id'); st.selId = (e.target.style.position === 'absolute' && st.selId === id) ? null : id; render();
    }
  }
  el.addEventListener('click', onClick); el.addEventListener('keydown', onKey); el.addEventListener('va3:outlet-change', onOutlet);
  render(); restartPoll();
  return function () { disposed = true; mock.destroy(); if (poll) clearInterval(poll); el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); el.removeEventListener('va3:outlet-change', onOutlet); };
});
