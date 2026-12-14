// Healthcare · Mobile (mobile technician) — port of HEAD:src/screens/HcMobile.jsx. Static mockup, no libs.
App.page('hc-mobile', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var inpStyle = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:7px;padding:8px 10px;font-size:12px;color:var(--text-100);box-sizing:border-box;font-family:var(--font-mono)';
  var READYCHK = [
    ['Ventilator terkalibrasi', true], ['Monitor tersambung', true], ['Gas medis cukup', true], ['Sterilisasi ruang', false]
  ];
  function phone(title, accent, inner) {
    return h`<div style="max-width:320px;margin:0 auto;border:8px solid var(--bg-elevated);border-radius:28px;background:var(--bg-surface);box-shadow:var(--shadow-md);overflow:hidden">
      <div style="background:${accent};color:#fff;padding:10px 16px;display:flex;align-items:center;gap:8px">
        ${icon('Smartphone', 14)}<span style="font-size:12px;font-weight:700">${title}</span>
        <span style="margin-left:auto;font-family:var(--font-mono);font-size:10px;opacity:.85">09:42</span>
      </div>
      <div style="padding:14px">${inner}</div>
    </div>`;
  }
  function field(label, inner) {
    return h`<div style="margin-bottom:11px"><div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px">${label}</div>${inner}</div>`;
  }
  var wardInner = h`${field('Minta alat', h`<div style="${inpStyle};display:flex;justify-content:space-between;align-items:center"><span>Infusion Pump × 2</span><span style="color:var(--text-300)">▾</span></div>`)}
    <button type="button" class="btn" style="width:100%;font-size:12px;margin-bottom:12px">Kirim Permintaan</button>
    ${field('Checklist kesiapan ruang', READYCHK.map(function (c) {
      var ok = c[1];
      return h`<div style="display:flex;align-items:center;gap:8px;padding:4px 0">
        <span style="width:16px;height:16px;border-radius:4px;border:1.5px solid ${ok ? 'var(--up)' : 'var(--border-base)'};background:${ok ? 'var(--up)' : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0">${ok ? icon('CheckCircle', 11, { style: 'color:#fff' }) : ''}</span>
        <span style="font-size:11.5px;color:${ok ? 'var(--text-200)' : 'var(--text-300)'}">${c[0]}</span>
      </div>`;
    }))}
    <button type="button" class="btn-ghost" style="width:100%;margin-top:6px;font-size:12px;display:flex;align-items:center;justify-content:center;gap:6px;color:var(--warn)">${icon('AlertTriangle', 13)} Lapor Masalah Alat</button>`;
  var techInner = h`<div style="background:var(--warn-dim);border:1px solid rgba(245,158,11,0.25);border-radius:8px;padding:10px 12px;margin-bottom:12px">
        <div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--warn)">WO-HC-205 · Kalibrasi</div>
        <div style="font-size:11.5px;color:var(--text-200);margin-top:3px">HC-INF-11 — Infusion Pump jatuh tempo kalibrasi</div>
      </div>
      ${field('Tahapan', h`<div style="display:flex;gap:5px;flex-wrap:wrap">${['Diterima', 'Dikerjakan', 'Evidence', 'Verifikasi'].map(function (s, i) { return h`<span class="badge ${i === 1 ? 'badge-cyan' : 'badge-info'}" style="font-size:9px">${s}</span>`; })}</div>`)}
      ${field('Hasil kalibrasi', h`<div style="${inpStyle}">Deviasi ±0,8% — dalam toleransi</div>`)}
      ${field('Label kalibrasi berikutnya', h`<div style="${inpStyle}">2027-07-28</div>`)}
      ${field('Evidence (foto/sertifikat)', h`<div style="display:flex;gap:6px">${['📷', '📄', '＋'].map(function (e) { return h`<div style="width:52px;height:52px;border-radius:7px;border:1px dashed var(--border-base);background:var(--bg-overlay);display:flex;align-items:center;justify-content:center;font-size:18px;color:var(--text-300)">${e}</div>`; })}</div>`)}
      <button type="button" class="btn" style="width:100%;margin-top:4px;font-size:12px">Selesaikan &amp; Minta Verifikasi</button>`;
  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div><h1 class="page-title">Healthcare · Mobile</h1><div class="page-sub">Mockup app perawat/ward &amp; teknisi biomedis</div></div>
    </div>
    <div class="card p-[15px] gap-0" style="margin-bottom:16px;border-left:3px solid var(--cyan)">
      <div style="font-size:11.5px;color:var(--text-200);line-height:1.6;display:flex;align-items:center;gap:8px">
        ${icon('ClipboardList', 14, { style: 'color:var(--cyan);flex-shrink:0' })}
        <span>Ward user (perawat): <b>minta alat · lapor masalah · checklist kesiapan ruang</b>. Teknisi biomedis: <b>jalankan work order kalibrasi/perbaikan</b> + evidence. Terhubung ke Ticketing &amp; alokasi alat.</span>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start">
      ${phone('Perawat — ICU Lantai 2', 'var(--cyan)', wardInner)}
      ${phone('Teknisi Biomedis — WO', 'var(--warn)', techInner)}
    </div>
  </div>`);
  return function () {};
});
