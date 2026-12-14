// Building · Maintenance (bld-maintenance) — thin wrapper around the shared
// page in maint-schedule.js (navId maint-schedule), locked to the Building
// module via ctx.lockedModule. maint-schedule.js is not edited here (owned
// elsewhere); maint-schedule.js reads ctx.lockedModule.
App.page('bld-maintenance', async function (el, ctx) {
  var disposed = false;
  var innerCleanup = null;
  try {
    await App.load(['js/pages/esopt/building/maint-schedule.js']);
  } catch (e) {
    el.innerHTML = String(App.h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  if (disposed) return function () {};
  var inner = App._pages && App._pages['maint-schedule'];
  if (!inner) {
    el.innerHTML = String(App.h`<div style="padding:32px;color:var(--text-300);font-size:12px">Halaman maint-schedule tidak terdaftar.</div>`);
    return function () {};
  }
  var innerCtx = Object.assign({}, ctx || {}, { lockedModule: 'Building' });
  var res = inner(el, innerCtx);
  if (res && typeof res.then === 'function') {
    innerCleanup = await res;
    if (disposed && innerCleanup) { try { innerCleanup(); } catch (e) {} innerCleanup = null; }
  } else {
    innerCleanup = res || null;
  }
  return function cleanup() {
    disposed = true;
    if (innerCleanup) { try { innerCleanup(); } catch (e) {} innerCleanup = null; }
  };
});
