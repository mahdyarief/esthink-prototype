// Sedang Dikerjakan (Ticketing view=progress) — replaces HEAD:src/screens/Ticketing.jsx (view "progress").
// Shared logic: _ticket-board.js. Libs: lib/api.js, lib/ticketing.js, lib/format.js, lib/esthinkAlerts.js.
App.page('ticket-progress', async function (el, ctx) {
  await App.load('js/pages/esopt/platform/_ticket-board.js');
  return window.TicketBoard.mount(el, ctx, 'progress');
});
