// ESTHINK fase 2 — mesin pemutaran otomatis (autoplay) untuk panduan demo.
// Modul side-effect: menetapkan window.ETPlayback, dimuat sebelum
// js/demo/runtime.js (lihat js/core/main.js). Kontrak:
//   ETPlayback.run(recipe, signal, onTarget, isMatched)
//     -> Promise<string observed> hanya selesai bila isMatched() true DAN
//        recipe.read() truthy. Abort menolak dengan AbortError. Timeout
//        total dibatasi (RUN_TIMEOUT_MS) dan selalu terpenuhi.
//     -> onTarget(element) dipanggil sebelum aksi untuk sorotan panduan.
// Resep langkah (dari berkas actions): { expect, act(a), read() }.
//   a.click(css), a.fill(css,string), a.change(css,string),
//   a.select(css,stringValueOrNumericIndex), a.file(css,File),
//   a.wait(css) dan a.signal. Semua helper melakukan query segar dan
//   memilih kecocokan pertama yang terlihat dan aktif, kecuali file()
//   yang mengambil kecocokan pertama apa pun (input berkas sering
//   tersembunyi di dalam label). Setiap subaksi dijedahi mengikuti
//   window.ETDemo.delay / 4, dibatasi 500 ms.
// Selama act, unduhan programatik dicegah (termasuk jangkar detached),
// window.open ditekan, dan nama+ukuran unduhan yang dicegah ditulis ke
// window.ETDemo.preview serta dilampirkan pada string hasil. Interceptor
// hanya terpasang selama run dan selalu dilepas setelahnya.
// Keberhasilan tidak pernah disintesis: run menolak bila read() tetap
// falsy, elemen tidak ditemukan, atau aksi kehabisan waktu.
(function () {
  "use strict";

  var RUN_TIMEOUT_MS = 20000;
  var ELEMENT_TIMEOUT_MS = 5000;
  var POLL_MS = 50;
  var READ_POLL_MS = 100;
  var MAX_FRESH_ATTEMPTS = 3;

  function abortError() {
    var msg = "Pemutaran dibatalkan.";
    try {
      if (typeof DOMException === "function") return new DOMException(msg, "AbortError");
    } catch (e) {}
    var err = new Error(msg);
    err.name = "AbortError";
    return err;
  }

  function timeoutError() {
    var err = new Error(
      "Waktu tunggu pemutaran habis (" + Math.round(RUN_TIMEOUT_MS / 1000) +
      " detik). Langkah tidak dinyatakan berhasil; hasil teramati tidak cukup."
    );
    err.name = "TimeoutError";
    return err;
  }

  function fail(message) {
    var err = new Error("Pemutaran: " + message);
    return err;
  }

  // --- window.ETDemo.preview (dimiliki runtime, ditulis playback) --------
  function demoObject() {
    try {
      if (!window.ETDemo || typeof window.ETDemo !== "object") window.ETDemo = {};
    } catch (e) {
      try { window.ETDemo = {}; } catch (e2) { return null; }
    }
    return window.ETDemo;
  }

  function setPreview(text) {
    var demo = demoObject();
    if (!demo) return;
    try {
      demo.preview = text;
      if (demo.preview === text) return;
    } catch (e) {}
    try {
      Object.defineProperty(demo, "preview", {
        value: text, writable: true, configurable: true, enumerable: true,
      });
    } catch (e) {}
  }

  function delayNow() {
    try {
      var d = window.ETDemo && window.ETDemo.delay;
      if (typeof d === "number" && isFinite(d) && d > 0) return d;
    } catch (e) {}
    return 2400;
  }

  function formatBytes(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function dataUriSize(href) {
    var comma = href.indexOf(",");
    if (comma < 0) return null;
    var meta = href.slice(0, comma);
    var data = href.slice(comma + 1);
    try {
      if (/;base64$/i.test(meta) || /;base64;/i.test(meta)) {
        var clean = data.replace(/[^A-Za-z0-9+/=]/g, "");
        var pad = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
        return Math.max(0, Math.floor((clean.length * 3) / 4) - pad);
      }
      return decodeURIComponent(data).length;
    } catch (e) {
      return data.length;
    }
  }

  // --- Penjaga unduhan/popup (hanya selama run) ---------------------------
  function anchorFilename(a) {
    var dl = "";
    try { dl = a.download || a.getAttribute("download") || ""; } catch (e) {}
    if (dl) return dl;
    var href = "";
    try { href = a.href || ""; } catch (e) {}
    try {
      var u = new URL(href, location.href);
      var parts = u.pathname.split("/").filter(Boolean);
      if (parts.length) return decodeURIComponent(parts[parts.length - 1]);
    } catch (e) {}
    return "unduhan";
  }

  function shouldCaptureAnchor(a) {
    if (!a || a.tagName !== "A") return false;
    try {
      if (a.getAttribute("download") !== null || a.download) return true;
    } catch (e) {}
    var href = "";
    try { href = a.href || a.getAttribute("href") || ""; } catch (e) {}
    if (/^(blob:|data:)/i.test(href)) return true;
    try {
      if (a.target && String(a.target).toLowerCase() === "_blank") return true;
    } catch (e) {}
    try {
      var u = new URL(href, location.href);
      if ((u.protocol === "http:" || u.protocol === "https:") && u.origin !== location.origin) return true;
    } catch (e) {}
    return false;
  }

  function sameDownload(a, b) {
    if (!a || !b || a.name !== b.name) return false;
    // Ukuran belum diketahui dianggap sama dengan berkas bernama sama;
    // ukuran yang berbeda tetap dihitung unduhan yang berbeda.
    if (a.size === null || a.size === undefined || b.size === null || b.size === undefined) return true;
    return a.size === b.size;
  }

  function uniqueDownloads(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var found = null;
      for (var j = 0; j < out.length; j++) {
        if (sameDownload(out[j], d)) { found = out[j]; break; }
      }
      if (found) {
        if ((found.size === null || found.size === undefined) &&
            d.size !== null && d.size !== undefined) found.size = d.size;
      } else {
        out.push({ name: d.name, size: d.size });
      }
    }
    return out;
  }

  function previewText(state) {
    var downloads = uniqueDownloads(state.downloads);
    if (!downloads.length) return "";
    var parts = downloads.map(function (d) {
      return d.size === null || d.size === undefined
        ? d.name + " (ukuran tidak diketahui)"
        : d.name + " (" + formatBytes(d.size) + " byte)";
    });
    return "Unduhan dicegah selama pemutaran: " + parts.join("; ") + ".";
  }

  function recordDownload(state, a) {
    var name = anchorFilename(a);
    var size = null;
    var href = "";
    try { href = a.href || ""; } catch (e) {}
    var blob = null;
    try { blob = state.blobs.get(href); } catch (e) {}
    if (blob && typeof blob.size === "number") size = blob.size;
    else if (/^data:/i.test(href)) size = dataUriSize(href);
    var rec = { name: name, size: size };
    // Satu klik dapat tercatat dua kali (prototipe + listener dokumen).
    // Berkas dan ukuran yang sama hanya dicatat sekali dalam pratinjau.
    for (var i = 0; i < state.downloads.length; i++) {
      if (sameDownload(state.downloads[i], rec)) {
        if ((state.downloads[i].size === null || state.downloads[i].size === undefined) &&
            size !== null && size !== undefined) state.downloads[i].size = size;
        setPreview(previewText(state));
        return;
      }
    }
    state.downloads.push(rec);
    setPreview(previewText(state));
    if (size === null && /^blob:/i.test(href) && typeof fetch === "function") {
      // Ukuran blob yang dibuat sebelum run: coba ambil sekali, tanpa
      // memblok aksi. Kegagalan dibiarkan sebagai ukuran tidak diketahui.
      try {
        fetch(href).then(function (r) { return r.blob(); }).then(function (b) {
          if (state.active && b && typeof b.size === "number") {
            rec.size = b.size;
            setPreview(previewText(state));
          }
        }).catch(function () {});
      } catch (e) {}
    }
  }

  // Ganti metode sementara, lalu kembalikan keadaan semula persis:
  // bila metode semula diwariskan (mis. click pada prototipe jangkar),
  // hapus salinan sendiri dari objek; jangan sisakan kunci sendiri.
  // Bila objek sudah diubah pihak lain selama run, jangan timpa lagi.
  function swapTemporary(obj, key, fn) {
    var desc = null;
    var hadOwn = false;
    try { desc = Object.getOwnPropertyDescriptor(obj, key); hadOwn = !!desc; } catch (e) {}
    try { obj[key] = fn; } catch (e) { return null; }
    return function () {
      try {
        if (obj[key] !== fn) return;
        if (!hadOwn) { try { delete obj[key]; } catch (e) {} return; }
        if (desc && "value" in desc) {
          try { Object.defineProperty(obj, key, desc); } catch (e) {
            try { obj[key] = desc.value; } catch (e2) {}
          }
        } else {
          try { obj[key] = desc ? desc.value : undefined; } catch (e) {}
        }
      } catch (e) {}
    };
  }

  function installGuards(state) {
    var restores = [];
    function addRestore(fn) { if (fn) restores.push(fn); }

    // Jangkar detached tidak melewati listener dokumen, jadi click()
    // pada prototipe dicegat langsung (pola unduhan halaman:
    // createElement('a') -> href blob -> download -> click()).
    try {
      var proto = window.HTMLAnchorElement && HTMLAnchorElement.prototype;
      var origClick = proto && proto.click;
      if (proto && typeof origClick === "function") {
        addRestore(swapTemporary(proto, "click", function () {
          if (shouldCaptureAnchor(this)) { recordDownload(state, this); return; }
          return origClick.apply(this, arguments);
        }));
      }
    } catch (e) {}

    // Jangkar terpasang yang diklik lewat dispatchEvent melewati
    // prototipe; tangkap pada capture dokumen tanpa stopPropagation
    // agar handler halaman (termasuk et:success) tetap berjalan.
    var onDocClick = function (e) {
      var t = e.target;
      var a = t && t.closest ? t.closest("a") : null;
      if (a && shouldCaptureAnchor(a)) {
        recordDownload(state, a);
        e.preventDefault();
      }
    };
    try {
      document.addEventListener("click", onDocClick, true);
      restores.push(function () {
        try { document.removeEventListener("click", onDocClick, true); } catch (e) {}
      });
    } catch (e) {}

    try {
      var origOpen = window.open;
      if (typeof origOpen === "function") {
        addRestore(swapTemporary(window, "open", function () { return null; }));
      }
    } catch (e) {}

    // Peta URL blob -> Blob/size agar ukuran unduhan dapat dilaporkan.
    try {
      var origCreate = URL.createObjectURL;
      if (typeof origCreate === "function") {
        addRestore(swapTemporary(URL, "createObjectURL", function (obj) {
          var url = origCreate.apply(URL, arguments);
          try {
            if (obj && typeof obj === "object" && typeof obj.size === "number") {
              state.blobs.set(url, obj);
            }
          } catch (e) {}
          return url;
        }));
        restores.push(function () { try { state.blobs.clear(); } catch (e) {} });
      }
    } catch (e) {}

    state.restoreGuards = function () {
      state.active = false;
      for (var i = restores.length - 1; i >= 0; i--) {
        try { restores[i](); } catch (e) {}
      }
    };
  }

  // --- Pencarian elemen segar --------------------------------------------
  function isVisible(el) {
    if (!el) return false;
    try {
      var st = window.getComputedStyle(el);
      if (st && (st.display === "none" || st.visibility === "hidden")) return false;
    } catch (e) {}
    try {
      var rects = el.getClientRects && el.getClientRects();
      if (!rects || !rects.length) return false;
      var r = rects[0];
      if (!r.width && !r.height) return false;
    } catch (e) {}
    return true;
  }

  function isEnabled(el) {
    if (!el) return false;
    try {
      if ("disabled" in el && el.disabled) return false;
    } catch (e) {}
    try {
      if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return false;
    } catch (e) {}
    try {
      if (el.closest && el.closest("fieldset[disabled]")) return false;
    } catch (e) {}
    return true;
  }

  function queryAll(css) {
    if (typeof css !== "string" || !css.trim()) {
      throw fail("selector kosong; aksi membutuhkan selector CSS.");
    }
    try {
      return Array.prototype.slice.call(document.querySelectorAll(css));
    } catch (e) {
      throw fail("selector CSS tidak valid: " + css);
    }
  }

  function findFirst(css, fileInputOnly) {
    var all = queryAll(css);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (fileInputOnly) {
        if (el && el.isConnected) return el;
      } else if (el && el.isConnected && isVisible(el) && isEnabled(el)) {
        return el;
      }
    }
    return null;
  }

  function setNativeValue(el, value) {
    var proto = el.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement && HTMLTextAreaElement.prototype
      : window.HTMLInputElement && HTMLInputElement.prototype;
    var desc = null;
    try { desc = proto && Object.getOwnPropertyDescriptor(proto, "value"); } catch (e) {}
    if (desc && typeof desc.set === "function") desc.set.call(el, value);
    else el.value = value;
  }

  function fire(el, type) {
    var ev;
    if (type === "input" && typeof InputEvent === "function") {
      try { ev = new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText" }); }
      catch (e) { ev = null; }
    }
    if (!ev) {
      try { ev = new Event(type, { bubbles: true, cancelable: true }); }
      catch (e) {
        ev = document.createEvent("Event");
        ev.initEvent(type, true, true);
      }
    }
    el.dispatchEvent(ev);
  }

  // --- Mesin run ------------------------------------------------------------
  var activeRun = false;

  async function run(recipe, signal, onTarget, isMatched) {
    if (activeRun) throw fail("pemutaran lain sedang berjalan; langkah ini tidak dijalankan.");
    if (!recipe || typeof recipe.act !== "function" || typeof recipe.read !== "function") {
      throw fail("resep langkah tidak valid; membutuhkan act(a) dan read().");
    }
    if (signal && signal.aborted) throw abortError();

    activeRun = true;
    var state = {
      active: true,
      downloads: [],
      blobs: new Map(),
      restoreGuards: null,
    };
    setPreview("");

    var controller = null;
    try { controller = new AbortController(); } catch (e) { controller = null; }
    var timedOut = false;
    var stopReject = null;
    var stopPromise = new Promise(function (_, reject) { stopReject = reject; });
    stopPromise.catch(function () {}); // race utama menanganinya saat relevan
    var onExternalAbort = function () {
      if (controller) { try { controller.abort(); } catch (e) {} }
      if (stopReject) stopReject(abortError());
    };
    var onInternalAbort = function () {
      if (stopReject) stopReject(timedOut ? timeoutError() : abortError());
    };
    var runSignal = controller ? controller.signal : signal;
    if (signal && typeof signal.addEventListener === "function") {
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }
    if (runSignal && typeof runSignal.addEventListener === "function") {
      runSignal.addEventListener("abort", onInternalAbort, { once: true });
    }
    var deadline = Date.now() + RUN_TIMEOUT_MS;
    var timer = setTimeout(function () {
      timedOut = true;
      if (controller) { try { controller.abort(); } catch (e) {} }
      if (stopReject) stopReject(timeoutError());
    }, RUN_TIMEOUT_MS);
    if (runSignal && typeof runSignal.removeEventListener !== "function" && timer && timer.unref) {
      try { timer.unref(); } catch (e) {}
    }

    function checkStop() {
      if (timedOut) throw timeoutError();
      if (signal && signal.aborted) throw abortError();
      if (runSignal && runSignal.aborted) throw abortError();
    }

    function sleep(ms) {
      return new Promise(function (resolve, reject) {
        if (ms <= 0) { resolve(); return; }
        var t = setTimeout(function () { cleanup(); resolve(); }, ms);
        function onAbort() {
          clearTimeout(t);
          cleanup();
          reject(timedOut ? timeoutError() : abortError());
        }
        function cleanup() {
          if (runSignal && typeof runSignal.removeEventListener === "function") {
            try { runSignal.removeEventListener("abort", onAbort); } catch (e) {}
          }
        }
        if (runSignal && typeof runSignal.addEventListener === "function") {
          if (runSignal.aborted) { onAbort(); return; }
          runSignal.addEventListener("abort", onAbort, { once: true });
        }
      });
    }

    async function pace() {
      checkStop();
      var ms = Math.min(delayNow() / 4, 500);
      if (ms > 0) await sleep(ms);
      checkStop();
    }

    async function waitFor(css, fileInputOnly) {
      var until = Math.min(Date.now() + ELEMENT_TIMEOUT_MS, deadline);
      for (;;) {
        checkStop();
        var el = findFirst(css, fileInputOnly);
        if (el) return el;
        if (Date.now() >= until) {
          if (timedOut || Date.now() >= deadline) throw timeoutError();
          throw fail(
            "elemen tidak ditemukan, tidak terlihat, atau tidak aktif: " + css +
            ". Langkah dibatalkan tanpa klaim berhasil."
          );
        }
        await sleep(POLL_MS);
      }
    }

    function callOnTarget(el) {
      if (typeof onTarget !== "function" || !el) return;
      try { onTarget(el); } catch (e) {}
    }

    function stillValid(el, fileInputOnly) {
      if (!el || !el.isConnected) return false;
      if (fileInputOnly) return true;
      return isVisible(el) && isEnabled(el);
    }

    // Ambil elemen segar, sorot, jeda, lalu pastikan node belum diganti
    // render ulang. Node basi diambil segar sampai batas percobaan.
    async function freshTarget(css, fileInputOnly) {
      ensureOpen();
      for (var attempt = 0; attempt < MAX_FRESH_ATTEMPTS; attempt++) {
        var el = await waitFor(css, fileInputOnly);
        callOnTarget(el);
        await pace();
        if (stillValid(el, fileInputOnly)) return el;
      }
      throw fail("elemen terus berubah saat dirender ulang (node basi): " + css);
    }

    var apiClosed = false;
    function ensureOpen() {
      if (apiClosed) throw fail("helper aksi hanya boleh dipakai selama act pemutaran.");
      checkStop();
    }

    var api = {
      signal: runSignal || signal,
      click: async function (css) {
        ensureOpen();
        var el = await freshTarget(css, false);
        checkStop();
        if (typeof el.click === "function") el.click();
        else fire(el, "click");
        return el;
      },
      fill: async function (css, value) {
        ensureOpen();
        var el = await freshTarget(css, false);
        assertFillable(el, css);
        checkStop();
        setNativeValue(el, value == null ? "" : String(value));
        fire(el, "input");
        return el;
      },
      change: async function (css, value) {
        ensureOpen();
        var el = await freshTarget(css, false);
        assertFillable(el, css);
        checkStop();
        setNativeValue(el, value == null ? "" : String(value));
        fire(el, "input");
        fire(el, "change");
        return el;
      },
      select: async function (css, valueOrIndex) {
        ensureOpen();
        var el = await freshTarget(css, false);
        if (!el || el.tagName !== "SELECT") {
          throw fail("elemen bukan <select>: " + css);
        }
        var picked = pickOption(el, valueOrIndex, css);
        checkStop();
        if (picked && typeof picked === "object") el.value = picked.value;
        fire(el, "input");
        fire(el, "change");
        return el;
      },
      file: async function (css, file) {
        ensureOpen();
        if (!file || typeof file !== "object" || typeof file.name !== "string" || typeof file.size !== "number") {
          throw fail("a.file membutuhkan objek File (name dan size).");
        }
        var el = await freshTarget(css, true);
        if (!el || el.tagName !== "INPUT" || String(el.type || "").toLowerCase() !== "file") {
          throw fail("elemen bukan input berkas: " + css);
        }
        checkStop();
        if (typeof DataTransfer !== "function") {
          throw fail("browser tidak menyediakan DataTransfer untuk menetapkan berkas.");
        }
        var dt = new DataTransfer();
        dt.items.add(file);
        el.files = dt.files;
        fire(el, "input");
        fire(el, "change");
        return el;
      },
      wait: async function (css) {
        ensureOpen();
        var el = await waitFor(css, false);
        callOnTarget(el);
        checkStop();
        return el;
      },
    };

    function assertFillable(el, css) {
      if (!el) throw fail("elemen tidak ditemukan: " + css);
      var tag = el.tagName;
      if (tag === "TEXTAREA") return;
      if (tag !== "INPUT") {
        throw fail("a.fill/a.change hanya untuk <input> atau <textarea>: " + css);
      }
      var type = String(el.type || "text").toLowerCase();
      var blocked = ["file", "checkbox", "radio", "button", "submit", "reset", "hidden", "image"];
      if (blocked.indexOf(type) >= 0) {
        throw fail("tipe input tidak dapat diisi teks (" + type + "): " + css);
      }
    }

    function pickOption(selectEl, valueOrIndex, css) {
      var options = Array.prototype.slice.call(selectEl.options || []);
      if (typeof valueOrIndex === "number") {
        if (!isFinite(valueOrIndex) || Math.floor(valueOrIndex) !== valueOrIndex ||
            valueOrIndex < 0 || valueOrIndex >= options.length) {
          throw fail("indeks pilihan di luar rentang untuk: " + css);
        }
        selectEl.selectedIndex = valueOrIndex;
        return options[valueOrIndex];
      }
      var wanted = String(valueOrIndex == null ? "" : valueOrIndex);
      var i, opt;
      for (i = 0; i < options.length; i++) {
        if (String(options[i].value) === wanted) {
          selectEl.selectedIndex = i;
          return options[i];
        }
      }
      for (i = 0; i < options.length; i++) {
        opt = options[i];
        var label = String(opt.label || opt.textContent || "").trim();
        if (label === wanted) {
          selectEl.selectedIndex = i;
          return opt;
        }
      }
      throw fail("pilihan tidak ditemukan pada <select>: " + css + " = " + wanted);
    }

    installGuards(state);

    try {
      checkStop();
      var actPromise = Promise.resolve().then(function () { return recipe.act(api); });
      actPromise.catch(function () {}); // bila balapan kalah, jangan bocorkan
      await Promise.race([actPromise, stopPromise]);
      apiClosed = true;
      checkStop();

      // Selesai hanya bila isMatched() true DAN read() truthy. Keduanya
      // diperiksa ulang tiap polling; read() yang melempar saat DOM belum
      // siap dianggap belum selesai, bukan berhasil.
      for (;;) {
        checkStop();
        var matched = false;
        try { matched = typeof isMatched === "function" ? !!isMatched() : !!isMatched; }
        catch (e) { matched = false; }
        var observed = "";
        try {
          var raw = recipe.read();
          if (raw) observed = String(raw).trim();
        } catch (e) {
          observed = "";
        }
        if (matched && observed) {
          var preview = previewText(state);
          // Aksi unduhan sudah menyertakan pratinjau dalam read();
          // jangan lampirkan lagi bila observed sudah memuatnya.
          var already = !!preview && (
            observed.indexOf(preview) >= 0 ||
            observed.indexOf("Unduhan dicegah selama pemutaran:") >= 0
          );
          return preview && !already ? observed + " " + preview : observed;
        }
        if (Date.now() >= deadline) throw timeoutError();
        await sleep(READ_POLL_MS);
      }
    } catch (e) {
      apiClosed = true;
      if (e && e.name === "AbortError") throw e;
      if (timedOut || (e && e.name === "TimeoutError")) throw timeoutError();
      if (signal && signal.aborted) throw abortError();
      throw e;
    } finally {
      clearTimeout(timer);
      if (signal && typeof signal.removeEventListener === "function") {
        try { signal.removeEventListener("abort", onExternalAbort); } catch (e) {}
      }
      if (runSignal && typeof runSignal.removeEventListener === "function") {
        try { runSignal.removeEventListener("abort", onInternalAbort); } catch (e) {}
      }
      if (state.restoreGuards) {
        try { state.restoreGuards(); } catch (e) {}
      }
      state.active = false;
      activeRun = false;
    }
  }

  window.ETPlayback = { run: run };
})();
