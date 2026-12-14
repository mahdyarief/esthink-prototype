// Pengguna Estrada — replaces HEAD:src/screens/admin/EstradaUsers.jsx
// Libs: lib/adminPermissions.js, lib/adminAudit.js, lib/auth.js (normalizeEmail)
App.page('admin/staff', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var AP, AUD, AUTH;
  try {
    AP = await App.lib('lib/adminPermissions.js');
    AUD = await App.lib('lib/adminAudit.js');
    AUTH = await App.lib('lib/auth.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var KEY = 'atlasone_estrada_users';
  function uid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'eu' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  var SEED = [
    { name: 'Estrada Admin', email: 'admin@estrada.test', role: 'super_admin', mfa: true, active: true, lastLogin: 'hari ini' },
    { name: 'Rina Kusuma', email: 'rina@estrada.test', role: 'support', mfa: true, active: true, lastLogin: '2 hari lalu' },
    { name: 'Bagas Prakoso', email: 'bagas@estrada.test', role: 'sales', mfa: false, active: true, lastLogin: '9 hari lalu' }
  ];
  function seedFixed() {
    return SEED.map(function (s) {
      return { id: uid(), name: s.name, email: s.email, role: s.role, mfa: s.mfa, active: s.active, lastLogin: s.lastLogin };
    });
  }
  var stored = false;
  function load() {
    var done = false, ret = false;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) ret = parsed;
      }
    } catch (e) {}
    if (ret === false) {
      ret = seedFixed();
      try { localStorage.setItem(KEY, JSON.stringify(ret)); } catch (e) {}
    }
    done = true; stored = done;
    return ret;
  }
  function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
  var rows = load();
  var tab = 'users';
  var search = '';
  var searchFocus = false, searchSel = null;
  var handle = null;
  var uForm = null, uErr = '', uEditId = null;
  var rForm = null, rErr = '', rEditId = null, rOpen = {}, rFrom = null;
  function closeHandle(hd) { if (hd) { try { hd.close(); } catch (e) {} } }
  function roles() {
    try { return AP.loadAdminRoles() || []; } catch (e) { return []; }
  }
  function permSummaryFor(role) {
    try { return AP.adminPermSummary(AP.getAdminPerms(role)); } catch (e) { return { total: 0, screens: 0, count: 0 }; }
  }
  function roleCanSupport(id) {
    try { return AP.canOpenSupport(AP.getAdminPerms(id)); } catch (e) { return false; }
  }
  function roleLabel(id) {
    var rs = roles();
    for (var i = 0; i < rs.length; i++) if (rs[i].id === id) return rs[i].label;
    return id;
  }
  function roleHint(id) {
    var rs = roles();
    for (var i = 0; i < rs.length; i++) if (rs[i].id === id) return rs[i].hint || '';
    return '';
  }
  function isBuiltin(id) { try { return AP.isBuiltinRole(id); } catch (e) { return false; } }
  function inUse(id) { return rows.some(function (r) { return r.role === id; }); }
  function totalScreens() {
    var sums = (AP.ADMIN_RESOURCES || []).map(function (r) { return (r.actions || []).length; });
    var t = 0;
    sums.forEach(function (x) { t += x; });
    return t;
  }
  function screenSummary(id) {
    var s = permSummaryFor(id);
    return String(s.screens) + '/' + String(s.total || totalScreens());
  }
  function usersFiltered() {
    var q = search.toLowerCase();
    return rows.filter(function (u) {
      return !q || u.name.toLowerCase().indexOf(q) >= 0 || u.email.toLowerCase().indexOf(q) >= 0 || u.role.toLowerCase().indexOf(q) >= 0;
    });
  }
  function render() {
    var rlist = roles();
    var active = rows.filter(function (u) { return u.active; }).length;
    var noMfa = rows.filter(function (u) { return !u.mfa; }).length;
    var list = usersFiltered();
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:10px">
          <div>
            <h1 class="page-title">Pengguna Estrada</h1>
            <div class="page-sub">${active} akun aktif · ${rlist.length} peran internal${noMfa > 0 ? h` · <span style="color:var(--warn)">${noMfa} belum memasang MFA</span>` : ''}</div>
          </div>
          <button type="button" class="btn" data-action="create">${App.icon('Plus', 14)} ${tab === 'users' ? 'Tambah pengguna' : 'Tambah peran'}</button>
        </div>
      </div>
      ${noMfa > 0 ? h`<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:16px;background:var(--warn-dim);border:1px solid var(--border-dim);border-left:3px solid var(--warn);border-radius:var(--radius);padding:10px 13px">
        <span style="color:var(--warn);flex:none;margin-top:1px;display:inline-flex">${App.icon('ShieldAlert', 15)}</span>
        <div style="font-size:12px;line-height:1.5;color:var(--text-200)">${noMfa} dari ${rows.length} pengguna Estrada belum memasang MFA. MFA wajib untuk akun super_admin dan support — klik kolom MFA untuk menandai.</div>
      </div>` : ''}
      <div class="card p-0" style="overflow:hidden">
        <div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-dim);padding:0 8px">
          ${tab === 'users' ? h`<button type="button" style="padding:11px 14px;background:transparent;border:none;border-bottom:2px solid var(--cyan);color:var(--cyan);cursor:pointer;font-size:12.5px;font-weight:600;margin-bottom:-1px">Pengguna</button>` : h`<button type="button" class="u-tab" data-action="tab" data-tab="users" style="padding:11px 14px;background:transparent;border:none;border-bottom:2px solid transparent;color:var(--text-300);cursor:pointer;font-size:12.5px;font-weight:500">Pengguna</button>`}
          ${tab === 'roles' ? h`<button type="button" style="padding:11px 14px;background:transparent;border:none;border-bottom:2px solid var(--cyan);color:var(--cyan);cursor:pointer;font-size:12.5px;font-weight:600;margin-bottom:-1px">Peran &amp; Permission</button>` : h`<button type="button" class="u-tab" data-action="tab" data-tab="roles" style="padding:11px 14px;background:transparent;border:none;border-bottom:2px solid transparent;color:var(--text-300);cursor:pointer;font-size:12.5px;font-weight:500">Peran &amp; Permission</button>`}
          ${tab === 'users' ? h`<span style="margin-left:auto;font-size:11px;color:var(--text-300);padding-right:8px">${list.length} dari ${rows.length}</span>` : ''}
        </div>
        ${tab === 'users' ? h`
          <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:10px">
            <span style="position:relative;flex:1;max-width:340px;display:block">
              <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${App.icon('Search', 13)}</span>
              <input class="input" type="search" aria-label="Cari pengguna Estrada" data-field="search" placeholder="Cari nama, email, atau peran…" value="${search}" style="width:100%;padding-left:30px">
            </span>
          </div>
          <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
            <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>MFA</th><th>Status</th><th>Terakhir masuk</th><th style="text-align:right">Aksi</th></tr></thead>
            <tbody>
              ${list.length === 0 ? h`<tr><td colSpan="7" style="text-align:center;color:var(--text-300);padding:28px">Tidak ada pengguna yang cocok.</td></tr>` : ''}
              ${list.map(function (u) {
                return h`<tr${u.active ? '' : ' style="opacity:.55"'}>
                  <td style="font-weight:600;color:var(--text-100)">${u.name}</td>
                  <td class="mono" style="font-size:12px">${u.email}</td>
                  <td><span title="${roleHint(u.role)}" style="display:inline-block;font-size:11px;font-weight:600;font-family:var(--font-mono);color:var(--text-200);background:var(--bg-overlay);padding:2px 7px;border-radius:4px">${roleLabel(u.role)}</span></td>
                  <td><button type="button" title="Klik untuk ${u.mfa ? 'nonaktifkan' : 'aktifkan'} tanda MFA" data-action="toggle-mfa" data-id="${u.id}" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:${u.mfa ? 'var(--up)' : 'var(--down)'};background:none;border:none;font-family:inherit">${App.icon(u.mfa ? 'ShieldCheck' : 'ShieldAlert', 14)} ${u.mfa ? 'aktif' : 'belum'}</button></td>
                  <td><button type="button" title="Klik untuk ${u.active ? 'nonaktifkan' : 'aktifkan'} akun" data-action="toggle-active" data-id="${u.id}" style="cursor:pointer;background:none;border:none;font-family:inherit"><span class="badge ${u.active ? 'badge-up' : 'badge-critical'}" style="text-transform:none;letter-spacing:0">${u.active ? 'aktif' : 'nonaktif'}</span></button></td>
                  <td style="font-size:12px;color:var(--text-300)">${u.lastLogin}</td>
                  <td style="text-align:right;white-space:nowrap">
                    <button type="button" class="btn-sm-ghost" aria-label="Edit" data-action="edit-user" data-id="${u.id}">${App.icon('Edit2', 12)}</button>
                    <button type="button" class="btn-sm-ghost" aria-label="Hapus" style="color:var(--down)" data-action="del-user" data-id="${u.id}">${App.icon('Trash2', 12)}</button>
                  </td>
                </tr>`;
              })}
            </tbody>
          </table></div></div>
        ` : h`
          <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
            <thead><tr><th>Peran</th><th>Keterangan</th><th>Pengguna</th><th>Layar terbuka</th><th>Sesi dukungan</th><th style="text-align:right">Aksi</th></tr></thead>
            <tbody>
              ${rlist.map(function (role) {
                var hintText = role.hint || '—';
                var cnt = rows.filter(function (u) { return u.role === role.id; }).length;
                var disTitle = isBuiltin(role.id) ? 'Peran bawaan tidak bisa dihapus' : (cnt > 0 ? 'Ada ' + cnt + ' pengguna masih memakai peran ini' : '');
                return h`<tr>
                  <td><div style="display:flex;align-items:center;gap:7px"><span style="font-weight:600;color:var(--text-100)">${role.label}</span>${isBuiltin(role.id) ? '' : h`<span class="badge badge-cyan" style="font-size:9.5px">custom</span>`}</div></td>
                  <td style="font-size:12px;color:var(--text-300)">${hintText}</td>
                  <td class="mono" style="font-size:12px">${cnt}</td>
                  <td class="mono" style="font-size:12px">${screenSummary(role.id)}</td>
                  <td>${roleCanSupport(role.id) ? h`<span class="badge badge-critical" title="Peran ini bisa melihat data operasional pelanggan" style="cursor:help">boleh</span>` : h`<span class="badge badge-unknown">tidak</span>`}</td>
                  <td style="text-align:right;white-space:nowrap">
                    <button type="button" class="btn-sm-ghost" aria-label="Edit" data-action="edit-role" data-id="${role.id}">${App.icon('Edit2', 12)}</button>
                    <button type="button" class="btn-sm-ghost" aria-label="Hapus" style="color:var(--down)" data-action="del-role" data-id="${role.id}"${(isBuiltin(role.id) || cnt > 0) ? ' disabled title="' + disTitle + '"' : ''}>${App.icon('Trash2', 12)}</button>
                  </td>
                </tr>`;
              })}
            </tbody>
          </table></div></div>
          <div style="display:flex;gap:8px;align-items:flex-start;margin:13px 17px 17px;font-size:11.5px;line-height:1.55;color:var(--text-300)">
            ${App.icon('KeyRound', 13, { style: 'flex:none;margin-top:2px;color:var(--cyan)' })}
            <span>Peran dengan <b>support session boleh</b> bisa membuka sesi dukungan (Buka sesi) dan melihat data operasional pelanggan. Peran tanpa izin itu hanya bisa <b>Lihat</b> (read-only) atau tidak bisa masuk sama sekali.</span>
          </div>
        `}
      </div>
    </div>`);
    if (searchFocus) {
      var inp = el.querySelector('[data-field="search"]');
      if (inp) { inp.focus(); if (searchSel != null) { try { inp.setSelectionRange(searchSel, searchSel); } catch (e) {} } }
    }
  }
  function logAdmin(action, target, detail) {
    try { AUD.logAdmin({ action: action, target: target, detail: detail }); } catch (e) {}
  }
  function tick(checked) {
    return checked ? h`<span style="width:18px;height:18px;border-radius:5px;flex:none;background:var(--up);color:#06281a;display:inline-flex;align-items:center;justify-content:center">${App.icon('Check', 13)}</span>` : h`<span style="width:18px;height:18px;border-radius:5px;flex:none;border:1px solid var(--border-base);background:var(--bg-overlay);color:transparent;display:inline-flex;align-items:center;justify-content:center">${App.icon('Minus', 13)}</span>`;
  }
  function uBody() {
    var isNew = uEditId === null;
    var roleCan = false;
    try { roleCan = AP.canOpenSupport(AP.getAdminPerms(uForm.role)); } catch (e) { roleCan = false; }
    return h`<div style="display:grid;gap:13px">
      <div>
        <label style="display:block;font-size:11.5px;color:var(--text-300);margin-bottom:5px" for="eu-name">Nama <span style="color:var(--down)">*</span></label>
        <input id="eu-name" class="input" data-mfield="name" placeholder="mis. Rina Kusuma" style="width:100%" value="${uForm.name}">
      </div>
      <div>
        <label style="display:block;font-size:11.5px;color:var(--text-300);margin-bottom:5px" for="eu-email">Email <span style="color:var(--down)">*</span></label>
        <input id="eu-email" type="email" data-mfield="email" placeholder="nama@estrada.test" style="width:100%" value="${uForm.email}">
      </div>
      <div>
        <label style="display:block;font-size:11.5px;color:var(--text-300);margin-bottom:5px" for="eu-role">Peran internal <span style="color:var(--down)">*</span></label>
        <select id="eu-role" class="select" data-mfield="role" style="width:100%">
          ${roles().map(function (r) { return h`<option value="${r.id}"${r.id === uForm.role ? ' selected' : ''}>${r.label}</option>`; })}
        </select>
        <div style="font-size:11px;color:var(--text-300);margin-top:5px">${roleHint(uForm.role)}${roleCan ? h` <span style="color:var(--down)">· peran ini boleh membuka sesi dukungan</span>` : ''}</div>
      </div>
      <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">
        <input type="checkbox" data-mfield="mfa"${uForm.mfa ? ' checked' : ''} style="margin-top:2px;width:15px;height:15px">
        <span><span style="font-size:12.5px;color:var(--text-100);display:block">MFA TOTP terpasang</span><span style="font-size:11px;color:var(--text-300)">Wajib untuk super_admin dan support.</span></span>
      </label>
      <label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">
        <input type="checkbox" data-mfield="active"${uForm.active ? ' checked' : ''} style="margin-top:2px;width:15px;height:15px">
        <span><span style="font-size:12.5px;color:var(--text-100);display:block">Akun aktif</span><span style="font-size:11px;color:var(--text-300)">Akun non-aktif tidak bisa masuk ke Admin Console.</span></span>
      </label>
      ${uForm.mfa ? '' : h`<div style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;line-height:1.5;border-radius:var(--radius);padding:9px 11px;background:var(--warn-dim);color:#B45309"><span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('AlertTriangle', 13)}</span><span>Tanpa MFA, akun ini tidak bisa dipakai masuk ke Admin Console.</span></div>`}
      ${isNew ? h`<div style="font-size:11px;color:var(--text-300)">Pengguna baru diterima saat ia memasukkan kode undangan yang dikirim ke email ini — belum ada kata sandi.</div>` : ''}
      ${uErr ? h`<div style="font-size:11.5px;color:var(--down)">${uErr}</div>` : ''}
    </div>`;
  }
  function uFooter() {
    return h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="save">Simpan</button>`;
  }
  function openUser(id) {
    var u = null;
    if (id) rows.forEach(function (r) { if (r.id === id) u = r; });
    uEditId = id || null;
    uForm = u ? { name: u.name, email: u.email, role: u.role, mfa: !!u.mfa, active: !!u.active } : { name: '', email: '', role: 'support', mfa: false, active: true };
    uErr = '';
    handle = ui.modal.open({ title: id ? 'Ubah pengguna' : 'Tambah pengguna', body: uBody(), footer: uFooter(), width: 480, onClose: function () { handle = null; } });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle(handle);
      else if (act === 'save') {
        var name = String(uForm.name).trim(), email = String(uForm.email).trim();
        var norm = AUTH && AUTH.normalizeEmail ? AUTH.normalizeEmail(email) : email.toLowerCase();
        if (!name) { uErr = 'Nama wajib diisi.'; handle.setBody(uBody()); return; }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { uErr = 'Format email belum benar.'; handle.setBody(uBody()); return; }
        var dup = rows.some(function (r) {
          var rn = AUTH && AUTH.normalizeEmail ? AUTH.normalizeEmail(r.email) : r.email.toLowerCase();
          return r.id !== uEditId && rn === norm;
        });
        if (dup) { uErr = 'Email itu sudah terdaftar.'; handle.setBody(uBody()); return; }
        var roleLbl = roleLabel(uForm.role);
        var detail = roleLbl + ' · MFA ' + (uForm.mfa ? 'aktif' : 'belum') + ' · ' + (uForm.active ? 'aktif' : 'nonaktif');
        if (uEditId) {
          rows = rows.map(function (r) { return r.id === uEditId ? Object.assign({}, r, { name: name, email: email, role: uForm.role, mfa: !!uForm.mfa, active: !!uForm.active }) : r; });
          logAdmin('Ubah pengguna Estrada', email, detail);
        } else {
          rows = rows.concat({ id: uid(), name: name, email: email, role: uForm.role, mfa: !!uForm.mfa, active: !!uForm.active, lastLogin: 'belum pernah' });
          logAdmin('Tambah pengguna Estrada', email, detail);
        }
        save(rows);
        closeHandle(handle);
        render();
      }
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      if (k === 'mfa' || k === 'active') uForm[k] = t.checked;
      else uForm[k] = t.value;
      handle.setBody(uBody());
      var back = handle.el.querySelector('[data-mfield="' + k + '"]');
      if (back && back !== t) { back.focus(); try { if (back.setSelectionRange) back.setSelectionRange(back.value.length, back.value.length); } catch (e2) {} }
    });
  }
  function isOn(perms, rid, action) { try { return !!(perms && perms[rid] && perms[rid][action]); } catch (e) { return false; } }
  function rBody() {
    var isNew = rEditId === null;
    var lockedName = !!(rEditId && isBuiltin(rFrom));
    var canOpen = false;
    try { canOpen = AP.canOpenSupport(perms); } catch (e) { canOpen = false; }
    var groups = AP.ADMIN_RESOURCE_GROUPS || [];
    var resources = AP.ADMIN_RESOURCES || [];
    var perms = rForm.perms;
    var onCount = 0;
    (Object.keys(perms || {})).forEach(function (rid) { (Object.keys(perms[rid] || {})).forEach(function (a) { if (perms[rid][a]) onCount++; }); });
    var sum = { total: 0, screens: 0, count: 0 };
    try { sum = AP.adminPermSummary(perms); } catch (e) { sum = { total: 0, screens: 0, count: 0 }; }
    return h`<div style="display:grid;gap:13px">
      <div>
        <label style="display:block;font-size:11.5px;color:var(--text-300);margin-bottom:5px" for="er-label">Nama peran <span style="color:var(--down)">*</span></label>
        <input id="er-label" class="input" data-mfield="label" placeholder="mis. Auditor Eksternal" style="width:100%" value="${rForm.label}"${lockedName ? ' disabled' : ''}>
        ${lockedName ? h`<div style="font-size:11px;color:var(--text-300);margin-top:5px">Peran bawaan — namanya tetap, permission-nya boleh diubah.</div>` : ''}
      </div>
      <div>
        <label style="display:block;font-size:11.5px;color:var(--text-300);margin-bottom:5px" for="er-hint">Keterangan</label>
        <input id="er-hint" class="input" data-mfield="hint" placeholder="satu kalimat, muncul di daftar peran" style="width:100%" value="${rForm.hint}">
      </div>
      ${canOpen ? h`<div style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;line-height:1.5;border-radius:var(--radius);padding:9px 11px;background:var(--warn-dim);color:#B45309"><span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('AlertTriangle', 13)}</span><span>Peran ini bisa membuka sesi dukungan dan melihat data operasional pelanggan.</span></div>` : ''}
      <div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span style="font-size:11.5px;color:var(--text-300)">Permission layar</span>
          <span class="mono" style="font-size:11px;color:var(--text-300)">${sum.screens}/${sum.total} layar terbuka · ${onCount} izin</span>
          <span style="margin-left:auto;display:flex;gap:5px">
            <button type="button" class="btn-sm-ghost" data-m-action="open-all">Buka semua</button>
            <button type="button" class="btn-sm-ghost" data-m-action="close-all">Tutup semua</button>
          </span>
        </div>
        <div style="border:1px solid var(--border-dim);border-radius:var(--radius);max-height:312px;overflow-y:auto">
          ${groups.map(function (g) {
            var resIn = resources.filter(function (r) { return r.group === g; });
            var open = rOpen[g] !== false;
            return h`<div>
              <button type="button" data-m-action="toggle-group" data-g="${g}" aria-expanded="${open ? 'true' : 'false'}" style="width:100%;display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--bg-overlay);border:none;cursor:pointer;text-align:left;color:var(--text-100)">
                <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${open ? '▾' : '▸'}</span>
                <span style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text-300);flex:1">${g}</span>
              </button>
              ${open ? h`<div>${resIn.map(function (res) {
                var actions = res.actions || [];
                var onActs = actions.filter(function (a) { return isOn(perms, res.key, a); }).length;
                return h`<div style="padding:7px 12px 9px;border-top:1px solid var(--border-dim)">
                  <div style="display:flex;align-items:baseline;gap:8px">
                    <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${res.label}</span>
                    <span class="mono" style="font-size:10.5px;color:var(--text-300);margin-left:auto">${onActs}/${actions.length}</span>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px">
                    ${actions.map(function (a) {
                      var onA = isOn(perms, res.key, a);
                      return h`<button type="button" data-m-action="toggle-perm" data-rid="${res.key}" data-a="${a}" title="${a === 'open' ? 'Membuka sesi dukungan menampilkan data operasional pelanggan' : ''}" style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:999px;font-size:11px;cursor:pointer;color:${a === 'open' && !onA ? 'var(--warn)' : 'var(--text-200)'};background:var(--bg-overlay);border:1px solid var(--border-base)">${tick(onA)}<span>${AP.adminActionLabel(a)}</span></button>`;
                    })}
                  </div>
                </div>`;
              })}</div>` : ''}
            </div>`;
          })}
        </div>
      </div>
      ${rErr ? h`<div style="font-size:11.5px;color:var(--down)">${rErr}</div>` : ''}
    </div>`;
  }
  function rFooter() {
    return h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="save">Simpan peran</button>`;
  }
  function openRole(id) {
    var role = null;
    if (id) roles().forEach(function (r) { if (r.id === id) role = r; });
    rEditId = id || null;
    rFrom = id || null;
    rOpen = {};
    var basePerms = {};
    if (role) { try { basePerms = AP.getAdminPerms(role.id) || {}; } catch (e) { basePerms = {}; } }
    rForm = { label: role ? role.label : '', hint: role ? (role.hint || '') : '', perms: JSON.parse(JSON.stringify(basePerms || {})) };
    rErr = '';
    handle = ui.modal.open({ title: id ? 'Ubah peran' : 'Tambah peran', body: rBody(), footer: rFooter(), width: 560, onClose: function () { handle = null; } });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle(handle);
      else if (act === 'toggle-group') {
        var g = b.getAttribute('data-g');
        rOpen[g] = rOpen[g] === false ? true : false;
        handle.setBody(rBody());
      } else if (act === 'toggle-perm') {
        var rid = b.getAttribute('data-rid'), a = b.getAttribute('data-a');
        if (!rForm.perms[rid]) rForm.perms[rid] = {};
        rForm.perms[rid][a] = !rForm.perms[rid][a];
        handle.setBody(rBody());
      } else if (act === 'open-all' || act === 'close-all') {
        var on = act === 'open-all';
        var all = {};
        (AP.ADMIN_RESOURCES || []).forEach(function (r) {
          all[r.key] = {};
          (r.actions || []).forEach(function (a) { all[r.key][a] = on; });
        });
        rForm.perms = all;
        handle.setBody(rBody());
      } else if (act === 'save') {
        var label = String(rForm.label).trim();
        if (!label) { rErr = 'Nama peran wajib diisi.'; handle.setBody(rBody()); return; }
        var dup = roles().some(function (r) { return r.id !== rEditId && r.label.toLowerCase() === label.toLowerCase(); });
        if (dup) { rErr = 'Peran dengan nama itu sudah ada.'; handle.setBody(rBody()); return; }
        var rid2 = rEditId || AP.roleIdFrom(label);
        AP.saveAdminRole(rid2, { label: label, hint: String(rForm.hint).trim(), perms: rForm.perms });
        var sum = { total: 0, screens: 0, count: 0 };
        try { sum = AP.adminPermSummary(rForm.perms); } catch (e) {}
        var onCount = 0;
        (Object.keys(rForm.perms || {})).forEach(function (k) { (Object.keys(rForm.perms[k] || {})).forEach(function (a) { if (rForm.perms[k][a]) onCount++; }); });
        var detail = onCount + ' izin · ' + sum.screens + '/' + sum.total + ' layar';
        try { if (AP.canOpenSupport(rForm.perms)) detail += ' · boleh buka sesi dukungan'; } catch (e) {}
        logAdmin(rEditId ? 'Ubah peran internal' : 'Tambah peran internal', label, detail);
        closeHandle(handle);
        render();
      }
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      rForm[k] = t.value;
      var back = handle.el.querySelector('[data-mfield="' + k + '"]');
      if (back && back !== t) { back.focus(); try { back.setSelectionRange(back.value.length, back.value.length); } catch (e2) {} }
    });
  }
  function findRow(id) {
    var f = null;
    rows.forEach(function (r) { if (r.id === id) f = r; });
    return f;
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action'), id = b.getAttribute('data-id');
    if (act === 'tab') { tab = b.getAttribute('data-tab'); render(); return; }
    if (act === 'create') { if (tab === 'users') openUser(null); else openRole(null); return; }
    if (act === 'edit-user') { openUser(id); return; }
    if (act === 'edit-role') { openRole(id); return; }
    if (act === 'toggle-mfa') {
      rows = rows.map(function (r) { return r.id === id ? Object.assign({}, r, { mfa: !r.mfa }) : r; });
      save(rows);
      var u1 = findRow(id);
      if (u1) logAdmin(u1.mfa ? 'Aktifkan MFA' : 'Nonaktifkan MFA', u1.email, roleLabel(u1.role));
      render();
      return;
    }
    if (act === 'toggle-active') {
      rows = rows.map(function (r) { return r.id === id ? Object.assign({}, r, { active: !r.active }) : r; });
      save(rows);
      var u2 = findRow(id);
      if (u2) logAdmin(u2.active ? 'Aktifkan akun' : 'Nonaktifkan akun', u2.email, roleLabel(u2.role));
      render();
      return;
    }
    if (act === 'del-user') {
      var target = findRow(id);
      if (!target) return;
      var tname = target.name, temail = target.email;
      handle = ui.modal.open({ title: 'Hapus pengguna?', body: h`<p style="font-size:13px;line-height:1.55;color:var(--text-200);margin:0"><b>${tname}</b> (${temail}) akan kehilangan akses ke Admin Console. Pengguna ini tidak bisa masuk lagi.</p>`, footer: h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="confirm-delete" style="background:var(--down)">Hapus</button>`, width: 420, onClose: function () { handle = null; } });
      handle.el.addEventListener('click', function (ev) {
        var mb = ev.target.closest ? ev.target.closest('[data-m-action]') : null;
        if (!mb) return;
        if (mb.getAttribute('data-m-action') === 'cancel') closeHandle(handle);
        else if (mb.getAttribute('data-m-action') === 'confirm-delete') {
          rows = rows.filter(function (r) { return r.id !== id; });
          save(rows);
          logAdmin('Hapus pengguna Estrada', temail, tname);
          closeHandle(handle);
          render();
        }
      });
      return;
    }
    if (act === 'del-role') {
      var rlist = roles(), role = null;
      rlist.forEach(function (r) { if (r.id === id) role = r; });
      if (!role) return;
      var lbl = role.label;
      handle = ui.modal.open({ title: 'Hapus peran?', body: h`<p style="font-size:13px;line-height:1.55;color:var(--text-200);margin:0">Peran <b>${lbl}</b> akan dihapus beserta seluruh permission-nya. Pengguna yang masih memakai peran ini harus dipindah lebih dulu.</p>`, footer: h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="confirm-delete" style="background:var(--down)">Hapus</button>`, width: 420, onClose: function () { handle = null; } });
      handle.el.addEventListener('click', function (ev) {
        var mb = ev.target.closest ? ev.target.closest('[data-m-action]') : null;
        if (!mb) return;
        if (mb.getAttribute('data-m-action') === 'cancel') closeHandle(handle);
        else if (mb.getAttribute('data-m-action') === 'confirm-delete') {
          AP.removeAdminRole(id);
          logAdmin('Hapus peran internal', lbl, 'Peran dihapus beserta permission-nya');
          closeHandle(handle);
          render();
        }
      });
    }
  }
  function onInput(e) {
    var t = e.target.closest ? e.target.closest('[data-field="search"]') : null;
    if (!t) return;
    search = t.value;
    searchFocus = document.activeElement === t;
    try { searchSel = t.selectionStart; } catch (e2) {}
    render();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    closeHandle(handle);
  };
});
