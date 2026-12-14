// _lumora-queue-trend-chart.js — grouped bar chart with a dashed threshold line.
// App.ui.chart has no reference-line support, so the Queue Monitor trend chart uses this.
// Uses the local ApexCharts vendor file (no network) and returns a destroy function.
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
  // opts: { height, categories, series:[{name,data,color}], threshold, thresholdLabel, unit }
  function lumoraQueueTrendChart(el, o) {
    if (!el) return Promise.reject(new Error('queue trend chart: element required'));
    return loadApex().then(function (ApexCharts) {
      el.innerHTML = '';
      var list = o.series || [];
      var opts = {
        chart: { type: 'bar', height: o.height || 170, fontFamily: 'var(--font-body)', foreColor: 'var(--text-300)',
          toolbar: { show: false }, background: 'transparent', animations: { enabled: false } },
        series: list.map(function (s) { return { name: s.name, data: s.data }; }),
        colors: list.map(function (s) { return s.color; }),
        grid: { borderColor: 'var(--border-dim)', strokeDashArray: 3 },
        tooltip: { theme: 'light', style: { fontSize: '11px' } },
        legend: { show: false },
        dataLabels: { enabled: false },
        plotOptions: { bar: { columnWidth: '55%', borderRadius: 2 } },
        xaxis: { categories: o.categories || [], labels: { style: { fontSize: '9px', colors: 'var(--text-300)', fontFamily: 'var(--font-mono)' } },
          axisBorder: { show: false }, axisTicks: { show: false } },
        yaxis: { labels: { style: { fontSize: '9px', colors: 'var(--text-300)' } }, axisBorder: { show: false } }
      };
      if (o.threshold != null) {
        opts.annotations = {
          yaxis: [{
            y: o.threshold,
            borderColor: 'var(--down)',
            strokeDashArray: 4,
            label: { text: o.thresholdLabel || 'Threshold', style: { color: 'var(--down)', fontSize: '9px', background: 'transparent' } }
          }]
        };
      }
      var chart = new ApexCharts(el, opts);
      return chart.render().then(function () {
        return function destroy() { try { chart.destroy(); } catch (e) {} };
      });
    });
  }
  window.App = window.App || {};
  App.lumoraQueueTrendChart = lumoraQueueTrendChart;
})();
