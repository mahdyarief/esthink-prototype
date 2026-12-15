// Sites — port of HEAD:src/screens/Sites.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/api.js (Sites, Assets, nextCode), lib/locations.js (cityNames),
// lib/locationHierarchy.js (loadNodes), lib/wanEdge.js (loadRoots),
// lib/masterImport.js + lib/csv.js via sites-import.js (ImportMaster port).
App.page('sites', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var API = null, cityNames = null, loadLocNodes = null, loadRoots = null, MI = null, CSV = null;
  try {
    await App.load('js/pages/esopt/settings/components/sites-import.js');
    API = await App.lib('lib/api.js');
    var LOC = await App.lib('lib/locations.js'); cityNames = LOC.cityNames;
    var LH = await App.lib('lib/locationHierarchy.js'); loadLocNodes = LH.loadNodes;
    var WE = await App.lib('lib/wanEdge.js'); loadRoots = WE.loadRoots;
    MI = await App.lib('lib/masterImport.js');
    CSV = await App.lib('lib/csv.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var TIMEZONES = ['WIB (UTC+7)', 'WITA (UTC+8)', 'WIT (UTC+9)'];
  var RADIUS_DEFAULT_M = 500, RADIUS_MIN_M = 50, RADIUS_MAX_M = 20000;
  var INPUT = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';
  function fromDB(s) {
    return { _uuid: s.id, id: s.code, code: s.site_code, name: s.name, address: s.address, city: s.city, province: s.province == null ? '' : s.province, country: s.country == null ? '' : s.country, tz: s.tz, lat: Number(s.lat) || 0, lon: Number(s.lon) || 0, assets: s.asset_count == null ? 0 : s.asset_count, active: s.active, geofence: !!s.geofence, geofence_radius_m: s.geofence_radius_m == null ? '' : s.geofence_radius_m, hier_node: s.hier_node == null ? '' : s.hier_node, hier_name: s.hier_name == null ? '' : s.hier_name };
  }
  function toDB(f) {
    return { site_code: f.code, name: f.name, address: f.address, city: f.city, province: f.province || null, country: f.country || null, tz: f.tz, lat: f.lat === '' ? null : parseFloat(f.lat), lon: f.lon === '' ? null : parseFloat(f.lon), asset_count: Number(f.assets) || 0, active: f.active, hier_node: f.hier_node || null, geofence: !!f.geofence, geofence_radius_m: f.geofence ? Number(f.geofence_radius_m) : null };
  }
  var EMPTY_FORM = { name: '', code: '', address: '', city: '', province: '', country: '', tz: 'WIB (UTC+7)', lat: '', lon: '', assets: 0, active: true, hier_node: '', hier_name: '', geofence: false, geofence_radius_m: '' };
  var st = { sites: null, err: null, search: '', assets: [], roots: {}, showModal: false, showImport: false, editing: null, form: Object.assign({}, EMPTY_FORM), saved: false, busy: false, cities: [], hierSites: [] };
  var timers = [], impCleanup = null, disposed = false;

  function field(label, control, required, half) {
    return h`<div style="margin-bottom:14px;grid-column:span ${half ? 1 : 2}"><label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">${label}${required ? h`<span style="color:var(--down);margin-left:2px">*</span>` : ''}</label>${control}</div>`;
  }
  function load() {
    if (!tenantId) return;
    API.Sites.list(tenantId).then(function (rows) { if (!disposed) { st.sites = (rows || []).map(fromDB); render(); } }).catch(function (e) { if (!disposed) { st.err = e.message; render(); } });
  }
  function radiusErr() {
    if (!st.form.geofence) return null;
    var r = Number(st.form.geofence_radius_m);
    if (!st.form.geofence_radius_m) return 'Radius geofence wajib diisi.';
    if (!(r >= RADIUS_MIN_M && r <= RADIUS_MAX_M)) return 'Radius geofence harus antara ' + RADIUS_MIN_M + ' dan ' + RADIUS_MAX_M.toLocaleString('id-ID') + ' meter.';
    if (st.form.lat === '' || st.form.lon === '') return 'Geofence memerlukan koordinat site (latitude & longitude).';
    return null;
  }
  async function handleSave() {
    if (!st.form.name.trim() || !st.form.code.trim() || st.busy) return;
    var re = radiusErr(); if (re) { st.err = re; render(); return; }
    st.err = null; st.busy = true; render();
    try {
      if (st.editing) await API.Sites.update(st.editing._uuid, toDB(st.form));
      else { var code = await API.nextCode(tenantId, 'sites', 'ST'); await API.Sites.create(tenantId, Object.assign({ code: code }, toDB(st.form))); }
      st.saved = true; load();
      timers.push(setTimeout(function () { st.showModal = false; st.saved = false; st.busy = false; if (!disposed) render(); }, 800));
    } catch (e) { st.err = e.message; st.busy = false; }
    render();
  }
  function render() {
    var rows = st.sites || [];
    var q = st.search.toLowerCase();
    var filtered = rows.filter(function (s) { return s.name.toLowerCase().indexOf(q) !== -1 || (s.code || '').toLowerCase().indexOf(q) !== -1 || (s.city || '').toLowerCase().indexOf(q) !== -1; });
    var activeSites = rows.filter(function (s) { return s.active; }).length;
    var totalAssets = rows.filter(function (s) { return s.active; }).reduce(function (n, s) { return n + s.assets; }, 0);
    var kpis = [
      { label: 'Total Site', val: rows.length, color: 'var(--text-100)' },
      { label: 'Site Aktif', val: activeSites, color: 'var(--up)' },
      { label: 'Site Nonaktif', val: rows.length - activeSites, color: 'var(--text-300)' },
      { label: 'Total Aset (Aktif)', val: totalAssets, color: 'var(--cyan)' }
    ];
    var body;
    if (st.sites === null) {
      body = h`<tr><td colspan="14" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
    } else if (filtered.length === 0) {
      body = h`<tr><td colspan="14" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada site</td></tr>`;
    } else {
      body = filtered.map(function (s) {
        var hs = st.hierSites.find(function (n) { return n.id === s.hier_node; }) || st.hierSites.find(function (n) { return n.name === s.hier_name; });
        var hierCell = hs ? h`<span style="font-size:12px;color:var(--text-200)">${hs.name}</span>` : h`<span style="font-size:11px;color:var(--warn)" title="Aset &amp; agent di site ini belum punya tempat di Hierarki Lokasi">belum dipetakan</span>`;
        var root = st.roots[s.name] || null;
        var rootCell;
        if (!root) rootCell = h`<span style="font-size:11px;color:var(--warn)" title="Tetapkan di Network Topology — pilih site lalu pilih root site">belum ditetapkan</span>`;
        else {
          var a = st.assets.find(function (x) { return x.name === root.asset; });
          rootCell = h`<div style="display:flex;flex-direction:column;gap:2px" title="Ditetapkan ${root.by} dari Network Topology"><span style="font-size:12px;color:var(--text-200)"><span style="color:var(--cyan);font-weight:700;margin-right:4px">R</span>${root.asset}${!a ? h`<span style="font-size:9.5px;color:var(--warn);margin-left:5px" title="Terlihat lewat LLDP tapi tidak terdaftar sebagai aset">belum terdaftar</span>` : ''}</span><span style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono)">${root.by} · ${root.at ? new Date(root.at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) : ''}</span></div>`;
        }
        var geo = (s.geofence && s.geofence_radius_m) ? h`<span class="badge badge-up" style="font-family:var(--font-mono);font-size:10px">${Number(s.geofence_radius_m) >= 1000 ? (Number(s.geofence_radius_m) / 1000).toLocaleString('id-ID') + ' km' : Number(s.geofence_radius_m) + ' m'}</span>` : h`<span style="font-size:11.5px;color:var(--text-300)">—</span>`;
        return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${s.id}</td><td><div style="display:flex;align-items:center;gap:6px">${icon('MapPin', 11, { style: 'color:' + (s.active ? 'var(--cyan)' : 'var(--text-300)') + ';flex-shrink:0' })}<span style="font-weight:500;color:var(--text-100);font-size:12.5px">${s.name}</span></div></td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${s.code}</td><td>${hierCell}</td><td>${rootCell}</td><td style="font-size:11.5px;color:var(--text-300);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.address}</td><td style="font-size:12px;color:var(--text-200)">${s.country || '—'}</td><td style="font-size:12px;color:var(--text-200)">${s.province || '—'}</td><td style="font-size:12px;color:var(--text-200)">${s.city}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${s.tz}</td><td style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}</td><td>${geo}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--text-100);text-align:right">${s.assets}</td><td>${s.active ? h`<span class="badge badge-up">Aktif</span>` : h`<span class="badge">Nonaktif</span>`}</td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit" data-action="site-edit" data-id="${s._uuid}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="${s.active ? 'Nonaktifkan' : 'Aktifkan'}" aria-label="${s.active ? 'Nonaktifkan' : 'Aktifkan'}" data-action="site-toggle" data-id="${s._uuid}" style="padding:3px 8px;color:${s.active ? 'var(--down)' : 'var(--up)'}">${icon('Power', 12)}</button></div></td></tr>`;
      });
    }
    var modal = '';
    if (st.showModal) {
      var f = st.form;
      var hierVal = f.hier_node || ((st.hierSites.find(function (n) { return n.name === f.hier_name; }) || {}).id || '');
      modal = h`<div data-action="site-modal-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Site' : 'Tambah Site'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:540px;max-width:calc(100vw - 32px);max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><div><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Site' : 'Tambah Site Baru'}</h2><div style="font-size:11px;color:var(--text-300);margin-top:2px">${st.editing ? st.editing.id : 'Site baru akan otomatis mendapat ID'}</div></div><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="site-close">${icon('X', 14)}</button></div><div style="padding:20px;overflow-y:auto;flex:1"><div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">${field('Nama Site', h`<input class="input" data-field="site-name" placeholder="cth. Kantor Cabang Surabaya" value="${f.name}" style="${INPUT}"/>`, true)}${field('Kode Site', h`<input class="input" data-field="site-code" placeholder="cth. SBY-01" value="${f.code}" style="${INPUT}"/>`, true, true)}${field('Hierarki Lokasi (node SITE)', h`<select class="select w-full" data-field="site-hier" style="${INPUT};cursor:pointer"><option value="">${st.hierSites.length ? '— belum dipetakan —' : '— belum ada site di Hierarki Lokasi —'}</option>${st.hierSites.map(function (n) { return h`<option value="${n.id}"${n.id === hierVal ? ' selected' : ''}>${n.name}</option>`; })}</select>`)}<div style="grid-column:span 2;font-size:10.5px;color:var(--text-300);margin-top:-10px;margin-bottom:12px;line-height:1.5">Rantainya: probe agent menunjuk ke site ini, site ini menunjuk ke satu node SITE di Hierarki Lokasi. Aset yang dipantau agent tersebut otomatis berada di cabang itu.</div>${field('Alamat', h`<input class="input" data-field="site-address" placeholder="Nama jalan, nomor" value="${f.address}" style="${INPUT}"/>`)}${field('Negara', h`<input class="input" data-field="site-country" placeholder="cth. Indonesia" value="${f.country}" style="${INPUT}"/>`, false, true)}${field('Provinsi', h`<input class="input" data-field="site-province" placeholder="cth. DKI Jakarta" value="${f.province}" style="${INPUT}"/>`, false, true)}${field('Kota', h`<select class="select w-full" data-field="site-city" style="${INPUT};cursor:pointer"><option value="">— Pilih kota —</option>${f.city && st.cities.indexOf(f.city) === -1 ? h`<option value="${f.city}" selected>${f.city}</option>` : ''}${st.cities.map(function (c) { return h`<option value="${c}"${c === f.city ? ' selected' : ''}>${c}</option>`; })}</select>`, false, true)}${field('Latitude', h`<input class="input" data-field="site-lat" placeholder="-6.2297" type="number" step="0.0001" value="${f.lat}" style="${INPUT}"/>`, false, true)}${field('Longitude', h`<input class="input" data-field="site-lon" placeholder="106.8295" type="number" step="0.0001" value="${f.lon}" style="${INPUT}"/>`, false, true)}${field('Geofence', h`<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;padding-top:6px"><input class="input" type="checkbox" data-field="site-geofence"${f.geofence ? ' checked' : ''}/> Aktifkan area geofence</label>`, false, true)}${field(f.geofence ? 'Radius (meter) *' : 'Radius (meter)', h`<input class="input" data-field="site-radius" style="${INPUT};opacity:${f.geofence ? 1 : 0.5}" type="number" min="${RADIUS_MIN_M}" max="${RADIUS_MAX_M}" step="50"${f.geofence ? '' : ' disabled'} placeholder="${RADIUS_DEFAULT_M}" value="${f.geofence_radius_m}"/>`, false, true)}${f.geofence ? h`<div style="grid-column:span 2;margin-top:-8px;margin-bottom:12px;font-size:11px;color:var(--text-300);line-height:1.55">Lingkaran berpusat di koordinat site. Dipakai Live Map dan aturan kendaraan masuk/keluar area. Isi ${RADIUS_MIN_M}–${RADIUS_MAX_M.toLocaleString('id-ID')} meter; radius di bawah ${RADIUS_DEFAULT_M} m berisiko terlewati karena posisi kendaraan hanya dikirim tiap beberapa detik.</div>` : ''}${field('Timezone', h`<select class="select w-full" data-field="site-tz" style="${INPUT};cursor:pointer">${TIMEZONES.map(function (t) { return h`<option${t === f.tz ? ' selected' : ''}>${t}</option>`; })}</select>`, false, true)}${field('Status', h`<select class="select w-full" data-field="site-active" style="${INPUT};cursor:pointer"><option value="aktif"${f.active ? ' selected' : ''}>Aktif</option><option value="nonaktif"${!f.active ? ' selected' : ''}>Nonaktif</option></select>`, false, true)}</div></div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;align-items:center;gap:8px">${st.err ? h`<span style="flex:1;font-size:11.5px;color:var(--down);line-height:1.45">${st.err}</span>` : ''}<button type="button" class="btn-sm-outline" data-action="site-close">Batal</button><button type="button" class="btn-sm-primary" data-action="site-save" style="min-width:100px;justify-content:center"${st.busy ? ' disabled' : ''}>${st.saved ? '✓ Tersimpan' : st.editing ? 'Simpan Perubahan' : 'Tambah Site'}</button></div></div></div>`;
    }
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Sites</h1><div class="page-sub">Kelola lokasi &amp; kantor cabang — ${activeSites} aktif dari ${rows.length} total</div></div><div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" style="display:flex;align-items:center;gap:6px" data-action="site-import">${icon('Upload', 13)} Import</button><button type="button" class="btn-sm-primary" style="display:flex;align-items:center;gap:6px" data-action="site-add">${icon('Plus', 13)} Tambah Site</button></div></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}</div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-field="site-search" aria-label="Cari site" placeholder="Cari nama, kode, atau kota..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} site</span></div><div class="table-container"><table class="table dtable" style="min-width:1100px"><thead><tr><th>ID</th><th>Nama Site</th><th>Kode</th><th>Hierarki Lokasi</th><th>Perangkat Root</th><th>Alamat</th><th>Negara</th><th>Provinsi</th><th>Kota</th><th>Timezone</th><th>Koordinat</th><th>Geofence</th><th>Aset</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${body}</tbody></table></div></div><div data-sites-imp-host></div>${modal}</div>`);
    if (st.showImport && !impCleanup) {
      var host = el.querySelector('[data-sites-imp-host]');
      impCleanup = window.__sitesImport.mountImport(host, {
        MI: MI, CSV: CSV, defId: 'site',
        existingKeys: rows.map(function (r) { return r.code; }),
        onClose: function () { st.showImport = false; if (impCleanup) { impCleanup(); impCleanup = null; } if (!disposed) render(); },
        onApply: async function (list) {
          var byCode = {};
          rows.forEach(function (r) { byCode[String(r.code).toLowerCase()] = r; });
          for (var i = 0; i < list.length; i++) {
            var r0 = list[i];
            var f = { code: r0.code, name: r0.name, address: r0.address || '', city: r0.city || '', province: r0.province || '', country: r0.country || '', tz: r0.tz || 'WIB (UTC+7)', lat: r0.lat == null ? '' : r0.lat, lon: r0.lon == null ? '' : r0.lon, assets: 0, active: true, hier_node: '', geofence: false, geofence_radius_m: '' };
            var found = byCode[String(r0.code).toLowerCase()];
            if (found) await API.Sites.update(found._uuid, toDB(f));
            else { var code = await API.nextCode(tenantId, 'sites', 'ST'); await API.Sites.create(tenantId, Object.assign({ code: code }, toDB(f))); }
          }
          load();
        }
      });
    }
  }
  function openCreate() { st.editing = null; st.form = Object.assign({}, EMPTY_FORM); st.err = null; st.saved = false; st.showModal = true; st.cities = cityNames(tenantId); render(); }
  function openEdit(s) { st.editing = s; st.form = Object.assign({}, s, { lat: String(s.lat), lon: String(s.lon) }); st.err = null; st.saved = false; st.showModal = true; st.cities = cityNames(tenantId); render(); }
  async function toggleActive(s) { try { await API.Sites.update(s._uuid, { active: !s.active }); load(); } catch (e) { st.err = e.message; render(); } }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'site-modal-backdrop') { if (e.target === t) { st.showModal = false; render(); } return; }
    var row = t.getAttribute('data-id') && st.sites ? st.sites.find(function (s) { return s._uuid === t.getAttribute('data-id'); }) : null;
    if (act === 'site-add') openCreate();
    else if (act === 'site-import') { st.showImport = true; render(); }
    else if (act === 'site-close') { st.showModal = false; render(); }
    else if (act === 'site-save') handleSave();
    else if (act === 'site-edit' && row) openEdit(row);
    else if (act === 'site-toggle' && row) toggleActive(row);
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null; if (!f) return;
    if (f === 'site-search') { st.search = c.value; render(); var n = el.querySelector('[data-field="site-search"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } return; }
    if (f === 'site-name') st.form.name = c.value;
    else if (f === 'site-code') { st.form.code = c.value.toUpperCase(); c.value = st.form.code; }
    else if (f === 'site-address') st.form.address = c.value;
    else if (f === 'site-country') st.form.country = c.value;
    else if (f === 'site-province') st.form.province = c.value;
    else if (f === 'site-lat') st.form.lat = c.value;
    else if (f === 'site-lon') st.form.lon = c.value;
    else if (f === 'site-radius') st.form.geofence_radius_m = c.value;
  }
  function onChange(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null; if (!f) return;
    var rerenderFields = { 'site-hier': function () { st.form.hier_node = c.value; }, 'site-city': function () { st.form.city = c.value; }, 'site-tz': function () { st.form.tz = c.value; }, 'site-active': function () { st.form.active = c.value === 'aktif'; }, 'site-geofence': function () { st.form.geofence = c.checked; if (c.checked && !st.form.geofence_radius_m) st.form.geofence_radius_m = RADIUS_DEFAULT_M; if (!c.checked) st.form.geofence_radius_m = ''; } };
    if (rerenderFields[f]) { rerenderFields[f](); if (f === 'site-geofence') render(); }
  }
  function onKeydown(e) { if (e.key === 'Escape' && st.showModal) { st.showModal = false; render(); } }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange); el.addEventListener('keydown', onKeydown);
  st.cities = cityNames(tenantId);
  st.hierSites = loadLocNodes(tenantId).filter(function (n) { return n.levelCode === 'SITE'; });
  if (tenantId) {
    st.roots = loadRoots(tenantId) || {};
    API.Assets.list(tenantId).then(function (r) { if (!disposed) { st.assets = r || []; render(); } }).catch(function () {});
  }
  load(); render();
  return function cleanup() {
    disposed = true;
    timers.forEach(clearTimeout);
    if (impCleanup) impCleanup();
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); el.removeEventListener('keydown', onKeydown);
  };
});
