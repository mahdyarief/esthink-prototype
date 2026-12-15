// Agent Management (Telegraf) — replaces HEAD:src/screens/TelegrafManagement.jsx.
// Shared logic: ../platform/telegraf-agents.js. Libs: lib/api.js, lib/telegraf.js, lib/groups.js.
App.page('telegraf', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/telegraf-agents.js');
  return window.TelegrafAgents.mount(el, ctx);
});
