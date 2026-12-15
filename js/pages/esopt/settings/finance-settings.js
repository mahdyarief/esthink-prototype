// Pengaturan Keuangan — port of HEAD:src/screens/FinanceSettings.jsx to native HTML + Basecoat + plain JS.
// Libs: api, finance, downtime, cfoSummary, trips, coldchain, periode, finCosts, bldSystems, bldOps, bldTickets.
// Incident-cost import dialog lives in finance-settings-import.js (window.__financeImport), App.load'ed below.
App.page('finance-settings', async function (el, ctx) {
  var h = App.h;
  var icon = App.icon;
  var tenantId = ctx.tenantId || null;
  var tenantName = ctx.tenantName || null;

  // ── Libs ────────────────────────────────────────────────────────────────
  var API, FIN, DT, CFO, TRIPS, CC, PER, FC, BLD, BLDOPS, BLDT;
  try {
    await App.load('js/pages/esopt/settings/components/finance-settings-import.js');
    var loaded = await Promise.all([
      App.lib('lib/api.js'), App.lib('lib/finance.js'), App.lib('lib/downtime.js'),
      App.lib('lib/cfoSummary.js'), App.lib('lib/trips.js'), App.lib('lib/coldchain.js'),
      App.lib('lib/periode.js'), App.lib('lib/finCosts.js'), App.lib('lib/bldSystems.js'),
      App.lib('lib/bldOps.js'), App.lib('lib/bldTickets.js')
    ]);
    API = loaded[0]; FIN = loaded[1]; DT = loaded[2]; CFO = loaded[3]; TRIPS = loaded[4];
    CC = loaded[5]; PER = loaded[6]; FC = loaded[7]; BLD = loaded[8]; BLDOPS = loaded[9]; BLDT = loaded[10];
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }

  var INC_STATUS = {
    filled: { label: 'Diisi', cls: 'badge-up' },
    none: { label: 'Tanpa biaya', cls: 'badge-unknown' },
    pending: { label: 'Belum diisi', cls: 'badge-warn' },
    noasset: { label: 'Tanpa aset', cls: 'badge-unknown' }
  };
  var HEALTH_LABEL = { active: 'Active', saturated: 'Saturated', underutil: 'Underutilized', down: 'Down', decom: 'Decom', discovered: 'Discovered' };
  var HEALTH_BADGE = { active: 'badge-up', saturated: 'badge-critical', underutil: 'badge-warn', down: 'badge-down', decom: 'badge-unknown', discovered: 'badge-cyan' };
  var SUMBER_ASET = {
    IT: { label: 'Asset Registry', satuan: 'aset' },
    BLD: { label: 'Asset Registry Building', satuan: 'aset' },
    FLEET: { label: 'Fleet Registry', satuan: 'kendaraan' }
  };
  var MODULE_TABS = [
    { key: 'IT', label: 'IT Infrastructure' },
    { key: 'FLEET', label: 'Fleet & Vehicle' },
    { key: 'MFG', label: 'Manufacturing' },
    { key: 'HC', label: 'Healthcare' },
    { key: 'BLD', label: 'Building' }
  ];
  var MODULE_GROUPS = {
    IT: [
      { title: 'Valuasi Downtime IT (Rp/jam)', fields: [
        { k: 'downtime_rate_crit_idr', label: 'Aset Kritis', hint: 'Core/gantry tol — dampak tertinggi', def: 5000000 },
        { k: 'downtime_rate_high_idr', label: 'Aset Penting', def: 2000000 },
        { k: 'downtime_rate_norm_idr', label: 'Aset Normal', def: 500000 }
      ]},
      { title: 'Ekonomi MTTR', fields: [
        { k: 'mttr_target_hours', label: 'Target MTTR (jam)', decimal: true, def: 2 },
        { k: 'mttr_actual_hours', label: 'MTTR Aktual (jam)', decimal: true, def: 3.4 },
        { k: 'mttr_incidents_mtd', label: 'Jumlah Insiden (MTD)', def: 12 },
        { k: 'mttr_cost_idr_per_hour', label: 'Biaya per Jam Ekstra (Rp)', def: 1500000 }
      ]},
      { title: 'Biaya Modal & Ambang', fields: [
        { k: 'idle_wacc_pct', label: 'WACC Aset Idle (%/tahun)', hint: 'Opportunity cost = nilai buku aset idle × WACC ÷ 12 (bulanan)', decimal: true, def: 12 },
        { k: 'idle_threshold_days', label: 'Ambang "Tidak Aktif" (hari)', def: 30 }
      ]}
    ],
    FLEET: [
      { title: 'BBM & Biaya Idle', fields: [
        { k: 'fuel_price_idr', label: 'Harga BBM (Rp/liter)', hint: 'Biaya BBM = liter Traccar × harga', def: FIN.FLEET_DEFAULTS.fuel_price_idr },
        { k: 'fleet_idle_fuel_lph', label: 'Konsumsi BBM saat Idle (L/jam)', decimal: true, def: FIN.FLEET_DEFAULTS.fleet_idle_fuel_lph },
        { k: 'fleet_driver_cost_idr_per_hour', label: 'Biaya Idle Non-BBM (Rp/jam)', hint: 'Upah driver dan beban lain selama mesin menyala tanpa bergerak', def: FIN.FLEET_DEFAULTS.fleet_driver_cost_idr_per_hour },
        { k: 'fleet_reefer_idle_idr_per_hour', label: 'Tambahan Idle Reefer (Rp/jam)', hint: 'Ditambahkan di atas tarif non-BBM, hanya kendaraan reefer', def: FIN.FLEET_DEFAULTS.fleet_reefer_idle_idr_per_hour }
      ]},
      { title: 'Cold-Chain · Faktor Keparahan (porsi nilai produk yang hilang)', fields: [
        { k: 'coldchain_ref_value_idr_per_unit', label: 'Nilai Referensi Produk (Rp/unit)', def: FIN.FLEET_DEFAULTS.coldchain_ref_value_idr_per_unit },
        { k: 'sev_factor_low', label: 'Faktor Rendah (0–1)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_factor_low },
        { k: 'sev_factor_med', label: 'Faktor Sedang (0–1)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_factor_med },
        { k: 'sev_factor_high', label: 'Faktor Tinggi (0–1)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_factor_high },
        { k: 'sev_factor_crit', label: 'Faktor Kritis (0–1)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_factor_crit }
      ]},
      { title: 'Batas Tingkat Keparahan (diambil yang lebih berat)', fields: [
        { k: 'sev_dur_low', label: 'Durasi Rendah ≤ (× toleransi)', decimal: true, hint: '≤ 1× toleransi = bukan excursion', def: FIN.FLEET_DEFAULTS.sev_dur_low },
        { k: 'sev_dev_low', label: 'Deviasi Rendah ≤ (°C)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_dev_low },
        { k: 'sev_dur_med', label: 'Durasi Sedang ≤ (× toleransi)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_dur_med },
        { k: 'sev_dev_med', label: 'Deviasi Sedang ≤ (°C)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_dev_med },
        { k: 'sev_dur_high', label: 'Durasi Tinggi ≤ (× toleransi)', decimal: true, hint: 'di atasnya = Kritis', def: FIN.FLEET_DEFAULTS.sev_dur_high },
        { k: 'sev_dev_high', label: 'Deviasi Tinggi ≤ (°C)', decimal: true, def: FIN.FLEET_DEFAULTS.sev_dev_high }
      ]}
    ],
    MFG: [
      { title: 'Energi & Biaya Produksi', fields: [
        { k: 'mfg_energy_tariff_idr_kwh', label: 'Tarif Energi (Rp/kWh)', hint: 'Dasar biaya energi & intensitas', def: 1450 },
        { k: 'mfg_downtime_loss_idr_per_hour', label: 'Downtime Loss (Rp/jam)', def: 3500000 },
        { k: 'mfg_quality_loss_idr_per_reject', label: 'Quality Loss (Rp/unit reject)', def: 25000 },
        { k: 'mfg_oee_target_pct', label: 'Target OEE (%)', decimal: true, def: 85 }
      ]}
    ],
    HC: [
      { title: 'Biaya Alat Medis & Lifecycle', fields: [
        { k: 'hc_cost_per_ready_hour_idr', label: 'Biaya per Ready-Hour (Rp/jam)', def: 120000 },
        { k: 'hc_calibration_cost_idr', label: 'Biaya Kalibrasi (Rp/siklus)', def: 1500000 },
        { k: 'hc_downtime_idr_per_hour', label: 'Downtime Alat (Rp/jam)', def: 800000 },
        { k: 'hc_replacement_wacc_pct', label: 'WACC Capital Plan (%/thn)', hint: 'replacement ranking', decimal: true, def: 10 }
      ]}
    ],
    BLD: [
      { title: 'Energi & Okupansi Gedung', fields: [
        { k: 'bld_energy_tariff_idr_kwh', label: 'Tarif Energi (Rp/kWh)', def: 1650 },
        { k: 'bld_vacant_space_idr_per_m2', label: 'Vacant Space Cost (Rp/m²/bln)', def: 180000 },
        { k: 'bld_energy_intensity_target', label: 'Target Intensitas Energi (kWh/m²/thn)', def: 220 }
      ]}
    ]
  };
  var PREVIEW_DRIVERS = {
    inactive: ['idle_threshold_days'],
    downtime: ['downtime_rate_crit_idr', 'downtime_rate_high_idr', 'downtime_rate_norm_idr'],
    sla: [],
    mttr: ['mttr_target_hours', 'mttr_actual_hours', 'mttr_incidents_mtd', 'mttr_cost_idr_per_hour'],
    opportunity: ['idle_wacc_pct', 'idle_threshold_days']
  };
  var DRIVING_FIELDS = {};
  Object.keys(PREVIEW_DRIVERS).forEach(function (k) { PREVIEW_DRIVERS[k].forEach(function (f) { DRIVING_FIELDS[f] = true; }); });
  var FIELDS_OF_TAB = {};
  MODULE_TABS.forEach(function (t) {
    var set = {};
    MODULE_GROUPS[t.key].forEach(function (g) { g.fields.forEach(function (f) { set[f.k] = true; }); });
    FIELDS_OF_TAB[t.key] = set;
  });
  var HEADLINE_PARTS = { inactive: true, downtime: true, opportunity: true };
  var MODULE_DEFAULTS = {};
  MODULE_TABS.forEach(function (t) {
    MODULE_GROUPS[t.key].forEach(function (g) { g.fields.forEach(function (f) { MODULE_DEFAULTS[f.k] = f.def; }); });
  });

  var st = {
    form: null, assets: [], events: [], slas: [],
    slaEvents: { events: [], windows: null },
    fleet: [], registry: [], vehicles: [],
    saved: false, busy: false, err: null, tab: 'IT',
    tickets: [], maintenance: [], costs: {}, periods: {}, dirty: false,
    closeOpen: false, closeAck: false, histOpen: false,
    reopenFor: null, reopenWhy: '', incFilter: 'all', incSearch: '',
    importMsg: null, importOpen: false,
    periode: null
  };
  var timers = [];
  var disposed = false;
  var impCleanup = null;
  var offPeriode = null;

  function moduleOfRow(a) {
    var reg = st.registry.find(function (r) { return r.code === a.asset_code; });
    return a.module || (reg && reg.module) || 'IT';
  }
  function sumMap(m) { return Object.keys(m || {}).reduce(function (n, k) { return n + m[k]; }, 0); }
  function tabLabel(key) {
    var t = MODULE_TABS.find(function (x) { return x.key === key; });
    return t ? t.label : key;
  }
  function registryByCode() {
    var o = {};
    st.registry.forEach(function (r) { o[r.code] = r; });
    return o;
  }
  function per() { return st.periods[st.periode] || { status: 'open', history: [] }; }
  function locked() { return per().status === 'closed'; }
  function ended() { return st.periode < PER.currentPeriode(); }
  function asOf() { return PER.asOfPeriod(st.periode); }
  function maps() {
    var itAssets = st.registry.filter(function (r) { return r.module === 'IT'; });
    return FC.costMaps({ tickets: st.tickets, costs: st.costs, maintenance: st.maintenance, periode: st.periode, assets: itAssets, vehicles: st.vehicles });
  }
  function computePreview() {
    if (!st.form) return null;
    var byCode = registryByCode();
    var m = maps();
    var mtd = st.events.filter(function (e) { return e.month === st.periode; });
    var itRows = st.assets.filter(function (a) { return moduleOfRow(a) === 'IT'; });
    var assetsCalc = FIN.withBookValue(itRows, byCode, st.form, asOf());
    var slasCalc = st.slas.map(function (c) { return FIN.withSlaFacts(c, st.slaEvents.events, asOf(), st.slaEvents.windows); });
    var cfo = FIN.computeCfo({ assets: assetsCalc, events: mtd, slas: slasCalc, settings: st.form, asOf: asOf(), recovery: sumMap(m.itRecovery) });
    var fl = FIN.computeFleetFinance({
      extraMaint: m.fleetMaint,
      vehicles: st.vehicles, finRows: st.fleet,
      costRows: st.assets.filter(function (a) { return moduleOfRow(a) === 'FLEET'; }),
      trips: tenantId ? TRIPS.loadTrips(tenantId) : [],
      excursions: tenantId ? CC.loadExcursions(tenantId) : [],
      compartments: tenantId ? CC.loadCompartments(tenantId) : [],
      settings: st.form, asOf: asOf(), periode: st.periode
    });
    return { cfo: cfo, fl: fl, itNoBook: assetsCalc.filter(function (a) { return !a.book_computed; }).length };
  }
  function tabTouchesPreview() {
    return Object.keys(FIELDS_OF_TAB[st.tab]).some(function (k) { return DRIVING_FIELDS[k]; });
  }
  function takenCodes() {
    var o = {};
    st.assets.forEach(function (a) { if (a.asset_code) o[a.asset_code] = true; });
    return o;
  }

  // ── NumInput formatting ────────────────────────────────────────────────
  function fmtNum(v, decimal) {
    if (v === '' || v == null || Number.isNaN(Number(v))) return '';
    return decimal ? String(v).replace('.', ',') : Number(v).toLocaleString('id-ID');
  }
  function parseNum(raw, decimal) {
    if (decimal) {
      var t = raw.replace(/[^\d.,]/g, '');
      var num = t.replace(',', '.');
      return (num === '' || num === '.') ? '' : Number(num);
    }
    var digits = raw.replace(/[^\d]/g, '');
    return digits === '' ? '' : Number(digits);
  }
  function tag(text, title) {
    return h`<span title="${title}" style="margin-left:7px;padding:1px 5px;border-radius:4px;font-size:9px;font-weight:600;letter-spacing:.03em;color:var(--text-300);white-space:nowrap;background:var(--bg-overlay);border:1px solid var(--border-dim)">${text}</span>`;
  }
  function numInput(opts) {
    var value = opts.value;
    return h`<input class="input" type="text" inputMode="${opts.decimal ? 'decimal' : 'numeric'}" data-num="${opts.key}" data-decimal="${opts.decimal ? '1' : '0'}"${opts.id ? h` id="${opts.id}"` : ''} value="${fmtNum(value, opts.decimal)}" style="${opts.style}"/>`;
  }
  function fieldHtml(labelText, hint, tagHtml, control, idText) {
    var id = idText || '';
    return h`<div style="margin-bottom:14px"><label${id ? h` for="${id}"` : ''} style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">${labelText}${tagHtml || ''}</label>${control}${hint ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${hint}</div>` : ''}</div>`;
  }

  // ── Sections ───────────────────────────────────────────────────────────
  function previewHtml(preview) {
    if (st.tab === 'FLEET') {
      var fl = preview.fl;
      var rows = [
        ['Biaya BBM', fl.fuel, 'liter Traccar × ' + FIN.idr(st.form.fuel_price_idr) + '/L'],
        ['Idle Cost', fl.idleCost, fl.rows.reduce(function (n, r) { return n + (r.hours || 0); }, 0) + ' jam idle mesin'],
        ['Fuel Variance', fl.fuelVariance, fl.why.fuelVar ? 'sebagian kendaraan tanpa sensor BBM' : 'liter sensor vs konsumsi standar'],
        ['Cold-chain Exposure', fl.exposure, fl.excursionCount + ' excursion di periode ini'],
        ['Cost per KM', fl.costPerKm, Number(fl.totalKm).toLocaleString('id-ID') + ' km']
      ];
      return h`<div style="font-size:10.5px;color:var(--text-300);margin-bottom:12px;line-height:1.55">Angka armada periode <b>${PER.asOfLabel(st.periode)}</b>, dihitung ulang setiap tarif diubah (belum disimpan). Rumus sama dengan Dashboard Finansial › Fleet.</div><div style="background:linear-gradient(135deg, rgba(255,45,85,.07), var(--bg-surface));border:1px solid rgba(255,45,85,.18);border-radius:var(--radius);padding:14px 16px;margin-bottom:12px"><div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:5px">Total Biaya Armada (TCO)</div><div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:var(--text-100)">${FIN.idr(fl.tco)}</div><div style="font-size:10px;color:var(--text-300);margin-top:6px">${fl.rows.length} kendaraan · penyusutan + biaya tetap + BBM + pemeliharaan + trip + idle + cold-chain</div></div>${rows.map(function (r) { return h`<div style="display:flex;justify-content:space-between;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--border-dim)"><div><div style="font-size:12px;color:var(--text-200)">${r[0]}</div><div style="font-size:10px;color:var(--text-300)">${r[2]}</div></div><div style="font-family:var(--font-mono);font-size:13px;font-weight:600;color:var(--text-100)">${r[1] == null ? '—' : FIN.idrShort(r[1])}</div></div>`; })}`;
    }
    var cfo = preview.cfo;
    var rows2 = [
      ['inactive', 'Beban Aset Tidak Aktif', cfo.inactiveBurden, cfo.inactiveCount + ' aset idle'],
      ['downtime', 'Dampak Downtime (MTD)', cfo.downtimeImpact, cfo.incidents + ' insiden'],
      ['sla', 'Eksposur Penalti SLA', cfo.slaExposure, cfo.slaAtRiskCount + ' kontrak berisiko'],
      ['mttr', 'Gap Biaya MTTR', cfo.mttrCostGap, 'aktual ' + cfo.actualMttr + 'j / target ' + cfo.mttrTarget + 'j'],
      ['opportunity', 'Opportunity Cost', cfo.opportunityCost, 'modal idle ' + FIN.idrShort(cfo.idleCapital)]
    ];
    var out = rows2.map(function (r) {
      var drivers = PREVIEW_DRIVERS[r[0]] || [];
      var live = drivers.some(function (k) { return FIELDS_OF_TAB[st.tab][k]; });
      var owner = null;
      MODULE_TABS.forEach(function (t) { if (!owner && drivers.some(function (k) { return FIELDS_OF_TAB[t.key][k]; })) owner = t; });
      var tagHtml = '';
      if (!live) {
        tagHtml = drivers.length
          ? tag('TAB ' + owner.key, 'Diatur di tab ' + owner.label + ' — field: ' + drivers.join(', '))
          : tag('DI LUAR HALAMAN', 'Parameternya ada di data kontrak SLA, bukan di tarif halaman ini');
      }
      return h`<div style="display:flex;justify-content:space-between;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--border-dim);opacity:${live ? 1 : .62}"><div><div style="font-size:12px;color:var(--text-200)">${HEADLINE_PARTS[r[0]] ? h`<span title="Ikut dijumlahkan ke Headline" style="margin-right:5px;color:var(--text-300);font-family:var(--font-mono)">∑</span>` : ''}${r[1]}${tagHtml}</div><div style="font-size:10px;color:var(--text-300)">${r[3]}</div></div><div style="font-family:var(--font-mono);font-size:13px;font-weight:600;color:var(--text-100)">${FIN.idrShort(r[2])}</div></div>`;
    });
    return h`<div style="font-size:10.5px;color:var(--text-300);margin-bottom:12px;line-height:1.55">Angka IT Infrastructure. Baris yang tidak digerakkan tab ${tabLabel(st.tab)} diberi penanda dan nilainya tidak akan berubah walau field di kiri disunting.</div><div style="background:linear-gradient(135deg, rgba(255,45,85,.07), var(--bg-surface));border:1px solid rgba(255,45,85,.18);border-radius:var(--radius);padding:14px 16px;margin-bottom:12px"><div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:5px">Headline Finansial (Sunk + Opportunity)</div><div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:var(--text-100)">${FIN.idr(cfo.headline)}</div><div style="font-size:10px;color:var(--text-300);margin-top:6px;line-height:1.5">Menjumlahkan tiga baris bertanda ∑ saja. Eksposur SLA (masih proyeksi, belum terjadi), Gap MTTR, dan BBM armada tidak termasuk — menjumlahkan keenam baris tidak akan cocok dengan angka ini.</div></div>${out}`;
  }

  function fleetTableHtml(preview) {
    var assetsTab = st.assets.filter(function (a) { return moduleOfRow(a) === st.tab; });
    var registryTab = st.registry.filter(function (r) { return r.module === st.tab; });
    var taken = takenCodes();
    var body = assetsTab.length === 0
      ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada kendaraan yang dibiayai — klik "Tambah Kendaraan"</td></tr>`
      : assetsTab.map(function (a) {
          var veh = st.vehicles.find(function (v) { return v.code === a.asset_code; });
          var bv = veh ? FIN.vehicleBookValue(veh, a.residual_value_idr, asOf()) : null;
          var op = preview && preview.fl && preview.fl.rows.find(function (r) { return r.code === a.asset_code; });
          var bvCell = bv
            ? h`<div><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${Number(bv.book).toLocaleString('id-ID')}</span><div style="font-size:10px;color:var(--text-300);margin-top:2px" title="Nilai indikatif untuk analisis biaya, bukan angka pembukuan">${bv.age >= bv.life ? 'Sudah habis disusutkan' : bv.age + '/' + bv.life + ' bln · susut ' + FIN.idrShort(bv.depPerMonth) + '/bln'} · asumsi beli 1 Jan ${bv.year}</div></div>`
            : h`<div><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">—</span><div style="font-size:10px;color:var(--warn);margin-top:2px">${veh ? 'Lengkapi data di Fleet Registry' : 'tidak ada di registry'}</div></div>`;
          var idleCell = (!op || op.idleDays == null)
            ? h`<span style="font-size:10px;color:var(--text-300)">belum ada trip</span>`
            : h`<span style="font-size:10px;color:${op.inactive ? 'var(--warn)' : 'var(--text-300)'}">${op.idleDays} hari — ${op.inactive ? 'masuk beban' : 'belum masuk beban (ambang ' + Number(st.form.idle_threshold_days || 30) + ')'}</span>`;
          var residWarn = veh && Number(a.residual_value_idr) > Number(veh.purchase_price_idr)
            ? h`<div style="font-size:10px;color:var(--down);margin-top:2px">Nilai Residu melebihi Harga Beli</div>` : '';
          var opts = registryTab.filter(function (r) { return r.code === a.asset_code || !taken[r.code]; })
            .map(function (r) { return h`<option value="${r.code}"${r.code === a.asset_code ? ' selected' : ''}>${r.code} · ${r.name}</option>`; });
          return h`<tr><td><select class="select w-full" data-asset-sel="${a.id}" style="padding:4px 6px;font-family:var(--font-mono);font-size:11px;width:240px;cursor:pointer"><option value="">— pilih kendaraan —</option>${opts}</select></td><td>${numInput({ key: 'monthly_cost', value: a.monthly_cost == null ? 0 : a.monthly_cost, style: 'padding:4px 6px;font-family:var(--font-mono);font-size:11px;width:120px' })}</td><td>${numInput({ key: 'consumption_std_l_100km', decimal: true, value: a.consumption_std_l_100km == null ? '' : a.consumption_std_l_100km, style: 'padding:4px 6px;font-family:var(--font-mono);font-size:11px;width:90px' })}</td><td>${numInput({ key: 'residual_value_idr', value: a.residual_value_idr == null ? 0 : a.residual_value_idr, style: 'padding:4px 6px;font-family:var(--font-mono);font-size:11px;width:120px' })}${residWarn}</td><td>${bvCell}</td><td>${veh ? h`<span class="badge badge-cyan" style="font-size:9.5px" title="Dari Traccar · tidak dapat diubah di sini">${String(veh.status || '—').toUpperCase()}</span>` : '—'}</td><td>${idleCell}</td><td><button type="button" class="btn-sm-ghost" aria-label="Hapus" data-action="fin-asset-remove" data-id="${a.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button></td></tr>`;
        });
    return h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between"><div><span class="sect-lbl">Data Biaya Kendaraan · Fleet &amp; Vehicle</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px;line-height:1.55">Kendaraan dipilih dari <b>Fleet Registry</b>. Masa pakai = Umur Ekonomis × 12 (Fleet Registry); usia dihitung dari 1 Januari Tahun Beli. Nilai Buku indikatif, bukan angka pembukuan.</div></div><button type="button" class="btn-sm-outline" data-action="fin-asset-add">${icon('Plus', 12)} Tambah Kendaraan</button></div><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>Kendaraan</th><th>Biaya Tetap/Bulan (Rp)</th><th>Konsumsi Standar (L/100 km)</th><th>Nilai Residu (Rp)</th><th>Nilai Buku (dihitung · per ${PER.asOfLabel(st.periode)})</th><th>Status</th><th>Tanpa trip</th><th></th></tr></thead><tbody>${body}</tbody></table></div></div></div>`;
  }

  function assetTableHtml(preview) {
    var src = SUMBER_ASET[st.tab];
    var assetsTab = st.assets.filter(function (a) { return moduleOfRow(a) === st.tab; });
    var registryTab = st.registry.filter(function (r) { return r.module === st.tab; });
    var byCode = registryByCode();
    var taken = takenCodes();
    var body = assetsTab.length === 0
      ? h`<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada ${src.satuan} yang dibiayai di modul ini — klik "Tambah ${st.tab === 'FLEET' ? 'Kendaraan' : 'Aset'}"</td></tr>`
      : assetsTab.map(function (a) {
          var reg = byCode[a.asset_code];
          var bv = reg ? FIN.assetBookValue(Object.assign({}, reg, {
            useful_life_months: a.useful_life_months || reg.useful_life_months || 48,
            residual_value_idr: a.residual_value_idr
          }), st.form, asOf()) : null;
          var bvCell = bv
            ? h`<div><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${Number(bv.book).toLocaleString('id-ID')}</span><div style="font-size:10px;color:var(--text-300);margin-top:2px">${bv.age}/${bv.life} bln · susut ${FIN.idrShort(bv.depPerMonth)}/bln</div></div>`
            : h`<div><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">—</span><div style="font-size:10px;color:var(--warn);margin-top:2px">${reg ? 'harga / tanggal beli belum diisi' : 'tidak ada di registry'}</div></div>`;
          var healthCell = reg
            ? h`<span class="badge ${HEALTH_BADGE[reg.status] || 'badge-unknown'}" style="font-size:9.5px" title="Dari Asset Registry · tidak dapat diubah di sini">${HEALTH_LABEL[reg.status] || reg.status}</span>`
            : h`<span style="font-size:11px;color:var(--text-300);font-style:italic">—</span>`;
          var amb = Number(st.form.idle_threshold_days || 30);
          var idleNote;
          if (!a.idle_since) idleNote = h`<div style="font-size:10px;color:var(--text-300);margin-top:3px">tidak dihitung</div>`;
          else if (String((reg && reg.status) || '').toLowerCase() === 'down') idleNote = h`<div style="font-size:10px;margin-top:3px;color:var(--down)">perangkat Down — dihitung di Dampak Downtime</div>`;
          else {
            var hari = Math.max(0, Math.floor((asOf() - new Date(a.idle_since)) / 86400000));
            var masuk = hari >= amb;
            idleNote = h`<div style="font-size:10px;margin-top:3px;color:${masuk ? 'var(--warn)' : 'var(--text-300)'}">${hari} hari — ${masuk ? 'masuk beban' : 'belum masuk beban (ambang ' + amb + ')'}</div>`;
          }
          var residWarn = Number(a.residual_value_idr) > Number((reg && reg.purchase_price_idr) || Infinity)
            ? h`<div style="font-size:10px;color:var(--down);margin-top:2px">Nilai Residu melebihi Harga Beli</div>` : '';
          var opts = registryTab.filter(function (r) { return r.code === a.asset_code || !taken[r.code]; })
            .map(function (r) { return h`<option value="${r.code}"${r.code === a.asset_code ? ' selected' : ''}>${r.code} · ${r.name} (${r.type})</option>`; });
          if (a.asset_code && !reg) opts.push(h`<option value="${a.asset_code}" selected>${a.asset_code} · tidak ada di registry</option>`);
          var selColor = a.asset_code && !reg ? 'color:var(--warn);' : '';
          var lifeVal = (a.useful_life_months == null || a.useful_life_months === '')
            ? ((reg && reg.useful_life_months) || 48) : a.useful_life_months;
          var critOpts = [['critical', 'Kritis'], ['high', 'Penting'], ['normal', 'Normal']]
            .map(function (o) { return h`<option value="${o[0]}"${(a.criticality || 'normal') === o[0] ? ' selected' : ''}>${o[1]}</option>`; });
          return h`<tr><td><select class="select w-full" data-asset-sel="${a.id}" style="width:230px;padding:4px 6px;font-family:var(--font-mono);font-size:11px;cursor:pointer;${selColor}"><option value="">— pilih ${st.tab === 'FLEET' ? 'kendaraan' : 'aset'} —</option>${opts}</select></td><td style="font-size:12px;color:${a.asset_name ? 'var(--text-200)' : 'var(--text-300)'}">${a.asset_name || '—'}</td><td>${numInput({ key: 'monthly_cost', value: a.monthly_cost == null ? 0 : a.monthly_cost, style: 'width:120px;padding:4px 6px;font-family:var(--font-mono);font-size:11px' })}</td><td>${numInput({ key: 'useful_life_months', value: lifeVal, style: 'width:70px;padding:4px 6px;font-family:var(--font-mono);font-size:11px' })}</td><td>${numInput({ key: 'residual_value_idr', value: a.residual_value_idr == null ? 0 : a.residual_value_idr, style: 'width:110px;padding:4px 6px;font-family:var(--font-mono);font-size:11px' })}${residWarn}</td><td>${bvCell}</td><td><select class="select w-full" data-asset-crit="${a.id}" style="width:100px;padding:4px 6px;font-size:11.5px;cursor:pointer">${critOpts}</select></td><td>${healthCell}</td><td><input class="input" type="date" data-asset-idle="${a.id}" style="width:130px;padding:4px 6px;font-family:var(--font-mono);font-size:11px" value="${a.idle_since || ''}"/>${idleNote}</td><td><button type="button" class="btn-sm-ghost" aria-label="Hapus" data-action="fin-asset-remove" data-id="${a.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button></td></tr>`;
        });
    return h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between"><div><span class="sect-lbl">Data Biaya Aset · ${tabLabel(st.tab)}</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">Sumber Beban Aset Tidak Aktif &amp; Opportunity Cost. Kode dipilih dari <b>${src.label}</b>; nama ikut otomatis. Isi Idle Sejak untuk memasukkan aset ke Beban Aset Tidak Aktif. Tabel ini hanya memuat ${src.satuan} modul ${tabLabel(st.tab)}.</div></div><button type="button" class="btn-sm-outline" data-action="fin-asset-add">${icon('Plus', 12)} Tambah ${st.tab === 'FLEET' ? 'Kendaraan' : 'Aset'}</button></div><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Nama Aset</th><th>Biaya/Bulan (Rp)</th><th>Masa Pakai (bln)</th><th>Nilai Residu (Rp)</th><th>Nilai Buku (dihitung · per ${PER.asOfLabel(st.periode)})</th><th>Kritikalitas</th><th>Kesehatan</th><th>Idle Sejak</th><th></th></tr></thead><tbody>${body}</tbody></table></div></div></div>`;
  }

  function incidentHtml(workRows) {
    var m = maps();
    var rows = workRows;
    var shown = rows.filter(function (r) {
      var okStatus = st.incFilter === 'all' || r.status === st.incFilter;
      var hay = (r.code + ' ' + (r.asset || '') + ' ' + (r.targetName || '')).toLowerCase();
      return okStatus && (!st.incSearch || hay.indexOf(st.incSearch.toLowerCase()) !== -1);
    });
    var total = rows.reduce(function (n, r) { return n + (r.status === 'filled' ? Number(r.amount) || 0 : 0); }, 0);
    function cnt(s) { return rows.filter(function (r) { return r.status === s; }).length; }
    var small = 'padding:4px 6px;font-size:11.5px';
    var stats = [
      ['Tiket selesai', rows.length],
      ['Sudah diisi', cnt('filled') + cnt('none')],
      ['Belum diisi', cnt('pending')],
      ['Total biaya', FIN.idrShort(total)]
    ];
    var statCells = stats.map(function (s) {
      var warn = s[0] === 'Belum diisi' && s[1];
      return h`<div style="background:${warn ? 'rgba(245,158,11,.10)' : 'var(--bg-overlay)'};border-radius:var(--radius);padding:8px 10px"><div style="font-size:10.5px;color:var(--text-300)">${s[0]}</div><div style="font-size:16px;font-weight:700;color:${warn ? 'var(--warn)' : 'var(--text-100)'}">${s[1]}</div></div>`;
    });
    var bodyRows;
    if (shown.length === 0) {
      bodyRows = h`<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${rows.length ? 'Tidak ada tiket dengan filter ini.' : 'Tidak ada tiket korektif yang selesai di ' + PER.periodeLabel(st.periode) + '.'}</td></tr>`;
    } else {
      bodyRows = shown.map(function (r) {
        var costCell = r.status === 'noasset'
          ? h`<span style="font-size:10.5px;color:var(--text-300)">tidak bisa dibebankan</span>`
          : numInput({ key: 'inc-amount:' + r.code, value: r.none ? 0 : r.amount, style: small + ';width:120px;font-family:var(--font-mono)' });
        var catCell = '';
        if (r.status !== 'noasset' && r.none) catCell = h`<span style="font-size:11px;color:var(--text-300)">—</span>`;
        else if (r.status !== 'noasset') {
          var catOpts = h`<option value="">— pilih —</option>` + FC.COST_CATEGORIES.map(function (c) {
            return h`<option value="${c}"${r.category === c ? ' selected' : ''}>${c}</option>`;
          });
          catCell = h`<div style="display:flex;gap:4px"><select class="select w-full" data-inc-cat="${r.code}" style="${small};width:110px">${catOpts}</select>${r.status === 'pending' ? h`<button type="button" class="btn-sm-ghost" style="padding:2px 6px;font-size:10.5px" data-action="fin-inc-none" data-code="${r.code}">Tanpa biaya</button>` : ''}</div>`;
        }
        var statusCell = h`<span class="badge ${INC_STATUS[r.status].cls}" style="font-size:9.5px">${INC_STATUS[r.status].label}</span>` + (r.none ? h`<button type="button" class="btn-sm-ghost" style="padding:0 4px;font-size:10px" data-action="fin-inc-ubah" data-code="${r.code}">ubah</button>` : '');
        return h`<tr style="opacity:${r.status === 'noasset' ? 0.6 : 1};${r.status === 'pending' ? 'background:rgba(245,158,11,.06);' : ''}"><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${r.code}</td><td style="font-size:11.5px;color:var(--text-300)">${String(r.closedAt).slice(0, 10)}${r.hours != null ? h`<div style="font-size:10px">${r.hours} jam</div>` : ''}</td><td style="font-size:12px">${r.targetName || h`<span style="font-size:10.5px;color:var(--warn)">aset belum diisi di tiket</span>`}</td><td style="font-size:12px">${r.title}</td><td>${costCell}</td><td>${catCell}</td><td>${statusCell}</td></tr>`;
      });
    }
    var schedTotal = FIN.idrShort(st.maintenance.filter(function (mm) {
      return (mm.status === 'completed' || mm.actual_cost_idr)
        && String(mm.done_at || mm.to_ts || '').slice(0, 7) === st.periode
        && (mm.module || (mm.scope === 'Armada' ? 'FLEET' : 'IT')) === st.tab;
    }).reduce(function (n, mm) { return n + Number(mm.actual_cost_idr || 0); }, 0));
    return h`<div id="sec-insiden" class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-top:16px;scroll-margin-top:16px"><div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:flex-start;gap:12px"><div><span class="sect-lbl">Biaya insiden · ${PER.periodeLabel(st.periode)}</span>${m.pending[st.tab] > 0 ? h`<span class="badge badge-warn" style="font-size:9px;margin-left:8px" title="Tiket korektif yang belum diisi biayanya">${m.pending[st.tab]} belum diisi</span>` : ''}<div style="font-size:10.5px;color:var(--text-300);margin-top:2px;line-height:1.55">Tiket <b>korektif</b> modul ${tabLabel(st.tab)} yang selesai di periode ini. Isi biaya pemulihan dari invoice — ${st.tab === 'FLEET' ? 'masuk ke Pemeliharaan kendaraan.' : 'masuk ke Dampak Downtime dan TCO aset.'} Data tiket hanya dibaca.</div></div><div style="display:flex;gap:6px"><button type="button" class="btn-sm-outline" data-action="fin-inc-import">${icon('Upload', 12)} Import Excel</button></div></div>${st.importMsg ? h`<div style="padding:8px 16px;font-size:11.5px;background:var(--bg-overlay);border-bottom:1px solid var(--border-dim)">${st.importMsg.ok} baris biaya insiden diimpor.<button type="button" class="btn-sm-ghost" style="margin-left:8px;padding:0 6px" data-action="fin-inc-msg-close">Tutup</button></div>` : ''}<div style="display:grid;grid-template-columns:repeat(4, minmax(0,1fr));gap:10px;padding:12px 16px">${statCells}</div><div style="display:flex;gap:8px;padding:0 16px 10px"><select class="select w-full" data-field="fin-inc-filter" style="${small};width:150px"><option value="all"${st.incFilter === 'all' ? ' selected' : ''}>Semua status</option><option value="pending"${st.incFilter === 'pending' ? ' selected' : ''}>Belum diisi</option><option value="filled"${st.incFilter === 'filled' ? ' selected' : ''}>Diisi</option><option value="none"${st.incFilter === 'none' ? ' selected' : ''}>Tanpa biaya</option><option value="noasset"${st.incFilter === 'noasset' ? ' selected' : ''}>Tanpa aset</option></select><input class="input" data-field="fin-inc-search" placeholder="Cari no. tiket atau aset" style="${small};flex:1" value="${st.incSearch}"/></div><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>No. Tiket</th><th>Selesai</th><th>${st.tab === 'FLEET' ? 'Kendaraan' : 'Aset'}</th><th>Judul</th><th>Biaya Pemulihan (Rp)</th><th>Kategori</th><th>Status</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div><div data-finance-imp-host></div><div style="padding:10px 16px;border-top:1px solid var(--border-dim);font-size:10.5px;color:var(--text-300)">Biaya pemeliharaan <b>terjadwal</b> tidak diisi di sini — diambil dari Biaya Aktual Maintenance Window yang sudah selesai (${schedTotal} di ${PER.periodeLabel(st.periode)}).</div></div>`;
  }

  function closeModalHtml(preview) {
    var m = maps();
    var pendingAll = m.pending.IT + m.pending.FLEET;
    var mwRunning = st.maintenance.filter(function (mm) {
      return !(mm.status === 'completed' || mm.actual_cost_idr)
        && String(mm.from_ts || '').slice(0, 7) <= st.periode
        && String(mm.to_ts || '').slice(0, 7) >= st.periode;
    }).length;
    var noBook = preview.itNoBook + preview.fl.rows.filter(function (r) { return !r.bv; }).length;
    var excNoQty = preview.fl.excursions.filter(function (e) { return e.sev && e.sev.level > 0 && e.exposure == null; }).length;
    var checks = [
      { ok: !st.dirty, warn: true, text: st.dirty ? 'Ada perubahan tarif yang belum disimpan' : 'Tarif sudah disimpan', go: 'sec-tarif' },
      { ok: !pendingAll, warn: true, text: pendingAll ? pendingAll + ' tiket insiden belum diisi biayanya' : 'Semua tiket insiden sudah diisi', go: 'sec-insiden', goTab: m.pending.IT ? 'IT' : 'FLEET' },
      { ok: !mwRunning, warn: true, text: mwRunning ? mwRunning + ' maintenance window belum selesai' : 'Tidak ada maintenance window yang berlangsung' },
      { ok: !noBook, warn: false, text: noBook ? noBook + ' aset/kendaraan tanpa data pembelian · Nilai Buku tetap kosong' : 'Semua aset & kendaraan punya data pembelian' },
      { ok: !excNoQty, warn: false, text: excNoQty ? excNoQty + ' excursion tanpa jumlah produk terdampak' : 'Tidak ada excursion tanpa jumlah produk terdampak' }
    ];
    var warnings = checks.filter(function (c) { return !c.ok && c.warn; }).length;
    var rows = checks.map(function (c, i) {
      var bg = !c.ok && c.warn ? 'background:rgba(245,158,11,.08);' : '';
      var col = !c.ok && c.warn ? 'var(--warn)' : !c.ok ? 'var(--text-300)' : 'var(--text-200)';
      var ic = c.ok ? icon('Check', 14, { style: 'color:var(--up)' })
        : c.warn ? icon('AlertTriangle', 14, { style: 'color:var(--warn)' })
        : icon('Info', 14, { style: 'color:var(--text-300)' });
      var goBtn = !c.ok && c.go ? h`<button type="button" class="btn-sm-ghost" style="padding:0 6px;font-size:11px" data-action="fin-close-go" data-section="${c.go}"${c.goTab ? h` data-tab="${c.goTab}"` : ''}>Buka</button>` : '';
      return h`<div style="display:flex;gap:8px;align-items:center;padding:8px 10px;font-size:12px;border-top:${i ? '1px solid var(--border-dim)' : 'none'};${bg}">${ic}<span style="flex:1;color:${col}">${c.text}</span>${goBtn}</div>`;
    });
    return h`<div data-action="fin-close-backdrop" style="position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="Tutup periode" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);width:540px;max-width:92vw;padding:20px"><h2 style="font-size:16px;font-weight:700;color:var(--text-100)">Tutup periode ${PER.periodeLabel(st.periode)}</h2><div style="font-size:12px;color:var(--text-300);margin:4px 0 14px;line-height:1.55">Angka semua modul untuk ${PER.periodeLabel(st.periode)} akan dikunci beserta tarif yang dipakai. Perubahan setelah ini hanya berlaku untuk periode berikutnya.</div><div style="font-size:12px;font-weight:600;margin-bottom:6px">Pemeriksaan data</div><div style="border:1px solid var(--border-dim);border-radius:var(--radius)">${rows}</div><div style="font-size:12px;font-weight:600;margin:14px 0 6px">Angka yang akan dikunci</div><div style="display:grid;grid-template-columns:repeat(3, minmax(0,1fr));gap:8px">${[['Total Financial Exposure IT', preview.cfo.headline], ['Dampak Downtime IT', preview.cfo.downtimeImpact], ['TCO armada', preview.fl.tco]].map(function (r) { return h`<div style="background:var(--bg-overlay);border-radius:var(--radius);padding:8px 10px"><div style="font-size:10.5px;color:var(--text-300)">${r[0]}</div><div style="font-family:var(--font-mono);font-size:13px;font-weight:700">${FIN.idrShort(r[1])}</div></div>`; })}</div>${warnings > 0 ? h`<label style="display:flex;gap:8px;align-items:flex-start;margin:14px 0 0;font-size:12px;color:var(--text-200)"><input class="input" type="checkbox" data-field="fin-close-ack" style="margin-top:2px"${st.closeAck ? ' checked' : ''}/>Saya paham ${warnings} peringatan di atas: biaya yang belum diisi dihitung 0 dan maintenance yang berlangsung belum ikut.</label>` : ''}<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button type="button" class="btn-sm-outline" data-action="fin-close-cancel">Batal</button><button type="button" class="btn-sm-primary" data-action="fin-close-confirm"${warnings > 0 && !st.closeAck ? ' disabled' : ''}>${icon('Lock', 13)} Tutup periode</button></div></div></div>`;
  }

  function histModalHtml() {
    var rows = PER.periodeOptions(12).filter(function (o) { return o.value < PER.currentPeriode(); }).map(function (o) {
      var p = st.periods[o.value] || { status: 'open', history: [] };
      var hist = (p.history || []).length === 0 ? '—' : (p.history || []).map(function (hh) {
        return h`<div>${new Date(hh.at).toLocaleString('id-ID')} · ${hh.action} oleh ${hh.by}${hh.reason ? ' — "' + hh.reason + '"' : ''}</div>`;
      });
      var act = '';
      if (p.status === 'closed') {
        act = st.reopenFor === o.value
          ? h`<div style="display:flex;gap:4px"><input class="input" data-field="fin-reopen-why" placeholder="Alasan wajib" style="padding:3px 6px;font-size:11px;width:140px" value="${st.reopenWhy}"/><button type="button" class="btn-sm-primary" data-action="fin-reopen-confirm" data-period="${o.value}" style="padding:2px 8px;font-size:11px"${st.reopenWhy.trim() ? '' : ' disabled'}>Buka</button></div>`
          : h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="fin-reopen-start" data-period="${o.value}">Buka kembali</button>`;
      }
      return h`<tr><td style="font-size:12px">${o.label}</td><td><span class="badge ${p.status === 'closed' ? 'badge-unknown' : 'badge-up'}" style="font-size:9.5px">${p.status === 'closed' ? 'Terkunci' : 'Terbuka'}</span></td><td style="font-size:10.5px;color:var(--text-300)">${hist}</td><td>${act}</td></tr>`;
    });
    return h`<div data-action="fin-hist-backdrop" style="position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="Riwayat periode" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);width:600px;max-width:92vw;padding:20px"><h2 style="font-size:16px;font-weight:700;color:var(--text-100);margin-bottom:12px">Riwayat periode</h2><div class="table-container"><table class="table dtable"><thead><tr><th>Periode</th><th>Status</th><th>Riwayat</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div style="display:flex;justify-content:flex-end;margin-top:12px"><button type="button" class="btn-sm-outline" data-action="fin-hist-close">Tutup</button></div></div></div>`;
  }

  function render() {
    if (disposed) return;
    if (!st.form) {
      el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat pengaturan…'}</div>`);
      return;
    }
    var preview = computePreview();
    var p = per();
    var isLocked = locked();
    var isEnded = ended();
    var touches = tabTouchesPreview();
    var groups = MODULE_GROUPS[st.tab].map(function (g) {
      var fields = g.fields.map(function (fld) {
        var tagHtml = (touches && !DRIVING_FIELDS[fld.k])
          ? tag('TIDAK DI PANEL', 'Nilainya tersimpan, tetapi belum dibaca satu pun angka di panel pratinjau') : '';
        var ctrl = numInput({ key: 'rate:' + fld.k, id: 'fin-' + fld.k, decimal: !!fld.decimal, value: st.form[fld.k] == null ? '' : st.form[fld.k], style: 'font-family:var(--font-mono);width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box' });
        return fieldHtml(fld.label, fld.hint, tagHtml, ctrl, 'fin-' + fld.k);
      });
      return h`<div style="margin-bottom:16px"><div style="font-size:11px;font-weight:600;color:var(--text-200);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px">${g.title}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">${fields}</div></div>`;
    });
    var assetSection;
    if (!SUMBER_ASET[st.tab]) {
      assetSection = h`<div class="card p-[15px] gap-0" style="font-size:11.5px;color:var(--text-300);line-height:1.6">Modul ${tabLabel(st.tab)} belum punya registry aset, jadi belum ada data biaya aset yang bisa dipetakan di sini. Tarifnya tetap tersimpan dan dipakai engine modulnya.</div>`;
    } else if (st.tab === 'FLEET') {
      assetSection = fleetTableHtml(preview);
    } else {
      assetSection = assetTableHtml(preview);
    }
    var incidentSection = '';
    var workRows = null;
    if (SUMBER_ASET[st.tab]) {
      var itAssets = st.registry.filter(function (r) { return r.module === 'IT'; });
      var modAssets = st.registry.filter(function (r) { return r.module === st.tab; });
      workRows = FC.incidentWorklist({ tickets: st.tickets, module: st.tab, periode: st.periode, assets: st.tab === 'BLD' ? modAssets : itAssets, vehicles: st.vehicles, costs: st.costs });
      incidentSection = incidentHtml(workRows);
    }
    var periodeOpts = PER.periodeOptions(12).map(function (o) {
      return h`<option value="${o.value}"${o.value === st.periode ? ' selected' : ''}>${o.label}</option>`;
    });
    var badgeTitle = isLocked
      ? 'Ditutup ' + new Date(p.closed_at).toLocaleString('id-ID') + ' oleh ' + p.closed_by
      : 'Periode masih dapat diubah';
    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Pengaturan Keuangan</h1><div class="page-sub">Tarif &amp; parameter biaya per modul (IT · Fleet · Manufacturing · Healthcare · Building) — dipakai financial engine &amp; Dashboard Finansial · tanggal acuan <b>${PER.asOfLabel(st.periode)}</b> · ${tenantName || 'PT Lintas Tol Tbk'}</div></div><div style="display:flex;align-items:flex-end;gap:8px"><div><label for="fin-periode" style="display:block;font-size:10.5px;color:var(--text-300);margin-bottom:4px;letter-spacing:.03em">Periode acuan</label><select class="select w-full" id="fin-periode" data-field="fin-periode" style="width:auto;padding:6px 10px;font-size:12px">${periodeOpts}</select></div><span class="badge ${isLocked ? 'badge-unknown' : 'badge-up'}" style="margin-bottom:6px" title="${badgeTitle}">${isLocked ? icon('Lock', 10) + ' Terkunci per ' + new Date(p.closed_at).toLocaleDateString('id-ID') : 'Terbuka'}</span>${!isLocked ? h`<button type="button" class="btn-sm-outline" data-action="fin-close-open" title="${isEnded ? 'Kunci angka semua modul untuk periode ini' : 'Periode yang masih berjalan belum bisa ditutup'}"${isEnded ? '' : ' disabled'}>${icon('Lock', 13)} Tutup periode</button>` : ''}<button type="button" class="btn-sm-outline" data-action="fin-hist-open">${icon('History', 13)} Riwayat</button><button type="button" class="btn-sm-primary" data-action="fin-save" style="min-width:130px;justify-content:center"${(st.busy || isLocked) ? ' disabled' : ''}>${icon('Save', 13)} ${st.saved ? '✓ Tersimpan' : 'Simpan Tarif'}</button></div></div>${isLocked ? h`<div class="card p-[15px] gap-0" style="font-size:12px;color:var(--text-200);margin-bottom:14px;display:flex;gap:8px;align-items:center">${icon('Lock', 14)} Periode ${PER.periodeLabel(st.periode)} sudah ditutup. Semua isian hanya dapat dibaca; buka kembali lewat Riwayat bila perlu koreksi.</div>` : ''}${st.err ? h`<div class="card p-[15px] gap-0" style="border-color:var(--down);color:var(--down);font-size:12px;margin-bottom:14px">${st.err}</div>` : ''}<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">${MODULE_TABS.map(function (t) { return h`<button type="button" class="${st.tab === t.key ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="fin-tab" data-tab="${t.key}">${t.label}</button>`; })}</div><fieldset${isLocked ? ' disabled' : ''} style="border:0;padding:0;margin:0;min-width:0"><div id="sec-tarif" style="display:grid;grid-template-columns:1.4fr 1fr;gap:16px;margin-bottom:16px;scroll-margin-top:16px"><div class="card p-[15px] gap-0"><div class="sect-hdr" style="display:flex;align-items:center;gap:7px;margin-bottom:12px">${icon('SlidersHorizontal', 14, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Tarif &amp; Parameter Biaya · ${tabLabel(st.tab)}</span></div>${groups}</div><div class="card p-[15px] gap-0" style="align-self:flex-start;position:sticky;top:8px"><div class="sect-hdr" style="display:flex;align-items:center;gap:7px;margin-bottom:12px">${icon('Calculator', 14, { style: 'color:var(--warn)' })}<span class="sect-lbl">Dampak Tarif ke Angka Finansial</span></div>${previewHtml(preview)}</div></div>${assetSection}${incidentSection}</fieldset>${st.closeOpen && preview ? closeModalHtml(preview) : ''}${st.histOpen ? histModalHtml() : ''}</div>`);
    if (st.importOpen && !impCleanup && workRows) {
      var host = el.querySelector('[data-finance-imp-host]');
      if (host && window.__financeImport) {
        impCleanup = window.__financeImport.mount(host, {
          XLSX: xlsxLib, XLSXREAD: xlsxReadLib,
          periodeLabel: PER.periodeLabel(st.periode),
          rows: workRows,
          categories: FC.COST_CATEGORIES,
          onImport: simpanImpor,
          onClose: function () { st.importOpen = false; if (impCleanup) { impCleanup(); impCleanup = null; } if (!disposed) render(); }
        });
      }
    }
  }

  function simpanImpor(baris) {
    var next = st.costs;
    baris.forEach(function (b) {
      next = FC.saveIncidentCost(tenantId, b.code, {
        amount: b.amount, none: b.amount === 0,
        category: b.category || 'Lainnya', note: b.note || null
      });
    });
    st.costs = next;
    st.importMsg = { ok: baris.length, gagal: [] };
  }

  function load() {
    if (!tenantId) return;
    var sync = Promise.resolve();
    try {
      sync = Promise.resolve(BLDT.syncWorkOrdersToTickets(tenantId, BLDOPS.WorkOrders.load(tenantId))).catch(function () {});
    } catch (e) { sync = Promise.resolve(); }
    sync.then(function () {
      return Promise.all([
        API.getFinanceSettings(tenantId),
        API.AssetFinancials.list(tenantId),
        API.DowntimeEvents.list(tenantId),
        API.SlaContracts.list(tenantId),
        API.FleetFinancials.list(tenantId),
        API.Assets.list(tenantId),
        API.Vehicles.list(tenantId),
        API.Tickets.list(tenantId),
        API.Maintenance.list(tenantId),
        App.lib('lib/xlsx.js'),
        App.lib('lib/xlsxRead.js')
      ]);
    }).then(function (res) {
      if (disposed) return;
      var fs = res[0];
      st.form = Object.assign({}, MODULE_DEFAULTS, FIN.DEFAULT_SETTINGS, fs || {});
      st.tickets = res[7] || []; st.maintenance = res[8] || [];
      st.costs = FC.loadIncidentCosts(tenantId);
      st.periods = FC.loadPeriods(tenantId);
      st.dirty = false;
      st.assets = res[1] || []; st.events = res[2] || []; st.slas = res[3] || [];
      st.fleet = res[4] || []; st.vehicles = res[6] || [];
      var reg = res[5] || []; var veh = res[6] || [];
      st.registry = (reg || []).map(function (r) { return Object.assign({}, r, { module: 'IT' }); })
        .concat((veh || []).map(function (v) {
          return { module: 'FLEET', code: v.code, name: [v.plate, v.brand, v.model].filter(Boolean).join(' · '), type: 'Kendaraan' };
        }))
        .concat(BLD.loadBldSystems(tenantId).map(function (b) {
          return { module: 'BLD', code: b.code, name: BLD.assetName(b), type: b.type };
        }));
      xlsxLib = res[9]; xlsxReadLib = res[10];
      render();
    }).catch(function (e) { if (!disposed) { st.err = e.message; render(); } });
  }
  var xlsxLib = null, xlsxReadLib = null;

  function loadSla() {
    if (!tenantId) return;
    DT.loadSlaInputs(tenantId, asOf()).then(function (v) {
      if (!disposed) { st.slaEvents = v; render(); }
    }).catch(function () { if (!disposed) { st.slaEvents = { events: [], windows: null }; render(); } });
  }

  function editAsset(row, patch) {
    st.assets = st.assets.map(function (a) { return a.id === row.id ? Object.assign({}, a, patch) : a; });
  }
  function updateAsset(row, patch) {
    editAsset(row, patch);
    return API.AssetFinancials.update(row.id, patch).catch(function (e) { st.err = e.message; load(); });
  }
  function addAsset() {
    var payload = {
      module: st.tab,
      asset_code: '', asset_name: '', monthly_cost: 0,
      book_value: 0, criticality: 'normal'
    };
    if (st.tab === 'FLEET') { payload.consumption_std_l_100km = ''; payload.residual_value_idr = 0; }
    else { payload.useful_life_months = 48; payload.residual_value_idr = 0; }
    API.AssetFinancials.create(tenantId, payload).then(function (created) {
      if (disposed) return;
      st.assets = st.assets.concat(created);
      render();
    }).catch(function (e) { if (!disposed) { st.err = e.message; render(); } });
  }
  function pickAsset(row, code) {
    var reg = registryByCode()[code];
    return updateAsset(row, { asset_code: code, asset_name: reg ? reg.name : '' });
  }
  function removeAsset(row) {
    st.assets = st.assets.filter(function (a) { return a.id !== row.id; });
    API.AssetFinancials.remove(row.id).catch(function (e) { st.err = e.message; load(); });
  }
  function setCost(code, patch) { st.costs = FC.saveIncidentCost(tenantId, code, patch); }
  function setRate(k, v) {
    st.dirty = true;
    if (st.form) st.form[k] = v === '' ? '' : Number(v);
  }
  function goSection(id) {
    setTimeout(function () {
      var n = document.getElementById(id);
      if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }
  function handleSave() {
    if (!st.form || st.busy) return;
    st.busy = true; st.err = null;
    var patch = {};
    MODULE_TABS.forEach(function (t) {
      MODULE_GROUPS[t.key].forEach(function (g) {
        g.fields.forEach(function (fld) { patch[fld.k] = Number(st.form[fld.k]) || 0; });
      });
    });
    API.saveFinanceSettings(tenantId, patch).then(function () {
      st.saved = true; st.dirty = false;
      timers.push(setTimeout(function () { st.saved = false; if (!disposed) render(); }, 1500));
    }).catch(function (e) { st.err = e.message; }).then(function () {
      st.busy = false;
      if (!disposed) render();
    });
  }
  function doClosePeriod() {
    var preview = computePreview();
    if (!preview) return;
    var m = maps();
    var snapshot = {
      it_headline: preview.cfo.headline, it_downtime: preview.cfo.downtimeImpact,
      fleet_tco: preview.fl.tco, incident_costs: sumMap(m.itRecovery) + sumMap(m.fleetMaint),
      settings: st.form, at: new Date().toISOString(),
      exec: CFO.execSnapshot(CFO.computeExecutive({
        tenantId: tenantId, finRows: st.assets, events: st.events, slas: st.slas, settings: st.form,
        registry: st.registry.filter(function (r) { return r.module === 'IT'; }), tickets: st.tickets, maintenance: st.maintenance,
        fleetFin: st.fleet, vehicles: st.vehicles,
        trips: TRIPS.loadTrips(tenantId), excursions: CC.loadExcursions(tenantId), compartments: CC.loadCompartments(tenantId)
      }, st.periode, st.slaEvents))
    };
    st.periods = FC.closePeriod(tenantId, st.periode, 'Company Admin', snapshot);
    st.closeOpen = false;
  }

  function findAssetRow(id) { return st.assets.find(function (a) { return String(a.id) === String(id); }); }
  function findIncRow(code) {
    var itAssets = st.registry.filter(function (r) { return r.module === 'IT'; });
    var modAssets = st.registry.filter(function (r) { return r.module === st.tab; });
    var rows = FC.incidentWorklist({ tickets: st.tickets, module: st.tab, periode: st.periode, assets: st.tab === 'BLD' ? modAssets : itAssets, vehicles: st.vehicles, costs: st.costs });
    return rows.find(function (r) { return r.code === code; });
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'fin-tab') { st.tab = t.getAttribute('data-tab'); render(); return; }
    if (act === 'fin-save') { handleSave(); render(); return; }
    if (act === 'fin-close-open') { st.closeAck = false; st.closeOpen = true; render(); return; }
    if (act === 'fin-close-cancel') { st.closeOpen = false; render(); return; }
    if (act === 'fin-close-confirm') { doClosePeriod(); render(); return; }
    if (act === 'fin-close-go') {
      var sec = t.getAttribute('data-section');
      var tab = t.getAttribute('data-tab');
      st.closeOpen = false;
      if (tab) st.tab = tab;
      render();
      goSection(sec);
      return;
    }
    if (act === 'fin-close-backdrop') { if (e.target === t) { st.closeOpen = false; render(); } return; }
    if (act === 'fin-hist-open') { st.histOpen = true; render(); return; }
    if (act === 'fin-hist-close') { st.histOpen = false; render(); return; }
    if (act === 'fin-hist-backdrop') { if (e.target === t) { st.histOpen = false; render(); } return; }
    if (act === 'fin-reopen-start') { st.reopenFor = t.getAttribute('data-period'); st.reopenWhy = ''; render(); return; }
    if (act === 'fin-reopen-confirm') {
      var per2 = t.getAttribute('data-period');
      st.periods = FC.reopenPeriod(tenantId, per2, 'Company Admin', st.reopenWhy.trim());
      st.reopenFor = null; st.reopenWhy = '';
      render();
      return;
    }
    if (act === 'fin-asset-add') { addAsset(); return; }
    if (act === 'fin-asset-remove') {
      var row = findAssetRow(t.getAttribute('data-id'));
      if (row) { removeAsset(row); render(); }
      return;
    }
    if (act === 'fin-inc-import') { st.importOpen = true; render(); return; }
    if (act === 'fin-inc-msg-close') { st.importMsg = null; render(); return; }
    if (act === 'fin-inc-none') {
      setCost(t.getAttribute('data-code'), { none: true, amount: 0 });
      render();
      return;
    }
    if (act === 'fin-inc-ubah') {
      setCost(t.getAttribute('data-code'), { none: false, amount: '' });
      render();
      return;
    }
  }

  function applyNumCommit(input) {
    var key = input.getAttribute('data-num');
    var decimal = input.getAttribute('data-decimal') === '1';
    var raw = input.value;
    var v = parseNum(raw, decimal);
    if (key.indexOf('rate:') === 0) {
      setRate(key.slice(5), v);
      input.value = fmtNum(v, decimal);
      return;
    }
    if (key.indexOf('inc-amount:') === 0) {
      var code = key.slice(11);
      var r = findIncRow(code);
      if (r) setCost(code, { amount: v === '' ? '' : Number(v), none: false, category: r.category || 'Sparepart' });
      input.value = fmtNum(v, decimal);
      return;
    }
    // asset cell commit
    var tr = input.closest ? input.closest('tr') : null;
    var sel = tr ? tr.querySelector('[data-asset-sel]') : null;
    var id = sel ? sel.getAttribute('data-asset-sel') : null;
    var row = id ? findAssetRow(id) : null;
    if (!row) return;
    var patch = {};
    if (key === 'monthly_cost') patch.monthly_cost = v === '' ? 0 : v;
    else if (key === 'residual_value_idr') patch.residual_value_idr = v === '' ? 0 : v;
    else if (key === 'consumption_std_l_100km') patch.consumption_std_l_100km = v;
    else if (key === 'useful_life_months') patch.useful_life_months = v === '' ? 48 : Math.min(600, Math.max(1, Math.round(v)));
    else return;
    if (key === 'useful_life_months') { input.value = fmtNum(patch.useful_life_months, false); }
    else if (key !== 'consumption_std_l_100km') { input.value = fmtNum(v, decimal); }
    updateAsset(row, patch).then(function () { if (!disposed) render(); });
  }

  function onInput(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-num')) {
      var key = t.getAttribute('data-num');
      var decimal = t.getAttribute('data-decimal') === '1';
      var v = parseNum(t.value, decimal);
      var caret = t.selectionStart;
      var newText = fmtNum(v, decimal);
      if (key.indexOf('rate:') === 0) setRate(key.slice(5), v);
      else if (key.indexOf('inc-amount:') === 0) {
        var code = key.slice(11);
        var r = findIncRow(code);
        if (r) setCost(code, { amount: v === '' ? '' : Number(v), none: false, category: r.category || 'Sparepart' });
      } else {
        var tr = t.closest ? t.closest('tr') : null;
        var sel = tr ? tr.querySelector('[data-asset-sel]') : null;
        var id = sel ? sel.getAttribute('data-asset-sel') : null;
        var row = id ? findAssetRow(id) : null;
        if (row) {
          if (key === 'monthly_cost') editAsset(row, { monthly_cost: v === '' ? 0 : v });
          else if (key === 'residual_value_idr') editAsset(row, { residual_value_idr: v === '' ? 0 : v });
          else if (key === 'consumption_std_l_100km') editAsset(row, { consumption_std_l_100km: v });
          else if (key === 'useful_life_months') editAsset(row, { useful_life_months: v });
        }
      }
      if (document.activeElement === t) {
        t.value = newText;
        try { if (caret != null) t.setSelectionRange(caret, caret); } catch (err) {}
      }
      return;
    }
    if (t.hasAttribute('data-field')) {
      var f = t.getAttribute('data-field');
      if (f === 'fin-inc-search') {
        st.incSearch = t.value;
        var caret2 = t.selectionStart;
        render();
        var again = el.querySelector('[data-field="fin-inc-search"]');
        if (again && document.activeElement !== again) { again.focus(); try { again.setSelectionRange(caret2, caret2); } catch (err) {} }
        return;
      }
      if (f === 'fin-reopen-why') { st.reopenWhy = t.value; render(); }
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-field')) {
      var f = t.getAttribute('data-field');
      if (f === 'fin-periode') {
        st.periode = t.value;
        PER.setPeriode(t.value);
        if (impCleanup) { impCleanup(); impCleanup = null; }
        st.importOpen = false;
        loadSla();
        render();
        return;
      }
      if (f === 'fin-inc-filter') { st.incFilter = t.value; render(); return; }
      if (f === 'fin-close-ack') {
        st.closeAck = t.checked;
        render();
        var cb = el.querySelector('[data-field="fin-close-ack"]');
        if (cb && document.activeElement !== cb) cb.focus();
        return;
      }
    }
    if (t.hasAttribute('data-asset-sel')) {
      var row = findAssetRow(t.getAttribute('data-asset-sel'));
      if (row) pickAsset(row, t.value).then(function () { if (!disposed) render(); });
      return;
    }
    if (t.hasAttribute('data-asset-crit')) {
      var row2 = findAssetRow(t.getAttribute('data-asset-crit'));
      if (row2) updateAsset(row2, { criticality: t.value }).then(function () { if (!disposed) render(); });
      return;
    }
    if (t.hasAttribute('data-asset-idle')) {
      var row3 = findAssetRow(t.getAttribute('data-asset-idle'));
      if (row3) updateAsset(row3, { idle_since: t.value || null }).then(function () { if (!disposed) render(); });
      return;
    }
    if (t.hasAttribute('data-inc-cat')) {
      setCost(t.getAttribute('data-inc-cat'), { category: t.value });
      render();
      return;
    }
  }

  function onFocusOut(e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-num')) applyNumCommit(t);
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if (st.closeOpen) { st.closeOpen = false; render(); }
      else if (st.histOpen) { st.histOpen = false; render(); }
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('focusout', onFocusOut);
  el.addEventListener('keydown', onKeydown);

  st.periode = PER.getPeriode();
  offPeriode = PER.onPeriodeChange(function (ym) {
    st.periode = ym;
    if (impCleanup) { impCleanup(); impCleanup = null; }
    st.importOpen = false;
    loadSla();
    if (!disposed) render();
  });

  loadSla();
  load();
  render();

  return function cleanup() {
    disposed = true;
    timers.forEach(clearTimeout);
    timers = [];
    if (offPeriode) { try { offPeriode(); } catch (e) {} offPeriode = null; }
    if (impCleanup) { try { impCleanup(); } catch (e) {} impCleanup = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('focusout', onFocusOut);
    el.removeEventListener('keydown', onKeydown);
    el.innerHTML = '';
  };
});
