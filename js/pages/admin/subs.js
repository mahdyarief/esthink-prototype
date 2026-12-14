// Lisensi · Subscription — replaces HEAD:src/screens/Subscriptions.jsx
// Libs: lib/licensing.js
App.page('admin/subs', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC;
  try { LIC = await App.lib('lib/licensing.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var rows = LIC.loadSubscriptions();
  var search = '';
  var handle = null, editing = null, form = null;
  function closeHandle() { if (handle) { try { handle.close(); } catch (e) {} handle = null; } }
  function productBadge(product) {
    var t = LIC.PRODUCT_TAGS[product] || LIC.PRODUCT_TAGS.platform;
    return h`<span class="tag" style="font-size:9.5px;border-color:${t.color};color:${t.color}">${t.label}</span>`;
  }
  function filtered() {
    return rows.filter(function (s) { return !search || String(s.name).toLowerCase().indexOf(search.toLowerCase()) >= 0; });
  }
  function tableHtml() {
    var list = filtered();
    return h`<table class="table dtable">
      <thead><tr><th>Nama Paket</th><th>Produk</th><th>Isi Paket</th><th>Catatan</th><th>Aksi</th></tr></thead>
      <tbody>
        ${list.length === 0 ? h`<tr><td colSpan="5" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada paket</td></tr>` : ''}
        ${list.map(function (s) {
          var menus = s.menus || [];
          var perGroup = LIC.MENU_CATALOG.map(function (g) {
            return { group: g.group, n: g.items.filter(function (i) { return menus.indexOf(i[0]) >= 0; }).length, total: g.items.length };
          });
          return h`<tr>
            <td style="font-weight:500;color:var(--text-100);font-size:12.5px">
              <span style="display:flex;align-items:center;gap:7px">${App.icon('CreditCard', 12, { style: 'color:var(--cyan)' })}${s.name}</span>
              <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${menus.length} / ${LIC.ALL_MENU_IDS.length} menu</span>
            </td>
            <td>${productBadge(s.product || LIC.productOfMenus(menus))}</td>
            <td style="font-size:11.5px;min-width:230px">
              ${perGroup.map(function (g) { return h`<div style="color:${g.n ? 'var(--text-200)' : 'var(--text-300)'}"><span style="font-family:var(--font-mono)">${g.n}/${g.total}</span> ${g.group}</div>`; })}
              <div style="font-size:10.5px;color:var(--text-300);margin-top:3px">${LIC.domainsIn(menus).map(function (m) { return String(m.label).replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div>
            </td>
            <td style="font-size:11px;color:var(--text-300);max-width:180px;line-height:1.55">${LIC.hasEsthinkMenu(menus) ? 'Kapasitas outlet mengikuti lisensi: 3 bawaan + Outlet Add-on' : 'Tanpa batas jumlah unit'}</td>
            <td><div style="display:flex;gap:6px">
              <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${s.name}" data-action="edit" data-id="${s.id}" style="padding:3px 8px">${App.icon('Edit2', 12)}</button>
              <button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${s.name}" data-action="delete" data-id="${s.id}" style="padding:3px 8px;color:var(--down)">${App.icon('Trash2', 12)}</button>
            </div></td>
          </tr>`;
        })}
      </tbody>
    </table>`;
  }
  function render() {
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Lisensi · Subscription</h1>
          <div class="page-sub">Katalog paket — tiap menu ditandai berlaku di produk mana; centang ESTHINK untuk melihat isinya dari sisi pelanggan</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="add">${App.icon('Plus', 13)} Tambah Subscription</button>
      </div>
      <div class="card p-[15px] gap-0" style="padding:11px 14px;margin-bottom:14px;font-size:11.5px;color:var(--text-300);line-height:1.7"><b>Subscription = daftar isi penawaran</b> — sama untuk semua pembeli paket yang sama, tidak menyebut tenant, tanggal, maupun angka kuota. Yang mengikat satu tenant adalah <b>Lisensi</b>: modul mana yang benar-benar hidup, sejak kapan sampai kapan, di instalasi mana, dan berapa outlet (3 bawaan Module License + Outlet Add-on). Satu company berlangganan <b>satu paket</b>; yang memakai dua produk memakai paket bundle. Label <span class="tag" style="font-size:9px">Keduanya</span> pada sebuah menu berarti ia terlihat di ESOPT maupun ESTHINK.</div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">
          ${App.icon('Search', 13, { style: 'color:var(--text-300)' })}
          <input class="input" aria-label="Cari subscription" placeholder="Cari paket..." data-field="search" value="${search}" style="width:240px;padding:5px 10px;font-size:12px">
          <span data-count style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered().length} paket</span>
        </div>
        <div class="table-container" data-table-wrap>${tableHtml()}</div>
      </div>
    </div>`);
  }
  function refreshTable() {
    var wrap = el.querySelector('[data-table-wrap]');
    if (wrap) wrap.innerHTML = String(tableHtml());
    var cnt = el.querySelector('[data-count]');
    if (cnt) cnt.innerHTML = String(h`${filtered().length} paket`);
  }
  function bidangPreview() {
    if (!LIC.hasEsthinkMenu(form.menus)) return '';
    var shared = form.menus.filter(function (id) { return LIC.menuScope(id) === 'both'; });
    var esoptOnly = form.menus.filter(function (id) { return LIC.menuScope(id) === 'esopt'; });
    var punyaEsopt = LIC.domainsIn(form.menus).some(function (m) { return m.product === 'esopt'; });
    return h`<div style="border:1px solid #8B5CF6;border-radius:9px;padding:14px 15px;background:rgba(139,92,246,.06);margin-bottom:12px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">${App.icon('Store', 14, { style: 'color:#8B5CF6' })}<span style="font-size:11.5px;font-weight:700;color:#8B5CF6;text-transform:uppercase;letter-spacing:.05em">Yang didapat tenant ESTHINK</span></div>
      <div style="font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px">Otomatis ikut modul ESTHINK</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:11px">${(LIC.ESTHINK_INCLUDED || []).map(function (x) { return h`<span class="tag" style="font-size:9.5px;max-width:100%">${x}</span>`; })}</div>
      <div style="font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px">Dari centang shared &amp; operasional (${shared.length})</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:${esoptOnly.length ? '11px' : '0px'}">
        ${shared.length === 0 ? h`<span style="font-size:11.5px;color:var(--text-300)">Belum ada — tenant hanya mendapat layar inti ESTHINK di atas.</span>` : shared.map(function (id) { return h`<span class="tag" style="font-size:9.5px;border-color:var(--up);color:var(--up)">${LIC.MENU_LABEL[id]}</span>`; })}
      </div>
      ${(esoptOnly.length > 0 && !punyaEsopt) ? h`<div style="border-top:1px solid var(--border-dim);padding-top:10px;font-size:11.5px;color:var(--warn);line-height:1.65"><b>${esoptOnly.length} menu tidak akan terlihat</b> oleh tenant ESTHINK-only — ${esoptOnly.map(function (id) { return LIC.MENU_LABEL[id]; }).join(' · ')}. Menu itu hanya ada di shell ESOPT. <button type="button" class="btn-sm-ghost" style="margin-left:6px;padding:2px 8px;font-size:10.5px;color:var(--warn);text-decoration:underline" data-m-action="remove-esopt">hapus centangnya</button></div>` : ''}
    </div>`;
  }
  function outletBox() {
    if (!LIC.hasEsthinkMenu(form.menus)) return '';
    return h`<div style="border:1px solid #8B5CF6;border-radius:9px;padding:14px 15px;background:rgba(139,92,246,.06)">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">${App.icon('Store', 14, { style: 'color:#8B5CF6' })}<span style="font-size:11.5px;font-weight:700;color:#8B5CF6;text-transform:uppercase;letter-spacing:.05em">Kuota Outlet ESTHINK</span></div>
      <div style="font-size:11px;color:var(--text-300);margin-bottom:12px;line-height:1.65">ESTHINK dijual per <b>outlet</b> — satu outlet adalah satu titik ukur dengan zona, kamera, dan agregasinya sendiri. Sesuai PRD, <b>outlet adalah satu-satunya yang dibatasi</b>: zona, kamera, retensi, dan user mengikuti outlet, tidak dijual terpisah.</div>
      <div style="font-size:11.5px;color:var(--text-200);line-height:1.7">Kuota outlet <b>tidak diisi di paket</b>. Setiap Module License Retail &amp; F&amp;B menyertakan <b>3 outlet aktif gratis</b>; outlet ke-4 dan seterusnya memerlukan <b>Outlet Add-on License</b> (perpetual, satu license per outlet) yang diterbitkan di <b>Lisensi &amp; Aktivasi</b>.</div>
    </div>`;
  }
  function formBody() {
    var groups = LIC.MENU_CATALOG.map(function (g) {
      var ids = g.items.map(function (i) { return i[0]; });
      var on = ids.filter(function (id) { return form.menus.indexOf(id) >= 0; }).length;
      var allOn = on === ids.length;
      return h`<div style="margin-bottom:18px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px">
          <span style="font-size:11px;font-weight:700;color:var(--text-200);text-transform:uppercase;letter-spacing:.05em">${g.group}</span>
          <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${on}/${ids.length}</span>
          <button type="button" class="btn-sm-ghost" style="font-size:10px;padding:2px 8px" data-m-action="group" data-group="${g.group}">${allOn ? 'Hapus semua' : 'Pilih semua'}</button>
        </div>
        <div style="font-size:11px;color:var(--text-300);margin-bottom:9px;line-height:1.6">${g.note}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${g.items.map(function (item) {
            var id = item[0], label = item[1];
            var checked = form.menus.indexOf(id) >= 0;
            var isEsthink = id === 'retail';
            var accent = isEsthink ? '#8B5CF6' : 'var(--cyan)';
            var sc = LIC.menuScope(id);
            return h`<button type="button" data-m-action="menu" data-menu="${id}" style="display:flex;align-items:center;gap:9px;padding:8px 11px;text-align:left;background:${checked ? (isEsthink ? 'rgba(139,92,246,.12)' : 'var(--cyan-dim, rgba(20,192,255,.1))') : 'var(--bg-overlay)'};border:1px solid ${checked ? accent : 'var(--border-base)'};border-radius:7px;cursor:pointer">
              <span style="width:16px;height:16px;border-radius:4px;border:1.5px solid ${checked ? accent : 'var(--border-base)'};background:${checked ? accent : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0">${checked ? App.icon('Check', 11, { style: 'color:#fff' }) : ''}</span>
              <span style="font-size:12px;color:${checked ? 'var(--text-100)' : 'var(--text-200)'};flex:1;min-width:0">${label}</span>
              ${sc === 'esthink' ? '' : h`<span class="tag" style="font-size:8.5px;border-color:${sc === 'both' ? 'var(--up)' : 'var(--text-300)'};color:${sc === 'both' ? 'var(--up)' : 'var(--text-300)'};flex-shrink:0">${LIC.SCOPE_LABEL[sc]}</span>`}
            </button>`;
          })}
        </div>
      </div>`;
    });
    return h`<div>
      <label style="display:flex;flex-direction:column;gap:6px;margin-bottom:18px">
        <span style="font-size:12px;color:var(--text-300)">Nama Subscription <span style="color:var(--down)">*</span></span>
        <input class="input" data-mfield="name" placeholder="cth. ESTHINK Growth — 10 Outlet" value="${form.name}">
      </label>
      ${groups}${bidangPreview()}${outletBox()}
    </div>`;
  }
  function formFooter() {
    return h`<span style="font-size:10.5px;color:var(--text-300);margin-right:auto">${LIC.hasEsthinkMenu(form.menus) ? 'Paket ESTHINK · kapasitas outlet dari lisensi' : 'Paket tanpa batas jumlah unit'}</span><button type="button" class="btn-sm-outline" data-m-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-m-action="save"${form.name.trim() ? '' : ' disabled'}>${editing ? 'Simpan' : 'Tambah'}</button>`;
  }
  function toggleMenu(id) {
    form.menus = form.menus.indexOf(id) >= 0 ? form.menus.filter(function (m) { return m !== id; }) : form.menus.concat([id]);
  }
  function toggleGroup(groupName) {
    var g = null;
    for (var i = 0; i < LIC.MENU_CATALOG.length; i++) if (LIC.MENU_CATALOG[i].group === groupName) g = LIC.MENU_CATALOG[i];
    if (!g) return;
    var ids = g.items.map(function (i) { return i[0]; });
    var allOn = ids.every(function (id) { return form.menus.indexOf(id) >= 0; });
    form.menus = allOn ? form.menus.filter(function (m) { return ids.indexOf(m) < 0; }) : Array.from(new Set(form.menus.concat(ids)));
  }
  function openForm(row) {
    if (row) { editing = row; form = { name: row.name, menus: (row.menus || []).slice() }; }
    else { editing = null; form = { name: '', menus: [] }; }
    handle = ui.modal.open({
      title: editing ? 'Edit Subscription' : 'Tambah Subscription',
      sub: productBadge(LIC.productOfMenus(form.menus)),
      body: formBody(), footer: formFooter(), width: 660,
      onClose: function () { handle = null; }
    });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle();
      else if (act === 'save') {
        if (!form.name.trim()) return;
        var payload = { name: form.name.trim(), menus: form.menus };
        rows = editing ? LIC.updateSubscription(editing.id, payload) : LIC.addSubscription(payload);
        closeHandle(); render();
      } else if (act === 'menu') { toggleMenu(b.getAttribute('data-menu')); handle.setBody(formBody()); handle.setFooter(formFooter()); }
      else if (act === 'group') { toggleGroup(b.getAttribute('data-group')); handle.setBody(formBody()); handle.setFooter(formFooter()); }
      else if (act === 'remove-esopt') { form.menus = form.menus.filter(function (id) { return LIC.menuScope(id) !== 'esopt'; }); handle.setBody(formBody()); handle.setFooter(formFooter()); }
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield="name"]') : null;
      if (!t) return;
      form.name = t.value;
      handle.setFooter(formFooter());
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action'), id = b.getAttribute('data-id');
    if (act === 'add') openForm(null);
    else if (act === 'edit') { for (var i = 0; i < rows.length; i++) if (rows[i].id === id) openForm(rows[i]); }
    else if (act === 'delete') { rows = LIC.removeSubscription(id); render(); }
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
