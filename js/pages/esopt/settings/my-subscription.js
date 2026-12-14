// Langganan Saya — port of HEAD:src/screens/MySubscription.jsx (renders SubscriptionPanel)
// + HEAD:src/components/SubscriptionPanel.jsx + embedded LicenseUpload (compact) to native HTML + plain JS.
// Lib: lib/licensing.js, lib/licenseMaster.js, lib/licenses.js, lib/subscriptionRequests.js.
App.page('my-subscription', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var L, LM, LIC, SR;
  try {
    L = await App.lib('lib/licensing.js');
    LM = await App.lib('lib/licenseMaster.js');
    LIC = await App.lib('lib/licenses.js');
    SR = await App.lib('lib/subscriptionRequests.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantName = ctx.tenantName || null;
  var product = (ctx.state && ctx.state.shell) || undefined;
  var st = { draft: null, copied: false, openIsi: false, bukaUnggah: false, check: null };

  function rowHtml(label, children, tone) {
    return h`<tr><th style="text-align:left;width:170px;padding:9px 14px;font-size:11.5px;font-weight:500;color:var(--text-300);background:var(--bg-overlay);border-bottom:1px solid var(--border-dim);vertical-align:top">${label}</th><td style="padding:9px 14px;font-size:12.5px;color:${tone || 'var(--text-100)'};border-bottom:1px solid var(--border-dim)">${children}</td></tr>`;
  }
  function actionHtml(iconName, label, sub, action, dataAttrs) {
    return h`<button type="button" data-action="${action}"${dataAttrs || ''} style="display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;padding:11px 13px;background:none;border:none;border-bottom:1px solid var(--border-dim);cursor:pointer"><span style="color:var(--cyan);flex-shrink:0;margin-top:1px">${icon(iconName, 14)}</span><span style="min-width:0"><span style="display:block;font-size:12.5px;color:var(--text-100);font-weight:500">${label}</span>${sub ? h`<span style="display:block;font-size:10.5px;color:var(--text-300);line-height:1.5;margin-top:1px">${sub}</span>` : ''}</span></button>`;
  }
  function licenseUploadHtml() {
    var check = st.check;
    var result = '';
    if (check) {
      var payload = '';
      if (check.payload) {
        payload = h`<div style="font-size:11px;color:var(--text-300);margin-top:6px;font-family:var(--font-mono);line-height:1.7">${check.payload.licenseNo} · ${check.payload.companyName || '—'}<br/>${check.payload.start} → ${check.payload.expiry} · grace ${check.payload.graceDays} hari · ${LIC.deploymentLabel(check.payload.deployment)}</div>`;
      }
      var applyBtn = '';
      if (check.ok && check.code !== 'applied') applyBtn = h`<button type="button" class="btn-sm" style="margin-top:10px" data-action="my-subscription-license-apply">${icon('CheckCircle2', 13)} Aktifkan sekarang</button>`;
      if (check.code === 'applied') applyBtn = h`<button type="button" class="btn-sm" style="margin-top:10px" data-action="my-subscription-license-reload">Muat ulang aplikasi</button>`;
      result = h`<div style="margin-top:12px;padding:11px 13px;border-radius:8px;text-align:left;border:1px solid ${check.ok ? 'var(--up)' : 'var(--down)'};background:${check.ok ? 'rgba(46,204,113,.07)' : 'rgba(231,76,60,.07)'}"><div style="display:flex;align-items:flex-start;gap:9px"><span style="flex-shrink:0;margin-top:1px">${icon(check.ok ? 'ShieldCheck' : 'XCircle', 15, { style: 'color:' + (check.ok ? 'var(--up)' : 'var(--down)') })}</span><div style="min-width:0"><div style="font-size:12.5px;color:var(--text-100);font-weight:600">${check.code === 'applied' ? 'Lisensi aktif' : check.ok ? 'File lisensi valid' : 'File lisensi ditolak'}</div><div style="font-size:11.5px;color:var(--text-200);margin-top:2px;line-height:1.6">${check.message}</div>${payload}${applyBtn}</div></div></div>`;
    }
    return h`<div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center"><label class="btn-sm-outline" style="cursor:pointer">${icon('Upload', 13)} Pilih file .lic<input type="file" data-license-file accept=".lic,.json,application/json" style="display:none"/></label>${check && check.fileName ? h`<span style="font-size:11.5px;color:var(--text-300);font-family:var(--font-mono)">${check.fileName}</span>` : ''}${check ? h`<button type="button" class="btn-sm-ghost" data-action="my-subscription-license-clear">Bersihkan</button>` : ''}</div>${result}</div>`;
  }

  function render() {
    var company = LM.companyByName(tenantName);
    if (!company) {
      el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Langganan Saya</h1><div class="page-sub">Paket, masa berlaku, dan kuota outlet</div></div><div class="card" style="padding:28px;text-align:center;color:var(--text-300);font-size:12.5px">Tenant <b>${tenantName || '—'}</b> belum terdaftar di Company Master. Hubungi Estrada untuk pendaftaran.</div></div>`);
      return;
    }
    var pkg = L.companySub(company);
    var stateKey = LM.licenseState(company);
    var meta = LM.LIC_STATE[stateKey];
    var d = LM.daysToExpiry(company);
    var lic = LM.licenseOf(company);
    var quota = LM.outletQuota(company);
    var used = LM.outletUsed();
    var pct = quota.total ? Math.min(100, Math.round(used / quota.total * 100)) : 0;
    var menus = new Set(pkg && pkg.menus ? pkg.menus : []);
    var addons = LIC.loadAddons(company.id);
    var tag = pkg ? (L.PRODUCT_TAGS[pkg.product || L.productOfMenus(pkg.menus)] || L.PRODUCT_TAGS.platform) : null;
    var perluAktivasi = LIC.isOnPrem() && (!lic || stateKey !== 'active' || d <= 30);
    var tampilUnggah = LIC.isOnPrem() && (perluAktivasi || st.bukaUnggah);

    var modulText = L.domainsIn(Array.from(menus)).map(function (m) { return m.label.replace('ESTHINK — ', 'ESTHINK '); }).join(' · ') || '—';
    var paketCell = pkg
      ? h`<span>${pkg.name}</span>${tag ? h`<span class="tag" style="font-size:9px;margin-left:7px;border-color:${tag.color};color:${tag.color}">${tag.label}</span>` : ''}`
      : h`<span style="color:var(--down)">Belum ada paket</span>`;
    var quotaRow = '';
    if (quota.licensed) {
      quotaRow = rowHtml('Kuota outlet', h`<span style="font-family:var(--font-mono);color:${pct >= 100 ? 'var(--down)' : '#8B5CF6'};font-weight:600">${used} / ${quota.total}</span><span style="color:var(--text-300)"> outlet aktif</span><div style="height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:5px 0 3px;max-width:220px"><div style="width:${pct}%;height:100%;background:${pct >= 100 ? 'var(--down)' : '#8B5CF6'}"></div></div><span style="font-size:10.5px;color:var(--text-300)">${quota.free} bawaan Module License + ${quota.addon} Outlet Add-on${addons.length ? ' (' + addons.map(function (a) { return a.id; }).join(' · ') + ')' : ''}</span>`);
    }
    var isiBody = '';
    if (st.openIsi) {
      var groups = L.MENU_CATALOG.map(function (g) {
        var own = g.items.filter(function (it) { return menus.has(it[0]); });
        if (!own.length) return '';
        var chips = own.map(function (it) {
          var id = it[0];
          var luar = product === 'esthink' && L.menuScope(id) === 'esopt';
          return h`<span class="tag" style="font-size:9px;opacity:${luar ? .5 : 1}"${luar ? ' title="Hanya tampil di ESOPT"' : ''}>${L.MENU_LABEL[id]}</span>`;
        });
        return h`<div><div style="font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--text-300);margin-bottom:4px">${g.group}</div><div style="display:flex;gap:4px;flex-wrap:wrap">${chips}</div></div>`;
      });
      isiBody = h`<div style="display:grid;gap:8px;margin-top:8px">${groups}</div>`;
    }
    var isiRow = rowHtml('Isi paket', h`<button type="button" data-action="my-subscription-toggle-isi" style="display:inline-flex;align-items:center;gap:5px;background:none;border:none;padding:0;cursor:pointer;color:var(--text-100);font-size:12.5px;font-family:inherit">${menus.size} menu ${icon(st.openIsi ? 'ChevronDown' : 'ChevronRight', 13)}</button>${isiBody}`);
    var periodeCell = h`<span style="font-family:var(--font-mono)">${lic ? lic.start + ' → ' + lic.expiry : '—'}</span>${lic ? h`<span style="color:${d <= 30 ? 'var(--warn)' : 'var(--text-300)'};margin-left:8px;font-size:11.5px">${d >= 0 ? d + ' hari lagi' : 'lewat ' + -d + ' hari'}</span>` : ''}`;
    var detailTable = h`<div class="card p-0" style="overflow:hidden"><div style="padding:10px 14px;border-bottom:1px solid var(--border-dim);font-size:12px;font-weight:700;color:var(--text-100)">Detail Langganan</div><div class="table-container"><table class="table" style="width:100%;border-collapse:collapse"><tbody>${rowHtml('Paket', paketCell)}${rowHtml('Modul', modulText)}${quotaRow}${isiRow}</tbody></table></div></div>`;
    var masaTable = h`<div class="card p-0" style="overflow:hidden"><div style="padding:10px 14px;border-bottom:1px solid var(--border-dim);font-size:12px;font-weight:700;color:var(--text-100)">Masa Berlaku</div><div class="table-container"><table class="table" style="width:100%;border-collapse:collapse"><tbody>${rowHtml('Status', h`<span class="badge ${meta.badge}">${meta.label}</span>`)}${rowHtml('Periode', periodeCell)}${rowHtml('Grace period', (lic && lic.graceDays != null ? lic.graceDays : 14) + ' hari setelah jatuh tempo')}${rowHtml('Deployment', lic ? LIC.deploymentLabel(lic.deployment) : '—')}</tbody></table></div></div>`;

    var warnings = [];
    if (stateKey !== 'active') {
      warnings.push(h`<div class="card" style="padding:10px 14px;display:flex;gap:9px;align-items:flex-start;border-left:3px solid ${stateKey === 'grace' ? 'var(--warn)' : 'var(--down)'}"><span style="flex-shrink:0;margin-top:1px">${icon('Lock', 14, { style: 'color:' + (stateKey === 'grace' ? 'var(--warn)' : 'var(--down)') })}</span><span style="font-size:12px;color:var(--text-100);line-height:1.6">${stateKey === 'grace' ? h`<span>Masa tenggang berjalan — menu masih terbuka sampai ${lic && lic.graceDays != null ? lic.graceDays : 14} hari sejak ${lic ? lic.expiry : '—'}, setelah itu dikunci.</span>` : h`<span>Langganan terkunci. Data Anda tidak dihapus dan pulih otomatis begitu diperpanjang.</span>`}</span></div>`);
    }
    if (stateKey === 'active' && d <= 30) {
      warnings.push(h`<div class="card" style="padding:10px 14px;display:flex;gap:9px;align-items:flex-start;border-left:3px solid var(--warn)"><span style="flex-shrink:0;margin-top:1px">${icon('AlertTriangle', 14, { style: 'color:var(--warn)' })}</span><span style="font-size:12px;color:var(--text-100);line-height:1.6">Jatuh tempo dalam <b>${d} hari</b> (${lic ? lic.expiry : '—'}). Ajukan perpanjangan sebelum masa tenggang berjalan.</span></div>`);
    }
    if (quota.licensed && pct >= 100) {
      warnings.push(h`<div class="card" style="padding:10px 14px;display:flex;gap:9px;align-items:flex-start;border-left:3px solid var(--down)"><span style="flex-shrink:0;margin-top:1px">${icon('AlertTriangle', 14, { style: 'color:var(--down)' })}</span><span style="font-size:12px;color:var(--text-100);line-height:1.6">Kuota outlet penuh (${used}/${quota.total}). Outlet baru tidak dapat dibuat sampai Outlet Add-on ditambahkan.</span></div>`);
    }
    var uploadCard = '';
    if (tampilUnggah) {
      uploadCard = h`<div class="card" style="padding:12px 14px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span>${icon('Upload', 14, { style: 'color:var(--cyan)' })}</span><span style="font-size:12px;font-weight:700;color:var(--text-100)">Aktivasi Lisensi</span><span class="tag" style="font-size:9px">On-Premise</span>${stateKey !== 'active' ? h`<span class="badge badge-warn">perlu tindakan</span>` : ''}${!perluAktivasi ? h`<button type="button" data-action="my-subscription-close-upload" style="margin-left:auto;background:none;border:none;cursor:pointer;font-size:11px;color:var(--text-300)">Tutup</button>` : ''}</div>${licenseUploadHtml()}</div>`;
    }

    var draftPanel = '';
    if (st.draft) {
      draftPanel = h`<div style="padding:11px 13px;border-bottom:1px solid var(--border-dim)"><div style="display:flex;align-items:center;gap:7px;margin-bottom:7px"><span style="font-size:11px;font-weight:700;color:var(--text-100)">Draft ${st.draft.jenis}</span><button type="button" data-action="my-subscription-close-draft" aria-label="Tutup draft" style="margin-left:auto;background:none;border:none;cursor:pointer;color:var(--text-300);display:flex">${icon('X', 13)}</button></div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:6px;line-height:1.6">Kepada <b style="color:var(--text-100)">${SR.SALES_EMAIL || L.SALES_EMAIL}</b><br/>${st.draft.subject}</div><textarea class="textarea" data-draft-body rows="7" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:6px;padding:8px 9px;font-size:11px;font-family:var(--font-mono);color:var(--text-100);line-height:1.6;resize:vertical;box-sizing:border-box">${st.draft.body}</textarea><div style="display:flex;gap:6px;margin-top:7px"><button type="button" class="btn-sm" style="flex:1;justify-content:center" data-action="my-subscription-mailto">${icon('Mail', 12)} Buka Email</button><button type="button" class="btn-sm-outline" data-action="my-subscription-copy-draft" title="Salin isi email">${icon('Copy', 12)}</button></div>${st.copied ? h`<div style="display:flex;gap:6px;align-items:center;font-size:10.5px;color:var(--up);margin-top:6px">${icon('CheckCircle2', 11)} Disalin — tinggal tempel di email Anda.</div>` : ''}</div>`;
    }

    var rightCard = h`<div class="card p-0" style="overflow:hidden"><div style="padding:10px 13px;border-bottom:1px solid var(--border-dim);font-size:12px;font-weight:700;color:var(--text-100)">Kelola Langganan</div>${quota.licensed ? actionHtml('Mail', 'Ajukan Tambah Outlet', 'Outlet Add-on, perpetual · kuota kini ' + quota.total, 'my-subscription-ajukan', ' data-jenis="outlet"') : ''}${actionHtml('RefreshCw', 'Ajukan Perpanjangan', lic ? 'Berakhir ' + lic.expiry : 'Belum ada lisensi aktif', 'my-subscription-ajukan', ' data-jenis="perpanjangan"')}${actionHtml('Mail', 'Ubah Paket', 'Tambah atau kurangi modul', 'my-subscription-ajukan', ' data-jenis="paket"')}${LIC.isOnPrem() && !perluAktivasi && !st.bukaUnggah ? actionHtml('Upload', 'Unggah File Lisensi', 'Bila Estrada mengirim file pengganti', 'my-subscription-open-upload') : ''}${draftPanel}<div style="padding:11px 13px;font-size:10.5px;color:var(--text-300);line-height:1.65;background:var(--bg-overlay)">Pengajuan dikirim sebagai <b>email ke Internal Sales</b> — belum ada alur tiket di dalam sistem. Perubahannya dikerjakan Estrada setelah kontrak disepakati, dan <b>tagihan berjalan di luar sistem</b>, jadi halaman ini tidak memuat nominal maupun metode pembayaran.</div></div>`;

    el.innerHTML = String(h`<div><div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap"><div><h1 class="page-title">Langganan Saya</h1><div class="page-sub">${company.name}</div></div><div style="text-align:right"><div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.07em">Nomor Lisensi</div><div style="font-family:var(--font-mono);font-size:14px;color:var(--text-100)">${lic && lic.licenseNo ? lic.licenseNo : '—'}</div></div></div><div style="display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:16px;align-items:start"><div style="display:grid;gap:14px;min-width:0">${detailTable}${masaTable}${warnings}${uploadCard}</div>${rightCard}</div></div>`);
  }

  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    var company = LM.companyByName(tenantName);
    if (act === 'my-subscription-toggle-isi') { st.openIsi = !st.openIsi; render(); }
    else if (act === 'my-subscription-open-upload') { st.bukaUnggah = true; render(); }
    else if (act === 'my-subscription-close-upload') { st.bukaUnggah = false; render(); }
    else if (act === 'my-subscription-ajukan') {
      var pkg = company ? L.companySub(company) : null;
      var draftCtx = { company: company, pkg: pkg, lic: company ? LM.licenseOf(company) : null, quota: company ? LM.outletQuota(company) : null, used: LM.outletUsed(), sisaHari: company ? LM.daysToExpiry(company) : null };
      st.copied = false;
      st.draft = SR.buildDraft(t.getAttribute('data-jenis'), draftCtx);
      render();
    }
    else if (act === 'my-subscription-close-draft') { st.draft = null; render(); }
    else if (act === 'my-subscription-mailto') { if (st.draft) window.location.href = SR.mailtoUrl(st.draft); }
    else if (act === 'my-subscription-copy-draft') {
      if (!st.draft) return;
      var done = function () { st.copied = true; render(); };
      var fail = function () { st.copied = false; render(); };
      try {
        var p = navigator.clipboard.writeText(SR.draftAsText(st.draft));
        if (p && p.then) p.then(done, fail); else done();
      } catch (err) { fail(); }
    }
    else if (act === 'my-subscription-license-clear') { st.check = null; render(); }
    else if (act === 'my-subscription-license-apply') {
      if (!st.check || !st.check.ok) return;
      LIC.applyLicenseFile(st.check.payload);
      st.check = { ok: true, code: 'applied', message: 'Lisensi berhasil diaktifkan.', payload: st.check.payload, fileName: st.check.fileName };
      render();
    }
    else if (act === 'my-subscription-license-reload') { location.reload(); }
  }
  function onChange(e) {
    var input = e.target;
    if (!input || (input.getAttribute && input.getAttribute('data-license-file') == null)) return;
    var file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    var company = LM.companyByName(tenantName);
    var r = new FileReader();
    r.onload = function () {
      var res = LIC.verifyLicenseFile(r.result, company);
      res.fileName = file.name;
      st.check = res;
      render();
    };
    r.onerror = function () { st.check = { ok: false, code: 'read', message: 'File gagal dibaca.', fileName: file.name }; render(); };
    r.readAsText(file);
  }
  function onInput(e) {
    var ta = e.target;
    if (!ta || !ta.getAttribute || ta.getAttribute('data-draft-body') == null) return;
    if (st.draft) st.draft = { jenis: st.draft.jenis, subject: st.draft.subject, body: ta.value };
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
  };
});
