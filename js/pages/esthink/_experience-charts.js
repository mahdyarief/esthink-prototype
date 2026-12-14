// _experience-charts.js — experience charts helper: Recharts ComposedChart port (mixed bar+line, dual axis, dashed line).
// App.ui.chart only does single-type charts, so Experience's two ComposedCharts need this.
// Loads local ApexCharts (same vendor file) via App.load; no network. Returns destroy fn.
(function () {
  'use strict';
  var loading = null;
  function loadApex() {
    if (window.ApexCharts) return Promise.resolve(window.ApexCharts);
    if (loading) return loading;
    loading = App.load('assets/vendor/apexcharts/apexcharts.min.js').then(function () {
      if (!window.ApexCharts) throw new Error('ApexCharts loaded but window.ApexCharts is missing');
      return window.ApexCharts;
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  // opts: {height, categories, bar:{name,data,color}, line:{name,data,color,dashed,width}, line2:{name,data,color,dashed,width}, yLeft:{min,max,ticks}, legend:false}
  window.__experienceChart = function (el, o) {
    if (!el) return Promise.reject(new Error('E3 chart: element required'));
    return loadApex().then(function (ApexCharts) {
      el.innerHTML = '';
      var series = [], colors = [];
      if (o.bar) { series.push({ name: o.bar.name, type: 'bar', data: o.bar.data }); colors.push(o.bar.color); }
      if (o.line) { series.push({ name: o.line.name, type: 'line', data: o.line.data }); colors.push(o.line.color); }
      if (o.line2) { series.push({ name: o.line2.name, type: 'line', data: o.line2.data }); colors.push(o.line2.color); }
      var yaxis = [];
      if (o.bar && o.line) {
        // left axis = line series (CSAT 0-5), right axis = bar series (Respons)
        yaxis = [
          { min: o.yLeft && o.yLeft.min, max: o.yLeft && o.yLeft.max, tickAmount: o.yLeft && o.yLeft.tickAmount,
            labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } },
          { opposite: true, labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } }
        ];
      } else if (o.line && o.line2) {
        yaxis = [
          { min: o.yLeft && o.yLeft.min, max: o.yLeft && o.yLeft.max, tickAmount: o.yLeft && o.yLeft.tickAmount,
            labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } },
          { opposite: true, labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } }
        ];
      } else {
        yaxis = [{ labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } }];
      }
      var opts = {
        chart: { type: 'line', height: o.height || 200, fontFamily: 'var(--font-body)', foreColor: 'var(--text-300)',
          toolbar: { show: false }, background: 'transparent', animations: { enabled: false }, zoom: { enabled: false } },
        colors: colors,
        series: series,
        grid: { borderColor: 'var(--border-dim)', strokeDashArray: 3 },
        tooltip: { theme: 'light', style: { fontSize: '11px' } },
        legend: { show: !!o.legend, fontSize: '10.5px', position: 'bottom' },
        stroke: { width: [0, 2.4, 2.2].slice(0, series.length).map(function (w, i) { return i === 0 && o.bar ? 0 : w || 2; }), curve: 'smooth',
          dashArray: series.map(function (s, i) {
            if (i === 0 && o.bar) return 0;
            var src = [o.bar, o.line, o.line2][i];
            return src && src.dashed ? 4 : 0;
          }) },
        markers: { size: [0, 3, 3].slice(0, series.length).map(function (s, i) { return i === 0 && o.bar ? 0 : s || 3; }),
          colors: colors, strokeWidth: 0 },
        fill: { type: 'solid', opacity: 1 },
        plotOptions: { bar: { columnWidth: '40%', borderRadius: 2 } },
        xaxis: { categories: o.categories, labels: { style: { fontSize: '9px', colors: 'var(--text-300)', fontFamily: 'var(--font-mono)' } },
          axisBorder: { show: false }, axisTicks: { show: false } },
        yaxis: yaxis
      };
      if (o.bar && o.line) {
        // Map bar->right axis (index 1), line->left axis (index 0)
        opts.series = [
          { name: o.bar.name, type: 'bar', data: o.bar.data },
          { name: o.line.name, type: 'line', data: o.line.data }
        ];
        opts.colors = [o.bar.color, o.line.color];
        opts.stroke.width = [0, 2.4];
        opts.stroke.dashArray = [0, 0];
        opts.markers = { size: [0, 3], colors: [o.bar.color, o.line.color], strokeWidth: 0 };
        // ApexCharts assigns series i to yaxis i; use dataPointSelection-safe approach:
        // swap yaxis order so index0=left(line range) is wrong for bar. Instead:
        opts.yaxis = [
          { seriesName: o.bar.name, opposite: true, labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } },
          { seriesName: o.line.name, min: o.yLeft.min, max: o.yLeft.max, tickAmount: o.yLeft.tickAmount,
            labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } }
        ];
        opts.chart.type = 'line';
      }
      var chart = new ApexCharts(el, opts);
      return chart.render().then(function () {
        return function destroy() { try { chart.destroy(); } catch (e) {} };
      });
    });
  };
})();
