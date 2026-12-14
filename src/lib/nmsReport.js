esp.define("lib/nmsReport.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.RISK_LABEL = exports.DATA_PER_JAM = void 0;
exports.buildNmsData = buildNmsData;
exports.downloadNmsExcel = downloadNmsExcel;
exports.downloadNmsSummaryExcel = downloadNmsSummaryExcel;
exports.printNmsPdf = printNmsPdf;
exports.slaForAsset = slaForAsset;
exports.slaRows = slaRows;
var _xlsx = require("./xlsx");
var _finance = require("./finance");
var _deviceTelemetry = require("./deviceTelemetry");
// ============================================================================
// Report monitoring perangkat — Excel & PDF (CR-29).
//
// Dua format, dua kegunaan yang berbeda, jadi isinya memang tidak sama:
//   • Excel — angka untuk diolah lagi: Min/Max/Rata-rata tiap metrik dan tiap
//     interface. Tidak ada grafik, karena yang dicari di Excel adalah angkanya.
//   • PDF   — bentuk untuk dibaca dan dilampirkan: grafik sepanjang rentang
//     yang dipilih pengguna, beserta ringkasannya.
//
// SLA TIDAK memakai Min/Max/Rata-rata. Rata-rata availability tidak punya arti:
// perangkat yang mati 4 jam penuh dan perangkat yang putus-nyambung 48 kali
// bisa menghasilkan angka yang sama, padahal dampaknya ke layanan jauh berbeda.
// Rumus yang dipakai mengikuti PRD ESOPT (FIN-L1-IT-01):
//
//     Availability = (Jam Terjadwal − Downtime Terhitung) ÷ Jam Terjadwal × 100
//
// dengan downtime TERENCANA (maintenance window yang disetujui) dikeluarkan
// dari hitungan (PRD Monitoring Perangkat §8.9). Komponen pembentuknya ikut
// ditulis di berkas supaya angka bisa diperiksa ulang.
// ============================================================================

const DATA_PER_JAM = exports.DATA_PER_JAM = 'Data per jam: rentang ini mencakup tanggal lebih dari 30 hari lalu.';
const stempel = () => new Date().toLocaleString('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short'
});
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;'
})[c]);

// ── SLA dari Kontrak SLA ────────────────────────────────────────────────────
// Section SLA memakai mesin hitung yang SAMA dengan halaman Kontrak SLA,
// Dashboard Finansial IT, dan Wallboard (lib/finance.js), supaya angka satu
// perangkat tidak pernah berbeda antar-layar:
//   • ada kontrak aset ini yang periodenya beririsan dengan rentang tanggal
//     → pakai kontrak itu (periode, target, proyeksi, risiko);
//   • tidak ada → bulan dari tanggal "Sampai", 24 jam × hari, dikurangi
//     Maintenance Window, tanpa target.
// Eksposur rupiah sengaja tidak ikut: halaman ini juga dibuka peran teknis,
// dan angka uang ada di Kontrak SLA & Dashboard Finansial IT.
const pad2 = n => String(n).padStart(2, '0');
const tglID = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
}) : '—';
const jam = h => `${(Number(h) || 0).toLocaleString('id-ID', {
  maximumFractionDigits: 2
})} jam`;
const pct = (v, d = 3) => v == null ? '—' : `${Number(v).toLocaleString('id-ID', {
  minimumFractionDigits: 2,
  maximumFractionDigits: d
})}%`;
const RISK_LABEL = exports.RISK_LABEL = {
  ok: 'Aman',
  med: 'Sedang',
  high: 'Tinggi'
};
function slaForAsset(asset, ctx = {}, sel) {
  const r = (0, _deviceTelemetry.rangeOf)(sel);
  const {
    events = [],
    windows = null,
    contracts = []
  } = ctx;
  const asOf = new Date(Math.min(Date.now(), new Date(r.to + 'T23:59:59').getTime()));
  const milik = (contracts || []).filter(c => c.scope_ref === asset.code && (!c.module || c.module === 'it') && c.period_start && c.period_end).sort((x, y) => String(y.period_end).localeCompare(String(x.period_end)));
  const kontrak = milik.find(c => String(c.period_start).slice(0, 10) <= r.to && String(c.period_end).slice(0, 10) >= r.from) || null;
  let base = kontrak;
  if (!base) {
    const [y, m] = r.to.split('-').map(Number);
    const akhir = new Date(y, m, 0).getDate();
    base = {
      scope_ref: asset.code,
      module: 'it',
      target_pct: null,
      period_start: `${y}-${pad2(m)}-01`,
      period_end: `${y}-${pad2(m)}-${pad2(akhir)}`
    };
  }
  const c = (0, _finance.withSlaFacts)(base, events, asOf, windows);
  const tanpaKontrakTerakhir = !kontrak ? milik[0] || null : null;
  return {
    kontrak: !!kontrak,
    service: kontrak?.service || null,
    period_start: base.period_start,
    period_end: base.period_end,
    periodeLabel: `${tglID(base.period_start)} – ${tglID(base.period_end)}`,
    target: kontrak ? Number(kontrak.target_pct) : null,
    availability: (0, _finance.slaAvailability)(c),
    projected: kontrak ? (0, _finance.slaProjected)(c, asOf) : null,
    risk: kontrak ? (0, _finance.slaRisk)(c, asOf) : null,
    jamTerjadwal: c.scheduled_hours ?? 0,
    downtime: c.downtime_hours ?? 0,
    kejadian: Math.max(0, (c.event_count ?? 0) - (c.planned_count ?? 0)),
    dariAlert: c.alert_event_count ?? 0,
    berlangsung: c.ongoing_count ?? 0,
    dikecualikan: c.excluded_hours ?? 0,
    periodeDikecualikan: c.excluded_periods || [],
    sumberPengecualian: c.excluded_source || 'none',
    kelengkapan: c.data_completeness_pct,
    indikatif: !(0, _finance.slaSufficient)(c),
    metode: _finance.SLA_PROJECTION_METHOD,
    asOf,
    kontrakTerakhir: tanpaKontrakTerakhir ? `${tanpaKontrakTerakhir.service} (${tglID(tanpaKontrakTerakhir.period_start)} – ${tglID(tanpaKontrakTerakhir.period_end)})` : null
  };
}

/** Baris tabel SLA — dipakai halaman, Excel, dan PDF supaya isinya sama persis. */
function slaRows(sla) {
  const rows = [];
  if (sla.kontrak) rows.push(['Kontrak', sla.service || '—']);
  rows.push(['Periode', sla.kontrak ? sla.periodeLabel : `${sla.periodeLabel} (tanpa kontrak, 24 jam × hari)`]);
  rows.push(['Rumus', '(Jam Terjadwal − Qualified Downtime) ÷ Jam Terjadwal × 100']);
  rows.push(['Jam terjadwal', `${jam(sla.jamTerjadwal)} (dikurangi ${jam(sla.dikecualikan)} periode dikecualikan)`]);
  rows.push(['Periode dikecualikan', sla.periodeDikecualikan.length ? sla.periodeDikecualikan.map(p => `${p.code} ${p.name || ''} · ${jam(p.hours)}`).join('; ') : sla.sumberPengecualian === 'legacy' ? `${jam(sla.dikecualikan)} (angka lama, tanpa rincian)` : 'Tidak ada Maintenance Window dalam periode']);
  rows.push(['Qualified downtime', `${jam(sla.downtime)} · ${sla.kejadian} kejadian (${sla.dariAlert} dari alert${sla.berlangsung ? `, ${sla.berlangsung} masih berlangsung` : ''})`]);
  rows.push(['Kelengkapan data', sla.kelengkapan == null ? '—' : `${Math.round(sla.kelengkapan)}%${sla.indikatif ? ' — indikatif' : ''}`]);
  if (sla.kontrak) rows.push(['Target', pct(sla.target, 2)]);
  rows.push(['Availability berjalan', pct(sla.availability)]);
  if (sla.kontrak) {
    rows.push(['Proyeksi akhir periode', `${pct(sla.projected)} — ${sla.metode}`]);
    rows.push(['Tingkat risiko', RISK_LABEL[sla.risk] || '—']);
  }
  return rows;
}

/** Satu kumpulan data untuk kedua format, supaya Excel dan PDF tidak pernah beda. */
function buildNmsData(asset, rangeKey, slaCtx) {
  const r = (0, _deviceTelemetry.rangeOf)(rangeKey);
  const metrik = (0, _deviceTelemetry.metricsOf)(asset).map(m => {
    const series = (0, _deviceTelemetry.metricSeries)(asset, m.key, rangeKey);
    const vol = m.key === 'disk' ? (0, _deviceTelemetry.diskVolumeOf)(asset) : null;
    return {
      ...m,
      label: vol ? `${m.label} (${vol})` : m.label,
      series,
      ...(0, _deviceTelemetry.summarize)(series)
    };
  });
  const ifaces = (0, _deviceTelemetry.interfacesOf)(asset).map(i => {
    const series = (0, _deviceTelemetry.interfaceSeries)(asset, i.name, rangeKey);
    const masuk = (0, _deviceTelemetry.summarize)(series.map(p => ({
      v: p.in
    })));
    const keluar = (0, _deviceTelemetry.summarize)(series.map(p => ({
      v: p.out
    })));
    // Utilisasi rata-rata per arah pada rentang; Util port = arah yang lebih
    // tinggi, bukan In + Out (PRD §8.6).
    const pct = v => i.speed ? +((v || 0) / i.speed * 100).toFixed(1) : 0;
    const utilIn = pct(masuk?.avg),
      utilOut = pct(keluar?.avg);
    return {
      ...i,
      series,
      masuk,
      keluar,
      utilIn,
      utilOut,
      utilRange: Math.max(utilIn, utilOut)
    };
  });
  const bwSeries = (0, _deviceTelemetry.bandwidthSeries)(asset, rangeKey);
  const bandwidth = {
    series: bwSeries,
    masuk: (0, _deviceTelemetry.summarize)(bwSeries.map(p => ({
      v: p.in
    }))),
    keluar: (0, _deviceTelemetry.summarize)(bwSeries.map(p => ({
      v: p.out
    }))),
    kapasitas: (0, _deviceTelemetry.capacityOf)(asset)
  };
  return {
    asset,
    range: r,
    metrik,
    ifaces,
    bandwidth,
    sla: slaForAsset(asset, slaCtx, rangeKey),
    dibuat: stempel()
  };
}
const unduh = (bytes, nama) => {
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ── Excel ───────────────────────────────────────────────────────────────────
function downloadNmsExcel(data) {
  const {
    asset,
    range,
    metrik,
    ifaces,
    sla
  } = data;
  const info = [{
    k: 'Perangkat',
    v: `${asset.name} (${asset.code})`
  }, {
    k: 'Tipe · Vendor · Model',
    v: [asset.type, asset.vendor, asset.model].filter(Boolean).join(' · ')
  }, {
    k: 'IP',
    v: asset.ip || '—'
  }, {
    k: 'Site',
    v: asset.site || '—'
  }, {
    k: 'Rentang data',
    v: `${range.label} · ${range.points} titik · interval ${Math.round(range.stepMin)} menit`
  }, ...(range.hourly ? [{
    k: 'Jenis data',
    v: DATA_PER_JAM
  }] : []), {
    k: 'Dibuat',
    v: data.dibuat
  }];
  const sheets = [{
    sheetName: 'Ringkasan',
    filter: false,
    labelCol: true,
    columns: [{
      key: 'k',
      label: 'Keterangan',
      width: 26
    }, {
      key: 'v',
      label: 'Isi',
      width: 54
    }],
    rows: info
  }, {
    sheetName: 'Metrik',
    columns: [{
      key: 'metrik',
      label: 'Metrik',
      width: 16
    }, {
      key: 'unit',
      label: 'Satuan',
      width: 9
    }, {
      key: 'min',
      label: 'Min',
      width: 10,
      type: 'number'
    }, {
      key: 'max',
      label: 'Max',
      width: 10,
      type: 'number'
    }, {
      key: 'avg',
      label: 'Rata-rata',
      width: 12,
      type: 'number'
    }, {
      key: 'last',
      label: 'Terakhir',
      width: 11,
      type: 'number'
    }, {
      key: 'n',
      label: 'Jml titik',
      width: 10,
      type: 'number'
    }, {
      key: 'oid',
      label: 'Sumber metrik',
      width: 40
    }],
    rows: metrik.map(m => ({
      metrik: m.label,
      unit: m.unit,
      min: m.min,
      max: m.max,
      avg: m.avg,
      last: m.last,
      n: m.n,
      oid: m.oid
    }))
  }, {
    sheetName: 'Interface',
    columns: [{
      key: 'name',
      label: 'Interface',
      width: 14
    }, {
      key: 'status',
      label: 'Status',
      width: 10
    }, {
      key: 'speed',
      label: 'Speed (Mbps)',
      width: 14,
      type: 'number'
    }, {
      key: 'in_min',
      label: 'In Min',
      width: 11,
      type: 'number'
    }, {
      key: 'in_max',
      label: 'In Max',
      width: 11,
      type: 'number'
    }, {
      key: 'in_avg',
      label: 'In Rata-rata',
      width: 14,
      type: 'number'
    }, {
      key: 'out_min',
      label: 'Out Min',
      width: 11,
      type: 'number'
    }, {
      key: 'out_max',
      label: 'Out Max',
      width: 11,
      type: 'number'
    }, {
      key: 'out_avg',
      label: 'Out Rata-rata',
      width: 15,
      type: 'number'
    }, {
      key: 'util_in',
      label: 'Util In rata-rata (%)',
      width: 18,
      type: 'number'
    }, {
      key: 'util_out',
      label: 'Util Out rata-rata (%)',
      width: 19,
      type: 'number'
    }, {
      key: 'util',
      label: 'Util (%)',
      width: 10,
      type: 'number'
    }, {
      key: 'errors',
      label: 'Error',
      width: 9,
      type: 'number'
    }],
    rows: ifaces.map(i => ({
      name: i.name,
      status: i.status === 'up' ? 'UP' : 'DOWN',
      speed: i.speed,
      in_min: i.masuk?.min,
      in_max: i.masuk?.max,
      in_avg: i.masuk?.avg,
      out_min: i.keluar?.min,
      out_max: i.keluar?.max,
      out_avg: i.keluar?.avg,
      util_in: i.utilIn,
      util_out: i.utilOut,
      util: i.utilRange,
      errors: i.errors
    }))
  }, {
    sheetName: 'Total Trafik',
    filter: false,
    labelCol: true,
    columns: [{
      key: 'k',
      label: 'Komponen',
      width: 30
    }, {
      key: 'v',
      label: 'Nilai',
      width: 54
    }],
    rows: [{
      k: 'Kapasitas port UP (Mbps)',
      v: data.bandwidth.kapasitas
    }, {
      k: 'Masuk Min (Mbps)',
      v: data.bandwidth.masuk?.min ?? 0
    }, {
      k: 'Masuk Max (Mbps)',
      v: data.bandwidth.masuk?.max ?? 0
    }, {
      k: 'Masuk Rata-rata (Mbps)',
      v: data.bandwidth.masuk?.avg ?? 0
    }, {
      k: 'Keluar Min (Mbps)',
      v: data.bandwidth.keluar?.min ?? 0
    }, {
      k: 'Keluar Max (Mbps)',
      v: data.bandwidth.keluar?.max ?? 0
    }, {
      k: 'Keluar Rata-rata (Mbps)',
      v: data.bandwidth.keluar?.avg ?? 0
    }, {
      k: '',
      v: ''
    }, {
      k: 'Rumus',
      v: _deviceTelemetry.BANDWIDTH_RULE.rumus
    }, {
      k: 'Catatan',
      v: _deviceTelemetry.BANDWIDTH_RULE.catatan
    }]
  }, {
    sheetName: 'SLA',
    filter: false,
    labelCol: true,
    columns: [{
      key: 'k',
      label: 'Komponen',
      width: 30
    }, {
      key: 'v',
      label: 'Nilai',
      width: 46
    }],
    rows: [...slaRows(sla).map(([k, v]) => ({
      k,
      v
    })), {
      k: '',
      v: ''
    }, {
      k: 'Catatan',
      v: 'SLA tidak memakai Min/Max/Rata-rata: rata-rata availability menyamakan satu kali mati panjang dengan putus-nyambung berkali-kali, padahal dampaknya berbeda.'
    }, {
      k: 'Catatan',
      v: 'Sumber: Kontrak SLA (target & periode), alert perangkat tidak terjangkau (downtime), Maintenance Window (periode dikecualikan). Angka sama dengan halaman Kontrak SLA.'
    }]
  }];
  unduh((0, _xlsx.buildWorkbook)(sheets), `monitoring-${(asset.name || asset.code || 'perangkat').replace(/\s+/g, '-')}-${range.key}.xlsx`);
}

/**
 * Report IT Infrastructure — satu baris per perangkat (CR-29). Dipakai saat
 * yang dibutuhkan gambaran semua perangkat sekaligus, bukan satu aset; isinya
 * tetap Min/Max/Rata-rata yang sama dengan ekspor per perangkat.
 */
function downloadNmsSummaryExcel(assets, rangeKey, slaCtx) {
  const r = (0, _deviceTelemetry.rangeOf)(rangeKey);
  const rows = assets.map(a => {
    const d = buildNmsData(a, rangeKey, slaCtx);
    const m = Object.fromEntries(d.metrik.map(x => [x.key, x]));
    const portUp = d.ifaces.filter(i => i.status === 'up').length;
    return {
      code: a.code,
      name: a.name,
      type: a.type,
      site: a.site || '—',
      ip: a.ip || '—',
      cpu_min: m.cpu?.min,
      cpu_max: m.cpu?.max,
      cpu_avg: m.cpu?.avg,
      mem_min: m.mem?.min,
      mem_max: m.mem?.max,
      mem_avg: m.mem?.avg,
      disk_min: m.disk?.min,
      disk_max: m.disk?.max,
      disk_avg: m.disk?.avg,
      lat_min: m.latency?.min,
      lat_max: m.latency?.max,
      lat_avg: m.latency?.avg,
      bw_in_avg: d.bandwidth.masuk?.avg,
      bw_in_max: d.bandwidth.masuk?.max,
      bw_out_avg: d.bandwidth.keluar?.avg,
      bw_out_max: d.bandwidth.keluar?.max,
      port: `${portUp}/${d.ifaces.length} UP`,
      sla: d.sla.availability == null ? null : +d.sla.availability.toFixed(3),
      sla_target: d.sla.target,
      sla_risk: d.sla.kontrak ? RISK_LABEL[d.sla.risk] : 'Tanpa kontrak'
    };
  });
  const n = (key, label, width = 10) => ({
    key,
    label,
    width,
    type: 'number'
  });
  const sheets = [{
    sheetName: 'Ringkasan',
    filter: false,
    labelCol: true,
    columns: [{
      key: 'k',
      label: 'Keterangan',
      width: 26
    }, {
      key: 'v',
      label: 'Isi',
      width: 60
    }],
    rows: [{
      k: 'Laporan',
      v: 'Report IT Infrastructure — Monitoring Perangkat'
    }, {
      k: 'Jumlah perangkat',
      v: assets.length
    }, {
      k: 'Rentang data',
      v: `${r.label} · interval ${Math.round(r.stepMin)} menit`
    }, {
      k: 'Dibuat',
      v: stempel()
    }, {
      k: 'Catatan SLA',
      v: 'Availability mengikuti Kontrak SLA aset yang periodenya beririsan dengan rentang; tanpa kontrak dihitung untuk bulan tanggal Sampai (24 jam × hari, dikurangi Maintenance Window). Tidak memakai Min/Max/Rata-rata.'
    }, {
      k: 'Catatan total trafik',
      v: _deviceTelemetry.BANDWIDTH_RULE.catatan
    }, ...(r.hourly ? [{
      k: 'Jenis data',
      v: DATA_PER_JAM
    }] : [])]
  }, {
    sheetName: 'Perangkat',
    columns: [{
      key: 'code',
      label: 'Kode',
      width: 11
    }, {
      key: 'name',
      label: 'Perangkat',
      width: 24
    }, {
      key: 'type',
      label: 'Tipe',
      width: 10
    }, {
      key: 'site',
      label: 'Site',
      width: 16
    }, {
      key: 'ip',
      label: 'IP',
      width: 15
    }, n('cpu_min', 'CPU Min %'), n('cpu_max', 'CPU Max %'), n('cpu_avg', 'CPU Avg %'), n('mem_min', 'RAM Min %'), n('mem_max', 'RAM Max %'), n('mem_avg', 'RAM Avg %'), n('disk_min', 'Disk Min %'), n('disk_max', 'Disk Max %'), n('disk_avg', 'Disk Avg %'), n('lat_min', 'Latensi Min ms', 13), n('lat_max', 'Latensi Max ms', 13), n('lat_avg', 'Latensi Avg ms', 13), n('bw_in_avg', 'Trafik In Avg Mbps', 17), n('bw_in_max', 'Trafik In Max Mbps', 17), n('bw_out_avg', 'Trafik Out Avg Mbps', 18), n('bw_out_max', 'Trafik Out Max Mbps', 18), {
      key: 'port',
      label: 'Port',
      width: 11
    }, n('sla', 'Availability %', 14), n('sla_target', 'Target SLA %', 13), {
      key: 'sla_risk',
      label: 'Risiko SLA',
      width: 14
    }],
    rows
  }];
  unduh((0, _xlsx.buildWorkbook)(sheets), `report-it-infrastructure-${r.key}.xlsx`);
}

// ── PDF ─────────────────────────────────────────────────────────────────────
/**
 * Grafik garis sebagai SVG mentah. Ditulis sendiri, bukan memotret komponen di
 * layar: grafik layar memakai ukuran piksel layar, sedangkan halaman cetak
 * butuh ukuran yang menyesuaikan lebar kertas — gambar hasil potret akan buram.
 */
function svgLine(series, keys, opsi = {}) {
  const W = 760,
    H = opsi.h || 150,
    L = 46,
    B = 22,
    T = 10;
  const all = keys.flatMap(k => series.map(p => Number(p[k.key]) || 0));
  const max = Math.max(1, ...all),
    min = Math.min(0, ...all);
  const x = i => L + i / Math.max(1, series.length - 1) * (W - L - 8);
  const y = v => T + (1 - (v - min) / Math.max(1e-9, max - min)) * (H - T - B);
  const grid = [0, 0.25, 0.5, 0.75, 1].map(f => {
    const v = min + f * (max - min);
    return `<line x1="${L}" y1="${y(v)}" x2="${W - 8}" y2="${y(v)}" stroke="#E2E8F0" stroke-dasharray="3 3"/>` + `<text x="${L - 6}" y="${y(v) + 3}" font-size="9" fill="#64748B" text-anchor="end">${Math.round(v)}</text>`;
  }).join('');
  const garis = keys.map(k => `<polyline fill="none" stroke="${k.color}" stroke-width="1.6" points="${series.map((p, i) => `${x(i)},${y(Number(p[k.key]) || 0)}`).join(' ')}"/>`).join('');
  const tiap = Math.max(1, Math.floor(series.length / 6));
  const sumbu = series.filter((_, i) => i % tiap === 0).map((p, j) => `<text x="${x(j * tiap)}" y="${H - 6}" font-size="9" fill="#64748B" text-anchor="middle">${esc(p.t)}</text>`).join('');
  const legenda = keys.length > 1 ? `<g>${keys.map((k, i) => `<rect x="${L + i * 90}" y="${T - 4}" width="9" height="3" fill="${k.color}"/>` + `<text x="${L + i * 90 + 13}" y="${T}" font-size="9" fill="#334155">${esc(k.label)}</text>`).join('')}</g>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" xmlns="http://www.w3.org/2000/svg">${grid}${garis}${sumbu}${legenda}</svg>`;
}

/**
 * Halaman cetak. PDF dihasilkan lewat dialog cetak peramban (Simpan sebagai
 * PDF) — tanpa pustaka tambahan, dan hasilnya memakai mesin teks peramban
 * sehingga tulisannya tetap tajam dan bisa dicari, bukan gambar.
 */
function printNmsPdf(data) {
  const {
    asset,
    range,
    metrik,
    ifaces,
    sla
  } = data;
  const kartu = m => `
    <div class="kartu">
      <div class="judul"><b>${esc(m.label)}</b>
        <span class="angka">min ${m.min}${m.unit} · max ${m.max}${m.unit} · rata-rata ${m.avg}${m.unit}</span></div>
      ${svgLine(m.series, [{
    key: 'v',
    label: m.label,
    color: '#1E3ABA'
  }])}
      <div class="oid">${esc(m.oid)}</div>
    </div>`;
  const ifKartu = i => `
    <div class="kartu">
      <div class="judul"><b>${esc(i.name)}</b>
        <span class="angka">${i.status === 'up' ? 'UP' : 'DOWN'} · ${i.speed} Mbps ·
        in avg ${i.masuk?.avg ?? 0} / max ${i.masuk?.max ?? 0} Mbps ·
        out avg ${i.keluar?.avg ?? 0} / max ${i.keluar?.max ?? 0} Mbps · error ${i.errors}</span></div>
      ${i.status === 'up' ? svgLine(i.series, [{
    key: 'in',
    label: 'Masuk',
    color: '#1E3ABA'
  }, {
    key: 'out',
    label: 'Keluar',
    color: '#14B8A6'
  }]) : '<div class="kosong">Interface down — tidak ada trafik yang tercatat.</div>'}
    </div>`;
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8">
<title>Monitoring ${esc(asset.name)} — ${esc(range.label)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: system-ui, "Segoe UI", Arial, sans-serif; color:#111827; margin:0; font-size:12px; }
  h1 { font-size:18px; margin:0 0 2px; }
  .sub { color:#64748B; font-size:11px; margin-bottom:12px; }
  .meta { width:100%; border-collapse:collapse; margin-bottom:14px; }
  .meta td { border:1px solid #E2E8F0; padding:5px 8px; font-size:11px; }
  .meta td:first-child { background:#F1F5F9; width:150px; color:#334155; }
  h2 { font-size:13px; margin:16px 0 8px; padding-bottom:4px; border-bottom:2px solid #1E3ABA; }
  .kartu { border:1px solid #E2E8F0; border-radius:6px; padding:8px 10px; margin-bottom:10px; page-break-inside:avoid; }
  .judul { display:flex; justify-content:space-between; align-items:baseline; font-size:12px; margin-bottom:2px; }
  .angka { color:#64748B; font-size:10.5px; font-family:ui-monospace,Consolas,monospace; }
  .oid { color:#94A3B8; font-size:9.5px; font-family:ui-monospace,Consolas,monospace; }
  .kosong { color:#DC2626; font-size:11px; padding:22px 0; text-align:center; }
  table.sla { width:100%; border-collapse:collapse; }
  table.sla td { border:1px solid #E2E8F0; padding:5px 8px; font-size:11px; }
  table.sla td:first-child { background:#F1F5F9; width:260px; }
  .nb { color:#64748B; font-size:10px; line-height:1.5; margin-top:6px; }
  .kaki { margin-top:16px; border-top:1px solid #E2E8F0; padding-top:6px; color:#94A3B8; font-size:9.5px; }
</style></head><body>
<h1>Laporan Monitoring Perangkat</h1>
<div class="sub">${esc(asset.name)} · ${esc(asset.code)} · ${esc(range.label)}</div>
<table class="meta">
  <tr><td>Perangkat</td><td>${esc(asset.name)} (${esc(asset.code)})</td></tr>
  <tr><td>Tipe · Vendor · Model</td><td>${esc([asset.type, asset.vendor, asset.model].filter(Boolean).join(' · '))}</td></tr>
  <tr><td>IP · Site</td><td>${esc(asset.ip || '—')} · ${esc(asset.site || '—')}</td></tr>
  <tr><td>Rentang data</td><td>${esc(range.label)} · ${range.points} titik · interval ${Math.round(range.stepMin)} menit</td></tr>
  ${range.hourly ? `<tr><td>Jenis data</td><td>${esc(DATA_PER_JAM)}</td></tr>` : ''}
  <tr><td>Dibuat</td><td>${esc(data.dibuat)}</td></tr>
</table>

<h2>Metrik perangkat</h2>
${metrik.map(kartu).join('')}

<h2>Interface</h2>
${ifaces.length ? ifaces.map(ifKartu).join('') : '<div class="kosong">Aset ini tidak punya interface yang dipantau.</div>'}

<h2>Total trafik perangkat</h2>
<div class="kartu">
  <div class="judul"><b>Total semua port</b>
    <span class="angka">kapasitas ${data.bandwidth.kapasitas} Mbps ·
    in avg ${data.bandwidth.masuk?.avg ?? 0} / max ${data.bandwidth.masuk?.max ?? 0} Mbps ·
    out avg ${data.bandwidth.keluar?.avg ?? 0} / max ${data.bandwidth.keluar?.max ?? 0} Mbps</span></div>
  ${data.bandwidth.series.length ? svgLine(data.bandwidth.series, [{
    key: 'in',
    label: 'Masuk',
    color: '#1E3ABA'
  }, {
    key: 'out',
    label: 'Keluar',
    color: '#14B8A6'
  }]) : '<div class="kosong">Tidak ada port yang dipantau.</div>'}
  <div class="oid">${esc(_deviceTelemetry.BANDWIDTH_RULE.catatan)}</div>
</div>

<h2>SLA — Availability</h2>
<table class="sla">
  ${slaRows(sla).map(([k, v], i, arr) => `<tr><td>${i === arr.length - 1 ? `<b>${esc(k)}</b>` : esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}
</table>
<div class="nb">
  SLA tidak memakai Min/Max/Rata-rata. Rata-rata availability menyamakan satu kali mati panjang dengan
  putus-nyambung berkali-kali, padahal dampaknya ke layanan berbeda jauh.<br>
  Angka SLA dihitung dengan mesin yang sama dengan halaman Kontrak SLA.
</div>

<div class="kaki">ESOPT · AtlasOne — laporan dibuat ${esc(data.dibuat)}</div>
</body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  // Menunggu gambar/teks selesai ditata sebelum dialog cetak muncul; tanpa jeda
  // ini sebagian peramban mencetak halaman yang masih kosong.
  w.onload = () => setTimeout(() => w.print(), 250);
  return true;
}
});
