// Building · BMS Monitoring — port of HEAD:src/screens/BldBms.jsx (+ components/BldHier.jsx LocFilter/LocMap/hierRows/hierCards/TileCard/KV inlined here).
// Libs: lib/bldSystems.js, lib/bldOps.js, lib/bldMonitor.js, lib/bldCompliance.js, lib/bldCompleteness.js; helper building-ui.js.
App.page('bld-bms', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var BS, OPS, MON, COMP, BC;
  try {
    await App.load('js/pages/esopt/building/shared/building-ui.js');
    BS = await App.lib('lib/bldSystems.js'); OPS = await App.lib('lib/bldOps.js');
    MON = await App.lib('lib/bldMonitor.js'); COMP = await App.lib('lib/bldCompliance.js');
    BC = await App.lib('lib/bldCompleteness.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var B = window.BldUi, tenantId = ctx.tenantId || null;
  var TABS = [['ringkasan', 'Ringkasan'], ['aset', 'Aset Terpantau'], ['hvac', 'HVAC'], ['lighting', 'Lighting'], ['lift', 'Lift & Eskalator'], ['fire', 'Fire & Life Safety'], ['akses', 'Akses & Keamanan'], ['cctv', 'CCTV']];
  var sc = { ok: 'var(--up)', warn: 'var(--warn)', crit: 'var(--down)' };
  var TONE_BMS = { crit: 'var(--down)', warn: 'var(--warn)', ok: 'var(--up)' };
  var TONE_BADGE = { crit: 'badge-critical', warn: 'badge-warn', ok: 'badge-up' };
  var TONE_LABEL = { crit: 'Kritis', warn: 'Perhatian', ok: 'Normal' };
  var WHOLE = '—';
  var omni = App.libSync('lib/bldOps.js');
  function floorOrder(f) { return f === WHOLE ? -99 : (/rooftop|atap/i.test(f) ? 999 : OPS.floorKey(f)); }
  function floorLabel(f) { return f === WHOLE ? 'Seluruh gedung' : f; }
  function na(v, fmt) { if (v == null) return h`<span style="color:var(--text-300);font-style:italic">Not Available</span>`; return fmt ? fmt(v) : v; }
  try { BC.zoneCompleteness(tenantId); } catch (e) {}
  var st = { rows: BS.loadBldSystems(tenantId), sup: MON.loadSuppress(tenantId), ask: null, reason: '', sel: null, tab: (ctx.params && ctx.params._tab) || 'ringkasan', search: '', liftSel: null };
  var liftsAll = MON.elevatorRows(tenantId), fireAll = MON.fireRows(tenantId), lsAlerts = MON.lifeSafetyAlerts(tenantId);
  var wos = OPS.WorkOrders.load(tenantId), places = OPS.assetPlaces(tenantId);
  function placeOf(x) { return places.find(function (p) { return p.id === x.locId; }); }
  var stLabel = { ok: 'Normal', warn: 'Perhatian', crit: 'Kritis' }, stBadge = { ok: 'badge-up', warn: 'badge-warn', crit: 'badge-critical' };
  var critC = { Tinggi: 'var(--down)', Sedang: 'var(--warn)', Rendah: 'var(--text-300)' };
  function keep(r) { return !st.sel || ((r.b || 'Lokasi belum ditautkan') === st.sel.b && (!st.sel.f || (r.f || WHOLE) === st.sel.f)); }
  function assets() {
    return st.rows.filter(function (x) { return !st.search || (x.code + ' ' + BS.assetName(x) + ' ' + x.type + ' ' + x.loc).toLowerCase().indexOf(st.search.toLowerCase()) !== -1; })
      .map(function (x) { var p = placeOf(x); return Object.assign({}, x, { b: p ? p.building : undefined, f: p ? p.floor : undefined, place: p }); });
  }
  var liftDown = liftsAll.filter(function (e) { return e.shown !== 'Beroperasi'; }).length;
  var doorAlarm = MON.DOORS.filter(function (d) { return d.alarm; }).length;
  var camOff = MON.CAMERAS.filter(function (c) { return c.st !== 'Online'; }).length;
  function mapCells() {
    var cellMap = {};
    function cellOf(r) { var b = r.b || 'Lokasi belum ditautkan', f = r.f || WHOLE, id = b + '|' + f; if (!cellMap[id]) cellMap[id] = { b: b, f: f, hv: [], lf: [], fi: [], dr: [], cm: [], lt: [] }; return cellMap[id]; }
    MON.HVAC.forEach(function (x) { cellOf(x).hv.push(x); }); liftsAll.forEach(function (x) { cellOf(x).lf.push(x); }); fireAll.forEach(function (x) { cellOf(x).fi.push(x); });
    MON.DOORS.forEach(function (x) { cellOf(x).dr.push(x); }); MON.CAMERAS.forEach(function (x) { cellOf(x).cm.push(x); }); MON.LIGHTING.forEach(function (x) { cellOf(x).lt.push(x); });
    return Object.keys(cellMap).map(function (k) { return cellMap[k]; }).map(function (c) {
      var lines = [], tones = [];
      var hvCrit = c.hv.filter(function (x) { return x.status === 'crit'; }).length, hvWarn = c.hv.filter(function (x) { return x.status === 'warn'; }).length;
      if (c.hv.length) { lines.push({ k: 'HVAC', v: (hvCrit || hvWarn) ? hvCrit + ' kritis · ' + hvWarn + ' deviasi' : c.hv.length + ' unit normal' }); tones.push(hvCrit ? 'crit' : hvWarn ? 'warn' : 'ok'); }
      var ldown = c.lf.filter(function (e) { return e.shown !== 'Beroperasi'; }).length;
      if (c.lf.length) { lines.push({ k: 'Lift', v: ldown ? ldown + ' tidak beroperasi' : 'beroperasi' }); tones.push(ldown ? 'warn' : 'ok'); }
      var fbad = c.fi.filter(function (d) { return d.st !== 'Normal'; }).length;
      if (c.fi.length) { lines.push({ k: 'Fire', v: fbad ? fbad + ' perangkat alarm' : 'normal' }); tones.push(fbad ? 'crit' : 'ok'); }
      var dal = c.dr.filter(function (d) { return d.alarm; }).length;
      if (c.dr.length) { lines.push({ k: 'Akses', v: dal ? dal + ' pintu alarm' : 'tanpa alarm' }); tones.push(dal ? 'crit' : 'ok'); }
      var coff = c.cm.filter(function (x) { return x.st !== 'Online'; }).length;
      if (c.cm.length) { lines.push({ k: 'CCTV', v: coff ? coff + ' offline' : 'online' }); tones.push(coff ? 'warn' : 'ok'); }
      if (c.lt.length) lines.push({ k: 'Lighting', v: c.lt.filter(function (l) { return l.on; }).length + ' dari ' + c.lt.length + ' menyala' });
      var tone = tones.indexOf('crit') !== -1 ? 'crit' : tones.indexOf('warn') !== -1 ? 'warn' : tones.length ? 'ok' : undefined;
      return { b: c.b, f: c.f, tone: tone, lines: lines };
    });
  }
  function card(iconName, color, title, right, body) {
    return h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
      <div style="padding:11px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:6px">${icon(iconName, 13, { style: 'color:' + (color || 'var(--cyan)') })}<span class="sect-lbl">${title}</span><span style="margin-left:auto">${right || ''}</span></div>${body}</div>`;
  }
  function note(children) { return h`<div style="padding:0 16px 10px">${B.sourceNote(children)}</div>`; }
  function metric(label, value, color) { return h`<div><div style="font-size:10px;color:var(--text-300);font-weight:600">${label}</div><div style="font-family:var(--font-mono);font-size:15px;font-weight:700;color:${color || 'var(--text-100)'}">${value}</div></div>`; }
  function statTile(label, value, sub, color) { return h`<div class="card p-[15px] gap-0" style="padding:12px 14px;border-top:3px solid ${color || 'var(--border-dim)'}"><div style="font-size:10.5px;color:var(--text-300);font-weight:600;letter-spacing:.04em;text-transform:uppercase">${label}</div><div style="font-family:var(--font-mono);font-size:22px;font-weight:700;color:${color || 'var(--text-100)'};margin-top:4px">${value}</div>${sub ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${sub}</div>` : ''}</div>`; }
  function kv(k, v, mono) { return h`<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11.5px"><span style="color:var(--text-300);flex-shrink:0">${k}</span><span style="color:var(--text-200);text-align:right;${mono ? 'font-family:var(--font-mono);' : ''}">${v}</span></div>`; }
  function tileCard(o) {
    return h`<div class="card" style="padding:11px 12px;border-left:3px solid ${o.accent || 'var(--border-dim)'};display:flex;flex-direction:column;gap:7px;height:100%;box-sizing:border-box">
      <div style="display:flex;align-items:flex-start;gap:8px"><div style="flex:1;min-width:0">${o.code ? h`<div style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan)">${o.code}</div>` : ''}<div style="font-size:12.5px;font-weight:600;color:var(--text-100);overflow-wrap:anywhere">${o.title}</div></div>${o.badge || ''}</div>
      <div style="display:grid;gap:4px">${o.children || ''}</div></div>`;
  }
  function groupRows(rows, colSpan, renderRow, opts) {
    opts = opts || {};
    var tree = {};
    rows.forEach(function (r) { var b = r.b || 'Lokasi belum ditautkan'; if (!tree[b]) tree[b] = {}; var f = r.f || WHOLE; if (!tree[b][f]) tree[b][f] = []; tree[b][f].push(r); });
    var out = [];
    Object.keys(tree).sort().forEach(function (b) {
      var all = []; Object.keys(tree[b]).forEach(function (f) { all = all.concat(tree[b][f]); });
      out.push(h`<tr style="background:var(--bg-overlay)"><td colspan="${colSpan}" style="font-size:12px;font-weight:700;color:var(--text-100)">${icon('Building2', 12, { style: 'color:var(--cyan)' })} ${b}<span style="font-weight:400;color:var(--text-300);margin-left:10px;font-size:11px">${all.length} ${opts.noun || 'baris'}</span>${opts.buildingNote ? h`<span style="font-weight:400;margin-left:14px;font-size:11px">${opts.buildingNote(b, all)}</span>` : ''}</td></tr>`);
      Object.keys(tree[b]).sort(function (x, y) { return floorOrder(x) - floorOrder(y); }).forEach(function (f) {
        out.push(h`<tr><td colspan="${colSpan}" style="font-size:11px;color:var(--cyan);padding-left:28px;font-weight:600">${icon('Layers', 11)} ${floorLabel(f)}${opts.floorNote ? h`<span style="font-weight:400;color:var(--text-300);margin-left:10px">${opts.floorNote(f, tree[b][f])}</span>` : ''}</td></tr>`);
        tree[b][f].forEach(function (r) { out.push(renderRow(r)); });
      });
    });
    return out;
  }
  function groupCards(rows, renderCard, opts) {
    opts = opts || {};
    var tree = {};
    rows.forEach(function (r) { var b = r.b || 'Lokasi belum ditautkan'; if (!tree[b]) tree[b] = {}; var f = r.f || WHOLE; if (!tree[b][f]) tree[b][f] = []; tree[b][f].push(r); });
    return Object.keys(tree).sort().map(function (b) {
      var all = []; Object.keys(tree[b]).forEach(function (f) { all = all.concat(tree[b][f]); });
      return h`<div style="margin-bottom:14px">
        <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:8px 16px;background:var(--bg-overlay);border-top:1px solid var(--border-dim)">
          <span style="font-size:12px;font-weight:700;color:var(--text-100)">${icon('Building2', 12, { style: 'color:var(--cyan)' })} ${b}</span><span style="font-size:11px;color:var(--text-300)">${all.length} ${opts.noun || 'item'}</span>${opts.buildingNote ? h`<span style="font-size:11px">${opts.buildingNote(b, all)}</span>` : ''}
        </div>
        ${Object.keys(tree[b]).sort(function (x, y) { return floorOrder(x) - floorOrder(y); }).map(function (f) {
          return h`<div style="padding:10px 16px 0"><div style="font-size:11px;color:var(--cyan);font-weight:600;margin-bottom:8px">${icon('Layers', 11)} ${floorLabel(f)}${opts.floorNote ? h`<span style="font-weight:400;color:var(--text-300);margin-left:10px">${opts.floorNote(f, tree[b][f])}</span>` : ''}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${tree[b][f].map(function (r, i) { return h`<div>${renderCard(r)}</div>`; })}</div></div>`;
        })}
        <div style="height:4px"></div></div>`;
    });
  }
  function locFilterHtml(cells) {
    var buildings = [...new Set(cells.map(function (c) { return c.b; }))].sort();
    var floors = st.sel && st.sel.b ? [...new Set(cells.filter(function (c) { return c.b === st.sel.b; }).map(function (c) { return c.f; }))].sort(function (x, y) { return floorOrder(x) - floorOrder(y); }) : [];
    return h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px">
      <span style="font-size:11px;color:var(--text-300);font-weight:600">Tampilkan</span>
      <select aria-label="Filter gedung" class="select" data-bms="loc-b"><option value="">Semua gedung</option>${buildings.map(function (b) { return h`<option value="${b}"${st.sel && st.sel.b === b ? ' selected' : ''}>${b}</option>`; })}</select>
      <select class="select" aria-label="Filter lantai" data-bms="loc-f" ${st.sel && st.sel.b ? '' : 'disabled'} style="opacity:${st.sel && st.sel.b ? 1 : 0.5}"><option value="">Semua lantai</option>${floors.map(function (f) { return h`<option value="${f}"${st.sel && st.sel.f === f ? ' selected' : ''}>${floorLabel(f)}</option>`; })}</select>
      ${st.sel ? h`<button type="button" class="btn-sm-ghost" data-action="bms-reset" style="font-size:11px">Reset</button>` : ''}
    </div>`;
  }
  function locMapHtml(cells) {
    var byB = {};
    cells.forEach(function (c) { if (!byB[c.b]) byB[c.b] = []; byB[c.b].push(c); });
    var TONE_C = { crit: 'var(--down)', warn: 'var(--warn)', ok: 'var(--up)' }, TONE_L = { crit: 'Kritis', warn: 'Perhatian', ok: 'Normal' };
    return h`<div style="padding:12px 16px 14px;display:grid;gap:16px">${Object.keys(byB).sort().map(function (b) {
      return h`<div><div style="font-size:12px;font-weight:700;color:var(--text-100);margin-bottom:8px">${icon('Building2', 12, { style: 'color:var(--cyan)' })} ${b}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">${byB[b].slice().sort(function (x, y) { return floorOrder(x.f) - floorOrder(y.f); }).map(function (c) {
        var on = !!st.sel && st.sel.b === c.b && st.sel.f === c.f, col = TONE_C[c.tone] || 'var(--border-base)';
        return h`<button type="button" data-action="bms-cell" data-b="${c.b}" data-f="${c.f}" style="text-align:left;cursor:pointer;display:grid;gap:6px;padding:10px 12px;border-radius:8px;background:${on ? 'var(--bg-overlay)' : 'var(--bg-surface)'};border:1px solid ${on ? col : 'var(--border-dim)'};border-top:3px solid ${col}">
          <span style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${floorLabel(c.f)}</span>${c.tone ? h`<span style="font-size:9.5px;font-weight:700;color:${col};text-transform:uppercase">${TONE_L[c.tone]}</span>` : ''}</span>
          ${c.lines.map(function (l) { return h`<span style="display:flex;justify-content:space-between;gap:8px;font-size:11px"><span style="color:var(--text-300)">${l.k}</span><span style="color:var(--text-200);text-align:right">${l.v}</span></span>`; })}
        </button>`;
      })}</div></div>`;
    })}</div>`;
  }
  function liftBoardHtml(list) {
    var TONE = { 'badge-up': 'var(--up)', 'badge-warn': 'var(--warn)', 'badge-critical': 'var(--down)' };
    function toneOf(cls) { return TONE[cls] || 'var(--text-300)'; }
    var cur = list.find(function (e) { return e.code === st.liftSel; });
    var grid = h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px">${list.map(function (e) {
      var m = MON.LIFT_STATUS_META[e.shown], c = toneOf(m.c), on = st.liftSel === e.code;
      return h`<button type="button" data-action="bms-lift" data-code="${e.code}" title="${e.shown}: ${m.d}" style="text-align:left;background:${on ? 'var(--bg-overlay)' : 'var(--bg-surface)'};border:1px solid ${on ? c : 'var(--border-dim)'};border-left:4px solid ${c};border-radius:8px;padding:9px 11px;cursor:pointer;display:grid;gap:3px">
        <span style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${e.code}</span><span style="font-size:9.5px;color:${c};font-weight:700;text-transform:uppercase">${e.shown}</span></span>
        <span style="font-size:11.5px;color:var(--text-100)">${e.kind === 'lift' ? 'Lift' : 'Escalator'} · ${e.modeLabel}</span>
        <span style="font-size:10.5px;color:var(--text-300)">${floorLabel(e.f || WHOLE)} · ${e.kind === 'lift' ? e.at + ', pintu ' + String(e.door).toLowerCase() : e.trips + ' trip hari ini'}</span>
        ${e.fault ? h`<span style="font-size:10.5px;color:var(--down)">Fault ${e.fault}${e.critical ? ' · kritikal' : ''}</span>` : ''}
      </button>`;
    })}</div>`;
    if (!cur) return h`<div style="padding:12px 16px 14px">${grid}</div>`;
    var detail = h`<div style="margin-top:12px;border:1px solid var(--border-dim);border-radius:8px;padding:12px 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px">
      <div style="display:grid;gap:5px"><div style="font-size:10.5px;color:var(--text-300);font-weight:700;letter-spacing:.04em;text-transform:uppercase">Kondisi sekarang</div>
        ${kv('Status', h`<span class="badge ${MON.LIFT_STATUS_META[cur.shown].c}" style="font-size:9px">${cur.shown}</span>`)}
        ${kv('Mode operasi', cur.modeLabel)}
        ${cur.kind === 'lift' ? kv('Posisi · pintu', cur.at + ' · pintu ' + String(cur.door).toLowerCase()) : ''}
        ${kv('Trip hari ini', cur.trips, true)}
        ${kv('Fault code', cur.fault ? h`<span style="color:var(--down)">${cur.fault}${cur.critical ? h`<span class="badge badge-critical" style="font-size:8.5px;margin-left:6px">kritikal</span>` : ''}</span>` : '—')}
      </div>
      <div style="display:grid;gap:5px"><div style="font-size:10.5px;color:var(--text-300);font-weight:700;letter-spacing:.04em;text-transform:uppercase">Pemeliharaan</div>
        ${kv('Work Order', cur.wo ? h`<button type="button" class="btn-sm-ghost" style="font-family:var(--font-mono);font-size:11px;padding:2px 6px;color:var(--cyan)" title="Buka di Ticketing" data-action="bms-lift-wo">${cur.wo.code} · ${cur.wo.status}</button>` : (cur.critical ? h`<span style="color:var(--down)">Belum ada WO</span>` : '—'))}
        ${kv('Maintenance berikutnya', cur.pm ? h`<span><span class="badge ${OPS.PM_STATUS_META[cur.pmSt].c}" style="font-size:9px">${OPS.PM_STATUS_META[cur.pmSt].l}</span> <span style="font-family:var(--font-mono);font-size:10.5px">${cur.pm.next}</span></span>` : h`<span style="color:var(--warn)">Belum dijadwalkan</span>`)}
      </div>
      <div style="display:grid;gap:5px"><div style="font-size:10.5px;color:var(--text-300);font-weight:700;letter-spacing:.04em;text-transform:uppercase">Sertifikasi</div>
        ${kv('Laik operasi', cur.cert ? h`<span><span class="badge ${COMP.STATUS_META[cur.certSt].c}" style="font-size:9px">${COMP.STATUS_META[cur.certSt].l}</span> <span style="font-family:var(--font-mono);font-size:10.5px">s.d. ${cur.cert.expiry}</span></span>` : h`<span style="color:var(--warn)">Belum terdaftar</span>`)}
      </div></div>`;
    return h`<div style="padding:12px 16px 14px">${grid}${detail}</div>`;
  }
  function render() {
    var cells = mapCells();
    var hvCrit = MON.HVAC.filter(function (x) { return x.status === 'crit'; }).length, hvWarn = MON.HVAC.filter(function (x) { return x.status === 'warn'; }).length;
    var fireBad = fireAll.filter(function (d) { return d.st !== 'Normal'; }).length;
    function svcTone(bad, warn) { return bad ? 'crit' : warn ? 'warn' : 'ok'; }
    var svc = [
      { k: 'HVAC', key: 'hvac', ic: 'Wind', tone: svcTone(hvCrit, hvWarn), v: (hvCrit || hvWarn) ? hvCrit + ' kritis · ' + hvWarn + ' deviasi' : MON.HVAC.length + ' unit normal' },
      { k: 'Lighting', key: 'lighting', ic: 'Lightbulb', tone: 'ok', v: MON.LIGHTING.filter(function (l) { return l.on; }).length + ' dari ' + MON.LIGHTING.length + ' menyala' },
      { k: 'Lift & Eskalator', key: 'lift', ic: 'Gauge', tone: svcTone(0, liftDown), v: liftDown ? liftDown + ' tidak beroperasi' : 'semua beroperasi' },
      { k: 'Fire & Life Safety', key: 'fire', ic: 'Flame', tone: svcTone(fireBad, 0), v: fireBad ? fireBad + ' perangkat bermasalah' : fireAll.length + ' perangkat normal' },
      { k: 'Akses & Keamanan', key: 'akses', ic: 'DoorClosed', tone: svcTone(doorAlarm, 0), v: doorAlarm ? doorAlarm + ' pintu alarm' : 'tanpa alarm' },
      { k: 'CCTV', key: 'cctv', ic: 'Cctv', tone: svcTone(0, camOff), v: camOff ? camOff + ' kamera offline' : 'semua online' }
    ];
    var issues = { hvac: hvCrit + hvWarn, lighting: 0, lift: liftDown, fire: fireBad, akses: doorAlarm, cctv: camOff };
    function cnt(s2) { return st.rows.filter(function (s) { return s.st === s2; }).length; }
    var body = '';
    if (st.tab === 'ringkasan') {
      body = h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px">
        ${statTile('Aset Kritis', cnt('crit'), 'dari ' + st.rows.length + ' aset', 'var(--down)')}
        ${statTile('Aset Perhatian', cnt('warn'), '', 'var(--warn)')}
        ${statTile('Alert life-safety', lsAlerts.length, 'aktif', lsAlerts.length ? 'var(--down)' : undefined)}
        ${statTile('Lift / escalator', liftDown, 'dari ' + liftsAll.length + ' unit tidak beroperasi', liftDown ? 'var(--warn)' : undefined)}
        ${statTile('Pintu alarm', doorAlarm, 'dari ' + MON.DOORS.length + ' pintu', doorAlarm ? 'var(--down)' : undefined)}
        ${statTile('Kamera offline', camOff, 'dari ' + MON.CAMERAS.length + ' kamera', camOff ? 'var(--warn)' : undefined)}
      </div>
      ${card('Building2', 'var(--cyan)', 'Layanan Gedung', h`<span style="font-size:11px;color:var(--text-300)">kondisi saat ini · klik untuk membuka tab</span>`, h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${svc.map(function (s) { var col = TONE_BMS[s.tone]; return h`<button type="button" data-action="bms-tab" data-tab="${s.key}" style="display:flex;align-items:center;gap:12px;padding:12px 16px;background:none;border:none;border-bottom:1px solid var(--border-dim);border-right:1px solid var(--border-dim);cursor:pointer;text-align:left"><span style="width:32px;height:32px;border-radius:8px;background:color-mix(in srgb, ${col} 14%, transparent);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon(s.ic, 15, { style: 'color:' + col })}</span><div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:600;color:var(--text-100)">${s.k}</div><div style="font-size:11px;color:var(--text-300);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.v}</div></div><span class="badge ${TONE_BADGE[s.tone]}" style="font-size:9px">${TONE_LABEL[s.tone]}</span></button>`; })}</div>`)}
      ${card('Building2', 'var(--cyan)', 'Peta kondisi per lantai', h`<span style="font-size:11px;color:var(--text-300)">klik lantai untuk filter tab</span>`, locMapHtml(cells))}`;
    } else if (st.tab === 'aset') {
      var list = assets().filter(keep);
      body = card('Boxes', 'var(--cyan)', 'Aset Terpantau', h`<span style="display:flex;gap:8px;align-items:center">${icon('Search', 13, { style: 'color:var(--text-300)' })}<input class="input" data-bms-search aria-label="Cari aset" placeholder="Cari kode / nama / jenis..." value="${st.search}" style="width:210px;padding:5px 10px;font-size:12px"/><button type="button" class="btn-sm-outline" data-action="bms-goto-registry">Kelola di Asset Registry</button></span>`,
        h`<div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Aset</th><th>Jenis</th><th>Lokasi</th><th>Criticality</th><th>Sumber data</th><th>Health</th><th>Status</th></tr></thead><tbody>
        ${list.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada aset</td></tr>` : ''}
        ${groupRows(list, 8, function (x) {
          var hh = OPS.healthOf(x, wos);
          return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);padding-left:44px">${x.code}</td><td style="font-size:12px;color:var(--text-100)">${BS.assetName(x)}</td><td style="font-size:11.5px;color:var(--text-300)">${x.type}</td><td style="font-size:11.5px;color:${x.place ? 'var(--text-200)' : 'var(--warn)'}">${x.place ? x.place.level + ' · ' + x.place.name : (x.loc || '—') + ' · belum ditautkan'}</td><td><span style="font-size:11px;color:${critC[x.crit] || 'var(--text-300)'};font-weight:600">${x.crit}</span></td><td>${(!x.conn || x.conn === '—') ? h`<span style="color:var(--text-300)">—</span>` : h`<span class="tag" style="font-size:9.5px">${x.conn}</span>`}</td><td title="${hh.worst ? 'Faktor terlemah: ' + hh.worst : ''}"><span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:${OPS.BAND_C[hh.band]}">${hh.score != null ? hh.score : 'N/A'}</span>${hh.score != null ? h`<span style="font-size:9.5px;color:${OPS.BAND_C[hh.band]}"> ${hh.band}</span>` : ''}</td><td><span class="badge ${stBadge[x.st] || ''}" style="font-size:9px">${stLabel[x.st] || x.st}</span></td></tr>`;
        }, { noun: 'aset' })}
        </tbody></table></div>`);
    } else if (st.tab === 'hvac') {
      var hv = MON.HVAC.filter(keep);
      body = card('Wind', 'var(--cyan)', 'HVAC Monitoring (simulasi)', h`<span style="font-size:11px;color:var(--text-300)">${hv.length} unit</span>`,
        h`<div style="padding-bottom:6px">${groupCards(hv, function (hh) {
          return tileCard({ code: hh.code, title: hh.kind + ' · ' + hh.z, accent: sc[hh.status], badge: h`<span class="badge ${hh.status === 'ok' ? 'badge-up' : hh.status === 'warn' ? 'badge-warn' : 'badge-critical'}" style="font-size:9px">${hh.status === 'ok' ? 'Normal' : hh.status === 'warn' ? 'Deviasi' : 'Kritis'}</span>`, children: h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 2px">${metric('Suhu', na(hh.temp, function (v) { return v.toLocaleString('id-ID') + '°C'; }), sc[hh.status])}${metric('Setpoint', na(hh.setpoint, function (v) { return v + '°C'; }))}${metric('Kelembapan', na(hh.rh, function (v) { return v + '%'; }))}${metric('Airflow', na(hh.airflow, function (v) { return v.toLocaleString('id-ID') + ' m³/jam'; }))}</div>${kv('Tekanan', na(hh.pressure, function (v) { return v.toLocaleString('id-ID') + ' ' + hh.pUnit; }), true)}${kv('Sumber', hh.src)}` });
        }, { noun: 'unit' })}</div>${note('BMS/IoT lewat BACnet atau Modbus. Nilai yang tidak didukung perangkat tampil Not Available, bukan nol.')}`);
    } else if (st.tab === 'lighting') {
      var lt = MON.LIGHTING.filter(keep);
      var maxKwh = Math.max.apply(null, [1].concat(MON.LIGHTING.map(function (x) { return Number(x.kwh) || 0; })));
      body = card('Lightbulb', 'var(--warn)', 'Lighting — monitoring saja (simulasi)', '',
        h`<div style="padding-bottom:6px">${groupCards(lt, function (l) {
          var pct = l.kwh == null ? 0 : Math.round((Number(l.kwh) / maxKwh) * 100);
          return tileCard({ code: l.code, title: l.serves.join(', '), accent: l.on ? 'var(--up)' : 'var(--border-dim)', badge: h`<span style="display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;color:${l.on ? 'var(--up)' : 'var(--text-300)'}"><span style="width:30px;height:16px;border-radius:8px;background:${l.on ? 'var(--up)' : 'var(--border-base)'};position:relative;display:inline-block"><span style="position:absolute;top:2px;left:${l.on ? 16 : 2}px;width:12px;height:12px;border-radius:6px;background:#fff"></span></span>${l.on ? 'ON' : 'OFF'}</span>`,
            children: h`${l.serves.length > 1 ? kv('Cakupan', l.serves.length + ' zona') : ''}${kv('Jadwal di BMS', l.schedule)}<div style="display:grid;gap:4px;margin-top:2px"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span style="color:var(--text-300)">Konsumsi hari ini</span><span style="font-family:var(--font-mono);font-size:11.5px">${na(l.kwh, function (v) { return v.toLocaleString('id-ID') + ' kWh'; })}</span></div>${l.kwh != null ? h`<div style="height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${pct}%;height:100%;background:var(--warn);border-radius:3px"></div></div>` : ''}</div>${kv('Sumber', l.src)}` });
        }, { noun: 'sirkuit', floorNote: function (f, rs) { return rs.filter(function (x) { return x.on; }).length + ' dari ' + rs.length + ' menyala'; } })}</div>
        <div style="padding:12px 16px 6px;border-top:1px solid var(--border-dim)"><div style="font-size:11px;color:var(--text-300);font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin-bottom:8px">Event perubahan status</div>
        <div style="position:relative;padding-left:18px"><div style="position:absolute;left:5px;top:4px;bottom:4px;width:2px;background:var(--border-dim)"></div>
        ${MON.LIGHT_EVENTS.map(function (e) { return h`<div style="position:relative;display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:6px 0;font-size:11.5px"><span style="position:absolute;left:-17px;width:9px;height:9px;border-radius:5px;background:${e.inSchedule ? 'var(--text-300)' : 'var(--warn)'}"></span><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300);white-space:nowrap">${B.fmtWhen(e.at)}</span><span style="color:var(--text-100)">${e.zone} <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-200)">· ${e.change}</span></span><span style="font-size:10.5px;color:${e.inSchedule ? 'var(--text-300)' : 'var(--warn)'};white-space:nowrap">${e.note}</span></div>`; })}
        </div></div>
        ${note('satu sirkuit lighting bisa melayani beberapa zona; ia dicatat sekali di lantainya dan menyebut zona yang dilayani. Jadwal dibaca dari BMS; ESOPT tidak mengubah atau menjalankan jadwal lighting.')}`);
    } else if (st.tab === 'lift') {
      var lf = liftsAll.filter(keep);
      body = card('Gauge', 'var(--cyan)', 'Elevator & Escalator (simulasi)', h`<span style="font-size:11px;color:var(--text-300)">${lf.length} unit · klik untuk detail</span>`,
        h`${liftBoardHtml(lf)}${note('Mode operasi mengikuti objek Lift dan Escalator di BACnet (ANSI/ASHRAE 135). Status adalah ringkasan ESOPT untuk operator; arti tiap status ada di tooltip kartunya. Fault code kritikal membuat Alert dan Work Order otomatis.')}`);
    } else if (st.tab === 'fire') {
      var fi = fireAll.filter(keep);
      body = card('Flame', 'var(--down)', 'Fire & Life Safety (simulasi)', h`<span style="font-size:11px;color:var(--text-300)">${fi.length} perangkat</span>`,
        h`<div style="padding-bottom:6px">${groupCards(fi, function (d) {
          return tileCard({ title: d.name, accent: d.st === 'Normal' ? 'var(--border-dim)' : 'var(--down)', badge: h`<span class="badge ${d.st === 'Normal' ? 'badge-up' : 'badge-critical'}" style="font-size:9px">${d.st}</span>`,
            children: h`${kv('Keterangan', d.detail)}${kv('Work Order', d.wo ? d.wo.code + ' · ' + d.wo.status : '—', true)}${kv('Inspeksi wajib', d.insp ? h`<span>${d.insp.item} <span style="font-family:var(--font-mono);font-size:10.5px">s.d. ${d.insp.expiry}</span></span>` : h`<span style="color:var(--warn)">Belum ada catatan</span>`)}${d.insp ? h`<div><span class="badge ${COMP.STATUS_META[d.inspSt].c}" style="font-size:9px">${COMP.STATUS_META[d.inspSt].l}</span></div>` : ''}` });
        }, { noun: 'perangkat' })}</div>
        <div style="padding:10px 16px 12px;border-top:1px solid var(--border-dim)"><div style="font-size:11px;color:var(--text-300);font-weight:700;letter-spacing:.04em;text-transform:uppercase;margin-bottom:8px">Alert life-safety aktif (${lsAlerts.length})</div>
        ${lsAlerts.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Tidak ada alert life-safety aktif.</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:10px">${lsAlerts.map(function (a) {
          var supHtml;
          if (st.sup[a.key]) supHtml = h`<div style="font-size:10.5px;color:var(--warn);display:flex;align-items:center;gap:6px;flex-wrap:wrap">Suppress diajukan, menunggu approval — alert tetap aktif <button type="button" class="btn-sm-ghost" style="padding:2px 6px;font-size:10.5px" data-action="bms-sup-cancel" data-key="${a.key}">Batalkan</button></div>`;
          else if (st.ask === a.key) supHtml = h`<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input class="input" data-bms-reason aria-label="Alasan suppress" placeholder="Alasan suppress" value="${st.reason}" style="width:200px;padding:4px 8px;font-size:11.5px"/><button type="button" class="btn-sm-primary" style="padding:3px 8px;font-size:11px" data-action="bms-sup-submit" data-key="${a.key}" ${st.reason.trim() ? '' : 'disabled'}>Ajukan</button><button type="button" class="btn-sm-ghost" style="padding:3px 8px;font-size:11px" data-action="bms-sup-ask" data-key="">Batal</button></div>`;
          else supHtml = h`<div><button type="button" class="btn-sm-outline" style="padding:3px 8px;font-size:11px" data-action="bms-sup-ask2" data-key="${a.key}">${icon('BellOff', 11)} Ajukan suppress</button></div>`;
          return h`<div class="card p-[15px] gap-0" style="padding:11px 13px;border-left:3px solid var(--down);display:grid;gap:8px"><div style="display:flex;align-items:center;gap:8px"><span class="badge badge-critical" style="font-size:9px">${a.sev}</span><span style="font-size:10.5px;color:var(--text-300)">${a.source}</span></div><div style="font-size:12px;color:var(--text-100)">${a.msg}</div>${supHtml}</div>`;
        })}</div></div>
        ${note('panel alarm kebakaran dan Compliance & Sertifikasi. Kegagalan atau kedaluwarsa inspeksi sistem life-safety selalu severity tertinggi dan tidak bisa di-suppress tanpa approval.')}`);
    } else if (st.tab === 'akses') {
      var dr = MON.DOORS.filter(keep);
      body = card('DoorClosed', 'var(--cyan)', 'Access Control & Security (simulasi)', h`<span style="font-size:11px;color:var(--text-300)">${dr.length} pintu</span>`,
        h`<div style="padding-bottom:6px">${groupCards(dr, function (d) {
          return tileCard({ code: d.code, title: d.name, accent: d.alarm ? 'var(--down)' : 'var(--border-dim)', badge: h`<span class="badge ${MON.DOOR_BADGE[d.st]}" style="font-size:9px">${d.st}</span>`,
            children: h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 2px">${metric('Badge diterima', na(d.granted))}${metric('Badge ditolak', na(d.denied), d.denied ? 'var(--warn)' : undefined)}</div>${kv('Alarm', d.alarm ? h`<span class="badge badge-critical" style="font-size:9px">${d.alarm}</span>` : '—')}${kv('Kamera terkait', d.cam ? h`<span style="font-family:var(--font-mono);font-size:11.5px">${d.cam}${d.alarm ? h`<span style="margin-left:6px;font-size:10.5px;color:${MON.snapshotFor(d.cam) ? 'var(--up)' : 'var(--text-300)'}">${MON.snapshotFor(d.cam) || 'Snapshot Not Available'}</span>` : ''}</span>` : '—')}` });
        }, { noun: 'pintu' })}</div>${note('sistem access control yang sudah ada. ESOPT hanya menerima event (jumlah badge dan alarm), tidak mengelola kredensial dan tidak menyimpan identitas pemegang kartu.')}`);
    } else if (st.tab === 'cctv') {
      var cm = MON.CAMERAS.filter(keep);
      body = card('Cctv', 'var(--cyan)', 'CCTV & Video Analytics (simulasi)', h`<span style="font-size:11px;color:var(--text-300)">${cm.length} kamera</span>`,
        h`<div style="padding-bottom:6px">${groupCards(cm, function (c) {
          var a = MON.ANALYTICS.find(function (x) { return x.cam === c.code; });
          return tileCard({ code: c.code, title: c.loc, accent: c.st === 'Online' ? 'var(--up)' : 'var(--warn)', badge: h`<span class="badge ${MON.CAM_BADGE[c.st]}" style="font-size:9px">${c.st}</span>`,
            children: h`${kv('Terakhir online', B.fmtWhen(c.last))}${kv('Analitik terakhir', a ? h`<span><span class="tag" style="font-size:9.5px;margin-right:6px">${a.type}</span>${a.note}</span>` : '—')}${kv('Keyakinan', a ? a.conf + '%' : '—', true)}${kv('Diteruskan ke', (a && a.to) || '—')}` });
        }, { noun: 'kamera', floorNote: function (f, rs) { return rs.filter(function (x) { return x.st === 'Online'; }).length + ' dari ' + rs.length + ' online'; } })}</div>${note('VMS/CCTV yang sudah ada lewat ONVIF/RTSP atau API vendor. Jenis analitik yang diterima: ' + MON.ANALYTIC_TYPES.join(', ') + '. Hanya metadata, event, dan snapshot yang diperlukan; tanpa rekaman video mentah dan tanpa identifikasi wajah.')}`);
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · BMS Monitoring</h1><div class="page-sub">Kondisi sistem gedung per lokasi: HVAC, lighting, lift, fire &amp; life safety, akses, CCTV</div></div></div>
      ${locFilterHtml(cells)}
      <div role="tablist" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:16px;overflow-x:auto">${TABS.map(function (t) {
        var on = st.tab === t[0], n = issues[t[0]];
        return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="bms-tab" data-tab="${t[0]}" style="padding:9px 14px;background:none;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};margin-bottom:-1px;color:${on ? 'var(--text-100)' : 'var(--text-300)'};font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:6px">${t[1]}${n > 0 ? h`<span style="font-size:10px;font-weight:700;color:var(--down);background:color-mix(in srgb, var(--down) 14%, transparent);border-radius:10px;padding:1px 7px">${n}</span>` : ''}</button>`;
      })}</div>
      ${body}
    </div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'); if (act.indexOf('bms-') !== 0) return;
    if (act === 'bms-tab') { st.tab = t.getAttribute('data-tab'); render(); }
    else if (act === 'bms-reset') { st.sel = null; render(); }
    else if (act === 'bms-cell') { var b = t.getAttribute('data-b'), f = t.getAttribute('data-f'); st.sel = (st.sel && st.sel.b === b && st.sel.f === f) ? null : { b: b, f: f }; render(); }
    else if (act === 'bms-lift') { var code = t.getAttribute('data-code'); st.liftSel = st.liftSel === code ? null : code; render(); }
    else if (act === 'bms-lift-wo') { ctx.navigate('ticket-all', { module: 'Building' }); }
    else if (act === 'bms-goto-registry') { ctx.navigate('bld-registry'); }
    else if (act === 'bms-sup-ask2') { st.ask = t.getAttribute('data-key'); st.reason = ''; render(); var inp = el.querySelector('[data-bms-reason]'); if (inp) inp.focus(); }
    else if (act === 'bms-sup-ask') { st.ask = null; st.reason = ''; render(); }
    else if (act === 'bms-sup-submit') {
      var k = t.getAttribute('data-key'); if (!st.reason.trim()) return;
      st.sup[k] = { reason: st.reason.trim(), at: new Date().toISOString() };
      MON.saveSuppress(tenantId, st.sup); st.ask = null; st.reason = ''; render();
    } else if (act === 'bms-sup-cancel') {
      var k2 = t.getAttribute('data-key'); delete st.sup[k2]; MON.saveSuppress(tenantId, st.sup); render();
    }
  }
  function onChange(e) {
    var c = e.target;
    var k = c && c.getAttribute ? c.getAttribute('data-bms') : null;
    if (k === 'loc-b') { st.sel = c.value ? { b: c.value, f: null } : null; render(); }
    else if (k === 'loc-f') { if (st.sel) { st.sel.f = c.value || null; render(); } }
  }
  function onInput(e) {
    var c = e.target;
    if (c && c.hasAttribute && c.hasAttribute('data-bms-search')) { st.search = c.value; var pos = c.selectionStart; render(); var n = el.querySelector('[data-bms-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } return; }
    if (c && c.hasAttribute && c.hasAttribute('data-bms-reason')) { st.reason = c.value; var b = el.querySelector('[data-action="bms-sup-submit"]'); if (b) b.disabled = !st.reason.trim(); var pos2 = c.selectionStart; /* keep caret by not re-rendering */ void pos2; }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); el.removeEventListener('input', onInput); };
});
