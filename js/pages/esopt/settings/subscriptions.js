// Subscription (Lisensi) — port of HEAD:src/screens/Subscriptions.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/licensing.js (loadSubscriptions, addSubscription, updateSubscription, removeSubscription, MENU_CATALOG, ALL_MENU_IDS, hasEsthinkMenu, productOfMenus, PRODUCT_TAGS, domainsIn, menuScope, SCOPE_LABEL, MENU_LABEL, ESTHINK_INCLUDED).
App.page('subscriptions', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var L;
  try { L = await App.lib('lib/licensing.js'); } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var st = { rows: L.loadSubscriptions(), search: '', showForm: false, editing: null, form: { name: '', menus: [] } };

  function productBadge(product) {
    var t = L.PRODUCT_TAGS[product] || L.PRODUCT_TAGS.platform;
    return h`<span class="tag" style="font-size:9.5px;border-color:${t.color};color:${t.color}">${t.label}</span>`;
  }
  function fieldLabel(txt) {
    return h`<span style="font-size:12px;color:var(--text-300)">${txt} <span style="color:var(--down)">*</span></span>`;
  }
  function modalHtml() {
    if (!st.showForm) return '';
    var f = st.form;
    var groups = L.MENU_CATALOG.map(function (g) {
      var ids = g.items.map(function (i) { return i[0]; });
      var on = ids.filter(function (id) { return f.menus.indexOf(id) !== -1; }).length;
      var allOn = on === ids.length;
      var items = g.items.map(function (it) {
        var id = it[0], label = it[1];
        var checked = f.menus.indexOf(id) !== -1;
        var isEsthink = id === 'retail';
        var accent = isEsthink ? '#8B5CF6' : 'var(--cyan)';
        var sc = L.menuScope(id);
        var scopeTag = '';
        if (sc !== 'esthink') {
          var tone = sc === 'both' ? 'var(--up)' : 'var(--text-300)';
          scopeTag = h`<span class="tag" style="font-size:8.5px;border-color:${tone};color:${tone};flex-shrink:0">${L.SCOPE_LABEL[sc]}</span>`;
        }
        return h`<button type="button" data-action="subscription-toggle-menu" data-id="${id}" style="display:flex;align-items:center;gap:9px;padding:8px 11px;text-align:left;background:${checked ? (isEsthink ? 'rgba(139,92,246,.12)' : 'var(--cyan-dim, rgba(20,192,255,.1))') : 'var(--bg-overlay)'};border:1px solid ${checked ? accent : 'var(--border-base)'};border-radius:7px;cursor:pointer"><span style="width:16px;height:16px;border-radius:4px;border:1.5px solid ${checked ? accent : 'var(--border-base)'};background:${checked ? accent : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0">${checked ? icon('Check', 11, { style: 'color:#fff' }) : ''}</span><span style="font-size:12px;color:${checked ? 'var(--text-100)' : 'var(--text-200)'};flex:1;min-width:0">${label}</span>${scopeTag}</button>`;
      });
      return h`<div style="margin-bottom:18px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:3px"><span style="font-size:11px;font-weight:700;color:var(--text-200);text-transform:uppercase;letter-spacing:.05em">${g.group}</span><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${on}/${ids.length}</span><button type="button" class="btn-sm-ghost" style="font-size:10px;padding:2px 8px" data-action="subscription-toggle-group" data-group="${g.group}">${allOn ? 'Hapus semua' : 'Pilih semua'}</button></div><div style="font-size:11px;color:var(--text-300);margin-bottom:9px;line-height:1.6">${g.note}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${items}</div></div>`;
    });
    var tenantBox = '';
    if (L.hasEsthinkMenu(f.menus)) {
      var shared = f.menus.filter(function (id) { return L.menuScope(id) === 'both'; });
      var esoptOnly = f.menus.filter(function (id) { return L.menuScope(id) === 'esopt'; });
      var punyaEsopt = L.domainsIn(f.menus).some(function (m) { return m.product === 'esopt'; });
      var sharedTags = shared.length === 0
        ? h`<span style="font-size:11.5px;color:var(--text-300)">Belum ada — tenant hanya mendapat layar inti ESTHINK di atas.</span>`
        : shared.map(function (id) { return h`<span class="tag" style="font-size:9.5px;border-color:var(--up);color:var(--up)">${L.MENU_LABEL[id]}</span>`; });
      var warn = '';
      if (esoptOnly.length > 0 && !punyaEsopt) {
        var names = esoptOnly.map(function (id) { return L.MENU_LABEL[id]; }).join(' · ');
        warn = h`<div style="border-top:1px solid var(--border-dim);padding-top:10px;font-size:11.5px;color:var(--warn);line-height:1.65"><b>${esoptOnly.length} menu tidak akan terlihat</b> oleh tenant ESTHINK-only — ${names}. Menu itu hanya ada di shell ESOPT. <button type="button" class="btn-sm-ghost" style="margin-left:6px;padding:2px 8px;font-size:10.5px;color:var(--warn);text-decoration:underline" data-action="subscription-drop-esopt">hapus centangnya</button></div>`;
      }
      tenantBox = h`<div style="border:1px solid #8B5CF6;border-radius:9px;padding:14px 15px;background:rgba(139,92,246,.06);margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">${icon('Store', 14, { style: 'color:#8B5CF6' })}<span style="font-size:11.5px;font-weight:700;color:#8B5CF6;text-transform:uppercase;letter-spacing:.05em">Yang didapat tenant ESTHINK</span></div><div style="font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px">Otomatis ikut modul ESTHINK</div><div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:11px">${L.ESTHINK_INCLUDED.map(function (x) { return h`<span class="tag" style="font-size:9.5px;max-width:100%">${x}</span>`; })}</div><div style="font-size:11px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px">Dari centang shared &amp; operasional (${shared.length})</div><div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:${esoptOnly.length ? 11 : 0}px">${sharedTags}</div>${warn}</div><div style="border:1px solid #8B5CF6;border-radius:9px;padding:14px 15px;background:rgba(139,92,246,.06)"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">${icon('Store', 14, { style: 'color:#8B5CF6' })}<span style="font-size:11.5px;font-weight:700;color:#8B5CF6;text-transform:uppercase;letter-spacing:.05em">Kuota Outlet ESTHINK</span></div><div style="font-size:11px;color:var(--text-300);margin-bottom:12px;line-height:1.65">ESTHINK dijual per <b>outlet</b> — satu outlet adalah satu titik ukur dengan zona, kamera, dan agregasinya sendiri. Sesuai PRD, <b>outlet adalah satu-satunya yang dibatasi</b>: zona, kamera, retensi, dan user mengikuti outlet, tidak dijual terpisah.</div><div style="font-size:11.5px;color:var(--text-200);line-height:1.7">Kuota outlet <b>tidak diisi di paket</b>. Setiap Module License Retail &amp; F&amp;B menyertakan <b>3 outlet aktif gratis</b>; outlet ke-4 dan seterusnya memerlukan <b>Outlet Add-on License</b> (perpetual, satu license per outlet) yang diterbitkan di <b>Lisensi &amp; Aktivasi</b>.</div></div>`;
    }
    return h`<div data-action="subscription-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Subscription' : 'Tambah Subscription'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:660px;max-width:94vw;max-height:88vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;flex-shrink:0"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Subscription' : 'Tambah Subscription'}</h2><div style="display:flex;align-items:center;gap:10px">${productBadge(L.productOfMenus(f.menus))}<button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="subscription-close">${icon('X', 14)}</button></div></div><div style="padding:18px 20px;overflow-y:auto"><label style="display:flex;flex-direction:column;gap:6px;margin-bottom:18px">${fieldLabel('Nama Subscription')}<input class="input" data-field="subscription-name" placeholder="cth. ESTHINK Growth — 10 Outlet" value="${f.name}"/></label>${groups}${tenantBox}</div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-shrink:0"><span style="font-size:10.5px;color:var(--text-300)">${L.hasEsthinkMenu(f.menus) ? 'Paket ESTHINK · kapasitas outlet dari lisensi' : 'Paket tanpa batas jumlah unit'}</span><div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" data-action="subscription-close">Batal</button><button type="button" class="btn-sm-primary" data-action="subscription-save"${f.name.trim() ? '' : ' disabled'}>${st.editing ? 'Simpan' : 'Tambah'}</button></div></div></div></div>`;
  }

  function render() {
    var search = st.search.toLowerCase();
    var filtered = st.rows.filter(function (s) { return !search || s.name.toLowerCase().indexOf(search) !== -1; });
    var bodyRows = filtered.length === 0
      ? h`<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada paket</td></tr>`
      : filtered.map(function (s) {
          var menus = s.menus || [];
          var perGroup = L.MENU_CATALOG.map(function (g) {
            return { group: g.group, n: g.items.filter(function (i) { return menus.indexOf(i[0]) !== -1; }).length, total: g.items.length };
          });
          var catat = L.hasEsthinkMenu(menus)
            ? h`Kapasitas outlet mengikuti lisensi: 3 bawaan + Outlet Add-on`
            : h`Tanpa batas jumlah unit`;
          var doms = L.domainsIn(menus).map(function (m) { return m.label.replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain';
          return h`<tr><td style="font-weight:500;color:var(--text-100);font-size:12.5px"><span style="display:flex;align-items:center;gap:7px">${icon('CreditCard', 12, { style: 'color:var(--cyan)' })}${s.name}</span><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${menus.length} / ${L.ALL_MENU_IDS.length} menu</span></td><td>${productBadge(s.product || L.productOfMenus(menus))}</td><td style="font-size:11.5px;min-width:230px">${perGroup.map(function (g) { return h`<div style="color:${g.n ? 'var(--text-200)' : 'var(--text-300)'}"><span style="font-family:var(--font-mono)">${g.n}/${g.total}</span> ${g.group}</div>`; })}<div style="font-size:10.5px;color:var(--text-300);margin-top:3px">${doms}</div></td><td style="font-size:11px;color:var(--text-300);max-width:180px;line-height:1.55">${catat}</td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${s.name}" data-action="subscription-edit" data-id="${s.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${s.name}" data-action="subscription-delete" data-id="${s.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
        });
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Lisensi · Subscription</h1><div class="page-sub">Katalog paket — tiap menu ditandai berlaku di produk mana; centang ESTHINK untuk melihat isinya dari sisi pelanggan</div></div><button type="button" class="btn-sm-primary" data-action="subscription-add">${icon('Plus', 13)} Tambah Subscription</button></div><div class="card p-[15px] gap-0" style="padding:11px 14px;margin-bottom:14px;font-size:11.5px;color:var(--text-300);line-height:1.7"><b>Subscription = daftar isi penawaran</b> — sama untuk semua pembeli paket yang sama, tidak menyebut tenant, tanggal, maupun angka kuota. Yang mengikat satu tenant adalah <b>Lisensi</b>: modul mana yang benar-benar hidup, sejak kapan sampai kapan, di instalasi mana, dan berapa outlet (3 bawaan Module License + Outlet Add-on). Satu company berlangganan <b>satu paket</b>; yang memakai dua produk memakai paket bundle. Label <span class="tag" style="font-size:9px">Keduanya</span> pada sebuah menu berarti ia terlihat di ESOPT maupun ESTHINK.</div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-field="subscription-search" aria-label="Cari subscription" placeholder="Cari paket..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} paket</span></div><div class="table-container"><table class="table dtable"><thead><tr><th>Nama Paket</th><th>Produk</th><th>Isi Paket</th><th>Catatan</th><th>Aksi</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div>${modalHtml()}</div>`);
  }
  function byId(id) { return st.rows.find(function (s) { return s.id === id; }); }
  function toggleMenu(id) {
    var idx = st.form.menus.indexOf(id);
    st.form.menus = idx !== -1 ? st.form.menus.filter(function (m) { return m !== id; }) : st.form.menus.concat([id]);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'subscription-backdrop') { if (e.target === t) { st.showForm = false; render(); } return; }
    if (act === 'subscription-close') { st.showForm = false; render(); return; }
    if (act === 'subscription-add') { st.editing = null; st.form = { name: '', menus: [] }; st.showForm = true; render(); return; }
    if (act === 'subscription-edit') { var s = byId(t.getAttribute('data-id')); if (s) { st.editing = s; st.form = { name: s.name, menus: (s.menus || []).slice() }; st.showForm = true; render(); } return; }
    if (act === 'subscription-delete') { st.rows = L.removeSubscription(t.getAttribute('data-id')); render(); return; }
    if (act === 'subscription-save') {
      if (!st.form.name.trim()) return;
      var payload = { name: st.form.name.trim(), menus: st.form.menus };
      st.rows = st.editing ? L.updateSubscription(st.editing.id, payload) : L.addSubscription(payload);
      st.showForm = false; render(); return;
    }
    if (act === 'subscription-toggle-menu') { toggleMenu(t.getAttribute('data-id')); render(); return; }
    if (act === 'subscription-toggle-group') {
      var g = L.MENU_CATALOG.find(function (x) { return x.group === t.getAttribute('data-group'); });
      if (g) {
        var ids = g.items.map(function (i) { return i[0]; });
        var allOn = ids.every(function (id) { return st.form.menus.indexOf(id) !== -1; });
        st.form.menus = allOn
          ? st.form.menus.filter(function (m) { return ids.indexOf(m) === -1; })
          : Array.from(new Set(st.form.menus.concat(ids)));
      }
      render(); return;
    }
    if (act === 'subscription-drop-esopt') {
      st.form.menus = st.form.menus.filter(function (id) { return L.menuScope(id) !== 'esopt'; }); render(); return;
    }
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null;
    if (!f) return;
    if (f === 'subscription-search') {
      st.search = c.value; render();
      var n = el.querySelector('[data-field="subscription-search"]');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    } else if (f === 'subscription-name') {
      st.form.name = c.value;
      var b = el.querySelector('[data-action="subscription-save"]');
      if (b) b.disabled = !c.value.trim();
    }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); };
});
