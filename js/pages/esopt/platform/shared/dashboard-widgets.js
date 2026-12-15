// Dashboard shared — port of DashboardHub.jsx helpers + CFO/IT/Fleet renderers.
// Loaded by App.load from dashboard.js, dashboard-cfo.js and it/cfo.js.
(function () {
  'use strict';
  var h = App.h;

  var U = 'var(--up)', W = 'var(--warn)', D = 'var(--down)', C = 'var(--cyan)';
  var M = ['Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul'];
  function trend(vals) { return M.map(function (m, i) { return { m: m, v: vals[i] }; }); }
  function jt(n) { return 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' jt'; }
  var sevColor = { crit: 'var(--down)', warn: 'var(--warn)', ok: 'var(--up)' };

  var MODULES = [
    { key: 'IT Infrastructure', icon: 'Server', menu: 'it' },
    { key: 'Fleet & Vehicle', icon: 'Truck', menu: 'fleet' },
    { key: 'Manufacturing', icon: 'Factory', menu: 'manufacturing' },
    { key: 'Healthcare', icon: 'HeartPulse', menu: 'healthcare' },
    { key: 'Building', icon: 'Building2', menu: 'building' },
  ];

  var CFO_RICH = {
    'Fleet & Vehicle': {
      hero: { title: 'BIAYA FLEET (MTD) + COLD-CHAIN LOSS EXPOSURE', total: 'Rp 102,0 jt', sub: 'Biaya operasional armada + eksposur kerugian cold-chain bulan ini', r1: ['BIAYA OPERASIONAL', 'Rp 88,0 jt'], r2: ['COLD-CHAIN EXPOSURE', 'Rp 14,0 jt'] },
      kpis: [['Cost / km', 'Rp 2.150', W, '12 kendaraan'], ['Cost / trip', 'Rp 185.000', 'var(--text-100)', '48 trip'], ['BBM (MTD)', 'Rp 57 jt', D, '↑ 8% vs bln lalu'], ['Maintenance', 'Rp 21 jt', W, '3 servis']],
      top: ['Top Biaya per Kendaraan (jt/bln)', [['B 9012 JMT', 9.2], ['L 7788 JMT', 8.4], ['BK 6677 JMT', 7.1], ['D 5566 JMT', 6.8], ['B 3344 JMT', 6.2], ['DD 3300 JMT', 5.5]]],
      tl: ['Biaya Fleet — 6 bulan (Rp jt)', trend([78, 83, 79, 85, 92, 88]), W, 'bar'],
      table: { label: 'Rincian Biaya per Komponen (dengan sumber & data quality)', cols: ['Komponen', 'Nilai (Rp)', 'Porsi', 'Sumber', 'Data Quality'], rows: [['BBM', '57,0 jt', '56%', 'Telematics / fuel import', 'Baik'], ['Maintenance', '21,0 jt', '21%', 'Work order', 'Baik'], ['Tol & Retribusi', '8,0 jt', '8%', 'Manual', 'Sedang'], ['Cold-chain loss (paparan)', '14,0 jt', '14%', 'Excursion + profil produk', 'Estimasi'], ['Lainnya', '2,0 jt', '1%', '—', 'Sedang']] },
    },
    'Manufacturing': {
      hero: { title: 'MANUFACTURING COST (MTD) + SAVING', total: 'Rp 96,0 jt', sub: 'Biaya produksi bulan ini · saving dari optimasi', r1: ['MANUFACTURING COST', 'Rp 96,0 jt'], r2: ['SAVING (OPT.)', 'Rp 8,2 jt'] },
      kpis: [['Cost / Good Unit', 'Rp 1.240', 'var(--text-100)', '12.480 unit'], ['Downtime Loss', 'Rp 12,8 jt', D, '8,4 jam'], ['Quality Loss Cost', 'Rp 4,6 jt', W, '214 reject'], ['Energy Cost', 'Rp 58,4 jt', W, '40.276 kWh MTD']],
      top: ['Top Biaya per Line (jt/bln)', [['Injection B', 28.4], ['Extrusion A', 24.1], ['Machining C', 18.7], ['Packaging D', 12.2], ['Welding E', 8.9], ['Assembly F', 3.6]]],
      tl: ['Cost / Good Unit — 6 bulan (Rp)', trend([1310, 1280, 1300, 1240, 1265, 1240]), C, 'line'],
      table: { label: 'Rincian Loss & Biaya', cols: ['Jenis', 'Nilai (Rp)', 'Penyebab utama', 'Sumber'], rows: [['Downtime loss', '12,8 jt', 'MC-WELD-05 breakdown', 'OEE engine'], ['Quality loss', '4,6 jt', 'Reject dimensi Machining C', 'Quality counts'], ['Energy waste', '6,1 jt', 'Beban heater Injection B', 'Meter energi'], ['Maintenance', '21,3 jt', 'PM + spare parts', 'Work order']] },
    },
    'Healthcare': {
      hero: { title: 'OPEX ALAT (MTD) + CAPITAL PLAN (12 BLN)', total: 'Rp 62,0 jt', sub: 'Biaya operasional alat bulan ini · rencana capital 12 bulan', r1: ['OPEX ALAT', 'Rp 62,0 jt'], r2: ['CAPITAL PLAN', 'Rp 340,0 jt'] },
      kpis: [['Cost / Ready-Hour', 'Rp 18.500', 'var(--text-100)', '—'], ['Maintenance', 'Rp 18 jt', W, '—'], ['Kalibrasi', 'Rp 8 jt', C, '11 due'], ['Downtime Cost', 'Rp 6,2 jt', D, '—']],
      top: ['Top Biaya per Alat (jt/bln)', [['Portable X-Ray', 12.4], ['USG Mobile', 9.1], ['Patient Monitor', 7.8], ['Ventilator', 6.5], ['Infusion Pump', 4.2], ['Defibrillator', 3.0]]],
      tl: ['Opex Alat — 6 bulan (Rp jt)', trend([58, 60, 59, 62, 61, 62]), W, 'bar'],
      table: { label: 'Replacement Priority — multi-tahun', cols: ['Alat', 'Umur', 'NBV (Rp)', 'Downtime', 'Utilisasi', 'Criticality', 'Rank'], rows: [['HC-XRAY-01 Portable X-Ray', '8 th', '45 jt', 'tinggi', '61%', 'Tinggi', '#1'], ['HC-USG-03 USG Mobile', '7 th', '60 jt', 'sedang', '38%', 'Sedang', '#2'], ['HC-INF-11 Infusion Pump', '6 th', '12 jt', 'rendah', '54%', 'Sedang', '#3']] },
    },
    'Building': {
      hero: { title: 'OPEX GEDUNG (MTD) + ENERGY WASTE', total: 'Rp 210,0 jt', sub: 'Biaya operasional gedung · estimasi energy waste bulan ini', r1: ['OPEX GEDUNG', 'Rp 210,0 jt'], r2: ['ENERGY WASTE', 'Rp 12,0 jt'] },
      kpis: [['Energy Cost', 'Rp 92 jt', D, '—'], ['Cost / m²', 'Rp 45 rb', 'var(--text-100)', '—'], ['Vacant Space Cost', 'Rp 28 jt', W, '—'], ['Compliance Cost', 'Rp 15 jt', C, '—']],
      top: ['Top Biaya per Sistem (jt/bln)', [['HVAC / Chiller', 68], ['Lighting', 22], ['Elevator', 18], ['Water / Plumbing', 9], ['Fire / Safety', 7], ['CCTV / Access', 5]]],
      tl: ['Energy Cost — 6 bulan (Rp jt)', trend([84, 88, 90, 92, 89, 95]), W, 'bar'],
      table: { label: 'Replacement Priority & Compliance', cols: ['Item', 'Kategori', 'Nilai (Rp)', 'Status'], rows: [['AHU-DC-01 (Data Center)', 'Replacement', '120 jt', 'Prioritas #1'], ['Sertifikat Lift (Disnaker)', 'Compliance', '15 jt', 'Expired: LIFT-03, ESC-01'], ['Izin Lingkungan (IPAL)', 'Compliance', '8 jt', 'Segera'], ['Vacant Space Lt.6', 'Vacant Cost', '28 jt', 'Utilisasi rendah']] },
    },
  };

  function hcCfoData(tenantId, hcOps, hcAssets) {
    var f = hcOps.hcFinance(tenantId);
    return {
      hero: { title: 'BIAYA ALAT (30 HARI) + BIAYA SEWA', total: jt(f.total), sub: 'Dari catatan biaya, kalibrasi, dan PM · sumber: Kalibrasi, PM & Biaya', r1: ['MAINTENANCE & PERBAIKAN', jt(f.maintenance)], r2: ['SEWA', jt(f.rental)] },
      kpis: [
        ['Cost / Ready-Hour', f.hoursReady ? 'Rp ' + Math.round(f.total / f.hoursReady).toLocaleString('id-ID') : 'Tidak Memadai', 'var(--text-100)', f.hoursReady.toLocaleString('id-ID') + ' jam siap'],
        ['Cost / Use', f.uses ? 'Rp ' + Math.round(f.total / f.uses).toLocaleString('id-ID') : 'Tidak Memadai', 'var(--text-100)', f.uses + ' peminjaman'],
        ['Kalibrasi', jt(f.calibration), C, '30 hari'],
        ['Downtime Impact', jt(f.downtime), D, 'sewa darurat, transfer, perbaikan'],
      ],
      top: ['Top Biaya per Alat (Rp jt, 30 hari)', f.top.length ? f.top.map(function (e) { return [e[0], +(e[1] / 1e6).toFixed(1)]; }) : [['Belum ada data', 0]]],
      tl: ['Biaya Alat', [{ m: '30 hari', v: +(f.total / 1e6).toFixed(1) }], W, 'bar'],
      table: { label: 'Replacement Priority (bobot sementara, menunggu keputusan Estrada)', cols: ['Alat', 'Umur', 'Biaya 30 Hari', 'Readiness', 'Skor'], rows: f.ranked.map(function (r) { return [r.code + ' ' + r.name, r.age == null ? 'Not Available' : r.age + ' th', jt(r.cost), hcAssets.readinessLabel(r.readiness), String(r.score)]; }) },
    };
  }

  var VAR_FALLBACK = { '--up': '#14b8a6', '--down': '#dc2626', '--warn': '#f59e0b', '--cyan': '#1e3aba', '--text-200': '#334155', '--text-300': '#64748b' };
  function hexFor(v) {
    if (!v || v.indexOf('var(') !== 0) return v;
    var name = v.slice(4, -1).trim();
    try { var got = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); if (got) return got; } catch (e) {}
    return VAR_FALLBACK[name] || v;
  }

  function destroyAll(set) { if (!set) return; set.forEach(function (d) { try { d(); } catch (e) {} }); set.clear(); }
  // specs: [{el, type, categories, series:[{name,data,color,type}], colors, height, stacked, horizontal, legend, yFormatter}]
  function mountCharts(set, specs) {
    (specs || []).forEach(function (sp) {
      if (!sp.el || !document.contains(sp.el)) return;
      var raw = (sp.series || []).filter(function (s) { return s.data && s.data.some(function (v) { return v != null && !isNaN(Number(v)); }); });
      if (!raw.length) return;
      var series = raw.map(function (s) {
        return { name: s.name, data: s.data.map(function (v) { return v == null || isNaN(Number(v)) ? null : Number(v); }), color: s.color ? hexFor(s.color) : undefined, type: s.type };
      });
      var host = sp.el;
      // Wait for a settled non-zero width before the chart kit measures the
      // host. Right after a viewport change + navigation the host can report
      // width 0 for a few frames while layout settles; ApexCharts then logs
      // NaN svg attributes. Retry a few frames, then give up silently.
      var tries = 0;
      (function tryMount() {
        if (!document.contains(host)) return;
        if (host.clientWidth > 0 && tries >= 1) {
          var p = App.ui.chart(host, {
            type: sp.type || 'line', categories: sp.categories, series: series,
            colors: sp.colors ? sp.colors.map(hexFor) : undefined,
            height: sp.height, stacked: sp.stacked, horizontal: sp.horizontal,
            legend: sp.legend, yFormatter: sp.yFormatter,
          });
          if (p && p.then) p.then(function (d) { if (set && document.contains(host)) set.add(d); else if (d) d(); }).catch(function () {});
          return;
        }
        if (++tries > 30) return;
        requestAnimationFrame(tryMount);
      })();
    });
  }

  function qBadgeClass(FIN, q) {
    if (q === FIN.QUALITY.FULL) return 'badge-up';
    if (q === FIN.QUALITY.PARTIAL) return 'badge-warn';
    return 'badge-unknown';
  }
  function qBadge(FIN, q, why, en) {
    var label = q;
    if (en) { var m = {}; m[FIN.QUALITY.FULL] = 'Complete'; m[FIN.QUALITY.PARTIAL] = 'Partial'; m[FIN.QUALITY.NONE] = 'Insufficient'; label = m[q] || q; }
    return h`<span class="badge ${qBadgeClass(FIN, q)}" title="${why || label}" style="font-size:9px;padding:1px 6px;margin-left:6px;vertical-align:middle;cursor:${why ? 'help' : 'default'}">${label}</span>`;
  }
  function worstQ(FIN, qs) { return qs.indexOf(FIN.QUALITY.NONE) >= 0 ? FIN.QUALITY.NONE : qs.indexOf(FIN.QUALITY.PARTIAL) >= 0 ? FIN.QUALITY.PARTIAL : FIN.QUALITY.FULL; }

  function moduleTabsHtml(tabs, active) {
    return h`<div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-base);margin-bottom:16px;overflow-x:auto">${tabs.map(function (m) {
      var on = active === m.key;
      return h`<button type="button" data-action="hub-tab" data-tab="${m.key}" style="display:flex;align-items:center;gap:7px;padding:10px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};margin-bottom:-1px;color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;white-space:nowrap">${App.icon(m.icon, 14)} ${m.key}</button>`;
    })}</div>`;
  }

  function viewHtml(data, tlRightHtml, specs) {
    var tl = data.tl, tlData = tl[1], tlColor = tl[2], tlOpt = tl[3];
    var isBar = tlOpt === 'bar';
    var br = data.br;
    specs.push({ key: 'view-tl', type: isBar ? 'bar' : 'line', categories: tlData.map(function (p) { return p.m; }), legend: false, height: 180, series: [{ name: tl[0], data: tlData.map(function (p) { return p.v; }), color: tlColor }] });
    return h`<div>
      <div class="g4 mb-4">${data.kpis.map(function (k) {
        var klik = !!k[3];
        return h`<div class="kpi" ${klik ? App.raw('data-nav="' + App._escape(k[3]) + '" role="button" tabindex="0" title="Buka layar sumbernya" style="cursor:pointer"') : ''}><div class="kpi-label">${k[0]}</div><div class="kpi-value" style="color:${k[2]};font-size:${String(k[1]).length > 8 ? '17px' : ''}">${k[1]}</div></div>`;
      })}</div>
      <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px"><div class="sect-lbl">${tl[0]}</div>${tlRightHtml || ''}</div>
          <div class="chart-wrap" style="height:180px"><div data-chart="view-tl"></div></div>
          ${data.tlNote ? h`<div style="font-size:11px;color:var(--text-300);margin-top:6px;line-height:1.55">${data.tlNote}</div>` : ''}
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Perhatian</div>
          ${data.hi.map(function (row, i) {
            var klik = !!row[2];
            return h`<div ${klik ? App.raw('data-nav="' + App._escape(row[2]) + '" role="button" tabindex="0" style="cursor:pointer"') : ''} style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:${i < data.hi.length - 1 ? '1px solid var(--border-dim)' : 'none'}"><span style="width:8px;height:8px;border-radius:50%;background:${sevColor[row[1]] || sevColor.warn};flex-shrink:0"></span><span style="font-size:12px;color:var(--text-200)">${row[0]}</span></div>`;
          })}
        </div>
      </div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3">${br[0]}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 24px">
          ${br[1].map(function (it) {
            return h`<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${it[0]}</span><span style="font-family:var(--font-mono);color:var(--text-300)">${Number(it[1]).toLocaleString('id-ID')}</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, it[1] / br[2] * 100)}%;height:100%;background:${it[2]};border-radius:3px"></div></div></div>`;
          })}
        </div>
      </div>
    </div>`;
  }

  function cfoViewHtml(data, specs) {
    var hero = data.hero, top = data.top, tl = data.tl, table = data.table;
    var topLabel = top[0], topItems = top[1];
    var tlLabel = tl[0], tlData = tl[1], tlColor = tl[2], tlOpt = tl[3];
    var isBar = tlOpt === 'bar';
    specs.push({ key: 'cfo-top', type: 'bar', horizontal: true, categories: topItems.map(function (i) { return i[0]; }), legend: false, height: 200, series: [{ name: topLabel, data: topItems.map(function (i) { return i[1]; }), color: 'var(--warn)' }] });
    specs.push({ key: 'cfo-tl', type: isBar ? 'bar' : 'line', categories: tlData.map(function (p) { return p.m; }), legend: false, height: 200, series: [{ name: tlLabel, data: tlData.map(function (p) { return p.v; }), color: tlColor }] });
    return h`<div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px;border-left:3px solid var(--warn);background:var(--warn-dim);display:flex;align-items:center;flex-wrap:wrap;gap:16px">
        <div style="flex:1;min-width:0">
          <div style="font-size:10px;color:var(--text-300);letter-spacing:.1em;margin-bottom:6px">${hero.title}</div>
          <div style="font-family:var(--font-display);font-size:clamp(24px,6vw,36px);font-weight:800;color:var(--text-100);line-height:1">${hero.total}</div>
          <div style="font-size:11px;color:var(--text-300);margin-top:8px">${hero.sub}</div>
        </div>
        <div style="display:flex;gap:28px">${[hero.r1, hero.r2].map(function (r, i) {
          return h`<div style="text-align:right"><div style="font-size:9.5px;color:var(--text-300);letter-spacing:.08em">${r[0]}</div><div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:${i === 0 ? 'var(--down)' : 'var(--warn)'}">${r[1]}</div></div>`;
        })}</div>
      </div>
      <div class="g4 mb-4">${data.kpis.map(function (k) {
        return h`<div class="kpi"><div class="kpi-label">${k[0]}</div><div class="kpi-value" style="color:${k[2]};font-size:${String(k[1]).length > 9 ? '16px' : ''}">${k[1]}</div>${k[3] ? h`<div class="kpi-sub" style="font-size:10px;color:var(--text-300)">${k[3]}</div>` : ''}</div>`;
      })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">${topLabel}</div><div class="chart-wrap" style="height:200px"><div data-chart="cfo-top"></div></div></div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">${tlLabel}</div><div class="chart-wrap" style="height:200px"><div data-chart="cfo-tl"></div></div></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">${table.label}</span></div>
        <div class="table-container"><table class="table dtable"><thead><tr>${table.cols.map(function (c) { return h`<th>${c}</th>`; })}</tr></thead>
        <tbody>${table.rows.map(function (row) { return h`<tr>${row.map(function (cell, j) { return h`<td style="font-size:11.5px;color:${j === 0 ? 'var(--text-100)' : 'var(--text-200)'};font-family:${j === 1 ? 'var(--font-mono)' : ''};font-weight:${j === 0 ? '500' : ''}">${cell}</td>`; })}</tr>`; })}</tbody></table></div>
      </div>
    </div>`;
  }

  // ── FleetOps compute (pure) ──
  var RANGES = [7, 30, 90];
  var LABEL_INTERVAL = { 7: 0, 30: 6, 90: 13 };
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function pad2(n) { return String(n).padStart(2, '0'); }
  function tglKunci(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fleetOpsData(a) {
    var rows = a.veh || [], trips = a.trips || [], cmps = a.cmps || [], excs = a.excs || [], drivers = a.drivers || [], range = a.range;
    var now = new Date();
    var terpasang = rows.filter(function (v) { return v.imei; });
    var belum = rows.length - terpasang.length;
    function adminAktif(v) { return (v.admin_status || 'Aktif') === 'Aktif'; }
    function n(st) { return terpasang.filter(function (v) { return v.status === st && adminAktif(v); }).length; }
    var bergerak = n('moving'), idle = n('idle'), offline = n('offline');
    var maintenance = rows.filter(function (v) { return (v.admin_status || '') === 'Maintenance'; }).length;
    var berpendingin = new Set(cmps.map(function (c) { return c.vehicle; }));
    var aktif = new Set(cmps.filter(function (c) { return c.active; }).map(function (c) { return c.vehicle; }));
    var excOpen = excs.filter(function (e) { return e.status === 'open'; });
    var perHari = {};
    trips.filter(function (t) { return t.status !== 'cancelled' && t.depart; }).forEach(function (t) { var k = String(t.depart).slice(0, 10); perHari[k] = (perHari[k] || 0) + 1; });
    var tl = [];
    for (var i = range - 1; i >= 0; i--) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); tl.push({ m: d.getDate() + ' ' + BULAN[d.getMonth()], v: perHari[tglKunci(d)] || 0 }); }
    var totalTrip = tl.reduce(function (x, y) { return x + y.v; }, 0);
    var hi = [];
    function plat(code) { var v = rows.find(function (x) { return x.code === code; }); return (v && v.plate) || code; }
    excOpen.slice(0, 2).forEach(function (e) { var c = cmps.find(function (x) { return x.code === e.compartment; }); hi.push(['Excursion belum ditindak — ' + plat(e.vehicle) + ' · ' + ((c && c.name) || e.compartment), 'crit', 'fleet-coldchain']); });
    terpasang.filter(function (v) { return v.status === 'offline' && adminAktif(v); }).slice(0, 2).forEach(function (v) { hi.push([v.plate + ' offline — tracker tidak mengirim', 'crit', 'fleet']); });
    var platAktif = new Set(trips.filter(function (t) { return t.status === 'scheduled' || t.status === 'in_transit'; }).map(function (t) { return t.plate; }));
    var anomali = terpasang.filter(function (v) { return v.status === 'moving' && !platAktif.has(v.plate); });
    if (anomali.length) hi.push([anomali.length + ' kendaraan bergerak di luar jadwal', 'warn', 'fleet']);
    var svc = rows.filter(function (v) { return v.next_service && new Date(v.next_service) <= new Date(now.getTime() + 14 * 864e5); });
    if (svc.length) hi.push(['Servis berkala ' + svc.length + ' unit jatuh tempo', 'warn', 'fleet-registry']);
    var sim = drivers.filter(function (x) { return x.master_status !== 'Nonaktif' && x.sim_expiry && new Date(x.sim_expiry) <= new Date(now.getTime() + 30 * 864e5); });
    if (sim.length) hi.push(['SIM ' + sim.length + ' pengemudi habis dalam 30 hari', 'warn', 'driver-master']);
    var cmpTanpaSensor = cmps.filter(function (c) { return c.active && !c.sensor_mac; }).length;
    if (cmpTanpaSensor) hi.push([cmpTanpaSensor + ' kompartemen aktif belum terpasang sensor', 'warn', 'fleet-coldchain']);
    if (belum) hi.push([belum + ' kendaraan belum terpasang tracker', 'warn', 'fleet-registry']);
    if (!hi.length) hi.push(['Tidak ada yang perlu ditindaklanjuti hari ini', 'ok']);
    var brItems = [['Bergerak', bergerak, U], ['Idle', idle, W], ['Offline', offline, D], ['Maintenance', maintenance, C]];
    return {
      kpis: [['Kendaraan Bergerak', String(bergerak), 'var(--up)', 'fleet'], ['Idle / Offline', idle + ' / ' + offline, 'var(--warn)', 'fleet'], ['Reefer Aktif', aktif.size + ' / ' + berpendingin.size, 'var(--up)', 'fleet-coldchain'], ['Cold-chain Excursion', String(excOpen.length), 'var(--down)', 'fleet-coldchain']],
      tl: ['Trip per Hari — ' + range + ' hari terakhir', tl, C, [0, 'auto']],
      tlNote: totalTrip === 0 ? 'Belum ada trip pada rentang ini.' : totalTrip + ' trip berangkat pada rentang ini. Titik hari ini masih berjalan, angkanya bertambah sampai hari berakhir.',
      br: ['Status Armada (unit)', brItems, Math.max(1, Math.max.apply(null, brItems.map(function (b) { return b[1]; })))],
      hi: hi.slice(0, 6),
    };
  }
  function rangeButtonsHtml(range) {
    return h`<div style="display:flex;gap:4px">${RANGES.map(function (n) {
      return h`<button type="button" data-action="fleet-range" data-range="${n}" class="${n === range ? 'btn-sm-outline' : 'btn-sm-ghost'}" style="padding:2px 9px;font-size:11px">${n} hari</button>`;
    })}</div>`;
  }

  // ── IT Finance renderer (CFODashboard body) ──
  function periodeSelectHtml(id, periode, options) {
    return h`<div><label for="${id}" style="display:block;font-size:10.5px;color:var(--text-300);margin-bottom:4px;letter-spacing:.03em">Periode acuan</label><select class="select w-full" id="${id}" data-periode-select style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12px;color:var(--text-100);outline:none">${options.map(function (o) { return h`<option value="${o.value}" ${o.value === periode ? 'selected' : ''}>${o.label}</option>`; })}</select></div>`;
  }
  function slaDetailBody(FIN, r) {
    var pctTxt = function (v) { return v == null ? '—' : Number(v).toFixed(2) + '%'; };
    var factor = r.penalty_factor_idr != null ? Number(r.penalty_factor_idr) : Number(r.penalty_per_tenth_idr || 0) * 10;
    var gap = r.projected == null ? null : Math.max(0, Number(r.target_pct) - r.projected);
    var ex = r.excluded_source === 'window' ? Number(r.excluded_hours.toFixed(2)) + ' jam · ' + r.excluded_periods.map(function (p) { return p.code; }).join(', ')
      : r.excluded_source === 'legacy' ? Number(r.excluded_hours) + ' jam · tanpa rincian periode'
      : r.excluded_source === 'none' ? 'Tidak ada' : '—';
    var rows = [
      ['Periode masuk', r.period_start ? r.period_start + ' s.d. ' + r.period_end : '—'],
      ['Periode dikecualikan', ex],
      ['Target SLA', pctTxt(r.target_pct)],
      ['Availability berjalan', pctTxt(r.availability)],
      ['Proyeksi akhir periode', pctTxt(r.projected)],
      ['Selisih di bawah target', gap == null ? '—' : gap.toFixed(2) + ' poin'],
      ['Faktor penalti kontrak', FIN.idr(factor) + ' / 1% di bawah target'],
    ];
    return h`${rows.map(function (kv) {
      return h`<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-dim);font-size:12.5px"><span style="color:var(--text-300)">${kv[0]}</span><span class="mono" style="color:var(--text-100)">${kv[1]}</span></div>`;
    })}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding:12px 14px;background:var(--down-dim);border-radius:var(--radius);border:1px solid rgba(220,38,38,.15)"><span style="font-size:12px;color:var(--text-200)">Eksposur penalti</span><span style="font-family:var(--font-display);font-size:20px;font-weight:800;color:${r.penalty > 0 ? 'var(--down)' : 'var(--up)'}">${r.penalty > 0 ? FIN.idr(r.penalty) : '—'}</span></div><div style="font-size:10.5px;color:var(--text-300);margin-top:10px;line-height:1.55">Eksposur = selisih × faktor penalti per 1%. Metode proyeksi: ${String(FIN.SLA_PROJECTION_METHOD).toLowerCase()}.${r.cukup ? '' : ' Kelengkapan data di bawah ' + FIN.SLA_COMPLETENESS_MIN + '% — angka indikatif.'}</div>`;
  }

  function renderItFinance(FIN, vm, specs) {
    var cfo = vm.cfo, s = vm.s, itf = vm.itf, maps = vm.maps;
    var FULL = FIN.QUALITY.FULL, PARTIAL = FIN.QUALITY.PARTIAL, NONE = FIN.QUALITY.NONE;
    specs.push({ key: 'it-top', type: 'bar', horizontal: true, categories: vm.topAssets.map(function (a) { return a.name; }), legend: false, height: 230, series: [{ name: 'TCO (juta IDR/bulan)', data: vm.topAssets.map(function (a) { return a.cost; }), color: 'var(--down)' }] });
    specs.push({ key: 'it-dt', type: 'line', categories: vm.downtimeTrend.map(function (p) { return p.bulan; }), legend: false, height: 230, series: [{ name: 'Dampak Downtime (juta IDR)', data: vm.downtimeTrend.map(function (p) { return p.val; }), color: 'var(--down)' }] });
    var slaHead = vm.showSla && vm.noSla ? h`<div class="card p-[15px] gap-0" style="font-size:12.5px;color:var(--text-300);text-align:center;padding:18px 0">Kontrak SLA belum diatur — tabel Kontrak SLA Berisiko akan tampil setelah master Kontrak SLA diisi.</div>` : vm.showSla && !vm.noSla ? h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:14px 18px 10px;display:flex;align-items:center;justify-content:space-between">
          <div style="display:flex;align-items:center;gap:12px"><span class="sect-lbl">Kontrak SLA Bermasalah</span><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--cyan)">${vm.slaBermasalah.length} dari ${vm.slas.length} kontrak</span></div>
          <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">Periode ${vm.periodeLabelStr}</span>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Aktif</th><th>Layanan</th><th>Aset</th><th>Target SLA</th><th>Availability</th><th>Proyeksi EOP</th><th>Eksposur Penalti</th><th>Risiko</th><th>Tindakan</th></tr></thead>
          <tbody>
            ${vm.slaBermasalah.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:18px 0;font-size:12.5px;color:var(--text-300)">Tidak ada kontrak bermasalah pada periode ini.</td></tr>` : vm.slaBermasalah.map(function (r, idx) {
              return h`<tr style="opacity:${r.enabled ? 1 : 0.45}">
                <td><input class="input" type="checkbox" data-action="sla-toggle" data-idx="${idx}" data-key="${String(vm.slaKey(r))}" ${r.enabled ? 'checked' : ''} aria-label="${r.enabled ? 'Nonaktifkan' : 'Aktifkan'} kontrak ${r.service}" style="width:15px;height:15px;cursor:pointer"></td>
                <td style="color:var(--text-100);font-weight:500">${r.service}${!r.siap ? h`<div style="font-size:10px;color:var(--warn);margin-top:2px">aset / periode belum diisi</div>` : ''}${r.siap && !r.cukup ? h`<div style="font-size:10px;color:var(--warn);margin-top:2px">data ${Math.round(r.data_completeness_pct)}% — indikatif, belum layak menagih</div>` : ''}</td>
                <td class="mono" style="font-size:11px;color:${r.scope_ref ? 'var(--text-200)' : 'var(--warn)'}">${r.scope_ref || 'belum ditentukan'}</td>
                <td><span class="mono">${r.target_pct}%</span></td>
                <td><span class="mono" style="color:${r.availability == null ? 'var(--text-300)' : r.availability < r.target_pct ? 'var(--down)' : 'var(--up)'}">${r.availability == null ? '—' : r.availability.toFixed(2) + '%'}</span></td>
                <td><span class="mono" style="color:${r.risk === 'high' ? 'var(--down)' : r.risk === 'med' ? 'var(--warn)' : 'var(--up)'}">${r.projected == null ? '—' : r.projected.toFixed(2) + '%'}</span></td>
                <td><span class="mono" style="color:${r.penalty > 0 ? 'var(--down)' : 'var(--up)'}">${r.penalty > 0 ? FIN.idrShort(r.penalty) : '—'}</span></td>
                <td>${r.risk === 'high' ? h`<span class="badge badge-critical">TINGGI</span>` : ''}${r.risk === 'med' ? h`<span class="badge badge-warn">SEDANG</span>` : ''}${r.risk === 'ok' ? h`<span class="badge badge-up">AMAN</span>` : ''}</td>
                <td>${r.risk !== 'ok' ? h`<button type="button" class="btn-sm-ghost" data-action="sla-detail" data-idx="${idx}" style="font-size:11px;padding:3px 9px">Detail →</button>` : ''}</td>
              </tr>`;
            })}
          </tbody>
        </table></div>
        <div style="padding:12px 18px;background:var(--down-dim);border-top:1px solid rgba(220,38,38,.15);font-size:12.5px"><span style="color:var(--down);font-weight:500">⚠ Proyeksi:</span><span style="color:var(--text-200);margin-left:8px">Bila tren berlanjut, total eksposur penalti SLA periode ${vm.periodeLabelStr} mencapai <span style="color:var(--warn);font-weight:600">${FIN.idr(cfo.slaExposure)}</span></span></div>
      </div>` : '';
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="page-title">Dashboard Finansial</h1>
          <div class="page-sub">Ringkasan biaya dari aset menganggur, downtime, & penalti SLA · periode ${vm.periodeLabelStr} · ${vm.tenantName || 'PT Lintas Tol Tbk'}${vm.per.status === 'closed' ? h`<span class="badge badge-unknown" style="margin-left:8px;font-size:9.5px">Terkunci per ${new Date(vm.per.closed_at).toLocaleDateString('id-ID')}</span>` : ''}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:flex-end">
          ${periodeSelectHtml('cfo-periode', vm.periode, vm.periodeOptions)}
          <button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="opacity:.5;cursor:not-allowed">${App.icon('FileText', 13)} Export PDF</button>
          <button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="opacity:.5;cursor:not-allowed">${App.icon('Download', 13)} Excel</button>
        </div>
      </div>
      <div style="background:linear-gradient(135deg, rgba(220,38,38,.07) 0%, rgba(245,158,11,.06) 50%, var(--bg-surface) 100%);border:1px solid rgba(220,38,38,.18);border-radius:var(--radius);padding:22px 28px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px">
        <div>
          <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.12em;margin-bottom:8px">Total Financial Exposure · Sunk Cost (MTD) + Opportunity Cost${qBadge(FIN, worstQ(FIN, [itf.qualityBook, itf.qualityUtil]), [vm.whyBook, vm.whyUtil].filter(Boolean).join(' · '))}</div>
          <div style="font-family:var(--font-display);font-size:clamp(24px,6vw,38px);font-weight:800;color:var(--text-100);line-height:1">${FIN.idr(cfo.headline)}</div>
          <div style="font-size:13px;color:var(--text-300);margin-top:6px;display:flex;gap:16px;flex-wrap:wrap"><span>Sunk = beban aset idle <b style="color:var(--text-200)">${FIN.idrShort(cfo.inactiveBurden)}</b> (${cfo.inactiveCount} aset ≥${Number(s.idle_threshold_days)} hari) + dampak downtime <b style="color:var(--text-200)">${FIN.idrShort(cfo.downtimeImpact)}</b></span><span>·</span><span>Opportunity = modal idle ${FIN.idrShort(cfo.idleCapital)} × WACC ${Number(s.idle_wacc_pct)}%/th ÷ 12</span></div>
          <div style="font-size:11px;color:var(--text-300);margin-top:6px" title="Belum ada aksi/tiket perbaikan yang selesai diverifikasi">${App.icon('PiggyBank', 11, { style: 'vertical-align:-1px' })} Saving: belum ada aksi terverifikasi${qBadge(FIN, NONE)}</div>
        </div>
        <div style="display:flex;gap:28px">
          <div style="text-align:center"><div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px">Sunk Cost</div><div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--down)">${FIN.idrShort(cfo.sunkCost)}</div></div>
          <div style="width:1px;background:var(--border-dim)"></div>
          <div style="text-align:center"><div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px">Opportunity Cost</div><div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--warn)">${FIN.idrShort(cfo.opportunityCost)}</div></div>
        </div>
      </div>
      <div class="g4 mb-4">
        <div class="kpi c-down"><div class="kpi-label">Dampak Downtime (MTD)${qBadge(FIN, maps.pending.IT ? PARTIAL : FULL, maps.pending.IT ? maps.pending.IT + ' tiket korektif belum diisi biayanya di Pengaturan Keuangan › Biaya insiden' : '')}</div><div class="kpi-value" style="font-size:22px">${FIN.idrShort(cfo.downtimeImpact)}</div><div class="kpi-sub">${vm.dtDelta !== 0 ? h`<span style="color:${vm.dtDelta > 0 ? 'var(--down)' : 'var(--up)'}">${vm.dtDelta > 0 ? '↑' : '↓'} ${Math.abs(vm.dtDelta)}% </span>` : ''}vs ${vm.prevLabel} · ${cfo.incidents} insiden${vm.recovery > 0 ? ' · biaya pemulihan ' + FIN.idrShort(vm.recovery) : ''}</div>${App.icon('AlertTriangle', 36, { class: 'kpi-icon' })}</div>
        ${vm.showSla ? h`<div class="kpi c-down"><div class="kpi-label">Eksposur Penalti SLA${qBadge(FIN, vm.noSla ? NONE : vm.slasCalc.every(FIN.slaSufficient) ? FULL : PARTIAL, vm.noSla ? 'Master Kontrak SLA belum diisi' : '')}</div>${vm.noSla ? h`<div class="kpi-value" style="font-size:15px;color:var(--text-300)">Kontrak SLA belum diatur</div>` : h`<div class="kpi-value" style="font-size:22px">${FIN.idrShort(cfo.slaExposure)}</div>`}<div class="kpi-sub">${vm.noSla ? 'Isi master Kontrak SLA untuk menghitung eksposur' : cfo.slaAtRiskCount + ' kontrak berisiko'}</div>${App.icon('DollarSign', 36, { class: 'kpi-icon' })}</div>` : ''}
        <div class="kpi c-orange"><div class="kpi-label">Gap Biaya MTTR${qBadge(FIN, PARTIAL, 'MTTR Aktual & Jumlah Insiden masih diisi manual; target: diambil dari Ticketing (FIN-IT-12)')}</div><div class="kpi-value" style="font-size:22px">${FIN.idrShort(cfo.mttrCostGap)}</div><div class="kpi-sub">MTTR aktual ${cfo.actualMttr}j vs target ${cfo.mttrTarget}j · ${cfo.incidents} insiden</div>${App.icon('TrendingUp', 36, { class: 'kpi-icon' })}</div>
        <div class="kpi c-warn"><div class="kpi-label">Hidden Cost${qBadge(FIN, itf.qualityUtil, vm.whyUtil)}</div><div class="kpi-value" style="font-size:22px">${FIN.idrShort(vm.hiddenCost)}</div><div class="kpi-sub">Beban idle ${FIN.idrShort(cfo.inactiveBurden)} · Leakage ${FIN.idrShort(itf.leakage)} (${itf.leakageCount} aset di bawah target ${itf.target}%, potensi)</div>${App.icon('EyeOff', 36, { class: 'kpi-icon' })}</div>
      </div>
      <div class="g2 mb-4">
        <div class="kpi c-cyan"><div class="kpi-label">Total TCO IT (bulan ini)${qBadge(FIN, itf.qualityBook, vm.whyBook)}</div><div class="kpi-value" style="font-size:22px">${FIN.idrShort(itf.tcoTotal)}</div><div class="kpi-sub">${itf.perAsset.length} aset · Penyusutan ${FIN.idrShort(itf.perAsset.reduce(function (n, a) { return n + a.dep; }, 0))} · Biaya tetap ${FIN.idrShort(vm.totalMaintenanceMtd - vm.mwIT)} · Downtime ${FIN.idrShort(itf.perAsset.reduce(function (n, a) { return n + a.downtime; }, 0))} · Maintenance window ${FIN.idrShort(vm.mwIT)}</div>${App.icon('Layers', 36, { class: 'kpi-icon' })}</div>
        <div class="kpi c-up"><div class="kpi-label">Total Investasi Aset IT${qBadge(FIN, itf.qualityBook, vm.whyBook)}</div><div class="kpi-value" style="font-size:22px">${FIN.idrShort(vm.totalInvestasi)}</div><div class="kpi-sub">Akumulasi nilai buku (dihitung)${itf.noBook ? ' · ' + itf.noBook + ' aset belum lengkap data pembelian' : ''}</div>${App.icon('TrendingUp', 36, { class: 'kpi-icon' })}</div>
      </div>
      <div class="g2 mb-4">
        <div class="card p-[15px] gap-0"><div class="sect-hdr"><span class="sect-lbl">Top 10 Cost per Device — TCO (juta IDR/bulan)</span></div><div class="chart-wrap" style="height:230px">${vm.topAssets.length ? h`<div data-chart="it-top"></div>` : ''}</div></div>
        <div class="card p-[15px] gap-0"><div class="sect-hdr"><span class="sect-lbl">Tren Dampak Downtime — 6 Bulan (juta IDR)</span></div><div class="chart-wrap" style="height:230px"><div data-chart="it-dt"></div></div></div>
      </div>
      <div class="card p-[15px] gap-0 mb-4" style="padding:0;overflow:hidden">
        <div style="padding:14px 18px 10px;display:flex;align-items:center;justify-content:space-between"><span class="sect-lbl">Cost per Site${qBadge(FIN, itf.qualityBook, vm.whyBook)}</span><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">TCO bulan ini · periode ${vm.periodeLabelStr}</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Lokasi</th><th>Jumlah aset</th><th>Penyusutan</th><th>Biaya/Bulan</th><th>Dampak Downtime</th><th>TCO</th><th>Porsi</th></tr></thead>
          <tbody>${itf.perSite.length === 0 ? h`<tr><td colspan="7" style="text-align:center;padding:18px 0;font-size:12.5px;color:var(--text-300)">Belum ada data biaya aset.</td></tr>` : itf.perSite.map(function (st) {
            var rows = itf.perAsset.filter(function (a) { return a.site === st.site; });
            function sum(k) { return rows.reduce(function (t, a) { return t + a[k]; }, 0); }
            return h`<tr><td style="color:var(--text-100);font-weight:500">${st.site}</td><td class="mono">${st.count}</td><td class="mono">${FIN.idrShort(sum('dep'))}</td><td class="mono">${FIN.idrShort(sum('monthly'))}</td><td class="mono">${FIN.idrShort(sum('downtime'))}</td><td class="mono" style="font-weight:600;color:var(--text-100)">${FIN.idrShort(st.tco)}</td><td class="mono">${itf.tcoTotal ? Math.round(st.tco / itf.tcoTotal * 100) : 0}%</td></tr>`;
          })}</tbody>
        </table></div></div>
      </div>
      ${slaHead}
    </div>`;
  }

  // ── Fleet Finance renderer ──
  function fleetKpi(FIN, o) {
    return h`<div class="kpi ${o.c}"><div class="kpi-label">${o.label}${o.q ? qBadge(FIN, o.q, o.why) : ''}</div><div class="kpi-value" style="font-size:${o.muted ? '14px' : '20px'};color:${o.muted ? 'var(--text-300)' : ''}">${o.value}</div>${o.sub ? h`<div class="kpi-sub">${o.sub}</div>` : ''}${App.icon(o.icon, 36, { class: 'kpi-icon' })}</div>`;
  }
  function renderFleetFinance(FIN, vm, specs) {
    var fl = vm.fl, s = vm.s, maps = vm.maps;
    var FULL = FIN.QUALITY.FULL, PARTIAL = FIN.QUALITY.PARTIAL, NONE = FIN.QUALITY.NONE;
    var tcoQ = maps.pending.FLEET ? worstQ(FIN, [fl.q.book, PARTIAL]) : fl.q.book;
    var tcoWhy = [fl.why.book, maps.pending.FLEET ? maps.pending.FLEET + ' tiket korektif Fleet belum diisi biayanya di Pengaturan Keuangan › Biaya insiden' : ''].filter(Boolean).join(' · ');
    var dep = fl.rows.reduce(function (n, r) { return n + (r.dep || 0); }, 0);
    var lain = fl.tco - fl.fuel - fl.maint - fl.direct - dep;
    var parts = [['BBM', fl.fuel], ['Pemeliharaan', fl.maint], ['Trip', fl.direct], ['Penyusutan', dep], ['Biaya tetap, idle & cold-chain', lain]];
    var series = vm.data.series || [];
    specs.push({ key: 'fl-trend', type: 'line', categories: series.map(function (x) { return x.m; }), height: 180, series: [
      { name: 'BBM', data: series.map(function (x) { return x.fuel; }), color: 'var(--warn)' },
      { name: 'Pemeliharaan', data: series.map(function (x) { return x.maint; }), color: 'var(--cyan)' },
      { name: 'Total', data: series.map(function (x) { return x.total; }), color: 'var(--down)' },
    ] });
    specs.push({ key: 'fl-top5', type: 'bar', horizontal: true, categories: vm.top5.map(function (x) { return x.name; }), legend: false, height: 180, series: [{ name: 'TCO', data: vm.top5.map(function (x) { return x.val; }), color: 'var(--down)' }] });
    var vehicleRows = fl.rows.slice().sort(function (a, b) { return b.tco - a.tco; });
    var mono = 'font-family:var(--font-mono);font-size:12px';
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="page-title">Fleet Financial Intelligence</h1>
          <div class="page-sub">Biaya armada periode ${vm.periodeLabelStr} · BBM = liter Traccar × ${FIN.idr(s.fuel_price_idr)}/L · tarif dari Pengaturan Keuangan › Fleet${vm.per.status === 'closed' ? h`<span class="badge badge-unknown" style="margin-left:8px;font-size:9.5px">Terkunci per ${new Date(vm.per.closed_at).toLocaleDateString('id-ID')}</span>` : ''}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:flex-end">
          ${periodeSelectHtml('fl-periode', vm.periode, vm.periodeOptions)}
          <button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="opacity:.5;cursor:not-allowed">${App.icon('TrendingDown', 13)} Export Laporan</button>
        </div>
      </div>
      <div style="background:linear-gradient(135deg, rgba(220,38,38,.06) 0%, var(--bg-surface) 100%);border:1px solid rgba(220,38,38,.16);border-radius:var(--radius);padding:18px 24px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px">
        <div style="min-width:0">
          <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.12em;margin-bottom:6px">Total Biaya Armada (TCO) · ${vm.periodeLabelStr}${qBadge(FIN, tcoQ, tcoWhy)}</div>
          <div style="font-family:var(--font-display);font-size:clamp(22px,5.5vw,34px);font-weight:800;color:var(--text-100);line-height:1">${FIN.idr(fl.tco)}</div>
          <div style="font-size:12px;color:var(--text-300);margin-top:8px;display:flex;gap:14px;flex-wrap:wrap">${parts.map(function (p) { return h`<span>${p[0]} <b style="color:var(--text-200)">${FIN.idrShort(p[1])}</b></span>`; })}</div>
          <div style="font-size:11px;color:var(--text-300);margin-top:6px" title="Belum ada aksi/tiket perbaikan yang selesai diverifikasi">${App.icon('PiggyBank', 11, { style: 'vertical-align:-1px' })} Saving: belum ada aksi terverifikasi${qBadge(FIN, NONE)}</div>
        </div>
        <div style="text-align:right">
          <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px">Cost per KM${qBadge(FIN, fl.costPerKm == null ? NONE : fl.q.book, fl.why.book)}</div>
          <div style="font-family:var(--font-display);font-size:24px;font-weight:700;color:var(--cyan)">${fl.costPerKm == null ? '—' : FIN.idr(fl.costPerKm) + '/km'}</div>
          <div style="font-size:11px;color:var(--text-300)">${Number(fl.totalKm).toLocaleString('id-ID')} km di periode ini</div>
        </div>
      </div>
      <div class="g4 mb-4">
        ${fleetKpi(FIN, { label: 'Idle Cost', c: 'c-warn', icon: 'Timer', q: fl.q.idle, why: fl.why.idle, value: FIN.idrShort(fl.idleCost), sub: fl.rows.reduce(function (n, r) { return n + (r.hours || 0); }, 0) + ' jam idle mesin · BBM idle + driver + reefer' })}
        ${fleetKpi(FIN, { label: 'Fuel Variance', c: 'c-orange', icon: 'Fuel', q: fl.q.fuelVar, why: fl.why.fuelVar, value: fl.q.fuelVar === NONE ? 'Tidak Memadai' : FIN.idrShort(fl.fuelVariance), muted: fl.q.fuelVar === NONE, sub: 'liter Traccar (sensor) vs konsumsi standar' })}
        ${fleetKpi(FIN, { label: 'Cold-chain Exposure', c: 'c-down', icon: 'Snowflake', q: fl.q.exposure, why: fl.why.exposure, value: FIN.idrShort(fl.exposure), sub: fl.excursionCount + ' excursion · estimasi, bukan klaim final' })}
        ${fleetKpi(FIN, { label: 'Trip Budget Variance', c: fl.tripVariance < 0 ? 'c-down' : 'c-up', icon: 'Scale', q: fl.tripCount ? FULL : NONE, why: fl.tripCount ? '' : 'Belum ada trip di periode ini', value: fl.tripCount ? FIN.idrShort(fl.tripVariance) : '—', sub: fl.overBudget + ' dari ' + fl.tripCount + ' trip melebihi budget' })}
      </div>
      <div class="g2 mb-4">
        ${fleetKpi(FIN, { label: 'Kendaraan Tidak Aktif', c: 'c-warn', icon: 'PauseCircle', q: fl.q.book, why: fl.why.book, value: FIN.idrShort(fl.inactiveBurden + fl.opportunity), sub: fl.inactiveCount + ' kendaraan tanpa trip ≥' + Number(s.idle_threshold_days || 30) + ' hari · Beban ' + FIN.idrShort(fl.inactiveBurden) + ' · Opportunity ' + FIN.idrShort(fl.opportunity) + ' (WACC ' + Number(s.idle_wacc_pct) + '%/th ÷ 12)' })}
        ${fleetKpi(FIN, { label: 'Total Investasi Armada', c: 'c-up', icon: 'Landmark', q: fl.q.book, why: fl.why.book, value: FIN.idrShort(fl.investment), sub: 'Akumulasi nilai buku · indikatif, asumsi beli 1 Januari' })}
      </div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><span class="sect-lbl">Rincian Budget vs Realisasi — ${vm.periodeLabelStr}</span><span style="font-size:11px;color:var(--text-300)">Budget dari Rincian Budget trip · ${fl.tripCount} trip</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Kategori</th><th>Budget</th><th>Realisasi</th><th>Sisa</th><th>Serapan</th></tr></thead>
          <tbody>${vm.budgetRows.map(function (b) {
            var ada = b.budget != null; var sisa = ada ? b.budget - b.real : null; var p = ada ? Math.round(b.real / b.budget * 100) : null;
            return h`<tr><td style="color:var(--text-100);font-weight:500">${b.cat}${b.note ? h`<div style="font-size:10px;color:var(--text-300)">${b.note} · tanpa budget di form trip</div>` : ''}</td><td style="${mono};color:${ada ? '' : 'var(--text-300)'}">${ada ? FIN.idr(b.budget) : '—'}</td><td style="${mono};color:${ada && b.real > b.budget ? 'var(--down)' : 'var(--text-100)'}">${FIN.idr(b.real)}</td><td style="${mono};color:${sisa == null ? 'var(--text-300)' : sisa < 0 ? 'var(--down)' : 'var(--up)'}">${sisa == null ? '—' : FIN.idr(sisa)}</td><td style="${mono};color:var(--text-300)">${p == null ? '—' : p + '%'}</td></tr>`;
          })}</tbody>
          <tfoot><tr style="background:var(--bg-overlay)"><td style="font-weight:700;padding:10px 16px">TOTAL</td><td style="${mono};font-weight:700;padding:10px 16px">${FIN.idr(vm.budTotal)}</td><td style="${mono};font-weight:700;padding:10px 16px">${FIN.idr(vm.realTotal)}</td><td style="${mono};font-weight:700;padding:10px 16px">${FIN.idr(vm.budTotal - vm.realTotal)}</td><td style="${mono};font-weight:700;padding:10px 16px">${vm.budTotal ? Math.round(vm.realTotal / vm.budTotal * 100) + '%' : '—'}</td></tr></tfoot>
        </table></div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Tren Biaya 6 Bulan (juta IDR)</div><div class="chart-wrap" style="height:180px"><div data-chart="fl-trend"></div></div></div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Top 5 Kendaraan — TCO (juta IDR)</div><div class="chart-wrap" style="height:180px"><div data-chart="fl-top5"></div></div></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;border-bottom:1px solid var(--border-dim);padding:0 16px">
          ${[['vehicle', 'Per Kendaraan'], ['trip', 'Per Trip']].map(function (tb) {
            var on = vm.tab === tb[0];
            return h`<button type="button" data-action="fleet-tab" data-tab="${tb[0]}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);margin-bottom:-1px">${tb[1]}</button>`;
          })}
          <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${vm.tab === 'trip' ? 'Variance = Budget − (BBM trip + biaya langsung) · Cost per Trip termasuk alokasi kendaraan' : 'TCO = penyusutan + biaya tetap + BBM + pemeliharaan + trip + idle non-BBM + cold-chain'}</span>
        </div>
        <div style="overflow-x:auto">
        ${vm.tab === 'vehicle' ? h`<div class="table-container"><table class="table dtable">
          <thead><tr><th>Plat</th><th>Tipe</th><th>Jarak (km)</th><th>Biaya BBM</th><th>Pemeliharaan</th><th>Trip</th><th>Idle Cost</th><th>Penyusutan</th><th>TCO</th><th>Cost/KM</th><th>Nilai Buku</th></tr></thead>
          <tbody>${vehicleRows.map(function (r) {
            return h`<tr><td><span style="${mono};font-size:11.5px;color:var(--cyan)">${r.plate}</span>${!r.hasCost ? h`<div style="font-size:10px;color:var(--warn)">belum ada data biaya</div>` : ''}</td><td><span class="badge badge-cyan">${r.type}</span></td><td style="${mono}">${Number(r.distance).toLocaleString('id-ID')}</td><td style="${mono}" title="${r.fromSensor ? 'Liter dari sensor/CAN bus' : 'Liter dihitung dari jarak × konsumsi'}">${FIN.idr(r.fuel)}${!r.fromSensor ? h`<span style="font-size:9px;color:var(--text-300)"> · hitungan</span>` : ''}</td><td style="${mono}">${FIN.idr(r.maint)}</td><td style="${mono}">${FIN.idr(r.direct)}</td><td style="${mono}">${r.idleCost == null ? '—' : FIN.idr(r.idleCost)}</td><td style="${mono}">${r.bv ? FIN.idr(r.dep) : '—'}</td><td style="${mono};font-weight:700;color:var(--text-100)">${FIN.idr(r.tco)}</td><td style="${mono}">${r.costPerKm == null ? '—' : FIN.idr(r.costPerKm)}</td><td style="${mono}" title="Indikatif · asumsi beli 1 Januari">${r.bv ? FIN.idr(r.bv.book) : h`<span style="color:var(--warn);font-size:10.5px">lengkapi Fleet Registry</span>`}</td></tr>`;
          })}</tbody>
          <tfoot><tr style="background:var(--bg-overlay)"><td colspan="2" style="font-weight:700;padding:10px 16px">TOTAL</td><td style="${mono};font-weight:700">${Number(fl.totalKm).toLocaleString('id-ID')}</td><td style="${mono};font-weight:700">${FIN.idr(fl.fuel)}</td><td style="${mono};font-weight:700">${FIN.idr(fl.maint)}</td><td style="${mono};font-weight:700">${FIN.idr(fl.direct)}</td><td style="${mono};font-weight:700">${FIN.idr(fl.idleCost)}</td><td style="${mono};font-weight:700">${FIN.idr(fl.rows.reduce(function (n, r) { return n + r.dep; }, 0))}</td><td style="${mono};font-weight:700;color:var(--down)">${FIN.idr(fl.tco)}</td><td style="${mono};font-weight:700">${fl.costPerKm == null ? '—' : FIN.idr(fl.costPerKm)}</td><td style="${mono};font-weight:700">${FIN.idr(fl.investment)}</td></tr></tfoot>
        </table></div>` : h`<div class="table-container"><table class="table dtable">
          <thead><tr><th>Trip ID</th><th>Kendaraan</th><th>Rute</th><th>Tanggal</th><th>Jarak (km)</th><th>Budget</th><th>BBM Trip</th><th>Biaya Langsung</th><th>Alokasi Kendaraan</th><th>Cold-chain</th><th>Cost per Trip</th><th>Variance</th></tr></thead>
          <tbody>
            ${vm.tripRows.length === 0 ? h`<tr><td colspan="12" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada trip di periode ini.</td></tr>` : vm.tripRows.slice(0, 60).map(function (t) {
              return h`<tr><td style="${mono};font-size:11px;color:var(--text-300)">${t.code}</td><td style="${mono};font-size:11.5px;color:var(--cyan)">${t.plate}</td><td style="font-size:12px">${t.route}</td><td style="${mono};font-size:11px;color:var(--text-300)">${String(t.date).slice(0, 10)}</td><td style="${mono}">${t.km}</td><td style="${mono}">${t.budget == null ? h`<span style="color:var(--text-300);font-size:10.5px">budget belum diisi</span>` : FIN.idr(t.budget)}</td><td style="${mono}">${FIN.idr(t.fuelTrip)}</td><td style="${mono}">${FIN.idr(t.direct)}</td><td style="${mono}">${FIN.idr(t.alloc)}</td><td style="${mono};color:${t.exposure ? 'var(--down)' : 'var(--text-300)'}">${t.exposure ? FIN.idr(t.exposure) : '—'}</td><td style="${mono};font-weight:700">${FIN.idr(t.cost)}</td><td style="${mono};font-weight:700;color:${t.variance == null ? 'var(--text-300)' : t.variance < 0 ? 'var(--down)' : 'var(--up)'}">${t.variance == null ? '—' : (t.variance < 0 ? '' : '+') + FIN.idr(t.variance)}${t.variance != null ? h`<div style="font-size:9.5px;font-weight:400">${t.variance < 0 ? 'melebihi budget' : 'hemat'}</div>` : ''}</td></tr>`;
            })}
          </tbody>
        </table></div>`}
        </div>
      </div>
    </div>`;
  }

  // ── IT Ops renderer (Dashboard.jsx body) ──
  var METRIC_LABEL = { device_unreachable: 'Perangkat tidak merespons', cpu_utilization: 'CPU', memory_usage_percent: 'Memori', disk_usage_percent: 'Disk', interface_status: 'Interface', bgp_peer_state: 'BGP peer' };
  function metricText(a) { var lbl = METRIC_LABEL[a.metric] || a.metric || ''; return ((lbl + (a.metric_row ? ' ' + a.metric_row : '') + ' · ' + (a.value != null ? a.value : '')).trim()); }
  function ageText(ts, now) {
    var s = Math.max(0, Math.floor((now - ts) / 1000));
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'j ' + Math.floor(s % 3600 / 60) + 'm';
    return Math.floor(s / 86400) + ' hari ' + Math.floor(s % 86400 / 3600) + 'j';
  }
  var INSIGHT_TYPE = { prediction: 'Prediction', pattern: 'Insight', optimization: 'Insight', correlation: 'Correlation', anomaly: 'Anomaly' };

  function renderItOps(FIN, vm, specs) {
    var ts = vm.ts, cfo = vm.cfo;
    var now = ts.getTime();
    var ageSec = vm.loadedAt ? Math.floor((now - vm.loadedAt) / 1000) : null;
    var stale = vm.failed.length > 0 || (ageSec != null && ageSec > 300);
    var yVals = vm.trendPoints.map(function (p) { return p.avail != null ? p.avail : 100; });
    var yMin = Math.max(0, Math.floor(Math.min.apply(null, yVals.concat([100])) - 1));
    specs.push({ key: 'it-avail', type: 'area', categories: vm.trendPoints.map(function (p) { return p.d; }), legend: false, height: 180, yFormatter: function (v) { return v + '%'; }, series: [{ name: 'Ketersediaan', data: vm.trendPoints.map(function (p) { return p.avail; }), color: '#1E3ABA' }] });
    var ticker = vm.tickerItems;
    var tickHtml = ticker.length ? ticker.concat(ticker).map(function (t) { return h`<span class="ticker-item"><span class="dot ${t.sev}"></span>${t.msg}<span style="color:var(--border-bright)">·</span></span>`; }) : h`<span class="ticker-item" style="color:var(--text-300)">Tidak ada alert aktif</span>`;
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div><h1 class="page-title">Dashboard Operasional</h1><div class="page-sub">Kondisi infrastruktur IT hari ini — ${vm.tenantName || 'PT Lintas Tol Tbk'}</div></div>
        <div style="font-family:var(--font-mono);font-size:12px;color:var(--text-300);text-align:right">
          <div data-clock style="font-size:19px;color:var(--text-100);font-weight:600">${ts.toLocaleTimeString('id-ID')}</div>
          <div>WIB · ${ts.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <div style="margin-top:4px;display:flex;align-items:center;gap:5px;justify-content:flex-end;color:${stale ? 'var(--warn)' : 'var(--text-300)'}">${App.icon('RefreshCw', 11)}${ageSec == null ? 'Memuat data…' : 'Diperbarui ' + ageSec + ' dtk lalu'}${stale ? h`<span title="${vm.failed.join(', ')}"> · Sebagian data tertunda${vm.failed.length ? ': ' + vm.failed.join(', ') : ''}</span>` : ''}</div>
        </div>
      </div>
      <div class="ticker-wrap"><div class="ticker-label"><span class="dot down"></span>LIVE ALERTS</div><div class="ticker-inner">${ticker.length ? h`<div class="ticker-track">${tickHtml}</div>` : tickHtml}</div></div>
      <div style="border:1px solid var(--border-base);border-top:3px solid var(--cyan);border-radius:var(--radius);background:var(--bg-surface);box-shadow:var(--shadow-md);padding:14px;margin-bottom:16px">
        <div style="font-family:var(--font-mono);font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--cyan);margin-bottom:12px">IT Infrastructure</div>
        <div class="g3">
          <div class="kpi c-cyan" data-nav="registry" role="button" tabindex="0" style="box-shadow:none;cursor:pointer"><div class="kpi-label">Total Aset IT</div><div class="kpi-value">${vm.assetStats.total}</div><div class="kpi-sub"><span style="color:var(--up)">${vm.assetStats.active} aktif</span> · <span style="color:var(--down)">${vm.assetStats.down} down</span> · <span style="color:var(--warn)">${vm.assetStats.idle} tidak aktif</span></div>${App.icon('Cpu', 40, { class: 'kpi-icon' })}</div>
          <div class="kpi c-down" data-nav="alert-center" role="button" tabindex="0" style="box-shadow:none;cursor:pointer"><div class="kpi-label">Alert Aktif</div><div class="kpi-value" style="color:var(--down)">${vm.openCount}</div><div class="kpi-sub"><span style="color:var(--down)">${vm.sevCount.critical} Critical</span>&nbsp;·&nbsp;<span style="color:var(--warn)">${vm.sevCount.warning} Warning</span>&nbsp;·&nbsp;<span>${vm.sevCount.info} Info</span></div>${App.icon('AlertTriangle', 40, { class: 'kpi-icon' })}</div>
          <div class="kpi c-up" data-nav="sla-contracts" role="button" tabindex="0" style="box-shadow:none;cursor:pointer"><div class="kpi-label">SLA Keseluruhan</div><div class="kpi-value">${vm.slaOverallPct != null ? vm.slaOverallPct.toFixed(2) + '%' : '—'}</div><div class="kpi-sub">${vm.slaOverallPct == null ? 'Belum ada kontrak siap dihitung · buka Kontrak SLA' : h`Target: ${Number(vm.slaTarget).toFixed(2)}% ${cfo.slaAtRiskCount > 0 ? h`&nbsp;<span style="color:var(--warn)">⚠ ${cfo.slaAtRiskCount} kontrak berisiko</span>` : ''}`}</div>${App.icon('CheckCircle', 40, { class: 'kpi-icon' })}</div>
        </div>
        <div class="g21" style="margin-top:14px">
          <div class="card p-[15px] gap-0">
            <div class="sect-hdr"><span class="sect-lbl">Ketersediaan Jaringan — 7 Hari Terakhir</span><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">avg ${vm.trendAvg == null ? '—' : vm.trendAvg.toFixed(2) + '%'}</span></div>
            <div class="chart-wrap" style="height:180px"><div data-chart="it-avail"></div></div>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">Dari alert "perangkat tidak merespons" per hari · ${(vm.trendPoints[0] && vm.trendPoints[0].n) || 0} aset · Maintenance Window tidak dihitung</div>
          </div>
          <div class="card p-[15px] gap-0" style="background:linear-gradient(135deg, rgba(220,38,38,0.08) 0%, var(--bg-surface) 100%);border-color:rgba(220,38,38,0.2)">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px">${App.icon('TrendingDown', 14, { style: 'color:var(--down)' })}<span class="sect-lbl" style="color:var(--down)">Beban Aset Tidak Aktif</span></div>
            <div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:var(--text-100);line-height:1;margin-bottom:6px">${FIN.idr(cfo.inactiveBurden)}</div>
            <div style="font-size:12px;color:var(--text-300);margin-bottom:14px">${cfo.inactiveCount} aset idle · ≥ ${Number(vm.finSettings.idle_threshold_days)} hari</div>
            <div class="divider" style="margin:10px 0"></div>
            <div style="display:flex;justify-content:space-between;font-size:12px"><span style="color:var(--text-300)">Dampak Downtime (MTD)</span><span class="mono" style="color:var(--warn)">${FIN.idr(cfo.downtimeImpact)}</span></div>
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:7px"><span style="color:var(--text-300)">Eksposur Penalti SLA</span><span class="mono" style="color:var(--down)">${vm.finSlasLen ? FIN.idr(cfo.slaExposure) : 'Kontrak SLA belum diatur'}</span></div>
            <button type="button" class="btn-outline w-full mt-3" data-nav="dashboard-cfo" style="justify-content:center;font-size:12px">Lihat Dashboard Finansial →</button>
          </div>
        </div>
        <div class="g21" style="margin-top:14px">
          <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
            <div style="padding:14px 18px 10px;display:flex;align-items:center;justify-content:space-between"><span class="sect-lbl">Alert Kritis Aktif · ${vm.sevCount.critical}</span><button type="button" class="btn-sm-ghost" data-nav="alert-center" style="font-size:11px">Lihat Semua →</button></div>
            <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
              <thead><tr><th>ID</th><th>Perangkat</th><th>Lokasi</th><th>Metrik</th><th>Durasi</th><th>Status</th><th>Tiket</th><th></th></tr></thead>
              <tbody>
                ${vm.critRows.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--text-300);font-size:12px">Tidak ada alert kritis aktif</td></tr>` : vm.critRows.map(function (a) {
                  return h`<tr><td><span class="mono" style="color:var(--text-300);font-size:11px">${a.code}</span></td><td><span style="color:var(--text-100);font-weight:500">${a.device}</span></td><td><span style="display:flex;align-items:center;gap:4px">${App.icon('MapPin', 11)}${a.site || '—'}</span></td><td><span class="mono" style="font-size:11.5px">${metricText(a)}</span></td><td><span class="mono" style="color:var(--warn);font-size:11px">${a.started_at ? ageText(new Date(a.started_at).getTime(), now) : '—'}</span></td><td>${a.status === 'firing' ? h`<span class="badge badge-critical"><span class="dot down" style="width:5px;height:5px"></span>FIRING</span>` : h`<span class="badge badge-warn">ACK</span>`}</td><td><span class="mono" style="font-size:11px;color:${vm.ticketByAlert[a.code] ? 'var(--cyan)' : 'var(--text-300)'}">${vm.ticketByAlert[a.code] || '—'}</span></td><td><button type="button" class="btn-sm-ghost" data-action="ack-alert" data-id="${a.id}" style="font-size:11px;padding:3px 8px" ${a.status === 'ack' ? 'disabled' : ''}>${a.status === 'ack' ? 'Diakui' : 'Ack'}</button></td></tr>`;
                })}
              </tbody>
            </table></div></div>
          </div>
          <div class="card p-[15px] gap-0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><span class="sect-lbl">Insight AI (preview)</span><span class="badge" style="font-size:9.5px">${App.icon('Sparkles', 10)} AI-generated</span></div>
            ${vm.insights === null ? h`<div style="font-size:12px;color:var(--text-300);line-height:1.6">Insight AI tidak tersedia (Static Mode). Data operasional di halaman ini tetap berjalan.</div>` : vm.topInsights.length === 0 ? h`<div style="font-size:12px;color:var(--text-300)">Belum ada insight untuk periode ini.</div>` : vm.topInsights.map(function (ins, i) {
              return h`<div data-nav="it-analytics" style="padding:9px 0;border-top:${i ? '1px solid var(--border-dim)' : 'none'};cursor:pointer"><div style="display:flex;align-items:center;gap:6px"><span class="dot ${ins.severity === 'critical' ? 'down' : ins.severity === 'warning' ? 'warn' : 'up'}"></span><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${ins.title}</span></div><div style="font-size:11.5px;color:var(--text-200);line-height:1.5;margin-top:3px">${ins.body}</div><div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px">${INSIGHT_TYPE[ins.type] || ins.type} · sumber: AI & Analytics IT · ${String(ins.ts || '').slice(0, 10)}</div></div>`;
            })}
          </div>
        </div>
      </div>
    </div>`;
  }

  // ── Embeds ──
  function barHtml(v, max, color) {
    return h`<div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, v / max * 100)}%;height:100%;background:${color};border-radius:3px"></div></div>`;
  }
  var LOSSES = [['Breakdown', 3.1, 'var(--down)'], ['Setup/Changeover', 1.8, 'var(--warn)'], ['Minor Stop', 1.2, 'var(--warn)'], ['Reduced Speed', 1.0, 'var(--cyan)'], ['Defect/Rework', 0.8, 'var(--down)'], ['Startup Yield', 0.5, 'var(--cyan)']];
  function manufacturingHtml(vm) {
    var oeeCol = function (v) { return v >= 80 ? 'var(--up)' : v >= 65 ? 'var(--warn)' : 'var(--down)'; };
    var kpis = [
      { l: 'OEE — ' + vm.shortName, v: vm.OEE + '%', c: oeeCol(vm.OEE), ic: 'Gauge' },
      { l: 'Unit Aktif', v: vm.activeUnits + ' / ' + vm.leaves.length, c: 'var(--up)', ic: 'Cog' },
      { l: 'Downtime (hari ini)', v: vm.dt.toFixed(1).replace('.', ',') + ' jam', c: 'var(--down)', ic: 'AlertTriangle' },
      { l: 'Micro-stop', v: String(vm.micro), c: 'var(--warn)', ic: 'Factory' },
    ];
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px"><div><h1 class="page-title">Manufacturing · Overview (OEE)</h1><div class="page-sub">Ringkasan OEE, downtime & kondisi plant</div></div></div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${App.icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">OEE per Lokasi (Location Hierarchy)
            <select class="select w-full" data-action-select="mfg-node" style="margin-left:auto;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:4px 8px;font-size:11.5px;color:var(--text-100);cursor:pointer;max-width:220px">
              ${vm.rows.map(function (g) { return h`<option value="${g.id}" ${g.id === vm.sel ? 'selected' : ''}>${'  '.repeat(g.depth)}${g.name}</option>`; })}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:12px;font-size:10.5px;color:var(--text-300)">
            ${vm.path.map(function (p, i) { return h`<span style="display:inline-flex;align-items:center;gap:4px">${i > 0 ? App.icon('ChevronRight', 10) : ''}<span style="color:${i === vm.path.length - 1 ? 'var(--cyan)' : 'var(--text-300)'}">${p.name}</span></span>`; })}
            ${vm.leaves.length > 0 && vm.kids.length > 0 ? h`<span style="margin-left:6px">· agregasi ${vm.leaves.length} unit</span>` : ''}
          </div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:14px"><span style="font-family:var(--font-display);font-size:40px;font-weight:800;color:${oeeCol(vm.OEE)}">${vm.OEE}%</span><span style="font-size:11.5px;color:var(--text-300)">OEE = Availability × Performance × Quality</span></div>
          ${[['Availability', vm.APQ.a, 'var(--up)'], ['Performance', vm.APQ.p, 'var(--cyan)'], ['Quality', vm.APQ.q, 'var(--up)']].map(function (row) {
            return h`<div style="margin-bottom:11px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${row[0]}</span><span style="font-family:var(--font-mono);color:${row[2]};font-weight:600">${row[1]}%</span></div>${barHtml(row[1], 100, row[2])}</div>`;
          })}
          ${vm.kids.length > 0 ? h`<div style="border-top:1px solid var(--border-dim);margin-top:12px;padding-top:10px">
            <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">OEE per ${vm.kidsLabel} — klik untuk drill-down:</div>
            ${vm.kids.map(function (c) { return h`<div data-action="mfg-drill" data-id="${c.id}" style="margin-bottom:9px;cursor:pointer"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200);display:flex;align-items:center;gap:6px">${App.icon('CornerDownRight', 11, { style: 'color:var(--text-300)' })}${c.name}</span><span style="font-family:var(--font-mono);color:${oeeCol(c.v)};font-weight:600">${c.v}%</span></div>${barHtml(c.v, 100, oeeCol(c.v))}</div>`; })}
          </div>` : ''}
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Six Big Losses (jam · ${vm.shortName})</div>
          ${LOSSES.map(function (row) { var vv = row[1] * vm.lossMul; return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${row[0]}</span><span style="font-family:var(--font-mono);color:${row[2]}">${vv.toFixed(1)}j</span></div>${barHtml(vv, 3.5, row[2])}</div>`; })}
        </div>
      </div>
    </div>`;
  }

  function healthcareHtml(vm) {
    var tone = function (v) { return v >= 80 ? 'var(--up)' : v >= 60 ? 'var(--warn)' : 'var(--down)'; };
    var kpis = [
      { l: 'Total Aset Medis', v: String(vm.total), c: 'var(--text-100)', ic: 'Boxes' },
      { l: 'Ready', v: String(vm.counts.READY || 0), c: 'var(--up)', ic: 'HeartPulse' },
      { l: 'Tunggu Kalibrasi', v: String(vm.counts.WAITING_CALIBRATION || 0), c: 'var(--warn)', ic: 'AlertTriangle' },
      { l: 'Cold-chain Excursion', v: String(vm.excursionCount), c: vm.excursionCount ? 'var(--down)' : 'var(--up)', ic: 'Thermometer' },
    ];
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px"><div><h1 class="page-title">Healthcare · Overview</h1><div class="page-sub">Readiness alat medis & health score</div></div></div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${App.icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Distribusi Readiness Alat</div>
          ${vm.RDIST.map(function (row) {
            var pct = vm.total ? Math.round(row[1] / vm.total * 100) : 0;
            return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${row[0]}</span><span style="font-family:var(--font-mono);color:${row[2]}">${row[1]} · ${pct}%</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${row[2]};border-radius:3px"></div></div></div>`;
          })}
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3">Health Score Portofolio</div>
          <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:14px"><span style="font-family:var(--font-display);font-size:40px;font-weight:800;color:${tone(vm.portfolio)}">${vm.portfolio}</span><span style="font-size:11.5px;color:var(--text-300)">rata-rata sementara; formula Health Score menunggu keputusan Estrada</span></div>
          ${vm.comps.map(function (row) { var c = tone(row[1]); return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${row[0]}</span><span style="font-family:var(--font-mono);color:${c};font-weight:600">${row[1]}</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${row[1]}%;height:100%;background:${c};border-radius:3px"></div></div></div>`; })}
          <div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:8px;line-height:1.45">Sumber: checklist, Kalibrasi & PM, device health dari connector, dan sensor cold chain.</div>
        </div>
      </div>
    </div>`;
  }

  var BLD_ENERGY_TOTAL = 1842; // 1120+312+148+262 from BldEnergy.jsx BLDENERGY
  function buildingHtml(vm) {
    var kpis = [
      { l: 'Sistem Gedung', v: String(vm.systems.length), c: 'var(--text-100)', ic: 'Building2', nav: 'bld-bms' },
      { l: 'Health Rata-rata', v: vm.avg == null ? 'N/A' : String(vm.avg), c: vm.avg == null ? 'var(--text-300)' : vm.avg >= 70 ? 'var(--up)' : 'var(--warn)', ic: 'HeartPulse', nav: 'bld-finance' },
      { l: 'Elevator Fault', v: String(vm.liftFault), c: vm.liftFault ? 'var(--down)' : 'var(--up)', ic: 'Gauge', nav: 'bld-bms' },
      { l: 'PM Terlambat', v: String(vm.pmLate), c: vm.pmLate ? 'var(--down)' : 'var(--up)', ic: 'CalendarClock', nav: 'bld-maintenance' },
      { l: 'Zona Vacant', v: String(vm.vacant), c: vm.vacant ? 'var(--warn)' : 'var(--up)', ic: 'Layers', nav: 'bld-spaces' },
      { l: 'Energi Hari Ini', v: BLD_ENERGY_TOTAL.toLocaleString('id-ID') + ' kWh', c: 'var(--warn)', ic: 'Zap', nav: 'bld-energy' },
    ];
    return h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px"><div><h1 class="page-title">Building · Overview</h1><div class="page-sub">Kesehatan sistem gedung & skor</div></div></div>
      <div class="g4 mb-4" style="grid-template-columns:repeat(auto-fit, minmax(160px, 1fr))">
        ${kpis.map(function (k) { return h`<div class="kpi" data-nav="${k.nav}" role="button" tabindex="0" style="cursor:pointer"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c};font-size:${String(k.v).length > 6 ? '17px' : ''}">${k.v}</div>${App.icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}
      </div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3">Kesehatan & Skor Sistem Gedung</div>
        ${vm.scored.length === 0 ? h`<div style="font-size:12px;color:var(--text-300)">Belum ada sistem di System Registry.</div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
          ${vm.scored.map(function (x) {
            return h`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)"><span style="font-family:var(--font-mono);color:var(--cyan)">${x.s.code}</span> · ${x.s.type} <span style="color:var(--text-300);font-size:10.5px">${x.h.worst ? '— terlemah: ' + x.h.worst : ''}</span></span><span style="font-family:var(--font-mono);color:${vm.BAND_C[x.h.band]};font-weight:600">${x.h.score != null ? x.h.score : 'N/A'} · ${x.h.band}</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${x.h.score != null ? x.h.score : 0}%;height:100%;background:${vm.BAND_C[x.h.band]};border-radius:3px"></div></div></div>`;
          })}
        </div>
        <div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:4px">Sumber: System Registry — kondisi inspeksi (35%), kegagalan 12 bln dari Work Order (25%), usia vs umur desain (20%), jam operasi vs rated (20%). Rincian faktor di Finansial & Rekomendasi → Health & Replacement Priority.</div>
      </div>
    </div>`;
  }

  window.DashboardShared = {
    MODULES: MODULES, CFO_RICH: CFO_RICH, hcCfoData: hcCfoData, jt: jt, trend: trend,
    hexFor: hexFor, destroyAll: destroyAll, mountCharts: mountCharts,
    qBadge: qBadge, worstQ: worstQ, moduleTabsHtml: moduleTabsHtml,
    viewHtml: viewHtml, cfoViewHtml: cfoViewHtml,
    fleetOpsData: fleetOpsData, rangeButtonsHtml: rangeButtonsHtml, RANGES: RANGES,
    periodeSelectHtml: periodeSelectHtml, slaDetailBody: slaDetailBody,
    renderItFinance: renderItFinance, renderFleetFinance: renderFleetFinance,
    renderItOps: renderItOps, metricText: metricText, ageText: ageText,
    manufacturingHtml: manufacturingHtml, healthcareHtml: healthcareHtml, buildingHtml: buildingHtml,
    BLD_ENERGY_TOTAL: BLD_ENERGY_TOTAL,
  };
})();
