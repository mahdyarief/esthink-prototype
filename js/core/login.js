// Login screen -- port of HEAD:src/screens/Login.jsx (texts, demo quick-fill, error),
// plus the app-picker cards (LOGIN-CARDS-CONTRACT section L1).
// App._renderLogin(el, onLogin, opts): opts = { apps, selected, onSelect, canOpen }.
// onLogin(session, appId) -> { ok:true } | { ok:false, message } (sync; undefined = old-style ok).
(function () {
  "use strict";
  var App = window.App;

  function icon(name, size) {
    // App.icon already returns Safe (section 6); pass it through, never String() it.
    try { var s = App.icon(name, size || 15); if (s) return s; } catch (e) {}
    return App.raw("");
  }

  // fix2: tautan katalog login. Anchor biasa tidak cukup: bila alamat kini
  // sudah ?app=esthink, hanya hash berubah dan browser tidak muat ulang,
  // router lama tetap di login. onClick di bawah pakai location.assign.
  // CSS: di layar lebar tombol tetap di kanan atas. Di <=700px tombol
  // menjadi ikon saja (label aria tetap ada) dan tetap di kanan atas,
  // jadi tidak menimpa kolom kartu aplikasi di bawahnya. Tombol tidak
  // ikut gulir: posisi fixed terhadap viewport, di luar .login-wrap.
  var LOGIN_STYLE =
    "<style>" +
    ".login-apps{display:grid;grid-template-columns:1fr;gap:10px}" +
    ".login-wrap{width:100%;max-width:400px;margin:0 auto}" +
    ".login-formwrap{width:100%;max-width:400px;margin:0 auto}" +
    ".login-app-card:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}" +
    ".et-login-journeys{position:fixed;top:12px;right:12px;z-index:30;display:inline-flex;align-items:center;gap:6px;min-height:36px}" +
    "@media(max-width:700px){.et-login-journeys .et-login-journeys-label{display:none}.et-login-journeys{padding:6px;justify-content:center}}" +
    "@media(min-width:900px){.login-apps{grid-template-columns:repeat(3,1fr)}" +
    ".login-wrap{max-width:880px}}" +
    "</style>";

  function renderLogin(el, onLogin, opts) {
    opts = opts || {};
    var st = {
      loaded: false, accounts: [], email: "", password: "", show: false,
      err: null, authLib: null, selected: null, focusIdx: 0,
    };

    // Apps come from L2 only (opts.apps, else App.loginApps); never hard-code labels.
    // With no apps supplied (old router), keep the pre-cards behaviour.
    function resolveApps() {
      var apps = opts.apps || App.loginApps || [];
      return Array.isArray(apps) ? apps : [];
    }
    function canOpenFn() {
      if (typeof opts.canOpen === "function") return opts.canOpen;
      if (App.auth && typeof App.auth.canOpen === "function") return App.auth.canOpen;
      return null;
    }
    function safeCanOpen(fn, account, appId) {
      try { return !!fn(account, appId); } catch (e) { return false; }
    }
    function appById(apps, id) {
      for (var i = 0; i < apps.length; i++) if (apps[i] && apps[i].id === id) return apps[i];
      return null;
    }
    function captureInputs() {
      var em = el.querySelector("[data-login-email]");
      var pw = el.querySelector("[data-login-password]");
      if (em) st.email = em.value;
      if (pw) st.password = pw.value;
    }

    // Initial selection comes from opts.selected (L2 resolves ?app=/localStorage).
    var initialApps = resolveApps();
    if (opts.selected && appById(initialApps, opts.selected)) {
      st.selected = opts.selected;
      initialApps.forEach(function (a, i) { if (a.id === st.selected) st.focusIdx = i; });
    }

    function selectApp(id, focus) {
      var apps = resolveApps();
      var idx = -1;
      apps.forEach(function (a, i) { if (a.id === id) idx = i; });
      if (idx < 0) return;
      captureInputs();
      st.selected = id;
      st.focusIdx = idx;
      st.err = null;
      if (typeof opts.onSelect === "function") {
        try { opts.onSelect(id); } catch (e) {}
      }
      paint();
      if (focus) {
        var cards = el.querySelectorAll("[data-login-app]");
        for (var i = 0; i < cards.length; i++) {
          if (cards[i].getAttribute("data-login-app") === id) { cards[i].focus(); break; }
        }
      }
    }

    function paint() {
      var h = App.h;
      var apps = resolveApps();
      if (st.selected && !appById(apps, st.selected)) { st.selected = null; st.focusIdx = 0; }
      var selectedApp = st.selected ? appById(apps, st.selected) : null;
      // Brand header follows the selected app; neutral Estrada brand when none.
      var brandLabel = selectedApp ? selectedApp.label : "ESTRADA";
      var brandTagline = selectedApp ? (selectedApp.tagline || "") : "Platform multi-produk";
      var canOpen = canOpenFn();

      var cardsHtml = apps.map(function (app, i) {
        var sel = app.id === st.selected;
        var tab = (st.selected ? sel : i === st.focusIdx) ? "0" : "-1";
        var selStyle = sel
          ? "border:2px solid var(--cyan);box-shadow:0 0 0 2.5px var(--cyan-dim)"
          : "border:1px solid var(--border-base)";
        return h`<div class="card login-app-card" role="radio" aria-checked="${sel ? "true" : "false"}" tabindex="${tab}" data-login-app="${app.id}" aria-label="${app.label}" style="position:relative;cursor:pointer;min-height:88px;padding:14px;text-align:left;${selStyle}">
          ${sel ? h`<span aria-hidden="true" style="position:absolute;top:8px;right:8px;display:flex;color:var(--cyan)">${icon("Check", 16)}</span>` : ""}
          <span style="display:flex;color:var(--cyan);margin-bottom:8px">${icon(app.icon, 22)}</span>
          <div style="font-size:14px;font-weight:700;color:var(--text-100);line-height:1.25">${app.label}</div>
          <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px">${app.tagline || ""}</div>
          <div style="font-size:12px;color:var(--text-300);line-height:1.4;margin-top:8px">${app.purpose || ""}</div>
          ${sel ? h`<div style="font-size:10.5px;font-weight:600;color:var(--cyan);margin-top:8px">Terpilih</div>` : ""}
        </div>`;
      });

      var accountsHtml = st.accounts.map(function (a) {
        var isAdmin = a.role === "super_admin";
        var diminished = !!(st.selected && canOpen && !safeCanOpen(canOpen, a, st.selected));
        var badgesHtml = "";
        if (canOpen && apps.length) {
          var opens = apps.filter(function (app) { return safeCanOpen(canOpen, a, app.id); });
          badgesHtml = opens.length
            ? opens.map(function (app) { return h`<span class="badge">${app.label}</span>`; })
            : h`<span class="badge">Tidak ada aplikasi</span>`;
        }
        return h`<button type="button" data-login-quick="${a.email}" style="display:flex;align-items:center;gap:10px;text-align:left;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;cursor:pointer;width:100%;min-height:44px;${diminished ? "opacity:.55" : ""}">
          ${isAdmin ? icon("Shield", 15) : icon("User", 15)}
          <div style="flex:1;min-width:0">
            <div style="font-size:12px;color:var(--text-100);font-weight:600">${isAdmin ? "Super Admin" : "Company User"}</div>
            <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.email} \u00B7 ${a.password}</div>
            ${canOpen && apps.length ? h`<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${badgesHtml}</div>` : ""}
          </div>
        </button>`;
      });

      var submitDisabled = apps.length > 0 && !st.selected;
      el.innerHTML = String(h`<div style="height:100vh;height:100dvh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;align-items:center;padding:24px;padding-bottom:calc(24px + env(safe-area-inset-bottom,0px));background:var(--bg-base)">
        ${App.raw(LOGIN_STYLE)}
        <a href="?app=esthink#/journeys" class="btn et-login-journeys" data-variant="outline" data-size="sm" data-et-login-journeys aria-label="Perjalanan terpandu" title="Perjalanan terpandu">${icon("Map", 15)}<span class="et-login-journeys-label">Perjalanan terpandu</span></a>
        <div class="login-wrap" style="margin:auto 0">
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:22px">
            <div style="display:flex;align-items:center;gap:10px">
              <div style="width:38px;height:38px;background:var(--cyan);border-radius:9px;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:18px;font-weight:800;color:#fff">E</div>
              <div>
                <div style="font-family:var(--font-display);font-size:22px;font-weight:800;color:var(--text-100);line-height:1">${brandLabel}</div>
                <div style="font-family:var(--font-mono);font-size:9px;letter-spacing:.14em;color:var(--text-300);text-transform:uppercase">${brandTagline}</div>
              </div>
            </div>
          </div>
          ${apps.length ? h`<h2 style="font-size:14px;font-weight:700;color:var(--text-100);margin:0 0 10px">Pilih aplikasi</h2>
          <div class="login-apps" role="radiogroup" aria-label="Pilih aplikasi" style="margin-bottom:18px">${cardsHtml}</div>` : ""}
          <div class="login-formwrap">
          <form class="card" data-login-form style="padding:24px" novalidate>
            <h1 style="font-size:16px;font-weight:700;color:var(--text-100);margin-bottom:4px">${selectedApp ? "Masuk ke " + selectedApp.label : "Masuk ke akun Anda"}</h1>
            <div style="font-size:12px;color:var(--text-300);margin-bottom:18px">Platform SaaS multi-tenant \u2014 gunakan akun yang sesuai.</div>
            <label style="display:block;margin-bottom:14px">
              <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px">Email</span>
              <input type="email" data-login-email value="${st.email}" placeholder="nama@perusahaan.co" class="input" autocomplete="username">
            </label>
            <label style="display:block;margin-bottom:6px">
              <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px">Password</span>
              <div style="position:relative">
                <input class="input" data-login-password type="${st.show ? "text" : "password"}" value="${st.password}" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" style="padding-right:38px" autocomplete="current-password">
                <button type="button" data-login-toggle aria-label="${st.show ? "Sembunyikan password" : "Tampilkan password"}" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:var(--text-300);display:flex">${st.show ? icon("EyeOff", 15) : icon("Eye", 15)}</button>
              </div>
            </label>
            ${st.err ? h`<div style="font-size:12px;color:var(--down);margin-top:8px" role="alert">${st.err}</div>` : ""}
            ${submitDisabled ? h`<div style="font-size:12px;color:var(--text-300);margin-top:8px">Pilih aplikasi terlebih dulu</div>` : ""}
            <button type="submit" class="btn" ${submitDisabled ? "disabled" : ""} style="width:100%;justify-content:center;margin-top:16px">${icon("LogIn", 15)} Masuk</button>
            <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-dim)">
              <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px">Akun Demo (klik untuk isi)</div>
              <div style="display:flex;flex-direction:column;gap:8px">${accountsHtml}</div>
            </div>
          </form>
          </div>
        </div>
      </div>`);
    }

    function submit() {
      if (!st.authLib) return;
      captureInputs();
      if (resolveApps().length > 0 && !st.selected) return;
      var session = st.authLib.authenticate(st.email, st.password);
      if (!session) { st.err = "Email atau password salah."; paint(); return; }
      var res = onLogin(session, st.selected);
      if (res && res.ok === false) {
        // Keep email + selected card, clear password, show L2 message in role="alert".
        st.err = res.message || "Tidak dapat masuk.";
        st.password = "";
        paint();
        return;
      }
      st.err = null;
    }

    function onClick(e) {
      var journeys = e.target.closest && e.target.closest("[data-et-login-journeys]");
      if (journeys) {
        e.preventDefault();
        // fix2: muat ulang penuh walau query/hash sama. Jangan andalkan
        // perubahan hash untuk pindah dari login ke katalog.
        var u = new URL(location.href);
        u.search = "?app=esthink";
        u.hash = "#/journeys";
        location.assign(u.toString());
        return;
      }
      var card = e.target.closest && e.target.closest("[data-login-app]");
      if (card) { selectApp(card.getAttribute("data-login-app"), true); return; }
      var q = e.target.closest("[data-login-quick]");
      if (q) {
        var acc = st.accounts.find(function (a) { return a.email === q.getAttribute("data-login-quick"); });
        if (acc) { st.email = acc.email; st.password = acc.password; st.err = null; paint(); }
        return;
      }
      if (e.target.closest("[data-login-toggle]")) { captureInputs(); st.show = !st.show; paint(); }
    }

    // Keyboard model (automatic activation): arrows/Home/End move AND select;
    // Space/Enter select the focused card. Focus follows selection after repaint.
    function onKeydown(e) {
      var card = e.target.closest && e.target.closest("[data-login-app]");
      if (!card) return;
      var apps = resolveApps();
      if (!apps.length) return;
      var idx = -1;
      apps.forEach(function (a, i) { if (a.id === card.getAttribute("data-login-app")) idx = i; });
      if (idx < 0) return;
      var key = e.key;
      var target = null;
      if (key === "ArrowRight" || key === "ArrowDown") target = (idx + 1) % apps.length;
      else if (key === "ArrowLeft" || key === "ArrowUp") target = (idx - 1 + apps.length) % apps.length;
      else if (key === "Home") target = 0;
      else if (key === "End") target = apps.length - 1;
      else if (key === " " || key === "Spacebar" || key === "Enter") target = idx;
      else return;
      e.preventDefault();
      selectApp(apps[target].id, true);
    }

    function onSubmit(e) { e.preventDefault(); submit(); }
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", onKeydown);
    el.addEventListener("submit", onSubmit);

    paint();
    App.lib("lib/auth.js").then(function (m) {
      st.authLib = m; st.accounts = m.ACCOUNTS || []; st.loaded = true; paint();
    }).catch(function (err) {
      st.err = "Gagal memuat autentikasi: " + (err && err.message ? err.message : err);
      paint();
    });

    return function cleanup() {
      el.removeEventListener("click", onClick);
      el.removeEventListener("keydown", onKeydown);
      el.removeEventListener("submit", onSubmit);
    };
  }

  App._renderLogin = renderLogin;
})();
