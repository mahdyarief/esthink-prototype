// Building · Mobile Technician — port of HEAD:src/screens/BldMobile.jsx.
// Libs: lib/bldSystems.js, lib/bldAssetTypes.js, lib/bldForms.js, lib/bldOps.js, lib/bldCompliance.js,
// lib/bldCompleteness.js, lib/bldTickets.js, lib/api.js; helper building-ui.js (QR).
App.page('bld-mobile', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var BS, AT, BF, OPS, COMP, BC, BT, API;
  try {
    await App.load('js/pages/esopt/building/shared/building-ui.js');
    BS = await App.lib('lib/bldSystems.js'); AT = await App.lib('lib/bldAssetTypes.js');
    BF = await App.lib('lib/bldForms.js'); OPS = await App.lib('lib/bldOps.js');
    COMP = await App.lib('lib/bldCompliance.js'); BC = await App.lib('lib/bldCompleteness.js');
    BT = await App.lib('lib/bldTickets.js'); API = await App.lib('lib/api.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var B = window.BldUi, tenantId = ctx.tenantId || null;
  var KONDISI = ['Baik', 'Cukup', 'Buruk'];
  function emptyFill() { return { condition: '', action: '', parts: '', note: '', photos: 0, hours: '', certNo: '', certExpiry: '', certFiles: 0, shareLoc: false, incCat: 'Lainnya', urgent: false }; }
  var CERT_CAT = { 'Elevator/Escalator': 'Elevator/Escalator', 'Fire & Life Safety': 'APAR / Fire System', 'Electrical Power': 'Genset' };
  var cardSt = 'background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 12px';
  var lblSt = 'font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px';
  var user = ctx.user || {};
  var who = user.name || user.full_name || user.email || 'Teknisi';
  var st = { assets: [], types: [], type: '', kind: 'maintenance', form: null, dirty: false, tab: (ctx.params && ctx.params._tab) || 'form', step: 'scan', assetId: '', job: null, ans: {}, fill: emptyFill(), result: '', rf: { asset: '', from: '', to: '' }, escMsg: {} };
  function catOf(name) { return AT.catOfType(name, st.types); }
  function loadAll() {
    try { BC.ensureSampleLinks(tenantId); } catch (e) {}
    st.assets = BS.loadBldSystems(tenantId); st.types = AT.loadAssetTypes(tenantId);
    if (!st.type) st.type = (st.assets[0] && st.assets[0].type) || (st.types[0] && st.types[0].name) || '';
    if (!st.assetId) st.assetId = (st.assets[0] && st.assets[0].id) || '';
  }
  function loadFormState() {
    if (st.type) { st.form = BF.loadForm(tenantId, st.kind, st.type, catOf(st.type)); st.dirty = false; }
  }
  loadAll(); loadFormState();
  var places = OPS.assetPlaces(tenantId);
  function locOf(s) { var p = places.find(function (x) { return x.id === s.locId; }); return p ? (p.label || '') : (s.loc || 'Lokasi belum ditautkan'); }
  function asset() { return st.assets.find(function (a) { return a.id === st.assetId; }); }
  function validForm() { return st.form && st.form.items.length > 0 && st.form.items.every(function (i) { return i.label.trim() && (i.kind !== 'choice' || i.options.split(',').filter(function (x) { return x.trim(); }).length >= 2); }); }
  function editForm(mut) { st.form = mut(JSON.parse(JSON.stringify(st.form))); st.dirty = true; render(); }
  function setItem(id, k, v) { editForm(function (f) { f.items = f.items.map(function (i) { if (i.id === id) i[k] = v; return i; }); return f; }); }
  function jobForm() {
    var a = asset(); if (!a || !st.job || st.job.kind === 'lapor') return null;
    var jk = st.job.kind === 'inspeksi' ? 'inspeksi' : 'maintenance';
    return BF.loadForm(tenantId, jk, a.type, catOf(a.type));
  }
  function missingList() {
    if (!st.job || st.step !== 'form') return [];
    var m = []; var jf = jobForm();
    if (st.job.kind === 'lapor') { if (!st.fill.note.trim()) m.push('Uraian gangguan'); return m; }
    if (!jf) return m;
    jf.items.forEach(function (i) { var v = st.ans[i.id]; if (i.kind !== 'note' && (v === undefined || v === '' || v === false)) m.push(i.label); });
    var r = jf.required;
    if (r.condition && !st.fill.condition) m.push('Kondisi aset');
    if (r.photo && !st.fill.photos) m.push('Foto');
    if (r.parts && !st.fill.parts.trim()) m.push('Suku cadang');
    if (r.note && !st.fill.note.trim()) m.push('Catatan');
    if (st.job.kind !== 'inspeksi' && !st.fill.action.trim()) m.push('Tindakan yang dilakukan');
    if (st.job.kind !== 'inspeksi' && !(Number(st.fill.hours) > 0)) m.push('Lama pengerjaan');
    if (st.job.kind === 'inspeksi' && (st.fill.certNo.trim() || st.fill.certExpiry) && !(st.fill.certNo.trim() && st.fill.certExpiry)) m.push('Nomor dan masa berlaku sertifikat harus diisi berdua');
    return m;
  }
  function startJob(j) { st.job = j; st.ans = {}; st.fill = emptyFill(); st.step = 'form'; render(); }
  function submit() {
    var a = asset(); if (!a || !st.job) return;
    var now = new Date().toISOString();
    var lifeSafety = (a.lifeSafety != null ? a.lifeSafety : AT.isLifeSafetyCat(catOf(a.type)));
    var stamp = { by: who, at: now, place: st.fill.shareLoc ? 'Dekat ' + locOf(a) + ' (dari ponsel)' : 'Tidak dibagikan' };
    var jf = jobForm();
    var answers = jf ? jf.items.map(function (i) { return { label: i.label, value: i.kind === 'check' ? (st.ans[i.id] ? 'Ya' : 'Tidak') : (st.ans[i.id] != null ? st.ans[i.id] : '') }; }) : [];
    if (st.job.kind === 'lapor') {
      var list = OPS.WorkOrders.load(tenantId), code = OPS.nextCode(list, 'WO-B');
      OPS.WorkOrders.add(tenantId, { code: code, type: st.fill.urgent ? 'Darurat' : 'Korektif', system: a.code, title: st.fill.incCat + ': ' + st.fill.note.trim(), source: 'Teknisi (ponsel)', vendor: who, priority: st.fill.urgent ? 'P1' : 'P2', status: 'Open', lifeSafety: lifeSafety, opened: now, closed: null, respondHrs: null, repairHrs: null, cost: 0, photos: st.fill.photos, mobile: stamp });
      st.result = 'Gangguan tercatat sebagai ' + code + ' (' + (st.fill.urgent ? 'Darurat' : 'Korektif') + ', Open). Admin gedung akan menugaskannya.';
    } else if (st.job.kind === 'inspeksi') {
      BF.addInspection(tenantId, Object.assign({ asset: a.code, answers: answers, condition: st.fill.condition, note: st.fill.note, photos: st.fill.photos, certNo: st.fill.certNo.trim(), certExpiry: st.fill.certExpiry, certFiles: st.fill.certFiles }, stamp));
      if (st.fill.condition) BS.updateBldSystem(tenantId, a.id, { condition: st.fill.condition });
      var cert = st.fill.certNo.trim() && st.fill.certExpiry;
      if (cert) COMP.addCompliance(tenantId, { code: COMP.nextComplianceCode(tenantId), item: 'Sertifikat inspeksi ' + BS.assetName(a), category: CERT_CAT[catOf(a.type)] || 'Lainnya', system: a.code, issuer: 'Diunggah ' + who + ' (ponsel)', number: st.fill.certNo.trim(), issued: OPS.today(), expiry: st.fill.certExpiry, revoked: false });
      st.result = cert ? 'Hasil inspeksi tersimpan dan sertifikat tercatat di Compliance & Sertifikasi.' : 'Hasil inspeksi tersimpan sebagai bukti pada catatan inspeksi aset.';
    } else {
      var wo = st.job.wo;
      if (st.job.kind === 'pm') {
        var list2 = OPS.WorkOrders.load(tenantId), code2 = OPS.nextCode(list2, 'WO-B');
        OPS.WorkOrders.add(tenantId, { code: code2, type: 'Preventif', system: a.code, title: st.job.pm.task, source: st.job.pm.code, vendor: who, priority: 'P3', status: 'In Progress', lifeSafety: lifeSafety, opened: now, closed: null, respondHrs: 0.1, repairHrs: null, cost: 0 });
        wo = OPS.WorkOrders.load(tenantId).find(function (w) { return w.code === code2; });
      }
      var status = lifeSafety ? 'Testing' : 'Selesai';
      OPS.WorkOrders.update(tenantId, wo.id, { status: status, repairHrs: Number(st.fill.hours), respondHrs: (wo.respondHrs != null ? wo.respondHrs : 0.1), closed: status === 'Selesai' ? now : null, checklist: answers, condition: st.fill.condition, action: st.fill.action.trim(), parts: st.fill.parts, note: st.fill.note, photos: st.fill.photos, mobile: stamp });
      if (st.fill.condition) BS.updateBldSystem(tenantId, a.id, { condition: st.fill.condition });
      if (status === 'Selesai' && wo.type === 'Preventif') {
        var pm = OPS.PMs.load(tenantId).find(function (p) { return p.code === wo.source; });
        if (pm) { var days = parseInt(String(pm.interval).replace(/\D/g, ''), 10) || 30; OPS.PMs.update(tenantId, pm.id, { last: OPS.today(), next: new Date(Date.now() + days * 86400000).toISOString().slice(0, 10) }); }
      }
      st.result = lifeSafety ? wo.code + ' masuk tahap Testing. Aset life-safety: perlu hasil uji dan approval Manager sebelum kembali beroperasi.' : wo.code + ' selesai. Riwayat aset dan Health Score diperbarui.';
    }
    try { BT.syncWorkOrdersToTickets(tenantId, OPS.WorkOrders.load(tenantId)); } catch (e) {}
    st.step = 'done'; places = OPS.assetPlaces(tenantId); loadAll(); render();
  }
  function phoneBtn(iconName, label, action, primary, disabled, extraAttrs) {
    return h`<button type="button" class="${primary ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="${action}" ${extraAttrs || ''} ${disabled ? 'disabled' : ''} style="width:100%;justify-content:center;padding:9px 10px;font-size:12.5px;margin-bottom:8px;display:flex;align-items:center;gap:6px">${iconName ? icon(iconName, 14) : ''}${label}</button>`;
  }
  function formSettingsHtml() {
    var usedTypes = [...new Set(st.assets.map(function (a) { return a.type; }))];
    var vf = validForm();
    return h`<div class="card p-[15px] gap-0" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        ${icon('ClipboardList', 14, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Form per Jenis Aset</span>
        <div style="display:inline-block;width:230px;margin-left:8px;vertical-align:middle"><select class="select" style="width:230px" data-mob="type" aria-label="Jenis aset">${st.types.map(function (t) { return h`<option value="${t.name}"${st.type === t.name ? ' selected' : ''}>${t.cat} · ${t.name}${usedTypes.indexOf(t.name) !== -1 ? '' : ' (belum ada aset)'}</option>`; })}</select></div>
        ${BF.FORM_KINDS.map(function (k) { return h`<button type="button" class="${st.kind === k[0] ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="mob-kind" data-kind="${k[0]}">${k[1]}</button>`; })}
        ${st.form ? h`<span class="badge ${st.form.custom ? 'badge-info' : 'badge-unknown'}" style="font-size:9px">${st.form.custom ? 'Disusun sendiri' : 'Bawaan kategori ' + catOf(st.type)}</span>` : ''}
        <span style="margin-left:auto;display:flex;gap:8px">
          ${st.form && st.form.custom ? h`<button type="button" class="btn-sm-ghost" data-action="mob-reset-form">${icon('RotateCcw', 12)} Kembalikan ke bawaan</button>` : ''}
          <button type="button" class="btn-sm-primary" data-action="mob-save-form" ${(!st.dirty || !vf) ? 'disabled' : ''}>Simpan form</button>
        </span>
      </div>
      ${st.form ? h`<div class="table-container"><table class="table dtable"><thead><tr><th style="width:36px">No</th><th>Butir pemeriksaan</th><th style="width:150px">Jenis isian</th><th>Pilihan (pisahkan koma)</th><th style="width:50px"></th></tr></thead><tbody>
        ${st.form.items.map(function (i, n) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${n + 1}</td>
          <td><input class="input" data-mob-item="${i.id}" data-field="label" aria-label="Butir ${n + 1}" style="padding:5px 9px;font-size:12px" placeholder="cth. Filter bersih" value="${i.label}"/></td>
          <td><div style="min-width:150px"><select class="select" data-mob-kind="${i.id}" aria-label="Jenis isian butir ${n + 1}">${BF.ITEM_KINDS.map(function (k) { return h`<option value="${k[0]}"${i.kind === k[0] ? ' selected' : ''}>${k[1]}</option>`; })}</select></div></td>
          <td>${i.kind === 'choice' ? h`<input class="input" data-mob-item="${i.id}" data-field="options" aria-label="Pilihan butir ${n + 1}" style="padding:5px 9px;font-size:12px" placeholder="cth. Baik, Aus, Perlu ganti" value="${i.options}"/>` : h`<span style="font-size:11px;color:var(--text-300)">—</span>`}</td>
          <td><button type="button" class="btn-sm-ghost" data-action="mob-del-item" data-id="${i.id}" aria-label="Hapus butir ${n + 1}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></td></tr>`; })}
      </tbody></table></div>
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:10px">
        <button type="button" class="btn-sm-outline" data-action="mob-add-item">${icon('Plus', 13)} Tambah butir</button>
        <span style="font-size:12px;color:var(--text-300)">Wajib diisi sebelum kirim:</span>
        ${BF.REQUIRED_FIELDS.filter(function (r) { return st.kind === 'maintenance' || r[0] !== 'parts'; }).map(function (r) { return h`<label style="display:flex;align-items:center;gap:5px;font-size:12px;color:var(--text-200)"><input class="input" type="checkbox" data-mob-req="${r[0]}" ${st.form.required[r[0]] ? 'checked' : ''}/>${r[1]}</label>`; })}
        ${st.dirty && !vf ? h`<span style="font-size:11.5px;color:var(--down)">Setiap butir perlu nama; butir Pilihan perlu minimal dua pilihan.</span>` : ''}
      </div>` : ''}
      ${B.sourceNote('form berlaku untuk semua aset berjenis ' + (st.type || '—') + '. Form maintenance dipakai saat teknisi mengerjakan Work Order; form inspeksi dipakai untuk inspeksi wajib. Perubahan berlaku untuk pengisian berikutnya; hasil yang sudah dikirim tidak berubah. Siapa yang boleh mengisi diatur lewat peran Technician di Users & Roles.')}
    </div>`;
  }
  function phoneHtml() {
    var a = asset();
    var wos = OPS.WorkOrders.load(tenantId);
    var myWos = a ? wos.filter(function (w) { return w.system === a.code; }).slice().sort(function (x, y) { return String(y.opened).localeCompare(String(x.opened)); }) : [];
    var openWos = myWos.filter(function (w) { return OPS.woOpen(w) && ['Open', 'Dispatched', 'In Progress'].indexOf(w.status) !== -1; });
    var duePm = a ? OPS.PMs.load(tenantId).filter(function (p) { return p.system === a.code && OPS.pmStatus(p, tenantId) !== 'scheduled' && !wos.some(function (w) { return w.source === p.code && OPS.woOpen(w); }); }) : [];
    var myInsp = a ? BF.loadInspections(tenantId).filter(function (i) { return i.asset === a.code; }) : [];
    var lifeSafety = a ? (a.lifeSafety != null ? a.lifeSafety : AT.isLifeSafetyCat(catOf(a.type))) : false;
    var JF = st.job && st.job.kind !== 'lapor' ? jobForm() : null;
    var inner = '';
    if (st.step === 'scan') {
      inner = h`<div style="${lblSt}">Pindai kode QR aset</div>
        <div style="display:flex;justify-content:center;padding:14px 0">${a ? B.qrImage(a.code, 150) : ''}</div>
        <div style="margin-bottom:10px"><select class="select" style="width:100%" data-mob="asset" aria-label="Aset yang dipindai">${st.assets.map(function (x) { return h`<option value="${x.id}"${x.id === st.assetId ? ' selected' : ''}>${x.code} — ${BS.assetName(x)}</option>`; })}</select></div>
        ${phoneBtn('ScanLine', 'Pindai', 'mob-step', true, !a, 'data-step="asset"')}
        <div style="font-size:10.5px;color:var(--text-300);line-height:1.5">Di lapangan teknisi memindai label di aset dengan kamera ponsel. Di simulasi ini aset dipilih dari daftar. Teknisi masuk sekali dengan akunnya; nama di kanan atas ikut tercatat.</div>`;
    } else if (st.step === 'asset' && a) {
      inner = h`<div style="${cardSt};margin-bottom:12px"><div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--cyan)">${a.code}</div><div style="font-size:13px;color:var(--text-100);font-weight:600">${BS.assetName(a)}</div><div style="font-size:11px;color:var(--text-300)">${catOf(a.type)} · ${a.type}</div><div style="font-size:11px;color:var(--text-300)">${locOf(a)}</div>${lifeSafety ? h`<div style="font-size:10.5px;color:var(--down);margin-top:4px">Aset life-safety</div>` : ''}</div>
        <div style="${lblSt}">Pekerjaan menunggu</div>
        <div style="font-size:12px;color:var(--text-200);margin-bottom:12px">${openWos.length} Work Order terbuka · ${duePm.length} PM jatuh tempo</div>
        ${phoneBtn('Wrench', 'Input maintenance', 'mob-step', true, false, 'data-step="pick"')}
        ${phoneBtn('History', 'Cek riwayat maintenance', 'mob-step', false, false, 'data-step="history"')}`;
    } else if (st.step === 'pick' && a) {
      inner = h`<div style="${lblSt}">Pilih pekerjaan</div>
        ${openWos.map(function (w) { return phoneBtn(null, h`<span style="text-align:left"><b style="font-family:var(--font-mono)">${w.code}</b> · ${w.type}<br/><span style="font-size:11px;opacity:.85">${w.title}</span></span>`, 'mob-start-wo', false, false, 'data-id="' + w.id + '"'); })}
        ${duePm.map(function (p) { return phoneBtn(null, h`<span style="text-align:left"><b style="font-family:var(--font-mono)">${p.code}</b> · PM jatuh tempo<br/><span style="font-size:11px;opacity:.85">${p.task}</span></span>`, 'mob-start-pm', false, false, 'data-id="' + p.id + '"'); })}
        ${(openWos.length + duePm.length === 0) ? h`<div style="font-size:11.5px;color:var(--text-300);margin-bottom:10px">Tidak ada Work Order terbuka atau PM jatuh tempo untuk aset ini.</div>` : ''}
        ${phoneBtn(null, 'Inspeksi', 'mob-start-inspeksi', false, false)}
        ${phoneBtn(null, 'Lapor gangguan baru', 'mob-start-lapor', false, false)}`;
    } else if (st.step === 'form' && a && st.job) {
      var title = st.job.kind === 'wo' ? st.job.wo.code + ' · ' + st.job.wo.type : st.job.kind === 'pm' ? st.job.pm.code + ' · PM' : st.job.kind === 'inspeksi' ? 'Inspeksi' : 'Lapor gangguan baru';
      var sub = a.code + ' — ' + ((st.job.wo && st.job.wo.title) || (st.job.pm && st.job.pm.task) || BS.assetName(a));
      var miss = missingList();
      var itemsHtml = JF ? JF.items.map(function (i) {
        if (i.kind === 'check') return h`<div style="margin-bottom:9px"><label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-100)"><input class="input" type="checkbox" data-mob-ans="${i.id}" ${st.ans[i.id] ? 'checked' : ''}/>${i.label}</label></div>`;
        var ctl = i.kind === 'choice' ? h`<select class="select" style="min-width:200px" data-mob-anssel="${i.id}" aria-label="${i.label}"><option value="">— pilih —</option>${i.options.split(',').map(function (o) { return o.trim(); }).filter(Boolean).map(function (o) { return h`<option value="${o}"${st.ans[i.id] === o ? ' selected' : ''}>${o}</option>`; })}</select>`
          : i.kind === 'number' ? h`<input class="input" data-mob-ans="${i.id}" aria-label="${i.label}" type="number" style="padding:6px 9px;font-size:12px" value="${st.ans[i.id] != null ? st.ans[i.id] : ''}"/>`
          : i.kind === 'note' ? h`<textarea class="textarea" data-mob-ans="${i.id}" aria-label="${i.label}" style="padding:6px 9px;font-size:12px;min-height:44px">${st.ans[i.id] != null ? st.ans[i.id] : ''}</textarea>` : '';
        return h`<div style="margin-bottom:9px"><div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">${i.label}</div>${ctl}</div>`;
      }) : '';
      var condHtml = (st.job.kind !== 'lapor' && JF) ? h`<div style="font-size:11.5px;color:var(--text-300);margin:10px 0 3px">Kondisi aset${JF.required.condition ? ' *' : ''}</div><div style="display:flex;gap:6px;margin-bottom:9px">${KONDISI.map(function (k) { return h`<button type="button" class="${st.fill.condition === k ? 'btn-sm-primary' : 'btn-sm-outline'}" style="flex:1;justify-content:center" data-action="mob-condition" data-v="${k}">${k}</button>`; })}</div>` : '';
      var laporHtml = st.job.kind === 'lapor' ? h`<div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">Kategori gangguan</div><div style="margin-bottom:9px"><select class="select" style="width:100%" data-mob="incCat" aria-label="Kategori gangguan">${OPS.INCIDENT_CATS.map(function (c) { return h`<option value="${c}"${st.fill.incCat === c ? ' selected' : ''}>${c}</option>`; })}</select></div><label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-100);margin-bottom:9px"><input class="input" type="checkbox" data-mob="urgent" ${st.fill.urgent ? 'checked' : ''}/>Darurat — aset tidak bisa dipakai</label>` : '';
      var workHtml = (st.job.kind !== 'inspeksi' && st.job.kind !== 'lapor') ? h`<div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">Tindakan yang dilakukan *</div><textarea class="textarea" data-mob-fill="action" aria-label="Tindakan yang dilakukan" style="padding:6px 9px;font-size:12px;min-height:44px;margin-bottom:9px" placeholder="cth. Ganti filter, kencangkan belt">${st.fill.action}</textarea><div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">Lama pengerjaan (jam) *</div><input class="input" data-mob-fill="hours" aria-label="Lama pengerjaan" type="number" min="0" step="0.5" style="padding:6px 9px;font-size:12px;margin-bottom:9px" value="${st.fill.hours}"/><div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">Suku cadang${JF && JF.required.parts ? ' *' : ''}</div><input class="input" data-mob-fill="parts" aria-label="Suku cadang" style="padding:6px 9px;font-size:12px;margin-bottom:9px" placeholder="cth. Filter G4 × 2" value="${st.fill.parts}"/>` : '';
      var certHtml = st.job.kind === 'inspeksi' ? h`<div style="font-size:11.5px;color:var(--text-300);margin:4px 0 3px">Sertifikat hasil inspeksi (opsional)</div><input class="input" data-mob-fill="certNo" aria-label="Nomor sertifikat" style="padding:6px 9px;font-size:12px;margin-bottom:6px" placeholder="Nomor sertifikat" value="${st.fill.certNo}"/><input class="input" data-mob-fill="certExpiry" aria-label="Berlaku sampai" type="date" style="padding:6px 9px;font-size:12px;margin-bottom:6px" value="${st.fill.certExpiry}"/>${phoneBtn('FileUp', 'Unggah sertifikat (' + st.fill.certFiles + ')', 'mob-certfile', false, false)}` : '';
      var noteLabel = st.job.kind === 'lapor' ? 'Uraian gangguan *' : 'Catatan' + (JF && JF.required.note ? ' *' : '');
      inner = h`<div style="${lblSt}">${title}</div><div style="font-size:12px;color:var(--text-100);margin-bottom:10px">${sub}</div>${itemsHtml}${condHtml}${laporHtml}${workHtml}
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">${noteLabel}</div>
        <textarea class="textarea" data-mob-fill="note" aria-label="Catatan" style="padding:6px 9px;font-size:12px;min-height:48px;margin-bottom:9px">${st.fill.note}</textarea>
        ${phoneBtn('Camera', 'Tambah foto kondisi' + (JF && JF.required.photo ? ' *' : '') + ' (' + st.fill.photos + ')', 'mob-photo', false, false)}
        ${certHtml}
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);margin-bottom:8px"><input class="input" type="checkbox" data-mob="shareLoc" ${st.fill.shareLoc ? 'checked' : ''}/>Sertakan lokasi ponsel</label>
        <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Dicatat atas nama ${who} beserta waktu kirim.</div>
        ${miss.length ? h`<div style="font-size:11px;color:var(--warn);margin-bottom:8px;line-height:1.45">Belum diisi: ${miss.join(', ')}</div>` : ''}
        ${phoneBtn('CheckCircle', 'Kirim', 'mob-submit', true, miss.length > 0)}`;
    } else if (st.step === 'done') {
      inner = h`<div style="text-align:center;padding:40px 6px">${icon('CheckCircle', 40, { style: 'color:var(--up)' })}<div style="font-size:13px;color:var(--text-100);font-weight:600;margin:12px 0 6px">Terkirim</div><div style="font-size:12px;color:var(--text-200);line-height:1.55;margin-bottom:8px">${st.result}</div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:16px">Dicatat atas nama ${who} · ${B.fmtWhen(new Date().toISOString())}</div>${phoneBtn('ScanLine', 'Pindai aset lain', 'mob-step', false, false, 'data-step="scan"')}</div>`;
    } else if (st.step === 'history' && a) {
      inner = h`<div style="${lblSt}">Riwayat maintenance · ${a.code}</div>
        ${(myWos.length + myInsp.length === 0) ? h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada riwayat untuk aset ini.</div>` : ''}
        ${myWos.map(function (w) { return h`<div style="${cardSt};margin-bottom:8px"><div style="display:flex;align-items:center;gap:6px"><span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${w.code}</span><span class="badge ${OPS.WO_STATUS_C[w.status] || ''}" style="font-size:8.5px">${w.status}</span><span style="margin-left:auto;font-size:10px;color:var(--text-300)">${B.fmtWhen(w.opened)}</span></div><div style="font-size:12px;color:var(--text-100)">${w.title}</div>${w.action ? h`<div style="font-size:11px;color:var(--text-200)">Tindakan: ${w.action}</div>` : ''}<div style="font-size:10.5px;color:var(--text-300)">${w.type} · ${(w.mobile && w.mobile.by) || w.vendor}${w.condition ? ' · kondisi ' + w.condition : ''}${w.photos ? ' · ' + w.photos + ' foto' : ''}</div></div>`; })}
        ${myInsp.map(function (i) { return h`<div style="${cardSt};margin-bottom:8px"><div style="display:flex;align-items:center;gap:6px"><span class="badge badge-info" style="font-size:8.5px">Inspeksi</span><span style="margin-left:auto;font-size:10px;color:var(--text-300)">${B.fmtWhen(i.at)}</span></div><div style="font-size:10.5px;color:var(--text-300)">${i.by} · kondisi ${i.condition || '—'} · ${i.photos} foto${i.certNo ? ' · sertifikat ' + i.certNo : ''}</div></div>`; })}`;
    }
    var back = st.step !== 'scan' ? h`<button type="button" aria-label="Kembali" data-action="mob-back" style="background:none;border:none;color:#fff;cursor:pointer;padding:0;display:flex">${icon('ArrowLeft', 15)}</button>` : '';
    return h`<div class="card p-[15px] gap-0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">${icon('Smartphone', 14, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Simulasi Ponsel Teknisi</span></div>
      <div style="display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap">
        <div style="width:330px;border:8px solid var(--bg-elevated);border-radius:28px;background:var(--bg-surface);box-shadow:var(--shadow-md);overflow:hidden;flex-shrink:0">
          <div style="background:var(--cyan);color:#fff;padding:10px 14px;display:flex;align-items:center;gap:8px">${back}<span style="font-size:12px;font-weight:700">ESOPT · Aset Gedung</span><span style="margin-left:auto;font-size:10px;opacity:.9">${who}</span></div>
          <div style="padding:14px;min-height:420px">${inner}</div>
        </div>
        <div style="flex:1 1 320px;font-size:12px;color:var(--text-200);line-height:1.65">
          <div class="sect-lbl mb-3">Yang terjadi setelah Kirim</div>
          <div>• <b>Work Order terbuka</b> — hasil form, kondisi, dan lama pengerjaan tersimpan di Work Order itu. Aset biasa langsung Selesai; aset life-safety masuk Testing dan menunggu approval Manager.</div>
          <div>• <b>PM jatuh tempo</b> — sistem membuat Work Order preventif, lalu jadwal berikutnya bergeser setelah selesai.</div>
          <div>• <b>Inspeksi</b> — hasil form inspeksi tersimpan sebagai bukti. Bila nomor dan masa berlaku sertifikat diisi, sertifikatnya langsung tercatat di Compliance &amp; Sertifikasi.</div>
          <div>• <b>Lapor gangguan baru</b> — menjadi Work Order korektif (atau darurat) berstatus Open untuk ditugaskan admin gedung.</div>
          <div style="margin-top:8px">Kondisi aset yang diisi teknisi memperbarui Health Score. Riwayat di ponsel tidak menampilkan biaya.</div>
          <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button type="button" class="btn-sm-outline" data-action="mob-nav-tickets">Lihat di Ticketing</button><button type="button" class="btn-sm-outline" data-action="mob-goto-registry">Lihat detail aset</button></div>
          ${B.sourceNote('kiriman dari simulasi ini benar-benar menulis ke data prototype. Foto, berkas sertifikat, dan lokasi ponsel belum diambil sungguhan: foto dan berkas hanya dihitung jumlahnya, lokasi diisi dari lokasi aset.')}
        </div>
      </div></div>`;
  }
  function resultListHtml() {
    var insp = BF.loadInspections(tenantId).map(function (i) { return { id: i.id, kind: 'Inspeksi', asset: i.asset, at: i.at, by: i.by, condition: i.condition, summary: (i.answers || []).map(function (a) { return a.label + ': ' + a.value; }).join(' · '), problem: i.condition === 'Buruk' || (i.answers || []).some(function (a) { return a.value === 'Tidak'; }), photos: i.photos, cert: i.certNo }; });
    var wo = OPS.WorkOrders.load(tenantId).filter(function (w) { return w.mobile; }).map(function (w) { return { id: w.id, kind: 'Work Order', asset: w.system, at: w.closed || w.opened, by: w.mobile.by, condition: w.condition, summary: w.title + (w.action ? ' · tindakan: ' + w.action : ''), problem: w.condition === 'Buruk', photos: w.photos || 0, cert: '' }; });
    var rows = insp.concat(wo).filter(function (r) { return !st.rf.asset || r.asset === st.rf.asset; })
      .filter(function (r) { return !st.rf.from || String(r.at).slice(0, 10) >= st.rf.from; })
      .filter(function (r) { return !st.rf.to || String(r.at).slice(0, 10) <= st.rf.to; })
      .sort(function (x, y) { return String(y.at).localeCompare(String(x.at)); });
    return h`<div class="card p-[15px] gap-0" style="margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        ${icon('ClipboardList', 14, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Hasil Isian Teknisi</span>
        <div style="width:240px"><select class="select" style="width:240px" data-mob="rf-asset" aria-label="Filter aset hasil isian"><option value="">Semua aset</option>${st.assets.map(function (aa) { return h`<option value="${aa.code}"${st.rf.asset === aa.code ? ' selected' : ''}>${aa.code} — ${BS.assetName(aa)}</option>`; })}</select></div>
        <input class="input" data-mob="rf-from" aria-label="Dari tanggal" type="date" style="width:150px;padding:5px 8px;font-size:12px" value="${st.rf.from}"/>
        <input class="input" data-mob="rf-to" aria-label="Sampai tanggal" type="date" style="width:150px;padding:5px 8px;font-size:12px" value="${st.rf.to}"/>
        <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${rows.length} hasil</span>
      </div>
      <div class="table-container"><table class="table dtable"><thead><tr><th>Waktu</th><th>Aset</th><th>Jenis</th><th>Pelaku</th><th>Kondisi</th><th>Ringkasan isian</th><th>Foto</th><th>Eskalasi</th></tr></thead><tbody>
      ${rows.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:22px;color:var(--text-300);font-size:12px">Belum ada hasil isian. Kirim satu dari simulasi ponsel di bawah.</td></tr>` : ''}
      ${rows.map(function (r) { return h`<tr><td style="font-size:10.5px;color:var(--text-300);white-space:nowrap">${B.fmtWhen(r.at)}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${r.asset}</td><td style="font-size:11.5px">${r.kind}${r.cert ? h`<span class="badge badge-info" style="font-size:8.5px;margin-left:5px">sertifikat</span>` : ''}</td><td style="font-size:11.5px">${r.by}</td><td>${r.condition ? h`<span class="badge ${r.condition === 'Buruk' ? 'badge-critical' : r.condition === 'Cukup' ? 'badge-warn' : 'badge-up'}" style="font-size:9px">${r.condition}</span>` : h`<span style="color:var(--text-300)">—</span>`}</td><td style="font-size:11px;color:var(--text-200);max-width:340px">${r.summary}</td><td style="font-family:var(--font-mono);font-size:11px">${r.photos}</td><td>${r.problem ? (st.escMsg[r.id] ? h`<span style="font-size:11px;color:var(--up)">${st.escMsg[r.id]}</span>` : h`<button type="button" class="btn-sm-outline" data-action="mob-escalate" data-kind="${r.kind}" data-id="${r.id}" style="padding:3px 8px;font-size:11px">${icon('Ticket', 11)} Buat tiket</button>`) : h`<span style="font-size:11px;color:var(--text-300)">—</span>`}</td></tr>`; })}
      </tbody></table></div>
      ${B.sourceNote('hasil isian dari inspeksi dan Work Order yang dikirim dari ponsel. Nama pelaku diambil dari user yang sedang login. Temuan dengan kondisi Buruk atau checklist bernilai Tidak bisa dibuatkan tiket di Ticketing; satu temuan bisa menghasilkan lebih dari satu tiket bila ditangani berbeda.')}
    </div>`;
  }
  function render() {
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Mobile Technician</h1><div class="page-sub">Form yang diisi teknisi saat memindai kode QR aset, dan simulasi tampilannya di ponsel</div></div><button type="button" class="btn-sm-outline" data-action="mob-goto-registry">Cetak kode QR di Asset Registry</button></div>
      <div role="tablist" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:16px">${[['form', 'Form & Simulasi'], ['hasil', 'Hasil Isian Teknisi']].map(function (t) { var on = st.tab === t[0]; return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="mob-tab" data-tab="${t[0]}" style="padding:9px 14px;background:none;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};margin-bottom:-1px;color:${on ? 'var(--text-100)' : 'var(--text-300)'};font-size:12.5px;font-weight:600;cursor:pointer">${t[1]}</button>`; })}</div>
      ${st.tab === 'form' ? formSettingsHtml() : ''}
      ${st.tab === 'hasil' ? resultListHtml() : ''}
      ${st.tab === 'form' ? phoneHtml() : ''}
    </div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'); if (act.indexOf('mob-') !== 0) return;
    if (act === 'mob-tab') { st.tab = t.getAttribute('data-tab'); render(); }
    else if (act === 'mob-kind') { st.kind = t.getAttribute('data-kind'); loadFormState(); render(); }
    else if (act === 'mob-add-item') { editForm(function (f) { f.items.push(BF.newItem()); return f; }); }
    else if (act === 'mob-del-item') { var id = t.getAttribute('data-id'); editForm(function (f) { f.items = f.items.filter(function (x) { return x.id !== id; }); return f; }); }
    else if (act === 'mob-reset-form') { st.form = BF.resetForm(tenantId, st.kind, st.type, catOf(st.type)); st.dirty = false; render(); }
    else if (act === 'mob-save-form') { st.form = BF.saveForm(tenantId, st.kind, st.type, st.form); st.dirty = false; render(); }
    else if (act === 'mob-goto-registry') { ctx.navigate('bld-registry'); }
    else if (act === 'mob-nav-tickets') { ctx.navigate('ticket-all', { module: 'Building' }); }
    else if (act === 'mob-step') { st.step = t.getAttribute('data-step'); render(); }
    else if (act === 'mob-back') { st.step = (st.step === 'asset' || st.step === 'done') ? 'scan' : 'asset'; render(); }
    else if (act === 'mob-start-wo') { var w = OPS.WorkOrders.load(tenantId).find(function (x) { return x.id === t.getAttribute('data-id'); }); if (w) startJob({ kind: 'wo', wo: w }); }
    else if (act === 'mob-start-pm') { var p = OPS.PMs.load(tenantId).find(function (x) { return x.id === t.getAttribute('data-id'); }); if (p) startJob({ kind: 'pm', pm: p }); }
    else if (act === 'mob-start-inspeksi') { startJob({ kind: 'inspeksi' }); }
    else if (act === 'mob-start-lapor') { startJob({ kind: 'lapor' }); }
    else if (act === 'mob-condition') { st.fill.condition = t.getAttribute('data-v'); render(); }
    else if (act === 'mob-photo') { st.fill.photos += 1; render(); }
    else if (act === 'mob-certfile') { st.fill.certFiles += 1; render(); }
    else if (act === 'mob-submit') { submit(); }
    else if (act === 'mob-escalate') {
      var kind2 = t.getAttribute('data-kind'), id2 = t.getAttribute('data-id');
      var rows = BF.loadInspections(tenantId).map(function (i) { return { id: i.id, kind: 'Inspeksi', asset: i.asset, at: i.at, by: i.by, condition: i.condition, summary: (i.answers || []).map(function (a) { return a.label + ': ' + a.value; }).join(' · '), problem: i.condition === 'Buruk' || (i.answers || []).some(function (a) { return a.value === 'Tidak'; }), photos: i.photos, cert: i.certNo }; })
        .concat(OPS.WorkOrders.load(tenantId).filter(function (w) { return w.mobile; }).map(function (w) { return { id: w.id, kind: 'Work Order', asset: w.system, at: w.closed || w.opened, by: w.mobile.by, condition: w.condition, summary: w.title + (w.action ? ' · tindakan: ' + w.action : ''), problem: w.condition === 'Buruk', photos: w.photos || 0, cert: '' }; }));
      var r = rows.find(function (x) { return String(x.id) === id2 && x.kind === kind2; });
      if (!r) return;
      t.disabled = true;
      API.nextCode(tenantId, 'tickets', 'INC').then(function (code) {
        return API.Tickets.create(tenantId, { code: code, priority: r.condition === 'Buruk' ? 'P1' : 'P2', status: 'Open', title: '[' + r.asset + '] Temuan ' + r.kind.toLowerCase() + ': ' + r.summary.slice(0, 90), assignee: null, team: null, asset: r.asset, site: null, created_by: r.by || 'system', module: 'Building', wo_type: 'Corrective', description: 'Dari hasil isian ' + r.kind + ' oleh ' + r.by + ', ' + B.fmtWhen(r.at) + '. ' + r.summary }).then(function () { st.escMsg[r.id] = 'Tiket ' + code + ' dibuat'; render(); });
      }).catch(function (err) { st.escMsg[r.id] = 'Gagal membuat tiket: ' + err.message; render(); });
    }
  }
  function onChange(e) {
    var c = e.target; if (!c || !c.getAttribute) return;
    var m = c.getAttribute('data-mob');
    if (m === 'type') { st.type = c.value; loadFormState(); render(); return; }
    if (m === 'asset') { st.assetId = c.value; render(); return; }
    if (m === 'incCat') { st.fill.incCat = c.value; return; }
    if (m === 'urgent') { st.fill.urgent = c.checked; render(); return; }
    if (m === 'shareLoc') { st.fill.shareLoc = c.checked; return; }
    if (m === 'rf-asset') { st.rf.asset = c.value; render(); return; }
    if (m === 'rf-from') { st.rf.from = c.value; render(); return; }
    if (m === 'rf-to') { st.rf.to = c.value; render(); return; }
    var ik = c.getAttribute('data-mob-kind');
    if (ik) { setItem(ik, 'kind', c.value); return; }
    var iq = c.getAttribute('data-mob-req');
    if (iq) { var reqKey = iq; editForm(function (f) { f.required[reqKey] = c.checked; return f; }); return; }
    var as = c.getAttribute('data-mob-anssel');
    if (as) { st.ans[as] = c.value; render(); return; }
    var ac = c.getAttribute('data-mob-ans');
    if (ac && c.type === 'checkbox') { st.ans[ac] = c.checked; return; }
  }
  function onInput(e) {
    var c = e.target; if (!c || !c.getAttribute) return;
    var ii = c.getAttribute('data-mob-item');
    if (ii) { var f2 = c.getAttribute('data-field'); if (st.form) { st.form.items.forEach(function (i) { if (i.id === ii) i[f2] = c.value; }); st.dirty = true; var sv = el.querySelector('[data-action="mob-save-form"]'); if (sv) sv.disabled = !st.dirty || !validForm(); } return; }
    var af = c.getAttribute('data-mob-fill');
    if (af) { st.fill[af] = c.value; var sub = el.querySelector('[data-action="mob-submit"]'); if (sub) { var miss = missingList(); sub.disabled = miss.length > 0; var warn = sub.parentNode && sub.parentNode.querySelector; } var w2 = el.querySelectorAll('div'); for (var k2 = 0; k2 < w2.length; k2++) { if (w2[k2].textContent && w2[k2].textContent.indexOf('Belum diisi:') === 0) { w2[k2].remove(); } } if (missingList().length) { var nb = el.querySelector('[data-action="mob-submit"]'); var d = document.createElement('div'); d.setAttribute('style', 'font-size:11px;color:var(--warn);margin-bottom:8px;line-height:1.45'); d.textContent = 'Belum diisi: ' + missingList().join(', '); if (nb && nb.parentNode) nb.parentNode.insertBefore(d, nb); } return; }
    var aa = c.getAttribute('data-mob-ans');
    if (aa && c.type !== 'checkbox') { st.ans[aa] = c.value; return; }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); el.removeEventListener('input', onInput); };
});
