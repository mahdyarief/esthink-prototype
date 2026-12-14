// Building · Reports — port of HEAD:src/screens/BldReports.jsx.
// Libs: lib/bldOps.js (Spaces, timeUsage, hourLabel, loadOpHours, opHoursLabel).
// SearchSelect (room picker) -> native select with zone label + building/floor/
// sensor sub text in the option. Report buttons have no handler in React; kept inert.
App.page('bld-reports', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS;
  try {
    OPS = await App.lib('lib/bldOps.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var REPORTS = [
    { key: 'energi', title: 'Laporan Energi', desc: 'Konsumsi & intensitas per sistem, beban puncak, tren.', ic: 'Zap', last: '28 Jul 06:00' },
    { key: 'kenyamanan', title: 'HVAC & Kenyamanan', desc: 'Suhu/RH per zona, deviasi setpoint, IAQ (CO₂/PM2.5).', ic: 'Wind', last: '28 Jul 06:00' },
    { key: 'elevator', title: 'Elevator & Escalator', desc: 'Ketersediaan, trip, fault, sertifikasi.', ic: 'Gauge', last: '28 Jul 06:00' },
    { key: 'maintenance', title: 'Maintenance', desc: 'PM, work order, downtime sistem gedung.', ic: 'Wrench', last: '27 Jul 23:00' },
    { key: 'compliance', title: 'Compliance & Sertifikasi', desc: 'Sertifikat lift, riksa uji, proteksi kebakaran, izin.', ic: 'Shield', last: '27 Jul 23:00' },
    { key: 'occupancy', title: 'Occupancy & Space', desc: 'Utilisasi ruang, okupansi per zona/lantai.', ic: 'Building2', last: '28 Jul 06:00' },
    { key: 'biaya', title: 'Laporan Biaya', desc: 'Biaya operasional gedung, energi, maintenance.', ic: 'BarChart3', last: '27 Jul 23:00' },
    { key: 'manajemen', title: 'Ringkasan Manajemen', desc: 'KPI gabungan untuk manajemen properti (eksekutif).', ic: 'FileText', last: '28 Jul 06:00' },
  ];
  var PERIODS = ['Hari Ini', 'Minggu Ini', 'Bulan Ini', 'Custom'];
  var PURPLE = '#a855f7';
  function id1(n) { return String(n).replace('.', ','); }
  function fmtDay(d) { return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); }

  var hours = OPS.loadOpHours(tenantId);
  var rows = OPS.Spaces.load(tenantId).map(function (r) { return { r: r, t: OPS.timeUsage(r, tenantId, hours) }; })
    .filter(function (x) { return x.t; })
    .sort(function (a, b) { return b.t.hoursDay - a.t.hoursDay; });
  var st = { sel: '' };
  var disposed = false;

  function render() {
    if (disposed) return;
    var cur = null;
    rows.forEach(function (x) { if (!cur && x.r.nodeId === st.sel) cur = x; });
    if (!cur) cur = rows[0] || null;

    var timeUtil = '';
    if (!rows.length) {
      timeUtil = h`<div style="padding:24px;text-align:center;font-size:12px;color:var(--text-300)">Belum ada ruang dengan sensor okupansi. Atur sumber utilisasi ruang di Gedung & Ruang.</div>`;
    } else {
      var r = cur.r, t = cur.t;
      var maxD = Math.max.apply(null, t.days.map(function (d) { return d.hours; }).concat([1]));
      var maxH = Math.max.apply(null, t.hourly.concat([0]));
      var idle = t.days.filter(function (d) { return d.hours < 0.5; }).length;
      var busiest = t.days.reduce(function (a, d) { return d.hours > a.hours ? d : a; }, t.days[0]);
      var cardS = 'background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 14px';
      var lblS = 'font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:0.4px;font-weight:600';
      function val(txt, color) { return h`<div style="font-family:var(--font-mono);font-size:18px;font-weight:700;color:${color || 'var(--text-100)'};margin-top:2px">${txt}</div>`; }
      timeUtil = h`<div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(170px, 1fr));gap:10px;margin-bottom:14px">
          <div style="${cardS};border-left:3px solid ${PURPLE}"><div style="${lblS}">Rata-rata terpakai</div>${val(id1(t.hoursDay) + ' jam / hari')}<div style="font-size:10.5px;color:var(--text-300)">÷ 24 jam = ${id1(t.pct)}%</div></div>
          <div style="${cardS}"><div style="${lblS}">Paling sering dipakai</div>${val(OPS.hourLabel(t.peakHour))}<div style="font-size:10.5px;color:var(--text-300)">jam dengan pemakaian terbanyak</div></div>
          <div style="${cardS}"><div style="${lblS}">Hari tersibuk</div>${val(fmtDay(busiest.date))}<div style="font-size:10.5px;color:var(--text-300)">${id1(busiest.hours)} jam terpakai</div></div>
          <div style="${cardS}"><div style="${lblS}">Hari nyaris tidak dipakai</div>${val(idle + ' dari 30', idle > 15 ? 'var(--warn)' : 'var(--text-100)')}<div style="font-size:10.5px;color:var(--text-300)">terpakai kurang dari 30 menit</div></div>
          <div style="${cardS}"><div style="${lblS}">Di luar jam operasional</div>${val(id1(t.outsideOp) + ' jam / hari')}<div style="font-size:10.5px;color:var(--text-300)">jam operasional ${OPS.opHoursLabel(t.op)}</div></div>
        </div>
        <div style="font-size:12px;font-weight:600;color:var(--text-100);margin-bottom:6px">Jam terpakai per hari — ${r.zone}</div>
        <div style="display:flex;align-items:flex-end;gap:3px;height:120px;border-bottom:1px solid var(--border-base)" aria-label="Jam terpakai per hari selama 30 hari">${t.days.map(function (d) {
          return h`<div title="${fmtDay(d.date)} · ${id1(d.hours)} jam dari 24 jam${d.open ? '' : ' · hari tutup'}" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%"><div style="height:${Math.max(2, 100 * d.hours / maxD)}%;background:${d.open ? PURPLE : 'var(--border-base)'};border-radius:2px 2px 0 0"></div></div>`;
        })}</div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px"><span>${fmtDay(t.days[0].date)}</span><span>${fmtDay(t.days[14].date)}</span><span>${fmtDay(t.days[29].date)}</span></div>
        <div style="font-size:10.5px;color:var(--text-300);margin:4px 0 16px"><span style="display:inline-block;width:8px;height:8px;background:${PURPLE};border-radius:2px;margin-right:4px"></span>hari buka <span style="display:inline-block;width:8px;height:8px;background:var(--border-base);border-radius:2px;margin:0 4px 0 12px"></span>hari tutup · tertinggi ${id1(maxD)} jam</div>
        <div style="font-size:12px;font-weight:600;color:var(--text-100);margin-bottom:6px">Jam yang paling sering dipakai</div>
        <div style="display:flex;align-items:flex-end;gap:3px;height:80px;border-bottom:1px solid var(--border-base)" aria-label="Pemakaian per jam">${t.hourly.map(function (v, hh) {
          return h`<div title="${OPS.hourLabel(hh)} · rata-rata ${Math.round(v * 60)} menit per hari" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%"><div style="height:${Math.max(2, 100 * v / maxH)}%;background:${hh === t.peakHour ? PURPLE : '#d8b4fe'};border-radius:2px 2px 0 0"></div></div>`;
        })}</div>
        <div style="display:flex;font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:3px">${t.hourly.map(function (_, hh) { return h`<span style="flex:1;text-align:center">${hh % 3 === 0 ? String(hh).padStart(2, '0') : ''}</span>`; })}</div>
        <div style="font-size:12px;font-weight:600;color:var(--text-100);margin:18px 0 6px">Perbandingan ruang bersensor okupansi</div>
        <div style="display:grid;gap:6px">${rows.map(function (x) {
          return h`<div data-action="rep-room" data-id="${x.r.nodeId}" style="display:grid;grid-template-columns:minmax(160px, 1.2fr) 2fr 150px 120px;gap:10px;align-items:center;font-size:12px;cursor:pointer;padding:6px 10px;border-radius:6px;background:${x.r.nodeId === cur.r.nodeId ? 'var(--bg-overlay)' : 'transparent'}"><span style="color:var(--text-100);font-weight:500">${x.r.zone}<span style="display:block;font-size:10px;color:var(--text-300);font-weight:400">${x.r.building} · ${x.r.floor}</span></span><div style="height:8px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:4px;overflow:hidden"><div style="width:${Math.min(100, x.t.pct)}%;height:100%;background:${PURPLE}"></div></div><span style="font-family:var(--font-mono);text-align:right">${id1(x.t.hoursDay)} jam/hari · ${id1(x.t.pct)}%</span><span style="font-family:var(--font-mono);color:var(--text-300);text-align:right">${OPS.hourLabel(x.t.peakHour)}</span></div>`;
        })}</div>
      </div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Reports</h1><div class="page-sub">Katalog laporan energi, kenyamanan, elevator, maintenance, compliance & occupancy</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-300)">Periode:</span>
        ${PERIODS.map(function (p, i) {
          var on = i === 2;
          return h`<span class="badge ${on ? 'badge-cyan' : ''}" style="font-size:11px;padding:4px 12px;cursor:pointer;${on ? '' : 'border:1px solid var(--border-base);color:var(--text-300);'}">${p}</span>`;
        })}
        <span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-style:italic">Laporan WAJIB mengecualikan data financial pada peran tanpa izin finansial.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(300px, 1fr));gap:14px">
        ${REPORTS.map(function (r) {
          return h`<div class="card p-[15px] gap-0" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;gap:10px">
              <div style="width:34px;height:34px;border-radius:8px;background:var(--bg-overlay);border:1px solid var(--border-dim);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon(r.ic, 16, { style: 'color:var(--cyan)' })}</div>
              <div style="flex:1"><div style="font-size:13px;font-weight:600;color:var(--text-100)">${r.title}</div><div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">Terakhir: ${r.last}</div></div>
            </div>
            <div style="font-size:11.5px;color:var(--text-300);line-height:1.5;flex:1">${r.desc}</div>
            <div style="display:flex;gap:8px;border-top:1px solid var(--border-dim);padding-top:10px">
              <button type="button" class="btn-sm-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} PDF</button>
              <button type="button" class="btn-sm-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} Excel</button>
              <button type="button" class="btn" style="font-size:11px;margin-left:auto">Generate</button>
            </div>
          </div>`;
        })}
      </div>
      <div class="card p-[15px] gap-0" style="margin-top:16px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px">
          ${icon('Timer', 15, { style: 'color:' + PURPLE })}
          <span class="sect-lbl">Utilisasi Waktu Ruang · 30 hari terakhir</span>
          ${rows.length > 0 && cur ? h`<div style="margin-left:auto;min-width:280px"><select class="select" aria-label="Pilih ruang" data-rep-room-select style="width:100%">${rows.map(function (x) { return h`<option value="${x.r.nodeId}"${x.r.nodeId === cur.r.nodeId ? ' selected' : ''}>${x.r.zone} — ${x.r.building} · ${x.r.floor} · ${x.r.sensor}</option>`; })}</select></div>` : ''}
        </div>
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:12px;line-height:1.5">Berapa jam ruang terpakai per hari dan jam berapa paling sering dipakai, dari sensor okupansi (ada/tidak ada orang). Pembagi tetap 24 jam per hari. Ruang dengan sensor people counting memakai utilisasi kapasitas dan tidak masuk analisis ini.</div>
        ${timeUtil}
      </div>
    </div>`);
  }

  function onClick(e) {
    var room = e.target.closest ? e.target.closest('[data-action="rep-room"]') : null;
    if (room) { st.sel = room.getAttribute('data-id'); render(); }
  }
  function onChange(e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-rep-room-select')) { st.sel = e.target.value; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();
  return function cleanup() {
    disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
