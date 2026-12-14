// Manufacturing · Energy & Cost — port of HEAD:src/screens/MfgEnergy.jsx.
// Libs: lib/locationHierarchy.js, lib/api.js (getFinanceSettings for tariff).
App.page('mfg-energy', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var LH, API;
  try {
    LH = await App.lib('lib/locationHierarchy.js');
    API = await App.lib('lib/api.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  function hash(s) { s = String(s); var hh = 7; for (var i = 0; i < s.length; i++) hh = (hh * 31 + s.charCodeAt(i)) >>> 0; return hh; }
  function kwhOf(name) { return 60 + (hash(name) % 380); }
  function unitsOf(name) { return 300 + ((hash(name) >> 5) % 700); }
  var DEFAULT_TARIFF = 1450;
  var COST = [['Energi', 58400000, 61], ['Maintenance & spare', 21300000, 22], ['Downtime loss', 12800000, 13], ['Lainnya', 3500000, 4]];
  function rupiah(n) { return n >= 1000000 ? 'Rp ' + (n / 1000000).toFixed(1) + ' jt' : 'Rp ' + Math.round(n / 1000).toLocaleString('id-ID') + ' rb'; }
  var st = { nodes: [], sel: '', tariff: DEFAULT_TARIFF };
  var disposed = false;
  function render() {
    var nodes = st.nodes, sel = st.sel;
    var rows = LH.flatten(nodes);
    var selNode = null;
    for (var i = 0; i < nodes.length; i++) if (nodes[i].id === sel) selNode = nodes[i];
    function isLeaf(id) { return LH.childrenOf(nodes, id).length === 0; }
    function leavesOf(id) {
      var nn = null; for (var i = 0; i < nodes.length; i++) if (nodes[i].id === id) nn = nodes[i];
      if (!nn) return []; if (isLeaf(id)) return [nn];
      return LH.descendantsOf(nodes, id).filter(function (d) { return isLeaf(d.id); });
    }
    function nodeKwh(id) { return leavesOf(id).reduce(function (s, m) { return s + kwhOf(m.name); }, 0); }
    function nodeUnits(id) { return leavesOf(id).reduce(function (s, m) { return s + unitsOf(m.name); }, 0); }
    function intensity(id) { var u = nodeUnits(id); return u ? (nodeKwh(id) / u).toFixed(2) : '—'; }
    var total = selNode ? nodeKwh(sel) : 0;
    var kids = selNode ? LH.childrenOf(nodes, sel) : [];
    var path = selNode ? LH.pathOf(nodes, sel) : [];
    var rootId = null;
    for (var j = 0; j < nodes.length; j++) if (nodes[j].levelCode === 'PLANT') { rootId = nodes[j].id; break; }
    var plantKwh = rootId ? nodeKwh(rootId) : total;
    var ratio = plantKwh ? total / plantKwh : 1;
    var costRows = COST.map(function (r) { return [r[0], Math.round(r[1] * ratio), r[2]]; });
    var totalCost = costRows.reduce(function (s, r) { return s + r[1]; }, 0);
    var lifeUnits = leavesOf(sel);
    var lifecycle = (lifeUnits.length ? lifeUnits : (selNode ? [selNode] : [])).slice(0, 5).map(function (l) {
      var age = 3 + hash('age' + l.name) % 9;
      return { code: l.name, age: age, note: age >= 8 ? 'Kandidat replacement' : age >= 6 ? 'Overhaul disarankan' : 'Sehat' };
    });
    var TARIFF = st.tariff;
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Energy &amp; Cost</h1><div class="page-sub">Energi per line/lokasi &amp; intensitas — agregasi dari Location Hierarchy · biaya &amp; lifecycle</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${icon('Zap', 13, { style: 'color:var(--warn)' })} Energy Monitoring per Lokasi (kWh · intensitas kWh/unit)
          <select class="select w-full" data-field="energy-node" style="margin-left:auto;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:4px 8px;font-size:11.5px;color:var(--text-100);cursor:pointer;max-width:240px">${rows.map(function (g) { return h`<option value="${g.id}"${g.id === sel ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}</select></div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:12px;font-size:10.5px;color:var(--text-300)">${path.map(function (p, i) { return h`<span style="display:inline-flex;align-items:center;gap:4px">${i > 0 ? icon('ChevronRight', 10) : ''}<span style="color:${i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)'}">${p.name}</span></span>`; })}</div>
        <div style="display:flex;align-items:baseline;gap:14px;margin-bottom:14px;flex-wrap:wrap">
          <span style="display:flex;align-items:baseline;gap:8px"><span style="font-family:var(--font-display);font-size:34px;font-weight:800;color:var(--warn)">${total.toLocaleString('id-ID')}</span><span style="font-size:11.5px;color:var(--text-300)">kWh</span></span>
          <span style="display:flex;align-items:baseline;gap:8px"><span style="font-family:var(--font-display);font-size:24px;font-weight:800;color:var(--cyan)">${intensity(sel)}</span><span style="font-size:11.5px;color:var(--text-300)">kWh/unit</span></span>
          <span style="display:flex;align-items:baseline;gap:8px"><span style="font-family:var(--font-display);font-size:24px;font-weight:800;color:var(--up)">${rupiah(total * TARIFF)}</span><span style="font-size:11.5px;color:var(--text-300)">≈ biaya energi (${selNode ? selNode.name : ''} · ${isLeaf(sel) ? 'unit' : 'agregat'})</span></span>
        </div>
        ${kids.length > 0 ? h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Per ${LH.levelLabel(kids[0].levelCode)} — klik untuk drill-down:</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px">${kids.map(function (c) {
          var v = nodeKwh(c.id);
          return h`<div data-action="energy-drill" data-id="${c.id}" style="cursor:pointer;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:12px 14px"><div style="font-size:11px;color:var(--text-300);margin-bottom:5px">${c.name}</div><div style="display:flex;align-items:baseline;gap:5px"><span style="font-family:var(--font-display);font-size:22px;font-weight:800;color:var(--warn)">${v.toLocaleString('id-ID')}</span><span style="font-size:10px;color:var(--text-300)">kWh</span></div><div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px">${intensity(c.id)} kWh/unit · <span style="color:var(--up)">${rupiah(v * TARIFF)}</span></div></div>`;
        })}</div></div>` : h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Node terdalam — tidak ada rincian di bawahnya.</div>`}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('DollarSign', 13, { style: 'color:var(--up)' })} Manufacturing Cost — ${selNode ? selNode.name : ''} (bulan berjalan)</div>
          ${costRows.map(function (r) { return h`<div style="margin-bottom:11px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${r[0]}</span><span style="font-family:var(--font-mono);color:var(--text-300)">${rupiah(r[1])} · ${r[2]}%</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${r[2]}%;height:100%;background:var(--cyan);border-radius:3px"></div></div></div>`; })}
          <div style="display:flex;justify-content:space-between;border-top:1px solid var(--border-dim);padding-top:8px;margin-top:4px;font-size:12px"><span style="color:var(--text-200);font-weight:600">Total</span><span style="font-family:var(--font-mono);color:var(--up);font-weight:600">${rupiah(totalCost)}</span></div>
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Activity', 13, { style: 'color:var(--cyan)' })} Asset Lifecycle &amp; Replacement</div>
          ${lifecycle.map(function (x) { return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border-dim)"><div style="flex:1"><div style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${x.code}</div><div style="font-size:10.5px;color:var(--text-300)">${x.age} thn</div></div><span class="badge ${x.note.indexOf('replacement') !== -1 ? 'badge-critical' : x.note.indexOf('Overhaul') !== -1 ? 'badge-warn' : 'badge-up'}" style="font-size:9.5px">${x.note}</span></div>`; })}
          <div style="font-size:10px;color:var(--text-300);font-style:italic;padding-top:8px;line-height:1.4">Rekomendasi replacement/overhaul memakai Financial Engine + Predictive (shared base).</div>
        </div>
      </div></div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="energy-drill"]') : null;
    if (t) { st.sel = t.getAttribute('data-id'); render(); }
  }
  function onChange(e) {
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'energy-node') { st.sel = c.value; render(); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange);
  st.nodes = LH.loadDomainNodes(tenantId, 'MFG');
  var plant = null;
  for (var i = 0; i < st.nodes.length; i++) if (st.nodes[i].levelCode === 'PLANT') { plant = st.nodes[i]; break; }
  st.sel = plant ? plant.id : (st.nodes[0] ? st.nodes[0].id : '');
  render();
  if (tenantId && API.getFinanceSettings) {
    API.getFinanceSettings(tenantId).then(function (d) {
      var t = Number(d && d.mfg_energy_tariff_idr_kwh);
      if (!disposed && t > 0) { st.tariff = t; render(); }
    }).catch(function () {});
  }
  return function cleanup() { disposed = true; el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
