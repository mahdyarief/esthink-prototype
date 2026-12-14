// Sesi Dukungan — replaces HEAD:src/screens/admin/panels.jsx SupportSessions
// Libs: lib/shell.js
App.page('admin/support-sessions', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var SH;
  try { SH = await App.lib('lib/shell.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var EVENT = {
    started: { label: 'dibuka', cls: 'badge-warn' },
    ended: { label: 'ditutup manual', cls: 'badge-up' },
    logout: { label: 'ditutup saat logout', cls: 'badge-up' }
  };
  function dt(ts) { return ts ? new Date(ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'; }
  var timer = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function render() {
    var active = SH.getSupportSession();
    var log = SH.supportLog();
    stopTimer();
    if (active) timer = setInterval(function () { render(); }, 1000);
    el.innerHTML = String(h`<div style="display:grid;gap:18px">
      <div class="card" style="padding:15px 17px">
        <div style="display:flex;align-items:center;gap:9px;margin-bottom:10px">${App.icon('KeyRound', 14, { style: 'color:var(--text-300)' })}<span class="sect-lbl">Sesi berjalan</span></div>
        ${active ? h`<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <span class="badge badge-warn">berjalan</span>
          <div>
            <div style="font-size:13px;font-weight:600;color:var(--text-100)">${active.tenantName} · ${(SH.PRODUCTS[active.product] || {}).label || ''}</div>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${active.actor} · ${SH.MODE_LABEL[active.mode] || active.mode} · alasan: ${active.reason} · mulai ${SH.startedAtLabel(active)} · berjalan ${SH.elapsedLabel(active)}</div>
          </div>
          <button type="button" class="btn-sm-ghost" style="margin-left:auto" data-action="stop-session">Hentikan paksa</button>
        </div>` : h`<div style="font-size:12.5px;color:var(--text-300)">Tidak ada sesi yang berjalan.</div>`}
      </div>
      <div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim)">
          <span class="sect-lbl">Riwayat akses</span>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:4px">Sesi tidak berakhir sendiri — setiap pembukaan dan penutupan tercatat beserta lamanya. Inilah jejak yang ditanyakan pada review keamanan.</div>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Waktu</th><th>Aktor</th><th>Tenant</th><th>Produk</th><th>Mode</th><th>Alasan</th><th>Lama</th><th>Peristiwa</th></tr></thead>
          <tbody>
            ${log.length === 0 ? h`<tr><td colSpan="8" style="text-align:center;color:var(--text-300);padding:22px">Belum ada sesi dukungan yang pernah dibuka.</td></tr>` : ''}
            ${log.map(function (s) {
              var ev = EVENT[s.event] || { label: s.event, cls: 'badge-up' };
              return h`<tr>
                <td class="mono" style="font-size:11.5px">${dt(s.endedAt || s.startedAt)}</td>
                <td style="font-size:12px">${s.actor}</td>
                <td style="font-size:12px;font-weight:600;color:var(--text-100)">${s.tenantName}</td>
                <td style="font-size:12px">${(SH.PRODUCTS[s.product] || {}).label || s.product}</td>
                <td style="font-size:12px">${SH.MODE_LABEL[s.mode] || s.mode}</td>
                <td style="font-size:12px;color:var(--text-200)">${s.reason || '—'}</td>
                <td class="mono" style="font-size:11.5px">${s.endedAt ? SH.durationLabel(s) : '—'}</td>
                <td><span class="badge ${ev.cls}">${ev.label}</span></td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>
    </div>`);
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    if (b.getAttribute('data-action') === 'stop-session') { SH.endSupportSession('ended'); render(); }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { el.removeEventListener('click', onClick); stopTimer(); };
});
