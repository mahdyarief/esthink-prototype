// Users & Roles (navId: users) — port of HEAD:src/screens/UsersRoles.jsx to native HTML.
// Libs: lib/api.js (Users, Roles, nextCode, listTenants), lib/format.js (fmtDateTime),
// lib/groups.js (loadGroups, flattenTree, loadAssignments, setAssignment),
// lib/permissions.js (RESOURCES, ACTIONS, actionLabel, getRolePerms, setRolePerms,
// renameRolePerms, permSummary, defaultPermsFor, resourcesForMenus, permsFromEsthinkPreset,
// ESTHINK_ROLE_PRESETS), lib/shell.js (productLicensed), lib/esthinkData.js (OUTLETS).
// Focus trap / Escape / backdrop for the modals are provided by App.ui.modal.
App.page('users', async function (el, ctx) {
  'use strict';
  var h = App.h;
  var API = null, FMT = null, GRP = null, PERM = null, SHELL = null, ED = null;
  try {
    API = await App.lib('lib/api.js');
    FMT = await App.lib('lib/format.js');
    GRP = await App.lib('lib/groups.js');
    PERM = await App.lib('lib/permissions.js');
    SHELL = await App.lib('lib/shell.js');
    ED = await App.lib('lib/esthinkData.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var tenantId = ctx.tenantId || null;
  var st0 = ctx.state || {};
  var isAdmin = (st0.role === 'super_admin');
  var pack = st0.entitled != null ? st0.entitled : (st0.allowed != null ? st0.allowed : null);
  var hasEsopt = SHELL.productLicensed(pack, 'esopt');
  var hasEsthink = SHELL.productLicensed(pack, 'esthink');
  var visibleResources = PERM.resourcesForMenus(pack);
  var visibleGroups = [];
  visibleResources.forEach(function (r) { if (visibleGroups.indexOf(r.group) === -1) visibleGroups.push(r.group); });
  var OUTLETS = ED.OUTLETS || [];

  var ACTION_HINT = {
    view: 'Melihat / membaca data pada menu ini',
    create: 'Menambah / membuat data baru',
    edit: 'Mengubah / memperbarui data',
    delete: 'Menghapus data',
    export: 'Mengunduh / ekspor data (CSV/Excel/PDF)',
  };
  var roleColor = {
    'Super Admin': 'var(--down)', 'NOC Operator': 'var(--warn)',
    'Network Admin': 'var(--cyan)', 'Fleet Operator': 'var(--up)',
    'CFO Viewer': 'var(--cyan)', 'Viewer': 'var(--text-300)', 'API': 'var(--text-300)',
  };
  var SITE_OPTIONS = ['All Sites', 'Jakarta Pusat', 'Surabaya', 'Bandung', 'Makassar', 'Pontianak'];
  var ALL_OUTLETS = 'all';
  function outletIdsOf(v) { return (!v || v === ALL_OUTLETS) ? [] : String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function outletLabel(v) {
    if (!v || v === ALL_OUTLETS) return 'Semua outlet';
    var names = outletIdsOf(v).map(function (id) {
      var o = OUTLETS.filter(function (x) { return x.id === id; })[0];
      return o ? o.name : null;
    }).filter(Boolean);
    return names.length ? names.join(', ') : '—';
  }
  function userFromDB(u) { var o = Object.assign({}, u); o._uuid = u.id; o.id = u.code; o.last = FMT.fmtDateTime(u.last_login); return o; }
  function roleFromDB(r) { return { _uuid: r.id, role: r.name, desc: r.description, users: r.user_count, color: r.color }; }
  function cloneP(p) { return JSON.parse(JSON.stringify(p)); }
  function triCheck(stateName, label, action, dataAttrs) {
    var inner = stateName === 'on' ? icon('Check', 13) : stateName === 'mixed' ? icon('Minus', 13) : '';
    return h`<span role="checkbox" aria-checked="${stateName === 'mixed' ? 'mixed' : stateName === 'on'}" aria-label="${label}" tabindex="0" data-action="${action}" ${App.raw(dataAttrs || '')} style="width:18px;height:18px;border-radius:5px;cursor:pointer;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;background:${stateName === 'off' ? 'transparent' : 'var(--up)'};border:1.5px solid ${stateName === 'off' ? 'var(--border-bright)' : 'var(--up)'};color:#fff;transition:all var(--t-fast)">${inner}</span>`;
  }

  var st = {
    users: null, roles: null, err: null,
    search: '', companyFilter: '', tenants: [],
    tab: (ctx.params && ctx.params._tab) || 'users',
    busy: false, disposed: false,
    managedGroups: [], userGroupMap: {},
  };
  var ugrp = function (u) {
    var v = st.userGroupMap ? st.userGroupMap[u.id] : null;
    return v != null ? v : (u.group != null ? u.group : null);
  };
  // Modal state is kept outside render() because App.ui.modal owns its DOM.
  var userModal = { handle: null, editing: null, form: null, formErr: '', showPw: false };
  var roleModal = { handle: null, editId: null, form: null, initColor: '#00CFFF', initName: '', permMatrix: {}, expanded: {} };

  function load() {
    if (!tenantId && !isAdmin) return;
    if (isAdmin) {
      API.listTenants().then(async function (tnts) {
        if (st.disposed) return;
        st.tenants = tnts || [];
        var perTenant = await Promise.all((tnts || []).map(async function (t) {
          var us = await API.Users.list(t.id).then(function (d) {
            return (d || []).map(function (u) { var o = userFromDB(u); o._company = t.name; o._tenantId = t.id; return o; });
          }).catch(function () { return []; });
          var rs = await API.Roles.list(t.id).then(function (d) {
            return (d || []).map(function (r) { var o = roleFromDB(r); o._tenantId = t.id; return o; });
          }).catch(function () { return []; });
          return { users: us, roles: rs };
        }));
        if (st.disposed) return;
        st.users = [];
        st.roles = [];
        perTenant.forEach(function (x) { st.users = st.users.concat(x.users); st.roles = st.roles.concat(x.roles); });
        render();
      }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
    } else {
      API.Users.list(tenantId).then(function (d) { if (!st.disposed) { st.users = (d || []).map(userFromDB); render(); } }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
      API.Roles.list(tenantId).then(function (d) { if (!st.disposed) { st.roles = (d || []).map(roleFromDB); render(); } }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
    }
  }
  try { st.managedGroups = GRP.loadGroups(tenantId) || []; } catch (e) { st.managedGroups = []; }
  try { st.userGroupMap = GRP.loadAssignments(tenantId, 'user') || {}; } catch (e) { st.userGroupMap = {}; }
  load();

  function formGroupsOf(form) {
    if (isAdmin) {
      try { return GRP.loadGroups(form.company || tenantId) || []; } catch (e) { return []; }
    }
    return st.managedGroups;
  }

  function render() {
    if (st.disposed) return;
    var userRows = st.users || [];
    var roleRows = st.roles || [];
    var colCount = 8 + (isAdmin ? 1 : 0) + (hasEsopt ? 1 : 0) + (hasEsthink ? 1 : 0);
    var companies = [];
    if (isAdmin) {
      userRows.forEach(function (u) { if (u._company && companies.indexOf(u._company) === -1) companies.push(u._company); });
      companies.sort();
    }
    var q = st.search.toLowerCase();
    var filtered = userRows.filter(function (u) {
      if (st.companyFilter && u._company !== st.companyFilter) return false;
      if (!q) return true;
      return String(u.name || '').toLowerCase().indexOf(q) !== -1
        || String(u.email || '').toLowerCase().indexOf(q) !== -1
        || String(u.role || '').toLowerCase().indexOf(q) !== -1
        || String(u._company || '').toLowerCase().indexOf(q) !== -1;
    });
    var kpis = [
      { label: 'Total Pengguna', val: userRows.length, c: 'c-cyan', color: 'var(--cyan)' },
      { label: 'Aktif', val: userRows.filter(function (u) { return u.status === 'active'; }).length, c: 'c-up', color: 'var(--up)' },
      { label: 'MFA Aktif', val: userRows.filter(function (u) { return u.mfa; }).length, c: 'c-up', color: 'var(--up)' },
      { label: 'Non-aktif', val: userRows.filter(function (u) { return u.status === 'inactive'; }).length, c: 'c-warn', color: 'var(--warn)' },
    ];
    var tabBtn = function (v, l) {
      var on = st.tab === v;
      return h`<button type="button" data-action="tab" data-tab="${v}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);transition:all var(--t-fast);margin-bottom:-1px">${l}</button>`;
    };
    var body;
    if (st.tab === 'users') {
      var urows;
      if (st.users === null) {
        urows = h`<tr><td colspan="${colCount}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
      } else if (filtered.length === 0) {
        urows = h`<tr><td colspan="${colCount}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada pengguna</td></tr>`;
      } else {
        urows = filtered.map(function (u) {
          var g = ugrp(u);
          return h`<tr>
            <td><span class="dot ${u.status === 'active' ? 'up' : 'warn'}" style="margin-left:6px"></span></td>
            ${isAdmin ? h`<td><span class="badge badge-cyan" style="font-size:9.5px">${u._company || '—'}</span></td>` : ''}
            <td>
              <div style="font-weight:500;color:var(--text-100)">${u.name}</div>
              <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${u.id}</div>
            </td>
            <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${u.email}</td>
            <td><span style="font-size:11px;font-weight:600;font-family:var(--font-mono);color:${roleColor[u.role] || 'var(--text-200)'};background:var(--bg-overlay);padding:2px 7px;border-radius:4px">${u.role}</span></td>
            ${hasEsopt ? h`<td style="font-size:12px;color:var(--text-200)">${u.site || ''}</td>` : ''}
            ${hasEsthink ? h`<td style="font-size:12px;color:${(!u.outlets || u.outlets === ALL_OUTLETS) ? 'var(--text-300)' : 'var(--text-200)'}">${outletLabel(u.outlets)}</td>` : ''}
            <td>${g ? h`<span style="font-size:12px;color:var(--text-200)">${g}</span>` : h`<span style="color:var(--text-300);font-size:11px">—</span>`}</td>
            <td>${u.mfa ? h`<span class="badge badge-up">ON</span>` : h`<span class="badge badge-warn">OFF</span>`}</td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${u.last || ''}</td>
            <td>
              <div style="display:flex;gap:4px">
                <button type="button" class="btn-sm-ghost" aria-label="Edit" data-action="edit-user" data-uuid="${u._uuid}">${icon('Edit2', 11)}</button>
                <button type="button" class="btn-sm-ghost" aria-label="Hapus" style="color:var(--down)" data-action="delete-user" data-uuid="${u._uuid}">${icon('Trash2', 11)}</button>
              </div>
            </td>
          </tr>`;
        });
      }
      body = h`<div style="overflow-x:auto">
        <div class="table-container"><table class="table dtable">
          <thead><tr>
            <th>Status</th>${isAdmin ? h`<th>Company</th>` : ''}<th>Nama</th><th>Email / Username</th><th>Role</th>
            ${hasEsopt ? h`<th>Site</th>` : ''}${hasEsthink ? h`<th>Outlet</th>` : ''}<th>Grup</th><th>MFA</th><th>Login Terakhir</th><th>Aksi</th>
          </tr></thead>
          <tbody>${urows}</tbody>
        </table></div>
      </div>`;
    } else {
      var roleBlocks;
      if (st.roles === null) {
        roleBlocks = h`<div style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</div>`;
      } else if (roleRows.length === 0) {
        roleBlocks = h`<div style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada role</div>`;
      } else {
        roleBlocks = roleRows.map(function (r) {
          var sum = PERM.permSummary(PERM.getRolePerms(tenantId, r.role));
          return h`<div style="display:flex;align-items:center;gap:14px;padding:12px 16px;background:var(--bg-overlay);border-radius:6px;border:1px solid var(--border-dim)">
            <span style="color:${r.color || 'var(--text-300)'};flex-shrink:0;display:inline-flex">${icon('Shield', 18)}</span>
            <div style="flex:1">
              <div style="font-size:13px;font-weight:600;color:${r.color || 'inherit'};margin-bottom:3px">${r.role}</div>
              <div style="font-size:11.5px;color:var(--text-300)">${r.desc || ''}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:3px;font-family:var(--font-mono)">🔑 ${sum.count} izin · ${sum.resources} menu dapat dilihat</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:18px;font-weight:700;color:var(--text-100)">${r.users != null ? r.users : 0}</div>
              <div style="font-size:10px;color:var(--text-300)">pengguna</div>
            </div>
            <button type="button" class="btn-sm-outline" data-action="edit-role" data-uuid="${r._uuid}">${icon('Edit2', 11)} Edit &amp; Permission</button>
          </div>`;
        });
      }
      body = h`<div style="padding:16px;display:grid;gap:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:11.5px;color:var(--text-300)">${roleRows.length} role · RBAC — atur permission per role</span>
          <button type="button" class="btn-sm-primary" data-action="add-role">${icon('Plus', 12)} Tambah Role</button>
        </div>
        ${roleBlocks}
      </div>`;
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Users &amp; Roles</h1>
          <div class="page-sub">${userRows.filter(function (u) { return u.status === 'active'; }).length} pengguna aktif${isAdmin ? ' · ' + companies.length + ' company (lintas tenant)' : ' · ' + roleRows.length + ' role terdefinisi'}</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="add-user">${icon('Plus', 13)} Tambah Pengguna</button>
      </div>
      <div class="g4 mb-4">
        ${kpis.map(function (k) {
          return h`<div class="kpi ${k.c}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            ${icon('Users', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-dim);padding:0 16px">
          ${isAdmin ? tabBtn('users', 'Pengguna') : [tabBtn('users', 'Pengguna'), tabBtn('roles', 'Role & Permissions')]}
          ${st.tab === 'users' ? h`<div style="margin-left:auto;display:flex;align-items:center;gap:8px;padding:8px 0">
            ${isAdmin ? h`<select class="select w-full" aria-label="Filter company" data-user-company-filter style="font-size:11.5px;padding:5px 8px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);color:var(--text-100);cursor:pointer">
              <option value="">Semua Company</option>
              ${companies.map(function (c) { return h`<option value="${c}" ${st.companyFilter === c ? h`selected` : ''}>${c}</option>`; })}
            </select>` : ''}
            <div style="position:relative">
              <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${icon('Search', 12)}</span>
              <input class="input" aria-label="Cari pengguna" style="padding-left:28px;width:220px;font-size:11.5px" placeholder="Cari nama, email, role..." data-user-search value="${st.search}" />
            </div>
          </div>` : ''}
        </div>
        ${body}
      </div>
    </div>`);
  }

  function findUser(uuid) { return (st.users || []).filter(function (u) { return String(u._uuid) === String(uuid); })[0] || null; }
  function findRole(uuid) { return (st.roles || []).filter(function (r) { return String(r._uuid) === String(uuid); })[0] || null; }

  // ---------- User modal ----------
  function userModalBody() {
    var form = userModal.form;
    var editing = userModal.editing;
    var roleRows = st.roles || [];
    var formGroups = formGroupsOf(form);
    var rolesForForm = roleRows.filter(function (r) { return !isAdmin || r._tenantId === (form.company || tenantId); });
    var ids = outletIdsOf(form.outlets);
    var showPw = userModal.showPw;
    var lbl = 'font-size:11.5px;color:var(--text-300);margin-bottom:5px';
    return h`<div style="display:flex;flex-direction:column;gap:12px">
      ${isAdmin ? h`<div>
        <div style="${lbl}">Company (tenant tujuan)</div>
        <select class="select w-full" aria-label="Company" style="width:100%" data-field="company">
          ${(st.tenants || []).map(function (t) { return h`<option value="${t.id}" ${form.company === t.id ? h`selected` : ''}>${t.name}</option>`; })}
        </select>
      </div>` : ''}
      <div>
        <div style="${lbl}">Nama Lengkap</div>
        <input class="input" type="text" aria-label="Nama Lengkap" placeholder="Ahmad Wijaya" style="width:100%" data-field="name" value="${form.name || ''}" />
      </div>
      <div>
        <div style="${lbl}">Email</div>
        <input class="input" type="email" aria-label="Email" placeholder="user@lintastol" style="width:100%" data-field="email" value="${form.email || ''}" />
      </div>
      <div>
        <div style="${lbl}">${editing ? 'Kata Sandi Baru' : 'Kata Sandi'}${editing ? h`<span style="font-weight:400"> · kosongkan bila tidak diubah</span>` : ''}</div>
        <div style="position:relative">
          <input class="input" type="${showPw ? 'text' : 'password'}" aria-label="Kata Sandi" placeholder="Min. 8 karakter" autocomplete="new-password" style="width:100%;padding-right:34px" data-field="password" value="${form.password || ''}" />
          <button type="button" aria-label="${showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}" data-action="toggle-pw" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:var(--text-300);padding:2px;display:flex">${icon(showPw ? 'EyeOff' : 'Eye', 14)}</button>
        </div>
      </div>
      <div>
        <div style="${lbl}">Konfirmasi Kata Sandi</div>
        <input class="input" type="${showPw ? 'text' : 'password'}" aria-label="Konfirmasi Kata Sandi" placeholder="Ulangi kata sandi" autocomplete="new-password" style="width:100%" data-field="password2" value="${form.password2 || ''}" />
      </div>
      <div>
        <div style="${lbl}">Role</div>
        <select class="select w-full" aria-label="Role" style="width:100%" data-field="role">
          ${rolesForForm.map(function (r) { return h`<option value="${r.role}" ${form.role === r.role ? h`selected` : ''}>${r.role}</option>`; })}
        </select>
      </div>
      ${hasEsopt ? h`<div>
        <div style="${lbl}">Site${hasEsthink ? ' · ESOPT' : ''}</div>
        <select class="select w-full" aria-label="Site" style="width:100%" data-field="site">
          ${SITE_OPTIONS.map(function (s) { return h`<option value="${s}" ${form.site === s ? h`selected` : ''}>${s}</option>`; })}
        </select>
      </div>` : ''}
      ${hasEsthink ? h`<div>
        <div style="${lbl}">Cakupan Outlet${hasEsopt ? ' · ESTHINK' : ''}</div>
        <select class="select w-full" aria-label="Cakupan Outlet" style="width:100%" data-field="outletsMode">
          <option value="all" ${form.outlets === ALL_OUTLETS ? h`selected` : ''}>Semua outlet</option>
          <option value="pick" ${form.outlets !== ALL_OUTLETS ? h`selected` : ''}>Outlet tertentu…</option>
        </select>
        ${form.outlets !== ALL_OUTLETS ? h`<div style="margin-top:8px;max-height:132px;overflow-y:auto;border:1px solid var(--border-dim);border-radius:6px;padding:6px 8px">
          ${OUTLETS.map(function (o) {
            var on = ids.indexOf(o.id) !== -1;
            return h`<label style="display:flex;align-items:center;gap:8px;padding:3px 0;font-size:12px;cursor:pointer">
              <input class="input" type="checkbox" data-outlet="${o.id}" ${on ? h`checked` : ''} style="width:auto" />
              <span style="color:var(--text-200)">${o.name}</span>
              <span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${o.code}</span>
            </label>`;
          })}
          ${ids.length === 0 ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:4px">Belum ada outlet dipilih — pengguna tidak akan melihat data apa pun.</div>` : ''}
        </div>` : ''}
      </div>` : ''}
      <div>
        <div style="${lbl}">Grup</div>
        <select class="select w-full" aria-label="Grup" style="width:100%" data-field="group">
          <option value="">— Tanpa grup —</option>
          ${GRP.flattenTree(formGroups).map(function (g) { return h`<option value="${g.name}" ${form.group === g.name ? h`selected` : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}
          ${form.group && !formGroups.some(function (g) { return g.name === form.group; }) ? h`<option value="${form.group}" selected>${form.group}</option>` : ''}
        </select>
        ${formGroups.length === 0 ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Belum ada grup — buat dulu di Settings ▸ Grouping Setting.</div>` : ''}
      </div>
      ${editing ? h`<div>
        <div style="${lbl}">Status</div>
        <select class="select w-full" aria-label="Status" style="width:100%" data-field="status">
          <option value="active" ${form.status === 'active' ? h`selected` : ''}>active</option>
          <option value="inactive" ${form.status === 'inactive' ? h`selected` : ''}>inactive</option>
        </select>
      </div>
      <div>
        <div style="${lbl}">MFA</div>
        <select class="select w-full" aria-label="MFA" style="width:100%" data-field="mfa">
          <option value="on" ${form.mfa ? h`selected` : ''}>ON</option>
          <option value="off" ${!form.mfa ? h`selected` : ''}>OFF</option>
        </select>
      </div>` : ''}
    </div>
    ${userModal.formErr ? h`<div role="alert" style="font-size:11.5px;color:var(--down);line-height:1.5;margin-top:10px">⚠ ${userModal.formErr}</div>` : ''}`;
  }
  function refreshUserModal() {
    if (!userModal.handle || !userModal.form) return;
    var active = document.activeElement;
    var key = active && active.getAttribute ? (active.getAttribute('data-field') || '') : '';
    userModal.handle.setBody(userModalBody());
    if (userModal.handle.el && key) {
      var next = userModal.handle.el.querySelector('[data-field="' + key + '"]');
      if (next && next.focus) {
        try { next.focus(); if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length); } catch (e) {}
      }
    }
  }
  function setUserField(k, v) {
    userModal.form = Object.assign({}, userModal.form, { [k]: v });
    refreshUserModal();
  }
  function closeUserModal() {
    if (userModal.handle) { var m = userModal.handle; userModal.handle = null; try { m.close(); } catch (e) {} }
  }
  var reopenUser = false;
  function openUserModal() {
    userModal.handle = App.ui.modal.open({
      title: userModal.editing ? 'Edit Pengguna' : 'Tambah Pengguna Baru',
      width: 420,
      body: userModalBody(),
      footer: h`<button type="button" class="btn-sm-outline" data-user-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-user-action="save" ${st.busy ? h`disabled` : ''}>Simpan</button>`,
      onClose: function () { userModal.handle = null; if (!reopenUser && !st.disposed) { userModal.editing = null; userModal.form = null; userModal.formErr = ''; } },
    });
    if (userModal.handle.el) {
      userModal.handle.el.addEventListener('click', onUserModalClick);
      userModal.handle.el.addEventListener('input', onUserModalInput);
      userModal.handle.el.addEventListener('change', onUserModalChange);
    }
  }
  function openCreateUser() {
    var co = isAdmin ? ((st.tenants[0] && st.tenants[0].id) != null ? st.tenants[0].id : tenantId) : tenantId;
    var firstRole = ((st.roles || []).filter(function (r) { return !isAdmin || r._tenantId === co; })[0] || {}).role || '';
    userModal.editing = null;
    userModal.formErr = '';
    userModal.showPw = false;
    userModal.form = { name: '', email: '', role: firstRole, site: 'All Sites', outlets: ALL_OUTLETS, status: 'active', mfa: false, group: '', company: co, password: '', password2: '' };
    reopenUser = true; closeUserModal(); reopenUser = false;
    openUserModal();
  }
  function openEditUser(u) {
    userModal.editing = u;
    userModal.formErr = '';
    userModal.showPw = false;
    userModal.form = { name: u.name, email: u.email, role: u.role, site: u.site || 'All Sites', outlets: u.outlets || ALL_OUTLETS, status: u.status, mfa: !!u.mfa, group: ugrp(u) || '', company: u._tenantId || tenantId, password: '', password2: '' };
    reopenUser = true; closeUserModal(); reopenUser = false;
    openUserModal();
  }
  async function submitUser() {
    if (st.busy || !userModal.form) return;
    var form = userModal.form;
    var editing = userModal.editing;
    if (!String(form.name || '').trim() || !String(form.email || '').trim()) return;
    if (isAdmin && !form.company) { userModal.formErr = 'Pilih company tujuan lebih dulu.'; refreshUserModal(); return; }
    var pw = form.password || '', pw2 = form.password2 || '';
    if (!editing || pw || pw2) {
      if (pw.length < 8) { userModal.formErr = 'Kata sandi minimal 8 karakter.'; refreshUserModal(); return; }
      if (pw !== pw2) { userModal.formErr = 'Konfirmasi kata sandi tidak cocok.'; refreshUserModal(); return; }
    }
    userModal.formErr = '';
    st.busy = true;
    refreshUserModal();
    var targetTid = (isAdmin && form.company) ? form.company : tenantId;
    try {
      if (editing) {
        var patch = { name: form.name, email: form.email, role: form.role, site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS, status: form.status, mfa: !!form.mfa };
        if (isAdmin) patch.tenant_id = targetTid;
        await API.Users.update(editing._uuid, patch);
        var m = GRP.setAssignment(targetTid, 'user', editing.id, form.group || null);
        if (targetTid === tenantId) st.userGroupMap = Object.assign({}, m);
      } else {
        var code = await API.nextCode(targetTid, 'app_users', 'USR');
        await API.Users.create(targetTid, { code: code, name: form.name, email: form.email, role: form.role, site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS, status: 'active', mfa: false });
        var m2 = GRP.setAssignment(targetTid, 'user', code, form.group || null);
        if (targetTid === tenantId) st.userGroupMap = Object.assign({}, m2);
      }
      st.busy = false;
      userModal.form = null; userModal.editing = null;
      closeUserModal();
      load();
    } catch (e) {
      st.busy = false;
      st.err = e && e.message ? e.message : String(e);
      if (!st.disposed) render();
      refreshUserModal();
    }
  }
  function onUserModalInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-field');
    if (!f || f === 'company' || f === 'role' || f === 'site' || f === 'outletsMode' || f === 'group' || f === 'status' || f === 'mfa') return;
    var patch = {}; patch[f] = t.value; setUserField(f, t.value);
  }
  function onUserModalChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-field');
    if (f === 'company') {
      var co = t.value;
      var first = ((st.roles || []).filter(function (r) { return r._tenantId === co; })[0] || {}).role || '';
      userModal.form = Object.assign({}, userModal.form, { company: co, role: first, group: '' });
      refreshUserModal(); return;
    }
    if (f === 'role' || f === 'site' || f === 'group' || f === 'status') { setUserField(f, t.value); return; }
    if (f === 'outletsMode') { setUserField('outlets', t.value === 'all' ? ALL_OUTLETS : ''); return; }
    if (f === 'mfa') { setUserField('mfa', t.value === 'on'); return; }
    var oid = t.getAttribute('data-outlet');
    if (oid) {
      var cur = outletIdsOf(userModal.form.outlets);
      var idx = cur.indexOf(oid);
      var nx = idx === -1 ? cur.concat([oid]) : cur.filter(function (x) { return x !== oid; });
      setUserField('outlets', nx.join(','));
    }
  }
  function onUserModalClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var pw = t.closest('[data-action="toggle-pw"]');
    if (pw) { userModal.showPw = !userModal.showPw; refreshUserModal(); return; }
    var act = t.closest('[data-user-action]');
    if (act) {
      var a = act.getAttribute('data-user-action');
      if (a === 'cancel') closeUserModal();
      else if (a === 'save') submitUser();
    }
  }

  // ---------- Role modal ----------
  function roleModalBody() {
    var form = roleModal.form;
    var lbl = 'display:block;font-size:11px;color:var(--text-300);margin-bottom:5px';
    var blocks = visibleGroups.map(function (group) {
      var rows = visibleResources.filter(function (r) { return r.group === group; }).map(function (res) {
        var rowM = roleModal.permMatrix[res.key] || {};
        var onN = res.actions.filter(function (a) { return rowM[a]; }).length;
        var stateName = onN === 0 ? 'off' : onN === res.actions.length ? 'on' : 'mixed';
        var open = !!roleModal.expanded[res.key];
        return h`<div>
          <div style="display:flex;align-items:center;gap:8px;padding:5px 8px">
            <button type="button" data-role-expand="${res.key}" aria-label="${open ? 'Tutup' : 'Buka'}" aria-expanded="${open ? 'true' : 'false'}" style="background:none;border:none;cursor:pointer;color:var(--text-300);display:flex;padding:0;width:16px"><span style="display:inline-flex;transform:rotate(${open ? 90 : 0}deg);transition:transform var(--t-fast)">${icon('ChevronRight', 14)}</span></button>
            ${triCheck(stateName, res.label + ' — semua', 'toggle-row', 'data-res-key="' + res.key + '" data-res-actions="' + res.actions.join(',') + '"')}
            <span style="font-size:12.5px;font-weight:500;color:var(--text-100);cursor:pointer" data-role-expand="${res.key}">${res.label}</span>
            <span style="margin-left:auto;font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${onN}/${res.actions.length}</span>
          </div>
          ${open ? res.actions.map(function (aKey) {
            return h`<div style="display:flex;align-items:center;gap:8px;padding:4px 8px 4px 40px">
              <span style="width:1px;align-self:stretch;background:var(--border-dim);margin-left:6px;margin-right:8px"></span>
              ${triCheck(rowM[aKey] ? 'on' : 'off', res.label + ' — ' + PERM.actionLabel(aKey), 'toggle-perm', 'data-res-key="' + res.key + '" data-act-key="' + aKey + '"')}
              <span style="font-size:12.5px;color:var(--text-200)">${PERM.actionLabel(aKey)}</span>
              <span title="${ACTION_HINT[aKey] || ''}" style="cursor:help;color:var(--text-300);display:flex">${icon('Info', 12)}</span>
            </div>`;
          }) : ''}
        </div>`;
      });
      return h`<div>
        <div style="padding:8px 8px 3px;font-size:9.5px;font-weight:700;color:var(--text-300);text-transform:uppercase;letter-spacing:.07em">${group}</div>
        ${rows}
      </div>`;
    });
    return h`<div>
      <div style="margin-bottom:14px">
        <label for="user-role-name" style="${lbl}">Nama Role</label>
        <input class="input" id="user-role-name" data-role-field="name" value="${form.name || ''}" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);box-sizing:border-box" />
      </div>
      <div style="margin-bottom:14px">
        <label for="user-role-desc" style="${lbl}">Deskripsi</label>
        <input class="input" id="user-role-desc" data-role-field="desc" value="${form.desc || ''}" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);box-sizing:border-box" />
      </div>
      <div style="margin-bottom:18px">
        <label for="user-role-color" style="${lbl}">Warna</label>
        <div style="display:flex;align-items:center;gap:10px">
          <input class="input" id="user-role-color" type="color" data-role-field="color" value="${form.color || '#00CFFF'}" style="width:44px;height:32px;background:none;border:1px solid var(--border-base);border-radius:6px;cursor:pointer" />
          <span class="mono" style="font-size:12px;color:var(--text-300)">${form.color || ''}</span>
        </div>
      </div>
      ${hasEsthink ? h`<div style="margin-bottom:16px">
        <label for="user-role-preset" style="${lbl}">Preset ESTHINK</label>
        <select class="select w-full" id="user-role-preset" data-role-preset style="width:100%">
          <option value="">— pilih untuk mengisi centangan di bawah —</option>
          ${Object.keys(PERM.ESTHINK_ROLE_PRESETS).map(function (id) {
            var pr = PERM.ESTHINK_ROLE_PRESETS[id];
            return h`<option value="${id}">${pr.label} · ${pr.scope}</option>`;
          })}
        </select>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Mengikuti matriks kapabilitas PRD §16. Centangan tetap bisa diubah manual setelahnya.</div>
      </div>` : ''}
      <div style="max-height:42vh;overflow-y:auto">
        ${blocks}
      </div>
    </div>`;
  }
  function refreshRoleModal() {
    if (!roleModal.handle || !roleModal.form) return;
    var active = document.activeElement;
    var key = active && active.getAttribute ? (active.getAttribute('data-role-field') || '') : '';
    roleModal.handle.setBody(roleModalBody());
    if (roleModal.handle.el && key) {
      var next = roleModal.handle.el.querySelector('[data-role-field="' + key + '"]');
      if (next && next.focus) {
        try { next.focus(); if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length); } catch (e) {}
      }
    }
  }
  function setRoleField(k, v) {
    roleModal.form = Object.assign({}, roleModal.form, { [k]: v });
    refreshRoleModal();
  }
  function closeRoleModal() {
    if (roleModal.handle) { var m = roleModal.handle; roleModal.handle = null; try { m.close(); } catch (e) {} }
  }
  var reopenRole = false;
  function openRoleModalWrap() {
    roleModal.handle = App.ui.modal.open({
      title: roleModal.editId ? 'Edit Role & Permission' : 'Tambah Role & Permission',
      width: 560,
      body: roleModalBody(),
      footer: h`<button type="button" class="btn-sm-outline" data-role-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-role-action="save" ${st.busy ? h`disabled` : ''}>Simpan</button>`,
      onClose: function () { roleModal.handle = null; if (!reopenRole && !st.disposed) { roleModal.editId = null; roleModal.form = null; roleModal.permMatrix = {}; } },
    });
    if (roleModal.handle.el) {
      roleModal.handle.el.addEventListener('click', onRoleModalClick);
      roleModal.handle.el.addEventListener('input', onRoleModalInput);
      roleModal.handle.el.addEventListener('change', onRoleModalChange);
      roleModal.handle.el.addEventListener('keydown', onRoleModalKeydown);
    }
  }
  function openRoleAdd() {
    roleModal.editId = null; roleModal.initName = ''; roleModal.initColor = '#00CFFF';
    roleModal.form = { name: '', desc: '', color: '#00CFFF' };
    roleModal.permMatrix = PERM.defaultPermsFor('');
    roleModal.expanded = {};
    reopenRole = true; closeRoleModal(); reopenRole = false;
    openRoleModalWrap();
  }
  function openRoleEdit(r) {
    var c = r.color || '#00CFFF';
    roleModal.editId = r._uuid; roleModal.initName = r.role; roleModal.initColor = c;
    roleModal.form = { name: r.role, desc: r.desc || '', color: c };
    roleModal.permMatrix = cloneP(PERM.getRolePerms(tenantId, r.role));
    roleModal.expanded = {};
    reopenRole = true; closeRoleModal(); reopenRole = false;
    openRoleModalWrap();
  }
  async function submitRole() {
    if (!String(roleModal.form.name || '').trim() || st.busy) return;
    st.busy = true;
    try {
      if (roleModal.editId) {
        var patch = { name: roleModal.form.name, description: roleModal.form.desc };
        if (roleModal.form.color && roleModal.form.color !== roleModal.initColor) patch.color = roleModal.form.color;
        await API.Roles.update(roleModal.editId, patch);
        if (roleModal.initName && roleModal.initName !== roleModal.form.name) PERM.renameRolePerms(tenantId, roleModal.initName, roleModal.form.name);
      } else {
        await API.Roles.create(tenantId, { name: roleModal.form.name, description: roleModal.form.desc, color: roleModal.form.color, user_count: 0 });
      }
      PERM.setRolePerms(tenantId, roleModal.form.name, roleModal.permMatrix);
      st.busy = false;
      roleModal.form = null; roleModal.editId = null;
      closeRoleModal();
      load();
    } catch (e) {
      st.busy = false;
      st.err = e && e.message ? e.message : String(e);
      if (!st.disposed) render();
    }
  }
  function onRoleModalInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-role-field');
    if (f === 'name' || f === 'desc') setRoleField(f, t.value);
  }
  function onRoleModalChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-role-field');
    if (f === 'color') { setRoleField('color', t.value); return; }
    if (t.getAttribute('data-role-preset') != null) {
      if (t.value) { roleModal.permMatrix = PERM.permsFromEsthinkPreset(t.value); refreshRoleModal(); }
    }
  }
  function onRoleModalKeydown(e) {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute('role') !== 'checkbox') return;
    e.preventDefault();
    roleModalClickTarget(t);
  }
  function roleModalClickTarget(t) {
    var exp = t.closest ? t.closest('[data-role-expand]') : null;
    if (exp) {
      var k = exp.getAttribute('data-role-expand');
      var nx = Object.assign({}, roleModal.expanded);
      if (nx[k]) delete nx[k]; else nx[k] = true;
      roleModal.expanded = nx;
      refreshRoleModal();
      return;
    }
    var act = t.closest ? t.closest('[data-action]') : null;
    if (!act) return;
    var a = act.getAttribute('data-action');
    if (a === 'toggle-perm') {
      var rk = act.getAttribute('data-res-key'), ak = act.getAttribute('data-act-key');
      var m = Object.assign({}, roleModal.permMatrix);
      m[rk] = Object.assign({}, m[rk] || {});
      m[rk][ak] = !m[rk][ak];
      roleModal.permMatrix = m;
      refreshRoleModal();
    } else if (a === 'toggle-row') {
      var rk2 = act.getAttribute('data-res-key');
      var acts = (act.getAttribute('data-res-actions') || '').split(',').filter(Boolean);
      var m2 = Object.assign({}, roleModal.permMatrix);
      var row0 = m2[rk2] || {};
      var all = acts.every(function (x) { return row0[x]; });
      var nv = Object.assign({}, row0);
      acts.forEach(function (x) { nv[x] = !all; });
      m2[rk2] = nv;
      roleModal.permMatrix = m2;
      refreshRoleModal();
    }
  }
  function onRoleModalClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var actBtn = t.closest('[data-role-action]');
    if (actBtn) {
      var a = actBtn.getAttribute('data-role-action');
      if (a === 'cancel') closeRoleModal();
      else if (a === 'save') submitRole();
      return;
    }
    roleModalClickTarget(t);
  }

  async function handleDelete(u) {
    var ok = await App.ui.confirm({ title: 'Konfirmasi', body: h`Hapus pengguna ${u.name}?`, confirmLabel: 'Hapus', danger: true });
    if (!ok || st.disposed) return;
    try { await API.Users.remove(u._uuid); load(); }
    catch (e) { if (!st.disposed) { st.err = e.message; render(); } }
  }

  // ---------- Page events ----------
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var node = t.closest('[data-action]');
    if (!node) return;
    var a = node.getAttribute('data-action');
    if (a === 'tab') { st.tab = node.getAttribute('data-tab'); render(); return; }
    if (a === 'add-user') { openCreateUser(); return; }
    if (a === 'edit-user') { var u = findUser(node.getAttribute('data-uuid')); if (u) openEditUser(u); return; }
    if (a === 'delete-user') { var u2 = findUser(node.getAttribute('data-uuid')); if (u2) handleDelete(u2); return; }
    if (a === 'add-role') { openRoleAdd(); return; }
    if (a === 'edit-role') { var r = findRole(node.getAttribute('data-uuid')); if (r) openRoleEdit(r); return; }
  }
  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-user-search') != null) {
      var pos = t.selectionStart;
      st.search = t.value;
      render();
      var nx = el.querySelector('[data-user-search]');
      if (nx) { nx.focus(); try { nx.setSelectionRange(pos, pos); } catch (err) {} }
    }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-user-company-filter') != null) { st.companyFilter = t.value; render(); }
  }
  function onKeydown(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-action') === 'expand') { /* reserved */ }
    if ((e.key === ' ' || e.key === 'Enter') && t.getAttribute('role') === 'checkbox' && t.getAttribute('data-action') && t.closest('[data-action]')) {
      /* page-level tri-checks live only inside the role modal, handled there */
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);
  render();

  return function cleanup() {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
    closeUserModal();
    closeRoleModal();
  };
});
