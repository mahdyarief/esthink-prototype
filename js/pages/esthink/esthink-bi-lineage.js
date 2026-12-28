// esthink-bi-lineage.js — ESTHINK Analytics Studio “Lineage Explorer” (navId esthink-bi-lineage).
// Replaces HEAD StudioPlus.jsx StudioLineage.
App.page('esthink-bi-lineage', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  return window.__biStudio.mountLineage(el, B);
});
