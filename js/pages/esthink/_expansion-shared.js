// _expansion-shared.js — shared plain-JS helpers for the expansion and Phase 2 pages.
// Ports _shared.jsx useMockLoad and bi/_ui.jsx OpenInStudio; chart tracking for App.ui.chart.
(function () {
  'use strict';
  var App = window.App, h = App.h;

  function mockLoad(mode, delay) {
    var st = { state: 'loading', timer: null };
    function reload() {
      st.state = 'loading';
      if (st.timer) clearTimeout(st.timer);
      st.timer = setTimeout(function () { st.state = mode === 'error' ? 'error' : mode === 'empty' ? 'empty' : 'ready'; }, delay || 650);
    }
    reload();
    return {
      isLoading: function () { return st.state === 'loading'; },
      isError: function () { return st.state === 'error'; },
      isReady: function () { return st.state === 'ready'; },
      reload: reload,
      destroy: function () { if (st.timer) clearTimeout(st.timer); }
    };
  }

  function studioButton(tpl) {
    return h`<button type="button" class="btn-sm-outline" data-action="expansion-open-studio" data-tpl="${tpl}" title="Buka versi yang bisa disalin dan diubah sendiri di Analytics Studio">${App.icon('LayoutDashboard', 13)} Buka di Studio</button>`;
  }

  // Returns the tpl when the click targets an OpenInStudio button, else null.
  function studioTpl(e) {
    if (!e.target.closest) return null;
    var b = e.target.closest('[data-action="expansion-open-studio"]');
    return b ? b.getAttribute('data-tpl') : null;
  }

  function mountChart(trackers, el, opts, isDisposed) {
    if (!el) return;
    App.ui.chart(el, opts).then(function (d) {
      if (isDisposed()) { try { d(); } catch (e) { /* gone */ } return; }
      trackers.push(d);
    }).catch(function () { /* chart failed; page text still readable */ });
  }

  function destroyCharts(trackers) {
    trackers.forEach(function (d) { try { d(); } catch (e) { /* gone */ } });
    trackers.length = 0;
  }

  window.ExpansionShared = {
    mockLoad: mockLoad,
    studioButton: studioButton,
    studioTpl: studioTpl,
    mountChart: mountChart,
    destroyCharts: destroyCharts
  };
})();
