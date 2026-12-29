// esthink-bi-pipeline.js — ESTHINK Analytics Studio “Pipeline Monitor” (navId esthink-bi-pipeline).
App.page('esthink-bi-pipeline', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  await App.load('js/pages/esthink/components/pipeline-monitor.js');
  var B = await App.lib('lib/biStudio.js');
  var P = await App.lib('lib/biPipeline.js');
  window.__biStudio.setB(B);
  return window.__pipelineMonitor.mount(el, { _B: B, _P: P, params: (ctx && ctx.params) || {} });
});
