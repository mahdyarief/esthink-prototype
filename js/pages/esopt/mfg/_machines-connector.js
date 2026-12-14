// Connector Registry (mfg domain) — port of HEAD:src/components/ConnectorRegistry.jsx (domain='mfg').
// Libs: lib/connectors.js, lib/deviceProfiles.js, lib/telegraf.js (loadAgents).
// mountMfgConnectorRegistry(host, tenantId, domain) -> cleanup; owns its listeners/state.
window.mountMfgConnectorRegistry = function (host, tenantId, domain) {
  var h = App.h, icon = App.icon;
  var C = null, profiles = [], agents = [];
  var EMPTY = { name: '', protocol: '', pattern: '', endpoint: '', secretRef: '', schedule: '60', agent: '', profileId: '', allowList: '', minimizationReviewed: false };
  var TITLE = { mfg: 'OT Connectivity — Connector Registry', hc: 'Connector Registry — Sensor, RTLS & HIS', bld: 'Integrasi BMS — Connector Registry' };
  var st = { rows: [], showForm: false, editing: null, form: Object.assign({}, EMPTY), confirmDel: null, disposed: false, ready: false };
  function field(label, hint, control, wide, fid) {
    return h`<label for="${fid}" style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}${hint ? h`<span style="font-size:10.5px"> — ${hint}</span>` : ''}</span>${control}</label>`;
  }
  function inp(fid, name, val, attrs) {
    var extra = attrs ? App.raw(attrs) : '';
    return h`<input id="${fid}" class="input" data-cf="${name}" value="${val == null ? '' : val}" ${extra}/>`;
  }
  function sel(fid, name, val, opts) {
    return h`<select id="${fid}" class="select w-full" data-cf="${name}" style="cursor:pointer">${opts.map(function (o) { return h`<option value="${o.v}"${o.v === val ? ' selected' : ''}>${o.l}</option>`; })}</select>`;
  }
  function render() {
    if (!C || st.disposed) return;
    var protocols = C.PRD_PROTOCOLS[domain] || [];
    var count = {}; st.rows.forEach(function (r) { count[r.status] = (count[r.status] || 0) + 1; });
    var statusLine = Object.keys(C.CONN_STATUS).map(function (k) { return (count[k] || 0) + ' ' + C.CONN_STATUS[k].l; }).join(' · ');
    var formHtml = '';
    if (st.showForm) {
      var f = st.form;
      var canSave = f.name.trim() && f.protocol && f.endpoint.trim();
      formHtml = h`<div data-action="conn-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center">
        <div role="dialog" aria-modal="true" aria-label="${st.editing ? 'Edit Konektor' : 'Tambah Konektor'}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:620px;max-width:94vw;max-height:90vh;overflow-y:auto;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editing ? 'Edit Konektor ' + st.editing.code : 'Tambah Konektor'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="conn-close">${icon('X', 14)}</button></div>
          <div style="padding:20px;display:grid;grid-template-columns:1fr 1fr;gap:14px">
            ${field('Nama Konektor', null, inp('conn-name', 'name', f.name, 'placeholder="cth. PLC Line Assembly"'), true, 'conn-name')}
            ${field('Protokol', null, sel('conn-protocol', 'protocol', f.protocol, protocols.map(function (p) { return { v: p, l: p + (C.isMvpProtocol(domain, p) ? '' : ' (post-MVP)') }; })), false, 'conn-protocol')}
            ${field('Pola Integrasi', 'PRD §12.1', sel('conn-pattern', 'pattern', f.pattern, C.PATTERNS.map(function (p) { return { v: p, l: p }; })), false, 'conn-pattern')}
            ${field('Endpoint / Alamat Sumber', null, inp('conn-endpoint', 'endpoint', f.endpoint, 'placeholder="cth. opc.tcp://10.0.0.5:4840 · mqtts://broker:8883 · 10.0.0.9:502"'), true, 'conn-endpoint')}
            ${field('Referensi Secret', 'ID di secret store, bukan password', inp('conn-secretRef', 'secretRef', f.secretRef, 'placeholder="cth. sec/mfg/opcua-cert" autocomplete="off"'), false, 'conn-secretRef')}
            ${field('Jadwal / Interval (detik)', null, inp('conn-schedule', 'schedule', f.schedule, 'type="number" min="1"'), false, 'conn-schedule')}
            ${field('Site Collector (agent)', 'untuk Modbus/OPC-UA/BACnet/KNX', sel('conn-agent', 'agent', f.agent, [{ v: '', l: '— tanpa agent (langsung) —' }].concat(agents.map(function (a) { return { v: a.name, l: a.name + ' · ' + a.site }; }))), false, 'conn-agent')}
            ${field('Mapping (Device Profile Type)', null, sel('conn-profileId', 'profileId', f.profileId, [{ v: '', l: '— pilih template mapping —' }].concat(profiles.map(function (p) { return { v: p.id, l: p.assetType + ' · ' + p.name + ' (' + p.protocol + ')' }; }))), false, 'conn-profileId')}
            ${f.protocol && !C.isMvpProtocol(domain, f.protocol) ? h`<div style="grid-column:1 / -1;font-size:11px;color:var(--warn);background:var(--bg-overlay);border-radius:6px;padding:8px 10px">${f.protocol} ada di PRD, tetapi di luar daftar protokol MVP yang sudah diputuskan. Connector bisa didaftarkan, adapternya menyusul setelah MVP.</div>` : ''}
          </div>
          <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="font-size:10.5px;color:var(--text-300)">${st.editing ? '' : 'Connector baru berstatus Dinonaktifkan sampai diaktifkan & lolos uji.'}</span><div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" data-action="conn-close">Batal</button><button type="button" class="btn-sm" data-action="conn-save"${canSave ? '' : ' disabled'}>${st.editing ? 'Simpan' : 'Tambah'}</button></div></div>
        </div></div>`;
    }
    var confirmHtml = '';
    if (st.confirmDel) {
      confirmHtml = h`<div data-action="conn-del-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:95;display:flex;align-items:center;justify-content:center"><div role="alertdialog" aria-modal="true" aria-label="Hapus konektor" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:400px;max-width:92vw;padding:20px"><div style="font-size:14px;font-weight:700;color:var(--text-100);margin-bottom:8px">Hapus ${st.confirmDel.code}?</div><div style="font-size:12px;color:var(--text-300);margin-bottom:16px">Data yang sudah masuk tetap tersimpan; connector berhenti membaca dari ${st.confirmDel.endpoint}. Untuk jeda sementara, gunakan Nonaktifkan.</div><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="conn-del-cancel">Batal</button><button type="button" class="btn-sm-destructive" data-action="conn-del-ok">Hapus</button></div></div></div>`;
    }
    host.innerHTML = String(h`<div class="card p-0" style="overflow:hidden;margin-bottom:16px">
      <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="sect-lbl" style="display:flex;align-items:center;gap:6px">${icon('Cpu', 13, { style: 'color:var(--cyan)' })} ${TITLE[domain] || 'Connector Registry'}</span><span style="font-size:11px;color:var(--text-300)">${statusLine}</span><button type="button" class="btn-sm" style="margin-left:auto" data-action="conn-add">${icon('Plus', 13)} Tambah Konektor</button></div>
      <div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Nama / Endpoint</th><th>Protokol</th><th>Pola</th><th>Status</th><th>Eksekusi Terakhir</th><th>Rekaman</th><th>Error Terakhir</th><th>Aksi</th></tr></thead><tbody>
      ${st.rows.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada connector — klik Tambah Konektor</td></tr>` : st.rows.map(function (c) {
        var cs = C.CONN_STATUS[c.status] || {};
        return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);white-space:nowrap">${c.code}</td><td><div style="font-size:12px;color:var(--text-100)">${c.name}</div><div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${c.endpoint}</div></td><td style="white-space:nowrap"><span class="tag" style="font-size:9.5px">${c.protocol}</span>${!C.isMvpProtocol(domain, c.protocol) ? h`<span class="badge badge-warn" style="font-size:8.5px;margin-left:4px" title="Ada di PRD, di luar daftar protokol MVP">post-MVP</span>` : ''}</td><td style="font-size:11px;color:var(--text-300)">${c.pattern}</td><td><span class="badge ${cs.c || ''}" style="font-size:9px">${cs.l || c.status}</span></td><td style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);white-space:nowrap">${C.fmtRun(c.lastRun)}</td><td style="font-size:10.5px;font-family:var(--font-mono);color:var(--text-200);white-space:nowrap">${Number(c.records || 0).toLocaleString('id-ID')}${c.rejected ? h`<span style="color:var(--warn)"> · ${c.rejected} ditolak</span>` : ''}</td><td style="font-size:10.5px;color:${c.lastError ? 'var(--down)' : 'var(--text-300)'};max-width:220px">${c.lastError || '—'}</td><td><div style="display:flex;gap:4px"><button type="button" class="btn-sm-ghost" title="Uji koneksi" aria-label="Uji ${c.code}" data-action="conn-test" data-id="${c.id}"${c.status === 'disabled' ? ' disabled' : ''} style="padding:3px 7px">${icon('RefreshCw', 12)}</button><button type="button" class="btn-sm-ghost" title="${c.status === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'}" aria-label="${c.status === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'} ${c.code}" data-action="conn-toggle" data-id="${c.id}" style="padding:3px 7px;color:${c.status === 'disabled' ? 'var(--up)' : 'var(--text-300)'}">${icon('Power', 12)}</button><button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${c.code}" data-action="conn-edit" data-id="${c.id}" style="padding:3px 7px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${c.code}" data-action="conn-del" data-id="${c.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
      })}
      </tbody></table></div></div>
      <div style="padding:8px 16px;font-size:10.5px;color:var(--text-300);font-style:italic;border-top:1px solid var(--border-dim)">Semua connector read-only/inbound — ESOPT tidak menulis balik ke ${domain === 'bld' ? 'BMS/VMS/access control' : domain === 'hc' ? 'HIS/RTLS/peralatan medis' : 'PLC/SCADA/MES'}. Secret disimpan di secret store; di sini hanya referensinya. Uji koneksi = simulasi prototype.</div>
      ${formHtml}${confirmHtml}</div>`);
  }
  function refresh() { st.rows = C.connectorsFor(tenantId, domain); render(); }
  function byId(id) { return st.rows.find(function (r) { return r.id === id; }); }
  function runTest(c) { C.updateConnector(tenantId, c.id, C.testConnector(c)); refresh(); }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'), row = t.getAttribute('data-id') ? byId(t.getAttribute('data-id')) : null;
    if (act === 'conn-backdrop' && e.target === t) { st.showForm = false; render(); }
    else if (act === 'conn-del-backdrop' && e.target === t) { st.confirmDel = null; render(); }
    else if (act === 'conn-add') { var pr = C.PRD_PROTOCOLS[domain] || []; st.editing = null; st.form = Object.assign({}, EMPTY, { protocol: pr[0] || '', pattern: C.defaultPattern(pr[0]) }); st.showForm = true; render(); }
    else if (act === 'conn-close') { st.showForm = false; render(); }
    else if (act === 'conn-save') {
      var f = st.form; if (!f.name.trim() || !f.protocol || !f.endpoint.trim()) return;
      var rest = {}; Object.keys(f).forEach(function (k) { if (['id', 'code', 'status', 'lastRun', 'lastSuccess', 'lastError', 'records', 'rejected'].indexOf(k) === -1) rest[k] = f[k]; });
      if (st.editing) C.updateConnector(tenantId, st.editing.id, rest);
      else C.addConnector(tenantId, Object.assign({}, rest, { domain: domain, code: C.nextConnectorCode(tenantId, domain), status: 'disabled' }));
      st.showForm = false; refresh();
    }
    else if (act === 'conn-test' && row) runTest(row);
    else if (act === 'conn-toggle' && row) { if (row.status === 'disabled') runTest(row); else { C.updateConnector(tenantId, row.id, { status: 'disabled' }); refresh(); } }
    else if (act === 'conn-edit' && row) { st.editing = row; st.form = Object.assign({}, EMPTY, row); st.showForm = true; render(); }
    else if (act === 'conn-del' && row) { st.confirmDel = row; render(); }
    else if (act === 'conn-del-cancel') { st.confirmDel = null; render(); }
    else if (act === 'conn-del-ok' && st.confirmDel) { C.removeConnector(tenantId, st.confirmDel.id); st.confirmDel = null; refresh(); }
  }
  function onInput(e) {
    var c = e.target, k = c && c.getAttribute ? c.getAttribute('data-cf') : null; if (!k) return;
    st.form[k] = c.value;
    if (k === 'protocol') st.form.pattern = C.defaultPattern(c.value);
    if (st.form) { var b = host.querySelector('[data-action="conn-save"]'); if (b) b.disabled = !(st.form.name.trim() && st.form.protocol && st.form.endpoint.trim()); }
    if (k === 'protocol') render();
  }
  host.addEventListener('click', onClick); host.addEventListener('input', onInput);
  Promise.all([App.lib('lib/connectors.js'), App.lib('lib/deviceProfiles.js'), App.lib('lib/telegraf.js')]).then(function (r) {
    if (st.disposed) return;
    C = r[0]; profiles = r[1].profilesForDomain(tenantId, domain); agents = r[2].loadAgents(tenantId) || [];
    st.ready = true; refresh();
  }).catch(function (err) { if (!st.disposed) host.innerHTML = String(h`<div style="padding:16px;color:var(--down);font-size:12px">${err.message}</div>`); });
  return function cleanup() { st.disposed = true; host.removeEventListener('click', onClick); host.removeEventListener('input', onInput); };
};
