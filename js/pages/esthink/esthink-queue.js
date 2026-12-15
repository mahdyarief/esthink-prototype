// Service & Queue — replaces HEAD:src/screens/esthink/ServiceQueue.jsx
// Libs: lib/esthinkData.js, lib/esthinkQueue.js, lib/spConfig.js (getSpConfig/getTemplate plain reads; React hooks useSpConfigs/useSpTemplates not called), lib/intelFilter.js. Helper: intelligence-filters.js (intel filter, mockLoad, deltaText ports).
App.page('esthink-queue', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  var shared = window.EsthinkIntel;
  var D, Q, SC, IF;
  try {
    D = await App.lib('lib/esthinkData.js');
    Q = await App.lib('lib/esthinkQueue.js');
    SC = await App.lib('lib/spConfig.js');
    IF = await App.lib('lib/intelFilter.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var SERIES_COLORS = ['#EF4444', '#3B82F6', '#F59E0B', '#A78BFA', '#22C55E'];
  var STATUS_RANK = { critical: 0, warn: 1, ok: 2, na: 3 };
  var MONO = 'font-family:var(--font-mono);font-size:12px';
  function scoreColor(s) { return s > 70 ? 'var(--down)' : s > 40 ? 'var(--warn)' : 'var(--up)'; }
  function queueBadge(status) {
    if (status === 'critical') return h`<span class="badge badge-critical">KRITIS</span>`;
    if (status === 'warn') return h`<span class="badge badge-warn">PERINGATAN</span>`;
    if (status === 'ok') return h`<span class="badge badge-up">NORMAL</span>`;
    return h`<span class="badge badge-unknown" title="Batas antrean belum dikonfigurasi">N/A</span>`;
  }
  function parseWait(s) { var m = /(\d+)m(?:\s*(\d+)s)?/.exec(s || ''); return m ? (+m[1]) * 60 + (+(m[2] || 0)) : null; }
  function fmtWait(sec) { return sec == null ? 'N/A' : Math.floor(sec / 60) + 'm ' + String(Math.round(sec % 60)).padStart(2, '0') + 's'; }
  function utilColor(p) { return p >= 85 ? 'var(--down)' : p >= 60 ? 'var(--warn)' : 'var(--up)'; }
  function fmtMin(sec) { return Math.floor(sec / 60) + 'm ' + String(sec % 60).padStart(2, '0') + 's'; }
  function bottleneck(len, thr, waitSec, slaSec) {
    if (!(thr > 0)) return null;
    var qn = Math.min(len / thr, 2) / 2;
    if (waitSec == null || !(slaSec > 0)) return Math.round(100 * qn);
    var w = Math.min(waitSec / slaSec, 2) / 2;
    return Math.round(100 * (0.5 * qn + 0.5 * w));
  }
  function queueStatus(len, cfg, waitSec) {
    if (len > 1.5 * cfg.queueThreshold) return 'critical';
    if (waitSec != null && cfg.slaSec > 0 && waitSec > cfg.slaSec) return 'critical';
    if (len > cfg.queueThreshold) return 'warn';
    return 'ok';
  }
  function known(arr) { return (arr || []).filter(function (v) { return v != null; }); }
  // App.ui.chart resolves to a destroy fn, but the returned promise also carries
  // promise.destroy for cancelling a not-yet-rendered chart (charts.js contract).
  // Call it on re-render/unmount so a chart never renders into a detached node.
  var chartPromises = [];
  function clearCharts() {
    chartPromises.forEach(function (pr) { try { if (pr && pr.destroy) pr.destroy(); } catch (e) {} });
    chartPromises = [];
    destroys.forEach(function (d) { try { d(); } catch (e) {} });
    destroys = [];
  }

  var f = shared.createIntelFilter(IF, { comparison: 'weekOnly', seed: 5 });
  var mock = shared.mockLoad('ok', 650);
  var st = { tab: (ctx.params && ctx.params._tab === 'history') ? 'history' : 'live', domainPick: 'retail', picked: null, diningPick: null, drivePick: null };
  var disposed = false, poll = null, destroys = [];

  function cfgOf(sp) { return SC.getSpConfig ? SC.getSpConfig(sp.id) : null; }

  function render() {
    if (disposed) return;
    clearCharts();
    var loading = mock.isLoading(), error = mock.isError(), ready = mock.isReady();
    var today = IF.todayISO(), isLive = f.to === today, days = f.days;
    var outletsInScope = f.outlet === 'all' ? (D.OUTLETS || []).filter(function (o) { return o.status === 'active'; }) : (D.OUTLETS || []).filter(function (o) { return o.id === f.outlet; });
    var domainsAvail = {}; outletsInScope.forEach(function (o) { domainsAvail[D.formatDomain ? D.formatDomain(o.format) : 'retail'] = true; });
    var domain = domainsAvail[st.domainPick] ? st.domainPick : (domainsAvail['retail'] ? 'retail' : 'fnb');
    function inScope(sp) { return (f.outlet === 'all' || sp.outletId === f.outlet) && Q.domainOfSp(sp) === domain; }
    var sps = (D.SERVICE_POINTS || []).filter(inScope);
    var configured = sps.filter(function (sp) { return SC.spConfigStatus(cfgOf(sp)) !== 'missing'; });
    var unconfigured = sps.filter(function (sp) { return SC.spConfigStatus(cfgOf(sp)) === 'missing'; });

    var rows = sps.map(function (sp) {
      var q = (D.QUEUES || []).find(function (x) { return x.outletId === sp.outletId && x.sp === sp.name; });
      var cfg = cfgOf(sp), caps = Q.capsOf(sp.outletId);
      var waitSec = caps.waitMeasured ? parseWait(q && q.avgWait) : null;
      var missing = SC.spConfigStatus(cfg) === 'missing';
      return {
        sp: sp, q: q, cfg: cfg, caps: caps, waitSec: waitSec,
        length: q && q.length != null ? q.length : 0,
        status: missing ? 'na' : queueStatus(q && q.length != null ? q.length : 0, cfg, waitSec),
        score: missing ? null : bottleneck(q && q.length != null ? q.length : 0, cfg.queueThreshold, waitSec, cfg.slaSec)
      };
    }).sort(function (a, b) { return (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || ((b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score)); });

    var anyMaxWait = rows.some(function (r) { return r.caps.maxWait; });
    var anyAbandoned = rows.some(function (r) { return r.caps.abandoned; });
    var anyMeasured = rows.some(function (r) { return r.waitSec != null; });

    var dates = []; for (var di = 0; di < days; di++) dates.push(IF.addDays(f.from, di));
    var liveHour = isLive ? Q.nowHour() : undefined;
    function dailyOf(sp) { return Q.dailySeries(sp.id, dates, today); }
    function seriesOf(sp) { return days === 1 ? Q.hourlySeries(sp.id, liveHour) : dailyOf(sp).map(function (d) { return d.max; }); }
    function peakOf(sp) { var k = known(seriesOf(sp)); return k.length ? Math.max.apply(null, k.concat([0])) : 0; }
    var spikesInRange = (Q.SPIKES || []).filter(function (s) {
      var sp = Q.spById(s.spId);
      return sp && inScope(sp) && s.date >= f.from && s.date <= f.to;
    });
    var okN = 0, totN = 0;
    configured.forEach(function (sp) {
      var thr = cfgOf(sp).queueThreshold;
      known(seriesOf(sp)).forEach(function (v) { totN++; if (v <= thr) okN++; });
    });
    var compliance = totN ? Math.round((okN / totN) * 1000) / 10 : null;

    var ranked = configured.slice().sort(function (a, b) { return peakOf(b) - peakOf(a); });
    var chosen = (st.picked || ranked.slice(0, 3).map(function (s) { return s.id; })).filter(function (id) { return sps.some(function (s) { return s.id === id; }); });
    var hourAxis = isLive ? (Q.HOURS || []).filter(function (hh) { return hh <= liveHour; }) : (Q.HOURS || []);
    var chartData = days === 1
      ? hourAxis.map(function (hh, i) {
          var row = { x: hh + ':00', label: IF.fmtTanggal(f.from) + ' \u00b7 ' + hh + ':00\u2013' + hh + ':59', partial: false };
          chosen.forEach(function (id) { var sp = Q.spById(id); row[id] = sp ? seriesOf(sp)[i] : null; });
          return row;
        })
      : dates.map(function (d, i) {
          var row = { x: IF.fmtTanggal(d), label: IF.fmtTanggal(d), partial: d === today };
          chosen.forEach(function (id) { var sp = Q.spById(id); var p = sp ? dailyOf(sp)[i] : { max: null, at: null }; row[id] = p.max; row[id + '__at'] = p.at; });
          return row;
        });
    var hasGap = chartData.some(function (r) { return chosen.some(function (id) { return r[id] == null; }); });

    // Garis batas: satu garis per nilai batas; SP dengan batas sama digabung (React thrGroups/ReferenceLine).
    var thrGroups = [];
    chosen.forEach(function (id, i) {
      var spObj = Q.spById(id);
      var v = spObj ? cfgOf(spObj) : null;
      v = v ? v.queueThreshold : null;
      if (!(v > 0)) return;
      var g = null;
      for (var gi = 0; gi < thrGroups.length; gi++) { if (thrGroups[gi].v === v) { g = thrGroups[gi]; break; } }
      if (g) g.ids.push(id);
      else thrGroups.push({ v: v, ids: [id], color: SERIES_COLORS[i % SERIES_COLORS.length] });
    });

    var activeNow = rows.filter(function (r) { return r.status !== 'na' && r.length > 0; }).length;
    var criticalNow = rows.filter(function (r) { return r.status === 'critical'; }).length;
    var spikeSpCount = new Set(spikesInRange.map(function (s) { return s.spId; })).size;
    var criticalEpisodes = spikesInRange.filter(function (s) { return s.severity === 'critical'; }).length;
    var measuredRows = rows.filter(function (r) { return r.waitSec != null; });
    var measuredAvg = measuredRows.length ? measuredRows.reduce(function (s2, r) { return s2 + r.waitSec; }, 0) / measuredRows.length : null;
    var kdsOutlets = outletsInScope.filter(function (o) { return Q.KDS_PROXY && Q.KDS_PROXY[o.id]; });
    var kds = domain === 'fnb' && kdsOutlets.length ? Q.KDS_PROXY[kdsOutlets[0].id] : null;

    var intel = shared.intelBar({ f: f, IF: IF, outlets: D.OUTLETS || [], modeLabel: days === 1 ? '1 hari \u00b7 per jam' : days + ' hari \u00b7 puncak harian' });
    var domainTabs = h`<div style="display:flex;gap:6px;margin-bottom:12px" role="tablist" aria-label="Domain">${[['retail', 'Retail'], ['fnb', 'F&B']].map(function (pair) {
      var id = pair[0], label = pair[1], disabled = !domainsAvail[id];
      return h`<button type="button" role="tab" aria-selected="${domain === id ? 'true' : 'false'}" ${disabled ? 'disabled' : ''} ${disabled ? 'title="Tidak ada outlet ' + label + ' dalam pilihan outlet"' : ''} class="btn-sm${domain === id ? '' : '-outline'}" data-action="queue-domain" data-id="${id}">${label}</button>`;
    })}</div>`;
    var banner = ui.inlineNotice({ tone: 'info', icon: 'Clock', body: h`Waktu tunggu <b>Measured</b> berasal dari kamera (Vision); <b>Proxy</b> berasal dari import KDS (H-1) dan tidak digabung dengan Measured.${isLive ? ' Mode hari ini hanya memakai data kamera.' : ' Rentang ' + IF.fmtTanggal(f.from) + ' \u2013 ' + IF.fmtTanggal(f.to) + '.'}` });
    var unconf = unconfigured.length ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: h`${unconfigured.map(function (s) { return s.name; }).join(', ')} belum punya batas antrean \u2014 status, spike, dan kepatuhannya tidak dihitung. <a href="#" data-action="queue-zones" style="color:inherit;font-weight:600">Lengkapi konfigurasi</a>` })}</div>` : '';

    var kpi1 = isLive
      ? ui.kpiCard({ label: 'Service Point Antre', value: activeNow + '/' + configured.length, tone: 'cyan', icon: 'Layers', sub: 'antrean > 0 saat ini \u00b7 ' + sps.length + ' SP ' + (domain === 'fnb' ? 'F&B' : 'Retail') })
      : ui.kpiCard({ label: 'SP Pernah Melewati Batas', value: spikeSpCount + '/' + configured.length, tone: 'cyan', icon: 'Layers', sub: 'punya \u2265 1 spike dalam ' + days + ' hari' });
    var kpi2 = isLive
      ? ui.kpiCard({ label: 'SP Kritis Sekarang', value: String(criticalNow), tone: criticalNow ? 'down' : 'up', icon: 'AlertTriangle', sub: criticalNow ? 'alert critical aktif' : 'tidak ada alert critical' })
      : ui.kpiCard({ label: 'Episode Kritis', value: String(criticalEpisodes), tone: criticalEpisodes ? 'down' : 'up', icon: 'AlertTriangle', sub: 'dari ' + spikesInRange.length + ' spike tercatat' });
    var kdsTxt = domain === 'retail' ? 'N/A \u2014 tidak ada KDS untuk Retail' : kds ? null : 'belum ada import';
    var waitSub = h`<span style="display:flex;flex-direction:column;gap:2px"><span>${measuredAvg == null ? 'kamera outlet ini tidak mengirim durasi tunggu' : 'kamera \u00b7 ' + measuredRows.length + ' SP'}</span><span>Proxy KDS: ${kdsTxt == null ? h`<b style="color:var(--text-100)">${fmtWait(kds.avgSec)}</b>` : kdsTxt}${kds && domain === 'fnb' ? h` \u00b7 s.d. ${IF.fmtTanggal(kds.lastDate)} \u00b7 KDS ${kds.daysImported}/${kds.daysTotal} hari` : ''}</span></span>`;
    var kpi3 = ui.kpiCard({ label: 'Avg Wait \u2014 Measured', value: fmtWait(measuredAvg), na: measuredAvg == null, tone: 'warn', icon: 'Clock', methodology: D.METHODOLOGY.waitTime, quality: measuredAvg == null ? undefined : 'good', sub: waitSub });
    var kpi4 = ui.kpiCard({
      label: 'Kepatuhan Batas Antrean', value: compliance == null ? 'N/A' : String(compliance).replace('.', ',') + '%', na: compliance == null, tone: 'up', icon: 'ShieldCheck',
      methodology: { formula: 'Bucket dengan antrean \u2264 batas \u00f7 bucket valid', coverage: configured.length + ' dari ' + sps.length + ' SP terkonfigurasi', freshness: isLive ? 'Vision, live' : 'Vision, historis', caveat: 'Basis antrean, bukan waktu tunggu (FR-E03). Usulan PRD \u2014 menunggu persetujuan PO.' },
      sub: h`<span>basis antrean \u00b7</span>${shared.deltaText(f.compare === 'week' ? 3 : null, { pp: true })}${f.compare === 'week' ? ' vs minggu lalu' : ''}`
    });

    // Trend card (chart mounted after innerHTML)
    var trendSub = days === 1
      ? '1 hari \u00b7 per jam \u00b7 ' + (isLive ? 'hari ini s.d. ' + Q.nowHHMM() : IF.fmtTanggal(f.from)) + ' \u00b7 nilai = puncak antrean di jam itu'
      : days + ' hari \u00b7 puncak harian \u00b7 nilai = antrean tertinggi di hari itu' + (dates.indexOf(today) >= 0 ? ' \u00b7 hari ini masih berjalan' : '');
    var trendInner = '';
    if (loading) trendInner = h`<div style="height:260px"></div>`;
    else if (error) trendInner = ui.errorState({ message: 'Gagal memuat data', retryAction: 'queue-retry' });
    else if (chosen.length === 0) trendInner = ui.emptyState({ icon: 'Layers', title: 'Belum ada service point terkonfigurasi', hint: 'Atur batas antrean di Zona & Service Point untuk menampilkan tren.' });
    else trendInner = h`<div data-queue-trend style="min-height:260px;position:relative"></div>`;
    var trendFoot = '';
    if (ready && chosen.length > 0 && (hasGap || chartData.some(function (r) { return r.partial; }))) {
      trendFoot = h`<div style="font-size:11px;color:var(--text-300);text-align:center;margin-top:4px">${hasGap ? 'Celah = tidak ada data (mis. kamera offline), bukan 0 orang.' : ''}${hasGap && chartData.some(function (r) { return r.partial; }) ? ' \u00b7 ' : ''}${chartData.some(function (r) { return r.partial; }) ? 'Hari ini masih berjalan, data s.d. ' + Q.nowHHMM() + '.' : ''}</div>`;
    }
    var legend = '';
    if (ready && configured.length > 0) {
      legend = h`<div style="display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin-top:8px" aria-label="Pilih service point (maks. 5)">${configured.map(function (sp) {
        var on = chosen.indexOf(sp.id) >= 0;
        var color = on ? SERIES_COLORS[chosen.indexOf(sp.id) % SERIES_COLORS.length] : 'var(--border-strong, #94a3b8)';
        var outletObj = (D.OUTLETS || []).find(function (o) { return o.id === sp.outletId; });
        return h`<button type="button" aria-pressed="${on ? 'true' : 'false'}" data-action="queue-pick" data-id="${sp.id}" ${!on && chosen.length >= 5 ? 'disabled' : ''} title="${on ? 'Klik untuk sembunyikan' : chosen.length >= 5 ? 'Maksimal 5 service point' : 'Klik untuk tampilkan'}" style="display:flex;align-items:center;gap:6px;background:none;border:none;cursor:pointer;padding:0;font-size:12px;color:${on ? 'var(--text-100)' : 'var(--text-300)'};font-family:var(--font-body)"><span style="width:9px;height:9px;border-radius:50%;background:${color};display:inline-block"></span>${sp.name}${f.outlet === 'all' && outletObj ? h`<span style="color:var(--text-300)"> \u00b7 ${outletObj.code}</span>` : ''}</button>`;
      })}</div>`;
    }
    var trendCard = ui.sectionCard({ title: 'Tren Panjang Antrean', sub: trendSub, actions: ui.methodologyTip(D.METHODOLOGY.waitTime), style: 'margin-bottom:16px', body: h`${trendInner}${trendFoot}${legend}` });

    // Status card with tabs
    var tabsHtml = ui.tabs({ id: 'queue-status-tabs', value: st.tab, dataAction: 'queue-tab', tabs: [
      { id: 'live', label: isLive ? 'Status Live' : 'Ringkasan Periode', count: rows.length },
      { id: 'history', label: 'Riwayat Spike', count: spikesInRange.length }
    ] });
    var statusInner = '';
    if (st.tab === 'live') {
      if (loading) statusInner = h`<table class="table">${ui.tableSkeleton({ cols: 8, rows: 4 })}</table>`;
      else if (rows.length === 0) statusInner = ui.emptyState({ icon: 'Layers', title: 'Belum ada service point ' + (domain === 'fnb' ? 'F&B' : 'Retail'), hint: 'Tambahkan service point di Data & Administration \u203a Zona & Service Point.' });
      else if (isLive) {
        var headMax = anyMaxWait ? '<th>Max Tunggu</th>' : '';
        var headAb = anyAbandoned ? '<th>Abandoned (est.)</th>' : '';
        var bodyRows = rows.map(function (r) {
          var zoneObj = (D.ZONES || []).find(function (z) { return z.id === r.sp.zoneId; });
          var outletObj2 = (D.OUTLETS || []).find(function (o) { return o.id === r.sp.outletId; });
          var maxWaitCell = anyMaxWait ? h`<td style="${MONO}">${r.caps.maxWait && r.q && r.q.maxWait != null ? r.q.maxWait : h`<span style="color:var(--text-300)">N/A</span>`}</td>` : '';
          var abCell = anyAbandoned ? h`<td style="${MONO}">${r.caps.abandoned && r.q && r.q.abandoned != null ? r.q.abandoned : h`<span style="color:var(--text-300)">N/A</span>`}</td>` : '';
          var waitCell = r.waitSec == null
            ? h`<span style="color:var(--text-300)">N/A</span>`
            : h`<span style="color:${r.cfg && r.cfg.slaSec && r.waitSec > r.cfg.slaSec ? 'var(--down)' : 'var(--up)'}">${fmtWait(r.waitSec)}</span>`;
          var scoreCell = r.score == null
            ? h`<span style="color:var(--text-300);font-size:12px">\u2014</span>`
            : h`<div style="display:flex;align-items:center;gap:6px" title="${r.waitSec == null ? 'Dihitung dari antrean saja (waktu tunggu N/A)' : 'Antrean 50% + waktu tunggu 50%'}"><div style="width:44px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden"><div style="width:${r.score}%;height:100%;background:${scoreColor(r.score)}"></div></div><span style="${MONO};font-size:11px;color:${scoreColor(r.score)}">${r.score}</span></div>`;
          var thrCell = r.cfg && r.cfg.queueThreshold > 0
            ? h`&gt; ${r.cfg.queueThreshold} org \u00b7 ${SC.fmtSla(r.cfg.slaSec)}`
            : h`<span style="color:var(--warn)">Belum diatur</span>`;
          var served = r.q && r.q.served != null ? r.q.served : '\u2014';
          return h`<tr><td style="font-weight:500;color:var(--text-100)">${r.sp.name}${f.outlet === 'all' && outletObj2 ? h`<div style="font-size:10.5px;color:var(--text-300)">${outletObj2.name}</div>` : ''}</td><td style="font-size:12px;color:var(--text-300)">${zoneObj ? zoneObj.name : (r.q && r.q.zone ? r.q.zone : '\u2014')}</td><td><span style="${MONO};font-size:13px;font-weight:700;color:${r.cfg && r.cfg.queueThreshold && r.length > r.cfg.queueThreshold ? 'var(--down)' : 'var(--text-100)'}">${r.length}</span><span style="font-size:10px;color:var(--text-300);margin-left:3px">org</span></td><td style="${MONO}" title="${r.waitSec == null ? 'Kamera tidak mengirim durasi tunggu; proxy KDS tidak dipakai di mode live' : 'Measured (kamera)'}">${waitCell}</td>${maxWaitCell}<td style="${MONO};font-size:11.5px;color:var(--text-300);white-space:nowrap">${thrCell}</td><td>${scoreCell}</td><td style="${MONO};color:var(--text-200)">${served}</td>${abCell}<td>${queueBadge(r.status)}</td></tr>`;
        });
        var footNote = !anyMeasured ? h`<div style="padding:10px 16px;border-top:1px solid var(--border-dim);font-size:11px;color:var(--text-300)">Avg Tunggu N/A karena kamera outlet ini belum mengirim durasi tunggu. Bottleneck dihitung dari antrean saja. Kolom Max Tunggu &amp; Abandoned disembunyikan karena tidak didukung vendor.</div>` : '';
        statusInner = h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>Service Point</th><th>Zona</th><th>Antrean</th><th>Avg Tunggu</th>${App.raw(headMax)}<th>Batas \u00b7 Target</th><th>Bottleneck</th><th>Served</th>${App.raw(headAb)}<th>Status</th></tr></thead><tbody>${bodyRows}</tbody></table>${footNote}</div>`;
      } else {
        var perRows = rows.map(function (r) {
          var sArr = known(seriesOf(r.sp));
          var thr = r.cfg ? r.cfg.queueThreshold : null;
          var avgs = days === 1 ? sArr : known(dailyOf(r.sp).map(function (d) { return d.avg; }));
          var avg = avgs.length ? avgs.reduce(function (a, v) { return a + v; }, 0) / avgs.length : null;
          var comp = thr > 0 && sArr.length ? Math.round((sArr.filter(function (v) { return v <= thr; }).length / sArr.length) * 100) : null;
          return h`<tr><td style="font-weight:500;color:var(--text-100)">${r.sp.name}</td><td style="${MONO}">${avg == null ? '\u2014' : String(avg.toFixed(1)).replace('.', ',') + ' org'}</td><td style="${MONO}">${sArr.length ? Math.max.apply(null, sArr) + ' org' : '\u2014'}</td><td style="${MONO};color:var(--text-300)">${thr > 0 ? '&gt; ' + thr + ' org' : h`<span style="color:var(--warn)">Belum diatur</span>`}</td><td style="${MONO};color:${comp == null ? 'var(--text-300)' : comp >= 85 ? 'var(--up)' : 'var(--warn)'}">${comp == null ? 'N/A' : comp + '%'}</td><td style="${MONO}">${spikesInRange.filter(function (x) { return x.spId === r.sp.id; }).length}</td></tr>`;
        });
        statusInner = h`<table class="table"><thead><tr><th>Service Point</th><th>Rata-rata Antrean</th><th>Puncak</th><th>Batas</th><th>Kepatuhan Batas</th><th>Spike</th></tr></thead><tbody>${perRows}</tbody></table>`;
      }
    } else {
      if (loading) statusInner = h`<table class="table">${ui.tableSkeleton({ cols: 8, rows: 4 })}</table>`;
      else if (spikesInRange.length === 0) statusInner = ui.emptyState({ icon: 'Clock', title: 'Tidak ada spike pada rentang ini', hint: 'Spike tercatat bila antrean melewati batas selama durasi minimum.' });
      else {
        var sorted = spikesInRange.slice().sort(function (a, b) { return (b.date + b.start) < (a.date + a.start) ? -1 : (b.date + b.start) > (a.date + a.start) ? 1 : 0; });
        var spikeRows = sorted.map(function (s) {
          var sp = Q.spById(s.spId);
          var cfg = sp ? cfgOf(sp) : null;
          var thr = cfg ? cfg.queueThreshold : null;
          var mins = s.end ? (+s.end.slice(0, 2) * 60 + +s.end.slice(3)) - (+s.start.slice(0, 2) * 60 + +s.start.slice(3)) : null;
          return h`<tr><td style="${MONO};font-size:11px;color:var(--text-300)">${s.id}</td><td style="font-weight:500;color:var(--text-100)">${sp ? sp.name : ''}</td><td style="${MONO};color:var(--text-300)">${IF.fmtTanggal(s.date)}</td><td style="${MONO}">${s.start}</td><td style="${MONO}">${s.end || '\u2014'}</td><td style="${MONO}">${mins == null ? 'berlangsung' : mins + ' mnt'}</td><td><span style="${MONO};font-weight:700;color:var(--down)">${s.peak} org</span></td><td style="${MONO};color:var(--text-300)">${thr > 0 ? '&gt; ' + thr : '\u2014'}</td><td>${s.end ? h`<span class="badge badge-up">Selesai</span>` : h`<span class="badge badge-critical">Aktif</span>`}</td><td><button type="button" class="btn-sm-ghost" data-action="queue-alert" data-id="${s.alertId || ''}" aria-label="Buka alert ${s.alertId || ''}">${s.alertId || ''} ${App.icon('ExternalLink', 11)}</button></td></tr>`;
        });
        statusInner = h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>ID</th><th>Service Point</th><th>Tanggal</th><th>Mulai</th><th>Selesai</th><th>Durasi</th><th>Puncak</th><th>Batas</th><th>Status</th><th>Alert</th></tr></thead><tbody>${spikeRows}</tbody></table></div>`;
      }
    }
    var statusCard = ui.sectionCard({
      pad: false, style: 'margin-bottom:16px', title: 'Status per Service Point',
      sub: 'Peringatan: antrean > batas \u00b7 Kritis: antrean > 1,5\u00d7 batas atau tunggu > target \u00b7 bertahan \u2265 durasi minimum',
      actions: h`<button type="button" class="btn-sm-outline" data-action="queue-zones">${App.icon('Settings2', 12)} Atur batas &amp; target</button>`,
      body: h`${tabsHtml}${statusInner}`
    });

    // F&B phase-2 cards
    var fnbCards = '';
    if (domain === 'fnb') {
      var diningList = outletsInScope.filter(function (o) { return Q.diningOf(o.id); });
      var diningId = diningList.some(function (o) { return o.id === st.diningPick; }) ? st.diningPick : (diningList[0] && diningList[0].id);
      var dd = diningId ? Q.diningOf(diningId) : null;
      var diningBody = !dd
        ? ui.emptyState({ icon: 'Table2', title: 'Data meja belum tersedia', hint: 'Butuh master meja outlet dan kolom table_id, occupied_start_ts, occupied_end_ts di import KDS.' })
        : h`<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px">${ui.statCell({ label: 'Utilisasi meja', value: dd.tableUtil + '%', color: utilColor(dd.tableUtil) })}${ui.statCell({ label: 'Utilisasi kursi', value: dd.seatUtil + '%', color: utilColor(dd.seatUtil) })}${ui.statCell({ label: 'Jam puncak', value: dd.peak.h + ' \u00b7 ' + dd.peak.table + '%', color: utilColor(dd.peak.table) })}${ui.statCell({ label: 'Meja / kursi aktif', value: dd.tables + ' / ' + dd.seats })}</div><div data-queue-dining style="min-height:170px"></div><div style="display:flex;gap:14px;font-size:11px;color:var(--text-300);margin:4px 0 10px"><span><span style="color:#3B82F6">\u25a0</span> Utilisasi meja</span><span><span style="color:#A78BFA">\u25a0</span> Utilisasi kursi</span></div><table class="table"><thead><tr><th>Zona</th><th>Meja</th><th>Kursi</th><th>Util. meja</th><th>Util. kursi</th><th>Puncak</th></tr></thead><tbody>${dd.zones.map(function (z) { return h`<tr><td style="font-weight:500;color:var(--text-100)">${z.name}</td><td style="${MONO}">${z.tables}</td><td style="${MONO}">${z.seats}</td><td style="${MONO};color:${utilColor(z.tableUtil)}">${z.tableUtil}%</td><td style="${MONO};color:${utilColor(z.seatUtil)}">${z.seatUtil}%</td><td style="${MONO}">${String(z.peakHour).padStart(2, '0')}:00 \u00b7 ${z.peak}%</td></tr>`; })}</tbody></table><div style="font-size:11px;color:var(--text-300);margin-top:10px">Proxy dari import KDS \u00b7 s.d. ${IF.fmtTanggal(dd.lastDate)} \u00b7 ${dd.daysImported}/${dd.daysTotal} hari terimport \u00b7 angka per jam = rata-rata hari terimport</div>`;
      var tpl = SC.getTemplate ? SC.getTemplate('drive_thru') : null;
      var driveTarget = tpl && tpl.slaSec != null ? tpl.slaSec : 240;
      var driveList = outletsInScope.filter(function (o) { return o.format === 'drive_thru' && Q.driveThruOf(o.id, driveTarget); });
      var driveId = driveList.some(function (o) { return o.id === st.drivePick; }) ? st.drivePick : (driveList[0] && driveList[0].id);
      var dt = driveId ? Q.driveThruOf(driveId, driveTarget) : null;
      var driveBody = !dt
        ? ui.emptyState({ icon: 'Car', title: 'Tidak ada outlet drive-thru', hint: 'Tampil untuk outlet berformat drive-thru dengan kolom lane_enter_ts & service_complete_ts terisi.' })
        : h`<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px">${ui.statCell({ label: 'Rata-rata', value: fmtMin(dt.avg), color: dt.avg > driveTarget ? 'var(--down)' : 'var(--up)' })}${ui.statCell({ label: 'P90', value: fmtMin(dt.p90), color: dt.p90 > driveTarget ? 'var(--warn)' : 'var(--up)' })}${ui.statCell({ label: 'Kepatuhan ' + SC.fmtSla(driveTarget), value: dt.compliance + '%', color: dt.compliance >= 85 ? 'var(--up)' : 'var(--warn)' })}${ui.statCell({ label: 'Kendaraan / hari', value: Number(dt.cars).toLocaleString('id-ID') })}</div><div data-queue-drive style="min-height:170px"></div><div style="display:flex;gap:14px;font-size:11px;color:var(--text-300);margin:4px 0 10px"><span><span style="color:#3B82F6">\u25a0</span> Rata-rata</span><span><span style="color:#F59E0B">\u25a0</span> P90</span><span><span style="color:var(--down)">\u2504</span> Target ${SC.fmtSla(driveTarget)}</span></div>${dt.overTarget && dt.overTarget.length ? ui.inlineNotice({ tone: 'warn', icon: 'AlertTriangle', body: h`Rata-rata melewati target pada jam ${dt.overTarget.join(', ')} (puncak ${dt.peak.h}, ${fmtMin(dt.peak.avg)} \u00b7 ${dt.peak.cars} kendaraan).` }) : ''}<div style="font-size:11px;color:var(--text-300);margin-top:10px">Proxy dari import KDS \u00b7 s.d. ${IF.fmtTanggal(dt.lastDate)} \u00b7 ${dt.daysImported}/${dt.daysTotal} hari terimport \u00b7 angka per jam = rata-rata hari terimport</div>`;
      function outletPicker(list, val, action) {
        if (!list || list.length < 2) return '';
        return h`<select class="select" aria-label="Pilih outlet" data-action="${action}" style="font-size:11.5px;height:28px;padding:2px 8px;width:auto">${list.map(function (o) { return h`<option value="${o.id}" ${o.id === val ? 'selected' : ''}>${o.name}</option>`; })}</select>`;
      }
      fnbCards = h`<div class="g2" style="margin-bottom:16px">${ui.sectionCard({ title: 'Table Utilization', sub: 'dari import KDS + master meja \u00b7 Fase 2', actions: outletPicker(diningList, diningId, 'queue-dining-pick'), body: diningBody })}${ui.sectionCard({ title: 'Drive-thru Cycle Time', sub: 'dari import KDS \u00b7 Fase 2', actions: outletPicker(driveList, driveId, 'queue-drive-pick'), body: driveBody })}</div>`;
    }

    var staffing = ui.sectionCard({ title: 'Staff Coverage & Understaffing Signal', sub: 'belum aktif \u00b7 Fase 3', body: h`<div style="display:flex;gap:12px;align-items:flex-start">${App.icon('Users', 18, { style: 'color:var(--text-300);flex-shrink:0;margin-top:2px' })}<div style="font-size:12px;color:var(--text-200);line-height:1.6">Sinyal staffing aktif setelah PoC membuktikan kamera dapat menghitung staf secara agregat tanpa mengidentifikasi individu. Sampai saat itu sinyal tidak ditampilkan, agar keputusan penempatan staf tidak didasarkan pada angka perkiraan yang belum tervalidasi.</div></div>` });

    el.innerHTML = String(ui.esthinkPage({
      title: 'Service & Queue',
      subtitle: 'Panjang antrean, waktu tunggu, dan kepatuhan target layanan per service point',
      body: h`${intel}${domainTabs}<div style="margin-bottom:14px">${banner}</div>${unconf}<div class="g4 mb-4">${kpi1}${kpi2}${kpi3}${kpi4}</div>${trendCard}${statusCard}${fnbCards}${staffing}`
    }));

    shared.wireIntelBar(el, f, render);

    function mount(elSel, opts) {
      var cEl = el.querySelector(elSel);
      if (!cEl) return;
      var pr = ui.chart(cEl, opts);
      chartPromises.push(pr);
      pr.then(function (d) { if (!disposed) destroys.push(d); else try { d(); } catch (e) {} }).catch(function () {});
    }
    if (ready && chosen.length > 0 && !error) {
      mount('[data-queue-trend]', {
        type: 'bar', height: 260, legend: false,
        categories: chartData.map(function (r) { return r.x; }),
        series: chosen.map(function (id) {
          var sp = Q.spById(id);
          return { name: sp ? sp.name : id, data: chartData.map(function (r) { return r[id] == null ? null : r[id]; }) };
        }),
        colors: chosen.map(function (id, i) { return SERIES_COLORS[i % SERIES_COLORS.length]; }),
        annotations: { y: thrGroups.map(function (g) { var names = g.ids.map(function (id) { var so = Q.spById(id); return so ? so.name : id; }); return { value: g.v, label: 'Batas ' + names.join(', ') + ' - ' + g.v, color: g.ids.length === 1 ? g.color : '#94A3B8' }; }) }
      });
    }
    if (domain === 'fnb') {
      var dEl = el.querySelector('[data-queue-dining]');
      var diningList2 = outletsInScope.filter(function (o) { return Q.diningOf(o.id); });
      var diningId2 = diningList2.some(function (o) { return o.id === st.diningPick; }) ? st.diningPick : (diningList2[0] && diningList2[0].id);
      var dd2 = diningId2 ? Q.diningOf(diningId2) : null;
      if (dEl && dd2) mount('[data-queue-dining]', { type: 'bar', height: 170, legend: false, categories: dd2.hourly.map(function (x) { return x.h; }), series: [{ name: 'Utilisasi meja', data: dd2.hourly.map(function (x) { return x.table; }) }, { name: 'Utilisasi kursi', data: dd2.hourly.map(function (x) { return x.seat; }) }], colors: ['#3B82F6', '#A78BFA'], yFormatter: function (v) { return v + '%'; } });
      var tpl2 = SC.getTemplate ? SC.getTemplate('drive_thru') : null;
      var driveTarget2 = tpl2 && tpl2.slaSec != null ? tpl2.slaSec : 240;
      var driveList2 = outletsInScope.filter(function (o) { return o.format === 'drive_thru' && Q.driveThruOf(o.id, driveTarget2); });
      var driveId2 = driveList2.some(function (o) { return o.id === st.drivePick; }) ? st.drivePick : (driveList2[0] && driveList2[0].id);
      var dt2 = driveId2 ? Q.driveThruOf(driveId2, driveTarget2) : null;
      if (dt2) { var pr3 = ui.chart(el.querySelector('[data-queue-drive]'), { type: 'bar', height: 170, legend: false, categories: dt2.hourly.map(function (x) { return x.h; }), series: [{ name: 'Rata-rata', data: dt2.hourly.map(function (x) { return x.avg; }) }, { name: 'P90', data: dt2.hourly.map(function (x) { return x.p90; }) }], colors: ['#3B82F6', '#F59E0B'], annotations: { y: [{ value: driveTarget2, label: 'Target ' + SC.fmtSla(driveTarget2), color: '#DC2626' }] }, yFormatter: function (v) { return Math.round(v / 60) + 'm'; } }); chartPromises.push(pr3); pr3.then(function (d) { if (!disposed) destroys.push(d); }).catch(function () {}); }
    }
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (mock.isReady() || mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onTab(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-va3-tab]') : null;
    if (t && e.detail && e.detail.id) { st.tab = e.detail.id; render(); }
  }
  function onClick(e) {
    var target = e.target;
    var dom = target.closest ? target.closest('[data-action="queue-domain"]') : null;
    if (dom && !dom.disabled) { st.domainPick = dom.getAttribute('data-id'); st.picked = null; render(); return; }
    var pick = target.closest ? target.closest('[data-action="queue-pick"]') : null;
    if (pick) {
      // Recompute chosen from current render state via DOM pressed flags is fragile; derive from st.picked/dom
      var id = pick.getAttribute('data-id');
      // Current chosen: parse pressed buttons
      var btns = el.querySelectorAll('[data-action="queue-pick"][aria-pressed="true"]');
      var cur = []; btns.forEach(function (b) { cur.push(b.getAttribute('data-id')); });
      var next = cur.indexOf(id) >= 0 ? cur.filter(function (x) { return x !== id; }) : (cur.length >= 5 ? cur : cur.concat([id]));
      st.picked = next; render(); return;
    }
    if (target.closest && target.closest('[data-action="queue-zones"]')) { e.preventDefault(); if (ctx.navigate) ctx.navigate('esthink-zones'); return; }
    if (target.closest && target.closest('[data-action="queue-alert"]')) { if (ctx.navigate) ctx.navigate('esthink-alerts'); return; }
    if (target.closest && target.closest('[data-action="queue-retry"]')) { mock.reload(); render(); restartPoll(); }
  }
  function onChange(e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute('data-action') === 'queue-dining-pick') { st.diningPick = t.value; render(); return; }
    if (t.getAttribute && t.getAttribute('data-action') === 'queue-drive-pick') { st.drivePick = t.value; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('va3:tab-change', onTab);
  render(); restartPoll();
  return function () {
    disposed = true;
    mock.destroy();
    if (poll) clearInterval(poll);
    clearCharts();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('va3:tab-change', onTab);
  };
});
