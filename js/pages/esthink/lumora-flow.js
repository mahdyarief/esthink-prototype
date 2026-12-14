// Lumora People Flow & Journey — replaces HEAD:src/screens/LumoraFlow.jsx
// Libs: lib/api.js (getSeries, ZoneFlows, JourneyPatterns, RetailRecos)
// Sankey is hand-built SVG (same geometry as the React screen), no chart library.
// Interactions: zone highlight pills + flow rows, expandable behaviour patterns.
App.page('lumora-flow', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var API;
  try { API = await App.lib('lib/api.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var flowFromDB = function (f) { return { from: f.from_zone, to: f.to_zone, vol: f.volume }; };
  var patternFromDB = function (p) {
    return { id: p.code, tag: p.tag, pct: p.pct, color: p.color, path: p.path, visitors: p.visitors,
      avgDwell: p.avg_dwell, convRate: p.conv_rate, insight: p.insight };
  };
  var flowRecoFromDB = function (r) { return { urgency: r.urgency, title: r.title, body: r.body }; };

  var COL_X = { 0: 8, 1: 30, 2: 58, 3: 78 };
  var NODE_W = 14, NODE_H = 7, ROW_GAP = 12;
  var COL_ROW_START = { 0: 1, 1: 0, 2: 0.5, 3: 0 };

  function nodeY(col, row) { return COL_ROW_START[col] * ROW_GAP + row * ROW_GAP + 2; }

  var state = { nodes: [], flows: [], patterns: [], recos: [], hlNode: null, openPattern: null };
  var disposed = false;

  function findNode(id) {
    for (var i = 0; i < state.nodes.length; i++) if (state.nodes[i].id === id) return state.nodes[i];
    return null;
  }

  function sankey() {
    var NODES = state.nodes, FLOWS = state.flows, highlight = state.hlNode;
    var maxVol = FLOWS.length ? Math.max.apply(null, FLOWS.map(function (f) { return f.vol; })) : 0;

    var paths = FLOWS.map(function (f) {
      var from = findNode(f.from), to = findNode(f.to);
      if (!from || !to) return '';
      var x1 = COL_X[from.col] + NODE_W;
      var y1 = nodeY(from.col, from.row) + NODE_H / 2;
      var x2 = COL_X[to.col];
      var y2 = nodeY(to.col, to.row) + NODE_H / 2;
      var mx = (x1 + x2) / 2;
      var strokeW = Math.max(0.3, (f.vol / maxVol) * 2.8);
      var isHl = highlight === f.from || highlight === f.to;
      var opacity = highlight ? (isHl ? 0.75 : 0.08) : 0.28;
      return h`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${isHl ? from.color : '#818CF8'}" stroke-width="${strokeW}" stroke-opacity="${opacity}" style="transition:stroke-opacity 0.25s"></path>`;
    });

    var nodes = NODES.map(function (n) {
      var x = COL_X[n.col], y = nodeY(n.col, n.row);
      var isHl = highlight === n.id;
      var connected = highlight && FLOWS.some(function (f) {
        return f.from === highlight || f.to === highlight ? (f.from === n.id || f.to === n.id) : false;
      });
      var dimmed = highlight && !isHl && !connected;
      var label = n.label.length > 10 ? n.label.slice(0, 10) + '…' : n.label;
      return h`<g style="opacity:${dimmed ? 0.3 : 1};transition:opacity 0.25s">
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${NODE_H}" rx="0.8" fill="${isHl ? n.color : 'var(--bg-overlay)'}" stroke="${n.color}" stroke-width="${isHl ? 0 : 0.4}" stroke-opacity="0.7"></rect>
        <text x="${x + NODE_W / 2}" y="${y + NODE_H / 2 + 0.5}" text-anchor="middle" dominant-baseline="middle" font-size="1.6" fill="${isHl ? '#fff' : 'var(--text-200)'}" font-family="monospace" style="font-size:1.5px">${label}</text>
        <text x="${x + NODE_W / 2}" y="${y + NODE_H - 1.2}" text-anchor="middle" dominant-baseline="middle" font-size="1.3" fill="${isHl ? 'rgba(255,255,255,.8)' : n.color}" font-family="monospace">${n.visitors}</text>
      </g>`;
    });

    var cols = [['Entry', 0], ['Browse', 1], ['Action', 2], ['Exit / Checkout', 3]].map(function (c) {
      return h`<text x="${COL_X[c[1]] + NODE_W / 2}" y="0.8" text-anchor="middle" font-size="1.8" fill="var(--text-300)" font-family="monospace" font-weight="600" letter-spacing="0.05em">${c[0]}</text>`;
    });

    return h`<svg viewBox="0 0 100 55" style="width:100%;height:100%" preserveAspectRatio="xMidYMid meet">
      ${paths}${nodes}${cols}
    </svg>`;
  }

  function render() {
    if (disposed) return;
    var NODES = state.nodes, FLOWS = state.flows, PATTERNS = state.patterns;
    var totalVisitors = NODES.filter(function (n) { return n.col === 0; }).reduce(function (s, n) { return s + (n.visitors || 0); }, 0)
      || NODES.reduce(function (s, n) { return s + (n.visitors || 0); }, 0);
    var pctConverted = (function () {
      var tot = PATTERNS.reduce(function (s, p) { return s + (p.visitors || 0); }, 0);
      if (!tot) return 0;
      var conv = PATTERNS.reduce(function (s, p) { return s + (p.visitors || 0) * (parseFloat(p.convRate) || 0); }, 0);
      return +(conv / tot).toFixed(1);
    })();
    var hlLabel = state.hlNode ? (findNode(state.hlNode) || {}).label : null;

    var kpis = [
      { label: 'Avg Journey Duration', val: '11m 24s', color: 'var(--warn)' },
      { label: 'Zona Paling Sering Dilalui', val: 'Display Utama', color: '#818CF8', small: true },
      { label: 'Exit Tanpa Beli', val: '55.9%', color: 'var(--down)' },
      { label: 'Pola Teridentifikasi', val: PATTERNS.length, color: 'var(--cyan)' }
    ];

    var pills = NODES.map(function (n) {
      var on = state.hlNode === n.id;
      return h`<button data-action="focus-node" data-node="${n.id}" style="padding:3px 9px;border-radius:20px;font-size:10.5px;cursor:pointer;border:none;background:${on ? n.color : 'var(--bg-overlay)'};color:${on ? '#fff' : 'var(--text-300)'};transition:all .18s;font-family:var(--font-mono)">${n.label}</button>`;
    });

    var topFlows = FLOWS.slice().sort(function (a, b) { return b.vol - a.vol; }).slice(0, 12).map(function (f, i) {
      var from = findNode(f.from), to = findNode(f.to);
      var pct = from && from.visitors ? Math.round(f.vol / from.visitors * 100) : 0;
      var active = state.hlNode === f.from || state.hlNode === f.to;
      return h`<div data-action="focus-flow" data-node="${f.from}" role="button" tabindex="0" aria-label="Filter transisi ${from ? from.label : ''} ke ${to ? to.label : ''}" style="padding:9px 16px;border-bottom:1px solid var(--border-dim);cursor:pointer;display:flex;align-items:center;gap:10px;background:${active ? 'var(--bg-overlay)' : 'transparent'}">
        <span style="width:18px;font-size:10px;color:var(--text-300);font-family:var(--font-mono);text-align:right">#${i + 1}</span>
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:4px;font-size:11.5px">
            <span style="color:var(--text-100);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${from ? from.label : ''}</span>
            ${App.icon('ArrowRight', 10, { style: 'color:var(--text-300);flex-shrink:0' })}
            <span style="color:var(--text-100);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${to ? to.label : ''}</span>
          </div>
          <div style="margin-top:4px;height:3px;background:var(--bg-overlay);border-radius:2px;overflow:hidden">
            <div style="width:${pct}%;height:100%;background:#5821B6;border-radius:2px"></div>
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:#818CF8">${f.vol}</div>
          <div style="font-size:9.5px;color:var(--text-300)">${pct}% dari ${from ? from.label : ''}</div>
        </div>
      </div>`;
    });

    var patterns = PATTERNS.map(function (p) {
      var open = state.openPattern === p.id;
      return h`<div data-action="toggle-pattern" data-pattern="${p.id}" role="button" tabindex="0" aria-label="Pola ${p.tag}" class="card p-[15px] gap-0" style="padding:12px;cursor:pointer;border:1px solid ${open ? p.color : 'var(--border-dim)'};transition:all .2s;grid-column:${open ? 'span 2' : 'span 1'}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
          <span style="display:inline-block;padding:2px 7px;border-radius:3px;font-size:9.5px;font-weight:700;background:${p.color}22;color:${p.color};letter-spacing:.03em">${p.tag}</span>
          ${open ? App.icon('ChevronUp', 12, { style: 'color:var(--text-300)' }) : App.icon('ChevronDown', 12, { style: 'color:var(--text-300)' })}
        </div>
        <div style="display:flex;align-items:baseline;gap:4px;margin-bottom:2px">
          <span style="font-size:22px;font-weight:700;color:${p.color};font-family:var(--font-mono)">${p.pct}%</span>
          <span style="font-size:10px;color:var(--text-300)">dari pengunjung</span>
        </div>
        <div style="font-size:10.5px;color:var(--text-200);margin-bottom:${open ? 10 : 0}px;line-height:1.4">${p.path}</div>
        ${open ? h`<div style="border-top:1px solid var(--border-dim);padding-top:10px;margin-top:4px">
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px">
            ${[['Pengunjung', p.visitors], ['Avg Dwell', p.avgDwell], ['Conv Rate', p.convRate]].map(function (c) {
              return h`<div style="background:var(--bg-overlay);border-radius:5px;padding:6px 8px">
                <div style="font-size:9.5px;color:var(--text-300);margin-bottom:2px">${c[0]}</div>
                <div style="font-size:12px;font-family:var(--font-mono);color:var(--text-100);font-weight:600">${c[1]}</div>
              </div>`;
            })}
          </div>
          <div style="display:flex;gap:6px;align-items:flex-start">
            ${App.icon('Lightbulb', 11, { style: 'color:' + p.color + ';flex-shrink:0;margin-top:1px' })}
            <span style="font-size:11px;color:var(--text-300);line-height:1.55">${p.insight}</span>
          </div>
        </div>` : ''}
      </div>`;
    });

    var recoCells = state.recos.map(function (r, i) {
      return h`<div style="padding:12px 16px;border-bottom:${i < 2 ? '1px solid var(--border-dim)' : 'none'};border-right:${i % 2 === 0 ? '1px solid var(--border-dim)' : 'none'}">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
          <div style="width:6px;height:6px;border-radius:50%;background:${r.urgency === 'critical' ? 'var(--down)' : r.urgency === 'warn' ? 'var(--warn)' : 'var(--cyan)'};flex-shrink:0"></div>
          <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${r.title}</span>
          ${r.urgency === 'critical' ? h`<span class="badge badge-critical">Prioritas</span>` : ''}
        </div>
        <div style="font-size:11.5px;color:var(--text-300);line-height:1.55;margin-left:12px">${r.body}</div>
      </div>`;
    });

    el.innerHTML = String(h`<div class="esthink-theme">
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:10px;font-weight:700;letter-spacing:0.08em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:2px 8px;border-radius:4px">ESTHINK</span>
            <span style="font-size:10px;color:var(--text-300)">Retail & F&B</span>
          </div>
          <h1 class="page-title">People Flow & Journey</h1>
          <div class="page-sub">Visualisasi pergerakan pengunjung antar zona — pola perilaku & rekomendasi AI</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="text-align:right">
            <div style="font-size:10px;color:var(--text-300);margin-bottom:2px">Total pengunjung hari ini</div>
            <div style="font-size:20px;font-weight:700;font-family:var(--font-mono);color:#818CF8">${totalVisitors.toLocaleString('id-ID')}</div>
          </div>
          <div style="width:1px;height:36px;background:var(--border-dim)"></div>
          <div style="text-align:right">
            <div style="font-size:10px;color:var(--text-300);margin-bottom:2px">Converted to purchase</div>
            <div style="font-size:20px;font-weight:700;font-family:var(--font-mono);color:var(--up)">${pctConverted}%</div>
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
        ${kpis.map(function (k) {
          return h`<div class="card p-[15px] gap-0" style="padding:12px 16px">
            <div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div>
            <div style="font-size:${k.small ? 14 : 20}px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div>
          </div>`;
        })}
      </div>

      <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0" style="padding:16px">
          <div class="sect-lbl mb-3" style="display:flex;justify-content:space-between">
            <span>Aliran Pergerakan Zona — Hari Ini</span>
            <span style="font-size:10.5px;color:var(--text-300)">${state.hlNode ? 'Filter: ' + (hlLabel || '') : 'Klik node untuk filter'}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px">${pills}</div>
          <div style="width:100%;height:260px">${sankey()}</div>
          <div style="display:flex;gap:16px;margin-top:8px;justify-content:center">
            ${[['Entry / Transit', '#06B6D4'], ['Browse Zone', '#5821B6'], ['Action Zone', '#818CF8'], ['Checkout / Exit', 'var(--up)']].map(function (p) {
              return h`<div style="display:flex;align-items:center;gap:5px">
                <div style="width:10px;height:10px;background:${p[1]};border-radius:2px;opacity:.8"></div>
                <span style="font-size:9.5px;color:var(--text-300)">${p[0]}</span>
              </div>`;
            })}
          </div>
        </div>

        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)">
            <span class="sect-lbl">Top Transisi Zona</span>
          </div>
          <div style="overflow-y:auto;max-height:360px">${topFlows}</div>
        </div>
      </div>

      <div style="margin-bottom:16px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
          ${App.icon('Navigation', 13, { style: 'color:#5821B6' })}
          <span class="sect-lbl">Pola Perilaku Teridentifikasi</span>
          <span style="font-size:10.5px;color:var(--text-300);margin-left:4px">AI-detected dari ${totalVisitors} perjalanan hari ini</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px">${patterns}</div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:6px">
          ${App.icon('Lightbulb', 13, { style: 'color:#818CF8' })}
          <span class="sect-lbl">Rekomendasi Operasional AI</span>
          <span style="font-size:10.5px;color:var(--text-300);margin-left:4px">Berdasarkan pola pergerakan hari ini</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr)">${recoCells}</div>
      </div>
    </div>`);
  }

  function toggleNode(id) { state.hlNode = state.hlNode === id ? null : id; render(); }
  function togglePattern(id) { state.openPattern = state.openPattern === id ? null : id; render(); }

  function onClick(e) {
    var t = e.target.closest('[data-action]');
    if (!t || !el.contains(t)) return;
    var action = t.getAttribute('data-action');
    if (action === 'focus-node' || action === 'focus-flow') toggleNode(t.getAttribute('data-node'));
    else if (action === 'toggle-pattern') togglePattern(t.getAttribute('data-pattern'));
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest('[data-action]');
    if (!t || !el.contains(t)) return;
    var action = t.getAttribute('data-action');
    if (action !== 'focus-flow' && action !== 'toggle-pattern') return;
    e.preventDefault();
    if (action === 'focus-flow') toggleNode(t.getAttribute('data-node'));
    else togglePattern(t.getAttribute('data-pattern'));
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);

  render();

  var tenantId = ctx.tenantId;
  if (tenantId) {
    // React: each source loaded independently with catch(() => {}) — a failing source leaves its section empty.
    Promise.all([
      API.getSeries(tenantId, 'flow.nodes').catch(function () { return []; }),
      API.ZoneFlows.list(tenantId).catch(function () { return []; }),
      API.JourneyPatterns.list(tenantId).catch(function () { return []; }),
      API.RetailRecos.list(tenantId).catch(function () { return []; })
    ]).then(function (r) {
      if (disposed) return;
      state.nodes = r[0] || [];
      state.flows = (r[1] || []).map(flowFromDB);
      state.patterns = (r[2] || []).map(patternFromDB);
      state.recos = (r[3] || []).filter(function (x) { return x.screen === 'flow'; }).map(flowRecoFromDB);
      render();
    });
  }

  return function () {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKey);
  };
});
