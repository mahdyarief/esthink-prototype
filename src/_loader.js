// esp loader: tiny CommonJS-like registry for classic <script> files (file:// safe).
// esp.require(fromId, spec) resolves ./ ../ against fromId's dir trying x.js,
// x/index.js; caches exports; circular requires get partial exports (CommonJS-like).
(function (global) {
  "use strict";
  var factories = {}; // id -> factory(require, module, exports)
  var cache = {}; // id -> module object, set BEFORE factory runs (circular-safe)
  var GLOBALS = { "react": "React", "react-dom": "ReactDOM", "react-dom/client": "ReactDOM", // bare spec -> window global
    "recharts": "Recharts", "lucide-react": "LucideReact", "leaflet": "L", "prop-types": "PropTypes" };
  function dirOf(id) { var i = id ? id.lastIndexOf("/") : -1; return i < 0 ? "" : id.slice(0, i); }
  function joinNorm(dir, spec) { // join + normalize ./ ../ ; null if escapes root
    var parts = (dir ? dir.split("/") : []).concat(spec.split("/")), out = [], i, p;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (p === "" || p === ".") continue;
      if (p === "..") { if (!out.length) return null; out.pop(); } else out.push(p);
    }
    return out.join("/");
  }
  function candidates(base) { // mirror of the converter's Node-side resolver
    if (!base) return [];
    if (base.slice(-4) === ".jsx") return [base.slice(0, -4) + ".js"];
    if (base.slice(-3) === ".js") return [base];
    return [base + ".js", base + "/index.js"];
  }
  function load(id) {
    if (cache[id]) return cache[id].exports;
    var module = { exports: {} };
    cache[id] = module;
    try {
      factories[id](function (spec) { return requireFrom(id, spec); }, module, module.exports);
    } catch (e) { delete cache[id]; throw e; }
    return module.exports;
  }
  function requireFrom(fromId, spec) {
    if (Object.prototype.hasOwnProperty.call(GLOBALS, spec)) {
      var g = global[GLOBALS[spec]];
      if (g === undefined) throw new Error('esp: global window.' + GLOBALS[spec] +
        ' missing for module "' + spec + '" required from "' + (fromId || "<boot>") + '"');
      return g;
    }
    if (spec.slice(0, 2) === "./" || spec.slice(0, 3) === "../") {
      var base = joinNorm(dirOf(fromId), spec), cands = candidates(base), i;
      if (base === null) throw new Error('esp: module "' + spec + '" required from "' +
        (fromId || "<boot>") + '" escapes the module root');
      for (i = 0; i < cands.length; i++) if (factories[cands[i]]) return load(cands[i]);
      throw new Error('esp: cannot find module "' + spec + '" required from "' +
        (fromId || "<boot>") + '" (tried: ' + cands.join(", ") + ")");
    }
    throw new Error('esp: unknown module "' + spec + '" required from "' +
      (fromId || "<boot>") + '" (no global mapping)');
  }
  global.esp = {
    define: function (id, factory) { factories[id] = factory; },
    require: requireFrom
  };
})(window);
