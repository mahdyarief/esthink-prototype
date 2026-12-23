// Router + shell/boot logic: App.state, onLogin/logout/gotoShell, gates 1-3,
// layout mount (fallback if App.layout missing), hash routing with cleanup.
// Mirrors HEAD:src/App.jsx + src/lib/shell.js rules. See V2-CONTRACTS SS3.
(function () {
  "use strict";
  var App = window.App;
  var rootEl = null, outletCleanup = null, layoutHandle = null, booted = false, renderSeq = 0;
  var libs = {}; // cached lib exports
  var TENANTS_FALLBACK = ["PT Lintas Tol Tbk", "PJR Polda Metro Jaya", "Mandiri Taspen Finance", "Jamkrindo", "KRI Indonesia"];

  // --- Login app cards + auth routing (LOGIN-CARDS-CONTRACT, L2) ----------
  // Router.js is the single owner of shell/history transitions; gates.js only
  // renders and calls back. Icons verified in js/ui/icons.js (all exist).
  var LOGIN_APPS = [
    { id: "admin", label: "Admin Console", tagline: "Estrada · pengelolaan platform", purpose: "Kelola tenant, lisensi, paket AI, dan sesi dukungan.", icon: "ShieldCheck" },
    { id: "esopt", label: "ESOPT", tagline: "Precision Performance", purpose: "Operasi aset IT, armada, manufaktur, kesehatan, dan gedung.", icon: "Gauge" },
    { id: "esthink", label: "ESTHINK", tagline: "Retail Intelligence", purpose: "Analitik ritel: arus pengunjung, penjualan, CSAT, dan antrean.", icon: "Store" },
  ];
  App.loginApps = LOGIN_APPS;
  var LOGIN_APP_KEY = "esp.loginApp";
  function loginAppById(id) {
    for (var i = 0; i < LOGIN_APPS.length; i++) if (LOGIN_APPS[i].id === id) return LOGIN_APPS[i];
    return null;
  }
  function loginAppLabel(id) { var a = loginAppById(id); return a ? a.label : String(id || ""); }
  function isLoginAppId(id) { return !!loginAppById(id); }
  function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function urlAppParam() {
    try {
      var q = new URLSearchParams(location.search).get("app");
      return isLoginAppId(q) ? q : null;
    } catch (e) { return null; }
  }
  function storedLoginApp() {
    var v = storageGet(LOGIN_APP_KEY);
    return isLoginAppId(v) ? v : null;
  }
  // Initial selection: ?app= (shell.resolveShell()) > localStorage > null.
  function initialSelectedApp() {
    var fromShell = null;
    try { if (libs.shell && libs.shell.resolveShell) fromShell = libs.shell.resolveShell(); } catch (e) {}
    return (isLoginAppId(fromShell) ? fromShell : null) || urlAppParam() || storedLoginApp() || null;
  }
  // onSelect: persist + set ?app=id via replaceState (no reload, keep hash).
  function selectLoginApp(id) {
    if (!isLoginAppId(id)) return id;
    storageSet(LOGIN_APP_KEY, id);
    try {
      var u = new URL(location.href);
      u.searchParams.set("app", id);
      history.replaceState(null, "", u.toString());
    } catch (e) {}
    return id;
  }
  // Package-only product set (L3 point 5): which products the tenant's
  // PACKAGE includes, from licensing.companyMenus — no validity dates,
  // no lock state. licenseMaster exposes no package-only helper (its
  // tenantSummary.menus is package-only and used as fallback), so derive
  // from the licensing lib without editing src/lib.
  function packageMenusForCompany(company) {
    if (!company) return null;
    try { if (libs.licensing && libs.licensing.companyMenus) return libs.licensing.companyMenus(company); } catch (e) {}
    try {
      if (libs.licenseMaster && libs.licenseMaster.tenantSummary) {
        var s = libs.licenseMaster.tenantSummary(company);
        if (s && s.menus) return new Set(s.menus);
      }
    } catch (e) {}
    try {
      if (libs.licensing && libs.licensing.companySub) {
        var sub = libs.licensing.companySub(company);
        if (sub && sub.menus) return new Set(sub.menus);
      }
    } catch (e) {}
    return new Set();
  }
  // Pure authorization. Works for a session and for a raw demo account
  // (both carry role + tenant). Fail closed until libs are loaded.
  // Product access depends on the package only (L3 point 5); licence
  // validity/lock is enforced after login by the gates in gates.js.
  function canOpen(account, appId) {
    if (!account || !isLoginAppId(appId)) return false;
    if (appId === "admin") return account.role === "super_admin";
    if (account.role === "super_admin") return false;
    if (account.role !== "company_user") return false;
    if (!libs.shell || !libs.licenseMaster) return false;
    var tenantName = account.tenant || account.tenantName || null;
    var company = null;
    try { company = tenantName ? libs.licenseMaster.companyByName(tenantName) : null; } catch (e) { company = null; }
    if (!company) return false;
    var entitled = null;
    try { entitled = packageMenusForCompany(company); } catch (e) { return false; }
    return !!libs.shell.productLicensed(entitled, appId);
  }
  function denialMessage(account, appId) {
    var label = loginAppLabel(appId);
    if (appId === "admin") return "Hanya akun Estrada (Super Admin) yang dapat masuk ke " + label + ".";
    if (account && account.role === "super_admin")
      return "Akun Estrada masuk lewat Admin Console; buka aplikasi tenant lewat sesi dukungan.";
    var tenant = (account && (account.tenant || account.tenantName)) || "perusahaan Anda";
    return "Akun ini tidak memiliki akses ke " + label + " untuk tenant " + tenant + ".";
  }
  App.auth = { canOpen: canOpen, denialMessage: denialMessage, apps: LOGIN_APPS, selectApp: selectLoginApp, initialSelectedApp: initialSelectedApp };

  // --- Return-to + denied page (L3 points 2-3) ----------------------------
  var RETURN_TO_KEY = "esp.returnTo";
  function sessionGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function sessionRemove(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  // Internal navIds only: reject a leading '/', '//' anywhere, ':'
  // (protocol/absolute URLs), and whitespace/control chars.
  function isInternalNavId(v) {
    if (!v || typeof v !== "string") return false;
    if (v.charAt(0) === "/") return false;
    if (v.indexOf("//") >= 0) return false;
    if (v.indexOf(":") >= 0) return false;
    if (/[\s\u0000-\u001f\u007f]/.test(v)) return false;
    return true;
  }
  function rememberReturnTo() {
    var ph = parseHash();
    if (ph.navId && isInternalNavId(ph.navId)) sessionSet(RETURN_TO_KEY, ph.navId);
  }
  function storedReturnTo() {
    var v = sessionGet(RETURN_TO_KEY);
    return isInternalNavId(v) ? v : null;
  }
  function clearReturnTo() { sessionRemove(RETURN_TO_KEY); }

  // Denied page (L3 point 2): rendered in the outlet by gates.js.
  function renderDenied(outlet, st) {
    cleanupOutlet();
    if (layoutHandle && layoutHandle.update) { try { layoutHandle.update(null, { denied: true }); } catch (e) {} }
    outlet.innerHTML = "";
    var pageEl = createPageHost(outlet);
    var first = firstAllowedNavId(st);
    outletCleanup = App.gates.accessDenied(pageEl, {
      appId: st.shell, label: loginAppLabel(st.shell),
      firstNavId: first,
      onOpenFirst: function () { if (first) navigateTo(first, null); },
    });
    window.scrollTo(0, 0);
  }

  // Landing + deep-link guard (L3 points 1-2). Returns the navId to
  // render, or "__denied__" when the requested known navId is not
  // openable in this shell. Unknown navIds fall back to the landing
  // page (never a denial). SUB_TO_HUB aliases resolve first.
  function resolveLanding(requested) {
    var st = App.state;
    var landing = landingNavId(st);
    if (requested == null || requested === "") return landing || "__denied__";
    var target = requested;
    var hub = window.SUB_TO_HUB && window.SUB_TO_HUB[target];
    if (hub) target = hub[0];
    var ROUTES = window.ROUTES || {};
    if (!ROUTES[target]) return landing || "__denied__";
    if (!mayOpenNav(st, target)) return "__denied__";
    return target;
  }

  function libNow(id) { try { return App.libSync(id); } catch (e) { return null; } }
  function ensureLibs() {
    return Promise.all([
      App.lib("lib/auth.js"), App.lib("lib/shell.js"),
      App.lib("lib/licenseMaster.js"), App.lib("lib/licensing.js"),
      App.lib("lib/licenses.js"), App.lib("lib/api.js"),
    ]).then(function (r) {
      libs.auth = r[0]; libs.shell = r[1]; libs.licenseMaster = r[2];
      libs.licensing = r[3]; libs.licenses = r[4]; libs.api = r[5];
    });
  }

  function computeState(auth) {
    var shellLib = libs.shell, lm = libs.licenseMaster;
    var isAdmin = !!(auth && auth.role === "super_admin");
    var support = shellLib ? shellLib.getSupportSession() : null;
    var tenantName = isAdmin ? (support ? support.tenantName : null) : (auth ? auth.tenant : null);
    var company = tenantName && lm ? lm.companyByName(tenantName) : null;
    var unknownTenant = !!tenantName && !company;
    var allowed = tenantName ? (company ? lm.effectiveMenus(company, auth && auth.group) : new Set()) : null;
    var entitled = tenantName ? (company ? lm.entitledMenus(company) : new Set()) : null;
    var packageMenus = tenantName ? (company ? packageMenusForCompany(company) : new Set()) : null;
    var SHELL = shellLib ? shellLib.resolveShell() : null;
    var fallbackProduct = !shellLib || (packageMenus ? shellLib.productLicensed(packageMenus, "esopt") : shellLib.productLicensed(entitled, "esopt")) ? "esopt" : "esthink";
    var shell = SHELL || (isAdmin && !support ? "admin" : (support && support.product ? support.product : fallbackProduct));
    var tenant = null;
    if (company) tenant = { id: company.id, name: company.name };
    else if (tenantName) tenant = { id: null, name: tenantName };
    return {
      auth: auth || null, shell: shell, tenant: tenant, company: company || null,
      role: auth ? auth.role : null, isAdmin: isAdmin,
      allowed: allowed, entitled: entitled, packageMenus: packageMenus, support: support,
      tenantName: tenantName, unknownTenant: unknownTenant,
      fallbackProduct: fallbackProduct, HOME: shell === "esthink" ? "esthink-overview" : "dashboard",
    };
  }
  function homeForShell(shell) { return shell === "esthink" ? "esthink-overview" : "dashboard"; }

  // --- Access-aware landing + denied page (L3 points 1-2) ------------------
  // Sidebar order below mirrors js/core/layout.js productSidebarHtml() /
  // adminSidebarHtml() (the sidebar the user sees). An entry here is a
  // candidate navId; navInShell + allowed/entitled + ADMIN_ONLY decide
  // whether the user may actually open it. Group headers (Dashboard,
  // NOC, Industri groups, Ticketing) contribute their children in order;
  // groups themselves are not navIds. Unconditional Settings entries in
  // layout.js (sites, finance-settings, ...) only render when their
  // section renders (esopt shell); the allowed check decides per user.
  var SIDEBAR_ORDER = {
    esopt: [
      "dashboard", "dashboard-cfo", "cfo-exec", "alert-center", "maint-schedule", "reports", "audit-log", "chat", "telegraf",
      "noc", "noc-it", "noc-fleet", "noc-mfg", "noc-hc", "noc-bld",
      "topology", "servers", "registry", "it-devicemap", "nms", "capacity", "ip-management", "ssl-certs", "it-analytics",
      "fleet-map", "fleet-trips", "fleet-registry", "fleet-coldchain", "driver-master", "driver", "fleet-analytics",
      "mfg-machines", "mfg-condition", "mfg-shift", "mfg-production", "mfg-energy", "mfg-analytics",
      "hc-registry", "hc-readiness", "hc-maintenance", "hc-coldchain", "hc-analytics", "hc-settings",
      "bld-spaces", "bld-templates", "bld-registry", "bld-mobile", "bld-bms", "bld-energy", "bld-maintenance", "bld-contracts", "bld-compliance", "bld-finance", "bld-analytics",
      "ticket-all", "ticket-progress", "ticket-mine", "ticket-reported", "ticket-group",
      "sites", "finance-settings", "sla-contracts", "ai-limit", "display-settings", "location-hierarchy",
      "topo-groups", "users", "alerts", "integrations", "device-profiles", "backup",
      "my-subscription",
    ],
    esthink: [
      "esthink-overview", "esthink-liveops", "esthink-flow", "esthink-queue", "esthink-sales", "esthink-experience", "esthink-benchmark",
      "esthink-x-hc-queue", "esthink-x-hc-flow", "esthink-x-hc-eff",
      "esthink-x-mfg-live", "esthink-x-mfg-oee",
      "esthink-x-bld-live", "esthink-x-bld-energy",
      "esthink-x-bh-overview", "esthink-x-bh-fin", "esthink-x-bh-profit", "esthink-x-bh-cash", "esthink-x-bh-growth", "esthink-x-bh-coa",
      "esthink-alerts", "esthink-admin", "esthink-connectors", "esthink-bi-dash", "esthink-bi-prep", "esthink-bi-pipeline", "esthink-sources", "esthink-bi-question", "esthink-bi-model", "esthink-bi-metric", "esthink-bi-builder", "esthink-bi-explore", "esthink-bi-lineage", "esthink-reports", "chat",
      "esthink-x-edge-pii", "esthink-x-edge-ot", "esthink-x-edge-admin", "esthink-x-edge-ldap",
      "ticket-all", "ticket-progress", "ticket-mine", "ticket-reported", "ticket-group",
      "location-hierarchy", "topo-groups", "users", "integrations",
    ],
    admin: [
      "admin/overview", "admin/company", "admin/subs", "admin/licenses", "admin/co-users",
      "admin/ai-limit", "admin/ai-pkg", "admin/health", "admin/support-sessions", "admin/audit", "admin/staff",
    ],
  };
  // menuId that gates a navId in layout.js (`can(menuId)`), or null when
  // the sidebar item is unconditional (section-gated only). Mirrors the
  // conditional nav items in productSidebarHtml().
  var NAV_MENU = {
    "cfo-exec": ["finance"],
    "alert-center": ["alerts"],
    "maint-schedule": [["it", "fleet", "building"]],
    "reports": ["reports"], "audit-log": ["audit"], "chat": ["ai-chat"], "telegraf": ["it"],
    "noc": ["noc"], "noc-it": ["noc", "it"], "noc-fleet": ["noc", "fleet"], "noc-mfg": ["noc", "manufacturing"],
    "noc-hc": ["noc", "healthcare"], "noc-bld": ["noc", "building"],
    "topology": ["it"], "servers": ["it"], "registry": ["it"], "it-devicemap": ["it"], "nms": ["it"],
    "capacity": ["it"], "ip-management": ["it"], "ssl-certs": ["it"], "it-analytics": ["it"],
    "fleet-map": ["fleet"], "fleet-trips": ["fleet"], "fleet-registry": ["fleet"], "fleet-coldchain": ["fleet"],
    "driver-master": ["fleet"], "driver": ["fleet"], "fleet-analytics": ["fleet"],
    "mfg-machines": ["manufacturing"], "mfg-condition": ["manufacturing"], "mfg-shift": ["manufacturing"],
    "mfg-production": ["manufacturing"], "mfg-energy": ["manufacturing"], "mfg-analytics": ["manufacturing"],
    "hc-registry": ["healthcare"], "hc-readiness": ["healthcare"], "hc-maintenance": ["healthcare"],
    "hc-coldchain": ["healthcare"], "hc-analytics": ["healthcare"], "hc-settings": ["healthcare"],
    "bld-spaces": ["building"], "bld-templates": ["building"], "bld-registry": ["building"], "bld-mobile": ["building"],
    "bld-bms": ["building"], "bld-energy": ["building"], "bld-maintenance": ["building"], "bld-contracts": ["building"],
    "bld-compliance": ["building"], "bld-finance": ["building"], "bld-analytics": ["building"],
    "ticket-all": ["ticketing"], "ticket-progress": ["ticketing"], "ticket-mine": ["ticketing"],
    "ticket-reported": ["ticketing"], "ticket-group": ["ticketing"],
    "esthink-overview": ["retail"], "esthink-liveops": ["retail"], "esthink-flow": ["retail"],
    "esthink-queue": ["retail"], "esthink-sales": ["retail"], "esthink-experience": ["retail"],
    "esthink-benchmark": ["retail"], "esthink-x-hc-queue": ["retail"], "esthink-x-hc-flow": ["retail"],
    "esthink-x-hc-eff": ["retail"], "esthink-x-mfg-live": ["retail"], "esthink-x-mfg-oee": ["retail"],
    "esthink-x-bld-live": ["retail"], "esthink-x-bld-energy": ["retail"], "esthink-x-bh-overview": ["retail"],
    "esthink-x-bh-fin": ["retail"], "esthink-x-bh-profit": ["retail"], "esthink-x-bh-cash": ["retail"],
    "esthink-x-bh-growth": ["retail"], "esthink-x-bh-coa": ["retail"], "esthink-alerts": ["retail", "alerts"],
    "esthink-admin": ["retail"], "esthink-connectors": ["retail"], "esthink-sources": ["retail"], "esthink-domainpack": ["retail"], "esthink-bi-dash": ["retail"], "esthink-bi-prep": ["retail"],
    "esthink-bi-pipeline": ["retail"], "esthink-bi-question": ["retail"], "esthink-bi-model": ["retail"], "esthink-bi-metric": ["retail"],
    "esthink-bi-builder": ["retail"], "esthink-bi-explore": ["retail"], "esthink-bi-lineage": ["retail"],
    "esthink-reports": ["retail", "reports"],
    "esthink-x-edge-pii": ["retail"], "esthink-x-edge-ot": ["retail"], "esthink-x-edge-admin": ["retail"],
    "esthink-x-edge-ldap": ["retail"],
  };
  // Same checks the sidebar uses (layout.js can()):
  // inShell(shell, menuId) && (!allowed || allowed.has(menuId)),
  // plus shell.inShell/navInShell for non-menu navIds. A nested array
  // entry means "any of these menus". Support-session review mode:
  // allowed is null for Estrada, so every in-shell nav is allowed.
  function mayOpenNav(st, navId) {
    if (!st || !navId) return false;
    var ROUTES = window.ROUTES || {};
    if (st.shell === "admin") {
      if (navId.indexOf("admin/") !== 0) return false;
      return !!ROUTES[navId] && st.isAdmin;
    }
    if (navId.indexOf("admin/") === 0) return false;
    if (!ROUTES[navId]) return false;
    if ((window.ADMIN_ONLY || []).indexOf(navId) >= 0) return false;
    if (libs.shell && libs.shell.navInShell && !libs.shell.navInShell(st.shell, navId)) return false;
    var menus = NAV_MENU[navId];
    if (menus && menus.length) {
      var allowed = st.allowed;
      for (var i = 0; i < menus.length; i++) {
        var m = menus[i];
        if (Array.isArray(m)) {
          var any = false;
          for (var j = 0; j < m.length; j++) {
            if (menuAllowed(st, m[j])) { any = true; break; }
          }
          if (!any) return false;
        } else if (!menuAllowed(st, m)) return false;
      }
      return true;
    }
    // Unconditional sidebar items (Platform/Settings in layout.js):
    // allowed/entitled gating is only via navInShell above. But when an
    // entitlement set is known and empty (e.g. locked licence) no
    // product page should open; the licence gate runs before routing,
    // so mayOpenNav is only consulted inside the licensed shell.
    return true;
  }
  function menuAllowed(st, menuId) {
    if (libs.shell && libs.shell.inShell && !libs.shell.inShell(st.shell, menuId)) return false;
    if (!st.allowed) return true; // Estrada without tenant: not filtered
    return st.allowed.has(menuId);
  }
  function firstAllowedNavId(st) {
    var order = SIDEBAR_ORDER[st && st.shell] || [];
    for (var i = 0; i < order.length; i++) {
      if (mayOpenNav(st, order[i])) return order[i];
    }
    return null;
  }
  function landingNavId(st) { return firstAllowedNavId(st); }

  function parseHash() {
    var hash = location.hash || "";
    var m = hash.match(/^#\/(.+)$/);
    var raw = m ? m[1] : "";
    var qIdx = raw.indexOf("?");
    var navId = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
    var query = {};
    if (qIdx >= 0) { new URLSearchParams(raw.slice(qIdx + 1)).forEach(function (v, k) { query[k] = v; }); }
    try { navId = decodeURIComponent(navId); } catch (e) {}
    return { navId: navId || null, query: query };
  }

  function isCatalogHash() {
    var d = window.ETDemo;
    if (!d || d.active) return false;
    var ph = parseHash();
    // Catalog only in the esthink shell context: explicit ?app=esthink, or
    // no ?app= at all (hash-only transition from login/header, where the
    // current shell is esthink or none). Another app (?app=esopt/admin)
    // never renders the ESTHINK catalog. Free Use is unaffected.
    var app = urlAppParam();
    return ph.navId === "journeys" && (app === "esthink" || app === null) && (app === "esthink" || !App.state || (App.state && App.state.shell === "esthink"));
  }
  function scenarioExit() {
    // During a scenario, logout/shell-switch must not touch login, shell
    // params, hash or real storage: leave via Free Use full reload only.
    if (window.ETDemo && typeof window.ETDemo.exit === "function") { window.ETDemo.exit(); return true; }
    return false;
  }
  function showCatalogNow() {
    renderSeq += 1;
    cleanupOutlet();
    if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} }
    layoutHandle = null;
    if (window.ETDemo && window.ETDemo.showCatalog) window.ETDemo.showCatalog();
  }

  function cleanupOutlet() {
    if (typeof outletCleanup === "function") { try { outletCleanup(); } catch (e) {} }
    outletCleanup = null;
  }

  function createPageHost(outlet) {
    var host = document.createElement("div");
    host.style.display = "contents";
    outlet.appendChild(host);
    return host;
  }

  function releaseStaleRender(cleanup, host) {
    if (typeof cleanup === "function") { try { cleanup(); } catch (e) {} }
    if (host && host.parentNode) { try { host.parentNode.removeChild(host); } catch (e) {} }
  }

  // Minimal fallback layout (until js/core/layout.js provides App.layout).
  function mountFallbackLayout(shell) {
    rootEl.innerHTML = "";
    var wrap = document.createElement("div");
    wrap.className = "app-wrap";
    var st = App.state;
    var navIds = Object.keys(window.ROUTES || {}).filter(function (id) {
      if (id.indexOf("admin/") === 0) return shell === "admin";
      if (shell === "admin") return false;
      return libs.shell && libs.shell.navInShell ? libs.shell.navInShell(shell, id) : true;
    });
    var links = navIds.map(function (id) {
      var r = window.ROUTES[id];
      var label = (r.bc && r.bc[r.bc.length - 1]) || id;
      return '<a href="#/' + encodeURIComponent(id) + '" data-v2nav="' + id + '">' + App._escape(label) + "</a>";
    }).join("\n");
    var title = shell === "admin" ? "Admin Console" : (shell === "esthink" ? "ESTHINK" : "ESOPT");
    wrap.innerHTML =
      '<div style="display:flex;flex-direction:column;min-height:100vh">' +
      '<header style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--border-dim)">' +
      '<strong>' + App._escape(title) + "</strong>" +
      '<span style="font-size:12px;color:var(--text-300)">' + App._escape((st.tenant && st.tenant.name) || "") + "</span>" +
      '<button type="button" data-v2-logout class="btn-ghost" style="margin-left:auto">Keluar</button></header>' +
      '<div style="display:flex;flex:1;min-height:0">' +
      '<nav aria-label="Navigasi utama" style="min-width:220px;max-width:280px;border-right:1px solid var(--border-dim);padding:12px;display:flex;flex-direction:column;gap:2px;overflow:auto">' + links + "</nav>" +
      '<main class="content" id="main-content" tabindex="-1" style="flex:1;min-width:0"><div data-v2-outlet></div></main>' +
      "</div></div>";
    rootEl.appendChild(wrap);
    var outlet = wrap.querySelector("[data-v2-outlet]");
    var logoutBtn = wrap.querySelector("[data-v2-logout]");
    function onLogoutClick() { doLogout(); }
    if (logoutBtn) logoutBtn.addEventListener("click", onLogoutClick);
    return {
      outlet: outlet,
      update: function (navId) {
        wrap.querySelectorAll("[data-v2nav]").forEach(function (a) {
          if (a.getAttribute("data-v2nav") === navId) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
        });
      },
      destroy: function () { if (logoutBtn) logoutBtn.removeEventListener("click", onLogoutClick); rootEl.innerHTML = ""; },
    };
  }

  function mountLayout(shell) {
    if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
    cleanupOutlet();
    if (window.App.layout && typeof window.App.layout.mount === "function") {
      rootEl.innerHTML = "";
      layoutHandle = window.App.layout.mount(rootEl, { shell: shell });
      return layoutHandle.outlet;
    }
    layoutHandle = mountFallbackLayout(shell);
    return layoutHandle.outlet;
  }

  // Destructive Basecoat alert for a ported page that fails to load or throws.
  function errorCard(el, navId, err) {
    var msg = err && err.message ? err.message : String(err);
    var iconHtml = "";
    try {
      var ic = App.icon("AlertTriangle", 16);
      if (ic && typeof ic === "object" && typeof ic.__html === "string") iconHtml = ic.__html;
    } catch (e) {}
    el.innerHTML = '<div class="alert" data-variant="destructive" role="alert">' + iconHtml +
      "<section><p>Gagal memuat layar " + App._escape(navId) + ": " + App._escape(msg) + "</p></section></div>";
    return function () {};
  }

  function gotoShellV2(id) {
    if (!isLoginAppId(id)) return false;
    // Scenario guard (first, before any shell/hash/login mutation): a
    // direct App.gotoShell during a scenario only exits to Free Use.
    // Free Use (no active scenario) is completely unaffected.
    if (window.ETDemo && window.ETDemo.active) { scenarioExit(); return; }
    // Respect canOpen for app switching (top bar / App.gotoShell). Exceptions
    // keep existing flows working: a super_admin inside an active support
    // session may enter a product shell for review, and gate screens must be
    // able to send a company user back to their fallback product.
    var st0 = App.state;
    var auth0 = st0 && st0.auth ? st0.auth : null;
    if (!auth0 && libs.auth && libs.auth.loadAuth) { try { auth0 = libs.auth.loadAuth(); } catch (e) {} }
    if (auth0 && !canOpen(auth0, id)) {
      var support0 = null;
      try { support0 = st0 && st0.support ? st0.support : (libs.shell && libs.shell.getSupportSession ? libs.shell.getSupportSession() : null); } catch (e) {}
      var isSupportEntry = auth0.role === "super_admin" && !!support0 && id !== "admin";
      var isFallbackBack = id === (st0 && st0.fallbackProduct);
      if (!isSupportEntry && !isFallbackBack) return false;
    }
    renderSeq += 1;
    if (libs.shell && libs.shell.gotoShell) {
      // shell.js gotoShell dispatches esp:shellchange synchronously;
      // onShellChange re-inits, so no second init here.
      libs.shell.gotoShell(id);
      return;
    }
    var u = new URL(location.href); u.searchParams.set("app", id);
    try { history.pushState({ app: id }, "", u.toString()); } catch (e) { location.assign(u.toString()); return; }
    init(true).catch(function () {});
  }

  function doLogout() {
    // Scenario guard FIRST: direct App.logout() during a scenario only
    // exits to Free Use (full reload ?app=esthink, real storage). No
    // clearAuth, no hash edits, no login gate in this document.
    if (window.ETDemo && window.ETDemo.active) { scenarioExit(); return; }
    renderSeq += 1;
    if (libs.shell && libs.shell.endSupportSession) libs.shell.endSupportSession("logout");
    if (libs.auth && libs.auth.clearAuth) libs.auth.clearAuth();
    clearReturnTo();
    // L3 point 4: clear the hash so the next user does not inherit the
    // page (keep the ?app= handling of clearShellParam below).
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    // clearShellParam drops ?app= (the logged-out user's shell); the login
    // gate below then preselects from localStorage 'esp.loginApp'.
    if (libs.shell && libs.shell.clearShellParam) libs.shell.clearShellParam();
    App.state = null;
    cleanupOutlet();
    if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
    renderLoginGate();
  }

  function renderLoginGate() {
    rootEl.innerHTML = "";
    var el = document.createElement("div");
    rootEl.appendChild(el);
    outletCleanup = App._renderLogin(el, onLogin, {
      apps: LOGIN_APPS,
      selected: initialSelectedApp(),
      onSelect: selectLoginApp,
      canOpen: canOpen,
    });
  }

  // Contract: onLogin(session, appId) -> {ok:true} | {ok:false, message}.
  // Denial does not save the session. Success saves, then goes to the chosen
  // shell; gotoShell keeps the hash and init/renderRoute apply L3:
  // returnTo (validated, cleared after use) if allowed in that shell,
  // else the access-aware landing page (first allowed navId).
  function onLogin(session, appId) {
    var chosen = null;
    if (appId == null) {
      // Legacy callers pass no appId: respect preselection (?app=/storage),
      // else fall back to the pre-card auto-target (admin / first licensed).
      chosen = initialSelectedApp();
      if (!chosen) {
        if (session && session.role === "super_admin") chosen = "admin";
        else if (session && session.tenant && libs.licenseMaster && libs.shell)
          chosen = libs.shell.productLicensed(packageMenusForCompany(libs.licenseMaster.companyByName(session.tenant)), "esopt") ? "esopt" : "esthink";
        else chosen = "esopt";
      }
    } else if (isLoginAppId(appId)) {
      chosen = appId;
    } else {
      return { ok: false, message: "Pilih aplikasi terlebih dulu" };
    }
    if (!canOpen(session, chosen)) return { ok: false, message: denialMessage(session, chosen) };
    if (libs.auth && libs.auth.saveAuth) libs.auth.saveAuth(session);
    storageSet(LOGIN_APP_KEY, chosen);
    var cur = libs.shell ? libs.shell.resolveShell() : null;
    if (cur !== chosen) { gotoShellV2(chosen); return { ok: true }; }
    init(true).catch(function () {});
    return { ok: true };
  }

  function navigateTo(navId, params) {
    // L3: SUB_TO_HUB resolves first (hub alias is not a denial); a known
    // navId the user may not open renders the denied page in the outlet;
    // unknown navIds and empty targets fall back to the landing page.
    var st = App.state; if (!st) return;
    var hubTab = null;
    var hub = window.SUB_TO_HUB && window.SUB_TO_HUB[navId];
    var target = navId;
    if (hub) { target = hub[0]; hubTab = hub[1]; }
    var resolved = resolveLanding(target);
    var merged = hubTab ? Object.assign({}, params || {}, { _tab: hubTab }) : (params || null);
    var qs = "";
    if (merged && typeof merged === "object") {
      var sp = new URLSearchParams();
      Object.keys(merged).forEach(function (k) { if (merged[k] != null) sp.set(k, String(merged[k])); });
      var s = sp.toString(); if (s) qs = "?" + s;
    }
    if (resolved !== "__denied__") {
      var newHash = "#/" + resolved + qs;
      if (location.hash !== newHash) history.pushState(null, "", newHash);
    }
    renderRoute(target, merged, parseHashQuery(qs));
  }
  function parseHashQuery(qs) {
    var q = {}; if (!qs) return q;
    new URLSearchParams(qs.replace(/^\?/, "")).forEach(function (v, k) { q[k] = v; });
    return q;
  }

  async function renderRoute(navId, params, query) {
    var token = ++renderSeq;
    var st = App.state; if (!st || !rootEl) return;
    var ROUTES = window.ROUTES || {};
    // L3: resolve landing / denied / hub before anything renders.
    // Admin shell keeps its admin/ handling (landing = first allowed).
    var resolved = resolveLanding(navId);
    var denied = resolved === "__denied__";
    if (st.shell === "admin") {
      if (denied || !resolved) {
        if (!layoutHandle) mountLayout(st.shell);
        var ao = layoutHandle && layoutHandle.outlet ? layoutHandle.outlet : rootEl.querySelector("[data-v2-outlet]");
        if (!ao) { rootEl.innerHTML = '<div data-v2-outlet></div>'; ao = rootEl.querySelector("[data-v2-outlet]"); }
        if (token !== renderSeq) return;
        renderDenied(ao, st);
        return;
      }
      navId = resolved;
    } else if (denied) {
      if (!layoutHandle) mountLayout(st.shell);
      var po = layoutHandle && layoutHandle.outlet ? layoutHandle.outlet : rootEl.querySelector("[data-v2-outlet]");
      if (!po) { rootEl.innerHTML = '<div data-v2-outlet></div>'; po = rootEl.querySelector("[data-v2-outlet]"); }
      if (token !== renderSeq) return;
      renderDenied(po, st);
      return;
    } else {
      navId = resolved;
      var hub = window.SUB_TO_HUB && window.SUB_TO_HUB[navId];
      if (hub) {
        params = Object.assign({}, params || {}, { _tab: hub[1] });
        navId = hub[0];
      }
    }
    var route = ROUTES[navId];
    if (!route) { navId = homeForShell(st.shell); route = ROUTES[navId]; }
    // Ensure layout mounted for this shell
    if (!layoutHandle) mountLayout(st.shell);
    if (token !== renderSeq) return;
    var outlet = layoutHandle && layoutHandle.outlet ? layoutHandle.outlet : rootEl.querySelector("[data-v2-outlet]");
    if (!outlet) { rootEl.innerHTML = '<div data-v2-outlet></div>'; outlet = rootEl.querySelector("[data-v2-outlet]"); }
    cleanupOutlet();
    if (layoutHandle && layoutHandle.update) { try { layoutHandle.update(navId); } catch (e) {} }
    outlet.innerHTML = "";
    var pageEl = createPageHost(outlet);
    var ctx = {
      navId: navId, params: params || {}, query: query || parseHash().query,
      navigate: navigateTo, state: App.state,
      tenantId: st.tenant ? st.tenant.id : null,
      tenantName: st.tenantName || (st.tenant && st.tenant.name) || null,
      toast: function (kind, msg) { if (App.ui && App.ui.toast) App.ui.toast(kind, msg); },
      route: route,
    };
    var renderFn = App._pages[navId] || App._pages[route.screen];
    var loadError = null;
    if (!renderFn) {
      // Lazy-load the page file once; if it registers, use it, else error card.
      try {
        await App.load(route.file);
        if (token !== renderSeq) { releaseStaleRender(null, pageEl); return; }
        renderFn = App._pages[navId] || App._pages[route.screen];
        // Page files may register by screen id or navId; also check any new registration.
        if (!renderFn) {
          var keys = Object.keys(App._pages);
          if (keys.length) renderFn = App._pages[keys[keys.length - 1]];
        }
        if (!renderFn) loadError = new Error("Page file " + route.file + " loaded but did not register a page for " + navId);
      } catch (e) { loadError = e; renderFn = null; }
      if (token !== renderSeq) { releaseStaleRender(null, pageEl); return; }
    }
    if (loadError) {
      console.error(loadError);
      outletCleanup = errorCard(pageEl, navId, loadError);
      window.scrollTo(0, 0);
      return;
    }
    try {
      var c = renderFn(pageEl, ctx);
      if (c && typeof c.then === "function") {
        c = await c;
        if (token !== renderSeq) { releaseStaleRender(c, pageEl); return; }
      }
      if (token !== renderSeq) { releaseStaleRender(c, pageEl); return; }
      outletCleanup = typeof c === "function" ? c : null;
      // Scenario route steps complete ONLY here: a permitted page actually
      // mounted (not denied, not landing fallback, not an error card).
      // hashchange alone never advances a step (see js/demo/runtime.js).
      if (window.ETDemo && window.ETDemo.active && typeof window.ETDemo._onRouteMounted === "function") {
        try { window.ETDemo._onRouteMounted(navId); } catch (e) {}
      }
    } catch (e) {
      if (token !== renderSeq) { releaseStaleRender(null, pageEl); return; }
      console.error(e);
      outletCleanup = errorCard(pageEl, navId, e);
    }
    if (token !== renderSeq) return;
    window.scrollTo(0, 0);
  }

  async function init(force) {
    var initToken = ++renderSeq;
    if (!rootEl) { rootEl = document.getElementById("root") || document.body; }
    // Guard: a shell switch (or any re-init) while a scenario is active
    // must not leave a stale guide able to complete steps. Runtime.js
    // listens for esp:shellchange itself; this covers init paths that
    // reach here without that event (e.g. onLogin -> gotoShell race).
    // Catalog (no active scenario) is unaffected.
    if (force && window.ETDemo && window.ETDemo.active) {
      var wantShell = decodeURIComponent((location.search.match(/[?&]app=([^&]*)/) || [])[1] || "");
      if (wantShell && wantShell !== "esthink") {
        window.dispatchEvent(new Event("et:scenario-stop"));
      }
    }
    await ensureLibs();
    if (initToken !== renderSeq) return;
    if (isCatalogHash()) { showCatalogNow(); return; }
    var auth = libs.auth ? libs.auth.loadAuth() : null;
    // Scenario: sign in with the chapter account via the existing demo auth
    // (store@kri.test / demo-user). Storage is in-memory (runtime.js), so
    // this is fresh on every load. Tenant/package/licence gates below and
    // canOpen still apply; scenario is restricted to ESTHINK by runtime.
    var demoCh = window.ETDemo && window.ETDemo.active;
    if (!auth && demoCh && demoCh.email && libs.auth && libs.auth.authenticate) {
      var demoSession = null;
      try { demoSession = libs.auth.authenticate(demoCh.email, "demo-user"); } catch (e) { demoSession = null; }
      if (demoSession && canOpen(demoSession, "esthink")) {
        if (libs.auth.saveAuth) libs.auth.saveAuth(demoSession);
        auth = demoSession;
      }
    }
    // Load tenants (best-effort, like App.jsx useEffect) for tenant id resolution.
    var tenants = [];
    try { tenants = await libs.api.listTenants(); } catch (e) { tenants = []; }
    if (initToken !== renderSeq) return;
    var st = computeState(auth);
    // Resolve tenant id: company id preferred, else tenants list by name.
    if (auth && !st.isAdmin && tenants && tenants.length) {
      var t = tenants.find(function (x) { return x.name === st.tenantName; });
      if (t) st.tenant = { id: t.id, name: t.name };
    } else if (st.company) {
      st.tenant = { id: st.company.id, name: st.company.name };
    }
    // Wrong-product redirect (App.jsx effect): company user on wrong shell -> gotoShell(other).
    // Product membership comes from the PACKAGE (L3 point 5); licence
    // validity/lock stays in Gate 3 below (entitledMenus) so an expired
    // tenant still sees the licence gate instead of a silent redirect.
    if (auth && !st.isAdmin && st.packageMenus) {
      if (!libs.shell.productLicensed(st.packageMenus, st.shell)) {
        var other = st.shell === "esopt" ? "esthink" : "esopt";
        if (libs.shell.productLicensed(st.packageMenus, other)) {
          // Only redirect when shell came from URL (?app=); gotoShell changes it.
          var urlShell = libs.shell.resolveShell();
          if (urlShell) { gotoShellV2(other); return; }
        }
      }
    }
    // Shell changed since last init: the mounted layout still belongs to
    // the old shell, so tear it down before replacing state; init remounts.
    if (App.state && App.state.shell && App.state.shell !== st.shell) {
      cleanupOutlet();
      if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} }
      layoutHandle = null;
    }
    App.state = st;
    document.title = (libs.shell.PRODUCTS[st.shell] ? libs.shell.PRODUCTS[st.shell].label + " \u2014 " + libs.shell.PRODUCTS[st.shell].sub : document.title);
    if (!auth) {
      rememberReturnTo();
      cleanupOutlet();
      if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
      renderLoginGate();
      return;
    }
    // Gate 1: Admin Console
    if (st.shell === "admin") {
      if (!st.isAdmin) {
        cleanupOutlet();
        if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
        rootEl.innerHTML = "";
        var g1 = document.createElement("div"); rootEl.appendChild(g1);
        outletCleanup = App.gates.adminDenied(g1, { appId: "admin", label: loginAppLabel("admin"), onBack: function () { gotoShellV2(st.fallbackProduct); }, onLogout: doLogout });
        return;
      }
      // AdminApp shell: mount layout then admin route (L3 landing/denied
      // handled inside renderRoute via resolveLanding).
      if (!layoutHandle) mountLayout("admin");
      var ph = parseHash();
      var adminRet = storedReturnTo();
      if (adminRet) { clearReturnTo(); ph = { navId: adminRet, query: ph.query }; }
      var adminNav = ph.navId && ph.navId.indexOf("admin/") === 0 ? ph.navId : landingNavId(st) || "admin/overview";
      await renderRoute(adminNav, {}, ph.query);
      return;
    }
    // Gate 2: Estrada needs support session
    if (st.isAdmin && !st.support) {
      cleanupOutlet();
      if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
      rootEl.innerHTML = "";
      var g2 = document.createElement("div"); rootEl.appendChild(g2);
      outletCleanup = App.gates.needSupportSession(g2, { product: st.shell, appId: st.shell, label: loginAppLabel(st.shell), products: libs.shell.PRODUCTS, onOpenConsole: function () { gotoShellV2("admin"); }, onLogout: doLogout });
      return;
    }
    // Gate 3: licence validity/lock (package membership already passed
    // canOpen; an expired/locked tenant whose package includes this
    // product still reaches this gate with its Indonesian copy).
    var licensedHere = libs.shell.productLicensed(st.entitled, st.shell);
    var reviewMode = !licensedHere && !!st.support;
    if (!licensedHere && !reviewMode) {
      var otherP = st.shell === "esopt" ? "esthink" : "esopt";
      var otherLic = libs.shell.productLicensed(st.packageMenus, otherP) ? otherP : null;
      cleanupOutlet();
      if (layoutHandle && layoutHandle.destroy) { try { layoutHandle.destroy(); } catch (e) {} layoutHandle = null; }
      rootEl.innerHTML = "";
      var g3 = document.createElement("div"); rootEl.appendChild(g3);
      var onPrem = false;
      try { var lic = libNow("lib/licenses.js"); onPrem = !!(lic && lic.isOnPrem && lic.isOnPrem()); } catch (e) {}
      var licenceExpired = false;
      try {
        var lk = libNow("lib/licenses.js");
        var lmLic = libs.licenseMaster;
        if (st.company && lk && lk.validityOf && lmLic && lmLic.licenseOf) {
          var licRec = lmLic.licenseOf(st.company);
          licenceExpired = !!licRec && lk.validityOf(licRec) === "locked" && !!st.packageMenus && libs.shell.productLicensed(st.packageMenus, st.shell);
        }
      } catch (e) { licenceExpired = false; }
      outletCleanup = App.gates.moduleInactive(g3, {
        product: st.shell, appId: st.shell, label: loginAppLabel(st.shell), tenantName: st.tenantName, products: libs.shell.PRODUCTS,
        unknownTenant: st.unknownTenant, otherProduct: otherLic, onPrem: onPrem, licenceExpired: licenceExpired,
        onLogout: doLogout, onOther: function (id) { gotoShellV2(id); },
      });
      return;
    }
    if (!layoutHandle) mountLayout(st.shell);
    var h2 = parseHash();
    var initial = storedReturnTo();
    if (initial) {
      clearReturnTo();
      if (!mayOpenNav(st, (window.SUB_TO_HUB && window.SUB_TO_HUB[initial] || [])[0] || initial)) initial = null;
    }
    if (demoCh) initial = demoCh.startRoute;
    else if (!initial) initial = h2.navId || landingNavId(st) || homeForShell(st.shell);
    await renderRoute(initial, h2.query, h2.query);
  }

  function onHashChange() {
    if (isCatalogHash()) { showCatalogNow(); return; }
    if (!App.state) { rememberReturnTo(); return; }
    var ph = parseHash();
    renderRoute(ph.navId || landingNavId(App.state) || homeForShell(App.state.shell), ph.query, ph.query).catch(function () {});
  }
  function onShellChange() { init(true).catch(function () {}); }

  async function boot() {
    if (booted) return; booted = true;
    rootEl = document.getElementById("root") || document.body;
    // Standalone catalog (?app=esthink#/journeys) before login: render in
    // #root and return without booting the shell/login.
    if (isCatalogHash()) { if (window.ETDemo) window.ETDemo.catalog = true; if (window.ETDemo && window.ETDemo.showCatalog) window.ETDemo.showCatalog(); return; }
    window.__v2Navigate = navigateTo;
    App.navigate = navigateTo;
    App.logout = doLogout;
    App.gotoShell = gotoShellV2;
    App._router = { init: init, onLogin: onLogin, logout: doLogout, gotoShell: gotoShellV2, renderRoute: renderRoute, canOpen: canOpen, denialMessage: denialMessage, loginApps: LOGIN_APPS, selectLoginApp: selectLoginApp, initialSelectedApp: initialSelectedApp, firstAllowedNavId: firstAllowedNavId, landingNavId: landingNavId, mayOpenNav: mayOpenNav, storedReturnTo: storedReturnTo, clearReturnTo: clearReturnTo, packageMenusForCompany: packageMenusForCompany };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("esp:shellchange", onShellChange);
    window.addEventListener("popstate", onHashChange);
    // js/core/layout.js emits these when App.logout was absent at load time.
    window.addEventListener("app:logout", doLogout);
    window.addEventListener("app:navigate", function (e) {
      var d = (e && e.detail) || {};
      if (d.navId) navigateTo(d.navId, d.params || null);
    });
    window.addEventListener("app:goto-shell", function (e) {
      var d = (e && e.detail) || {};
      if (d.shell) gotoShellV2(d.shell);
    });
    try { await init(false); }
    catch (e) {
      rootEl.innerHTML = '<div class="card" style="padding:24px;color:var(--down)">' + App._escape(e && e.message ? e.message : String(e)) + "</div>";
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
