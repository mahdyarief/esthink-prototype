// Gate screens -- ports of AdminDenied (HEAD:src/AdminApp.jsx),
// NeedSupportSession + ModuleInactive incl. unknown-tenant (HEAD:src/screens/ModuleInactive.jsx).
(function () {
  "use strict";
  var App = window.App;
  // Gate copy names the app via App.loginApps (router.js owns the list);
  // opts.label passed by the router wins, then the shared list, then PRODUCTS.
  function appLabel(opts, fallbackId) {
    if (opts && opts.label) return opts.label;
    var apps = App.loginApps || [];
    for (var i = 0; i < apps.length; i++) if (apps[i].id === (opts && (opts.appId || opts.product))) return apps[i].label;
    if (opts && opts.products && (opts.appId || opts.product) && opts.products[opts.appId || opts.product])
      return opts.products[opts.appId || opts.product].label;
    return fallbackId || "";
  }
  function icon(name, size, style) {
    // App.icon already returns Safe (section 6); pass it through, never String() it.
    try { var s = App.icon(name, size || 16); if (s) return s; } catch (e) {}
    return App.raw("");
  }

  var PITCH = {
    esopt: {
      icon: "Server",
      tagline: "Pantau perangkat jaringan, kendaraan, dan biayanya dalam satu tempat.",
      points: [
        "Availability & SLA yang bisa dipertanggungjawabkan ke direksi",
        "IP, subnet, dan sertifikat tidak lagi tercecer di spreadsheet",
        "Biaya per perangkat, per lokasi, per kendaraan \u2014 sampai ke rupiah",
        "Alert menjadi tiket, tiket menjadi bukti kerja",
      ],
    },
    esthink: {
      icon: "Store",
      tagline: "Ketahui jam sibuk, panjang antrean, dan konversi tiap outlet Anda.",
      points: [
        "Berapa pengunjung masuk, berapa yang bertransaksi \u2014 per outlet, per jam",
        "Zona mana yang ramai dilewati tapi jarang menghasilkan penjualan",
        "Antrean menumpuk sejak menit ke berapa, dan di titik layanan mana",
        "Bandingkan antar outlet sejenis, bukan antar outlet yang tak sebanding",
      ],
    },
  };

  function gateShell(inner) {
    return App.h`<div style="min-height:100vh;display:grid;place-items:center;background:var(--bg-base);padding:24px">${inner}</div>`;
  }
  function iconBox(name, size) {
    return App.h`<div style="width:42px;height:42px;border-radius:10px;display:grid;place-items:center;margin:0 auto 16px;background:var(--bg-overlay);border:1px solid var(--border-base)">${icon(name, size || 19)}</div>`;
  }
  function foot(text) {
    return App.h`<div style="margin-top:20px;padding-top:13px;border-top:1px solid var(--border-dim);font-family:var(--font-mono);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--text-300)">${text}</div>`;
  }

  // App.gates.adminDenied({onBack,onLogout}) -> cleanup
  function adminDenied(el, opts) {
    el.innerHTML = String(gateShell(App.h`<div class="card" style="max-width:480px;padding:32px 32px 26px;text-align:center">
      ${iconBox("Lock", 19)}
      <h1 style="margin:0 0 8px;font-size:17px;font-weight:650;color:var(--text-100)">Bukan halaman untuk pelanggan</h1>
      <p style="margin:0 0 20px;font-size:13px;color:var(--text-300);line-height:1.6">Hanya akun Estrada (Super Admin) yang dapat masuk ke ${appLabel(opts, "Admin Console")}.</p>
      <div style="display:flex;gap:10px;justify-content:center">
        <button class="btn" data-gate-back style="gap:6px">Kembali ke aplikasi ${icon("ChevronRight", 13)}</button>
        <button class="btn-ghost" data-gate-logout style="gap:6px">${icon("LogOut", 13)} Keluar</button>
      </div>
      ${foot("Berhenti di lapis: RBAC")}
    </div>`));
    function onClick(e) {
      if (e.target.closest("[data-gate-back]")) opts.onBack();
      if (e.target.closest("[data-gate-logout]")) opts.onLogout();
    }
    el.addEventListener("click", onClick);
    return function () { el.removeEventListener("click", onClick); };
  }

  function needSupportSession(el, opts) {
    var label = appLabel(opts, opts.product);
    el.innerHTML = String(gateShell(App.h`<div class="card" style="max-width:480px;padding:32px 32px 26px;text-align:center">
      ${iconBox("KeyRound", 19)}
      <h1 style="margin:0 0 8px;font-size:17px;font-weight:650;color:var(--text-100)">Perlu sesi dukungan</h1>
      <p style="margin:0 0 20px;font-size:13px;color:var(--text-300);line-height:1.6">Estrada tidak terdaftar di company manapun, jadi tidak ada tenant yang bisa dirender di ${label}. Buka sesi dukungan dari Company Master \u2014 berbatas waktu, wajib alasan, dan tercatat di audit.</p>
      <div style="display:flex;gap:10px;justify-content:center">
        <button class="btn-primary" data-gate-console style="gap:6px">Buka Admin Console ${icon("ArrowRight", 13)}</button>
        <button class="btn-ghost" data-gate-logout style="gap:6px">${icon("LogOut", 13)} Keluar</button>
      </div>
      ${foot("Berhenti di lapis: scope tenant")}
    </div>`));
    function onClick(e) {
      if (e.target.closest("[data-gate-console]")) opts.onOpenConsole();
      if (e.target.closest("[data-gate-logout]")) opts.onLogout();
    }
    el.addEventListener("click", onClick);
    return function () { el.removeEventListener("click", onClick); };
  }

  function moduleInactive(el, opts) {
    var p = { label: appLabel(opts, opts.product) };
    if (opts.products && opts.products[opts.product]) { var pk = Object.keys(opts.products[opts.product]); for (var pi = 0; pi < pk.length; pi++) if (!(pk[pi] in p)) p[pk[pi]] = opts.products[opts.product][pk[pi]]; }
    var c = PITCH[opts.product] || PITCH.esopt;
    var points = c.points.map(function (t) {
      return App.h`<li style="display:flex;gap:9px;font-size:13px;color:var(--text-200);line-height:1.5"><span style="color:var(--cyan);flex:none" aria-hidden="true">\u2014</span>${t}</li>`;
    });
    el.innerHTML = String(gateShell(App.h`<div class="card" style="max-width:620px;width:100%;padding:34px 34px 28px">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:18px">
        <div style="width:42px;height:42px;border-radius:10px;display:grid;place-items:center;background:var(--bg-overlay);border:1px solid var(--border-base)">${icon(c.icon, 20)}</div>
        <div>
          <div style="font-family:var(--font-mono);font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--text-300)">${p.label}</div>
          <h1 style="margin:2px 0 0;font-size:19px;font-weight:650;color:var(--text-100)">Modul ${p.label} belum aktif untuk ${opts.tenantName || "perusahaan Anda"}</h1>
        </div>
      </div>
      ${opts.product === "esthink" ? App.h`<div class="alert" data-variant="default" role="alert" data-gate-alert tabindex="-1" hidden style="margin-bottom:18px;text-align:left">
        <div style="display:flex;gap:10px;align-items:flex-start">
          <span style="flex:none;color:var(--cyan)" aria-hidden="true">${icon("Mail", 16)}</span>
          <div style="flex:1;min-width:0">
            <h2 style="margin:0 0 4px;font-size:13.5px;font-weight:650;color:var(--text-100)">Simulasi permintaan</h2>
            <p style="margin:0;font-size:12.5px;line-height:1.55;color:var(--text-200)">Simulasi demo: permintaan <b>tidak</b> dikirim dan <b>tidak</b> diteruskan ke tim penjualan ESTHINK.</p>
          </div>
          <button type="button" class="btn-ghost" data-gate-alert-close aria-label="Tutup pesan" style="flex:none;padding:4px 8px">${icon("X", 14)}</button>
        </div>
      </div>` : ""}
      <p style="margin:0 0 18px;font-size:14px;color:var(--text-200);line-height:1.6">${opts.licenceExpired ? App.h`Lisensi untuk tenant ini sudah berakhir. Perpanjang lisensi untuk membuka kembali modul ini.` : c.tagline}</p>
      <ul style="margin:0 0 24px;padding:0;list-style:none;display:grid;gap:9px">${points}</ul>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button class="btn-primary" data-gate-contact>Hubungi kami</button>
        ${opts.otherProduct ? App.h`<button class="btn-ghost" data-gate-other style="gap:6px">Kembali ke ${(opts.products[opts.otherProduct] || {}).label} ${icon("ArrowRight", 13)}</button>` : ""}
        <button class="btn-ghost" data-gate-logout style="gap:6px;margin-left:auto">${icon("LogOut", 13)} Keluar</button>
      </div>
      <div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--border-dim)">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${icon("Upload", 14)}<span style="font-size:12.5px;font-weight:650;color:var(--text-100)">${opts.unknownTenant ? "Company belum terdaftar" : (opts.onPrem ? "Sudah punya file lisensi?" : "Aktivasi lewat Estrada")}</span></div>
        <div style="font-size:11.5px;color:var(--text-300);line-height:1.65;margin-bottom:10px">${opts.unknownTenant
          ? "Aktivasi belum bisa dilakukan."
          : opts.onPrem
            ? App.h`Unggah file <b>.lic</b> yang dikirim Estrada \u2014 tanda tangannya diverifikasi di instalasi ini, tanpa perlu koneksi ke Estrada.`
            : "Instalasi ini berjalan di cloud: begitu kontrak diaktifkan Estrada, akses terbuka sendiri tanpa perlu unggah file."}</div>
        ${opts.unknownTenant ? App.h`<div style="font-size:11.5px;color:var(--down);line-height:1.65">Perusahaan <b>${opts.tenantName || ""}</b> belum terdaftar di instalasi ini, jadi file lisensi belum bisa dicocokkan. Minta Estrada mendaftarkan companynya lebih dulu di Company Master.</div>` : ""}
      </div>
      ${foot("Berhenti di lapis: lisensi")}
    </div>`));
    function onClick(e) {
      var contact = e.target.closest("[data-gate-contact]");
      if (contact) {
        // Scope fix: only ESTHINK gets the inline panel. ESOPT keeps the original alert.
        if (opts.product === "esthink") {
          var alertBox = el.querySelector("[data-gate-alert]");
          if (alertBox) {
            alertBox.hidden = false;
            closeBtnTarget = contact;
            if (typeof alertBox.focus === "function") alertBox.focus();
          }
        } else { try { window.alert("Prototype \u2014 permintaan akan diteruskan ke tim penjualan."); } catch (_) {} }
        return;
      }
      if (e.target.closest("[data-gate-alert-close]")) {
        var box = el.querySelector("[data-gate-alert]");
        if (box) box.hidden = true;
        if (closeBtnTarget && typeof closeBtnTarget.focus === "function") closeBtnTarget.focus();
        return;
      }
      if (e.target.closest("[data-gate-other]") && opts.onOther) opts.onOther(opts.otherProduct);
      if (e.target.closest("[data-gate-logout]")) opts.onLogout();
    }
    function onKeyDown(e) {
      if (e.key !== "Escape") return;
      var box = el.querySelector("[data-gate-alert]");
      if (!box || box.hidden) return;
      box.hidden = true;
      if (closeBtnTarget && typeof closeBtnTarget.focus === "function") closeBtnTarget.focus();
    }
    var closeBtnTarget = null;
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", onKeyDown);
    return function () { el.removeEventListener("click", onClick); el.removeEventListener("keydown", onKeyDown); };
  }

  // Access denied page (L3 point 2): rendered in the layout outlet by
  // router.js for a known navId the user may not open in this shell.
  // opts: { appId|product, label, firstNavId, onOpenFirst() }
  function accessDenied(el, opts) {
    var label = appLabel(opts, "");
    var hasFirst = !!(opts && opts.firstNavId);
    el.innerHTML = String(gateShell(App.h`<div class="card" style="max-width:480px;padding:32px 32px 26px;text-align:center">
      ${iconBox("Lock", 19)}
      <h1 style="margin:0 0 8px;font-size:17px;font-weight:650;color:var(--text-100)">Akses ditolak</h1>
      <p style="margin:0 0 20px;font-size:13px;color:var(--text-300);line-height:1.6">Akun Anda tidak memiliki izin untuk membuka halaman ini di ${label}.</p>
      ${hasFirst ? App.h`<button class="btn" data-gate-first style="gap:6px">Buka halaman yang diizinkan ${icon("ChevronRight", 13)}</button>` : ""}
    </div>`));
    function onClick(e) {
      if (e.target.closest("[data-gate-first]") && opts.onOpenFirst) opts.onOpenFirst();
    }
    el.addEventListener("click", onClick);
    return function () { el.removeEventListener("click", onClick); };
  }

  App.gates = { adminDenied: adminDenied, needSupportSession: needSupportSession, moduleInactive: moduleInactive, accessDenied: accessDenied };
})();
