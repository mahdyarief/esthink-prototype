// esthink-bi-prep.js — ESTHINK Analytics Studio “Data Preparation” (navId esthink-bi-prep).
App.page('esthink-bi-prep', async function (el) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  await App.load(['js/pages/esthink/components/dataset-upload.js', 'js/pages/esthink/components/pipeline-canvas.js']);
  var B = await App.lib('lib/biStudio.js'), W = await App.lib('lib/biWarehouse.js'), P = await App.lib('lib/biPipeline.js');
  var SH = window.__biStudio; SH.setB(B);
  return window.__pipelineCanvas.mount(el, { B: B, W: W, P: P, SH: SH });
});
