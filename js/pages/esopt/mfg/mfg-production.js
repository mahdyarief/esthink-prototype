// Manufacturing · Production & Quality — port of HEAD:src/screens/MfgProduction.jsx.
// Lib: lib/locationHierarchy.js (loadDomainNodes, flatten, childrenOf, descendantsOf, pathOf).
App.page('mfg-production', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var LH;
  try { LH = await App.lib('lib/locationHierarchy.js'); } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  function hash(s) { s = String(s); var hh = 7; for (var i = 0; i < s.length; i++) hh = (hh * 31 + s.charCodeAt(i)) >>> 0; return hh; }
  var PRODUCTS = ['Botol PET 500ml', 'Tutup Ulir 28mm', 'Komponen CNC A1', 'Case Karton B', 'Preform 30mm', 'Label Roll 12"'];
  var SHIFTS = ['Shift 1', 'Shift 2', 'Shift 3'];
  var REASONS = ['Breakdown — alarm getaran', 'Minor stop — jam material', 'Changeover produk', 'Setup/adjust die', 'Menunggu QC'];
  var sevC = { crit: 'var(--down)', warn: 'var(--warn)', info: 'var(--cyan)' };
  var MM = ['00', '05', '10', '22', '42', '15'];
  function lineRow(l) {
    var planned = 2000 + (hash('pl' + l.name) % 48) * 1000;
    var good = Math.round(planned * (0.72 + (hash('g' + l.name) % 22) / 100));
    return {
      id: l.id, line: l.name.replace(/^Line /, ''),
      po: 'PO-' + (2400 + hash('po' + l.name) % 99),
      product: PRODUCTS[hash('p' + l.name) % PRODUCTS.length],
      batch: 'B-' + (hash('b' + l.name) % 9000 + 1000),
      shift: SHIFTS[hash('sh' + l.name) % SHIFTS.length],
      planned: planned, cycle: (2 + hash('cy' + l.name) % 320) + ' s',
      good: good, reject: 40 + hash('r' + l.name) % 220, rework: 20 + hash('rw' + l.name) % 90, scrap: 10 + hash('s' + l.name) % 40,
      target: planned, actual: good, due: ['14:00', '16:00', '18:00', '20:00'][hash(l.name) % 4],
      micro: 2 + hash('ms' + l.name) % 18
    };
  }
  function bar(v, color, max) {
    var m = max || 100;
    return h`<div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, v / m * 100)}%;height:100%;background:${color};border-radius:3px"></div></div>`;
  }
  var st = { nodes: [], sel: '', acked: {} };
  function render() {
    var nodes = st.nodes, sel = st.sel;
    var rows = LH.flatten(nodes);
    var selNode = null;
    for (var i = 0; i < nodes.length; i++) if (nodes[i].id === sel) selNode = nodes[i];
    var path = selNode ? LH.pathOf(nodes, sel) : [];
    function isLeaf(id) { return LH.childrenOf(nodes, id).length === 0; }
    var leaves = selNode ? (isLeaf(sel) ? [selNode] : LH.descendantsOf(nodes, sel).filter(function (d) { return isLeaf(d.id); })) : [];
    var lineRows = leaves.map(lineRow);
    var q = lineRows.reduce(function (a, r) { return { good: a.good + r.good, reject: a.reject + r.reject, rework: a.rework + r.rework, scrap: a.scrap + r.scrap }; }, { good: 0, reject: 0, rework: 0, scrap: 0 });
    var totQ = q.good + q.reject + q.rework + q.scrap;
    var fpy = totQ ? (q.good / totQ * 100).toFixed(1) : '—';
    var totalMicro = lineRows.reduce(function (s, r) { return s + r.micro; }, 0);
    var defects = [['Dimensi', 0.41], ['Permukaan', 0.28], ['Kontaminasi', 0.18], ['Lainnya', 0.13]].map(function (d) { return [d[0], Math.round(q.reject * d[1])]; });
    var defMax = Math.max.apply(null, [1].concat(defects.map(function (d) { return d[1]; })));
    var downtime = lineRows.filter(function (r) { return hash('dt' + r.line) % 2 === 0; }).map(function (r) {
      var hh = hash('dt' + r.line);
      var sev = hh % 3 === 0 ? 'crit' : hh % 3 === 1 ? 'warn' : 'info';
      return { time: (9 + hh % 9) + ':' + MM[hh % MM.length], machine: r.line, reason: REASONS[hh % REASONS.length], dur: (5 + hh % 50) + ' mnt', sev: sev, ackedIdx: null, key: r.id };
    });
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Production &amp; Quality</h1><div class="page-sub">Order tracking, downtime/andon &amp; quality counts — agregasi per Location Hierarchy</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-2" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${icon('MapPin', 13, { style: 'color:var(--cyan)' })} Lokasi (Location Hierarchy) — data = level ini + turunannya
          <select class="select w-full" data-field="prod-node" style="margin-left:auto;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:4px 8px;font-size:11.5px;color:var(--text-100);cursor:pointer;max-width:240px">${rows.map(function (g) { return h`<option value="${g.id}"${g.id === sel ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}</select></div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:10.5px;color:var(--text-300)">${path.map(function (p, i) { return h`<span style="display:inline-flex;align-items:center;gap:4px">${i > 0 ? icon('ChevronRight', 10) : ''}<span style="color:${i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)'}">${p.name}</span></span>`; })}<span style="margin-left:6px">· ${lineRows.length} line</span></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl" style="display:flex;align-items:center;gap:6px">${icon('ClipboardList', 13, { style: 'color:var(--cyan)' })} Production Context — produk · perintah produksi · batch · shift · qty</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable" style="min-width:760px"><thead><tr><th>PO</th><th>Line</th><th>Produk</th><th>Batch</th><th>Shift</th><th>Planned</th><th>Std Cycle</th><th>Good</th><th>Reject</th><th>Rework</th></tr></thead><tbody>
        ${lineRows.length === 0 ? h`<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada line pada node ini</td></tr>` : lineRows.map(function (p) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${p.po}</td><td style="font-size:12px;color:var(--text-200)">${p.line}</td><td style="font-size:12px;color:var(--text-100)">${p.product}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${p.batch}</td><td style="font-size:11px;color:var(--text-200)">${p.shift}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-200)">${p.planned.toLocaleString('id-ID')}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${p.cycle}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--up)">${p.good.toLocaleString('id-ID')}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--down)">${p.reject}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--warn)">${p.rework}</td></tr>`; })}
        </tbody></table></div></div>
      </div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Boxes', 13, { style: 'color:var(--cyan)' })} Production &amp; Order Tracking (shift berjalan)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px">${lineRows.map(function (o) {
          var pct = Math.round(o.actual / o.target * 100);
          var c = pct >= 95 ? 'var(--up)' : pct >= 80 ? 'var(--warn)' : 'var(--down)';
          return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:12px 14px"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px"><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${o.po}</span><span style="font-size:10px;color:var(--text-300)">due ${o.due}</span></div><div style="font-size:12px;color:var(--text-100);font-weight:500">${o.product}</div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">${o.line}</div><div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px"><span style="font-family:var(--font-mono);color:var(--text-200)">${o.actual.toLocaleString('id-ID')} / ${o.target.toLocaleString('id-ID')}</span><span style="font-family:var(--font-mono);color:${c};font-weight:600">${pct}%</span></div>${bar(pct, c)}</div>`;
        })}</div>
      </div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('AlertTriangle', 13, { style: 'color:var(--warn)' })} Downtime &amp; Andon (event · ${selNode ? selNode.name : ''})</div>
        ${downtime.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Tidak ada downtime pada scope ini.</div>` : downtime.map(function (d, i) {
          var acked = st.acked[d.key] === true || hash('dt' + d.machine) % 2 === 0;
          return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:${i < downtime.length - 1 ? '1px solid var(--border-dim)' : 'none'}"><span style="width:8px;height:8px;border-radius:50%;background:${sevC[d.sev]};flex-shrink:0"></span><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);width:44px">${d.time}</span><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan);width:120px">${d.machine}</span><span style="flex:1;font-size:11.5px;color:var(--text-200)">${d.reason}</span><span style="font-family:var(--font-mono);font-size:11px;color:${sevC[d.sev]};width:56px;text-align:right">${d.dur}</span>${acked ? h`<span class="badge badge-up" style="font-size:9px;min-width:64px;text-align:center">Acked</span>` : h`<button type="button" class="btn-ghost" data-action="prod-ack" data-id="${d.key}" style="font-size:10px;min-width:64px">Ack</button>`}</div>`;
        })}
      </div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Gauge', 13, { style: 'color:var(--cyan)' })} Quality Counts &amp; Micro-stop — ${selNode ? selNode.name : ''}</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px">${[['Good', q.good, 'var(--up)'], ['Reject', q.reject, 'var(--down)'], ['Rework', q.rework, 'var(--warn)'], ['Scrap', q.scrap, 'var(--down)']].map(function (kv) { return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:7px;padding:8px 6px;text-align:center"><div style="font-family:var(--font-display);font-size:17px;font-weight:700;color:${kv[2]}">${kv[1].toLocaleString('id-ID')}</div><div style="font-size:9.5px;color:var(--text-300)">${kv[0]}</div></div>`; })}</div>
        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:10px"><span style="color:var(--text-200)">First Pass Yield</span><span style="font-family:var(--font-mono);color:var(--up);font-weight:600">${fpy}%</span></div>
        <div style="font-size:10.5px;color:var(--text-300);margin-bottom:5px">Defect Pareto</div>
        ${defects.map(function (d) { return h`<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px"><span style="font-size:11px;color:var(--text-200);width:78px;flex-shrink:0">${d[0]}</span><div style="flex:1">${bar(d[1], 'var(--warn)', defMax)}</div><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300);width:24px;text-align:right">${d[1]}</span></div>`; })}
        <div style="border-top:1px solid var(--border-dim);padding-top:8px;margin-top:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-size:11px;color:var(--text-200)">Micro-stop per line (berhenti singkat, hari ini)</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--warn)">Σ ${totalMicro}</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">${lineRows.map(function (r) { return h`<span class="tag" style="font-size:10px">${r.line} · ${r.micro}</span>`; })}</div>
          <div style="font-size:10px;color:var(--text-300);font-style:italic;margin-top:8px;line-height:1.4">Quality counts = <b>input MANUAL (MVP)</b>; auto quality detection = fase lanjut. Micro-stop = metode &amp; <b>sumber data perlu klarifikasi ke Estrada</b>.</div>
        </div>
      </div></div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="prod-ack"]') : null;
    if (t) { st.acked[t.getAttribute('data-id')] = true; render(); }
  }
  function onChange(e) {
    var c = e.target;
    if (c && c.getAttribute && c.getAttribute('data-field') === 'prod-node') { st.sel = c.value; render(); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange);
  st.nodes = LH.loadDomainNodes(tenantId, 'MFG');
  var plant = null;
  for (var i = 0; i < st.nodes.length; i++) if (st.nodes[i].levelCode === 'PLANT') { plant = st.nodes[i]; break; }
  st.sel = plant ? plant.id : (st.nodes[0] ? st.nodes[0].id : '');
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
