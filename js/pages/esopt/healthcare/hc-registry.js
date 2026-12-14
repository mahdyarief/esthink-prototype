// Healthcare · Asset Registry & Allocation — port of HEAD:src/screens/HcRegistry.jsx (+ HEAD:src/components/LocHierarchyField.jsx inline).
// Libs: lib/hcAssets.js, lib/hcOps.js, lib/connectors.js, lib/deviceProfiles.js, lib/telegraf.js (agentSites), lib/locationHierarchy.js (loadNodes).
App.page('hc-registry', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HA, HO, CONN, DP, TEL, LH;
  try {
    var loaded = await Promise.all([
      App.lib('lib/hcAssets.js'), App.lib('lib/hcOps.js'), App.lib('lib/connectors.js'),
      App.lib('lib/deviceProfiles.js'), App.lib('lib/telegraf.js'), App.lib('lib/locationHierarchy.js')
    ]);
    HA = loaded[0]; HO = loaded[1]; CONN = loaded[2]; DP = loaded[3]; TEL = loaded[4]; LH = loaded[5];
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var PROTOS = ['MQTT', 'HL7/FHIR', 'BLE', 'RTLS', 'REST', '—'];
  var SEL = 'width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100);outline:none;box-sizing:border-box;cursor:pointer';
  var EMPTY = { code: '', name: '', cls: 'Diagnostik', ward: '', site: '', hier_site: '', loc_node: '', vendor: '', acq: '', model: '', serial: '', crit: 'Sedang', adminStatus: 'Aktif', proto: '—', profileId: '', sys: 'Medical Gas', unitType: 'Lemari Pendingin', storageCat: 'Vaksin', tMin: '2', tMax: '8', alertMin: '15', doorSec: '60', backupPower: 'UPS + Genset', connectorCode: '' };
  var st = { rows: [], search: '', showForm: false, editing: null, form: Object.assign({}, EMPTY), siteOpts: [], loans: [], requests: [], loanForm: null, reqForm: null, reqError: '' };
  var modalHandle = null;
  var uidInput = 0;
  function reloadStatic() {
    st.rows = HA.loadHcAssets(tenantId);
    st.siteOpts = TEL.agentSites(tenantId);
    st.loans = HO.Loans.load(tenantId);
    st.requests = HO.Requests.load(tenantId);
  }
  reloadStatic();
  var profiles = DP.profilesForDomain(tenantId, 'hc');
  var hcConnectors = CONN.connectorsFor(tenantId, 'hc');
  function profOf(id) { var p = null; profiles.forEach(function (x) { if (x.id === id) p = x; }); return p; }
  function calcsOf() {
    var m = {};
    HO.loadReadiness(tenantId).forEach(function (a) { m[a.code] = a.calc; });
    return m;
  }
  function medical() { return st.rows.filter(function (a) { return !HA.isFacility(a) && !HA.isColdUnit(a); }); }
  function hasOpenLoan(code) { return st.loans.some(function (l) { return l.assetCode === code && !l.in; }); }
  function available(name, calcs) {
    return medical().filter(function (a) { return a.name === name && !hasOpenLoan(a.code) && ['READY', 'READY_WITH_WARNING'].indexOf(calcs[a.code] ? calcs[a.code].state : '') >= 0; });
  }
  function fmtWhen(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function field(label, control, wide) {
    var id = 'hcreg-field-' + (++uidInput);
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control(id)}</label>`;
  }
  function inp(id, name, val, attrs) {
    return h`<input id="${id}" class="input" data-hcreg-field="${name}" value="${val == null ? '' : val}" ${attrs ? App.raw(attrs) : ''}/>`;
  }
  function numInp(id, name, val, attrs) {
    return h`<input id="${id}" class="input" data-hcreg-field="${name}" type="number" value="${val == null ? '' : val}" ${attrs ? App.raw(attrs) : ''}/>`;
  }
  function sel(id, name, opts, val, style) {
    return h`<select id="${id}" class="select w-full" data-hcreg-field="${name}" style="${style || SEL}">${opts.map(function (o) { return h`<option value="${o.v == null ? o.l : o.v}"${o.v === val || (o.v == null && o.l === val) ? ' selected' : ''}>${o.l}</option>`; })}</select>`;
  }
  function optsFrom(list) { return list.map(function (x) { return { l: x }; }); }
  // ---- LocHierarchyField (byId=false) ----
  function locSubtree(nodes, siteId) {
    var root = null;
    nodes.forEach(function (n) { if (n.id === siteId) root = n; });
    if (!root) return [];
    var out = [root], q = [root.id];
    while (q.length) {
      var pid = q.shift();
      nodes.filter(function (n) { return n.parentId === pid; }).forEach(function (c) { out.push(c); q.push(c.id); });
    }
    return out;
  }
  function locDepth(nodes, n, siteId) {
    var d = 0, cur = n;
    while (cur && cur.id !== siteId) {
      var found = null;
      nodes.forEach(function (x) { if (x.id === cur.parentId) found = x; });
      cur = found; d++;
      if (d > 50) break;
    }
    return d;
  }
  function locFieldHtml() {
    var nodes = LH.loadNodes(tenantId) || [];
    var siteNodes = nodes.filter(function (n) { return n.levelCode === 'SITE'; });
    var siteId = st.form.hier_site;
    var subtree = siteId ? locSubtree(nodes, siteId) : [];
    var indent = '  ';
    var siteSel = h`<select id="hcreg-loc-site" class="select" data-hcreg-loc="site">
      <option value=""${!siteId ? ' selected' : ''}>${siteNodes.length ? '— pilih site —' : '— belum ada site di Hierarki Lokasi —'}</option>
      ${siteNodes.map(function (s) { return h`<option value="${s.id}"${s.id === siteId ? ' selected' : ''}>${s.name}</option>`; })}
    </select>`;
    var nodeSel = siteId ? h`<label for="hcreg-loc-node" style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Hirarki Lokasi (site + turunan)</span>
      <select id="hcreg-loc-node" class="select" data-hcreg-loc="node">
        <option value=""${!st.form.loc_node ? ' selected' : ''}>${subtree.length ? '— pilih node —' : '— belum ada node di bawah site —'}</option>
        ${subtree.map(function (n) { var pre = ''; var dd = locDepth(nodes, n, siteId); for (var i = 0; i < dd; i++) pre += indent; return h`<option value="${n.name}"${n.name === st.form.loc_node ? ' selected' : ''}>${pre}${n.name}</option>`; })}
      </select></label>` : '';
    return h`${field('Site (Hierarki Lokasi)', function (id) { return siteSel; })}${nodeSel}`;
  }
  function loanBody() {
    var f = st.loanForm;
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Alat', function (id) { return h`<select id="${id}" class="select w-full" data-hcreg-loan="assetCode" style="${SEL}">${medical().filter(function (a) { return !hasOpenLoan(a.code); }).map(function (a) { return h`<option value="${a.code}"${a.code === f.assetCode ? ' selected' : ''}>${a.code} · ${a.name}</option>`; })}</select>`; })}
      ${field('Tujuan (ward/ruang)', function (id) { return h`<input id="${id}" class="input" data-hcreg-loan="to" value="${f.to}"/>`; })}
      ${field('Peminjam', function (id) { return h`<input id="${id}" class="input" data-hcreg-loan="by" value="${f.by}"/>`; })}
      ${field('Sumber', function (id) { return h`<select id="${id}" class="select w-full" data-hcreg-loan="source" style="${SEL}"><option${f.source === 'Scan QR' ? ' selected' : ''}>Scan QR</option><option${f.source === 'Input manual' ? ' selected' : ''}>Input manual</option></select>`; })}
    </div>`;
  }
  function reqBody() {
    var f = st.reqForm;
    var names = [];
    medical().forEach(function (a) { if (names.indexOf(a.name) < 0) names.push(a.name); });
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Jenis Alat', function (id) { return h`<select id="${id}" class="select w-full" data-hcreg-req="item" style="${SEL}">${names.map(function (n) { return h`<option${n === f.item ? ' selected' : ''}>${n}</option>`; })}</select>`; })}
      ${field('Ward Tujuan', function (id) { return h`<input id="${id}" class="input" data-hcreg-req="ward" value="${f.ward}"/>`; })}
      ${field('Peminta', function (id) { return h`<input id="${id}" class="input" data-hcreg-req="by" value="${f.by}"/>`; })}
      <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);cursor:pointer"><input class="input" type="checkbox" data-hcreg-req="emergency"${f.emergency ? ' checked' : ''}/> Emergency override</label>
      ${f.emergency ? field('Alasan (wajib)', function (id) { return h`<input id="${id}" class="input" data-hcreg-req="reason" value="${f.reason}"/>`; }, true) : ''}
    </div>`;
  }
  function assetBody() {
    var f = st.form, editing = st.editing;
    var sitePlaceholder = st.siteOpts.length ? '— pilih site —' : '— belum ada site (tambah agent di Agent Management) —';
    var siteOpts = [{ v: '', l: sitePlaceholder }];
    if (f.site && st.siteOpts.indexOf(f.site) < 0) siteOpts.push({ l: f.site });
    st.siteOpts.forEach(function (s) { siteOpts.push({ l: s }); });
    var isFac = HA.isFacility(f), isCold = HA.isColdUnit(f);
    var picked = profOf(f.profileId);
    var coldBad = isCold && Number(f.tMin) >= Number(f.tMax);
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Kode Alat', function (id) { return inp(id, 'code', f.code, 'placeholder="cth. HC-VENT-02"'); })}
      ${field('Nama Alat', function (id) { return inp(id, 'name', f.name, 'placeholder="cth. Ventilator"'); })}
      ${field('Kelas', function (id) { return sel(id, 'cls', optsFrom(HA.HC_CLASSES), f.cls, 'cursor:pointer'); })}
      ${field('Ward / Lokasi (teks)', function (id) { return inp(id, 'ward', f.ward, 'placeholder="cth. ICU"'); })}
      ${field('Site (dari Agent Management)', function (id) { return sel(id, 'site', siteOpts, f.site, 'cursor:pointer'); })}
      ${locFieldHtml()}
      ${field('Vendor', function (id) { return inp(id, 'vendor', f.vendor, 'placeholder="cth. Dräger"'); })}
      ${field('Tahun Akuisisi', function (id) { return inp(id, 'acq', f.acq, 'placeholder="cth. 2022"'); })}
      ${field('Criticality', function (id) { return sel(id, 'crit', optsFrom(HA.CRITICALITY), f.crit, 'cursor:pointer'); })}
      ${field('Model', function (id) { return inp(id, 'model', f.model); })}
      ${field('Nomor Seri', function (id) { return inp(id, 'serial', f.serial); })}
      ${field('Status Administratif', function (id) { return sel(id, 'adminStatus', optsFrom(['Aktif', 'Dinonaktifkan']), f.adminStatus, 'cursor:pointer'); })}
      ${!isFac ? h`<div style="grid-column:1 / -1;font-size:11px;color:var(--text-300)">Readiness tidak dipilih di sini. Status dihitung dari checklist, kalibrasi, PM, dan pembersihan.</div>` : ''}
    </div>
    ${isFac ? h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;background:var(--bg-overlay);border-radius:8px;border:1px solid var(--border-dim);margin-top:14px">
      ${field('Sistem', function (id) { return sel(id, 'sys', optsFrom(HA.FACILITY_SYSTEMS), f.sys, 'cursor:pointer'); })}
      ${field('Connector Sumber Data', function (id) { return sel(id, 'connectorCode', [{ v: '', l: '— belum ditautkan (Not Available) —' }].concat(hcConnectors.map(function (c) { return { v: c.code, l: c.code + ' · ' + c.name }; })), f.connectorCode, 'cursor:pointer'); })}
    </div>` : ''}
    ${isCold ? h`<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding:12px;background:var(--bg-overlay);border-radius:8px;border:1px solid var(--border-dim);margin-top:14px">
      <div style="grid-column:1 / -1;font-size:11.5px;font-weight:600;color:var(--text-100)">Cold-chain Storage <span style="font-weight:400;color:var(--text-300)">— registry &amp; profil suhu (FR-HC-019/021)${editing ? ` · profil v${editing.profileVer || 1}` : ''}</span></div>
      ${field('Jenis Unit', function (id) { return sel(id, 'unitType', optsFrom(HA.COLD_UNIT_TYPES), f.unitType, 'cursor:pointer'); })}
      ${field('Kategori Penyimpanan', function (id) { return sel(id, 'storageCat', optsFrom(HA.COLD_STORAGE_CATS), f.storageCat, 'cursor:pointer'); })}
      ${field('Daya Cadangan', function (id) { return sel(id, 'backupPower', optsFrom(HA.BACKUP_POWER), f.backupPower, 'cursor:pointer'); })}
      ${field('Suhu Min (°C)', function (id) { return numInp(id, 'tMin', f.tMin, 'step="0.1"'); })}
      ${field('Suhu Max (°C)', function (id) { return numInp(id, 'tMax', f.tMax, 'step="0.1"'); })}
      ${field('Alert setelah (menit)', function (id) { return numInp(id, 'alertMin', f.alertMin, 'min="1"'); })}
      ${field('Toleransi pintu (detik)', function (id) { return numInp(id, 'doorSec', f.doorSec, 'min="0"'); })}
      <label for="hcreg-conn-cold" style="grid-column:2 / -1;display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">Connector Sensor Suhu</span>
        <select id="hcreg-conn-cold" class="select w-full" data-hcreg-field="connectorCode" style="cursor:pointer">
          <option value=""${!f.connectorCode ? ' selected' : ''}>— belum ditautkan (data tidak tersedia) —</option>
          ${hcConnectors.map(function (c) { return h`<option value="${c.code}"${c.code === f.connectorCode ? ' selected' : ''}>${c.code} · ${c.name} (${c.protocol})</option>`; })}
        </select></label>
      ${coldBad ? h`<div style="grid-column:1 / -1;font-size:11px;color:var(--down)">Suhu min harus lebih kecil dari suhu max.</div>` : ''}
    </div>` : ''}
    <label for="hcreg-profile" style="display:flex;flex-direction:column;gap:6px;margin-top:14px">
      <span style="font-size:12px;color:var(--text-300)">Device Profile Type <span style="color:var(--text-300)">— warisi template mapping</span></span>
      <select id="hcreg-profile" class="select w-full" data-hcreg-profile="profileId" style="cursor:pointer">
        <option value="">— pilih device profile type —</option>
        ${profiles.map(function (p) { return h`<option value="${p.id}"${p.id === f.profileId ? ' selected' : ''}>${p.assetType} · ${p.name} (${p.protocol})</option>`; })}
      </select>
      ${picked ? h`<span style="font-size:10.5px;color:var(--up);display:inline-flex;align-items:center;gap:5px;margin-top:2px">${icon('Check', 11)} Mewarisi ${picked.channels.length} mapping dari template (v${picked.version}) · protokol diset otomatis. Kelola di Settings → Device Profile Type.</span>` : ''}
    </label>`;
  }
  function modalFooter(label, can) {
    return h`<button type="button" class="btn-sm-outline" data-hcreg-cancel>Batal</button><button type="button" class="btn-sm-primary" data-hcreg-save${can ? '' : ' disabled'}>${label}</button>`;
  }
  function closeModal() { if (modalHandle) { var hd = modalHandle; modalHandle = null; hd.close(true); } }
  function openLoanModal() {
    modalHandle = ui.modal.open({ title: 'Check-out Alat', body: loanBody(), footer: modalFooter('Simpan', !!(st.loanForm.assetCode && st.loanForm.to.trim() && st.loanForm.by.trim())), width: 560, onClose: function () { modalHandle = null; st.loanForm = null; } });
    wireModal('loan');
  }
  function openReqModal() {
    var can = !!(st.reqForm.item && st.reqForm.ward.trim() && st.reqForm.by.trim() && (!st.reqForm.emergency || st.reqForm.reason.trim()));
    modalHandle = ui.modal.open({ title: 'Permintaan Alat', body: reqBody(), footer: modalFooter('Simpan', can), width: 560, onClose: function () { modalHandle = null; st.reqForm = null; } });
    wireModal('req');
  }
  function openAssetModal() {
    var can = !!(st.form.code.trim() && st.form.name.trim() && !(HA.isColdUnit(st.form) && Number(st.form.tMin) >= Number(st.form.tMax)));
    modalHandle = ui.modal.open({ title: st.editing ? 'Edit Alat' : 'Tambah Alat', body: assetBody(), footer: modalFooter(st.editing ? 'Simpan' : 'Tambah', can), width: 620, onClose: function () { modalHandle = null; st.showForm = false; } });
    wireModal('asset');
  }
  function wireModal(kind) {
    var hd = modalHandle; if (!hd) return;
    hd.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-hcreg-cancel]')) { closeModal(); return; }
      if (e.target.closest && e.target.closest('[data-hcreg-save]')) {
        if (kind === 'loan') checkOut();
        else if (kind === 'req') saveRequest();
        else saveAsset();
      }
    });
    hd.el.addEventListener('input', function (e) {
      var t = e.target;
      var lf = t.getAttribute && t.getAttribute('data-hcreg-loan');
      if (lf) { st.loanForm[lf] = t.type === 'checkbox' ? t.checked : t.value; hd.setBody(loanBody()); refreshFooter(kind); return; }
      var rf = t.getAttribute && t.getAttribute('data-hcreg-req');
      if (rf) { st.reqForm[rf] = t.type === 'checkbox' ? t.checked : t.value; hd.setBody(reqBody()); refreshFooter(kind); return; }
      var loc = t.getAttribute && t.getAttribute('data-hcreg-loc');
      if (loc === 'site') { st.form.hier_site = t.value; st.form.loc_node = ''; hd.setBody(assetBody()); refreshFooter(kind); return; }
      if (loc === 'node') { st.form.loc_node = t.value; return; }
      var pf = t.getAttribute && t.getAttribute('data-hcreg-profile');
      if (pf) {
        var p = profOf(t.value);
        st.form.profileId = t.value;
        if (p) st.form.proto = p.protocol || st.form.proto;
        hd.setBody(assetBody()); refreshFooter(kind); return;
      }
      var ff = t.getAttribute && t.getAttribute('data-hcreg-field');
      if (ff) {
        st.form[ff] = t.value;
        if (ff === 'cls' || ff === 'tMin' || ff === 'tMax') { hd.setBody(assetBody()); }
        refreshFooter(kind);
      }
    });
    hd.el.addEventListener('change', function (e) {
      var t = e.target;
      var rf = t.getAttribute && t.getAttribute('data-hcreg-req');
      if (rf === 'emergency') { st.reqForm.emergency = t.checked; hd.setBody(reqBody()); refreshFooter(kind); }
    });
  }
  function refreshFooter(kind) {
    if (!modalHandle) return;
    var can = false, label = 'Simpan';
    if (kind === 'loan') can = !!(st.loanForm.assetCode && st.loanForm.to.trim() && st.loanForm.by.trim());
    else if (kind === 'req') can = !!(st.reqForm.item && st.reqForm.ward.trim() && st.reqForm.by.trim() && (!st.reqForm.emergency || st.reqForm.reason.trim()));
    else { can = !!(st.form.code.trim() && st.form.name.trim() && !(HA.isColdUnit(st.form) && Number(st.form.tMin) >= Number(st.form.tMax))); label = st.editing ? 'Simpan' : 'Tambah'; }
    modalHandle.setFooter(modalFooter(label, can));
  }
  function openAdd() { st.editing = null; st.form = Object.assign({}, EMPTY); st.siteOpts = TEL.agentSites(tenantId); st.showForm = true; openAssetModal(); }
  function openEdit(d) {
    st.editing = d;
    st.siteOpts = TEL.agentSites(tenantId);
    st.form = Object.assign({}, EMPTY, d, { site: d.site || '', hier_site: d.hier_site || '', loc_node: d.loc_node || '', profileId: d.profileId || '' });
    st.showForm = true; openAssetModal();
  }
  function saveAsset() {
    var form = st.form;
    if (!form.code.trim() || !form.name.trim()) return;
    var rec = form;
    if (HA.isFacility(form)) {
      rec = Object.assign({}, form);
      ['unitType', 'storageCat', 'tMin', 'tMax', 'alertMin', 'doorSec', 'backupPower', 'profileVer'].forEach(function (k) { delete rec[k]; });
    } else if (!HA.isColdUnit(form)) {
      rec = Object.assign({}, form);
      ['unitType', 'storageCat', 'tMin', 'tMax', 'alertMin', 'doorSec', 'backupPower', 'connectorCode', 'profileVer', 'reading'].forEach(function (k) { delete rec[k]; });
    } else {
      if (Number(form.tMin) >= Number(form.tMax)) return;
      var keys = ['tMin', 'tMax', 'alertMin', 'doorSec'];
      var changed = st.editing && keys.some(function (k) { return String(st.editing[k] == null ? '' : st.editing[k]) !== String(form[k] == null ? '' : form[k]); });
      rec = Object.assign({}, form, { profileVer: st.editing ? (Number(st.editing.profileVer) || 1) + (changed ? 1 : 0) : 1 });
    }
    st.rows = st.editing ? HA.updateHcAsset(tenantId, st.editing.id, rec) : HA.addHcAsset(tenantId, rec);
    st.showForm = false;
    closeModal();
    render();
  }
  function checkOut() {
    if (!st.loanForm.assetCode || !st.loanForm.to.trim() || !st.loanForm.by.trim()) return;
    var a = null;
    st.rows.forEach(function (x) { if (x.code === st.loanForm.assetCode) a = x; });
    st.loans = HO.Loans.add(tenantId, Object.assign({}, st.loanForm, { from: HO.lastLocation(tenantId, a, st.loans).place, out: new Date().toISOString(), in: null }));
    st.loanForm = null;
    closeModal();
    render();
  }
  function checkIn(l) {
    var a = null;
    st.rows.forEach(function (x) { if (x.code === l.assetCode) a = x; });
    st.loans = HO.Loans.update(tenantId, l.id, { in: new Date().toISOString(), returnTo: l.from });
    if (a && HO.templateFor(tenantId, a).crit.some(function (c) { return c[0] === 'pembersihan'; })) {
      HO.Cleaning.add(tenantId, { assetCode: l.assetCode, state: 'Perlu dibersihkan', at: new Date().toISOString(), by: l.by, source: l.source });
    }
    st.rows = HA.loadHcAssets(tenantId);
    render();
  }
  function saveRequest() {
    var code = 'REQ-' + String(120 + st.requests.length);
    st.requests = HO.Requests.add(tenantId, Object.assign({}, st.reqForm, { code: code, at: new Date().toISOString(), st: 'Menunggu', assetCode: '', source: 'Input manual' }));
    st.reqForm = null;
    closeModal();
    render();
  }
  function allocate(r) {
    st.reqError = '';
    var calcs = calcsOf();
    var cand = available(r.item, calcs);
    var pick = cand[0] || null;
    if (!pick && r.emergency) {
      var med = medical().filter(function (a) { return a.name === r.item && !hasOpenLoan(a.code); });
      pick = med[0] || null;
    }
    if (!pick) { st.reqError = r.code + ': tidak ada ' + r.item + ' yang siap dan tersedia.'; render(); return; }
    st.loans = HO.Loans.add(tenantId, { assetCode: pick.code, from: HO.lastLocation(tenantId, pick, st.loans).place, to: r.ward, by: r.by, out: new Date().toISOString(), in: null, source: r.emergency ? 'Emergency override' : 'Input manual' });
    st.requests = HO.Requests.update(tenantId, r.id, { st: 'Dialokasikan', assetCode: pick.code });
    render();
  }
  function render() {
    var calcs = calcsOf();
    var med = medical();
    var q = st.search;
    var filtered = st.rows.filter(function (d) { return !q || (d.code + ' ' + d.name + ' ' + d.ward).toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    var sortedLoans = st.loans.slice().sort(function (a, b) { return String(b.out).localeCompare(String(a.out)); }).slice(0, 6);
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Healthcare · Asset Registry &amp; Allocation</h1><div class="page-sub">Registry alat medis, cold chain, fasilitas &amp; utilitas · pergerakan &amp; alokasi</div></div>
        <button type="button" class="btn-sm-primary" data-action="open-add">${icon('Plus', 13)} Tambah Alat</button>
      </div>
      <div class="card" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center">
          ${icon('Search', 13, { style: 'color:var(--text-300)' })}
          <input class="input" aria-label="Cari alat" placeholder="Cari kode / alat / ward..." data-hcreg-search value="${st.search}" style="width:240px;padding:5px 10px;font-size:12px"/>
          <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} aset</span>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Kode</th><th>Alat</th><th>Kelas</th><th>Criticality</th><th>Lokasi Terakhir</th><th>Vendor</th><th>Readiness</th><th>Skor</th><th>Protokol</th><th>Device Profile</th><th>Aksi</th></tr></thead>
          <tbody>${filtered.length === 0 ? h`<tr><td colspan="11" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada alat</td></tr>` : filtered.map(function (d) {
            var ll = HO.lastLocation(tenantId, d, st.loans);
            var calc = calcs[d.code];
            var prof = profOf(d.profileId);
            return h`<tr>
              <td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${d.code}</td>
              <td style="font-size:12px;color:var(--text-100);font-weight:500">${d.name}</td>
              <td><span class="tag" style="font-size:9.5px">${d.cls}</span></td>
              <td style="font-size:11.5px;color:var(--text-200)">${HA.critOf(d)}</td>
              <td style="font-size:12px"><div style="color:var(--text-200)">${ll.place}</div><div style="font-size:10px;color:${ll.lost ? 'var(--down)' : 'var(--text-300)'}">${ll.source} · confidence ${ll.confidence}${ll.lost ? ' · perlu dicari' : ''}${ll.open ? ' · dipinjam' : ''}</div></td>
              <td style="font-size:11.5px;color:var(--text-200)">${d.vendor || '—'}</td>
              <td>${calc ? h`<span class="badge ${HA.readinessBadge(calc.state)}" title="${calc.reasons.join('; ')}">${HA.readinessLabel(calc.state)}</span>` : h`<span style="font-size:11px;color:var(--text-300)">Lihat Cold-Chain &amp; Facility</span>`}</td>
              <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${calc ? calc.score : '—'}</td>
              <td>${d.proto === '—' ? h`<span style="color:var(--text-300)">?</span>` : h`<span class="tag">${d.proto}</span>`}</td>
              <td>${prof ? h`<span style="font-size:11px;color:var(--text-200)">${prof.name} <span style="color:var(--text-300);font-family:var(--font-mono);font-size:9.5px">v${prof.version}</span></span>` : h`<span style="color:var(--text-300);font-size:11px">— belum ditautkan —</span>`}</td>
              <td><div style="display:flex;gap:6px">
                <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${d.code}" data-action="edit-asset" data-id="${d.id}" style="padding:3px 8px">${icon('Edit2', 12)}</button>
                <button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${d.code}" data-action="delete-asset" data-id="${d.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button>
              </div></td>
            </tr>`;
          })}
          </tbody>
        </table></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('ArrowLeftRight', 13, { style: 'color:var(--cyan)' })} Pergerakan &amp; Check-in/out
            <button type="button" class="btn-sm-ghost" style="margin-left:auto;padding:2px 8px" data-action="open-checkout">${icon('Plus', 12)} Check-out</button></div>
          ${sortedLoans.map(function (l) {
            return h`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-dim)">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);width:84px">${l.assetCode}</span>
              <div style="flex:1"><div style="font-size:11.5px;color:var(--text-200)">${l.from} → ${l.to}</div><div style="font-size:10px;color:var(--text-300)">${l.by} · ${fmtWhen(l.in || l.out)} · ${l.source}</div></div>
              ${l.in ? h`<span class="badge badge-up" style="font-size:9px">Kembali</span>` : h`<button type="button" class="btn-sm-ghost" aria-label="Check-in ${l.assetCode}" data-action="check-in" data-id="${l.id}" style="padding:3px 8px;font-size:11px">${icon('LogIn', 11)} Check-in</button>`}
            </div>`;
          })}
          ${ui.sourceNote(h`scan QR atau input manual perawat/teknisi. Menjadi dasar lokasi terakhir dan utilization.`)}
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Boxes', 13, { style: 'color:var(--cyan)' })} Permintaan &amp; Alokasi Alat
            <button type="button" class="btn-sm-ghost" style="margin-left:auto;padding:2px 8px" data-action="open-request">${icon('Plus', 12)} Permintaan</button></div>
          ${st.requests.map(function (r) {
            return h`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-dim)">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan);width:62px">${r.code}</span>
              <div style="flex:1">
                <div style="font-size:11.5px;color:var(--text-200)">${r.item} untuk ${r.ward}${r.emergency ? h`<span class="badge badge-critical" style="font-size:8.5px;margin-left:6px">Emergency</span>` : ''}</div>
                <div style="font-size:10px;color:var(--text-300)">${r.by} · siap: ${available(r.item, calcs).length} unit${r.assetCode ? ` · dialokasikan ${r.assetCode}` : ''}${r.reason ? ` · ${r.reason}` : ''}</div>
              </div>
              ${r.st === 'Menunggu' ? h`<button type="button" class="btn-sm-primary" aria-label="Alokasikan ${r.code}" data-action="allocate" data-id="${r.id}" style="padding:3px 8px;font-size:11px">Alokasikan</button><button type="button" class="btn-sm-ghost" aria-label="Tolak ${r.code}" data-action="reject-request" data-id="${r.id}" style="padding:3px 8px;font-size:11px">Tolak</button>` : h`<span class="badge ${HO.REQUEST_STATES[r.st] || ''}" style="font-size:9px">${r.st}</span>`}
            </div>`;
          })}
          ${st.reqError ? h`<div role="alert" style="font-size:11px;color:var(--down);margin-top:8px">${st.reqError}</div>` : ''}
          ${ui.sourceNote(h`permintaan kepala ruang/perawat. Sistem hanya memilih alat yang readiness-nya siap; emergency override wajib beralasan.`)}
        </div>
      </div>
    </div>`);
  }
  function findRow(id) { var r = null; st.rows.forEach(function (x) { if (x.id === id) r = x; }); return r; }
  function findLoan(id) { var r = null; st.loans.forEach(function (x) { if (x.id === id) r = x; }); return r; }
  function findReq(id) { var r = null; st.requests.forEach(function (x) { if (x.id === id) r = x; }); return r; }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'open-add') openAdd();
    else if (act === 'edit-asset') { var d = findRow(t.getAttribute('data-id')); if (d) openEdit(d); }
    else if (act === 'delete-asset') { var dd = findRow(t.getAttribute('data-id')); if (dd) { st.rows = HA.removeHcAsset(tenantId, dd.id); render(); } }
    else if (act === 'open-checkout') { st.loanForm = { assetCode: (medical()[0] || {}).code || '', to: '', by: '', source: 'Scan QR' }; openLoanModal(); }
    else if (act === 'open-request') { st.reqForm = { item: (medical()[0] || {}).name || '', ward: '', by: '', emergency: false, reason: '' }; openReqModal(); }
    else if (act === 'check-in') { var l = findLoan(t.getAttribute('data-id')); if (l) checkIn(l); }
    else if (act === 'allocate') { var r = findReq(t.getAttribute('data-id')); if (r) allocate(r); }
    else if (act === 'reject-request') { var rr = findReq(t.getAttribute('data-id')); if (rr) { st.requests = HO.Requests.update(tenantId, rr.id, { st: 'Ditolak' }); render(); } }
  }
  function onInput(e) {
    var s = e.target.closest ? e.target.closest('[data-hcreg-search]') : null;
    if (s) { st.search = s.value; render(); var ns = el.querySelector('[data-hcreg-search]'); if (ns) { ns.focus(); ns.setSelectionRange(ns.value.length, ns.value.length); } }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    closeModal();
  };
});
