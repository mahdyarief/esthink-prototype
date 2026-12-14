// ESTHINK guided-journeys runtime. Loaded after studio.js/expansion.js/
// platform.js (chapter definitions, side effects only) and BEFORE
// src/_loader.js and every other app import (see js/core/main.js).
// Side-effect module: isolates scenario storage in memory (fail closed, so
// a scenario never writes Free Use data), exposes window.ETDemo, and renders
// a floating collapsible guide outside #root. The public catalog is owned
// by js/demo/catalog.js (loaded before js/core/router.js); this runtime only
// provides a safe no-op showCatalog placeholder until catalog.js runs.
// No imports: no circular deps.
(function () {
  "use strict";

  var chapters = window.ETChapters ||= [];
  var params = new URLSearchParams(location.search);
  var scenarioId = params.get("scenario") || null;
  var hash = location.hash || "";
  var inCatalog = hash.indexOf("#/journeys") === 0;

  function findChapter(id) {
    if (!id) return null;
    for (var i = 0; i < chapters.length; i++) if (chapters[i] && chapters[i].id === id) return chapters[i];
    return null;
  }
  var active = scenarioId ? findChapter(scenarioId) : null;
  // Invalid/unknown scenarios are safe: no active chapter, no isolation,
  // normal app boot (Free Use / catalog), never a crash from this module.
  var scenarioMode = !!active;

  // --- Storage isolation (fail closed) ------------------------------------
  // A scenario must never read or write Free Use (localStorage) data. Replace
  // both storages with fresh in-memory stores BEFORE any app code runs, so
  // seeded data is derived fresh on every load/reload. If the override
  // cannot be installed, fail closed: throw rather than leak writes.
  function memStorage() {
    var m = Object.create(null);
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[String(k)] = String(v); },
      removeItem: function (k) { delete m[k]; },
      clear: function () { Object.keys(m).forEach(function (k) { delete m[k]; }); },
      key: function (i) { var ks = Object.keys(m); return i < ks.length ? ks[i] : null; },
      get length() { return Object.keys(m).length; },
    };
  }
  if (scenarioMode) {
    var ok = true;
    try {
      var ls = memStorage(), ss = memStorage();
      Object.defineProperty(window, "localStorage", { value: ls, configurable: true });
      Object.defineProperty(window, "sessionStorage", { value: ss, configurable: true });
      if (window.localStorage !== ls || window.sessionStorage !== ss) ok = false;
    } catch (e) { ok = false; }
    if (!ok) throw new Error("ETDemo: scenario storage isolation failed (fail closed)");
  }

  // Fresh on reload: force the start route + esthink shell. replaceState so
  // the ?scenario=id param survives (reload re-enters the scenario). The
  // in-memory storages above are fresh on every document load, so reload and
  // restart (full load via ?scenario=id) always start from the seed again.
  if (scenarioMode) {
    try {
      var u = new URL(location.href);
      u.searchParams.set("app", "esthink");
      if (!u.searchParams.get("scenario")) u.searchParams.set("scenario", active.id);
      u.hash = "#/" + active.startRoute;
      history.replaceState(null, "", u.toString());
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // --- window.ETDemo -------------------------------------------------------
  var demo = {
    active: active,
    catalog: inCatalog && !scenarioMode,
    chapters: chapters,
    // Placeholder only. js/demo/catalog.js owns the real catalog and
    // replaces this before js/core/router.js runs. Keep a safe no-op so a
    // missing/late catalog.js can never crash the router.
    showCatalog: function () {
      demo.catalog = true;
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    },
    // Full document load at ?scenario=<id>: always a fresh scenario
    // (in-memory storage) on the chapter start route. No SPA reuse.
    start: function (id) {
      var u = new URL(location.href);
      u.search = "?scenario=" + encodeURIComponent(id || "");
      u.hash = "";
      location.assign(u.toString());
    },
    // Exit is distinct from Katalog: leave the scenario and go to Free Use
    // by full reload at ?app=esthink with NO hash (real storage again).
    exit: function () {
      var u = new URL(location.href);
      u.search = "?app=esthink";
      u.hash = "";
      location.assign(u.toString());
    },
    // Catalog: full load at ?app=esthink#/journeys (catalog.js renders it).
    catalogUrl: function () {
      var u = new URL(location.href);
      u.search = "?app=esthink";
      u.hash = "#/journeys";
      return u.toString();
    },
    _guide: null,
    // Called ONLY by js/core/router.js after a permitted page has actually
    // mounted in renderRoute (never from hashchange alone). navId is the
    // resolved, mounted route id. Route steps advance only through here.
    _onRouteMounted: null,
  };
  window.ETDemo = demo;

  if (!scenarioMode) return;

  // --- Guide --------------------------------------------------------------
  // Floating, collapsible, mobile friendly. Lives on document.body (outside
  // #root) so router re-renders never wipe it. Only the card receives
  // events, so page controls are never blocked.
  var STYLE = document.createElement("style");
  STYLE.textContent =
    ".et-guide-h{position:fixed;right:12px;bottom:12px;z-index:2147483000;max-width:calc(100vw - 24px)}"
    + ".et-guide-h.et-in-dialog{top:64px;bottom:auto;pointer-events:none}"
    + ".et-guide{width:min(360px,calc(100vw - 24px));max-width:360px;max-height:calc(100dvh - 96px);overflow-y:auto;overscroll-behavior:contain;background:#fff;color:#152018;border:1px solid #cfe3d2;border-radius:14px;box-shadow:0 18px 44px rgba(15,23,42,.28)}"
    + ".et-guide-h.et-in-dialog .et-guide{pointer-events:auto;max-height:calc(100dvh - 112px)}"
    + ".et-guide-toggle{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:10px 14px;border:0;border-radius:14px;background:#14632e;color:#fff;font:600 13px system-ui;cursor:pointer;text-align:left}"
    + ".et-guide-body{padding:12px 14px 14px;font-family:system-ui}"
    + ".et-guide-prog{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#14632e;margin:0 0 6px}"
    + ".et-guide-title{font-size:14px;font-weight:700;margin:0 0 4px}"
    + ".et-guide-goal{font-size:12px;color:#4b5b4f;margin:0 0 8px}"
    + ".et-guide-txt{font-size:13px;line-height:1.5;margin:0 0 12px}"
    + ".et-guide-row{display:flex;flex-wrap:wrap;gap:8px}"
    + ".et-guide-btn{min-height:44px;padding:8px 12px;border-radius:9px;border:1px solid #14632e;background:#fff;color:#14632e;font:600 13px system-ui;cursor:pointer}"
    + ".et-guide-btn-p{background:#14632e;color:#fff}"
    + ".et-guide-ring{position:fixed;z-index:2147482999;border-radius:10px;border:3px solid #ffb020;box-shadow:0 0 0 9999px rgba(10,20,14,.28);pointer-events:none;transition:left .15s,top .15s,width .15s,height .15s;display:none}";
  document.head.appendChild(STYLE);

  var host = document.createElement("div");
  host.className = "et-guide-h";
  host.setAttribute("data-et-guide", "");
  var card = document.createElement("div");
  card.className = "et-guide";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-live", "polite");
  card.setAttribute("aria-label", "Panduan: " + (active.title || ""));
  var ring = document.createElement("div");
  ring.className = "et-guide-ring";
  host.appendChild(card);
  document.body.appendChild(host);
  document.body.appendChild(ring);
  demo._guide = host;

  // done/skipped are real step records. The completion card reports the
  // chapter outcome only for steps actually done, and always counts skips;
  // a fully skipped chapter never claims generic completion.
  var state = {
    idx: 0, collapsed: false, ended: false, raf: 0, mo: null, dlgMo: null,
    done: [], skipped: [], scrolledFor: -1, dead: false, inDialog: null,
  };

  function step() { return active.steps && active.steps[state.idx]; }
  function totalSteps() { return active.steps ? active.steps.length : 0; }

  function endText() {
    var n = state.done.length, k = state.skipped.length, out = [];
    if (active.outcome && n > 0) out.push(active.outcome);
    if (k > 0) out.push("Dilewati: " + k + " langkah dari " + totalSteps() + ".");
    if (n === 0 && k === totalSteps() && totalSteps() > 0) {
      out.push("Semua langkah dilewati; tidak ada hasil bab yang diklaim.");
    } else if (n > 0 && k === 0) {
      out.push("Selesai: " + n + " langkah dikerjakan.");
    }
    return out.join(" ") || "Bab selesai.";
  }

  function render() {
    var s = step();
    if (state.ended || !s) {
      var toggleLabel = state.skipped.length && !state.done.length
        ? "Panduan selesai — dilewati " + state.skipped.length + "/" + totalSteps()
        : "Panduan selesai";
      card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '">' + esc(toggleLabel) + "</button>"
        + (state.collapsed ? "" : '<div class="et-guide-body"><p class="et-guide-txt" role="status">' + esc(endText()) + "</p>"
          + '<div class="et-guide-row"><button type="button" class="et-guide-btn et-guide-btn-p" data-et-restart>Mulai ulang</button>'
          + '<button type="button" class="et-guide-btn" data-et-exit>Keluar</button>'
          + '<button type="button" class="et-guide-btn" data-et-catalog>Katalog</button></div></div>');
      return;
    }
    var routeStep = !!s.route;
    // First step of studio-prep only: visible example-CSV download. The
    // data URI is an inline encoded literal matching studio.js exactly
    // (outlet_id,tanggal,kategori,jumlah + the two example rows).
    var csvLink = (active.id === "studio-prep" && state.idx === 0)
      ? '<p style="margin:0 0 10px"><a class="et-guide-btn" data-et-csv-download download="contoh-studio-prep.csv" href="data:text/csv;charset=utf-8,outlet_id%2Ctanggal%2Ckategori%2Cjumlah%0AO-KGF%2C2026-11-01%2CElektronik%2C12%0AO-KMG%2C2026-11-01%2CF%26B%2C30" style="display:inline-flex;align-items:center;text-decoration:none">Unduh CSV contoh</a></p>'
      : "";
    card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '">'
      + esc(active.title || "Panduan") + " — Langkah " + (state.idx + 1) + "/" + totalSteps() + "</button>"
      + (state.collapsed ? "" : '<div class="et-guide-body">'
        + '<p class="et-guide-prog">Langkah ' + (state.idx + 1) + " dari " + totalSteps() + "</p>"
        + (active.goal ? '<p class="et-guide-goal">' + esc(active.goal) + "</p>" : "")
        + '<p class="et-guide-txt">' + esc(s.instruction || "") + "</p>"
        + csvLink
        + '<div class="et-guide-row">'
        + (routeStep ? '<a class="et-guide-btn et-guide-btn-p" data-et-route href="#/' + esc(s.route) + '" style="display:inline-flex;align-items:center;text-decoration:none">Buka layar ini</a>' : "")
        + '<button type="button" class="et-guide-btn" data-et-restart>Mulai ulang</button>'
        + '<button type="button" class="et-guide-btn" data-et-skip>Lewati</button>'
        + '<button type="button" class="et-guide-btn" data-et-exit>Keluar</button>'
        + '<button type="button" class="et-guide-btn" data-et-catalog>Katalog</button>'
        + "</div></div>");
  }

  function teardown() {
    state.dead = true;
    if (state.mo) { state.mo.disconnect(); state.mo = null; }
    if (state.dlgMo) { state.dlgMo.disconnect(); state.dlgMo = null; }
    if (state.raf) cancelAnimationFrame(state.raf);
    demo.active = null;
    host.remove();
    ring.remove();
  }

  card.addEventListener("click", function (e) {
    e.stopPropagation();
    if (state.dead) return;
    if (e.target.closest("[data-et-toggle]")) { state.collapsed = !state.collapsed; render(); return; }
    if (e.target.closest("[data-et-restart]")) { demo.start(active.id); return; }
    if (e.target.closest("[data-et-exit]")) { teardown(); demo.exit(); return; }
    if (e.target.closest("[data-et-catalog]")) { teardown(); location.assign(demo.catalogUrl()); return; }
    if (e.target.closest("[data-et-skip]")) { advance("skipped"); return; }
  });

  // kind: "done" (real success / mounted route) or "skipped" (guide button).
  function advance(kind) {
    if (state.ended || state.dead) return;
    var s = step();
    if (!s) return;
    if (kind === "skipped") state.skipped.push(state.idx);
    else state.done.push(state.idx);
    state.idx++;
    state.scrolledFor = -1;
    if (state.idx >= totalSteps()) state.ended = true;
    state.collapsed = false;
    render();
    focusStep();
  }

  function targetEl() {
    var s = step();
    if (!s || s.route || !s.target) return null;
    var el = null;
    try { el = document.querySelector(s.target); } catch (e) { return null; }
    if (!el) return null;
    // Hidden file input ([data-bi-prep-upload] is display:none inside a
    // visible <label>): highlight/scroll the visible closest label, never
    // the invisible input (zero-size rect could not be guided).
    if (el.tagName === "INPUT" && (el.type === "file" || !el.offsetParent)) {
      var lab = el.closest ? el.closest("label") : null;
      if (lab) return lab;
    }
    return el;
  }

  function placeRing(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) { ring.style.display = "none"; return; }
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) { ring.style.display = "none"; return; }
    ring.style.display = "block";
    var parent = ring.parentNode;
    if (parent && parent !== document.body) {
      // Ring parked in the dialog panel (not body): the .sheet panel's CSS
      // translate makes the (already positioned) panel the containing
      // block, so viewport coords misalign. Use absolute positioning
      // relative to the panel: target rect minus panel rect, minus panel
      // border (clientLeft/Top), plus panel scroll offset if any. Width/
      // height and the 6px inset padding are unchanged.
      var pr = parent.getBoundingClientRect();
      ring.style.position = "absolute";
      ring.style.left = (r.left - pr.left - (parent.clientLeft || 0) + (parent.scrollLeft || 0) - 6) + "px";
      ring.style.top = (r.top - pr.top - (parent.clientTop || 0) + (parent.scrollTop || 0) - 6) + "px";
    } else {
      // Body: keep fixed, viewport coordinates (unchanged).
      ring.style.position = "fixed";
      ring.style.left = (r.left - 6) + "px";
      ring.style.top = (r.top - 6) + "px";
    }
    ring.style.width = (r.width + 12) + "px";
    ring.style.height = (r.height + 12) + "px";
  }

  // --- Modal dialog parking ------------------------------------------------
  // A native <dialog showModal()> (js/ui/overlay.js) sits in the top layer
  // above body children, so a body-level guide is hidden and unusable.
  // Move host + ring INSIDE the dialog, but NEVER as direct children of
  // the dialog: assets/css/app.css .sheet > * / .dialog > * rules turn any
  // direct child into a giant fixed panel that covers the modal and steals
  // clicks. Instead append both to the dialog's FIRST panel div
  // (dlg.querySelector(':scope > div:first-child'), the panel built in
  // js/ui/overlay.js), and restore them to body on close/removal.
  // Runs even when the step ended (end card must stay usable), and only
  // appends when the parent actually changes (no observer loop).
  // Host and ring keep fixed positioning (host rule above; ring rule
  // sets position:fixed) wherever they are parked.
  function openDialog() {
    var ds = document.querySelectorAll("dialog[open]");
    for (var i = ds.length - 1; i >= 0; i--) {
      // showModal() dialogs carry the top layer; prefer the last open one.
      try { if (typeof ds[i].showModal === "function") return ds[i]; } catch (e) {}
    }
    return ds.length ? ds[ds.length - 1] : null;
  }
  function parkGuide() {
    if (state.dead) return;
    var dlg = openDialog();
    var panel = null;
    if (dlg) {
      try { panel = dlg.querySelector(":scope > div:first-child"); } catch (e) { panel = null; }
      if (!panel) return; // no panel yet: stay put, observer retries
    }
    var want = panel || document.body;
    if (state.inDialog === want) return; // parent unchanged: no move, no loop
    state.inDialog = want;
    host.classList.toggle("et-in-dialog", !!dlg);
    want.appendChild(host);
    want.appendChild(ring);
    locate();
  }
  // While a dialog is open, expand the guide only from the toggle. The
  // collapsed toggle docks at the top (et-in-dialog) so it never covers
  // dialog footer actions at the bottom. render() never auto-expands.

  // locate() NEVER scrolls. Scroll/resize/mutation/hashchange handlers call
  // this only to re-place the ring, so the user can scroll freely (no trap,
  // no fight with the router's own window.scrollTo on mount).
  function locate() {
    if (state.ended || state.dead) { ring.style.display = "none"; return; }
    var s = step();
    if (!s || s.route) { ring.style.display = "none"; return; }
    placeRing(targetEl());
  }

  // focusStep() is the ONLY place that scrolls, and only once per step: the
  // first time the target for that step index is actually present. Later
  // renders/mutations just move the ring (locate), never scroll again.
  function focusStep() {
    var s = step();
    if (!s || state.ended || state.dead || s.route) return;
    var idx = state.idx;
    var tries = 0;
    (function poll() {
      if (state.dead || state.ended || state.idx !== idx) return;
      var el = targetEl();
      if (el) {
        if (state.scrolledFor !== idx) {
          state.scrolledFor = idx;
          // Include modal/dialog targets: nearest scrollable ancestor.
          try { el.scrollIntoView({ block: "center", inline: "nearest" }); } catch (e) {}
        }
        placeRing(el);
        return;
      }
      if (tries++ < 40) state.raf = requestAnimationFrame(poll);
    })();
  }

  window.addEventListener("et:success", function (e) {
    var s = step();
    if (state.ended || state.dead || !s || s.route) return;
    if (e && e.detail === s.event) advance("done");
  });

  // Route steps: NO hashchange advance here. js/core/router.js calls
  // demo._onRouteMounted(navId) after a permitted page actually mounts in
  // renderRoute (denied/error/landing-fallback mounts do not count), and
  // only then does a route step complete. hashchange only re-places the ring.
  demo._onRouteMounted = function (navId) {
    var s = step();
    if (state.ended || state.dead || !s || !s.route) return;
    if (navId === s.route) advance("done");
  };

  // Guard: logout / shell switch ends the scenario surface. The router
  // emits app:logout and esp:shellchange; either one tears the guide down
  // so no stale step can complete against the login screen or another
  // shell. (These are in-page transitions; storage is already in-memory.)
  function guardStop() {
    if (state.dead) return;
    teardown();
  }
  window.addEventListener("app:logout", guardStop);
  window.addEventListener("esp:shellchange", guardStop);
  window.addEventListener("et:scenario-stop", guardStop);

  window.addEventListener("hashchange", locate);
  window.addEventListener("resize", function () { parkGuide(); locate(); });
  window.addEventListener("scroll", locate, true);

  // Re-place the ring when the app re-renders (route mount, modal open)
  // without touching the guide card itself. Never scrolls (no trap).
  state.mo = new MutationObserver(function () { locate(); });
  state.mo.observe(document.body, { childList: true, subtree: true });

  // Modal parking observer: body subtree childList catches dialog append,
  // showModal open state changes that add/remove nodes, and page-owned
  // panel replacements. parkGuide() only appends on a parent change, so
  // these callbacks cannot loop. Runs regardless of ended state.
  state.dlgMo = new MutationObserver(function () { parkGuide(); });
  state.dlgMo.observe(document.body, { childList: true, subtree: true });
  // Native dialog close (Escape/backdrop) fires close without a body
  // childList change in some browsers; restore on it too. Delegated at
  // document level (capture) so dialogs opened later are covered.
  document.addEventListener("close", function () { parkGuide(); }, true);

  render();
  parkGuide();
  focusStep();
})();
