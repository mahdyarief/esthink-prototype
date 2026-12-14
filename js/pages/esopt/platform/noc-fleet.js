// Fleet & Vehicle Wallboard — replaces HEAD:src/screens/NOCWallboard.jsx (module "fleet", OpsWallboard Fleet view).
// Shared logic: _wallboard-ops.js. Libs: lib/api.js, lib/finance.js, lib/downtime.js, lib/periode.js,
// lib/telegraf.js, lib/coldchain.js, lib/trips.js, lib/documents.js, lib/integrationHealth.js.
App.page('noc-fleet', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/_wallboard-ops.js');
  return window.WallboardOps.mount(el, ctx);
});
