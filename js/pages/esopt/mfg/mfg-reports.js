// Manufacturing · Reports — port of HEAD:src/screens/MfgReports.jsx (static catalog, as in React).
// No libs.
App.page('mfg-reports', function (el, ctx) {
  var h = App.h, icon = App.icon;
  var REPORTS = [
    { key: 'produksi', title: 'Laporan Produksi', desc: 'Output, throughput, target vs actual per line/shift/PO.', ic: 'BarChart3', last: '28 Jul 06:00' },
    { key: 'oee', title: 'Laporan OEE', desc: 'Availability × Performance × Quality per plant/line/mesin.', ic: 'Gauge', last: '28 Jul 06:00' },
    { key: 'downtime', title: 'Laporan Downtime', desc: 'Six Big Losses, Pareto downtime, micro-stop, MTBF/MTTR.', ic: 'AlertTriangle', last: '28 Jul 06:00' },
    { key: 'maintenance', title: 'Laporan Maintenance', desc: 'PM/CBM, work order, spare parts, reliability.', ic: 'Wrench', last: '27 Jul 23:00' },
    { key: 'quality', title: 'Laporan Quality', desc: 'Good/reject/rework, FPY, defect Pareto per produk.', ic: 'CheckCircle', last: '28 Jul 06:00' },
    { key: 'energi', title: 'Laporan Energi', desc: 'Konsumsi & intensitas kWh/unit per line.', ic: 'Zap', last: '28 Jul 06:00' },
    { key: 'biaya', title: 'Laporan Biaya', desc: 'Manufacturing cost, downtime loss, cost/unit.', ic: 'DollarSign', last: '27 Jul 23:00' },
    { key: 'manajemen', title: 'Ringkasan Manajemen', desc: 'KPI gabungan untuk manajemen (eksekutif).', ic: 'FileText', last: '28 Jul 06:00' }
  ];
  var PERIODS = ['Hari Ini', 'Minggu Ini', 'Bulan Ini', 'Custom'];
  var st = { period: 2 };
  function render() {
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Reports</h1><div class="page-sub">Katalog laporan produksi, OEE, downtime, maintenance, quality, energi &amp; biaya</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-300)">Periode:</span>
        ${PERIODS.map(function (p, i) {
          var on = st.period === i;
          return h`<button type="button" data-action="rep-period" data-idx="${i}" class="badge ${on ? 'badge-cyan' : ''}" style="font-size:11px;padding:4px 12px;cursor:pointer;background:transparent;${on ? '' : 'border:1px solid var(--border-base);color:var(--text-300);'}">${p}</button>`;
        })}
        <span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-style:italic">Laporan WAJIB mengecualikan data financial pada peran tanpa izin finansial.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(300px, 1fr));gap:14px">
        ${REPORTS.map(function (r) {
          return h`<div class="card p-[15px] gap-0" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;gap:10px"><div style="width:34px;height:34px;border-radius:8px;background:var(--bg-overlay);border:1px solid var(--border-dim);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon(r.ic, 16, { style: 'color:var(--cyan)' })}</div><div style="flex:1"><div style="font-size:13px;font-weight:600;color:var(--text-100)">${r.title}</div><div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">Terakhir: ${r.last}</div></div></div>
            <div style="font-size:11.5px;color:var(--text-300);line-height:1.5;flex:1">${r.desc}</div>
            <div style="display:flex;gap:8px;border-top:1px solid var(--border-dim);padding-top:10px"><button type="button" class="btn-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} PDF</button><button type="button" class="btn-ghost" style="font-size:11px;display:flex;align-items:center;gap:5px">${icon('Download', 12)} Excel</button><button type="button" class="btn" style="font-size:11px;margin-left:auto">Generate</button></div>
          </div>`;
        })}
      </div></div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action="rep-period"]') : null;
    if (t) { st.period = Number(t.getAttribute('data-idx')); render(); }
  }
  el.addEventListener('click', onClick);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); };
});
