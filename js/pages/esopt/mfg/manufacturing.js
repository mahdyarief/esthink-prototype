// Manufacturing · Overview (OEE) — port of HEAD:src/screens/Manufacturing.jsx.
// Libs: lib/locationHierarchy.js (loadDomainNodes, flatten, childrenOf, pathOf, levelLabel),
// lib/mfgOee.js (hash, apqOf, oeeOf, leavesOf, apqForNode, defaultNodeId).
App.page('manufacturing', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var LH, OEE;
  try {
    LH = await App.lib('lib/locationHierarchy.js');
    OEE = await App.lib('lib/mfgOee.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var LOSSES = [
    ['Breakdown', 3.1, 'var(--down)'], ['Setup/Changeover', 1.8, 'var(--warn)'], ['Minor Stop', 1.2, 'var(--warn)'],
    ['Reduced Speed', 1.0, 'var(--cyan)'], ['Defect/Rework', 0.8, 'var(--down)'], ['Startup Yield', 0.5, 'var(--cyan)']
  ];
  var st = { nodes: [], sel: '' };
  function bar(v, color, max) {
    var m = max || 100;
    return h`<div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, v / m * 100)}%;height:100%;background:${color};border-radius:3px"></div></div>`;
  }
  function oeeCol(v) { return v >= 80 ? 'var(--up)' : v >= 65 ? 'var(--warn)' : 'var(--down)'; }
  function render() {
    var nodes = st.nodes, sel = st.sel;
    var rows = LH.flatten(nodes);
    var selNode = null;
    for (var i = 0; i < nodes.length; i++) if (nodes[i].id === sel) selNode = nodes[i];
    var leaves = OEE.leavesOf(nodes, sel);
    var APQ = OEE.apqForNode(nodes, sel);
    var OEEv = OEE.oeeOf(APQ);
    var kids = selNode ? LH.childrenOf(nodes, sel) : [];
    var path = selNode ? LH.pathOf(nodes, sel) : [];
    var shortName = selNode ? selNode.name : '—';
    var dt = leaves.reduce(function (s, l) { return s + 0.3 + (OEE.hash(l.name) % 22) / 10; }, 0);
    var micro = leaves.reduce(function (s, l) { return s + 3 + OEE.hash('m' + l.name) % 10; }, 0);
    var activeUnits = leaves.filter(function (l) { return OEE.hash('a' + l.name) % 5 !== 0; }).length;
    var lossMul = leaves.length ? dt / 8.4 : 1;
    var kpis = [
      { l: 'OEE — ' + shortName, v: OEEv + '%', c: oeeCol(OEEv), ic: 'Gauge' },
      { l: 'Unit Aktif', v: activeUnits + ' / ' + leaves.length, c: 'var(--up)', ic: 'Cog' },
      { l: 'Downtime (hari ini)', v: dt.toFixed(1).replace('.', ',') + ' jam', c: 'var(--down)', ic: 'AlertTriangle' },
      { l: 'Micro-stop', v: String(micro), c: 'var(--warn)', ic: 'Factory' }
    ];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Overview (OEE)</h1><div class="page-sub">Ringkasan OEE, downtime &amp; kondisi plant</div></div></div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">OEE per Lokasi (Location Hierarchy)
            <select class="select w-full" data-field="mfg-node" style="margin-left:auto;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:4px 8px;font-size:11.5px;color:var(--text-100);cursor:pointer;max-width:220">${rows.map(function (g) { return h`<option value="${g.id}"${g.id === sel ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}</select></div>
          <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:12px;font-size:10.5px;color:var(--text-300)">${path.map(function (p, i) { return h`<span style="display:inline-flex;align-items:center;gap:4px">${i > 0 ? icon('ChevronRight', 10) : ''}<span style="color:${i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)'}">${p.name}</span></span>`; })}${leaves.length > 0 && kids.length > 0 ? h`<span style="margin-left:6px">· agregasi ${leaves.length} unit</span>` : ''}</div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:14px"><span style="font-family:var(--font-display);font-size:40px;font-weight:800;color:${oeeCol(OEEv)}">${OEEv}%</span><span style="font-size:11.5px;color:var(--text-300)">OEE = Availability × Performance × Quality</span></div>
          ${[['Availability', APQ.a, 'var(--up)'], ['Performance', APQ.p, 'var(--cyan)'], ['Quality', APQ.q, 'var(--up)']].map(function (r) { return h`<div style="margin-bottom:11px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${r[0]}</span><span style="font-family:var(--font-mono);color:${r[2]};font-weight:600">${r[1]}%</span></div>${bar(r[1], r[2])}</div>`; })}
          ${kids.length > 0 ? h`<div style="border-top:1px solid var(--border-dim);margin-top:12px;padding-top:10px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">OEE per ${LH.levelLabel(kids[0].levelCode)} — klik untuk drill-down:</div>${kids.map(function (c) { var v = OEE.oeeOf(OEE.apqForNode(nodes, c.id)); return h`<div data-action="mfg-drill" data-id="${c.id}" style="margin-bottom:9px;cursor:pointer"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200);display:flex;align-items:center;gap:6px">${icon('CornerDownRight', 11, { style: 'color:var(--text-300)' })}${c.name}</span><span style="font-family:var(--font-mono);color:${oeeCol(v)};font-weight:600">${v}%</span></div>${bar(v, oeeCol(v))}</div>`; })}</div>` : ''}
        </div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Six Big Losses (jam · ${shortName})</div>
          ${LOSSES.map(function (r) { var vv = r[1] * lossMul; return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${r[0]}</span><span style="font-family:var(--font-mono);color:${r[2]}">${vv.toFixed(1)}j</span></div>${bar(vv, r[2], 3.5)}</div>`; })}
        </div>
      </div></div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="mfg-drill"]') : null;
    if (t) { st.sel = t.getAttribute('data-id'); render(); }
  }
  function onChange(e) {
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'mfg-node') { st.sel = c.value; render(); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange);
  st.nodes = LH.loadDomainNodes(tenantId, 'MFG');
  st.sel = OEE.defaultNodeId(st.nodes);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
