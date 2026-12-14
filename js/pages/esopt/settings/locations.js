// Location Master — port of HEAD:src/screens/LocationMaster.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/locations.js (loadLocations, addLocation, updateLocation, removeLocation), lib/countries.js (countryNames).
App.page('locations', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var LOC = null, countries = [];
  try { LOC = await App.lib('lib/locations.js'); var C = await App.lib('lib/countries.js'); countries = C.countryNames(ctx.tenantId || null); } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var PROVINCES = ['DKI Jakarta','Jawa Barat','Jawa Tengah','Jawa Timur','Banten','DI Yogyakarta','Bali','Sumatera Utara','Sumatera Selatan','Sulawesi Selatan','Kalimantan Timur','Lainnya'];
  var EMPTY = { name: '', country: 'Indonesia', province: 'DKI Jakarta', active: true };
  var INPUT = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';
  var st = { rows: LOC.loadLocations(tenantId), search: '', showForm: false, editing: null, form: Object.assign({}, EMPTY) };
  function field(label, control) { return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`; }
  function render() {
    var s = st.search.toLowerCase();
    var filtered = st.rows.filter(function (l) { return !s || l.name.toLowerCase().indexOf(s) !== -1 || (l.province || '').toLowerCase().indexOf(s) !== -1 || (l.country || '').toLowerCase().indexOf(s) !== -1; });
    var aktif = st.rows.filter(function (l) { return l.active; }).length;
    var kpis = [{ label: 'Total Lokasi', val: st.rows.length, color: 'var(--text-100)' }, { label: 'Aktif', val: aktif, color: 'var(--up)' }, { label: 'Nonaktif', val: st.rows.length - aktif, color: 'var(--text-300)' }];
    var rowsHtml = filtered.length === 0 ? h`<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada lokasi</td></tr>` : filtered.map(function (l) {
      return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${l.code}</td><td><div style="display:flex;align-items:center;gap:6px">${icon('MapPin', 11, { style: 'color:' + (l.active ? 'var(--cyan)' : 'var(--text-300)') + ';flex-shrink:0' })}<span style="font-weight:500;color:var(--text-100);font-size:12.5px">${l.name}</span></div></td><td style="font-size:12px;color:var(--text-200)">${l.country || 'Indonesia'}</td><td style="font-size:12px;color:var(--text-200)">${l.province || '—'}</td><td>${l.active ? h`<span class="badge badge-up">Aktif</span>` : h`<span class="badge">Nonaktif</span>`}</td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit" data-action="location-edit" data-id="${l.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="${l.active ? 'Nonaktifkan' : 'Aktifkan'}" aria-label="${l.active ? 'Nonaktifkan' : 'Aktifkan'}" data-action="location-toggle" data-id="${l.id}" style="padding:3px 8px;color:${l.active ? 'var(--down)' : 'var(--up)'}">${icon('Power', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus" data-action="location-delete" data-id="${l.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
    });
    var modal = '';
    if (st.showForm) {
      var f = st.form;
      modal = h`<div data-action="location-modal-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Lokasi' : 'Tambah Lokasi'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:420px;max-width:calc(100vw - 32px);box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Lokasi' : 'Tambah Lokasi'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="location-close">${icon('X', 14)}</button></div><div style="padding:20px;display:flex;flex-direction:column;gap:14px">${field('Nama Lokasi / Kota', h`<input class="input" data-field="location-name" placeholder="cth. Cirebon" value="${f.name}" style="${INPUT}"/>`)}${field('Negara', h`<input class="input" data-field="location-country" list="lm-countries" placeholder="cth. Indonesia" value="${f.country}" style="${INPUT}"/>`)}${field('Provinsi', h`<input class="input" data-field="location-province" list="lm-provinces" placeholder="cth. Jawa Barat" value="${f.province}" style="${INPUT}"/>`)}<datalist id="lm-countries">${countries.map(function (c) { return h`<option value="${c}"></option>`; })}</datalist><datalist id="lm-provinces">${PROVINCES.map(function (p) { return h`<option value="${p}"></option>`; })}</datalist>${field('Status', h`<select class="select w-full" data-field="location-active" style="cursor:pointer;${INPUT}"><option value="aktif"${f.active ? ' selected' : ''}>Aktif</option><option value="nonaktif"${!f.active ? ' selected' : ''}>Nonaktif</option></select>`)}</div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="location-close">Batal</button><button type="button" class="btn-sm-primary" data-action="location-save"${f.name.trim() ? '' : ' disabled'}>${st.editing ? 'Simpan' : 'Tambah'}</button></div></div></div>`;
    }
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Location Master</h1><div class="page-sub">Master lokasi — Negara · Provinsi · Kota — dipakai di halaman Sites &amp; form lain</div></div><button type="button" class="btn-sm-primary" data-action="location-add">${icon('Plus', 13)} Tambah Lokasi</button></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}</div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-field="location-search" aria-label="Cari lokasi" placeholder="Cari kota / provinsi..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} lokasi</span></div><div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Nama Lokasi</th><th>Negara</th><th>Provinsi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></div>${modal}</div>`);
  }
  function byId(id) { return st.rows.find(function (l) { return l.id === id; }); }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'location-modal-backdrop') { if (e.target === t) { st.showForm = false; render(); } return; }
    var row = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'location-add') { st.editing = null; st.form = Object.assign({}, EMPTY); st.showForm = true; render(); }
    else if (act === 'location-close') { st.showForm = false; render(); }
    else if (act === 'location-save') { if (!st.form.name.trim()) return; st.rows = st.editing ? LOC.updateLocation(tenantId, st.editing.id, st.form) : LOC.addLocation(tenantId, st.form); st.showForm = false; render(); }
    else if (act === 'location-edit' && row) { st.editing = row; st.form = { name: row.name, country: row.country || 'Indonesia', province: row.province, active: row.active }; st.showForm = true; render(); }
    else if (act === 'location-toggle' && row) { st.rows = LOC.updateLocation(tenantId, row.id, { active: !row.active }); render(); }
    else if (act === 'location-delete' && row) { st.rows = LOC.removeLocation(tenantId, row.id); render(); }
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null; if (!f) return;
    if (f === 'location-search') { st.search = c.value; render(); var n = el.querySelector('[data-field="location-search"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
    else if (f === 'location-name') { st.form.name = c.value; var b = el.querySelector('[data-action="location-save"]'); if (b) b.disabled = !c.value.trim(); }
    else if (f === 'location-country') st.form.country = c.value;
    else if (f === 'location-province') st.form.province = c.value;
  }
  function onChange(e) { var c = e.target; if (c && c.getAttribute && c.getAttribute('data-field') === 'location-active') st.form.active = c.value === 'aktif'; }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); };
});
