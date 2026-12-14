// Group / Departemen — port of HEAD:src/screens/TopologyGroupSettings.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/groups.js (loadGroups, saveGroups, newGroupId, flattenTree, pathOf, descendantsOf, groupAndDescendantNames, childrenOf).
App.page('topo-groups', async function (el, ctx) {
  var h = App.h;
  var GRP = null;
  try {
    GRP = await App.lib('lib/groups.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var tenantId = ctx.tenantId || null;

  function exampleList() {
    var it = GRP.newGroupId(), net = GRP.newGroupId(), srv = GRP.newGroupId(), fleet = GRP.newGroupId();
    return [
      { id: it, name: 'IT Department', parentId: null },
      { id: net, name: 'Network Team', parentId: it },
      { id: srv, name: 'Server Team', parentId: it },
      { id: GRP.newGroupId(), name: 'Core Network', parentId: net },
      { id: GRP.newGroupId(), name: 'Edge Network', parentId: net },
      { id: fleet, name: 'Fleet Department', parentId: null },
      { id: GRP.newGroupId(), name: 'Jakarta Fleet', parentId: fleet },
      { id: GRP.newGroupId(), name: 'Bandung Fleet', parentId: fleet },
    ];
  }

  var st = { groups: [], name: '', parentId: '', err: null, scopeId: '' };

  function persist(next) {
    st.groups = next;
    GRP.saveGroups(tenantId, next);
    st.err = null;
  }

  function addGroup() {
    var nm = st.name.trim();
    if (!nm) return;
    if (st.groups.some(function (g) { return g.name.toLowerCase() === nm.toLowerCase(); })) { st.err = 'Nama grup sudah dipakai.'; render(); return; }
    persist(st.groups.concat([{ id: GRP.newGroupId(), name: nm, parentId: st.parentId || null }]));
    st.name = '';
    render();
  }

  function removeGroup(id) {
    var g = st.groups.find(function (x) { return x.id === id; });
    if (!g) return;
    persist(st.groups.filter(function (x) { return x.id !== id; }).map(function (x) { return x.parentId === id ? Object.assign({}, x, { parentId: g.parentId }) : x; }));
    if (st.scopeId === id) st.scopeId = '';
    render();
  }

  function render() {
    var rows = GRP.flattenTree(st.groups);
    var scopeNames = st.scopeId ? GRP.groupAndDescendantNames(st.groups, st.scopeId) : [];
    var scopeDesc = st.scopeId ? GRP.descendantsOf(st.groups, st.scopeId).length : 0;

    var parentOpts = rows.map(function (g) { return h`<option value="${g.id}"${st.parentId === g.id ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; });
    var scopeOpts = rows.map(function (g) { return h`<option value="${g.id}"${st.scopeId === g.id ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; });

    var tree;
    if (rows.length === 0) {
      tree = h`<div style="color:var(--text-300);font-size:12.5px;text-align:center;padding:24px 0">Belum ada grup. Tambah grup atau klik “Muat Contoh”.</div>`;
    } else {
      tree = h`<div style="display:flex;flex-direction:column;gap:4px">${rows.map(function (g) {
        var kids = GRP.childrenOf(st.groups, g.id).length;
        return h`<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:var(--radius);background:${g.depth === 0 ? 'var(--bg-overlay)' : 'transparent'};border:1px solid var(--border-dim);margin-left:${g.depth * 18}px">${g.depth > 0 ? icon('CornerDownRight', 13, { style: 'color:var(--text-300);flex-shrink:0' }) : ''}<span style="font-size:12.5px;font-weight:${g.depth === 0 ? 600 : 500};color:var(--text-100)">${g.name}</span>${kids > 0 ? h`<span class="badge badge-cyan" style="font-size:9px">${kids} sub</span>` : ''}<button type="button" class="btn-sm-ghost" aria-label="Hapus grup ${g.name}" style="margin-left:auto" data-action="tg-hapus" data-id="${g.id}">${icon('Trash2', 13, { style: 'color:var(--down)' })}</button></div>`;
      })}</div>`;
    }

    var scopePanel;
    if (st.scopeId) {
      scopePanel = h`<div><div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Jalur: <span style="font-family:var(--font-mono);color:var(--text-200)">${GRP.pathOf(st.groups, st.scopeId).join(' / ')}</span></div><div style="font-size:12.5px;color:var(--text-100);margin-bottom:8px">Mencakup <strong style="color:var(--cyan)">${scopeNames.length}</strong> grup (${scopeDesc} turunan):</div><div style="display:flex;flex-wrap:wrap;gap:6px">${scopeNames.map(function (n) { return h`<span class="badge badge-cyan" style="font-size:10px">${n}</span>`; })}</div></div>`;
    } else {
      scopePanel = h`<div style="color:var(--text-300);font-size:12px;text-align:center;padding:16px 0">Belum ada grup dipilih.</div>`;
    }

    var muatContoh = st.groups.length === 0
      ? h`<button type="button" class="btn-sm-outline" data-action="tg-contoh">${icon('FolderTree', 13)}Muat Contoh</button>` : '';

    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Group / Departemen</h1><div class="page-sub">Dimensi organisasi (per departemen/divisi) — terpisah dari lokasi. Memilih grup induk mencakup grup di bawahnya · basis kuota AI Chat &amp; filter</div></div>${muatContoh}</div><div style="display:grid;grid-template-columns:1.3fr 1fr;gap:16px;align-items:start"><div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Struktur Grup</div><div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-bottom:6px"><input class="input" data-field="tg-name" value="${st.name}" placeholder="Nama grup/departemen baru…" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100)"/><button type="button" class="btn-sm-primary" data-action="tg-tambah">${icon('Plus', 13)}Tambah</button></div><label style="display:flex;align-items:center;gap:8px;margin-bottom:16px"><span style="font-size:11px;color:var(--text-300);white-space:nowrap">Parent (induk):</span><select class="select w-full" data-field="tg-parent" style="flex:1;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 9px;font-size:12px;color:var(--text-100);cursor:pointer"><option value="">— Root (tanpa induk) —</option>${parentOpts}</select></label>${st.err ? h`<div style="font-size:12px;color:var(--down);margin-bottom:10px">${st.err}</div>` : ''}${tree}</div><div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Cakupan Akses Grup</div><div style="font-size:12px;color:var(--text-300);line-height:1.6;margin-bottom:12px">User pada sebuah grup dapat melihat data <strong style="color:var(--text-200)">grup itu sendiri + semua grup di bawahnya</strong>. Pilih grup untuk melihat cakupannya.</div><select class="select w-full" data-field="tg-scope" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);cursor:pointer;margin-bottom:14px"><option value="">— Pilih grup —</option>${scopeOpts}</select>${scopePanel}</div></div><div style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:11.5px;color:var(--text-300)">${icon('Layers', 13, { style: 'color:var(--cyan)' })}Grup muncul di dropdown filter Network Topology &amp; Asset Registry — memilih grup induk otomatis menyertakan data grup di bawahnya.</div></div>`);
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'tg-tambah') addGroup();
    else if (act === 'tg-hapus') removeGroup(t.getAttribute('data-id'));
    else if (act === 'tg-contoh') { persist(exampleList()); render(); }
  }

  function onChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    var field = c.getAttribute('data-field');
    if (field === 'tg-parent') { st.parentId = c.value; }
    else if (field === 'tg-scope') { st.scopeId = c.value; render(); }
  }

  function onInput(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    if (c.getAttribute('data-field') === 'tg-name') st.name = c.value;
  }

  function onKeydown(e) {
    if (e.key !== 'Enter') return;
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'tg-name') { e.preventDefault(); addGroup(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeydown);

  st.groups = GRP.loadGroups(tenantId);
  render();

  return function cleanup() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeydown);
  };
});
