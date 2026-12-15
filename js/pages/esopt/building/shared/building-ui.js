// Building shared UI helpers — port of HcUi Field/SourceNote/fmtWhen/rp, AssetQr, and BldHier grouping used by Building pages.
// Libs: none (floorKey comes from lib/bldOps.js at call sites that need it).
window.BldUi = (function () {
  'use strict';
  var h = App.h, icon = App.icon;
  function fmtWhen(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function rp(n) { return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); }
  function sourceNote(children) {
    return h`<div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:8px;line-height:1.45">Sumber: ${children}</div>`;
  }
  var seq = 0;
  function field(label, control, opts) {
    opts = opts || {};
    var id = opts.id || ('bld-f' + (++seq));
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px;${opts.wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  // QR pattern (prototype only, not scannable) — port of components/AssetQr.jsx.
  var N = 21;
  function finderCell(r, c, r0, c0) { var y = r - r0, x = c - c0; return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4); }
  function finder(r, c) {
    function inBox(r0, c0) { return r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7; }
    if (inBox(0, 0)) return finderCell(r, c, 0, 0);
    if (inBox(0, N - 7)) return finderCell(r, c, 0, N - 7);
    if (inBox(N - 7, 0)) return finderCell(r, c, N - 7, 0);
    return null;
  }
  function qrCells(seed) {
    var hh = 2166136261;
    var s = String(seed);
    for (var i = 0; i < s.length; i++) { hh ^= s.charCodeAt(i); hh = Math.imul(hh, 16777619); }
    var out = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var f = finder(r, c);
      hh = Math.imul(hh ^ (hh >>> 13), 1274126177) + r * 31 + c;
      if (f === null ? ((hh >>> 8) & 3) < 2 : f) out.push([r, c]);
    }
    return out;
  }
  function assetUrl(code) { return 'esopt.app/a/' + String(code || '').toLowerCase(); }
  function qrImage(code, size) {
    size = size || 120;
    var rects = qrCells(assetUrl(code)).map(function (rc) {
      return h`<rect x="${rc[1]}" y="${rc[0]}" width="1" height="1" fill="#111827"></rect>`;
    });
    return h`<svg width="${size}" height="${size}" viewBox="-1 -1 ${N + 2} ${N + 2}" role="img" aria-label="Kode QR ${code}" style="background:#fff;border-radius:4px;flex-shrink:0">${rects}</svg>`;
  }
  function qrLabel(code, name, loc) {
    return h`<div style="display:flex;gap:10px;align-items:center;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:6px;padding:10px;width:280px">${qrImage(code, 84)}<div style="min-width:0"><div style="font-family:var(--font-mono);font-size:13px;font-weight:700">${code}</div><div style="font-size:11.5px;line-height:1.35">${name}</div><div style="font-size:10px;color:#6b7280;line-height:1.35">${loc || 'Lokasi belum ditautkan'}</div><div style="font-size:8.5px;color:#9ca3af;font-family:var(--font-mono);margin-top:3px">${assetUrl(code)}</div></div></div>`;
  }
  // Deterministic sample history — port of history() in BldRegistry.jsx.
  function history(code, n) {
    n = n || 14;
    var hh = 7; var s = String(code);
    for (var i = 0; i < s.length; i++) hh = (hh * 31 + s.charCodeAt(i)) >>> 0;
    var out = [];
    for (var j = 0; j < n; j++) { hh = (hh * 1103515245 + 12345) >>> 0; out.push(40 + ((hh >>> 16) % 45) + j); }
    return out;
  }
  return { fmtWhen: fmtWhen, rp: rp, sourceNote: sourceNote, field: field, qrImage: qrImage, qrLabel: qrLabel, assetUrl: assetUrl, history: history };
})();
