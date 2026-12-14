// Hierarki Lokasi — port of HEAD:src/screens/LocationHierarchy.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/locationHierarchy.js (loadNodes, addNode, renameNode, removeNode, LEVEL_RULES, DOMAINS,
// levelType, levelLabel, descendantLevels, allowedRoots, levelsForDomain, domainsUsing,
// effectiveDomain, lineageDomain, lineageViolation), lib/api.js (Sites), lib/locationUsage.js.
App.page('location-hierarchy', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var LH = null, API = null, locationUsage = null;
  try {
    LH = await App.lib('lib/locationHierarchy.js');
    API = await App.lib('lib/api.js');
    var LU = await App.lib('lib/locationUsage.js'); locationUsage = LU.locationUsage;
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var product = (ctx.state && ctx.state.shell) || null;
  var lang = 'id';
  var INPUT = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';
  var domBadge = { IT: 'badge-cyan', FLEET: 'badge-info', MFG: 'badge-warn', HC: 'badge-up', BLD: 'badge-critical' };
  var COUNTRIES = ['Indonesia', 'Malaysia', 'Singapura', 'Thailand', 'Vietnam', 'Filipina', 'Timor Leste', 'Brunei Darussalam'];
  var st = {
    nodes: [], domain: product === 'esthink' ? 'ESTHINK' : 'ALL', showGeo: true,
    expanded: {}, dialog: null, form: { levelCode: '', name: '' }, err: '', siteOpts: []
  };
  var disposed = false;
  function L(code) { return LH.levelLabel(code, lang === 'en' ? 'en' : 'id'); }
  function field(label, control) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  function inView(n) {
    return (st.domain === 'ALL' || LH.levelsForDomain(st.domain).indexOf(n.levelCode) !== -1) && (st.showGeo || !(LH.levelType(n.levelCode) || {}).geo);
  }
  function choiceCard(levelCode, iconName, title, desc, hint) {
    return h`<button type="button" data-action="loc-choice" data-level="${levelCode}" style="text-align:left;cursor:pointer;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:10px;padding:18px 16px;display:flex;flex-direction:column;gap:5px;width:100%"><div style="width:40px;height:40px;border-radius:9px;background:var(--cyan-dim);display:flex;align-items:center;justify-content:center;margin-bottom:4px">${icon(iconName, 20, { style: 'color:var(--cyan)' })}</div><div style="font-size:14px;font-weight:700;color:var(--text-100)">${title}</div><div style="font-size:11px;color:var(--text-300);line-height:1.5">${desc}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:6px;font-weight:600;display:flex;align-items:center;gap:4px">${hint} ${icon('ArrowRight', 11)}</div></button>`;
  }
  function rowHtml(node, depth, visible, vset) {
    var children = visible.filter(function (n) { return n.parentId === node.id; });
    var hasKids = children.length > 0;
    var isOpen = !!st.expanded[node.id];
    var lt = LH.levelType(node.levelCode);
    var childAllowed = LH.descendantLevels(node.levelCode, LH.effectiveDomain(st.nodes, node.id, st.domain));
    var own = LH.lineageDomain(st.nodes, node.id);
    var bad = LH.lineageViolation(st.nodes, node);
    var domainBadge;
    if (st.domain === 'ALL') {
      if (bad) domainBadge = h`<span class="badge badge-critical" style="font-size:8px" title="Cabang ini terkunci di ${bad}; level ${L(node.levelCode)} milik ${LH.domainsUsing(node.levelCode).join('/')}. Pindahkan ke cabang ${LH.domainsUsing(node.levelCode)[0]}.">⚠ langgar ${bad}</span>`;
      else if (own) domainBadge = h`<span class="badge ${domBadge[own] || 'badge-info'}" style="font-size:8px">${own}</span>`;
      else domainBadge = h`<span class="badge badge-unknown" style="font-size:8px;opacity:.55" title="Netral — jalurnya belum mengikat ke satu domain">—</span>`;
    } else domainBadge = '';
    var kidsHtml = (hasKids && isOpen) ? children.map(function (c) { return rowHtml(c, depth + 1, visible, vset); }) : '';
    return h`<div><div style="display:flex;align-items:center;gap:8px;padding:7px 8px;border-bottom:1px solid var(--border-dim);padding-left:${8 + depth * 20}px"><button type="button" data-action="loc-toggle" data-id="${node.id}" aria-label="${hasKids ? (isOpen ? 'Tutup' : 'Buka') : ''}" style="width:18px;height:18px;display:flex;align-items:center;justify-content:center;background:none;border:none;cursor:${hasKids ? 'pointer' : 'default'};color:var(--text-300);flex-shrink:0">${hasKids ? (isOpen ? icon('ChevronDown', 13) : icon('ChevronRight', 13)) : h`<span style="width:6px;height:6px;border-radius:50%;background:var(--border-base);display:block"></span>`}</button><span class="badge ${lt && lt.geo ? 'badge-unknown' : 'badge-info'}" style="font-size:8.5px;min-width:64px;text-align:center">${lt && lt.geo ? icon('Globe', 8, { style: 'margin-right:3px;vertical-align:-1px' }) : ''}${L(node.levelCode)}</span><span style="flex:1;font-size:12.5px;color:var(--text-100)">${node.name}</span>${domainBadge}<div style="display:flex;gap:4px">${childAllowed.length > 0 ? h`<button type="button" class="btn-sm-ghost" title="Tambah sub-lokasi" aria-label="Tambah sub-lokasi di ${node.name}" data-action="loc-add-child" data-id="${node.id}" style="padding:2px 6px">${icon('Plus', 12)}</button>` : ''}<button type="button" class="btn-sm-ghost" title="Ganti nama" aria-label="Ganti nama ${node.name}" data-action="loc-edit" data-id="${node.id}" style="padding:2px 6px">${icon('Edit2', 11)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${node.name}" data-action="loc-delete" data-id="${node.id}" style="padding:2px 6px;color:var(--down)">${icon('Trash2', 11)}</button></div></div>${kidsHtml}</div>`;
  }
  function modalHtml() {
    if (!st.dialog) return '';
    var dlg = st.dialog, f = st.form;
    var addOpts = [];
    if (dlg.mode === 'add') addOpts = dlg.parent ? LH.descendantLevels(dlg.parent.levelCode, LH.effectiveDomain(st.nodes, dlg.parent.id, st.domain)) : LH.allowedRoots(st.domain);
    var addLock = (dlg.mode === 'add' && dlg.parent) ? LH.lineageDomain(st.nodes, dlg.parent.id) : null;
    var levelBlock = '';
    if (dlg.mode === 'add') {
      if (dlg.lock) {
        levelBlock = h`<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Level Type</span><div class="input" style="display:flex;align-items:center;gap:8px;cursor:not-allowed;${INPUT}">${icon('Lock', 12, { style: 'color:var(--text-300);flex-shrink:0' })}<span class="badge badge-info" style="font-size:9px">${L(f.levelCode)}</span><span style="font-size:11px;color:var(--text-300);margin-left:auto">level terkunci</span></div></div>`;
      } else {
        levelBlock = field(dlg.parent ? (addLock ? 'Level Type — terkunci di domain ' + addLock : 'Level Type (level di bawahnya — boleh skip)') : 'Level Type (root — bebas pilih)', h`<select class="select w-full" data-field="loc-level" style="cursor:pointer;${INPUT}">${addOpts.length === 0 ? h`<option value="">— tidak ada level yang diizinkan di sini —</option>` : ''}${addOpts.map(function (c) { return h`<option value="${c}"${c === f.levelCode ? ' selected' : ''}>${L(c)} (${c})</option>`; })}</select>`);
      }
    } else {
      levelBlock = h`<div style="font-size:11.5px;color:var(--text-300)">Level: <span class="badge badge-info" style="font-size:9px">${L(dlg.node.levelCode)}</span></div>`;
    }
    var nameBlock;
    if (dlg.mode === 'add' && f.levelCode === 'SITE') {
      nameBlock = field('Site (dari menu Sites)', h`<select class="select w-full" data-field="loc-name" style="cursor:pointer;${INPUT}"><option value="">${st.siteOpts.length ? '— pilih site —' : '— belum ada site di menu Sites —'}</option>${st.siteOpts.map(function (s) { return h`<option value="${s}"${s === f.name ? ' selected' : ''}>${s}</option>`; })}</select>`);
    } else {
      nameBlock = h`${field(f.levelCode === 'NEGARA' ? 'Nama Negara' : 'Nama', h`<input class="input" data-field="loc-name" placeholder="${f.levelCode === 'NEGARA' ? 'cth. Indonesia' : 'cth. Gedung B / Lantai 4 / Line C'}" value="${f.name}" style="${INPUT}"${f.levelCode === 'NEGARA' ? ' list="negara-suggest"' : ''}/>`)}${f.levelCode === 'NEGARA' ? h`<datalist id="negara-suggest">${COUNTRIES.map(function (c) { return h`<option value="${c}"></option>`; })}</datalist>` : ''}`;
    }
    var title = dlg.mode === 'add' ? (dlg.parent ? 'Tambah sub-lokasi di "' + dlg.parent.name + '"' : 'Tambah lokasi root') : 'Ganti nama';
    return h`<div data-action="loc-modal-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px"><div role="dialog" aria-modal="true" aria-label="${dlg.mode === 'add' ? 'Tambah lokasi' : 'Ganti nama'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:460px;max-width:94vw;box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${title}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="loc-close">${icon('X', 14)}</button></div><div style="padding:20px;display:flex;flex-direction:column;gap:14px">${levelBlock}${dlg.mode === 'edit' ? h`<div style="font-size:11.5px;color:var(--text-300)">Level: <span class="badge badge-info" style="font-size:9px">${L(dlg.node.levelCode)}</span></div>` : ''}${nameBlock}${st.err ? h`<div style="font-size:12px;color:var(--down)">${st.err}</div>` : ''}</div><div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="loc-close">Batal</button><button type="button" class="btn-sm-primary" data-action="loc-save"${(!f.name.trim() || (dlg.mode === 'add' && !f.levelCode)) ? ' disabled' : ''}>${dlg.mode === 'add' ? 'Tambah' : 'Simpan'}</button></div></div></div>`;
  }
  function render() {
    var visible = st.nodes.filter(inView);
    var vset = {};
    visible.forEach(function (n) { vset[n.id] = true; });
    var roots = visible.filter(function (n) { return !n.parentId || !vset[n.parentId]; });
    var rootAdd = LH.allowedRoots(st.domain);
    var domainLabel = (LH.DOMAINS.find(function (d) { return d.key === st.domain; }) || {}).label || st.domain;
    var treeOrEmpty = st.nodes.length === 0 ? h`<div class="card p-[15px] gap-0" style="padding:48px 24px;display:flex;flex-direction:column;align-items:center;text-align:center"><div style="width:62px;height:62px;border-radius:50%;background:var(--cyan-dim);display:flex;align-items:center;justify-content:center;margin-bottom:16px">${icon('Layers', 28, { style: 'color:var(--cyan)' })}</div><h2 style="font-size:17px;font-weight:700;color:var(--text-100);margin-bottom:6px">Belum ada struktur lokasi</h2><p style="font-size:12.5px;color:var(--text-300);max-width:440px;line-height:1.6;margin-bottom:24px">Susun hierarki lokasi agar aset, agent, dan tiket bisa dikelompokkan per tempat. Pilih titik awal — struktur bisa diubah &amp; ditambah kapan saja.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;width:100%;max-width:540px">${choiceCard('NEGARA', 'Globe', 'Mulai dari Negara', 'Bangun dari atas: Negara → Provinsi → Kota → Site. Cocok untuk organisasi multi-wilayah / lintas negara.', 'Buat root Negara')}${choiceCard('SITE', 'MapPin', 'Mulai dari Site', 'Langsung dari Site (diambil dari menu Sites). Cocok untuk struktur ringkas / operasi satu kota.', 'Buat root Site')}</div><div style="margin-top:22px;font-size:10.5px;color:var(--text-300);display:flex;align-items:center;gap:6px;max-width:460px;line-height:1.5">${icon('Info', 13, { style: 'flex-shrink:0' })} Struktur mengikuti aturan induk–anak per domain; level boleh di-skip sesuai kebutuhan.</div></div>` : h`<div><div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">${LH.DOMAINS.map(function (d) { return h`<button type="button" class="${st.domain === d.key ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="loc-domain" data-domain="${d.key}">${d.label}</button>`; })}<button type="button" class="${st.showGeo ? 'btn-sm-outline' : 'btn-sm-ghost'}" data-action="loc-geo" title="Sembunyikan level geografis (tenant single-city)" style="margin-left:auto">${icon('Globe', 12)} ${st.showGeo ? 'Sembunyikan Geo' : 'Tampilkan Geo'}</button></div><div style="display:grid;grid-template-columns:1.7fr 1fr;gap:16px;align-items:start"><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px">${icon('MapPin', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl" style="margin:0">Tree Lokasi — ${domainLabel}</span><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${visible.length} node</span></div><div style="max-height:62vh;overflow-y:auto">${roots.length === 0 ? h`<div style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada node untuk view ini</div>` : roots.map(function (r) { return rowHtml(r, 0, visible, vset); })}</div></div><div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px">${icon('Layers', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl" style="margin:0">Aturan Induk → Anak</span></div><div style="max-height:62vh;overflow-y:auto"><div class="table-container"><table class="table dtable" style="width:100%"><thead><tr><th>Domain</th><th>Induk</th><th>Anak</th><th>Wajib</th></tr></thead><tbody>${LH.LEVEL_RULES.filter(function (r) { return st.domain === 'ALL' || r.domain === st.domain || r.domain === 'SHARED'; }).map(function (r) { return h`<tr><td><span class="badge ${r.domain === 'SHARED' ? 'badge-unknown' : (domBadge[r.domain] || 'badge-info')}" style="font-size:8.5px">${r.domain}</span></td><td style="font-size:11px;color:var(--text-300)">${r.parent ? L(r.parent) : h`<i>root</i>`}</td><td style="font-size:11px;color:var(--text-100)">${L(r.child)}${r.max > 1 ? h`<span style="color:var(--text-300)"> ×${r.max}</span>` : ''}</td><td>${r.required ? h`<span class="badge badge-warn" style="font-size:8.5px">wajib</span>` : h`<span style="color:var(--text-300);font-size:10px">—</span>`}</td></tr>`; })}</tbody></table></div><div style="font-size:10px;color:var(--text-300);font-style:italic;padding:10px 14px;line-height:1.5">Contoh kunci: <b>ZONA</b> induknya <b>LANTAI</b> di Building tapi <b>WARD</b> di Healthcare — dua baris aturan berbeda. Ini alasan pakai tabel aturan, bukan urutan level tunggal.</div></div></div></div></div>`;
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Hierarki Lokasi</h1><div class="page-sub">Satu tree lokasi untuk <b>seluruh modul</b> · bentuk dibatasi aturan induk-anak per domain. Lokasi &amp; Group = dua dimensi terpisah.</div></div>${rootAdd.length > 0 ? h`<button type="button" class="btn-sm-primary" data-action="loc-add-root">${icon('Plus', 13)} Tambah Root</button>` : ''}</div><div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:10px;padding:12px 16px">${icon('Info', 15, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="font-size:11.5px;color:var(--text-200);line-height:1.5"><b>Dimensi 1 = Lokasi</b> (halaman ini, lintas domain). <b>Dimensi 2 = Group/Departemen</b> (menu terpisah, basis kuota AI Chat). Mesin/Alat/Sistem = <b>aset</b> (bukan node); Sensor = <b>device profile</b>. Layar modul = view terfilter atas tabel ini.</span></div>${treeOrEmpty}${modalHtml()}</div>`);
  }
  function byId(id) { return st.nodes.find(function (n) { return n.id === id; }); }
  function openAdd(parent) {
    var opts = parent ? LH.descendantLevels(parent.levelCode, LH.effectiveDomain(st.nodes, parent.id, st.domain)) : LH.allowedRoots(st.domain);
    st.form = { levelCode: opts[0] || '', name: '' }; st.err = ''; st.dialog = { mode: 'add', parent: parent || null };
  }
  function openEdit(node) { st.form = { levelCode: node.levelCode, name: node.name }; st.err = ''; st.dialog = { mode: 'edit', node: node }; }
  function save() {
    if (!st.form.name.trim()) { st.err = 'Nama wajib diisi'; return; }
    if (st.dialog.mode === 'add') {
      if (!st.form.levelCode) { st.err = 'Pilih level type'; return; }
      st.nodes = LH.addNode(tenantId, { parentId: st.dialog.parent ? st.dialog.parent.id : null, levelCode: st.form.levelCode, name: st.form.name.trim() });
    } else st.nodes = LH.renameNode(tenantId, st.dialog.node.id, st.form.name.trim());
    st.dialog = null;
  }
  function del(node) {
    var used = locationUsage(tenantId, node);
    if (used.length) { window.alert('"' + node.name + '" tidak bisa dihapus karena masih punya ' + used.join(' dan ') + '. Kosongkan atau pindahkan dulu.'); return; }
    var r = LH.removeNode(tenantId, node.id);
    if (r.error) { window.alert(r.error); return; }
    st.nodes = r.list;
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'loc-modal-backdrop') { if (e.target === t) { st.dialog = null; render(); } return; }
    var node = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'loc-toggle' && node) { if (st.expanded[node.id]) delete st.expanded[node.id]; else st.expanded[node.id] = true; render(); }
    else if (act === 'loc-domain') { st.domain = t.getAttribute('data-domain'); render(); }
    else if (act === 'loc-geo') { st.showGeo = !st.showGeo; render(); }
    else if (act === 'loc-add-root') { openAdd(null); render(); }
    else if (act === 'loc-add-child' && node) { openAdd(node); render(); }
    else if (act === 'loc-edit' && node) { openEdit(node); render(); }
    else if (act === 'loc-delete' && node) { del(node); render(); }
    else if (act === 'loc-choice') { st.form = { levelCode: t.getAttribute('data-level'), name: '' }; st.err = ''; st.dialog = { mode: 'add', parent: null, lock: true }; render(); }
    else if (act === 'loc-close') { st.dialog = null; render(); }
    else if (act === 'loc-save') { save(); render(); }
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null; if (!f) return;
    if (f === 'loc-name') { st.form.name = c.value; var b = el.querySelector('[data-action="loc-save"]'); if (b) b.disabled = !c.value.trim(); }
  }
  function onChange(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null; if (!f) return;
    if (f === 'loc-level') { st.form.levelCode = c.value; if (c.value === 'SITE') st.form.name = ''; render(); }
    else if (f === 'loc-name') { st.form.name = c.value; render(); }
  }
  function onMouseOver(e) {
    var t = e.target.closest ? e.target.closest('[data-action="loc-choice"]') : null; if (!t) return;
    t.style.borderColor = 'var(--cyan)'; t.style.transform = 'translateY(-2px)'; t.style.boxShadow = '0 10px 28px rgba(0,0,0,.28)';
  }
  function onMouseOut(e) {
    var t = e.target.closest ? e.target.closest('[data-action="loc-choice"]') : null; if (!t) return;
    t.style.borderColor = 'var(--border-base)'; t.style.transform = 'none'; t.style.boxShadow = 'none';
  }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange);
  el.addEventListener('mouseover', onMouseOver); el.addEventListener('mouseout', onMouseOut);
  var n0 = LH.loadNodes(tenantId);
  st.nodes = n0; st.expanded = {};
  n0.forEach(function (x) { st.expanded[x.id] = true; });
  if (tenantId) API.Sites.list(tenantId).then(function (rows) { if (!disposed) { st.siteOpts = (rows || []).filter(function (r) { return r.active !== false; }).map(function (r) { return r.name; }).filter(Boolean); } }).catch(function () { if (!disposed) st.siteOpts = []; });
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange);
    el.removeEventListener('mouseover', onMouseOver); el.removeEventListener('mouseout', onMouseOut);
  };
});
