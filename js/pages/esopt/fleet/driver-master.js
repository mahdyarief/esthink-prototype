// Driver Master — port of HEAD:src/screens/DriverMaster.jsx.
// Libs: lib/api.js (Drivers, nextCode), lib/documents.js (daysToExpiry),
// lib/masterImport.js (driver def), lib/csv.js (downloads).
App.page('driver-master', async function (el, ctx) {
  var h = App.h;
  var API = null, DOCS = null, MI = null, CSV = null;
  try {
    API = await App.lib('lib/api.js');
    DOCS = await App.lib('lib/documents.js');
    MI = await App.lib('lib/masterImport.js');
    CSV = await App.lib('lib/csv.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;

  var SIM_TYPES = ['A', 'B1', 'B1 Umum', 'B2', 'B2 Umum'];
  var EMPLOYMENT = ['Tetap', 'Kontrak', 'Harian'];
  var MASTER_STATUS = ['Aktif', 'Cuti', 'Nonaktif'];
  var EMPTY = { name: '', sim_no: '', sim_type: 'B1 Umum', sim_expiry: '', phone: '', join_date: '', employment: 'Tetap', master_status: 'Aktif' };

  var st = {
    disposed: false,
    rows: null, err: null,
    search: '', statusF: 'all',
    busy: false, editing: null, form: Object.assign({}, EMPTY),
  };
  var formCtl = null, impCleanup = null, impHost = null;

  function statusBadge(s) {
    var v = s || 'Aktif';
    if (v === 'Aktif') return h`<span class="badge badge-up">Aktif</span>`;
    if (v === 'Cuti') return h`<span class="badge badge-warn">Cuti</span>`;
    return h`<span class="badge badge-unknown">Nonaktif</span>`;
  }
  function simBadge(iso) {
    var d = DOCS.daysToExpiry(iso);
    if (d == null) return h`<span class="badge">—</span>`;
    if (d < 0) return h`<span class="badge badge-critical">Kedaluwarsa</span>`;
    if (d <= 30) return h`<span class="badge badge-warn">${d} hari lagi</span>`;
    return h`<span class="badge badge-up">Valid</span>`;
  }
  function all() { return st.rows || []; }
  function load() {
    if (!tenantId) return;
    API.Drivers.list(tenantId).then(function (r) {
      if (st.disposed) return;
      st.rows = r || []; st.err = null; renderAll();
    }).catch(function (e) {
      if (st.disposed) return;
      st.err = e.message; st.rows = st.rows || []; renderAll();
    });
  }

  function kpis() {
    var a = all();
    return {
      total: a.length,
      aktif: a.filter(function (d) { return (d.master_status || 'Aktif') === 'Aktif'; }).length,
      off: a.filter(function (d) { return ['Cuti', 'Nonaktif'].indexOf(d.master_status) >= 0; }).length,
      simSoon: a.filter(function (d) { var x = DOCS.daysToExpiry(d.sim_expiry); return x != null && x <= 30; }).length,
    };
  }
  function filtered() {
    var q = st.search.toLowerCase();
    return all().filter(function (d) {
      if (q && !(d.name || '').toLowerCase().includes(q) && !(d.sim_no || '').toLowerCase().includes(q) && !(d.plate || '').toLowerCase().includes(q)) return false;
      if (st.statusF !== 'all' && (d.master_status || 'Aktif') !== st.statusF) return false;
      return true;
    });
  }

  function renderKpis() {
    var node = el.querySelector('[data-dm-kpis]');
    if (!node) return;
    var k = kpis();
    node.innerHTML = String(h`${[
      ['Total Driver', k.total, 'var(--text-100)'],
      ['Aktif', k.aktif, 'var(--up)'],
      ['Cuti / Nonaktif', k.off, 'var(--warn)'],
      ['SIM ≤30 Hari', k.simSoon, 'var(--down)'],
    ].map(function (x) {
      return h`<div class="kpi c-cyan"><div class="kpi-label">${x[0]}</div><div class="kpi-value" style="color:${x[2]}">${x[1]}</div>${App.icon('CreditCard', 40, { class: 'kpi-icon' })}</div>`;
    })}`);
  }
  function renderFilters() {
    var node = el.querySelector('[data-dm-status]');
    if (!node) return;
    var opts = [['all', 'Semua']].concat(MASTER_STATUS.map(function (s) { return [s, s]; }));
    node.innerHTML = String(h`${opts.map(function (o) {
      return h`<button type="button" class="${st.statusF === o[0] ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="status-filter" data-filter="${o[0]}">${o[1]}</button>`;
    })}`);
  }
  function renderTable() {
    var node = el.querySelector('[data-dm-table]');
    if (!node) return;
    var f = filtered();
    node.innerHTML = String(h`<table class="table dtable">
      <thead><tr><th>Kode</th><th>Nama</th><th>No. SIM</th><th>Jenis</th><th>SIM Berlaku</th><th>Telepon</th><th>Kepegawaian</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        ${st.rows === null && st.err ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300)">Gagal memuat: ${st.err}</td></tr>` : ''}
        ${st.rows === null && !st.err ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300)">Memuat data…</td></tr>` : ''}
        ${st.rows !== null && f.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300)">Tidak ada driver</td></tr>` : ''}
        ${f.map(function (d) {
          return h`<tr>
            <td><span class="mono" style="font-size:11px;color:var(--text-300)">${d.code}</span></td>
            <td style="color:var(--text-100);font-weight:500">${d.name}</td>
            <td><span class="mono" style="font-size:11.5px">${d.sim_no || '—'}</span></td>
            <td style="font-size:12px;color:var(--text-300)">${d.sim_type || '—'}</td>
            <td><div style="display:flex;flex-direction:column;gap:2px">${simBadge(d.sim_expiry)}<span style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${d.sim_expiry || '—'}</span></div></td>
            <td style="font-size:12px;color:var(--text-200);font-family:var(--font-mono)">${d.phone || '—'}</td>
            <td style="font-size:12px;color:var(--text-300)">${d.employment || '—'}</td>
            <td>${statusBadge(d.master_status || 'Aktif')}</td>
            <td><button type="button" class="btn-sm-ghost" data-action="edit-driver" data-id="${d.id}">Edit</button></td>
          </tr>`;
        })}
      </tbody>
    </table>`);
  }
  function renderAll() { renderKpis(); renderFilters(); renderTable(); }

  function field(label, key, attrs, inner) {
    var id = 'dm-' + key;
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${inner}</label>`;
  }
  function inputField(label, key, placeholder, type) {
    var id = 'dm-' + key;
    var typ = type ? ' type="' + type + '"' : '';
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span><input id="${id}" class="input" data-dm-field="${key}"${App.raw(typ)} value="${st.form[key] || ''}" placeholder="${placeholder || ''}"/></label>`;
  }
  function selectField(label, key, opts) {
    var id = 'dm-' + key;
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span><select id="${id}" class="select w-full" data-dm-field="${key}">${opts.map(function (o) {
      return h`<option${o === st.form[key] ? h` selected` : ''}>${o}</option>`;
    })}</select></label>`;
  }

  function openForm(editingDriver) {
    closeForm(false);
    st.editing = editingDriver || null;
    if (editingDriver) {
      st.form = { name: editingDriver.name || '', sim_no: editingDriver.sim_no || '', sim_type: editingDriver.sim_type || 'B1 Umum', sim_expiry: editingDriver.sim_expiry || '', phone: editingDriver.phone || '', join_date: editingDriver.join_date || '', employment: editingDriver.employment || 'Tetap', master_status: editingDriver.master_status || 'Aktif' };
    } else {
      st.form = Object.assign({}, EMPTY);
    }
    st.err = null;
    var body = h`<div style="display:flex;flex-direction:column;gap:14px">
      ${inputField('Nama *', 'name', 'Nama lengkap')}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${inputField('No. SIM', 'sim_no', '3201-xxxx')}
        ${selectField('Jenis SIM', 'sim_type', SIM_TYPES)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${inputField('SIM Berlaku s/d', 'sim_expiry', '', 'date')}
        ${inputField('Telepon', 'phone', '08xx')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${selectField('Kepegawaian', 'employment', EMPLOYMENT)}
        ${selectField('Status', 'master_status', MASTER_STATUS)}
      </div>
      ${inputField('Tanggal Bergabung', 'join_date', '', 'date')}
      ${st.err ? h`<div data-dm-formerr style="font-size:12px;color:var(--down)">${st.err}</div>` : ''}
    </div>`;
    var foot = h`<button type="button" class="btn-sm-ghost" data-dm-cancel${st.busy ? h` disabled` : ''}>Batal</button><button type="button" class="btn-sm-primary" data-dm-save${st.busy ? h` disabled` : ''}>${App.icon('Plus', 14)} ${st.busy ? 'Menyimpan…' : 'Simpan'}</button>`;
    formCtl = App.ui.drawer.open({
      title: editingDriver ? 'Edit Driver' : 'Tambah Driver',
      sub: editingDriver ? (editingDriver.code || '') : 'Data master pengemudi baru',
      body: body, footer: foot, width: 400,
      onClose: function () { formCtl = null; if (!st.disposed) { st.editing = null; } },
    });
    formCtl.el.addEventListener('input', function (ev) {
      var f = ev.target.getAttribute ? ev.target.getAttribute('data-dm-field') : null;
      if (f) st.form[f] = ev.target.value;
    });
    formCtl.el.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('[data-dm-cancel]')) { if (!st.busy) closeForm(true); }
      if (ev.target.closest && ev.target.closest('[data-dm-save]')) save();
    });
  }
  function closeForm(animate) {
    if (formCtl) { var c = formCtl; formCtl = null; try { c.close(); } catch (e) { /* gone */ } }
    void animate;
  }
  function save() {
    if (!st.form.name.trim() || st.busy) return;
    st.busy = true; st.err = null;
    var payload = Object.assign({}, st.form);
    var done = function () {
      st.busy = false;
      if (st.disposed) return;
      closeForm(true);
      load();
    };
    var fail = function (e) {
      st.busy = false;
      if (st.disposed || !formCtl) return;
      st.err = e.message;
      var node = formCtl.el.querySelector('[data-dm-formerr]');
      if (node) node.textContent = e.message;
      else {
        var host = formCtl.el.querySelector('[data-va3-body]');
        if (host) host.insertAdjacentHTML('beforeend', '<div data-dm-formerr style="font-size:12px;color:var(--down)">' + e.message + '</div>');
      }
    };
    if (st.editing) {
      API.Drivers.update(st.editing.id, payload).then(done, fail);
    } else {
      API.nextCode(tenantId, 'drivers', 'DRV').then(function (code) {
        return API.Drivers.create(tenantId, Object.assign({ code: code }, payload, { score: null, status: 'good' }));
      }).then(done, fail);
    }
  }

  function openImport() {
    closeImport();
    impHost = document.createElement('div');
    document.body.appendChild(impHost);
    impCleanup = mountImport(impHost, function () { closeImport(); });
  }
  function closeImport() {
    if (impCleanup) { try { impCleanup(); } catch (e) { /* gone */ } impCleanup = null; }
    if (impHost && impHost.parentNode) impHost.parentNode.removeChild(impHost);
    impHost = null;
  }
  function mountImport(container, onClose) {
    var def = MI.defFor('driver');
    if (!def) return function () {};
    var st2 = { text: '', busy: false, done: null };
    function result() {
      if (!st2.text.trim()) return null;
      return MI.validateRows(def, MI.parseCSV(st2.text), all().map(function (d) { return d.sim_no; }) || []);
    }
    function impStat(label, val, color, sub) {
      return h`<div style="padding:10px 12px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)"><div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em">${label}</div><div style="font-size:16px;font-weight:700;color:${color || 'var(--text-100)'};margin-top:3px">${val}</div>${sub ? h`<div style="font-size:10.5px;color:var(--text-300)">${sub}</div>` : ''}</div>`;
    }
    function impNotice(kind, inner) {
      var col = kind === 'warn' ? 'var(--warn)' : 'var(--cyan)';
      return h`<div style="padding:9px 11px;border:1px solid var(--border-dim);border-left:3px solid ${col};border-radius:var(--radius);font-size:11.5px;color:var(--text-200);line-height:1.55;margin-top:8px">${inner}</div>`;
    }
    function download(name, rows, cols) {
      if (CSV && typeof CSV.downloadCSV === 'function') CSV.downloadCSV(name, rows, cols);
    }
    function render() {
      var r = result();
      var baru = r ? r.valid.filter(function (v) { return v.mode === 'baru'; }).length : 0;
      var update = r ? r.valid.filter(function (v) { return v.mode === 'update'; }).length : 0;
      container.innerHTML = String(h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:95;display:flex;align-items:center;justify-content:center" data-dm-imp-backdrop>
        <div role="dialog" aria-modal="true" aria-label="Import ${def.entity}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:12px;width:720px;max-width:95vw;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px 10px;display:flex;justify-content:space-between;align-items:flex-start;flex-shrink:0">
            <div>
              <h2 style="font-size:17px;font-weight:700;color:var(--text-100);display:flex;align-items:center;gap:8px"><span style="color:var(--cyan)">${App.icon('FileSpreadsheet', 17)}</span> Import ${def.entity}</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${def.screen} · kunci identitas: <b style="font-family:var(--font-mono)">${def.key}</b></div>
            </div>
            <button type="button" class="btn-sm-ghost" aria-label="Tutup" data-dm-imp-close><span>${App.icon('X', 14)}</span></button>
          </div>
          <div style="padding:0 20px 16px;overflow-y:auto">
            ${st2.done ? h`<div style="padding:20px 0"><div style="display:flex;align-items:center;gap:9px;font-size:14px;color:var(--up);margin-bottom:8px"><span>${App.icon('CheckCircle2', 18)}</span> ${st2.done.applied} baris diterapkan.</div>${st2.done.rejected > 0 ? h`<div style="font-size:12px;color:var(--text-300);line-height:1.6">baris ditolak dan tidak ikut masuk. Unduh berkas penolakan, perbaiki, lalu unggah ulang — baris yang sudah berhasil tidak akan terduplikasi karena dikunci oleh <b>${def.key}</b>.</div>` : ''}</div>`
            : h`<div>
                <div style="background:var(--bg-overlay);border-radius:var(--radius);padding:10px 12px;margin-bottom:12px">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="font-size:11px;font-weight:700;color:var(--text-200);letter-spacing:.05em">KOLOM BERKAS</span><button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-dm-imp-tpl><span>${App.icon('Download', 12)}</span> Unduh template</button></div>
                  <div class="table-container"><table class="table dtable" style="background:transparent"><thead><tr><th style="font-size:10px">Kolom</th><th style="font-size:10px;width:60px">Wajib</th><th style="font-size:10px">Keterangan</th></tr></thead><tbody>${def.columns.map(function (c) {
                    return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${c.k}</td><td>${c.req ? h`<span class="badge badge-critical" style="font-size:9px">WAJIB</span>` : h`<span style="font-size:10.5px;color:var(--text-300)">opsional</span>`}</td><td style="font-size:11px;color:var(--text-300)">${c.hint}</td></tr>`;
                  })}</tbody></table></div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><button type="button" class="btn-sm-outline" data-dm-imp-pick>${App.icon('Upload', 13)} Pilih berkas .csv</button><input type="file" accept=".csv,text/csv" data-dm-imp-file style="display:none"/><span style="font-size:11px;color:var(--text-300)">atau tempel isinya di bawah</span></div>
                <textarea class="textarea" data-dm-imp-text placeholder="${def.columns.map(function (c) { return c.k; }).join(',') + '\n' + def.columns.map(function (c) { return c.ex || ''; }).join(',')}" style="min-height:110px;font-family:var(--font-mono);font-size:11px;line-height:1.6">${st2.text}</textarea>
                ${r ? h`<div style="margin-top:12px">
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">
                    ${impStat('Baris terbaca', r.valid.length + r.rejected.length)}
                    ${impStat('Valid', r.valid.length, 'var(--up)', r.valid.length ? baru + ' baru · ' + update + ' perbarui' : '')}
                    ${impStat('Ditolak', r.rejected.length || '—', r.rejected.length ? 'var(--down)' : '')}
                  </div>
                  ${r.unknownCols && r.unknownCols.length ? impNotice('warn', h`Kolom tidak dikenal diabaikan: <b>${r.unknownCols.join(', ')}</b>.`) : ''}
                  ${update > 0 ? impNotice('info', h`${update} baris memakai <b>${def.key}</b> yang sudah terdaftar — data lamanya akan diperbarui, bukan ditambahkan sebagai entri baru.`) : ''}
                  ${r.rejected.length ? h`<div style="margin-top:8px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span style="font-size:11px;font-weight:700;color:var(--down)">BARIS DITOLAK</span><button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-dm-imp-rej><span>${App.icon('Download', 12)}</span> Unduh baris tertolak</button></div><div style="max-height:150px;overflow-y:auto"><div class="table-container"><table class="table dtable" style="background:transparent"><thead><tr><th style="font-size:10px;width:55px">Baris</th><th style="font-size:10px">Alasan</th></tr></thead><tbody>${r.rejected.slice(0, 20).map(function (x) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px">${x.line}</td><td style="font-size:11px;color:var(--down)">${x.reason}</td></tr>`; })}</tbody></table></div></div></div>` : ''}
                </div>` : ''}
              </div>`}
          </div>
          <div style="padding:12px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px;flex-shrink:0">
            <button type="button" class="btn-sm-outline" data-dm-imp-close>${st2.done ? 'Tutup' : 'Batal'}</button>
            ${!st2.done ? h`<button type="button" class="btn-sm-primary" data-dm-imp-apply${!r || !r.valid.length || st2.busy ? h` disabled` : ''}>${App.icon('CheckCircle2', 13)} ${st2.busy ? 'Menerapkan…' : 'Terapkan ' + (r ? r.valid.length : 0) + ' baris'}</button>` : ''}
          </div>
        </div></div>`);
    }
    function onClick(e2) {
      var t = e2.target;
      if (t.closest && t.closest('[data-dm-imp-close]')) { onClose(); return; }
      var bd = t.closest ? t.closest('[data-dm-imp-backdrop]') : null;
      if (bd && t === bd) { onClose(); return; }
      if (t.closest && t.closest('[data-dm-imp-pick]')) { var fi = container.querySelector('[data-dm-imp-file]'); if (fi) fi.click(); return; }
      if (t.closest && t.closest('[data-dm-imp-tpl]')) {
        download('template-driver.csv', MI.templateRows(def).slice(1).map(function (r2) { var o = {}; def.columns.forEach(function (c, i) { o[c.k] = r2[i]; }); return o; }), def.columns.map(function (c) { return [c.k, c.k]; }));
        return;
      }
      if (t.closest && t.closest('[data-dm-imp-rej]')) {
        var r3 = result(); if (!r3) return;
        var rows = MI.rejectedCSV(def, r3.rejected);
        var cols = rows[0].map(function (hh2) { return [hh2, hh2]; });
        download('ditolak-driver.csv', rows.slice(1).map(function (r4) { var o = {}; rows[0].forEach(function (hh2, i) { o[hh2] = r4[i]; }); return o; }), cols);
        return;
      }
      if (t.closest && t.closest('[data-dm-imp-apply]')) {
        var r5 = result(); if (!r5 || !r5.valid.length || st2.busy) return;
        st2.busy = true; render();
        applyImport(r5.valid.map(function (v) { return v.data; })).then(function () {
          st2.busy = false;
          st2.done = { applied: r5.valid.length, rejected: r5.rejected.length };
          render();
        }).catch(function () { st2.busy = false; render(); });
      }
    }
    function onChange(e2) {
      var t = e2.target;
      if (t.getAttribute && t.getAttribute('data-dm-imp-file')) {
        var f = t.files && t.files[0]; t.value = '';
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { st2.text = String(reader.result || ''); st2.done = null; render(); };
        reader.readAsText(f);
      }
    }
    function onInput(e2) {
      if (e2.target.hasAttribute && e2.target.hasAttribute('data-dm-imp-text')) { st2.text = e2.target.value; st2.done = null; render(); }
    }
    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    container.addEventListener('input', onInput);
    render();
    return function () {
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('input', onInput);
      container.innerHTML = '';
    };
  }
  function applyImport(list) {
    var bySim = {};
    all().forEach(function (d) { bySim[String(d.sim_no).toLowerCase()] = d; });
    var chain = Promise.resolve();
    list.forEach(function (r) {
      chain = chain.then(function () {
        var payload = { name: r.name, sim_no: r.sim_no, sim_type: r.sim_type || 'B1 Umum', sim_expiry: r.sim_expiry || null, phone: r.phone || '', join_date: r.join_date || null, employment: r.employment || 'Tetap', master_status: r.master_status || 'Aktif' };
        var found = bySim[String(r.sim_no).toLowerCase()];
        if (found) return API.Drivers.update(found.id, payload);
        return API.nextCode(tenantId, 'drivers', 'DRV').then(function (code) {
          return API.Drivers.create(tenantId, Object.assign({ code: code }, payload, { score: null, status: 'good' }));
        });
      });
    });
    return chain.then(function () { load(); });
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'open-import') { openImport(); return; }
    if (a === 'add-driver') { openForm(null); return; }
    if (a === 'status-filter') { st.statusF = t.getAttribute('data-filter'); renderFilters(); renderTable(); return; }
    if (a === 'edit-driver') {
      var id = t.getAttribute('data-id');
      var hit = null;
      all().forEach(function (d) { if (String(d.id) === id) hit = d; });
      if (hit) openForm(hit);
    }
  }
  function onInputPage(e) {
    if (st.disposed) return;
    if (e.target.hasAttribute && e.target.hasAttribute('data-dm-search')) {
      st.search = e.target.value;
      renderTable();
      var inp = el.querySelector('[data-dm-search]');
      if (inp && document.activeElement !== inp) { /* keep caret */ }
    }
  }

  el.innerHTML = String(h`<div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div>
        <h1 class="page-title">Driver Master</h1>
        <div class="page-sub">Data master pengemudi — identitas, SIM, kontak &amp; status kepegawaian</div>
      </div>
      <div style="display:flex;align-items:center">
        <button type="button" class="btn-sm-outline" style="margin-right:8px" data-action="open-import">${App.icon('Upload', 13)} Import</button>
        <button type="button" class="btn-sm-primary" data-action="add-driver">${App.icon('Plus', 13)} Tambah Driver</button>
      </div>
    </div>
    <div class="g4 mb-4" data-dm-kpis></div>
    <div style="display:flex;gap:10px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
      <div style="position:relative;flex:1;max-width:300px">
        <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:flex">${App.icon('Search', 13)}</span>
        <input class="input" data-dm-search aria-label="Cari driver" style="padding-left:30px" placeholder="Cari nama, SIM, plat..."/>
      </div>
      <div style="display:flex;gap:6px" data-dm-status></div>
    </div>
    <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
      <div style="overflow-x:auto">
        <div class="table-container" data-dm-table></div>
      </div>
    </div>
  </div>`);
  renderAll();
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInputPage);
  load();

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInputPage);
    closeForm(false);
    closeImport();
  };
});
