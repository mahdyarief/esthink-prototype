// Manufacturing · Machine Registry — port of HEAD:src/screens/MfgMachines.jsx (+ ConnectorRegistry for mfg, LocHierarchyField).
// Libs: lib/machines.js, lib/deviceProfiles.js, lib/telegraf.js (agentSites), lib/locationHierarchy.js (loadNodes); helper machines-connector.js.
App.page('mfg-machines', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var M, profiles = [], siteNodes = [], connCleanup = null;
  try {
    M = await App.lib('lib/machines.js');
    var DP = await App.lib('lib/deviceProfiles.js'); profiles = DP.profilesForDomain(ctx.tenantId || null, 'mfg');
    var LH = await App.lib('lib/locationHierarchy.js'); siteNodes = LH.loadNodes(ctx.tenantId || null).filter(function (n) { return n.levelCode === 'SITE'; });
    await App.load('js/pages/esopt/mfg/components/machines-connector.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var TG; try { TG = App.libSync('lib/telegraf.js'); } catch (e) { TG = null; }
  var CRITS = ['Tinggi', 'Sedang', 'Rendah'], MAINTS = ['PM', 'CBM', 'Corrective', 'Inspeksi'], CONNS = ['OPC-UA', 'Modbus TCP', 'MQTT', 'File/SFTP', '—'];
  var critC = { Tinggi: 'var(--down)', Sedang: 'var(--warn)', Rendah: 'var(--text-300)' };
  var EMPTY = { code: '', name: '', cap: '', cycle: '', crit: 'Sedang', age: '', maint: 'PM', conn: '—', state: 'RUNNING', stateSource: 'Manual (operator)', site: '', hier_site: '', loc_node: '', profileId: '' };
  var st = { rows: [], search: '', showForm: false, editing: null, form: Object.assign({}, EMPTY), siteOpts: [] };
  function agentSites() { try { return TG ? TG.agentSites(tenantId) : []; } catch (e) { return []; } }
  function profOf(id) { return profiles.find(function (p) { return p.id === id; }) || null; }
  function field(label, control, fid) {
    return h`<label for="${fid}" style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  function inp(fid, key, val, ph) { return h`<input id="${fid}" class="input" data-mf="${key}" placeholder="${ph || ''}" value="${val == null ? '' : val}"/>`; }
  function sel(fid, key, val, opts) { return h`<select id="${fid}" class="select w-full" data-mf="${key}" style="cursor:pointer">${opts.map(function (o) { return h`<option value="${o.v}"${o.v === val ? ' selected' : ''}>${o.l}</option>`; })}</select>`; }
  function locSubtree(siteId) {
    if (!siteId) return [];
    var all = null; // computed in render from cached nodes
    return all;
  }
  function render() {
    var filtered = st.rows.filter(function (m) { return !st.search || (m.code + ' ' + m.name).toLowerCase().indexOf(st.search.toLowerCase()) !== -1; });
    var kpi = [
      { label: 'Total Mesin', val: st.rows.length, color: 'var(--text-100)' },
      { label: 'Running', val: st.rows.filter(function (m) { return m.state === 'RUNNING'; }).length, color: 'var(--up)' },
      { label: 'Breakdown', val: st.rows.filter(function (m) { return m.state === 'BREAKDOWN'; }).length, color: 'var(--down)' },
      { label: 'Maintenance', val: st.rows.filter(function (m) { return m.state === 'MAINTENANCE'; }).length, color: 'var(--info)' }
    ];
    var f = st.form;
    var formHtml = '';
    if (st.showForm) {
      var siteExtra = f.site && st.siteOpts.indexOf(f.site) === -1 ? [{ v: f.site, l: f.site }] : [];
      var siteOpts = siteExtra.concat(st.siteOpts.map(function (s) { return { v: s, l: s }; }));
      formHtml = h`<div data-action="mach-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center">
        <div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Mesin' : 'Tambah Mesin'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:560px;max-width:92vw;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Mesin' : 'Tambah Mesin'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="mach-close">${icon('X', 14)}</button></div>
          <div style="padding:20px;display:grid;grid-template-columns:1fr 1fr;gap:14px">
            ${field('Kode Mesin', inp('mf-code', 'code', f.code, 'cth. MC-EXTR-07'), 'mf-code')}
            ${field('Nama / Tipe', inp('mf-name', 'name', f.name, 'cth. Extruder 90mm'), 'mf-name')}
            ${field('Kapasitas', inp('mf-cap', 'cap', f.cap, 'cth. 420 kg/j'), 'mf-cap')}
            ${field('Std Cycle Time', inp('mf-cycle', 'cycle', f.cycle, 'cth. 12,4 s'), 'mf-cycle')}
            ${field('Site (dari Agent Management)', h`<select id="mf-site" class="select w-full" data-mf="site" style="cursor:pointer"><option value=""${!f.site ? ' selected' : ''}>${st.siteOpts.length ? '— pilih site —' : '— belum ada site (tambah agent di Agent Management) —'}</option>${siteOpts.map(function (o) { return h`<option value="${o.v}"${o.v === f.site ? ' selected' : ''}>${o.l}</option>`; })}</select>`, 'mf-site')}
            ${field('Site (Hierarki Lokasi)', h`<select id="mf-hier_site" class="select w-full" data-mf="hier_site" style="cursor:pointer"><option value=""${!f.hier_site ? ' selected' : ''}>${siteNodes.length ? '— pilih site —' : '— belum ada site di Hierarki Lokasi —'}</option>${siteNodes.map(function (s) { return h`<option value="${s.id}"${s.id === f.hier_site ? ' selected' : ''}>${s.name}</option>`; })}</select>`, 'mf-hier_site')}
            ${f.hier_site ? field('Hirarki Lokasi (site + turunan)', h`<select id="mf-loc_node" class="select w-full" data-mf="loc_node" style="cursor:pointer"><option value=""${!f.loc_node ? ' selected' : ''}>— pilih node —</option></select>`, 'mf-loc_node') : ''}
            ${field('Criticality', sel('mf-crit', 'crit', f.crit, CRITS.map(function (c) { return { v: c, l: c }; })), 'mf-crit')}
            ${field('Umur / Lifecycle', inp('mf-age', 'age', f.age, 'cth. 4 th'), 'mf-age')}
            ${field('Strategi Maintenance', sel('mf-maint', 'maint', f.maint, MAINTS.map(function (c) { return { v: c, l: c }; })), 'mf-maint')}
            ${field('Machine State (FR-MFG-005)', sel('mf-state', 'state', f.state, M.MACHINE_STATE_KEYS.map(function (c) { return { v: c, l: c }; })), 'mf-state')}
            ${field('Sumber Status', sel('mf-stateSource', 'stateSource', f.stateSource, M.STATE_SOURCES.map(function (c) { return { v: c, l: c }; })), 'mf-stateSource')}
            <label for="mf-profileId" style="grid-column:1 / -1;display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Device Profile Type <span style="color:var(--text-300)">— warisi template mapping</span></span>
              ${sel('mf-profileId', 'profileId', f.profileId, [{ v: '', l: '— pilih device profile type —' }].concat(profiles.map(function (p) { return { v: p.id, l: p.assetType + ' · ' + p.name + ' (' + p.protocol + ')' }; })))}
              ${profOf(f.profileId) ? h`<span style="font-size:10.5px;color:var(--up);display:inline-flex;align-items:center;gap:5px;margin-top:2px">${icon('Check', 11)} Mewarisi ${profOf(f.profileId).channels.length} mapping dari template (v${profOf(f.profileId).version}) · protocol connector diset otomatis. Kelola di Settings → Device Profile Type.</span>` : ''}
            </label>
          </div>
          <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="mach-close">Batal</button><button type="button" class="btn-sm-primary" data-action="mach-save"${(!f.code.trim() || !f.name.trim()) ? ' disabled' : ''}>${st.editing ? 'Simpan' : 'Tambah'}</button></div>
        </div></div>`;
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Machine Registry</h1><div class="page-sub">Registry mesin — CRUD identitas · kapasitas · siklus · criticality · lifecycle · connector</div></div><button type="button" class="btn-sm-primary" data-action="mach-add">${icon('Plus', 13)} Tambah Mesin</button></div>
      <div class="g4 mb-4">${kpi.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div>${icon('Cog', 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-mf-search aria-label="Cari mesin" placeholder="Cari kode / nama mesin..." value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} mesin</span></div>
        <div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Nama / Tipe</th><th>Site</th><th>Kapasitas</th><th>Std Cycle</th><th>Criticality</th><th>Umur</th><th>Strategi</th><th>Connector</th><th>Device Profile</th><th>State</th><th>Aksi</th></tr></thead><tbody>
        ${filtered.length === 0 ? h`<tr><td colspan="12" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada mesin</td></tr>` : filtered.map(function (m) {
          var pr = profOf(m.profileId);
          return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${m.code}</td><td style="font-size:12px;color:var(--text-100)">${m.name}</td><td style="font-size:12px;color:${m.site ? 'var(--text-200)' : 'var(--text-300)'}">${m.site || '—'}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-200)">${m.cap || '—'}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-200)">${m.cycle || '—'}</td><td><span style="font-size:11px;color:${critC[m.crit] || 'var(--text-300)'};font-weight:600">${m.crit}</span></td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${m.age || '—'}</td><td><span class="tag" style="font-size:9.5px">${m.maint}</span></td><td>${m.conn === '—' ? h`<span style="color:var(--text-300)">—</span>` : h`<span class="tag" style="font-size:9.5px">${m.conn}</span>`}</td><td>${pr ? h`<span style="font-size:11px;color:var(--text-200)">${pr.name} <span style="color:var(--text-300);font-family:var(--font-mono);font-size:9.5px">v${pr.version}</span></span>` : h`<span style="color:var(--text-300);font-size:11px">— belum ditautkan —</span>`}</td><td><span class="badge ${M.machineStateBadge(m.state)}" style="font-size:9px" title="Sumber: ${m.stateSource || 'Manual (operator)'}">${m.state}</span></td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${m.code}" data-action="mach-edit" data-id="${m.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${m.code}" data-action="mach-del" data-id="${m.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
        })}
        </tbody></table></div></div>
      <div id="mach-connector-host"></div>
      ${formHtml}</div>`);
    var host = el.querySelector('#mach-connector-host');
    if (host && window.mountMfgConnectorRegistry) { if (connCleanup) connCleanup(); connCleanup = window.mountMfgConnectorRegistry(host, tenantId, 'mfg'); }
    // Fill loc subtree options (LocHierarchyField).
    if (st.showForm && f.hier_site) {
      var selNode = el.querySelector('#mf-loc_node');
      if (selNode && LHcache) {
        var root = LHcache.find(function (n) { return n.id === f.hier_site; });
        var out = root ? [root] : [], q = root ? [root.id] : [];
        while (q.length) { var pid = q.shift(); LHcache.filter(function (n) { return n.parentId === pid; }).forEach(function (c) { out.push(c); q.push(c.id); }); }
        var depthOf = function (n) { var d = 0, cur = n; while (cur && cur.id !== f.hier_site) { cur = LHcache.find(function (x) { return x.id === cur.parentId; }); d++; } return d; };
        selNode.innerHTML = String(h`${out.map(function (n) { return h`<option value="${n.id}"${n.id === f.loc_node ? ' selected' : ''}>${'  '.repeat(depthOf(n))}${n.name}</option>`; })}`);
      }
    }
  }
  var LHcache = null;
  function byId(id) { return st.rows.find(function (r) { return r.id === id; }); }
  function openAdd() { st.editing = null; st.form = Object.assign({}, EMPTY); st.siteOpts = agentSites(); st.showForm = true; render(); }
  function openEdit(m) {
    st.editing = m; st.siteOpts = agentSites();
    st.form = { code: m.code, name: m.name, cap: m.cap, cycle: m.cycle, crit: m.crit, age: m.age, maint: m.maint, conn: m.conn, state: m.state, stateSource: m.stateSource || 'Manual (operator)', site: m.site || '', hier_site: m.hier_site || '', loc_node: m.loc_node || '', profileId: m.profileId || '' };
    st.showForm = true; render();
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'); if (act.indexOf('mach-') !== 0) return;
    var row = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'mach-backdrop') { if (e.target === t) { st.showForm = false; render(); } }
    else if (act === 'mach-add') openAdd();
    else if (act === 'mach-close') { st.showForm = false; render(); }
    else if (act === 'mach-save') {
      if (!st.form.code.trim() || !st.form.name.trim()) return;
      st.rows = st.editing ? M.updateMachine(tenantId, st.editing.id, st.form) : M.addMachine(tenantId, st.form);
      st.showForm = false; render();
    }
    else if (act === 'mach-edit' && row) openEdit(row);
    else if (act === 'mach-del' && row) { st.rows = M.removeMachine(tenantId, row.id); render(); }
  }
  function onInput(e) {
    var c = e.target;
    if (c && c.hasAttribute && c.hasAttribute('data-mf-search')) { st.search = c.value; var pos = c.selectionStart; render(); var n = el.querySelector('[data-mf-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } return; }
    var k = c && c.getAttribute ? c.getAttribute('data-mf') : null; if (!k) return;
    st.form[k] = c.value;
    if (k === 'profileId') { var pr = profOf(c.value); if (pr) st.form.conn = pr.protocol; if (pr) render(); }
    if (k === 'code' || k === 'name') { var b = el.querySelector('[data-action="mach-save"]'); if (b) b.disabled = !(st.form.code.trim() && st.form.name.trim()); }
  }
  function onChange(e) {
    var c = e.target, k = c && c.getAttribute ? c.getAttribute('data-mf') : null; if (!k) return;
    st.form[k] = c.value;
    if (k === 'hier_site') st.form.loc_node = '';
    render();
  }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange);
  st.rows = M.loadMachines(tenantId); st.siteOpts = agentSites();
  App.lib('lib/locationHierarchy.js').then(function (LH2) { if (!disposed) { LHcache = LH2.loadNodes(tenantId); } }).catch(function () {});
  var disposed = false;
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange);
    if (connCleanup) { connCleanup(); connCleanup = null; }
  };
});
