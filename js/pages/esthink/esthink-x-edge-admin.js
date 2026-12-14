// Edge Administration — port of HEAD:EdgeCompliance.jsx (EdgeAdmin)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-edge-admin', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, applied = false;
  function badge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }

  function render() {
    if (disposed) return;
    var E = X.EDGE_BOX;
    var H = [['CPU', E.health.cpu, 'Cpu'], ['GPU', E.health.gpu, 'Cpu'], ['RAM', E.health.ram, 'Server'], ['Disk', E.health.disk, 'HardDrive'], ['Suhu (°C)', E.health.temp, 'Thermometer']];
    function row(k, v) { return h`<div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">${k}</span><span style="text-align:right">${v}</span></div>`; }
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Edge Box berjalan 100% lokal dan siap air-gapped. Tidak ada remote access dari luar; update hanya lewat bundle bertanda tangan yang diunggah admin lokal.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin-top:14px">
        ${ui.sectionCard({ title: 'Mode deployment', body: h`
          <div style="font-size:16px;font-weight:700">${E.mode}</div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:4px">Computer vision tetap di VMS eksternal; Edge Box hanya menerima metadata.</div>` })}
        ${ui.sectionCard({ title: 'Lisensi (signed license file)', body: h`
          ${row('Status', badge(true, E.license.status))}
          ${row('Ditandatangani', E.license.signedBy)}
          ${row('Modul', E.license.modules)}
          ${row('Kuota site', String(E.license.sites))}
          ${row('Berlaku s.d.', E.license.until)}
          ${row('Hardware fingerprint', h`<span style="font-family:var(--font-mono)">${E.license.fingerprint}</span>`)}
          <button type="button" class="btn-sm-outline" style="margin-top:6px">${App.icon('KeyRound', 12)} Unggah license file</button>` })}
        ${ui.sectionCard({ title: 'Update bundle (offline)', body: h`
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Versi terpasang</span><span style="font-family:var(--font-mono)">${applied ? E.bundle.available.split(' ')[0] : E.bundle.current}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Bundle tersedia</span><span style="font-family:var(--font-mono)">${applied ? '—' : E.bundle.available}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Terakhir diterapkan</span><span style="font-family:var(--font-mono)">${applied ? '2026-11-30' : E.bundle.lastApplied}</span></div>
          <button type="button" class="btn-sm" data-action="edge-apply" ${applied ? 'disabled' : ''} style="margin-top:6px">${applied ? 'Sudah diterapkan' : 'Verifikasi tanda tangan & terapkan'}</button>` })}
        ${ui.sectionCard({ title: 'Backup', body: h`
          ${row('Terakhir', E.backup.last)}${row('Tujuan', E.backup.target)}${row('Status', badge(true, E.backup.status))}` })}
        ${ui.sectionCard({ title: 'Egress check', body: h`
          <div style="display:flex;align-items:center;gap:8px">${App.icon('Network', 16, { style: 'color:var(--up)' })}<span style="font-size:13px;font-weight:600">${E.egress.status}</span></div>
          <div style="font-size:11px;color:var(--text-300);margin-top:4px">Pemeriksaan terakhir ${E.egress.lastCheck}</div>` })}
      </div>
      ${ui.sectionCard({ title: 'Kesehatan box', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
          ${H.map(function (item) {
            var k = item[0], v = item[1], isTemp = k.indexOf('Suhu') === 0;
            return h`<div class="card" style="padding:12px 14px">
              <div style="display:flex;justify-content:space-between"><span style="font-size:11px;color:var(--text-300)">${k}</span>${App.icon(item[2], 13, { style: 'color:var(--cyan)' })}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700">${v}${isTemp ? '' : '%'}</div>
              ${isTemp ? '' : h`<div style="height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin-top:4px"><div style="width:${v}%;height:100%;background:${v > 85 ? 'var(--down)' : v > 70 ? 'var(--warn)' : 'var(--up)'}"></div></div>`}
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Edge Administration', domain: 'Edge & Compliance', subtitle: 'Mode deployment, lisensi offline, update bundle, backup, dan kesehatan Edge Box · ' + E.site, body: body }));
  }
  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="edge-apply"]') && !applied) { applied = true; render(); }
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
