// Kesehatan Tenant — replaces HEAD:src/screens/admin/panels.jsx TenantHealth
// Libs: lib/licensing.js
App.page('admin/health', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC;
  try { LIC = await App.lib('lib/licensing.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var HEALTH = {
    'PT Lintas Tol Tbk': [{ k: 'SNMP Poller', ok: 142, bad: 3 }, { k: 'GPS / Telematics', ok: 48, bad: 2 }, { k: 'VMS (HikCentral)', ok: 11, bad: 1 }],
    'PT Andalan Solusi': [{ k: 'SNMP Poller', ok: 86, bad: 0 }, { k: 'GPS / Telematics', ok: 31, bad: 0 }],
    'PJR Polda Metro Jaya': [{ k: 'SNMP Poller', ok: 54, bad: 5 }],
    'Mandiri Taspen Finance': [{ k: 'SNMP Poller', ok: 72, bad: 1 }]
  };
  function rowsOf(c) { return HEALTH[c.name] || [{ k: 'Belum ada connector', ok: 0, bad: 0 }]; }
  function render() {
    var companies = LIC.loadCompanies();
    el.innerHTML = String(h`<div class="card p-0" style="overflow:hidden">
      <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim)">
        <div style="display:flex;align-items:center;gap:9px">${App.icon('Radio', 14, { style: 'color:var(--text-300)' })}<span class="sect-lbl">Kesehatan Tenant</span></div>
        <div style="font-size:11.5px;color:var(--text-300);margin-top:5px;line-height:1.5">Yang ditampilkan hanya jumlah dan status connector. Isi datanya milik tenant dan hanya terlihat lewat sesi dukungan.</div>
      </div>
      <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
        <thead><tr><th>Company</th><th>Modul domain</th><th>Connector</th><th>Sehat</th><th>Bermasalah</th></tr></thead>
        <tbody>${companies.map(function (c) {
          var rows = rowsOf(c);
          var mods = LIC.domainsIn(Array.from(LIC.companyMenus(c))).length;
          return rows.map(function (r, i) {
            return h`<tr>${i === 0 ? h`<td rowSpan="${rows.length}" style="font-weight:600;color:var(--text-100);vertical-align:top">${c.name}</td><td rowSpan="${rows.length}" class="mono" style="font-size:12px;vertical-align:top">${mods}</td>` : ''}<td style="font-size:12px">${r.k}</td><td class="mono" style="font-size:12px;color:var(--up)">${r.ok}</td><td>${r.bad > 0 ? h`<span class="badge badge-critical">${r.bad}</span>` : h`<span style="font-size:12px;color:var(--text-300)">0</span>`}</td></tr>`;
          });
        })}</tbody>
      </table></div></div>
    </div>`);
  }
  render();
  return function () {};
});
