// Healthcare · Reports — port of HEAD:src/screens/HcReports.jsx. Static catalogue, no libs.
App.page('hc-reports', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var REPORTS = [
    { key: 'aset', title: 'Aset & Readiness', desc: 'Inventaris alat medis, status readiness, distribusi per ward.', ic: 'HeartPulse', last: '28 Jul 06:00' },
    { key: 'utilisasi', title: 'Utilisasi Alat', desc: 'Pemakaian alat per ward/periode, idle vs aktif.', ic: 'Activity', last: '28 Jul 06:00' },
    { key: 'kalibrasi', title: 'Kalibrasi & PM', desc: 'Jadwal & kepatuhan kalibrasi, preventive maintenance.', ic: 'CalendarClock', last: '28 Jul 06:00' },
    { key: 'maintenance', title: 'Maintenance & Reliability', desc: 'Work order, MTBF/MTTR, downtime alat.', ic: 'Wrench', last: '27 Jul 23:00' },
    { key: 'coldchain', title: 'Cold-Chain & Excursion', desc: 'Suhu cold-chain, excursion, kepatuhan rantai dingin.', ic: 'Thermometer', last: '28 Jul 06:00' },
    { key: 'biaya', title: 'Biaya & Lifecycle', desc: 'Biaya kepemilikan, capital plan, replacement.', ic: 'DollarSign', last: '27 Jul 23:00' },
    { key: 'manajemen', title: 'Ringkasan Manajemen', desc: 'KPI gabungan untuk manajemen RS (eksekutif).', ic: 'FileText', last: '28 Jul 06:00' }
  ];
  var PERIODS = ['Hari Ini', 'Minggu Ini', 'Bulan Ini', 'Custom'];
  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div><h1 class="page-title">Healthcare · Reports</h1><div class="page-sub">Katalog laporan aset, utilisasi, kalibrasi, maintenance, cold-chain &amp; biaya</div></div>
    </div>
    <div class="card p-[15px] gap-0" style="margin-bottom:16px;border-left:3px solid var(--warn);font-size:11.5px;color:var(--text-200)">Katalog laporan. Pembuatan laporan belum berfungsi di prototype; sumbernya registry, Kalibrasi &amp; PM, Biaya, dan cold chain.</div>
    <div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <span style="font-size:12px;color:var(--text-300)">Periode:</span>
      ${PERIODS.map(function (p, i) { return h`<span class="badge ${i === 2 ? 'badge-cyan' : ''}" style="font-size:11px;padding:4px 12px;cursor:pointer;${i === 2 ? '' : 'border:1px solid var(--border-base);color:var(--text-300)' }">${p}</span>`; })}
      <span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-style:italic">Laporan WAJIB mengecualikan data financial pada peran tanpa izin finansial.</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(300px, 1fr));gap:14px">
      ${REPORTS.map(function (r) {
        return h`<div class="card p-[15px] gap-0" style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;gap:10px">
            <div style="width:34px;height:34px;border-radius:8px;background:var(--bg-overlay);border:1px solid var(--border-dim);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon(r.ic, 16, { style: 'color:var(--cyan)' })}</div>
            <div style="flex:1">
              <div style="font-size:13px;font-weight:600;color:var(--text-100)">${r.title}</div>
              <div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">Terakhir: ${r.last}</div>
            </div>
          </div>
          <div style="font-size:11.5px;color:var(--text-300);line-height:1.5;flex:1">${r.desc}</div>
          <div style="display:flex;gap:8px;border-top:1px solid var(--border-dim);padding-top:10px">
            <button type="button" class="btn-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} PDF</button>
            <button type="button" class="btn-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} Excel</button>
            <button type="button" class="btn" style="font-size:11px;margin-left:auto">Generate</button>
          </div>
        </div>`;
      })}
    </div>
  </div>`);
  return function () {};
});
