// Port of BiLineage.jsx default export; lineage explorer in shared/bi-studio.js (mountLineage).
App.page('esthink-bi-lineage', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  return window.__biStudio.mountLineage(el, B);
});
