// Antrian Group (Ticketing view=group) — replaces HEAD:src/screens/Ticketing.jsx (view "group").
// Shared logic: ticket-board.js. Libs: lib/api.js, lib/ticketing.js, lib/format.js, lib/esthinkAlerts.js.
App.page('ticket-group', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/ticket-board.js');
  return window.TicketBoard.mount(el, ctx, 'group');
});
