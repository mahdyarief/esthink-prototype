// admin-license.js — ESTHINK Admin hub, tab "Lisensi & Kuota".
// Ports HEAD:src/screens/esthink/License.jsx and
// HEAD:src/components/LicenseUpload.jsx (the .lic activation section).
// Libs loaded here via App.lib: lib/licenseMaster.js, lib/licensing.js,
// lib/licenses.js, lib/subscriptionRequests.js. DOMAIN_PACK comes from the
// hub's esthinkData lib (env.libs.D).
// Loaded by the hub with App.load on first entry.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  window.AdminLicenseTab = { mount: mount };

  async function mount(el, env) {
    var D = env.libs.D;
    var LM, LIC, LICENSING, SUB;
    try {
      LM = await App.lib('lib/licenseMaster.js');
      LICENSING = await App.lib('lib/licensing.js');
      LIC = await App.lib('lib/licenses.js');
      SUB = await App.lib('lib/subscriptionRequests.js');
    } catch (e) {
      if (!env.isDisposed()) el.innerHTML = String(env.pageShell('Lisensi & Kuota', 'Module License (yearly) + Outlet Add-on License (perpetual) — status, kuota, dan pengajuan', '', ui.errorState({ message: (e && e.message) || String(e) })));
      return function () {};
    }
    if (env.isDisposed()) return function () {};

    var tenantName = env.tenantName;
    var isAdmin = env.role === 'super_admin';
    var draft = null; // {jenis, subject, body}
    var copied = false;
    // LicenseUpload state
    var licCheck = null; // {ok, code, message, payload?, fileName?}
    var draftHandle = null;

    function loadLicense() {
      var co = LM.companyByName(tenantName);
      var lic = LM.licenseOf(co);
      var pkg = LICENSING.companySub(co);
      var quota = LM.outletQuota(co);
      var addons = co ? LIC.loadAddons(co.id) : [];
      var st = LM.licenseState(co);
      var meta = LM.LIC_STATE[st];
      var d = LM.daysToExpiry(co);
      var used = LM.outletUsed();
      return { co: co, lic: lic, pkg: pkg, quota: quota, addons: addons, st: st, meta: meta, d: d, used: used };
    }

    function ajukan(jenis) {
      var s = loadLicense();
      copied = false;
      draft = SUB.buildDraft(jenis, { company: s.co, pkg: s.pkg, lic: s.lic, quota: s.quota, used: s.used, sisaHari: s.d });
      openDraft();
    }
    function openDraft() {
      if (!draft) return;
      draftHandle = env.track(ui.modal.open({
        title: 'Draft ' + (draft.jenis || ''),
        sub: 'Kepada ' + SUB.SALES_EMAIL,
        width: 560,
        body: draftBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="draft-copy">${App.icon('Copy', 12)} Salin</button><button type="button" class="btn-sm" data-admin-action="draft-mail">${App.icon('Mail', 13)} Buka Email</button>`,
        onClose: function () { draftHandle = null; draft = null; copied = false; }
      }));
      draftHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b || !draft) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'draft-copy') {
          var p = navigator.clipboard && navigator.clipboard.writeText(SUB.draftAsText(draft));
          if (p && p.then) p.then(function () { copied = true; draftHandle.setBody(draftBody()); }, function () { copied = false; redrawCopyNote(); });
          else { try { navigator.clipboard.writeText(SUB.draftAsText(draft)); copied = true; } catch (e2) { copied = false; } redrawCopyNote(); }
        } else if (act === 'draft-mail') {
          window.location.hash = '';
          window.location.href = SUB.mailtoUrl(draft);
        }
      });
      draftHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('textarea[data-admin-field="draft-body"]') : null;
        if (t && draft) draft.body = t.value;
      });
    }
    function redrawCopyNote() { if (draftHandle) draftHandle.setBody(draftBody()); }
    function draftBody() {
      if (!draft) return h``;
      return h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">${draft.subject}</div>
        <textarea rows="12" data-admin-field="draft-body" class="textarea" style="width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:6px;padding:9px 10px;font-size:11.5px;font-family:var(--font-mono);color:var(--text-100);line-height:1.6;resize:vertical;box-sizing:border-box">${draft.body}</textarea>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:8px;line-height:1.6">Permintaan dikirim sebagai <b>email ke Internal Sales</b> — belum ada alur tiket di dalam sistem. Tagihan dan pembayaran berjalan di luar aplikasi.</div>
        ${copied ? h`<div style="display:flex;gap:6px;align-items:center;font-size:11px;color:var(--up);margin-top:8px">${App.icon('CheckCircle2', 12)} Disalin — tinggal tempel di email Anda.</div>` : ''}`;
    }

    // ---------- LicenseUpload ----------
    function readLicFile(file) {
      if (!file) return;
      var co = LM.companyByName(tenantName);
      var r = new FileReader();
      r.onload = function () {
        if (env.isDisposed()) return;
        var res = LIC.verifyLicenseFile(String(r.result), co);
        licCheck = { ok: res.ok, code: res.code, message: res.message, payload: res.payload, fileName: file.name };
        render();
      };
      r.onerror = function () {
        if (env.isDisposed()) return;
        licCheck = { ok: false, code: 'read', message: 'File gagal dibaca.' };
        render();
      };
      r.readAsText(file);
    }
    function applyLicFile() {
      if (!licCheck || !licCheck.ok || !licCheck.payload) return;
      LIC.applyLicenseFile(licCheck.payload);
      licCheck = { ok: true, code: 'applied', message: 'Lisensi berhasil diaktifkan.', payload: licCheck.payload, fileName: licCheck.fileName };
      render();
    }
    function uploadBody() {
      var parts = [];
      parts.push(h`<div style="font-size:11.5px;color:var(--text-300);line-height:1.7;margin-bottom:12px">
        Estrada mengirimkan file lisensi <b>.lic</b> setelah kontrak atau perpanjangan. Unggah di sini untuk mengaktifkannya.
        Verifikasi dilakukan <b>di instalasi ini</b> — tanda tangan file dicek tanpa koneksi ke Estrada, sehingga deployment on-premise tanpa internet tetap bisa aktif.
      </div>`);
      parts.push(h`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-start">
        <label class="btn-sm-outline" style="cursor:pointer" for="lic-file-input">${App.icon('Upload', 13)} Pilih file .lic
          <input id="lic-file-input" type="file" accept=".lic,.json,application/json" style="display:none" data-admin-field="lic-file">
        </label>
        ${licCheck && licCheck.fileName ? h`<span style="font-size:11.5px;color:var(--text-300);font-family:var(--font-mono)">${licCheck.fileName}</span>` : ''}
        ${licCheck ? h`<button type="button" class="btn-sm-ghost" data-admin-action="lic-clear">Bersihkan</button>` : ''}
      </div>`);
      if (licCheck) {
        var p = licCheck;
        parts.push(h`<div style="margin-top:12px;padding:11px 13px;border-radius:8px;text-align:left;border:1px solid ${p.ok ? 'var(--up)' : 'var(--down)'};background:${p.ok ? 'rgba(46,204,113,.07)' : 'rgba(231,76,60,.07)'}">
          <div style="display:flex;align-items:flex-start;gap:9px">
            ${p.ok ? App.icon('ShieldCheck', 15, { style: 'color:var(--up);flex-shrink:0;margin-top:1px' }) : App.icon('XCircle', 15, { style: 'color:var(--down);flex-shrink:0;margin-top:1px' })}
            <div style="min-width:0">
              <div style="font-size:12.5px;color:var(--text-100);font-weight:600">${p.code === 'applied' ? 'Lisensi aktif' : (p.ok ? 'File lisensi valid' : 'File lisensi ditolak')}</div>
              <div style="font-size:11.5px;color:var(--text-200);margin-top:2px;line-height:1.6">${p.message}</div>
              ${p.payload ? h`<div style="font-size:11px;color:var(--text-300);margin-top:6px;font-family:var(--font-mono);line-height:1.7">${p.payload.licenseNo} · ${p.payload.companyName || '—'}<br>${p.payload.start} → ${p.payload.expiry} · grace ${p.payload.graceDays} hari · ${LIC.deploymentLabel(p.payload.deployment)}</div>` : ''}
              ${p.ok && p.code !== 'applied' ? h`<button type="button" class="btn-sm" style="margin-top:10px" data-admin-action="lic-apply">${App.icon('CheckCircle2', 13)} Aktifkan sekarang</button>` : ''}
              ${p.code === 'applied' ? h`<button type="button" class="btn-sm" style="margin-top:10px" data-admin-action="lic-reload">Muat ulang aplikasi</button>` : ''}
            </div>
          </div>
        </div>`);
      }
      parts.push(h`<div style="font-size:10.5px;color:var(--text-300);margin-top:10px;line-height:1.65">
        Yang membuat file ditolak: tanda tangan tidak cocok (file diubah), diterbitkan untuk perusahaan lain, masa berlakunya sudah lewat grace, atau kodenya sudah dipakai di instalasi lain.
      </div>`);
      return h`${parts}`;
    }

    function render() {
      if (env.isDisposed()) return;
      var s = loadLicense();
      var co = s.co, lic = s.lic, quota = s.quota, addons = s.addons, st = s.st, meta = s.meta, d = s.d, used = s.used;
      var pct = quota.total ? Math.min(100, Math.round(used / quota.total * 100)) : 0;
      var penuh = quota.licensed && used >= quota.total;
      var FREE = LIC.FREE_OUTLETS;

      var addonsTable;
      if (addons.length === 0) {
        addonsTable = h`<tbody><tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada add-on — perusahaan Anda memakai ${FREE} outlet gratis dari Module License.</td></tr></tbody>`;
      } else {
        addonsTable = h`<tbody>${addons.map(function (a) {
          return h`<tr>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</td>
            <td style="font-weight:500;color:var(--text-100);font-size:12.5px">${a.note || '—'}</td>
            <td style="font-size:12px">Outlet Add-on</td>
            <td style="font-size:12px;color:var(--text-300)">${a.model || 'Perpetual'}</td>
            <td style="font-family:var(--font-mono);font-size:11px">${a.purchased}</td>
            <td>${st === 'locked' ? h`<span class="badge badge-warn">${App.icon('Lock', 10)} Locked</span>` : h`<span class="badge badge-up">${App.icon('CheckCircle2', 10)} Active</span>`}</td>
          </tr>`;
        })}</tbody>`;
      }

      var perluAktivasi = LIC.isOnPrem() && (!lic || st !== 'active' || d <= 30);

      var body = h`
        ${!isAdmin ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: h`Anda dapat <b>melihat</b> status lisensi & kuota. Penerbitan dan perpanjangan dikerjakan Estrada; dari sini Anda mengajukan permintaannya.` })}</div>` : ''}
        <div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          ${ui.sectionCard({
            title: 'Module License',
            actions: App.icon('Package', 15, { style: 'color:#5821B6' }),
            body: h`
              <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:12px">
                <span style="font-size:15px;font-weight:700;color:var(--text-100)">${D.DOMAIN_PACK.name}</span>
                <span class="badge ${meta.badge}">${meta.label}</span>
              </div>
              <div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
                ${ui.statCell({ label: 'Model', value: 'Yearly Subscription', mono: false })}
                ${ui.statCell({ label: 'Nomor lisensi', value: lic ? lic.licenseNo : '—' })}
                ${ui.statCell({ label: 'Deployment', value: lic ? LIC.deploymentLabel(lic.deployment) : '—', mono: false })}
                ${ui.statCell({ label: 'Grace period', value: (lic && lic.graceDays != null ? lic.graceDays : 14) + ' hari' })}
                ${ui.statCell({ label: 'Mulai', value: lic ? lic.start : '—' })}
                ${ui.statCell({ label: 'Jatuh tempo', value: lic ? lic.expiry : '—', color: st !== 'active' ? 'var(--down)' : (d <= 30 ? 'var(--warn)' : undefined) })}
              </div>
              ${st === 'active' && d <= 30 ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: h`Jatuh tempo dalam <b>${d} hari</b> (${lic.expiry}). Ajukan perpanjangan sebelum masa tenggang berjalan.` })}</div>` : ''}
              ${st === 'grace' ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: h`<b>Masa tenggang berjalan.</b> Outlet masih dapat diakses selama ${(lic && lic.graceDays != null ? lic.graceDays : 14)} hari sejak ${lic ? lic.expiry : '—'}, setelah itu seluruh outlet dikunci.` })}</div>` : ''}
              ${st === 'locked' ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'down', body: h`<b>Seluruh outlet terkunci.</b> User tidak dapat melihat maupun mengedit data. Data tidak dihapus dan pulih otomatis saat lisensi diperpanjang.` })}</div>` : ''}
              <div style="display:flex;justify-content:flex-end;margin-top:14px">
                <button type="button" class="btn-sm" data-admin-action="license-renew">${App.icon('RefreshCw', 13)} Ajukan Perpanjangan</button>
              </div>`
          })}
          ${ui.sectionCard({
            title: 'Kuota Outlet',
            actions: App.icon('Building2', 15, { style: 'color:#5821B6' }),
            body: !quota.licensed
              ? h`<div style="font-size:12.5px;color:var(--text-300)">Perusahaan Anda belum memiliki Module License Retail & F&B yang aktif.</div>`
              : h`
                <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:6px">
                  <span style="font-size:28px;font-family:var(--font-display);font-weight:700;color:${penuh ? 'var(--down)' : 'var(--cyan)'}">${used}</span>
                  <span style="font-size:14px;color:var(--text-300)">/ ${quota.total} outlet aktif</span>
                </div>
                <div style="height:10px;background:var(--bg-overlay);border-radius:5px;overflow:hidden;margin-bottom:6px">
                  <div style="width:${pct}%;height:100%;background:${penuh ? 'var(--down)' : 'var(--cyan)'};border-radius:5px"></div>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300);margin-bottom:12px">
                  <span>${quota.free} gratis Module License</span><span>${quota.addon} Outlet Add-on</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-200);line-height:1.65;margin-bottom:12px">
                  ${FREE} outlet gratis dari Module License + ${quota.addon} Outlet Add-on.
                  <div style="font-size:10.5px;color:var(--text-300)">Outlet ke-${FREE + 1} dan seterusnya memerlukan Outlet Add-on License (perpetual, satu per outlet).</div>
                </div>
                ${penuh ? ui.inlineNotice({ tone: 'down', body: h`Kuota penuh. Outlet baru tidak dapat dibuat tanpa <b>Outlet Add-on License</b> valid.` }) : ''}
                <button type="button" class="btn-sm-outline" style="margin-top:12px" data-admin-action="license-addon">${App.icon('CreditCard', 13)} Ajukan Outlet Add-on License</button>
                <div style="margin-top:10px;font-size:10.5px;color:var(--text-300);line-height:1.6">Sumber kuota: Module License + Outlet Add-on di <b>Lisensi & Aktivasi</b> (Estrada). Terpakai dihitung dari outlet aktif, bukan counter tersimpan.</div>`
          })}
        </div>
        ${ui.sectionCard({
          title: 'Outlet Add-on License',
          sub: 'Perpetual · tetap milik organization · dapat dipakai ulang saat outlet dinonaktifkan',
          pad: false,
          body: h`
            <table class="table dtable"><thead><tr><th>ID</th><th>Outlet</th><th>Tipe</th><th>Model</th><th>Dibeli</th><th>Status</th></tr></thead>${addonsTable}</table>
            <div style="padding:12px 16px">${ui.inlineNotice({ tone: 'info', body: h`Saat Module License nonaktif, Outlet Add-on License menjadi <b>locked</b> namun tidak hangus. Saat reaktivasi, seluruh add-on otomatis berlaku kembali tanpa pembelian ulang (ADR-17).` })}</div>`
        })}
        ${perluAktivasi ? h`<div style="margin-top:16px">${ui.sectionCard({
          title: 'Aktivasi Lisensi',
          sub: 'On-Premise · file .lic dari Estrada, diverifikasi di instalasi ini',
          actions: App.icon('Upload', 15, { style: 'color:#5821B6' }),
          body: uploadBody()
        })}</div>` : ''}`;

      el.innerHTML = String(env.pageShell('Lisensi & Kuota Outlet', 'Module License (yearly) + Outlet Add-on License (perpetual) — status, kuota, dan pengajuan', '', body));
    }

    function onClick(e) {
      var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-admin-action');
      if (act === 'license-renew') ajukan('perpanjangan');
      else if (act === 'license-addon') ajukan('outlet');
      else if (act === 'lic-clear') { licCheck = null; render(); }
      else if (act === 'lic-apply') applyLicFile();
      else if (act === 'lic-reload') window.location.reload();
    }
    function onChange(e) {
      var t = e.target.closest ? e.target.closest('[data-admin-field="lic-file"]') : null;
      if (!t) return;
      readLicFile(t.files && t.files[0]);
      t.value = '';
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);

    render();

    return function dispose() {
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      if (draftHandle) env.closeHandle(draftHandle);
      draftHandle = null;
    };
  }
})();
