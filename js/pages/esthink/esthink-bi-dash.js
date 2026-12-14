// esthink-bi-dash.js — ESTHINK Analytics Studio "Dashboard" gallery + viewer (navId esthink-bi-dash).
// Port of BiDashboards.jsx default export; viewer/gallery logic in _bi-dash-viewer.js.
App.page('esthink-bi-dash', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  await App.load('js/pages/esthink/_bi-dash-viewer.js');
  var B = await App.lib('lib/biStudio.js');
  ctx._B = B;
  ctx._SH = window.__biStudio;
  return window.__biDashViewer.mount(el, ctx, false);
});
