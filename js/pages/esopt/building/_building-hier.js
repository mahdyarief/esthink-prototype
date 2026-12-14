// Building location hierarchy helpers — port of HEAD:src/components/BldHier.jsx
// (hierRows, hierCards, TileCard, KV, LocFilter, LocMap, WHOLE, floorLabel).
// Libs: lib/bldOps.js floorKey (read via App.libSync after the page loaded it).
window.BldHier = (function () {
  'use strict';
  var h = App.h, icon = App.icon;
  var WHOLE = '—';
  var _floorKey = null;
  function floorKey(f) {
    if (!_floorKey) {
      try { _floorKey = App.libSync('lib/bldOps.js').floorKey; } catch (e) { _floorKey = null; }
    }
    if (_floorKey) return _floorKey(f);
    var m = String(f == null ? '' : f).match(/-?\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }
  function floorOrder(f) { return f === WHOLE ? -99 : /rooftop|atap/i.test(f) ? 999 : floorKey(f); }
  function floorLabel(f) { return f === WHOLE ? 'Seluruh gedung' : f; }

  function hierRows(rows, colSpan, renderRow, opts) {
    opts = opts || {};
    var tree = {};
    rows.forEach(function (r) {
      var b = r.b || 'Lokasi belum ditautkan';
      var f = r.f || WHOLE;
      if (!tree[b]) tree[b] = {};
      if (!tree[b][f]) tree[b][f] = [];
      tree[b][f].push(r);
    });
    var out = [];
    Object.keys(tree).sort().forEach(function (b) {
      var all = [];
      Object.keys(tree[b]).forEach(function (f) { all = all.concat(tree[b][f]); });
      out.push(h`<tr style="background:var(--bg-overlay)"><td colspan="${colSpan}" style="font-size:12px;font-weight:700;color:var(--text-100)">${icon('Building2', 12, { style: 'vertical-align:-1px;color:var(--cyan)' })} ${b}<span style="font-weight:400;color:var(--text-300);margin-left:10px;font-size:11px">${all.length} ${opts.noun || 'baris'}</span>${opts.buildingNote ? h`<span style="font-weight:400;margin-left:14px;font-size:11px">${opts.buildingNote(b, all)}</span>` : ''}</td></tr>`);
      Object.keys(tree[b]).sort(function (x, y) { return floorOrder(x) - floorOrder(y); }).forEach(function (f) {
        out.push(h`<tr><td colspan="${colSpan}" style="font-size:11px;color:var(--cyan);padding-left:28px;font-weight:600">${icon('Layers', 11, { style: 'vertical-align:-1px' })} ${floorLabel(f)}${opts.floorNote ? h`<span style="font-weight:400;color:var(--text-300);margin-left:10px">${opts.floorNote(f, tree[b][f])}</span>` : ''}</td></tr>`);
        tree[b][f].forEach(function (r) { out.push(renderRow(r)); });
      });
    });
    return out;
  }

  function tileCard(o) {
    o = o || {};
    return h`<div class="card" style="padding:11px 12px;border-left:3px solid ${o.accent || 'var(--border-dim)'};display:flex;flex-direction:column;gap:7px;height:100%;box-sizing:border-box"><div style="display:flex;align-items:flex-start;gap:8px"><div style="flex:1;min-width:0">${o.code ? h`<div style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan)">${o.code}</div>` : ''}<div style="font-size:12.5px;font-weight:600;color:var(--text-100);overflow-wrap:anywhere">${o.title || ''}</div></div>${o.badge || ''}</div>${o.children ? h`<div style="display:grid;gap:4px">${o.children}</div>` : ''}</div>`;
  }

  function kv(o) {
    return h`<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11.5px"><span style="color:var(--text-300);flex-shrink:0">${o.k}</span><span style="color:${o.color || 'var(--text-200)'};text-align:right;${o.mono ? 'font-family:var(--font-mono)' : ''}">${o.v}</span></div>`;
  }

  function hierCards(rows, renderCard, opts) {
    opts = opts || {};
    var tree = {};
    rows.forEach(function (r) {
      var b = r.b || 'Lokasi belum ditautkan';
      var f = r.f || WHOLE;
      if (!tree[b]) tree[b] = {};
      if (!tree[b][f]) tree[b][f] = [];
      tree[b][f].push(r);
    });
    return Object.keys(tree).sort().map(function (b) {
      var all = [];
      Object.keys(tree[b]).forEach(function (f) { all = all.concat(tree[b][f]); });
      return h`<div style="margin-bottom:14px"><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:8px 16px;background:var(--bg-overlay);border-top:1px solid var(--border-dim)"><span style="font-size:12px;font-weight:700;color:var(--text-100)">${icon('Building2', 12, { style: 'vertical-align:-1px;color:var(--cyan)' })} ${b}</span><span style="font-size:11px;color:var(--text-300)">${all.length} ${opts.noun || 'item'}</span>${opts.buildingNote ? h`<span style="font-size:11px">${opts.buildingNote(b, all)}</span>` : ''}</div>${opts.buildingExtra ? h`<div style="padding:10px 16px 0">${opts.buildingExtra(b, all)}</div>` : ''}${Object.keys(tree[b]).sort(function (x, y) { return floorOrder(x) - floorOrder(y); }).map(function (f) {
        return h`<div style="padding:10px 16px 0"><div style="font-size:11px;color:var(--cyan);font-weight:600;margin-bottom:8px">${icon('Layers', 11, { style: 'vertical-align:-1px' })} ${floorLabel(f)}${opts.floorNote ? h`<span style="font-weight:400;color:var(--text-300);margin-left:10px">${opts.floorNote(f, tree[b][f])}</span>` : ''}</div><div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:10px">${tree[b][f].map(function (r, i) { return h`<div>${renderCard(r)}</div>`; })}</div></div>`;
      })}<div style="height:4px"></div></div>`;
    });
  }

  var TONE_C = { crit: 'var(--down)', warn: 'var(--warn)', ok: 'var(--up)' };
  var TONE_L = { crit: 'Kritis', warn: 'Perhatian', ok: 'Normal' };

  function locMap(cells, selected) {
    var byB = {};
    cells.forEach(function (c) { if (!byB[c.b]) byB[c.b] = []; byB[c.b].push(c); });
    return h`<div style="padding:12px 16px 14px;display:grid;gap:16px">${Object.keys(byB).sort().map(function (b) {
      return h`<div><div style="font-size:12px;font-weight:700;color:var(--text-100);margin-bottom:8px">${icon('Building2', 12, { style: 'vertical-align:-1px;color:var(--cyan)' })} ${b}</div><div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(200px, 1fr));gap:10px">${byB[b].slice().sort(function (x, y) { return floorOrder(x.f) - floorOrder(y.f); }).map(function (c) {
        var on = !!selected && selected.b === c.b && selected.f === c.f;
        var col = TONE_C[c.tone] || 'var(--border-base)';
        return h`<button type="button" data-action="loc-select" data-b="${c.b}" data-f="${c.f}" style="text-align:left;cursor:pointer;display:grid;gap:6px;padding:10px 12px;border-radius:8px;background:${on ? 'var(--bg-overlay)' : 'var(--bg-surface)'};border:1px solid ${on ? col : 'var(--border-dim)'};border-top:3px solid ${col}"><span style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${floorLabel(c.f)}</span>${c.tone ? h`<span style="font-size:9.5px;font-weight:700;color:${col};text-transform:uppercase">${TONE_L[c.tone]}</span>` : ''}</span>${c.lines.map(function (l) { return h`<span style="display:flex;justify-content:space-between;gap:8px;font-size:11px"><span style="color:var(--text-300)">${l.k}</span><span style="color:var(--text-200);text-align:right">${l.v}</span></span>`; })}</button>`;
      })}</div></div>`;
    })}</div>`;
  }

  function locFilter(cells, selected) {
    var buildings = [];
    cells.forEach(function (c) { if (buildings.indexOf(c.b) === -1) buildings.push(c.b); });
    buildings.sort();
    var floors = [];
    if (selected && selected.b) {
      cells.filter(function (c) { return c.b === selected.b; }).forEach(function (c) { if (floors.indexOf(c.f) === -1) floors.push(c.f); });
      floors.sort(function (x, y) { return floorOrder(x) - floorOrder(y); });
    }
    return h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px"><span style="font-size:11px;color:var(--text-300);font-weight:600">Tampilkan</span><select class="select" aria-label="Filter gedung" data-loc-filter="building"><option value="">Semua gedung</option>${buildings.map(function (b) { return h`<option value="${b}"${selected && selected.b === b ? ' selected' : ''}>${b}</option>`; })}</select><select class="select" aria-label="Filter lantai" data-loc-filter="floor"${selected && selected.b ? '' : ' disabled'} style="opacity:${selected && selected.b ? 1 : 0.5}"><option value="">Semua lantai</option>${floors.map(function (f) { return h`<option value="${f}"${selected && selected.f === f ? ' selected' : ''}>${floorLabel(f)}</option>`; })}</select>${selected ? h`<button type="button" class="btn-sm-ghost" data-action="loc-reset" style="font-size:11px">Reset</button>` : ''}</div>`;
  }

  return { WHOLE: WHOLE, floorOrder: floorOrder, floorLabel: floorLabel, hierRows: hierRows, hierCards: hierCards, tileCard: tileCard, kv: kv, locMap: locMap, locFilter: locFilter };
})();
