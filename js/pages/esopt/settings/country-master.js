// Country Master — port of HEAD:src/screens/CountryMaster.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/countries.js (loadCountries, addCountry, updateCountry, removeCountry).
App.page('country-master', async function (el, ctx) {
  var h = App.h;
  var icon = App.icon;
  var C = null;
  try { C = await App.lib('lib/countries.js'); } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var EMPTY = { name: '', iso: '', dial: '', active: true };
  var st = { rows: [], search: '', showForm: false, editing: null, form: Object.assign({}, EMPTY) };
  st.rows = C.loadCountries(tenantId);

  function field(label, control) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  var INPUT = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';

  function render() {
    var search = st.search.toLowerCase();
    var filtered = st.rows.filter(function (c) {
      return !search || c.name.toLowerCase().indexOf(search) !== -1 || (c.iso || '').toLowerCase().indexOf(search) !== -1;
    });
    var aktif = st.rows.filter(function (c) { return c.active; }).length;
    var kpis = [
      { label: 'Total Negara', val: st.rows.length, color: 'var(--text-100)' },
      { label: 'Aktif', val: aktif, color: 'var(--up)' },
      { label: 'Nonaktif', val: st.rows.length - aktif, color: 'var(--text-300)' }
    ];
    var bodyRows = filtered.length === 0
      ? h`<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada negara</td></tr>`
      : filtered.map(function (c) {
        return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.code}</td><td><div style="display:flex;align-items:center;gap:6px">${icon('Globe', 11, { style: 'color:' + (c.active ? 'var(--cyan)' : 'var(--text-300)') + ';flex-shrink:0' })}<span style="font-weight:500;color:var(--text-100);font-size:12.5px">${c.name}</span></div></td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${c.iso || '—'}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${c.dial || '—'}</td><td>${c.active ? h`<span class="badge badge-up">Aktif</span>` : h`<span class="badge">Nonaktif</span>`}</td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit" data-action="country-edit" data-id="${c.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="${c.active ? 'Nonaktifkan' : 'Aktifkan'}" aria-label="${c.active ? 'Nonaktifkan' : 'Aktifkan'}" data-action="country-toggle" data-id="${c.id}" style="padding:3px 8px;color:${c.active ? 'var(--down)' : 'var(--up)'}">${icon('Power', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus" data-action="country-delete" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
      });

    var modal = '';
    if (st.showForm) {
      var f = st.form;
      modal = h`<div data-action="country-modal-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Negara' : 'Tambah Negara'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:420px;max-width:calc(100vw - 32px);box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Negara' : 'Tambah Negara'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="country-close">${icon('X', 14)}</button></div><div style="padding:20px;display:flex;flex-direction:column;gap:14px">${field('Nama Negara', h`<input class="input" data-field="country-name" placeholder="cth. Indonesia" value="${f.name}" style="${INPUT}"/>`)}<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${field('Kode ISO', h`<input class="input" data-field="country-iso" placeholder="cth. ID" value="${f.iso}" style="${INPUT}"/>`)}${field('Kode Telepon', h`<input class="input" data-field="country-dial" placeholder="cth. +62" value="${f.dial}" style="${INPUT}"/>`)}</div>${field('Status', h`<select class="select w-full" data-field="country-active" style="cursor:pointer;${INPUT}"><option value="aktif"${f.active ? ' selected' : ''}>Aktif</option><option value="nonaktif"${!f.active ? ' selected' : ''}>Nonaktif</option></select>`)}</div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="country-close">Batal</button><button type="button" class="btn-sm-primary" data-action="country-save"${f.name.trim() ? '' : ' disabled'}>${st.editing ? 'Simpan' : 'Tambah'}</button></div></div></div>`;
    }

    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Country Master</h1><div class="page-sub">Master negara — dipakai untuk field “Negara” di Location Master &amp; hierarki lokasi</div></div><button type="button" class="btn-sm-primary" data-action="country-add">${icon('Plus', 13)} Tambah Negara</button></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}</div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-field="country-search" aria-label="Cari negara" placeholder="Cari negara / ISO..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} negara</span></div><div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Negara</th><th>ISO</th><th>Kode Telepon</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div>${modal}</div>`);
  }

  function byId(id) { return st.rows.find(function (c) { return c.id === id; }); }
  function save() {
    if (!st.form.name.trim()) return;
    st.rows = st.editing ? C.updateCountry(tenantId, st.editing.id, st.form) : C.addCountry(tenantId, st.form);
    st.showForm = false;
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'country-modal-backdrop') { if (e.target === t) { st.showForm = false; render(); } return; }
    var row = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'country-add') { st.editing = null; st.form = Object.assign({}, EMPTY); st.showForm = true; render(); }
    else if (act === 'country-close') { st.showForm = false; render(); }
    else if (act === 'country-save') save(), render();
    else if (act === 'country-edit' && row) { st.editing = row; st.form = { name: row.name, iso: row.iso || '', dial: row.dial || '', active: row.active }; st.showForm = true; render(); }
    else if (act === 'country-toggle' && row) { st.rows = C.updateCountry(tenantId, row.id, { active: !row.active }); render(); }
    else if (act === 'country-delete' && row) { st.rows = C.removeCountry(tenantId, row.id); render(); }
  }
  function onInput(e) {
    var c = e.target, fieldName = c && c.getAttribute ? c.getAttribute('data-field') : null;
    if (!fieldName) return;
    if (fieldName === 'country-search') { st.search = c.value; render(); var n = el.querySelector('[data-field="country-search"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
    else if (fieldName === 'country-name') { st.form.name = c.value; var b = el.querySelector('[data-action="country-save"]'); if (b) b.disabled = !c.value.trim(); }
    else if (fieldName === 'country-iso') { st.form.iso = c.value.toUpperCase(); c.value = st.form.iso; }
    else if (fieldName === 'country-dial') st.form.dial = c.value;
  }
  function onChange(e) {
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'country-active') st.form.active = c.value === 'aktif';
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();
  return function cleanup() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
  };
});
