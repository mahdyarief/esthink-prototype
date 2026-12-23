// js/ui/charts.js — App.ui.chart(el, opts) -> Promise<destroy> (ES module).
// Lazy-loads the local vendored ApexCharts 3.54.1 on first use (no CDN, no network).
// Series forms: {name, data:[numbers]} with categories[], or {name, data:[{x,y}]},
// or plain number[] for donut/pie/radialBar. Colors/tooltip/axis port the Recharts
// patterns in HEAD:src/screens/esthink/Overview.jsx (brand violet #5821B6, teal
// #2DD4BF, grid var(--border-dim) dashed, tooltip bg var(--bg-overlay), ticks 9px).
// Third series is #818CF8 (also brand gradient stop). Pass opts.colors to override.
//
// Zero-width guard: ApexCharts measures NaN sizes (and logs NaN attribute errors)
// when it is created in a container with width 0 or detached from the document.
// So chart() never renders until el is in the document and el.clientWidth > 0:
// it waits with requestAnimationFrame + ResizeObserver. If the element was in
// the document and is then removed, or destroy() is called first, the wait is
// cancelled (the promise resolves with the destroy fn and nothing is rendered).
// destroy is also attached as promise.destroy / promise.cancel so a caller can
// cancel the wait before the promise resolves; the resolved value is the same
// idempotent destroy function. Keep the Promise<destroy> contract unchanged.
//
// Mixed / combo series (e.g. Sales: bars + area on dual y-axes): pass per-series
// types and axis indexes, e.g.
//   App.ui.chart(el, { type:'bar', categories:[...], height:230,
//     series:[ {name:'Pengunjung', type:'area', yAxis:0, data:[...]},
//              {name:'Transaksi',  type:'bar',  yAxis:1, data:[...]} ],
//     yaxis:[{title:{text:'Pengunjung'}}, {title:{text:'Transaksi'}}] })
// Accepted per-series fields: type ('bar'|'area'|'line'; defaults to opts.type),
// yAxis (or yaxis) index (default: series index when opts.yaxis is an array),
// color, dashed. opts.yaxis may be an axis object or array of axis objects
// (min/max/tickAmount/title/opposite/labels...); missing axes/labels/formatter
// are filled from opts.yFormatter and the kit defaults. opts.type:'combo' also
// enables mixed rendering. ApexCharts combo charts use chart.type 'line' with
// per-series types internally.
//
// Rapid re-render guard: pages that re-render often (e.g. Sales on its 100ms
// poll) call chart() again before the previous promise resolves, then destroy
// the chart they hold. The kit therefore (a) never renders a chart whose
// promise was superseded by a newer chart() call on the same element, and
// (b) waits two animation frames after the width check before constructing
// the chart, so a same-tick destroy/re-render cycle cannot race ApexCharts,
// and (c) never renders a chart whose element was replaced in the DOM since
// the call (pages that re-render via innerHTML swap the host element; a chart
// built for the old host is dropped).
// Callers must still destroy() the resolved chart before re-calling chart()
// on the same element (pages already do this); the guard only covers the
// not-yet-resolved window.
//
// --- Additive options (K1; signatures unchanged for everything above) ---
//
// 1) annotations: y-axis reference/threshold lines and shaded x ranges.
//    opts.annotations = {
//      y:       [{ value: 80, label: 'Target 80', color: '#DC2626', dashed: true }],
//      xRanges: [{ x1: 'Sen', x2: 'Rab', label: 'Promo', color: '#F59E0B', opacity: 0.15 }]
//    }
//    - y entries: {value (number, required), label, color/colour (default
//      '#F59E0B'), dashed (default true)}. A plain number entry means {value}.
//    - xRanges entries: {x1, x2 (required; category label or number matching
//      the x-axis), label, color/colour (default '#3B82F6'), opacity (0..1,
//      default 0.12)}. Lines/ranges with non-finite or missing endpoints are
//      dropped. Mapped to ApexCharts annotations.yaxis / .xaxis.
//    Example:
//      App.ui.chart(el, { type:'bar', categories, series:[{name:'Penjualan', data:[60,90,75]}],
//        annotations:{ y:[{value:80, label:'Target', color:'#DC2626'}],
//                      xRanges:[{x1:categories[1], x2:categories[2], label:'Promo'}] } })
//
// 2) distributed: one colour per bar of a single bar series.
//    opts.distributed = ['#5821B6','#2DD4BF','#F59E0B']  (or series[0].distributed)
//    ApexCharts colours shorter than the data are cycled from opts.colors.
//    Example:
//      App.ui.chart(el, { type:'bar', categories:['A','B','C'],
//        series:[{name:'Outlet', data:[3,5,2]}], distributed:['#5821B6','#2DD4BF','#F59E0B'] })
//
// 3) rangeBand: a filled band between a lower and an upper series (e.g. an 80%
//    band), mapped to an ApexCharts 'rangeArea' series placed first.
//    opts.rangeBand = { name:'Band 80%', lower:[...], upper:[...], color:'#818CF8', opacity:0.25 }
//    lower/upper must be equal-length number arrays (non-finite points drop the
//    band). Use with line/area main series; the main series keep their own
//    type. opts.type:'rangeArea' with y:[lo,hi] data also keeps working.
//    Example:
//      App.ui.chart(el, { type:'line', categories,
//        series:[{name:'Aktual', data:[...]}],
//        rangeBand:{ name:'Pita 80%', lower:[p20...], upper:[p80...], color:'#818CF8' } })
//
// Chart lifecycle (K1): one shared MutationObserver on document.body tracks
// every live chart() call. When a host element leaves the document (page
// navigation, innerHTML swap) the observer destroys that chart (and cancels
// a still-pending mount) so ApexCharts window-resize handlers never run on
// detached nodes. buildAndRender also re-checks isConnected + finite,
// non-zero clientWidth immediately before `new ApexCharts(...)`. The
// Promise<destroy> contract and the idempotent destroy() are unchanged;
// destroy() also unregisters the chart from the observer.
(function () {
  'use strict';
  window.App = window.App || {};
  var ui = (window.App.ui = window.App.ui || {});
  var DEFAULT_COLORS = ['#5821B6', '#2DD4BF', '#818CF8', '#F59E0B', '#3B82F6', '#DC2626'];
  var loading = null;
  // Latest chart() call id per element; a superseded call renders nothing.
  var latestCall = new WeakMap();
  var chartSeq = 0;
  // Live chart() calls {el, destroy} for the shared disconnect observer (K1).
  var liveCharts = new Set();
  var hostObserver = null;
  function ensureHostObserver() {
    if (hostObserver || typeof MutationObserver === 'undefined' || !document.body) return;
    hostObserver = new MutationObserver(function () {
      if (!liveCharts.size) return;
      Array.from(liveCharts).forEach(function (rec) {
        if (rec.el && !rec.el.isConnected) {
          liveCharts.delete(rec);
          try { rec.destroy(); } catch (e) { /* already gone */ }
        }
      });
    });
    try { hostObserver.observe(document.body, { childList: true, subtree: true }); }
    catch (e) { hostObserver = null; }
  }

  function loadApex() {
    if (window.ApexCharts) return Promise.resolve(window.ApexCharts);
    if (loading) return loading;
    loading = window.App.load('assets/vendor/apexcharts/apexcharts.min.js').then(function () {
      if (window.ApexCharts) return window.ApexCharts;
      throw new Error('ApexCharts loaded but window.ApexCharts is missing');
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  ui.loadApex = loadApex;

  function normalizeSeries(o) {
    var series = o.series || [];
    var type = o.type || 'area';
    var isPieLike = type === 'donut' || type === 'pie';
    if (isPieLike) {
      // Accept number[], [{name|label,value}], or [{name,data:number[]}] (first series).
      if (series.length && typeof series[0] === 'number') return { labels: o.categories || o.labels || [], data: series.slice() };
      if (series.length && series[0] && typeof series[0] === 'object' && ('value' in series[0] || 'y' in series[0])) {
        return {
          labels: series.map(function (d) { return d.name || d.label || d.x || ''; }),
          data: series.map(function (d) { return d.value != null ? d.value : d.y; })
        };
      }
      if (series.length && Array.isArray(series[0].data)) {
        var first = series[0];
        return { labels: o.categories || o.labels || series.map(function (s) { return s.name; }), data: first.data.slice() };
      }
      return { labels: o.categories || [], data: [] };
    }
    if (type === 'radialBar') {
      if (Array.isArray(series) && series.length && typeof series[0] === 'number') return { labels: o.labels || o.categories || [], data: series.slice() };
      if (series.length && Array.isArray(series[0].data)) return { labels: o.labels || series.map(function (s) { return s.name; }), data: series[0].data.slice() };
      return { labels: [], data: [] };
    }
    if (type === 'heatmap') {
      return series.map(function (s) {
        return { name: s.name, data: (s.data || []).map(function (d, i) {
          if (d && typeof d === 'object') return { x: d.x != null ? d.x : (o.categories && o.categories[i]) || i, y: d.y != null ? d.y : d.value };
          return { x: (o.categories && o.categories[i]) || i, y: d };
        }) };
      });
    }
    // area/line/bar/combo: [{name,data:[...],type,yAxis,color,dashed}], plain arrays,
    // or one array of numbers.
    if (series.length && typeof series[0] === 'number') return [{ name: o.name || 'Seri', data: series.slice() }];
    return series.map(function (s, i) {
      if (Array.isArray(s)) return { name: o.names && o.names[i] || ('Seri ' + (i + 1)), data: s.slice() };
      var data = (s.data || []).map(function (d) {
        if (d && typeof d === 'object') return { x: d.x != null ? d.x : (o.categories && o.categories[0]) || '', y: d.y != null ? d.y : d.value };
        return d;
      });
      var out = { name: s.name || (o.names && o.names[i]) || ('Seri ' + (i + 1)), data: data };
      if (s.type) out.type = s.type;
      var ya = s.yAxis != null ? s.yAxis : s.yaxis;
      if (ya != null) out.yAxis = ya;
      if (s.color) out.color = s.color;
      if (s.dashed) out.dashed = true;
      if (s.distributed) out.distributed = s.distributed;
      return out;
    });
  }

  // Strip kit-only series keys (yAxis/color/dashed) before handing series to
  // ApexCharts, which needs only name/type/data here.
  function apexSeries(norm) {
    return norm.map(function (s) {
      var out = { name: s.name, data: s.data };
      if (s.type) out.type = s.type;
      return out;
    });
  }

  // ApexCharts writes legend and tooltip text with innerHTML (axis and data labels
  // are SVG text nodes), so only those two get escaped text.
  function esc(v) { return String(window.App.h`${Array.isArray(v) ? v.join(' ') : v}`); }
  function escapeHtmlSinks(options, yFormatter) {
    options.legend = Object.assign({}, options.legend, { formatter: function (name) { return esc(name); } });
    options.tooltip = Object.assign({}, options.tooltip, {
      x: { formatter: function (v, ctx) {
        // Same text ApexCharts would show without this formatter, then escaped.
        var g = ctx && ctx.w && ctx.w.globals;
        return esc(!g ? v : g.isBarHorizontal ? g.yLabelFormatters[0](v, ctx) : g.xLabelFormatter(v, ctx));
      } },
      y: {
        formatter: yFormatter ? function () { return esc(yFormatter.apply(null, arguments)); } : undefined,
        title: { formatter: function (name) { return name ? esc(name) + ': ' : ''; } }
      }
    });
  }

  function finiteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

  // opts.annotations -> ApexCharts annotations (see header comment). Invalid
  // entries (missing/non-finite value or x-range endpoints) are dropped;
  // returns null when nothing valid remains so existing charts are unchanged.
  function buildAnnotations(o) {
    var ann = o.annotations;
    if (!ann || typeof ann !== 'object') return null;
    function col(e, dflt) { return e.color || e.colour || dflt; }
    function lbl(e) { return e.label || e.text || e.name || ''; }
    var yaxis = [];
    (Array.isArray(ann.y) ? ann.y : []).forEach(function (e) {
      var en = typeof e === 'number' ? { value: e } : (e && typeof e === 'object' ? e : null);
      if (!en) return;
      var val = en.value != null ? en.value : en.y;
      if (!finiteNum(val)) return;
      var c = col(en, '#F59E0B');
      yaxis.push({
        y: val, borderColor: c, strokeColor: c,
        strokeDashArray: en.dashed === false ? 0 : 4,
        label: lbl(en) ? { text: lbl(en), style: { color: '#fff', background: c, fontSize: '10px' } } : undefined
      });
    });
    var xaxis = [];
    (Array.isArray(ann.xRanges) ? ann.xRanges : []).forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var x1 = e.x1 != null ? e.x1 : (e.from != null ? e.from : e.start);
      var x2 = e.x2 != null ? e.x2 : (e.to != null ? e.to : e.end);
      if (x1 == null || x2 == null) return;
      if ((typeof x1 === 'number' && !finiteNum(x1)) || (typeof x2 === 'number' && !finiteNum(x2))) return;
      var c2 = col(e, '#3B82F6');
      var op = finiteNum(e.opacity) ? Math.min(1, Math.max(0, e.opacity)) : 0.12;
      xaxis.push({
        x1: x1, x2: x2, fillColor: c2, strokeColor: c2, opacity: op,
        label: lbl(e) ? { text: lbl(e), style: { color: '#fff', background: c2, fontSize: '10px' } } : undefined
      });
    });
    if (!yaxis.length && !xaxis.length) return null;
    var out = {};
    if (yaxis.length) out.yaxis = yaxis;
    if (xaxis.length) out.xaxis = xaxis;
    return out;
  }

  // opts.rangeBand -> one ApexCharts 'rangeArea' series, or null when the
  // lower/upper arrays are missing, mismatched, empty or non-finite.
  function buildRangeBand(o) {
    var band = o.rangeBand || o.rangeband || o.band;
    if (!band || typeof band !== 'object') return null;
    var lo = band.lower, hi = band.upper;
    if (!Array.isArray(lo) || !Array.isArray(hi) || !lo.length || lo.length !== hi.length) return null;
    if (!lo.every(finiteNum) || !hi.every(finiteNum)) return null;
    var cats = o.categories || [];
    var data = lo.map(function (v, i) { return { x: cats[i] != null ? cats[i] : i, y: [v, hi[i]] }; });
    return {
      name: band.name || band.label || 'Band',
      type: 'rangeArea',
      data: data,
      color: band.color || band.colour || '#818CF8',
      opacity: finiteNum(band.opacity) ? band.opacity : 0.25
    };
  }

  function axisIndex(s, i, axisCount) {
    if (s.yAxis != null) return s.yAxis;
    return axisCount > 1 && i < axisCount ? i : 0;
  }

  function buildYAxis(o, norm, fallback) {
    var optY = o.yaxis != null ? o.yaxis : o.yAxis;
    var hasSeriesY = norm.some(function (s) { return s.yAxis != null; });
    if (optY == null && !hasSeriesY) return fallback;
    var raw = Array.isArray(optY) ? optY.slice() : (optY != null ? [optY] : []);
    var maxIdx = -1;
    norm.forEach(function (s, i) { maxIdx = Math.max(maxIdx, axisIndex(s, i, Math.max(raw.length, 1))); });
    var count = Math.max(raw.length, maxIdx + 1, 1);
    var labelStyle = { fontSize: '9px', colors: 'var(--text-300)' };
    var axes = [];
    for (var k = 0; k < count; k++) {
      var src = (raw[k] && typeof raw[k] === 'object') ? raw[k] : {};
      var ax = {};
      Object.keys(src).forEach(function (key) { ax[key] = src[key]; });
      if (ax.opposite === undefined && k > 0) ax.opposite = true;
      var labels = (src.labels && typeof src.labels === 'object') ? Object.assign({}, src.labels) : {};
      if (!labels.style) labels.style = labelStyle;
      if (o.yFormatter && !labels.formatter) labels.formatter = o.yFormatter;
      ax.labels = labels;
      if (ax.axisBorder === undefined) ax.axisBorder = { show: false };
      if (ax.seriesName === undefined) {
        var names = norm.filter(function (s, i) { return axisIndex(s, i, count) === k; }).map(function (s) { return s.name; });
        if (names.length) ax.seriesName = names.length === 1 ? names[0] : names;
      }
      axes.push(ax);
    }
    return axes;
  }

  ui.chart = function (el, o) {
    o = o || {};
    if (!el) return Promise.reject(new Error('App.ui.chart: element is required'));
    var type = o.type || 'area';
    var height = o.height || 200;
    var colors = o.colors && o.colors.length ? o.colors : DEFAULT_COLORS.slice();
    var callId = ++chartSeq;
    latestCall.set(el, callId);
    function isCurrent() { return latestCall.get(el) === callId; }

    // Shared cancel state: destroy() (resolved value, or promise.destroy when
    // called before resolution) cancels any width wait and destroys the chart.
    var cancelled = false;
    var chart = null;
    var cancelWait = null;
    function destroy() {
      cancelled = true;
      liveCharts.delete(record);
      if (cancelWait) { var cw = cancelWait; cancelWait = null; cw(); }
      if (chart) { try { chart.destroy(); } catch (e) { /* already gone */ } chart = null; }
    }
    var record = { el: el, destroy: destroy };
    liveCharts.add(record);
    ensureHostObserver();

    function isReady() {
      return document.contains(el) && el.isConnected && Number.isFinite(el.clientWidth) && el.clientWidth > 0;
    }

    // Resolve true once the element is attached with width > 0; resolve false
    // when cancelled, or when an element that was attached is detached.
    // An element that was never attached keeps waiting (it may be appended
    // later) until destroy() cancels it.
    function waitForWidth() {
      return new Promise(function (resolve) {
        var finished = false;
        var rafId = null;
        var observer = null;
        var wasConnected = document.contains(el);
        function finish(v) {
          if (finished) return;
          finished = true;
          if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
          rafId = null;
          if (observer) { observer.disconnect(); observer = null; }
          if (cancelWait === finishCancel) cancelWait = null;
          resolve(v);
        }
        function finishCancel() { finish(false); }
        cancelWait = finishCancel;
        function check() {
          if (cancelled || !isCurrent()) { finish(false); return; }
          if (document.contains(el)) wasConnected = true;
          if (isReady()) { finish(true); return; }
          if (wasConnected && !document.contains(el)) { finish(false); return; }
          rafId = requestAnimationFrame(check);
        }
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(function () {
            if (isReady()) finish(true);
            else if (wasConnected && !document.contains(el)) finish(false);
          });
          try { observer.observe(el); } catch (e) { observer.disconnect(); observer = null; }
        }
        rafId = requestAnimationFrame(check);
      });
    }

    function renderWhenReady(ApexCharts) {
      return waitForWidth().then(function (ok) {
        if (cancelled || !ok || !isCurrent()) return null;
        if (!isReady()) return renderWhenReady(ApexCharts);
        // Two-frame settle: let a same-tick destroy/re-render finish before
        // ApexCharts measures the container.
        return new Promise(function (resolve) {
          requestAnimationFrame(function () {
            requestAnimationFrame(function () {
              if (cancelled || !isCurrent() || !isReady()) resolve(null);
              else resolve(buildAndRender(ApexCharts));
            });
          });
        });
      });
    }
    function buildAndRender(ApexCharts) {
      el.innerHTML = '';
      var options;
      var base = {
        chart: {
          type: type, height: height, fontFamily: 'var(--font-body)', foreColor: 'var(--text-300)',
          toolbar: { show: false }, background: 'transparent', animations: { enabled: false },
          stacked: !!o.stacked, zoom: { enabled: false }
        },
        colors: colors,
        grid: { borderColor: 'var(--border-dim)', strokeDashArray: 3 },
        tooltip: { theme: 'light', style: { fontSize: '11px' }, y: o.yFormatter ? { formatter: o.yFormatter } : undefined },
        dataLabels: { enabled: type === 'bar' ? false : false },
        legend: { show: o.legend !== false, fontSize: '10.5px', position: 'bottom' },
        stroke: { curve: 'smooth', width: type === 'bar' ? 0 : 2 },
        fill: type === 'area' ? { type: 'gradient', gradient: { shade: 'light', type: 'vertical', opacityFrom: 0.32, opacityTo: 0, stops: [0, 95] } } : { type: 'solid' },
        plotOptions: {},
        xaxis: {
          categories: o.categories || undefined,
          labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } },
          axisBorder: { show: false }, axisTicks: { show: false }
        },
        yaxis: {
          labels: {
            style: { fontSize: '9px', colors: 'var(--text-300)' },
            formatter: o.yFormatter || undefined
          },
          axisBorder: { show: false }
        }
      };
      if (type === 'donut' || type === 'pie') {
        var norm = normalizeSeries(o);
        options = Object.assign({}, base, {
          series: norm.data, labels: norm.labels,
          chart: Object.assign({}, base.chart, { type: type, height: height }),
          legend: { show: o.legend !== false, position: 'bottom', fontSize: '11px' },
          dataLabels: { enabled: true, style: { fontSize: '11px' } },
          tooltip: { theme: 'light', style: { fontSize: '11px' }, y: o.yFormatter ? { formatter: o.yFormatter } : undefined },
          xaxis: undefined, yaxis: undefined, grid: { show: false },
          stroke: { width: 1 },
          plotOptions: { pie: { donut: { labels: { show: !!o.centerLabel, name: { show: true }, value: { show: true } } } } }
        });
      } else if (type === 'radialBar') {
        var norm2 = normalizeSeries(o);
        options = Object.assign({}, base, {
          series: norm2.data, labels: norm2.labels,
          chart: Object.assign({}, base.chart, { type: 'radialBar', height: height }),
          plotOptions: { radialBar: { dataLabels: { name: { fontSize: '11px' }, value: { fontSize: '16px' } } } },
          xaxis: undefined, yaxis: undefined, grid: { show: false },
          tooltip: { theme: 'light', style: { fontSize: '11px' } }
        });
      } else if (type === 'heatmap') {
        options = Object.assign({}, base, {
          series: normalizeSeries(o),
          chart: Object.assign({}, base.chart, { type: 'heatmap', height: height }),
          plotOptions: { heatmap: { shadeIntensity: 0.5, radius: 2 } },
          stroke: { width: 1 },
          dataLabels: { enabled: false }
        });
      } else {
        var norm3 = normalizeSeries(o);
        var hasPerType = norm3.some(function (s) { return !!s.type; });
        var mixed = hasPerType || type === 'combo';
        var effType = type === 'combo' ? 'line' : type;
        var seriesColors = colors;
        if (norm3.some(function (s) { return !!s.color; })) {
          seriesColors = norm3.map(function (s, i) { return s.color || colors[i] || DEFAULT_COLORS[i % DEFAULT_COLORS.length]; });
        }
        options = Object.assign({}, base, {
          series: apexSeries(norm3),
          colors: seriesColors,
          chart: Object.assign({}, base.chart, { type: mixed ? 'line' : effType, height: height }),
          plotOptions: (type === 'bar' || norm3.some(function (s) { return s.type === 'bar'; }))
            ? { bar: { horizontal: !!o.horizontal, columnWidth: o.columnWidth || '55%', borderRadius: 2 } }
            : {}
        });
        if (mixed) {
          // Preserve an explicit per-series type on every series for combo mode.
          var defT = effType === 'line' || effType === 'area' || effType === 'bar' ? effType : 'line';
          options.series = norm3.map(function (s) {
            return { name: s.name, type: s.type || defT, data: s.data };
          });
          var widths = options.series.map(function (s) { return s.type === 'bar' ? 0 : 2; });
          options.stroke = { curve: 'smooth', width: widths };
          if (norm3.some(function (s) { return !!s.dashed; })) {
            options.stroke.dashArray = norm3.map(function (s, i) { return options.series[i].type === 'bar' ? 0 : (s.dashed ? 4 : 0); });
          }
          if (options.series.some(function (s) { return s.type === 'area'; })) {
            options.fill = {
              type: options.series.map(function (s) { return s.type === 'area' ? 'gradient' : 'solid'; }),
              gradient: { shade: 'light', type: 'vertical', opacityFrom: 0.32, opacityTo: 0, stops: [0, 95] }
            };
          }
          options.chart.type = 'line';
        }
        options.yaxis = buildYAxis(o, norm3, options.yaxis);
        // K1 additive options: distributed bars, range band, annotations.
        var distColors = o.distributed || (norm3[0] && norm3[0].distributed) || null;
        if (Array.isArray(distColors) && distColors.length && (type === 'bar' || norm3.some(function (s) { return s.type === 'bar'; }))) {
          options.plotOptions = Object.assign({}, options.plotOptions, {
            bar: Object.assign({}, options.plotOptions && options.plotOptions.bar, { distributed: true })
          });
          var cyc = distColors.slice(0, Math.max(distColors.length, (norm3[0].data || []).length));
          while (cyc.length < (norm3[0].data || []).length && colors.length) cyc.push(colors[cyc.length % colors.length]);
          options.colors = cyc.length ? cyc : colors;
        }
        var bandSeries = buildRangeBand(o);
        if (bandSeries) {
          var bandColor = bandSeries.color;
          delete bandSeries.color; delete bandSeries.opacity;
          options.series = [bandSeries].concat(options.series);
          options.colors = [bandColor].concat(options.colors || colors);
          options.fill = Object.assign({}, options.fill && typeof options.fill === 'object' ? options.fill : {}, {
            colors: [bandColor].concat(Array.isArray(options.fill && options.fill.colors) ? options.fill.colors : [])
          });
          options.chart.type = 'rangeArea';
          options.stroke = Object.assign({}, options.stroke, { width: [0].concat(Array.isArray(options.stroke && options.stroke.width) ? options.stroke.width : []) });
          // Rebuild per-series types for the band + existing series (rangeArea
          // must be first for ApexCharts mixed charts).
          if (mixed || type === 'rangeArea') {
            options.series = [bandSeries].concat(norm3.map(function (s, i) {
              return { name: s.name, type: s.type || (effType === 'area' || effType === 'line' ? effType : 'line'), data: s.data };
            }));
          }
        }
        var ann = buildAnnotations(o);
        if (ann) options.annotations = ann;
        if (o.horizontal && type === 'bar' && !mixed) {
          options.xaxis = Object.assign({}, options.xaxis, {
            categories: o.categories || undefined,
            labels: Object.assign({}, options.xaxis && options.xaxis.labels, { formatter: o.yFormatter || undefined })
          });
          options.yaxis = {
            labels: {
              style: { fontSize: '9px', colors: 'var(--text-300)' },
              formatter: function (val) {
                var s = val == null ? '' : String(val);
                return s.length > 22 ? s.slice(0, 21) + '…' : s;
              }
            }
          };
        }
      }
      escapeHtmlSinks(options, o.yFormatter);
      // Strip undefined keys ApexCharts dislikes in some builds.
      function prune(obj) {
        if (!obj || typeof obj !== 'object') return obj;
        Object.keys(obj).forEach(function (k) {
          if (obj[k] === undefined) delete obj[k];
          else if (obj[k] && typeof obj[k] === 'object') prune(obj[k]);
        });
        return obj;
      }
      prune(options);
      var annOut = buildAnnotations(o);
      if (annOut && !options.annotations) options.annotations = annOut;
      if (cancelled || !isCurrent()) return destroy;
      if (!el.isConnected || !Number.isFinite(el.clientWidth) || el.clientWidth <= 0) return destroy;
      chart = new ApexCharts(el, options);
      return chart.render().then(function () {
        if (cancelled) { try { chart.destroy(); } catch (e) { /* already gone */ } chart = null; }
        return destroy;
      });
    }

    var promise = loadApex().then(function (ApexCharts) {
      if (cancelled || !isCurrent()) return destroy;
      return renderWhenReady(ApexCharts);
    }).then(function (result) {
      // renderWhenReady resolves null when the wait was cancelled / element
      // detached; the contract still resolves to a (no-op) destroy function.
      return result || destroy;
    });
    // Early-cancel handle for callers that cannot wait for the promise to
    // resolve before cleaning up (e.g. navigating away while width is 0).
    promise.destroy = destroy;
    promise.cancel = destroy;
    return promise;
  };
})();
