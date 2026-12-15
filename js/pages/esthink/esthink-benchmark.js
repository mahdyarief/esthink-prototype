// Benchmarking — replaces HEAD:src/screens/esthink/Benchmark.jsx
// Libs: lib/esthinkData.js, lib/esthinkBaseline.js. Helper: benchmark-scatter.js (quadrant SVG), intelligence-filters.js (mockLoad port).
App.page('esthink-benchmark', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  await App.load('js/pages/esthink/components/benchmark-scatter.js');
  var shared = window.EsthinkIntel;
  var D, B;
  try { D = await App.lib('lib/esthinkData.js'); B = await App.lib('lib/esthinkBaseline.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  function median(arr) {
    var s = arr.slice().sort(function (a, b) { return a - b; }); var n = s.length;
    if (!n) return 0;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }
  function idn(n, d) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 2 : d }); }
  function initials(name) {
    return String(name || '').replace(/[\u2014\u2013-]/g, ' ').split(/\s+/).filter(Boolean).map(function (w) { return w[0]; }).join('').slice(0, 3).toUpperCase();
  }

  var DOMAINS = {
    retail: {
      label: 'Retail', data: D.BENCHMARK || [],
      primaryKey: 'conv', primaryLabel: 'Conversion', primaryUnit: '%', primaryFmt: function (v) { return idn(v, 1) + '%'; },
      secondaryKey: 'rpv', secondaryLabel: 'RPV', secondaryFmt: function (v) { return 'Rp ' + idn(v, 0) + 'rb'; },
      yLabel: 'Conversion Rate (%)', methodology: D.METHODOLOGY.conversion,
      gapFmt: function (v) { return (v >= 0 ? '+' : '') + idn(v, 1) + 'pp'; }, yPad: 3, yDigits: 1
    },
    fnb: {
      label: 'F&B', data: D.BENCHMARK_FNB || [],
      primaryKey: 'billRatio', primaryLabel: 'Bill-Ratio', primaryUnit: '', primaryFmt: function (v) { return idn(v, 2); },
      secondaryKey: 'rpov', secondaryLabel: 'RPOV', secondaryFmt: function (v) { return 'Rp ' + idn(v, 0) + 'rb'; },
      yLabel: 'Bill-to-Visitor Ratio', methodology: D.METHODOLOGY.billRatio,
      gapFmt: function (v) { return (v >= 0 ? '+' : '') + idn(v, 2); }, yPad: 0.08, yDigits: 2
    }
  };
  var QUADRANTS = [
    { id: 'tl', pos: { top: 6, left: 64 }, align: 'left', color: 'var(--warn)', name: 'Performa baik, traffic rendah', hint: 'Tinjau lokasi, jam buka, dan promosi' },
    { id: 'tr', pos: { top: 6, right: 14 }, align: 'right', color: 'var(--up)', name: 'Kandidat replikasi', hint: 'Pelajari dan tiru di outlet lain' },
    { id: 'bl', pos: { bottom: 40, left: 64 }, align: 'left', color: 'var(--down)', name: 'Perlu perhatian', hint: 'Tinjau menyeluruh' },
    { id: 'br', pos: { bottom: 40, right: 14 }, align: 'right', color: 'var(--info)', name: 'Traffic tinggi, performa tertinggal', hint: 'Periksa antrean, staf, dan tata letak' }
  ];
  var SOURCES = ['Cohort median', 'Target internal', 'Historical'];
  var SOURCE_SHORT = { 'Cohort median': 'median', 'Target internal': 'target', 'Historical': 'historis' };

  function trend(t) {
    if (t === 'up') return h`<span title="naik" style="color:var(--up)">\u25b2</span>`;
    if (t === 'down') return h`<span title="turun" style="color:var(--down)">\u25bc</span>`;
    return h`<span title="stabil" style="color:var(--text-300)">\u25ac</span>`;
  }

  var st = { domainId: 'retail', cohort: 'all', source: 'Cohort median', mock: shared.mockLoad('ok', 650) };
  var disposed = false, poll = null;

  function render() {
    if (disposed) return;
    var dom = DOMAINS[st.domainId], Dd = dom;
    var cohortOptions = [];
    (Dd.data || []).forEach(function (r) { var c = D.cohortOf(r.format); if (cohortOptions.indexOf(c) === -1) cohortOptions.push(c); });
    var rows = st.cohort === 'all' ? Dd.data : Dd.data.filter(function (r) { return D.cohortOf(r.format) === st.cohort; });
    var included = rows.filter(function (r) { return !r.excluded; });
    var excluded = rows.filter(function (r) { return r.excluded; });
    var primVals = included.map(function (r) { return r[Dd.primaryKey]; }).filter(function (v) { return v != null; });
    var trafVals = included.map(function (r) { return r.traffic; }).filter(function (v) { return v != null; });
    var medPrimary = median(primVals), medTraffic = median(trafVals);
    var baselines = B.loadBaselines ? B.loadBaselines() : [];
    function baselineOf(r) { var b = B.activeBaseline ? B.activeBaseline(r.id, baselines) : null; return b && b.value != null ? b.value : null; }
    var noBaseline = included.filter(function (r) { return baselineOf(r) == null; });
    function targetOf(r) { var o = D.outletById ? D.outletById(r.id) : null; return o && o.targetPrimary != null ? o.targetPrimary : null; }
    var targetVals = included.map(targetOf).filter(function (v) { return v != null; });
    var prevVals = included.map(baselineOf).filter(function (v) { return v != null; });
    var REFS = {
      'Cohort median': primVals.length ? medPrimary : null,
      'Target internal': targetVals.length ? median(targetVals) : null,
      'Historical': prevVals.length ? median(prevVals) : null
    };
    function perOutletRef(s) { return s === 'Target internal' || s === 'Historical'; }
    var activeSource = REFS[st.source] == null ? 'Cohort median' : st.source;
    var reference = REFS[activeSource] != null ? REFS[activeSource] : 0;
    var ranked = included.slice().sort(function (a, b) { return b[Dd.primaryKey] - a[Dd.primaryKey]; });
    var top = ranked[0];
    var points = included.filter(function (r) { return r.traffic != null && r[Dd.primaryKey] != null; })
      .map(function (r) { return { x: r.traffic, y: r[Dd.primaryKey], label: initials(r.name), name: r.name }; });
    var xMax = Math.max.apply(null, trafVals.concat([1]));
    var yMin = Math.min.apply(null, primVals.concat([reference]));
    var yMax = Math.max.apply(null, primVals.concat([reference]));
    function yRound(v) { return Number(v.toFixed(Dd.yDigits)); }
    var yDomain = [Math.max(0, yRound(yMin - Dd.yPad)), yRound(yMax + Dd.yPad)];
    var enoughCohort = included.length >= 2;
    var loading = st.mock.isLoading(), error = st.mock.isError();

    var actions = h`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select class="select" aria-label="Cohort" data-bench-cohort style="width:auto;font-size:12px;padding:5px 8px"><option value="all" ${st.cohort === 'all' ? 'selected' : ''}>Semua cohort ${Dd.label}</option>${cohortOptions.map(function (c) { return h`<option value="${c}" ${st.cohort === c ? 'selected' : ''}>${c}</option>`; })}</select>${Object.keys(DOMAINS).map(function (id) { var d2 = DOMAINS[id]; return h`<button type="button" class="btn-sm${st.domainId === id ? '' : '-outline'}" data-action="bench-domain" data-id="${id}">${d2.label}</button>`; })}</div>`;

    var kpis = h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Outlet dalam Cohort', value: String(included.length), tone: 'cyan', icon: 'Users', sub: 'domain ' + Dd.label + ' \u00b7 dari ' + rows.length + ' terdaftar' })}${ui.kpiCard({ label: 'Median ' + Dd.primaryLabel, value: Dd.primaryFmt(medPrimary), tone: 'up', methodology: Dd.methodology, quality: 'partial', sub: 'acuan cohort' })}${ui.kpiCard({ label: 'Sumber Benchmark', value: activeSource, tone: 'text', icon: 'Database', sub: 'dasar perhitungan gap' })}${ui.kpiCard({ label: 'Outlet Dikecualikan', value: String(excluded.length), tone: excluded.length ? 'warn' : 'up', icon: 'Ban', sub: excluded.length ? 'quality gate / lisensi' : 'semua outlet valid' })}</div>`;

    var body = '';
    if (!enoughCohort) {
      var hint = (st.cohort === 'all' ? 'Domain ' + Dd.label : 'Cohort ' + st.cohort) + ' hanya memiliki ' + included.length + ' outlet valid. Benchmarking membutuhkan minimal 2 outlet non-excluded dalam cohort sebanding.';
      body = h`${kpis}<div class="card">${ui.emptyState({ icon: 'Users', title: 'Cohort belum cukup untuk dibandingkan', hint: hint, action: h`<button type="button" class="btn-sm-outline" data-action="bench-outlets">Kelola Outlet</button>` })}</div>`;
    } else {
      var rankTitle = 'Ranking Outlet \u2014 ' + (st.cohort === 'all' ? 'Semua cohort ' + Dd.label : st.cohort);
      var srcOptions = SOURCES.map(function (s) {
        var label = s + (REFS[s] == null ? (s === 'Historical' ? ' \u2014 baseline belum ditetapkan' : ' \u2014 belum diatur') : perOutletRef(s) ? ' (per outlet)' : ' (' + Dd.primaryFmt(REFS[s]) + ')');
        return h`<option value="${s}" ${REFS[s] == null ? 'disabled' : ''} ${activeSource === s ? 'selected' : ''}>${label}</option>`;
      });
      var rankActions = h`<div style="display:flex;align-items:center;gap:8px"><span style="font-size:11px;color:var(--text-300)">Benchmark:</span><select class="select" aria-label="Sumber benchmark" data-bench-source style="width:auto;font-size:12px;padding:5px 8px">${srcOptions}</select>${ui.methodologyTip(Dd.methodology)}</div>`;
      var rankRows = ranked.map(function (r, i) {
        var base = activeSource === 'Historical' ? baselineOf(r) : perOutletRef(activeSource) ? targetOf(r) : reference;
        var gap = base == null ? null : r[Dd.primaryKey] - base;
        var gapTitle = base == null ? (activeSource === 'Historical' ? 'Baseline outlet ini belum ditetapkan' : 'Target internal outlet ini belum diisi') : 'Acuan: ' + Dd.primaryFmt(base);
        return h`<tr><td style="font-family:var(--font-mono);color:${i === 0 ? 'var(--cyan)' : 'var(--text-300)'};font-weight:${i === 0 ? 700 : 400}">${i + 1}</td><td style="font-weight:500;color:var(--text-100);font-size:12.5px">${i === 0 ? App.icon('Trophy', 11, { style: 'color:var(--warn);margin-right:5px;vertical-align:-1px' }) : ''}${r.name}</td><td style="font-size:11px;color:var(--text-300)">${D.cohortOf(r.format)}</td><td style="font-family:var(--font-mono);font-size:12.5px;color:var(--cyan);font-weight:600">${Dd.primaryFmt(r[Dd.primaryKey])}</td><td style="font-family:var(--font-mono);font-size:12px">${Dd.secondaryFmt(r[Dd.secondaryKey])}</td><td style="font-family:var(--font-mono);font-size:12px"><span style="display:inline-flex;align-items:center;gap:3px">${App.icon('Star', 10, { style: 'color:var(--warn)' })}${idn(r.csat, 1)}</span></td><td style="font-size:13px">${trend(r.trend)}</td><td>${ui.qualityBadge(r.quality, true)}</td><td style="font-family:var(--font-mono);font-size:12px;color:${gap == null ? 'var(--text-300)' : gap >= 0 ? 'var(--up)' : 'var(--down)'}" title="${gapTitle}">${gap == null ? 'N/A' : Dd.gapFmt(gap)}</td></tr>`;
      });
      var exclRows = excluded.map(function (r) {
        return h`<tr style="opacity:0.55"><td style="color:var(--text-300)">\u2014</td><td style="font-size:12.5px;color:var(--text-200)">${r.name}</td><td style="font-size:11px;color:var(--text-300)">${D.cohortOf(r.format)}</td><td colspan="4" style="font-size:11px;color:var(--text-300);font-style:italic">${r.excludeReason || ''}</td><td>${ui.qualityBadge(r.quality, true)}</td><td><span class="badge badge-unknown">Dikecualikan</span></td></tr>`;
      });
      var tbody = loading
        ? h`<tbody><tr><td colspan="9">${ui.tableSkeleton({ cols: 9, rows: 4 })}</td></tr></tbody>`
        : h`<tbody>${rankRows}${exclRows}</tbody>`;
      var rankTable = h`<table class="table"><thead><tr><th>#</th><th>Outlet</th><th>Cohort</th><th>${Dd.primaryLabel}</th><th>${Dd.secondaryLabel}</th><th>CSAT</th><th>Tren</th><th>Quality</th><th>Gap vs ${SOURCE_SHORT[activeSource]}</th></tr></thead>${tbody}</table>`;
      var baselineNote = '';
      if (noBaseline.length > 0 && (activeSource === 'Historical' || REFS.Historical == null)) {
        baselineNote = h`<div style="padding:10px 14px;border-top:1px solid var(--border-dim);font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="flex:1">Baseline historis belum ditetapkan untuk <b>${noBaseline.length} outlet</b> (${noBaseline.map(function (r) { return r.name; }).join(', ')}) \u2014 gap-nya tampil N/A.</span><button type="button" class="btn-sm-ghost" style="padding:2px 8px;text-decoration:underline" data-action="bench-outlets">Atur di Outlets</button></div>`;
      }
      var rankCard = ui.sectionCard({ title: rankTitle, sub: 'diurutkan berdasarkan primary KPI; excluded tidak diranking', pad: false, actions: rankActions, body: h`${rankTable}${baselineNote}${error ? h`<div style="padding:8px">${ui.errorState({ message: 'Gagal memuat data', retryAction: 'bench-retry' })}</div>` : ''}` });

      var scatterSvg = window.__benchmarkScatter ? window.__benchmarkScatter.renderScatter(points, {
        xMax: Math.ceil(xMax * 1.12), yMin: yDomain[0], yMax: yDomain[1], yDigits: Dd.yDigits,
        medX: medTraffic, medY: medPrimary, primaryFmt: Dd.primaryFmt, quadrants: QUADRANTS, yLabel: Dd.yLabel
      }) : h`<div style="height:280px"></div>`;
      var quadSub = 'Garis median cohort membentuk 4 kuadran' + (excluded.length ? ' (' + excluded.length + ' outlet dikecualikan disembunyikan)' : '');
      var quadCard = ui.sectionCard({ title: 'Kuadran \u2014 Traffic vs Performa', sub: quadSub, body: h`${scatterSvg}<div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.5">Kanan atas = <b style="color:var(--up)">Kandidat replikasi</b>. Kiri bawah = <b style="color:var(--down)">Perlu perhatian</b>.</div>` });

      var aiBody = top ? h`<b>${top.name}</b> memimpin cohort ${Dd.label} dengan ${Dd.primaryLabel} <b>${Dd.primaryFmt(top[Dd.primaryKey])}</b>${top.traffic >= medTraffic ? ' pada traffic di atas median cohort' : ''} \u2014${top[Dd.primaryKey] - reference >= 0 ? ' unggul ' + Dd.gapFmt(top[Dd.primaryKey] - reference) + ' vs ' + SOURCE_SHORT[activeSource] + '.' : '.'} Positive outlier ini menjadi <b>kandidat replikasi</b>: tinjau layout, staffing, dan bauran promo-nya untuk diterapkan ke outlet cohort yang tertinggal.` : '';
      var aiCites = top ? top.name + ' \u00b7 ' + Dd.primaryLabel + ' ' + Dd.primaryFmt(top[Dd.primaryKey]) + ' \u00b7 traffic ' + idn(top.traffic, 0) : '';
      body = h`${kpis}<div class="g21" style="margin-bottom:16px;align-items:start">${rankCard}${quadCard}</div>${ui.aiNarrative({ body: aiBody, cites: aiCites })}`;
    }

    el.innerHTML = String(ui.esthinkPage({
      title: 'Benchmarking',
      subtitle: 'Perbandingan outlet dalam cohort sebanding \u2014 ranking, quadrant, gap',
      actions: actions,
      body: h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', icon: 'Info', body: 'Cohort mengikuti domain & format outlet. Retail tidak dibandingkan dengan F&B; QSR tidak default dibanding full-service.' })}</div>${body}`
    }));
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onClick(e) {
    var dom = e.target.closest ? e.target.closest('[data-action="bench-domain"]') : null;
    if (dom) { st.domainId = dom.getAttribute('data-id'); st.cohort = 'all'; st.source = 'Cohort median'; render(); return; }
    if (e.target.closest && e.target.closest('[data-action="bench-outlets"]')) { if (ctx.navigate) ctx.navigate('esthink-outlets'); return; }
    if (e.target.closest && e.target.closest('[data-action="bench-retry"]')) { st.mock.reload(); render(); restartPoll(); }
  }
  function onChange(e) {
    var c = e.target.closest ? e.target.closest('[data-bench-cohort]') : null;
    if (c) { st.cohort = c.value; render(); return; }
    var s = e.target.closest ? e.target.closest('[data-bench-source]') : null;
    if (s) { st.source = s.value; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render(); restartPoll();
  return function () {
    disposed = true;
    st.mock.destroy();
    if (poll) clearInterval(poll);
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
