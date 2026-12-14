// esthink-pinned.js — ESTHINK Intelligence pinned dashboard (navId esthink-pinned).
// Port of BiDashboards.jsx PinnedDashboard; viewer logic in _bi-dash-viewer.js (intel mode).
App.page('esthink-pinned', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  await App.load('js/pages/esthink/_bi-dash-viewer.js');
  var B = await App.lib('lib/biStudio.js');
  ctx._B = B;
  ctx._SH = window.__biStudio;
  return window.__biDashViewer.mount(el, ctx, true);
});
