// IT Infrastructure Wallboard — replaces HEAD:src/screens/NOCWallboard.jsx (module "it", OpsWallboard IT view).
// Shared logic: wallboard-ops.js. Libs: lib/api.js, lib/finance.js, lib/downtime.js, lib/periode.js,
// lib/telegraf.js, lib/coldchain.js, lib/trips.js, lib/documents.js, lib/integrationHealth.js.
App.page('noc-it', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/wallboard-ops.js');
  return window.WallboardOps.mount(el, ctx);
});
