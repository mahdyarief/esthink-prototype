// CFO Executive — port of CFOExecutive.jsx.
App.page('cfo-exec', async function (el, ctx) {
  var h = App.h;
  var FIN, API, XLSX, PER, CS;
  try {
    FIN = await App.lib('lib/finance.js'); API = await App.lib('lib/api.js'); XLSX = await App.lib('lib/xlsx.js');
    PER = await App.lib('lib/periode.js'); CS = await App.lib('lib/cfoSummary.js');
  } catch (e) { el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`); return function () {}; }

  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function lastMonths(ym, n, en) {
    var out = [], y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(y, m - 1 - i, 1), mm = String(d.getMonth() + 1).padStart(2, '0');
      out.push({ ym: d.getFullYear() + '-' + mm, label: (en ? MONTHS_EN : BULAN)[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2), month: d.getFullYear() + '-' + mm });
    }
    return out;
  }
  function toJt(v) { return +(v / 1e6).toFixed(2); }
  var Q_EN = {}; Q_EN[FIN.QUALITY.FULL] = 'Complete'; Q_EN[FIN.QUALITY.PARTIAL] = 'Partial'; Q_EN[FIN.QUALITY.NONE] = 'Insufficient';
  function qLabel(q, en) { return en ? (Q_EN[q] || q) : q; }
  function qBadge(q, why, en) {
    var cls = q === FIN.QUALITY.FULL ? 'badge-up' : q === FIN.QUALITY.PARTIAL ? 'badge-warn' : 'badge-unknown';
    return h`<span class="badge ${cls}" title="${why || qLabel(q, en)}" style="font-size:9px;padding:1px 6px;margin-left:6px;vertical-align:middle;cursor:${why ? 'help' : 'default'}">${qLabel(q, en)}</span>`;
  }

  var DOMAIN_UI = {
    it: { label: 'IT Infrastructure', short: 'IT', icon: 'Server', color: 'var(--cyan)', fill: '#06B6D4', hubTab: 'IT Infrastructure' },
    fleet: { label: 'Fleet & Vehicle', short: 'Fleet', icon: 'Truck', color: 'var(--warn)', fill: '#F59E0B', hubTab: 'Fleet & Vehicle' },
  };
  var PENDING = [
    { menu: 'manufacturing', label: 'Manufacturing', icon: 'Factory' },
    { menu: 'healthcare', label: 'Healthcare', icon: 'HeartPulse' },
    { menu: 'building', label: 'Building', icon: 'Building2' },
  ];

  var st = { disposed: false, charts: new Set(), periode: PER.getPeriode() };
  var inp = null, sla = null, loadedAt = null;
  var entitled = (ctx.state && ctx.state.entitled) || null;
  function licensed(menu) { return !entitled || entitled.has(menu); }

  function hexFor(v) {
    if (!v || v.indexOf('var(') !== 0) return v;
    var name = v.slice(4, -1).trim();
    try { var g = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); if (g) return g; } catch (e) {}
    var fb = { '--cyan': '#1e3aba', '--warn': '#f59e0b' };
    return fb[name] || v;
  }
  function destroyAll() { st.charts.forEach(function (d) { try { d(); } catch (e) {} }); st.charts.clear(); }

  function compute() {
    var en = false;
    try { en = (ctx.state && ctx.state.lang) === 'EN'; } catch (e) {}
    var ex = CS.computeExecutive(inp, st.periode, sla, en ? 'EN' : 'ID');
    var domains = (ex.domains || []).filter(function (d) { return licensed(d.key); }).map(function (d) { return Object.assign({}, d, DOMAIN_UI[d.key] || {}); });
    var pending = entitled ? PENDING.filter(function (p) { return entitled.has(p.menu); }) : [];
    var months6 = lastMonths(st.periode, 6, en);
    var mkey = st.periode;
    var trend = months6.map(function (m) {
      var x = m.ym === mkey ? ex : CS.computeExecutive(inp, m.ym, null, en ? 'EN' : 'ID');
      var locked = m.ym === mkey ? ex.locked : true;
      var row = { m: m.ym, label: m.label, locked: locked, total: x.tfe };
      (x.domains || []).forEach(function (d) { var ui = DOMAIN_UI[d.key]; if (ui && licensed(d.key)) row[ui.short] = toJt(d.sunk + d.opp); });
      return row;
    });
    return { en: en, ex: ex, domains: domains, pending: pending, trend: trend, months6: months6, exAll: ex };
  }

  function audit(action) {
    try {
      var en = (ctx.state && ctx.state.lang) === 'EN';
      var perLabel = PER.asOfPeriod(st.periode).toLocaleDateString(en ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric' });
      var locked = CS.computeExecutive(inp, st.periode, sla, en ? 'EN' : 'ID').locked;
      API.AuditLogs.create(ctx.tenantId, { action: action, object_id: 'CFO Dashboard', detail: (en ? 'Period ' : 'Periode ') + perLabel + (locked ? (en ? ' (locked)' : ' (terkunci)') : (en ? ' (open)' : ' (terbuka)')), ts: new Date().toISOString(), actor_user: ((ctx.state && ctx.state.auth && ctx.state.auth.name) || '—') }).catch(function () {});
    } catch (e) {}
  }

  function exportExcel() {
    audit('Export Excel CFO Dashboard');
    var C = compute(), ex = C.ex, domains = C.domains, en = C.en;
    var t = function (id, e) { return en ? e : id; };
    var sunk = domains.reduce(function (a, d) { return a + d.sunk; }, 0);
    var opp = domains.reduce(function (a, d) { return a + d.opp; }, 0);
    var tco = domains.reduce(function (a, d) { return a + d.tco; }, 0);
    var hidden = domains.reduce(function (a, d) { return a + d.hidden; }, 0);
    var bytes = XLSX.buildWorkbook([
      { sheetName: t('Ringkasan', 'Summary'), labelCol: true, filter: false,
        columns: [{ key: 'k', label: t('Angka', 'Figure'), width: 30 }, { key: 'v', label: t('Nilai (Rp)', 'Value (Rp)'), width: 20, type: 'number' }],
        rows: [
          { k: 'Total Financial Exposure', v: sunk + opp }, { k: 'Sunk Cost', v: sunk }, { k: 'Opportunity Cost', v: opp },
          { k: 'Total TCO', v: tco }, { k: t('Hidden Cost (tidak dijumlahkan ke headline)', 'Hidden Cost (not added to headline)'), v: hidden },
        ] },
      { sheetName: t('Per Domain', 'By Domain'),
        columns: [{ key: 'd', label: 'Domain', width: 20 }, { key: 's', label: 'Sunk', width: 16, type: 'number' }, { key: 'o', label: 'Opportunity', width: 16, type: 'number' },
          { key: 'e', label: 'Exposure', width: 16, type: 'number' }, { key: 't', label: 'TCO', width: 16, type: 'number' }, { key: 'h', label: 'Hidden Cost', width: 16, type: 'number' },
          { key: 'r', label: t('Risiko lain', 'Other risks'), width: 40 }, { key: 'q', label: t('Kualitas', 'Data quality'), width: 14 }],
        rows: domains.map(function (d) { return { d: d.label, s: d.sunk, o: d.opp, e: d.sunk + d.opp, t: d.tco, h: d.hidden, r: d.risk, q: qLabel(d.q, en) }; }) },
      { sheetName: t('Sumber Exposure', 'Exposure Sources'),
        columns: [{ key: 'n', label: t('Aset / Kendaraan', 'Asset / Vehicle'), width: 22 }, { key: 'd', label: 'Domain', width: 8 }, { key: 'k', label: t('Penyebab', 'Cause'), width: 34 },
          { key: 'a', label: 'Exposure', width: 16, type: 'number' }, { key: 'r', label: t('Rincian', 'Breakdown'), width: 50 }],
        rows: (ex.sources || []).map(function (s) { return { n: s.name, d: s.domain, k: s.kind, a: s.amt, r: s.rinci }; }) },
    ]);
    var a = document.createElement('a');
    var url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.href = url; a.download = 'cfo-dashboard-' + st.periode + '.xlsx';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  }

  function render() {
    if (st.disposed) return;
    destroyAll();
    if (!inp) {
      var en0 = (ctx.state && ctx.state.lang) === 'EN';
      el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${en0 ? 'Loading executive summary…' : 'Memuat ringkasan eksekutif…'}</div>`);
      return;
    }
    var C = compute(), ex = C.ex, domains = C.domains, en = C.en;
    function t(id, enText) { return en ? enText : id; }
    function money(n) { return en ? 'Rp ' + Number(n).toLocaleString('en-US') : FIN.idr(n); }
    function jtOf(n) { if (en) return 'Rp ' + (n / 1e6).toFixed(1) + 'M'; return 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' jt'; }
    function tglOf(d) { return d.toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
    var perLabel = PER.asOfPeriod(st.periode).toLocaleDateString(en ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric' });
    var asOfTxt = PER.asOfPeriod(st.periode).toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    var locked = ex.locked;
    var sunk = domains.reduce(function (a, d) { return a + d.sunk; }, 0);
    var opp = domains.reduce(function (a, d) { return a + d.opp; }, 0);
    var tfe = sunk + opp;
    var tco = domains.reduce(function (a, d) { return a + d.tco; }, 0);
    var hidden = domains.reduce(function (a, d) { return a + d.hidden; }, 0);
    var q = CS.qualityOf(domains.map(function (d) { return d.q; }));
    var qWhy = domains.map(function (d) { return d.why; }).filter(Boolean).join(' · ');
    var sources = (ex.sources || []).filter(function (s) { return licensed(s.domain === 'IT' ? 'it' : 'fleet'); });
    var top5 = sources.slice(0, 5);
    var rest = sources.slice(5);
    var topSum = top5.reduce(function (a, s) { return a + (s.amt || 0); }, 0);
    var restSum = rest.reduce(function (a, s) { return a + (s.amt || 0); }, 0);
    var tanpaAset = tfe - topSum - restSum;
    var comp = domains.map(function (d) { return { short: d.short, sunk: +(d.sunk / 1e6).toFixed(2), opp: +(d.opp / 1e6).toFixed(2) }; });
    var specs = [
      { key: 'cx-comp', type: 'bar', horizontal: true, stacked: true, categories: comp.map(function (c) { return c.short; }), height: 200, legend: true, series: [
        { name: 'Sunk', data: comp.map(function (c) { return c.sunk; }), color: '#DC2626' },
        { name: t('Opportunity', 'Opportunity'), data: comp.map(function (c) { return c.opp; }), color: '#F59E0B' },
      ] },
      { key: 'cx-trend', type: 'bar', stacked: true, categories: C.trend.map(function (r) { return r.label; }), height: 200, legend: true, series: domains.map(function (d) { return { name: d.short, data: C.trend.map(function (r) { return r[d.short] || 0; }), color: d.fill }; }) },
    ];
    function domainOf(s) { return s.domain === 'IT' ? 'it' : 'fleet'; }
    function tglShort(d) { return new Date(d).toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
    var body = h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">CFO Dashboard <span style="font-size:14px;font-weight:500;color:var(--text-300)">${t('per', 'as of')} ${asOfTxt}</span></h1>
          <div class="page-sub">${t('Financial Dashboard Utama · konsolidasi domain berlisensi', 'Main Financial Dashboard · consolidation of licensed domains')} · ${ctx.tenantName || 'PT Lintas Tol Tbk'}${locked ? ' · ' + t('angka snapshot Tutup Periode', 'figures from Period Close snapshot') + ' ' + (ex.closedAt ? tglOf(new Date(ex.closedAt)) : '') : ' · ' + t('diperbarui', 'updated') + ' ' + (loadedAt ? new Date(loadedAt).toLocaleTimeString(en ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' }) : '—') + ' WIB'}</div>
        </div>
        <div style="display:flex;gap:8px;align-items:flex-end">
          <div><label for="cx-periode" style="display:block;font-size:10.5px;color:var(--text-300);margin-bottom:4px;letter-spacing:.03em">${t('Periode acuan', 'Reference period')}</label><select id="cx-periode" class="select w-full" data-periode-select aria-label="${t('Periode acuan', 'Reference period')}" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12px;color:var(--text-100);outline:none;width:160px">${PER.periodeOptions(12).map(function (o) { return h`<option value="${o.value}" ${o.value === st.periode ? 'selected' : ''}>${o.label}</option>`; })}</select></div>
          ${locked ? h`<span class="badge badge-unknown" title="Ditutup di Pengaturan Keuangan · angka dibaca dari snapshot dan tidak berubah">${App.icon('Lock', 10)} ${t('Terkunci per', 'Locked as of')} ${ex.closedAt ? tglOf(new Date(ex.closedAt)) : '—'}</span>` : h`<span class="badge badge-warn" title="Periode belum ditutup · angka dihitung langsung dengan tarif tersimpan">${App.icon('Unlock', 10)} ${t('Terbuka', 'Open')}</span>`}
          <button type="button" class="btn-sm-outline" data-action="export-pdf">${App.icon('FileText', 13)} ${t('Export PDF', 'Export PDF')}</button>
          <button type="button" class="btn-sm-outline" data-action="export-excel">${App.icon('Download', 13)} Excel</button>
        </div>
      </div>
      <div style="background:linear-gradient(135deg, rgba(88,33,182,.08) 0%, rgba(6,182,212,.06) 55%, var(--bg-surface) 100%);border:1px solid rgba(88,33,182,.18);border-radius:var(--radius);padding:22px 28px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px">
        <div>
          <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.12em;margin-bottom:8px">${t('Total Financial Exposure · Sunk Cost (MTD) + Opportunity Cost · semua domain', 'Total Financial Exposure · Sunk Cost (MTD) + Opportunity Cost · all domains')}${qBadge(q, qWhy, en)}</div>
          <div style="font-family:var(--font-display);font-size:38px;font-weight:800;color:var(--text-100);line-height:1">${money(tfe)}</div>
          ${domains.map(function (d) { return h`<div title="Sunk: ${d.sunkNote} · Opportunity: ${d.oppNote}"><b style="color:${d.color}">${d.label}</b> ${money(d.sunk + d.opp)} — Sunk ${money(d.sunk)} + Opportunity ${money(d.opp)}</div>`; })}
          <div style="font-size:11px;color:var(--text-300);margin-top:6px" title="${t('Belum ada aksi/tiket perbaikan yang selesai diverifikasi', 'No verified completed corrective actions yet')}">${App.icon('PiggyBank', 11, { style: 'vertical-align:-1px' })} ${t('Saving: belum ada aksi terverifikasi', 'Saving: no verified actions yet')}${qBadge(FIN.QUALITY.NONE, t('Belum ada aksi terverifikasi', 'No verified actions yet'), en)}</div>
        </div>
        <div style="display:flex;gap:28px">
          <div style="text-align:center"><div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px">Sunk Cost</div><div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--down)">${money(sunk)}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${t('beban idle + dampak downtime', 'idle burden + downtime impact')}</div></div>
          <div style="width:1px;background:var(--border-dim)"></div>
          <div style="text-align:center"><div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px">Opportunity Cost</div><div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--warn)">${money(opp)}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${t('nilai buku idle × WACC ÷ 12', 'idle book value × WACC ÷ 12')}</div></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px">
        <div class="kpi"><div class="kpi-label">${t('Total TCO (bulan ini)', 'Total TCO (this month)')}${qBadge(q, qWhy, en)}</div><div class="kpi-value" style="font-size:20px">${money(tco)}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${domains.map(function (d) { return d.short + ' ' + jtOf(d.tco); }).join(' · ')}</div></div>
        <div class="kpi"><div class="kpi-label">Hidden Cost${qBadge(q, qWhy, en)}</div><div class="kpi-value" style="font-size:20px">${money(hidden)}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px" title="${domains.map(function (d) { return d.short + ': ' + (d.hiddenNote || ''); }).join(' · ') + t(' · Hidden Cost IT memuat beban aset idle yang sudah ada di Sunk Cost', ' · IT Hidden Cost includes the idle asset burden already counted in Sunk Cost')}">${domains.map(function (d) { return d.short + ' ' + jtOf(d.hidden); }).join(' · ')} · <i>${t('tidak dijumlahkan ke headline', 'not added to headline')}</i></div></div>
        <div class="kpi"><div class="kpi-label">Saving (Layer 4)${qBadge(FIN.QUALITY.NONE, '', en)}</div><div style="font-size:13px;color:var(--text-300);margin-top:6px">${t('Belum ada aksi terverifikasi', 'No verified action yet')}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${t('termasuk Predictive Maintenance Saving saat tersedia', 'includes Predictive Maintenance Saving once available')}</div></div>
        <div class="kpi"><div class="kpi-label">${t('ROI / Payback portofolio', 'Portfolio ROI / Payback')}${qBadge(FIN.QUALITY.NONE, '', en)}</div><div style="font-size:13px;color:var(--text-300);margin-top:6px">${t('Belum ada aksi dengan investasi', 'No action with investment yet')}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${t('dari Action tracking (FIN-L5-GEN-01/02)', 'from Action tracking (FIN-L5-GEN-01/02)')}</div></div>
      </div>
      <div class="g2 mb-4">
        <div class="card p-[15px] gap-0"><div class="sect-hdr"><span class="sect-lbl">${t('Komposisi Exposure per Domain (Rp jt)', 'Exposure Composition by Domain (Rp million)')}</span></div><div class="chart-wrap" style="height:200px"><div data-chart="cx-comp"></div></div></div>
        <div class="card p-[15px] gap-0"><div class="sect-hdr"><span class="sect-lbl">${t('Tren Total Financial Exposure — 6 bulan (Rp jt)', 'Total Financial Exposure Trend — 6 months (Rp million)')}</span><span style="font-size:10px;color:var(--text-300)">${t('batang pudar = belum ditutup', 'faded bar = not closed yet')}</span></div><div class="chart-wrap" style="height:200px"><div data-chart="cx-trend"></div></div></div>
      </div>
      <div class="card p-[15px] gap-0 mb-4" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">${t('Ringkasan Finansial per Domain', 'Financial Summary by Domain')} — ${perLabel}</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Domain</th><th>${t('Exposure (Sunk + Opp.)', 'Exposure (Sunk + Opp.)')}</th><th>TCO</th><th>Hidden Cost</th><th>${t('Risiko lain (di luar headline)', 'Other risks (outside headline)')}</th><th>${t('Kualitas', 'Data quality')}</th><th></th></tr></thead>
          <tbody>
            ${domains.map(function (d) {
              return h`<tr><td style="color:var(--text-100);font-weight:500"><span style="display:inline-flex;align-items:center;gap:8px">${App.icon(d.icon, 13, { style: 'color:' + d.color })}${d.label}</span></td><td class="mono" style="font-size:12px" title="Sunk: ${d.sunkNote} · Opportunity: ${d.oppNote}">${money(d.sunk + d.opp)}<div style="font-size:10px;color:var(--text-300)">Sunk ${jtOf(d.sunk)} · Opp. ${jtOf(d.opp)}</div></td><td class="mono" style="font-size:12px">${money(d.tco)}</td><td class="mono" style="font-size:12px" title="${d.hiddenNote || ''}">${money(d.hidden)}</td><td style="font-size:11.5px;color:var(--text-200)">${d.risk || '—'}</td><td>${qBadge(d.q, d.why, en)}</td><td><button type="button" class="btn-sm-ghost" data-action="buka" data-hub="${d.hubTab}" title="${t('Buka Dashboard Finansial', 'Open Financial Dashboard')} ${d.label} · ${perLabel}" style="font-size:11px">${t('Buka', 'Open')} ${App.icon('ExternalLink', 11)}</button></td></tr>`;
            })}
            ${C.pending.map(function (p) { return h`<tr><td><span style="display:flex;align-items:center;gap:7px;color:var(--text-300)">${App.icon(p.icon, 13)}${p.label}</span></td><td colspan="6" style="color:var(--text-300);font-size:11.5px"><span style="display:inline-flex;align-items:center;gap:6px">${App.icon('Info', 11)} ${t('Belum masuk konsolidasi — Financial Engine domain ini belum tersedia di rilis ini', 'Not yet consolidated — this domain Financial Engine is not available in this release')}</span></td></tr>`; })}
          </tbody>
          <tfoot><tr style="background:var(--bg-overlay)"><td style="font-weight:700;padding:10px 16px">TOTAL</td><td style="font-family:var(--font-mono);font-weight:700;padding:10px 16px">${money(tfe)}</td><td style="font-family:var(--font-mono);font-weight:700;padding:10px 16px">${money(tco)}</td><td style="font-family:var(--font-mono);font-weight:700;padding:10px 16px">${money(hidden)}</td><td style="color:var(--text-300);font-size:11px;padding:10px 16px" colspan="3">${t('Risiko lain tidak dijumlahkan', 'Other risks not totaled')}</td></tr></tfoot>
        </table></div></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:14px 18px 10px;display:flex;align-items:center;justify-content:space-between"><span class="sect-lbl">${t('Top 5 Sumber Exposure', 'Top 5 Exposure Sources')}</span><span style="font-size:10.5px;color:var(--text-300)">${t('urut rupiah · Priority Score (Layer 6) menyusul bersama Recommendation Engine', 'by amount · Priority Score (Layer 6) to follow with Recommendation Engine')}</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>#</th><th>${t('Aset/Kendaraan', 'Asset/Vehicle')}</th><th>Domain</th><th>${t('Penyebab', 'Cause')}</th><th>Exposure</th><th>${t('Rincian', 'Breakdown')}</th><th></th></tr></thead>
          <tbody>
            ${top5.length === 0 ? h`<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-300);font-size:12px">${t('Tidak ada aset atau kendaraan dengan exposure pada periode ini.', 'No asset or vehicle has exposure in this period.')}</td></tr>` : top5.map(function (s, i) {
              var ui = DOMAIN_UI[domainOf(s)];
              return h`<tr><td class="mono" style="font-size:11px;color:var(--text-300)">${i + 1}</td><td style="color:var(--text-100);font-weight:500">${s.name}<div style="font-size:10px;color:var(--text-300)">${s.code || ''}</div></td><td style="font-size:11.5px">${s.domain}</td><td style="font-size:11.5px;color:var(--text-200)">${s.kind}</td><td class="mono" style="font-size:12px;color:var(--down)">${money(s.amt)}</td><td style="font-size:11px;color:var(--text-300)">${s.rinci}</td><td>${ui ? h`<button type="button" class="btn-sm-ghost" data-action="buka" data-hub="${ui.hubTab}" style="font-size:11px">${t('Buka', 'Open')} ${App.icon('ExternalLink', 11)}</button>` : ''}</td></tr>`;
            })}
          </tbody>
        </table></div></div>
        <div style="padding:12px 18px;border-top:1px solid var(--border-dim)">
          <div style="display:flex;justify-content:space-between;padding:3px 0"><span style="font-size:11.5px;color:var(--text-300)">${t('Jumlah ' + top5.length + ' sumber', 'Total of ' + top5.length + ' source(s)')}</span><span class="mono" style="font-size:12.5px;font-weight:700">${money(topSum)}</span></div>
          ${rest.length ? h`<div style="display:flex;justify-content:space-between;padding:3px 0"><span style="font-size:11.5px;color:var(--text-300)">${t(rest.length + ' sumber lain', rest.length + ' other source(s)')}</span><span class="mono" style="font-size:12px">${money(restSum)}</span></div>` : ''}
          ${Math.abs(tanpaAset) >= 1 ? h`<div style="display:flex;justify-content:space-between;padding:3px 0"><span style="font-size:11.5px;color:var(--text-300)" title="${t('Komponen headline yang tidak menempel ke satu aset, mis. biaya pemulihan insiden atau downtime tanpa kode aset', 'Headline components not tied to a single asset, e.g. incident recovery cost or downtime without an asset code')}">${t('Tidak terikat ke aset', 'Not tied to an asset')}</span><span class="mono" style="font-size:12px">${money(tanpaAset)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;padding:6px 0 0;border-top:1px solid var(--border-dim);margin-top:4px"><span style="font-size:11.5px;color:var(--text-300)">${t('Rekonsiliasi = Total Financial Exposure', 'Reconciliation = Total Financial Exposure')}</span><span class="mono" style="font-size:12px;font-weight:700">${money(tfe)}</span></div>
        </div>
      </div>
    </div>`;
    el.innerHTML = String(body);
    specs.forEach(function (sp) { sp.el = el.querySelector('[data-chart="' + sp.key + '"]'); });
    specs.forEach(function (sp) {
      if (!sp.el) return;
      var p = App.ui.chart(sp.el, { type: sp.type, categories: sp.categories, series: sp.series.map(function (s) { return { name: s.name, data: (s.data || []).map(function (v) { return v == null || isNaN(Number(v)) ? null : Number(v); }), color: s.color ? hexFor(s.color) : undefined }; }), height: sp.height, stacked: sp.stacked, horizontal: sp.horizontal, legend: sp.legend });
      if (p && p.then) p.then(function (d) { st.charts.add(d); }).catch(function () {});
    });
  }

  async function loadAll() {
    if (!ctx.tenantId) return;
    try { inp = await CS.loadExecInputs(ctx.tenantId); loadedAt = Date.now(); } catch (e) { inp = null; }
    try { sla = await CS.loadExecSla(ctx.tenantId, st.periode); } catch (e) { sla = { events: [], windows: null }; }
    if (!st.disposed) render();
  }
  function onPeriodeChange() { st.periode = PER.getPeriode(); sla = null; CS.loadExecSla(ctx.tenantId, st.periode).catch(function () { return { events: [], windows: null }; }).then(function (v) { sla = v; if (!st.disposed) render(); }); if (!st.disposed) render(); }
  var unsub = null;
  try { unsub = PER.onPeriodeChange(onPeriodeChange); } catch (e) {}

  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-action]');
    if (!b) return;
    var a = b.getAttribute('data-action');
    if (a === 'buka') ctx.navigate('dashboard-cfo', { _tab: b.getAttribute('data-hub') });
    else if (a === 'export-pdf') { audit('Export PDF CFO Dashboard'); setTimeout(function () { window.print(); }, 50); }
    else if (a === 'export-excel') exportExcel();
  }
  async function onChange(e) {
    var sel = e.target.closest && e.target.closest('[data-periode-select]');
    if (sel) { PER.setPeriode(sel.value); st.periode = sel.value; try { sla = await CS.loadExecSla(ctx.tenantId, st.periode); } catch (err) { sla = { events: [], windows: null }; } render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  loadAll();
  render();
  return function () {
    st.disposed = true;
    if (unsub) { try { unsub(); } catch (e) {} }
    destroyAll();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
