// Monitoring Perangkat (NMS) — port of HEAD:src/screens/DeviceMonitoring.jsx.
// Libs: lib/api.js (Assets, AuditLogs, SlaContracts), lib/permissions.js (canExportNms),
// lib/deviceTelemetry.js, lib/nmsReport.js, lib/downtime.js (loadSlaInputs).
App.page('nms', async function (el, ctx) {
  var h = App.h;
  var API, PERM, TEL, REP, DT;
  try {
    API = await App.lib('lib/api.js');
    PERM = await App.lib('lib/permissions.js');
    TEL = await App.lib('lib/deviceTelemetry.js');
    REP = await App.lib('lib/nmsReport.js');
    DT = await App.lib('lib/downtime.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var RISK_COLOR = { ok: 'var(--up)', med: 'var(--warn)', high: 'var(--down)' };
  function mbps(n) { return n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' Gbps' : Math.round(n) + ' Mbps'; }
  function fmtPct(v) {
    return v == null ? '—' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + '%';
  }
  function geserBulan(s, n) {
    var d = new Date(s + 'T00:00');
    d.setMonth(d.getMonth() + n);
    return TEL.ymd(d);
  }
  function toISODate(d) {
    var p = function (x) { return String(x).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  var st = {
    disposed: false,
    assets: null,
    sla: { events: [], windows: null },
    contracts: [],
    range: Object.assign({}, TEL.defaultRange()),
    tipe: '',
    pick: (ctx.params && ctx.params.assetCode) || null,
    limitMsg: false,
    tick: 0,
    updatedAt: new Date(),
    charts: new Set(),
    chartPromises: [],
    pollTimer: null,
  };
  function view() { return Object.assign({}, st.range, { _t: st.tick }); }
  function rangeOf() { return TEL.rangeOf(view()); }
  function bolehEkspor() { return PERM.canExportNms(ctx.tenantId, ctx.state && ctx.state.role); }
  function audit(action, obj, text) {
    var r = rangeOf();
    try {
      var p = API.AuditLogs.create(ctx.tenantId, {
        action: action, object_id: obj, detail: text + ' · rentang ' + r.label,
        ts: new Date().toISOString(), actor_user: (ctx.state && ctx.state.auth && ctx.state.auth.name) || '—',
      });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function destroyCharts() {
    st.chartPromises.forEach(function (p) { if (p && p.destroy) { try { p.destroy(); } catch (e) {} } });
    st.chartPromises = [];
    st.charts.forEach(function (d) { try { d(); } catch (e) {} });
    st.charts.clear();
  }
  function renderCharts(list) {
    list.forEach(function (spec) {
      if (st.disposed) return;
      var node = el.querySelector('[data-chart="' + spec.id + '"]');
      if (!node) return;
      var p = App.ui.chart(node, spec.opts);
      st.chartPromises.push(p);
      if (p && p.then) {
        p.then(function (destroy) {
          if (st.disposed || !document.body.contains(node)) { try { destroy(); } catch (e) {} return; }
          if (destroy) st.charts.add(destroy);
        }).catch(function () {});
      }
    });
  }

  function kpiHtml(label, value, color, hint, wide) {
    return h`<div style="flex:${wide ? '2 1 200px' : '1 1 110px'};background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:8px 10px;min-width:0">
      <div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div>
      <div class="mono" style="font-size:15px;font-weight:700;color:${color || 'var(--text-100)'};white-space:nowrap">${value}</div>
      ${hint ? h`<div style="font-size:10px;color:var(--text-300);margin-top:2px">${hint}</div>` : ''}
    </div>`;
  }
  function sectionHtml(title, sub, body, right) {
    return h`<div class="card p-[15px] gap-0" style="padding:12px 14px;margin-bottom:12px">
      <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px">
        <span class="sect-lbl">${title}</span>
        ${sub ? h`<span style="font-size:11px;color:var(--text-300)">${sub}</span>` : ''}
        ${right ? h`<div style="margin-left:auto">${right}</div>` : ''}
      </div>
      ${body}
    </div>`;
  }

  function render() {
    if (st.disposed) return;
    destroyCharts();
    if (st.assets === null) {
      el.innerHTML = String(h`<div style="padding:40px;color:var(--text-300)">Memuat perangkat…</div>`);
      return;
    }
    var assets = st.assets;
    var r = rangeOf();
    var v = view();
    var types = Array.from(new Set(assets.map(function (a) { return a.type; }))).sort();
    var list = assets.filter(function (a) { return !st.tipe || a.type === st.tipe; });
    var asset = null;
    list.forEach(function (a) { if (!asset && a.code === st.pick) asset = a; });
    if (!asset) asset = list[0] || null;
    var metrics = asset ? TEL.metricsOf(asset) : [];
    var ports = asset ? TEL.interfacesOf(asset) : [];
    var bw = asset ? TEL.bandwidthSeries(asset, v) : [];
    var bwIn = TEL.summarize(bw.map(function (p) { return { v: p['in'] }; }));
    var bwOut = TEL.summarize(bw.map(function (p) { return { v: p.out }; }));
    var kapasitas = asset ? TEL.capacityOf(asset) : 0;
    var slaCtx = { events: st.sla.events, windows: st.sla.windows, contracts: st.contracts };
    var slaNow = asset ? REP.slaForAsset(asset, slaCtx, v) : null;
    var vol = asset ? TEL.diskVolumeOf(asset) : null;
    function lastOf(key) { var s = TEL.summarize(TEL.metricSeries(asset, key, v)); return s ? s.last : undefined; }
    var today = TEL.ymd(new Date());
    var minDate = geserBulan(today, -TEL.MAX_MONTHS);
    var canExp = bolehEkspor();
    var charts = [];

    var filterCard = assets.length > 0 ? h`<div class="card p-[15px] gap-0" style="padding:10px 14px;margin-bottom:12px;display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
      <label style="display:flex;flex-direction:column;gap:4px">
        <span style="font-size:10.5px;color:var(--text-300);font-weight:600;text-transform:uppercase;letter-spacing:.04em">Tipe Aset</span>
        <select class="select w-full" data-filter="tipe" style="font-size:12px;min-width:150px;height:30px">
          <option value="" ${st.tipe === '' ? 'selected' : ''}>Semua tipe</option>
          ${types.map(function (t) { return h`<option value="${t}" ${t === st.tipe ? 'selected' : ''}>${t}</option>`; })}
        </select>
      </label>
      <label style="display:flex;flex-direction:column;gap:4px">
        <span style="font-size:10.5px;color:var(--text-300);font-weight:600;text-transform:uppercase;letter-spacing:.04em">Aset</span>
        <select class="select w-full" data-filter="pick" style="font-size:12px;min-width:260px;height:30px">
          ${list.map(function (a) { return h`<option value="${a.code}" ${asset && a.code === asset.code ? 'selected' : ''}>${a.name} · ${a.code}${a.status === 'down' || a.status === 'offline' ? ' · DOWN' : ''}</option>`; })}
        </select>
      </label>
      <div style="display:flex;flex-direction:column;gap:4px">
        <span style="font-size:10.5px;color:var(--text-300);font-weight:600;text-transform:uppercase;letter-spacing:.04em">Rentang tanggal</span>
        <div role="group" aria-label="Rentang tanggal" style="display:flex;align-items:center;gap:6px">
          ${App.icon('CalendarDays', 14, { style: 'color:var(--text-300)' })}
          <input class="input" type="date" aria-label="Dari tanggal" data-range="from" value="${st.range.from}" min="${minDate}" max="${today}" style="font-size:12px;padding:4px 6px;height:30px">
          <span style="color:var(--text-300);font-size:12px">s.d.</span>
          <input class="input" type="date" aria-label="Sampai tanggal" data-range="to" value="${st.range.to}" min="${minDate}" max="${today}" style="font-size:12px;padding:4px 6px;height:30px">
        </div>
      </div>
      <div style="margin-left:auto;font-size:11px;color:var(--text-300);display:flex;align-items:center;gap:5px;align-self:center">
        ${r.isLive ? h`${App.icon('RefreshCw', 11)} Diperbarui ${st.updatedAt.toLocaleTimeString('id-ID')}` : ''}
      </div>
      ${r.hourly || st.limitMsg ? h`<div style="flex-basis:100%;font-size:11.5px;color:var(--text-200);display:flex;flex-direction:column;gap:2px">
        ${st.limitMsg ? h`<span style="color:var(--warn)">Rentang tanggal paling panjang ${TEL.MAX_MONTHS} bulan.</span>` : ''}
        ${r.hourly ? h`<span>${App.icon('Info', 11, { style: 'vertical-align:-1px;margin-right:4px;color:var(--cyan)' })}${REP.DATA_PER_JAM}</span>` : ''}
      </div>` : ''}
    </div>` : null;

    var body = null;
    if (assets.length === 0) {
      body = h`<div class="card p-[15px] gap-0" style="padding:40px;text-align:center;color:var(--text-300)">Belum ada perangkat yang dipantau SNMP di Asset Registry.</div>`;
    } else if (asset) {
      var metricCards = metrics.map(function (m) {
        var data = TEL.metricSeries(asset, m.key, v);
        var s = TEL.summarize(data);
        if (!s) return null;
        var warna = TEL.metricColor(m, s.last);
        var cid = 'metric-' + m.key;
        charts.push({ id: cid, opts: { type: 'line', categories: data.map(function (p) { return p.t; }), height: 110, legend: false, yFormatter: function (x) { return x + m.unit; }, series: [{ name: m.label, data: data.map(function (p) { return p.v; }), color: warna }] } });
        var label = m.key === 'mem' ? 'RAM' : (m.key === 'disk' && vol ? 'Disk (' + vol + ')' : m.label);
        function angka(x) { return x + m.unit; }
        return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 12px">
          <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:2px;flex-wrap:wrap">
            <span style="font-size:11.5px;font-weight:700">${label}</span>
            <span style="font-size:18px;font-weight:700;color:${warna};font-family:var(--font-mono)">${angka(s.last)}</span>
            <span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">min ${angka(s.min)} · max ${angka(s.max)} · avg ${angka(s.avg)}</span>
          </div>
          <div style="height:110px;margin:0 -6px"><div data-chart="${cid}" style="width:100%;height:100%"></div></div>
        </div>`;
      }).filter(function (x) { return x; });

      var portCards = ports.map(function (p) {
        var data = TEL.interfaceSeries(asset, p.name, v);
        var cid = 'port-' + p.name.replace(/[^A-Za-z0-9_-]/g, '-');
        var portBody;
        if (p.status === 'down') {
          portBody = h`<div style="font-size:12px;color:var(--down);padding:34px 0;text-align:center">Link down — tidak ada trafik yang tercatat.</div>`;
        } else {
          charts.push({ id: cid, opts: { type: 'line', categories: data.map(function (x) { return x.t; }), height: 120, legend: true, yFormatter: function (x) { return x; }, series: [
            { name: 'In', data: data.map(function (x) { return x['in']; }), color: 'var(--cyan)' },
            { name: 'Out', data: data.map(function (x) { return x.out; }), color: 'var(--up)' },
          ] } });
          portBody = h`<div style="height:120px;margin:0 -6px"><div data-chart="${cid}" style="width:100%;height:100%"></div></div>`;
        }
        var sIn = TEL.summarize(data.map(function (x) { return { v: x['in'] }; }));
        var sOut = TEL.summarize(data.map(function (x) { return { v: x.out }; }));
        return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 12px">
          <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:4px;flex-wrap:wrap">
            <span class="mono" style="font-size:12px;font-weight:700">${p.name}</span>
            <span class="badge ${p.status === 'up' ? 'badge-up' : 'badge-critical'}" style="font-size:9.5px">${p.status === 'up' ? 'UP' : 'DOWN'}</span>
            <span style="font-size:10.5px;color:var(--text-300)">${mbps(p.speed)}</span>
            ${p.status === 'up' ? h`<span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">in avg ${sIn ? sIn.avg : ''} / max ${sIn ? sIn.max : ''} · out avg ${sOut ? sOut.avg : ''} / max ${sOut ? sOut.max : ''} Mbps</span>` : ''}
          </div>
          ${portBody}
        </div>`;
      });

      var heads = ['Port', 'Status', 'Speed', 'In (Mbps)', 'Out (Mbps)', 'Util', 'Error'];
      var portRows = ports.map(function (p) {
        var td = 'padding:7px 8px;font-size:11.5px;border-bottom:1px solid var(--border-dim);font-family:var(--font-mono)';
        var utilColor = p.util > 85 ? 'var(--down)' : p.util > 70 ? 'var(--warn)' : '';
        var errColor = p.errors ? 'var(--warn)' : 'var(--text-300)';
        return h`<tr>
          <td style="${td}">${p.name}</td>
          <td style="${td}"><span class="badge ${p.status === 'up' ? 'badge-up' : 'badge-critical'}" style="font-size:9.5px">${p.status === 'up' ? 'UP' : 'DOWN'}</span></td>
          <td style="${td};color:var(--text-300)">${mbps(p.speed)}</td>
          <td style="${td}">${p.in_mbps}</td>
          <td style="${td}">${p.out_mbps}</td>
          <td style="${td};color:${utilColor}">${p.util}%</td>
          <td style="${td};color:${errColor}">${p.errors}</td>
        </tr>`;
      });

      var metricKpis = metrics.filter(function (m) { return m.key !== 'loss'; }).map(function (m) {
        var lv = lastOf(m.key);
        var label = m.key === 'mem' ? 'RAM' : (m.key === 'disk' && vol ? 'Disk (' + vol + ')' : m.label);
        return kpiHtml(label, lv + m.unit, TEL.metricColor(m, lv), null, false);
      });
      var trafficWide = kpiHtml('Trafik in / out', mbps((bw[bw.length - 1] || {})['in'] || 0) + ' / ' + mbps((bw[bw.length - 1] || {}).out || 0), null, 'kapasitas ' + mbps(kapasitas), true);
      var portKpi = kpiHtml('Port', ports.filter(function (p) { return p.status === 'up'; }).length + '/' + ports.length + ' UP', ports.some(function (p) { return p.status === 'down'; }) ? 'var(--warn)' : 'var(--up)', null, false);
      var slaKpi = kpiHtml('SLA', fmtPct(slaNow ? slaNow.availability : null), slaNow && slaNow.kontrak ? (slaNow.availability >= slaNow.target ? 'var(--up)' : 'var(--down)') : null, slaNow && slaNow.kontrak ? 'target ' + fmtPct(slaNow.target) + ' · ' + REP.RISK_LABEL[slaNow.risk] : 'tanpa kontrak', false);

      var bwTop = [
        kpiHtml('In rata-rata / max', mbps(bwIn ? bwIn.avg : 0) + ' / ' + mbps(bwIn ? bwIn.max : 0), null, null, true),
        kpiHtml('Out rata-rata / max', mbps(bwOut ? bwOut.avg : 0) + ' / ' + mbps(bwOut ? bwOut.max : 0), null, null, true),
        kpiHtml('Kapasitas port UP', mbps(kapasitas), null, null, false),
      ];
      charts.push({ id: 'bw', opts: { type: 'area', categories: bw.map(function (x) { return x.t; }), height: 180, legend: true, yFormatter: function (x) { return x; }, series: [
        { name: 'In', data: bw.map(function (x) { return x['in']; }), color: 'var(--cyan)' },
        { name: 'Out', data: bw.map(function (x) { return x.out; }), color: 'var(--up)' },
      ] } });

      var slaTop = '';
      if (slaNow && slaNow.kontrak) {
        slaTop = h`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          ${kpiHtml('Target', fmtPct(slaNow.target), null, null, false)}
          ${kpiHtml('Availability berjalan', fmtPct(slaNow.availability), slaNow.availability >= slaNow.target ? 'var(--up)' : 'var(--down)', null, false)}
          ${kpiHtml('Proyeksi akhir periode', fmtPct(slaNow.projected), slaNow.projected >= slaNow.target ? 'var(--up)' : 'var(--down)', null, false)}
          ${kpiHtml('Tingkat risiko', REP.RISK_LABEL[slaNow.risk], RISK_COLOR[slaNow.risk], null, false)}
        </div>`;
      } else {
        slaTop = h`<div style="margin-bottom:10px;padding:8px 10px;font-size:12px;border-radius:var(--radius);background:var(--bg-overlay);border:1px solid var(--border-dim);color:var(--text-200)">Aset ini tidak punya Kontrak SLA pada rentang tanggal terpilih${slaNow && slaNow.kontrakTerakhir ? ' (kontrak terakhir: ' + slaNow.kontrakTerakhir + ')' : ''}. Availability dihitung untuk bulan tanggal "Sampai", 24 jam × hari, dikurangi Maintenance Window — tanpa target dan risiko.</div>`;
      }
      var slaRowsHtml = slaNow ? REP.slaRows(slaNow).filter(function (row) {
        return !(slaNow.kontrak && ['Target', 'Availability berjalan', 'Proyeksi akhir periode', 'Tingkat risiko'].indexOf(row[0]) !== -1);
      }).map(function (row) {
        return h`<tr><td style="padding:6px 8px;width:230px;color:var(--text-300);border-bottom:1px solid var(--border-dim);vertical-align:top">${row[0]}</td><td style="padding:6px 8px;border-bottom:1px solid var(--border-dim);font-weight:${row[0] === 'Availability berjalan' ? 700 : 400}">${row[1]}</td></tr>`;
      }) : [];

      body = h`<div>
        <div class="card p-[15px] gap-0" style="padding:12px 14px;margin-bottom:12px">
          <div style="display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px">
            <div>
              <div style="font-size:16px;font-weight:700">${asset.name}</div>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px"><span class="mono">${asset.code}</span> · ${[asset.type, asset.vendor, asset.model].filter(Boolean).join(' · ')} · <span class="mono">${asset.ip || '—'}</span> · ${asset.site || '—'}</div>
            </div>
            ${canExp ? h`<div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn-sm-outline" data-action="export-excel" title="Min, Max, dan Rata-rata tiap metrik, port, total trafik, dan SLA">${App.icon('FileSpreadsheet', 12)} Excel</button>
              <button type="button" class="btn-sm-outline" data-action="export-pdf" title="Grafik sepanjang rentang terpilih — simpan sebagai PDF dari dialog cetak">${App.icon('Printer', 12)} PDF</button>
            </div>` : ''}
          </div>
          ${asset.status === 'down' || asset.status === 'offline' ? h`<div role="status" style="margin-bottom:10px;padding:8px 10px;font-size:12px;border-radius:var(--radius);background:var(--down-dim, #FEECEC);border:1px solid var(--down);color:var(--down);font-weight:600">Perangkat tidak terjangkau${asset.seen ? ' — data terakhir ' + asset.seen : ''}. Semua port tercatat down.</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">${metricKpis}${trafficWide}${portKpi}${slaKpi}</div>
        </div>

        ${sectionHtml('Metrik perangkat', r.label, h`<div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:10px">${metricCards}</div>`)}

        ${sectionHtml('Interface', ports.length + ' port · in & out per port', h`<div>
          <div style="border:1px solid var(--border-dim);border-radius:var(--radius);overflow:auto;margin-bottom:10px">
            <div class="table-container"><table class="table" style="width:100%;border-collapse:collapse">
              <thead><tr style="background:var(--bg-overlay)">${heads.map(function (x) { return h`<th style="padding:7px 8px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:var(--text-300);border-bottom:1px solid var(--border-dim)">${x}</th>`; })}</tr></thead>
              <tbody>${portRows}</tbody>
            </table></div>
          </div>
          ${ports.length < TEL.MIN_PORTS ? h`<div style="font-size:11px;color:var(--warn);margin-bottom:8px">Perangkat ini melaporkan kurang dari ${TEL.MIN_PORTS} port.</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:10px">${portCards}</div>
        </div>`)}

        ${sectionHtml('Total trafik perangkat', 'jumlah semua port yang UP', h`<div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${bwTop}</div>
          <div style="height:180px;margin:0 -6px"><div data-chart="bw" style="width:100%;height:100%"></div></div>
          <div style="font-size:11px;color:var(--text-300);margin-top:8px;line-height:1.5">${TEL.BANDWIDTH_RULE.catatan}</div>
        </div>`)}

        ${sectionHtml('SLA — Availability', slaNow && slaNow.kontrak ? 'Kontrak SLA · ' + slaNow.periodeLabel : 'Tanpa kontrak · ' + (slaNow ? slaNow.periodeLabel : ''), h`<div>
          ${slaTop}
          ${slaNow && slaNow.indikatif ? h`<div style="margin-bottom:10px;font-size:11.5px;color:var(--warn);font-weight:600">Kelengkapan data di bawah 95% — angka bersifat indikatif.</div>` : ''}
          <div class="table-container"><table class="table" style="width:100%;border-collapse:collapse;font-size:12px"><tbody>${slaRowsHtml}</tbody></table></div>
          <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.5">${slaNow && slaNow.kontrak ? h`Metode proyeksi: ${slaNow.metode}.<br>` : ''}Dihitung dengan mesin yang sama dengan halaman Kontrak SLA, Dashboard Finansial IT, dan Wallboard. Eksposur penalti (rupiah) ada di Kontrak SLA dan Dashboard Finansial IT.</div>
        </div>`, h`<button type="button" class="btn-sm-ghost" data-action="goto-sla">${App.icon('FileText', 12)} Kontrak SLA</button>`)}
      </div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="margin-bottom:12px;display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap">
        <div>
          <h1 class="page-title">Monitoring Perangkat</h1>
          <div class="page-sub">${assets.length} perangkat dipantau SNMP · grafik per perangkat, bukan agregat cluster</div>
        </div>
        <div style="margin-left:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${canExp ? h`<button type="button" class="btn-sm-outline" data-action="export-summary" ${list.length ? '' : App.raw('disabled')} title="Min/Max/Rata-rata CPU, RAM, Disk, latensi, trafik, dan SLA untuk ${list.length} perangkat${st.tipe ? ' tipe ' + st.tipe : ''}">${App.icon('FileSpreadsheet', 12)} Report ${st.tipe ? 'semua ' + st.tipe : 'semua perangkat'}</button>` : ''}
        </div>
      </div>
      ${filterCard}
      ${body}
    </div>`);
    renderCharts(charts);
    updatePoll();
  }

  function updatePoll() {
    if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }
    if (st.disposed) return;
    if (!rangeOf().isLive) return;
    st.pollTimer = setInterval(function () {
      if (st.disposed) return;
      st.tick++;
      st.updatedAt = new Date();
      render();
    }, (TEL.POLL.refreshSec || TEL.POLL.refresh || 30) * 1000);
  }

  function setRangeField(field, value) {
    if (!value) return;
    var today = TEL.ymd(new Date());
    var min = geserBulan(today, -TEL.MAX_MONTHS);
    var kena = false;
    var v = value;
    if (v < min) { v = min; kena = true; }
    var next = Object.assign({}, st.range);
    next[field] = v;
    var ab = next.from <= next.to ? [next.from, next.to] : [next.to, next.from];
    if (geserBulan(ab[1], -TEL.MAX_MONTHS) > ab[0]) {
      if (field === 'from') next = { from: v, to: [geserBulan(v, TEL.MAX_MONTHS), today].sort()[0] };
      else next = { from: geserBulan(v, -TEL.MAX_MONTHS), to: v };
      kena = true;
    }
    st.range = next;
    st.limitMsg = kena;
    st.updatedAt = new Date();
    render();
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    var assets = st.assets || [];
    var list = assets.filter(function (x) { return !st.tipe || x.type === st.tipe; });
    var asset = null;
    list.forEach(function (x) { if (!asset && x.code === st.pick) asset = x; });
    if (!asset) asset = list[0] || null;
    var v = view();
    var slaCtx = { events: st.sla.events, windows: st.sla.windows, contracts: st.contracts };
    if (a === 'goto-sla') { ctx.navigate('sla-contracts'); return; }
    if (a === 'export-summary') {
      REP.downloadNmsSummaryExcel(list, v, slaCtx);
      audit('Ekspor report monitoring', st.tipe || 'Semua tipe', 'Report ' + list.length + ' perangkat (Excel)');
      return;
    }
    if (a === 'export-excel') {
      REP.downloadNmsExcel(REP.buildNmsData(asset, v, slaCtx));
      audit('Ekspor report monitoring', asset.code, asset.name + ' (Excel)');
      return;
    }
    if (a === 'export-pdf') {
      REP.printNmsPdf(REP.buildNmsData(asset, v, slaCtx));
      audit('Ekspor report monitoring', asset.code, asset.name + ' (PDF)');
      return;
    }
  }
  function onChange(e) {
    if (st.disposed) return;
    var tipe = e.target.closest ? e.target.closest('[data-filter="tipe"]') : null;
    if (tipe) { st.tipe = tipe.value; st.pick = null; render(); return; }
    var pick = e.target.closest ? e.target.closest('[data-filter="pick"]') : null;
    if (pick) { st.pick = pick.value; render(); return; }
    var rg = e.target.closest ? e.target.closest('[data-range]') : null;
    if (rg) setRangeField(rg.getAttribute('data-range'), rg.value);
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  if (ctx.tenantId) {
    API.Assets.list(ctx.tenantId).then(function (d) {
      if (st.disposed) return;
      st.assets = (d || []).filter(TEL.isMonitored);
      var want = (ctx.params && ctx.params.assetCode) || null;
      var found = null;
      st.assets.forEach(function (x) { if (x.code === want) found = x; });
      if (found) st.tipe = found.type;
      render();
    }).catch(function () { if (!st.disposed) { st.assets = []; render(); } });
    DT.loadSlaInputs(ctx.tenantId).then(function (r) { if (!st.disposed) { st.sla = r; render(); } }).catch(function () {});
    API.SlaContracts.list(ctx.tenantId).then(function (d) { if (!st.disposed) { st.contracts = d || []; render(); } }).catch(function () {});
  }
  render();
  return function () {
    st.disposed = true;
    if (st.pollTimer) clearInterval(st.pollTimer);
    destroyCharts();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
