// Building · Energy & Environment — port of HEAD:src/screens/BldEnergy.jsx.
// Libs: lib/bldOps.js (Meters, QUALITY_C, Spaces, spaceStatus, SPACE_STATUS_META,
// UTIL_KIND_LABEL, energyByFloor), lib/bldMonitor.js (IAQ_LIMITS, IAQ_ZONES,
// iaqBreaches, iaqSeverity, iaqSummary, WATER, waterUse, snapshotFor).
// Helpers: building-ui.js (fmtWhen), building-hierarchy.js (BldHier port).
App.page('bld-energy', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, MON;
  try {
    OPS = await App.lib('lib/bldOps.js');
    MON = await App.lib('lib/bldMonitor.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js', 'js/pages/esopt/building/utils/building-hierarchy.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi, BH = window.BldHier;
  var tenantId = ctx.tenantId || null;
  var TABS = [['ringkasan', 'Ringkasan'], ['energi', 'Energi'], ['okupansi', 'Okupansi & Ruang'], ['iaq', 'Kualitas Udara (IAQ)'], ['air', 'Air & Plumbing']];
  var BLDENERGY = [
    ['HVAC', 1120, 'var(--cyan)'], ['Lighting', 312, 'var(--warn)'], ['Elevator', 148, 'var(--up)'], ['Plug & Lainnya', 262, 'var(--text-300)'],
  ];
  function bldEnergyTotal() { return BLDENERGY.reduce(function (s, r) { return s + r[1]; }, 0); }
  function num(v) { return v == null ? '—' : Number(v).toLocaleString('id-ID'); }
  function notAvail() { return h`<span style="color:var(--text-300);font-style:italic">Not Available</span>`; }

  var st = { meters: [], spaces: [], sel: null, tab: 'ringkasan' };
  if (ctx.params && ctx.params._tab && TABS.some(function (x) { return x[0] === ctx.params._tab; })) st.tab = ctx.params._tab;
  var disposed = false;

  function card(o) {
    return h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px"><div style="padding:11px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:6px">${icon(o.iconName, 13, { style: 'color:' + (o.color || 'var(--cyan)') })}<span class="sect-lbl">${o.title}</span><span style="margin-left:auto">${o.right || ''}</span></div>${o.body}</div>`;
  }
  function stat(o) {
    return h`<div class="card p-[15px] gap-0" style="padding:12px 14px;border-top:3px solid ${o.color || 'var(--border-dim)'}"><div style="font-size:10.5px;color:var(--text-300);font-weight:600;letter-spacing:.04em;text-transform:uppercase">${o.label}</div><div style="font-family:var(--font-mono);font-size:22px;font-weight:700;color:${o.color || 'var(--text-100)'};margin-top:4px">${o.value}</div>${o.sub ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${o.sub}</div>` : ''}</div>`;
  }
  function note(children) { return h`<div style="padding:0 16px 10px">${BldUi.sourceNote(children)}</div>`; }
  function metric(o) {
    return h`<div><div style="font-size:10px;color:var(--text-300);font-weight:600">${o.label}</div><div style="font-family:var(--font-mono);font-size:15px;font-weight:700;color:var(--text-100)">${o.value}</div></div>`;
  }

  function render() {
    if (disposed) return;
    var total = bldEnergyTotal();
    var meters = st.meters, spaces = st.spaces, sel = st.sel, tab = st.tab;
    var water = MON.waterUse(tenantId);
    var floors = OPS.energyByFloor(tenantId, meters, spaces);
    var waterRows = [].concat(MON.WATER, water.map(function (m) {
      return { pt: 'Meter ' + m.code, b: m.building, f: m.floor || undefined, kind: 'Konsumsi air', val: num(m.value) + ' ' + m.unit, st: m.quality, note: 'Periode berjalan', meter: true };
    }));
    var iaqKeys = Object.keys(MON.IAQ_LIMITS);
    var iaqBreachZones = MON.IAQ_ZONES.filter(function (z) { return MON.iaqSeverity(MON.iaqBreaches(z)); }).length;
    var waterAlarm = MON.WATER.filter(function (w) { return w.st === 'Alarm'; }).length;
    var vacant = spaces.filter(function (s) { return OPS.spaceStatus(s, tenantId) === 'vacant'; }).length;

    function keepBF(b, f) { return !sel || ((b || 'Lokasi belum ditautkan') === sel.b && (!sel.f || (f || BH.WHOLE) === sel.f)); }
    var cellMap = {};
    function cellOf(b, f) {
      var bb = b || 'Lokasi belum ditautkan', ff = f || BH.WHOLE, id = bb + '|' + ff;
      if (!cellMap[id]) cellMap[id] = { b: bb, f: ff, kwh: 0, zones: [], water: [], vacant: 0 };
      return cellMap[id];
    }
    floors.forEach(function (x) { cellOf(x.building, x.floor).kwh += Number(x.kwh) || 0; });
    MON.IAQ_ZONES.forEach(function (z) { cellOf(z.b, z.f).zones.push(z); });
    MON.WATER.forEach(function (w) { cellOf(w.b, w.f).water.push(w); });
    spaces.forEach(function (s) { if (OPS.spaceStatus(s, tenantId) === 'vacant') cellOf(s.building, s.floor).vacant++; });
    var mapCells = Object.keys(cellMap).map(function (id) {
      var c = cellMap[id];
      var lines = [], tones = [];
      if (c.kwh) { lines.push({ k: 'Energi', v: num(Math.round(c.kwh)) + ' kWh' }); tones.push('ok'); }
      var sev = c.zones.map(function (z) { return MON.iaqSeverity(MON.iaqBreaches(z)); });
      var hi = sev.filter(function (s) { return s === 'Tinggi'; }).length, mid = sev.filter(function (s) { return s && s !== 'Tinggi'; }).length;
      if (c.zones.length) { lines.push({ k: 'IAQ', v: hi || mid ? hi + ' tinggi · ' + mid + ' sedang' : 'dalam ambang' }); tones.push(hi ? 'crit' : mid ? 'warn' : 'ok'); }
      var al = c.water.filter(function (w) { return w.st === 'Alarm'; }).length;
      if (c.water.length) { lines.push({ k: 'Air', v: al ? al + ' alarm' : 'normal' }); tones.push(al ? 'crit' : 'ok'); }
      if (c.vacant) { lines.push({ k: 'Ruang kosong', v: String(c.vacant) }); tones.push('warn'); }
      var tone = tones.indexOf('crit') !== -1 ? 'crit' : tones.indexOf('warn') !== -1 ? 'warn' : tones.length ? 'ok' : undefined;
      return { b: c.b, f: c.f, tone: tone, lines: lines };
    });

    var body = '';

    if (tab === 'ringkasan') {
      body = h`<div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:10px;margin-bottom:16px">
          ${stat({ label: 'Energi hari ini', value: num(total) + ' kWh', sub: 'total sistem (simulasi)' })}
          ${stat({ label: 'Zona IAQ melewati ambang', value: iaqBreachZones, sub: 'dari ' + MON.IAQ_ZONES.length + ' zona', color: iaqBreachZones ? 'var(--down)' : undefined })}
          ${stat({ label: 'Titik air alarm', value: waterAlarm, sub: 'dari ' + MON.WATER.length + ' titik', color: waterAlarm ? 'var(--down)' : undefined })}
          ${stat({ label: 'Ruang kosong', value: vacant, sub: 'dari ' + spaces.length + ' ruang', color: vacant ? 'var(--warn)' : undefined })}
        </div>
        ${card({
          iconName: 'Building2', title: 'Peta kondisi per lantai',
          right: sel ? h`<button type="button" class="btn-sm-ghost" data-action="energy-sel-clear" style="font-size:11px">${sel.b} · ${BH.floorLabel(sel.f)} ✕</button>` : h`<span style="font-size:11px;color:var(--text-300)">klik lantai untuk filter tabel</span>`,
          body: BH.locMap(mapCells, sel),
        })}
      </div>`;
    }

    if (tab === 'energi') {
      var meterRows = meters.filter(function (m) { return keepBF(m.building, m.floor); }).map(function (m) { return Object.assign({}, m, { b: m.building, f: m.floor || undefined }); });
      var floorRows = floors.filter(function (x) { return keepBF(x.building, x.floor); }).map(function (x) { return Object.assign({}, x, { b: x.building, f: x.floor }); });
      body = h`<div>
        ${card({
          iconName: 'Gauge', title: 'Meter Energi & Utilitas (periode berjalan)',
          body: h`<div><div style="padding-bottom:6px">${BH.hierCards(meterRows, function (m) {
            return BH.tileCard({
              code: m.code, title: m.type,
              badge: h`<span class="badge ${OPS.QUALITY_C[m.quality]}" style="font-size:9px">${m.quality}</span>`,
              children: [BH.kv({ k: 'Konsumsi', v: num(m.value) + ' ' + m.unit, mono: true }), BH.kv({ k: 'Cakupan', v: m.scope }), BH.kv({ k: 'Bacaan terakhir', v: BldUi.fmtWhen(m.last) }), BH.kv({ k: 'Sumber', v: m.source })],
            });
          }, { noun: 'meter' })}</div>${note('meter listrik/air/gas via BACnet/Modbus/MQTT. Meter utama tampil di "Seluruh gedung"; sub-meter di lantainya.')}</div>`,
        })}
        ${card({
          iconName: 'Zap', color: 'var(--warn)', title: 'Konsumsi Listrik per Lantai (periode berjalan)',
          body: h`<div><div style="padding-bottom:6px">${BH.hierCards(floorRows, function (x) {
            return BH.tileCard({
              title: 'Konsumsi listrik',
              badge: h`<span class="badge ${OPS.QUALITY_C[x.quality]}" style="font-size:9px">${x.quality}</span>`,
              children: [
                h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:4px 0 2px">${metric({ label: 'Konsumsi', value: num(Math.round(x.kwh)) + ' kWh' })}${metric({ label: 'kWh per m²', value: x.m2 ? (x.kwh / x.m2).toFixed(1).replace('.', ',') : '—' })}</div>`,
                BH.kv({ k: 'Luas usable', v: num(x.m2) + ' m²', mono: true }),
                BH.kv({ k: 'Cara mendapatkannya', v: x.method }),
              ],
            });
          }, { noun: 'lantai', buildingNote: function (b, rs) { return h`<span style="color:var(--text-200)">${num(Math.round(rs.reduce(function (a, r) { return a + r.kwh; }, 0)))} kWh</span>`; } })}</div>
          <div style="padding:10px 16px 4px;border-top:1px solid var(--border-dim)"><div style="font-size:11px;color:var(--text-300);font-weight:600;margin-bottom:6px">Pembagian per sistem — hari ini (simulasi)</div><div style="display:flex;gap:18px;flex-wrap:wrap">${BLDENERGY.map(function (r) {
            return h`<div style="font-size:11.5px;color:var(--text-200)"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${r[2]};margin-right:6px"></span>${r[0]} <span style="font-family:var(--font-mono);font-size:11.5px">${num(r[1])} kWh · ${Math.round(r[1] / total * 100)}%</span></div>`;
          })}<div style="font-size:11.5px;color:var(--text-100);font-weight:600">Total <span style="font-family:var(--font-mono);font-size:11.5px">${num(total)} kWh</span></div></div></div>
          ${note('lantai yang punya sub-meter memakai bacaan sub-meternya. Lantai tanpa sub-meter mendapat sisa meter utama, dibagi menurut luas usable. Konsumsi × tarif = Building Energy Cost di halaman Finansial.')}</div>`,
        })}
      </div>`;
    }

    if (tab === 'okupansi') {
      var occRows = spaces.filter(function (sp) { return keepBF(sp.building, sp.floor); }).map(function (sp) { return Object.assign({}, sp, { b: sp.building, f: sp.floor }); });
      body = card({
        iconName: 'Building2', title: 'Occupancy & Space Utilization',
        body: h`<div><div style="padding-bottom:6px">${BH.hierCards(occRows, function (sp) {
          var sst = OPS.spaceStatus(sp, tenantId);
          var meta = OPS.SPACE_STATUS_META[sst];
          var utilVal;
          if (sp.utilPct == null) utilVal = notAvail();
          else if (sp.utilKind === 'waktu') utilVal = String(sp.utilPct).replace('.', ',') + '% · ' + String(Math.round(sp.utilHours * 10) / 10).replace('.', ',') + ' jam/hari';
          else utilVal = sp.utilPct + '%';
          return BH.tileCard({
            code: sp.sensor || undefined, title: sp.zone,
            accent: sst === 'vacant' || sst === 'over' ? 'var(--down)' : sst === 'low' ? 'var(--warn)' : 'var(--border-dim)',
            badge: h`<span class="badge ${meta.c}" style="font-size:9px">${meta.l}</span>`,
            children: [
              BH.kv({ k: 'Sumber okupansi', v: sp.occSource === 'Access log badge' ? 'Catatan badge' : sp.utilKind ? sp.occSource : '—' }),
              BH.kv({ k: 'Jumlah orang', v: sp.people == null ? notAvail() : sp.people + ' / ' + sp.capacity, mono: true }),
              BH.kv({ k: sp.utilKind ? OPS.UTIL_KIND_LABEL[sp.utilKind] : 'Utilisasi', v: utilVal, mono: true }),
              sp.utilPct != null ? h`<div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin-top:2px"><div style="width:${Math.min(100, sp.utilPct)}%;height:100%;background:${sst === 'vacant' || sst === 'over' ? 'var(--down)' : sst === 'low' ? 'var(--warn)' : 'var(--cyan)'};border-radius:3px"></div></div>` : '',
            ],
          });
        }, { noun: 'zona/ruang', floorNote: function (f, rs) { var m = rs.filter(function (r) { return r.utilKind; }); return m.length ? m.length + ' dari ' + rs.length + ' dipantau' : 'tidak dipantau'; } })}</div>${note('Gedung & Ruang. Utilisasi = lama ruang terpakai / waktu tersedia pada jam operasional gedung; satu ruang satu sensor okupansi.')}</div>`,
      });
    }

    if (tab === 'iaq') {
      body = card({
        iconName: 'Wind', title: 'Indoor Environmental Quality per Zona (simulasi)',
        body: h`<div><div style="padding-bottom:6px">${BH.hierCards(MON.IAQ_ZONES.filter(function (z) { return keepBF(z.b, z.f); }), function (z) {
          var br = MON.iaqBreaches(z), sev = MON.iaqSeverity(br);
          var rows = iaqKeys.map(function (k) {
            return BH.kv({ k: MON.IAQ_LIMITS[k].label + ' (' + MON.IAQ_LIMITS[k].unit + ')', v: z[k] == null ? notAvail() : num(z[k]), mono: true, color: br.indexOf(k) !== -1 ? 'var(--down)' : undefined });
          });
          if (br.length > 0) rows.push(h`<div style="font-size:10.5px;color:var(--text-300)">Melewati ambang: ${br.map(function (k) { return MON.IAQ_LIMITS[k].label; }).join(', ')}</div>`);
          return BH.tileCard({
            title: z.zone,
            accent: sev === 'Tinggi' ? 'var(--down)' : sev ? 'var(--warn)' : 'var(--border-dim)',
            badge: sev ? h`<span class="badge ${sev === 'Tinggi' ? 'badge-critical' : 'badge-warn'}" style="font-size:9px">${sev}</span>` : null,
            children: rows,
          });
        }, {
          noun: 'zona',
          buildingExtra: function (b, rs) {
            var sum = MON.iaqSummary(rs);
            return h`<div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));gap:10px;margin-bottom:12px">
              ${BH.tileCard({ title: 'Nilai terburuk · ' + b, accent: 'var(--cyan)', children: [].concat(iaqKeys.map(function (k) { return BH.kv({ k: MON.IAQ_LIMITS[k].label, v: num(sum.worst[k]), mono: true, color: MON.iaqBreaches({ [k]: sum.worst[k] }).length ? 'var(--down)' : undefined }); }), h`<div style="font-size:10.5px;color:var(--text-300)">dipakai untuk ringkasan</div>`) })}
              ${BH.tileCard({ title: 'Rata-rata · ' + b, children: [].concat(iaqKeys.map(function (k) { return BH.kv({ k: MON.IAQ_LIMITS[k].label, v: num(sum.avg[k]), mono: true }); }), h`<div style="font-size:10.5px;color:var(--text-300)">pembanding</div>`) })}
            </div>`;
          },
        })}</div>${note(h`sensor IAQ per zona. Ambang: ${Object.keys(MON.IAQ_LIMITS).map(function (k) { var l = MON.IAQ_LIMITS[k]; return l.label + ' ' + (l.min != null ? l.min + '–' + l.max : '≤ ' + l.max) + ' ' + l.unit; }).join(' · ')}. Alert selalu dinilai per zona. Untuk ringkasan lantai atau gedung dipakai nilai terburuk, supaya pelanggaran di satu zona tidak tertutup rata-rata: tertinggi untuk CO₂, PM2.5, dan kebisingan; paling jauh dari rentang nyaman untuk suhu dan kelembapan.`)}</div>`,
      });
    }

    if (tab === 'air') {
      body = card({
        iconName: 'Droplets', title: 'Water & Plumbing (simulasi)',
        body: h`<div><div style="padding-bottom:6px">${BH.hierCards(waterRows.filter(function (w) { return keepBF(w.b, w.f); }), function (w) {
          var children = [
            BH.kv({ k: 'Jenis', v: w.kind }),
            BH.kv({ k: 'Bacaan', v: w.val, mono: true }),
            BH.kv({ k: 'Keterangan', v: w.note }),
          ];
          if (w.st === 'Alarm') {
            var snap = MON.snapshotFor(w.cam);
            children.push(h`<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:11px;margin-top:2px"><button type="button" class="btn-sm-ghost" style="font-family:var(--font-mono);font-size:11px;padding:2px 6px;color:var(--cyan)" title="Buka di Ticketing" data-action="energy-ticket">${w.incident}</button><span style="color:${snap ? 'var(--up)' : 'var(--text-300)'}">${snap || 'Snapshot Not Available (' + w.cam + ' tidak online)'}</span></div>`);
          }
          return BH.tileCard({
            title: w.pt,
            accent: w.st === 'Alarm' ? 'var(--down)' : 'var(--border-dim)',
            badge: w.meter ? h`<span class="badge ${OPS.QUALITY_C[w.st]}" style="font-size:9px">${w.st}</span>` : h`<span class="badge ${w.st === 'Normal' ? 'badge-up' : 'badge-critical'}" style="font-size:9px">${w.st === 'Alarm' ? 'Alert prioritas tinggi' : w.st}</span>`,
            children: children,
          });
        }, { noun: 'titik' })}</div>${note('sensor level, status pompa, sensor bocor, dan meter air. Kebocoran membuat Alert prioritas tinggi dan dikonfirmasi dengan snapshot CCTV terkait bila kameranya online.')}</div>`,
      });
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Energy & Environment</h1><div class="page-sub">Meter energi & utilitas, okupansi, kualitas udara, dan air — per gedung dan lantai</div></div></div>
      ${BH.locFilter(mapCells, sel)}
      <div role="tablist" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:16px;overflow-x:auto">${TABS.map(function (x) {
        var on = tab === x[0];
        return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="energy-tab" data-tab="${x[0]}" style="padding:9px 14px;background:none;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};margin-bottom:-1px;color:${on ? 'var(--text-100)' : 'var(--text-300)'};font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap">${x[1]}</button>`;
      })}</div>
      ${body}
    </div>`);
  }

  function onClick(e) {
    var tabBtn = e.target.closest ? e.target.closest('[data-action="energy-tab"]') : null;
    if (tabBtn) { st.tab = tabBtn.getAttribute('data-tab'); render(); return; }
    if (e.target.closest && e.target.closest('[data-action="energy-sel-clear"]')) { st.sel = null; render(); return; }
    if (e.target.closest && e.target.closest('[data-action="loc-reset"]')) { st.sel = null; render(); return; }
    var ticket = e.target.closest ? e.target.closest('[data-action="energy-ticket"]') : null;
    if (ticket) { App.navigate('ticket-all', { module: 'Building' }); return; }
    var cell = e.target.closest ? e.target.closest('[data-action="loc-select"]') : null;
    if (cell) {
      var b = cell.getAttribute('data-b'), f = cell.getAttribute('data-f');
      st.sel = st.sel && st.sel.b === b && st.sel.f === f ? null : { b: b, f: f };
      render();
    }
  }
  function onChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    var kind = c.getAttribute('data-loc-filter');
    if (kind === 'building') { st.sel = c.value ? { b: c.value, f: null } : null; render(); }
    else if (kind === 'floor' && st.sel) { st.sel = { b: st.sel.b, f: c.value || null }; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  st.meters = OPS.Meters.load(tenantId);
  st.spaces = OPS.Spaces.load(tenantId);
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
