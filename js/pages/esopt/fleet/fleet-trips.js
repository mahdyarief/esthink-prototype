// Trip Management — port of HEAD:src/screens/FleetTrips.jsx, with
// HEAD:src/components/TripGeofenceTab.jsx, TripMapPicker.jsx and
// GeofenceDraw.jsx inlined as helper functions below (single page file).
// Libs (App.lib): lib/trips.js, lib/geofence.js, lib/api.js (Vehicles, Drivers,
// Sites, getFinanceSettings), lib/finance.js, lib/coldchain.js,
// lib/locations.js, lib/offlineTiles.js. Leaflet loads locally
// (assets/vendor/leaflet/leaflet.js); tiles use the offline canvas layer from
// lib/offlineTiles.js (no network). Focus trap (lib/a11y useFocusTrap) is
// replaced by an Escape-close + initial-focus handler here; keyboard row
// activation mirrors onActivateKey (Enter/Space) from the same lib.
App.page('fleet-trips', async function (el, ctx) {
  var h = App.h, raw = App.raw, icon = App.icon;
  var L = window.L || null;
  if (!L) { try { await App.load('assets/vendor/leaflet/leaflet.js'); L = window.L || null; } catch (e) { L = null; } }
  var TRIPS, GEO, API, FIN, COLD, LOC, OT;
  try {
    TRIPS = await App.lib('lib/trips.js');
    GEO = await App.lib('lib/geofence.js');
    API = await App.lib('lib/api.js');
    FIN = await App.lib('lib/finance.js');
    COLD = await App.lib('lib/coldchain.js');
    LOC = await App.lib('lib/locations.js');
    OT = await App.lib('lib/offlineTiles.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;
  var idr = function (n) { return (n == null || n === '') ? '\u2014' : 'Rp ' + Number(n).toLocaleString('id-ID'); };
  var dt = function (s) { return s ? String(s).replace('T', ' ') : '\u2014'; };
  var MAX_POD_BYTES = 1024 * 1024;
  var TRIP_STATUS = TRIPS.TRIP_STATUS;
  var POS = TRIPS.POS_BIAYA;
  var FAKTOR_JARAK_JALAN = TRIPS.FAKTOR_JARAK_JALAN;
  function realisasiTotal(t) { return TRIPS.realisasiTotal(t); }
  function realisasiBelumDiisi(t) { return t.status === 'delivered' && realisasiTotal(t) === 0; }
  var KONSUMSI_ARMADA_KM_PER_L = 7.7;
  function konsumsiKendaraan(trips, plate, hargaBBM) {
    var riwayat = (trips || [])
      .filter(function (t) { return t.plate === plate && t.dist_km > 0 && Number(t.realisasi_liter) > 0 && t.liter_sumber !== 'perkiraan'; })
      .sort(function (a, b) { return String(b.depart).localeCompare(String(a.depart)); })
      .slice(0, 10);
    if (riwayat.length) {
      var km = riwayat.reduce(function (n, t) { return n + Number(t.dist_km) * FAKTOR_JARAK_JALAN; }, 0);
      var liter = riwayat.reduce(function (n, t) { return n + Number(t.realisasi_liter); }, 0);
      if (liter > 0) return { nilai: km / liter, sumber: 'rata-rata ' + riwayat.length + ' trip terakhir' };
    }
    return { nilai: KONSUMSI_ARMADA_KM_PER_L, sumber: 'standar armada' };
  }

  var st = {
    disposed: false,
    trips: TRIPS.loadTrips(tenantId),
    filter: 'all',
    podOpen: null,
    importOpen: false, importText: '', importPreview: null, importErr: null,
    addOpen: false,
    detailId: null, detailTab: 'detail', podErr: null,
    rea: null, reaSrc: null, reaNote: '', reaMsg: null,
    liter: '', hargaLiter: '', literSrc: null,
    gate: null, gateNote: '', gateAck: false,
    vehicles: []
  };
  var subCleanups = [];
  var lineTimers = [];
  function later(fn, ms) { var t = setTimeout(fn, ms); lineTimers.push(t); return t; }
  function eachCleanup() { subCleanups.forEach(function (f) { try { f(); } catch (e) {} }); subCleanups = []; }

  // ---- state helpers -------------------------------------------------------
  function tripById(id) {
    for (var i = 0; i < st.trips.length; i++) if (st.trips[i].id === id) return st.trips[i];
    return null;
  }
  function currentTrip() { return st.detailId ? tripById(st.detailId) : null; }
  function shownTrips() {
    return st.trips.filter(function (t) {
      return st.filter === 'all' ? true
        : st.filter === 'need_actual' ? realisasiBelumDiisi(t)
        : t.status === st.filter;
    });
  }
  function countsByStatus() {
    var a = {};
    st.trips.forEach(function (t) { a[t.status] = (a[t.status] || 0) + 1; });
    return a;
  }

  // ---- small fragments -----------------------------------------------------
  function field(label, inner) {
    return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">${label}</span>${inner}</label>`;
  }
  function rowHtml(label, val, mono) {
    return h`<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border-dim)">
      <span style="font-size:12px;color:var(--text-300)">${label}</span>
      <span style="font-family:${mono ? 'var(--font-mono)' : 'var(--font-body)'};font-size:12.5px;color:var(--text-100)">${val}</span></div>`;
  }

  // ---- main render ---------------------------------------------------------
  function renderMain() {
    var belumRekap = st.trips.filter(realisasiBelumDiisi);
    var shown = shownTrips();
    var counts = countsByStatus();
    var kpis = [['scheduled', 'Terjadwal', 'var(--info)'], ['in_transit', 'Dalam Perjalanan', 'var(--warn)'], ['delivered', 'Terkirim', 'var(--up)'], ['all', 'Total Trip', 'var(--cyan)']];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Trip Management</h1>
          <div class="page-sub">Jadwalkan perjalanan armada, import dari Excel, &amp; simpan bukti pengiriman</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="open-import">${icon('Upload', 13)} Import Excel/CSV</button>
          <button type="button" class="btn-sm-primary" data-action="open-add">${icon('Plus', 13)} Tambah Trip</button>
        </div>
      </div>

      ${belumRekap.length > 0 ? h`<div style="display:flex;align-items:center;gap:10px;background:var(--warn-dim);border:1px solid rgba(255,184,0,.3);border-radius:var(--radius);padding:9px 14px;margin-bottom:12px;font-size:12.5px;color:var(--text-200)">
          <span style="color:var(--warn);flex-shrink:0">${icon('AlertTriangle', 15)}</span>
          <span style="flex:1">${belumRekap.length} trip sudah selesai tetapi realisasi biayanya belum diisi.</span>
          <button type="button" class="btn-sm-outline" data-action="toggle-need-actual">${st.filter === 'need_actual' ? 'Tampilkan semua' : 'Lihat'}</button>
        </div>` : ''}

      <div class="g4 mb-4">
        ${kpis.map(function (row) {
          var k = row[0], l = row[1], c = row[2];
          return h`<div class="kpi" data-action="filter-kpi" data-filter="${k}" role="button" tabindex="0"
            style="cursor:pointer;box-shadow:${st.filter === k ? 'inset 0 0 0 2px ' + c : 'none'}">
            <div class="kpi-label">${l}</div>
            <div class="kpi-value" style="color:${c}">${k === 'all' ? st.trips.length : (counts[k] || 0)}</div>
            ${icon('Truck', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead><tr>
              <th>Kendaraan</th><th>Plat</th><th>Driver</th><th>Rute</th>
              <th>Berangkat</th><th>Tiba</th><th>Budget</th><th>Status</th><th>Bukti</th>
            </tr></thead>
            <tbody>
              ${shown.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada trip. Tambah manual atau import Excel/CSV.</td></tr>` : ''}
              ${shown.map(function (t) { return tripRow(t); })}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>`);
  }

  function tripRow(t) {
    var stt = TRIP_STATUS[t.status] || TRIP_STATUS.scheduled;
    var geos = GEO.geofencesOf(t);
    var budgetTitle = t.budget_items ? 'BBM ' + idr(t.budget_items.bbm) + ' \u00b7 Tol ' + idr(t.budget_items.tol) + ' \u00b7 Parkir ' + idr(t.budget_items.parkir) + ' \u00b7 Uang Makan ' + idr(t.budget_items.makan) + ' \u00b7 Lainnya ' + idr(t.budget_items.lain) : '';
    var total = realisasiTotal(t);
    var routeMeta = '';
    if (t.dist_km != null || (t.waypoints && t.waypoints.length) || geos.length > 0) {
      var parts = [];
      if (t.dist_km != null) parts.push(t.dist_km + ' km');
      if (t.waypoints && t.waypoints.length) parts.push(t.waypoints.length + ' singgah');
      var geoSpan = geos.length > 0 ? h`<span title="${geos.map(function (g) { return GEO.geofenceLabel(g); }).filter(Boolean).join('\n')}" style="margin-left:${(t.dist_km != null || (t.waypoints && t.waypoints.length)) ? '6px' : '0px'};padding:0 5px;border-radius:4px;border:1px solid var(--border-base);color:var(--cyan);font-family:var(--font-sans, inherit)">${geos.length} geofence</span>` : '';
      routeMeta = h`<div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px;margin-left:17px">${parts.join(' \u00b7 ')}${geoSpan}</div>`;
    }
    var podCell;
    if (t.pods && t.pods.length) {
      podCell = h`<button type="button" data-action="toggle-pod" data-trip="${t.id}" aria-expanded="${st.podOpen === t.id ? 'true' : 'false'}" aria-label="Lihat ${t.pods.length} bukti pengiriman"
        style="background:none;border:none;padding:0;cursor:pointer;font:inherit;font-size:11.5px;color:var(--cyan);text-decoration:underline">${t.pods.length} POD</button>
        ${st.podOpen === t.id ? podPopover(t.pods) : ''}`;
    } else {
      podCell = h`<span style="font-size:11px;color:var(--text-300)">\u2014</span>`;
    }
    return h`<tr data-action="open-detail" data-trip="${t.id}" tabindex="0" style="cursor:pointer" aria-label="Detail trip ${t.plate}">
      <td style="font-size:12px;color:var(--text-100);font-weight:500">${t.vehicle}</td>
      <td><span class="mono" style="font-size:11.5px;color:var(--cyan)">${t.plate}</span></td>
      <td style="font-size:12px;color:var(--text-200)">${t.driver}</td>
      <td style="font-size:12px;color:var(--text-200)">
        <div><span style="vertical-align:middle;color:var(--text-300);margin-right:3px">${icon('MapPin', 11)}</span>${t.route_from} \u2192 ${t.route_to}</div>
        ${routeMeta}
      </td>
      <td><span class="mono" style="font-size:11px;color:var(--text-300)">${dt(t.depart)}</span></td>
      <td><span class="mono" style="font-size:11px;color:var(--text-300)">${dt(t.arrive)}</span></td>
      <td>
        <span class="mono" style="font-size:11.5px" title="${budgetTitle}">${idr(t.budget)}</span>
        ${total > 0 ? h`<div class="mono" style="font-size:10.5px;color:${total > (t.budget || 0) ? 'var(--down)' : 'var(--up)'}">real ${idr(total)}</div>`
          : realisasiBelumDiisi(t) ? h`<div style="font-size:10px;color:var(--warn)">realisasi belum diisi</div>` : ''}
      </td>
      <td><span class="badge ${stt.cls}">${stt.label}</span></td>
      <td data-pod-cell style="position:relative">${podCell}</td>
    </tr>`;
  }

  function podPopover(pods) {
    return h`<div role="dialog" aria-label="Bukti pengiriman" data-pod-popover
      style="position:absolute;top:100%;left:0;z-index:40;min-width:190px;margin-top:4px;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);box-shadow:0 6px 20px rgba(0,0,0,.18);padding:9px 11px">
      <div style="font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-300);margin-bottom:6px">Bukti</div>
      <div style="display:flex;flex-direction:column;gap:5px">
        ${pods.map(function (p) { return h`<a href="${p.dataUrl}" target="_blank" rel="noreferrer" style="font-size:11.5px;color:var(--cyan);text-decoration:underline;word-break:break-all">${p.name}</a>`; })}
      </div>
    </div>`;
  }

  // ---- shared panel chrome -------------------------------------------------
  function panelShell(opts) {
    // opts: {title, sub, body, width, label, action}
    var wrap = document.createElement('div');
    wrap.innerHTML = String(h`
      <div class="so-back" data-panel-back></div>
      <div class="slide-over" role="dialog" aria-modal="true" aria-label="${opts.label}" tabindex="-1"${opts.width ? h` style="width:${opts.width}px"` : ''}>
        <div class="so-hdr">
          <div><h2 class="so-title">${opts.title}</h2>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${opts.sub}</div></div>
          <button type="button" class="btn-icon-ghost" data-action="close-panel" aria-label="Tutup">${icon('X', 15)}</button>
        </div>
        <div class="so-body" data-panel-body style="display:flex;flex-direction:column;gap:14px"></div>
      </div>`);
    var body = wrap.querySelector('[data-panel-body]');
    body.innerHTML = String(opts.body);
    el.appendChild(body.parentNode.parentNode ? wrap.firstElementChild : wrap.firstElementChild);
    // append both nodes (back + panel) in order
    while (wrap.firstChild) el.appendChild(wrap.firstChild);
    var panel = el.querySelector('.slide-over');
    if (panel) { try { panel.focus({ preventScroll: true }); } catch (e) {} }
    return { body: body, panel: panel };
  }
  function clearPanels() {
    eachCleanup();
    var back = el.querySelector('.so-back'); if (back) back.remove();
    var panel = el.querySelector('.slide-over'); if (panel) panel.remove();
    var modalBack = el.querySelector('.modal-back'); if (modalBack) modalBack.remove();
    var geoModal = el.querySelector('[data-geofence-modal]'); if (geoModal) geoModal.remove();
    var toastEl = el.querySelector('[data-trip-toast]'); if (toastEl) toastEl.remove();
  }
  function findTrip(id) { return tripById(id); }

  // ---- Import panel --------------------------------------------------------
  function openImport() {
    st.importOpen = true; st.importText = ''; st.importPreview = null; st.importErr = null;
    var body = h`<div style="display:flex;gap:8px;flex-wrap:wrap">
        <label class="btn-sm-outline" style="cursor:pointer">${icon('Upload', 13)} Pilih file (.csv / .xls)
          <input type="file" data-import-file accept=".csv,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel" style="display:none"/>
        </label>
        <button type="button" class="btn-sm-ghost" data-action="download-xls">${icon('Download', 13)} Template Excel (.xls)</button>
        <button type="button" class="btn-sm-ghost" data-action="download-csv">${icon('Download', 13)} Template CSV</button>
      </div>
      <div style="font-size:11px;color:var(--text-300);line-height:1.6">
        Kolom: <span class="mono">kode, kendaraan, plat, driver, origin_label, stopover_1-4_label, destination_label, scheduled_at, arrived_at, distance_km, status, budget_fuel, budget_toll, budget_parking, budget_meal, budget_other</span>. Budget diisi per pos; totalnya dihitung sendiri.
        Kolom "rute" boleh format <span class="mono">Jakarta - Bandung</span>.
        File <span class="mono">.xlsx</span> asli: simpan dulu sebagai <span class="mono">.xls</span> atau <span class="mono">.csv</span>.
      </div>
      <label style="display:flex;flex-direction:column;gap:6px">
        <span style="font-size:11px;color:var(--text-300)">Atau tempel data CSV</span>
        <textarea class="textarea" data-import-text rows="6" placeholder="${TRIPS.TRIP_CSV_TEMPLATE}" style="resize:vertical;font-family:var(--font-mono);font-size:11px">${st.importText}</textarea>
      </label>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn-sm-outline" data-action="import-preview" disabled="${st.importText.trim() ? '' : 'disabled'}">Pratinjau</button>
      </div>
      ${st.importErr ? h`<div style="font-size:12px;color:var(--down)">${st.importErr}</div>` : ''}
      ${st.importPreview ? importPreviewHtml() : ''}`;
    panelShell({ title: 'Import Trip dari Excel/CSV', label: 'Import Trip', sub: 'Unggah file .xls / .csv, atau tempel isinya di bawah.', body: body });
  }
  function importPreviewHtml() {
    var preview = st.importPreview;
    var validN = preview.filter(function (r) { return !r._err; }).length;
    var errN = preview.length - validN;
    return h`<div>
      <div style="font-size:11px;color:var(--text-300);margin-bottom:6px;font-weight:600;text-transform:uppercase;letter-spacing:.05em">Pratinjau (${preview.length} baris)</div>
      <div style="display:flex;gap:14px;margin-bottom:8px;font-size:12px">
        <span style="color:var(--up)">\u2713 ${validN} valid</span>
        ${errN > 0 ? h`<span style="color:var(--down)">\u26a0 ${errN} error</span>` : ''}
      </div>
      <div style="max-height:230px;overflow-y:auto;border:1px solid var(--border-dim);border-radius:var(--radius)">
        <div class="table-container"><table class="table dtable"><thead><tr><th>#</th><th>Kendaraan</th><th>Plat</th><th>Rute</th><th>Budget</th><th>Status</th></tr></thead>
          <tbody>${preview.map(function (t, i) {
            return h`<tr style="background:${t._err ? 'var(--down-dim)' : 'transparent'}">
              <td style="font-size:11px;color:var(--text-300)">${i + 1}</td>
              <td style="font-size:11.5px">${t.vehicle || '\u2014'}</td>
              <td class="mono" style="font-size:11px">${t.plate || '\u2014'}</td>
              <td style="font-size:11.5px">${t.route_from || '\u2014'} \u2192 ${t.route_to || '\u2014'}</td>
              <td class="mono" style="font-size:11px">${idr(t.budget)}</td>
              <td>${t._err ? h`<span style="font-size:10.5px;color:var(--down)">\u26a0 ${t._err}</span>` : h`<span style="font-size:11px;color:var(--up)">\u2713 valid</span>`}</td>
            </tr>`;
          })}</tbody>
        </table></div>
      </div>
      ${errN > 0 ? h`<div style="font-size:11px;color:var(--text-300);margin-top:6px;line-height:1.5">${errN} baris error akan dilewati. Perbaiki file lalu pratinjau ulang, atau lanjut impor ${validN} baris valid.</div>` : ''}
      <button type="button" class="btn-primary" data-action="import-confirm" disabled="${validN === 0 ? 'disabled' : ''}"
        style="margin-top:12px;opacity:${validN === 0 ? '.5' : '1'};cursor:${validN === 0 ? 'not-allowed' : 'pointer'}">${icon('Plus', 14)} Impor ${validN} Trip Valid</button>
    </div>`;
  }
  function validateRow(t) {
    if (!t.plate && !t.vehicle) return 'kendaraan & plat kosong';
    if (!t.route_from && !t.route_to) return 'rute kosong';
    return null;
  }
  function doParse(text) {
    var res = TRIPS.parseTripFile(text != null ? text : st.importText);
    if (res.error) { st.importErr = res.error; st.importPreview = null; var b = el.querySelector('[data-panel-body]'); if (b) b.innerHTML = String(panelBodyImport()); var ta = el.querySelector('[data-import-text]'); if (ta) ta.focus(); return; }
    st.importErr = null;
    st.importPreview = res.trips.map(function (row) { var r = {}; Object.keys(row).forEach(function (k) { r[k] = row[k]; }); r._err = validateRow(row); return r; });
    var b2 = el.querySelector('[data-panel-body]'); if (b2) b2.innerHTML = String(panelBodyImport());
  }
  function panelBodyImport() {
    var preview = st.importPreview;
    return h`<div style="display:flex;gap:8px;flex-wrap:wrap">
        <label class="btn-sm-outline" style="cursor:pointer">${icon('Upload', 13)} Pilih file (.csv / .xls)
          <input type="file" data-import-file accept=".csv,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel" style="display:none"/>
        </label>
        <button type="button" class="btn-sm-ghost" data-action="download-xls">${icon('Download', 13)} Template Excel (.xls)</button>
        <button type="button" class="btn-sm-ghost" data-action="download-csv">${icon('Download', 13)} Template CSV</button>
      </div>
      <div style="font-size:11px;color:var(--text-300);line-height:1.6">
        Kolom: <span class="mono">kode, kendaraan, plat, driver, origin_label, stopover_1-4_label, destination_label, scheduled_at, arrived_at, distance_km, status, budget_fuel, budget_toll, budget_parking, budget_meal, budget_other</span>. Budget diisi per pos; totalnya dihitung sendiri.
        Kolom "rute" boleh format <span class="mono">Jakarta - Bandung</span>.
        File <span class="mono">.xlsx</span> asli: simpan dulu sebagai <span class="mono">.xls</span> atau <span class="mono">.csv</span>.
      </div>
      <label style="display:flex;flex-direction:column;gap:6px">
        <span style="font-size:11px;color:var(--text-300)">Atau tempel data CSV</span>
        <textarea class="textarea" data-import-text rows="6" placeholder="${TRIPS.TRIP_CSV_TEMPLATE}" style="resize:vertical;font-family:var(--font-mono);font-size:11px">${st.importText}</textarea>
      </label>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn-sm-outline" data-action="import-preview" disabled="${String(st.importText).trim() ? '' : 'disabled'}">Pratinjau</button>
      </div>
      ${st.importErr ? h`<div style="font-size:12px;color:var(--down)">${st.importErr}</div>` : ''}
      ${preview ? importPreviewHtml() : ''}`;
  }
  function downloadText(content, filename, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  // ---- TripMapPicker (inlined) ---------------------------------------------
  var CITY_LL = {
    'Jakarta Pusat': [-6.18, 106.83], 'Jakarta Selatan': [-6.26, 106.81], 'Jakarta Barat': [-6.17, 106.76], 'Jakarta Timur': [-6.23, 106.90],
    'Bekasi': [-6.24, 106.99], 'Bogor': [-6.60, 106.79], 'Cikampek': [-6.42, 107.46], 'Bandung': [-6.92, 107.61], 'Cianjur': [-6.82, 107.14],
    'Cirebon': [-6.71, 108.56], 'Semarang': [-6.97, 110.42], 'Yogyakarta': [-7.80, 110.36], 'Surabaya': [-7.26, 112.75], 'Malang': [-7.98, 112.63],
    'Medan': [3.60, 98.67], 'Palembang': [-2.98, 104.76], 'Makassar': [-5.15, 119.43], 'Balikpapan': [-1.24, 116.85], 'Denpasar': [-8.67, 115.22]
  };
  var MAP_R = 6371;
  function toRad(d) { return d * Math.PI / 180; }
  function haversine(a, b) {
    var dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * MAP_R * Math.asin(Math.sqrt(s));
  }
  function pinIcon(color) {
    return L.divIcon({
      html: '<div style="width:20px;height:20px;border-radius:50% 50% 50% 0;background:' + color + ';transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,.5)"></div>',
      className: '', iconSize: [20, 20], iconAnchor: [10, 18]
    });
  }
  function stopColor(i, n) { return i === 0 ? '#0DCC85' : i === n - 1 ? '#EF4444' : '#1E88C7'; }
  function stopLabel(i, n) { return i === 0 ? 'Asal' : i === n - 1 ? 'Tujuan' : 'Singgah ' + i; }
  function addTiles(map) { if (OT && OT.offlineTileLayer) { try { OT.offlineTileLayer(L, { maxZoom: 18 }).addTo(map); return; } catch (e) {} } }

  // Add-panel local state
  var add = null;
  function emptyAddForm() {
    return {
      type: '', plate: '', vehicle: '', driver: '',
      route_from: '', route_to: '', waypoints: [], stops: [], dist_km: null,
      depart: '', arrive: '', status: 'scheduled', description: '',
      geofence: null, geofences: [],
      b_bbm: '', b_tol: '', b_parkir: '', b_makan: '', b_lain: '', b_bbm_auto: false
    };
  }
  function mountTripMapPicker(container, cities, onChange, initialStops) {
    var stops = (initialStops && initialStops.length ? initialStops.map(function (x) { return { name: x.name || '', lat: Number(x.lat), lng: Number(x.lng) }; }) : [
      { name: 'Jakarta Pusat', lat: -6.18, lng: 106.83 },
      { name: 'Bandung', lat: -6.92, lng: 107.61 }
    ]);
    var active = 0;
    var dist = 0;
    var map = null, layer = null, destroyed = false;
    container.innerHTML = String(h`<div data-picker-list></div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <button type="button" class="btn-sm-outline" data-picker-add style="display:flex;align-items:center;gap:5px">${icon('Plus', 12)} Tambah Pemberhentian</button>
        <span style="font-size:10.5px;color:var(--text-300)">klik baris untuk pilih titik aktif, lalu klik peta / geser pin</span>
      </div>
      <div data-picker-map style="height:230px;border-radius:var(--radius);overflow:hidden;border:1px solid var(--border-base)"></div>
      <div data-picker-foot style="margin-top:6px;font-size:11.5px;color:var(--text-200)"></div>`);
    var listEl = container.querySelector('[data-picker-list]');
    var footEl = container.querySelector('[data-picker-foot]');
    var cityOpts = Array.from(new Set([].concat(cities || [], Object.keys(CITY_LL))));
    function renderList() {
      listEl.innerHTML = String(h`<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px">
        ${stops.map(function (s, i) {
          return h`<div data-picker-row="${i}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:6px;cursor:pointer;background:${active === i ? 'var(--cyan-dim)' : 'var(--bg-overlay)'};border:1px solid ${active === i ? 'var(--cyan)' : 'var(--border-dim)'}">
            <span style="width:9px;height:9px;border-radius:50%;background:${stopColor(i, stops.length)};flex-shrink:0"></span>
            <span style="font-size:10.5px;color:var(--text-300);width:60px;flex-shrink:0;font-family:var(--font-mono)">${stopLabel(i, stops.length)}</span>
            <select class="select" data-picker-city="${i}" style="flex:1;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:5px;padding:5px 8px;font-size:12px;color:var(--text-100);cursor:pointer">
              <option value="">\u2014 pilih kota \u2014</option>
              ${s.name && cityOpts.indexOf(s.name) < 0 ? h`<option value="${s.name}" selected>${s.name}</option>` : ''}
              ${cityOpts.map(function (c) { return h`<option value="${c}"${c === s.name ? h` selected` : ''}>${c}</option>`; })}
            </select>
            ${i !== 0 && i !== stops.length - 1 ? h`<button type="button" data-picker-remove="${i}" aria-label="Hapus pemberhentian" style="background:none;border:none;cursor:pointer;color:var(--down);display:flex">${icon('X', 13)}</button>` : h`<span style="width:13px"></span>`}
          </div>`;
        })}
      </div>`);
    }
    function redraw() {
      if (!layer || destroyed) return;
      layer.clearLayers();
      L.polyline(stops.map(function (s) { return [s.lat, s.lng]; }), { color: '#1E3ABA', weight: 3, opacity: .75, dashArray: '8,6' }).addTo(layer);
      stops.forEach(function (s, i) {
        var m = L.marker([s.lat, s.lng], { draggable: true, icon: pinIcon(stopColor(i, stops.length)) }).addTo(layer);
        m.bindTooltip(stopLabel(i, stops.length));
        m.on('dragend', function () { var ll = m.getLatLng(); stops[i] = { name: stops[i].name, lat: ll.lat, lng: ll.lng }; sync(); });
      });
      var d = 0;
      for (var i = 1; i < stops.length; i++) d += haversine({ lat: stops[i - 1].lat, lng: stops[i - 1].lng }, { lat: stops[i].lat, lng: stops[i].lng });
      dist = d;
      footEl.innerHTML = String(h`Rute: ${stops.map(function (s) { return s.name || '?'; }).join(' \u2192 ')} \u00b7 Jarak total <b style="font-family:var(--font-mono);color:var(--cyan)">${dist.toFixed(1)} km</b>`);
      if (onChange) onChange(stops.slice(), d);
    }
    function sync() { renderList(); redraw(); }
    listEl.addEventListener('click', function (e) {
      if (destroyed) return;
      var rm = e.target.closest ? e.target.closest('[data-picker-remove]') : null;
      if (rm) { e.stopPropagation(); var ri = Number(rm.getAttribute('data-picker-remove')); if (stops.length > 2) { stops.splice(ri, 1); if (active === ri) active = Math.max(0, stops.length - 1); sync(); } return; }
      var row = e.target.closest ? e.target.closest('[data-picker-row]') : null;
      if (row) { active = Number(row.getAttribute('data-picker-row')); renderList(); }
    });
    listEl.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('[data-picker-city]') : null;
      if (!sel) return;
      var i = Number(sel.getAttribute('data-picker-city'));
      var ll = CITY_LL[sel.value];
      stops[i] = { name: sel.value, lat: ll ? ll[0] : stops[i].lat, lng: ll ? ll[1] : stops[i].lng };
      if (ll && map) map.panTo(ll);
      sync();
    });
    var addBtn = container.querySelector('[data-picker-add]');
    addBtn.addEventListener('click', function () {
      var last = stops[stops.length - 1], prev = stops[stops.length - 2] || stops[0];
      var mid = { name: '', lat: (prev.lat + last.lat) / 2, lng: (prev.lng + last.lng) / 2 };
      stops.splice(stops.length - 1, 0, mid);
      sync();
    });
    if (L) {
      var mapEl = container.querySelector('[data-picker-map]');
      map = L.map(mapEl, { center: [-6.9, 107.2], zoom: 8 });
      addTiles(map);
      layer = L.layerGroup().addTo(map);
      map.on('click', function (e) { stops[active] = { name: stops[active].name, lat: e.latlng.lat, lng: e.latlng.lng }; sync(); });
      var t = later(function () { if (map) map.invalidateSize(); }, 220);
      var layerCleanup = function () { clearTimeout(t); if (map) { try { map.remove(); } catch (e) {} } map = null; layer = null; };
      subCleanups.push(layerCleanup);
    }
    renderList();
    redraw();
    return { stops: function () { return stops; } };
  }

  // ---- GeofenceDraw (inlined) ----------------------------------------------
  var draw = null; // {idx:'new'|number, container, map, ...}
  function openGeofenceDraw(opts) {
    // opts: {value, title, hint, sites, route, onSave(v)}
    var value = opts.value || null;
    var jalur = (opts.route || []).filter(function (r) { return r && r.lat != null && r.lng != null; }).map(function (r) { return [Number(r.lat), Number(r.lng)]; });
    var d = {
      idx: opts.idx,
      onSave: opts.onSave,
      center: value && value.lat != null ? [Number(value.lat), Number(value.lon)] : null,
      radius: Number(value && value.radius_m) || GEO.CIRCLE_DEFAULT_M,
      label: (value && value.label) || '',
      phase: value && value.lat != null ? 'selesai' : 'pusat',
      bentuk: GEO.isCorridor(value) ? 'corridor' : 'circle',
      lebar: Number(value && value.width_m) || GEO.CORRIDOR_DEFAULT_M,
      jalur: jalur,
      sites: opts.sites || [],
      map: null, shape: null, zoomTick: 0
    };
    draw = d;
    var modal = document.createElement('div');
    modal.setAttribute('data-geofence-modal', '');
    modal.innerHTML = String(h`<div style="position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:130;display:flex;align-items:center;justify-content:center;padding:20px" data-geo-backdrop>
      <div role="dialog" aria-modal="true" aria-label="${opts.title}" tabindex="-1" style="background:var(--bg-elevated);border-radius:12px;width:760px;max-width:96vw;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(15,23,42,.28)">
        <div style="padding:18px 22px 12px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
          <div>
            <h2 style="margin:0;font-size:18px;font-weight:700">${opts.title}</h2>
            <div style="font-size:12.5px;color:var(--text-300);margin-top:3px">${opts.hint || 'Area yang dipantau saat trip berjalan \u2014 kendaraan masuk atau keluar area ini dicatat sebagai kejadian.'}</div>
          </div>
          <button type="button" class="btn-icon-ghost" data-action="close-geofence" aria-label="Tutup">${icon('X', 16)}</button>
        </div>
        <div data-geo-body style="padding:0 22px 14px;display:flex;flex-direction:column;gap:10px;overflow-y:auto"></div>
        <div style="padding:12px 22px 18px;display:flex;gap:10px;border-top:1px solid var(--border-dim)">
          <button type="button" class="btn-outline" style="flex:1" data-action="close-geofence">Batal</button>
          <button type="button" class="btn" style="flex:2" data-action="save-geofence" data-geo-save>${icon('Check', 14)} Simpan Geofence</button>
        </div>
      </div>
    </div>`);
    el.appendChild(modal);
    var box = modal.querySelector('[data-geo-body]');
    box.innerHTML = String(geoDrawBody(d));
    modal.addEventListener('click', function (e) {
      if (e.target === modal.querySelector('[data-geo-backdrop]')) closeGeofence();
    });
    var mapEl = box.querySelector('[data-geo-map]');
    if (L && mapEl) {
      d.map = L.map(mapEl, { center: d.center || [-6.2, 106.85], zoom: d.center ? 14 : 11, zoomControl: true });
      addTiles(d.map);
      d.map.on('click', function (e) {
        if (d.bentuk !== 'circle') return;
        if (d.phase === 'pusat') { d.center = [e.latlng.lat, e.latlng.lng]; d.phase = 'radius'; }
        else if (d.phase === 'radius') d.phase = 'selesai';
        redrawGeo();
      });
      d.map.on('mousemove', function (e) {
        if (d.bentuk !== 'circle' || d.phase !== 'radius' || !d.center) return;
        var m = d.map.distance(L.latLng(d.center[0], d.center[1]), e.latlng);
        d.radius = Math.round(Math.min(GEO.CIRCLE_MAX_M, Math.max(GEO.CIRCLE_MIN_M, m)));
        var inp = box.querySelector('[data-geo-radius]');
        if (inp) inp.value = String(d.radius);
        var foot = box.querySelector('[data-geo-foot]');
        if (foot) foot.innerHTML = String(geoFoot(d));
        redrawShape();
      });
      d.map.on('zoomend', function () { redrawShape(); });
      var t = later(function () { if (d.map) d.map.invalidateSize(); }, 60);
      subCleanups.push(function () { clearTimeout(t); destroyGeofenceMap(); });
      redrawShape();
    }
    var dialog = modal.querySelector('[role="dialog"]');
    if (dialog) try { dialog.focus({ preventScroll: true }); } catch (e) {}
    function redrawGeo() {
      box.innerHTML = String(geoDrawBody(d));
      var keepMap = box.querySelector('[data-geo-map]');
      if (d.map && keepMap) {
        keepMap.innerHTML = '';
        // Leaflet container belongs to the old node; rebuild with new node.
        try { d.map.remove(); } catch (e) {}
        d.map = L.map(keepMap, { center: d.center || [-6.2, 106.85], zoom: d.center ? 14 : 11, zoomControl: true });
        addTiles(d.map);
        d.map.on('click', function (e) {
          if (d.bentuk !== 'circle') return;
          if (d.phase === 'pusat') { d.center = [e.latlng.lat, e.latlng.lng]; d.phase = 'radius'; }
          else if (d.phase === 'radius') d.phase = 'selesai';
          redrawGeo();
        });
        d.map.on('mousemove', function (e) {
          if (d.bentuk !== 'circle' || d.phase !== 'radius' || !d.center) return;
          var m = d.map.distance(L.latLng(d.center[0], d.center[1]), e.latlng);
          d.radius = Math.round(Math.min(GEO.CIRCLE_MAX_M, Math.max(GEO.CIRCLE_MIN_M, m)));
          var inp2 = box.querySelector('[data-geo-radius]'); if (inp2) inp2.value = String(d.radius);
          var foot2 = box.querySelector('[data-geo-foot]'); if (foot2) foot2.innerHTML = String(geoFoot(d));
          redrawShape();
        });
        d.map.on('zoomend', function () { redrawShape(); });
        redrawShape();
      }
      updateSaveBtn();
    }
    d._redrawGeo = redrawGeo;
    d._box = box;
    updateSaveBtn();
  }
  function geoFoot(d) {
    if (d.bentuk === 'corridor') {
      return d.jalur.length >= 2
        ? h`Koridor <b>${GEO.fmtMeter(d.lebar)}</b> \u00b7 ${d.jalur.length} titik rute \u00b7 toleransi <b>${GEO.fmtMeter(d.lebar / 2)}</b> ke tiap sisi jalur`
        : h`Rute trip belum lengkap.`;
    }
    return d.center
      ? h`Pusat <span style="font-family:var(--font-mono)">${d.center[0].toFixed(5)}, ${d.center[1].toFixed(5)}</span> \u00b7 radius <b>${GEO.fmtMeter(d.radius)}</b>`
      : h`Belum ada titik pusat.`;
  }
  function geoHint(d) {
    if (d.bentuk === 'corridor') {
      return d.jalur.length < 2
        ? 'Rute trip belum lengkap \u2014 tentukan Asal dan Tujuan dulu di bagian Rute.'
        : 'Koridor mengikuti rute trip (' + d.jalur.length + ' titik). Atur lebar pita di bawah.';
    }
    return d.phase === 'pusat' ? 'Klik di peta untuk menaruh titik pusat geofence.'
      : d.phase === 'radius' ? 'Geser kursor untuk mengatur radius, lalu klik sekali lagi untuk mengunci.'
      : 'Geofence siap. Ubah radius di bawah, atau Gambar Ulang untuk memindahkannya.';
  }
  function geoDrawBody(d) {
    var corridorDisabled = d.jalur.length < 2;
    return h`<div style="display:flex;gap:6px">
        <button type="button" data-action="geo-shape" data-shape="circle" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 10px;font-size:12.5px;border-radius:var(--radius);cursor:pointer;border:1px solid ${d.bentuk === 'circle' ? 'var(--cyan)' : 'var(--border-base)'};background:${d.bentuk === 'circle' ? 'var(--cyan-dim)' : 'var(--bg-surface)'};color:var(--text-100);font-weight:${d.bentuk === 'circle' ? '700' : '400'}">${icon('Circle', 14)} Lingkaran</button>
        <button type="button" data-action="geo-shape" data-shape="corridor" disabled="${corridorDisabled ? 'disabled' : ''}" title="${corridorDisabled ? 'Tentukan rute trip dulu' : ''}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 10px;font-size:12.5px;border-radius:var(--radius);cursor:${corridorDisabled ? 'not-allowed' : 'pointer'};border:1px solid ${d.bentuk === 'corridor' ? 'var(--cyan)' : 'var(--border-base)'};background:${d.bentuk === 'corridor' ? 'var(--cyan-dim)' : 'var(--bg-surface)'};color:${corridorDisabled ? 'var(--text-300)' : 'var(--text-100)'};font-weight:${d.bentuk === 'corridor' ? '700' : '400'}">${icon('Route', 14)} Koridor rute</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        ${d.bentuk === 'circle' ? h`<select class="inp" data-geo-site style="font-size:12px;padding:5px 8px;maxWidth:230px">
          <option value="">\u2014 Mulai dari site terdaftar \u2014</option>
          ${d.sites.filter(function (s) { return s.lat != null && s.lon != null; }).map(function (s) { return h`<option value="${s.name}">${s.name}</option>`; })}
        </select>
        <button type="button" class="btn-sm-ghost" data-action="geo-redraw">${icon('Trash2', 12)} Gambar Ulang</button>` : ''}
        <span style="font-size:11.5px;color:${d.phase === 'selesai' && d.bentuk === 'circle' ? 'var(--text-300)' : 'var(--cyan)'};font-weight:${d.phase === 'selesai' && d.bentuk === 'circle' ? '400' : '600'}">${geoHint(d)}</span>
      </div>
      <div data-geo-map style="height:330px;border-radius:var(--radius);border:1px solid var(--border-base);cursor:${d.bentuk === 'corridor' || d.phase === 'selesai' ? 'grab' : 'crosshair'}"></div>
      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:12px">
        <label style="display:flex;flex-direction:column;gap:5px">
          <span style="font-size:11px;color:var(--text-300)">Nama area (opsional)</span>
          <input class="inp" data-geo-label value="${d.label}" placeholder="mis. Gudang Cikarang" style="font-size:13px"/>
        </label>
        ${d.bentuk === 'corridor'
          ? h`<label style="display:flex;flex-direction:column;gap:5px">
              <span style="font-size:11px;color:var(--text-300)">Lebar koridor (meter) *</span>
              <input class="inp" type="number" data-geo-width min="${GEO.CORRIDOR_MIN_M}" max="${GEO.CORRIDOR_MAX_M}" step="50" value="${d.lebar}" style="font-size:13px;font-family:var(--font-mono)"/>
            </label>`
          : h`<label style="display:flex;flex-direction:column;gap:5px">
              <span style="font-size:11px;color:var(--text-300)">Radius (meter) *</span>
              <input class="inp" type="number" data-geo-radius min="${GEO.CIRCLE_MIN_M}" max="${GEO.CIRCLE_MAX_M}" step="50" value="${d.radius}" disabled="${d.center ? '' : 'disabled'}" style="font-size:13px;font-family:var(--font-mono)"/>
            </label>`}
      </div>
      <div data-geo-foot style="font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">${icon('MapPin', 13)} ${geoFoot(d)}</div>`;
  }
  function redrawShape() {
    var d = draw; if (!d || !d.map) return;
    if (d.shape) { try { d.shape.remove(); } catch (e) {} d.shape = null; }
    var g = L.layerGroup().addTo(d.map);
    if (d.bentuk === 'corridor') {
      if (d.jalur.length < 2) { d.shape = g; return; }
      var px = Math.max(3, GEO.meterToPx(d.jalur[0][0], d.lebar, d.map.getZoom()));
      L.polyline(d.jalur, { color: '#0D9488', weight: px, opacity: 0.22, lineCap: 'round', lineJoin: 'round' }).addTo(g);
      L.polyline(d.jalur, { color: '#0D9488', weight: 2.5, opacity: 0.9 }).addTo(g);
      d.jalur.forEach(function (ll, i) {
        L.circleMarker(ll, { radius: i === 0 || i === d.jalur.length - 1 ? 5 : 3.5, color: '#0D9488', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(g);
      });
      try { d.map.fitBounds(L.latLngBounds(d.jalur).pad(0.25), { animate: false }); } catch (e) {}
      d.shape = g; return;
    }
    if (!d.center) { d.shape = g; return; }
    L.circle(d.center, { radius: d.radius, color: '#1E3ABA', weight: 2, fillColor: '#1E3ABA', fillOpacity: 0.12 }).addTo(g);
    L.circleMarker(d.center, { radius: 4, color: '#1E3ABA', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(g);
    d.shape = g;
  }
  function destroyGeofenceMap() { if (draw && draw.map) { try { draw.map.remove(); } catch (e) {} draw.map = null; } }
  function updateSaveBtn() {
    var btn = el.querySelector('[data-geo-save]');
    if (!btn || !draw) return;
    var ok = draw.bentuk === 'corridor' ? draw.jalur.length >= 2 && draw.lebar > 0 : !!draw.center && !!draw.radius;
    if (ok) btn.removeAttribute('disabled'); else btn.setAttribute('disabled', 'disabled');
  }
  function closeGeofence() {
    destroyGeofenceMap();
    var m = el.querySelector('[data-geofence-modal]'); if (m) m.remove();
    draw = null;
    if (add && add._refreshPad) add._refreshPad();
  }
  function saveGeofence() {
    var d = draw; if (!d) return;
    var v = d.bentuk === 'corridor'
      ? { type: 'corridor', path: d.jalur, width_m: Math.round(d.lebar), label: d.label.trim() || null }
      : { type: 'circle', lat: d.center[0], lon: d.center[1], radius_m: Math.round(d.radius), label: d.label.trim() || null };
    var idx = d.idx, cb = d.onSave;
    closeGeofence();
    if (cb) cb(v, idx);
  }

  // ---- Add panel -----------------------------------------------------------
  var BUDGET_FIELDS = [['b_bbm', 'BBM'], ['b_tol', 'Tol'], ['b_parkir', 'Parkir'], ['b_makan', 'Uang Makan'], ['b_lain', 'Lainnya']];
  function openAdd() {
    add = {
      f: emptyAddForm(),
      vehicles: [], drivers: [], cities: [], existing: TRIPS.loadTrips(tenantId), sites: [],
      setting: FIN.DEFAULT_SETTINGS, preErr: null, picker: null
    };
    API.Vehicles.list(tenantId).then(function (d) { if (st.disposed) return; add.vehicles = d || []; renderAddBody(); }).catch(function () {});
    API.Sites.list(tenantId).then(function (d) { if (st.disposed) return; add.sites = d || []; }).catch(function () {});
    API.Drivers.list(tenantId).then(function (d) { if (st.disposed) return; add.drivers = (d || []).filter(function (x) { return x.master_status !== 'Nonaktif'; }); renderAddBody(); }).catch(function () {});
    add.cities = LOC.cityNames(tenantId);
    API.getFinanceSettings(tenantId).then(function (d) { if (st.disposed) return; add.setting = d || FIN.DEFAULT_SETTINGS; }).catch(function () {});
    var shell = panelShell({ title: 'Tambah Trip', label: 'Tambah Trip', sub: 'Pilih kendaraan tersedia & driver, susun rute + rincian budget.', width: 480, body: h`<div data-add-body></div>` });
    add._refreshPad = renderAddBody;
    renderAddBody();
  }
  function computeAdd(f) {
    var trucks = add.vehicles;
    function bodyOf(v) { return v.body_type || v.type || 'Vehicle'; }
    var types = Array.from(new Set(trucks.map(bodyOf).filter(Boolean)));
    var departDate = (f.depart || '').slice(0, 10);
    var bookedPlates = new Set(add.existing.filter(function (t) { return t.depart && String(t.depart).slice(0, 10) === departDate && t.status !== 'delivered'; }).map(function (t) { return t.plate; }));
    var availPlates = trucks.filter(function (v) { return (!f.type || bodyOf(v) === f.type) && !bookedPlates.has(v.plate); });
    var selVeh = null;
    trucks.forEach(function (v) { if (v.plate === f.plate) selVeh = v; });
    var cmp = selVeh ? (COLD.compartmentsOf(tenantId, selVeh.code).find(function (c) { return c.active; }) || null) : null;
    var rawSesi = cmp ? (COLD.activePrecoolOf(tenantId, cmp.code) || COLD.lastPrecoolOf(tenantId, cmp.code)) : null;
    var sesi = rawSesi && COLD.PRECOOL_ENDED.indexOf(rawSesi.status) < 0 ? COLD.advancePrecool(tenantId, rawSesi, cmp) : rawSesi;
    var prog = sesi ? COLD.precoolProgress(sesi, cmp) : null;
    var pre = cmp && !sesi ? COLD.precoolingCheck(cmp, f.depart) : null;
    var hargaBBM = Number(add.setting.fuel_price_idr) || FIN.DEFAULT_SETTINGS.fuel_price_idr;
    var kons = konsumsiKendaraan(add.existing, f.plate, hargaBBM);
    var jarakJalan = f.dist_km > 0 ? Math.round(f.dist_km * FAKTOR_JARAK_JALAN) : null;
    var budgetBBMHitung = jarakJalan ? Math.round((jarakJalan / kons.nilai) * hargaBBM) : null;
    var budgetTotal = BUDGET_FIELDS.reduce(function (s, pair) { return s + (Number(f[pair[0]]) || 0); }, 0);
    return { trucks: trucks, bodyOf: bodyOf, types: types, departDate: departDate, bookedPlates: bookedPlates, availPlates: availPlates, selVeh: selVeh, cmp: cmp, sesi: sesi, prog: prog, pre: pre, hargaBBM: hargaBBM, kons: kons, jarakJalan: jarakJalan, budgetBBMHitung: budgetBBMHitung, budgetTotal: budgetTotal };
  }
  function renderAddBody() {
    if (!add) return;
    var body = el.querySelector('[data-add-body]');
    if (!body) return;
    var f = add.f;
    var c = computeAdd(f);
    var badgeSesi = c.sesi && COLD.PRECOOL_SESSION[c.sesi.status] && COLD.PRECOOL_SESSION[c.sesi.status].badge
      ? h`<span class="badge ${COLD.PRECOOL_SESSION[c.sesi.status].badge}">${COLD.PRECOOL_SESSION[c.sesi.status].label}</span>`
      : c.sesi ? h`<span style="font-size:11px;color:var(--text-300)">${COLD.PRECOOL_SESSION[c.sesi.status].label}</span>`
      : c.pre && COLD.PRECOOL_STATUS[c.pre.status].badge ? h`<span class="badge ${COLD.PRECOOL_STATUS[c.pre.status].badge}">${COLD.PRECOOL_STATUS[c.pre.status].label}</span>`
      : c.pre ? h`<span style="font-size:11px;color:var(--text-300)">${COLD.PRECOOL_STATUS[c.pre.status].label}</span>` : '';
    var sesiHtml = '';
    if (c.sesi) {
      var line = '';
      if (c.sesi.status === 'cooling') line = 'Berjalan ' + c.prog.elapsed + ' mnt \u00b7 ' + c.cmp.temp + '\u00b0C menuju ' + c.sesi.setpoint + '\u00b0C' + (c.prog.eta != null ? ' \u00b7 perkiraan capai target ' + c.prog.eta + ' mnt lagi' : '');
      else if (c.sesi.status === 'reached') line = 'Stabil ' + c.prog.stable + ' dari ' + c.prog.required + ' mnt \u00b7 sisa ' + c.prog.sisa + ' mnt';
      else if (c.sesi.status === 'done') line = 'Selesai ' + String(c.sesi.done_at).slice(11, 16) + ' \u00b7 stabil ' + c.prog.required + ' mnt';
      else if (c.sesi.status === 'failed' || c.sesi.status === 'stopped') line = String(c.sesi.end_reason);
      sesiHtml = h`<div style="font-size:11.5px;color:var(--text-100);font-family:var(--font-mono);line-height:1.6">${line}</div>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.55">Mulai ${String(c.sesi.started_at).slice(0, 16).replace('T', ' ')} \u00b7 ${c.sesi.start_source}</div>
        ${c.sesi.status !== 'done' ? h`<div style="font-size:11px;color:var(--warn);margin-top:6px;line-height:1.55">Suhu boks belum dinyatakan siap. Tunda membuka pintu untuk muat sampai sesinya selesai.</div>` : ''}`;
    } else if (c.cmp) {
      sesiHtml = h`<div style="font-size:11.5px;color:var(--text-100);font-family:var(--font-mono)">${COLD.precoolingLabel(c.pre)}</div>
        ${c.pre && c.pre.refLabel ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.55">Dinilai pada ${c.pre.refLabel} \u00b7 acuan ${c.pre.basis}</div>` : ''}
        ${c.pre && c.pre.status === 'kurang' ? h`<div style="font-size:11px;color:var(--warn);margin-top:6px;line-height:1.55">Boks belum cukup dingin. Tunggu ${Math.max(0, c.pre.required - c.pre.minutes)} menit lagi sebelum pintu dibuka untuk muat, atau majukan penyalaan pendingin.</div>` : ''}
        <button type="button" class="btn-sm-outline" data-action="add-start-precool" style="margin-top:8px">Mulai pre-cooling sekarang</button>
        ${add.preErr ? h`<div style="font-size:11px;color:var(--down);margin-top:6px">${add.preErr}</div>` : ''}`;
    }
    body.innerHTML = String(h`<div style="display:flex;flex-direction:column;gap:12px">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        ${field('Berangkat', h`<input class="input" type="datetime-local" data-add-field="depart" value="${f.depart}"/>`)}
        ${field('Tiba', h`<input class="input" type="datetime-local" data-add-field="arrive" value="${f.arrive}"/>`)}
      </div>
      ${field('Jenis Kendaraan', h`<select class="select w-full" data-add-field="type">
        <option value=""${!f.type ? h` selected` : ''}>\u2014 Semua tipe \u2014</option>
        ${c.types.map(function (t) { return h`<option value="${t}"${t === f.type ? h` selected` : ''}>${t}</option>`; })}
      </select>`)}
      ${field('Plat Nomor \u2014 tersedia' + (c.departDate ? ' pd ' + c.departDate : ''), h`<select class="select w-full" data-add-field="plate">
        <option value="">${c.availPlates.length ? '\u2014 Pilih dari ' + c.availPlates.length + ' tersedia \u2014' : '\u2014 Tidak ada kendaraan tersedia \u2014'}</option>
        ${c.availPlates.map(function (v) { return h`<option value="${v.plate}"${v.plate === f.plate ? h` selected` : ''}>${v.plate} \u00b7 ${c.bodyOf(v)}</option>`; })}
      </select>`)}
      ${c.departDate && c.bookedPlates.size > 0 ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:-6px">${c.bookedPlates.size} kendaraan sudah terpakai pada tanggal ini (disembunyikan).</div>` : ''}
      ${field('Deskripsi', h`<input class="input" data-add-field="description" value="${f.description}" placeholder="opsional \u2014 mis. Antar frozen food ke Cold Storage Bekasi / DO-2026-0481"/>`)}
      ${field('Driver (dari Driver Master)', h`<select class="select w-full" data-add-field="driver">
        <option value="">\u2014 Pilih driver \u2014</option>
        ${add.drivers.map(function (d) { return h`<option value="${d.name}"${d.name === f.driver ? h` selected` : ''}>${d.name}${d.sim_type ? ' \u00b7 SIM ' + d.sim_type : ''}</option>`; })}
      </select>`)}

      ${c.cmp ? h`<div style="border:1px solid var(--border-base);border-radius:var(--radius);padding:10px 12px;background:var(--bg-overlay)">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <span style="font-size:11px;color:var(--text-300);flex:1">Pre-cooling \u2014 ${c.cmp.name}</span>
          ${badgeSesi}
        </div>
        ${sesiHtml}
        <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.55">
          Trip biasanya dibuat jauh sebelum muat, jadi boks wajar belum dingin di tahap ini.
          Pemeriksaannya dilakukan saat status diubah menjadi Dalam Perjalanan.
        </div>
      </div>` : ''}

      <div>
        <span style="font-size:11px;color:var(--text-300);display:block;margin-bottom:6px">Rute \u2014 Asal \u2192 Pemberhentian \u2192 Tujuan</span>
        <div data-add-picker></div>
      </div>

      <div>
        <span style="font-size:11px;color:var(--text-300);display:block;margin-bottom:6px">Geofence (opsional)</span>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${f.geofences.map(function (g, i) {
            return h`<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--border-base);border-radius:var(--radius);background:var(--bg-surface)">
              <span class="mono" style="font-size:10.5px;color:var(--text-300);width:14px">${i + 1}</span>
              <span style="color:var(--cyan);flex-shrink:0">${icon('MapPin', 14)}</span>
              <span style="flex:1;font-size:12.5px">${GEO.geofenceLabel(g)}</span>
              <button type="button" class="btn-sm-ghost" data-action="add-geo-edit" data-idx="${i}">Ubah</button>
              <button type="button" class="btn-sm-ghost" data-action="add-geo-remove" data-idx="${i}">Hapus</button>
            </div>`;
          })}
          <div>
            <button type="button" class="btn-sm-outline" data-action="add-geo-new"><span style="display:inline-flex">${icon('MapPin', 13)}</span> ${f.geofences.length ? 'Tambah geofence' : 'Gambar di peta'}</button>
          </div>
        </div>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.55">
          Area yang dipantau selama trip berjalan. Satu trip boleh punya beberapa area, mis. area muat,
          koridor rute, dan area bongkar. Kendaraan masuk atau keluar area dicatat sebagai kejadian di
          Live Map. Kosongkan bila trip ini tidak perlu dipantau areanya.
        </div>
      </div>

      <div>
        <span style="font-size:11px;color:var(--text-300);display:block;margin-bottom:6px">Rincian Budget (Rp)</span>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${BUDGET_FIELDS.map(function (pair) {
            var k = pair[0], l = pair[1];
            return field(l + (k === 'b_bbm' && f.b_bbm_auto ? ' \u00b7 dihitung' : ''), h`<input class="input" type="number" min="0" data-budget-field="${k}" value="${f[k]}" placeholder="0"/>`);
          })}
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:8px;padding:8px 12px;background:var(--bg-overlay);border-radius:6px">
          <span style="font-size:12px;color:var(--text-200)">Total Budget</span>
          <span data-add-total style="font-family:var(--font-mono);font-weight:700;color:var(--cyan)">${idr(c.budgetTotal)}</span>
        </div>
        ${c.budgetBBMHitung != null ? h`<div data-add-bbm-note style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.55">
          Budget BBM ${f.b_bbm_auto ? 'dihitung otomatis dari rute' : 'diisi manual'} \u2014 ${c.jarakJalan} km \u00f7 ${c.kons.nilai.toFixed(1)} km/L \u00d7 ${idr(c.hargaBBM)}/L = ${idr(c.budgetBBMHitung)}.
          <br/>Jarak jalan ${c.jarakJalan} km = ${f.dist_km} km garis lurus di peta \u00d7 ${FAKTOR_JARAK_JALAN}. Konsumsi dari ${c.kons.sumber}${!f.plate ? ' (plat belum dipilih)' : ''}. Pos lain diketik manual karena tidak ada tarif yang bisa dijadikan dasar.
        </div>` : ''}
      </div>

      ${field('Status', h`<select class="select w-full" data-add-field="status">
        ${Object.keys(TRIP_STATUS).map(function (k) { return h`<option value="${k}"${k === f.status ? h` selected` : ''}>${TRIP_STATUS[k].label}</option>`; })}
      </select>`)}
      <button type="button" class="btn-primary" data-action="add-save">${icon('Plus', 14)} Simpan Trip</button>
    </div>`);
    var pickerEl = body.querySelector('[data-add-picker]');
    if (pickerEl) {
      add.picker = mountTripMapPicker(pickerEl, add.cities, function (stops, dist) {
        if (!add) return;
        var f2 = add.f;
        f2.stops = stops;
        var d = Math.round(dist);
        f2.dist_km = d;
        f2.route_from = stops[0] ? stops[0].name || '' : '';
        f2.route_to = stops[stops.length - 1] ? stops[stops.length - 1].name || '' : '';
        f2.waypoints = stops.slice(1, -1).map(function (s) { return s.name; }).filter(Boolean);
        var cc = computeAdd(f2);
        if (cc.budgetBBMHitung != null && (f2.b_bbm === '' || f2.b_bbm_auto)) {
          f2.b_bbm = String(cc.budgetBBMHitung); f2.b_bbm_auto = true;
        }
        // refresh only budget block + totals (picker already updated its own foot)
        renderAddBudgetBlock();
      }, add.f.stops && add.f.stops.length ? add.f.stops : null);
    }
  }
  function renderAddBudgetBlock() {
    var body = el.querySelector('[data-add-body]');
    if (!body || !add) return;
    // Cheapest faithful refresh: re-render whole body loses picker map state.
    // Instead update the budget inputs/total note in place.
    var f = add.f;
    var c = computeAdd(f);
    BUDGET_FIELDS.forEach(function (pair) {
      var inp = body.querySelector('[data-budget-field="' + pair[0] + '"]');
      if (inp && document.activeElement !== inp) inp.value = f[pair[0]];
    });
    var totalEl = body.querySelector('[data-add-total]');
    if (totalEl) totalEl.textContent = idr(c.budgetTotal);
    var noteEl = body.querySelector('[data-add-bbm-note]');
    if (noteEl) {
      noteEl.innerHTML = c.budgetBBMHitung != null ? String(h`Budget BBM ${f.b_bbm_auto ? 'dihitung otomatis dari rute' : 'diisi manual'} \u2014 ${c.jarakJalan} km \u00f7 ${c.kons.nilai.toFixed(1)} km/L \u00d7 ${idr(c.hargaBBM)}/L = ${idr(c.budgetBBMHitung)}.
          <br/>Jarak jalan ${c.jarakJalan} km = ${f.dist_km} km garis lurus di peta \u00d7 ${FAKTOR_JARAK_JALAN}. Konsumsi dari ${c.kons.sumber}${!f.plate ? ' (plat belum dipilih)' : ''}. Pos lain diketik manual karena tidak ada tarif yang bisa dijadikan dasar.`) : '';
    }
  }

  // ---- TripGeofenceTab (inlined) -------------------------------------------
  var M_PER_DEG = 111320;
  function geser(ll, dUtara, dTimur) {
    return [ll[0] + dUtara / M_PER_DEG, ll[1] + dTimur / (M_PER_DEG * Math.cos(ll[0] * Math.PI / 180))];
  }
  function hashStr(s) {
    var n = 0; s = String(s);
    for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
    return n;
  }
  function normalAB(a, b) {
    var dy = b[0] - a[0], dx = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180);
    var len = Math.hypot(dx, dy) || 1;
    return [dx / len, -dy / len];
  }
  function posisiSimulasi(trip, g) {
    var n = hashStr(trip.code || trip.id || trip.plate);
    var keluar = n % 4 === 0;
    if (GEO.isCircle(g)) {
      var c = [Number(g.lat), Number(g.lon)], r = Number(g.radius_m);
      var sudut = (n % 360) * Math.PI / 180;
      var jarak = keluar ? r + Math.max(300, r * 0.8) : r * 0.45;
      return geser(c, Math.cos(sudut) * jarak, Math.sin(sudut) * jarak);
    }
    if (GEO.isCorridor(g) && g.path && g.path.length >= 2) {
      var path = g.path.map(function (p) { return [Number(p[0]), Number(p[1])]; });
      var i = n % (path.length - 1);
      var t = 0.25 + ((n >>> 3) % 50) / 100;
      var a = path[i], b = path[i + 1];
      var p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      var nn = normalAB(a, b);
      var setengah = Number(g.width_m) / 2;
      var off = keluar ? setengah + 1500 : setengah * 0.35;
      return geser(p, nn[0] * off, nn[1] * off);
    }
    return null;
  }
  var KET_TIDAK_DIPANTAU = {
    scheduled: 'Belum berlaku \u2014 area mulai dipantau saat trip Dalam Perjalanan.',
    delivered: 'Trip sudah selesai \u2014 area tidak lagi dipantau.',
    cancelled: 'Trip dibatalkan \u2014 area tidak dipantau.'
  };
  function bentukLabel(g) {
    return GEO.isCorridor(g) ? 'Koridor rute \u00b7 lebar ' + GEO.fmtMeter(g.width_m) + ' \u00b7 ' + ((g.path && g.path.length) || 0) + ' titik' : 'Lingkaran \u00b7 radius ' + GEO.fmtMeter(g.radius_m);
  }
  function namaArea(g, i) { return g.label || (GEO.isCorridor(g) ? 'Koridor ' + (i + 1) : 'Area ' + (i + 1)); }

  var geoTab = { map: null, bentukLayers: [], pilih: null, fitTimer: null };
  function renderGeofenceTab(container, trip) {
    var daftar = GEO.geofencesOf(trip);
    if (!daftar.length) {
      container.innerHTML = String(h`<div style="padding:28px 8px;text-align:center;font-size:12px;color:var(--text-300);line-height:1.6">Trip ini tidak memakai geofence.</div>`);
      return;
    }
    var dipantau = trip.status === 'in_transit';
    var pos = dipantau && daftar.length ? posisiSimulasi(trip, daftar[0]) : null;
    var cek = daftar.map(function (g) { return pos ? GEO.geofenceCheck(pos, g) : null; });
    var salah = daftar.map(function (g) { return pos ? GEO.menyimpang(pos, g) : false; });
    var jmlMenyimpang = salah.filter(Boolean).length;
    var didalam = daftar.filter(function (_, i) { return cek[i] && cek[i].inside; });
    function warnaOf(i) { return !dipantau ? '#64748B' : salah[i] ? '#DC2626' : (cek[i] && cek[i].inside) ? '#0D9488' : '#64748B'; }
    var ringkasan;
    if (!dipantau) ringkasan = h`${KET_TIDAK_DIPANTAU[trip.status] || 'Area tidak dipantau pada status ini.'}`;
    else if (jmlMenyimpang) ringkasan = h`Kendaraan <b>menyimpang dari ${jmlMenyimpang > 1 ? jmlMenyimpang + ' koridor' : 'koridor'}</b> trip ini.`;
    else ringkasan = h`Tidak ada penyimpangan.${didalam.length ? h` Kendaraan sedang di: ${didalam.map(function (g) { return namaArea(g, daftar.indexOf(g)); }).join(', ')}.` : ' Kendaraan belum berada di area mana pun.'}`;
    container.innerHTML = String(h`<div>
      <div style="padding:9px 11px;border-radius:var(--radius);margin-bottom:10px;font-size:11.5px;line-height:1.55;background:var(--bg-overlay);border:1px solid ${dipantau && jmlMenyimpang ? 'var(--down)' : 'var(--border-dim)'};color:${dipantau && jmlMenyimpang ? 'var(--down)' : 'var(--text-200)'}">${ringkasan}</div>
      <div data-geo-tab-map style="height:240px;border-radius:var(--radius);overflow:hidden;border:1px solid var(--border-dim);background:var(--bg-overlay);position:relative;z-index:0"></div>
      ${dipantau ? h`<div style="font-size:10px;color:var(--text-300);margin-top:5px">Titik bulat penuh = posisi kendaraan. Di prototype posisinya masih simulasi.</div>` : ''}
      <div class="sect-lbl" style="margin-top:14px;margin-bottom:6px">Daftar geofence</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${daftar.map(function (g, i) {
          var c = cek[i];
          var luar = c && !c.inside;
          var merah = salah[i];
          var aktif = geoTab.pilih === i;
          var badgeCls = merah ? 'badge-critical' : luar ? '' : 'badge-up';
          return h`<button type="button" data-action="geo-tab-pick" data-idx="${i}" aria-pressed="${aktif ? 'true' : 'false'}"
            style="display:flex;align-items:flex-start;gap:10px;padding:9px 11px;text-align:left;font:inherit;cursor:pointer;border-radius:var(--radius);background:${aktif ? 'var(--bg-overlay)' : 'var(--bg-surface)'};border:1px solid ${aktif ? 'var(--cyan)' : 'var(--border-base)'}">
            <span style="width:20px;height:20px;border-radius:50%;flex-shrink:0;display:grid;place-items:center;font-size:10.5px;font-weight:700;border:2px solid ${warnaOf(i)};color:${warnaOf(i)}">${i + 1}</span>
            <span style="flex:1;min-width:0">
              <span style="display:block;font-size:12.5px;color:var(--text-100);font-weight:600">${namaArea(g, i)}</span>
              <span style="display:block;font-size:11px;color:var(--text-300);margin-top:1px">${bentukLabel(g)}</span>
              ${dipantau && c ? h`<span style="display:block;font-size:11px;margin-top:3px;color:${merah ? 'var(--down)' : 'var(--text-200)'}">${merah ? 'Menyimpang \u00b7 ' + GEO.fmtMeter(c.jarak - c.batas) + ' di luar koridor' : luar ? 'Belum di area \u00b7 ' + GEO.fmtMeter(c.jarak - c.batas) + ' dari batas' : 'Di dalam area \u00b7 ' + GEO.fmtMeter(c.batas - c.jarak) + ' dari batas'}</span>` : ''}
            </span>
            ${dipantau ? h`<span class="badge ${badgeCls}" style="font-size:9.5px">${merah ? 'menyimpang' : luar ? 'di luar' : 'di dalam'}</span>` : h`<span class="badge" style="font-size:9.5px">tidak dipantau</span>`}
          </button>`;
        })}
      </div>
    </div>`);
    destroyGeoTabMap();
    if (!L) return;
    var mapEl = container.querySelector('[data-geo-tab-map]');
    if (!mapEl) return;
    var g0 = daftar[0];
    var awal = GEO.isCircle(g0) ? [Number(g0.lat), Number(g0.lon)] : (g0.path && g0.path[0] ? g0.path[0].map(Number) : [-6.2, 106.85]);
    var map = L.map(mapEl, { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView(awal, 12);
    addTiles(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    geoTab.map = map;
    var semua = [];
    var stopsLl = (trip.stops || []).filter(function (s) { return s.lat != null && s.lng != null; }).map(function (s) { return [s.lat, s.lng]; });
    if (stopsLl.length >= 2) semua.push(L.polyline(stopsLl, { color: '#1E3ABA', weight: 2, opacity: 0.6, dashArray: '6,6' }).addTo(map));
    geoTab.bentukLayers = daftar.map(function (g, i) {
      var warna = warnaOf(i);
      var grup = L.featureGroup().addTo(map);
      var tip = (i + 1) + '. ' + namaArea(g, i);
      var numHtml = '<div style="width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid ' + warna + ';color:' + warna + ';font:700 10px/14px sans-serif;text-align:center">' + (i + 1) + '</div>';
      if (GEO.isCircle(g)) {
        var c = [Number(g.lat), Number(g.lon)];
        L.circle(c, { radius: Number(g.radius_m), color: warna, weight: 2, fillColor: warna, fillOpacity: 0.12 }).addTo(grup).bindTooltip(tip);
        L.marker(c, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: numHtml }) }).addTo(grup).bindTooltip(tip);
      } else if (GEO.isCorridor(g) && g.path && g.path.length >= 2) {
        var path = g.path.map(function (p) { return [Number(p[0]), Number(p[1])]; });
        var half = Number(g.width_m) / 2;
        for (var k = 0; k < path.length - 1; k++) {
          var a = path[k], b = path[k + 1];
          var nn = normalAB(a, b);
          L.polygon([geser(a, nn[0] * half, nn[1] * half), geser(b, nn[0] * half, nn[1] * half), geser(b, -nn[0] * half, -nn[1] * half), geser(a, -nn[0] * half, -nn[1] * half)], { stroke: false, fillColor: warna, fillOpacity: 0.16 }).addTo(grup);
        }
        path.forEach(function (p) { L.circle(p, { radius: half, stroke: false, fillColor: warna, fillOpacity: 0.16 }).addTo(grup); });
        L.polyline(path, { color: warna, weight: 2, opacity: 0.9 }).addTo(grup).bindTooltip(tip);
        var mid = path[Math.floor((path.length - 1) / 2)];
        L.marker(mid, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9], html: numHtml }) }).addTo(grup).bindTooltip(tip);
      }
      semua.push(grup);
      return grup;
    });
    if (pos) {
      var w = jmlMenyimpang ? '#DC2626' : '#0D9488';
      var iconObj = L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: '<div style="width:16px;height:16px;border-radius:50%;background:' + w + ';border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>' });
      semua.push(L.marker(pos, { icon: iconObj, zIndexOffset: 1000 }).addTo(map).bindTooltip(trip.plate + ' \u00b7 posisi terakhir'));
    }
    function fitSemua() {
      if (!geoTab.map || geoTab.map !== map) return;
      map.invalidateSize();
      var b = L.featureGroup(semua).getBounds();
      if (b.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 15 });
    }
    fitSemua();
    geoTab.fitTimer = later(fitSemua, 260);
    subCleanups.push(function () { destroyGeoTabMap(); });
  }
  function destroyGeoTabMap() {
    if (geoTab.fitTimer) { clearTimeout(geoTab.fitTimer); geoTab.fitTimer = null; }
    if (geoTab.map) { try { geoTab.map.remove(); } catch (e) {} geoTab.map = null; }
    geoTab.bentukLayers = [];
  }
  function focusGeoTab(pilih) {
    var map = geoTab.map;
    if (!map) return;
    geoTab.bentukLayers.forEach(function (grup, i) {
      grup.eachLayer(function (l) { if (l.setStyle) l.setStyle({ opacity: pilih == null || pilih === i ? 0.9 : 0.25, fillOpacity: pilih == null || pilih === i ? 0.16 : 0.05 }); });
    });
    var target = pilih == null ? L.featureGroup(geoTab.bentukLayers) : geoTab.bentukLayers[pilih];
    var b = target && target.getBounds ? target.getBounds() : null;
    if (b && b.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 15 });
  }

  // ---- Detail panel --------------------------------------------------------
  var detailSetting = FIN.DEFAULT_SETTINGS;
  function syncReaFromTrip(trip) {
    var rea = {};
    POS.forEach(function (pair) { var k = pair[0]; rea[k] = trip.realisasi && trip.realisasi[k] != null ? String(trip.realisasi[k]) : ''; });
    st.rea = rea;
    st.reaSrc = Object.assign({}, trip.realisasi_src || {});
    st.reaNote = trip.realisasi_note || '';
    st.reaMsg = null;
    st.liter = trip.realisasi_liter == null ? '' : String(trip.realisasi_liter);
    st.hargaLiter = trip.harga_bbm_realisasi == null ? '' : String(trip.harga_bbm_realisasi);
    st.literSrc = trip.liter_sumber || null;
  }
  function openDetail(id) {
    var trip = tripById(id);
    if (!trip) return;
    st.detailId = id;
    st.detailTab = 'detail';
    st.podErr = null;
    st.gate = null; st.gateNote = ''; st.gateAck = false;
    syncReaFromTrip(trip);
    API.Vehicles.list(tenantId).then(function (d) { if (!st.disposed) { st.vehicles = d || []; } }).catch(function () {});
    API.getFinanceSettings(tenantId).then(function (d) { if (!st.disposed) { detailSetting = d || FIN.DEFAULT_SETTINGS; if (st.detailId) renderDetailBody(); } }).catch(function () {});
    var routeStr = [trip.route_from].concat(trip.waypoints || [], [trip.route_to]).filter(Boolean).join(' \u2192 ');
    var shell = panelShell({
      title: trip.vehicle + ' \u00b7 ' + trip.plate, label: 'Detail Trip',
      sub: routeStr,
      body: h`<div data-detail-body></div>`
    });
    shell.body.style.gap = '0px';
    renderDetailBody();
  }
  function renderDetailBody() {
    var trip = currentTrip();
    var body = el.querySelector('[data-detail-body]');
    if (!body || !trip) return;
    destroyGeoTabMap();
    var tab = st.detailTab;
    var tabsHtml = h`<div role="tablist" aria-label="Bagian detail trip" style="display:flex;gap:6px;margin-bottom:14px">
      <button type="button" role="tab" aria-selected="${tab === 'detail' ? 'true' : 'false'}" class="${tab === 'detail' ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="detail-tab" data-tab="detail">${icon('FileText', 13)} Detail</button>
      <button type="button" role="tab" aria-selected="${tab === 'geofence' ? 'true' : 'false'}" class="${tab === 'geofence' ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="detail-tab" data-tab="geofence">${icon('MapPin', 13)} Geofence (${GEO.geofencesOf(trip).length})</button>
    </div>`;
    if (tab === 'geofence') {
      body.innerHTML = String(h`${tabsHtml}<div data-geo-tab></div>`);
      var ctn = body.querySelector('[data-geo-tab]');
      if (ctn) renderGeofenceTab(ctn, trip);
      return;
    }
    var stt = TRIP_STATUS[trip.status] || TRIP_STATUS.scheduled;
    var hargaBBM = Number(detailSetting.fuel_price_idr) || FIN.DEFAULT_SETTINGS.fuel_price_idr;
    var konsDetail = konsumsiKendaraan(TRIPS.loadTrips(tenantId), trip.plate, hargaBBM);
    var jarakJalanDetail = trip.dist_km != null ? Math.round(trip.dist_km * FAKTOR_JARAK_JALAN) : null;
    var literPerkiraan = jarakJalanDetail != null ? jarakJalanDetail / konsDetail.nilai : null;
    var bbmHitung = literPerkiraan != null ? Math.round(literPerkiraan * hargaBBM) : null;
    var hargaLiterNum = Number(st.hargaLiter) > 0 ? Number(st.hargaLiter) : hargaBBM;
    var literNum = Number(st.liter) > 0 ? Number(st.liter) : 0;
    var bbmAktual = Math.round(literNum * hargaLiterNum);
    var reaAngka = {};
    POS.forEach(function (pair) { var k = pair[0]; reaAngka[k] = Number(st.rea[k]) || 0; });
    reaAngka.bbm = bbmAktual;
    var reaJumlah = POS.reduce(function (n, pair) { return n + reaAngka[pair[0]]; }, 0);
    var budJumlah = Number(trip.budget) || 0;
    var adaManualSetelahAuto = POS.some(function (pair) { var k = pair[0]; return st.reaSrc[k] === 'manual' && trip.realisasi_src && trip.realisasi_src[k] === 'auto'; });
    var perluAlasan = adaManualSetelahAuto && !String(st.reaNote).trim();
    var budgetRows = [['BBM', trip.budget_items && trip.budget_items.bbm], ['Tol', trip.budget_items && trip.budget_items.tol], ['Parkir', trip.budget_items && trip.budget_items.parkir], ['Uang Makan', trip.budget_items && trip.budget_items.makan], ['Lainnya', trip.budget_items && trip.budget_items.lain]];
    body.innerHTML = String(h`${tabsHtml}
      ${trip.description ? rowHtml('Deskripsi', trip.description, false) : ''}
      ${rowHtml('Driver', trip.driver || '\u2014', false)}
      ${rowHtml('Berangkat', dt(trip.depart), true)}
      ${rowHtml('Tiba', dt(trip.arrive), true)}
      ${trip.dist_km != null ? rowHtml('Jarak', trip.dist_km + ' km', true) : ''}
      ${rowHtml('Total Budget', idr(trip.budget), true)}
      ${trip.budget_items ? h`<div style="padding:8px 0 4px">
        <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px">Rincian Budget</div>
        ${budgetRows.map(function (r) { return h`<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:11.5px"><span style="color:var(--text-300)">${r[0]}</span><span style="font-family:var(--font-mono);color:var(--text-200)">${idr(r[1] || 0)}</span></div>`; })}
      </div>` : ''}

      <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-dim)">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span class="sect-lbl" style="flex:1">Realisasi Biaya</span>
          ${realisasiBelumDiisi(trip) ? h`<span class="badge badge-warn" style="font-size:9.5px">belum diisi</span>` : ''}
        </div>
        <div style="display:grid;grid-template-columns:1fr 84px 96px 84px;gap:6px 8px;align-items:center">
          <span style="font-size:10.5px;color:var(--text-300)">Pos</span>
          <span style="font-size:10.5px;color:var(--text-300);text-align:right">Budget</span>
          <span style="font-size:10.5px;color:var(--text-300);text-align:right">Realisasi</span>
          <span style="font-size:10.5px;color:var(--text-300);text-align:right">Selisih</span>
          ${POS.map(function (pair) {
            var k = pair[0], l = pair[1];
            var bud = Number(trip.budget_items && trip.budget_items[k]) || 0;
            var sel = bud - reaAngka[k];
            return h`<span style="font-size:11.5px;color:var(--text-200)">${l}${k === 'bbm' ? h`<span style="font-size:9px;color:var(--text-300);margin-left:5px">${st.literSrc === 'perkiraan' ? 'perkiraan' : 'hasil hitung'}</span>` : ''}${k !== 'bbm' && st.reaSrc[k] === 'auto' ? h`<span style="font-size:9px;color:var(--cyan);margin-left:5px">perkiraan</span>` : ''}</span>
              <span class="mono" style="font-size:11px;color:var(--text-300);text-align:right">${idr(bud)}</span>
              ${k === 'bbm'
                ? h`<span class="mono" data-rea-bbm-cell title="Hasil liter \u00d7 harga per liter \u2014 diisi lewat dua kolom di bawah" style="font-size:11px;text-align:right;padding:4px 6px;border-radius:5px;background:var(--bg-overlay);border:1px dashed var(--border-base);color:${bbmAktual ? 'var(--text-100)' : 'var(--text-300)'}">${bbmAktual ? idr(bbmAktual) : '\u2014'}</span>`
                : h`<input class="input" type="number" min="0" data-rea-pos="${k}" value="${st.rea[k]}" placeholder="0" style="padding:4px 6px;font-size:11px;text-align:right;font-family:var(--font-mono)"/>`}
              <span class="mono" data-rea-sel="${k}" style="font-size:11px;text-align:right;color:${reaAngka[k] === 0 ? 'var(--text-300)' : sel < 0 ? 'var(--down)' : 'var(--up)'}">${reaAngka[k] === 0 ? '\u2014' : idr(sel)}</span>`;
          })}
          <span style="font-size:11.5px;font-weight:600;color:var(--text-100)">Total</span>
          <span class="mono" data-rea-total-bud style="font-size:11px;font-weight:600;text-align:right">${idr(budJumlah)}</span>
          <span class="mono" data-rea-total-real style="font-size:11px;font-weight:600;text-align:right;color:var(--cyan)">${idr(reaJumlah)}</span>
          <span class="mono" data-rea-total-sel style="font-size:11px;font-weight:600;text-align:right;color:${reaJumlah === 0 ? 'var(--text-300)' : budJumlah - reaJumlah < 0 ? 'var(--down)' : 'var(--up)'}">${reaJumlah === 0 ? '\u2014' : idr(budJumlah - reaJumlah)}</span>
        </div>

        <div data-rea-bbm style="margin-top:10px;padding:9px 10px;border-radius:var(--radius);background:var(--bg-overlay);border:1px solid var(--border-dim)">
          <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:7px">Perhitungan BBM Aktual</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;align-items:center">
            <label style="font-size:11px;color:var(--text-200)">
              Liter terisi
              <span style="font-size:9px;margin-left:5px;color:${st.literSrc === 'sensor' ? 'var(--up)' : 'var(--text-300)'}">${st.literSrc === 'sensor' ? 'dari sensor' : st.literSrc === 'perkiraan' ? 'perkiraan' : st.literSrc === 'nota' ? 'dari nota' : 'sensor belum terpasang'}</span>
            </label>
            <label style="font-size:11px;color:var(--text-200)">Harga / Liter (Rp)</label>
            <input class="input" type="number" min="0" step="0.1" data-rea-liter value="${st.liter}" placeholder="mis. 19.4" style="padding:5px 7px;font-size:11.5px;font-family:var(--font-mono)"/>
            <input class="input" type="number" min="0" data-rea-harga value="${st.hargaLiter}" placeholder="${String(hargaBBM)}" style="padding:5px 7px;font-size:11.5px;font-family:var(--font-mono)"/>
          </div>
          <div data-rea-bbm-note style="font-size:10.5px;color:var(--text-300);margin-top:7px;line-height:1.55">${literNum > 0
            ? h`BBM aktual = ${literNum} L \u00d7 ${idr(hargaLiterNum)}/L = <b style="color:var(--cyan)">${idr(bbmAktual)}</b>${st.literSrc === 'perkiraan' ? ' \u00b7 liter masih perkiraan, ganti dengan angka nota bila ada' : ''}`
            : h`Liter diisi sendiri oleh sensor level BBM begitu terpasang. Sementara itu diketik dari nota SPBU \u2014 rupiahnya tetap hasil hitung. Harga mengikuti Pengaturan Keuangan (${idr(hargaBBM)}/L) selama tidak diisi.`}</div>
          ${bbmHitung != null ? h`<div style="display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap">
              <button type="button" class="btn-sm-outline" data-action="rea-estimate">Perkirakan liter dari jarak</button>
              <span style="font-size:10.5px;color:var(--text-300);line-height:1.5">${jarakJalanDetail} km \u00f7 ${konsDetail.nilai.toFixed(1)} km/L = ${literPerkiraan.toFixed(1)} L \u00b7 perkiraan</span>
            </div>` : ''}
        </div>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.55">
          Sumber yang dituju: <b>sensor level BBM</b> mendeteksi pengisian (kenaikan mendadak level tangki), volumenya dikali harga per liter. Channel <span class="mono">level_bbm</span> sudah ada di Device Profile kendaraan, tetapi butuh kapasitas tangki per kendaraan dan kalibrasi sensor sebelum angkanya bisa dipercaya. Liter yang tersimpan juga dipakai menghitung konsumsi nyata kendaraan ini \u2014 liter hasil perkiraan tidak ikut.
        </div>
        ${adaManualSetelahAuto ? h`<div style="margin-top:9px">
          <div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px">Alasan mengubah nilai hasil hitung *</div>
          <input class="input" data-rea-note value="${st.reaNote}" placeholder="mis. isi penuh di SPBU, nota Rp 265.000" style="font-size:11.5px"/>
        </div>` : ''}
        <div style="display:flex;align-items:center;gap:10px;margin-top:10px">
          <button type="button" class="btn-sm-primary" data-action="rea-save">Simpan Realisasi</button>
          ${trip.realisasi_at ? h`<span style="font-size:10.5px;color:var(--text-300)">Terakhir disimpan ${String(trip.realisasi_at).slice(0, 16).replace('T', ' ')}</span>` : ''}
        </div>
        ${st.reaMsg ? h`<div style="font-size:11px;margin-top:6px;color:${String(st.reaMsg).indexOf('Alasan') === 0 ? 'var(--down)' : 'var(--up)'}">${st.reaMsg}</div>` : ''}
        <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.55">
          Nota dan bukti pengeluaran diunggah pada bagian Bukti Pengiriman di bawah.
          Servis &amp; Sparepart tidak ada di sini \u2014 biaya pemeliharaan datang dari Work Order.
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border-dim)">
        <span style="font-size:12px;color:var(--text-300)">Status</span>
        <select class="select w-full" data-detail-status style="width:auto">
          ${Object.keys(TRIP_STATUS).map(function (k) { return h`<option value="${k}"${k === trip.status ? h` selected` : ''}>${TRIP_STATUS[k].label}</option>`; })}
        </select>
      </div>

      <div style="margin-top:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
          <span class="sect-lbl">Bukti Pengiriman (Proof of Delivery)</span>
          <label class="btn-sm-outline" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px">${icon('Upload', 12)} Unggah
            <input type="file" data-pod-file accept="image/*,.pdf,.doc,.docx" multiple style="display:none"/>
          </label>
        </div>
        ${st.podErr ? h`<div style="font-size:11.5px;color:var(--down);margin-bottom:8px">${st.podErr}</div>` : ''}
        ${!trip.pods || trip.pods.length === 0 ? h`<div style="font-size:12px;color:var(--text-300);text-align:center;padding:20px 0;border:1px dashed var(--border-base);border-radius:var(--radius)">Belum ada bukti \u2014 unggah foto barang diterima atau dokumen tanda terima.</div>`
          : h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:10px">
              ${trip.pods.map(function (p, i) {
                var isImg = p.type && p.type.indexOf('image/') === 0;
                return h`<div style="position:relative;border:1px solid var(--border-base);border-radius:var(--radius);overflow:hidden;background:var(--bg-overlay)">
                  <a href="${p.dataUrl}" target="_blank" rel="noreferrer" title="${p.name}" style="display:block;text-decoration:none">
                    ${isImg ? h`<img src="${p.dataUrl}" alt="${p.name}" style="width:100%;height:70px;object-fit:cover;display:block"/>` : h`<div style="height:70px;display:flex;align-items:center;justify-content:center">${icon('FileText', 26, { style: 'color:var(--cyan)' })}</div>`}
                    <div style="font-size:9.5px;color:var(--text-300);padding:4px 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.name}</div>
                  </a>
                  <button type="button" data-action="pod-remove" data-idx="${i}" aria-label="Hapus bukti" style="position:absolute;top:3px;right:3px;background:rgba(0,0,0,.55);border:none;border-radius:4px;padding:2px;cursor:pointer;display:flex">${icon('Trash2', 12, { style: 'color:#fff' })}</button>
                </div>`;
              })}
            </div>`}
      </div>

      <button type="button" class="btn-sm-ghost" data-action="trip-remove" style="margin-top:20px;color:var(--down);align-self:flex-start">${icon('Trash2', 12)} Hapus Trip</button>
    `);
  }
  function closeDetail() {
    st.detailId = null; st.detailTab = 'detail'; st.gate = null;
    geoTab.pilih = null;
    destroyGeoTabMap();
    clearPanels();
  }
  function cmpOfTrip(trip) {
    var v = null;
    st.vehicles.forEach(function (x) { if (x.plate === trip.plate) v = x; });
    return v ? (COLD.compartmentsOf(tenantId, v.code).find(function (c) { return c.active; }) || null) : null;
  }
  function sesiOfCmp(cmp) {
    if (!cmp) return null;
    var rawS = COLD.activePrecoolOf(tenantId, cmp.code) || COLD.lastPrecoolOf(tenantId, cmp.code);
    return rawS && COLD.PRECOOL_ENDED.indexOf(rawS.status) < 0 ? COLD.advancePrecool(tenantId, rawS, cmp) : rawS;
  }
  function setStatus(status) {
    var trip = currentTrip(); if (!trip) return;
    if (status !== 'in_transit') { TRIPS.updateTrip(tenantId, trip.id, { status: status }); afterTripChange(); return; }
    var cmp = cmpOfTrip(trip);
    if (!cmp) { TRIPS.updateTrip(tenantId, trip.id, { status: status }); afterTripChange(); return; }
    var sesi = sesiOfCmp(cmp);
    if (sesi && sesi.status === 'done') {
      TRIPS.updateTrip(tenantId, trip.id, { status: status, precool_result: { sesi: sesi.id, status: sesi.status, done_at: sesi.done_at, required_min: sesi.required_min, compartment: cmp.code } });
      afterTripChange(); return;
    }
    st.gate = { status: status, cmp: cmp, sesi: sesi };
    st.gateNote = ''; st.gateAck = false;
    renderGate();
  }
  function renderGate() {
    var old = el.querySelector('[data-keep-gate]');
    if (old) old.remove();
    var g = st.gate; if (!g) return;
    var pr = g.sesi ? COLD.precoolProgress(g.sesi, g.cmp) : null;
    var keterangan = !g.sesi
      ? 'Belum ada sesi pre-cooling sama sekali untuk kompartemen ini.'
      : g.sesi.status === 'cooling' ? 'Masih menurunkan suhu \u2014 ' + g.cmp.temp + '\u00b0C menuju ' + g.sesi.setpoint + '\u00b0C.'
      : g.sesi.status === 'reached' ? 'Baru stabil ' + pr.stable + ' dari ' + pr.required + ' menit \u2014 kurang ' + pr.sisa + ' menit.'
      : g.sesi.status === 'failed' ? 'Sesi terakhir gagal: ' + g.sesi.end_reason + '.'
      : 'Sesi terakhir dihentikan: ' + g.sesi.end_reason + '.';
    var wrap = document.createElement('div');
    wrap.setAttribute('data-keep-gate', '');
    wrap.innerHTML = String(h`<div class="modal-back" data-gate-back>
      <div class="modal" role="dialog" aria-modal="true" aria-label="Suhu boks belum dinyatakan siap" style="max-width:470px">
        <div class="modal-hdr">
          <h2 class="modal-title" style="display:flex;align-items:center;gap:8px"><span style="color:var(--warn);display:inline-flex">${icon('AlertTriangle', 16)}</span> Suhu boks belum dinyatakan siap</h2>
          <div style="font-size:12px;color:var(--text-300);margin-top:4px;line-height:1.55">${g.cmp.name} \u00b7 ${keterangan}</div>
        </div>
        <div class="modal-body">
          <div style="font-size:12px;color:var(--text-200);line-height:1.6;margin-bottom:12px">
            Trip tetap bisa dijalankan, tetapi alasannya akan tercatat pada trip ini dan ikut terbawa ke laporan rantai dingin.
          </div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Alasan melanjutkan *</div>
          <textarea class="textarea" rows="3" data-gate-note placeholder="mis. muatan kering, tidak memerlukan rantai dingin"
            style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box;resize:vertical">${st.gateNote}</textarea>
          <label style="display:flex;align-items:flex-start;gap:8px;margin-top:12px;cursor:pointer">
            <input type="checkbox" data-gate-ack ${st.gateAck ? h`checked` : ''} style="margin-top:2px"/>
            <span style="font-size:11.5px;color:var(--text-200);line-height:1.5">
              Saya nyatakan suhu boks sudah siap saat muat.
              <span style="color:var(--text-300)"> Pernyataan ini dicatat terpisah dan tidak mengubah hasil hitung sesi.</span>
            </span>
          </label>
        </div>
        <div class="modal-ftr" style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="gate-cancel">Batal</button>
          <button type="button" class="btn-sm-primary" data-action="gate-confirm" disabled="${String(st.gateNote).trim() ? '' : 'disabled'}">Lanjutkan</button>
        </div>
      </div>
    </div>`);
    while (wrap.firstChild) el.appendChild(wrap.firstChild);
    var ta = el.querySelector('[data-gate-note]');
    if (ta) try { ta.focus({ preventScroll: true }); } catch (e) {}
  }
  function closeGate() {
    st.gate = null;
    var w = el.querySelector('[data-keep-gate]'); if (w) w.remove();
    var back = el.querySelector('.modal-back'); if (back) back.remove();
  }
  function afterTripChange() {
    st.trips = TRIPS.loadTrips(tenantId);
    renderMain();
    if (st.detailId) renderDetailBody();
  }
  function simpanRealisasi() {
    var trip = currentTrip(); if (!trip) return;
    var hargaBBM = Number(detailSetting.fuel_price_idr) || FIN.DEFAULT_SETTINGS.fuel_price_idr;
    var hargaLiterNum = Number(st.hargaLiter) > 0 ? Number(st.hargaLiter) : hargaBBM;
    var literNum = Number(st.liter) > 0 ? Number(st.liter) : 0;
    var bbmAktual = Math.round(literNum * hargaLiterNum);
    var reaAngka = {};
    POS.forEach(function (pair) { var k = pair[0]; reaAngka[k] = Number(st.rea[k]) || 0; });
    reaAngka.bbm = bbmAktual;
    var adaManualSetelahAuto = POS.some(function (pair) { var k = pair[0]; return st.reaSrc[k] === 'manual' && trip.realisasi_src && trip.realisasi_src[k] === 'auto'; });
    if (adaManualSetelahAuto && !String(st.reaNote).trim()) { st.reaMsg = 'Alasan wajib diisi karena nilai hasil hitung diubah.'; renderDetailBody(); return; }
    TRIPS.updateTrip(tenantId, trip.id, {
      realisasi: reaAngka,
      realisasi_src: st.reaSrc,
      realisasi_note: String(st.reaNote).trim() || null,
      realisasi_at: new Date().toISOString(),
      realisasi_liter: literNum || null,
      harga_bbm_realisasi: hargaLiterNum,
      liter_sumber: literNum ? (st.literSrc || 'nota') : null
    });
    st.reaMsg = 'Realisasi tersimpan.';
    st.trips = TRIPS.loadTrips(tenantId);
    renderMain();
    renderDetailBody();
  }

  // ---- events --------------------------------------------------------------
  function onClick(e) {
    if (st.disposed) return;
    var back = e.target.closest ? e.target.closest('[data-panel-back]') : null;
    if (back) { closeTopPanel(); return; }
    var gateBack = e.target.closest ? e.target.closest('[data-gate-back]') : null;
    if (gateBack && e.target === gateBack) { closeGate(); if (st.detailId) renderDetailBody(); return; }
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'toggle-pod') {
      e.stopPropagation();
      var id = t.getAttribute('data-trip');
      st.podOpen = st.podOpen === id ? null : id;
      renderMain();
      return;
    }
    if (e.target.closest && e.target.closest('[data-pod-cell]') && a !== 'toggle-pod') return;
    if (a === 'filter-kpi') { st.filter = t.getAttribute('data-filter'); renderMain(); return; }
    if (a === 'toggle-need-actual') { st.filter = st.filter === 'need_actual' ? 'all' : 'need_actual'; renderMain(); return; }
    if (a === 'open-import') { openImport(); return; }
    if (a === 'open-add') { openAdd(); return; }
    if (a === 'close-panel') { closeTopPanel(); return; }
    if (a === 'open-detail') { openDetail(t.getAttribute('data-trip')); return; }
    if (a === 'detail-tab') {
      st.detailTab = t.getAttribute('data-tab');
      if (st.detailTab === 'detail') geoTab.pilih = null;
      renderDetailBody();
      return;
    }
    if (a === 'geo-tab-pick') {
      var idx = Number(t.getAttribute('data-idx'));
      geoTab.pilih = geoTab.pilih === idx ? null : idx;
      renderDetailBody();
      focusGeoTab(geoTab.pilih);
      return;
    }
    if (a === 'rea-estimate') {
      var trip = currentTrip(); if (!trip) return;
      var hargaBBM = Number(detailSetting.fuel_price_idr) || FIN.DEFAULT_SETTINGS.fuel_price_idr;
      var konsDetail = konsumsiKendaraan(TRIPS.loadTrips(tenantId), trip.plate, hargaBBM);
      var jarakJalanDetail = trip.dist_km != null ? Math.round(trip.dist_km * FAKTOR_JARAK_JALAN) : null;
      if (jarakJalanDetail == null) return;
      var literPerkiraan = jarakJalanDetail / konsDetail.nilai;
      st.liter = literPerkiraan.toFixed(1);
      st.literSrc = 'perkiraan';
      st.reaSrc.bbm = 'auto';
      renderDetailBody();
      return;
    }
    if (a === 'rea-save') { simpanRealisasi(); return; }
    if (a === 'pod-remove') {
      var trip2 = currentTrip(); if (!trip2) return;
      var i2 = Number(t.getAttribute('data-idx'));
      var pods = (trip2.pods || []).filter(function (_, i) { return i !== i2; });
      TRIPS.updateTrip(tenantId, trip2.id, { pods: pods });
      afterTripChange();
      return;
    }
    if (a === 'trip-remove') {
      var trip3 = currentTrip(); if (!trip3) return;
      TRIPS.removeTrip(tenantId, trip3.id);
      st.detailId = null;
      st.trips = TRIPS.loadTrips(tenantId);
      clearPanels();
      renderMain();
      return;
    }
    if (a === 'gate-cancel') { closeGate(); if (st.detailId) renderDetailBody(); return; }
    if (a === 'gate-confirm') {
      var g2 = st.gate; if (!g2) return;
      var trip4 = currentTrip(); if (!trip4) return;
      TRIPS.updateTrip(tenantId, trip4.id, {
        status: g2.status,
        precool_result: g2.sesi
          ? { sesi: g2.sesi.id, status: g2.sesi.status, compartment: g2.cmp.code, required_min: g2.sesi.required_min }
          : { sesi: null, status: 'tidak ada sesi', compartment: g2.cmp.code },
        precool_override_reason: String(st.gateNote).trim(),
        precool_override_at: new Date().toISOString(),
        precool_ack: st.gateAck
      });
      closeGate();
      afterTripChange();
      return;
    }
    if (a === 'download-csv') { downloadText(TRIPS.TRIP_CSV_TEMPLATE, 'template_trip.csv', 'text/csv;charset=utf-8'); return; }
    if (a === 'download-xls') { downloadText(TRIPS.TRIP_XLS_TEMPLATE, 'template_trip.xls', 'application/vnd.ms-excel'); return; }
    if (a === 'import-preview') {
      var ta2 = el.querySelector('[data-import-text]');
      st.importText = ta2 ? ta2.value : st.importText;
      doParse(st.importText);
      return;
    }
    if (a === 'import-confirm') {
      var valid = (st.importPreview || []).filter(function (r) { return !r._err; })
        .map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { if (k !== '_err') o[k] = r[k]; }); return o; });
      if (valid.length) {
        TRIPS.addTrips(tenantId, valid);
        st.importOpen = false;
        st.trips = TRIPS.loadTrips(tenantId);
        clearPanels();
        renderMain();
      }
      return;
    }
    if (a === 'add-save') {
      if (!add) return;
      var f = add.f;
      if (!f.plate && !f.type) return;
      var cc = computeAdd(f);
      TRIPS.addTrips(tenantId, [{
        type: f.type, plate: f.plate, vehicle: f.vehicle || f.type, driver: f.driver,
        route_from: f.route_from, route_to: f.route_to, waypoints: f.waypoints, stops: f.stops, dist_km: f.dist_km,
        depart: f.depart, arrive: f.arrive, status: f.status, description: f.description,
        geofence: f.geofence, geofences: f.geofences,
        budget: cc.budgetTotal,
        budget_items: { bbm: Number(f.b_bbm) || 0, tol: Number(f.b_tol) || 0, parkir: Number(f.b_parkir) || 0, makan: Number(f.b_makan) || 0, lain: Number(f.b_lain) || 0 },
        harga_bbm_budget: cc.hargaBBM,
        konsumsi_km_per_l: cc.kons.nilai,
        konsumsi_sumber: cc.kons.sumber,
        b_bbm_sumber: f.b_bbm_auto ? 'dihitung' : 'manual'
      }]);
      add = null;
      st.trips = TRIPS.loadTrips(tenantId);
      clearPanels();
      renderMain();
      return;
    }
    if (a === 'add-start-precool') {
      if (!add) return;
      var cc2 = computeAdd(add.f);
      if (!cc2.cmp) return;
      add.preErr = null;
      try { COLD.startPrecool(tenantId, cc2.cmp, { source: 'manual' }); }
      catch (err) { add.preErr = err.message; }
      renderAddBody();
      return;
    }
    if (a === 'add-geo-new') {
      if (!add) return;
      openGeofenceDraw({
        idx: 'new', value: null, sites: add.sites, route: add.f.stops,
        title: 'Tambah Geofence Trip',
        hint: 'Lingkaran untuk area muat/bongkar, atau koridor selebar X meter mengikuti rute trip.',
        onSave: function (g) {
          add.f.geofences = add.f.geofences.concat([g]);
          renderAddBody();
        }
      });
      return;
    }
    if (a === 'add-geo-edit') {
      if (!add) return;
      var gi = Number(t.getAttribute('data-idx'));
      openGeofenceDraw({
        idx: gi, value: add.f.geofences[gi], sites: add.sites, route: add.f.stops,
        title: 'Ubah Geofence Trip',
        hint: 'Lingkaran untuk area muat/bongkar, atau koridor selebar X meter mengikuti rute trip.',
        onSave: function (g, idx) {
          add.f.geofences = add.f.geofences.map(function (x, i) { return i === idx ? g : x; });
          renderAddBody();
        }
      });
      return;
    }
    if (a === 'add-geo-remove') {
      if (!add) return;
      var ri = Number(t.getAttribute('data-idx'));
      add.f.geofences = add.f.geofences.filter(function (_, j) { return j !== ri; });
      renderAddBody();
      return;
    }
    if (a === 'close-geofence') { closeGeofence(); return; }
    if (a === 'save-geofence') { saveGeofence(); return; }
    if (a === 'geo-shape') {
      if (!draw) return;
      draw.bentuk = t.getAttribute('data-shape');
      if (draw._redrawGeo) draw._redrawGeo(); else redrawShape();
      updateSaveBtn();
      return;
    }
    if (a === 'geo-redraw') {
      if (!draw) return;
      draw.center = null; draw.phase = 'pusat'; draw.radius = GEO.CIRCLE_DEFAULT_M;
      if (draw._redrawGeo) draw._redrawGeo();
      updateSaveBtn();
      return;
    }
  }
  function closeTopPanel() {
    if (draw) { closeGeofence(); return; }
    if (st.gate) { closeGate(); return; }
    closeDetailSilent();
    st.detailId = null;
    st.trips = TRIPS.loadTrips(tenantId);
    clearPanels();
    if (add) { add = null; }
    renderMain();
  }
  function closeDetailSilent() { geoTab.pilih = null; destroyGeoTabMap(); }
  function onKeydown(e) {
    if (st.disposed) return;
    if (e.key === 'Escape') {
      if (draw) { closeGeofence(); return; }
      if (st.gate) { closeGate(); if (st.detailId) renderDetailBody(); return; }
      if (st.podOpen) { st.podOpen = null; renderMain(); return; }
      if (el.querySelector('.slide-over')) closeTopPanel();
      return;
    }
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a !== 'open-detail' && a !== 'filter-kpi') return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (a === 'open-detail') openDetail(t.getAttribute('data-trip'));
    else { st.filter = t.getAttribute('data-filter'); renderMain(); }
  }
  function onDocClick(e) {
    if (st.disposed || !st.podOpen) return;
    // pod cell clicks already stopPropagation via delegation order on el;
    // any other document click closes the popover (React PodPopover behaviour).
    var inside = e.target.closest ? e.target.closest('[data-pod-cell]') : (e.target && e.target.closest && e.target.closest('[data-pod-cell]'));
    if (!inside) { st.podOpen = null; if (el.querySelector('.slide-over') || el.querySelector('[data-geofence-modal]')) return; renderMain(); }
  }
  function onInput(e) {
    if (st.disposed) return;
    var ta = e.target.closest ? e.target.closest('[data-import-text]') : null;
    if (ta) {
      st.importText = ta.value;
      var btn = el.querySelector('[data-action="import-preview"]');
      if (btn) { if (String(ta.value).trim()) btn.removeAttribute('disabled'); else btn.setAttribute('disabled', 'disabled'); }
      return;
    }
    var gateTa = e.target.closest ? e.target.closest('[data-gate-note]') : null;
    if (gateTa) {
      st.gateNote = gateTa.value;
      var cb = el.querySelector('[data-action="gate-confirm"]');
      if (cb) { if (String(gateTa.value).trim()) cb.removeAttribute('disabled'); else cb.setAttribute('disabled', 'disabled'); }
      return;
    }
    var dep = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (dep && add) {
      var k = dep.getAttribute('data-add-field');
      var v = dep.value;
      if (k === 'depart' || k === 'arrive') {
        add.f[k] = v;
        // availability/precool depend on depart: full re-render keeps picker
        // stops by re-mounting defaults (matches React initial Jakarta-Bandung).
        renderAddBody();
      } else if (k === 'type') {
        add.f.type = v; add.f.plate = '';
        renderAddBody();
      } else if (k === 'plate') {
        var veh = null;
        add.vehicles.forEach(function (x) { if (x.plate === v) veh = x; });
        add.f.plate = v;
        add.f.vehicle = veh ? (veh.body_type || veh.type || 'Vehicle') : add.f.vehicle;
        renderAddBody();
      } else {
        add.f[k] = v;
      }
      return;
    }
    var bud = e.target.closest ? e.target.closest('[data-budget-field]') : null;
    if (bud && add) {
      var bk = bud.getAttribute('data-budget-field');
      if (bk === 'b_bbm') { add.f.b_bbm = bud.value; add.f.b_bbm_auto = false; }
      else add.f[bk] = bud.value;
      renderAddBudgetBlock();
      var cc3 = computeAdd(add.f);
      var noteEl2 = el.querySelector('[data-add-bbm-note]');
      if (noteEl2 && cc3.budgetBBMHitung != null) {
        noteEl2.innerHTML = String(h`Budget BBM ${add.f.b_bbm_auto ? 'dihitung otomatis dari rute' : 'diisi manual'} \u2014 ${cc3.jarakJalan} km \u00f7 ${cc3.kons.nilai.toFixed(1)} km/L \u00d7 ${idr(cc3.hargaBBM)}/L = ${idr(cc3.budgetBBMHitung)}.
          <br/>Jarak jalan ${cc3.jarakJalan} km = ${add.f.dist_km} km garis lurus di peta \u00d7 ${FAKTOR_JARAK_JALAN}. Konsumsi dari ${cc3.kons.sumber}${!add.f.plate ? ' (plat belum dipilih)' : ''}. Pos lain diketik manual karena tidak ada tarif yang bisa dijadikan dasar.`);
      }
      return;
    }
    var rp = e.target.closest ? e.target.closest('[data-rea-pos]') : null;
    if (rp) {
      var pk = rp.getAttribute('data-rea-pos');
      st.rea[pk] = rp.value;
      if (st.reaSrc[pk] === 'auto') st.reaSrc[pk] = 'manual';
      // update selisih/total in place without losing focus
      updateReaTotals();
      return;
    }
    var lit = e.target.closest ? e.target.closest('[data-rea-liter]') : null;
    if (lit) {
      st.liter = lit.value; st.literSrc = 'nota';
      updateReaTotals();
      return;
    }
    var hr = e.target.closest ? e.target.closest('[data-rea-harga]') : null;
    if (hr) { st.hargaLiter = hr.value; updateReaTotals(); return; }
    var rn = e.target.closest ? e.target.closest('[data-rea-note]') : null;
    if (rn) { st.reaNote = rn.value; return; }
    var gl = e.target.closest ? e.target.closest('[data-geo-label]') : null;
    if (gl && draw) { draw.label = gl.value; return; }
    var gw = e.target.closest ? e.target.closest('[data-geo-width]') : null;
    if (gw && draw) {
      draw.lebar = Math.min(GEO.CORRIDOR_MAX_M, Math.max(GEO.CORRIDOR_MIN_M, Number(gw.value) || 0));
      var foot3 = el.querySelector('[data-geo-foot]');
      if (foot3) foot3.innerHTML = String(h`${icon('MapPin', 13)} ${geoFoot(draw)}`);
      redrawShape(); updateSaveBtn();
      return;
    }
    var gr = e.target.closest ? e.target.closest('[data-geo-radius]') : null;
    if (gr && draw) {
      draw.radius = Math.min(GEO.CIRCLE_MAX_M, Math.max(GEO.CIRCLE_MIN_M, Number(gr.value) || 0));
      var foot4 = el.querySelector('[data-geo-foot]');
      if (foot4) foot4.innerHTML = String(h`${icon('MapPin', 13)} ${geoFoot(draw)}`);
      redrawShape(); updateSaveBtn();
      return;
    }
  }
  function onChangeEvt(e) {
    if (st.disposed) return;
    var dep = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (dep && add) {
      var k = dep.getAttribute('data-add-field');
      if (k === 'driver' || k === 'status' || k === 'description') { add.f[k] = dep.value; return; }
    }
    var ga = e.target.closest ? e.target.closest('[data-gate-ack]') : null;
    if (ga) { st.gateAck = ga.checked; return; }
    var gs = e.target.closest ? e.target.closest('[data-geo-site]') : null;
    if (gs && draw) {
      var name = gs.value;
      var site = null;
      draw.sites.forEach(function (s) { if (s.name === name) site = s; });
      if (site) {
        draw.center = [Number(site.lat), Number(site.lon)];
        draw.label = site.name; draw.phase = 'selesai';
        if (site.geofence && site.geofence_radius_m) draw.radius = Number(site.geofence_radius_m);
        if (draw.map) draw.map.setView(draw.center, 14);
        if (draw._redrawGeo) draw._redrawGeo(); else redrawShape();
      }
      return;
    }
    var ds = e.target.closest ? e.target.closest('[data-detail-status]') : null;
    if (ds) { setStatus(ds.value); return; }
    var imp = e.target.closest ? e.target.closest('[data-import-file]') : null;
    if (imp && imp.files && imp.files[0]) {
      var file = imp.files[0];
      var reader = new FileReader();
      reader.onload = function () {
        if (st.disposed) return;
        st.importText = String(reader.result);
        doParse(st.importText);
      };
      reader.readAsText(file);
      return;
    }
    var podf = e.target.closest ? e.target.closest('[data-pod-file]') : null;
    if (podf && podf.files && podf.files.length) {
      handlePodFiles(podf.files);
      podf.value = '';
    }
  }
  function onBlur(e) {
    if (st.disposed) return;
    var ta = e.target.closest ? e.target.closest('[data-import-text]') : null;
    if (ta && String(ta.value).trim()) { st.importText = ta.value; doParse(ta.value); }
  }
  function handlePodFiles(files) {
    var trip = currentTrip(); if (!trip) return;
    var list = Array.prototype.slice.call(files);
    if (!list.length) return;
    st.podErr = null;
    var done = 0, added = [];
    list.forEach(function (file) {
      if (file.size > MAX_POD_BYTES) { st.podErr = '"' + file.name + '" > 1 MB \u2014 kompres dulu (prototype).'; done++; renderDetailBody(); return; }
      var r = new FileReader();
      r.onload = function () {
        added.push({ name: file.name, type: file.type, dataUrl: String(r.result) });
        if (++done === list.length && added.length) {
          TRIPS.updateTrip(tenantId, trip.id, { pods: (trip.pods || []).concat(added) });
          afterTripChange();
        }
      };
      r.readAsDataURL(file);
    });
  }
  function updateReaTotals() {
    var trip = currentTrip();
    var body = el.querySelector('[data-detail-body]');
    if (!trip || !body) return;
    var hargaBBM = Number(detailSetting.fuel_price_idr) || FIN.DEFAULT_SETTINGS.fuel_price_idr;
    var hargaLiterNum = Number(st.hargaLiter) > 0 ? Number(st.hargaLiter) : hargaBBM;
    var literNum = Number(st.liter) > 0 ? Number(st.liter) : 0;
    var bbmAktual = Math.round(literNum * hargaLiterNum);
    var reaAngka = {};
    POS.forEach(function (pair) { var k = pair[0]; reaAngka[k] = Number(st.rea[k]) || 0; });
    reaAngka.bbm = bbmAktual;
    var reaJumlah = POS.reduce(function (n, pair) { return n + reaAngka[pair[0]]; }, 0);
    var budJumlah = Number(trip.budget) || 0;
    // update bbm computed cell + note + total row by re-rendering only those nodes:
    // simplest faithful approach without focus loss: patch text of known spans via grid order.
    var grid = body.querySelectorAll('[data-rea-pos]');
    // selisih spans are the mono spans after each input; patch via parent grid children
    var container = body.querySelector('[data-rea-bbm]');
    if (container) {
      var note = container.querySelector('[data-rea-bbm-note]');
      if (note) {
        if (literNum > 0) {
          note.innerHTML = String(h`BBM aktual = ${literNum} L \u00d7 ${idr(hargaLiterNum)}/L = <b style="color:var(--cyan)">${idr(bbmAktual)}</b>${st.literSrc === 'perkiraan' ? ' \u00b7 liter masih perkiraan, ganti dengan angka nota bila ada' : ''}`);
        } else {
          note.innerHTML = String(h`Liter diisi sendiri oleh sensor level BBM begitu terpasang. Sementara itu diketik dari nota SPBU \u2014 rupiahnya tetap hasil hitung. Harga mengikuti Pengaturan Keuangan (${idr(hargaBBM)}/L) selama tidak diisi.`);
        }
      }
    }
    var bbmCell = body.querySelector('[data-rea-bbm-cell]');
    if (bbmCell) { bbmCell.textContent = bbmAktual ? idr(bbmAktual) : '\u2014'; bbmCell.style.color = bbmAktual ? 'var(--text-100)' : 'var(--text-300)'; }
    POS.forEach(function (pair) {
      var k2 = pair[0];
      var selEl = body.querySelector('[data-rea-sel="' + k2 + '"]');
      if (!selEl) return;
      var bud2 = Number(trip.budget_items && trip.budget_items[k2]) || 0;
      var sel2 = bud2 - reaAngka[k2];
      selEl.textContent = reaAngka[k2] === 0 ? '\u2014' : idr(sel2);
      selEl.style.color = reaAngka[k2] === 0 ? 'var(--text-300)' : (sel2 < 0 ? 'var(--down)' : 'var(--up)');
    });
    var tb = body.querySelector('[data-rea-total-bud]'), tr = body.querySelector('[data-rea-total-real]'), ts = body.querySelector('[data-rea-total-sel]');
    if (tb) tb.textContent = idr(budJumlah);
    if (tr) tr.textContent = idr(reaJumlah);
    if (ts) { ts.textContent = reaJumlah === 0 ? '\u2014' : idr(budJumlah - reaJumlah); ts.style.color = reaJumlah === 0 ? 'var(--text-300)' : (budJumlah - reaJumlah < 0 ? 'var(--down)' : 'var(--up)'); }
    void grid;
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChangeEvt);
  el.addEventListener('focusout', onBlur);
  document.addEventListener('click', onDocClick);
  renderMain();

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChangeEvt);
    el.removeEventListener('focusout', onBlur);
    document.removeEventListener('click', onDocClick);
    eachCleanup();
    lineTimers.forEach(clearTimeout);
    lineTimers = [];
    destroyGeoTabMap();
    destroyGeofenceMap();
    clearPanels();
    add = null; draw = null;
  };
});
