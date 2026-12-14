// esthink-bi-prep.js — ESTHINK Analytics Studio “Data Preparation” (navId esthink-bi-prep).
// Replaces HEAD StudioPlus.jsx StudioDataPrep.
App.page('esthink-bi-prep', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  return SH.mountStudioPlus(el, { _B: B }, 'prep');
});
