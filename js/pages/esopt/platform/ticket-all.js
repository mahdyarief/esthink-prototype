// Semua Tiket (Ticketing view=all) — replaces HEAD:src/screens/Ticketing.jsx (view "all").
// Shared logic: ticket-board.js. Libs: lib/api.js, lib/ticketing.js, lib/format.js, lib/esthinkAlerts.js.
App.page('ticket-all', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/ticket-board.js');
  return window.TicketBoard.mount(el, ctx, 'all');
});
