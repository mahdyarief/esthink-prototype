// Company Master — port of HEAD:src/screens/CompanyMaster.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/licensing.js (loadCompanies, addCompany, updateCompany, removeCompany, loadSubscriptions, companySub, STATUS_OPTIONS, PRODUCT_TAGS, productOfMenus, domainsIn), lib/licenseMaster.js (LIC_STATE, licenseState, daysToExpiry, licenseOf, outletQuota).
App.page('company-master', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var L, LM;
  try {
    L = await App.lib('lib/licensing.js');
    LM = await App.lib('lib/licenseMaster.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var EMPTY = { name: '', adminEmail: '', phone: '', address: '', subscriptionId: '', status: 'Aktif' };
  var st = { rows: L.loadCompanies(), subs: L.loadSubscriptions(), search: '', showForm: false, editing: null, form: Object.assign({}, EMPTY) };
  var INPUT = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';

  function field(label, control, hint, span) {
    return h`<label style="display:flex;flex-direction:column;gap:6px;${span ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label} <span style="color:var(--down)">*</span></span>${control}${hint ? h`<span style="font-size:10.5px;color:var(--text-300);line-height:1.5">${hint}</span>` : ''}</label>`;
  }
  function valid() {
    var f = st.form;
    return !!(f.name.trim() && f.adminEmail.trim() && f.phone.trim() && f.address.trim() && f.subscriptionId && f.status);
  }
  function modalHtml() {
    if (!st.showForm) return '';
    var f = st.form;
    var selPkg = st.subs.find(function (s) { return s.id === f.subscriptionId; }) || null;
    var selBox = '';
    if (selPkg) {
      var tag = L.PRODUCT_TAGS[selPkg.product || L.productOfMenus(selPkg.menus)] || L.PRODUCT_TAGS.platform;
      var doms = L.domainsIn(selPkg.menus || []).map(function (m) { return m.label.replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain';
      selBox = h`<div style="margin-top:10px;padding:10px 12px;background:var(--bg-overlay);border-radius:7px;border:1px solid var(--border-dim);font-size:11.5px;color:var(--text-200);line-height:1.7"><b>${(selPkg.menus || []).length}</b> menu · produk: ${tag.label}<div style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${doms}</div></div>`;
    }
    var opts = st.subs.map(function (s) { return h`<option value="${s.id}"${f.subscriptionId === s.id ? ' selected' : ''}>${s.name}</option>`; });
    var statusOpts = L.STATUS_OPTIONS.map(function (s) { return h`<option${f.status === s ? ' selected' : ''}>${s}</option>`; });
    return h`<div data-action="company-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Company' : 'Tambah Company'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:640px;max-width:94vw;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;flex-shrink:0"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Company' : 'Tambah Company'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="company-close">${icon('X', 14)}</button></div><div style="padding:20px;display:grid;grid-template-columns:1fr 1fr;gap:14px;overflow-y:auto">${field('Company Name', h`<input class="input" data-field="company-name" placeholder="cth. PT Estrada Nusantara" value="${f.name}" style="${INPUT}"/>`, '', true)}${field('Email Super Admin Company', h`<input class="input" type="email" data-field="company-adminEmail" placeholder="admin@company.com" value="${f.adminEmail}" style="${INPUT}"/>`, '', false)}${field('Phone Number', h`<input class="input" data-field="company-phone" placeholder="cth. 021-1234567" value="${f.phone}" style="${INPUT}"/>`, '', false)}${field('Address', h`<input class="input" data-field="company-address" placeholder="Alamat lengkap" value="${f.address}" style="${INPUT}"/>`, '', true)}<div style="grid-column:1 / -1">${field('Subscription Package', h`<select class="select w-full" data-field="company-subscriptionId" style="cursor:pointer;${INPUT}"><option value="">— Pilih paket —</option>${opts}</select>`, 'Satu company berlangganan satu paket. Tenant yang memakai ESOPT dan ESTHINK sekaligus memakai paket bundle.', false)}${selBox}</div><div style="grid-column:1 / -1;padding:10px 12px;background:var(--bg-overlay);border-radius:7px;font-size:11px;color:var(--text-300);line-height:1.65">Masa berlaku, aktivasi, dan kuota outlet tidak diisi di sini — semuanya milik record lisensi. Setelah company tersimpan, terbitkan lisensinya di <b>Lisensi &amp; Aktivasi</b>.</div>${field('Status', h`<select class="select w-full" data-field="company-status" style="cursor:pointer;${INPUT}">${statusOpts}</select>`, '', false)}</div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-shrink:0"><span style="font-size:10.5px;color:var(--text-300)">${valid() ? '' : 'Semua field wajib diisi, minimal satu paket dipilih'}</span><div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" data-action="company-close">Batal</button><button type="button" class="btn-sm-primary" data-action="company-save"${valid() ? '' : ' disabled'}>${st.editing ? 'Simpan' : 'Tambah'}</button></div></div></div></div>`;
  }

  function render() {
    var search = st.search.toLowerCase();
    var filtered = st.rows.filter(function (c) { return !search || (c.name + ' ' + c.adminEmail).toLowerCase().indexOf(search) !== -1; });
    var aktif = st.rows.filter(function (c) { return LM.licenseState(c) === 'active'; }).length;
    var kpis = [
      { label: 'Total Company', val: st.rows.length, color: 'var(--text-100)' },
      { label: 'Langganan aktif', val: aktif, color: 'var(--up)' },
      { label: 'Grace / Locked', val: st.rows.length - aktif, color: 'var(--warn)' }
    ];
    var bodyRows = filtered.length === 0
      ? h`<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada company</td></tr>`
      : filtered.map(function (c) {
          var pkg = L.companySub(c);
          var pt = pkg ? (L.PRODUCT_TAGS[pkg.product || L.productOfMenus(pkg.menus)] || L.PRODUCT_TAGS.platform) : null;
          var stt = LM.licenseState(c), meta = LM.LIC_STATE[stt], d = LM.daysToExpiry(c);
          var lic = LM.licenseOf(c), q = LM.outletQuota(c);
          var pkgCell = !pkg
            ? h`<span style="font-size:11.5px;color:var(--down)">Belum ada paket</span>`
            : h`<span style="font-size:11.5px;color:var(--text-100)">${pkg.name}</span><span class="tag" style="font-size:9px;margin-left:6px;border-color:${pt.color};color:${pt.color}">${pt.label}</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${L.domainsIn(pkg.menus || []).map(function (m) { return m.label.replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div>`;
          var licCell = lic
            ? h`${lic.licenseNo}<div>${lic.start} → ${lic.expiry}</div><div style="font-size:10px;color:${d <= 30 ? 'var(--warn)' : 'var(--text-300)'}">${d >= 0 ? d + ' hari lagi' : 'lewat ' + (-d) + ' hari · grace ' + lic.graceDays + ' hari'}</div>`
            : h`<span style="color:var(--down)">belum ada lisensi</span>`;
          var qCell = !q.licensed
            ? h`<span style="color:var(--text-300)">— tanpa ESTHINK</span>`
            : h`<div><div style="font-family:var(--font-mono);color:#8B5CF6;font-weight:600">${q.total} outlet</div><div style="font-size:10px;color:var(--text-300)">${q.free} gratis + ${q.addon} add-on</div></div>`;
          return h`<tr><td style="font-weight:500;color:var(--text-100);font-size:12.5px"><span style="display:flex;align-items:center;gap:7px">${icon('Building2', 12, { style: 'color:var(--cyan)' })}${c.name}</span><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${c.phone}</span></td><td style="font-size:12px;color:var(--text-200)">${c.adminEmail}</td><td style="min-width:200px">${pkgCell}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);min-width:150px">${licCell}</td><td style="font-size:11.5px;min-width:120px">${qCell}</td><td><span class="badge ${meta.badge}">${meta.label}</span></td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${c.name}" data-action="company-edit" data-id="${c.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${c.name}" data-action="company-delete" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
        });
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Lisensi · Company Master</h1><div class="page-sub">Identitas tenant &amp; paket yang dibeli (satu paket per company) — masa berlaku diatur di <b>Lisensi &amp; Aktivasi</b></div></div><button type="button" class="btn-sm-primary" data-action="company-add">${icon('Plus', 13)} Tambah Company</button></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}</div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-field="company-search" aria-label="Cari company" placeholder="Cari company / email..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} company</span></div><div class="table-container"><table class="table dtable"><thead><tr><th>Company</th><th>Email Super Admin</th><th>Paket</th><th>Lisensi Aktif</th><th>Kuota Outlet</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div><div style="margin-top:12px;font-size:11.5px;color:var(--text-300);line-height:1.7">Status di sini <b>diturunkan dari lisensi</b> (berlaku → grace → locked), bukan diketik manual. Menerbitkan, mengaktifkan, memperpanjang, dan menambah Outlet Add-on dilakukan di <b>Lisensi &amp; Aktivasi</b>. Field <i>Status</i> pada company hanya untuk penangguhan administratif — menonaktifkannya mengunci tenant apa pun isi lisensinya.</div>${modalHtml()}</div>`);
  }
  function byId(id) { return st.rows.find(function (c) { return c.id === id; }); }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'company-backdrop') { if (e.target === t) { st.showForm = false; render(); } return; }
    if (act === 'company-close') { st.showForm = false; render(); return; }
    if (act === 'company-add') { st.editing = null; st.form = Object.assign({}, EMPTY); st.showForm = true; render(); return; }
    if (act === 'company-edit') {
      var c = byId(t.getAttribute('data-id'));
      if (c) { st.editing = c; st.form = { name: c.name, adminEmail: c.adminEmail, phone: c.phone, address: c.address, subscriptionId: c.subscriptionId || '', status: c.status }; st.showForm = true; render(); }
      return;
    }
    if (act === 'company-delete') { st.rows = L.removeCompany(t.getAttribute('data-id')); render(); return; }
    if (act === 'company-save') {
      if (!valid()) return;
      st.rows = st.editing ? L.updateCompany(st.editing.id, st.form) : L.addCompany(st.form);
      st.showForm = false; render(); return;
    }
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null;
    if (!f) return;
    if (f === 'company-search') {
      st.search = c.value; render();
      var n = el.querySelector('[data-field="company-search"]');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
      return;
    }
    var key = f.replace('company-', '');
    st.form[key] = c.value;
    var b = el.querySelector('[data-action="company-save"]');
    if (b) b.disabled = !valid();
    if (key === 'subscriptionId') render();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onInput); };
});
