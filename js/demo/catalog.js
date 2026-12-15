// Katalog perjalanan terpandu ESTHINK.
// Halaman mandiri publik sebelum masuk. Masuk lewat ?app=esthink#/journeys.
// Bab dibaca dari window.ETChapters.
// File ini tidak punya import. File ini tidak mengubah router, layout,
// App.state, atau storage.
(function () {
  "use strict";

  var App = window.App || {};
  var STYLE_ID = "et-catalog-style";

  var CSS = [
    ".et-cat{height:100vh;height:100dvh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;background:var(--bg-base);color:var(--text-100);padding-bottom:calc(24px + env(safe-area-inset-bottom,0px))}",
    ".et-cat-inner{width:100%;max-width:1080px;margin:0 auto;padding:20px 16px 32px;box-sizing:border-box}",
    ".et-cat-head{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px;margin-bottom:6px}",
    ".et-cat-title{font-family:var(--font-sans);font-size:24px;font-weight:700;line-height:1.3;letter-spacing:normal;text-wrap:balance;margin:0}",
    ".et-cat-sub{font-size:13px;color:var(--text-300);line-height:1.5;margin:6px 0 0;max-width:720px}",
    ".et-cat-actions{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto}",
    ".et-cat-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:18px 0 6px}",
    ".et-cat-filters .et-cat-field{display:flex;flex-direction:column;gap:5px}",
    ".et-cat-filters label{font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.08em}",
    ".et-cat-filters .input,.et-cat-filters .select{min-height:40px}",
    ".et-cat-count{font-size:12px;color:var(--text-300);margin:10px 0 0}",
    ".et-cat-group-h{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--cyan);margin:26px 0 8px}",
    ".et-cat-tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--border-dim);border-radius:var(--radius);background:var(--bg-elevated)}",
    "table.et-cat-table{width:100%;border-collapse:collapse;min-width:680px}",
    ".et-cat-table th{font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:var(--text-300);text-align:left;padding:10px 12px;border-bottom:1px solid var(--border-dim);white-space:nowrap}",
    ".et-cat-table td{font-size:13px;vertical-align:top;padding:12px;border-bottom:1px solid var(--border-dim);white-space:normal}",
    ".et-cat-table tr:last-child td{border-bottom:none}",
    ".et-cat-ch-title{font-weight:700;line-height:1.3}",
    ".et-cat-goal{font-size:12px;color:var(--text-300);line-height:1.45;margin-top:3px}",
    ".et-cat-meta{font-size:12px;color:var(--text-300);line-height:1.5;white-space:nowrap}",
    ".et-cat-outcome{font-size:12px;color:var(--text-300);line-height:1.45}",
    ".et-cat-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}",
    ".et-cat-chip{font-size:10.5px;font-family:var(--font-mono);border:1px solid var(--border-base);border-radius:999px;padding:2px 7px;color:var(--text-300)}",
    ".et-cat-start{white-space:nowrap}",
    ".et-cat-play{white-space:nowrap;margin-left:6px}",
    ".et-cat-play-j{margin-left:6px}",
    ".et-cat-journey{border:1px solid var(--border-dim);border-radius:var(--radius);background:var(--bg-elevated);padding:14px 14px 10px;margin:0 0 14px}",
    ".et-cat-journey-head{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start}",
    ".et-cat-journey-title{font-family:var(--font-display);font-size:17px;font-weight:800;line-height:1.25;margin:18px 0 0}",
    ".et-cat-journey-goal{font-size:12.5px;color:var(--text-300);line-height:1.5;margin:4px 0 0;max-width:760px}",
    ".et-cat-journey-meta{font-size:12px;color:var(--text-300);line-height:1.55;margin-top:8px}",
    ".et-cat-journey-meta b{color:var(--text-100)}",
    ".et-cat-journey-ch{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}",
    ".et-cat-journey-ch a{display:inline-flex;align-items:center;min-height:34px;padding:6px 10px;text-decoration:none;font-size:12px}",
    ".et-cat-reset{font-size:12px;line-height:1.5;border:1px dashed var(--border-base);border-radius:var(--radius);padding:9px 10px;margin-top:10px;color:var(--text-300)}",
    ".et-cat-reset b{color:var(--text-100)}",
    ".et-cat-view{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:16px 0 4px}",
    ".et-cat-view-label{font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.08em}",
    ".et-cat-view .btn{min-height:40px}",
    ".et-cat-view .btn[aria-pressed=\"true\"]{outline:2px solid var(--cyan);outline-offset:1px}",
    ".et-cat-journey-details{margin-top:10px}",
    ".et-cat-journey-details summary{cursor:pointer;font-size:12.5px;font-weight:700;color:var(--cyan);padding:8px 2px;overflow-wrap:anywhere}",
    ".et-cat-journey-details summary:focus-visible{outline:2px solid var(--cyan);outline-offset:2px;border-radius:2px}",
    ".et-cat-journey-head>div:first-child{min-width:0;flex:1 1 240px}",
    ".et-cat-journey-head .et-cat-actions{margin-left:0;max-width:100%}",
    ".et-cat-journey-head .btn{white-space:normal;text-align:center}",
    ".et-cat-journey-ch a{white-space:normal;text-align:left}",
    ".et-cat td:first-child{overflow-wrap:anywhere}",
    ".et-cat-play{margin-left:6px;white-space:normal}",
    ".et-cat-start{white-space:normal}",
    ".et-cat-view[hidden],.et-cat-pane[hidden]{display:none!important}",
    ".et-cat-empty{padding:28px 16px;text-align:center;border:1px solid var(--border-dim);border-radius:var(--radius);background:var(--bg-elevated)}",
    ".et-cat-empty h2{font-size:16px;margin:0 0 6px}",
    ".et-cat-empty p{font-size:13px;color:var(--text-300);margin:0 0 14px}",
    ".et-cat-free{display:inline-flex;align-items:center;gap:6px;min-height:36px;text-decoration:none}",
    ".et-cat-details{display:none;margin-top:8px}",
    ".et-cat-details summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--cyan);padding:8px 0}",
    ".et-cat-details summary:focus-visible{outline:2px solid var(--cyan);outline-offset:2px;border-radius:2px}",
    ".et-cat-details-body{margin-top:2px;padding-top:8px;border-top:1px solid var(--border-dim)}",
    ".et-cat-details dl{margin:0;display:grid;gap:8px}",
    ".et-cat-details dt{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--text-300)}",
    ".et-cat-details dd{margin:2px 0 0;font-size:12px;color:var(--text-300);line-height:1.45;overflow-wrap:anywhere;word-break:break-word}",
    "@media(max-width:700px){.et-cat-inner{padding:16px 12px 28px}.et-cat-title{font-size:20px}.et-cat-actions{margin-left:0}.et-cat-filters .et-cat-field{flex:1 1 100%}.et-cat-filters .input,.et-cat-filters .select{width:100%;box-sizing:border-box}table.et-cat-table{min-width:0}.et-cat-table th.et-cat-hide-m,.et-cat-table td.et-cat-hide-m{display:none}.et-cat-table td{padding:10px 8px}.et-cat-table td:first-child{min-width:0;overflow-wrap:anywhere}.et-cat-details{display:block}}"
  ].join("\n");

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function esc(s) {
    if (App._escape) return App._escape(s == null ? "" : s);
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function chapters() {
    var list = window.ETChapters;
    return Array.isArray(list) ? list.filter(function (c) { return c && c.id; }) : [];
  }
  function groups(list) {
    var out = [], seen = {};
    list.forEach(function (c) {
      var g = c.group || "Lainnya";
      if (!seen[g]) { seen[g] = true; out.push(g); }
    });
    return out;
  }
  function parseHashQuery() {
    var hash = location.hash || "";
    var m = hash.match(/^#\/journeys\?(.+)$/);
    var q = {};
    if (m) {
      try {
        new URLSearchParams(m[1]).forEach(function (v, k) { q[k] = v; });
      } catch (e) {}
    }
    return q;
  }
  function queryString(patch) {
    var q = parseHashQuery();
    Object.keys(patch).forEach(function (k) {
      if (patch[k] == null || patch[k] === "") delete q[k];
      else q[k] = patch[k];
    });
    var parts = [];
    ["search", "group", "view"].forEach(function (k) { if (q[k]) parts.push(k + "=" + encodeURIComponent(q[k])); });
    return parts.length ? "?" + parts.join("&") : "";
  }
  function setHash(patch) {
    var h = "#/journeys" + queryString(patch);
    if (location.hash !== h) {
      try { history.replaceState(null, "", h); }
      catch (e) { location.hash = h; }
    }
    render();
  }
  function matches(c, search, group) {
    if (group && (c.group || "") !== group) return false;
    if (!search) return true;
    var hay = [c.id, c.group, c.title, c.goal, c.role, c.email, c.prerequisite, c.outcome, c.startRoute,
      (c.fr || []).join(" ")].join(" ").toLowerCase();
    return hay.indexOf(search.toLowerCase()) >= 0;
  }
  function freeUseUrl() {
    var u = new URL(location.href);
    u.search = "?app=esthink";
    u.hash = "";
    return u.toString();
  }
  function startHref(c, journeySlug) {
    var u = new URL(location.href);
    u.search = "?app=esthink&scenario=" + encodeURIComponent(c.id);
    if (journeySlug) u.search += "&journey=" + encodeURIComponent(journeySlug);
    u.hash = "";
    return u.toString();
  }
  function iconHtml(name, size) {
    try {
      var v = App.icon ? App.icon(name, size || 15) : null;
      if (v && typeof v === "object" && typeof v.__html === "string") return v.__html;
      if (v) return String(v);
    } catch (e) {}
    return "";
  }
  function detailItem(label, value) {
    return "<div><dt>" + esc(label) + "</dt><dd>" + esc(value || "-") + "</dd></div>";
  }
  function row(c) {
    var steps = Array.isArray(c.steps) ? c.steps.length : 0;
    var fr = (Array.isArray(c.fr) ? c.fr : []).map(function (f) {
      return '<span class="et-cat-chip">' + esc(f) + "</span>";
    }).join("");
    var meta = [];
    if (c.role) meta.push(esc(c.role));
    if (c.email) meta.push(esc(c.email));
    if (c.startRoute) meta.push('<span style="font-family:var(--font-mono)">' + esc(c.startRoute) + "</span>");
    var details = "<details class=\"et-cat-details\"><summary>Peran dan hasil</summary>" +
      "<div class=\"et-cat-details-body\"><dl>" +
      detailItem("Peran", c.role) +
      detailItem("Email demo", c.email) +
      detailItem("Halaman mulai", c.startRoute) +
      detailItem("Prasyarat", c.prerequisite) +
      detailItem("Hasil", c.outcome) +
      "</dl></div></details>";
    return "<tr data-et-chapter=\"" + esc(c.id) + "\">" +
      "<td><div class=\"et-cat-ch-title\">" + esc(c.title || c.id) + "</div>" +
      (c.goal ? "<div class=\"et-cat-goal\">" + esc(c.goal) + "</div>" : "") +
      (fr ? "<div class=\"et-cat-chips\">" + fr + "</div>" : "") + details + "</td>" +
      "<td class=\"et-cat-hide-m\"><div class=\"et-cat-meta\">" + meta.join("<br>") + "</div>" +
      (c.prerequisite ? "<div class=\"et-cat-goal\">Prasyarat: " + esc(c.prerequisite) + "</div>" : "") + "</td>" +
      "<td class=\"et-cat-hide-m et-cat-outcome\">" + esc(c.outcome || "-") + "</td>" +
      "<td style=\"text-align:right\"><span class=\"et-cat-meta\">" + (steps || "-") + " langkah</span><br>" +
      "<a class=\"btn et-cat-start\" data-variant=\"outline\" data-size=\"sm\" href=\"" + esc(startHref(c)) + "\" aria-label=\"Mulai manual: " + esc(c.title || c.id) + "\">" +
      iconHtml("Play", 14) + "Mulai manual</a>" +
      "<button type=\"button\" class=\"btn et-cat-play\" data-variant=\"outline\" data-size=\"sm\" data-et-play=\"" + esc(c.id) + "\" aria-label=\"Auto Play: " + esc(c.title || c.id) + "\">" +
      iconHtml("Play", 14) + "Auto Play</button></td></tr>";
  }

  function journeys() {
    var list = window.ETJourneys;
    return Array.isArray(list) ? list.filter(function (j) { return j && j.id && Array.isArray(j.chapters) && j.chapters.length; }) : [];
  }
  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }
  function journeyChapters(j, all) {
    return j.chapters.map(function (id) { return byId(all, id); }).filter(Boolean);
  }
  function journeyIndex(j) {
    var js = journeys();
    for (var i = 0; i < js.length; i++) if (js[i].id === j.id) return i + 1;
    return "-";
  }
  function journeyCard(j, all) {
    var chs = journeyChapters(j, all);
    var totalSteps = chs.reduce(function (n, c) { return n + (Array.isArray(c.steps) ? c.steps.length : 0); }, 0);
    var chips = chs.map(function (c, i) {
      return "<a class=\"btn\" data-variant=\"outline\" data-size=\"sm\" href=\"" + esc(startHref(c, j.id)) + "\">" +
        (i + 1) + ". " + esc(c.title || c.id) + "</a>";
    }).join("");
    var head = "<div><h3 class=\"et-cat-journey-title\">" + journeyIndex(j) + ". " + esc(j.title || j.id) + "</h3>" +
      (j.goal ? "<p class=\"et-cat-journey-goal\">" + esc(j.goal) + "</p>" : "") + "</div>" +
      "<div class=\"et-cat-actions\">" +
      "<a class=\"btn et-cat-start\" data-variant=\"outline\" data-size=\"sm\" href=\"" + esc(startHref(chs[0], j.id)) + "\" aria-label=\"Mulai manual dari bab 1: " + esc(j.title || j.id) + "\">" +
      iconHtml("Play", 14) + "Mulai manual dari bab 1</a>" +
      "<button type=\"button\" class=\"btn et-cat-play-j\" data-variant=\"primary\" data-size=\"sm\" data-et-play-journey=\"" + esc(j.id) + "\" aria-label=\"Auto Play perjalanan: " + esc(j.title || j.id) + "\">" +
      iconHtml("Play", 14) + "Auto Play perjalanan</button></div>";
    var meta = "<p class=\"et-cat-journey-meta\">" +
      "<b>Pelaku:</b> " + esc(j.actor || "-") + "<br>" +
      "<b>Prasyarat:</b> " + esc(j.prerequisites || "-") + "<br>" +
      "<b>Urutan bab:</b> " + chs.length + " bab, " + totalSteps + " langkah — bab dibuka berurutan sesuai daftar di bawah.<br>" +
      "<b>Hasil:</b> " + esc(j.outcome || "-") + "</p>";
    var reset = "<p class=\"et-cat-reset\"><b>Data contoh:</b> " + esc(j.reset || "Setiap bab dimulai dari data contoh segar di memori peramban; data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan.") + "</p>";
    var details = "<details class=\"et-cat-journey-details\"><summary>" +
      "Rincian perjalanan: pelaku, prasyarat, hasil, dan " + chs.length + " bab</summary>" +
      meta + "<div class=\"et-cat-journey-ch\">" + chips + "</div>" + reset + "</details>";
    return "<section class=\"et-cat-journey\" data-et-journey-card=\"" + esc(j.id) + "\">" +
      "<div class=\"et-cat-journey-head\">" + head + "</div>" + details + "</section>";
  }
  function journeySection(all, search, group, viewHidden) {
    var js = journeys();
    if (!js.length) return "";
    // Bila filter skenario aktif, perjalanan lolos hanya bila judul,
    // tujuan, pelaku, atau salah satu babnya cocok dengan kata/group.
    var shown = js.filter(function (j) {
      if (!search && !group) return true;
      var chs = journeyChapters(j, all);
      var hay = [j.id, j.title, j.goal, j.actor, j.prerequisites, j.outcome,
        chs.map(function (c) { return c.id + " " + c.group + " " + c.title + " " + (c.fr || []).join(" "); }).join(" ")].join(" ").toLowerCase();
      if (search && hay.indexOf(search.toLowerCase()) < 0) return false;
      if (group && !chs.some(function (c) { return (c.group || "") === group; })) return false;
      return true;
    });
    if (!shown.length) return "";
    return "<div class=\"et-cat-pane\" data-et-pane-journey" + (viewHidden ? " hidden" : "") + ">" +
      "<h2 class=\"et-cat-group-h\">Perjalanan (Journey) \u2014 urutan bab berdasarkan tujuan bisnis</h2>" +
      shown.map(function (j) { return journeyCard(j, all); }).join("") + "</div>";
  }
  function scenarioSection(body, viewHidden) {
    return "<div class=\"et-cat-pane\" data-et-pane-scenario" + (viewHidden ? " hidden" : "") + ">" +
      "<h2 class=\"et-cat-group-h\">Skenario per bab \u2014 buka satu bab tanpa urutan perjalanan</h2>" + body + "</div>";
  }
  function viewSwitch(view) {
    var jOn = view !== "scenario", sOn = view === "scenario";
    return "<div class=\"et-cat-view\" role=\"group\" aria-label=\"Pilih tampilan katalog\">" +
      "<span class=\"et-cat-view-label\">Tampilan</span>" +
      "<button type=\"button\" class=\"btn\" data-variant=\"" + (jOn ? "primary" : "outline") + "\" data-size=\"sm\" data-et-view=\"journey\" aria-pressed=\"" + jOn + "\">Journey</button>" +
      "<button type=\"button\" class=\"btn\" data-variant=\"" + (sOn ? "primary" : "outline") + "\" data-size=\"sm\" data-et-view=\"scenario\" aria-pressed=\"" + sOn + "\">Skenario</button>" +
      "</div>";
  }

  var debounce = null;

  function render() {
    var root = document.getElementById("root") || document.body;
    var all = chapters();
    var q = parseHashQuery();
    var search = q.search || "";
    var group = q.group || "";
    var view = q.view === "scenario" ? "scenario" : "journey";
    var shown = all.filter(function (c) { return matches(c, search, group); });
    var groupOpts = groups(all).map(function (g) {
      return "<option value=\"" + esc(g) + "\"" + (g === group ? " selected" : "") + ">" + esc(g) + "</option>";
    }).join("");

    var body;
    if (!shown.length) {
      body = "<div class=\"et-cat-empty\"><h2>Tidak ada bab yang cocok</h2><p>Ubah kata pencarian atau filter kelompok.</p>" +
        "<a class=\"btn\" data-variant=\"outline\" href=\"#/journeys\" data-et-clear>Hapus filter</a></div>";
    } else {
      var byGroup = {}, order = [];
      shown.forEach(function (c) {
        var g = c.group || "Lainnya";
        if (!byGroup[g]) { byGroup[g] = []; order.push(g); }
        byGroup[g].push(c);
      });
      body = order.map(function (g) {
        return "<h2 class=\"et-cat-group-h\">" + esc(g) + "</h2>" +
          "<div class=\"et-cat-tablewrap table-container\"><table class=\"table et-cat-table\"><thead><tr>" +
          "<th>Bab</th><th class=\"et-cat-hide-m\">Masuk sebagai</th><th class=\"et-cat-hide-m\">Hasil</th>" +
          "<th style=\"text-align:right\"><span class=\"sr-only\">Mulai</span></th></tr></thead><tbody>" +
          byGroup[g].map(row).join("") + "</tbody></table></div>";
      }).join("");
    }

    root.innerHTML =
      "<div class=\"et-cat\" data-et-catalog>" +
      "<div class=\"et-cat-inner\">" +
      "<div class=\"et-cat-head\"><div>" +
      "<h1 class=\"et-cat-title\">Perjalanan terpandu ESTHINK</h1>" +
      "<p class=\"et-cat-sub\">Jelajahi data contoh fase 2. Pilih satu perjalanan utuh, atau satu skenario bab. " +
      "Auto Play hanya mulai sesudah Anda menekan tombolnya; setiap bab selalu dapat dibuka manual. " +
      "Aksi dalam pratinjau terpandu adalah simulasi lokal." +
      "</p></div>" +
      "<div class=\"et-cat-actions\">" +
      "<button type=\"button\" class=\"btn et-cat-free\" data-variant=\"outline\" data-size=\"sm\" data-et-free>" +
      iconHtml("LayoutDashboard", 15) + "Pakai bebas</button>" +
      "</div></div>" +
      "<div class=\"et-cat-filters\" role=\"search\">" +
      "<div class=\"et-cat-field\" style=\"flex:1 1 260px;min-width:200px\"><label for=\"et-cat-search\">Cari bab, peran, atau data</label>" +
      "<input id=\"et-cat-search\" class=\"input\" type=\"search\" data-et-search value=\"" + esc(search) +
      "\" placeholder=\"Cari bab, peran, atau data\" autocomplete=\"off\"></div>" +
      "<div class=\"et-cat-field\"><label for=\"et-cat-group\">Kelompok</label>" +
      "<select id=\"et-cat-group\" class=\"select\" data-et-group-select><option value=\"\">Semua kelompok</option>" + groupOpts + "</select></div>" +
      "</div>" +
      "<p class=\"et-cat-count\">" + shown.length + " dari " + all.length + " bab \u00b7 " + journeys().length + " perjalanan</p>" +
      viewSwitch(view) +
      journeySection(all, search, group, view === "scenario") +
      scenarioSection(body, view !== "scenario") +
      "</div></div>";

    document.title = "Perjalanan terpandu | ESTHINK";

    var input = root.querySelector("[data-et-search]");
    if (input) {
      input.addEventListener("input", function () {
        var v = input.value;
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(function () { setHash({ search: v, group: group, view: view }); }, 200);
      });
    }
    var viewBtns = root.querySelectorAll("[data-et-view]");
    Array.prototype.forEach.call(viewBtns, function (b) {
      b.addEventListener("click", function () {
        setHash({ view: b.getAttribute("data-et-view") });
      });
    });
    var sel = root.querySelector("[data-et-group-select]");
    if (sel) {
      sel.addEventListener("change", function () { setHash({ search: search, group: sel.value, view: view }); });
    }
    var clear = root.querySelector("[data-et-clear]");
    if (clear) {
      clear.addEventListener("click", function (e) {
        e.preventDefault();
        setHash({ search: "", group: "", view: view });
      });
    }
    var free = root.querySelector("[data-et-free]");
    if (free) {
      free.addEventListener("click", function () {
        location.assign(freeUseUrl());
      });
    }
    var plays = root.querySelectorAll("[data-et-play]");
    Array.prototype.forEach.call(plays, function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-et-play");
        if (window.ETDemo && typeof window.ETDemo.play === "function") window.ETDemo.play(id, null);
      });
    });
    var playsJ = root.querySelectorAll("[data-et-play-journey]");
    Array.prototype.forEach.call(playsJ, function (b) {
      b.addEventListener("click", function () {
        var slug = b.getAttribute("data-et-play-journey");
        var j = byId(journeys(), slug);
        var first = j && j.chapters[0];
        if (first && window.ETDemo && typeof window.ETDemo.play === "function") window.ETDemo.play(first, slug);
      });
    });
  }

  function showCatalog() {
    ensureStyle();
    if (window.ETDemo) {
      window.ETDemo.catalog = true;
      window.ETDemo.active = null;
    }
    render();
    var root = document.getElementById("root");
    var top = root ? root.querySelector(".et-cat") : null;
    if (top) top.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  // Buat placeholder hanya bila belum ada. Jangan reset nilai
  // yang sudah terpasang.
  if (!window.ETDemo) {
    window.ETDemo = { active: null, catalog: false };
  }
  if (window.ETDemo.active === undefined) window.ETDemo.active = null;
  if (window.ETDemo.catalog === undefined) window.ETDemo.catalog = false;
  window.ETDemo.showCatalog = showCatalog;
})();
