// esthink-bi-pipeline.js — ESTHINK Analytics Studio “Pipeline Monitor” (navId esthink-bi-pipeline).
// Replaces HEAD StudioPlus.jsx StudioPipelineMonitor.
App.page('esthink-bi-pipeline', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  return SH.mountStudioPlus(el, { _B: B }, 'pipeline');
});
