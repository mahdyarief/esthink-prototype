// esthink-bi-explore.js — ESTHINK Analytics Studio “Explore” (navId esthink-bi-explore).
// Replaces HEAD StudioPlus.jsx StudioExplore.
App.page('esthink-bi-explore', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  return SH.mountStudioPlus(el, { _B: B }, 'explore');
});
