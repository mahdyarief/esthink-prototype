// Ringkasan Platform — replaces HEAD:src/screens/admin/PlatformOverview.jsx (+ OpenTenantDialog.jsx inlined)
// Libs: lib/licensing.js, lib/licenseMaster.js, lib/shell.js, lib/api.js (tenants)
App.page('admin/overview', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC, LM, SH, API;
  try {
    LIC = await App.lib('lib/licensing.js');
    LM = await App.lib('lib/licenseMaster.js');
    SH = await App.lib('lib/shell.js');
    API = await App.lib('lib/api.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var tenants = [];
  try { tenants = await API.listTenants(); } catch (e) { tenants = []; }
  var timer = null, handle = null;
  var dlgSt = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function closeHandle() { if (handle) { try { handle.close(); } catch (e) {} handle = null; } }
  function pctOf(a, b) { return b > 0 ? Math.round(a / b * 100) : 0; }
  function kpi(icon, label, value, sub, tone) {
    return h`<div class="card" style="padding:15px 17px;display:grid;gap:7px">
      <div style="display:flex;align-items:center;gap:8px;color:var(--text-300)">${App.icon(icon, 14)}<span style="font-size:11px;letter-spacing:.06em;text-transform:uppercase">${label}</span></div>
      <div style="font-size:26px;font-weight:700;font-family:var(--font-mono);color:${tone || 'var(--text-100)'};line-height:1">${value}</div>
      <div style="font-size:11.5px;color:var(--text-300)">${sub}</div>
    </div>`;
  }
  function render() {
    var companies = LIC.loadCompanies();
    var session = SH.getSupportSession();
    stopTimer();
    if (session) timer = setInterval(function () { render(); }, 1000);
    var expiring = companies.map(function (c) { return { c: c, d: LM.daysToExpiry(c), st: LM.licenseState(c) }; })
      .filter(function (x) { return x.st !== 'locked' && x.d <= 30; }).sort(function (a, b) { return a.d - b.d; });
    var locked = companies.filter(function (c) { return LM.licenseState(c) === 'locked'; });
    var nearQuota = companies.filter(function (c) { return LM.outletQuota(c).licensed; })
      .map(function (c) { return { c: c, used: LM.outletUsed(), total: LM.outletQuota(c).total }; })
      .filter(function (x) { return x.total > 0 && pctOf(x.used, x.total) >= 80; })
      .sort(function (a, b) { return pctOf(b.used, b.total) - pctOf(a.used, a.total); });
    el.innerHTML = String(h`<div style="display:grid;gap:18px">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px">
        ${kpi('Building2', 'Company aktif', companies.length, 'terdaftar di platform')}
        ${kpi('AlertTriangle', 'Langganan ≤ 30 hari', expiring.length, 'perlu perpanjangan', expiring.length ? 'var(--warn)' : '')}
        ${kpi('Lock', 'Tenant terkunci', locked.length, 'kehilangan akses', locked.length ? 'var(--down)' : '')}
        ${kpi('Activity', 'Kuota outlet ≥ 80%', nearQuota.length, 'kandidat Outlet Add-on', nearQuota.length ? 'var(--warn)' : '')}
      </div>
      <div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:9px">${App.icon('KeyRound', 14, { style: 'color:var(--text-300)' })}<span class="sect-lbl">Sesi Dukungan</span><button type="button" class="btn-sm-ghost" style="margin-left:auto" data-action="goto-sessions">Riwayat lengkap</button></div>
        ${session ? h`<div style="padding:14px 17px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <span class="badge badge-warn">berjalan</span>
          <div style="min-width:0">
            <div style="font-size:13px;font-weight:600;color:var(--text-100)">${session.tenantName} · ${(SH.PRODUCTS[session.product] || {}).label || ''}</div>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${SH.MODE_LABEL[session.mode] || session.mode} · alasan: ${session.reason} · mulai ${SH.startedAtLabel(session)} · berjalan ${SH.elapsedLabel(session)}</div>
          </div>
        </div>` : h`<div style="padding:18px 17px;font-size:12.5px;color:var(--text-300)">Tidak ada sesi dukungan yang berjalan. Estrada tidak memiliki tenant — data pelanggan hanya bisa dibuka lewat sesi dukungan dari Company Master.</div>`}
      </div>
      <div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Company</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Company</th><th>Paket</th><th>Modul domain</th><th>Kuota outlet</th><th>Status</th><th style="text-align:right">Aksi</th></tr></thead>
          <tbody>${companies.map(function (c) {
            var st = LM.licenseState(c);
            var mods = LIC.domainsIn(Array.from(LIC.companyMenus(c)));
            var q = LM.outletQuota(c);
            var t = null;
            for (var i = 0; i < tenants.length; i++) if (tenants[i].name === c.name) t = tenants[i];
            if (!t) t = { id: null, name: c.name };
            var sub = LIC.companySub(c);
            return h`<tr>
              <td style="font-weight:600;color:var(--text-100)">${c.name}</td>
              <td style="font-size:12px">${sub ? sub.name : '—'}</td>
              <td style="font-size:12px">${mods.length ? mods.map(function (m) { return String(m.label).replace('ESTHINK — ', ''); }).join(' · ') : '—'}</td>
              <td class="mono" style="font-size:12px">${q.licensed ? (LM.outletUsed() + '/' + q.total) : h`<span style="color:var(--text-300)">—</span>`}</td>
              <td><span class="badge ${(LM.LIC_STATE[st] || {}).badge || ''}">${(LM.LIC_STATE[st] || {}).label || st}</span></td>
              <td style="text-align:right"><button type="button" class="btn-sm-ghost" style="gap:5px" data-action="open-tenant" data-tenant-id="${t.id == null ? '' : t.id}" data-tenant-name="${t.name}">${App.icon('ExternalLink', 12)} Buka data tenant</button></td>
            </tr>`;
          })}</tbody>
        </table></div></div>
      </div>
      ${(expiring.length > 0 || nearQuota.length > 0) ? h`<div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Perlu ditindaklanjuti</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Company</th><th>Hal</th><th>Temuan</th><th>Angka</th></tr></thead>
          <tbody>
            ${expiring.map(function (x) { return h`<tr><td>${x.c.name}</td><td style="font-size:12px">Masa berlaku langganan</td><td><span class="badge badge-warn">jatuh tempo</span></td><td class="mono" style="font-size:12px">${x.d < 0 ? 'lewat ' + (-x.d) + ' hari' : x.d + ' hari lagi'}</td></tr>`; })}
            ${nearQuota.map(function (x) { return h`<tr><td>${x.c.name}</td><td style="font-size:12px">Kuota outlet ESTHINK</td><td><span class="badge badge-warn">hampir penuh</span></td><td class="mono" style="font-size:12px">${x.used}/${x.total} · ${pctOf(x.used, x.total)}%</td></tr>`; })}
          </tbody>
        </table></div></div>
      </div>` : ''}
    </div>`);
  }
  var LBL = 'display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em';
  function dlgBody() {
    var company = LM.companyByName(dlgSt.tenant.name);
    var entitled = company ? LM.entitledMenus(company) : null;
    var licensed = SH.productLicensed(entitled, dlgSt.product);
    var prodLabel = (SH.PRODUCTS[dlgSt.product] || {}).label || dlgSt.product;
    return h`<div style="display:grid;gap:16px">
      <div>
        <span style="${LBL}">Produk</span>
        <div style="display:flex;gap:8px">${['esopt', 'esthink'].map(function (p) {
          return h`<button type="button" class="${dlgSt.product === p ? 'btn-sm' : 'btn-sm-ghost'}" style="flex:1" data-dlg-action="product" data-product="${p}">${(SH.PRODUCTS[p] || {}).label || p}</button>`;
        })}</div>
        ${!licensed ? h`<div style="display:flex;gap:7px;align-items:flex-start;margin-top:9px;font-size:11.5px;color:var(--warn);line-height:1.45">${App.icon('ShieldAlert', 13, { style: 'flex:none;margin-top:1px' })}<span>Tenant ini tidak berlangganan ${prodLabel}. Sesi tetap bisa dibuka dalam <b>mode tinjauan</b> dan ditandai jelas di layar.</span></div>` : ''}
      </div>
      <div>
        <label style="${LBL}" for="ss-reason">Alasan <span style="color:var(--down)">*</span></label>
        <input class="input" id="ss-reason" data-dlg-field="reason" value="${dlgSt.reason}" placeholder="mis. investigasi tiket #1234" autocomplete="off">
        <div style="font-size:11px;color:var(--text-300);margin-top:5px">Tercatat di audit dan tampil di spanduk selama sesi berjalan.</div>
        <div data-dlg-err style="font-size:11.5px;color:var(--down);margin-top:5px">${dlgSt.err}</div>
      </div>
      <div>
        <span style="${LBL}">Mode</span>
        <div style="display:flex;gap:6px;max-width:260px">
          <button type="button" class="${dlgSt.mode === 'read' ? 'btn-sm' : 'btn-sm-ghost'}" style="flex:1;gap:5px" data-dlg-action="mode" data-mode="read">${App.icon('Eye', 12)} Lihat</button>
          <button type="button" class="${dlgSt.mode === 'write' ? 'btn-sm' : 'btn-sm-ghost'}" style="flex:1;gap:5px" data-dlg-action="mode" data-mode="write">${App.icon('Pencil', 12)} Ubah</button>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.55;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 12px">Sesi berjalan sampai Anda menutupnya lewat tombol <b>Akhiri sesi</b> di spanduk, dihentikan dari Sesi Dukungan, atau Anda logout. Selama berjalan, spanduk bertanda selalu terlihat dan tidak bisa ditutup.</div>
    </div>`;
  }
  function dlgFooter() {
    return h`<button type="button" class="btn-ghost" data-dlg-action="cancel">Batal</button><button type="button" class="btn" data-dlg-action="submit">Buka sesi</button>`;
  }
  function openTenant(tenant) {
    dlgSt = { tenant: tenant, product: 'esopt', reason: '', mode: 'read', err: '' };
    handle = ui.modal.open({
      title: 'Buka data tenant', sub: tenant.name, body: dlgBody(), footer: dlgFooter(), width: 520,
      onClose: function () { handle = null; dlgSt = null; }
    });
    handle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-dlg-action]') : null;
      if (!b || !dlgSt) return;
      var act = b.getAttribute('data-dlg-action');
      if (act === 'cancel') closeHandle();
      else if (act === 'product') { dlgSt.product = b.getAttribute('data-product'); handle.setBody(dlgBody()); }
      else if (act === 'mode') { dlgSt.mode = b.getAttribute('data-mode'); handle.setBody(dlgBody()); }
      else if (act === 'submit') {
        var inp = handle.el.querySelector('[data-dlg-field="reason"]');
        if (inp) dlgSt.reason = inp.value;
        if (String(dlgSt.reason).trim().length < 5) {
          dlgSt.err = 'Tulis alasan yang bisa ditelusuri — minimal 5 karakter.';
          var er = handle.el.querySelector('[data-dlg-err]');
          if (er) er.innerHTML = String(h`${dlgSt.err}`);
          return;
        }
        var t = dlgSt.tenant, prod = dlgSt.product;
        SH.startSupportSession({ tenantId: t.id, tenantName: t.name, product: prod, reason: String(dlgSt.reason).trim(), mode: dlgSt.mode });
        closeHandle();
        SH.gotoShell(prod);
      }
    });
    handle.el.addEventListener('input', function (e) {
      var t2 = e.target.closest ? e.target.closest('[data-dlg-field="reason"]') : null;
      if (!t2 || !dlgSt) return;
      dlgSt.reason = t2.value; dlgSt.err = '';
      var er2 = handle.el.querySelector('[data-dlg-err]');
      if (er2) er2.innerHTML = '';
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action');
    if (act === 'goto-sessions') { if (ctx.navigate) ctx.navigate('admin/support-sessions'); else App.navigate('admin/support-sessions'); }
    else if (act === 'open-tenant') {
      var id = b.getAttribute('data-tenant-id');
      openTenant({ id: id === '' || id == null ? null : id, name: b.getAttribute('data-tenant-name') || '' });
    }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { el.removeEventListener('click', onClick); stopTimer(); closeHandle(); };
});
