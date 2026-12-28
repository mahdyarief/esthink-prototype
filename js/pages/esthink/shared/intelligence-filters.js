// intelligence-filters.js — shared plain-JS ports for E1 pages.
// Ports: IntelFilterBar.jsx (useIntelFilter, IntelFilterBar, DeltaText),
// and esthinkAlerts store read (findAlert) without
// calling the React hook useEsthinkAlerts (React stub throws by contract).
// Used by esthink-overview, esthink-liveops, esthink-flow, esthink-sales.
import './mock-load.js';
(function () {
  'use strict';
  var App = window.App;
  var h = App.h, raw = App.raw, ui = App.ui;

  // --- useIntelFilter port (IntelFilterBar.jsx) ---
  // IF = lib/intelFilter.js exports. Returns plain object + mutators.
  function createIntelFilter(IF, opts) {
    opts = opts || {};
    var comparison = opts.comparison || false;
    var f = {
      outlet: 'all', from: IF.todayISO(), to: IF.todayISO(),
      interval: IF.defaultInterval(1), compare: 'none', catatan: null,
      seed: opts.seed != null ? opts.seed : 1,
      pakaiInterval: !!opts.interval, comparison: comparison
    };
    function derived() {
      f.days = IF.rangeDays(f.from, f.to);
      f.options = IF.intervalOptions(f.days);
      f.points = IF.pointCount(f.interval, f.days);
      f.cmpRange = f.comparison ? IF.comparisonRange(f.from, f.to, f.compare) : null;
      return f;
    }
    f.terapkanRentang = function (awalIn, akhirIn) {
      var awal = awalIn, akhir = akhirIn, pesan = null;
      if (new Date(awal) > new Date(akhir)) awal = akhir;
      if (IF.rangeDays(awal, akhir) > IF.MAX_RANGE_DAYS) {
        awal = IF.addDays(akhir, -(IF.MAX_RANGE_DAYS - 1));
        pesan = 'Rentang dibatasi ' + IF.MAX_RANGE_DAYS + ' hari — tanggal awal disesuaikan ke ' + IF.fmtTanggal(awal) + '.';
      }
      var hari = IF.rangeDays(awal, akhir);
      var opsi = IF.intervalOptions(hari);
      var kini = opsi.find(function (o) { return o.id === f.interval; });
      if (kini && kini.disabled) {
        var baru = IF.defaultInterval(hari);
        f.interval = baru;
        var lbl = opsi.find(function (o) { return o.id === baru; });
        pesan = (pesan ? pesan + ' ' : '') + 'Interval ' + kini.label + ' tidak muat untuk ' + hari + ' hari — diturunkan ke ' + (lbl ? lbl.label : baru) + '.';
      }
      f.from = awal; f.to = akhir; f.catatan = pesan;
      derived();
    };
    f.setOutlet = function (v) { f.outlet = v; };
    f.setIntervalId = function (v) { f.interval = v; derived(); };
    f.setCompare = function (v) { f.compare = v; derived(); };
    derived();
    return f;
  }

  // opts.naik: arti kenaikan, 'baik' (bawaan), 'buruk', atau 'netral'. Artinya ditulis juga
  // sebagai kata bila bukan bawaan, supaya tidak hanya terbaca dari warna.
  function deltaText(value, opts) {
    opts = opts || {};
    var unit = opts.unit || '%', pp = !!opts.pp, arti = opts.naik || 'baik';
    if (value == null) return h`<span style="color:var(--text-300)">tanpa pembanding</span>`;
    if (Math.abs(value) < 0.05) return h`<span style="color:var(--text-300)">setara</span>`;
    var naik = value > 0;
    var membaik = naik === (arti === 'baik');
    var warna = arti === 'netral' ? 'var(--text-200)' : membaik ? 'var(--up)' : 'var(--down)';
    return h`<span style="color:${warna}">${naik ? '▲' : '▼'} ${Math.abs(value).toFixed(1).replace('.', ',')}${pp ? 'pp' : unit}${arti === 'buruk' ? (membaik ? ' membaik' : ' memburuk') : ''}</span>`;
  }

  // IntelFilterBar markup (same styles/texts as IntelFilterBar.jsx).
  // ctx: {f, outlets, IF, modeLabel, comparisonOverride}
  function intelBar(ctx) {
    var f = ctx.f, IF = ctx.IF;
    var cmpMode = ctx.comparisonOverride !== undefined ? ctx.comparisonOverride : f.comparison;
    var cmpOpsi = IF.comparisonsFor(cmpMode);
    var LABEL = 'font-size:10px;color:var(--text-300);letter-spacing:.04em;margin-bottom:4px;display:block';
    var right = h`<div style="margin-left:auto;font-size:10.5px;color:var(--text-300);text-align:right;line-height:1.6"><div>${ctx.modeLabel || (f.days + ' hari' + (f.pakaiInterval ? ' · ' + f.points + ' titik per series' : ''))}</div>${f.cmpRange ? h`<div>pembanding ${IF.fmtTanggal(f.cmpRange.from)} – ${IF.fmtTanggal(f.cmpRange.to)}</div>` : ''}</div>`;
    return h`<div style="margin-bottom:14px"><div style="display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 13px"><div data-e1-intel-outlet><span style="${LABEL}">OUTLET</span>${ui.outletFilter({ outlets: ctx.outlets, value: f.outlet, width: 210 })}</div><div><span style="${LABEL}">TANGGAL</span><div style="display:flex;align-items:center;gap:6px">${App.icon('CalendarDays', 13, { style: 'color:var(--text-300)' })}<input class="input" type="date" aria-label="Tanggal mulai" data-e1-from value="${f.from}" max="${f.to}" style="color-scheme:dark;width:auto"><span style="color:var(--text-300);font-size:12px">–</span><input class="input" type="date" aria-label="Tanggal akhir" data-e1-to value="${f.to}" min="${f.from}" max="${IF.todayISO()}" style="color-scheme:dark;width:auto"></div></div>${f.pakaiInterval ? h`<div style="min-width:0;max-width:100%"><span style="${LABEL}">INTERVAL GRAFIK</span><select class="select" aria-label="Interval grafik" data-e1-interval style="width:auto;max-width:100%;min-width:0;padding-right:26px">${f.options.map(function (o) { return o.disabled ? h`<option value="${o.id}" disabled>${o.label} — ${o.reason}</option>` : h`<option value="${o.id}"${o.id === f.interval ? h` selected` : ''}>${o.label}</option>`; })}</select></div>` : ''}${cmpMode ? h`<div style="min-width:0;max-width:100%"><span style="${LABEL}">BANDINGKAN</span><select class="select" aria-label="Bandingkan dengan" data-e1-compare style="width:auto;max-width:100%;min-width:0;padding-right:26px">${cmpOpsi.map(function (c) { return h`<option value="${c.id}"${c.id === f.compare ? h` selected` : ''}>${c.label}</option>`; })}</select></div>` : ''}${right}</div>${f.catatan ? h`<div style="display:flex;gap:7px;align-items:flex-start;margin-top:7px;padding:7px 11px;background:var(--warn-dim, rgba(234,179,8,.10));border:1px solid var(--border-dim);border-radius:var(--radius);font-size:11.5px;color:var(--text-200)">${App.icon('Info', 13, { style: 'color:var(--warn);flex-shrink:0;margin-top:1px' })}<span>${f.catatan}</span></div>` : ''}${f.pakaiInterval ? h`<div style="margin-top:6px;font-size:10.5px;color:var(--text-300)">Interval yang melewati 200 titik per series dimatikan di daftar — mis. 15 menit maksimal ${IF.maxDaysFor('15m')} hari, per jam maksimal ${IF.maxDaysFor('1h')} hari. Titik hanya dibuat pada jam operasional.</div>` : ''}</div>`;
  }

  // Wire intel-bar controls inside el. onChange() rerenders page.
  function wireIntelBar(rootEl, f, onChange) {
    var fromEl = rootEl.querySelector('[data-e1-from]');
    var toEl = rootEl.querySelector('[data-e1-to]');
    var ivEl = rootEl.querySelector('[data-e1-interval]');
    var cmpEl = rootEl.querySelector('[data-e1-compare]');
    if (fromEl) fromEl.addEventListener('change', function () { f.terapkanRentang(fromEl.value || f.from, f.to); onChange(); });
    if (toEl) toEl.addEventListener('change', function () { f.terapkanRentang(f.from, toEl.value || f.to); onChange(); });
    if (ivEl) ivEl.addEventListener('change', function () { f.setIntervalId(ivEl.value); onChange(); });
    if (cmpEl) cmpEl.addEventListener('change', function () { f.setCompare(cmpEl.value); onChange(); });
    rootEl.addEventListener('va3:outlet-change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-e1-intel-outlet]') : null;
      if (t && e.detail) { f.setOutlet(e.detail.value); onChange(); }
    });
  }

  // Status antrean. bawaan: status yang dipakai bila status tidak dikenal; tanpa bawaan menjadi N/A.
  function queueBadge(status, bawaan) {
    var s = ['critical', 'warn', 'ok'].indexOf(status) >= 0 ? status : bawaan;
    if (s === 'critical') return h`<span class="badge badge-critical">KRITIS</span>`;
    if (s === 'warn') return h`<span class="badge badge-warn">PERINGATAN</span>`;
    if (s === 'ok') return h`<span class="badge badge-up">NORMAL</span>`;
    return h`<span class="badge badge-unknown" title="Batas antrean belum dikonfigurasi">N/A</span>`;
  }

  // Legenda grafik: pasangan [label, warna].
  function legend(pairs) {
    return h`<div style="display:flex;gap:16px;justify-content:center;margin-top:6px">${pairs.map(function (p) { return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px"><div style="width:10px;height:10px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span></div>`; })}</div>`;
  }

  var VISIT_LEGEND = [['Pengunjung', '#5821B6'], ['Transaksi', '#2DD4BF']];

  // Read shared alert store without React hook: findAlert(id) per ALERTS row
  // returns the live (possibly patched) alert; fall back to ALERTS row.
  function readAlerts(dataLib, alertsLib) {
    var rows = (dataLib.ALERTS || []).map(function (a) {
      var live = null;
      if (alertsLib && typeof alertsLib.findAlert === 'function') { try { live = alertsLib.findAlert(a.id); } catch (e) {} }
      var src = live || a;
      var copy = {};
      Object.keys(src).forEach(function (k) { copy[k] = src[k]; });
      copy.status = alertsLib.normStatus(src.status);
      return copy;
    });
    return rows;
  }

  window.EsthinkIntel = {
    createIntelFilter: createIntelFilter,
    deltaText: deltaText, intelBar: intelBar, wireIntelBar: wireIntelBar,
    readAlerts: readAlerts, queueBadge: queueBadge, legend: legend, VISIT_LEGEND: VISIT_LEGEND
  };
})();
