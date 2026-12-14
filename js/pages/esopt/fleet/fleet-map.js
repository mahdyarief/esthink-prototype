// Fleet Live Map — port of HEAD:src/screens/FleetMap.jsx (mini-panel helper at end).
// Leaflet loads locally via App.load (assets/vendor/leaflet/leaflet.js); tiles use
// lib/offlineTiles.js (canvas grid layer, no network) instead of the OSM tile URL,
// matching js/pages/esopt/it/it-devicemap.js. Libs: lib/api.js (getSeries, Sites),
// lib/trips.js (loadTrips, TRIP_STATUS), lib/geofence.js, lib/offlineTiles.js.
App.page('fleet-map', async function (el, ctx) {
  var h = App.h;
  var L = window.L || null;
  if (!L) {
    try { await App.load('assets/vendor/leaflet/leaflet.js'); L = window.L || null; } catch (e) { L = null; }
  }
  var API = null, TRIPS = null, GEO = null, OT = null;
  try {
    API = await App.lib('lib/api.js'); TRIPS = await App.lib('lib/trips.js');
    GEO = await App.lib('lib/geofence.js'); OT = await App.lib('lib/offlineTiles.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;

  var ACTIVE_TRIP = { scheduled: 1, in_transit: 1 };
  var CITY_LL = {
    'Jakarta': [-6.2088, 106.8456], 'Bandung': [-6.9175, 107.6191], 'Surabaya': [-7.2575, 112.7521],
    'Medan': [3.5952, 98.6722], 'Makassar': [-5.1477, 119.4327], 'Pontianak': [-0.0263, 109.3425],
    'Denpasar': [-8.6705, 115.2126], 'Manado': [1.4748, 124.8421], 'Bogor': [-6.5971, 106.8060],
    'Bekasi': [-6.2383, 106.9756], 'Semarang': [-6.9667, 110.4167], 'Yogyakarta': [-7.7956, 110.3695],
  };
  function jitter(i, seed) { return (((i * 7 + seed * 13) % 11) - 5) * 0.05; }
  var statusColor = { moving: '#0DCC85', idle: '#FFB800', offline: '#FF2D55' };
  var panelColor = { moving: 'var(--up)', idle: 'var(--warn)', offline: 'var(--down)' };
  var statusBadge = { moving: 'badge-up', idle: 'badge-warn', offline: 'badge-down' };
  var statusLabel = { moving: 'Bergerak', idle: 'Idle', offline: 'Offline' };
  var statusSym = { moving: '▸', idle: '■', offline: '✕' };
  function fuelColor(f) { return f < 20 ? 'var(--down)' : f < 40 ? 'var(--warn)' : 'var(--up)'; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function geser(hari) { var d = new Date(); d.setDate(d.getDate() + hari); return ymd(d); }
  function fmtTgl(s) { return new Date(s + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); }
  function tripDalamRentang(t, dari, sampai) {
    var mulai = String(t.depart || '').slice(0, 10);
    var akhir = String(t.arrive || t.depart || '').slice(0, 10);
    if (!mulai) return false;
    return mulai <= sampai && akhir >= dari;
  }
  var PRESET_TGL = [
    { key: 'today', label: 'Hari ini', range: function () { return [geser(0), geser(0)]; } },
    { key: 'tomorrow', label: 'Besok', range: function () { return [geser(1), geser(1)]; } },
    { key: 'last7', label: '7 hari', range: function () { return [geser(-6), geser(0)]; } },
  ];
  var routeColor = { in_transit: '#0DCC85', scheduled: '#1E3ABA', delivered: '#94A3B8' };
  function vhash(s) { var str = String(s); var a = 7; for (var i = 0; i < str.length; i++) a = (a * 31 + str.charCodeAt(i)) >>> 0; return a; }
  var HIST_EV = [['Mulai bergerak', 'var(--up)'], ['Berhenti sejenak', 'var(--warn)'], ['Idle', 'var(--warn)'], ['Masuk geofence', 'var(--cyan)'], ['Isi BBM', 'var(--up)'], ['Ganti pengemudi', 'var(--cyan)']];
  var HIST_TIME = ['baru saja', '8m lalu', '21m lalu', '43m lalu', '1j 05m lalu'];
  function historyFor(v) {
    var hv = vhash(v.id); var cities = Object.keys(CITY_LL);
    return HIST_TIME.map(function (t, i) {
      var hh = (hv >> (i * 4)) & 0x7fffffff;
      var pair = HIST_EV[hh % HIST_EV.length];
      return { t: t, ev: pair[0], col: pair[1], loc: cities[hh % cities.length], speed: hh % 85 };
    });
  }

  var loadTrips = TRIPS.loadTrips, TRIP_STATUS = TRIPS.TRIP_STATUS || {};
  var geofencesOf = GEO.geofencesOf, menyimpang = GEO.menyimpang, isCorridor = GEO.isCorridor,
    geofenceCheck = GEO.geofenceCheck, fmtMeter = GEO.fmtMeter, meterToPx = GEO.meterToPx,
    CUKUP_BESAR_PX = GEO.CUKUP_BESAR_PX;

  var st = {
    disposed: false,
    selected: null, panel: null, geofence: false, luarArea: [],
    sites: [], vehicles: [], fuelEvents: [], trips: [],
    dateFrom: geser(0), dateTo: geser(0),
    ts: new Date(),
  };
  var map = null, layer = null, markers = {}, coords = {};
  var clockTimer = null, sizeTimer = null;

  function activeTrips() { return st.trips.filter(function (t) { return ACTIVE_TRIP[t.status]; }); }
  function tripByPlateMap() {
    var m = {};
    activeTrips().forEach(function (t) { m[t.plate] = t; });
    return m;
  }
  function isAnomaly(v, plates) { return v.status === 'moving' && !plates[v.id]; }
  function rangeOf() {
    return st.dateFrom <= st.dateTo ? [st.dateFrom, st.dateTo] : [st.dateTo, st.dateFrom];
  }
  function rangeTrips() {
    var r = rangeOf();
    return st.trips.filter(function (t) {
      return t.status !== 'cancelled' && tripDalamRentang(t, r[0], r[1]);
    }).sort(function (a, b) { return String(a.depart).localeCompare(String(b.depart)); });
  }
  function presetAktif() {
    var r = rangeOf();
    for (var i = 0; i < PRESET_TGL.length; i++) {
      var p = PRESET_TGL[i].range();
      if (p[0] === r[0] && p[1] === r[1]) return PRESET_TGL[i].key;
    }
    return null;
  }
  function labelRentang() {
    var r = rangeOf();
    return r[0] === r[1] ? fmtTgl(r[0]) : fmtTgl(r[0]) + ' – ' + fmtTgl(r[1]);
  }
  function selVehicle() {
    if (!st.selected) return null;
    var hit = null;
    st.vehicles.forEach(function (v) { if (v.id === st.selected) hit = v; });
    return hit;
  }

  function miniStat(iconName, label, val, valColor) {
    return h`<div style="background:var(--bg-overlay);border-radius:5px;padding:7px 10px;border:1px solid var(--border-dim)">
      <div style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--text-300);margin-bottom:4px">${App.icon(iconName, 11)}${label}</div>
      <div class="mono" style="font-size:12.5px;font-weight:600;color:${valColor || 'var(--text-100)'}">${val}</div>
    </div>`;
  }

  function overlayCounts(vehicles) {
    return h`${Object.keys(statusLabel).map(function (k) {
      var n = 0;
      vehicles.forEach(function (v) { if (v.status === k) n++; });
      return h`<div style="display:flex;align-items:center;gap:6px;font-size:11.5px">
        <div style="width:13px;height:13px;border-radius:50%;background:${statusColor[k]};display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#EEF3FA">${statusSym[k]}</div>
        <span style="color:var(--text-200)">${statusLabel[k]}</span>
        <span class="mono" style="color:var(--text-100);font-weight:600">${n}</span>
      </div>`;
    })}`;
  }

  function renderDetail() {
    var node = el.querySelector('[data-vehicle-detail]');
    if (!node) return;
    var sel = selVehicle();
    if (!sel) { node.innerHTML = ''; return; }
    var tbp = tripByPlateMap();
    var tbpPlates = {};
    activeTrips().forEach(function (t) { tbpPlates[t.plate] = true; });
    var anomaly = isAnomaly(sel, tbpPlates);
    var trip = tbp[sel.id] || null;
    var tripSt = trip ? (TRIP_STATUS[trip.status] || {}) : {};
    var panelHtml = '';
    if (st.panel === 'riwayat') {
      panelHtml = h`<div style="margin-top:10px;border-top:1px solid var(--border-dim);padding-top:10px">
        <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px">Riwayat Aktivitas</div>
        ${historyFor(sel).map(function (e) {
          return h`<div style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;border-bottom:1px solid var(--border-dim)">
            <span style="width:7px;height:7px;border-radius:50%;background:${e.col};flex-shrink:0;margin-top:4px"></span>
            <div style="flex:1">
              <div style="font-size:12px;color:var(--text-100)">${e.ev} <span style="color:var(--text-300)">· ${e.loc}</span></div>
              <div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${e.t} · ${e.speed} km/j</div>
            </div>
          </div>`;
        })}
        <div style="font-size:10px;color:var(--text-300);font-style:italic;padding-top:8px">Ringkasan aktivitas terkini dari telemetri GPS/telematics.</div>
      </div>`;
    } else if (st.panel === 'perjalanan') {
      var inner;
      if (trip) {
        var routeParts = [trip.route_from].concat((trip.waypoints || []).filter(Boolean), [trip.route_to]);
        var rows = [
          ['Berangkat', trip.depart ? String(trip.depart).replace('T', ' ') : '—'],
          ['Tiba (est)', trip.arrive ? String(trip.arrive).replace('T', ' ') : '—'],
          ['Driver', trip.driver || sel.driver || '—'],
        ];
        if (trip.budget != null) rows.push(['Budget', 'Rp ' + Number(trip.budget).toLocaleString('id-ID')]);
        inner = h`<div>
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
            <span class="badge ${tripSt.cls || ''}" style="font-size:9px">${tripSt.label || ''}</span>
            ${trip.dist_km != null ? h`<span style="margin-left:auto;font-size:11px;font-family:var(--font-mono);color:var(--text-300)">${trip.dist_km} km${(trip.waypoints && trip.waypoints.length) ? ' · ' + trip.waypoints.length + ' singgah' : ''}</span>` : ''}
          </div>
          <div style="font-size:12px;color:var(--text-100);margin-bottom:8px;line-height:1.5">${App.icon('MapPin', 11, { style: 'color:var(--cyan);vertical-align:middle;margin-right:3px' })}${routeParts.join(' → ')}</div>
          ${rows.map(function (row) {
            return h`<div style="display:flex;justify-content:space-between;padding:3px 0;font-size:11.5px">
              <span style="color:var(--text-300)">${row[0]}</span>
              <span style="color:var(--text-200);font-family:var(--font-mono)">${row[1]}</span>
            </div>`;
          })}
        </div>`;
      } else {
        inner = h`<div style="font-size:12px;color:var(--text-300);padding:6px 0">${anomaly ? '⚠ Bergerak tanpa trip terjadwal — perlu verifikasi operator.' : 'Tidak ada trip aktif untuk kendaraan ini.'}</div>`;
      }
      panelHtml = h`<div style="margin-top:10px;border-top:1px solid var(--border-dim);padding-top:10px">
        <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px">Perjalanan</div>
        ${inner}
      </div>`;
    }
    node.innerHTML = String(h`<div class="card p-[15px] gap-0" style="flex-shrink:0;padding:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <div>
          <div style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:var(--cyan)">${sel.id}</div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${sel.driver || ''}</div>
        </div>
        <span class="badge ${statusBadge[sel.status] || ''}">${statusLabel[sel.status] || sel.status}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
        ${miniStat('Navigation', 'Kecepatan', sel.speed + ' km/j')}
        ${miniStat('Fuel', 'BBM', sel.fuel + '%', fuelColor(sel.fuel))}
        ${miniStat('Zap', 'Mesin', sel.engine === 'on' ? 'Hidup' : 'Mati', sel.engine === 'on' ? 'var(--up)' : 'var(--text-300)')}
        ${miniStat('Clock', 'Update', sel.last)}
      </div>
      <div style="font-size:11.5px;color:var(--text-300);margin-bottom:6px">Lokasi</div>
      <div style="display:flex;align-items:center;gap:5px;font-size:12.5px;color:var(--text-100);margin-bottom:10px">
        ${App.icon('MapPin', 12, { style: 'color:var(--cyan)' })}${sel.city || ''}
      </div>
      ${anomaly ? h`<div style="background:var(--warn-dim);border:1px solid rgba(255,184,0,.25);border-radius:5px;padding:8px 10px;display:flex;align-items:flex-start;gap:7px;font-size:11.5px;margin-bottom:10px">
        ${App.icon('AlertTriangle', 12, { style: 'color:var(--warn);flex-shrink:0;margin-top:1px' })}
        <span style="color:var(--warn)">Anomali — bergerak tanpa jadwal trip aktif. Perlu verifikasi operator.</span>
      </div>` : (trip ? h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:5px;padding:8px 10px;marginBottom:10px;margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
          ${App.icon('CalendarClock', 12, { style: 'color:var(--up)' })}
          <span style="font-size:11px;color:var(--text-300)">Trip aktif</span>
          <span class="badge ${tripSt.cls || ''}" style="margin-left:auto;font-size:9px">${tripSt.label || ''}</span>
        </div>
        <div style="font-size:12px;color:var(--text-100)">${trip.route_from} → ${trip.route_to}</div>
      </div>` : '')}
      ${sel.dtc ? h`<div style="background:var(--warn-dim);border:1px solid rgba(255,184,0,.2);border-radius:5px;padding:8px 10px;display:flex;align-items:center;gap:7px;font-size:11.5px">
        ${App.icon('AlertTriangle', 12, { style: 'color:var(--warn);flex-shrink:0' })}
        <span style="color:var(--warn)">DTC: ${sel.dtc} — Cek mesin</span>
      </div>` : ''}
      <div style="margin-top:10px;display:flex;gap:7px">
        <button type="button" class="btn-sm-outline" data-action="toggle-panel" data-panel="riwayat" aria-pressed="${st.panel === 'riwayat' ? 'true' : 'false'}" style="flex:1;justify-content:center;font-size:11px;${st.panel === 'riwayat' ? 'background:var(--cyan-dim);border-color:var(--cyan);color:var(--cyan)' : ''}">Riwayat</button>
        <button type="button" class="btn-sm-outline" data-action="toggle-panel" data-panel="perjalanan" aria-pressed="${st.panel === 'perjalanan' ? 'true' : 'false'}" style="flex:1;justify-content:center;font-size:11px;${st.panel === 'perjalanan' ? 'background:var(--cyan-dim);border-color:var(--cyan);color:var(--cyan)' : ''}">Perjalanan</button>
      </div>
      ${panelHtml}
    </div>`);
  }

  function renderList() {
    var node = el.querySelector('[data-vehicle-list]');
    if (!node) return;
    var tbp = tripByPlateMap();
    var plates = {};
    activeTrips().forEach(function (t) { plates[t.plate] = true; });
    node.innerHTML = String(h`${st.vehicles.map(function (v) {
      var isSel = st.selected === v.id;
      var anomaly = isAnomaly(v, plates);
      var trip = tbp[v.id] || null;
      var tripSt = trip ? (TRIP_STATUS[trip.status] || {}) : {};
      return h`<div data-action="select-vehicle" data-vehicle="${v.id}" role="button" tabindex="0" aria-label="${v.id}"
        style="padding:9px 14px;border-bottom:1px solid var(--border-dim);border-left:${anomaly ? '3px solid var(--warn)' : '3px solid transparent'};cursor:pointer;transition:background var(--t-fast);background:${isSel ? 'var(--cyan-dim)' : anomaly ? 'var(--warn-dim)' : 'transparent'}">
        <div style="display:flex;align-items:center;gap:8px">
          <div style="width:7px;height:7px;border-radius:50%;background:${panelColor[v.status]};flex-shrink:0"></div>
          <span class="mono" style="font-size:11.5px;color:${isSel ? 'var(--cyan)' : 'var(--text-100)'};font-weight:600">${v.id}</span>
          <span style="margin-left:auto;font-size:10.5px;color:var(--text-300)">${v.last}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px;padding-left:15px">
          <span style="font-size:11px;color:var(--text-300)">${v.city || ''}</span>
          <span style="margin-left:auto;font-family:var(--font-mono);font-size:11px;color:${v.speed > 0 ? 'var(--text-200)' : 'var(--text-300)'}">${v.speed > 0 ? v.speed + ' km/j' : (statusLabel[v.status] || v.status)}</span>
          ${v.dtc ? App.icon('AlertTriangle', 10, { style: 'color:var(--warn)' }) : ''}
        </div>
        <div style="display:flex;align-items:center;gap:5px;margin-top:3px;padding-left:15px">
          ${App.icon('User', 10, { style: 'color:' + (v.status === 'moving' ? 'var(--up)' : 'var(--text-300)') + ';flex-shrink:0' })}
          <span style="font-size:11px;color:${v.status === 'moving' ? 'var(--text-100)' : 'var(--text-300)'};font-weight:${v.status === 'moving' ? 500 : 400}">${v.driver || '—'}</span>
          ${v.status === 'moving' ? h`<span style="font-size:9px;color:var(--up);font-weight:700;letter-spacing:.04em">• BERTUGAS</span>` : ''}
        </div>
        ${anomaly ? h`<div style="margin-top:4px;padding-left:15px">
          <span class="badge badge-warn" style="font-size:9px">${App.icon('AlertTriangle', 9, { style: 'margin-right:3px;vertical-align:middle' })}Bergerak tanpa jadwal</span>
        </div>` : (trip ? h`<div style="display:flex;align-items:center;gap:5px;margin-top:4px;padding-left:15px;font-size:10px;color:var(--text-300)">
          ${App.icon('CalendarClock', 10, { style: 'color:var(--up);flex-shrink:0' })}
          <span>${trip.route_from}→${trip.route_to}</span>
          <span class="badge ${tripSt.cls || ''}" style="font-size:8px">${tripSt.label || ''}</span>
        </div>` : '')}
      </div>`;
    })}`);
  }

  function renderBottom() {
    var rtNode = el.querySelector('[data-trip-strip]');
    if (rtNode) {
      var rTrips = rangeTrips();
      var r = rangeOf();
      var vehById = {};
      st.vehicles.forEach(function (v) { vehById[v.id] = v; });
      rtNode.innerHTML = String(h`<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="sect-lbl" style="flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${App.icon('CalendarClock', 12)} Trip ${labelRentang()} (${rTrips.length})</span>
        ${rTrips.length === 0 ? h`<span style="font-size:11.5px;color:var(--text-300)">Tidak ada trip pada tanggal ini.</span>` : ''}
        ${rTrips.map(function (t, i) {
          var veh = vehById[t.plate];
          var moving = !!ACTIVE_TRIP[t.status] && veh && veh.status === 'moving';
          var tSt = TRIP_STATUS[t.status] || {};
          return h`<div title="${t.code} · berangkat ${String(t.depart).replace('T', ' ')}${moving ? ' · kendaraan sedang bergerak' : ''}" style="display:flex;align-items:center;gap:6px;font-size:11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:5px;padding:4px 8px">
            <span style="width:6px;height:6px;border-radius:50%;background:${moving ? 'var(--up)' : 'var(--text-300)'}"></span>
            ${r[0] !== r[1] ? h`<span class="mono" style="color:var(--text-300);font-size:10px">${fmtTgl(String(t.depart).slice(0, 10))}</span>` : ''}
            <span class="mono" style="color:var(--cyan)">${t.plate}</span>
            <span style="color:var(--text-200)">${t.route_from}→${t.route_to}</span>
            <span class="badge ${tSt.cls || ''}" style="font-size:8.5px">${tSt.label || ''}</span>
          </div>`;
        })}
      </div>`);
    }
    var alNode = el.querySelector('[data-alert-strip]');
    if (alNode) {
      alNode.innerHTML = String(h`<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="sect-lbl" style="flex-shrink:0">Alert Armada Terkini</span>
        ${st.fuelEvents.map(function (e, i) {
          return h`<div style="display:flex;align-items:center;gap:7px;font-size:11.5px">
            <span class="mono" style="color:var(--text-300);font-size:10px">${e.ts}</span>
            <span class="dot ${e.sev}"></span>
            <span class="mono" style="color:var(--text-300);font-size:10px">${e.id}</span>
            <span style="color:var(--text-200)">${e.msg}</span>
            ${i < st.fuelEvents.length - 1 ? h`<span style="color:var(--border-bright)">·</span>` : ''}
          </div>`;
        })}
      </div>`);
    }
  }

  function renderHeaderBits() {
    var sub = el.querySelector('[data-map-sub]');
    if (sub) {
      var plates = {};
      activeTrips().forEach(function (t) { plates[t.plate] = true; });
      var anomalies = st.vehicles.filter(function (v) { return isAnomaly(v, plates); });
      var online = 0;
      st.vehicles.forEach(function (v) { if (v.status !== 'offline') online++; });
      sub.innerHTML = String(h`Pelacakan posisi armada · ${online}/${st.vehicles.length} online · ${activeTrips().length} trip aktif · ${rangeTrips().length} trip ${labelRentang()}${anomalies.length > 0 ? h`<span style="color:var(--warn);font-weight:600"> · ⚠ ${anomalies.length} bergerak di luar jadwal</span>` : ''}`);
    }
    var countsNode = el.querySelector('[data-overlay-counts]');
    if (countsNode) countsNode.innerHTML = String(h`${overlayCounts(st.vehicles)}`);
    var anomalyNode = el.querySelector('[data-anomaly-banner]');
    if (anomalyNode) {
      var plates2 = {};
      activeTrips().forEach(function (t) { plates2[t.plate] = true; });
      var anomalies2 = st.vehicles.filter(function (v) { return isAnomaly(v, plates2); });
      var titles = '';
      anomalies2.forEach(function (a, i) { titles += (i ? ', ' : '') + a.id; });
      anomalyNode.innerHTML = anomalies2.length > 0 ? String(h`<div style="position:absolute;top:12px;left:50%;transform:translateX(-50%);max-width:62%;background:#FFF7E6;border:1.5px solid var(--warn);border-radius:var(--radius);padding:8px 14px;display:flex;align-items:center;gap:9px;box-shadow:var(--shadow-md);z-index:1000;pointer-events:none">
        ${App.icon('AlertTriangle', 16, { style: 'color:#B45309;flex-shrink:0' })}
        <span style="font-size:12px;color:#7A4E00;font-weight:600;line-height:1.35">${anomalies2.length} kendaraan bergerak di luar jadwal: <span style="font-family:var(--font-mono)">${titles}</span></span>
      </div>`) : '';
    }
    var presetBtns = el.querySelectorAll('[data-action="preset-date"]');
    var pa = presetAktif();
    presetBtns.forEach(function (b) {
      var on = b.getAttribute('data-preset') === pa;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.style.background = on ? 'var(--cyan-dim)' : '';
      b.style.borderColor = on ? 'var(--cyan)' : '';
      b.style.color = on ? 'var(--cyan)' : '';
    });
    var geoNode = el.querySelector('[data-geofence-bits]');
    if (geoNode) {
      var keluarTitle = st.luarArea.map(function (x) { return x.code + ' · ' + x.plate + ' · ' + (x.label || 'geofence trip'); }).join('\n');
      geoNode.innerHTML = st.geofence ? String(h`<div style="display:flex;gap:10px;align-items:center;font-size:11px;color:var(--text-300)">
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#1E3ABA;margin-right:4px"></span>Area site</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#0D9488;margin-right:4px"></span>Area trip · kendaraan di dalam</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#64748B;margin-right:4px"></span>Area tujuan · belum di area</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#DC2626;margin-right:4px"></span>Menyimpang dari koridor</span>
      </div>${st.luarArea.length > 0 ? h`<span style="font-size:12px;color:var(--down);font-weight:600" title="${App.raw(escapeAttr(keluarTitle))}">⚠ ${st.luarArea.length} menyimpang dari koridor</span>` : ''}`) : '';
    }
  }
  function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderShell() {
    var pa = presetAktif();
    el.innerHTML = String(h`<div style="display:flex;flex-direction:column;height:calc(100vh - var(--topbar-h) - 44px);gap:0">
      <div class="page-hdr" style="margin-bottom:12px;display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Fleet Live Map</h1>
          <div class="page-sub" data-map-sub></div>
        </div>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
          <div role="group" aria-label="Filter tanggal trip" style="display:flex;align-items:center;gap:6px;font-size:12px">
            ${App.icon('CalendarClock', 13, { style: 'color:var(--text-300)' })}
            ${PRESET_TGL.map(function (p) {
              var on = pa === p.key;
              return h`<button type="button" class="btn-sm-outline" data-action="preset-date" data-preset="${p.key}" aria-pressed="${on ? 'true' : 'false'}" style="font-size:11px;padding:3px 9px;${on ? 'background:var(--cyan-dim);border-color:var(--cyan);color:var(--cyan)' : ''}">${p.label}</button>`;
            })}
            <input class="input" type="date" aria-label="Dari tanggal" data-date-from value="${st.dateFrom}" style="font-size:11.5px;padding:3px 6px;height:28px">
            <span style="color:var(--text-300)">–</span>
            <input class="input" type="date" aria-label="Sampai tanggal" data-date-to value="${st.dateTo}" style="font-size:11.5px;padding:3px 6px;height:28px">
          </div>
          <div data-geofence-bits style="display:flex;gap:12px;align-items:center"></div>
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-size:12.5px;color:var(--text-200)">
            <input type="checkbox" data-geofence-toggle role="switch" class="input"${st.geofence ? ' checked' : ''}>
            ${App.icon('Layers', 12)} Geofence
          </label>
        </div>
      </div>

      <div style="display:flex;gap:12px;flex:1;overflow:hidden;min-height:0">
        <div style="flex:1;position:relative;overflow:hidden">
          <div class="card p-[15px] gap-0" style="height:100%;padding:0;overflow:hidden;position:relative">
            <div data-fleetmap style="position:absolute;inset:0;z-index:0"></div>
            <div style="position:absolute;top:12px;left:12px;z-index:1000;pointer-events:none;background:rgba(255,255,255,0.92);border:1px solid var(--border-base);border-radius:var(--radius);padding:10px 14px;box-shadow:var(--shadow-md);display:flex;gap:16px" data-overlay-counts></div>
            <div data-anomaly-banner></div>
            <div style="position:absolute;bottom:10px;left:10px;z-index:1000;pointer-events:none;font-family:var(--font-mono);font-size:11px;color:var(--text-200);background:rgba(255,255,255,0.9);border:1px solid var(--border-base);border-radius:6px;padding:3px 8px" data-map-clock>${st.ts.toLocaleTimeString('id-ID')} WIB</div>
          </div>
        </div>

        <div style="width:270px;display:flex;flex-direction:column;gap:10px;overflow:hidden">
          <div data-vehicle-detail style="display:flex;flex-direction:column;gap:10px"></div>
          <div class="card p-[15px] gap-0" style="flex:1;padding:0;overflow:hidden;display:flex;flex-direction:column">
            <div style="padding:10px 14px 8px;border-bottom:1px solid var(--border-dim);flex-shrink:0">
              <span class="sect-lbl">Daftar Kendaraan</span>
            </div>
            <div style="overflow-y:auto;flex:1" data-vehicle-list></div>
          </div>
        </div>
      </div>

      <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">
        <div class="card p-[15px] gap-0" style="flex:1 1 340px;padding:10px 14px;max-height:120px;overflow-y:auto" data-trip-strip></div>
        <div class="card p-[15px] gap-0" style="flex:1 1 340px;padding:10px 14px" data-alert-strip></div>
      </div>
    </div>`);
  }

  function drawLayer() {
    if (!layer || !L) { st.luarArea = []; return; }
    layer.clearLayers();
    markers = {};
    coords = {};
    var rTrips = rangeTrips();
    rTrips.forEach(function (t) {
      var a = CITY_LL[t.route_from], b = CITY_LL[t.route_to];
      if (!a || !b) return;
      var c = routeColor[t.status] || '#1E3ABA';
      var selesai = t.status === 'delivered';
      var tSt = TRIP_STATUS[t.status] || {};
      L.polyline([a, b], { color: c, weight: 2.5, opacity: selesai ? 0.45 : 0.6, dashArray: '6,7' }).addTo(layer)
        .bindTooltip(t.code + ' · ' + t.plate + ' · ' + t.route_from + ' → ' + t.route_to + ' · ' + (tSt.label || t.status) + ' · ' + String(t.depart).replace('T', ' '));
      L.circleMarker(b, { radius: 4, color: c, weight: 2, fill: false }).addTo(layer);
    });

    if (st.geofence) {
      var zoom0 = map && map.getZoom ? map.getZoom() : 5;
      st.sites.forEach(function (site) {
        if (site.lat == null || site.lon == null) return;
        if (!site.geofence || !site.geofence_radius_m) return;
        var ll = [Number(site.lat), Number(site.lon)];
        var r = Number(site.geofence_radius_m);
        L.circleMarker(ll, { radius: 5, color: '#1E3ABA', weight: 2, fillColor: '#1E3ABA', fillOpacity: 0.9 })
          .addTo(layer).bindTooltip(site.name + ' · geofence ' + r + ' m', { direction: 'top', offset: [0, -6] });
        if (meterToPx(ll[0], r, zoom0) >= CUKUP_BESAR_PX) {
          L.circle(ll, { radius: r, color: '#1E3ABA', weight: 1.5, opacity: 0.7, fillColor: '#1E3ABA', fillOpacity: 0.08, dashArray: '5,5' }).addTo(layer);
        }
      });
    }

    var plates = {};
    activeTrips().forEach(function (t) { plates[t.plate] = true; });
    st.vehicles.forEach(function (v, i) {
      var base = CITY_LL[v.city] || [-2.4, 118];
      var ll = [base[0] + jitter(i, 1), base[1] + jitter(i, 4)];
      coords[v.id] = ll;
      var color = statusColor[v.status];
      var anom = isAnomaly(v, plates);
      var html =
        '<div style="position:relative;width:16px;height:16px;">' +
        (anom ? '<div style="position:absolute;left:-6px;top:-6px;width:28px;height:28px;border:2px dashed #F59E0B;border-radius:50%;box-sizing:border-box;"></div>' : '') +
        '<div style="position:absolute;inset:0;border-radius:50%;background:' + color + ';box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.5);' + (v.status === 'offline' ? 'opacity:.6;' : '') + '"></div>' +
        '<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font-size:8px;font-weight:800;line-height:1;">' + (statusSym[v.status] || '') + '</div>' +
        (anom ? '<div style="position:absolute;left:13px;top:-13px;color:#B45309;font-weight:800;font-size:12px;">⚠</div>'
          : (v.dtc ? '<div style="position:absolute;left:12px;top:-11px;color:#B45309;font-weight:800;font-size:11px;">⚠</div>' : '')) +
        '</div>';
      var m = L.marker(ll, { icon: L.divIcon({ html: html, className: 'veh-div', iconSize: [16, 16], iconAnchor: [8, 8] }), riseOnHover: true }).addTo(layer);
      m.on('click', function () { selectVehicle(v.id); });
      m.bindTooltip(v.id + ' · ' + (statusLabel[v.status] || v.status) + (anom ? ' · ⚠ tanpa jadwal' : ''), { direction: 'top', offset: [0, -8] });
      markers[v.id] = m;
    });

    var keluar = [];
    if (st.geofence) {
      var zoom = map && map.getZoom ? map.getZoom() : 5;
      activeTrips().forEach(function (t) {
        (geofencesOf(t) || []).forEach(function (g) {
          var pos = coords[t.plate];
          var cek = geofenceCheck(pos, g);
          var diLuar = cek ? menyimpang(pos, g) : null;
          var belumDiArea = cek ? !cek.inside && !diLuar : false;
          var warna = diLuar ? '#DC2626' : belumDiArea ? '#64748B' : '#0D9488';
          var ket = cek == null ? 'posisi kendaraan tidak diketahui'
            : diLuar ? 'kendaraan MENYIMPANG dari koridor'
            : belumDiArea ? 'kendaraan belum / tidak di area' : 'kendaraan di dalam area';
          if (isCorridor(g)) {
            var path = (g.path || []).map(function (p) { return [Number(p[0]), Number(p[1])]; });
            if (path.length < 2) return;
            var tip = t.code + ' · ' + t.plate + ' · ' + (g.label || 'koridor rute') + ' · lebar ' + fmtMeter(g.width_m) + ' · ' + ket;
            var px = meterToPx(path[0][0], Number(g.width_m), zoom);
            if (px >= 3) {
              L.polyline(path, { color: warna, weight: px, opacity: diLuar ? 0.2 : 0.16, lineCap: 'round', lineJoin: 'round' }).addTo(layer).bindTooltip(tip);
            }
            L.polyline(path, { color: warna, weight: 2, opacity: 0.85 }).addTo(layer).bindTooltip(tip);
            if (diLuar && pos) {
              keluar.push({ code: t.code, plate: t.plate, label: g.label });
              L.polyline([pos, path[0]], { color: '#DC2626', weight: 1.2, opacity: 0.5, dashArray: '3,5' }).addTo(layer);
            }
            return;
          }
          if (g.lat == null || !g.radius_m) return;
          var c2 = [Number(g.lat), Number(g.lon)];
          var r2 = Number(g.radius_m);
          var tip2 = t.code + ' · ' + t.plate + ' · ' + (g.label || 'geofence trip') + ' · ' + fmtMeter(r2) + ' · ' + ket;
          L.circleMarker(c2, { radius: 4, color: warna, weight: 2, fillColor: '#fff', fillOpacity: 1 })
            .addTo(layer).bindTooltip(tip2, { direction: 'top', offset: [0, -6] });
          if (meterToPx(c2[0], r2, zoom) >= CUKUP_BESAR_PX) {
            L.circle(c2, { radius: r2, color: warna, weight: 1.5, opacity: 0.85, fillColor: warna, fillOpacity: diLuar ? 0.1 : 0.07 }).addTo(layer).bindTooltip(tip2);
          }
          if (diLuar && pos) {
            keluar.push({ code: t.code, plate: t.plate, label: g.label });
            L.polyline([pos, c2], { color: '#DC2626', weight: 1.2, opacity: 0.5, dashArray: '3,5' }).addTo(layer);
          }
        });
      });
    }
    st.luarArea = keluar;
  }

  function selectVehicle(id) {
    var changed = st.selected !== id;
    st.selected = id;
    if (changed) st.panel = null;
    renderDetail();
    renderList();
    if (map && st.selected && coords[st.selected]) {
      map.flyTo(coords[st.selected], Math.max(map.getZoom(), 8), { duration: 0.6 });
      if (markers[st.selected]) { try { markers[st.selected].openTooltip(); } catch (e) { /* no tooltip */ } }
    }
  }

  function renderAll() {
    renderHeaderBits();
    renderDetail();
    renderList();
    renderBottom();
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'preset-date') {
      var key = t.getAttribute('data-preset');
      for (var i = 0; i < PRESET_TGL.length; i++) {
        if (PRESET_TGL[i].key === key) {
          var rg = PRESET_TGL[i].range();
          st.dateFrom = rg[0]; st.dateTo = rg[1];
          break;
        }
      }
      var f = el.querySelector('[data-date-from]'); if (f) f.value = st.dateFrom;
      var tt = el.querySelector('[data-date-to]'); if (tt) tt.value = st.dateTo;
      drawLayer(); renderAll();
      return;
    }
    if (a === 'toggle-panel') {
      var p = t.getAttribute('data-panel');
      st.panel = st.panel === p ? null : p;
      renderDetail();
      return;
    }
    if (a === 'select-vehicle') {
      var id = t.getAttribute('data-vehicle');
      selectVehicle(st.selected === id ? null : id);
      return;
    }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="select-vehicle"]') : null;
    if (!t) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    var id = t.getAttribute('data-vehicle');
    selectVehicle(st.selected === id ? null : id);
  }
  function onChange(e) {
    if (st.disposed) return;
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-geofence-toggle')) {
      st.geofence = !!t.checked;
      drawLayer(); renderAll();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-date-from')) {
      if (t.value) { st.dateFrom = t.value; drawLayer(); renderAll(); }
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-date-to')) {
      if (t.value) { st.dateTo = t.value; drawLayer(); renderAll(); }
    }
  }
  function onMouseover(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="select-vehicle"]') : null;
    if (t && st.selected !== t.getAttribute('data-vehicle')) t.style.background = 'var(--bg-elevated)';
  }
  function onMouseout(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="select-vehicle"]') : null;
    if (t && st.selected !== t.getAttribute('data-vehicle')) {
      var plates = {};
      var tbp = tripByPlateMap();
      var id = t.getAttribute('data-vehicle');
      var veh = null;
      st.vehicles.forEach(function (v) { if (v.id === id) veh = v; });
      activeTrips().forEach(function (tr) { plates[tr.plate] = true; });
      t.style.background = veh && isAnomaly(veh, plates) ? 'var(--warn-dim)' : 'transparent';
      void tbp;
    }
  }

  renderShell();
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('change', onChange);
  el.addEventListener('mouseover', onMouseover);
  el.addEventListener('mouseout', onMouseout);
  clockTimer = setInterval(function () {
    if (st.disposed) return;
    st.ts = new Date();
    var c = el.querySelector('[data-map-clock]');
    if (c) c.textContent = st.ts.toLocaleTimeString('id-ID') + ' WIB';
  }, 1000);

  // Map init (once, after shell is in the DOM).
  if (L) {
    var node = el.querySelector('[data-fleetmap]');
    if (node) {
      map = L.map(node, { center: [-2.4, 118], zoom: 5, zoomControl: false, preferCanvas: true });
      L.control.zoom({ position: 'topright' }).addTo(map);
      if (OT && OT.offlineTileLayer) OT.offlineTileLayer(L, { maxZoom: 18 }).addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on('zoomend', function () { if (!st.disposed) { drawLayer(); renderHeaderBits(); } });
      sizeTimer = setTimeout(function () { if (map && !st.disposed) map.invalidateSize(); }, 150);
    }
  }

  st.trips = loadTrips(tenantId) || [];
  Promise.all([
    API.getSeries(tenantId, 'fleet.telemetry'),
    API.getSeries(tenantId, 'fleet.alerts'),
    API.Sites.list(tenantId).catch(function () { return []; }),
  ]).then(function (res) {
    if (st.disposed) return;
    var siteRows = res[2] || [];
    st.sites = siteRows.filter(function (x) { return x.active !== false; });
    st.vehicles = res[0] || [];
    st.fuelEvents = res[1] || [];
    drawLayer();
    renderAll();
  }).catch(function () {
    if (st.disposed) return;
    drawLayer();
    renderAll();
  });
  drawLayer();
  renderAll();

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('change', onChange);
    el.removeEventListener('mouseover', onMouseover);
    el.removeEventListener('mouseout', onMouseout);
    if (clockTimer) clearInterval(clockTimer);
    if (sizeTimer) clearTimeout(sizeTimer);
    if (map) { try { map.remove(); } catch (e) { /* gone */ } map = null; layer = null; markers = {}; }
  };
});
