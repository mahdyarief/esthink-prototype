// Healthcare Wallboard — replaces HEAD:src/screens/NOCWallboard.jsx (LegacyWallboard, module "healthcare").
// Shared logic: wallboard-industry.js. Libs: lib/api.js, lib/telegraf.js, lib/coldchain.js,
// lib/machines.js, lib/hcAssets.js, lib/hcOps.js, lib/bldSystems.js, lib/bldMonitor.js,
// lib/locationHierarchy.js, lib/mfgOee.js.
App.page('noc-hc', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/wallboard-industry.js');
  return window.WallboardIndustry.mount(el, ctx);
});
