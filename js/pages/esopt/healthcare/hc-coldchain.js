// Healthcare · Cold-Chain & Facility — port of HEAD:src/screens/HcColdchain.jsx (incl. ConnectorRegistry helper).
// Libs: lib/hcAssets.js, lib/hcOps.js, lib/connectors.js, lib/locationHierarchy.js; helper ../mfg/machines-connector.js (mountMfgConnectorRegistry).
App.page('hc-coldchain', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HA, HO, CONN, LH;
  try {
    var loaded = await Promise.all([App.lib('lib/hcAssets.js'), App.lib('lib/hcOps.js'), App.lib('lib/connectors.js'), App.lib('lib/locationHierarchy.js')]);
    HA = loaded[0]; HO = loaded[1]; CONN = loaded[2]; LH = loaded[3];
    await App.load('js/pages/esopt/mfg/components/machines-connector.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var sysColor = { 'HVAC & Utilities': 'var(--cyan)', 'Medical Gas': 'var(--up)', 'Critical Power': 'var(--warn)', 'Environmental': 'var(--cyan)', 'Facility Umum': 'var(--text-200)' };
  var ccColor = { ok: 'var(--up)', warn: 'var(--warn)', excursion: 'var(--down)', nodata: 'var(--text-300)' };
  var ccLabel = { ok: 'Normal', warn: 'Mendekati batas', excursion: 'Excursion', nodata: 'Data tidak tersedia' };
  var stLabel = { ok: 'Normal', warn: 'Perhatian', crit: 'Kritikal', nodata: 'Not Available' };
  var stBadge = { ok: 'badge-up', warn: 'badge-warn', crit: 'badge-critical', nodata: 'badge-unknown' };
  var nodes0 = LH.loadDomainNodes(tenantId, 'HC');
  var defaultSel = '';
  nodes0.forEach(function (x) { if (!defaultSel && x.levelCode === 'RUMAH_SAKIT') defaultSel = x.id; });
  if (!defaultSel && nodes0[0]) defaultSel = nodes0[0].id;
  var st = { nodes: nodes0, sel: defaultSel, caseForm: null };
  var modalHandle = null;
  var connCleanup = null;
  var uidInput = 0;
  function fmtWhen(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function field(label, control, wide) {
    var id = 'hccold-field-' + (++uidInput);
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control(id)}</label>`;
  }
  function modalFooter() {
    return h`<button type="button" class="btn-sm-outline" data-hccold-cancel>Batal</button><button type="button" class="btn-sm" data-hccold-save>Simpan</button>`;
  }
  function closeModal() { if (modalHandle) { var hd = modalHandle; modalHandle = null; hd.close(true); } }
  function caseBody() {
    var f = st.caseForm;
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Diakui oleh', function (id) { return h`<input id="${id}" class="input" data-hccold-case="ackBy" value="${f.ackBy || ''}"/>`; })}
      ${field('Tahapan alur', function (id) { return h`<input id="${id}" class="input" data-hccold-case="stage" style="color:var(--text-300)" readonly value="${HO.CASE_STAGES.join(' → ')}"/>`; })}
      ${field('Tindakan korektif', function (id) { return h`<input id="${id}" class="input" data-hccold-case="action" value="${f.action || ''}"/>`; }, true)}
      ${field('Hasil review quality', function (id) { return h`<input id="${id}" class="input" data-hccold-case="review" value="${f.review || ''}"/>`; }, true)}
      ${field('Keputusan stok (menutup kasus)', function (id) { return h`<select id="${id}" class="select w-full" data-hccold-case="decision"><option value=""${!f.decision ? ' selected' : ''}>— belum diputuskan —</option>${HO.CASE_DECISIONS.map(function (d) { return h`<option${d === f.decision ? ' selected' : ''}>${d}</option>`; })}</select>`; }, true)}
    </div>`;
  }
  function wireModal() {
    var hd = modalHandle; if (!hd) return;
    hd.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-hccold-cancel]')) { closeModal(); return; }
      if (e.target.closest && e.target.closest('[data-hccold-save]')) saveCase();
    });
    hd.el.addEventListener('input', function (e) {
      var t = e.target;
      var k = t.getAttribute && t.getAttribute('data-hccold-case');
      if (k && k !== 'stage') st.caseForm[k] = t.value;
    });
  }
  function openCase(u) {
    HO.ExcursionCases.add(tenantId, { code: HO.nextCaseCode(tenantId), unitCode: u.code, unitName: u.name, storageCat: u.storageCat, peak: u.temp, limit: u.tMin + '…' + u.tMax + '°C', opened: new Date().toISOString(), stage: 'Terbuka', ackBy: '', action: '', review: '', decision: '', source: 'Sensor/Connector' });
    render();
  }
  function saveCase() {
    var f = st.caseForm;
    var stage = f.decision ? 'Selesai' : f.review ? 'Review Quality' : f.action ? 'Tindakan Korektif' : f.ackBy ? 'Diakui' : 'Terbuka';
    HO.ExcursionCases.update(tenantId, f.id, { ackBy: f.ackBy, action: f.action, review: f.review, decision: f.decision, stage: stage, closed: f.decision ? new Date().toISOString() : null });
    st.caseForm = null;
    closeModal();
    render();
  }
  function render() {
    var nodes = st.nodes;
    var rows = LH.flatten(nodes);
    var selNode = null;
    nodes.forEach(function (n) { if (n.id === st.sel) selNode = n; });
    var path = selNode ? LH.pathOf(nodes, st.sel) : [];
    var scopeIds = {};
    if (selNode) {
      scopeIds[st.sel] = true;
      LH.descendantsOf(nodes, st.sel).forEach(function (d) { scopeIds[d.id] = true; });
    }
    var connectors = CONN.connectorsFor(tenantId, 'hc');
    function inScope(u) { return !u.loc_node || !selNode || scopeIds[u.loc_node]; }
    var assets = HA.loadHcAssets(tenantId).filter(HA.isFacility).filter(inScope).map(function (f) { return Object.assign({}, f, { st: HO.facilityStatus(f, connectors) }); });
    function bySys(sys) { return assets.filter(function (a) { return a.sys === sys; }); }
    var nWarn = assets.filter(function (a) { return a.st === 'warn'; }).length;
    var nCrit = assets.filter(function (a) { return a.st === 'crit'; }).length;
    var nNoData = assets.filter(function (a) { return a.st === 'nodata'; }).length;
    var coldUnits = HA.loadHcAssets(tenantId).filter(HA.isColdUnit).filter(inScope).map(function (u) { return Object.assign({}, u, { temp: HA.unitReading(u), st: HA.coldUnitStatus(u, connectors) }); });
    var excursions = coldUnits.filter(function (c) { return c.st === 'excursion'; });
    var noData = coldUnits.filter(function (c) { return c.st === 'nodata'; });
    var kpis = [
      { l: 'Facility Assets', v: assets.length, c: 'var(--cyan)', ic: 'Boxes' },
      { l: 'Perlu Perhatian', v: nWarn, c: nWarn ? 'var(--warn)' : 'var(--up)', ic: 'AlertTriangle' },
      { l: 'Kritikal', v: nCrit, c: nCrit ? 'var(--down)' : 'var(--up)', ic: 'AlertTriangle' },
      { l: 'Not Available', v: nNoData, c: nNoData ? 'var(--warn)' : 'var(--up)', ic: 'Gauge' }
    ];
    var cases = HO.ExcursionCases.load(tenantId);
    var critMin = HO.hcThreshold(tenantId, 'tempCritMin');
    function sysRows(sys) {
      var list = bySys(sys);
      if (!list.length) return h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Belum ada aset. Daftarkan di Asset Registry.</div>`;
      return list.map(function (f) {
        return h`<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border-dim)">
          <span style="flex:1;font-size:12px;color:var(--text-100)">${f.name}</span>
          <span style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${f.st === 'nodata' ? ui.notAvailable() : h`${f.reading}`}</span>
          <span class="badge ${stBadge[f.st]}" style="font-size:9px">${stLabel[f.st]}</span>
        </div>`;
      });
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Healthcare · Cold-Chain &amp; Facility</h1><div class="page-sub">Facility assets, HVAC &amp; utilities, medical gas, critical power &amp; environmental — per hierarki lokasi</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${icon('Building2', 13, { style: 'color:var(--cyan)' })} Lokasi (Hospital Hierarchy)
          <select class="select w-full" data-hccold-node style="margin-left:auto;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:4px 8px;font-size:11.5px;color:var(--text-100);cursor:pointer;max-width:260px">
            ${rows.map(function (g) { var pre = ''; for (var i = 0; i < g.depth; i++) pre += '  '; return h`<option value="${g.id}"${g.id === st.sel ? ' selected' : ''}>${pre}${g.name}</option>`; })}
          </select></div>
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:10.5px;color:var(--text-300)">
          ${path.map(function (p, i) { return h`<span style="display:inline-flex;align-items:center;gap:4px">${i > 0 ? icon('ChevronRight', 10) : ''}<span style="color:${i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)'}">${p.name}</span></span>`; })}
          <span style="margin-left:6px">· ${assets.length} facility asset</span>
        </div>
      </div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Boxes', 13, { style: 'color:var(--cyan)' })} Facility Assets — ${selNode ? selNode.name : ''}</div>
        ${assets.length ? h`<div style="overflow-x:auto"><div class="table-container"><table class="table dtable" style="width:100%">
          <thead><tr><th>Kode</th><th>Aset</th><th>Sistem</th><th>Lokasi</th><th>Criticality</th><th>Bacaan Terakhir</th><th>Connector</th><th>Status</th></tr></thead>
          <tbody>${assets.map(function (a) {
            return h`<tr>
              <td class="mono" style="color:var(--cyan)">${a.code}</td><td>${a.name}</td>
              <td><span style="font-size:11px;color:${sysColor[a.sys]}">${a.sys}</span></td>
              <td style="color:var(--text-300)">${a.ward || '—'}</td>
              <td><span class="badge ${HA.critOf(a) === 'Tinggi' ? 'badge-warn' : 'badge-info'}" style="font-size:9px">${HA.critOf(a)}</span></td>
              <td class="mono" style="font-size:11px">${a.st === 'nodata' ? ui.notAvailable() : h`${a.reading}`}</td>
              <td class="mono" style="font-size:10.5px;color:var(--text-300)">${a.connectorCode || 'belum ditautkan'}</td>
              <td><span class="badge ${stBadge[a.st]}" style="font-size:9px">${stLabel[a.st]}</span></td>
            </tr>`;
          })}</tbody>
        </table></div></div>` : h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Tidak ada facility asset pada node ini.</div>`}
        ${ui.sourceNote(h`Asset Registry (kelas Fasilitas &amp; Utilitas). Bacaan dari connector, nilai contoh di prototype.`)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Wind', 13, { style: 'color:var(--cyan)' })} HVAC &amp; Utilities Kritikal</div>${sysRows('HVAC & Utilities')}</div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Wind', 13, { style: 'color:var(--up)' })} Medical Gas</div>${sysRows('Medical Gas')}</div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Zap', 13, { style: 'color:var(--warn)' })} Critical Power</div>${sysRows('Critical Power')}</div>
        <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Activity', 13, { style: 'color:var(--cyan)' })} Environmental Monitoring</div>${sysRows('Environmental')}</div>
      </div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Thermometer', 13, { style: 'color:var(--cyan)' })} Cold-Chain Monitoring — ${selNode ? selNode.name : ''} (°C)</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">
          ${coldUnits.length === 0 ? h`<div style="grid-column:1 / -1;font-size:12px;color:var(--text-300);padding:8px 0">Belum ada unit cold-chain di lokasi ini. Daftarkan di Asset Registry dengan kelas Cold-chain Storage.</div>` : coldUnits.map(function (c) {
            return h`<div style="background:var(--bg-overlay);border:1px solid ${ccColor[c.st]}44;border-radius:8px;padding:12px 14px">
              <div style="font-size:11px;color:var(--text-300);margin-bottom:4px">${c.name} · ${c.ward || '—'}</div>
              <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:${ccColor[c.st]}">${c.st === 'nodata' ? '—' : c.temp + '°C'}</div>
              <div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px">rentang ${c.tMin}…${c.tMax}°C · profil v${c.profileVer || 1}</div>
              <div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px">${c.storageCat} · sensor ${c.connectorCode || '—'}</div>
              <div style="font-size:10px;color:${ccColor[c.st]};font-family:var(--font-mono);margin-top:4px;font-weight:600">${ccLabel[c.st]}</div>
            </div>`;
          })}
        </div>
        ${excursions.map(function (c) {
          var open = HO.openCaseOf(cases, c.code);
          return h`<div style="display:flex;align-items:center;gap:10px;margin-top:12px;padding:8px 12px;background:var(--down-dim);border-radius:7px">
            ${icon('AlertTriangle', 13, { style: 'color:var(--down)' })}
            <span style="flex:1;font-size:11.5px;color:var(--text-200)">Excursion: <b>${c.name}</b> (${c.storageCat}), ${c.temp}°C di luar ${c.tMin}…${c.tMax}°C. Kritis setelah ${critMin} menit.</span>
            ${open ? h`<span class="badge badge-warn" style="font-size:9px">${open.code} · ${open.stage}</span>` : h`<button type="button" class="btn-sm-primary" aria-label="Buka kasus ${c.code}" data-action="open-case" data-code="${c.code}" style="padding:3px 10px;font-size:11px">Buka Kasus</button>`}
          </div>`;
        })}
        ${noData.length > 0 ? h`<div style="display:flex;align-items:center;gap:10px;margin-top:8px;padding:8px 12px;background:var(--bg-overlay);border:1px dashed var(--border-base);border-radius:7px">${icon('AlertTriangle', 13, { style: 'color:var(--warn)' })}<span style="font-size:11.5px;color:var(--text-200)">${noData.length} unit tanpa data suhu (${noData.map(function (c) { return c.name; }).join(', ')}) — connector belum ditautkan, dinonaktifkan, atau gagal. Tidak dianggap patuh.</span></div>` : ''}
      </div>
      <div class="card" style="padding:0;overflow:hidden;margin-top:16px">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Kasus Excursion</span></div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Kasus</th><th>Unit</th><th>Dibuka</th><th>Puncak / Batas</th><th>Tahap</th><th>Tindakan</th><th>Keputusan Stok</th><th>Aksi</th></tr></thead>
          <tbody>${cases.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada kasus. Buka dari peringatan excursion di atas.</td></tr>` : cases.map(function (c) {
            return h`<tr>
              <td class="mono" style="color:var(--cyan)">${c.code}</td>
              <td style="font-size:12px">${c.unitName}</td>
              <td style="font-size:11px;color:var(--text-300)">${fmtWhen(c.opened)}</td>
              <td class="mono" style="font-size:11px">${c.peak}°C / ${c.limit}</td>
              <td><span class="badge ${c.stage === 'Selesai' ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${c.stage}</span></td>
              <td style="font-size:11.5px;color:var(--text-200)">${c.action || '—'}</td>
              <td style="font-size:11.5px;color:var(--text-200)">${c.decision || '—'}</td>
              <td><button type="button" class="btn-sm-ghost" aria-label="Tindak lanjut ${c.code}" data-action="follow-case" data-id="${c.id}" style="padding:3px 8px;font-size:11px">Tindak Lanjut</button></td>
            </tr>`;
          })}</tbody>
        </table></div>
        <div style="padding:0 16px 12px">${ui.sourceNote(h`deteksi dari sensor; pengakuan, tindakan, review, dan keputusan stok diinput Farmasi/Lab/Bank Darah. ESOPT merekam keputusan, tidak mengambilnya.`)}</div>
      </div>
      <div style="margin-top:16px"><div id="hccold-connector-host"></div></div>
    </div>`);
    var host = el.querySelector('#hccold-connector-host');
    if (host && window.mountMfgConnectorRegistry) {
      if (connCleanup) { connCleanup(); connCleanup = null; }
      connCleanup = window.mountMfgConnectorRegistry(host, tenantId, 'hc');
    }
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'open-case') {
      var code = t.getAttribute('data-code');
      var connectors = CONN.connectorsFor(tenantId, 'hc');
      var units = HA.loadHcAssets(tenantId).filter(HA.isColdUnit).map(function (u) { return Object.assign({}, u, { temp: HA.unitReading(u) }); });
      var u = null;
      units.forEach(function (x) { if (x.code === code) u = x; });
      if (u) openCase(u);
    } else if (act === 'follow-case') {
      var id = t.getAttribute('data-id');
      var cases = HO.ExcursionCases.load(tenantId);
      var c = null;
      cases.forEach(function (x) { if (x.id === id) c = x; });
      if (c) {
        st.caseForm = Object.assign({}, c);
        modalHandle = ui.modal.open({ title: 'Tindak Lanjut ' + c.code + ' · ' + c.unitName, body: caseBody(), footer: modalFooter(), width: 560, onClose: function () { modalHandle = null; st.caseForm = null; } });
        wireModal();
      }
    }
  }
  function onChange(e) {
    var s = e.target.closest ? e.target.closest('[data-hccold-node]') : null;
    if (s) { st.sel = s.value; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    if (connCleanup) { connCleanup(); connCleanup = null; }
    closeModal();
  };
});
