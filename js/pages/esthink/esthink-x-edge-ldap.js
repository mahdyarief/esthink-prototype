// Directory (LDAP/AD) — port of HEAD:EdgeCompliance.jsx (DirectoryLdap)
// Lib: lib/esthinkExpansion.js.
// Simulasi UI lokal saja: penonaktifan pengguna adalah hasil sinkronisasi contoh, bukan data direktori nyata.
// Konfigurasi pemetaan yang disimpan pengguna dimuat ulang di Free Use lewat localStorage
// yang di-scope per tenant/user (kunci esthink_gap_p_ldap_v1) — gagal tertutup di mode skenario.
App.page('esthink-x-edge-ldap', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var L = X.LDAP;
  var disposed = false;
  // --- Gap P / FR-P10 simulation state.
  var gs = { reviewGroup: '', inactiveMinutes: '', syncResult: '', syncError: '', lifecycleResult: '', lifecycleError: '' };
  var lifecycle = {}; // group -> 'aktif' | 'nonaktif' (derived from mapping; display-only derivation)
  L.mapping.forEach(function (m) { lifecycle[m.group] = 'aktif'; });
  var derived = [
    { group: 'GG-Direksi', role: 'Director' },
    { group: 'GG-Manajemen-Unit', role: 'Store Manager' }
  ];
  function gpFire(detail) { window.dispatchEvent(new CustomEvent('et:success', { detail: detail })); }
  function gpVal(sel) { var n = el.querySelector(sel); return n ? String(n.value || '').trim() : ''; }
  // Rerender rebuilds the select; preserve the live selection and minutes
  // before any click handler so a click never clears them.
  function gpPreserveLdapFields() {
    var g = el.querySelector('[data-gp-review-group]');
    if (g && g.value) gs.reviewGroup = String(g.value);
    var mm = el.querySelector('[data-gp-inactive-min]');
    if (mm && mm.value !== undefined) gs.inactiveMinutes = String(mm.value);
  }
  // --- Persistence (tenant/user scoped, Free Use only; null in scenario mode).
  function gpScopeKey() {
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
      var enc = function (v) { return encodeURIComponent(String(v)).replace(/%/g, '-'); };
      return 'esthink_gap_p_ldap_v1:' + enc(tenantPart) + ':' + enc(email) + ':' + enc(role) + ':' + enc(outlets.join(','));
    } catch (e) { return null; }
  }
  var LDAP_CFG_KEYS = ['reviewGroup', 'inactiveMinutes', 'lifecycle'];
  function gpSaveCfg() {
    var k = gpScopeKey(); if (!k) return false;
    try { var clean = {}; LDAP_CFG_KEYS.forEach(function (f) { clean[f] = gs[f] != null ? gs[f] : lifecycle; }); if (clean.lifecycle == null) clean.lifecycle = lifecycle; clean._v = 1; localStorage.setItem(k, JSON.stringify(clean)); return true; } catch (e) { return false; }
  }
  function gpLoadCfg() {
    var k = gpScopeKey(); if (!k) return false;
    try {
      var s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s || s._v !== 1) return false;
      if (typeof s.reviewGroup === 'string') gs.reviewGroup = s.reviewGroup;
      if (typeof s.inactiveMinutes === 'string') gs.inactiveMinutes = s.inactiveMinutes;
      if (s.lifecycle && typeof s.lifecycle === 'object') lifecycle = Object.assign({}, lifecycle, s.lifecycle);
      return true;
    } catch (e) { return false; }
  }
  var restored = gpLoadCfg();
  if (restored && gs.reviewGroup) gs.syncResult = 'Konfigurasi terpulihkan dari simpanan lokal (Free Use): group ' + gs.reviewGroup + ', penonaktifan ' + (gs.inactiveMinutes || '—') + ' menit. Hasil hitung simulasi bersifat sementara.';
  function render() {
    if (disposed) return;
    var body = h`
    ${ui.inlineNotice({ tone: 'info', body: 'LDAP/AD hanya tersedia di mode Edge (ADR-33, [PROPOSED]). SSO untuk mode cloud masih roadmap.' })}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
      ${ui.kpiCard({ label: 'Status koneksi', value: L.status, tone: 'up', icon: 'Network' })}
      ${ui.kpiCard({ label: 'Pengguna tersinkron', value: String(L.users), icon: 'Users', sub: 'sinkron terakhir ' + L.lastSync })}
    </div>
    ${ui.sectionCard({ title: 'Koneksi', body: h`
      ${[['Host', L.host], ['Base DN', L.baseDn]].map(function (kv) {
        return h`<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-300)">${kv[0]}</span><span style="font-family:var(--font-mono)">${kv[1]}</span></div>`;
      })}` })}
    ${ui.sectionCard({ title: 'Pemetaan group → role', style: 'margin-top:14px', body: h`
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${L.mapping.map(function (m) {
          return h`<div class="card" style="padding:12px 14px">
            <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${m.group}</div>
            <div style="font-size:12.5px;font-weight:600;margin-top:4px">→ ${m.role}</div>
            <div style="font-size:11px;color:var(--text-300);margin-top:2px">Status pengguna: ${lifecycle[m.group] === 'nonaktif' ? 'Nonaktif (simulasi)' : 'Aktif'}</div>
          </div>`;
        })}
      </div>` })}
      ${ui.sectionCard({ title: 'Sinkronisasi & penonaktifan ≤15 menit · FR-P10 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Simulasi lokal saja — bukan direktori nyata. Role hasil turunan hanya untuk ditinjau: GG-Direksi → Director, GG-Manajemen-Unit → Store Manager. Penonaktifan pengguna nonaktif harus terjadi dalam ≤ 15 menit sejak penonaktifan di direktori.</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px">
          <label style="font-size:11.5px">Group untuk ditinjau<select class="select" data-gp-review-group aria-label="Group untuk ditinjau" style="margin-top:4px;width:auto">${L.mapping.map(function (m) { return h`<option value="${m.group}"${gs.reviewGroup === m.group ? ' selected' : ''}>${m.group}</option>`; })}</select></label>
          <label style="font-size:11.5px">Menit sejak nonaktif di direktori (contoh)<input class="input" data-gp-inactive-min aria-label="Menit sejak nonaktif di direktori" value="${gs.inactiveMinutes}" placeholder="cth. 42" style="margin-top:4px"></label>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button type="button" class="btn-sm-outline" data-action="gp-ldap-review">Tinjau turunan role (simulasi)</button>
          <button type="button" class="btn-sm" data-action="gp-ldap-sync">Sinkronkan sekarang (simulasi)</button>
        </div>
        ${gs.syncError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gs.syncError}</div>` : ''}
        ${gs.syncResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-ldap-sync-result">${gs.syncResult}</div>` : ''}
        ${gs.lifecycleError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gs.lifecycleError}</div>` : ''}
        ${gs.lifecycleResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-ldap-lifecycle-result">${gs.lifecycleResult}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
          <button type="button" class="btn-sm-outline" data-action="gp-ldap-deactivate">Nonaktifkan pengguna (simulasi)</button>
          <button type="button" class="btn-sm-outline" data-action="gp-ldap-recheck">Periksa ulang status (simulasi)</button>
        </div>` : ''}
        <div style="font-size:11px;color:var(--text-300);margin-top:8px">Konfigurasi (group yang ditinjau, menit acuan, status group) tersimpan lokal per tenant/user di Free Use; hasil hitung simulasi tidak disimpan.</div>` })}
    `;
    el.innerHTML = String(ui.esthinkPage({ title: 'Directory (LDAP/AD)', domain: 'Edge & Compliance', subtitle: 'Koneksi direktori lokal, pemetaan group ke role, dan sinkronisasi pengguna', body: body }));
  }
  function onClick(e) {
    gpPreserveLdapFields();
    var t = e.target.closest && e.target.closest('[data-action]'); if (!t) return;
    var a = t.getAttribute('data-action');
    var fire = null;
    if (a === 'gp-ldap-review') {
      gs.reviewGroup = gpVal('[data-gp-review-group]') || gs.reviewGroup; gs.inactiveMinutes = gpVal('[data-gp-inactive-min]'); gs.syncError = ''; gs.syncResult = '';
      gs.lifecycleResult = ''; gs.lifecycleError = '';
      var hit = derived.filter(function (d) { return d.group === gs.reviewGroup; })[0];
      if (!hit) { gs.lifecycleError = 'Group ' + gs.reviewGroup + ' tidak mempunyai turunan role pada simulasi ini.'; }
      else {
        var sv = gpSaveCfg();
        gs.lifecycleResult = 'Turunan role (simulasi): ' + hit.group + ' → ' + hit.role + '. Menunggu sinkronisasi.';
        fire = 'gap-p-ldap-reviewed';
      }
    } else if (a === 'gp-ldap-sync') {
      gs.reviewGroup = gpVal('[data-gp-review-group]') || gs.reviewGroup; gs.inactiveMinutes = gpVal('[data-gp-inactive-min]'); gs.syncError = ''; gs.lifecycleError = '';
      var mins = Number(gs.inactiveMinutes);
      if (!gs.inactiveMinutes || !(mins >= 0)) { gs.syncError = 'Isi menit sejak nonaktif di direktori (angka ≥ 0) terlebih dahulu.'; gs.syncResult = ''; }
      else {
        var sv2 = gpSaveCfg();
        var g = gs.reviewGroup;
        if (mins > 15 && lifecycle[g] !== 'nonaktif') { gs.syncResult = 'Sinkronisasi simulasi: pengguna ' + g + ' nonaktif ' + gs.inactiveMinutes + ' menit di direktori — MELEBIHI batas 15 menit. Deprovisioning terlambat (simulasi).'; }
        else if (lifecycle[g] === 'nonaktif') { gs.syncResult = 'Sinkronisasi simulasi: pengguna ' + g + ' sudah nonaktif (simulasi). Tetap nonaktif hingga login ulang di direktori.'; }
        else { gs.syncResult = 'Sinkronisasi simulasi: pengguna ' + g + ' masih aktif; batas 15 menit belum terlampaui (' + gs.inactiveMinutes + ' menit).'; }
        fire = 'gap-p-ldap-synced';
      }
    } else if (a === 'gp-ldap-deactivate') {
      gs.reviewGroup = gpVal('[data-gp-review-group]') || gs.reviewGroup; gs.lifecycleError = '';
      if (!gs.lifecycleResult) { gs.lifecycleError = 'Tinjau turunan role terlebih dahulu.'; }
      else { lifecycle[gs.reviewGroup] = 'nonaktif'; gpSaveCfg(); gs.lifecycleResult = 'Pengguna group ' + gs.reviewGroup + ' dinonaktifkan (simulasi). Status kartu group berubah. Konfigurasi tersimpan lokal per tenant/user (Free Use).'; fire = 'gap-p-ldap-deactivated'; }
    } else if (a === 'gp-ldap-recheck') {
      gs.reviewGroup = gpVal('[data-gp-review-group]') || gs.reviewGroup; gs.lifecycleError = '';
      if (!gs.lifecycleResult) { gs.lifecycleError = 'Tinjau turunan role terlebih dahulu.'; }
      else {
        var st2 = lifecycle[gs.reviewGroup] === 'nonaktif' ? 'nonaktif' : 'aktif';
        gs.lifecycleResult = 'Periksa ulang (simulasi): status pengguna group ' + gs.reviewGroup + ' = ' + st2 + '.';
        fire = 'gap-p-ldap-rechecked';
      }
    } else return;
    render();
    if (fire) gpFire(fire);
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
