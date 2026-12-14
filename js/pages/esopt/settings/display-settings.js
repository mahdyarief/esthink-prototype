// Display — port of HEAD:src/screens/DisplaySettings.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/displaySettings.js (DEFAULT_DISPLAY, loadDisplay, saveDisplay), lib/topoIcons.js (DEVICE_TYPES, MAX_ICON_BYTES, loadIcons, setIcon).
App.page('display-settings', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var Disp, Topo;
  try {
    Disp = await App.lib('lib/displaySettings.js');
    Topo = await App.lib('lib/topoIcons.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var role = (ctx.state && ctx.state.role) || null;
  var isAdmin = role === 'super_admin';
  var st = { display: Disp.loadDisplay(tenantId), icons: Topo.loadIcons(tenantId), iconErr: null };
  var ROWS = [
    { key: 'showSlaSection', label: 'Tampilkan section Kontrak SLA', sub: 'Hide/show tabel & widget Kontrak SLA Berisiko di Dashboard Finansial' }
  ];

  function render() {
    var pref = '';
    if (isAdmin) {
      var rows = ROWS.map(function (r, i) {
        var on = !!st.display[r.key];
        return h`<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;border-top:${i ? '1px solid var(--border-dim)' : 'none'}"><div><div style="font-size:13px;color:var(--text-100);font-weight:500">${r.label}</div><div style="font-size:11px;color:var(--text-300);margin-top:3px">${r.sub}</div></div><button type="button" data-action="display-toggle" data-key="${r.key}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${on ? 'Sembunyikan' : 'Tampilkan'} ${r.label}" style="width:42px;height:23px;border-radius:12px;border:none;cursor:pointer;flex-shrink:0;background:${on ? 'var(--cyan)' : 'var(--bg-overlay)'};position:relative;transition:background var(--t-fast);box-shadow:${on ? 'none' : 'inset 0 0 0 1px var(--border-base)'}"><span style="position:absolute;top:2px;left:${on ? 21 : 2}px;width:19px;height:19px;border-radius:50%;background:#fff;transition:left var(--t-fast)"></span></button></div>`;
      });
      pref = h`<div class="sect-lbl mb-3">Preferensi Tampilan</div><div class="card p-[15px] gap-0" style="max-width:620px;padding:0;overflow:hidden;margin-bottom:20px">${rows}</div>`;
    }
    var tiles = Topo.DEVICE_TYPES.map(function (t) {
      var uri = st.icons[t.key];
      return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;background:var(--bg-overlay)"><div style="width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:var(--bg-surface);border-radius:8px;border:1px solid var(--border-dim);overflow:hidden">${uri ? h`<img src="${uri}" alt="${t.label}" style="max-width:100%;max-height:100%;object-fit:contain"/>` : icon('Image', 22, { style: 'color:var(--text-300)' })}</div><div style="font-size:12px;font-weight:600;color:var(--text-100)">${t.label}</div><div style="display:flex;gap:6px"><button type="button" class="btn-sm-outline" data-action="display-pick-icon" data-type="${t.key}">${icon('Upload', 11)} ${uri ? 'Ganti' : 'Unggah'}</button>${uri ? h`<button type="button" class="btn-sm-ghost" aria-label="Hapus ikon ${t.label}" data-action="display-remove-icon" data-type="${t.key}">${icon('Trash2', 12, { style: 'color:var(--down)' })}</button>` : ''}</div><input data-icon-input="${t.key}" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" style="display:none"/></div>`;
    });
    var err = st.iconErr ? h`<div style="font-size:12px;color:var(--down);margin-top:12px">${st.iconErr}</div>` : '';
    el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Display</h1><div class="page-sub">${isAdmin ? 'Atur tampilan dashboard & ikon perangkat Network Topology (per tenant)' : 'Atur ikon perangkat Network Topology (per tenant)'}</div></div>${pref}<div class="sect-lbl mb-3">Ikon Perangkat — Network Topology</div><div class="card p-[15px] gap-0" style="max-width:720px"><div style="font-size:11.5px;color:var(--text-300);margin-bottom:12px">Unggah ikon PNG per tipe perangkat untuk menggantikan bentuk default di Network Topology.</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">${tiles}</div>${err}<div style="font-size:11px;color:var(--text-300);margin-top:12px">Disarankan PNG transparan persegi (mis. 128×128), maks ${Math.round(Topo.MAX_ICON_BYTES / 1024)} KB. Node tanpa ikon kustom memakai bentuk default.</div></div><div style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:11.5px;color:var(--text-300)">${icon('Monitor', 13, { style: 'color:var(--cyan)' })} Perubahan tersimpan otomatis &amp; berlaku saat membuka kembali screen terkait.</div></div>`);
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'display-toggle') {
      var key = t.getAttribute('data-key');
      var next = Object.assign({}, st.display); next[key] = !next[key];
      Disp.saveDisplay(tenantId, next); st.display = next; render();
    } else if (act === 'display-pick-icon') {
      var inp = el.querySelector('[data-icon-input="' + t.getAttribute('data-type') + '"]');
      if (inp) inp.click();
    } else if (act === 'display-remove-icon') {
      st.icons = Object.assign({}, Topo.setIcon(tenantId, t.getAttribute('data-type'), null)); render();
    }
  }
  function onChange(e) {
    var inp = e.target;
    if (!inp || !inp.getAttribute || !inp.getAttribute('data-icon-input')) return;
    var type = inp.getAttribute('data-icon-input');
    var file = inp.files && inp.files[0];
    inp.value = '';
    if (!file) return;
    st.iconErr = null;
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/.test(file.type)) { st.iconErr = 'Format harus PNG/JPG/SVG/WebP.'; render(); return; }
    if (file.size > Topo.MAX_ICON_BYTES) { st.iconErr = 'Ukuran maksimal ' + Math.round(Topo.MAX_ICON_BYTES / 1024) + ' KB. File Anda ' + Math.round(file.size / 1024) + ' KB.'; render(); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try { st.icons = Object.assign({}, Topo.setIcon(tenantId, type, reader.result)); }
      catch (err2) { st.iconErr = 'Gagal menyimpan — kemungkinan kuota penyimpanan penuh. Coba ikon lebih kecil.'; }
      render();
    };
    reader.readAsDataURL(file);
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
