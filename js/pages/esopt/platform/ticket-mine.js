// Tugas Saya (Ticketing view=mine) — replaces HEAD:src/screens/Ticketing.jsx (view "mine").
// Shared logic: ticket-board.js. Libs: lib/api.js, lib/ticketing.js, lib/format.js, lib/esthinkAlerts.js.
App.page('ticket-mine', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/components/ticket-board.js');
  return window.TicketBoard.mount(el, ctx, 'mine');
});
