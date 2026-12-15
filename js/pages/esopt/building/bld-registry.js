// Building · Asset Registry — port of HEAD:src/screens/BldRegistry.jsx.
// Libs: lib/bldSystems.js, lib/bldAssetTypes.js, lib/bldTypeDetails.js, lib/bldOps.js, lib/bldCompliance.js, lib/deviceProfiles.js, lib/bldCompleteness.js; helper building-ui.js.
App.page('bld-registry', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var BS, BAT, TD, OPS, COMP, DP, BC;
  try {
    await App.load('js/pages/esopt/building/shared/building-ui.js');
    BS = await App.lib('lib/bldSystems.js'); BAT = await App.lib('lib/bldAssetTypes.js');
    TD = await App.lib('lib/bldTypeDetails.js'); OPS = await App.lib('lib/bldOps.js');
    COMP = await App.lib('lib/bldCompliance.js'); DP = await App.lib('lib/deviceProfiles.js');
    BC = await App.lib('lib/bldCompleteness.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var B = window.BldUi, tenantId = ctx.tenantId || null;
  var CRITS = ['Tinggi', 'Sedang', 'Rendah'];
  var RELATION_TYPES = [
    { key: 'chilled', label: 'Menyuplai air dingin ke' },
    { key: 'condenser', label: 'Menyuplai air kondensor ke' },
    { key: 'vrf', label: 'Unit outdoor VRF untuk unit indoor' },
    { key: 'power', label: 'Menyuplai daya ke' },
    { key: 'zone', label: 'Melayani zona' }
  ];
  var ST = { ok: ['Normal', 'badge-up'], warn: ['Perhatian', 'badge-warn'], crit: ['Kritis', 'badge-critical'] };
  var DOCS = [['manual', 'Manual'], ['garansi', 'Garansi'], ['asbuilt', 'As-built']];
  var critC = { Tinggi: 'var(--down)', Sedang: 'var(--warn)', Rendah: 'var(--text-300)' };
  var METRIC = { 'HVAC System': 'Suhu supply', 'Electrical Power': 'Beban', 'Energy/Utility Meter': 'Daya aktif', 'Elevator/Escalator': 'Jumlah trip', 'Lighting System': 'Konsumsi', 'Water/Plumbing': 'Tekanan', 'IAQ Sensor': 'CO₂' };
  function emptyForm() { return { code: '', name: '', cat: '', type: '', locId: '', locIds: [], relasi: [], detail: {}, serial: '', inService: '', pic: '', vendorServis: '', docSt: { manual: 'N/A', garansi: 'N/A', asbuilt: 'N/A' }, crit: 'Sedang', critTouched: false, vendor: '', installed: '', designLife: '', ratedHours: '', opHours: '', condition: '', docs: { manual: false, garansi: false, asbuilt: false }, st: 'ok', conn: '—', profileId: '' }; }
  var st = { rows: [], types: [], places: [], search: '', relDraft: { jenis: '', ke: '' }, form: null, editing: null, err: '', picked: {}, detail: null, qr: null, jenis: false, confirm: null, jenisPreview: null, jenisFile: '', jenisDone: '' };
  try { BC.ensureSampleLinks(tenantId); } catch (e) {}
  st.rows = BS.loadBldSystems(tenantId); st.types = BAT.loadAssetTypes(tenantId); st.places = OPS.assetPlaces(tenantId);
  var wos = OPS.WorkOrders.load(tenantId);
  var profiles = DP.profilesForDomain(tenantId, 'bld');
  function placeOf(s) { return st.places.find(function (p) { return p.id === s.locId; }); }
  function locLabel(s) { var ids = (s.locIds && s.locIds.length) ? s.locIds : [s.locId]; var names = ids.map(function (id) { var p = st.places.find(function (x) { return x.id === id; }); return p ? p.label : null; }).filter(Boolean); return names.length ? names.join(' · ') : (s.loc || ''); }
  function catOf(s) { return (s.cat && BAT.BLD_CATEGORIES.indexOf(BAT.normCat(s.cat)) !== -1) ? BAT.normCat(s.cat) : BAT.catOfType(s.type, st.types); }
  function profilesFor(cat) { return profiles.filter(function (p) { return p.assetType === cat && ((p.status || 'Aktif') === 'Aktif'); }); }
  function relLabel(k) { var t = RELATION_TYPES.find(function (x) { return x.key === k; }); return t ? t.label : k; }
  function filteredRows() { return st.rows.filter(function (s) { return !st.search || (s.code + ' ' + BS.assetName(s) + ' ' + s.type + ' ' + catOf(s) + ' ' + locLabel(s) + ' ' + (s.vendor || '')).toLowerCase().indexOf(st.search.toLowerCase()) !== -1; }); }
  function subtreeOf(id) { var out = [id], q = [id]; while (q.length) { var pid = q.shift(); st.places.filter(function (p) { return p.parentId === pid; }).forEach(function (c) { out.push(c.id); q.push(c.id); }); } return out; }
  function openAdd() { st.editing = null; st.err = ''; st.relDraft = { jenis: '', ke: '' }; st.form = emptyForm(); openFormModal(); }
  function openEdit(s) {
    var p = OPS.sysProfile(s); st.editing = s; st.err = ''; st.relDraft = { jenis: '', ke: '' };
    var f = emptyForm();
    f.code = s.code; f.name = BS.assetName(s); f.cat = catOf(s); f.type = s.type; f.locId = s.locId || ''; f.locIds = s.locIds || (s.locId ? [s.locId] : []); f.relasi = s.relasi || []; f.crit = s.crit || 'Sedang'; f.critTouched = true; f.vendor = s.vendor || ''; f.installed = p.installed; f.designLife = p.designLife; var ti = BAT.typeInfo(st.types, s.type); f.ratedHours = (s.ratedHours != null) ? s.ratedHours : (ti && ti.hours != null ? ti.hours : ''); f.opHours = p.opHours != null ? p.opHours : ''; f.condition = p.condition; f.docs = Object.assign({}, p.docs); f.st = s.st || 'ok'; f.conn = s.conn || '—'; f.profileId = s.profileId || ''; f.detail = s.detail || {}; f.serial = s.serial || ''; f.inService = s.inService || ''; f.pic = s.pic || ''; f.vendorServis = s.vendorServis || ''; f.docSt = Object.assign({ manual: 'N/A', garansi: 'N/A', asbuilt: 'N/A' }, s.docSt || {});
    st.form = f; openFormModal();
  }
  function closeModals() { if (st._modal) { st._modal.close(); st._modal = null; } }
  function pickLocs(ids) {
    var f = st.form;
    var added = ids.filter(function (id) { return f.locIds.indexOf(id) === -1; });
    var removed = f.locIds.filter(function (id) { return ids.indexOf(id) === -1; });
    var next = {}; ids.forEach(function (id) { next[id] = true; });
    added.forEach(function (id) { subtreeOf(id).forEach(function (x) { next[x] = true; }); });
    removed.forEach(function (id) { subtreeOf(id).forEach(function (x) { delete next[x]; }); });
    var list = st.places.map(function (p) { return p.id; }).filter(function (id) { return next[id]; });
    var first = st.places.find(function (x) { return x.id === list[0]; });
    f.locIds = list; f.locId = list[0] || '';
    if (!f.critTouched && first) f.crit = first.crit;
    st.err = ''; syncLocSelect(); syncCritHint();
  }
  function syncLocSelect() {
    if (!st._modal) return;
    var sel = st._modal.el.querySelector('[data-reg="locIds"]');
    if (sel) { Array.prototype.forEach.call(sel.options, function (o) { o.selected = st.form.locIds.indexOf(o.value) !== -1; }); }
    var hint = st._modal.el.querySelector('[data-reg="loc-hint"]');
    if (hint) hint.textContent = st.form.locIds.length ? st.form.locIds.length + ' lokasi dipilih' : '';
  }
  function syncCritHint() { /* crit select updated by re-open on location change is avoided; hint only */ }
  function saveForm() {
    var f = st.form; var code = (f.code || '').trim();
    if (!code || !f.name.trim()) { st.err = 'Kode dan nama aset wajib diisi'; refreshErr(); return; }
    if (st.rows.some(function (r) { return r.code.toLowerCase() === code.toLowerCase() && (!st.editing || r.id !== st.editing.id); })) { st.err = 'Kode ' + code + ' sudah dipakai aset lain'; refreshErr(); return; }
    if (!f.type) { st.err = 'Pilih kategori dan jenis aset'; refreshErr(); return; }
    var miss = (TD.DETAIL_FIELDS[f.type] || []).filter(function (d) { return d.req === 'Wajib' && !String((f.detail && f.detail[d.key]) != null ? f.detail[d.key] : '').trim(); });
    if (miss.length) { st.err = 'Isi dulu: ' + miss.map(function (d) { return d.label; }).join(', '); refreshErr(); return; }
    if (!f.locIds || !f.locIds.length) { st.err = 'Pilih minimal satu lokasi aset dari Hierarki Lokasi'; refreshErr(); return; }
    var rec = Object.assign({}, f); delete rec.critTouched;
    rec.code = code; rec.name = f.name.trim();
    rec.loc = f.locIds.map(function (id) { var p = st.places.find(function (x) { return x.id === id; }); return p ? p.label : ''; }).filter(Boolean).join(' · ');
    rec.lifeSafety = BAT.isLifeSafetyCat(f.cat);
    rec.opHours = f.opHours === '' ? null : Number(f.opHours);
    rec.designLife = Number(f.designLife) || '';
    rec.ratedHours = (f.ratedHours === '' || f.ratedHours == null) ? '' : Number(f.ratedHours);
    st.rows = st.editing ? BS.updateBldSystem(tenantId, st.editing.id, rec) : BS.addBldSystem(tenantId, rec);
    closeModals(); st.form = null; wos = OPS.WorkOrders.load(tenantId); render();
  }
  function refreshErr() { if (st._modal) { var e = st._modal.el.querySelector('[data-reg="err"]'); if (e) e.textContent = st.err; } }
  function selControl(key, val, opts, placeholder, disabled) {
    var id = 'reg-' + key;
    return h`<select id="${id}" class="select w-full" data-reg="${key}" ${disabled ? 'disabled' : ''} style="cursor:pointer"><option value="">${placeholder || '— pilih —'}</option>${opts.map(function (o) { return h`<option value="${o.v}"${o.v === val ? ' selected' : ''}>${o.l}</option>`; })}</select>`;
  }
  function formBody() {
    var f = st.form;
    var typeOpts = [];
    if (f.cat) { var seen = {}; st.types.filter(function (t) { return t.cat === f.cat; }).forEach(function (t) { if (!seen[t.name]) { seen[t.name] = 1; typeOpts.push({ v: t.name, l: t.name }); } }); if (f.type && !seen[f.type]) typeOpts.push({ v: f.type, l: f.type }); }
    var profOpts = f.cat ? profilesFor(f.cat).map(function (p) { return { v: p.id, l: p.name + ' (' + p.protocol + ')' }; }) : [];
    var connRead = f.profileId ? f.conn : (f.conn && f.conn !== '—' ? f.conn + ' · belum ditautkan ke device profile' : 'Terisi setelah device profile dipilih');
    var locControl = h`<select id="reg-locIds" class="select w-full" data-reg="locIds" multiple size="5" style="cursor:pointer">${st.places.map(function (p) { return h`<option value="${p.id}"${f.locIds.indexOf(p.id) !== -1 ? ' selected' : ''}>${'  '.repeat(p.depth || 0)}${p.name} · ${p.level}</option>`; })}</select><div data-reg="loc-hint" style="font-size:10.5px;color:var(--text-300);margin-top:4px">${f.locIds.length ? f.locIds.length + ' lokasi dipilih' : ''}</div>`;
    var detailFields = TD.DETAIL_FIELDS[f.type] || [];
    var relList = (f.relasi || []).map(function (r, i) {
      return h`<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;font-size:12px"><span style="color:var(--text-200)">${relLabel(r.jenis)}</span><span class="tag" style="font-size:10px">${r.ke}</span><button type="button" class="btn-sm-ghost" data-reg-action="rel-remove" data-i="${i}" style="color:var(--down);padding:2px 6px">Hapus</button></div>`;
    });
    var inp = function (key, val, ph, type) { return h`<input id="reg-${key}" class="input" data-reg="${key}" type="${type || 'text'}" placeholder="${ph || ''}" value="${val == null ? '' : val}"/>`; };
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${B.field('Kode aset', inp('code', f.code, 'cth. AHU-L7-01'), { id: 'reg-code' })}
      ${B.field('Nama aset', inp('name', f.name, 'cth. AHU Lantai 7'), { id: 'reg-name' })}
      ${B.field('1 · Kategori (asset type di Device Profile Type)', selControl('cat', f.cat, BAT.BLD_CATEGORIES.map(function (c) { return { v: c, l: c }; }), '— pilih kategori —'), { id: 'reg-cat' })}
      ${B.field('2 · Jenis aset', selControl('type', f.type, typeOpts, f.cat ? '— pilih jenis —' : 'Pilih kategori dulu', !f.cat), { id: 'reg-type' })}
      ${B.field('3 · Device Profile Type', selControl('profileId', f.profileId, profOpts, !f.cat ? 'Pilih kategori dulu' : (profOpts.length ? '— pilih device profile —' : 'Belum ada device profile untuk ' + f.cat), !f.cat), { id: 'reg-profileId' })}
      ${B.field('Sumber data — mengikuti device profile', h`<input id="reg-conn" class="input" data-reg="conn" readOnly value="${connRead}" style="color:var(--text-300)"/>`, { id: 'reg-conn' })}
      <div style="grid-column:1 / -1"><div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Lokasi (dari Hierarki Lokasi)</div>${locControl}</div>
      <div style="grid-column:1 / -1"><div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Hubungan dengan aset lain (untuk analisis dampak dan alert)</div>
        ${(f.relasi || []).length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Belum ada hubungan. Contoh: Chiller menyuplai air dingin ke AHU Data Center.</div>` : ''}
        ${relList}
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center">
          ${h`<select id="reg-rel-jenis" class="select w-full" data-reg="rel-jenis" style="cursor:pointer"><option value="">— jenis hubungan —</option>${RELATION_TYPES.map(function (t) { return h`<option value="${t.key}"${st.relDraft.jenis === t.key ? ' selected' : ''}>${t.label}</option>`; })}</select>`}
          ${h`<select id="reg-rel-ke" class="select w-full" data-reg="rel-ke" style="cursor:pointer"><option value="">— pilih aset tujuan —</option>${st.rows.filter(function (r) { return r.code !== f.code; }).map(function (r) { return h`<option value="${r.code}"${st.relDraft.ke === r.code ? ' selected' : ''}>${r.code} · ${BS.assetName(r)}</option>`; })}</select>`}
          <button type="button" class="btn-sm-outline" data-reg-action="rel-add" ${(!st.relDraft.jenis || !st.relDraft.ke) ? 'disabled' : ''}>Tambah</button>
        </div></div>
      <div style="grid-column:1 / -1"><div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Detail aset sesuai jenis (dari Daftar Kategori &amp; Jenis Aset)</div>
        ${!f.type ? h`<div style="font-size:11.5px;color:var(--text-300)">Pilih jenis aset dulu.</div>` : (detailFields.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Jenis ini tidak punya detail tambahan.</div>` : '')}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${detailFields.map(function (d) {
          var lbl = d.label + (d.unit ? ' (' + d.unit + ')' : '') + (d.req === 'Wajib' ? ' *' : '');
          var ctrl = d.options ? h`<select id="reg-detail-${d.key}" class="select w-full" data-reg-detail="${d.key}" style="cursor:pointer"><option value="">— pilih —</option>${d.options.map(function (o) { return h`<option value="${o}"${String((f.detail || {})[d.key] || '') === o ? ' selected' : ''}>${o}</option>`; })}</select>`
            : h`<input id="reg-detail-${d.key}" class="input" data-reg-detail="${d.key}" type="${d.unit ? 'number' : 'text'}" value="${(f.detail || {})[d.key] == null ? '' : (f.detail || {})[d.key]}"/>`;
          return B.field(lbl, ctrl, { id: 'reg-detail-' + d.key });
        })}
        </div></div>
      ${B.field('Serial number', inp('serial', f.serial, ''), { id: 'reg-serial' })}
      ${B.field('Tanggal pertama in-service / commissioning', inp('inService', f.inService, '', 'date'), { id: 'reg-inService' })}
      ${B.field('Penanggung jawab', inp('pic', f.pic, 'cth. Tim fasilitas'), { id: 'reg-pic' })}
      ${B.field('Vendor servis', inp('vendorServis', f.vendorServis, 'cth. PT Vendor A'), { id: 'reg-vendorServis' })}
      ${TD.DOC_KINDS.map(function (kv) { return B.field(kv[1], selControl('docSt:' + kv[0], (f.docSt || {})[kv[0]] || 'N/A', TD.DOC_STATUS.map(function (o) { return { v: o, l: o }; }), ''), { id: 'reg-docSt-' + kv[0] }); })}
      ${B.field('Criticality — usulan awal dari zonanya', selControl('crit', f.crit, CRITS.map(function (c) { return { v: c, l: c }; }), ''), { id: 'reg-crit' })}
      ${B.field('Vendor', inp('vendor', f.vendor, 'cth. Daikin'), { id: 'reg-vendor' })}
      ${B.field('Tanggal pemasangan', inp('installed', f.installed, '', 'date'), { id: 'reg-installed' })}
      ${B.field('Umur desain (tahun) — dari jenis', inp('designLife', f.designLife, '', 'number'), { id: 'reg-designLife' })}
      ${B.field('Jam operasi kumulatif (dari BMS)', inp('opHours', f.opHours, 'kosong = Not Available', 'number'), { id: 'reg-opHours' })}
      ${B.field('Kondisi inspeksi terakhir', selControl('condition', f.condition, ['Baik', 'Cukup', 'Buruk'].map(function (c) { return { v: c, l: c }; }), 'Belum diinspeksi'), { id: 'reg-condition' })}
      ${B.field('Status', selControl('st', f.st, Object.keys(ST).map(function (k) { return { v: k, l: ST[k][0] }; }), ''), { id: 'reg-st' })}
      <div style="grid-column:1 / -1;display:flex;gap:14px;align-items:center;font-size:12px;color:var(--text-200)"><span style="color:var(--text-300)">Dokumen yang tersedia:</span>${DOCS.map(function (kv) { return h`<label style="display:flex;align-items:center;gap:4px"><input class="input" type="checkbox" data-reg-doc="${kv[0]}" ${f.docs && f.docs[kv[0]] ? 'checked' : ''}/>${kv[1]}</label>`; })}</div>
      ${BAT.isLifeSafetyCat(f.cat) ? h`<div style="grid-column:1 / -1;font-size:11px;color:var(--down)">Kategori life-safety: Work Order aset ini wajib lewat pengujian dan approval.</div>` : ''}
      <div data-reg="err" style="grid-column:1 / -1;font-size:11.5px;color:var(--down)">${st.err}</div>
    </div>`;
  }
  function openFormModal() {
    closeModals();
    st._modal = ui.modal.open({
      title: st.editing ? 'Edit aset — ' + st.editing.code : 'Tambah Aset', width: 660,
      body: formBody(),
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save">${st.editing ? 'Simpan' : 'Tambah'}</button>`,
      onAction: function (a) { if (a === 'save') saveForm(); else closeModals(); },
      onClose: function () { st._modal = null; }
    });
    attachFormListeners(st._modal.el);
  }
  function refreshFormModal() { if (st._modal) { st._modal.setBody(formBody()); attachFormListeners(st._modal.el); } }
  function attachFormListeners(root) {
    root.querySelectorAll('[data-reg]').forEach(function (node) {
      if (node.__regBound) return; node.__regBound = true;
      node.addEventListener('input', function () { onFormInput(node); });
      node.addEventListener('change', function () { onFormInput(node); });
    });
    root.querySelectorAll('[data-reg-detail]').forEach(function (node) {
      if (node.__regBound) return; node.__regBound = true;
      var fn = function () { st.form.detail = st.form.detail || {}; st.form.detail[node.getAttribute('data-reg-detail')] = node.value; st.err = ''; refreshErr(); };
      node.addEventListener('input', fn); node.addEventListener('change', fn);
    });
    root.querySelectorAll('[data-reg-doc]').forEach(function (node) {
      if (node.__regBound) return; node.__regBound = true;
      node.addEventListener('change', function () { st.form.docs[node.getAttribute('data-reg-doc')] = node.checked; });
    });
    root.querySelectorAll('[data-reg-action]').forEach(function (node) {
      if (node.__regBound) return; node.__regBound = true;
      node.addEventListener('click', function () {
        if (node.getAttribute('data-reg-action') === 'rel-remove') { st.form.relasi.splice(Number(node.getAttribute('data-i')), 1); refreshFormModal(); }
        else if (node.getAttribute('data-reg-action') === 'rel-add') {
          if (!st.relDraft.jenis || !st.relDraft.ke) return;
          st.form.relasi = (st.form.relasi || []).filter(function (r) { return !(r.jenis === st.relDraft.jenis && r.ke === st.relDraft.ke); }).concat([{ jenis: st.relDraft.jenis, ke: st.relDraft.ke }]);
          st.relDraft = { jenis: '', ke: '' }; refreshFormModal();
        }
      });
    });
  }
  function selectedValues(sel) { var out = []; Array.prototype.forEach.call(sel.options, function (o) { if (o.selected) out.push(o.value); }); return out; }
  function onFormInput(node) {
    var k = node.getAttribute('data-reg');
    if (k === 'locIds') { pickLocs(selectedValues(node)); return; }
    if (k === 'rel-jenis') { st.relDraft.jenis = node.value; var b = st._modal.el.querySelector('[data-reg-action="rel-add"]'); if (b) b.disabled = !(st.relDraft.jenis && st.relDraft.ke); return; }
    if (k === 'rel-ke') { st.relDraft.ke = node.value; var b2 = st._modal.el.querySelector('[data-reg-action="rel-add"]'); if (b2) b2.disabled = !(st.relDraft.jenis && st.relDraft.ke); return; }
    if (k.indexOf('docSt:') === 0) { st.form.docSt = st.form.docSt || {}; st.form.docSt[k.slice(6)] = node.value; st.err = ''; refreshErr(); return; }
    st.err = ''; refreshErr();
    if (k === 'cat') { st.form.cat = node.value; st.form.type = ''; st.form.profileId = ''; st.form.conn = '—'; refreshFormModal(); return; }
    if (k === 'profileId') { st.form.profileId = node.value; var pr = profiles.find(function (p) { return p.id === node.value; }); st.form.conn = pr ? pr.protocol : '—'; var ci = st._modal.el.querySelector('#reg-conn'); if (ci) ci.value = st.form.profileId ? st.form.conn : (st.form.conn && st.form.conn !== '—' ? st.form.conn + ' · belum ditautkan ke device profile' : 'Terisi setelah device profile dipilih'); return; }
    if (k === 'crit') { st.form.crit = node.value; st.form.critTouched = true; return; }
    if (k === 'type') { var t = BAT.typeInfo(st.types, node.value); st.form.type = node.value; if (t) { st.form.designLife = t.life != null ? t.life : st.form.designLife; st.form.ratedHours = t.hours != null ? t.hours : ''; } refreshFormModal(); return; }
    st.form[k] = node.value;
  }
  function openQr(list) {
    closeModals();
    st._modal = ui.modal.open({
      title: list.length === 1 ? 'Kode QR — ' + list[0].code : 'Lembar label QR — ' + list.length + ' aset', width: list.length === 1 ? 420 : 660,
      body: h`<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">${list.map(function (s) { return B.qrLabel(s.code, BS.assetName(s), locLabel(s)); })}</div><div style="font-size:10.5px;color:var(--text-300);line-height:1.5;margin-top:12px">Kode QR berisi tautan ke halaman aset, bukan data asetnya, jadi label tetap berlaku walau nama atau lokasi berubah. Di prototype ini polanya hanya contoh tampilan dan belum bisa dipindai.</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="print">Cetak</button>`,
      onAction: function (a) { if (a === 'print') window.print(); else closeModals(); },
      onClose: function () { st._modal = null; }
    });
  }
  function openDetail(s) {
    closeModals();
    var p = OPS.sysProfile(s), hh = OPS.healthOf(s, wos);
    var myWo = wos.filter(function (w) { return w.system === s.code; }).sort(function (a, b) { return String(b.opened).localeCompare(String(a.opened)); });
    var myPm = OPS.PMs.load(tenantId).filter(function (x) { return x.system === s.code; });
    var myCert = COMP.loadCompliance(tenantId).filter(function (c) { return c.system === s.code; });
    var myCon = OPS.Contracts.load(tenantId).filter(function (c) { return String(c.systems || '').split(',').map(function (x) { return x.trim(); }).indexOf(s.code) !== -1; });
    var pts = B.history(s.code), max = Math.max.apply(null, pts), min = Math.min.apply(null, pts);
    var cat = catOf(s);
    var path = pts.map(function (v, i) { return (i === 0 ? 'M' : 'L') + (i * 300 / (pts.length - 1)).toFixed(1) + ' ' + (46 - (v - min) / ((max - min) || 1) * 40).toFixed(1); }).join(' ');
    function sect(title, body) { return h`<div style="margin-top:14px"><div style="font-size:11px;color:var(--text-300);font-weight:600;letter-spacing:.04em;margin:6px 0">${title}</div>${body}</div>`; }
    function empty(children) { return h`<div style="font-size:11.5px;color:var(--text-300)">${children}</div>`; }
    var factors = Object.keys(hh.factors).map(function (kkey) {
      var v = hh.factors[kkey];
      return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:8px 10px"><div style="font-size:10.5px;color:var(--text-300)">${v.label} · ${OPS.HEALTH_WEIGHTS[kkey]}%</div><div style="font-size:11.5px;color:var(--text-100)">${v.raw}</div><div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${v.score == null ? 'tidak dihitung' : 'skor ' + Math.round(v.score)}</div></div>`;
    });
    var infoRows = [['Kategori · Jenis', cat + ' · ' + s.type], ['Lokasi', locLabel(s) || 'Belum ditautkan'], ['Criticality', s.crit], ['Vendor', s.vendor || '—'], ['Tanggal pasang', p.installed || '—'], ['Umur desain', p.designLife + ' tahun'], ['Jam operasi', p.opHours == null ? 'Not Available' : Number(p.opHours).toLocaleString('id-ID') + ' jam'], ['Tautan QR', B.assetUrl(s.code)]];
    st._modal = ui.modal.open({
      title: s.code + ' — ' + BS.assetName(s), width: 780,
      body: h`<div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap">${B.qrImage(s.code, 104)}<div style="flex:1 1 320px;display:grid;grid-template-columns:130px 1fr;gap:4px 10px;font-size:12px">${infoRows.map(function (kv) { return h`<span style="color:var(--text-300)">${kv[0]}</span><span style="color:var(--text-100)">${kv[1]}</span>`; })}</div></div>
      ${sect('HEALTH SCORE', h`<div style="font-size:12px;color:var(--text-200);margin-bottom:6px">Skor <b style="font-family:var(--font-mono);color:${OPS.BAND_C[hh.band]}">${hh.score != null ? hh.score : 'N/A'}</b>${hh.score != null ? h` · <b style="color:${OPS.BAND_C[hh.band]}">${hh.band}</b>` : ''}</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">${factors}</div>`)}
      ${sect('BACAAN HISTORIS — ' + ((METRIC[cat] || 'Status online').toUpperCase()) + ' · 14 HARI (SIMULASI)', h`<svg viewBox="0 0 300 52" width="100%" height="64" preserveAspectRatio="none" role="img" aria-label="Grafik bacaan historis"><path d="${path}" fill="none" stroke="var(--cyan)" stroke-width="1.5" vector-effect="non-scaling-stroke"></path></svg>${empty('Menunggu sambungan sumber data (' + ((s.conn && s.conn !== '—') ? s.conn : 'belum ditentukan') + '); grafik ini contoh tampilan.')}`)}
      ${sect('RIWAYAT WORK ORDER (' + myWo.length + ')', myWo.length === 0 ? empty('Belum ada Work Order untuk aset ini.') : h`<div class="table-container"><table class="table dtable"><tbody>${myWo.slice(0, 8).map(function (w) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);white-space:nowrap">${w.code}</td><td style="font-size:10.5px;color:var(--text-300);white-space:nowrap">${B.fmtWhen(w.opened)}</td><td style="font-size:11px">${w.type}</td><td style="font-size:11.5px;color:var(--text-100)">${w.title}</td><td style="font-family:var(--font-mono);font-size:11px;text-align:right">${w.cost ? B.rp(w.cost) : '—'}</td><td><span class="badge ${OPS.WO_STATUS_C[w.status] || ''}" style="font-size:9px">${w.status}</span></td></tr>`; })}</tbody></table></div>`)}
      ${sect('JADWAL PM (' + myPm.length + ')', myPm.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Belum dijadwalkan. <button type="button" class="btn-sm-ghost" data-va3-action="go-maintenance" style="padding:1px 6px;font-size:11px">Buat jadwal</button></div>` : myPm.map(function (x) { var stt = OPS.pmStatus(x, tenantId); return h`<div style="font-size:11.5px;padding:3px 0"><span class="badge ${OPS.PM_STATUS_META[stt].c}" style="font-size:9px;margin-right:6px">${OPS.PM_STATUS_META[stt].l}</span>${x.task} <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">· berikutnya ${x.next}</span></div>`; }))}
      ${sect('SERTIFIKAT & INSPEKSI (' + myCert.length + ')', myCert.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada sertifikat yang dicatat. <button type="button" class="btn-sm-ghost" data-va3-action="go-compliance" style="padding:1px 6px;font-size:11px">Catat</button></div>` : myCert.map(function (c) { var stt = COMP.complianceStatus(c); return h`<div style="font-size:11.5px;padding:3px 0"><span class="badge ${COMP.STATUS_META[stt].c}" style="font-size:9px;margin-right:6px">${COMP.STATUS_META[stt].l}</span>${c.item} <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">· s.d. ${c.expiry}</span></div>`; }))}
      ${sect('KONTRAK VENDOR (' + myCon.length + ')', myCon.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Tidak tercakup kontrak mana pun. <button type="button" class="btn-sm-ghost" data-va3-action="go-contracts" style="padding:1px 6px;font-size:11px">Buka Kontrak &amp; Vendor</button></div>` : myCon.map(function (c) { var pr = OPS.contractStatus(c, tenantId); return h`<div style="font-size:11.5px;padding:3px 0"><span class="badge ${pr[1]}" style="font-size:9px;margin-right:6px">${pr[0]}</span>${c.vendor} · SLA respons ${c.slaRespHrs} jam <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">· s.d. ${c.end}</span></div>`; }))}
      <div style="font-size:10.5px;color:var(--text-300);margin-top:12px">${icon('MapPin', 10)} Halaman yang sama (tanpa biaya) terbuka di ponsel teknisi saat kode QR dipindai.</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="close">Tutup</button>`,
      onAction: function (a) {
        if (a === 'go-maintenance') { closeModals(); ctx.navigate('bld-maintenance'); }
        else if (a === 'go-compliance') { closeModals(); ctx.navigate('bld-compliance'); }
        else if (a === 'go-contracts') { closeModals(); ctx.navigate('bld-contracts'); }
        else closeModals();
      },
      onClose: function () { st._modal = null; }
    });
  }
  function openJenis() {
    closeModals();
    function body() {
      var used = {}; st.rows.forEach(function (a) { used[a.type] = (used[a.type] || 0) + 1; });
      var preview = st.jenisPreview;
      var okRows = preview ? preview.filter(function (r) { return r.ok; }) : [];
      var catsHtml = BAT.BLD_CATEGORIES.map(function (cat) {
        var head = h`<tr style="background:var(--bg-overlay)"><td colspan="6" style="font-size:12px;font-weight:700;color:var(--text-100)">${cat} <span style="font-weight:400;font-size:11px;color:var(--text-300)">· ${st.types.filter(function (t) { return t.cat === cat; }).length} jenis${BAT.isLifeSafetyCat(cat) ? ' · life-safety' : ''}</span></td></tr>`;
        var rowsHtml = st.types.filter(function (t) { return t.cat === cat; }).map(function (t) {
          var n = used[t.name] || 0, bi = BAT.isBuiltinType(t.name);
          return h`<tr><td style="font-size:12px;color:var(--text-100);padding-left:28px">${t.name}</td><td style="font-family:var(--font-mono);text-align:right;font-size:11px">${t.life} thn</td><td style="font-family:var(--font-mono);text-align:right;font-size:11px;color:${t.hours ? 'inherit' : 'var(--text-300)'}">${t.hours ? Number(t.hours).toLocaleString('id-ID') + ' jam' : 'Tidak berlaku'}</td><td style="font-family:var(--font-mono);text-align:right;font-size:11px;color:${n ? 'var(--text-100)' : 'var(--text-300)'}">${n ? n + ' aset' : '—'}</td><td><span class="badge ${bi ? 'badge-unknown' : 'badge-info'}" style="font-size:9px">${bi ? 'Bawaan' : 'Import'}</span></td><td>${bi ? '' : h`<button type="button" class="btn-sm-ghost" aria-label="Hapus jenis ${t.name}" title="${n ? 'Masih dipakai ' + n + ' aset' : 'Hapus'}" ${n > 0 ? 'disabled' : ''} data-reg-action="jenis-del" data-name="${t.name}" style="padding:2px 7px;color:${n ? 'var(--text-300)' : 'var(--down)'}">${icon('Trash2', 12)}</button>`}</td></tr>`;
        });
        return [head].concat(rowsHtml);
      });
      return h`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <label class="btn-sm-primary" style="cursor:pointer">${icon('Upload', 13)} Import berkas CSV<input class="input" type="file" accept=".csv,text/csv,.txt" data-reg-file style="display:none"/></label>
        <button type="button" class="btn-sm-outline" data-reg-action="jenis-template">${icon('Download', 13)} Unduh template</button>
        <button type="button" class="btn-sm-ghost" data-reg-action="jenis-profile">Kelola kategori di Device Profile Type</button>
        ${st.jenisDone ? h`<span style="font-size:11.5px;color:var(--up)">${st.jenisDone}</span>` : ''}
      </div>
      ${preview ? h`<div style="border:1px solid var(--border-base);border-radius:8px;overflow:hidden;margin-top:10px">
        <div style="padding:8px 12px;font-size:12px;color:var(--text-200);display:flex;align-items:center;gap:10px"><span>Pratinjau <b>${st.jenisFile}</b>: ${okRows.length} siap diimpor, ${preview.length - okRows.length} bermasalah</span><span style="margin-left:auto;display:flex;gap:6px"><button type="button" class="btn-sm-ghost" data-reg-action="jenis-cancel">Batal</button><button type="button" class="btn-sm-primary" ${okRows.length ? '' : 'disabled'} data-reg-action="jenis-import">Impor ${okRows.length} baris</button></span></div>
        <div class="table-container"><table class="table dtable"><thead><tr><th>Baris</th><th>Kategori</th><th>Jenis aset</th><th style="text-align:right">Umur desain</th><th style="text-align:right">Jam operasi rated</th><th>Hasil</th></tr></thead><tbody>
        ${preview.length === 0 ? h`<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text-300);font-size:12px">Berkas kosong.</td></tr>` : preview.map(function (r) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.line}</td><td style="font-size:11.5px">${r.cat || '—'}</td><td style="font-size:12px;color:var(--text-100)">${r.name || '—'}</td><td style="font-family:var(--font-mono);text-align:right;font-size:11px">${r.life} thn</td><td style="font-family:var(--font-mono);text-align:right;font-size:11px">${r.hours ? Number(r.hours).toLocaleString('id-ID') : '—'}</td><td style="font-size:11px;color:${r.ok ? 'var(--up)' : 'var(--down)'}">${r.msg}</td></tr>`; })}
        </tbody></table></div></div>` : ''}
      <div class="table-container" style="margin-top:12px"><table class="table dtable"><thead><tr><th>Jenis aset</th><th style="text-align:right">Umur desain</th><th style="text-align:right">Jam operasi rated</th><th style="text-align:right">Dipakai</th><th>Asal</th><th></th></tr></thead><tbody>${catsHtml}</tbody></table></div>
      <div style="font-size:10.5px;color:var(--text-300);line-height:1.5;margin-top:10px">Kategori mengikuti asset type di Device Profile Type dan tidak diatur di sini. Berkas import berisi kolom kategori, jenis_aset, umur_desain_tahun, jam_operasi_rated. Baris yang bermasalah dilewati tanpa membatalkan baris lain. Umur desain dan jam operasi rated menjadi nilai awal saat aset didaftarkan.</div>`;
    }
    st._modal = ui.modal.open({
      title: 'Jenis Aset per Kategori', width: 760, body: body(),
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="close">Tutup</button>`,
      onAction: function (a) { closeModals(); }, onClose: function () { st._modal = null; }
    });
    function refresh() { if (st._modal) { st._modal.setBody(body()); bindJenis(); } }
    function bindJenis() {
      var root = st._modal.el;
      var file = root.querySelector('[data-reg-file]');
      if (file && !file.__b) { file.__b = true; file.addEventListener('change', function () { var f = file.files && file.files[0]; if (!f) return; st.jenisFile = f.name; st.jenisDone = ''; var r = new FileReader(); r.onload = function () { st.jenisPreview = BAT.parseTypeImport(String(r.result), st.types); refresh(); }; r.readAsText(f); file.value = ''; }); }
      root.querySelectorAll('[data-reg-action]').forEach(function (node) {
        if (node.__b) return; node.__b = true;
        node.addEventListener('click', function () {
          var a = node.getAttribute('data-reg-action');
          if (a === 'jenis-template') { var aa = document.createElement('a'); aa.href = URL.createObjectURL(new Blob([BAT.importTemplate()], { type: 'text/csv' })); aa.download = 'template_jenis_aset_building.csv'; aa.click(); URL.revokeObjectURL(aa.href); }
          else if (a === 'jenis-profile') { closeModals(); ctx.navigate('device-profiles'); }
          else if (a === 'jenis-cancel') { st.jenisPreview = null; st.jenisFile = ''; refresh(); }
          else if (a === 'jenis-import') { var ok = (st.jenisPreview || []).filter(function (r) { return r.ok; }); var skipped = st.jenisPreview.length - ok.length; st.types = BAT.saveAssetTypes(tenantId, st.types.concat(ok.map(function (r) { return { cat: r.cat, name: r.name, life: r.life, hours: r.hours }; }))); st.jenisDone = ok.length + ' jenis aset ditambahkan' + (skipped ? ', ' + skipped + ' baris dilewati' : '') + '.'; st.jenisPreview = null; st.jenisFile = ''; refresh(); }
          else if (a === 'jenis-del') { st.types = BAT.saveAssetTypes(tenantId, st.types.filter(function (t) { return t.name !== node.getAttribute('data-name'); })); refresh(); }
        });
      });
    }
    bindJenis();
  }
  function askDelete(s) {
    var open = wos.filter(function (w) { return w.system === s.code && OPS.woOpen(w); });
    var blocked = open.length ? 'Masih ada Work Order yang belum selesai: ' + open.map(function (w) { return w.code; }).join(', ') + '.' : '';
    closeModals();
    st._modal = ui.modal.open({
      title: 'Hapus aset ' + s.code + '?', width: 440,
      body: h`<div style="font-size:12px;color:${blocked ? 'var(--down)' : 'var(--text-200)'};line-height:1.6">${blocked ? blocked + ' Selesaikan atau batalkan dulu sebelum aset dihapus.' : BS.assetName(s) + ' dihapus dari daftar aset. Riwayat Work Order tetap tersimpan, tetapi kode QR-nya tidak lagi berlaku.'}</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="del" ${blocked ? 'disabled' : ''} style="background:var(--down);border-color:var(--down)">Hapus</button>`,
      onAction: function (a) {
        if (a === 'del' && !blocked) { st.rows = BS.removeBldSystem(tenantId, s.id); delete st.picked[s.id]; closeModals(); wos = OPS.WorkOrders.load(tenantId); render(); }
        else closeModals();
      },
      onClose: function () { st._modal = null; }
    });
  }
  function render() {
    var rows = st.rows, filtered = filteredRows();
    var unlinked = rows.filter(function (s) { return !placeOf(s); });
    var pickedCount = Object.keys(st.picked).filter(function (k) { return st.picked[k]; }).length;
    var allPicked = filtered.length > 0 && filtered.every(function (s) { return st.picked[s.id]; });
    var kpis = [
      { l: 'Total Aset', v: rows.length, c: 'var(--cyan)', s: new Set(rows.map(catOf)).size + ' kategori' },
      { l: 'Perlu Perhatian', v: rows.filter(function (s) { return s.st !== 'ok'; }).length, c: 'var(--warn)', s: rows.filter(function (s) { return s.st === 'crit'; }).length + ' kritis' },
      { l: 'Lokasi Belum Ditautkan', v: unlinked.length, c: unlinked.length ? 'var(--warn)' : 'var(--up)', s: unlinked.length ? unlinked.slice(0, 4).map(function (s2) { return s2.code; }).join(', ') + (unlinked.length > 4 ? ', …' : '') : 'Semua aset punya lokasi' },
      { l: 'Life-safety', v: rows.filter(function (s) { return BAT.isLifeSafetyCat(catOf(s)); }).length, c: 'var(--down)', s: 'Work Order wajib pengujian dan approval' }
    ];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Building · Asset Registry</h1><div class="page-sub">Satu daftar aset gedung: jenis, lokasi, dokumentasi, dan kode QR untuk teknisi</div></div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="reg-jenis">${icon('ListTree', 13)} Jenis Aset</button>
          <button type="button" class="btn-sm-outline" data-action="reg-print" ${pickedCount ? '' : 'disabled'}>${icon('Printer', 13)} Cetak QR${pickedCount ? ' (' + pickedCount + ')' : ''}</button>
          <button type="button" class="btn-sm-primary" data-action="reg-add">${icon('Plus', 13)} Tambah Aset</button>
        </div>
      </div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${k.s}">${k.s}</div>${icon('Boxes', 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-reg-search aria-label="Cari aset" placeholder="Cari kode / nama / jenis / lokasi / vendor..." value="${st.search}" style="width:320px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} aset</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr>
          <th style="width:28px"><input class="input" type="checkbox" data-reg-all aria-label="Pilih semua" ${allPicked ? 'checked' : ''}/></th>
          <th>Kode</th><th>Aset</th><th>Kategori · Jenis</th><th>Lokasi</th><th>Criticality</th><th>Vendor</th><th>Pasang</th><th>Dokumentasi</th><th>Health</th><th>Status</th><th>Aksi</th>
        </tr></thead><tbody>
        ${filtered.length === 0 ? h`<tr><td colspan="12" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada aset</td></tr>` : filtered.map(function (s) {
          var p = OPS.sysProfile(s), hh = OPS.healthOf(s, wos), loc = placeOf(s);
          return h`<tr>
            <td><input class="input" type="checkbox" data-reg-pick="${s.id}" aria-label="Pilih ${s.code}" ${st.picked[s.id] ? 'checked' : ''}/></td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);white-space:nowrap">${s.code}</td>
            <td style="font-size:12px;color:var(--text-100);font-weight:500">${BS.assetName(s)}</td>
            <td style="font-size:11.5px"><span style="color:var(--text-300)">${catOf(s)} · </span>${s.type}</td>
            <td style="font-size:11.5px;color:${loc ? 'var(--text-200)' : 'var(--warn)'}">${loc ? h`${loc.label} <span style="font-size:9.5px;color:var(--text-300)">· ${loc.level}</span>` : h`<span title="Lokasi masih teks; pilih lokasi dari Hierarki Lokasi">${s.loc || '—'} · belum ditautkan</span>`}</td>
            <td><span style="font-size:11px;color:${critC[s.crit] || 'var(--text-300)'};font-weight:600">${s.crit}</span></td>
            <td style="font-size:11.5px;color:var(--text-200)">${s.vendor || '—'}</td>
            <td style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${p.installed ? String(p.installed).slice(0, 7) : '—'}</td>
            <td style="font-size:10px;white-space:nowrap">${DOCS.map(function (kv) { return h`<span style="margin-right:4px;color:${p.docs && p.docs[kv[0]] ? 'var(--up)' : 'var(--text-300)'}">${p.docs && p.docs[kv[0]] ? '✓' : '✗'}${kv[1]}</span>`; })}</td>
            <td title="${hh.worst ? 'Faktor terlemah: ' + hh.worst : 'Lengkapi kondisi inspeksi atau tanggal pasang'}"><span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:${OPS.BAND_C[hh.band]}">${hh.score != null ? hh.score : 'N/A'}</span>${hh.score != null ? h`<span style="font-size:9.5px;color:${OPS.BAND_C[hh.band]}"> ${hh.band}</span>` : ''}</td>
            <td><span class="badge ${(ST[s.st] || [])[1] || ''}" style="font-size:9px">${(ST[s.st] || [])[0] || s.st}</span></td>
            <td><div style="display:flex;gap:4px">
              <button type="button" class="btn-sm-ghost" title="Detail &amp; data historis" aria-label="Detail ${s.code}" data-action="reg-detail" data-id="${s.id}" style="padding:3px 7px">${icon('Eye', 12)}</button>
              <button type="button" class="btn-sm-ghost" title="Kode QR" aria-label="QR ${s.code}" data-action="reg-qr" data-id="${s.id}" style="padding:3px 7px">${icon('QrCode', 12)}</button>
              <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${s.code}" data-action="reg-edit" data-id="${s.id}" style="padding:3px 7px">${icon('Edit2', 12)}</button>
              <button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${s.code}" data-action="reg-del" data-id="${s.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button>
            </div></td></tr>`;
        })}
        </tbody></table></div></div>
        <div style="padding:0 16px 10px">${B.sourceNote('diisi admin gedung. Kategori mengikuti asset type di Device Profile Type, jenis dari daftar Jenis Aset, lokasi dari Hierarki Lokasi (boleh di tingkat gedung, lantai, zona, atau ruang). Kode QR terbentuk otomatis untuk setiap aset. Health dihitung dari kondisi inspeksi, kegagalan di Work Order, usia, dan jam operasi; tampil N/A bila kondisi inspeksi dan tanggal pasang belum ada.')}</div>
      </div>
    </div>`);
  }
  function byId(id) { return st.rows.find(function (r) { return r.id === id; }); }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'); if (act.indexOf('reg-') !== 0) return;
    var row = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'reg-add') openAdd();
    else if (act === 'reg-jenis') openJenis();
    else if (act === 'reg-print') openQr(st.rows.filter(function (s) { return st.picked[s.id]; }));
    else if (act === 'reg-detail' && row) openDetail(row);
    else if (act === 'reg-qr' && row) openQr([row]);
    else if (act === 'reg-edit' && row) openEdit(row);
    else if (act === 'reg-del' && row) askDelete(row);
  }
  function onInput(e) {
    var c = e.target;
    if (c && c.hasAttribute && c.hasAttribute('data-reg-search')) { st.search = c.value; var pos = c.selectionStart; render(); var n = el.querySelector('[data-reg-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } return; }
    if (c && c.hasAttribute && c.hasAttribute('data-reg-all')) { var on = c.checked; filteredRows().forEach(function (s) { st.picked[s.id] = on; }); render(); return; }
    if (c && c.hasAttribute && c.hasAttribute('data-reg-pick')) { st.picked[c.getAttribute('data-reg-pick')] = c.checked; if (!c.checked) delete st.picked[c.getAttribute('data-reg-pick')]; render(); }
  }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); closeModals(); };
});
