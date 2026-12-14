// Lisensi · Lisensi & Aktivasi — replaces HEAD:src/screens/LicenseActivation.jsx
// Libs: lib/licensing.js, lib/licenses.js, lib/licenseMaster.js
App.page('admin/licenses', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC, LC, LM;
  try { LIC = await App.lib('lib/licensing.js'); LC = await App.lib('lib/licenses.js'); LM = await App.lib('lib/licenseMaster.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var companies = LIC.loadCompanies();
  var rows = LC.loadLicenses();
  var fCompany = '', expanded = null;
  var handle = null, addonHandle = null, editingId = null, form = null;
  var addonFor = null, addonQty = 1, addonNote = '';
  function closeHandle(hd) { if (hd) { try { hd.close(); } catch (e) {} } }
  function today() { return new Date().toISOString().slice(0, 10); }
  function plusYear(d) { var x = new Date(d); x.setFullYear(x.getFullYear() + 1); return x.toISOString().slice(0, 10); }
  function emptyForm() {
    return { companyId: '', licenseNo: LC.newLicenseNo(), deployment: 'cloud', useState: 'belum_aktif', start: today(), expiry: plusYear(today()), graceDays: LC.DEFAULT_GRACE, note: '' };
  }
  function coById(id) { for (var i = 0; i < companies.length; i++) if (companies[i].id === id) return companies[i]; return null; }
  function coName(id) { var c = coById(id); return c ? c.name : '—'; }
  function pkgOf(id) { return LIC.companySub(coById(id)); }
  function menusOf(id) { return Array.from(LIC.companyMenus(coById(id))); }
  function hasEsthink(id) { return menusOf(id).indexOf('retail') >= 0; }
  function quotaOf(id) { return LC.outletQuotaOf(id, hasEsthink(id)); }
  function filtered() { return rows.filter(function (l) { return !fCompany || l.companyId === fCompany; }); }
  function lbl(text) { return h`<div style="font-size:10.5px;font-weight:600;color:var(--text-300);letter-spacing:.05em;text-transform:uppercase;margin-bottom:5px">${text}</div>`; }
  function kpiCard(iconName, label, value, tone) {
    return h`<div class="card p-[15px] gap-0" style="padding:12px 15px">
      <div style="display:flex;align-items:center;gap:7px;color:var(--text-300);font-size:10.5px;text-transform:uppercase;letter-spacing:.05em"><span style="color:${tone};display:inline-flex">${App.icon(iconName, 14)}</span>${label}</div>
      <div style="font-size:22px;font-weight:700;font-family:var(--font-mono);color:${tone};margin-top:5px">${value}</div>
    </div>`;
  }
  function detailRow(l, pkg, retail, q, used, v) {
    var valid = LC.signatureValid(l);
    return h`<tr><td colSpan="8" style="background:var(--bg-overlay);padding:14px 18px">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
        <div>
          ${lbl('Validasi offline')}
          <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;margin-bottom:12px">
            ${App.icon('ShieldCheck', 13, { style: 'color:' + (valid ? 'var(--up)' : 'var(--down)') })}
            <span style="font-family:var(--font-mono)">${l.signature}</span>
            <span class="badge ${valid ? 'badge-up' : 'badge-critical'}">${valid ? 'signature valid' : 'signature tidak cocok'}</span>
          </div>
          ${lbl('Isi paket')}
          <div style="font-size:11.5px;color:var(--text-200);line-height:1.6">${pkg ? h`${(pkg.menus || []).length} menu — diatur di <b>Subscription</b>, dan tertutup seluruhnya saat lisensi ini locked.` : 'Tenant belum memiliki paket.'}</div>
          ${l.note ? h`<div style="font-size:11px;color:var(--text-300);margin-top:10px">Catatan: ${l.note}</div>` : ''}
          ${l.activatedAt ? h`<div style="font-size:11px;color:var(--text-300);margin-top:4px">Diaktifkan ${new Date(l.activatedAt).toLocaleDateString('id-ID')} · ${LC.deploymentLabel(l.deployment)}</div>` : ''}
        </div>
        <div>
          ${lbl('Outlet Add-on (perpetual)')}
          ${!retail ? h`<div style="font-size:11.5px;color:var(--text-300)">Paket tenant ini tidak memuat ESTHINK.</div>` : (function () {
            var addons = LC.loadAddons(l.companyId);
            return h`<div>
              <div style="font-size:11.5px;color:var(--text-200);margin-bottom:8px;line-height:1.6">${LC.FREE_OUTLETS} outlet gratis + ${addons.length} add-on = <b>${q.total} outlet</b>. Terpakai ${used}.${v === 'locked' ? h` <span style="color:var(--down)">Lisensi tidak berlaku — outlet terkunci, add-on tidak hangus.</span>` : ''}</div>
              <div class="table-container"><table class="table dtable" style="background:transparent">
                <thead><tr><th>ID</th><th>Dibeli</th><th>Catatan</th><th></th></tr></thead>
                <tbody>
                  ${addons.length === 0 ? h`<tr><td colSpan="4" style="font-size:11.5px;color:var(--text-300)">Belum ada add-on — tenant memakai ${LC.FREE_OUTLETS} outlet gratis.</td></tr>` : ''}
                  ${addons.map(function (a) { return h`<tr><td style="font-family:var(--font-mono);font-size:10.5px">${a.id}</td><td style="font-family:var(--font-mono);font-size:10.5px">${a.purchased}</td><td style="font-size:11.5px">${a.note || '—'}</td><td><button type="button" class="btn-sm-ghost" title="Hapus add-on" data-action="delete-addon" data-company="${l.companyId}" data-addon="${a.id}" style="padding:2px 6px;color:var(--down)">${App.icon('Trash2', 11)}</button></td></tr>`; })}
                </tbody>
              </table></div>
            </div>`;
          })()}
        </div>
      </div>
    </td></tr>`;
  }
  function render() {
    var list = filtered();
    var act = 0, soon = 0, bad = 0, addonsTotal = 0;
    rows.forEach(function (l) {
      var v = LC.validityOf(l);
      if (v === 'active') act++; else bad++;
      if (v === 'active' && LC.daysToExpiry(l) <= 30) soon++;
    });
    companies.forEach(function (c) { addonsTotal += LC.loadAddons(c.id).length; });
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Lisensi · Lisensi &amp; Aktivasi</h1>
          <div class="page-sub">Izin pakai per tenant — aktivasi, masa berlaku, dan kuota outlet ESTHINK</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="issue">${App.icon('Plus', 13)} Terbitkan Lisensi</button>
      </div>
      <div class="card p-[15px] gap-0" style="padding:11px 14px;margin-bottom:14px;font-size:11.5px;color:var(--text-300);line-height:1.7"><b>Apa yang didapat</b> tenant ditentukan <b>paket</b> di Company Master — tidak diulang di sini. Lisensi hanya menjawab: <b>boleh dipakai atau tidak</b>, sejak kapan sampai kapan, di instalasi mana, dan berapa outlet (khusus paket yang memuat ESTHINK). Saat lisensi <i>locked</i>, seluruh menu tertutup walau isi paketnya tidak berubah.</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px">
        ${kpiCard('CheckCircle2', 'Lisensi berlaku', act, 'var(--up)')}
        ${kpiCard('AlertTriangle', 'Jatuh tempo ≤ 30 hari', soon, 'var(--warn)')}
        ${kpiCard('Lock', 'Grace / Locked / belum aktif', bad, 'var(--down)')}
        ${kpiCard('Store', 'Outlet Add-on terbit', addonsTotal, '#8B5CF6')}
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <select class="select w-full" aria-label="Filter tenant" data-field="fCompany" style="width:230px;padding:5px 10px;font-size:12px;cursor:pointer">
            <option value="">Semua tenant</option>
            ${companies.map(function (c) { return h`<option value="${c.id}"${c.id === fCompany ? ' selected' : ''}>${c.name}</option>`; })}
          </select>
          <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${list.length} lisensi</span>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th style="width:28px"></th><th>Tenant / Nomor Lisensi</th><th>Paket (dari Company Master)</th><th>Periode</th><th>Status Penggunaan</th><th>Masa Berlaku</th><th>Kuota Outlet</th><th>Aksi</th></tr></thead>
          <tbody>
            ${list.length === 0 ? h`<tr><td colSpan="8" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada lisensi diterbitkan</td></tr>` : ''}
            ${list.map(function (l) {
              var v = LC.validityOf(l), vm = LC.VALIDITY[v] || {}, um = LC.USE_STATE[l.useState] || {};
              var d = LC.daysToExpiry(l);
              var open = expanded === l.id;
              var pkg = pkgOf(l.companyId);
              var retail = hasEsthink(l.companyId);
              var q = quotaOf(l.companyId);
              var used = LM.outletUsed();
              var t = pkg ? (LIC.PRODUCT_TAGS[pkg.product || LIC.productOfMenus(pkg.menus)] || LIC.PRODUCT_TAGS.platform) : null;
              var main = h`<tr>
                <td><button type="button" class="btn-sm-ghost" aria-label="${open ? 'Tutup detail' : 'Lihat detail lisensi'}" data-action="expand" data-id="${l.id}" style="padding:2px 4px">${App.icon(open ? 'ChevronDown' : 'ChevronRight', 13)}</button></td>
                <td style="font-size:12.5px;color:var(--text-100);font-weight:500">${coName(l.companyId)}<div style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${l.licenseNo} · ${LC.deploymentLabel(l.deployment)}</div></td>
                <td style="font-size:11.5px;max-width:240px">${pkg ? h`<span style="color:var(--text-100)">${pkg.name}</span>${t ? h`<span class="tag" style="font-size:9px;margin-left:6px;border-color:${t.color};color:${t.color}">${t.label}</span>` : ''}<div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${LIC.domainsIn(menusOf(l.companyId)).map(function (m) { return String(m.label).replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div>` : h`<span style="color:var(--down)">tenant belum punya paket</span>`}</td>
                <td style="font-family:var(--font-mono);font-size:11px">${l.start} → ${l.expiry}<div style="font-size:10px;color:${d <= 30 ? 'var(--warn)' : 'var(--text-300)'}">${d >= 0 ? d + ' hari lagi' : 'lewat ' + (-d) + ' hari · grace ' + l.graceDays + ' hari'}</div></td>
                <td><span class="badge ${um.badge || ''}">${um.label || l.useState}</span></td>
                <td><span class="badge ${vm.badge || ''}">${vm.label || v}</span></td>
                <td style="font-size:11.5px">${!retail ? h`<span style="color:var(--text-300)">—</span>` : h`<div><div style="font-family:var(--font-mono);color:${used >= q.total ? 'var(--down)' : '#8B5CF6'};font-weight:600">${used}/${q.total}</div><div style="font-size:10px;color:var(--text-300)">${q.free} gratis + ${q.addon} add-on</div></div>`}</td>
                <td><div style="display:flex;gap:5px;flex-wrap:wrap">
                  ${l.useState !== 'aktif'
                    ? h`<button type="button" class="btn-sm-ghost" title="Aktivasi lisensi" aria-label="Aktivasi lisensi ${l.licenseNo}" data-action="activate" data-id="${l.id}" style="padding:3px 8px;color:var(--up)">${App.icon('Unlock', 12)}</button>`
                    : h`<button type="button" class="btn-sm-ghost" title="Tandai sudah dipakai di instalasi lain" aria-label="Tandai sudah dipakai di instalasi lain ${l.licenseNo}" data-action="used-elsewhere" data-id="${l.id}" style="padding:3px 8px;color:var(--warn)">${App.icon('Lock', 12)}</button>`}
                  ${l.deployment === 'onprem' ? h`<button type="button" class="btn-sm-ghost" title="Unduh file lisensi (.lic) untuk dikirim ke pelanggan" aria-label="Unduh file lisensi ${l.licenseNo}" data-action="download" data-id="${l.id}" style="padding:3px 8px">${App.icon('Download', 12)}</button>` : ''}
                  <button type="button" class="btn-sm-ghost" title="Perpanjang 1 tahun" aria-label="Perpanjang 1 tahun ${l.licenseNo}" data-action="renew" data-id="${l.id}" style="padding:3px 8px">${App.icon('RefreshCw', 12)}</button>
                  ${retail ? h`<button type="button" class="btn-sm-ghost" title="Terbitkan Outlet Add-on" aria-label="Terbitkan Outlet Add-on ${l.licenseNo}" data-action="addon" data-id="${l.id}" style="padding:3px 8px;color:#8B5CF6">${App.icon('PackagePlus', 12)}</button>` : ''}
                  <button type="button" class="btn-sm-ghost" title="Ubah lisensi" aria-label="Ubah lisensi ${l.licenseNo}" data-action="edit" data-id="${l.id}" style="padding:3px 8px">${App.icon('KeyRound', 12)}</button>
                  <button type="button" class="btn-sm-ghost" title="Hapus lisensi" aria-label="Hapus lisensi ${l.licenseNo}" data-action="delete" data-id="${l.id}" style="padding:3px 8px;color:var(--down)">${App.icon('Trash2', 12)}</button>
                </div></td>
              </tr>`;
              return open ? h`${main}${detailRow(l, pkg, retail, q, used, v)}` : main;
            })}
          </tbody>
        </table></div>
      </div>
      <div style="margin-top:12px;font-size:11.5px;color:var(--text-300);line-height:1.7"><b>Aktivasi mengikuti mode deployment.</b> <b>Cloud</b> → Estrada menekan tombol aktivasi di daftar ini, selesai; pelanggan tidak pernah memegang file. <b>On-Premise</b> → unduh <b>file .lic</b> (ikon unduh, hanya muncul untuk lisensi on-prem) lalu kirim ke pelanggan; Company Admin mengunggahnya di instalasinya sendiri dan tanda tangannya diverifikasi tanpa koneksi ke Estrada.<br><b>Outlet Add-on bersifat perpetual</b> dan tetap milik tenant: saat lisensi tidak diperpanjang, outlet dikunci (view &amp; edit) tetapi add-on tidak hangus dan otomatis berlaku lagi saat reaktivasi. Kuota terpakai dihitung dari outlet aktif, jadi outlet yang ditutup mengembalikan slotnya.</div>
    </div>`);
  }
  function fld(label, hint, control) {
    return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11.5px;color:var(--text-300)">${label}</span>${control}${hint ? h`<span style="font-size:10px;color:var(--text-300);line-height:1.5">${hint}</span>` : ''}</label>`;
  }
  function validForm() { return !!(form && form.companyId && form.licenseNo && form.start && form.expiry); }
  function issueBody() {
    var pkg = pkgOf(form.companyId);
    var retail = hasEsthink(form.companyId);
    var addons = form.companyId ? LC.loadAddons(form.companyId).length : 0;
    return h`<div style="display:grid;gap:14px">
      ${fld('Company / Tenant', null, h`<select class="select w-full" style="cursor:pointer" data-mfield="companyId"><option value="">— Pilih tenant —</option>${companies.map(function (c) { return h`<option value="${c.id}"${c.id === form.companyId ? ' selected' : ''}>${c.name}</option>`; })}</select>`)}
      <div style="padding:11px 13px;background:var(--bg-overlay);border-radius:8px;border:1px solid var(--border-dim)">
        ${lbl('Paket tenant ini')}
        ${pkg ? h`<div style="font-size:12.5px;color:var(--text-100);font-weight:600">${pkg.name}</div><div style="font-size:11px;color:var(--text-300);margin-top:3px;line-height:1.6">${(pkg.menus || []).length} menu · ${LIC.domainsIn(menusOf(form.companyId)).map(function (m) { return String(m.label).replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || 'tanpa modul domain'}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:5px">Ubah cakupan lewat paket di <b>Company Master</b> — lisensi tidak menyimpan daftar modul sendiri.</div>` : h`<div style="font-size:11.5px;color:var(--down)">Tenant ini belum punya paket. Tetapkan dulu di Company Master.</div>`}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${fld('Nomor Lisensi / Kode Aktivasi', 'Single-use — satu kode untuk satu instalasi.', h`<div style="display:flex;gap:6px"><input class="input" data-mfield="licenseNo" style="font-family:var(--font-mono)" value="${form.licenseNo}"><button type="button" class="btn-sm-outline" title="Buat nomor baru" aria-label="Buat nomor baru" data-m-action="regen">${App.icon('RotateCw', 12)}</button></div>`)}
        ${fld('Mode Deployment', form.deployment === 'onprem' ? 'On-Premise: terbitkan lalu unduh file .lic dan kirim ke pelanggan untuk diunggah di instalasinya.' : 'Cloud: cukup tekan aktivasi di daftar lisensi — pelanggan tidak perlu file apa pun.', h`<select class="select w-full" style="cursor:pointer" data-mfield="deployment">${LC.DEPLOYMENTS.map(function (d) { return h`<option value="${d.id}"${d.id === form.deployment ? ' selected' : ''}>${d.label}</option>`; })}</select>`)}
        ${fld('Status Penggunaan', null, h`<select class="select w-full" style="cursor:pointer" data-mfield="useState">${Object.keys(LC.USE_STATE).map(function (k) { return h`<option value="${k}"${k === form.useState ? ' selected' : ''}>${LC.USE_STATE[k].label}</option>`; })}</select>`)}
        ${fld('Grace period (hari)', 'Tenggang setelah jatuh tempo sebelum akses dikunci.', h`<input class="input" type="number" min="0" data-mfield="graceDays" value="${form.graceDays}">`)}
        ${fld('Tanggal Mulai', null, h`<input class="input" type="date" data-mfield="start" value="${form.start}">`)}
        ${fld('Tanggal Berakhir', null, h`<input class="input" type="date" data-mfield="expiry" value="${form.expiry}">`)}
      </div>
      ${retail ? h`<div style="padding:11px 13px;border:1px solid #8B5CF6;border-radius:8px;background:rgba(139,92,246,.06)"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${App.icon('Store', 13, { style: 'color:#8B5CF6' })}<span style="font-size:11.5px;font-weight:700;color:#8B5CF6;text-transform:uppercase;letter-spacing:.05em">Kuota Outlet</span></div><div style="font-size:11.5px;color:var(--text-200);line-height:1.65">Paket tenant memuat ESTHINK → lisensi ini menyertakan <b>${LC.FREE_OUTLETS} outlet gratis</b>, ditambah <b>${addons} Outlet Add-on</b> yang sudah dimiliki = <b>${LC.FREE_OUTLETS + addons} outlet</b>. Add-on diterbitkan dari daftar lisensi dan tidak hangus saat lisensi berakhir.</div></div>` : ''}
      ${fld('Catatan', null, h`<input class="input" data-mfield="note" placeholder="mis. nomor kontrak / PO" value="${form.note || ''}">`)}
    </div>`;
  }
  function issueFooter() {
    var v = validForm();
    return h`<span style="font-size:10.5px;color:var(--text-300);margin-right:auto">${!v ? 'Tenant, nomor lisensi, dan periode wajib diisi' : form.start + ' → ' + form.expiry}</span><button type="button" class="btn-sm-outline" data-m-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-m-action="save"${!v ? ' disabled' : ''}>${editingId ? 'Simpan' : 'Terbitkan'}</button>`;
  }
  function openIssue(row) {
    if (row) { editingId = row.id; form = Object.assign(emptyForm(), row); }
    else { editingId = null; form = emptyForm(); form.companyId = companies[0] ? companies[0].id : ''; }
    handle = ui.modal.open({
      title: editingId ? 'Ubah Lisensi' : 'Terbitkan Lisensi', body: issueBody(), footer: issueFooter(), width: 560,
      onClose: function () { handle = null; }
    });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle(handle);
      else if (act === 'regen') {
        var retail = hasEsthink(form.companyId);
        var onlyEsthink = retail && !LIC.domainsIn(menusOf(form.companyId)).some(function (m) { return m.product === 'esopt'; });
        form.licenseNo = LC.newLicenseNo(onlyEsthink ? 'EST' : 'ESO');
        var inp = handle.el.querySelector('[data-mfield="licenseNo"]');
        if (inp) inp.value = form.licenseNo;
        handle.setFooter(issueFooter());
      } else if (act === 'save') {
        if (!validForm()) return;
        var payload = Object.assign({}, form, { graceDays: Number(form.graceDays) || LC.DEFAULT_GRACE });
        rows = editingId ? LC.updateLicense(editingId, payload) : LC.addLicense(payload);
        closeHandle(handle); render();
      }
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      form[k] = t.value;
      handle.setFooter(issueFooter());
    });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      form[k] = t.value;
      if (k === 'companyId' || k === 'deployment') handle.setBody(issueBody());
      handle.setFooter(issueFooter());
    });
  }
  function addonFooter() {
    return h`<button type="button" class="btn-sm-outline" data-a-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-a-action="save">Terbitkan</button>`;
  }
  function addonBody() {
    var total = quotaOf(addonFor.companyId).total;
    return h`<div style="display:grid;gap:12px">
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.65">Tenant <b style="color:var(--text-100)">${coName(addonFor.companyId)}</b> — perpetual, satu license per outlet. Kuota sekarang ${total} outlet.</div>
      ${fld('Jumlah outlet', null, h`<input class="input" type="number" min="1" data-afield="qty" value="${addonQty}">`)}
      ${fld('Catatan / nama outlet', null, h`<input class="input" data-afield="note" value="${addonNote}" placeholder="mis. Bistro Senopati">`)}
      <div style="font-size:11.5px;color:var(--text-200)">Kuota setelah penerbitan: <b data-addon-after>${total + (Number(addonQty) || 0)}</b> outlet.</div>
    </div>`;
  }
  function openAddon(l) {
    addonFor = l; addonQty = 1; addonNote = '';
    addonHandle = ui.modal.open({
      title: 'Terbitkan Outlet Add-on', body: addonBody(), footer: addonFooter(), width: 440,
      onClose: function () { addonHandle = null; }
    });
    addonHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a-action]') : null;
      if (!b) return;
      if (b.getAttribute('data-a-action') === 'cancel') closeHandle(addonHandle);
      else if (b.getAttribute('data-a-action') === 'save') {
        LC.addOutletAddons(addonFor.companyId, addonQty, String(addonNote).trim());
        rows = LC.loadLicenses();
        closeHandle(addonHandle); render();
      }
    });
    addonHandle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-afield]') : null;
      if (!t) return;
      if (t.getAttribute('data-afield') === 'qty') {
        addonQty = t.value;
        var after = addonHandle.el.querySelector('[data-addon-after]');
        if (after) after.innerHTML = String(h`${quotaOf(addonFor.companyId).total + (Number(addonQty) || 0)}`);
      } else addonNote = t.value;
    });
  }
  function downloadFile(l) {
    var blob = new Blob([LC.licenseFileText(l, coName(l.companyId))], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = LC.licenseFileName(l);
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }
  function rowById(id) { for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i]; return null; }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action'), id = b.getAttribute('data-id');
    if (act === 'issue') openIssue(null);
    else if (act === 'expand') { expanded = expanded === id ? null : id; render(); }
    else if (act === 'activate') { var l1 = rowById(id); if (l1) rows = LC.activateLicense(l1.id, l1.deployment); render(); }
    else if (act === 'used-elsewhere') { rows = LC.markUsedElsewhere(id); render(); }
    else if (act === 'renew') { rows = LC.renewLicense(id); render(); }
    else if (act === 'download') { var l2 = rowById(id); if (l2) downloadFile(l2); }
    else if (act === 'addon') { var l3 = rowById(id); if (l3) openAddon(l3); }
    else if (act === 'edit') { var l4 = rowById(id); if (l4) openIssue(l4); }
    else if (act === 'delete') { rows = LC.removeLicense(id); render(); }
    else if (act === 'delete-addon') { LC.removeAddon(b.getAttribute('data-company'), b.getAttribute('data-addon')); rows = LC.loadLicenses(); render(); }
  }
  function onChange(e) {
    var t = e.target.closest ? e.target.closest('[data-field="fCompany"]') : null;
    if (!t) return;
    fCompany = t.value; render();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();
  return function () { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); closeHandle(handle); closeHandle(addonHandle); };
});
