// SSL Certificates — port of HEAD:src/screens/SSLCertificates.jsx.
// Libs: lib/api.js (getSeries), lib/sslCerts.js, lib/xlsx.js (downloadXLSX).
App.page('ssl-certs', async function (el, ctx) {
  var h = App.h;
  var API, SC, XLSX;
  try {
    API = await App.lib('lib/api.js');
    SC = await App.lib('lib/sslCerts.js');
    XLSX = await App.lib('lib/xlsx.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var NOW = new Date('2026-06-29T00:00:00+07:00');
  function toISO(d) { return d.toISOString().slice(0, 10); }
  function plusDays(base, days) { return toISO(new Date(base.getTime() + days * 86400000)); }
  function daysUntil(iso) {
    if (!iso) return null;
    var d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00+07:00' : iso);
    if (isNaN(d.getTime())) return null;
    return Math.round((d.getTime() - NOW.getTime()) / 86400000);
  }
  function leftColor(d) { return d == null ? 'var(--text-300)' : d <= 7 ? 'var(--down)' : d <= 30 ? 'var(--warn)' : 'var(--up)'; }
  function statusText(d) {
    if (d == null) return '—';
    if (d < 0) return 'Expired';
    if (d <= 7) return 'Kritis';
    if (d <= 30) return 'Akan Expire';
    return 'Valid';
  }
  function statusBadge(d) {
    if (d == null) return h`<span class="badge badge-unknown">—</span>`;
    if (d < 0) return h`<span class="badge badge-critical">Expired</span>`;
    if (d <= 7) return h`<span class="badge badge-critical">Kritis</span>`;
    if (d <= 30) return h`<span class="badge badge-warn">Akan Expire</span>`;
    return h`<span class="badge badge-up">Valid</span>`;
  }

  var st = {
    disposed: false,
    certs: null, err: null, cardFilter: null,
    showAdd: false, showImport: false, renewC: null,
    addForm: { domain: '', issuer: '', type: 'DV', issued: '', expiry: '' },
    renewIssued: toISO(NOW), renewExpiry: plusDays(NOW, 365),
    importText: '', importPreview: null, importErr: null,
  };
  var _trapRelease = null;
  function _syncTrap() {
    if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
    if (st.disposed) return;
    var panel = el.querySelector('.slide-over[role="dialog"]') || el.querySelector('[role="dialog"][aria-label="Perbarui Sertifikat"]');
    if (panel && App.ui && typeof App.ui.trapFocus === 'function') _trapRelease = App.ui.trapFocus(panel);
  }

  function load() {
    if (!ctx.tenantId) return;
    var stored = SC.loadCerts(ctx.tenantId);
    if (stored !== null) { st.certs = stored; st.err = null; return; }
    st.certs = null; st.err = null;
    API.getSeries(ctx.tenantId, 'ssl.certs').then(function (d) {
      if (st.disposed) return;
      st.certs = SC.seedCerts(ctx.tenantId, (d || []).map(SC.normCert));
      render();
    }).catch(function (e) {
      if (st.disposed) return;
      st.err = e.message;
      st.certs = SC.seedCerts(ctx.tenantId, []);
      render();
    });
  }
  function refresh() {
    st.certs = SC.loadCerts(ctx.tenantId) || [];
    render();
  }
  function inBucket(c, key) {
    var d = c.daysLeft;
    if (d == null) return false;
    if (key === 'valid') return d > 30;
    if (key === 'exp30') return d >= 0 && d <= 30;
    if (key === 'exp7') return d >= 0 && d <= 7;
    if (key === 'expired') return d < 0;
    return true;
  }
  var EXPORT_COLS = [
    { key: 'domain', label: 'Domain', width: 34 },
    { key: 'issuer', label: 'Issuer', width: 20 },
    { key: 'type', label: 'Tipe', width: 10 },
    { key: 'issued', label: 'Tanggal Terbit', width: 16 },
    { key: 'expiry', label: 'Tanggal Expiry', width: 16 },
    { key: 'daysLeft', label: 'Sisa Hari', width: 11, type: 'number' },
    { key: 'status', label: 'Status', width: 14 },
    { key: 'renewals', label: 'Jumlah Perbaruan', width: 16, type: 'number' },
  ];
  function exportXlsx(shown) {
    var suffix = st.cardFilter ? '_' + st.cardFilter : '';
    var stamp = [NOW.getFullYear(), NOW.getMonth() + 1, NOW.getDate()]
      .map(function (n, i) { return i ? String(n).padStart(2, '0') : n; }).join('-');
    XLSX.downloadXLSX('ssl_certificates' + suffix + '_' + stamp + '.xlsx', {
      sheetName: 'SSL Certificates',
      columns: EXPORT_COLS,
      rows: shown.map(function (c) {
        return {
          domain: c.domain, issuer: c.issuer, type: c.type,
          issued: c.issued || '', expiry: c.expiry || '',
          daysLeft: c.daysLeft, status: statusText(c.daysLeft), renewals: c.renewals || 0,
        };
      }),
    });
  }

  function render() {
    if (st.disposed) return;
    var rows = (st.certs || []).map(function (c) { return Object.assign({}, c, { daysLeft: daysUntil(c.expiry) }); });
    var shown = st.cardFilter ? rows.filter(function (c) { return inBucket(c, st.cardFilter); }) : rows;
    var KPI = [
      { key: 'valid', label: 'Valid', val: st.certs === null ? '—' : rows.filter(function (c) { return inBucket(c, 'valid'); }).length, c: 'c-up', color: 'var(--up)' },
      { key: 'exp30', label: 'Expiring ≤30 Hari', val: st.certs === null ? '—' : rows.filter(function (c) { return inBucket(c, 'exp30'); }).length, c: 'c-warn', color: 'var(--warn)' },
      { key: 'exp7', label: 'Expiring ≤7 Hari', val: st.certs === null ? '—' : rows.filter(function (c) { return inBucket(c, 'exp7'); }).length, c: 'c-down', color: 'var(--down)' },
      { key: 'expired', label: 'Expired', val: st.certs === null ? '—' : rows.filter(function (c) { return inBucket(c, 'expired'); }).length, c: 'c-down', color: 'var(--down)' },
    ];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">SSL Certificates</h1>
          <div class="page-sub">Pantau masa berlaku sertifikat SSL/TLS domain &amp; layanan</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="export" ${st.certs === null || shown.length === 0 ? App.raw('disabled') : ''} title="${shown.length === 0 ? 'Tidak ada baris untuk diekspor' : 'Ekspor ' + shown.length + ' sertifikat ke Excel'}">${App.icon('Download', 13)} Export</button>
          <button type="button" class="btn-sm-outline" data-action="open-import">${App.icon('Upload', 13)} Import</button>
          <button type="button" class="btn-sm-primary" data-action="open-add">${App.icon('Plus', 13)} Tambah Sertifikat</button>
          <button type="button" class="btn-sm-outline" data-action="refresh">${App.icon('RefreshCw', 13)} Refresh</button>
        </div>
      </div>

      <div class="g4 mb-4">
        ${KPI.map(function (k) {
          var active = st.cardFilter === k.key;
          return h`<div class="kpi ${k.c}" data-action="card-filter" data-card="${k.key}" role="button" tabindex="0" aria-label="Filter sertifikat: ${k.label}" style="cursor:pointer;box-shadow:${active ? 'inset 0 0 0 2px ' + k.color : 'none'}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            ${App.icon('ShieldCheck', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
        <thead><tr><th>Domain</th><th>Issuer</th><th>Tipe</th><th>Tanggal Terbit</th><th>Tanggal Expiry</th><th>Sisa Hari</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          ${st.certs === null ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat…'}</td></tr>` : ''}
          ${st.certs !== null && shown.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.cardFilter ? 'Tidak ada sertifikat untuk filter ini.' : 'Belum ada sertifikat. Klik "Tambah Sertifikat".'}</td></tr>` : ''}
          ${shown.map(function (c) {
            return h`<tr>
              <td><span style="font-weight:500;color:var(--text-100)">${c.domain}</span>${c.renewals > 0 ? h`<span class="tag" style="margin-left:6px;font-size:9px">renewed ×${c.renewals}</span>` : ''}</td>
              <td style="font-size:12px;color:var(--text-200)">${c.issuer}</td>
              <td><span class="tag">${c.type}</span></td>
              <td><span class="mono" style="font-size:11px;color:var(--text-300)">${c.issued || '—'}</span></td>
              <td><span class="mono" style="font-size:11px;color:var(--text-300)">${c.expiry || '—'}</span></td>
              <td><span class="mono" style="font-size:12px;font-weight:700;color:${leftColor(c.daysLeft)}">${c.daysLeft == null ? '—' : c.daysLeft + ' hari'}</span></td>
              <td>${statusBadge(c.daysLeft)}</td>
              <td><div style="display:flex;gap:4px">
                <button type="button" class="btn-sm-outline" data-action="renew" data-id="${c.id}">${App.icon('RotateCw', 11)} Perbarui</button>
                <button type="button" class="btn-sm-ghost" data-action="delete" data-id="${c.id}" aria-label="Hapus ${c.domain}">${App.icon('Trash2', 12, { style: 'color:var(--down)' })}</button>
              </div></td>
            </tr>`;
          })}
        </tbody>
      </table></div></div></div>

      ${st.showAdd ? h`<div>
        <div class="so-back" data-action="close-add"></div>
        <div class="slide-over" role="dialog" aria-modal="true" aria-label="Tambah Sertifikat" tabindex="-1">
          <div class="so-hdr">
            <div><h2 class="so-title">Tambah Sertifikat SSL</h2></div>
            <button type="button" class="btn-sm-ghost" data-action="close-add" aria-label="Tutup">${App.icon('X', 15)}</button>
          </div>
          <div class="so-body" style="display:flex;flex-direction:column;gap:12px">
            <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Domain</span><input class="input" data-add-field="domain" value="${st.addForm.domain}" placeholder="mis. portal.contoso.co.id"></label>
            <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Issuer</span><input class="input" data-add-field="issuer" value="${st.addForm.issuer}" placeholder="mis. DigiCert / Let's Encrypt"></label>
            <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Tipe</span>
              <select class="select w-full" data-add-field="type">${['DV', 'OV', 'EV', 'Wildcard'].map(function (o) { return h`<option value="${o}" ${o === st.addForm.type ? 'selected' : ''}>${o}</option>`; })}</select>
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Tanggal Terbit</span><input class="input" data-add-field="issued" type="date" value="${st.addForm.issued}"></label>
              <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Tanggal Expiry</span><input class="input" data-add-field="expiry" type="date" value="${st.addForm.expiry}" min="${st.addForm.issued || ''}"></label>
            </div>
            <button type="button" class="btn-primary" data-action="save-add" ${st.addForm.domain.trim() ? '' : App.raw('disabled')}>${App.icon('Plus', 14)} Simpan Sertifikat</button>
          </div>
        </div>
      </div>` : ''}

      ${st.showImport ? h`<div>
        <div class="so-back" data-action="close-import"></div>
        <div class="slide-over" role="dialog" aria-modal="true" aria-label="Import Sertifikat" tabindex="-1">
          <div class="so-hdr">
            <div><h2 class="so-title">Import Sertifikat</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">Unggah .csv / .xls atau tempel data. Pratinjau muncul sebelum impor.</div></div>
            <button type="button" class="btn-sm-ghost" data-action="close-import" aria-label="Tutup">${App.icon('X', 15)}</button>
          </div>
          <div class="so-body" style="display:flex;flex-direction:column;gap:14px">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <label class="btn-sm-outline" style="cursor:pointer">${App.icon('Upload', 13)} Pilih file (.csv / .xls)
                <input type="file" data-import-file accept=".csv,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel" style="display:none">
              </label>
              <button type="button" class="btn-sm-ghost" data-action="tpl-xls">${App.icon('Download', 13)} Template Excel</button>
              <button type="button" class="btn-sm-ghost" data-action="tpl-csv">${App.icon('Download', 13)} Template CSV</button>
            </div>
            <div style="font-size:11px;color:var(--text-300);line-height:1.6">Kolom: <span class="mono">domain, issuer, tipe, terbit, expiry</span>.</div>
            <label style="display:flex;flex-direction:column;gap:6px">
              <span style="font-size:11px;color:var(--text-300)">Atau tempel data CSV</span>
              <textarea class="textarea" data-import-text rows="5" placeholder="${SC.CERT_CSV_TEMPLATE}" style="resize:vertical;font-family:var(--font-mono);font-size:11px">${st.importText}</textarea>
            </label>
            <div><button type="button" class="btn-sm-outline" data-action="import-preview" ${st.importText.trim() ? '' : App.raw('disabled')}>Pratinjau</button></div>
            ${st.importErr ? h`<div style="font-size:12px;color:var(--down)">${st.importErr}</div>` : ''}
            ${st.importPreview ? h`<div>
              <div style="font-size:11px;color:var(--text-300);margin-bottom:6px;font-weight:600;text-transform:uppercase;letter-spacing:.05em">Pratinjau (${st.importPreview.length} baris)</div>
              <div style="display:flex;gap:14px;margin-bottom:8px;font-size:12px">
                <span style="color:var(--up)">✓ ${st.importPreview.filter(function (c) { return !c._err; }).length} valid</span>
                ${st.importPreview.length - st.importPreview.filter(function (c) { return !c._err; }).length > 0 ? h`<span style="color:var(--down)">⚠ ${st.importPreview.length - st.importPreview.filter(function (c) { return !c._err; }).length} error</span>` : ''}
              </div>
              <div style="max-height:220px;overflow-y:auto;border:1px solid var(--border-dim);border-radius:var(--radius)"><div class="table-container"><table class="table dtable"><thead><tr><th>Domain</th><th>Issuer</th><th>Tipe</th><th>Expiry</th><th>Status</th></tr></thead>
                <tbody>${st.importPreview.map(function (c) {
                  return h`<tr style="background:${c._err ? 'var(--down-dim)' : 'transparent'}">
                    <td style="font-size:11.5px">${c.domain || '—'}</td>
                    <td style="font-size:11.5px">${c.issuer || '—'}</td>
                    <td style="font-size:11px">${c.type || '—'}</td>
                    <td class="mono" style="font-size:11px">${c.expiry || '—'}</td>
                    <td>${c._err ? h`<span style="font-size:10.5px;color:var(--down)">⚠ ${c._err}</span>` : h`<span style="font-size:11px;color:var(--up)">✓ valid</span>`}</td>
                  </tr>`;
                })}</tbody>
              </table></div></div>
              <button type="button" class="btn-primary" data-action="import-confirm" ${st.importPreview.filter(function (c) { return !c._err; }).length ? '' : App.raw('disabled')} style="margin-top:12px;opacity:${st.importPreview.filter(function (c) { return !c._err; }).length ? 1 : 0.5}">${App.icon('Plus', 14)} Impor ${st.importPreview.filter(function (c) { return !c._err; }).length} Sertifikat</button>
            </div>` : ''}
          </div>
        </div>
      </div>` : ''}

      ${st.renewC ? h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px" data-action="renew-overlay">
        <div role="dialog" aria-modal="true" aria-label="Perbarui Sertifikat" tabindex="-1" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:420px;max-width:100%;box-shadow:var(--shadow-md)">
          <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
            <div>
              <h2 style="font-size:15px;font-weight:700;color:var(--text-100);margin:0">Perbarui Sertifikat</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${st.renewC.domain}</div>
            </div>
            <button type="button" class="btn-sm-ghost" data-action="close-renew" aria-label="Tutup">${App.icon('X', 15)}</button>
          </div>
          <div style="padding:20px;display:flex;flex-direction:column;gap:12px">
            <div style="font-size:11.5px;color:var(--text-300);line-height:1.5;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:9px 11px">Masukkan tanggal sertifikat baru setelah diperpanjang di CA. Sisa hari &amp; status dihitung ulang otomatis.</div>
            <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Tanggal Terbit Baru</span><input class="input" data-renew-field="issued" type="date" value="${st.renewIssued}"></label>
            <label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Tanggal Expiry Baru</span><input class="input" data-renew-field="expiry" type="date" value="${st.renewExpiry}" min="${st.renewIssued || ''}"></label>
            <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:4px">
              <button type="button" class="btn-sm-outline" data-action="close-renew">Batal</button>
              <button type="button" class="btn-sm-primary" data-action="save-renew">${App.icon('RotateCw', 13)} Simpan Perbaruan</button>
            </div>
          </div>
        </div>
      </div>` : ''}
    </div>`);
    _syncTrap();
  }

  function doParse(t) {
    var parsed = SC.parseCertFile(t != null ? t : st.importText);
    if (parsed.error) { st.importErr = parsed.error; st.importPreview = null; render(); return; }
    st.importErr = null;
    st.importPreview = parsed.certs.map(function (c) { return Object.assign({}, c, { _err: !c.domain ? 'domain kosong' : null }); });
    render();
  }
  function downloadText(content, name, mime) {
    var b = new Blob([content], { type: mime });
    var u = URL.createObjectURL(b);
    var a = document.createElement('a');
    a.href = u; a.download = name; a.click();
    URL.revokeObjectURL(u);
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'card-filter') { st.cardFilter = st.cardFilter === t.getAttribute('data-card') ? null : t.getAttribute('data-card'); render(); return; }
    if (a === 'export') {
      var rows = (st.certs || []).map(function (c) { return Object.assign({}, c, { daysLeft: daysUntil(c.expiry) }); });
      var shown = st.cardFilter ? rows.filter(function (c) { return inBucket(c, st.cardFilter); }) : rows;
      exportXlsx(shown);
      return;
    }
    if (a === 'open-import') { st.showImport = true; render(); return; }
    if (a === 'open-add') { st.showAdd = true; render(); return; }
    if (a === 'refresh') { st.err = null; load(); render(); return; }
    if (a === 'renew') {
      var id = t.getAttribute('data-id');
      var cert = null;
      (st.certs || []).forEach(function (c) { if (String(c.id) === id) cert = c; });
      if (cert) { st.renewC = cert; render(); }
      return;
    }
    if (a === 'delete') { SC.removeCert(ctx.tenantId, t.getAttribute('data-id')); refresh(); return; }
    if (a === 'close-add') { st.showAdd = false; render(); return; }
    if (a === 'save-add') {
      if (!st.addForm.domain.trim()) return;
      SC.addCert(ctx.tenantId, st.addForm);
      st.showAdd = false;
      refresh();
      return;
    }
    if (a === 'close-import') { st.showImport = false; render(); return; }
    if (a === 'import-preview') { doParse(); return; }
    if (a === 'import-confirm') {
      var valid = (st.importPreview || []).filter(function (c) { return !c._err; }).map(function (c) {
        var cp = Object.assign({}, c); delete cp._err; return cp;
      });
      if (valid.length) { SC.addCerts(ctx.tenantId, valid); st.showImport = false; refresh(); }
      return;
    }
    if (a === 'tpl-xls') { downloadText(SC.CERT_XLS_TEMPLATE, 'template_ssl.xls', 'application/vnd.ms-excel'); return; }
    if (a === 'tpl-csv') { downloadText(SC.CERT_CSV_TEMPLATE, 'template_ssl.csv', 'text/csv;charset=utf-8'); return; }
    if (a === 'close-renew') { st.renewC = null; render(); return; }
    if (a === 'save-renew') {
      if (!st.renewC) return;
      SC.updateCert(ctx.tenantId, st.renewC.id, { issued: st.renewIssued, expiry: st.renewExpiry, renewals: (st.renewC.renewals || 0) + 1 });
      st.renewC = null;
      refresh();
      return;
    }
    if (a === 'renew-overlay') { if (e.target === t) { st.renewC = null; render(); } return; }
  }
  function onInput(e) {
    if (st.disposed) return;
    var add = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (add) { st.addForm[add.getAttribute('data-add-field')] = add.value; return; }
    var renew = e.target.closest ? e.target.closest('[data-renew-field]') : null;
    if (renew) { st['renew' + (renew.getAttribute('data-renew-field') === 'expiry' ? 'Expiry' : 'Issued')] = renew.value; return; }
    var imp = e.target.closest ? e.target.closest('[data-import-text]') : null;
    if (imp) { st.importText = imp.value; }
  }
  function onChange(e) {
    if (st.disposed) return;
    var add = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (add) { st.addForm[add.getAttribute('data-add-field')] = add.value; return; }
    var imp = e.target.closest ? e.target.closest('[data-import-file]') : null;
    if (imp) {
      var f = imp.files && imp.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        if (st.disposed) return;
        st.importText = String(r.result);
        doParse(String(r.result));
      };
      r.readAsText(f);
    }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    if (e.key === 'Escape') {
      if (st.showAdd) { st.showAdd = false; render(); }
      else if (st.showImport) { st.showImport = false; render(); }
      else if (st.renewC) { st.renewC = null; render(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-action="card-filter"]')) {
      e.preventDefault();
      var t = e.target.closest('[data-action="card-filter"]');
      st.cardFilter = st.cardFilter === t.getAttribute('data-card') ? null : t.getAttribute('data-card');
      render();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);
  load();
  render();
  return function () {
    st.disposed = true;
    if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
  };
});
