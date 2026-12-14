// Users & Roles per Company — replaces HEAD:src/screens/admin/CompanyUsers.jsx
// (renders HEAD:src/screens/UsersRoles.jsx with role="super_admin": Pengguna tab
// + user modal; the Role & Permissions tab is not shown for super_admin in React)
// Libs: lib/api.js, lib/format.js, lib/groups.js, lib/esthinkData.js
App.page('admin/co-users', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var API, FMT, GRP, ED;
  try {
    API = await App.lib('lib/api.js');
    FMT = await App.lib('lib/format.js');
    GRP = await App.lib('lib/groups.js');
    ED = await App.lib('lib/esthinkData.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var SITE_OPTIONS = ['All Sites', 'Jakarta Pusat', 'Surabaya', 'Bandung', 'Makassar', 'Pontianak'];
  var ROLE_COLOR = {
    'Super Admin': 'var(--down)', 'NOC Operator': 'var(--warn)',
    'Network Admin': 'var(--cyan)', 'Fleet Operator': 'var(--up)',
    'CFO Viewer': 'var(--cyan)', 'Viewer': 'var(--text-300)', 'API': 'var(--text-300)'
  };
  var ALL_OUTLETS = 'all';
  var users = null, roles = null, err = null;
  var tenants = [];
  var search = '', companyFilter = '';
  var searchFocus = false, searchSel = null;
  var handle = null, editing = null, form = null, formErr = '', busy = false, showPw = false;
  var userGroupMap = {};
  function closeHandle(hd) { if (hd) { try { hd.close(); } catch (e) {} } }
  function userFromDB(u) {
    var copy = {};
    Object.keys(u).forEach(function (k) { copy[k] = u[k]; });
    copy._uuid = u.id; copy.id = u.code; copy.last = FMT.fmtDateTime(u.last_login);
    return copy;
  }
  function roleFromDB(r) { return { _uuid: r.id, role: r.name, desc: r.description, users: r.user_count, color: r.color }; }
  function withCompany(u, t) {
    var copy = {};
    Object.keys(u).forEach(function (k) { copy[k] = u[k]; });
    copy._company = t.name; copy._tenantId = t.id;
    return copy;
  }
  function outletIdsOf(v) { return (!v || v === ALL_OUTLETS) ? [] : String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function outletLabel(v) {
    if (!v || v === ALL_OUTLETS) return 'Semua outlet';
    var names = outletIdsOf(v).map(function (id) {
      var f = null;
      (ED.OUTLETS || []).forEach(function (o) { if (o.id === id) f = o; });
      return f ? f.name : null;
    }).filter(Boolean);
    return names.length ? names.join(', ') : '—';
  }
  function ugrp(u) {
    var v = userGroupMap[u.id];
    if (v !== undefined && v !== null) return v;
    return u.group != null ? u.group : null;
  }
  function filtered() {
    var rows = users || [];
    var q = search.toLowerCase();
    return rows.filter(function (u) {
      var matchQ = !q || u.name.toLowerCase().indexOf(q) >= 0 || u.email.toLowerCase().indexOf(q) >= 0 || u.role.toLowerCase().indexOf(q) >= 0 || (u._company || '').toLowerCase().indexOf(q) >= 0;
      var matchCo = !companyFilter || u._company === companyFilter;
      return matchQ && matchCo;
    });
  }
  function companyList() {
    var rows = users || [];
    var seen = {}, out = [];
    rows.forEach(function (u) { if (u._company && !seen[u._company]) { seen[u._company] = true; out.push(u._company); } });
    out.sort();
    return out;
  }
  function load() {
    users = null; roles = null; err = null;
    API.listTenants().then(async function (tnts) {
      tenants = tnts || [];
      var perTenant = await Promise.all(tenants.map(async function (t) {
        var us = [], rs = [];
        try { var d = await API.Users.list(t.id); us = d.map(userFromDB).map(function (u) { return withCompany(u, t); }); } catch (e) { us = []; }
        try { var d2 = await API.Roles.list(t.id); rs = d2.map(function (r) { var rr = roleFromDB(r); rr._tenantId = t.id; return rr; }); } catch (e) { rs = []; }
        return { users: us, roles: rs };
      }));
      var allU = [], allR = [];
      perTenant.forEach(function (x) { allU = allU.concat(x.users); allR = allR.concat(x.roles); });
      users = allU; roles = allR;
      render();
    }).catch(function (e) { err = e && e.message ? e.message : String(e); render(); });
  }
  function render() {
    var userRows = users || [];
    var companies = companyList();
    var list = filtered();
    var colCount = 8 + 1 + 1 + 1;
    var activeCount = userRows.filter(function (u) { return u.status === 'active'; }).length;
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Users &amp; Roles per Company</h1>
        <div class="page-sub">Bantu pelanggan menyiapkan akun, peran, dan grup — tanpa perlu masuk ke data operasionalnya.</div>
      </div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Users &amp; Roles</h1>
          <div class="page-sub">${activeCount} pengguna aktif · ${companies.length} company (lintas tenant)</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="create">${App.icon('Plus', 13)} Tambah Pengguna</button>
      </div>
      <div class="g4 mb-4">
        ${[
          { label: 'Total Pengguna', val: userRows.length, c: 'c-cyan', color: 'var(--cyan)' },
          { label: 'Aktif', val: activeCount, c: 'c-up', color: 'var(--up)' },
          { label: 'MFA Aktif', val: userRows.filter(function (u) { return u.mfa; }).length, c: 'c-up', color: 'var(--up)' },
          { label: 'Non-aktif', val: userRows.filter(function (u) { return u.status === 'inactive'; }).length, c: 'c-warn', color: 'var(--warn)' }
        ].map(function (k) {
          return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${App.icon('Users', 40, { class: 'kpi-icon' })}</div>`;
        })}
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-dim);padding:0 16px">
          <button type="button" style="padding:11px 16px;background:transparent;border:none;border-bottom:2px solid var(--cyan);color:var(--cyan);cursor:pointer;font-size:12.5px;font-family:var(--font-mono);transition:all var(--t-fast);margin-bottom:-1px">Pengguna</button>
          <div style="margin-left:auto;display:flex;align-items:center;gap:8px;padding:8px 0">
            <select class="select w-full" aria-label="Filter company" data-field="companyFilter" style="font-size:11.5px;padding:5px 8px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);color:var(--text-100);cursor:pointer">
              <option value="">Semua Company</option>
              ${companies.map(function (c) { return h`<option value="${c}"${c === companyFilter ? ' selected' : ''}>${c}</option>`; })}
            </select>
            <div style="position:relative">
              <span style="position:absolute;left:9px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${App.icon('Search', 12)}</span>
              <input class="input" aria-label="Cari pengguna" data-field="search" style="padding-left:28px;width:220px;font-size:11.5px" placeholder="Cari nama, email, role..." value="${search}">
            </div>
          </div>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Status</th><th>Company</th><th>Nama</th><th>Email / Username</th><th>Role</th><th>Site</th><th>Outlet</th><th>Grup</th><th>MFA</th><th>Login Terakhir</th><th>Aksi</th></tr></thead>
          <tbody>
            ${users === null ? h`<tr><td colSpan="${colCount}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${err ? 'Gagal memuat: ' + err : 'Memuat data…'}</td></tr>` : ''}
            ${users !== null && list.length === 0 ? h`<tr><td colSpan="${colCount}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada pengguna</td></tr>` : ''}
            ${list.map(function (u) {
              var g = ugrp(u);
              return h`<tr>
                <td><span class="dot ${u.status === 'active' ? 'up' : 'warn'}" style="margin-left:6px"></span></td>
                <td><span class="badge badge-cyan" style="font-size:9.5px">${u._company || '—'}</span></td>
                <td><div style="font-weight:500;color:var(--text-100)">${u.name}</div><div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${u.id}</div></td>
                <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${u.email}</td>
                <td><span style="font-size:11px;font-weight:600;font-family:var(--font-mono);color:${ROLE_COLOR[u.role] || 'var(--text-200)'};background:var(--bg-overlay);padding:2px 7px;border-radius:4px">${u.role}</span></td>
                <td style="font-size:12px;color:var(--text-200)">${u.site}</td>
                <td style="font-size:12px;color:${(!u.outlets || u.outlets === ALL_OUTLETS) ? 'var(--text-300)' : 'var(--text-200)'}">${outletLabel(u.outlets)}</td>
                <td>${g ? h`<span style="font-size:12px;color:var(--text-200)">${g}</span>` : h`<span style="color:var(--text-300);font-size:11px">—</span>`}</td>
                <td>${u.mfa ? h`<span class="badge badge-up">ON</span>` : h`<span class="badge badge-warn">OFF</span>`}</td>
                <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${u.last}</td>
                <td><div style="display:flex;gap:4px">
                  <button type="button" class="btn-sm-ghost" aria-label="Edit" data-action="edit" data-id="${u._uuid}">${App.icon('Edit2', 11)}</button>
                  <button type="button" class="btn-sm-ghost" aria-label="Hapus" style="color:var(--down)" data-action="delete" data-id="${u._uuid}">${App.icon('Trash2', 11)}</button>
                </div></td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>
    </div>`);
    if (searchFocus) {
      var inp = el.querySelector('[data-field="search"]');
      if (inp) { inp.focus(); if (searchSel != null) { try { inp.setSelectionRange(searchSel, searchSel); } catch (e) {} } }
    }
  }
  function field(label, control, suffix) {
    return h`<div><div style="font-size:11.5px;color:var(--text-300);margin-bottom:5px">${label}${suffix || ''}</div>${control}</div>`;
  }
  function formGroups() {
    try { return GRP.loadGroups(form.company); } catch (e) { return []; }
  }
  function formBody() {
    var roleRows = roles || [];
    var groups = formGroups();
    var flat = [];
    try { flat = GRP.flattenTree(groups); } catch (e) { flat = []; }
    var picked = outletIdsOf(form.outlets);
    return h`<div style="display:grid;gap:12px">
      ${field('Company (tenant tujuan)', h`<select class="select w-full" aria-label="Company" data-mfield="company" style="width:100%">${tenants.map(function (t) { return h`<option value="${t.id}"${t.id === form.company ? ' selected' : ''}>${t.name}</option>`; })}</select>`)}
      ${field('Nama Lengkap', h`<input class="input" type="text" aria-label="Nama Lengkap" placeholder="Ahmad Wijaya" data-mfield="name" style="width:100%" value="${form.name}">`)}
      ${field('Email', h`<input class="input" type="email" aria-label="Email" placeholder="user@lintastol" data-mfield="email" style="width:100%" value="${form.email}">`)}
      ${field(editing ? 'Kata Sandi Baru' : 'Kata Sandi', h`<div style="position:relative"><input class="input" type="${showPw ? 'text' : 'password'}" aria-label="Kata Sandi" placeholder="Min. 8 karakter" autocomplete="new-password" data-mfield="password" style="width:100%;padding-right:34px" value="${form.password}"><button type="button" aria-label="${showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}" data-m-action="toggle-pw" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:var(--text-300);padding:2px;display:flex">${App.icon(showPw ? 'EyeOff' : 'Eye', 14)}</button></div>`, editing ? h`<span style="font-weight:400"> · kosongkan bila tidak diubah</span>` : '')}
      ${field('Konfirmasi Kata Sandi', h`<input class="input" type="${showPw ? 'text' : 'password'}" aria-label="Konfirmasi Kata Sandi" placeholder="Ulangi kata sandi" autocomplete="new-password" data-mfield="password2" style="width:100%" value="${form.password2}">`)}
      ${field('Role', h`<select class="select w-full" aria-label="Role" data-mfield="role" style="width:100%">${roleRows.filter(function (r) { return r._tenantId === form.company; }).map(function (r) { return h`<option value="${r.role}"${r.role === form.role ? ' selected' : ''}>${r.role}</option>`; })}</select>`)}
      ${field('Site · ESOPT', h`<select class="select w-full" aria-label="Site" data-mfield="site" style="width:100%">${SITE_OPTIONS.map(function (s) { return h`<option value="${s}"${s === form.site ? ' selected' : ''}>${s}</option>`; })}</select>`)}
      ${field('Cakupan Outlet · ESTHINK', h`<select class="select w-full" aria-label="Cakupan Outlet" data-mfield="outletsMode" style="width:100%"><option value="all"${form.outlets === ALL_OUTLETS ? ' selected' : ''}>Semua outlet</option><option value="pick"${form.outlets !== ALL_OUTLETS ? ' selected' : ''}>Outlet tertentu…</option></select>` + (form.outlets !== ALL_OUTLETS ? h`<div style="margin-top:8px;max-height:132px;overflow-y:auto;border:1px solid var(--border-dim);border-radius:6px;padding:6px 8px">
        ${(ED.OUTLETS || []).map(function (o) {
          var on = picked.indexOf(o.id) >= 0;
          return h`<label style="display:flex;align-items:center;gap:8px;padding:3px 0;font-size:12px;cursor:pointer"><input class="input" type="checkbox" data-outlet="${o.id}"${on ? ' checked' : ''} style="width:auto"><span style="color:var(--text-200)">${o.name}</span><span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${o.code}</span></label>`;
        })}
        ${picked.length === 0 ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:4px">Belum ada outlet dipilih — pengguna tidak akan melihat data apa pun.</div>` : ''}
      </div>` : ''))}
      ${field('Grup', h`<select class="select w-full" aria-label="Grup" data-mfield="group" style="width:100%"><option value="">— Tanpa grup —</option>${flat.map(function (g) { return h`<option value="${g.name}"${g.name === form.group ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}${form.group && !groups.some(function (g) { return g.name === form.group; }) ? h`<option value="${form.group}" selected>${form.group}</option>` : ''}</select>` + (groups.length === 0 ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Belum ada grup — buat dulu di Settings ▸ Grouping Setting.</div>` : ''))}
      ${editing ? h`
        ${field('Status', h`<select class="select w-full" aria-label="Status" data-mfield="status" style="width:100%"><option value="active"${form.status === 'active' ? ' selected' : ''}>active</option><option value="inactive"${form.status === 'inactive' ? ' selected' : ''}>inactive</option></select>`)}
        ${field('MFA', h`<select class="select w-full" aria-label="MFA" data-mfield="mfa" style="width:100%"><option value="on"${form.mfa ? ' selected' : ''}>ON</option><option value="off"${!form.mfa ? ' selected' : ''}>OFF</option></select>`)}
      ` : ''}
    </div>`;
  }
  function formFooter() {
    return h`<button type="button" class="btn-sm-outline" data-m-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-m-action="save"${busy ? ' disabled' : ''}>Simpan</button>`;
  }
  async function handleSave() {
    if (!String(form.name).trim() || !String(form.email).trim() || busy) return;
    if (!form.company) { formErr = 'Pilih company tujuan lebih dulu.'; handle.setBody(formBody()); return; }
    var pw = form.password || '', pw2 = form.password2 || '';
    if (!editing || pw || pw2) {
      if (pw.length < 8) { formErr = 'Kata sandi minimal 8 karakter.'; handle.setBody(formBody()); return; }
      if (pw !== pw2) { formErr = 'Konfirmasi kata sandi tidak cocok.'; handle.setBody(formBody()); return; }
    }
    formErr = '';
    busy = true;
    handle.setFooter(formFooter());
    try {
      var targetTid = form.company;
      if (editing) {
        await API.Users.update(editing._uuid, {
          name: form.name, email: form.email, role: form.role,
          site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS,
          status: form.status, mfa: !!form.mfa, tenant_id: targetTid
        });
        try { GRP.setAssignment(targetTid, 'user', editing.id, form.group || null); } catch (e) {}
      } else {
        var code = await API.nextCode(targetTid, 'app_users', 'USR');
        await API.Users.create(targetTid, {
          code: code, name: form.name, email: form.email, role: form.role,
          site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS,
          status: 'active', mfa: false
        });
        try { GRP.setAssignment(targetTid, 'user', code, form.group || null); } catch (e) {}
      }
      busy = false;
      closeHandle(handle);
      load();
    } catch (e) {
      busy = false;
      err = e && e.message ? e.message : String(e);
      handle.setFooter(formFooter());
      render();
    }
  }
  function openCreate() {
    var roleRows = roles || [];
    var co = tenants[0] ? tenants[0].id : '';
    var firstRole = '';
    for (var i = 0; i < roleRows.length; i++) if (roleRows[i]._tenantId === co) { firstRole = roleRows[i].role; break; }
    editing = null; formErr = ''; showPw = false;
    form = { name: '', email: '', role: firstRole, site: 'All Sites', outlets: ALL_OUTLETS, status: 'active', mfa: false, group: '', company: co, password: '', password2: '' };
    handle = ui.modal.open({ title: 'Tambah Pengguna Baru', body: formBody(), footer: formFooter(), width: 420, onClose: function () { handle = null; } });
    wireModal();
  }
  function openEdit(u) {
    editing = u; formErr = ''; showPw = false;
    form = { name: u.name, email: u.email, role: u.role, site: u.site || 'All Sites', outlets: u.outlets || ALL_OUTLETS, status: u.status, mfa: !!u.mfa, group: ugrp(u) || '', company: u._tenantId || '', password: '', password2: '' };
    handle = ui.modal.open({ title: 'Edit Pengguna', body: formBody(), footer: formFooter(), width: 420, onClose: function () { handle = null; } });
    wireModal();
  }
  function wireModal() {
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      if (b.getAttribute('data-m-action') === 'cancel') closeHandle(handle);
      else if (b.getAttribute('data-m-action') === 'toggle-pw') { showPw = !showPw; handle.setBody(formBody()); }
      else if (b.getAttribute('data-m-action') === 'save') handleSave();
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : (e.target.closest ? e.target.closest('[data-outlet]') : null);
      if (!t) return;
      if (t.getAttribute('data-outlet')) {
        var oid = t.getAttribute('data-outlet');
        var ids = outletIdsOf(form.outlets);
        var idx = ids.indexOf(oid);
        if (t.checked && idx < 0) ids.push(oid);
        if (!t.checked && idx >= 0) ids.splice(idx, 1);
        form.outlets = ids.join(',');
        handle.setBody(formBody());
        return;
      }
      var k = t.getAttribute('data-mfield');
      if (k === 'company') {
        form.company = t.value;
        var roleRows = roles || [];
        var first = '';
        for (var i = 0; i < roleRows.length; i++) if (roleRows[i]._tenantId === t.value) { first = roleRows[i].role; break; }
        form.role = first; form.group = '';
        handle.setBody(formBody());
      } else if (k === 'outletsMode') {
        form.outlets = t.value === 'all' ? ALL_OUTLETS : '';
        handle.setBody(formBody());
      } else if (k === 'mfa') {
        form.mfa = t.value === 'on';
      } else {
        form[k] = t.value;
      }
    });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      if (k === 'company' || k === 'outletsMode' || k === 'mfa') return;
      form[k] = t.value;
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action'), id = b.getAttribute('data-id');
    if (act === 'create') openCreate();
    else if (act === 'edit') {
      var rows = users || [];
      for (var i = 0; i < rows.length; i++) if (rows[i]._uuid === id) { openEdit(rows[i]); return; }
    } else if (act === 'delete') {
      var rows2 = users || [], target = null;
      for (var j = 0; j < rows2.length; j++) if (rows2[j]._uuid === id) target = rows2[j];
      if (!target) return;
      ui.confirm({ title: 'Hapus pengguna', body: h`Hapus pengguna ${target.name}?`, danger: true, confirmLabel: 'Hapus' }).then(async function (ok) {
        if (!ok) return;
        try { await API.Users.remove(target._uuid); } catch (e) { err = e && e.message ? e.message : String(e); }
        load();
      });
    }
  }
  function onInput(e) {
    var t = e.target.closest ? e.target.closest('[data-field="search"]') : null;
    if (!t) return;
    search = t.value;
    searchFocus = document.activeElement === t;
    try { searchSel = t.selectionStart; } catch (e) {}
    render();
  }
  function onChange(e) {
    var t = e.target.closest ? e.target.closest('[data-field]') : null;
    if (!t) return;
    var k = t.getAttribute('data-field');
    if (k === 'search') { search = t.value; render(); }
    else if (k === 'companyFilter') { companyFilter = t.value; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();
  load();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    closeHandle(handle);
  };
});
