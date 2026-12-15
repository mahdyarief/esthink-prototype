// Fleet Registry — port of HEAD:src/screens/FleetRegistry.jsx
// (FuelConsumptionTab/FuelRealtimeSection/ComplianceDocs/ImportMaster live in
// fleet-registry-fuel.js; LocHierarchyField is ported inline below.)
// Libs (App.lib): lib/api.js, lib/trips.js, lib/deviceProfiles.js, lib/finance.js,
// lib/coldchain.js, lib/documents.js, lib/locationHierarchy.js, lib/masterImport.js, lib/csv.js.
App.page('fleet-registry', async function (el, ctx) {
  var h = App.h;
  await App.load('js/pages/esopt/fleet/components/fleet-registry-fuel.js');
  var FUEL = window.__fleetRegistryFuel || {};
  var API, TRIPS_LIB, PROFILES, FIN, COLD, DOCS, LOC, MI, CSV;
  try {
    API = await App.lib('lib/api.js'); TRIPS_LIB = await App.lib('lib/trips.js');
    PROFILES = await App.lib('lib/deviceProfiles.js'); FIN = await App.lib('lib/finance.js');
    COLD = await App.lib('lib/coldchain.js'); DOCS = await App.lib('lib/documents.js');
    LOC = await App.lib('lib/locationHierarchy.js'); MI = await App.lib('lib/masterImport.js');
    CSV = await App.lib('lib/csv.js');
  } catch (e) { el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`); return function () {}; }

  var tenantId = ctx.tenantId;
  var idr = FIN.idr;

  var FLEET_PROTOCOLS = ['Fleet IoT API (REST)', 'MQTT', 'Teltonika', 'FMS/CAN', 'REST API'];
  var ADMIN_STATUS = ['Aktif', 'Maintenance', 'Out of Service', 'Retired'];
  var COLD_TYPES = ['Cargo Compartment', 'Reefer Unit'];
  var IMEI_RE = /^\d{15}$/;
  var SITES_FILTER = ['Semua', 'Jakarta Pusat', 'Bandung', 'Surabaya', 'Makassar', 'Medan', 'Pontianak'];
  var INP = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box';
  function vehProtocol(v) { return v.protocol || 'Fleet IoT API (REST)'; }
  function adminOf(v) { return (v && v.admin_status) || 'Aktif'; }
  function mtLewatJadwal(v) {
    return adminOf(v) === 'Maintenance' && v.maintenance_end &&
      v.maintenance_end < new Date().toISOString().slice(0, 10);
  }
  function nilaiBuku(v, asOf) {
    asOf = asOf || new Date();
    var harga = Number(v && v.purchase_price_idr), tahun = Number(v && v.purchase_year), umur = Number(v && v.economic_life_years);
    if (!(harga > 0) || !(tahun > 0) || !(umur > 0)) return null;
    var jalan = Math.max(0, asOf.getFullYear() - tahun);
    var sisa = Math.max(0, umur - jalan);
    return Math.round(harga * (sisa / umur));
  }
  var ZP = COLD.ZONE_PRESETS, ZK = COLD.ZONE_KEYS;
  function emptyFleet() {
    return {
      plate: '', brand: '', model: '', imei: '', type: 'Vehicle',
      profileId: '', site: 'Jakarta Pusat', hier_site: '', loc_node: '',
      admin_status: 'Aktif', admin_reason: '',
      mt_cost: '', mt_start: '', mt_end: '',
      mt_real_cost: '', mt_done: '',
      purchase_price_idr: '', purchase_year: '', economic_life_years: '',
      odometer_km: '',
      protocol: 'Fleet IoT API (REST)',
      cmp_name: '', cmp_zone: 'chiller',
      cmp_setpoint: ZP.chiller.setpoint, cmp_min: ZP.chiller.min,
      cmp_max: ZP.chiller.max, cmp_tol: ZP.chiller.tol,
      cmp_precool: ZP.chiller.precool, cmp_active: true,
    };
  }
  function fromDB(v) {
    var o = {}; Object.keys(v).forEach(function (k) { o[k] = v[k]; });
    o._uuid = v.id; o.id = v.code; o.eng = v.engine_status; o.lastSvc = v.last_service; o.nextSvc = v.next_service;
    return o;
  }
  var STATUS_CFG = {
    moving: { label: 'Bergerak', cls: 'badge-up' },
    idle: { label: 'Idle', cls: 'badge-warn' },
    offline: { label: 'Offline', cls: 'badge-critical' },
  };
  function na() { return h`<span style="font-size:11px;color:var(--text-300)">N/A</span>`; }
  function engBadge(eng) {
    if (eng === 'OK') return h`<span class="badge badge-up">OK</span>`;
    if (eng === 'WARN') return h`<span class="badge badge-warn">WARNING</span>`;
    if (eng === 'DTC') return h`<span class="badge badge-critical">DTC</span>`;
    return na();
  }
  function emptyCmp(vehicle) {
    var z = ZP.chiller;
    return {
      vehicle: vehicle, name: '', zone: 'chiller', setpoint: z.setpoint, min: z.min, max: z.max,
      tolerance_min: z.tol, precool_min: z.precool, sensor_mac: '', door_mac: '',
      battery: 100, rssi: -60, last_seen: 0, temp: null, humidity: 55, door: 'closed', active: true,
    };
  }

  var st = {
    disposed: false,
    search: '', statusF: 'all', siteF: 'Semua',
    selUuid: null, showHistory: false, detailTab: 'detail',
    rows: null, err: null, trips: [],
    busy: false, showImport: false, showAdd: false,
    form: emptyFleet(), editId: null, needsService: false,
    cmpForm: null, cmpTick: 0,
    tutupMtUuid: null, mtReal: { cost: '', done: '', note: '' }, mtErr: null,
    siteOpts: [], windows: [], tripRows: [],
    fuelDays: 30, fuelRt: null,
  };
  var subCleanups = [];
  var fleetTypes = (PROFILES.ASSET_TYPES && PROFILES.ASSET_TYPES.fleet) || [];
  var fleetProfiles = PROFILES.profilesForDomain(tenantId, 'fleet') || [];

  function selVehicle() {
    if (!st.selUuid || !st.rows) return null;
    for (var i = 0; i < st.rows.length; i++) if (st.rows[i]._uuid === st.selUuid) return st.rows[i];
    return null;
  }
  function driverNow(plate) {
    for (var i = 0; i < st.tripRows.length; i++) {
      var t = st.tripRows[i];
      if (t.plate === plate && t.status === 'in_transit') return t.driver || null;
    }
    return null;
  }
  function asalMaintenance() {
    if (!st.editId || !st.rows) return false;
    for (var i = 0; i < st.rows.length; i++) if (st.rows[i]._uuid === st.editId) return adminOf(st.rows[i]) === 'Maintenance';
    return false;
  }
  function keluarMaintenance() { return asalMaintenance() && st.form.admin_status !== 'Maintenance'; }

  function load() {
    if (!tenantId) return;
    API.Vehicles.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.rows = (d || []).map(fromDB); st.err = null;
      applyDeepLink(); render();
    }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
  }
  function applyDeepLink() {
    var code = ctx.params && ctx.params.vehicleCode;
    if (!code || !st.rows || !st.rows.length) return;
    for (var i = 0; i < st.rows.length; i++) {
      if (st.rows[i].id === code) { selectVehicle(st.rows[i]._uuid); break; }
    }
  }
  function selectVehicle(uuid) {
    var changed = st.selUuid !== uuid;
    st.selUuid = uuid; st.showHistory = false;
    if (changed) st.detailTab = 'detail';
  }

  function servisBerikutnya(v) {
    var hariIni = new Date().toISOString().slice(0, 10);
    var jadwal = st.windows
      .filter(function (m) { return m.target_code === v.code && m.from_ts && String(m.from_ts).slice(0, 10) >= hariIni; })
      .map(function (m) { return String(m.from_ts).slice(0, 10); })
      .sort()[0];
    if (jadwal) return { tanggal: jadwal, sumber: 'jadwal' };
    return v.nextSvc ? { tanggal: v.nextSvc, sumber: 'proyeksi' } : null;
  }
  function filteredRows() {
    var q = st.search.toLowerCase();
    return (st.rows || []).filter(function (v) {
      var matchQ = !q || String(v.plate || '').toLowerCase().indexOf(q) >= 0 ||
        String(driverNow(v.plate) || v.driver || '').toLowerCase().indexOf(q) >= 0 ||
        String(v.model || '').toLowerCase().indexOf(q) >= 0 || String(v.imei || '').indexOf(q) >= 0;
      var matchS = st.statusF === 'all' || v.status === st.statusF;
      var matchSite = st.siteF === 'Semua' || v.site === st.siteF;
      var matchSvc = !st.needsService || v.eng !== 'OK';
      return matchQ && matchS && matchSite && matchSvc;
    });
  }
  function worstCmp(cs) {
    function has(s) { return cs.some(function (c) { return COLD.statusOf(c) === s; }); }
    if (has('excursion')) return 'excursion';
    if (has('stale')) return 'stale';
    if (has('unlinked')) return 'unlinked';
    if (has('warn')) return 'warn';
    if (cs.every(function (c) { return COLD.statusOf(c) === 'off'; })) return 'off';
    return 'ok';
  }

  function field(label, inner) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${inner}</label>`;
  }
  function fld(label, inner) { return field(label, inner); }

  // ---- LocHierarchyField (byId=false, as used by FleetRegistry) ----
  function locSubtree(nodes, siteId) {
    var roots = nodes.filter(function (n) { return n.levelCode === 'SITE'; });
    var root = null;
    roots.forEach(function (n) { if (n.id === siteId) root = n; });
    if (!root) return [];
    var out = [root], q = [root.id];
    while (q.length) {
      var pid = q.shift();
      nodes.filter(function (n) { return n.parentId === pid; }).forEach(function (c) { out.push(c); q.push(c.id); });
    }
    return out;
  }
  function locDepth(nodes, n, siteId) {
    var d = 0, cur = n;
    while (cur && cur.id !== siteId) {
      var found = null;
      nodes.forEach(function (x) { if (x.id === cur.parentId) found = x; });
      cur = found; d++;
      if (d > 50) break;
    }
    return d;
  }
  function locFieldHtml() {
    var nodes = LOC.loadNodes(tenantId) || [];
    var siteNodes = nodes.filter(function (n) { return n.levelCode === 'SITE'; });
    var siteId = st.form.hier_site;
    var subtree = siteId ? locSubtree(nodes, siteId) : [];
    var indent = '\u00A0\u00A0';
    return h`<label style="display:flex;flex-direction:column;gap:5px">
        <span style="font-size:11px;color:var(--text-300)">Site (Hierarki Lokasi)</span>
        <select class="select" data-flt-field="hier_site">
          <option value=""${!siteId ? h` selected` : ''}>${siteNodes.length ? '— pilih site —' : '— belum ada site di Hierarki Lokasi —'}</option>
          ${siteNodes.map(function (s) { return h`<option value="${s.id}"${s.id === siteId ? h` selected` : ''}>${s.name}</option>`; })}
        </select>
      </label>
      ${siteId ? h`<label style="display:flex;flex-direction:column;gap:5px">
        <span style="font-size:11px;color:var(--text-300)">Hirarki Lokasi (site + turunan)</span>
        <select class="select" data-flt-field="loc_node">
          <option value=""${!st.form.loc_node ? h` selected` : ''}>${subtree.length ? '— pilih node —' : '— belum ada node di bawah site —'}</option>
          ${subtree.map(function (n) {
            var pre = ''; var dd = locDepth(nodes, n, siteId);
            for (var i = 0; i < dd; i++) pre += indent;
            return h`<option value="${n.name}"${n.name === st.form.loc_node ? h` selected` : ''}>${pre}${n.name}</option>`;
          })}
        </select>
      </label>` : ''}`;
  }

  function vehicleFormHtml() {
    var f = st.form;
    var prof = null;
    fleetProfiles.forEach(function (x) { if (x.id === f.profileId) prof = x; });
    var keluar = keluarMaintenance();
    var asalRow = null;
    if (st.editId && st.rows) st.rows.forEach(function (v) { if (v._uuid === st.editId) asalRow = v; });
    var rencana = asalRow ? Number(asalRow.maintenance_cost_idr) || 0 : 0;
    var nyata = Number(f.mt_real_cost) || 0;
    var nb = nilaiBuku(f);
    var selOpt = function (val) { return ''; };

    return h`<div style="display:flex;flex-direction:column;gap:14px">
      ${field('No. Plat *', h`<input class="input" data-flt-field="plate" value="${f.plate}" placeholder="mis. B 1234 XYZ"/>`)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${field('Merk', h`<input class="input" data-flt-field="brand" value="${f.brand}" placeholder="mis. Mitsubishi"/>`)}
        ${field('Model', h`<input class="input" data-flt-field="model" value="${f.model}" placeholder="mis. Fuso"/>`)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${field('IMEI', h`<input class="input" data-flt-field="imei" inputmode="numeric" maxlength="15" value="${f.imei}" placeholder="15 digit perangkat"/>`)}
        ${field('Tipe perangkat', h`<select class="select w-full" data-flt-field="type">${fleetTypes.map(function (t) { return h`<option value="${t}"${t === f.type ? h` selected` : ''}>${t}</option>`; })}</select>`)}
      </div>
      <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Identitas perangkat GPS yang terpasang di kendaraan ini. Kosongkan bila tracker belum dipasang — kendaraan tetap terdaftar, tetapi status, BBM, odometer, dan status mesinnya tampil N/A sampai data pertama masuk.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${field('Device Profile Type', h`<select class="select w-full" data-flt-field="profileId">
          <option value="">— pilih device profile type —</option>
          ${fleetProfiles.map(function (p) { return h`<option value="${p.id}"${p.id === f.profileId ? h` selected` : ''}>${p.assetType} · ${p.name} (${p.protocol})</option>`; })}
        </select>`)}
        ${field('Site/Lokasi', h`<select class="select w-full" data-flt-field="site">
          <option value=""${!f.site ? h` selected` : ''}>— Pilih site —</option>
          ${f.site && st.siteOpts.indexOf(f.site) < 0 ? h`<option value="${f.site}" selected>${f.site}</option>` : ''}
          ${st.siteOpts.map(function (s) { return h`<option value="${s}"${s === f.site ? h` selected` : ''}>${s}</option>`; })}
        </select>`)}
      </div>
      ${prof ? h`<div style="font-size:11px;color:var(--up);margin-top:-8px;line-height:1.5">Protokol <b>${prof.protocol}</b> + ${(prof.channels || []).length} mapping diwarisi dari template. Pemilihan protokol diatur di Settings → Device Profile Type.</div>`
        : h`<div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Protokol integrasi mengikuti device profile type (bukan dipilih di sini).</div>`}
      ${locFieldHtml()}
      ${field('Status Administratif', h`<select class="select w-full" data-flt-field="admin_status">${ADMIN_STATUS.map(function (x) { return h`<option value="${x}"${x === f.admin_status ? h` selected` : ''}>${x}</option>`; })}</select>`)}
      ${f.admin_status !== 'Aktif' ? field('Alasan *', h`<input class="input" data-flt-field="admin_reason" value="${f.admin_reason}" placeholder="mis. masuk bengkel sampai 12 Okt"/>`) : ''}
      ${keluar ? h`<div style="padding:10px 12px;border-radius:var(--radius);background:var(--bg-overlay);border:1px solid var(--border-base);display:grid;gap:11px">
        <div style="font-size:11.5px;color:var(--text-200);line-height:1.55">Kendaraan keluar dari status <b>Maintenance</b>. Catat hasil yang sebenarnya sebelum disimpan.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${field('Tanggal Selesai Sebenarnya *', h`<input class="input" type="date" data-flt-field="mt_done" value="${f.mt_done}"/>`)}
          ${field('Biaya Maintenance Sebenarnya (Rp) *', h`<input class="input" type="number" min="0" data-flt-field="mt_real_cost" value="${f.mt_real_cost}" placeholder="mis. 5200000"/>`)}
        </div>
        ${nyata > 0 && rencana > 0 ? h`<div style="font-size:11px;color:var(--text-300);margin-top:-4px;line-height:1.5">Perkiraan ${idr(rencana)} → selisih <b style="color:${nyata > rencana ? 'var(--down)' : 'var(--up)'}">${nyata === rencana ? 'tepat anggaran' : (nyata > rencana ? '+' : '−') + idr(Math.abs(nyata - rencana))}</b></div>` : ''}
      </div>` : ''}
      ${f.admin_status === 'Maintenance' ? h`
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${field('Mulai Maintenance *', h`<input class="input" type="date" data-flt-field="mt_start" value="${f.mt_start}"/>`)}
          ${field('Rencana Selesai *', h`<input class="input" type="date" data-flt-field="mt_end" value="${f.mt_end}"${f.mt_start ? h` min="${f.mt_start}"` : ''}/>`)}
        </div>
        ${field('Perkiraan Biaya Maintenance (Rp) *', h`<input class="input" type="number" min="0" data-flt-field="mt_cost" value="${f.mt_cost}" placeholder="mis. 4500000"/>`)}
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.55">Ketiganya <b>rencana</b>. Biaya dan tanggal selesai yang sebenarnya dicatat saat maintenance ditutup lewat tombol <b>Selesaikan Maintenance</b> di panel detail — kendaraan tidak kembali Aktif dengan sendirinya walau tanggalnya sudah lewat.</div>` : ''}
      <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Menentukan apakah kendaraan boleh dijadwalkan trip. Status selain Aktif wajib beralasan, dan alasannya ikut tercatat.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${field('Harga Beli (Rp)', h`<input class="input" type="number" min="0" data-flt-field="purchase_price_idr" value="${f.purchase_price_idr}" placeholder="mis. 850000000"/>`)}
        ${field('Tahun Beli', h`<input class="input" type="number" min="1980" max="${new Date().getFullYear()}" data-flt-field="purchase_year" value="${f.purchase_year}" placeholder="mis. 2023"/>`)}
        ${field('Umur Ekonomis (tahun)', h`<input class="input" type="number" min="1" max="30" data-flt-field="economic_life_years" value="${f.economic_life_years}" placeholder="mis. 8"/>`)}
        ${field('Odometer Saat Ini (km)', h`<input class="input" type="number" min="0" data-flt-field="odometer_km" value="${f.odometer_km}" placeholder="opsional"/>`)}
      </div>
      <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.55">
        Ketiganya menjadi dasar <b>Nilai Buku</b> yang muncul di Pengaturan Keuangan dan Dashboard Finansial.
        ${nb != null ? h` Nilai buku saat ini <b style="color:var(--cyan)">${idr(nb)}</b>.` : ''}
        <br/><b>Odometer</b> hanya titik awal. Begitu tracker mengirim, nilai perangkat yang dipakai dan isian ini disimpan sebagai riwayat — bukan ditimpa diam-diam.
      </div>
      ${COLD_TYPES.indexOf(f.type) >= 0 && !st.editId ? h`<div style="border-top:1px solid var(--border-dim);padding-top:14px;display:flex;flex-direction:column;gap:14px">
        <div>
          <div style="font-size:12.5px;font-weight:600;color:var(--text-100)">Kompartemen</div>
          <div style="font-size:11px;color:var(--text-300);margin-top:2px">Wajib diisi untuk tipe perangkat cold-chain.</div>
        </div>
        ${field('Nama kompartemen *', h`<input class="input" data-flt-field="cmp_name" value="${f.cmp_name}" placeholder="mis. Zona Depan — Frozen"/>`)}
        ${field('Zona suhu', h`<select class="select w-full" data-flt-field="cmp_zone">${ZK.map(function (k) { var z = ZP[k]; return h`<option value="${k}"${k === f.cmp_zone ? h` selected` : ''}>${z.label} · ${z.min}…${z.max}°C · toleransi ${z.tol} mnt · pre-cooling ${z.precool} mnt</option>`; })}</select>`)}
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.5">Angka di bawah adalah <b>saran</b> dari zona yang dipilih, bukan nilai baku — seluruhnya tetap dapat diubah sesuai kebutuhan pelanggan.</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${field('Setpoint °C', h`<input class="input" type="number" step="0.5" data-flt-field="cmp_setpoint" value="${f.cmp_setpoint}"/>`)}
          ${field('Min °C', h`<input class="input" type="number" step="0.5" data-flt-field="cmp_min" value="${f.cmp_min}"/>`)}
          ${field('Max °C', h`<input class="input" type="number" step="0.5" data-flt-field="cmp_max" value="${f.cmp_max}"/>`)}
          ${field('Toleransi (mnt)', h`<input class="input" type="number" min="0" data-flt-field="cmp_tol" value="${f.cmp_tol}"/>`)}
          ${field('Pre-cooling (mnt)', h`<input class="input" type="number" min="0" data-flt-field="cmp_precool" value="${f.cmp_precool}"/>`)}
        </div>
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.55"><b>Toleransi</b> adalah berapa lama suhu boleh keluar rentang sebelum dicatat sebagai excursion.<br/><b>Pre-cooling</b> adalah berapa lama suhu harus sudah di dalam rentang sebelum pintu dibuka untuk muat. Angka ini <b>ambangnya</b>, bukan hasilnya — hasilnya dihitung per trip dan tidak pernah diketik.</div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
          <input class="input" type="checkbox" data-flt-field="cmp_active"${f.cmp_active ? h` checked` : ''}/>
          <span style="font-size:12.5px;color:var(--text-100)">Kompartemen aktif dipakai</span>
        </label>
        <div style="font-size:11px;color:var(--text-300);margin-top:-8px;line-height:1.55">Zona yang dinonaktifkan tetap tersimpan beserta riwayatnya, tetapi tidak ikut dihitung pada KPI dan tidak memicu alert.</div>
      </div>` : ''}
      ${st.err ? h`<div style="font-size:12px;color:var(--down)">${st.err}</div>` : ''}
      <div style="display:flex;gap:10px;margin-top:6px">
        <button type="button" class="btn-primary" data-action="save-vehicle"${st.busy ? h` disabled` : ''}>${!st.editId ? App.icon('Plus', 14) : ''} ${st.busy ? 'Menyimpan…' : st.editId ? 'Simpan Perubahan' : 'Simpan'}</button>
        <button type="button" class="btn-ghost" data-action="close-form"${st.busy ? h` disabled` : ''}>Batal</button>
      </div>
    </div>`;
  }

  function cmpModalHtml() {
    var c = st.cmpForm; if (!c) return '';
    var sel = selVehicle();
    return h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:95;display:flex;align-items:center;justify-content:center;padding:20px" data-flt-cmp-backdrop>
      <div role="dialog" aria-modal="true" aria-label="${c.id ? 'Ubah Kompartemen' : 'Tambah Kompartemen'}"
        style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:540px;max-width:94vw;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)">
        <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
          <div>
            <h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${c.id ? 'Ubah Kompartemen' : 'Tambah Kompartemen'}</h2>
            <div style="font-size:11px;color:var(--text-300);margin-top:2px">${sel ? sel.plate : ''} · ${c.id ? c.code : 'zona berpendingin baru'}</div>
          </div>
          <button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="close-cmp"><span>${App.icon('X', 14)}</span></button>
        </div>
        <div style="padding:18px 20px;overflow-y:auto;display:flex;flex-direction:column;gap:12px">
          ${fld('Nama kompartemen', h`<input class="input" style="${INP}" data-flt-cmp="name" value="${c.name}" placeholder="cth. Zona Depan — Frozen"/>`)}
          ${fld('Zona suhu', h`<select class="select w-full" style="${INP}" data-flt-cmp="zone">${ZK.map(function (k) { var z = ZP[k]; return h`<option value="${k}"${k === c.zone ? h` selected` : ''}>${z.label} · ${z.min}…${z.max}°C · toleransi ${z.tol} mnt</option>`; })}</select>`)}
          <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;line-height:1.6">Memilih zona mengisi setpoint, rentang, dan toleransi di bawah. Ketiganya tetap boleh diubah bila pelanggan memakai ambang yang lebih ketat.</div>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px">
            ${fld('Setpoint °C', h`<input class="input" style="${INP}" type="number" step="0.5" data-flt-cmp="setpoint" value="${c.setpoint}"/>`)}
            ${fld('Min °C', h`<input class="input" style="${INP}" type="number" step="0.5" data-flt-cmp="min" value="${c.min}"/>`)}
            ${fld('Max °C', h`<input class="input" style="${INP}" type="number" step="0.5" data-flt-cmp="max" value="${c.max}"/>`)}
            ${fld('Toleransi (mnt)', h`<input class="input" style="${INP}" type="number" min="0" data-flt-cmp="tolerance_min" value="${c.tolerance_min}"/>`)}
            ${fld('Pre-cooling (mnt)', h`<input class="input" style="${INP}" type="number" min="0" data-flt-cmp="precool_min" value="${c.precool_min == null ? 0 : c.precool_min}"/>`)}
          </div>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;line-height:1.6"><b>Toleransi</b> = berapa lama suhu boleh keluar rentang sebelum dicatat sebagai excursion. Tanpa ini, tiap bongkar-muat akan memicu alarm.<br/><b>Pre-cooling</b> = berapa lama suhu harus sudah di dalam rentang sebelum pintu dibuka untuk muat. Dinilai per trip, tidak pernah diketik — isi 0 bila zona ini tidak memerlukannya.</div>
          <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;display:flex;align-items:center;gap:6px;margin-top:2px"><span>${App.icon('Thermometer', 12)}</span> Sensor</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            ${fld('MAC sensor suhu', h`<input class="input" style="${INP};font-family:var(--font-mono)" data-flt-cmp="sensor_mac" value="${c.sensor_mac || ''}" placeholder="C4:BE:84:12:AA:01"/>`)}
            ${fld('MAC sensor pintu', h`<input class="input" style="${INP};font-family:var(--font-mono)" data-flt-cmp="door_mac" value="${c.door_mac || ''}" placeholder="opsional"/>`)}
          </div>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;line-height:1.6">MAC inilah yang menyambungkan data sensor ke kompartemen ini. Boleh dikosongkan dulu bila perangkatnya belum terpasang — statusnya akan tampil sebagai <b>sensor belum terpasang</b>, bukan sensor diam.</div>
          <label style="display:flex;align-items:center;gap:8px;margin-top:4px;cursor:pointer">
            <input class="input" type="checkbox" data-flt-cmp="active"${c.active ? h` checked` : ''}/>
            <span style="font-size:12.5px;color:var(--text-100)">Kompartemen aktif dipakai</span>
          </label>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;line-height:1.6">Zona yang dinonaktifkan tetap tersimpan beserta riwayatnya, tetapi tidak ikut dihitung pada KPI dan tidak memicu alert.</div>
          ${st.err ? h`<div style="font-size:12px;color:var(--down)">${st.err}</div>` : ''}
        </div>
        <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="close-cmp">Batal</button>
          <button type="button" class="btn-sm-primary" data-action="save-cmp">${c.id ? 'Simpan Perubahan' : h`<span>${App.icon('Plus', 13)}</span> Tambah`}</button>
        </div>
      </div>
    </div>`;
  }

  function tutupMtHtml() {
    var v = null;
    if (st.tutupMtUuid && st.rows) st.rows.forEach(function (x) { if (x._uuid === st.tutupMtUuid) v = x; });
    if (!v) return '';
    var m = st.mtReal;
    var diffBlock = '';
    if (Number(m.cost) > 0 && Number(v.maintenance_cost_idr) > 0) {
      var d = Number(m.cost) - Number(v.maintenance_cost_idr);
      diffBlock = h`<div style="font-size:11px;color:var(--text-300);margin-top:-4px;line-height:1.5">Perkiraan ${idr(Number(v.maintenance_cost_idr))} → selisih <b style="color:${Number(m.cost) > Number(v.maintenance_cost_idr) ? 'var(--down)' : 'var(--up)'}">${d === 0 ? 'tepat anggaran' : (d > 0 ? '+' : '−') + idr(Math.abs(d))}</b></div>`;
    }
    return h`<div style="position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px" data-flt-mt-backdrop>
      <div class="card p-[15px] gap-0" style="width:430px;max-width:100%">
        <div style="font-size:14px;font-weight:700;color:var(--text-100);margin-bottom:3px">Selesaikan Maintenance</div>
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:12px;line-height:1.55">${v.plate} akan kembali <b>Aktif</b> dan bisa dijadwalkan trip lagi.${v.maintenance_end ? h` Rencana selesai ${v.maintenance_end}.` : ''}</div>
        <div style="display:grid;gap:11px">
          ${field('Tanggal Selesai Sebenarnya *', h`<input class="input" type="date" data-flt-mt="done" value="${m.done}"/>`)}
          ${field('Biaya Maintenance Sebenarnya (Rp) *', h`<input class="input" type="number" min="0" data-flt-mt="cost" value="${m.cost}" placeholder="mis. 5200000"/>`)}
          ${diffBlock}
          ${field('Catatan Pekerjaan', h`<input class="input" data-flt-mt="note" value="${m.note}" placeholder="opsional — mis. ganti kampas rem & servis AC"/>`)}
        </div>
        ${st.mtErr ? h`<div style="font-size:11.5px;color:var(--down);margin-top:9px">${st.mtErr}</div>` : ''}
        <div style="display:flex;gap:10px;margin-top:14px">
          <button type="button" class="btn-primary" data-action="save-tutup-mt"${st.busy ? h` disabled` : ''}>${st.busy ? 'Menyimpan…' : 'Tutup & Aktifkan'}</button>
          <button type="button" class="btn-ghost" data-action="close-tutup-mt"${st.busy ? h` disabled` : ''}>Batal</button>
        </div>
      </div>
    </div>`;
  }

  function detailRowsHtml(sel) {
    var miles = sel.mileage == null ? 'NaN km' : Number(sel.mileage).toLocaleString('id-ID') + ' km';
    var rows = [
      ['IMEI GPS', sel.imei || '— belum terpasang'],
      ['Driver', sel.driver || ''],
      ['Site', sel.site || ''],
      ['Protokol', vehProtocol(sel)],
      ['BBM', String(sel.fuel) + '%'],
      ['Odometer', miles],
      ['Status Mesin', sel.eng || ''],
      ['Terakhir Servis', sel.lastSvc || ''],
      ['Jadwal Servis', sel.nextSvc || ''],
    ];
    return rows.map(function (r) {
      return h`<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border-dim)">
        <span style="font-size:12px;color:var(--text-300)">${r[0]}</span>
        <span style="font-size:12px;color:var(--text-100);font-family:var(--font-mono)">${r[1]}</span></div>`;
    });
  }

  function compartmentsHtml(sel) {
    var cs = COLD.compartmentsOf(tenantId, sel.id) || [];
    var cards = cs.map(function (c) {
      var stt = COLD.statusOf(c);
      var meta = COLD.CMP_STATUS[stt] || { label: stt, badge: '' };
      var issue = COLD.sensorIssue(c);
      var tempColor = stt === 'excursion' ? 'var(--down)' : stt === 'warn' ? 'var(--warn)' : 'var(--up)';
      var zoneLabel = (ZP[c.zone] && ZP[c.zone].label) || c.zone || '';
      return h`<div style="padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="badge ${meta.badge || 'badge-cyan'}" style="font-size:9.5px">${meta.label}</span>
          <span style="flex:1;font-size:12px;color:var(--text-100)">${c.name}</span>
          <span style="font-family:var(--font-mono);font-size:12.5px;font-weight:600;color:${tempColor}">${c.temp == null ? 'N/A' : String(c.temp) + '°C'}</span>
          <button type="button" class="btn-sm-ghost" style="padding:2px 4px" title="Ubah kompartemen" aria-label="Ubah kompartemen" data-action="edit-cmp" data-cmp="${c.id}"><span>${App.icon('Pencil', 11)}</span></button>
          <button type="button" class="btn-sm-ghost" style="padding:2px 4px;color:var(--down)" title="Hapus kompartemen" aria-label="Hapus kompartemen" data-action="del-cmp" data-cmp="${c.id}"><span>${App.icon('Trash2', 11)}</span></button>
        </div>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:3px;font-family:var(--font-mono)">${zoneLabel} · setpoint ${c.setpoint}°C · rentang ${c.min}…${c.max}°C${c.door === 'open' ? ' · pintu terbuka' : ''}</div>
        ${issue ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:3px">${issue}</div>` : ''}
      </div>`;
    });
    return h`<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-dim)">
      <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px">
        <span style="color:var(--cyan)">${App.icon('Snowflake', 13)}</span>
        <span style="flex:1;font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Kompartemen (${cs.length})</span>
        ${cs.length < COLD.MAX_CMP_PER_VEHICLE ? h`<button type="button" class="btn-sm-ghost" style="padding:2px 6px" title="Tambah kompartemen berpendingin" aria-label="Tambah kompartemen berpendingin" data-action="add-cmp"><span>${App.icon('Plus', 13)}</span></button>` : ''}
      </div>
      ${cs.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300);line-height:1.6;padding:2px 0 8px">Kendaraan ini belum punya kompartemen berpendingin. Menambahkan satu zona otomatis menjadikannya kendaraan cold-chain.</div>` : ''}
      <div style="display:flex;flex-direction:column;gap:7px">${cards}</div>
      ${ctx.navigate ? h`<button type="button" class="btn-sm-outline" style="margin-top:10px;width:100%" data-action="goto-coldchain">Buka Cold-Chain Monitoring</button>` : ''}
    </div>`;
  }

  function detailHtml(sel) {
    var cfg = STATUS_CFG[sel.status] || { label: sel.status || 'N/A', cls: '' };
    var isBbm = st.detailTab === 'bbm';
    return h`<div style="padding:24px">
      <div style="display:flex;justify-content:space-between;margin-bottom:16px">
        <span class="badge ${cfg.cls}">${cfg.label}</span>
        <button type="button" class="btn-sm-ghost" data-action="close-detail" aria-label="Tutup detail">✕</button>
      </div>
      <h2 style="font-size:22px;font-family:var(--font-mono);font-weight:800;color:var(--text-100);margin-bottom:4px">${sel.plate}</h2>
      <div style="font-size:13px;color:var(--text-300);margin-bottom:16px">${sel.brand} ${sel.model} · ${sel.type}</div>
      <div role="tablist" aria-label="Bagian detail kendaraan" style="display:flex;gap:6px;margin-bottom:16px">
        <button type="button" role="tab" aria-selected="${!isBbm ? 'true' : 'false'}" class="${!isBbm ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="detail-tab" data-tab="detail"><span>${App.icon('Truck', 13)}</span> Detail</button>
        <button type="button" role="tab" aria-selected="${isBbm ? 'true' : 'false'}" class="${isBbm ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="detail-tab" data-tab="bbm"><span>${App.icon('Fuel', 13)}</span> Konsumsi BBM</button>
      </div>
      ${isBbm
        ? h`<div data-flt-fuel-host></div>`
        : h`<div>
          ${detailRowsHtml(sel)}
          <div style="margin-top:20px;display:flex;flex-direction:column;gap:8px">
            <button type="button" class="btn-outline">Lihat di Live Map</button>
            <button type="button" class="btn-outline" data-action="open-history"><span>${App.icon('Clock', 13)}</span> Riwayat Perjalanan</button>
            <button type="button" class="btn-outline" data-action="edit-vehicle"><span>${App.icon('Pencil', 13)}</span> Ubah Kendaraan</button>
            ${adminOf(sel) === 'Maintenance' ? h`<button type="button" class="btn-primary" data-action="open-tutup-mt"${st.busy ? h` disabled` : ''}>Selesaikan Maintenance</button>` : ''}
            ${sel.eng !== 'OK' ? h`<button type="button" class="btn-destructive" data-action="schedule-service"${st.busy ? h` disabled` : ''}>Jadwalkan Servis</button>` : ''}
          </div>
          ${compartmentsHtml(sel)}
          <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border-dim)" data-flt-compliance></div>
        </div>`}
    </div>`;
  }

  function historyHtml(sel) {
    var totalDist = st.trips.reduce(function (s, t) { return s + t.dist; }, 0).toFixed(1);
    var totalFuel = st.trips.reduce(function (s, t) { return s + t.fuel; }, 0).toFixed(1);
    var items = st.trips.map(function (t) {
      return h`<div style="padding:14px 20px;border-bottom:1px solid var(--border-dim)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${t.id}</span>
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${t.date}</span>
        </div>
        <div style="display:flex;gap:10px;margin-bottom:8px">
          <div style="display:flex;flex-direction:column;align-items:center;gap:0;padding-top:2px">
            <div style="width:8px;height:8px;border-radius:50%;background:var(--up);flex-shrink:0"></div>
            <div style="width:1px;height:28px;background:var(--border-base)"></div>
            <span style="color:var(--down);flex-shrink:0">${App.icon('MapPin', 10)}</span>
          </div>
          <div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;min-height:44px">
            <div style="font-size:12px;color:var(--text-100);font-weight:500">${t.from}</div>
            <div style="font-size:12px;color:var(--text-200)">${t.to}</div>
          </div>
        </div>
        <div style="display:flex;gap:16px">
          <div style="display:flex;align-items:center;gap:4px"><span style="color:var(--text-300)">${App.icon('Clock', 10)}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${t.start}–${t.end}</span></div>
          <div style="display:flex;align-items:center;gap:4px"><span style="color:var(--cyan)">${App.icon('MapPin', 10)}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${t.dist} km</span></div>
          <div style="display:flex;align-items:center;gap:4px"><span style="color:var(--warn)">${App.icon('Fuel', 10)}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--warn)">${t.fuel} L</span></div>
          <div style="font-size:11px;color:var(--text-300)">${t.duration}</div>
        </div>
      </div>`;
    });
    var strip = [
      [String(st.trips.length), 'Perjalanan', 'var(--cyan)'],
      [totalDist + ' km', 'Total Jarak', 'var(--up)'],
      [totalFuel + ' L', 'BBM Terpakai', 'var(--warn)'],
    ].map(function (x) {
      return h`<div style="padding:12px 16px;background:var(--bg-elevated);text-align:center">
        <div style="font-size:16px;font-weight:700;color:${x[2]};font-family:var(--font-mono)">${x[0]}</div>
        <div style="font-size:10px;color:var(--text-300);margin-top:2px">${x[1]}</div></div>`;
    });
    return h`<div>
      <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:10px">
        <button type="button" class="btn-sm-ghost" data-action="close-history" aria-label="Kembali ke detail"><span>${App.icon('ChevronLeft', 14)}</span></button>
        <div style="flex:1">
          <div style="font-size:13px;font-weight:700;color:var(--text-100)">Riwayat Perjalanan</div>
          <div style="font-size:11px;font-family:var(--font-mono);color:var(--cyan)">${sel.plate}</div>
        </div>
        <button type="button" class="btn-sm-ghost" data-action="close-detail" aria-label="Tutup detail">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1px;background:var(--border-dim);border-bottom:1px solid var(--border-dim)">${strip}</div>
      <div style="padding:0 0 16px">${items}</div>
    </div>`;
  }

  function rowHtml(v) {
    var cfg = STATUS_CFG[v.status];
    var cs = COLD.compartmentsOf(tenantId, v.id) || [];
    var coldCell;
    if (!cs.length) {
      coldCell = h`<span style="font-size:11px;color:var(--text-300)">—</span>`;
    } else {
      var worst = worstCmp(cs);
      var meta = COLD.CMP_STATUS[worst] || { label: worst, badge: '' };
      coldCell = h`<button type="button" class="btn-sm-ghost" style="padding:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px" title="Buka ${v.plate} di Cold-Chain Monitoring" data-action="goto-coldchain">
        <span class="badge ${meta.badge || 'badge-cyan'}" style="font-size:9.5px">${meta.label}</span>
        <span style="font-size:10px;color:var(--text-300)">${cs.length} zona</span></button>`;
    }
    var fuelCell = v.fuel == null ? na() : h`<div style="display:flex;align-items:center;gap:6px">
      <div style="width:36px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden">
        <div style="width:${v.fuel}%;height:100%;background:${v.fuel < 30 ? 'var(--down)' : v.fuel < 50 ? 'var(--warn)' : 'var(--up)'};border-radius:2px"></div>
      </div>
      <span style="font-family:var(--font-mono);font-size:11px;color:${v.fuel < 30 ? 'var(--down)' : v.fuel < 50 ? 'var(--warn)' : 'var(--text-200)'}">${v.fuel}%</span></div>`;
    var sv = servisBerikutnya(v);
    var svcCell = !sv ? na() : h`<span title="${sv.sumber === 'jadwal' ? 'Dari Maintenance Window yang sudah dijadwalkan' : 'Proyeksi 90 hari dari servis terakhir — belum ada jadwal'}">${sv.tanggal}<span style="font-size:9px;margin-left:5px;color:${sv.sumber === 'jadwal' ? 'var(--cyan)' : 'var(--text-300)'}">${sv.sumber === 'jadwal' ? 'terjadwal' : 'proyeksi'}</span></span>`;
    var drv = driverNow(v.plate);
    var isSel = st.selUuid === v._uuid;
    return h`<tr data-action="open-row" data-uuid="${v._uuid}" class="${isSel ? 'selected' : ''}" tabindex="0" aria-label="Buka detail kendaraan ${v.plate}">
      <td>
        ${v.imei ? h`<span class="badge ${(cfg && cfg.cls) || ''}">${(cfg && cfg.label) || 'N/A'}</span>` : h`<span class="badge" style="font-size:9.5px">belum terpasang</span>`}
        ${adminOf(v) !== 'Aktif' ? h`<div style="margin-top:3px">
          <span class="badge badge-warn" style="font-size:9.5px">${adminOf(v)}</span>
          ${mtLewatJadwal(v) ? h`<span class="badge badge-critical" style="font-size:9.5px" title="Rencana selesai ${v.maintenance_end} sudah lewat — belum ditutup">LEWAT JADWAL</span>` : ''}
        </div>` : ''}
      </td>
      <td><span style="font-family:var(--font-mono);font-size:12.5px;font-weight:700;color:var(--text-100)">${v.plate}</span></td>
      <td style="font-family:var(--font-mono);font-size:11px;color:${v.imei ? 'var(--text-200)' : 'var(--text-300)'}">${v.imei ? v.imei : h`<span style="font-style:italic">belum terpasang</span>`}</td>
      <td style="font-size:12px;color:var(--text-300)">${v.type}</td>
      <td>
        <div style="font-size:12.5px;color:var(--text-100)">${v.brand}</div>
        <div style="font-size:11px;color:var(--text-300)">${v.model}</div>
      </td>
      <td style="color:var(--text-200);font-size:12px">${drv ? drv : h`<span style="font-size:11px;color:var(--text-300)">tidak dalam trip</span>`}</td>
      <td style="color:var(--text-300);font-size:12px">${v.site}</td>
      <td data-flt-stop>${coldCell}</td>
      <td>${fuelCell}</td>
      <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${v.mileage == null ? na() : Number(v.mileage).toLocaleString('id-ID') + ' km'}</td>
      <td>${engBadge(v.eng)}</td>
      <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${svcCell}</td>
      <td data-flt-stop>
        <div style="display:flex;gap:4px">
          <button type="button" class="btn-sm-ghost" style="padding:3px 7px" aria-label="Ubah ${v.plate}" title="Ubah kendaraan" data-action="edit-row" data-uuid="${v._uuid}"><span>${App.icon('Pencil', 12)}</span></button>
          ${adminOf(v) === 'Maintenance' ? h`<button type="button" class="btn-sm-ghost" style="padding:3px 7px;color:var(--up)" aria-label="Selesaikan maintenance ${v.plate}" title="Selesaikan maintenance" data-action="tutup-mt-row" data-uuid="${v._uuid}"><span>${App.icon('Check', 12)}</span></button>` : ''}
        </div>
      </td>
    </tr>`;
  }

  function kpiCard(label, val, cls, color, active, action, key) {
    return h`<div class="kpi ${cls}" role="button" tabindex="0" data-action="${action}"${key ? h` data-status="${key}"` : ''} aria-label="Filter kendaraan: ${label}" style="cursor:pointer;box-shadow:${active ? 'inset 0 0 0 2px ' + color : 'none'}">
      <div class="kpi-label">${label}</div>
      <div class="kpi-value" style="color:${color}">${val}</div>
      <span class="kpi-icon">${App.icon('Truck', 40)}</span>
    </div>`;
  }

  var lastChartCleanup = null;
  function render() {
    if (st.disposed) return;
    if (lastChartCleanup) { try { lastChartCleanup(); } catch (e) {} lastChartCleanup = null; }
    subCleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
    subCleanups = [];
    var rows = st.rows || [];
    var filtered = filteredRows();
    var sel = selVehicle();
    var statusBtns = [['all', 'Semua'], ['moving', 'Bergerak'], ['idle', 'Idle'], ['offline', 'Offline']].map(function (p) {
      return h`<button type="button" class="${st.statusF === p[0] ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="set-status" data-status="${p[0]}">${p[1]}</button>`;
    });

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Fleet Registry</h1>
          <div class="page-sub">${rows.length} kendaraan terdaftar · ${rows.filter(function (v) { return v.status === 'moving'; }).length} bergerak · ${rows.filter(function (v) { return v.eng !== 'OK'; }).length} perlu perhatian</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="opacity:.5;cursor:not-allowed"><span>${App.icon('Download', 13)}</span> Export</button>
          <button type="button" class="btn-sm-outline" data-action="open-import"><span>${App.icon('Upload', 13)}</span> Import</button>
          <button type="button" class="btn-sm-primary" data-action="open-add"><span>${App.icon('Plus', 13)}</span> Add Fleet</button>
        </div>
      </div>

      <div class="g4 mb-4">
        ${kpiCard('Bergerak', rows.filter(function (v) { return v.status === 'moving'; }).length, 'c-up', 'var(--up)', st.statusF === 'moving', 'kpi-status', 'moving')}
        ${kpiCard('Idle', rows.filter(function (v) { return v.status === 'idle'; }).length, 'c-warn', 'var(--warn)', st.statusF === 'idle', 'kpi-status', 'idle')}
        ${kpiCard('Offline', rows.filter(function (v) { return v.status === 'offline'; }).length, 'c-down', 'var(--down)', st.statusF === 'offline', 'kpi-status', 'offline')}
        ${kpiCard('Perlu Servis', rows.filter(function (v) { return v.eng !== 'OK'; }).length, 'c-orange', 'var(--orange)', st.needsService, 'kpi-service', '')}
      </div>

      <div style="display:flex;gap:10px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
        <div style="position:relative;flex:1;max-width:300px">
          <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300)">${App.icon('Search', 13)}</span>
          <input class="input" aria-label="Cari kendaraan" style="padding-left:30px" placeholder="Cari plat, IMEI, driver, model..." data-flt-search value="${st.search}"/>
        </div>
        <div style="display:flex;gap:6px">${statusBtns}</div>
        <select class="select w-full" aria-label="Filter lokasi" style="width:auto;min-width:140px" data-flt-site>
          ${SITES_FILTER.map(function (s) { return h`<option value="${s}"${s === st.siteF ? h` selected` : ''}>${s}</option>`; })}
        </select>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim)">
          <span class="sect-lbl">Menampilkan ${filtered.length} kendaraan</span>
        </div>
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead><tr>
              <th>Status</th><th>No. Plat</th><th>IMEI</th><th>Tipe</th><th>Merk / Model</th>
              <th>Pengemudi Saat Ini</th><th>Site</th><th>Cold-Chain</th><th>BBM</th><th>Odometer</th><th>Mesin</th><th>Servis Berikutnya</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              ${st.rows === null ? h`<tr><td colspan="13" style="text-align:center;padding:24px;color:var(--text-300)">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>` : ''}
              ${st.rows !== null && filtered.length === 0 ? h`<tr><td colspan="13" style="text-align:center;padding:24px;color:var(--text-300)">Tidak ada kendaraan</td></tr>` : ''}
              ${filtered.map(rowHtml)}
            </tbody>
          </table></div>
        </div>
      </div>

      ${sel ? h`<div style="position:fixed;inset:0;z-index:80" data-flt-detail-backdrop>
        <div role="dialog" aria-modal="true" aria-label="${st.showHistory ? 'Riwayat perjalanan kendaraan' : 'Detail kendaraan'}" tabindex="-1" style="position:absolute;right:0;top:0;bottom:0;width:400px;background:var(--bg-elevated);border-left:1px solid var(--border-base);animation:slideRight .2s ease;overflow-y:auto">
          ${st.showHistory ? historyHtml(sel) : detailHtml(sel)}
        </div>
      </div>` : ''}

      ${st.cmpForm ? cmpModalHtml() : ''}

      ${st.showAdd ? h`<div>
        <div class="so-back" data-action="close-form"></div>
        <div class="slide-over" role="dialog" aria-modal="true" aria-label="Add Fleet" tabindex="-1" style="width:400px">
          <div class="so-hdr">
            <div>
              <h2 class="so-title">${st.editId ? 'Ubah Kendaraan' : 'Add Fleet'}</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${st.editId ? 'Ubah identitas, kepemilikan, dan status administratif' : 'Daftarkan kendaraan baru ke armada'}</div>
            </div>
            <button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="close-form"><span>${App.icon('X', 15)}</span></button>
          </div>
          <div class="so-body">${vehicleFormHtml()}</div>
        </div>
      </div>` : ''}

      ${tutupMtHtml()}
      <div data-flt-import-host></div>
    </div>`);

    // Mount sub-sections that keep their own listeners/timers.
    var impHost = el.querySelector('[data-flt-import-host]');
    if (st.showImport && impHost && FUEL.mountImport) {
      subCleanups.push(FUEL.mountImport(impHost, {
        MI: MI, CSV: CSV, defId: 'vehicle',
        existingKeys: rows.map(function (v) { return v.plate; }),
        onClose: function () { st.showImport = false; render(); },
        onApply: importApply,
      }));
    }
    var compHost = el.querySelector('[data-flt-compliance]');
    if (compHost && sel && FUEL.mountCompliance) {
      subCleanups.push(FUEL.mountCompliance(compHost, {
        DOCS: DOCS, tenantId: tenantId, kind: 'vehicle', entityId: sel.id,
      }));
    }
    var fuelHost = el.querySelector('[data-flt-fuel-host]');
    if (fuelHost && sel && FUEL.mountFuel && FUEL.fuelTabHtml && FUEL.makeRt) {
      var rt = st.fuelRt && st.fuelRt.vehicleId === sel.id ? st.fuelRt.rt : null;
      if (!rt) { rt = FUEL.makeRt(sel); st.fuelRt = { vehicleId: sel.id, rt: rt }; }
      fuelHost.innerHTML = String(FUEL.fuelTabHtml(sel, rt, st.fuelDays));
      var mount = FUEL.mountFuel(fuelHost, sel, st.fuelDays, function (rt2) {
        if (st.disposed) return;
        // Tick updated rt in place; refresh just the KPI numbers by
        // re-rendering the tab body and remounting charts on the same rt.
        // chartsOnly:true — no second interval; the outer mount owns the tick,
        // so subCleanups holds exactly one fuel cleanup per render.
        fuelHost.innerHTML = String(FUEL.fuelTabHtml(sel, rt2, st.fuelDays));
        var m2 = FUEL.mountFuel(fuelHost, sel, st.fuelDays, null, rt2, true);
        if (m2 && m2.cleanup) m2.cleanup._chartOnly = true;
        if (m2 && m2.cleanup) lastChartCleanup = m2.cleanup;
      }, rt);
      if (mount && mount.cleanup) subCleanups.push(mount.cleanup);
    }
  }

  function importApply(list) {
    var byPlate = {};
    (st.rows || []).forEach(function (v) { byPlate[String(v.plate).toLowerCase()] = v; });
    var chain = Promise.resolve();
    list.forEach(function (r) {
      chain = chain.then(function () {
        var found = byPlate[String(r.plate).toLowerCase()];
        var payload = {
          plate: r.plate, imei: r.imei || null, type: r.type || 'Vehicle',
          brand: r.brand || '', model: r.model || '', driver: r.driver || '',
          site: r.site || '', status: r.status || 'idle',
          mileage: r.mileage === '' ? 0 : Number(r.mileage),
        };
        if (found) return API.Vehicles.update(found._uuid, payload);
        return API.nextCode(tenantId, 'vehicles', 'VH').then(function (code) {
          var p2 = {}; Object.keys(payload).forEach(function (k) { p2[k] = payload[k]; });
          p2.fuel = 100; p2.engine_status = 'OK';
          return API.Vehicles.create(tenantId, Object.assign({ code: code }, p2));
        });
      });
    });
    return chain.then(function () { load(); });
  }

  function openAdd() { st.editId = null; st.form = emptyFleet(); st.err = null; st.showAdd = true; render(); }
  function openEdit(v) {
    st.editId = v._uuid;
    st.form = Object.assign(emptyFleet(), {
      plate: v.plate || '', brand: v.brand || '', model: v.model || '',
      imei: v.imei || '', type: v.type || 'Vehicle',
      profileId: v.device_profile_id || '', site: v.site || '',
      hier_site: v.hier_site || '', loc_node: v.loc_node || '',
      admin_status: v.admin_status || 'Aktif', admin_reason: v.admin_reason || '',
      mt_cost: v.maintenance_cost_idr == null ? '' : v.maintenance_cost_idr,
      mt_start: v.maintenance_start || '', mt_end: v.maintenance_end || '',
      mt_real_cost: v.maintenance_cost_idr == null ? '' : v.maintenance_cost_idr,
      mt_done: new Date().toISOString().slice(0, 10),
      purchase_price_idr: v.purchase_price_idr == null ? '' : v.purchase_price_idr,
      purchase_year: v.purchase_year == null ? '' : v.purchase_year,
      economic_life_years: v.economic_life_years == null ? '' : v.economic_life_years,
      odometer_km: v.odometer_start_km == null ? '' : v.odometer_start_km,
      protocol: v.protocol || 'Fleet IoT API (REST)',
    });
    st.err = null; st.showAdd = true; render();
  }
  function closeForm() { if (!st.busy) { st.showAdd = false; st.editId = null; render(); } }
  function bukaTutupMt(v) {
    st.mtReal = { cost: v.maintenance_cost_idr == null ? '' : v.maintenance_cost_idr, done: new Date().toISOString().slice(0, 10), note: '' };
    st.mtErr = null; st.tutupMtUuid = v._uuid; render();
  }

  function saveCmp() {
    var c = st.cmpForm; if (!c) return;
    if (!String(c.name || '').trim()) { st.err = 'Nama kompartemen wajib diisi'; render(); return; }
    var mn = Number(c.min), mx = Number(c.max), sp = Number(c.setpoint), tol = Number(c.tolerance_min);
    if (!isFinite(mn) || !isFinite(mx) || !isFinite(sp)) { st.err = 'Setpoint, minimum, dan maksimum harus berupa angka'; render(); return; }
    if (mn >= mx) { st.err = 'Suhu minimum harus lebih kecil dari maksimum'; render(); return; }
    if (sp < mn || sp > mx) { st.err = 'Setpoint harus berada di antara ' + mn + '°C dan ' + mx + '°C'; render(); return; }
    if (!isFinite(tol) || tol < 0 || tol > COLD.MAX_TOLERANCE_MIN) { st.err = 'Toleransi harus antara 0 dan ' + COLD.MAX_TOLERANCE_MIN + ' menit'; render(); return; }
    var pre = Number(c.precool_min);
    if (!isFinite(pre) || pre < 0 || pre > COLD.MAX_PRECOOL_MIN) { st.err = 'Pre-cooling harus antara 0 dan ' + COLD.MAX_PRECOOL_MIN + ' menit'; render(); return; }
    var payload = Object.assign({}, c, {
      name: String(c.name).trim(),
      setpoint: Number(c.setpoint), min: Number(c.min), max: Number(c.max),
      tolerance_min: Number(c.tolerance_min),
      precool_min: Number(c.precool_min),
      temp: c.id ? c.temp : null,
    });
    try {
      if (c.id) COLD.updateCompartment(tenantId, c.id, payload);
      else COLD.addCompartment(tenantId, payload);
    } catch (e) { st.err = e.message; render(); return; }
    st.cmpForm = null; st.err = null; st.cmpTick++; render();
  }

  function simpanTutupMt() {
    var m = st.mtReal;
    var v = null;
    (st.rows || []).forEach(function (x) { if (x._uuid === st.tutupMtUuid) v = x; });
    if (!v) return;
    if (!(Number(m.cost) > 0)) { st.mtErr = 'Biaya maintenance yang sebenarnya wajib diisi'; render(); return; }
    if (!m.done) { st.mtErr = 'Tanggal selesai wajib diisi'; render(); return; }
    if (v.maintenance_start && m.done < v.maintenance_start) { st.mtErr = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai'; render(); return; }
    st.busy = true; render();
    API.Vehicles.update(v._uuid, {
      admin_status: 'Aktif', admin_reason: null,
      maintenance_actual_cost_idr: Number(m.cost),
      maintenance_done_at: m.done,
      maintenance_close_note: String(m.note || '').trim() || null,
    }).then(function () {
      st.tutupMtUuid = null; st.selUuid = null; st.busy = false; load();
    }).catch(function (e) { st.busy = false; st.mtErr = e.message; render(); });
  }

  function scheduleService(v) {
    if (st.busy || !v || !v._uuid) return;
    st.busy = true; render();
    var today = new Date(), next = new Date(today); next.setDate(next.getDate() + 90);
    var iso = function (d) { return d.toISOString().slice(0, 10); };
    API.Vehicles.update(v._uuid, { last_service: iso(today), next_service: iso(next), engine_status: 'OK' })
      .then(function (updated) {
        st.busy = false;
        if (st.selUuid === v._uuid && updated) {
          var mapped = fromDB(updated);
          st.rows = (st.rows || []).map(function (x) { return x._uuid === v._uuid ? mapped : x; });
        }
        load();
      }).catch(function (e) { st.busy = false; st.err = e.message; render(); });
  }

  function createVehicle() {
    if (st.busy) return;
    var f = st.form;
    var plate = String(f.plate || '').trim();
    if (!plate) { st.err = 'No. plat wajib diisi'; render(); return; }
    var lain = (st.rows || []).filter(function (v) { return v._uuid !== st.editId; });
    if (lain.some(function (v) { return String(v.plate).toLowerCase() === plate.toLowerCase(); })) {
      st.err = 'Plat ' + plate + ' sudah terdaftar'; render(); return;
    }
    var imei = String(f.imei || '').trim();
    if (imei && !IMEI_RE.test(imei)) { st.err = 'IMEI harus 15 digit angka'; render(); return; }
    if (imei && lain.some(function (v) { return v.imei === imei; })) { st.err = 'IMEI ' + imei + ' sudah dipakai kendaraan lain'; render(); return; }
    if (f.admin_status !== 'Aktif' && !String(f.admin_reason || '').trim()) { st.err = 'Alasan wajib diisi untuk status administratif selain Aktif'; render(); return; }
    if (f.admin_status === 'Maintenance') {
      if (!(Number(f.mt_cost) > 0)) { st.err = 'Perkiraan biaya maintenance wajib diisi'; render(); return; }
      if (!f.mt_start || !f.mt_end) { st.err = 'Tanggal mulai dan rencana selesai maintenance wajib diisi'; render(); return; }
      if (f.mt_end < f.mt_start) { st.err = 'Rencana selesai tidak boleh lebih awal dari tanggal mulai'; render(); return; }
    }
    var keluar = keluarMaintenance();
    if (keluar) {
      if (!(Number(f.mt_real_cost) > 0)) { st.err = 'Biaya maintenance yang sebenarnya wajib diisi saat keluar dari status Maintenance'; render(); return; }
      if (!f.mt_done) { st.err = 'Tanggal selesai maintenance wajib diisi'; render(); render(); return; }
    }
    var thnIni = new Date().getFullYear();
    if (f.purchase_year !== '' && (Number(f.purchase_year) < 1980 || Number(f.purchase_year) > thnIni)) {
      st.err = 'Tahun beli harus antara 1980 dan ' + thnIni; render(); return;
    }
    if (f.economic_life_years !== '' && (Number(f.economic_life_years) < 1 || Number(f.economic_life_years) > 30)) {
      st.err = 'Umur ekonomis harus antara 1 dan 30 tahun'; render(); return;
    }
    var cold = COLD_TYPES.indexOf(f.type) >= 0 && !st.editId;
    if (cold) {
      if (!String(f.cmp_name || '').trim()) { st.err = 'Nama kompartemen wajib diisi untuk tipe perangkat cold-chain'; render(); return; }
      var mn = Number(f.cmp_min), mx = Number(f.cmp_max), sp = Number(f.cmp_setpoint);
      var tol = Number(f.cmp_tol), pre = Number(f.cmp_precool);
      if (!(mn < mx)) { st.err = 'Suhu minimum harus lebih kecil dari maksimum'; render(); return; }
      if (!(sp >= mn && sp <= mx)) { st.err = 'Setpoint harus berada di antara ' + mn + '°C dan ' + mx + '°C'; render(); return; }
      if (!(tol >= 0 && tol <= COLD.MAX_TOLERANCE_MIN)) { st.err = 'Toleransi harus antara 0 dan ' + COLD.MAX_TOLERANCE_MIN + ' menit'; render(); return; }
      if (!(pre >= 0 && pre <= COLD.MAX_PRECOOL_MIN)) { st.err = 'Pre-cooling harus antara 0 dan ' + COLD.MAX_PRECOOL_MIN + ' menit'; render(); return; }
    }
    st.busy = true; st.err = null; render();
    var isiUmum = {
      plate: plate, imei: imei || null, type: f.type,
      brand: String(f.brand || '').trim(), model: String(f.model || '').trim(),
      site: String(f.site || '').trim(),
      admin_status: f.admin_status,
      admin_reason: f.admin_status === 'Aktif' ? null : String(f.admin_reason || '').trim(),
      maintenance_cost_idr: f.admin_status === 'Maintenance' ? Number(f.mt_cost) : null,
      maintenance_start: f.admin_status === 'Maintenance' ? f.mt_start : null,
      maintenance_end: f.admin_status === 'Maintenance' ? f.mt_end : null,
      purchase_price_idr: f.purchase_price_idr === '' ? null : Number(f.purchase_price_idr),
      purchase_year: f.purchase_year === '' ? null : Number(f.purchase_year),
      economic_life_years: f.economic_life_years === '' ? null : Number(f.economic_life_years),
      odometer_start_km: f.odometer_km === '' ? null : Number(f.odometer_km),
      odometer_source: f.odometer_km === '' ? null : 'manual',
      protocol: f.protocol,
      device_profile_id: f.profileId || null,
      loc_node: f.loc_node || null,
    };
    if (keluar) {
      isiUmum.maintenance_actual_cost_idr = Number(f.mt_real_cost);
      isiUmum.maintenance_done_at = f.mt_done;
    }
    if (st.editId) {
      API.Vehicles.update(st.editId, isiUmum).then(function () {
        st.busy = false; st.showAdd = false; st.editId = null; load();
      }).catch(function (e) { st.busy = false; st.err = e.message; render(); });
      return;
    }
    API.nextCode(tenantId, 'vehicles', 'VH').then(function (code) {
      var payload = Object.assign({ code: code }, isiUmum, { status: 'offline', fuel: null, mileage: null, engine_status: null });
      return API.Vehicles.create(tenantId, payload).then(function () {
        if (cold) {
          COLD.addCompartment(tenantId, {
            vehicle: code, name: String(f.cmp_name).trim(), zone: f.cmp_zone,
            setpoint: Number(f.cmp_setpoint), min: Number(f.cmp_min),
            max: Number(f.cmp_max), tolerance_min: Number(f.cmp_tol),
            precool_min: Number(f.cmp_precool),
            sensor_mac: '', door_mac: '',
            battery: null, rssi: null, door: null, last_seen: 0,
            temp: null, humidity: null, active: f.cmp_active,
          });
          st.cmpTick++;
        }
        st.busy = false; st.showAdd = false; load();
      });
    }).catch(function (e) { st.busy = false; st.err = e.message; render(); });
  }

  function loadHistory() {
    var sel = selVehicle(); if (!sel || !sel._uuid) return;
    st.trips = [];
    API.listTrips(sel._uuid).then(function (d) {
      if (st.disposed) return;
      st.trips = (d || []).map(function (t) {
        return {
          id: t.code, date: t.trip_date, start: t.start_time, end: t.end_time,
          from: t.from_loc, to: t.to_loc, dist: Number(t.dist_km), fuel: Number(t.fuel_l),
          duration: t.duration_text, status: t.status,
        };
      });
      render();
    }).catch(function () { if (!st.disposed) { st.trips = []; render(); } });
  }

  function findRow(uuid) {
    var found = null;
    (st.rows || []).forEach(function (v) { if (v._uuid === uuid) found = v; });
    return found;
  }

  function onClick(e) {
    var t = e.target;
    var fuelDays = t.closest ? t.closest('[data-fuel-days]') : null;
    if (fuelDays) { st.fuelDays = Number(fuelDays.getAttribute('data-fuel-days')); render(); return; }
    var bd = t.closest ? t.closest('[data-flt-detail-backdrop]') : null;
    if (bd && t === bd) { st.selUuid = null; st.showHistory = false; render(); return; }
    var cb = t.closest ? t.closest('[data-flt-cmp-backdrop]') : null;
    if (cb && t === cb) { st.cmpForm = null; st.err = null; render(); return; }
    var mb = t.closest ? t.closest('[data-flt-mt-backdrop]') : null;
    if (mb && t === mb) { if (!st.busy) { st.tutupMtUuid = null; render(); } return; }
    var stopZone = t.closest ? t.closest('[data-flt-stop]') : null;
    var actEl = t.closest ? t.closest('[data-action]') : null;
    if (!actEl) return;
    var act = actEl.getAttribute('data-action');
    // Row actions inside the stop cells must win over the row itself.
    if (act !== 'open-row' && t.closest && t.closest('tr[data-action="open-row"]')) {
      // handled below anyway; row only triggers when the row itself is the action target.
    }
    switch (act) {
      case 'open-row': {
        var uuid = actEl.getAttribute('data-uuid');
        if (st.selUuid === uuid) { st.selUuid = null; } else { selectVehicle(uuid); }
        st.showHistory = false; render(); break;
      }
      case 'edit-row': { e.stopPropagation(); openEdit(findRow(actEl.getAttribute('data-uuid'))); break; }
      case 'tutup-mt-row': { e.stopPropagation(); bukaTutupMt(findRow(actEl.getAttribute('data-uuid'))); break; }
      case 'goto-coldchain': { e.stopPropagation(); if (ctx.navigate) ctx.navigate('fleet-coldchain'); break; }
      case 'open-add': openAdd(); break;
      case 'open-import': st.showImport = true; render(); break;
      case 'close-form': closeForm(); break;
      case 'save-vehicle': createVehicle(); break;
      case 'close-detail': st.selUuid = null; st.showHistory = false; render(); break;
      case 'close-history': st.showHistory = false; render(); break;
      case 'open-history': st.showHistory = true; render(); loadHistory(); break;
      case 'detail-tab': st.detailTab = actEl.getAttribute('data-tab'); render(); break;
      case 'edit-vehicle': { var s1 = selVehicle(); if (s1) openEdit(s1); break; }
      case 'open-tutup-mt': { var s2 = selVehicle(); if (s2) bukaTutupMt(s2); break; }
      case 'schedule-service': { var s3 = selVehicle(); if (s3) scheduleService(s3); break; }
      case 'add-cmp': { var s4 = selVehicle(); st.err = null; st.cmpForm = emptyCmp(s4 ? s4.id : ''); render(); break; }
      case 'edit-cmp': {
        var selNow = selVehicle();
        var cs = selNow ? (COLD.compartmentsOf(tenantId, selNow.id) || []) : [];
        var found = null;
        cs.forEach(function (c) { if (String(c.id) === actEl.getAttribute('data-cmp')) found = c; });
        if (found) { st.err = null; st.cmpForm = Object.assign({}, found); render(); }
        break;
      }
      case 'del-cmp': {
        var selNow2 = selVehicle();
        var cs2 = selNow2 ? (COLD.compartmentsOf(tenantId, selNow2.id) || []) : [];
        var found2 = null;
        cs2.forEach(function (c) { if (String(c.id) === actEl.getAttribute('data-cmp')) found2 = c; });
        if (found2 && window.confirm('Hapus kompartemen "' + found2.name + '"? Riwayat excursion-nya ikut kehilangan rujukan.')) {
          COLD.removeCompartment(tenantId, found2.id); st.cmpTick++; render();
        }
        break;
      }
      case 'close-cmp': st.cmpForm = null; st.err = null; render(); break;
      case 'save-cmp': saveCmp(); break;
      case 'close-tutup-mt': if (!st.busy) { st.tutupMtUuid = null; render(); } break;
      case 'save-tutup-mt': simpanTutupMt(); break;
      case 'set-status': st.statusF = actEl.getAttribute('data-status'); render(); break;
      case 'kpi-status': {
        var k = actEl.getAttribute('data-status');
        st.statusF = st.statusF === k ? 'all' : k; render(); break;
      }
      case 'kpi-service': st.needsService = !st.needsService; render(); break;
    }
    void stopZone;
  }

  function onChange(e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-flt-site')) { st.siteF = t.value; render(); return; }
    if (t.hasAttribute && t.hasAttribute('data-flt-field')) {
      var k = t.getAttribute('data-flt-field');
      if (k === 'hier_site') { st.form.hier_site = t.value; st.form.loc_node = ''; render(); return; }
      if (k === 'profileId') {
        var p = null;
        fleetProfiles.forEach(function (x) { if (x.id === t.value) p = x; });
        st.form.profileId = t.value;
        if (p && p.protocol) st.form.protocol = p.protocol;
        render(); return;
      }
      if (k === 'cmp_zone') {
        var z = ZP[t.value];
        st.form.cmp_zone = t.value;
        if (z) { st.form.cmp_setpoint = z.setpoint; st.form.cmp_min = z.min; st.form.cmp_max = z.max; st.form.cmp_tol = z.tol; st.form.cmp_precool = z.precool; }
        render(); return;
      }
      if (k === 'cmp_active') { st.form.cmp_active = t.checked; return; }
      st.form[k] = t.value; render(); return;
    }
    if (t.hasAttribute && t.hasAttribute('data-flt-cmp')) {
      var ck = t.getAttribute('data-flt-cmp');
      if (!st.cmpForm) return;
      if (ck === 'zone') {
        var z2 = ZP[t.value];
        st.cmpForm.zone = t.value;
        if (z2) { st.cmpForm.setpoint = z2.setpoint; st.cmpForm.min = z2.min; st.cmpForm.max = z2.max; st.cmpForm.tolerance_min = z2.tol; st.cmpForm.precool_min = z2.precool; }
        render(); return;
      }
      if (ck === 'active') { st.cmpForm.active = t.checked; return; }
      st.cmpForm[ck] = (ck === 'sensor_mac' || ck === 'door_mac') ? t.value.toUpperCase() : t.value;
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-flt-mt')) {
      var mk = t.getAttribute('data-flt-mt');
      st.mtReal[mk] = t.value;
      if (mk === 'cost') render();
      return;
    }
  }

  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-flt-search')) {
      st.search = t.value;
      var inp = el.querySelector('[data-flt-search]');
      var pos = inp ? inp.selectionStart : null;
      render();
      var inp2 = el.querySelector('[data-flt-search]');
      if (inp2) { inp2.focus(); if (pos != null) { try { inp2.setSelectionRange(pos, pos); } catch (err) {} } }
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-flt-field')) {
      var k = t.getAttribute('data-flt-field');
      if (t.tagName.toLowerCase() === 'select' || t.type === 'checkbox') return; // change owns these
      if (k === 'imei') { st.form.imei = String(t.value).replace(/\D/g, ''); t.value = st.form.imei; return; }
      st.form[k] = t.value;
      if (k === 'purchase_price_idr' || k === 'purchase_year' || k === 'economic_life_years' || k === 'odometer_km') render();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-flt-cmp')) {
      var ck = t.getAttribute('data-flt-cmp');
      if (t.tagName.toLowerCase() === 'select' || t.type === 'checkbox') return;
      if (st.cmpForm) st.cmpForm[ck] = t.value;
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-flt-mt')) {
      st.mtReal[t.getAttribute('data-flt-mt')] = t.value; return;
    }
  }

  function onKeydown(e) {
    var t = e.target;
    if (e.key === 'Escape') {
      if (st.cmpForm) { st.cmpForm = null; st.err = null; render(); return; }
      if (st.tutupMtUuid && !st.busy) { st.tutupMtUuid = null; render(); return; }
      if (st.showAdd) { closeForm(); return; }
      if (st.showImport) { st.showImport = false; render(); return; }
      if (st.selUuid) { st.selUuid = null; st.showHistory = false; render(); return; }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute) {
      var a = t.getAttribute('data-action');
      if (a === 'open-row') { e.preventDefault(); var uuid = t.getAttribute('data-uuid'); if (st.selUuid === uuid) st.selUuid = null; else selectVehicle(uuid); st.showHistory = false; render(); return; }
      if (a === 'kpi-status' || a === 'kpi-service') {
        e.preventDefault();
        if (a === 'kpi-service') st.needsService = !st.needsService;
        else { var k = t.getAttribute('data-status'); st.statusF = st.statusF === k ? 'all' : k; }
        render(); return;
      }
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeydown);

  try { st.tripRows = TRIPS_LIB.loadTrips(tenantId) || []; } catch (e) { st.tripRows = []; }
  if (API.Sites && API.Sites.list) {
    API.Sites.list(tenantId).then(function (rows) {
      if (st.disposed) return;
      st.siteOpts = (rows || []).filter(function (s) { return s.active !== false; }).map(function (s) { return s.name; });
    }).catch(function () {});
  }
  if (API.Maintenance && API.Maintenance.list) {
    API.Maintenance.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.windows = d || [];
    }).catch(function () {});
  }

  render();
  load();

  return function cleanup() {
    st.disposed = true;
    subCleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
    subCleanups = [];
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeydown);
  };
});
