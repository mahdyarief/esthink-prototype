// _benchmark-scatter.js — hand-drawn SVG quadrant (traffic vs primary) for Benchmark.
// DOMAINS config and quadrant labels stay in the Benchmark page; this helper only maps points to SVG coordinates with median reference lines and initial labels. Deliberate simplification vs Recharts ScatterChart (no App.ui.chart scatter type exists).
(function () {
  'use strict';
  var h = App.h;

  function fmt(v, digits) {
    return Number(v).toLocaleString('id-ID', { maximumFractionDigits: digits });
  }

  // points: [{x,y,label,name}]; opts: {xMax,yMin,yMax,yDigits,medX,medY,primaryFmt,quadrants}
  function renderScatter(points, opts) {
    opts = opts || {};
    var W = 640, H = 300, L = 56, R = 16, T = 16, B = 40;
    var pw = W - L - R, ph = H - T - B;
    var xMax = opts.xMax || 1;
    var yMin = opts.yMin != null ? opts.yMin : 0;
    var yMax = opts.yMax != null ? opts.yMax : 1;
    function sx(v) { return L + (v / xMax) * pw; }
    function sy(v) { return T + (1 - (v - yMin) / ((yMax - yMin) || 1)) * ph; }
    var medX = sx(opts.medX || 0), medY = sy(opts.medY != null ? opts.medY : yMin);
    var yTicks = [];
    for (var i = 0; i <= 4; i++) yTicks.push(yMin + (yMax - yMin) * i / 4);
    var xTicks = [];
    for (var j = 0; j <= 4; j++) xTicks.push(xMax * j / 4);

    var grid = h`${yTicks.map(function (t) {
      var y = sy(t);
      return h`<line x1="${L}" y1="${y}" x2="${L + pw}" y2="${y}" stroke="var(--border-dim)" stroke-dasharray="3 3"/><text x="${L - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="var(--text-300)">${fmt(t, opts.yDigits != null ? opts.yDigits : 1)}</text>`;
    })}${xTicks.map(function (t) {
      var x = sx(t);
      return h`<text x="${x}" y="${T + ph + 16}" text-anchor="middle" font-size="9" fill="var(--text-300)">${fmt(t, 0)}</text>`;
    })}`;

    var refs = h`<line x1="${medX}" y1="${T}" x2="${medX}" y2="${T + ph}" stroke="var(--border-bright)" stroke-dasharray="4 3"/><line x1="${L}" y1="${medY}" x2="${L + pw}" y2="${medY}" stroke="var(--border-bright)" stroke-dasharray="4 3"/>`;

    var dots = (points || []).map(function (p) {
      var x = sx(p.x), y = sy(p.y);
      return h`<g><title>${p.name || p.label} \u00b7 Traffic ${fmt(p.x, 0)} org \u00b7 ${opts.primaryFmt ? opts.primaryFmt(p.y) : p.y}</title><circle cx="${x}" cy="${y}" r="5" fill="#5821B6"/><text x="${x}" y="${y - 9}" text-anchor="middle" font-size="9" fill="var(--text-200)" font-family="var(--font-mono)">${p.label}</text></g>`;
    });

    var quads = (opts.quadrants || []).map(function (q) {
      var tx = q.pos && q.pos.left != null ? L + pw * 0.06 + q.pos.left * 0.4 : L + pw - 10 - 120;
      var ty = q.pos && q.pos.top != null ? T + 14 : T + ph - 28;
      if (q.id === 'tl') { tx = L + 12; ty = T + 14; }
      if (q.id === 'tr') { tx = L + pw - 12; ty = T + 14; }
      if (q.id === 'bl') { tx = L + 12; ty = T + ph - 14; }
      if (q.id === 'br') { tx = L + pw - 12; ty = T + ph - 14; }
      var anchor = q.align === 'right' ? 'end' : 'start';
      return h`<g pointer-events="none"><text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="9.5" font-weight="700" fill="${q.color}">${q.name}</text><text x="${tx}" y="${ty + 12}" text-anchor="${anchor}" font-size="8.5" fill="var(--text-300)">${q.hint}</text></g>`;
    });

    return h`<svg viewBox="0 0 ${W} ${H}" width="100%" height="280" role="img" aria-label="Kuadran Traffic vs Performa" style="display:block">${grid}${refs}${dots}${quads}<text x="${L + pw / 2}" y="${H - 4}" text-anchor="middle" font-size="9" fill="var(--text-300)">Traffic (pengunjung)</text><text x="12" y="${T + ph / 2}" text-anchor="middle" font-size="9" fill="var(--text-300)" transform="rotate(-90 12 ${T + ph / 2})">${opts.yLabel || ''}</text></svg>`;
  }

  window.__benchmarkScatter = { renderScatter: renderScatter };
  window.BenchmarkScatter = window.__benchmarkScatter;
})();
