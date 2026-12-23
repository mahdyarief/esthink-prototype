// App core namespace: h/raw/css templating, lazy module loading (App.load),
// esp lib loading (App.lib/App.libSync), page registry. See V2-CONTRACTS SS1-2.
(function () {
  "use strict";

  var thrower = function (name) {
    return function () { throw new Error("React not available (removed) (" + name + ")"); };
  };
  var reactStub = {};
  ["useState", "useEffect", "useMemo", "useRef", "useCallback", "useContext", "useReducer", "useLayoutEffect", "memo", "forwardRef", "createElement", "Fragment", "Suspense", "StrictMode"].forEach(function (n) {
    reactStub[n] = thrower(n);
  });
  reactStub.default = reactStub;
  window.React = reactStub;
  window.ReactDOM = { createRoot: thrower("ReactDOM.createRoot"), render: thrower("ReactDOM.render") };

  var App = (window.App = window.App || {});

  function Trusted(s) {
    // Safe value: if given another Safe, keep its html as-is (no double-escape).
    this.__html = (s && typeof s === "object" && typeof s.__html === "string") ? s.__html : String(s == null ? "" : s);
  }
  Trusted.prototype.toString = function () { return this.__html; };
  Trusted.prototype.valueOf = function () { return this.__html; };
  function isSafe(v) {
    return v instanceof Trusted || (v && typeof v === "object" && typeof v.__html === "string");
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function valueToHtml(v) {
    if (v == null || v === false) return "";
    if (isSafe(v)) return v.__html;
    if (Array.isArray(v)) return v.map(valueToHtml).join("");
    return escapeHtml(v);
  }
  // h`...` tagged template: interpolations escaped, arrays joined, false/null -> ''.
  function h(strings) {
    var out = "";
    for (var i = 0; i < strings.length; i++) {
      out += strings[i];
      if (i + 1 < arguments.length) out += valueToHtml(arguments[i + 1]);
    }
    return new Trusted(out);
  }
  function raw(s) { return isSafe(s) ? s : new Trusted(s); }

  var UNITLESS = { lineHeight: 1, flex: 1, opacity: 1, zIndex: 1, fontWeight: 1, order: 1, flexGrow: 1, flexShrink: 1 };
  function css(obj) {
    if (!obj) return "";
    var parts = [];
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v == null || v === false) return;
      var prop = k.replace(/[A-Z]/g, function (c) { return "-" + c.toLowerCase(); });
      var val = (typeof v === "number" && !UNITLESS[k]) ? v + "px" : String(v);
      parts.push(prop + ":" + val);
    });
    return parts.join(";");
  }

  function load(paths) {
    var list = Array.isArray(paths) ? paths : [paths];
    return Promise.all(list.map(function (path) {
      return import(new URL(path, document.baseURI).href).catch(function (e) {
        throw new Error("Gagal memuat " + path + ": " + (e && e.message ? e.message : e));
      });
    })).then(function () { return true; });
  }

  function normalizeLibId(id) {
    var x = String(id || "");
    if (x.indexOf("lib/") !== 0) x = "lib/" + x.replace(/^\.\//, "");
    if (x.slice(-3) !== ".js") x += ".js";
    return x;
  }
  function closure(id) {
    var seen = {}, order = [];
    (function visit(mid) {
      if (seen[mid]) return;
      seen[mid] = true;
      var deps = (window.LIB_DEPS && window.LIB_DEPS[mid]) || [];
      deps.forEach(visit);
      order.push(mid);
    })(id);
    return order;
  }
  // App.lib(id) -> Promise<exports>: loads transitive closure, then esp.require.
  function lib(id) {
    var mid = normalizeLibId(id);
    var files = closure(mid).map(function (d) { return "src/" + d; });
    return load(files).then(function () { return libSync(mid); });
  }
  function libSync(id) {
    var mid = normalizeLibId(id);
    try {
      return window.esp.require(null, "./" + mid);
    } catch (e) {
      throw new Error("libSync(" + mid + ") belum dimuat: " + (e && e.message ? e.message : e));
    }
  }

  var pages = {};
  App.h = h; App.raw = raw; App.css = css;
  App.load = load; App.lib = lib; App.libSync = libSync;
  App._pages = pages;
  App._libLoaded = {};
  // page(navId, renderFn): renderFn(el, ctx) -> cleanup? (may be async)
  App.page = function (navId, renderFn) { pages[navId] = renderFn; };
  App.state = App.state || null;
  // icon(): js/ui/icons.js overwrites this (returns Safe via App.raw); fallback is Safe empty.
  if (typeof App.icon !== "function") App.icon = function () { return raw(""); };
  App.ui = App.ui || {};
  App.navigate = function (navId, params) {
    if (window.__v2Navigate) return window.__v2Navigate(navId, params);
    location.hash = "#/" + navId;
  };
  // success(detail): langkah Auto Play selesai; js/demo/runtime.js mendengarkan 'et:success'.
  App.success = function (detail) { window.dispatchEvent(new CustomEvent("et:success", { detail: detail })); };
  App.clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  App._escape = escapeHtml;
  App._Trusted = Trusted;
})();
