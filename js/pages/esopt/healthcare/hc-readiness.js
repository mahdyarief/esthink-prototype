// Healthcare · Readiness & Device Health — port of HEAD:src/screens/HcReadiness.jsx.
// Libs: lib/hcOps.js, lib/hcAssets.js, lib/connectors.js.
App.page('hc-readiness', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HO, HA, CONN;
  try {
    var loaded = await Promise.all([App.lib('lib/hcOps.js'), App.lib('lib/hcAssets.js'), App.lib('lib/connectors.js')]);
    HO = loaded[0]; HA = loaded[1]; CONN = loaded[2];
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var cssdColor = { ok: 'var(--up)', warn: 'var(--warn)', crit: 'var(--down)' };
  var EMPTY_SET = { name: '', state: 'Steril', qty: '', source: 'Input manual' };
  var EMPTY_ROOM = { name: '', type: 'Ruang Operasi', assets: '', clean: true, source: 'Input manual' };
  var st = { sets: [], rooms: [], setForm: null, roomForm: null, checkFor: null };
  var modalHandle = null;
  var uidInput = 0;
  function fmtWhen(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function field(label, control, wide) {
    var id = 'hcread-field-' + (++uidInput);
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control(id)}</label>`;
  }
  function modalFooter(can) {
    return h`<button type="button" class="btn-sm-outline" data-hcread-cancel>Batal</button><button type="button" class="btn-sm"${can ? '' : ' disabled'} data-hcread-save>Simpan</button>`;
  }
  function closeModal() { if (modalHandle) { var hd = modalHandle; modalHandle = null; hd.close(true); } }
  function checkBody() {
    var cf = st.checkFor;
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${cf.crit.map(function (c) {
        var k = c[0];
        return h`<label style="grid-column:1 / -1;display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-200);cursor:pointer"><input class="input" type="checkbox" data-hcread-check="${k}"${cf.answers[k] ? ' checked' : ''}/> ${HO.CRITERIA[k].l}${c[2] ? h`<span class="badge badge-critical" style="font-size:8.5px">kritis</span>` : ''}</label>`;
      })}
      ${field('Status Pembersihan', function (id) { return h`<select id="${id}" class="select w-full" data-hcread-checkfield="clean">${HO.CLEAN_STATES.map(function (s) { return h`<option${s === cf.clean ? ' selected' : ''}>${s}</option>`; })}</select>`; })}
      ${field('Diperiksa oleh', function (id) { return h`<input id="${id}" class="input" data-hcread-checkfield="by" placeholder="Nama petugas" value="${cf.by}"/>`; })}
    </div>`;
  }
  function setBody() {
    var f = st.setForm;
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Nama Set', function (id) { return h`<input id="${id}" class="input" data-hcread-set="name" value="${f.name}"/>`; }, true)}
      ${field('Status', function (id) { return h`<select id="${id}" class="select w-full" data-hcread-set="state">${HO.CSSD_STATES.map(function (c) { return h`<option${c[0] === f.state ? ' selected' : ''}>${c[0]}</option>`; })}</select>`; })}
      ${field('Jumlah Set', function (id) { return h`<input id="${id}" class="input" data-hcread-set="qty" type="number" min="0" value="${f.qty}"/>`; })}
      ${field('Sumber', function (id) { return h`<select id="${id}" class="select w-full" data-hcread-set="source">${['Input manual', 'Impor file', 'Sistem CSSD'].map(function (s) { return h`<option${s === f.source ? ' selected' : ''}>${s}</option>`; })}</select>`; }, true)}
    </div>`;
  }
  function roomBody() {
    var f = st.roomForm;
    var tpl = HO.ROOM_TEMPLATES[f.type] || { req: [], facility: [] };
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Nama Ruang', function (id) { return h`<input id="${id}" class="input" data-hcread-room="name" value="${f.name}"/>`; })}
      ${field('Jenis (template)', function (id) { return h`<select id="${id}" class="select w-full" data-hcread-room="type">${Object.keys(HO.ROOM_TEMPLATES).map(function (t) { return h`<option${t === f.type ? ' selected' : ''}>${t}</option>`; })}</select>`; })}
      ${field('Kode alat yang ditempatkan (pisahkan koma)', function (id) { return h`<input id="${id}" class="input" data-hcread-room="assets" placeholder="cth. HC-VENT-01, HC-DEF-02" value="${f.assets}"/>`; }, true)}
      <div style="grid-column:1 / -1;font-size:11px;color:var(--text-300)">Syarat template: ${tpl.req.join(', ')} · ${tpl.facility.join(', ')}</div>
    </div>`;
  }
  function refreshFooter(kind) {
    if (!modalHandle) return;
    var can = false;
    if (kind === 'check') can = !!st.checkFor.by.trim();
    else if (kind === 'set') can = !!st.setForm.name.trim();
    else if (kind === 'room') can = !!st.roomForm.name.trim();
    modalHandle.setFooter(modalFooter(can));
  }
  function wireModal(kind) {
    var hd = modalHandle; if (!hd) return;
    hd.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-hcread-cancel]')) { closeModal(); return; }
      if (e.target.closest && e.target.closest('[data-hcread-save]')) {
        if (kind === 'check') saveCheck();
        else if (kind === 'set') saveSet();
        else saveRoom();
      }
    });
    hd.el.addEventListener('input', function (e) {
      var t = e.target;
      var ck = t.getAttribute && t.getAttribute('data-hcread-check');
      if (ck) { st.checkFor.answers[ck] = t.checked; return; }
      var cf = t.getAttribute && t.getAttribute('data-hcread-checkfield');
      if (cf) { st.checkFor[cf] = t.value; refreshFooter(kind); return; }
      var sf = t.getAttribute && t.getAttribute('data-hcread-set');
      if (sf) { st.setForm[sf] = t.value; refreshFooter(kind); return; }
      var rf = t.getAttribute && t.getAttribute('data-hcread-room');
      if (rf) {
        st.roomForm[rf] = t.value;
        if (rf === 'type') hd.setBody(roomBody());
        refreshFooter(kind);
      }
    });
    hd.el.addEventListener('change', function (e) {
      var t = e.target;
      var ck = t.getAttribute && t.getAttribute('data-hcread-check');
      if (ck) st.checkFor.answers[ck] = t.checked;
    });
  }
  function openCheck(a) {
    var prev = (a.calc.check && a.calc.check.answers) || {};
    var crit = HO.templateFor(tenantId, a).crit.filter(function (c) { return !HO.CRITERIA[c[0]].auto; });
    var answers = {};
    crit.forEach(function (c) { answers[c[0]] = prev[c[0]] !== false; });
    st.checkFor = { asset: a, crit: crit, answers: answers, by: '', clean: 'Bersih' };
    modalHandle = ui.modal.open({ title: 'Checklist ' + a.code + ' · ' + a.name, body: checkBody(), footer: modalFooter(false), width: 560, onClose: function () { modalHandle = null; st.checkFor = null; } });
    wireModal('check');
  }
  function saveCheck() {
    var cf = st.checkFor;
    if (!cf.by.trim()) return;
    HO.Checklists.add(tenantId, { assetCode: cf.asset.code, at: new Date().toISOString(), by: cf.by, answers: cf.answers, source: 'Input manual' });
    HO.Cleaning.add(tenantId, { assetCode: cf.asset.code, state: cf.clean, at: new Date().toISOString(), by: cf.by, source: 'Input manual' });
    st.checkFor = null;
    closeModal();
    render();
  }
  function saveSet() {
    if (!st.setForm.name.trim()) return;
    var rec = Object.assign({}, st.setForm, { qty: Number(st.setForm.qty) || 0, at: new Date().toISOString(), by: 'Petugas CSSD' });
    st.sets = st.setForm.id ? HO.CssdSets.update(tenantId, st.setForm.id, rec) : HO.CssdSets.add(tenantId, rec);
    st.setForm = null;
    closeModal();
    render();
  }
  function saveRoom() {
    if (!st.roomForm.name.trim()) return;
    var rec = Object.assign({}, st.roomForm, { at: new Date().toISOString(), by: 'Housekeeping' });
    st.rooms = st.roomForm.id ? HO.Rooms.update(tenantId, st.roomForm.id, rec) : HO.Rooms.add(tenantId, rec);
    st.roomForm = null;
    closeModal();
    render();
  }
  function render() {
    st.sets = HO.CssdSets.load(tenantId);
    st.rooms = HO.Rooms.load(tenantId);
    var list = HO.loadReadiness(tenantId);
    var connectors = CONN.connectorsFor(tenantId, 'hc');
    var devices = HO.DeviceHealth.load(tenantId);
    var util = HO.utilizationByWard(tenantId, list);
    var utilHigh = HO.hcThreshold(tenantId, 'utilHighPct');
    var facilities = HA.loadHcAssets(tenantId).filter(HA.isFacility).map(function (f) { return Object.assign({}, f, { status: HO.facilityStatus(f, connectors) }); });
    function connOK(d) {
      var c = null;
      connectors.forEach(function (x) { if (x.code === d.connectorCode) c = x; });
      return c && c.status !== 'disabled' && c.status !== 'failed';
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr"><h1 class="page-title">Healthcare · Readiness &amp; Device Health</h1><div class="page-sub">Readiness alat dan ruang dihitung dari checklist, kalibrasi, pembersihan, dan kondisi sistem</div></div>
      <div class="card" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:6px">${icon('ClipboardCheck', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Readiness per Alat</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Alat</th><th>Template</th><th>Status</th><th>Skor</th><th>Alasan</th><th>Checklist Terakhir</th><th>Aksi</th></tr></thead>
          <tbody>${list.map(function (a) {
            return h`<tr>
              <td><div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${a.code}</div><div style="font-size:11px;color:var(--text-300)">${a.name}</div></td>
              <td style="font-size:11.5px;color:var(--text-300)">${a.calc.tpl}</td>
              <td><span class="badge ${HA.readinessBadge(a.calc.state)}" style="font-size:9px">${HA.readinessLabel(a.calc.state)}</span></td>
              <td style="font-family:var(--font-mono);font-size:11.5px">${a.calc.score}</td>
              <td style="font-size:11px;color:var(--text-200);max-width:260px">${a.calc.reasons.join('; ')}</td>
              <td style="font-size:10.5px;color:var(--text-300)">${a.calc.check ? fmtWhen(a.calc.check.at) + ' · ' + a.calc.check.by : '—'}</td>
              <td><button type="button" class="btn-sm-ghost" data-action="open-check" data-code="${a.code}" aria-label="Isi checklist ${a.code}" style="padding:3px 8px;font-size:11px">Isi Checklist</button></td>
            </tr>`;
          })}</tbody>
        </table></div></div>
        <div style="padding:0 16px 12px">${ui.sourceNote(h`checklist teknisi, catatan Kalibrasi &amp; PM, dan status pembersihan. Bobot dan kriteria dari Konfigurasi.`)}</div>
      </div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Activity', 13, { style: 'color:var(--cyan)' })} Device Health &amp; Konektivitas</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(210px, 1fr));gap:10px">
          ${list.filter(function (a) { return a.code.indexOf('HC-CC') !== 0; }).map(function (a) {
            var d = null;
            devices.forEach(function (x) { if (x.assetCode === a.code) d = x; });
            var live = d && connOK(d);
            var dot = !live ? 'var(--text-300)' : d.online ? 'var(--up)' : 'var(--down)';
            var lbl = !live ? 'Tanpa data' : d.online ? 'Online' : 'Offline';
            return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 12px;font-size:10.5px">
              <div style="display:flex;align-items:center;gap:7px;margin-bottom:6px"><span style="width:8px;height:8px;border-radius:50%;background:${dot};flex-shrink:0"></span><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${a.code}</span><span style="margin-left:auto;color:${dot}">${lbl}</span></div>
              <div style="color:var(--text-300)">Baterai: ${live && d.batt != null ? h`<span style="font-family:var(--font-mono);color:var(--text-200)">${d.batt}%</span>` : ui.notAvailable()}</div>
              <div style="color:var(--text-300)">Sinyal: ${live && d.signal ? h`<span style="color:var(--text-200)">${d.signal}</span>` : ui.notAvailable()}</div>
              <div style="color:var(--text-300)">Gateway: ${live && d.gw ? h`<span style="color:var(--text-200)">${d.gw}</span>` : ui.notAvailable()}</div>
              <div style="color:var(--text-300);margin-top:3px">${live ? 'Terakhir: ' + d.seenMin + ' mnt lalu · ' + d.connectorCode : 'Alat tidak mengirim data lewat connector'}</div>
            </div>`;
          })}
        </div>
        ${ui.sourceNote(h`gateway alat lewat connector (nilai contoh di prototype). Alat tanpa connector aktif tampil Not Available.`)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('HeartPulse', 13, { style: 'color:var(--cyan)' })} Utilisasi Alat per Ward (7 hari)</div>
          ${util.map(function (u) {
            var over = u.pct > utilHigh;
            return h`<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span style="color:var(--text-200)">${u.ward} <span style="color:var(--text-300);font-size:10.5px">· ${u.n} alat</span></span><span style="font-family:var(--font-mono);color:${over ? 'var(--warn)' : 'var(--text-300)'}">${u.pct}%</span></div><div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, u.pct)}%;height:100%;background:${over ? 'var(--warn)' : 'var(--cyan)'};border-radius:3px"></div></div></div>`;
          })}
          ${ui.sourceNote(h`dihitung dari check-in/out di Asset Registry. Berdasarkan peminjaman, belum tentu pemakaian sebenarnya.`)}
        </div>
        <div class="card p-[15px] gap-0">
          <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('Boxes', 13, { style: 'color:var(--cyan)' })} Sterilisasi &amp; Set Instrumen (CSSD)
            <button type="button" class="btn-sm-ghost" style="margin-left:auto;padding:2px 8px" data-action="open-set">${icon('Plus', 12)} Tambah Set</button></div>
          ${st.sets.map(function (s) {
            var row = null;
            HO.CSSD_STATES.forEach(function (c) { if (c[0] === s.state) row = c; });
            var sev = row ? row[1] : 'warn';
            return h`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-dim)">
              <span style="width:8px;height:8px;border-radius:50%;background:${cssdColor[sev]};flex-shrink:0"></span>
              <div style="flex:1"><div style="font-size:12px;color:var(--text-100)">${s.name}</div><div style="font-size:10px;color:var(--text-300)">${fmtWhen(s.at)} · ${s.by} · ${s.source}</div></div>
              <span style="font-size:11px;color:${cssdColor[sev]}">${s.state}</span>
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);width:44px;text-align:right">${s.qty} set</span>
              <button type="button" class="btn-sm-ghost" aria-label="Ubah status ${s.name}" data-action="edit-set" data-id="${s.id}" style="padding:3px 7px">${icon('Edit2', 12)}</button>
            </div>`;
          })}
          ${ui.sourceNote(h`input petugas CSSD, impor file, atau sistem CSSD bila tersedia. ESOPT tidak menggantikan sistem CSSD.`)}
        </div>
      </div>
      <div class="card p-[15px] gap-0">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">Kesiapan Ruang (OK / Isolasi / Emergency)
          <button type="button" class="btn-sm-ghost" style="margin-left:auto;padding:2px 8px" data-action="open-room">${icon('Plus', 12)} Tambah Ruang</button></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(240px, 1fr));gap:10px">
          ${st.rooms.map(function (r) {
            var s = HO.roomStatus(r, list, facilities);
            return h`<div style="background:var(--bg-overlay);border:1px solid ${s.c}44;border-radius:8px;padding:12px 14px">
              <div style="display:flex;align-items:center;gap:6px"><span style="font-size:12px;color:var(--text-100);flex:1">${r.name}</span><button type="button" class="btn-sm-ghost" aria-label="Ubah ${r.name}" data-action="edit-room" data-id="${r.id}" style="padding:2px 6px">${icon('Edit2', 11)}</button></div>
              <div style="font-size:11.5px;color:${s.c};font-weight:600;margin:3px 0 5px">${s.st}</div>
              ${s.why.map(function (w) { return h`<div style="font-size:10.5px;color:var(--text-300)">${w}</div>`; })}
              <button type="button" class="btn-sm-ghost" style="margin-top:7px;padding:2px 8px;font-size:10.5px" data-action="toggle-room" data-id="${r.id}">${r.clean ? 'Tandai perlu dibersihkan' : 'Tandai selesai dibersihkan'}</button>
            </div>`;
          })}
        </div>
        ${ui.sourceNote(h`dihitung dari template ruang, readiness alat yang ditempatkan, status sistem, dan input kebersihan housekeeping. Tanpa data pasien.`)}
      </div>
    </div>`);
  }
  function findById(list, id) { var r = null; list.forEach(function (x) { if (x.id === id) r = x; }); return r; }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'open-check') {
      var code = t.getAttribute('data-code');
      var list = HO.loadReadiness(tenantId);
      var a = null;
      list.forEach(function (x) { if (x.code === code) a = x; });
      if (a) openCheck(a);
    } else if (act === 'open-set') {
      st.setForm = Object.assign({}, EMPTY_SET);
      modalHandle = ui.modal.open({ title: 'Tambah Set Instrumen', body: setBody(), footer: modalFooter(false), width: 560, onClose: function () { modalHandle = null; st.setForm = null; } });
      wireModal('set');
    } else if (act === 'edit-set') {
      var s = findById(st.sets, t.getAttribute('data-id'));
      if (s) {
        st.setForm = Object.assign({}, s);
        modalHandle = ui.modal.open({ title: 'Status ' + s.name, body: setBody(), footer: modalFooter(true), width: 560, onClose: function () { modalHandle = null; st.setForm = null; } });
        wireModal('set');
      }
    } else if (act === 'open-room') {
      st.roomForm = Object.assign({}, EMPTY_ROOM);
      modalHandle = ui.modal.open({ title: 'Tambah Ruang', body: roomBody(), footer: modalFooter(false), width: 560, onClose: function () { modalHandle = null; st.roomForm = null; } });
      wireModal('room');
    } else if (act === 'edit-room') {
      var r = findById(st.rooms, t.getAttribute('data-id'));
      if (r) {
        st.roomForm = Object.assign({}, r);
        modalHandle = ui.modal.open({ title: 'Ubah ' + r.name, body: roomBody(), footer: modalFooter(true), width: 560, onClose: function () { modalHandle = null; st.roomForm = null; } });
        wireModal('room');
      }
    } else if (act === 'toggle-room') {
      var rr = findById(st.rooms, t.getAttribute('data-id'));
      if (rr) { st.rooms = HO.Rooms.update(tenantId, rr.id, { clean: !rr.clean, at: new Date().toISOString(), by: 'Housekeeping' }); render(); }
    }
  }
  el.addEventListener('click', onClick);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    closeModal();
  };
});
