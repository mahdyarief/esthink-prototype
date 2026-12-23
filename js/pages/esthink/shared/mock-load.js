// mock-load.js — keadaan muat tiruan untuk halaman contoh (rumah tunggal).
// mockLoad('ok'|'empty'|'error', jeda) mulai memuat saat dibuat.
// watch(render): panggil render sekali setelah selesai; panggil lagi sesudah reload().
// destroy() saat halaman ditutup menghentikan pewaktu dan pemantaunya.
(function () {
  'use strict';
  function mockLoad(mode, delay) {
    var state = 'loading', timer = null, poll = null;
    function stopWatch() { clearInterval(poll); poll = null; }
    function reload() {
      state = 'loading';
      clearTimeout(timer);
      timer = setTimeout(function () { state = mode === 'error' ? 'error' : mode === 'empty' ? 'empty' : 'ready'; }, delay || 650);
    }
    reload();
    return {
      isLoading: function () { return state === 'loading'; },
      isError: function () { return state === 'error'; },
      isReady: function () { return state === 'ready'; },
      reload: reload,
      watch: function (render) {
        stopWatch();
        poll = setInterval(function () { if (state !== 'loading') { stopWatch(); render(); } }, 100);
      },
      destroy: function () { clearTimeout(timer); stopWatch(); }
    };
  }
  window.EsthinkMock = { mockLoad: mockLoad };
})();
