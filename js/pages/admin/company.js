// Lisensi · Company Master — replaces HEAD:src/screens/CompanyMaster.jsx
// Libs: lib/licensing.js, lib/licenseMaster.js
App.page('admin/company', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC, LM;
  try { LIC = await App.lib('lib/licensing.js'); LM = await App.lib('lib/licenseMaster.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var EMPTY = { name: '', adminEmail: '', phone: '', address: '', subscriptionId: '', status: 'Aktif' };
  var rows = LIC.loadCompanies();
  var subs = LIC.loadSubscriptions();
  var search = '';
  var handle = null, editing = null, form = null;
  function closeHandle() { if (handle) { try { handle.close(); } catch (e) {} handle = null; } }
  function filtered() {
    return rows.filter(function (c) { return !search || (c.name + ' ' + c.adminEmail).toLowerCase().indexOf(search.toLowerCase()) >= 0; });
  }
  function tableHtml() {
    var list = filtered();
    return h`<table class="table dtable" style="min-width:860px">
      <thead><tr><th>Company</th><th>Email Super Admin</th><th>Paket</th><th>Lisensi Aktif</th><th>Kuota Outlet</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        ${list.length === 0 ? h`<tr><td colSpan="7" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada company</td></tr>` : ''}
        ${list.map(function (c) {
          var pkg = LIC.companySub(c);
          var pt = pkg ? (LIC.PRODUCT_TAGS[pkg.product || LIC.productOfMenus(pkg.menus)] || LIC.PRODUCT_TAGS.platform) : null;
          var st = LM.licenseState(c), meta = LM.LIC_STATE[st] || {}, d = LM.daysToExpiry(c);
          var lic = LM.licenseOf(c), q = LM.outletQuota(c);
          return h`<tr>
            <td style="font-weight:500;color:var(--text-100);font-size:12.5px">
              <span style="display:flex;align-items:center;gap:7px">${App.icon('Building2', 12, { style: 'color:var(--cyan)' })}${c.name}</span>
              <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${c.phone}</span>
            </td>
            <td style="font-size:12px;color:var(--text-200)">${c.adminEmail}</td>
            <td style="min-width:200px">
              ${!pkg ? h`<span style="font-size:11.5px;color:var(--down)">Belum ada paket</span>` : h`<span style="font-size:11.5px;color:var(--text-100)">${pkg.name}</span><span class="tag" style="font-size:9px;margin-left:6px;border-color:${pt.color};color:${pt.color}">${pt.label}</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${LIC.domainsIn(pkg.menus || []).map(function (m) { return String(m.label).replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div>`}
            </td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);min-width:150px">
              ${lic ? h`${lic.licenseNo}<div>${lic.start} → ${lic.expiry}</div><div style="font-size:10px;color:${d <= 30 ? 'var(--warn)' : 'var(--text-300)'}">${d >= 0 ? d + ' hari lagi' : 'lewat ' + (-d) + ' hari · grace ' + lic.graceDays + ' hari'}</div>` : h`<span style="color:var(--down)">belum ada lisensi</span>`}
            </td>
            <td style="font-size:11.5px;min-width:120px">
              ${!q.licensed ? h`<span style="color:var(--text-300)">— tanpa ESTHINK</span>` : h`<div><div style="font-family:var(--font-mono);color:#8B5CF6;font-weight:600">${q.total} outlet</div><div style="font-size:10px;color:var(--text-300)">${q.free} gratis + ${q.addon} add-on</div></div>`}
            </td>
            <td><span class="badge ${meta.badge || ''}">${meta.label || st}</span></td>
            <td><div style="display:flex;gap:6px">
              <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${c.name}" data-action="edit" data-id="${c.id}" style="padding:3px 8px">${App.icon('Edit2', 12)}</button>
              <button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${c.name}" data-action="delete" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${App.icon('Trash2', 12)}</button>
            </div></td>
          </tr>`;
        })}
      </tbody>
    </table>`;
  }
  function render() {
    var aktif = rows.filter(function (c) { return LM.licenseState(c) === 'active'; }).length;
    var kpis = [
      { label: 'Total Company', val: rows.length, color: 'var(--text-100)' },
      { label: 'Langganan aktif', val: aktif, color: 'var(--up)' },
      { label: 'Grace / Locked', val: rows.length - aktif, color: 'var(--warn)' }
    ];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Lisensi · Company Master</h1>
          <div class="page-sub">Identitas tenant &amp; paket yang dibeli (satu paket per company) — masa berlaku diatur di <b>Lisensi &amp; Aktivasi</b></div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="add">${App.icon('Plus', 13)} Tambah Company</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">
        ${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">
          ${App.icon('Search', 13, { style: 'color:var(--text-300)' })}
          <input class="input" aria-label="Cari company" placeholder="Cari company / email..." data-field="search" value="${search}" style="width:240px;padding:5px 10px;font-size:12px">
          <span data-count style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered().length} company</span>
        </div>
        <div class="table-container" data-table-wrap style="overflow-x:auto;max-width:100%">${tableHtml()}</div>
      </div>
      <div style="margin-top:12px;font-size:11.5px;color:var(--text-300);line-height:1.7">Status di sini <b>diturunkan dari lisensi</b> (berlaku → grace → locked), bukan diketik manual. Menerbitkan, mengaktifkan, memperpanjang, dan menambah Outlet Add-on dilakukan di <b>Lisensi &amp; Aktivasi</b>. Field<i> Status</i> pada company hanya untuk penangguhan administratif — menonaktifkannya mengunci tenant apa pun isi lisensinya.</div>
    </div>`);
  }
  function refreshTable() {
    var wrap = el.querySelector('[data-table-wrap]');
    if (wrap) wrap.innerHTML = String(tableHtml());
    var cnt = el.querySelector('[data-count]');
    if (cnt) cnt.innerHTML = String(h`${filtered().length} company`);
  }
  function field(label, req, hint, control, spanAll) {
    return h`<label style="display:flex;flex-direction:column;gap:6px;${spanAll ? 'grid-column:1 / -1;' : ''}">
      <span style="font-size:12px;color:var(--text-300)">${label} ${req ? h`<span style="color:var(--down)">*</span>` : ''}</span>
      ${control}
      ${hint ? h`<span style="font-size:10.5px;color:var(--text-300);line-height:1.5">${hint}</span>` : ''}
    </label>`;
  }
  function validForm() {
    return !!(form.name.trim() && form.adminEmail.trim() && form.phone.trim() && form.address.trim() && form.subscriptionId && form.status);
  }
  function formBody() {
    var selPkg = null;
    for (var i = 0; i < subs.length; i++) if (subs[i].id === form.subscriptionId) selPkg = subs[i];
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Company Name', true, null, h`<input class="input" data-mfield="name" placeholder="cth. PT Estrada Nusantara" value="${form.name}">`, true)}
      ${field('Email Super Admin Company', true, null, h`<input class="input" type="email" data-mfield="adminEmail" placeholder="admin@company.com" value="${form.adminEmail}">`)}
      ${field('Phone Number', true, null, h`<input class="input" data-mfield="phone" placeholder="cth. 021-1234567" value="${form.phone}">`)}
      ${field('Address', true, null, h`<input class="input" data-mfield="address" placeholder="Alamat lengkap" value="${form.address}">`, true)}
      <div style="grid-column:1 / -1">
        ${field('Subscription Package', true, 'Satu company berlangganan satu paket. Tenant yang memakai ESOPT dan ESTHINK sekaligus memakai paket bundle.', h`<select class="select w-full" style="cursor:pointer" data-mfield="subscriptionId"><option value="">— Pilih paket —</option>${subs.map(function (s) { return h`<option value="${s.id}"${s.id === form.subscriptionId ? ' selected' : ''}>${s.name}</option>`; })}</select>`, true)}
        ${selPkg ? h`<div style="margin-top:10px;padding:10px 12px;background:var(--bg-overlay);border-radius:7px;border:1px solid var(--border-dim);font-size:11.5px;color:var(--text-200);line-height:1.7"><b>${(selPkg.menus || []).length}</b> menu · produk: ${((LIC.PRODUCT_TAGS[selPkg.product || LIC.productOfMenus(selPkg.menus)] || LIC.PRODUCT_TAGS.platform) || {}).label || ''}<div style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${LIC.domainsIn(selPkg.menus || []).map(function (m) { return String(m.label).replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div></div>` : ''}
      </div>
      <div style="grid-column:1 / -1;padding:10px 12px;background:var(--bg-overlay);border-radius:7px;font-size:11px;color:var(--text-300);line-height:1.65">Masa berlaku, aktivasi, dan kuota outlet tidak diisi di sini — semuanya milik record lisensi. Setelah company tersimpan, terbitkan lisensinya di <b>Lisensi &amp; Aktivasi</b>.</div>
      ${field('Status', true, null, h`<select class="select w-full" style="cursor:pointer" data-mfield="status">${(LIC.STATUS_OPTIONS || []).map(function (s) { return h`<option value="${s}"${s === form.status ? ' selected' : ''}>${s}</option>`; })}</select>`)}
    </div>`;
  }
  function formFooter() {
    var v = validForm();
    return h`<span style="font-size:10.5px;color:var(--text-300);margin-right:auto">${!v ? 'Semua field wajib diisi, minimal satu paket dipilih' : ''}</span><button type="button" class="btn-sm-outline" data-m-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-m-action="save"${!v ? ' disabled' : ''}>${editing ? 'Simpan' : 'Tambah'}</button>`;
  }
  function openForm(row) {
    if (row) { editing = row; form = { name: row.name, adminEmail: row.adminEmail, phone: row.phone, address: row.address, subscriptionId: row.subscriptionId || '', status: row.status }; }
    else { editing = null; form = JSON.parse(JSON.stringify(EMPTY)); }
    handle = ui.modal.open({
      title: editing ? 'Edit Company' : 'Tambah Company', body: formBody(), footer: formFooter(), width: 640,
      onClose: function () { handle = null; }
    });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle();
      else if (act === 'save') {
        if (!validForm()) return;
        rows = editing ? LIC.updateCompany(editing.id, form) : LIC.addCompany(form);
        closeHandle(); render();
      }
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      form[t.getAttribute('data-mfield')] = t.value;
      handle.setFooter(formFooter());
    });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      form[t.getAttribute('data-mfield')] = t.value;
      if (t.getAttribute('data-mfield') === 'subscriptionId') handle.setBody(formBody());
      handle.setFooter(formFooter());
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action'), id = b.getAttribute('data-id');
    if (act === 'add') openForm(null);
    else if (act === 'edit') { for (var i = 0; i < rows.length; i++) if (rows[i].id === id) openForm(rows[i]); }
    else if (act === 'delete') { rows = LIC.removeCompany(id); render(); }
  }
  function onInput(e) {
    var t = e.target.closest ? e.target.closest('[data-field="search"]') : null;
    if (!t) return;
    search = t.value; refreshTable();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); closeHandle(); };
});
