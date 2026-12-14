// Cold-Chain Monitoring — port of HEAD:src/screens/FleetColdchain.jsx.
// Libs: lib/api.js (Vehicles), lib/trips.js (loadTrips), lib/coldchain.js.
App.page('fleet-coldchain', async function (el, ctx) {
  var h = App.h;
  var API = null, TRIPS = null, CC = null;
  try {
    API = await App.lib('lib/api.js'); TRIPS = await App.lib('lib/trips.js'); CC = await App.lib('lib/coldchain.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;

  var st = {
    disposed: false,
    cmps: [], excs: [], vehicles: [], trips: [],
    sel: null, filter: 'all',
    closing: null, note: '',
    stopping: null, stopNote: '', preErr: null,
    preTick: 0,
  };
  var tickTimer = null;
  var drawerCtl = null, modalCtl = null, stopCtl = null;
  var chartDestroys = [];

  function plateOf(code) {
    var hit = null;
    st.vehicles.forEach(function (v) { if (v.code === code) hit = v; });
    return hit && hit.plate ? hit.plate : code;
  }
  function tripOf(cmp) {
    var plate = plateOf(cmp.vehicle);
    var list = st.trips.filter(function (t) {
      return t.plate === plate && t.status !== 'delivered' && t.status !== 'cancelled' && t.depart;
    }).sort(function (a, b) { return String(a.depart).localeCompare(String(b.depart)); });
    return list[0] || null;
  }
  function reload() {
    st.cmps = CC.loadCompartments(tenantId) || [];
    st.excs = CC.loadExcursions(tenantId) || [];
    st.trips = TRIPS.loadTrips(tenantId) || [];
  }
  function destroyCharts() {
    chartDestroys.forEach(function (d) { try { d(); } catch (e) { /* gone */ } });
    chartDestroys = [];
  }

  function renderOngoing() {
    var node = el.querySelector('[data-ongoing]');
    if (!node) return;
    var openExcs = st.excs.filter(function (e) { return e.status === 'open'; });
    node.innerHTML = openExcs.length > 0 ? String(h`<div class="card p-[15px] gap-0 mb-4" style="padding:0;overflow:hidden;border-color:rgba(255,45,85,.3)">
      <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);background:var(--down-dim);display:flex;align-items:center;gap:8px">
        ${App.icon('AlertTriangle', 14, { style: 'color:var(--down)' })}
        <span style="font-size:12.5px;font-weight:600;color:var(--down)">${openExcs.length} excursion belum ditindak</span>
      </div>
      ${openExcs.map(function (e) {
        var c = null;
        st.cmps.forEach(function (x) { if (x.code === e.compartment) c = x; });
        return h`<div style="padding:11px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:12px">
          <div style="flex:1;min-width:0">
            <div style="font-size:12.5px;color:var(--text-100)">${plateOf(e.vehicle)} · ${c ? c.name : e.compartment}</div>
            <div style="font-size:11px;color:var(--text-300);margin-top:2px">Sejak <span class="mono">${e.start}</span> · ${e.duration_min} menit · puncak <span class="mono">${e.peak}°C</span> (batas ${e.limit}°C) · ${e.cause}</div>
          </div>
          <button type="button" class="btn-sm-outline" style="flex-shrink:0" data-action="open-close" data-id="${e.id}">${App.icon('CheckCircle', 12)} Tindak</button>
        </div>`;
      })}
    </div>`) : '';
  }

  function renderTable() {
    var node = el.querySelector('[data-cmp-table]');
    if (!node) return;
    var shown = st.cmps.filter(function (c) {
      if (st.filter === 'all') return true;
      if (st.filter === 'issue') return ['excursion', 'warn', 'stale', 'unlinked'].indexOf(CC.statusOf(c)) >= 0;
      return CC.statusOf(c) === st.filter;
    });
    node.innerHTML = String(h`<table class="table dtable">
      <thead><tr><th>Status</th><th>Kendaraan</th><th>Zona</th><th>Setpoint</th><th>Suhu</th><th>Rentang</th><th>Pintu</th><th>Sensor</th><th>Aksi</th></tr></thead>
      <tbody>
        ${shown.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada kompartemen pada filter ini</td></tr>` : ''}
        ${shown.map(function (c) {
          var s = CC.statusOf(c);
          var meta = CC.CMP_STATUS[s] || { label: s, badge: '' };
          var dev = CC.deviationOf(c);
          var issue = CC.sensorIssue(c);
          var tempColor = s === 'excursion' ? 'var(--down)' : s === 'warn' ? 'var(--warn)' : (s === 'stale' || s === 'unlinked' ? 'var(--text-300)' : 'var(--up)');
          var plate = plateOf(c.vehicle);
          return h`<tr data-action="open-detail" data-code="${c.code}" tabindex="0" aria-label="Detail ${c.name}" style="cursor:pointer">
            <td>${meta.badge ? h`<span class="badge ${meta.badge}">${meta.label}</span>` : h`<span style="font-size:11px;color:var(--text-300)">${meta.label}</span>`}</td>
            <td>
              <div style="display:flex;align-items:center;gap:5px">
                ${App.icon('Truck', 11, { style: 'color:var(--text-300);flex-shrink:0' })}
                <button type="button" class="btn-sm-ghost" style="padding:0;font-size:12px;color:var(--cyan)" title="Buka ${plate} di Fleet Registry" data-action="goto-vehicle" data-code="${c.vehicle}">${plate}</button>
              </div>
              <div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px">${c.code} · ${c.name}</div>
            </td>
            <td><span class="badge badge-cyan">${(CC.ZONE_PRESETS[c.zone] && CC.ZONE_PRESETS[c.zone].label) || c.zone}</span></td>
            <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${c.setpoint}°C</td>
            <td>
              <div style="font-family:var(--font-mono);font-size:13px;font-weight:600;color:${tempColor}">${c.temp == null ? 'N/A' : c.temp + '°C'}</div>
              ${dev > 0 ? h`<div style="font-size:10px;color:var(--down)">+${dev}°C dari batas</div>` : ''}
            </td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.min}…${c.max}°C</td>
            <td>${c.door == null ? h`<span style="font-size:11.5px;color:var(--text-300)" title="Tidak ada sensor pintu">N/A</span>`
              : c.door === 'open' ? h`<span style="display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--warn)">${App.icon('DoorOpen', 12)} Terbuka</span>`
              : h`<span style="display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--text-300)">${App.icon('DoorClosed', 12)} Tertutup</span>`}</td>
            <td>${issue ? h`<span style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--warn)">${App.icon('BatteryLow', 12)} ${issue}</span>`
              : (c.battery == null || c.rssi == null) ? h`<span style="font-size:11px;color:var(--text-300)" title="Belum ada perangkat yang mengukur">N/A</span>`
              : h`<span style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--text-300)">${App.icon('Wifi', 12)} ${c.battery}% · ${c.rssi} dBm</span>`}</td>
            <td><button type="button" class="btn-sm-outline" data-action="open-detail" data-code="${c.code}">Detail ${App.icon('ChevronRight', 11)}</button></td>
          </tr>`;
        })}
      </tbody>
    </table>`);
  }

  function renderFilters() {
    var node = el.querySelector('[data-cmp-filters]');
    if (!node) return;
    var opts = [['all', 'Semua'], ['issue', 'Perlu perhatian'], ['ok', 'Dalam batas'], ['excursion', 'Excursion'], ['stale', 'Sensor diam'], ['unlinked', 'Belum ada data'], ['off', 'Nonaktif']];
    node.innerHTML = String(h`${opts.map(function (o) {
      return h`<button type="button" class="${st.filter === o[0] ? 'btn-sm-outline' : 'btn-sm-ghost'}" data-action="set-filter" data-filter="${o[0]}" aria-pressed="${st.filter === o[0] ? 'true' : 'false'}">${o[1]}</button>`;
    })}`);
  }

  function precoolSection(sel) {
    var raw = CC.activePrecoolOf(tenantId, sel.code);
    var sesi = raw ? CC.advancePrecool(tenantId, raw, sel) : CC.lastPrecoolOf(tenantId, sel.code);
    var berjalan = !!(sesi && CC.PRECOOL_ENDED.indexOf(sesi.status) < 0);
    var pr = sesi ? CC.precoolProgress(sesi, sel) : null;
    var meta = sesi ? CC.PRECOOL_SESSION[sesi.status] : null;
    var trip = tripOf(sel);
    var alasanMati = !sel.active ? 'kompartemen sedang nonaktif'
      : !sel.sensor_mac ? 'sensor belum terpasang — sesi tidak akan bisa dinilai' : null;
    var detail = '';
    if (sesi) {
      var line1 = '';
      if (sesi.status === 'cooling') line1 = 'Berjalan ' + pr.elapsed + ' mnt · ' + sel.temp + '°C menuju ' + sesi.setpoint + '°C' + (pr.eta != null ? ' · perkiraan capai target ' + pr.eta + ' mnt lagi' : '');
      else if (sesi.status === 'reached') line1 = 'Target tercapai ' + String(sesi.reached_at).slice(11, 16) + ' · stabil ' + pr.stable + ' dari ' + pr.required + ' mnt' + (pr.sisa > 0 ? ' · sisa ' + pr.sisa + ' mnt' : '');
      else if (sesi.status === 'done') line1 = 'Selesai ' + String(sesi.done_at).slice(11, 16) + ' · total ' + pr.elapsed + ' mnt · stabil ' + pr.required + ' mnt';
      else if (sesi.status === 'failed' || sesi.status === 'stopped') line1 = sesi.end_reason + ' · berjalan ' + pr.elapsed + ' mnt';
      detail = '<div style="font-size:11.5px;color:var(--text-100);font-family:var(--font-mono);line-height:1.6">' + line1 + '</div>' +
        '<div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.55">' +
        'Mulai ' + String(sesi.started_at).slice(0, 16).replace('T', ' ') + ' · ' + sesi.start_source +
        (sesi.start_temp != null ? ' · suhu saat mulai ' + sesi.start_temp + '°C' : '') + '<br>' +
        'Ambang stabilisasi ' + sesi.required_min + ' mnt · rentang ' + sesi.min + '…' + sesi.max + '°C' +
        (trip ? '<br>Trip ' + trip.route_from + ' → ' + trip.route_to + ' · berangkat ' + String(trip.depart).replace('T', ' ') : '') + '</div>';
    } else {
      detail = '<div style="font-size:11.5px;color:var(--text-300);line-height:1.6">Belum ada sesi pre-cooling. Suhu kini ' +
        (sel.temp == null ? 'N/A' : sel.temp + '°C') + ', target ' + sel.setpoint + '°C, ambang stabilisasi ' + (sel.precool_min != null ? sel.precool_min : 0) + ' mnt.</div>';
    }
    var btn = berjalan
      ? '<button type="button" class="btn-sm-outline" data-action="open-stop">Hentikan</button>'
      : '<button type="button" class="btn-sm-primary" data-action="start-precool"' + (alasanMati ? ' disabled title="' + alasanMati + '"' : '') + '>' + (sesi ? 'Mulai Ulang' : 'Mulai Pre-cooling') + '</button>';
    var metaHtml = meta ? (meta.badge ? '<span class="badge ' + meta.badge + '">' + meta.label + '</span>' : '<span style="font-size:11px;color:var(--text-300)">' + meta.label + '</span>') : '';
    return h`<div style="padding:12px 0 2px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:12px;color:var(--text-300);flex:1">Pre-cooling</span>
        ${App.raw(metaHtml)}
      </div>
      ${App.raw(detail)}
      ${st.preErr ? h`<div style="font-size:11px;color:var(--down);margin-top:6px">${st.preErr}</div>` : ''}
      <div style="margin-top:9px">
        ${App.raw(btn)}
        ${alasanMati ? h`<span style="font-size:10.5px;color:var(--text-300);margin-left:8px">${alasanMati}</span>` : ''}
      </div>
    </div>`;
  }

  function openDetail(cmp) {
    closeDetail();
    st.sel = cmp;
    var data = CC.tempSeries(cmp);
    var riwayat = st.excs.filter(function (e) { return e.compartment === cmp.code; });
    var title = String(h`<h2 class="so-title">${cmp.name}</h2><div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${cmp.code} · ${plateOf(cmp.vehicle)} · ${(CC.ZONE_PRESETS[cmp.zone] && CC.ZONE_PRESETS[cmp.zone].label) || ''}</div>`);
    var body = h`<div>
      <div style="display:flex;gap:10px;marginBottom:16px;margin-bottom:16px">
        ${[
          ['Suhu kini', cmp.temp == null ? 'N/A' : cmp.temp + '°C'],
          ['Setpoint', cmp.setpoint + '°C'],
          ['Rentang', cmp.min + '…' + cmp.max + '°C'],
          ['Toleransi', cmp.tolerance_min + ' mnt'],
        ].map(function (k) {
          return h`<div style="flex:1;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
            <div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em">${k[0]}</div>
            <div style="font-size:12.5px;color:var(--text-100);font-family:var(--font-mono);margin-top:3px">${k[1]}</div>
          </div>`;
        })}
      </div>
      <div style="margin-bottom:8px;font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Suhu 24 Jam Terakhir</div>
      <div class="card p-[15px] gap-0" style="padding:12px 8px 4px;margin-bottom:18px">
        <div data-cc-tempchart style="height:200px"></div>
      </div>
      <div style="margin-bottom:10px;font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Riwayat Excursion (${riwayat.length})</div>
      ${riwayat.length === 0 ? h`<div style="font-size:12px;color:var(--text-300);padding:6px 0">Belum pernah keluar batas.</div>` : ''}
      ${riwayat.map(function (e) {
        return h`<div style="padding:10px 12px;margin-bottom:8px;background:var(--bg-overlay);border:1px solid ${e.status === 'open' ? 'rgba(255,45,85,.3)' : 'var(--border-dim)'};border-radius:var(--radius)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="badge ${e.status === 'open' ? 'badge-critical' : 'badge-up'}" style="font-size:9.5px">${e.status === 'open' ? 'Belum ditindak' : 'Selesai'}</span>
            <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${e.start}</span>
            <span style="flex:1"></span>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${e.duration_min} mnt · puncak ${e.peak}°C</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-200)">${e.cause}</div>
          ${e.action ? h`<div style="font-size:11px;color:var(--text-300);margin-top:5px;line-height:1.55;padding-top:5px;border-top:1px solid var(--border-dim)"><b>Tindakan:</b> ${e.action} — <i>${e.actor}</i></div>` : ''}
          ${e.status === 'open' ? h`<button type="button" class="btn-sm-outline" style="margin-top:8px" data-action="open-close" data-id="${e.id}">${App.icon('CheckCircle', 12)} Tindak</button>` : ''}
        </div>`;
      })}
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border-dim);display:flex;flex-direction:column">
        ${[
          ['Baterai', cmp.battery + '%'],
          ['Sinyal', cmp.rssi + ' dBm'],
          ['Data terakhir', cmp.last_seen ? cmp.last_seen + ' menit lalu' : 'baru saja'],
          ['Kelembapan', cmp.humidity + '%RH'],
        ].map(function (row) {
          return h`<div style="display:flex;justify-content:space-between;gap:16px;padding:8px 0;border-bottom:1px solid var(--border-dim)">
            <span style="font-size:12px;color:var(--text-300)">${row[0]}</span>
            <span style="font-size:12px;color:var(--text-100);font-family:var(--font-mono)">${row[1]}</span>
          </div>`;
        })}
        <div data-cc-precool></div>
      </div>
    </div>`;
    drawerCtl = App.ui.drawer.open({
      title: App.raw(title + ''), ariaLabel: 'Detail kompartemen',
      body: body, footer: null, width: 640,
    });
    var pre = drawerCtl.el.querySelector('[data-cc-precool]');
    if (pre) pre.appendChild(document.createTextNode('')); // placeholder, replaced below
    // precool block needs the tirggered re-render on tick: innerHTML via h.
    if (pre) pre.innerHTML = String(precoolSection(cmp));
    var chartNode = drawerCtl.el.querySelector('[data-cc-tempchart]');
    if (chartNode) {
      App.ui.chart(chartNode, {
        series: [{ name: 'Suhu', type: 'area', data: data.map(function (d) { return d.suhu; }) }],
        chart: { height: 200, type: 'area', toolbar: { show: false } },
        xaxis: { categories: data.map(function (d) { return d.jam; }), labels: { style: { fontSize: '9px' } }, tickAmount: 3 },
        yaxis: [{ labels: { formatter: function (v) { return v + '°'; }, style: { fontSize: '10px' } } }],
        stroke: { curve: 'smooth', width: 2 },
        colors: ['var(--cyan)'],
        fill: { type: 'solid', opacity: 0.16 },
        grid: { strokeDashArray: 3, borderColor: 'var(--border-dim)' },
        annotations: { yaxis: [
          { y: cmp.max, borderColor: 'var(--down)', strokeDashArray: 4, label: { text: 'max ' + cmp.max + '°', style: { color: 'var(--down)', fontSize: '9px' } } },
          { y: cmp.min, borderColor: 'var(--down)', strokeDashArray: 4, label: { text: 'min ' + cmp.min + '°', style: { color: 'var(--down)', fontSize: '9px' } } },
          { y: cmp.setpoint, borderColor: 'var(--cyan)', strokeDashArray: 2 },
        ]},
        tooltip: { theme: 'dark' },
      }).then(function (d) { if (d) chartDestroys.push(d); }).catch(function () { /* chart wrapper handles */ });
    }
  }
  function closeDetail() {
    destroyCharts();
    if (drawerCtl) { try { drawerCtl.close(); } catch (e) { /* gone */ } drawerCtl = null; }
    st.sel = null;
  }
  function refreshPrecool() {
    if (!drawerCtl || !st.sel) return;
    var pre = drawerCtl.el.querySelector('[data-cc-precool]');
    if (pre) pre.innerHTML = String(precoolSection(st.sel));
  }

  function openClose(e) {
    closeStopModal(false);
    closeCloseModal();
    st.closing = e; st.note = '';
    var body = h`<div>
      <div style="padding:10px 12px;background:var(--down-dim);border-radius:var(--radius);font-size:11.5px;color:var(--text-200);margin-bottom:14px;line-height:1.55">
        Suhu mencapai <b>${e.peak}°C</b> (batas ${e.limit}°C) selama <b>${e.duration_min} menit</b>. Penyebab tercatat: ${e.cause}.
      </div>
      <label style="display:flex;flex-direction:column;gap:6px">
        <span style="font-size:12px;color:var(--text-300)">Tindakan yang diambil <span style="color:var(--down)">*</span></span>
        <textarea class="textarea" rows="4" data-close-note placeholder="cth. Kargo diperiksa, mutu masih layak. Pintu ditutup dan reefer di-restart." style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:9px 11px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box;resize:vertical;font-family:inherit"></textarea>
      </label>
      <div style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.55">
        Catatan ini menjadi bukti kepatuhan yang dilampirkan ke pelanggan bila kejadian ini ditanyakan. Excursion tidak dapat ditutup tanpa catatan.
      </div>
    </div>`;
    modalCtl = App.ui.modal.open({
      title: 'Tindak Excursion',
      sub: h`${plateOf(e.vehicle)} · ${e.compartment} · sejak <span class="mono">${e.start}</span>`,
      body: body, width: 520,
      footer: h`<button type="button" class="btn-sm-outline" data-cc-cancel-close>Batal</button>
        <button type="button" class="btn-sm-primary" data-cc-submit-close disabled>${App.icon('CheckCircle', 13)} Simpan &amp; Tutup</button>`,
    });
    var subBtn = drawerCtl ? null : null;
    void subBtn;
    modalCtl.el.addEventListener('click', function (ev) {
      var c = ev.target.closest ? ev.target.closest('[data-cc-cancel-close]') : null;
      if (c) { closeCloseModal(); return; }
      var s = ev.target.closest ? ev.target.closest('[data-cc-submit-close]') : null;
      if (s && !s.disabled) submitClose();
    });
    var ta = modalCtl.el.querySelector('[data-close-note]');
    if (ta) ta.addEventListener('input', function () {
      st.note = ta.value;
      var sb = modalCtl.el.querySelector('[data-cc-submit-close]');
      if (sb) sb.disabled = !st.note.trim();
    });
  }
  function submitClose() {
    if (!st.closing || !st.note.trim()) return;
    st.excs = CC.closeExcursion(tenantId, st.closing.id, st.note.trim(), 'Rudi Hartono');
    closeCloseModal();
    renderOngoing();
    if (st.sel) openDetail(st.sel);
  }
  function closeCloseModal() {
    if (modalCtl) { try { modalCtl.close(); } catch (e) { /* gone */ } modalCtl = null; }
    st.closing = null; st.note = '';
  }

  function openStop() {
    if (!st.sel) return;
    var raw = CC.activePrecoolOf(tenantId, st.sel.code);
    if (!raw) return;
    var sesi = CC.advancePrecool(tenantId, raw, st.sel);
    closeStopModal();
    st.stopping = sesi; st.stopNote = ''; st.preErr = null;
    var elapsed = 0;
    try { elapsed = CC.precoolProgress(sesi, st.sel).elapsed; } catch (e) { elapsed = 0; }
    var body = h`<div>
      <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Alasan *</div>
      <textarea class="textarea" rows="3" data-stop-note placeholder="mis. muatan dibatalkan, unit pendingin bermasalah" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box;resize:vertical"></textarea>
      ${st.preErr ? h`<div style="font-size:11px;color:var(--down);margin-top:6px">${st.preErr}</div>` : ''}
    </div>`;
    stopCtl = App.ui.modal.open({
      title: 'Hentikan pre-cooling',
      sub: h`${st.sel.code} · berjalan ${elapsed} mnt`,
      body: body, width: 440,
      footer: h`<button type="button" class="btn-sm-outline" data-cc-cancel-stop>Batal</button>
        <button type="button" class="btn-sm-destructive" data-cc-submit-stop disabled>Hentikan</button>`,
    });
    stopCtl.el.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('[data-cc-cancel-stop]')) { closeStopModal(); return; }
      var s = ev.target.closest ? ev.target.closest('[data-cc-submit-stop]') : null;
      if (s && !s.disabled) submitStop();
    });
    var ta = stopCtl.el.querySelector('[data-stop-note]');
    if (ta) ta.addEventListener('input', function () {
      st.stopNote = ta.value;
      var sb = stopCtl.el.querySelector('[data-cc-submit-stop]');
      if (sb) sb.disabled = !st.stopNote.trim();
    });
  }
  function submitStop() {
    if (!st.stopping || !st.stopNote.trim()) return;
    try {
      CC.stopPrecool(tenantId, st.stopping.id, st.stopNote);
      closeStopModal();
      st.preTick++;
      refreshPrecool();
    } catch (e) {
      st.preErr = e.message;
      refreshPrecool();
    }
  }
  function closeStopModal() {
    if (stopCtl) { try { stopCtl.close(); } catch (e) { /* gone */ } stopCtl = null; }
    st.stopping = null; st.stopNote = '';
  }

  function renderShell() {
    var s = CC.summary(tenantId);
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Cold-Chain Monitoring</h1>
        <div class="page-sub">${s.aktif} kendaraan berpendingin aktif dari ${s.total} terdaftar · ${s.excursion > 0 ? s.excursion + ' excursion' : 'semua dalam batas'}</div>
      </div>
      <div style="display:flex;align-items:flex-start;gap:10px;background:var(--cyan-dim);border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 14px;margin-bottom:16px;font-size:12px;color:var(--text-200);line-height:1.55">
        ${App.icon('Snowflake', 15, { style: 'color:var(--cyan);flex-shrink:0;margin-top:1px' })}
        <span>Tahap ini <b>satu kendaraan satu zona suhu</b>, jadi satu baris di bawah mewakili satu kendaraan. Ambang batasnya tetap mengikuti <b>zona muatan</b>, bukan kendaraannya. <b>Excursion</b> dihitung saat suhu keluar rentang <b>lebih lama dari toleransi</b> zona, supaya bongkar-muat yang wajar tidak tercatat sebagai pelanggaran.</span>
      </div>
      <div class="g4 mb-4">
        ${[
          ['Dalam Batas', s.ok, 'c-up', 'var(--up)'],
          ['Excursion Aktif', s.openExcursions, 'c-down', 'var(--down)'],
          ['Pintu Terbuka', s.doorOpen, 'c-warn', 'var(--warn)'],
          ['Sensor Bermasalah', s.sensorIssues, 'c-cyan', 'var(--cyan)'],
        ].map(function (k) {
          return h`<div class="kpi ${k[2]}">
            <div class="kpi-label">${k[0]}</div>
            <div class="kpi-value" style="color:${k[3]}">${k[1]}</div>
            ${App.icon('Thermometer', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>
      <div data-ongoing></div>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap" data-cmp-filters></div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="overflow-x:auto">
          <div class="table-container" data-cmp-table></div>
        </div>
      </div>
    </div>`);
  }

  function onClick(e) {
    if (st.disposed) return;
    var drawerEl = drawerCtl ? drawerCtl.el : null;
    var t = e.target;
    var inDrawer = drawerEl && drawerEl.contains(t);
    if (!inDrawer) {
      var mc = t.closest ? t.closest('[data-action]') : null;
      if (mc) {
        var a = mc.getAttribute('data-action');
        if (a === 'set-filter') { st.filter = mc.getAttribute('data-filter'); renderFilters(); renderTable(); return; }
        if (a === 'open-close') {
          var id = mc.getAttribute('data-id'); var hit = null;
          st.excs.forEach(function (x) { if (x.id === id) hit = x; });
          if (hit) openClose(hit);
          return;
        }
        if (a === 'goto-vehicle') {
          e.stopPropagation();
          var code = mc.getAttribute('data-code');
          if (ctx.navigate) ctx.navigate('fleet-registry', { vehicleCode: code });
          else el.dispatchEvent(new CustomEvent('va3:navigate', { bubbles: true, detail: { navId: 'fleet-registry', params: { vehicleCode: code } } }));
          return;
        }
        if (a === 'open-detail') {
          var code2 = mc.getAttribute('data-code'); var cmp = null;
          st.cmps.forEach(function (c) { if (c.code === code2) cmp = c; });
          if (cmp) openDetail(cmp);
          return;
        }
      }
      return;
    }
    var dt = t.closest ? t.closest('[data-action]') : null;
    if (!dt) return;
    var da = dt.getAttribute('data-action');
    if (da === 'open-close') {
      var id2 = dt.getAttribute('data-id'); var hit2 = null;
      st.excs.forEach(function (x) { if (x.id === id2) hit2 = x; });
      if (hit2) openClose(hit2);
      return;
    }
    if (da === 'start-precool') {
      st.preErr = null;
      try {
        var trip = tripOf(st.sel);
        CC.startPrecool(tenantId, st.sel, { source: 'manual', tripId: trip ? trip.id : null });
        st.preTick++;
      } catch (err) { st.preErr = err.message; }
      refreshPrecool();
      return;
    }
    if (da === 'open-stop') { st.preErr = null; openStop(); }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="open-detail"]') : null;
    if (!t) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    var code = t.getAttribute('data-code'); var cmp = null;
    st.cmps.forEach(function (c) { if (c.code === code) cmp = c; });
    if (cmp) openDetail(cmp);
  }

  reload();
  renderShell();
  renderOngoing();
  renderFilters();
  renderTable();
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  tickTimer = setInterval(function () {
    if (st.disposed) return;
    st.preTick++;
    refreshPrecool();
  }, 15000);
  if (API && API.Vehicles && tenantId) {
    API.Vehicles.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.vehicles = d || [];
      renderOngoing(); renderTable();
    }).catch(function () { /* vehicles optional for plate lookup */ });
  }

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    if (tickTimer) clearInterval(tickTimer);
    destroyCharts();
    closeCloseModal();
    closeStopModal();
    closeDetail();
  };
});
