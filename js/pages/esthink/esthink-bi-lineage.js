// esthink-bi-lineage.js — ESTHINK Analytics Studio “Lineage Explorer” (navId esthink-bi-lineage).
// Replaces HEAD StudioPlus.jsx StudioLineage.
App.page('esthink-bi-lineage', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  return SH.mountStudioPlus(el, { _B: B }, 'lineage');
});
