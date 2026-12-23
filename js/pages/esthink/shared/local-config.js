// local-config.js — simpanan konfigurasi halaman di localStorage (rumah tunggal).
// Halaman menentukan teks kunci, isi yang disimpan, dan cara memakainya.
(function () {
  'use strict';
  /** { tenant, user } akun aktif, atau null bila salah satunya kosong. */
  function identityOf(ctx) {
    var email = ctx && ctx.state && ctx.state.auth && ctx.state.auth.email;
    var tenant = ctx && (ctx.tenantId || ctx.tenantName);
    if (!email || !tenant) return null;
    return { tenant: String(tenant), user: String(email) };
  }
  /** Tanpa kunci: load() null dan save() false, tidak ada yang ditulis. */
  function open(key) {
    return {
      load: function () {
        if (!key) return null;
        try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch (e) { return null; }
      },
      save: function (value) {
        if (!key) return false;
        try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
      }
    };
  }
  /** awalan:tenant:email:peran:outlet. Null saat Auto Play aktif atau akun tidak lengkap; hitung ulang tiap kali membaca atau menyimpan. */
  function accountKey(prefix) {
    try {
      if (window.ETDemo && window.ETDemo.active) return null;
      var st = window.App && window.App.state; if (!st) return null;
      var auth = st.auth || {};
      var email = String(auth.email || '').trim().toLowerCase();
      var role = String(auth.esthinkRole || auth.role || st.role || '').trim().toLowerCase();
      var support = st.support || null, tenant = st.tenant || null;
      var tenantPart = String((support && (support.tenantId != null ? support.tenantId : support.tenantName)) || (tenant && (tenant.id != null ? tenant.id : tenant.name)) || st.tenantName || auth.tenant || '').trim();
      var outlets = Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v).trim(); }).filter(Boolean).sort() : [];
      if (!email || !role || !tenantPart) return null;
      return [prefix].concat([tenantPart, email, role, outlets.join(',')].map(function (v) { return encodeURIComponent(v).replace(/%/g, '-'); })).join(':');
    } catch (e) { return null; }
  }
  window.LocalConfig = { identityOf: identityOf, open: open, accountKey: accountKey };
})();
