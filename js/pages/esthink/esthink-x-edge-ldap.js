// Directory (LDAP/AD) — port of HEAD:EdgeCompliance.jsx (DirectoryLdap)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-edge-ldap', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var L = X.LDAP;
  var body = h`
    ${ui.inlineNotice({ tone: 'info', body: 'LDAP/AD hanya tersedia di mode Edge (ADR-33, [PROPOSED]). SSO untuk mode cloud masih roadmap.' })}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
      ${ui.kpiCard({ label: 'Status koneksi', value: L.status, tone: 'up', icon: 'Network' })}
      ${ui.kpiCard({ label: 'Pengguna tersinkron', value: String(L.users), icon: 'Users', sub: 'sinkron terakhir ' + L.lastSync })}
    </div>
    ${ui.sectionCard({ title: 'Koneksi', body: h`
      ${[['Host', L.host], ['Base DN', L.baseDn]].map(function (kv) {
        return h`<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-300)">${kv[0]}</span><span style="font-family:var(--font-mono)">${kv[1]}</span></div>`;
      })}` })}
    ${ui.sectionCard({ title: 'Pemetaan group → role', style: 'margin-top:14px', body: h`
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
        ${L.mapping.map(function (m) {
          return h`<div class="card" style="padding:12px 14px">
            <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${m.group}</div>
            <div style="font-size:12.5px;font-weight:600;margin-top:4px">→ ${m.role}</div>
          </div>`;
        })}
      </div>` })}`;
  el.innerHTML = String(ui.esthinkPage({ title: 'Directory (LDAP/AD)', domain: 'Edge & Compliance', subtitle: 'Koneksi direktori lokal, pemetaan group ke role, dan sinkronisasi pengguna', body: body }));
  return function () {};
});
