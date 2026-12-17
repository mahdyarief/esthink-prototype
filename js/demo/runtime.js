// ESTHINK guided-journeys runtime. Loaded after studio.js/expansion.js/
// platform.js and the journey/action/playback side effects (journeys.js,
// actions/*.js, playback.js inserted by the loader refactor) and BEFORE
// src/shared/module-registry.js and every other app import (see
// js/core/main.js). No imports: no circular deps.
// Side-effect module: isolates scenario storage in memory (fail closed, so
// a scenario never writes Free Use data), exposes window.ETDemo, and renders
// a floating collapsible guide outside #root. The public catalog is owned
// by js/demo/catalog.js (loaded before js/core/router.js); this runtime only
// provides a safe no-op showCatalog placeholder until catalog.js runs.
//
// Auto Play (contract): js/demo/playback.js exposes ETPlayback.run; action
// recipes live in window.ETActions[chapterId][stepIndex] (null = route
// step, recipe built here). This runtime owns the guide UI and orchestration:
// it waits demo.delay per step, shows expected vs observed, and advances a
// step ONLY after ETPlayback.run resolves (matching et:success or an
// authorized route mount AND a truthy recipe.read()). Cross-chapter journey
// playback crosses documents (data contoh baru per bab), so it uses a
// one-shot sessionStorage handoff written before storage isolation and
// consumed/removed immediately on the destination. No handoff = manual
// mode: the URL alone (?scenario=, &journey=) never autoplays, and a reload
// or back/forward cannot replay because the handoff is already gone.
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
  function findJourney(slugOrId) {
    if (!slugOrId) return null;
    var list = window.ETJourneys;
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      var j = list[i];
      if (j && (j.id === slugOrId || j.slug === slugOrId)) return j;
    }
    return null;
  }
  function journeySlugOf(j) { return j && (j.id || j.slug) || null; }
  function journeyHasChapter(j, chapterId) {
    return !!(j && Array.isArray(j.chapters) && j.chapters.indexOf(chapterId) >= 0);
  }

  var active = scenarioId ? findChapter(scenarioId) : null;
  // Invalid/unknown scenarios are safe: no active chapter, no isolation,
  // normal app boot (Free Use / catalog), never a crash from this module.
  var scenarioMode = !!active;

  // --- One-shot Auto Play handoff (before storage isolation) ---------------
  // The real sessionStorage is captured BEFORE the in-memory override below
  // replaces window.sessionStorage. Writes for a cross-document chapter
  // transition go through this captured reference, so the handoff survives
  // the override and the full navigation. On the destination it is read and
  // REMOVED immediately (one-shot): reload/back/forward find nothing and
  // stay manual. Payload is scoped to one chapter (+ optional journey) and
  // carries pace and prior journey results.
  var HANDOFF_KEY = "etdemo:handoff:v1";
  var realSession = null;
  try { realSession = window.sessionStorage || null; } catch (e) { realSession = null; }
  var PACE_MS = { fast: 700, default: 2400, slow: 4200 };
  function paceNameFor(ms) {
    if (ms === PACE_MS.fast) return "fast";
    if (ms === PACE_MS.slow) return "slow";
    return "default";
  }
  function validPaceMs(name) {
    return name && Object.prototype.hasOwnProperty.call(PACE_MS, name) ? PACE_MS[name] : PACE_MS.default;
  }
  function readHandoffOnce() {
    if (!realSession) return null;
    var raw = null;
    try { raw = realSession.getItem(HANDOFF_KEY); } catch (e) { return null; }
    // Consume/remove immediately, whatever the payload turns out to be.
    try { realSession.removeItem(HANDOFF_KEY); } catch (e) {}
    if (!raw) return null;
    var o = null;
    try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!o || o.v !== 1 || typeof o.chapterId !== "string") return null;
    if (o.kind !== "play" && o.kind !== "manual") return null;
    var now = Date.now();
    if (typeof o.ts !== "number" || o.ts > now + 60000 || now - o.ts > 10 * 60 * 1000) return null;
    if (!findChapter(o.chapterId)) return null;
    return o;
  }
  function writeHandoff(payload) {
    if (!realSession) return false;
    try {
      realSession.setItem(HANDOFF_KEY, JSON.stringify(payload));
      return true;
    } catch (e) { return false; }
  }
  var handoff = scenarioMode ? readHandoffOnce() : null;
  // A handoff scoped to another chapter is stale for this load: ignore its
  // autoplay (manual guide still works; the user can press Putar otomatis).
  var handoffPlay = null;
  if (handoff && handoff.chapterId === active.id && handoff.kind === "play") handoffPlay = handoff;
  var handoffManual = (handoff && handoff.chapterId === active.id && handoff.kind === "manual") ? handoff : null;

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

  // Journey context: a validated handoff journey wins over the URL param;
  // either must be a real ETJourneys entry containing this chapter, else the
  // chapter runs standalone. (&journey= alone never autoplays.)
  var journey = null;
  var journeyIndex = -1;
  (function resolveJourney() {
    var slug = (handoff && handoff.chapterId === active.id && handoff.journeySlug) || params.get("journey") || null;
    var j = findJourney(slug);
    if (j && active && journeyHasChapter(j, active.id)) {
      journey = j;
      journeyIndex = j.chapters.indexOf(active.id);
    }
  })();

  // Fresh on reload: force the start route + esthink shell. replaceState so
  // the ?scenario=id param survives (reload re-enters the scenario). The
  // in-memory storages above are fresh on every document load, so reload and
  // restart (full load via ?scenario=id) always start from the seed again.
  if (scenarioMode) {
    try {
      var u = new URL(location.href);
      u.searchParams.set("app", "esthink");
      if (!u.searchParams.get("scenario")) u.searchParams.set("scenario", active.id);
      if (journey) u.searchParams.set("journey", journeySlugOf(journey));
      u.hash = "#/" + active.startRoute;
      history.replaceState(null, "", u.toString());
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function scenarioUrl(id, slug) {
    var u = new URL(location.href);
    u.search = "?scenario=" + encodeURIComponent(id || "");
    if (slug) u.search += "&journey=" + encodeURIComponent(slug);
    u.hash = "";
    return u.toString();
  }

  // --- window.ETDemo -------------------------------------------------------
  var paceMs = validPaceMs(handoffPlay && handoffPlay.pace) || PACE_MS.default;
  var isPlaying = false;
  var playChapter = null; // assigned in the guide section; catalog-safe below.
  var demo = {
    active: active,
    catalog: inCatalog && !scenarioMode,
    chapters: chapters,
    preview: "",
    // Placeholder only. js/demo/catalog.js owns the real catalog and
    // replaces this before js/core/router.js runs. Keep a safe no-op so a
    // missing/late catalog.js can never crash the router.
    showCatalog: function () {
      demo.catalog = true;
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    },
    // Full document load at ?scenario=<id>: always a fresh scenario
    // (in-memory storage) on the chapter start route. No SPA reuse.
    // Manual (no handoff written), so a restart never autoplays something
    // the user only reloaded. The journey param is preserved when known.
    start: function (id) {
      var slug = journey ? journeySlugOf(journey) : params.get("journey");
      location.assign(scenarioUrl(id || "", slug));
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
    // Auto Play entry for catalog buttons (js/demo/catalog.js) and any
    // explicit caller. play(chapterId, journeySlugOrNull): an explicit user
    // opt-in. Cross-document hops go through the one-shot handoff; a
    // same-chapter call starts playback in place (handled by the guide).
    play: function (id, journeySlug) {
      if (typeof playChapter === "function") return playChapter(id, journeySlug || null);
      // No guide on this page (catalog): resolve defensively, then hand off.
      var j = findJourney(journeySlug) || findJourney(id);
      var ch = findChapter(id);
      if (!ch && j && j.chapters && j.chapters.length) ch = findChapter(j.chapters[0]);
      if (!ch) return false;
      var slug = j ? journeySlugOf(j) : (journeySlug || null);
      if (j && !journeyHasChapter(j, ch.id)) { j = null; slug = journeySlug || null; }
      writeHandoff({
        v: 1, ts: Date.now(), kind: "play", chapterId: ch.id,
        journeySlug: slug, pace: paceNameFor(paceMs), results: [],
      });
      location.assign(scenarioUrl(ch.id, slug));
      return true;
    },
    _guide: null,
    // Called ONLY by js/core/router.js after a permitted page has actually
    // mounted in renderRoute (never from hashchange alone). navId is the
    // resolved, mounted route id. Route steps advance only through here.
    _onRouteMounted: null,
  };
  Object.defineProperty(demo, "delay", {
    enumerable: true,
    get: function () { return paceMs; },
    set: function (v) {
      var n = Number(v);
      if (isFinite(n) && n > 0) paceMs = n;
    },
  });
  Object.defineProperty(demo, "playing", {
    enumerable: true,
    get: function () { return isPlaying; },
    set: function (v) { isPlaying = !!v; },
  });
  Object.defineProperty(demo, "status", {
    enumerable: true,
    get: function () {
      var st = (typeof state !== "undefined" && state) ? state : null;
      return {
        index: st ? st.idx : 0,
        ended: st ? !!st.ended : false,
        playing: !!isPlaying,
        error: st && st.error ? st.error : null,
        observed: st && st.observed ? st.observed : (st && st.prevObserved ? st.prevObserved : ""),
      };
    },
  });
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
    + ".et-guide{width:min(360px,calc(100vw - 24px));max-width:360px;max-height:calc(100dvh - 96px);overflow-y:auto;overscroll-behavior:contain;background:var(--bg-elevated);color:var(--text-100);border:1px solid var(--border-dim);border-radius:var(--radius);box-shadow:var(--shadow-lg);font-family:var(--font-sans)}"
    + ".et-guide-h.et-in-dialog .et-guide{pointer-events:auto;max-height:calc(100dvh - 112px)}"
    + ".et-guide-toggle{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:10px 14px;border:0;border-radius:var(--radius) var(--radius) 0 0;background:var(--primary);color:var(--primary-foreground);font:600 13px var(--font-sans);cursor:pointer;text-align:left}"
    + ".et-guide-toggle[aria-expanded=\"false\"]{border-radius:var(--radius)}"
    + ".et-guide-toggle:focus-visible{outline:2px solid var(--ring);outline-offset:2px}"
    + ".et-guide-body{padding:12px 14px 14px;font-size:13px}"
    + ".et-guide-prog{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-accent);margin:0 0 6px}"
    + ".et-guide-title{font-size:14px;font-weight:700;margin:0 0 4px}"
    + ".et-guide-goal{font-size:12px;color:var(--text-300);line-height:1.5;margin:0 0 8px}"
    + ".et-guide-txt{font-size:13px;line-height:1.5;margin:0 0 12px}"
    + ".et-guide-meta{font-size:12px;line-height:1.5;color:var(--text-200);margin:0 0 8px}"
    + ".et-guide-obs{font-size:12px;line-height:1.5;color:var(--text-200);background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:9px;padding:8px 10px;margin:0 0 10px}"
    + ".et-guide-err{font-size:12px;line-height:1.5;color:var(--down);background:var(--down-dim);border:1px solid var(--down);border-radius:9px;padding:8px 10px;margin:0 0 10px}"
    + ".et-guide-trans{font-size:12px;line-height:1.5;color:var(--text-200);background:var(--warn-dim);border:1px solid var(--border-base);border-radius:9px;padding:8px 10px;margin:0 0 10px}"
    + ".et-guide-selrow{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:12px;flex-wrap:wrap}"
    + ".et-guide-selrow label{font-weight:600;color:var(--text-200)}"
    + ".et-guide-sel{min-height:44px;min-width:0;flex:1 1 140px;padding:8px;border-radius:9px;border:1px solid var(--border-base);background:var(--bg-elevated);color:var(--text-100);font:600 13px var(--font-sans)}"
    + ".et-guide-sel:focus-visible{outline:2px solid var(--ring);outline-offset:1px}"
    + ".et-guide-row{display:flex;flex-wrap:wrap;gap:8px}"
    + ".et-guide-row+.et-guide-row{margin-top:8px}"
    + ".et-guide-btn{min-height:44px;white-space:normal;text-align:center}.et-guide-row>.btn{white-space:normal;text-align:center;overflow-wrap:anywhere;height:auto;min-height:2.75rem;line-height:1.35;padding:.375rem .75rem;flex:1 1 8.5rem;max-width:100%}"
    + ".et-guide-btn:focus-visible{outline:2px solid var(--ring);outline-offset:2px}"
    + ".et-guide-btn[aria-pressed=\"true\"]{box-shadow:inset 0 0 0 2px var(--ring);outline:2px solid var(--ring);outline-offset:1px}"
    + ".et-guide-ring{position:fixed;z-index:2147482999;border-radius:10px;border:3px solid var(--orange);box-shadow:0 0 0 9999px rgba(10,20,14,.28);pointer-events:none;transition:left .15s,top .15s,width .15s,height .15s;display:none}"
    + ".et-guide-details{margin:0 0 8px;font-size:12px;color:var(--text-200)}.et-guide-details summary{cursor:pointer;font-weight:600;min-height:28px;padding:4px 0;color:var(--text-accent)}.et-guide-details summary:focus-visible{outline:2px solid var(--ring);outline-offset:2px;border-radius:2px}"
    + ".et-topctrl{position:sticky;top:0;z-index:3;background:var(--bg-elevated);padding:0 0 8px;margin:0 0 4px;border-bottom:1px solid var(--border-dim)}"
    + ".et-topctrl .et-guide-selrow{margin:6px 0 0}"
    + ".et-guide-h.et-in-dialog .et-guide{max-height:min(48vh,calc(100dvh - 112px))}"
    + "@media (max-width:640px){.et-guide{width:calc(100vw - 16px);max-width:none;max-height:45dvh}.et-guide-h{right:8px;left:8px;bottom:8px}.et-guide-h.et-in-dialog{top:56px;bottom:auto}.et-guide-h.et-in-dialog .et-guide{max-height:45dvh}.et-guide-body{padding:8px 10px 10px}.et-guide-btn{min-height:40px}.et-guide-sel{min-height:40px}.et-guide-row>.btn{flex:1 1 auto}}";
  document.head.appendChild(STYLE);

  var host = document.createElement("div");
  host.className = "et-guide-h";
  host.setAttribute("data-et-guide", "");
  var card = document.createElement("div");
  card.className = "et-guide";
  card.setAttribute("role", "dialog");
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
  // journeyResults: carried per-chapter records {chapterId,title,done,
  // skipped,total,partial?,observed[]} from earlier chapters of this journey.
  var seed = (handoff && handoff.chapterId === active.id && Array.isArray(handoff.results))
    ? handoff.results.filter(function (r) { return r && typeof r.chapterId === "string"; })
    : [];
  var state = {
    idx: 0, collapsed: false, ended: false, raf: 0, mo: null, dlgMo: null,
    done: [], skipped: [], observedList: {}, scrolledFor: -1, dead: false, inDialog: null,
    error: null, observed: "", prevObserved: "", notice: null, modeManual: true,
    journeyResults: seed,
    journeyAutoplay: !!handoffPlay,
    pendingTransition: null, transTimer: null, transGen: 0,
    mountedNavId: null, mountCount: 0,
    loopRunning: false, loopGen: -1, bootTimer: null, bootGen: -1,
    hotEl: null, currentCtrl: null, playGen: 0, runToken: 0,
    matched: { idx: -1, token: -1, event: false, route: false },
    abortIntent: null, everPlayed: false,
  };

  function step() { return active.steps && active.steps[state.idx]; }
  function totalSteps() { return active.steps ? active.steps.length : 0; }
  function journeyNext() {
    if (!journey || journeyIndex < 0 || journeyIndex + 1 >= journey.chapters.length) return null;
    return findChapter(journey.chapters[journeyIndex + 1]) || null;
  }
  function carriedTotals() {
    var d = 0, k = 0, t = 0;
    state.journeyResults.forEach(function (r) {
      d += Number(r.done) || 0; k += Number(r.skipped) || 0; t += Number(r.total) || 0;
    });
    return { done: d, skipped: k, total: t };
  }
  function snapshotResults() {
    var out = state.journeyResults.slice();
    var hasCurrent = state.done.length > 0 || state.skipped.length > 0 || state.ended;
    if (hasCurrent) {
      var obs = [];
      Object.keys(state.observedList).forEach(function (k) { obs[Number(k)] = state.observedList[k]; });
      out.push({
        chapterId: active.id, title: active.title || active.id,
        done: state.done.length, skipped: state.skipped.length,
        total: totalSteps(), partial: !state.ended, observed: obs,
      });
    }
    return out;
  }
  function recipeFor(idx) {
    var acts = window.ETActions && window.ETActions[active.id];
    return Array.isArray(acts) ? acts[idx] : undefined;
  }
  function expectText() {
    var s = step();
    if (!s) return "";
    if (s.route) return "Halaman " + s.route + " tampil.";
    var r = recipeFor(state.idx);
    return (r && r.expect) || "";
  }

  function chapterFullyDone() {
    var t = totalSteps();
    return t > 0 && state.done.length === t && state.skipped.length === 0 && state.ended;
  }
  function journeyFullyDone() {
    if (!journey || !chapterFullyDone()) return false;
    if (journeyNext()) return false;
    if (state.journeyResults.length !== journeyIndex) return false;
    return state.journeyResults.every(function (r) {
      return !r.partial && (Number(r.done) || 0) === (Number(r.total) || 0) && (Number(r.total) || 0) > 0 && !(Number(r.skipped) || 0);
    });
  }
  function truthfulOutcome(txt) {
    var t = String(txt == null ? "" : txt);
    if (!t || !state.everPlayed) return t;
    return t.replace(/terunduh/gi, "ditampilkan sebagai pratinjau tanpa mengunduh berkas");
  }
  function endText() {
    var out = [];
    if (journey) {
      var ct = carriedTotals();
      var dAll = ct.done + state.done.length, kAll = ct.skipped + state.skipped.length;
      var tAll = ct.total + totalSteps();
      out.push("Perjalanan: " + dAll + " dikerjakan, " + kAll + " dilewati dari " + tAll + " langkah.");
      if (journeyFullyDone() && journey.outcome) out.push(truthfulOutcome(journey.outcome));
      else if (chapterFullyDone() && active.outcome) out.push(truthfulOutcome(active.outcome));
      return out.join(" ");
    }
    var n = state.done.length, k = state.skipped.length, t = totalSteps();
    if (chapterFullyDone() && active.outcome) out.push(truthfulOutcome(active.outcome));
    if (k > 0) out.push("Dilewati: " + k + " langkah dari " + t + ".");
    if (n === 0 && k === t && t > 0) {
      out.push("Semua langkah dilewati; tidak ada hasil bab yang diklaim.");
    } else if (n > 0 && k === 0 && chapterFullyDone()) {
      out.push("Selesai: " + n + " langkah dikerjakan.");
    } else if (n > 0) {
      out.push("Dikerjakan: " + n + " langkah dari " + t + ".");
    }
    return out.join(" ") || "Bab selesai.";
  }

  function topControls(playLabel, inTransition) {
    var manualPressed = !isPlaying && state.modeManual;
    var pauseLabel = inTransition ? "Jeda" : "Jeda";
    var playBtn = inTransition
      ? '<button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-next>' + esc(playLabel) + "</button>"
      : '<button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-play>' + esc(playLabel) + "</button>";
    return '<div class="et-topctrl"><div class="et-guide-row">' + playBtn
      + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-pause>' + pauseLabel + "</button>"
      + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-manual aria-pressed="' + (manualPressed ? "true" : "false") + '">Manual</button>'
      + "</div>" + paceRow() + "</div>";
  }
  function paceRow() {
    function opt(v, label) {
      return '<option value="' + v + '"' + (paceMs === v ? " selected" : "") + ">" + label + "</option>";
    }
    return '<div class="et-guide-selrow"><label for="et-pace-sel">Kecepatan putar</label>'
      + '<select id="et-pace-sel" class="select et-guide-sel" data-et-pace aria-label="Kecepatan putar">'
      + opt(PACE_MS.fast, "Cepat") + opt(PACE_MS.default, "Sedang") + opt(PACE_MS.slow, "Lambat")
      + "</select></div>";
  }
  function tailRow() {
    return '<div class="et-guide-row">'
      + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-restart>Mulai ulang</button>'
      + (state.ended ? "" : '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-skip>Lewati</button>')
      + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-exit>Keluar</button>'
      + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-catalog>Katalog</button>'
      + "</div>";
  }
  function transitionHtml(tr) {
    var to = findChapter(tr.toId);
    var parts = [];
    parts.push("Bab ini selesai: " + state.done.length + " dikerjakan, " + state.skipped.length + " dilewati.");
    if (journey) {
      var ct = carriedTotals();
      parts.push("Perjalanan sejauh ini: " + (ct.done + state.done.length) + " dikerjakan, " + (ct.skipped + state.skipped.length) + " dilewati.");
    }
    var obs = (state.ended && state.observed) ? state.observed : state.prevObserved;
    if (obs) parts.push("Terakhir terlihat: " + obs + ".");
    parts.push("Berikutnya: \u201C" + ((to && to.title) || tr.toId) + "\u201D" + (to && to.role ? " oleh " + to.role : "") + ".");
    parts.push("Data contoh bab berikutnya dimuat baru.");
    parts.push(tr.mode === "play"
      ? "Auto Play lanjut otomatis sebentar lagi \u2014 tekan Jeda di atas untuk berhenti di sini."
      : "Bab berikutnya dibuka manual.");
    return '<div class="et-guide-trans" role="status">' + esc(parts.join(" ")) + "</div>";
  }
  function metaHtml() {
    var out = [];
    if (journey) {
      out.push('<p class="et-guide-prog">Perjalanan: ' + esc(journey.title || journeySlugOf(journey))
        + " \u2014 Bab " + (journeyIndex + 1) + " dari " + journey.chapters.length + "</p>");
    }
    var actor = [active.role, active.email].filter(Boolean).join(" \u00B7 ");
    if (actor) out.push('<p class="et-guide-meta">Masuk sebagai: ' + esc(actor) + "</p>");
    var det = [];
    if (active.prerequisite) det.push('<p class="et-guide-meta">Prasyarat: ' + esc(active.prerequisite) + "</p>");
    if (active.goal) det.push('<p class="et-guide-goal">' + esc(active.goal) + "</p>");
    if (det.length) out.push('<details class="et-guide-details"><summary>Prasyarat &amp; tujuan bab</summary>' + det.join("") + "</details>");
    return out.join("");
  }

  function render() {
    var s = step();
    var tr = state.pendingTransition;
    if (tr && !state.ended) {
      card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '" aria-controls="et-guide-body">'
        + esc(active.title || "Panduan") + " — berpindah bab</button>"
        + (state.collapsed ? "" : '<div class="et-guide-body" id="et-guide-body">' + topControls(tr.mode === "play" ? "Auto Play: lanjut bab" : "Lanjut ke bab berikutnya", true) + metaHtml() + transitionHtml(tr)
          + '<div class="et-guide-row">'
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-exit>Keluar</button>'
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-catalog>Katalog</button></div>'
          + "</div>");
      return;
    }
    if (state.ended || !s) {
      var toggleLabel = state.skipped.length && !state.done.length && !state.journeyResults.length
        ? "Panduan selesai — dilewati " + state.skipped.length + "/" + totalSteps()
        : "Panduan selesai";
      var next = journeyNext();
      var endButtons = "";
      if (tr && next) {
        endButtons = '<div class="et-guide-row"><button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-next>'
          + (tr.mode === "play" ? "Lanjut & putar otomatis" : "Lanjut ke bab berikut: " + esc(next.title || next.id)) + "</button>"
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-manual>Manual</button>'
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-pause>Berhenti di sini</button></div>';
      } else if (next) {
        endButtons = '<div class="et-guide-row"><button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-next-auto>Auto Play bab berikutnya: '
          + esc(next.title || next.id) + "</button>"
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-next>Lanjut manual ke bab berikut: '
          + esc(next.title || next.id) + "</button></div>";
      }
      var restartJourney = (journey && journey.chapters.length)
        ? '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-restart-journey>Ulangi perjalanan</button>' : "";
      if (tr && next) {
        card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '" aria-controls="et-guide-body">'
          + esc(toggleLabel) + "</button>"
          + (state.collapsed ? "" : '<div class="et-guide-body" id="et-guide-body">' + topControls(tr.mode === "play" ? "Auto Play: lanjut bab" : "Lanjut ke bab berikutnya", true) + transitionHtml(tr)
            + '<p class="et-guide-txt" role="status">' + esc(endText()) + "</p>"
            + '<div class="et-guide-row"><button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-restart>Mulai ulang</button>'
            + restartJourney
            + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-exit>Keluar</button>'
            + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-catalog>Katalog</button></div></div>');
        return;
      }
      card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '" aria-controls="et-guide-body">'
        + esc(toggleLabel) + "</button>"
        + (state.collapsed ? "" : '<div class="et-guide-body" id="et-guide-body">' + metaHtml()
          + '<p class="et-guide-txt" role="status">' + esc(endText()) + "</p>"
          + (state.observed || state.prevObserved ? '<p class="et-guide-obs">Hasil terakhir terlihat: ' + esc(state.observed || state.prevObserved) + "</p>" : "")
          + endButtons
          + '<div class="et-guide-row"><button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-restart>Mulai ulang</button>'
          + restartJourney
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-exit>Keluar</button>'
          + '<button type="button" class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-catalog>Katalog</button></div></div>');
      return;
    }
    var routeStep = !!s.route;
    // First step of studio-prep only: visible example-CSV download. The
    // data URI is an inline encoded literal matching studio.js exactly
    // (outlet_id,tanggal,kategori,jumlah + the two example rows).
    var csvLink = (active.id === "studio-prep" && state.idx === 0)
      ? '<p style="margin:0 0 10px"><a class="btn et-guide-btn" data-variant="outline" data-size="sm" data-et-csv-download download="contoh-studio-prep.csv" href="data:text/csv;charset=utf-8,outlet_id%2Ctanggal%2Ckategori%2Cjumlah%0AO-KGF%2C2026-11-01%2CElektronik%2C12%0AO-KMG%2C2026-11-01%2CF%26B%2C30" style="display:inline-flex;align-items:center;text-decoration:none">Unduh CSV contoh</a></p>'
      : "";
    var exp = expectText();
    var obsLine = state.observed
      ? '<p class="et-guide-obs">Hasil yang terlihat: ' + esc(state.observed) + "</p>"
      : (state.prevObserved ? '<p class="et-guide-obs">Hasil langkah sebelumnya: ' + esc(state.prevObserved) + "</p>" : "");
    var expLine = exp ? '<p class="et-guide-meta">Hasil yang diharapkan: ' + esc(exp) + "</p>" : "";
    var errLine = state.error
      ? '<p class="et-guide-err" role="alert">' + esc(state.error) + "</p>" : "";
    var noticeLine = state.notice
      ? '<p class="et-guide-trans" role="status">' + esc(state.notice) + "</p>" : "";
    var retryBtn = state.error
      ? '<div class="et-guide-row"><button type="button" class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-retry>Coba lagi langkah ini</button></div>'
      : "";
    var playLabel = isPlaying ? "Auto Play berjalan\u2026" : "Auto Play";
    card.innerHTML = '<button type="button" class="et-guide-toggle" data-et-toggle aria-expanded="' + (!state.collapsed) + '" aria-controls="et-guide-body">'
      + esc(active.title || "Panduan") + " — Langkah " + (state.idx + 1) + "/" + totalSteps() + "</button>"
      + (state.collapsed ? "" : '<div class="et-guide-body" id="et-guide-body">' + topControls(playLabel, false)
        + '<p class="et-guide-prog">Langkah ' + (state.idx + 1) + " dari " + totalSteps() + "</p>"
        + metaHtml()
        + '<p class="et-guide-txt">' + esc(s.instruction || "") + "</p>"
        + expLine + obsLine + errLine + noticeLine
        + csvLink
        + '<div class="et-guide-row">'
        + (routeStep ? '<a class="btn et-guide-btn" data-variant="primary" data-size="sm" data-et-route href="#/' + esc(s.route) + '" style="display:inline-flex;align-items:center;text-decoration:none">Buka layar ini</a>' : "")
        + "</div>"
        + retryBtn
        + tailRow()
        + "</div>");
  }

  function setPlaying(v) { isPlaying = !!v; demo.playing = isPlaying; }
  function abortCurrent(intent) {
    state.abortIntent = intent || "pause";
    if (state.currentCtrl) { try { state.currentCtrl.abort(); } catch (e) {} }
  }
  function cancelTransitionTimer() {
    state.transGen++;
    if (state.transTimer) { clearTimeout(state.transTimer); state.transTimer = null; }
  }
  function scheduleAutoTransition() {
    var tr = state.pendingTransition;
    if (!tr || tr.mode !== "play" || !tr.atEnd) return;
    cancelTransitionTimer();
    var gen = state.transGen;
    var ms = Math.max(1100, paceMs);
    state.transTimer = setTimeout(function () {
      state.transTimer = null;
      if (state.dead || gen !== state.transGen) return;
      var cur = state.pendingTransition;
      if (!cur || cur.mode !== "play" || !cur.atEnd) return;
      if (!state.journeyAutoplay || state.modeManual || isPlaying) return;
      if (document.hidden) {
        cancelTransitionTimer();
        state.journeyAutoplay = false;
        state.modeManual = true;
        state.notice = "Auto Play dijeda karena tab ini tidak terlihat. Tekan Auto Play untuk melanjutkan.";
        if (!state.dead) render();
        return;
      }
      confirmTransition();
    }, ms);
  }
  function pausePlayback(intent, notice) {
    cancelTransitionTimer();
    if (state.bootTimer) { clearTimeout(state.bootTimer); state.bootTimer = null; }
    state.bootGen++;
    state.playGen++;
    state.loopRunning = false;
    abortCurrent(intent || "pause");
    state.currentCtrl = null;
    setPlaying(false);
    state.hotEl = null;
    state.matched = { idx: -1, token: -1, event: false, route: false };
    if (notice) state.notice = notice;
    ring.style.display = "none";
  }
  function teardown() {
    state.dead = true;
    state.bootGen = -1;
    if (state.bootTimer) { clearTimeout(state.bootTimer); state.bootTimer = null; }
    pausePlayback("exit");
    if (state.mo) { state.mo.disconnect(); state.mo = null; }
    if (state.dlgMo) { state.dlgMo.disconnect(); state.dlgMo = null; }
    if (state.raf) cancelAnimationFrame(state.raf);
    demo.active = null;
    host.remove();
    ring.remove();
  }

  function confirmTransition() {
    cancelTransitionTimer();
    var tr = state.pendingTransition;
    if (!tr) return;
    var to = findChapter(tr.toId);
    if (!to) { state.error = "Bab berikutnya tidak tersedia."; state.pendingTransition = null; render(); return; }
    cancelTransitionTimer();
    var slug = tr.journeySlug || (journey ? journeySlugOf(journey) : null);
    var written = writeHandoff({
      v: 1, ts: Date.now(), kind: tr.mode === "play" ? "play" : "manual",
      chapterId: to.id, journeySlug: slug, pace: paceNameFor(paceMs),
      results: snapshotResults(),
    });
    if (!written) {
      pausePlayback("pause");
      state.error = "Tidak dapat menyimpan perpindahan autoplay. Buka bab berikutnya secara manual dari katalog.";
      state.pendingTransition = null;
      render();
      return;
    }
    pausePlayback("exit");
    location.assign(scenarioUrl(to.id, slug));
  }

  function goNextAuto() {
    var next = journeyNext();
    if (!next) return;
    // Explicit click at a paused boundary: play the NEXT chapter only.
    // The ended chapter is not replayed in place.
    writeHandoff({
      v: 1, ts: Date.now(), kind: "play", chapterId: next.id,
      journeySlug: journeySlugOf(journey), pace: paceNameFor(paceMs),
      results: snapshotResults(),
    });
    pausePlayback("exit");
    location.assign(scenarioUrl(next.id, journeySlugOf(journey)));
  }

  function goNextManual() {
    var next = journeyNext();
    if (!next) return;
    // Explicit click: direct manual handoff (journey context carried).
    writeHandoff({
      v: 1, ts: Date.now(), kind: "manual", chapterId: next.id,
      journeySlug: journeySlugOf(journey), pace: paceNameFor(paceMs),
      results: snapshotResults(),
    });
    location.assign(scenarioUrl(next.id, journeySlugOf(journey)));
  }

  function restartJourney() {
    if (!journey || !journey.chapters.length) return;
    var first = findChapter(journey.chapters[0]);
    if (!first) return;
    writeHandoff({
      v: 1, ts: Date.now(), kind: state.journeyAutoplay ? "play" : "manual",
      chapterId: first.id, journeySlug: journeySlugOf(journey),
      pace: paceNameFor(paceMs), results: [],
    });
    pausePlayback("exit");
    location.assign(scenarioUrl(first.id, journeySlugOf(journey)));
  }

  card.addEventListener("click", function (e) {
    e.stopPropagation();
    if (state.dead) return;
    if (e.target.closest("[data-et-toggle]")) {
      var hadFocus = card.contains(e.target) && document.activeElement === e.target.closest("[data-et-toggle]");
      state.collapsed = !state.collapsed; render();
      if (hadFocus) { var t = card.querySelector("[data-et-toggle]"); if (t) t.focus(); }
      return;
    }
    if (e.target.closest("[data-et-pause]")) {
      cancelTransitionTimer();
      if (state.pendingTransition) { state.pendingTransition = null; state.journeyAutoplay = false; render(); return; }
      if (isPlaying) { pausePlayback("pause"); state.notice = "Putar otomatis dijeda."; render(); }
      return;
    }
    if (e.target.closest("[data-et-play]")) {
      if (state.pendingTransition) return;
      if (state.ended) { if (journeyNext()) goNextAuto(); return; }
      startPlayback(true);
      return;
    }
    if (e.target.closest("[data-et-retry]")) {
      if (state.pendingTransition) return;
      state.error = null;
      startPlayback(true);
      return;
    }
    if (e.target.closest("[data-et-manual]")) {
      cancelTransitionTimer();
      if (state.pendingTransition) { state.pendingTransition.mode = "manual"; state.journeyAutoplay = false; confirmTransition(); return; }
      if (isPlaying) pausePlayback("manual");
      state.modeManual = true;
      state.journeyAutoplay = false;
      state.notice = null;
      render();
      return;
    }
    if (e.target.closest("[data-et-next-auto]")) { goNextAuto(); return; }
    if (e.target.closest("[data-et-next]")) {
      if (state.pendingTransition) { confirmTransition(); return; }
      goNextManual();
      return;
    }
    if (e.target.closest("[data-et-restart-journey]")) { restartJourney(); return; }
    if (e.target.closest("[data-et-restart]")) { pausePlayback("exit"); state.journeyAutoplay = false; demo.start(active.id); return; }
    if (e.target.closest("[data-et-exit]")) { teardown(); demo.exit(); return; }
    if (e.target.closest("[data-et-catalog]")) { teardown(); location.assign(demo.catalogUrl()); return; }
    if (e.target.closest("[data-et-skip]")) {
      if (state.pendingTransition) return;
      if (isPlaying) { abortCurrent("skip"); return; }
      advance("skipped");
      return;
    }
  });
  document.addEventListener("keydown", function (e) {
    if (state.dead || e.key !== "Escape" || state.collapsed) return;
    if (!card.contains(e.target) && e.target !== document.body) return;
    state.collapsed = true; render();
    var t = card.querySelector("[data-et-toggle]"); if (t) t.focus();
  });
  card.addEventListener("change", function (e) {
    var sel = e.target.closest ? e.target.closest("[data-et-pace]") : null;
    if (!sel) return;
    var v = Number(sel.value);
    if (isFinite(v) && v > 0) paceMs = v;
  });

  // kind: "done" (real success / mounted route / resolved playback run) or
  // "skipped" (guide button). Playback completion calls this only after
  // ETPlayback.run resolved; manual events call it only while not playing.
  function advance(kind) {
    if (state.ended || state.dead) return;
    var s = step();
    if (!s) return;
    var wasLast = state.idx === totalSteps() - 1;
    var chapterDoneCount = null;
    if (kind === "skipped") state.skipped.push(state.idx);
    else {
      state.done.push(state.idx);
      if (state.observed) state.observedList[state.idx] = state.observed;
      state.prevObserved = state.observed || state.prevObserved;
    }
    if (!isPlaying) { state.modeManual = true; state.journeyAutoplay = false; }
    if (kind === "skipped" && wasLast) state.prevObserved = state.prevObserved || "";
    state.idx++;
    state.observed = "";
    state.scrolledFor = -1;
    state.hotEl = null;
    state.matched = { idx: -1, token: -1, event: false, route: false };
    chapterDoneCount = state.done.length;
    if (state.idx >= totalSteps()) {
      state.ended = true;
      var next = journeyNext();
      // Auto-carry consent only after an actually successful (not partially
      // skipped) chapter in whole-journey Auto Play.
      var fullySuccessful = chapterDoneCount === totalSteps() && state.skipped.length === 0;
      if (next && state.journeyAutoplay && !state.modeManual && kind === "done" && fullySuccessful) {
        state.pendingTransition = {
          toId: next.id, journeySlug: journeySlugOf(journey), mode: "play", atEnd: true,
        };
      } else if (next) {
        state.pendingTransition = null;
        state.journeyAutoplay = false;
      }
    }
    state.collapsed = false;
    render();
    if (state.pendingTransition && state.ended) scheduleAutoTransition();
    focusStep();
  }

  function visibleVersion(el) {
    if (!el) return null;
    if (el.tagName === "INPUT" && (el.type === "file" || !el.offsetParent)) {
      var lab = el.closest ? el.closest("label") : null;
      if (lab) return lab;
    }
    return el;
  }
  function targetEl() {
    var s = step();
    if (!s || s.route || !s.target) return null;
    var el = null;
    try { el = document.querySelector(s.target); } catch (e) { return null; }
    if (!el) return null;
    return visibleVersion(el);
  }

  function placeRing(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) { ring.style.display = "none"; return; }
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) { ring.style.display = "none"; return; }
    ring.style.display = "block";
    var parent = ring.parentNode;
    if (parent && parent !== document.body) {
      var pr = parent.getBoundingClientRect();
      ring.style.position = "absolute";
      ring.style.left = (r.left - pr.left - (parent.clientLeft || 0) + (parent.scrollLeft || 0) - 6) + "px";
      ring.style.top = (r.top - pr.top - (parent.clientTop || 0) + (parent.scrollTop || 0) - 6) + "px";
    } else {
      ring.style.position = "fixed";
      ring.style.left = (r.left - 6) + "px";
      ring.style.top = (r.top - 6) + "px";
    }
    ring.style.width = (r.width + 12) + "px";
    ring.style.height = (r.height + 12) + "px";
  }

  // --- Modal dialog parking ------------------------------------------------
  function openDialog() {
    var ds = document.querySelectorAll("dialog[open]");
    for (var i = ds.length - 1; i >= 0; i--) {
      try { if (typeof ds[i].showModal === "function") return ds[i]; } catch (e) {}
    }
    return ds.length ? ds[ds.length - 1] : null;
  }
  function parkGuide() {
    if (state.dead) return;
    var dlg = openDialog();
    if (dlg && dlg.id === "et-document-brief-drawer") dlg = null;
    var panel = null;
    if (dlg) {
      try { panel = dlg.querySelector(":scope > div:first-child"); } catch (e) { panel = null; }
      if (!panel) return;
    }
    var want = panel || document.body;
    if (state.inDialog === want) return;
    state.inDialog = want;
    host.classList.toggle("et-in-dialog", !!dlg);
    want.appendChild(host);
    want.appendChild(ring);
    locate();
  }

  // locate() NEVER scrolls (except its ring placement). During playback the
  // element E is about to act on (hotEl) wins over the step target hint.
  function locate() {
    if (state.ended || state.dead) { ring.style.display = "none"; return; }
    if (state.pendingTransition) { ring.style.display = "none"; return; }
    var s = step();
    if (!s || s.route) {
      if (isPlaying && state.hotEl) { placeRing(visibleVersion(state.hotEl)); return; }
      ring.style.display = "none"; return;
    }
    if (isPlaying && state.hotEl) { placeRing(visibleVersion(state.hotEl)); return; }
    placeRing(targetEl());
  }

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
          scrollIntoViewNotObscured(el);
        }
        placeRing(el);
        return;
      }
      if (tries++ < 40) state.raf = requestAnimationFrame(poll);
    })();
  }

  // --- Auto Play orchestration --------------------------------------------
  function sleepAbortable(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) { reject(abortErr()); return; }
      var t = setTimeout(function () { cleanup(); resolve(); }, ms);
      function onAbort() { cleanup(); reject(abortErr()); }
      function cleanup() {
        clearTimeout(t);
        if (signal && signal.removeEventListener) signal.removeEventListener("abort", onAbort);
      }
      if (signal && signal.addEventListener) signal.addEventListener("abort", onAbort, { once: true });
    });
  }
  function abortErr() {
    var e = new Error("Dibatalkan.");
    e.name = "AbortError";
    return e;
  }
  function waitReady(signal) {
    // Wait for the authorized initial page mount (router calls
    // demo._onRouteMounted only after a permitted page mounts). Do NOT
    // require s.target: the action sequence may be what opens it, and the
    // playback engine already waits for each action target. Only the
    // initial route-mount gate lives here.
    var budget = Math.min(20000, Math.max(8000, paceMs * 4));
    var deadline = Date.now() + budget;
    return new Promise(function (resolve, reject) {
      (function poll() {
        if (signal && signal.aborted) { reject(abortErr()); return; }
        if (state.mountCount > 0 && state.mountedNavId) { resolve(); return; }
        if (Date.now() >= deadline) {
          reject(new Error("Halaman yang sesuai belum tampil. Periksa akun demo, lalu coba lagi."));
          return;
        }
        setTimeout(poll, 100);
      })();
    });
  }
  function routeRecipe(s) {
    return {
      expect: "Halaman " + s.route + " tampil.",
      act: async function (a) { await a.click("[data-et-route]"); },
      read: function () {
        return (state.matched.route && state.matched.idx === state.idx)
          ? "Halaman " + s.route + " tampil." : "";
      },
    };
  }
  function scrollIntoViewNotObscured(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: "center", inline: "nearest" }); } catch (e) { return; }
    try {
      var gr = host.getBoundingClientRect();
      var r = el.getBoundingClientRect();
      if (!gr.width || !gr.height) return;
      var overlapX = r.right > gr.left && r.left < gr.right;
      var overlapY = r.bottom > gr.top && r.top < gr.bottom;
      if (!overlapX || !overlapY) return;
      var freeCenter = gr.top < window.innerHeight / 2 ? (gr.bottom + window.innerHeight) / 2 : gr.top / 2;
      var dy = (r.top + r.height / 2) - freeCenter;
      if (Math.abs(dy) > 4) window.scrollBy(0, dy);
      var r2 = el.getBoundingClientRect();
      if (r2.bottom > gr.top && r2.top < gr.bottom && r2.right > gr.left && r2.left < gr.right) {
        try { el.scrollIntoView({ block: gr.top < window.innerHeight / 2 ? "end" : "start", inline: "nearest" }); } catch (e2) {}
      }
    } catch (e) {}
  }
  function onTarget(el) {
    state.hotEl = el || null;
    var v = visibleVersion(el);
    if (!v) return;
    try {
      var r = v.getBoundingClientRect();
      var vh = window.innerHeight || 0;
      var gr = host.getBoundingClientRect();
      var obscured = gr.width && r.bottom > gr.top && r.top < gr.bottom && r.right > gr.left && r.left < gr.right;
      if (r.bottom < 0 || r.top > vh || obscured) scrollIntoViewNotObscured(v);
    } catch (e) {}
    placeRing(v);
  }
  function resetChapterProgress() {
    cancelTransitionTimer();
    if (state.bootTimer) { clearTimeout(state.bootTimer); state.bootTimer = null; }
    state.bootGen = -1;
    state.idx = 0; state.done = []; state.skipped = []; state.observedList = {};
    state.ended = false; state.error = null; state.observed = ""; state.prevObserved = ""; state.notice = null;
    state.pendingTransition = null; state.scrolledFor = -1; state.hotEl = null;
    state.matched = { idx: -1, token: -1, event: false, route: false };
  }

  function startPlayback(explicitConsent) {
    if (state.dead || isPlaying || state.loopRunning || state.pendingTransition) return;
    if (state.ended) resetChapterProgress();
    if (!step()) return;
    if (state.loopRunning) return;
    var engine = window.ETPlayback;
    state.modeManual = false;
    state.everPlayed = true;
    if (explicitConsent === true) state.journeyAutoplay = !!journey;
    state.error = null;
    state.notice = null;
    state.collapsed = false;
    state.playGen++;
    var gen = state.playGen;
    setPlaying(true);
    render();
    runLoop(gen);
  }

  async function runLoop(gen) {
    var ctrl = null;
    state.loopRunning = true;
    state.loopGen = gen;
    while (gen === state.playGen && !state.dead && !state.ended && !state.pendingTransition) {
      var s = step();
      if (!s) break;
      var rec = null;
      if (s.route) {
        rec = routeRecipe(s);
      } else {
        rec = recipeFor(state.idx);
        if (!rec || typeof rec.act !== "function" || typeof rec.read !== "function") {
          state.error = "Resep autoplay untuk langkah " + (state.idx + 1)
            + " tidak tersedia. Kerjakan langkah ini secara manual, atau coba lagi nanti.";
          break;
        }
      }
      var engine = window.ETPlayback;
      if (!engine || typeof engine.run !== "function") {
        state.error = "Mesin autoplay belum tersedia. Kerjakan langkah ini secara manual.";
        break;
      }
      ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var signal = ctrl ? ctrl.signal : undefined;
      state.currentCtrl = ctrl;
      state.abortIntent = null;
      state.error = null;
      state.observed = "";
      var token = ++state.runToken;
      state.matched = { idx: state.idx, token: token, event: false, route: false };
      state.hotEl = null;
      state.collapsed = false;
      render();
      focusStep();
      var stepIdx = state.idx;
      try {
        await sleepAbortable(paceMs, signal);
        if (gen !== state.playGen || state.dead) break;
        // Fresh match window: only events/mounts from this run count.
        state.matched = { idx: stepIdx, token: token, event: false, route: false };
        await waitReady(signal);
        if (gen !== state.playGen || state.dead) break;
        var observed = await engine.run(rec, signal, onTarget, function () {
          return state.matched.token === token && state.matched.idx === stepIdx
            && (state.matched.event || state.matched.route);
        });
        if (gen !== state.playGen || state.dead || state.idx !== stepIdx) break;
        state.observed = String(observed == null ? "" : observed);
        if (state.currentCtrl === ctrl) state.currentCtrl = null;
        advance("done"); // ended here may set pendingTransition (journey)
      } catch (e) {
        if (state.currentCtrl === ctrl) state.currentCtrl = null;
        var aborted = (signal && signal.aborted) || (e && e.name === "AbortError");
        if (aborted && state.abortIntent === "skip" && gen === state.playGen && !state.dead) {
          state.abortIntent = null;
          state.observed = "";
          advance("skipped");
          continue;
        }
        if (aborted || gen !== state.playGen) {
          // Pause / manual / navigation / exit already handled their UI.
          break;
        }
        state.error = "Langkah " + (stepIdx + 1) + " gagal: "
          + ((e && e.message) ? String(e.message) : "hasil yang diharapkan tidak tampil.");
        state.observed = "";
        break;
      }
    }
    var interrupted = false;
    if (state.dead || gen !== state.playGen) interrupted = true;
    if (state.currentCtrl === ctrl) state.currentCtrl = null;
    if (interrupted) { /* paused/restarted: newer run owns flags */ }
    if (gen === state.playGen && state.loopGen === gen) { state.loopRunning = false; state.loopGen = -1; }
    state.hotEl = null;
    if (gen === state.playGen) setPlaying(false);
    if (!state.dead && gen === state.playGen) { render(); locate(); }
  }

  // demo.play implementation (same chapter = play in place; other chapter =
  // paused transition explanation first, navigation only on confirmation).
  playChapter = function (id, journeySlug) {
    var j = findJourney(journeySlug) || findJourney(id);
    var ch = findChapter(id);
    if (!ch && j && j.chapters && j.chapters.length) ch = findChapter(j.chapters[0]);
    if (!ch) return false;
    var slug = j ? journeySlugOf(j) : (journeySlug || null);
    if (j && !journeyHasChapter(j, ch.id)) { j = null; slug = journeySlug || null; }
    if (ch.id === active.id && (!slug || !journey || slug === journeySlugOf(journey))) {
      if (state.pendingTransition) return false;
      startPlayback(true);
      return true;
    }
    // Cross-chapter/data-contoh switch: pause first, explain, let the user
    // confirm (data-et-next) or choose manual — never switch silently.
    if (isPlaying) pausePlayback("pause", "Putar otomatis dijeda sebelum berpindah bab.");
    state.pendingTransition = { toId: ch.id, journeySlug: slug, mode: "play", atEnd: false };
    state.collapsed = false;
    render();
    return true;
  };

  window.addEventListener("et:success", function (e) {
    var s = step();
    if (state.ended || state.dead || !s || s.route || state.pendingTransition) return;
    if (isPlaying) {
      // Do NOT advance here: only flag the match. The step advances when
      // ETPlayback.run resolves (match AND truthy read()).
      if (e && e.detail === s.event && state.matched.idx === state.idx && state.matched.token === state.runToken) {
        state.matched.event = true;
      }
      return;
    }
    if (e && e.detail === s.event) advance("done");
  });

  // Route steps: NO hashchange advance here. js/core/router.js calls
  // demo._onRouteMounted(navId) after a permitted page actually mounts in
  // renderRoute (denied/error/landing-fallback mounts do not count), and
  // only then does a route step complete. hashchange only re-places the ring
  // (plus the playback navigation guard below).
  demo._onRouteMounted = function (navId) {
    // Record every authorized mount (router calls only after permitted mount).
    // waitReady gates on this; verify correct chapter account when exposed.
    if (!state.dead) {
      var authEmail = null;
      try { authEmail = (window.App && window.App.state && window.App.state.auth && window.App.state.auth.email) || null; } catch (e) {}
      if (!active.email || !authEmail || authEmail === active.email) {
        state.mountedNavId = navId || state.mountedNavId;
        state.mountCount++;
      }
    }
    var s = step();
    if (state.ended || state.dead || !s || !s.route || state.pendingTransition) return;
    if (navId !== s.route) return;
    if (isPlaying) {
      if (state.matched.idx === state.idx && state.matched.token === state.runToken) {
        state.matched.route = true;
      }
      return;
    }
    advance("done");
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

  window.addEventListener("hashchange", function () {
    // Navigation guard: while playing, an unexpected hash change (the user
    // navigated, or a page link fired) pauses playback instead of letting
    // the old run act on the wrong page. The current route step's own
    // [data-et-route] click is the one expected hash change.
    if (!state.dead && state.pendingTransition) { cancelTransitionTimer(); state.pendingTransition = null; state.journeyAutoplay = false; }
    if (isPlaying && !state.dead) {
      var s = step();
      var expected = s && s.route && location.hash === "#/" + s.route;
      if (!expected) pausePlayback("nav", "Putar otomatis dijeda karena halaman berubah.");
    }
    locate();
  });
  window.addEventListener("pagehide", function () { cancelTransitionTimer(); if (isPlaying || state.pendingTransition) { state.pendingTransition = null; pausePlayback("pause"); } });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden || state.dead) return;
    if (state.pendingTransition) {
      cancelTransitionTimer();
      state.journeyAutoplay = false;
      state.modeManual = true;
      state.notice = "Auto Play dijeda karena tab ini tidak terlihat. Tekan Auto Play untuk melanjutkan.";
      render();
    } else if (isPlaying) {
      pausePlayback("pause", "Putar otomatis dijeda karena tab ini tidak terlihat.");
      render();
    }
  });
  window.addEventListener("pageshow", function (e) {
    if (e && e.persisted && isPlaying) pausePlayback("pause", "Putar otomatis dijeda.");
  });
  window.addEventListener("resize", function () { parkGuide(); locate(); });
  window.addEventListener("scroll", locate, true);

  state.mo = new MutationObserver(function () { locate(); });
  state.mo.observe(document.body, { childList: true, subtree: true });

  state.dlgMo = new MutationObserver(function () { parkGuide(); });
  state.dlgMo.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("close", function () { parkGuide(); }, true);

  render();
  parkGuide();
  focusStep();

  // Explicit Auto Play opt-in from the catalog arrived via the one-shot
  // handoff: start now (the loop waits per-step delay and waits for the
  // correct page/target before acting, so a slow mount cannot race it).
  // A plain load/reload/back has no handoff and stays manual.
  if (handoffPlay) {
    state.bootGen++;
    var bootGenVal = state.bootGen;
    state.bootTimer = setTimeout(function () {
      state.bootTimer = null;
      if (state.dead || bootGenVal !== state.bootGen) return;
      if (!state.ended && !state.pendingTransition) startPlayback(true);
    }, 0);
  }
})();
