// OT/BMS Gateway — port of HEAD:src/screens/esthink/expansion/EdgeCompliance.jsx (OtGateway)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-edge-ot', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  function badge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }
  var body = h`
    ${ui.inlineNotice({ tone: 'info', icon: 'Lock', body: h`Semua koneksi terkunci <b>read-only</b>. Tidak ada write-back atau perintah ke PLC, MES, atau BMS (ADR-31).` })}
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:14px">
      ${X.OT_DEVICES.map(function (d) {
        var ok = d.health === 'OK';
        return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${ok ? 'var(--up)' : 'var(--warn)'}">
          <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:12.5px;font-weight:600">${d.device}</span>${badge(ok, d.health)}</div>
          <div style="font-size:11px;color:var(--text-300);margin-top:2px">${d.site}</div>
          ${[['Protokol', d.protocol], ['Mode', 'Read-only'], ['Polling', d.poll], ['Terakhir terlihat', d.lastSeen]].map(function (kv) {
            return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:4px"><span style="color:var(--text-300)">${kv[0]}</span><span style="font-family:var(--font-mono);color:var(--text-100)">${kv[1]}</span></div>`;
          })}
        </div>`;
      })}
    </div>`;
  el.innerHTML = String(ui.esthinkPage({ title: 'OT/BMS Gateway', domain: 'Edge & Compliance', subtitle: 'Perangkat OT dan BMS yang dibaca lewat Edge Protocol Gateway (OPC-UA, MQTT, Modbus TCP, BACnet)', body: body }));
  return function () {};
});
