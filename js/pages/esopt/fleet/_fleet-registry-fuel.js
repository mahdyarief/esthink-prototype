// Fleet Registry helpers: fuel consumption tab (daily + realtime), compliance
// documents and the shared master-import modal. Ported from
// HEAD:src/components/FuelConsumptionTab.jsx, FuelRealtimeSection.jsx,
// ComplianceDocs.jsx and ImportMaster.jsx. Loaded by
// js/pages/esopt/fleet/fleet-registry.js via App.load (window.__fleetRegistryFuel).
// Charts via App.ui.chart (Apex); the Recharts dashed average ReferenceLine has
// no equivalent in App.ui.chart, so the daily chart omits that line (the
// average stays in the stat cards and the footnote).
window.__fleetRegistryFuel = (function () {
  var h = App.h;

  // ---- fuel series (ported from FuelConsumptionTab.jsx) ----
  var BASE_KM_PER_L = { Truk: 5.2, Pickup: 9.5, Van: 8.4, Mobil: 11.8, Motor: 35 };
  function baseKmPerL(vehicle) { var v = BASE_KM_PER_L[vehicle.type]; return v == null ? 8 : v; }
  function rng(seed) {
    var s = 0; var str = String(seed == null ? '' : seed);
    for (var i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function fuelSeries(vehicle, days, today) {
    days = days || 30; today = today || new Date();
    var r = rng(vehicle.id || vehicle.plate);
    var kmPerL = baseKmPerL(vehicle);
    var baseKm = vehicle.type === 'Truk' ? 140 : vehicle.type === 'Mobil' ? 70 : 95;
    var out = [];
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(today); d.setDate(d.getDate() - i);
      var idle = r() < 0.14;
      var km = idle ? 0 : Math.round(baseKm * (0.55 + r() * 0.9));
      var eff = kmPerL * (0.85 + r() * 0.3);
      var liter = km ? Math.round((km / eff) * 10) / 10 : 0;
      out.push({
        date: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        liter: liter, km: km,
      });
    }
    return out;
  }
  function fmtN(n, d) {
    d = d == null ? 1 : d;
    return Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d });
  }

  // ---- realtime (ported from FuelRealtimeSection.jsx) ----
  var TICK_MS = 3000, WINDOW = 40;
  var TANK_L = { Truk: 200, Pickup: 75, Van: 65, Mobil: 45, Motor: 12 };
  var IDLE_LPH = { Truk: 2.2, Pickup: 0.9, Van: 0.9, Mobil: 0.7, Motor: 0.15 };
  function clock(d) { return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function makeReading(vehicle, prevSpeed, at) {
    var body = vehicle.body_type;
    var idleLph = IDLE_LPH[body] == null ? 0.9 : IDLE_LPH[body];
    if (vehicle.status === 'moving') {
      var speed = Math.max(8, Math.min(90, prevSpeed + (Math.random() - 0.5) * 14));
      var lph = speed / baseKmPerL(vehicle) + idleLph * 0.4;
      return { t: at.getTime(), label: clock(at), speed: Math.round(speed), lph: Math.round(lph * 10) / 10 };
    }
    var lph2 = vehicle.status === 'offline' ? 0 : idleLph * (0.85 + Math.random() * 0.3);
    return { t: at.getTime(), label: clock(at), speed: 0, lph: Math.round(lph2 * 10) / 10 };
  }
  function seedSeries(vehicle) {
    var now = Date.now() - (vehicle.status === 'offline' ? 47 * 60000 : 0);
    var out = [], speed = vehicle.speed == null ? 45 : vehicle.speed;
    for (var i = WINDOW - 1; i >= 0; i--) {
      var r = makeReading(vehicle, speed, new Date(now - i * TICK_MS));
      speed = r.speed || speed;
      out.push(r);
    }
    return out;
  }

  function kpiCard(v, l, c) {
    return h`<div style="padding:9px 10px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
      <div style="font-size:14px;font-weight:700;color:${c};font-family:var(--font-mono)">${v}</div>
      <div style="font-size:10px;color:var(--text-300);margin-top:2px">${l}</div></div>`;
  }

  // Markup for the whole fuel tab except the two chart hosts, which the caller
  // mounts after inserting this HTML (ids fleet-fuel-rt-chart / fleet-fuel-daily-chart).
  function fuelTabHtml(vehicle, rt, days) {
    if (vehicle.fuel == null) {
      return h`<div style="padding:28px 8px;text-align:center;color:var(--text-300)">
        <span style="display:inline-block;margin-bottom:8px;opacity:.6">${App.icon('Fuel', 22)}</span>
        <div style="font-size:12.5px;color:var(--text-200);font-weight:600">Belum ada data BBM</div>
        <div style="font-size:11.5px;margin-top:4px;line-height:1.6">Perangkat kendaraan ini belum mengirim bacaan BBM. Grafik muncul setelah data pertama diterima.</div>
      </div>`;
    }
    var data = fuelSeries(vehicle, days);
    var totalL = 0, totalKm = 0, hariJalan = 0;
    data.forEach(function (x) { totalL += x.liter; totalKm += x.km; if (x.km > 0) hariJalan++; });
    var rataL = hariJalan ? totalL / hariJalan : 0;
    var kmPerL = totalL ? totalKm / totalL : 0;

    var last = rt.series[rt.series.length - 1];
    var usedToday = rt.usedBefore + rt.usedLive;
    var levelL = Math.max(0, (vehicle.fuel / 100) * rt.tankL - rt.usedLive);
    var levelPct = (levelL / rt.tankL) * 100;
    var rangeKm = levelL * baseKmPerL(vehicle);
    var live = vehicle.status !== 'offline';

    return h`<div>
      <div style="margin-bottom:22px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <div style="font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Konsumsi BBM realtime</div>
          <span style="display:inline-flex;align-items:center;gap:6px;font-size:10.5px;font-weight:700;color:${live ? 'var(--up)' : 'var(--text-300)'};font-family:var(--font-mono)">
            <span style="width:7px;height:7px;border-radius:50%;background:${live ? 'var(--up)' : 'var(--text-300)'};animation:${live ? 'pulse-up 1.6s infinite' : 'none'}"></span>
            ${live ? 'LIVE' : 'TERAKHIR ' + (last && last.label ? last.label : '—')}
          </span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px">
          ${kpiCard(live ? fmtN(last ? last.lph : 0) + ' L/jam' : '—',
            vehicle.status === 'moving' ? 'Laju sekarang · ' + (last ? last.speed : 0) + ' km/j' : live ? 'Laju sekarang · idle' : 'Laju sekarang', 'var(--warn)')}
          ${kpiCard(fmtN(usedToday) + ' L', 'Terpakai hari ini', 'var(--cyan)')}
          ${kpiCard(fmtN(levelL) + ' L', 'Sisa tangki · ' + fmtN(levelPct, 0) + '% · ±' + fmtN(rangeKm, 0) + ' km', levelPct < 15 ? 'var(--down)' : 'var(--up)')}
        </div>
        <div id="fleet-fuel-rt-chart" style="height:170px;opacity:${live ? 1 : 0.55}"></div>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.6">${live
          ? 'Satu titik = laju pemakaian BBM saat bacaan diterima dari sensor BBM/CAN bus, diperbarui tiap ' + (TICK_MS / 1000) + ' detik. Saat mesin hidup tanpa bergerak, laju yang tercatat adalah pemakaian idle.'
          : 'Kendaraan offline. Grafik menampilkan bacaan terakhir yang diterima dan akan berlanjut saat perangkat terhubung kembali.'}</div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
        <div style="font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Konsumsi BBM harian</div>
        <div role="tablist" aria-label="Periode" style="display:flex;gap:4px">
          ${[[7, '7 hari'], [30, '30 hari']].map(function (p) {
            return h`<button type="button" role="tab" aria-selected="${days === p[0] ? 'true' : 'false'}" class="${days === p[0] ? 'btn-sm' : 'btn-sm-outline'}" style="padding:3px 9px;font-size:11px" data-fuel-days="${p[0]}">${p[1]}</button>`;
          })}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px">
        ${kpiCard(fmtN(totalL) + ' L', 'Total terpakai', 'var(--warn)')}
        ${kpiCard(fmtN(rataL) + ' L', 'Rata-rata / hari jalan', 'var(--cyan)')}
        ${kpiCard(fmtN(kmPerL) + ' km/L', 'Efisiensi', 'var(--up)')}
      </div>
      <div id="fleet-fuel-daily-chart" style="height:210px"></div>
      <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.6">
        Satu titik = liter BBM terpakai dalam satu hari dari sensor BBM/CAN bus. Hari tanpa perjalanan
        tercatat 0 L. Garis putus-putus = rata-rata pada hari kendaraan berjalan (${hariJalan} dari ${days} hari).
      </div>
    </div>`;
  }

  function makeRt(vehicle) {
    var today0 = fuelSeries(vehicle, 1)[0];
    var nowD = new Date();
    var hh = nowD.getHours() + nowD.getMinutes() / 60;
    var rt = {
      series: seedSeries(vehicle),
      usedLive: 0,
      usedBefore: (today0 ? today0.liter : 0) * Math.min(1, Math.max(0, (hh - 6) / 12)),
      tankL: TANK_L[vehicle.body_type == null ? '' : vehicle.body_type] == null ? 60 : TANK_L[vehicle.body_type],
      speed: 0,
    };
    var last0 = rt.series[rt.series.length - 1];
    rt.speed = (last0 && last0.speed) || 45;
    return rt;
  }

  // Mounts both charts into the hosts inside hostEl and (when live) starts the
  // 3s realtime tick. Returns { rt, cleanup }. onTick(rt), when given, is
  // called after each tick. Pass chartsOnly:true to mount charts onto an
  // existing rt without starting a second interval (used by the tick-refresh
  // path in the page, which owns the single live interval).
  function mountFuel(hostEl, vehicle, days, onTick, existingRt, chartsOnly) {
    var disposers = [];
    var timer = null, disposed = false;
    var rt = existingRt || makeRt(vehicle);
    var live = vehicle.status !== 'offline';

    function chartInto(id, type, data, key, name, color, yFmt, height) {
      var host = hostEl.querySelector('#' + id);
      if (!host) return;
      var p = App.ui.chart(host, {
        type: type, height: height, colors: [color],
        categories: data.map(function (d) { return d.label; }),
        series: [{ name: name, data: data.map(function (d) { return d[key]; }) }],
        yFormatter: yFmt,
      });
      disposers.push(p);
      if (p && p.then) p.then(function () {}).catch(function () {});
    }
    function renderRtChart() {
      chartInto('fleet-fuel-rt-chart', 'area', rt.series, 'lph', 'Laju BBM', '#f59e0b',
        function (v) { return fmtN(v, 0) + ' L/j'; }, 170);
    }
    function renderDailyChart() {
      chartInto('fleet-fuel-daily-chart', 'line', fuelSeries(vehicle, days), 'liter', 'BBM', '#f59e0b',
        function (v) { return fmtN(v, 0) + ' L'; }, 210);
    }
    renderRtChart();
    renderDailyChart();

    if (live && !chartsOnly) {
      timer = setInterval(function () {
        if (disposed) return;
        var r = makeReading(vehicle, rt.speed, new Date());
        if (r.speed) rt.speed = r.speed;
        rt.series = rt.series.slice(-(WINDOW - 1)).concat([r]);
        rt.usedLive += r.lph * (TICK_MS / 3600000);
        renderRtChart();
        if (onTick) onTick(rt);
      }, TICK_MS);
    }
    return {
      rt: rt,
      cleanup: function () {
        disposed = true;
        if (timer) clearInterval(timer);
        disposers.forEach(function (p) { try { if (p.destroy) p.destroy(); } catch (e) {} });
        disposers = [];
      },
    };
  }

  // ---- compliance documents (ported from ComplianceDocs.jsx) ----
  function expiryBadge(DOCS, iso) {
    var d = DOCS.daysToExpiry(iso);
    if (d == null) return h`<span class="badge">tanpa kedaluwarsa</span>`;
    if (d < 0) return h`<span class="badge badge-critical">Kedaluwarsa ${Math.abs(d)}h</span>`;
    if (d <= 30) return h`<span class="badge badge-warn">${d === 0 ? 'Hari ini' : d + ' hari lagi'}</span>`;
    return h`<span class="badge badge-up">Valid</span>`;
  }
  function complianceHtml(DOCS, tenantId, kind, entityId, st) {
    var docs = DOCS.docsFor(tenantId, kind, entityId) || [];
    var soon = 0;
    docs.forEach(function (d) { var x = DOCS.daysToExpiry(d.expiry); if (x != null && x <= 30) soon++; });
    var types = DOCS.DOC_TYPES[kind] || ['Lainnya'];
    return h`<div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <span class="sect-lbl">Dokumen Compliance (${docs.length})</span>
        ${soon > 0 ? h`<span class="badge badge-warn">${soon} perlu perhatian</span>` : ''}
      </div>
      <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
        <select class="select" aria-label="Jenis dokumen" data-flt-doc-type style="flex:1 1 120px">
          ${types.map(function (t) { return h`<option value="${t}"${t === st.docType ? h` selected` : ''}>${t}</option>`; })}
        </select>
        <input class="input" aria-label="Tanggal kedaluwarsa" type="date" data-flt-doc-expiry value="${st.docExpiry}" style="flex:1 1 130px" title="Kedaluwarsa (opsional)"/>
        <input type="file" data-flt-doc-file style="display:none"/>
        <button type="button" class="btn-sm-outline" data-flt-doc-pick style="display:flex;align-items:center;gap:5px;white-space:nowrap">${App.icon('Upload', 12)} Unggah File</button>
      </div>
      ${docs.length === 0
        ? h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic;padding:8px 0">Belum ada dokumen. Unggah STNK/KIR/garansi/sertifikat/kalibrasi/sanitasi di sini.</div>`
        : h`<div style="display:flex;flex-direction:column;gap:8px">${docs.map(function (d) {
            return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
              <span style="color:var(--cyan);flex-shrink:0">${App.icon('FileText', 16)}</span>
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">
                  <span style="font-size:12px;font-weight:600;color:var(--text-100)">${d.type}</span>${expiryBadge(DOCS, d.expiry)}
                </div>
                <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.name}${d.expiry ? ' · exp ' + d.expiry : ''} · diunggah ${d.uploaded}</div>
              </div>
              <button type="button" class="btn-sm-ghost" aria-label="Hapus ${d.type}" data-flt-doc-remove="${d.id}" title="Hapus dokumen" style="flex-shrink:0;color:var(--down)">${App.icon('Trash2', 13)}</button>
            </div>`;
          })}</div>`}
    </div>`;
  }
  // Mounts compliance docs into container with its own delegated listeners.
  // opts: { tenantId, kind, entityId, DOCS, cleanup registry fn }
  function mountCompliance(container, opts) {
    var st = { docType: (opts.DOCS.DOC_TYPES[opts.kind] || ['Lainnya'])[0], docExpiry: '' };
    function render() { container.innerHTML = String(complianceHtml(opts.DOCS, opts.tenantId, opts.kind, opts.entityId, st)); }
    function onClick(e) {
      var pick = e.target.closest ? e.target.closest('[data-flt-doc-pick]') : null;
      if (pick) { var fi = container.querySelector('[data-flt-doc-file]'); if (fi) fi.click(); return; }
      var rem = e.target.closest ? e.target.closest('[data-flt-doc-remove]') : null;
      if (rem) { opts.DOCS.removeDoc(opts.tenantId, opts.kind, opts.entityId, rem.getAttribute('data-flt-doc-remove')); render(); }
    }
    function onChange(e) {
      var t = e.target;
      if (t.getAttribute && t.getAttribute('data-flt-doc-file')) {
        var f = t.files && t.files[0]; t.value = '';
        if (f) {
          opts.DOCS.addDoc(opts.tenantId, opts.kind, opts.entityId, { type: st.docType, name: f.name, expiry: st.docExpiry || null });
          st.docExpiry = ''; render();
        }
        return;
      }
      if (t.getAttribute && t.getAttribute('data-flt-doc-type') === 'x') return;
      if (t.hasAttribute && t.hasAttribute('data-flt-doc-type')) st.docType = t.value;
      if (t.hasAttribute && t.hasAttribute('data-flt-doc-expiry')) st.docExpiry = t.value;
    }
    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    render();
    return function cleanup() {
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
    };
  }

  // ---- master import modal (ported from ImportMaster.jsx) ----
  function impStat(label, value, color, sub) {
    return h`<div style="background:var(--bg-overlay);border-radius:var(--radius);padding:8px 11px">
      <div style="font-size:10px;color:var(--text-300)">${label}</div>
      <div style="font-size:18px;font-weight:700;font-family:var(--font-mono);color:${color || 'var(--text-100)'}">${value}</div>
      ${sub ? h`<div style="font-size:10px;color:var(--text-300)">${sub}</div>` : ''}</div>`;
  }
  function impNotice(tone, body) {
    var c = tone === 'warn' ? 'var(--warn)' : tone === 'down' ? 'var(--down)' : 'var(--cyan)';
    return h`<div style="display:flex;gap:8px;align-items:flex-start;padding:8px 11px;margin-bottom:8px;background:var(--bg-overlay);border-left:3px solid ${c};border-radius:var(--radius)">
      <span style="color:${c};flex-shrink:0;margin-top:1px">${App.icon('AlertTriangle', 13)}</span>
      <span style="font-size:11.5px;color:var(--text-200);line-height:1.6">${body}</span></div>`;
  }
  // opts: { MI (lib/masterImport), CSV (lib/csv), defId, existingKeys, onApply(list)->Promise, onClose }
  function mountImport(container, opts) {
    var def = opts.MI.defFor(opts.defId);
    if (!def) return function () {};
    var st = { text: '', busy: false, done: null };
    function result() {
      if (!st.text.trim()) return null;
      return opts.MI.validateRows(def, opts.MI.parseCSV(st.text), opts.existingKeys || []);
    }
    function render() {
      var r = result();
      var baru = r ? r.valid.filter(function (v) { return v.mode === 'baru'; }).length : 0;
      var update = r ? r.valid.filter(function (v) { return v.mode === 'update'; }).length : 0;
      container.innerHTML = String(h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);zIndex:95;display:flex;align-items:center;justify-content:center" data-flt-imp-backdrop>
        <div role="dialog" aria-modal="true" aria-label="Import ${def.entity}"
          style="background:var(--bg-elevated);border:1px solid var(--border-base);borderRadius:12px;width:720px;max-width:95vw;maxHeight:90vh;display:flex;flexDirection:column;boxShadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px 10px;display:flex;justify-content:space-between;align-items:flex-start;flex-shrink:0">
            <div>
              <h2 style="font-size:17px;font-weight:700;color:var(--text-100);display:flex;align-items:center;gap:8px">
                <span style="color:var(--cyan)">${App.icon('FileSpreadsheet', 17)}</span> Import ${def.entity}</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${def.screen} · kunci identitas: <b style="font-family:var(--font-mono)">${def.key}</b></div>
            </div>
            <button type="button" class="btn-sm-ghost" aria-label="Tutup" data-flt-imp-close><span>${App.icon('X', 14)}</span></button>
          </div>
          <div style="padding:0 20px 16px;overflow-y:auto">
            ${st.done ? h`<div style="padding:20px 0">
                <div style="display:flex;align-items:center;gap:9px;font-size:14px;color:var(--up);margin-bottom:8px">
                  <span>${App.icon('CheckCircle2', 18)}</span> ${st.done.applied} baris diterapkan.</div>
                ${st.done.rejected > 0 ? h`<div style="font-size:12px;color:var(--text-300);line-height:1.6">${st.done.rejected} baris ditolak dan tidak ikut masuk. Unduh berkas penolakan, perbaiki, lalu unggah ulang — baris yang sudah berhasil tidak akan terduplikasi karena dikunci oleh <b>${def.key}</b>.</div>` : ''}
              </div>`
            : h`<div>
                <div style="background:var(--bg-overlay);border-radius:var(--radius);padding:10px 12px;margin-bottom:12px">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
                    <span style="font-size:11px;font-weight:700;color:var(--text-200);letter-spacing:.05em">KOLOM BERKAS</span>
                    <button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-flt-imp-tpl><span>${App.icon('Download', 12)}</span> Unduh template</button>
                  </div>
                  <div class="table-container"><table class="table dtable" style="background:transparent">
                    <thead><tr><th style="font-size:10px">Kolom</th><th style="font-size:10px;width:60px">Wajib</th><th style="font-size:10px">Keterangan</th></tr></thead>
                    <tbody>${def.columns.map(function (c) {
                      return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${c.k}</td>
                        <td>${c.req ? h`<span class="badge badge-critical" style="font-size:9px">WAJIB</span>` : h`<span style="font-size:10.5px;color:var(--text-300)">opsional</span>`}</td>
                        <td style="font-size:11px;color:var(--text-300)">${c.hint}</td></tr>`;
                    })}</tbody></table></div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
                  <button type="button" class="btn-sm-outline" data-flt-imp-pick>${App.icon('Upload', 13)} Pilih berkas .csv</button>
                  <input type="file" accept=".csv,text/csv" data-flt-imp-file style="display:none"/>
                  <span style="font-size:11px;color:var(--text-300)">atau tempel isinya di bawah</span>
                </div>
                <textarea class="textarea" data-flt-imp-text placeholder="${def.columns.map(function (c) { return c.k; }).join(',') + '\n' + def.columns.map(function (c) { return c.ex || ''; }).join(',')}" style="min-height:110px;font-family:var(--font-mono);font-size:11px;line-height:1.6">${st.text}</textarea>
                ${r ? h`<div style="margin-top:12px">
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">
                    ${impStat('Baris terbaca', r.valid.length + r.rejected.length)}
                    ${impStat('Valid', r.valid.length, 'var(--up)', r.valid.length ? baru + ' baru · ' + update + ' perbarui' : '')}
                    ${impStat('Ditolak', r.rejected.length || '—', r.rejected.length ? 'var(--down)' : '')}
                  </div>
                  ${r.unknownCols && r.unknownCols.length ? impNotice('warn', h`Kolom tidak dikenal diabaikan: <b>${r.unknownCols.join(', ')}</b>.`) : ''}
                  ${update > 0 ? impNotice('info', h`${update} baris memakai <b>${def.key}</b> yang sudah terdaftar — data lamanya akan diperbarui, bukan ditambahkan sebagai entri baru.`) : ''}
                  ${r.rejected.length ? h`<div style="margin-top:8px">
                      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                        <span style="font-size:11px;font-weight:700;color:var(--down)">BARIS DITOLAK</span>
                        <button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-flt-imp-rej><span>${App.icon('Download', 12)}</span> Unduh baris tertolak</button>
                      </div>
                      <div style="max-height:150px;overflow-y:auto"><div class="table-container"><table class="table dtable" style="background:transparent">
                        <thead><tr><th style="font-size:10px;width:55px">Baris</th><th style="font-size:10px">Alasan</th></tr></thead>
                        <tbody>${r.rejected.slice(0, 20).map(function (x) {
                          return h`<tr><td style="font-family:var(--font-mono);font-size:11px">${x.line}</td><td style="font-size:11px;color:var(--down)">${x.reason}</td></tr>`;
                        })}</tbody></table></div></div>
                    </div>` : ''}
                </div>` : ''}
              </div>`}
          </div>
          <div style="padding:12px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px;flex-shrink:0">
            <button type="button" class="btn-sm-outline" data-flt-imp-close>${st.done ? 'Tutup' : 'Batal'}</button>
            ${!st.done ? h`<button type="button" class="btn-sm" data-flt-imp-apply${(st.busy || !r || !r.valid.length) ? ' disabled' : ''}><span>${App.icon('CheckCircle2', 13)}</span> ${st.busy ? 'Menerapkan…' : 'Terapkan ' + (r ? r.valid.length : 0) + ' baris'}</button>` : ''}
          </div>
        </div></div>`);
    }
    function onClick(e) {
      var t = e.target;
      var closeEl = t.closest ? t.closest('[data-flt-imp-close]') : null;
      if (closeEl) { opts.onClose(); return; }
      var bd = t.closest ? t.closest('[data-flt-imp-backdrop]') : null;
      if (bd && t === bd) { opts.onClose(); return; }
      if (t.closest && t.closest('[data-flt-imp-pick]')) { var fi = container.querySelector('[data-flt-imp-file]'); if (fi) fi.click(); return; }
      if (t.closest && t.closest('[data-flt-imp-tpl]')) {
        opts.CSV.downloadCSV('template-' + opts.defId + '.csv', opts.MI.templateRows(def).slice(1).map(function (r) {
          var o = {}; def.columns.forEach(function (c, i) { o[c.k] = r[i]; }); return o;
        }), def.columns.map(function (c) { return [c.k, c.k]; }));
        return;
      }
      if (t.closest && t.closest('[data-flt-imp-rej]')) {
        var r2 = result(); if (!r2) return;
        var rows = opts.MI.rejectedCSV(def, r2.rejected);
        var cols = rows[0].map(function (hh2) { return [hh2, hh2]; });
        opts.CSV.downloadCSV('ditolak-' + opts.defId + '.csv', rows.slice(1).map(function (r) {
          var o = {}; rows[0].forEach(function (hh2, i) { o[hh2] = r[i]; }); return o;
        }), cols);
        return;
      }
      if (t.closest && t.closest('[data-flt-imp-apply]')) {
        var r3 = result(); if (!r3 || !r3.valid.length || st.busy) return;
        st.busy = true; render();
        Promise.resolve(opts.onApply(r3.valid.map(function (v) { return v.data; }))).then(function () {
          st.busy = false;
          st.done = { applied: r3.valid.length, rejected: r3.rejected.length };
          render();
        }).catch(function () { st.busy = false; render(); });
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.getAttribute && t.getAttribute('data-flt-imp-file')) {
        var f = t.files && t.files[0]; t.value = '';
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { st.text = String(reader.result || ''); st.done = null; render(); };
        reader.readAsText(f);
      }
    }
    function onInput(e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-flt-imp-text')) { st.text = t.value; st.done = null; render(); }
    }
    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    container.addEventListener('input', onInput);
    render();
    return function cleanup() {
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('input', onInput);
      container.innerHTML = '';
    };
  }

  return {
    baseKmPerL: baseKmPerL, fuelSeries: fuelSeries, fmtN: fmtN,
    fuelTabHtml: fuelTabHtml, mountFuel: mountFuel, makeRt: makeRt,
    complianceHtml: complianceHtml, mountCompliance: mountCompliance,
    mountImport: mountImport, TICK_MS: TICK_MS,
  };
})();
