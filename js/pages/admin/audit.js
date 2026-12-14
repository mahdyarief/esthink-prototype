// Audit Platform — replaces HEAD:src/screens/admin/panels.jsx PlatformAudit
// Libs: lib/shell.js, lib/adminAudit.js
App.page('admin/audit', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var SH, AA;
  try { SH = await App.lib('lib/shell.js'); AA = await App.lib('lib/adminAudit.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var EVENT = {
    started: { label: 'dibuka' }, ended: { label: 'ditutup manual' }, logout: { label: 'ditutup saat logout' }
  };
  function dt(ts) { return ts ? new Date(ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function render() {
    var admin = AA.adminAuditLog().map(function (r) {
      return { at: r.at, actor: r.actor, company: r.company, action: r.action, target: r.target, detail: r.detail, kind: 'platform' };
    });
    var sessions = SH.supportLog().map(function (s) {
      var ev = EVENT[s.event];
      return {
        at: s.endedAt || s.startedAt, actor: s.actor, company: s.tenantName,
        action: ev ? 'Sesi dukungan ' + ev.label : 'Sesi dukungan',
        target: (SH.PRODUCTS[s.product] || {}).label || s.product,
        detail: (SH.MODE_LABEL[s.mode] || s.mode) + (s.reason ? ' · alasan: ' + s.reason : ''),
        kind: 'session'
      };
    });
    var rows = admin.concat(sessions).sort(function (a, b) { return b.at - a.at; });
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Audit Platform</h1>
        <div class="page-sub">Apa yang Estrada lakukan <b>terhadap</b> company — lisensi, kuota, pengguna, dan sesi dukungan. Audit di dalam data satu tenant tetap berada di aplikasi produk.</div>
      </div>
      <div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:9px">${App.icon('Archive', 14, { style: 'color:var(--text-300)' })}<span class="sect-lbl">Jejak lintas company</span><span style="margin-left:auto;font-size:11.5px;color:var(--text-300)">${rows.length} peristiwa</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Waktu</th><th>Aktor</th><th>Company</th><th>Tindakan</th><th>Objek</th><th>Rincian</th></tr></thead>
          <tbody>
            ${rows.length === 0 ? h`<tr><td colSpan="6" style="text-align:center;color:var(--text-300);padding:24px">Belum ada tindakan platform yang tercatat.</td></tr>` : ''}
            ${rows.map(function (r) {
              return h`<tr>
                <td class="mono" style="font-size:11.5px">${dt(r.at)}</td>
                <td style="font-size:12px">${r.actor}</td>
                <td style="font-size:12px;font-weight:600;color:var(--text-100)">${r.company || '—'}</td>
                <td><span class="${r.kind === 'session' ? 'badge badge-warn' : 'badge badge-up'}">${r.action}</span></td>
                <td style="font-size:12px">${r.target || '—'}</td>
                <td style="font-size:12px;color:var(--text-200)">${r.detail || '—'}</td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>
    </div>`);
  }
  render();
  return function () {};
});
