// Energi & Pendapatan Sewa — port of HEAD:src/screens/esthink/expansion/Building.jsx (BldEnergyRevenue)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
// Package O: pilih zona & sumber utama tunggal, ambang & jadwal pemborosan
// (estimasi kWh tanpa aktuasi), cek kWh read-only, kohor, aging komersial,
// NOI/m², dan laporan bulanan energi per sumber/zona (intensitas, tren,
// ekspor lokal cetak PDF & spreadsheet). Penyebut kosong → N/A. Simulasi lokal.
App.page('esthink-x-bld-energy', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X, XL = null;
  try { X = await App.lib('lib/esthinkExpansion.js'); XL = await App.lib('lib/xlsx.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];

  var SOURCES = [
    { name: 'Meter PLN utama', share: 0.78 },
    { name: 'Sub-meter zona', share: 0.17 },
    { name: 'Genset (cadangan)', share: 0.05 }
  ];
  // Laporan bulanan simulasi per sumber: kWh 6 bulan terakhir (FR-O16).
  var MONTHS = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var SRC_MONTH = { 0: [421000, 408500, 399200, 415800, 402300, 410650], 1: [90200, 88400, 87100, 91300, 89600, 90550], 2: [10800, 9900, 11200, 9300, 10100, 9800] };
  var COVERAGE = [98, 96, 94, 91, 88]; // kualitas data per zona (FR-O15)
  var NOW = '16:20';

  var st = { zone: 'all', primary: {}, thr: {}, schedStart: '10:00', schedEnd: '22:00', excludePrecool: true, nlaTotal: null, nlaLeased: null, opexPeriod: 'Bulan berjalan (Des 2026, simulasi)', leaseUnit: '', leaseNla: '', leaseRate: '', leaseTenant: '', leaseEnd: '', leaseMsg: null, chillerId: 'CH-01', chillerBase: '0.75', chillerMsg: null, benchCohort: 'Retail', benchMsg: null, collMsg: null, noiMsg: null, rentRev: '', rentLeased: '', rentTotal: '', rentExcluded: '', rentMsg: null, opexMsg: null, opexSrc: 'Sistem akuntansi (simulasi)', opexPer: 'Des 2026', chillerKw: '', chillerRt: '' };
  X.BLD_FLOORS.forEach(function (f) { st.primary[f.floor] = 0; st.thr[f.floor] = 15; });

  function pctOf(a, b) { return b > 0 ? X.pct(a / b * 100) : 'N/A'; }
  // Persistensi konfigurasi tenant/user (Free Use): hanya nilai konfigurasi
  // simulasi (leasing komersial, NLA, ambang chiller, kohor). Tanpa data pribadi.
  var LSKEY = null, LSOK = false;
  function lsInit(ctx) {
    var tenant = (ctx && (ctx.tenantId || ctx.tenantName)) || null;
    var user = (ctx && ctx.state && ctx.state.auth && ctx.state.auth.email) || null;
    if (!tenant || !user) { LSKEY = null; LSOK = false; return; }
    LSKEY = 'esthink:bld-gap:' + encodeURIComponent(String(tenant)) + ':' + encodeURIComponent(String(user)) + ':energy:v1';
    try { LSOK = !!window.localStorage; } catch (e) { LSOK = false; }
    var idKey = String(tenant) + '|' + String(user);
    if (window.__ETBldGapIdEnergy && window.__ETBldGapIdEnergy !== idKey) {
      st.leaseUnit = ''; st.leaseNla = ''; st.leaseRate = ''; st.leaseTenant = ''; st.leaseEnd = '';
      st.chillerId = 'CH-01'; st.chillerBase = '0.75'; st.chillerKw = ''; st.chillerRt = ''; st.benchCohort = 'Retail'; st.rentRev = ''; st.rentLeased = ''; st.rentTotal = ''; st.rentExcluded = '';
    }
    window.__ETBldGapIdEnergy = idKey;
  }
  function lsLoad() { if (!LSOK || !LSKEY) return null; try { var r = window.localStorage.getItem(LSKEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function lsSave() {
    if (!LSOK || !LSKEY) return false;
    try { window.localStorage.setItem(LSKEY, JSON.stringify({ leaseUnit: st.leaseUnit, leaseNla: st.leaseNla, leaseRate: st.leaseRate, leaseTenant: st.leaseTenant, leaseEnd: st.leaseEnd, chillerId: st.chillerId, chillerBase: st.chillerBase, chillerKw: st.chillerKw, chillerRt: st.chillerRt, benchCohort: st.benchCohort, rentRev: st.rentRev, rentLeased: st.rentLeased, rentTotal: st.rentTotal, rentExcluded: st.rentExcluded, thr: st.thr, schedStart: st.schedStart, schedEnd: st.schedEnd, excludePrecool: st.excludePrecool, nlaTotal: st.nlaTotal, nlaLeased: st.nlaLeased, savedAt: 'simulasi-lokal' })); return true; } catch (e) { return false; }
  }
  function lsApply(d) {
    if (!d) return;
    ['leaseUnit', 'leaseNla', 'leaseRate', 'leaseTenant', 'leaseEnd', 'chillerId', 'chillerBase', 'chillerKw', 'chillerRt', 'benchCohort', 'rentRev', 'rentLeased', 'rentTotal', 'rentExcluded', 'schedStart', 'schedEnd'].forEach(function (k) { if (typeof d[k] === 'string') st[k] = d[k]; });
    if (d.thr && typeof d.thr === 'object') for (var kk in d.thr) if (st.thr.hasOwnProperty(kk)) st.thr[kk] = d.thr[kk];
    if (typeof d.excludePrecool === 'boolean') st.excludePrecool = d.excludePrecool;
    if (typeof d.nlaTotal === 'number') st.nlaTotal = d.nlaTotal;
    if (typeof d.nlaLeased === 'number') st.nlaLeased = d.nlaLeased;
  }
  lsInit(ctx); lsApply(lsLoad());
  function srcKwh(f) { return Math.round(f.kwh * SOURCES[st.primary[f.floor] || 0].share); }
  function wasteEst(f) {
    var thr = Number(st.thr[f.floor]) || 0;
    var occP = f.cap > 0 ? f.occ / f.cap * 100 : 0;
    if (!thr || occP >= thr || f.hvac !== 'ON') return 0;
    if (st.excludePrecool && NOW < st.schedStart) return 0;
    if (NOW < st.schedStart || NOW > st.schedEnd) return 0;
    return Math.round(f.kwh * (1 - occP / thr));
  }
  function cohortOf(name) { return /Kantor/.test(name) ? 'Kantor' : /F&B/.test(name) ? 'F&B Retail' : 'Retail'; }
  function escCsv(s) { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

  function monthlyRows() {
    var zones = st.zone === 'all' ? X.BLD_FLOORS : X.BLD_FLOORS.filter(function (f) { return f.floor === st.zone; });
    var rows = zones.map(function (f) {
      var src = SOURCES[st.primary[f.floor] || 0], si = st.primary[f.floor] || 0;
      var series = MONTHS.map(function (m, i) { return Math.round(SRC_MONTH[si][i] * (f.kwh / X.BLD_FLOORS.reduce(function (a, x) { return a + x.kwh; }, 0))); });
      var total = series.reduce(function (a, v) { return a + v; }, 0);
      var trend = series.length > 1 && series[series.length - 2] > 0 ? pctOf(series[series.length - 1] - series[series.length - 2], series[series.length - 2]) : 'N/A';
      var delta = series.length > 1 && series[series.length - 2] > 0 ? (series[series.length - 1] - series[series.length - 2]) / series[series.length - 2] * 100 : null;
      return { zone: f.floor, cohort: cohortOf(f.floor), source: src.name, m2: f.m2, series: series, total: total, eui: f.m2 > 0 ? total / f.m2 : null, trend: trend, delta: delta, coverage: COVERAGE[X.BLD_FLOORS.indexOf(f)] };
    });
    return rows;
  }

  function exportXlsx() {
    if (!XL || typeof XL.buildWorkbook !== 'function') return;
    var columns = [
      { key: 'zona', label: 'Zona', width: 24 },
      { key: 'kohor', label: 'Kohor', width: 12 },
      { key: 'sumber', label: 'Sumber utama', width: 18 },
      { key: 'area', label: 'Area (m2)', type: 'number', fmt: 'int', width: 12 }
    ].concat(MONTHS.map(function (m) { return { key: 'kwh_' + m, label: 'kWh ' + m, type: 'number', fmt: 'int', width: 13 }; })).concat([
      { key: 'total', label: 'Total kWh', type: 'number', fmt: 'int', width: 14 },
      { key: 'intensitas', label: 'Intensitas kWh/m2', type: 'number', fmt: '2', width: 18 },
      { key: 'tren', label: 'Tren Des vs Nov', width: 16 },
      { key: 'kualitas', label: 'Kualitas data (%)', type: 'number', fmt: 'int', width: 16 }
    ]);
    var rows = monthlyRows().map(function (r) {
      var o = { zona: r.zone, kohor: r.cohort, sumber: r.source, area: r.m2 > 0 ? r.m2 : null, total: r.total, intensitas: r.eui, tren: r.trend, kualitas: r.coverage };
      r.series.forEach(function (v, i) { o['kwh_' + MONTHS[i]] = v; });
      return o;
    });
    var bytes = XL.buildWorkbook([
      { sheetName: 'Data', columns: columns, rows: rows },
      {
        sheetName: 'Info',
        columns: [{ key: 'f', label: 'Field', width: 18 }, { key: 'v', label: 'Isi', width: 90 }],
        rows: [
          { f: 'Laporan', v: 'Energi bulanan per sumber/zona' },
          { f: 'Sumber OPEX & periode', v: st.opexPeriod },
          { f: 'Zona terpilih', v: st.zone },
          { f: 'Catatan', v: 'Contoh simulasi lokal. NOI = pendapatan operasional - beban operasional.' }
        ],
        filter: false,
        labelCol: true
      }
    ]);
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'laporan-energi-bulanan.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }
  function exportCsv() {
    var head = ['Zona', 'Kohor', 'Sumber utama', 'Area (m2)'].concat(MONTHS.map(function (m) { return 'kWh ' + m; })).concat(['Total kWh', 'Intensitas kWh/m2', 'Tren Des vs Nov', 'Kualitas data (%)']);
    var lines = [head.map(escCsv).join(';')];
    monthlyRows().forEach(function (r) {
      lines.push([r.zone, r.cohort, r.source, r.m2 || 'N/A'].concat(r.series).concat([r.total, r.eui == null ? 'N/A' : r.eui.toFixed(2).replace('.', ','), r.trend, r.coverage]).map(escCsv).join(';'));
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'laporan-energi-bulanan.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }
  function printReport() { window.print(); }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var F = X.BLD_FIN;
    var nlaTotal = st.nlaTotal == null ? F.nlaTotal : Number(st.nlaTotal);
    var nlaLeased = st.nlaLeased == null ? F.nlaLeased : Number(st.nlaLeased);
    var noi = F.opRevenue - F.opex;
    var zones = st.zone === 'all' ? X.BLD_FLOORS : X.BLD_FLOORS.filter(function (f) { return f.floor === st.zone; });
    var kwh = zones.reduce(function (a, f) { return a + srcKwh(f); }, 0);
    var m2 = zones.reduce(function (a, f) { return a + f.m2; }, 0);
    var waste = zones.reduce(function (a, f) { return a + wasteEst(f); }, 0);
    var rows = monthlyRows();
    var trendAll = rows.length ? (rows.reduce(function (a, r) { return a + (r.delta == null ? 0 : r.delta); }, 0) / rows.length) : null;
    var agingTot = X.BLD_AGING.reduce(function (a, t) { return a + t.b0 + t.b30 + t.b60 + t.b90; }, 0);
    var aging90 = X.BLD_AGING.reduce(function (a, t) { return a + t.b90; }, 0);
    var cohorts = {};
    zones.forEach(function (f) { var c = cohortOf(f.floor); cohorts[c] = (cohorts[c] || 0) + wasteEst(f); });

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Halaman ini <b>read-only</b> terhadap meter/BMS: hanya menampilkan konsumsi dan estimasi kWh terbuang — tanpa aktuasi (FR-O01, FR-O06). Pendapatan &amp; beban operasional berasal dari akuntansi; NOI = pendapatan operasional − beban operasional, tanpa bunga &amp; penyusutan (FR-O08, FR-O18). Semua angka contoh adalah simulasi lokal.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'EUI (hari ini)', value: m2 > 0 ? (kwh / m2).toFixed(2).replace('.', ',') + ' kWh/m²' : 'N/A', sub: m2 > 0 ? X.num(kwh) + ' kWh (sumber utama) · ' + X.num(m2) + ' m² terkondisi' : 'area m² wajib dikonfigurasi (FR-O05)', icon: 'Zap', methodology: X.METH.eui })}
        ${ui.kpiCard({ label: 'Pemborosan zona sepi', value: X.num(waste) + ' kWh', sub: 'estimasi · HVAC aktif saat okupansi di bawah ambang', tone: waste ? 'warn' : 'up', icon: 'Zap' })}
        ${ui.kpiCard({ label: 'Tren energi Des vs Nov', value: trendAll == null ? 'N/A' : X.pct(Math.abs(trendAll)) , sub: trendAll == null ? 'data bulan tidak cukup' : (trendAll > 0 ? '+' : trendAll < 0 ? '−' : '') + 'rata-rata per sumber/zona (simulasi)', icon: 'TrendingUp' })}
        ${ui.kpiCard({ label: 'Sewa per m²', value: nlaLeased > 0 ? X.rp(F.rentRevenue / nlaLeased) : 'N/A', sub: nlaLeased > 0 ? 'NLA tersewa ' + X.num(nlaLeased) + ' m²' : 'NLA tersewa belum dikonfigurasi', icon: 'Coins', methodology: X.METH.rentM2 })}
        ${ui.kpiCard({ label: 'Leased occupancy', value: pctOf(nlaLeased, nlaTotal), sub: 'NLA tersewa ÷ total NLA; NLA kosong dikecualikan dari penyebut (FR-O07)', icon: 'Receipt' })}
        ${ui.kpiCard({ label: 'NOI / m²', value: nlaTotal > 0 ? X.rp(noi / nlaTotal) : 'N/A', sub: nlaTotal > 0 ? 'NOI ' + X.rp(noi) + ' per m²' : 'total NLA wajib dikonfigurasi', tone: 'up', icon: 'Coins', methodology: X.METH.noi })}
        ${ui.kpiCard({ label: 'Collection rate', value: pctOf(F.collected, F.billed), sub: 'tagihan diterima ÷ jatuh tempo', tone: 'warn' })}
      </div>

      ${ui.sectionCard({ title: 'Hitung sewa per m² dan leased occupancy (FR-O07)', sub: 'Pendapatan sewa dibagi NLA tersewa. NLA kosong dikecualikan dari penyebut leased occupancy. Simulasi lokal.', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Pendapatan sewa (Rp)', span: 1, control: h`<input type="number" min="0" class="input" data-en-rent-rev aria-label="Pendapatan sewa" value="${st.rentRev || ''}">` })}
          ${ui.field({ label: 'NLA tersewa (m²)', span: 1, control: h`<input type="number" min="0" class="input" data-en-rent-leased aria-label="NLA tersewa rent" value="${st.rentLeased || ''}">` })}
          ${ui.field({ label: 'Total NLA (m²)', span: 1, control: h`<input type="number" min="0" class="input" data-en-rent-total aria-label="Total NLA rent" value="${st.rentTotal || ''}">` })}
          ${ui.field({ label: 'NLA kosong dikecualikan (m²)', span: 1, control: h`<input type="number" min="0" class="input" data-en-rent-excluded aria-label="NLA kosong dikecualikan" value="${st.rentExcluded || ''}">` })}
        </div>
        <button type="button" class="btn-sm" data-en-rent-apply style="margin-top:8px">Hitung sewa per m² (simulasi)</button>
        ${st.rentMsg ? h`<div role="status" data-en-rent-msg style="margin-top:10px;font-size:12.5px">${st.rentMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Simulasi konektor leasing (FR-O03)', sub: 'Atribut komersial saja: unit, NLA, tarif, tenant, masa kontrak. Tanpa data pribadi penandatangan.', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Unit', span: 1, control: h`<input type="text" class="input" data-en-lease-unit aria-label="Unit leasing" value="${st.leaseUnit}">` })}
          ${ui.field({ label: 'NLA unit (m²)', span: 1, control: h`<input type="number" min="1" class="input" data-en-lease-nla aria-label="NLA unit" value="${st.leaseNla}">` })}
          ${ui.field({ label: 'Tarif (Rp/m²/bulan)', span: 1, control: h`<input type="number" min="1" class="input" data-en-lease-rate aria-label="Tarif leasing" value="${st.leaseRate}">` })}
          ${ui.field({ label: 'Tenant (entitas komersial)', span: 1, control: h`<input type="text" class="input" data-en-lease-tenant aria-label="Tenant leasing" value="${st.leaseTenant}">` })}
          ${ui.field({ label: 'Akhir kontrak', span: 1, control: h`<input type="date" class="input" data-en-lease-end aria-label="Akhir kontrak" value="${st.leaseEnd}">` })}
        </div>
        <button type="button" class="btn-sm" data-en-lease-apply style="margin-top:8px">Simpan atribut leasing (simulasi)</button>
        ${st.leaseMsg ? h`<div role="status" data-en-lease-msg style="margin-top:10px;font-size:12.5px">${st.leaseMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Bukti OPEX per pengunjung (FR-O08)', sub: 'Sumber OPEX dan periode wajib terlihat. Angka dari akuntansi contoh (simulasi).', style: 'margin-top:14px', body: h`
        <button type="button" class="btn-sm" data-en-opex-apply>Tampilkan bukti OPEX (simulasi)</button>
        ${st.opexMsg ? h`<div role="status" data-en-opex-msg style="margin-top:10px;font-size:12.5px">${st.opexMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Uji chiller efficiency (FR-O13)', sub: 'kW/RT dibandingkan dengan baseline. Alert bila memburuk melewati ambang. [Rekomendasi AI]', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Chiller', span: 1, control: h`<select class="select" data-en-chiller-id aria-label="Chiller uji">${X.BLD_CHILLERS.map(function (c) { return h`<option value="${c.id}"${st.chillerId === c.id ? ' selected' : ''}>${c.id}</option>`; })}</select>` })}
          ${ui.field({ label: 'Baseline kW/RT', span: 1, control: h`<input type="number" min="0" step="0.01" class="input" data-en-chiller-base aria-label="Baseline chiller" value="${st.chillerBase}">` })}
          ${ui.field({ label: 'kW uji', span: 1, control: h`<input type="number" min="0" class="input" data-en-chiller-kw aria-label="kW chiller" value="${st.chillerKw || ''}">` })}
          ${ui.field({ label: 'RT uji', span: 1, control: h`<input type="number" min="0" class="input" data-en-chiller-rt aria-label="RT chiller" value="${st.chillerRt || ''}">` })}
        </div>
        <button type="button" class="btn-sm" data-en-chiller-apply style="margin-top:8px">Uji efisiensi chiller (simulasi)</button>
        ${st.chillerMsg ? h`<div role="status" data-en-chiller-msg style="margin-top:10px;font-size:12.5px">${st.chillerMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Benchmark setara (FR-O15)', sub: 'Cohort dan kualitas data terlihat. Bandingkan hanya gedung/lantai setara.', style: 'margin-top:14px', body: h`
        ${ui.field({ label: 'Cohort', span: 1, control: h`<select class="select" data-en-bench-cohort aria-label="Cohort benchmark"><option value="Retail"${st.benchCohort === 'Retail' ? ' selected' : ''}>Retail</option><option value="Kantor"${st.benchCohort === 'Kantor' ? ' selected' : ''}>Kantor</option><option value="F&B Retail"${st.benchCohort === 'F&B Retail' ? ' selected' : ''}>F&B Retail</option></select>` })}
        <button type="button" class="btn-sm" data-en-bench-apply style="margin-top:8px">Bandingkan cohort (simulasi)</button>
        ${st.benchMsg ? h`<div role="status" data-en-bench-msg style="margin-top:10px;font-size:12.5px">${st.benchMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Bukti collection & NOI (FR-O17, FR-O18)', sub: 'Collection rate dan aging per tenant; NOI = pendapatan operasional - beban operasional. Definisi NOI ditampilkan.', style: 'margin-top:14px', body: h`
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-sm" data-en-coll-apply>Rekonsiliasi collection (simulasi)</button>
          <button type="button" class="btn-sm-outline" data-en-noi-apply>Hitung NOI (simulasi)</button>
        </div>
        ${st.collMsg ? h`<div role="status" data-en-coll-msg style="margin-top:10px;font-size:12.5px">${st.collMsg}</div>` : ''}
        ${st.noiMsg ? h`<div role="status" data-en-noi-msg style="margin-top:10px;font-size:12.5px">${st.noiMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Zona, sumber utama, ambang & jadwal; NLA', sub: 'Satu sumber utama per zona mencegah hitung ganda (FR-O04). Nilai NLA kosong (0/tidak terisi) dikecualikan dari penyebut sewa & NOI/m². Sumber OPEX & periode: sistem akuntansi, ' + st.opexPeriod + ' (FR-O08).', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Zona', span: 1, control: h`<select class="select" data-en-zone aria-label="Pilih zona">${h`<option value="all"${st.zone === 'all' ? ' selected' : ''}>Semua zona</option>`}${X.BLD_FLOORS.map(function (f) { return h`<option value="${f.floor}"${st.zone === f.floor ? ' selected' : ''}>${f.floor}</option>`; })}</select>` })}
          ${ui.field({ label: 'Sumber utama tunggal', span: 1, hint: 'berlaku per zona terpilih (atau semua zona)', control: h`<select class="select" data-en-source aria-label="Pilih sumber utama">${SOURCES.map(function (s, i) { return h`<option value="${i}"${(st.primary[st.zone] || 0) === i ? ' selected' : ''}>${s.name}</option>`; })}</select>` })}
          ${ui.field({ label: 'Ambang okupansi rendah (%)', span: 1, control: h`<input type="number" min="0" max="100" class="input" data-en-thr aria-label="Ambang okupansi persen" value="${st.zone === 'all' ? 15 : st.thr[st.zone]}">` })}
          ${ui.field({ label: 'Jadwal operasional mulai', span: 1, control: h`<input type="time" class="input" data-en-sched-start aria-label="Jadwal operasional mulai" value="${st.schedStart}">` })}
          ${ui.field({ label: 'Jadwal operasional selesai', span: 1, control: h`<input type="time" class="input" data-en-sched-end aria-label="Jadwal operasional selesai" value="${st.schedEnd}">` })}
          ${ui.field({ label: 'Kecualikan jendela pre-cooling', span: 1, control: h`<input type="checkbox" data-en-precool aria-label="Kecualikan jendela pre-cooling"${st.excludePrecool ? ' checked' : ''} style="width:18px;height:18px;margin-top:6px">` })}
          ${ui.field({ label: 'Total NLA (m²)', span: 1, hint: 'penyebut NOI/m² & leased occupancy', control: h`<input type="number" min="0" class="input" data-en-nla-total aria-label="Total NLA" value="${nlaTotal || ''}">` })}
          ${ui.field({ label: 'NLA tersewa (m²)', span: 1, hint: 'penyebut sewa/m²; penyebut kosong → N/A', control: h`<input type="number" min="0" class="input" data-en-nla-leased aria-label="NLA tersewa" value="${nlaLeased || ''}">` })}
        </div>
        <div style="font-size:11.5px;color:var(--text-300)">Waktu simulasi sekarang: <b style="color:var(--text-100)">${NOW}</b> · rumus pemborosan: kWh zona × (1 − okupansi% ÷ ambang%) bila di bawah ambang &amp; HVAC ON dalam jadwal.</div>` })}

      ${ui.sectionCard({ title: 'Pemborosan energi per zona (estimasi, tanpa aktuasi)', sub: 'kWh saat okupansi di bawah ambang sementara HVAC/lighting aktif; pre-cooling terjadwal dikecualikan bila dicentang.', body: h`
        ${zones.map(function (f) { var w = wasteEst(f); return w > 0 ? h`<div role="alert" style="display:flex;gap:10px;align-items:center;border:1px solid var(--border-base);border-left:3px solid var(--warn);border-radius:6px;padding:10px 14px;font-size:12.5px;margin-bottom:8px">${App.icon('Zap', 15, { style: 'color:var(--warn);flex-shrink:0' })}<span><b>${f.floor}</b> (${cohortOf(f.floor)}) — estimasi <b>${X.num(w)} kWh</b> terbuang (okupansi ${pctOf(f.occ, f.cap)}, ambang ${st.thr[f.floor]}%, sumber utama ${SOURCES[st.primary[f.floor] || 0].name}). Tindak lanjut manual oleh petugas BMS.</span></div>` : ''; })}
        <div data-en-chart style="min-height:210px"></div>
        <div style="font-size:11px;color:var(--text-300);margin-top:6px">Kohor pemborosan: ${Object.keys(cohorts).map(function (c) { return c + ' ' + X.num(cohorts[c]) + ' kWh'; }).join(' · ') || '—'} (FR-O15)</div>` })}

      ${ui.sectionCard({ title: 'Laporan bulanan energi per sumber/zona', sub: 'Konsumsi per sumber/zona, intensitas (kWh/m²) dan tren 6 bulan — dapat diekspor (FR-O16). Ekspor lokal: Excel (.xlsx), CSV, dan cetak PDF via dialog browser.', style: 'margin-top:14px',
                actions: h`<button type="button" class="btn-sm" data-en-export-xlsx>${App.icon('Download', 13)} Excel (.xlsx)</button><button type="button" class="btn-sm-outline" data-en-export-csv>${App.icon('Download', 13)} CSV</button><button type="button" class="btn-sm-outline" data-en-print>${App.icon('Printer', 13)} Cetak PDF</button>`,
        body: h`
        <table class="table"><thead><tr><th>Zona (kohor)</th><th>Sumber utama</th><th>Area</th>${MONTHS.map(function (m) { return h`<th style="text-align:right">kWh ${m}</th>`; })}<th style="text-align:right">Total</th><th style="text-align:right">Intensitas</th><th style="text-align:right">Tren Des vs Nov</th><th>Kualitas</th></tr></thead>
        <tbody>${rows.map(function (r) {
          return h`<tr><td><b>${r.zone}</b><div style="font-size:10.5px;color:var(--text-300)">kohor ${r.cohort}</div></td><td>${r.source}</td><td>${r.m2 > 0 ? X.num(r.m2) + ' m²' : 'N/A'}</td>${r.series.map(function (v) { return h`<td style="text-align:right;font-family:var(--font-mono)">${X.num(v)}</td>`; })}<td style="text-align:right;font-family:var(--font-mono)"><b>${X.num(r.total)}</b></td><td style="text-align:right;font-family:var(--font-mono)">${r.eui == null ? 'N/A' : r.eui.toFixed(2).replace('.', ',') + ' kWh/m²'}</td><td style="text-align:right;color:${r.delta == null ? '' : r.delta > 0 ? 'var(--warn)' : 'var(--up)'}">${r.delta == null ? 'N/A' : (r.delta > 0 ? '+' : '') + r.trend}</td><td><span class="badge ${r.coverage >= 95 ? 'badge-up' : 'badge-warn'}">${r.coverage}% valid</span></td></tr>`;
        })}</tbody></table>
        <div style="font-size:11px;color:var(--text-300);margin-top:8px">Sumber OPEX &amp; periode: ${st.opexPeriod} · definisi NOI: pendapatan operasional − beban operasional (FR-O18) · footfall adalah indikator aktivitas zona, bukan atribusi penjualan tenant (FR-O09). Rekonsiliasi angka tenant dilakukan ke sistem leasing/akuntansi (FR-O17).</div>` })}

      ${ui.sectionCard({ title: 'Efisiensi chiller', sub: 'kW listrik ÷ refrigeration ton (kW/RT); lebih rendah lebih efisien', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">
          ${X.BLD_CHILLERS.map(function (c) {
            var v = c.rt ? c.kw / c.rt : null;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${v == null ? 'var(--border-base)' : v > 0.75 ? 'var(--warn)' : 'var(--up)'}">
              <div style="display:flex;justify-content:space-between"><span style="font-size:12.5px;font-weight:600">${c.id}</span>${App.icon('Snowflake', 14, { style: 'color:var(--cyan)' })}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:6px">${v == null ? 'N/A' : v.toFixed(2).replace('.', ',') + ' kW/RT'}</div>
              <div style="font-size:10.5px;color:var(--text-300)">${v == null ? 'Chiller tidak beroperasi' : X.num(c.kw) + ' kW · ' + X.num(c.rt) + ' RT'}</div>
            </div>`;
          })}
        </div>` })}

      ${ui.sectionCard({ title: 'Aging tunggakan tenant (komersial)', sub: 'Nilai tunggakan per bucket umur; entitas komersial saja, tanpa data pribadi penandatangan (FR-O03). Total ' + X.rp(agingTot) + ' · >90 hari ' + X.rp(aging90) + '. Rekonsiliasi ke sistem leasing/akuntansi (FR-O17).', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${X.BLD_AGING.map(function (t) {
            var tot = t.b0 + t.b30 + t.b60 + t.b90;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${t.b90 ? 'var(--down)' : t.b60 ? 'var(--warn)' : 'var(--up)'}">
              <div style="font-size:12.5px;font-weight:600">${t.tenant}</div>
              <div style="font-family:var(--font-mono);font-size:18px;font-weight:700;margin:4px 0 6px">${X.rp(tot)}</div>
              ${[['0–30', t.b0], ['31–60', t.b30], ['61–90', t.b60], ['> 90', t.b90]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-200)"><span>${kv[0]} hari</span><span style="font-family:var(--font-mono);color:${kv[1] && kv[0] === '> 90' ? 'var(--down)' : 'var(--text-100)'}">${kv[1] ? X.rp(kv[1]) : '—'}</span></div>`;
              })}
            </div>`;
          })}
        </div>
        <div style="font-size:11px;color:var(--text-300);margin-top:10px">Ringkasan keuangan: OPEX per pengunjung ${F.visitors > 0 ? X.rp(F.opex / F.visitors) : 'N/A'} (${X.num(F.visitors)} pengunjung) · sewa/m² basis accrual konsisten · defined NOI di KPI «NOI / m²».</div>` })}`;

    el.innerHTML = String(ui.esthinkPage({ title: 'Energi & Pendapatan Sewa', domain: 'Building', subtitle: 'EUI, pemborosan zona, efisiensi chiller, sewa per m², OPEX per pengunjung, collection, NOI/m², dan laporan bulanan energi · bulan berjalan', actions: shared.studioButton('tpl-bld-energi'), body: body }));
    var chartZones = zones;
    shared.mountChart(charts, el.querySelector('[data-en-chart]'), {
      type: 'bar', height: 210, legend: false,
      categories: chartZones.map(function (f) { return f.floor; }),
      series: [{ name: 'kWh terbuang (estimasi)', data: chartZones.map(function (f) { return wasteEst(f); }) }],
      distributed: chartZones.map(function (f) { return wasteEst(f) > 100 ? '#ef4444' : '#0ea5e9'; })
    }, function () { return disposed; });
  }

  function applyToZones(fn) { (st.zone === 'all' ? X.BLD_FLOORS : X.BLD_FLOORS.filter(function (f) { return f.floor === st.zone; })).forEach(fn); }
  function onChangeGapOnly(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var k = ''; // gap inputs are read from DOM on apply; store only, no render
    ['data-en-lease-unit','data-en-lease-nla','data-en-lease-rate','data-en-lease-tenant','data-en-lease-end','data-en-chiller-id','data-en-chiller-base','data-en-chiller-kw','data-en-chiller-rt','data-en-bench-cohort','data-en-rent-rev','data-en-rent-leased','data-en-rent-total','data-en-rent-excluded'].forEach(function (a) { if (t.getAttribute(a) != null) k = a; });
    if (!k) return;
    var map = { 'data-en-lease-unit': 'leaseUnit', 'data-en-lease-nla': 'leaseNla', 'data-en-lease-rate': 'leaseRate', 'data-en-lease-tenant': 'leaseTenant', 'data-en-lease-end': 'leaseEnd', 'data-en-chiller-id': 'chillerId', 'data-en-chiller-base': 'chillerBase', 'data-en-chiller-kw': 'chillerKw', 'data-en-chiller-rt': 'chillerRt', 'data-en-bench-cohort': 'benchCohort', 'data-en-rent-rev': 'rentRev', 'data-en-rent-leased': 'rentLeased', 'data-en-rent-total': 'rentTotal', 'data-en-rent-excluded': 'rentExcluded' };
    st[map[k]] = String(t.value == null ? '' : t.value);
  }
  function onChange(e) {
    if (onChangeGapOnly(e)) return;
    var t = e.target, attr = function (n) { return t.getAttribute ? t.getAttribute(n) : null; };
    if (attr('data-en-zone') != null) st.zone = t.value;
    else if (attr('data-en-source') != null) applyToZones(function (f) { st.primary[f.floor] = Number(t.value) || 0; });
    else if (attr('data-en-thr') != null) applyToZones(function (f) { st.thr[f.floor] = Math.max(0, Math.min(100, Number(t.value) || 0)); });
    else if (attr('data-en-sched-start') != null) st.schedStart = t.value || '00:00';
    else if (attr('data-en-sched-end') != null) st.schedEnd = t.value || '23:59';
    else if (attr('data-en-precool') != null) st.excludePrecool = !!t.checked;
    else if (attr('data-en-nla-total') != null) st.nlaTotal = Math.max(0, Number(t.value) || 0);
    else if (attr('data-en-nla-leased') != null) st.nlaLeased = Math.max(0, Number(t.value) || 0);
    else return;
    render();
    if (attr('data-en-zone') != null && st.zone === 'Lt.5 — Kantor') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbld-zone' }));
  }
  function onClick(e) {
    var btnE = function (s) { return e.target.closest && e.target.closest(s); };
    if (btnE('[data-en-rent-apply]')) {
      var rv = function (s2) { var n2 = el.querySelector(s2); return n2 ? String(n2.value || '').replace(',', '.') : ''; };
      st.rentRev = rv('[data-en-rent-rev]'); st.rentLeased = rv('[data-en-rent-leased]'); st.rentTotal = rv('[data-en-rent-total]'); st.rentExcluded = rv('[data-en-rent-excluded]') || '0';
      var rev = Number(st.rentRev), leased = Number(st.rentLeased), tot = Number(st.rentTotal), excl = Number(st.rentExcluded) || 0;
      var denom = tot - excl;
      if (!rev || !(leased > 0) || !(tot > 0) || excl < 0 || denom <= 0 || leased > denom) { st.rentMsg = 'Input tidak valid: pendapatan sewa, NLA tersewa, dan total NLA harus terisi; NLA tersewa tidak boleh melebihi penyebut setelah NLA kosong dikecualikan.'; }
      else { st.rentMsg = 'Sewa per m² (simulasi): ' + X.rp(rev / leased) + ' dari pendapatan sewa ' + X.rp(rev) + ' dibagi NLA tersewa ' + X.num(leased) + ' m². Leased occupancy: ' + pctOf(leased, denom) + ' (' + X.num(leased) + ' / ' + X.num(denom) + ' m²; total ' + X.num(tot) + ' m² dikurangi NLA kosong dikecualikan ' + X.num(excl) + ' m²). Penyebut: ' + X.num(denom) + ' m².'; lsSave(); window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-rent-shown' })); }
      render(); return;
    }
    if (btnE('[data-en-lease-apply]')) {
      var lv = function (s) { var n = el.querySelector(s); return n ? String(n.value || '').trim() : ''; };
      st.leaseUnit = lv('[data-en-lease-unit]'); st.leaseNla = lv('[data-en-lease-nla]'); st.leaseRate = lv('[data-en-lease-rate]'); st.leaseTenant = lv('[data-en-lease-tenant]'); st.leaseEnd = lv('[data-en-lease-end]');
      var nn = Number(st.leaseNla), rr = Number(st.leaseRate);
      if (!st.leaseUnit || !nn || nn < 1 || !rr || rr < 1 || !st.leaseTenant || !st.leaseEnd) { st.leaseMsg = 'Lengkapi unit, NLA, tarif, tenant komersial, dan akhir kontrak. Data pribadi penandatangan tidak diminta.'; }
      else { st.leaseMsg = 'Atribut leasing tersimpan (simulasi' + (lsSave() ? ', untuk tenant/pengguna ini' : '') + '): unit ' + st.leaseUnit + ' \u00b7 NLA ' + nn + ' m\u00b2 \u00b7 tarif ' + rr + ' \u00b7 tenant ' + st.leaseTenant + ' \u00b7 sampai ' + st.leaseEnd + '.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-lease-saved' })); }
      render(); return;
    }
    if (btnE('[data-en-opex-apply]')) {
      var F2 = X.BLD_FIN;
      st.opexMsg = 'OPEX per pengunjung (simulasi): ' + X.rp(F2.opex / F2.visitors) + ' \u00b7 sumber ' + st.opexSrc + ' \u00b7 periode ' + st.opexPer + ' \u00b7 pengunjung ' + X.num(F2.visitors) + '.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-opex-shown' })); render(); return;
    }
    if (btnE('[data-en-chiller-apply]')) {
      var cv = function (s) { var n = el.querySelector(s); return n ? String(n.value || '').replace(',', '.') : ''; };
      st.chillerId = (el.querySelector('[data-en-chiller-id]') || {}).value || st.chillerId;
      st.chillerBase = cv('[data-en-chiller-base]'); st.chillerKw = String((el.querySelector('[data-en-chiller-kw]') || {}).value || ''); st.chillerRt = String((el.querySelector('[data-en-chiller-rt]') || {}).value || '');
      var ref = X.BLD_CHILLERS.filter(function (c) { return c.id === st.chillerId; })[0];
      var useKw = st.chillerKw ? Number(st.chillerKw) : (ref ? ref.kw : 0), useRt = st.chillerRt ? Number(st.chillerRt) : (ref ? ref.rt : 0);
      var base = Number(st.chillerBase);
      if (!base || base <= 0 || !useRt || useRt <= 0) { st.chillerMsg = 'Baseline dan RT harus lebih dari 0; efisiensi tidak dihitung.'; }
      else { var eff = useKw / useRt; var wors = eff > base; st.chillerMsg = st.chillerId + ': ' + eff.toFixed(2).replace('.', ',') + ' kW/RT vs baseline ' + base + ' \u2014 ' + (wors ? 'alert: efisiensi memburuk melewati ambang (simulasi).' : 'dalam ambang (simulasi).'); lsSave(); window.dispatchEvent(new CustomEvent('et:success', { detail: wors ? 'gap-o-chiller-alert' : 'gap-o-chiller-ok' })); }
      render(); return;
    }
    if (btnE('[data-en-bench-apply]')) {
      st.benchCohort = (el.querySelector('[data-en-bench-cohort]') || {}).value || st.benchCohort;
      var zrows = monthlyRows().filter(function (r) { return r.cohort === st.benchCohort; });
      st.benchMsg = 'Cohort ' + st.benchCohort + ': ' + zrows.map(function (r) { return r.zone + ' EUI ' + (r.eui == null ? 'N/A' : r.eui.toFixed(2).replace('.', ',') + ' kWh/m\u00b2') + ' \u00b7 kualitas ' + r.coverage + '%'; }).join('; ') + '.';
      lsSave(); window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-bench-shown' })); render(); return;
    }
    if (btnE('[data-en-coll-apply]')) {
      var F3 = X.BLD_FIN;
      var aging = X.BLD_AGING.map(function (t) { return t.tenant + ' >90 hari ' + X.rp(t.b90); }).join('; ');
      st.collMsg = 'Collection rate (simulasi): ' + pctOf(F3.collected, F3.billed) + ' \u00b7 aging tunggakan: ' + aging + '. Rekonsiliasi ke leasing/akuntansi; tenant hanya entitas komersial.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-coll-shown' })); render(); return;
    }
    if (btnE('[data-en-noi-apply]')) {
      var F4 = X.BLD_FIN; var noiV = F4.opRevenue - F4.opex;
      var nt = st.nlaTotal == null ? F4.nlaTotal : Number(st.nlaTotal);
      st.noiMsg = 'NOI (simulasi): ' + X.rp(noiV) + ' = pendapatan operasional ' + X.rp(F4.opRevenue) + ' - beban operasional ' + X.rp(F4.opex) + ' \u00b7 NOI/m\u00b2 ' + (nt > 0 ? X.rp(noiV / nt) : 'N/A') + '. Definisi: NOI tanpa bunga & penyusutan.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-noi-shown' })); render(); return;
    }
    if (e.target.closest && e.target.closest('[data-en-export-xlsx]')) { exportXlsx(); window.dispatchEvent(new CustomEvent('et:success', { detail: 'xbld-export' })); return; }
    if (e.target.closest && e.target.closest('[data-en-export-csv]')) { exportCsv(); return; }
    if (e.target.closest && e.target.closest('[data-en-print]')) { printReport(); return; }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; shared.destroyCharts(charts); el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
