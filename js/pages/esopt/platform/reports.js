// Reports — port of HEAD:src/screens/Reports.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/api.js (Reports, ReportSchedules, Sites, Users, AuditLogs, nextCode),
// lib/format.js (fmtDateTime), lib/csv.js (downloadCSV),
// lib/reportTemplates.js (templates, jadwal, ambilBaris, tulisBerkas, namaBerkas, unduhBlob).
App.page('reports', async function (el, ctx) {
  var h = App.h;
  var API = null, FMT = null, CSV = null, RT = null;
  try {
    API = await App.lib('lib/api.js');
    FMT = await App.lib('lib/format.js');
    CSV = await App.lib('lib/csv.js');
    RT = await App.lib('lib/reportTemplates.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var fmtDateTime = FMT.fmtDateTime;
  var FREKUENSI = RT.FREKUENSI, HARI = RT.HARI, JAM = RT.JAM, TANGGAL = RT.TANGGAL;
  var RETENSI_HARI = RT.RETENSI_HARI, VERSI_TEMPLATE = RT.VERSI_TEMPLATE;
  var jadwalLabel = RT.jadwalLabel, templateById = RT.templateById;
  var templatesUntuk = RT.templatesUntuk, modulUntuk = RT.modulUntuk, bolehTemplate = RT.bolehTemplate;
  var iso = RT.iso, labelRentang = RT.labelRentang, labelPosisi = RT.labelPosisi;
  var periodeJadwalTeks = RT.periodeJadwalTeks, rentangJadwal = RT.rentangJadwal, jalanBerikutnya = RT.jalanBerikutnya;
  var ambilBaris = RT.ambilBaris, tulisBerkas = RT.tulisBerkas, namaBerkas = RT.namaBerkas, unduhBlob = RT.unduhBlob;

  var tenantId = ctx.tenantId || null;
  var tenantName = ctx.tenantName || null;
  var allowed = (ctx.state && ctx.state.allowed) || null;
  var authUser = (ctx.state && ctx.state.auth) || null;
  // React receives `user` with name/permissions; auth record carries name.
  var izin = { export: true, create: true, edit: true, delete: true };
  if (authUser && authUser.permissions && authUser.permissions.reports) {
    Object.assign(izin, authUser.permissions.reports);
  }
  var userAktifNama = (authUser && authUser.name) || '—';

  var PER_HALAMAN = 10, MAKS_DIPROSES = 3, MAKS_PENERIMA = 20, MACET_MENIT = 15, JEDA_PROSES_MS = 1200;
  var ARSIP = new Map();

  function scopeLabel(s) { return (!s || s === 'all') ? 'Semua site' : s; }
  function hariIni() { return iso(new Date()); }
  function tambahHari(d, n) { return new Date(new Date(d).getTime() + n * 86400000); }
  function ukuran(b) { return b == null ? '—' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
  function statusOf(r, now) {
    now = now || new Date();
    return r.status === 'ready' && r.expires_at && new Date(r.expires_at) < now ? 'expired' : r.status;
  }
  var PINTASAN = [
    { label: 'Hari ini', hitung: function () { return [hariIni(), hariIni()]; } },
    { label: '7 hari terakhir', hitung: function () { return [iso(tambahHari(new Date(), -6)), hariIni()]; } },
    { label: '30 hari terakhir', hitung: function () { return [iso(tambahHari(new Date(), -29)), hariIni()]; } },
    { label: 'Bulan ini', hitung: function () { var n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), hariIni()]; } },
    { label: 'Bulan lalu', hitung: function () { var n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]; } },
  ];
  var MENU_PERAN = {
    'Super Admin': null,
    'NOC Operator': ['it', 'ticketing'],
    'Network Admin': ['it', 'ticketing', 'audit'],
    'Fleet Operator': ['fleet', 'ticketing'],
    'CFO Viewer': ['it', 'fleet'],
    'Viewer': ['it', 'fleet', 'ticketing'],
  };
  function alasanTolakPenerima(u, t) {
    if (!u) return 'tidak ditemukan';
    if (u.status && u.status !== 'active') return 'nonaktif';
    if (!u.email) return 'tanpa e-mail';
    var m = MENU_PERAN[u.role];
    if (m && t && m.indexOf(t.menu) === -1) return 'tidak punya akses ' + t.module;
    return null;
  }
  var STATUS_BADGE = {
    ready: h`<span class="badge badge-up">Siap</span>`,
    generating: h`<span class="badge badge-warn">Diproses</span>`,
    failed: h`<span class="badge badge-critical">Gagal</span>`,
    expired: h`<span class="badge badge-unknown">Kedaluwarsa</span>`,
  };
  var MONO = 'font-family:var(--font-mono);font-size:11px;color:var(--text-300)';
  var SELECT_STYLE = 'cursor:pointer';

  var st = {
    tab: 'history', reports: null, schedules: [], sites: [], users: [],
    err: null, modul: 'all', cari: '', cariAktif: '', sumber: 'all', statusF: 'all',
    halaman: 1, busy: false, downloadingId: null,
    modal: null, form: null, formErr: {}, hapus: null, menuId: null, sorot: null,
    toasts: [], disposed: false,
  };
  if (ctx.params && ctx.params._tab === 'schedule') st.tab = 'schedule';

  var timers = [];
  var modalHandle = null;
  var debounceTimer = null;

  function tpls() { return templatesUntuk(allowed); }
  function moduls() { return modulUntuk(allowed); }

  function toast(t) {
    var id = Math.random().toString(36).slice(2);
    st.toasts.push(Object.assign({ id: id }, t));
    var tm = setTimeout(function () {
      st.toasts = st.toasts.filter(function (y) { return y.id !== id; });
      if (!st.disposed) render();
    }, 7000);
    timers.push(tm);
    if (!st.disposed) render();
  }
  function audit(action, object_id, detail) {
    try {
      var p = API.AuditLogs.create(tenantId, { action: action, object_id: object_id, detail: detail, ts: new Date().toISOString(), actor_user: userAktifNama });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function load() {
    if (!tenantId || st.disposed) return Promise.resolve();
    return Promise.all([API.Reports.list(tenantId), API.ReportSchedules.list(tenantId), API.Sites.list(tenantId), API.Users.list(tenantId)])
      .then(async function (res) {
        var r = res[0], s = res[1], sitesL = res[2], u = res[3];
        var batas = Date.now() - MACET_MENIT * 60000;
        var macet = r.filter(function (x) { return x.status === 'generating' && x.requested_at && new Date(x.requested_at).getTime() < batas; });
        for (var i = 0; i < macet.length; i++) {
          await API.Reports.update(macet[i].id, { status: 'failed', error: 'Proses terhenti tanpa hasil' });
          Object.assign(macet[i], { status: 'failed', error: 'Proses terhenti tanpa hasil' });
        }
        if (st.disposed) return;
        st.reports = r; st.schedules = s; st.sites = sitesL; st.users = u;
        render();
      })
      .catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
  }

  function derived() {
    var rows = (st.reports || []).filter(function (r) { return bolehTemplate(allowed, templateById(r.template)); });
    var jadwalTerlihat = st.schedules.filter(function (s) { return bolehTemplate(allowed, templateById(s.template)); });
    function diModul(x) { return st.modul === 'all' || x.module === st.modul; }
    var q = st.cariAktif.trim().toLowerCase();
    var riwayat = rows.filter(diModul)
      .filter(function (r) { return st.sumber === 'all' || r.source === st.sumber; })
      .filter(function (r) { return st.statusF === 'all' || statusOf(r) === st.statusF; })
      .filter(function (r) {
        return !q || [r.code, r.name, r.template, r.period, r.created_by, r.schedule_code, scopeLabel(r.scope)]
          .some(function (v) { return String(v || '').toLowerCase().indexOf(q) !== -1; });
      })
      .slice().sort(function (a, b) {
        return ((b.status === 'generating') ? 1 : 0) - ((a.status === 'generating') ? 1 : 0)
          || String(b.generated_at || b.requested_at).localeCompare(String(a.generated_at || a.requested_at));
      });
    var jmlHalaman = Math.max(1, Math.ceil(riwayat.length / PER_HALAMAN));
    if (st.halaman > jmlHalaman) st.halaman = jmlHalaman;
    var tampil = riwayat.slice((st.halaman - 1) * PER_HALAMAN, st.halaman * PER_HALAMAN);
    var jadwal = jadwalTerlihat.filter(diModul);
    var rModul = rows.filter(diModul);
    var sebulan = Date.now() - 30 * 86400000;
    var kartu = {
      siap: rModul.filter(function (x) { return statusOf(x) === 'ready'; }).length,
      proses: rModul.filter(function (x) { return x.status === 'generating'; }).length,
      gagal: rModul.filter(function (x) { return x.status === 'failed' && new Date(x.generated_at || x.requested_at).getTime() >= sebulan; }).length,
      jadwal: jadwalTerlihat.filter(diModul).filter(function (s) { return s.active; }).length,
    };
    return { rows: rows, jadwalTerlihat: jadwalTerlihat, riwayat: riwayat, jmlHalaman: jmlHalaman, tampil: tampil, jadwal: jadwal, kartu: kartu, diModul: diModul };
  }

  function filterAktif() { return !!(st.cari || st.modul !== 'all' || st.sumber !== 'all' || st.statusF !== 'all'); }
  function resetFilter() { st.cari = ''; st.cariAktif = ''; st.modul = 'all'; st.sumber = 'all'; st.statusF = 'all'; st.halaman = 1; }

  function bawaanForm(t) {
    var n = new Date();
    return {
      templateId: t.id, scope: 'all',
      dari: iso(new Date(n.getFullYear(), n.getMonth(), 1)), sampai: hariIni(),
      format: t.formats[0],
      freq: t.periodeBawaan || 'Bulanan', jam: '04:00', hari: 'Senin', tanggal: '1',
      penerima: [],
    };
  }
  function tplSel() { return st.form ? templateById(st.form.templateId) : null; }

  function openModal(mode, preset) {
    var list = tpls();
    if (!list.length) return;
    st.formErr = {}; st.menuId = null;
    if (mode === 'edit' && preset) {
      st.form = {
        templateId: preset.template, scope: preset.scope || 'all', format: preset.format,
        freq: preset.freq, jam: preset.jam, hari: preset.hari || 'Senin', tanggal: preset.tanggal || '1',
        penerima: (preset.recipient_codes || []).slice(), dari: '', sampai: '',
      };
      st.modal = { mode: mode, schedule: preset };
    } else if (mode === 'generate' && preset) {
      var t = templateById(preset.template);
      var base = bawaanForm(t);
      st.form = Object.assign({}, base, { scope: preset.scope || 'all', format: preset.format, dari: preset.period_from || base.dari, sampai: preset.period_to || hariIni() });
      st.modal = { mode: mode };
    } else {
      st.form = bawaanForm(list[0]);
      st.modal = { mode: mode };
    }
    showModal();
  }
  function closeModal() {
    st.modal = null;
    if (modalHandle) { var hh = modalHandle; modalHandle = null; hh.close(); }
  }

  // control builders embed data-field; label htmlFor set via for attribute matching id we pass in control markup below.

  function modalBodyHtml() {
    var f = st.form, t = tplSel(), mode = st.modal.mode;
    if (!f || !t) return h``;
    var modList = moduls(), tplList = tpls();
    var belumDipilih = st.users.filter(function (u) { return f.penerima.indexOf(u.code) === -1; });
    function opt(v, cur, label) { return h`<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${label != null ? label : v}</option>`; }
    var tplGroups = modList.map(function (mod) {
      return h`<optgroup label="${mod}">${tplList.filter(function (x) { return x.module === mod; }).map(function (x) { return h`<option value="${x.id}"${f.templateId === x.id ? ' selected' : ''}>${x.name} · ${x.id}</option>`; })}</optgroup>`;
    });
    var siteOpts = [h`<option value="all"${f.scope === 'all' ? ' selected' : ''}>Semua site</option>`].concat(st.sites.map(function (s) { return h`<option value="${s.name}"${f.scope === s.name ? ' selected' : ''}>${s.name}</option>`; }));

    var leftField, rightField;
    if (t.lingkup !== false) {
      leftField = h`<div style="margin-bottom:14px"><label for="rep-scope" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Lingkup</label><select id="rep-scope" data-field="scope" class="select w-full" style="${SELECT_STYLE}">${siteOpts}</select></div>`;
    } else { leftField = ''; }
    if (mode === 'generate' && t.jenis === 'periode') {
      var hintTxt = t.maxHari < 366 ? 'Maksimal ' + t.maxHari + ' hari.' : null;
      rightField = h`<div style="margin-bottom:14px"><label for="rep-dari" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Rentang tanggal</label><div style="display:flex;align-items:center;gap:6px"><input id="rep-dari" data-field="dari" class="input" type="date" aria-label="Tanggal mulai" style="padding:7px 8px" max="${hariIni()}" value="${f.dari}"><span style="font-size:11px;color:var(--text-300)">s/d</span><input id="rep-sampai" data-field="sampai" class="input" type="date" aria-label="Tanggal akhir" style="padding:7px 8px" max="${hariIni()}" value="${f.sampai}"></div>${st.formErr.tanggal ? h`<div style="font-size:10.5px;color:var(--down);margin-top:4px">${st.formErr.tanggal}</div>` : hintTxt ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${hintTxt}</div>` : ''}</div>`;
    } else {
      var hint2 = t.jenis === 'posisi'
        ? 'Laporan ini memotret kondisi saat berkas dibuat, jadi tidak memakai rentang tanggal.'
        : 'Ditentukan saat jadwal jalan — tiap kali jalan memakai periode lengkap terakhir.';
      var val2 = mode === 'generate' ? 'Posisi data saat laporan dibuat' : periodeJadwalTeks(f.freq, t.jenis);
      rightField = h`<div style="margin-bottom:14px"><label for="rep-periode" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Periode laporan</label><input id="rep-periode" class="input" style="opacity:.6" readonly value="${val2}"><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${hint2}</div></div>`;
    }
    var pintasan = (mode === 'generate' && t.jenis === 'periode')
      ? h`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:-6px;margin-bottom:12px">${PINTASAN.map(function (p) { return h`<button type="button" class="btn-sm-ghost" style="font-size:10.5px" data-action="rep-pintasan" data-label="${p.label}">${p.label}</button>`; })}</div>` : '';

    var formatField = h`<div style="margin-bottom:14px"><label for="rep-format" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Format</label><select id="rep-format" data-field="format" class="select w-full" style="${SELECT_STYLE}">${t.formats.map(function (x) { return opt(x, f.format); })}</select></div>`;
    var freqField = mode !== 'generate'
      ? h`<div style="margin-bottom:14px"><label for="rep-freq" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Frekuensi</label><select id="rep-freq" data-field="freq" class="select w-full" style="${SELECT_STYLE}">${FREKUENSI.map(function (x) { return opt(x, f.freq); })}</select></div>` : '';

    var lanjutan = '';
    if (mode !== 'generate') {
      var dayField = f.freq === 'Mingguan'
        ? h`<div style="margin-bottom:14px"><label for="rep-hari" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Hari</label><select id="rep-hari" data-field="hari" class="select w-full" style="${SELECT_STYLE}">${HARI.map(function (x) { return opt(x, f.hari); })}</select></div>` : '';
      var tglField = f.freq === 'Bulanan'
        ? h`<div style="margin-bottom:14px"><label for="rep-tanggal" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Tanggal</label><select id="rep-tanggal" data-field="tanggal" class="select w-full" style="${SELECT_STYLE}">${TANGGAL.map(function (x) { return opt(x, f.tanggal); })}</select><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">1–28 atau hari terakhir — tanggal 29–31 tidak ada di semua bulan</div></div>` : '';
      var jamField = h`<div style="margin-bottom:14px"><label for="rep-jam" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Jam (WIB)</label><select id="rep-jam" data-field="jam" class="select w-full" style="${SELECT_STYLE}">${JAM.map(function (x) { return opt(x, f.jam); })}</select></div>`;
      var nextTxt = '';
      try { nextTxt = fmtDateTime(jalanBerikutnya(f).toISOString()); } catch (e) { nextTxt = '—'; }
      var chips = f.penerima.length > 0 ? h`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${f.penerima.map(function (code) {
        var u = st.users.find(function (x) { return x.code === code; });
        var tolak = alasanTolakPenerima(u, t);
        var nm = u ? u.name : code;
        return h`<span title="${tolak ? 'Akan dilewati: ' + tolak : (u ? u.email : code)}" style="display:inline-flex;align-items:center;gap:6px;font-size:11px;padding:3px 9px;border-radius:12px;background:${tolak ? 'transparent' : 'var(--cyan-dim)'};border:1px ${tolak ? 'dashed var(--warn)' : 'solid rgba(30,58,186,.25)'};color:${tolak ? 'var(--text-300)' : 'var(--text-100)'}">${nm}${tolak ? ' · ' + tolak : ''}<button type="button" data-action="rep-lepas" data-code="${code}" aria-label="Lepas ${nm}" style="background:none;border:none;padding:0;cursor:pointer;display:flex;color:var(--text-300)">${icon('X', 10)}</button></span>`;
      })}</div>` : '';
      var pickOpts = [h`<option value="">${belumDipilih.length ? '— tambah penerima —' : '— semua pengguna sudah dipilih —'}</option>`].concat(belumDipilih.map(function (u) {
        var tolak = alasanTolakPenerima(u, t);
        var dis = (!!tolak || f.penerima.length >= MAKS_PENERIMA) ? ' disabled' : '';
        return h`<option value="${u.code}"${dis}>${u.name} · ${u.role} · ${u.email}${tolak ? ' (' + tolak + ')' : ''}</option>`;
      }));
      lanjutan = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${dayField}${tglField}${jamField}</div>
        <div style="font-size:10.5px;color:var(--cyan);margin-bottom:12px;font-family:var(--font-mono)">Jadwal: ${jadwalLabel(f)} · berikutnya ${nextTxt}</div>
        <div style="margin-bottom:14px"><label for="penerima-pick" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Penerima <span style="opacity:.7">— pilih pengguna, e-mail ikut otomatis</span></label><select class="select w-full" id="penerima-pick" data-field="penerima" style="${SELECT_STYLE}">${pickOpts}</select>${chips}
        ${st.formErr.penerima ? h`<div style="font-size:10.5px;color:var(--down);margin-top:6px">${st.formErr.penerima}</div>` : h`<div style="font-size:10.5px;color:var(--text-300);margin-top:6px">E-mail diambil dari data pengguna. Pengguna nonaktif atau tanpa akses ke modul ini tidak bisa dipilih.</div>`}</div>`;
    }

    return h`<div>
      <div style="margin-bottom:14px"><label for="rep-template" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Laporan</label><select id="rep-template" data-field="templateId" class="select w-full" style="${SELECT_STYLE};opacity:${mode === 'edit' ? '.6' : '1'}"${mode === 'edit' ? ' disabled' : ''}>${tplGroups}</select><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${t.audience} · ${t.ringkas}</div></div>
      ${mode === 'edit' ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:-8px;margin-bottom:12px">Laporan tidak bisa diganti. Untuk laporan lain, buat jadwal baru.</div>` : ''}
      <div style="display:grid;grid-template-columns:${t.lingkup === false ? '1fr' : '1fr 1fr'};gap:14px">${leftField}${rightField}</div>
      ${pintasan}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${formatField}${freqField}</div>
      ${lanjutan}
      ${st.formErr.umum ? h`<div style="font-size:11px;color:var(--down)">${st.formErr.umum}</div>` : ''}
    </div>`;
  }

  function modalFooterHtml() {
    var mode = st.modal ? st.modal.mode : 'generate';
    return h`<button type="button" class="btn-sm-outline" data-va3-action="rep-cancel"${st.busy ? ' disabled' : ''}>Batal</button><button type="button" class="btn-sm-primary" data-va3-action="rep-submit"${st.busy ? ' disabled' : ''} style="min-width:120px;justify-content:center">${st.busy ? 'Menyimpan…' : mode === 'generate' ? 'Buat Laporan' : 'Simpan Jadwal'}</button>`;
  }

  function refreshModal() {
    if (!modalHandle) return;
    modalHandle.setBody(modalBodyHtml());
    if (modalHandle.setFooter) modalHandle.setFooter(modalFooterHtml());
  }

  function showModal() {
    var mode = st.modal.mode;
    var title = mode === 'generate' ? 'Buat Laporan' : mode === 'edit' ? 'Ubah Jadwal ' + st.modal.schedule.code : 'Jadwalkan Laporan';
    var t = tplSel();
    var sub = (mode === 'generate'
      ? 'Laporan dibuat di latar belakang. Anda akan diberi tahu saat siap diunduh.'
      : 'Laporan dibuat otomatis sesuai jadwal, lalu penerima mendapat e-mail berisi tautan.') + ' Sumber: ' + (t ? t.source : '') + '.';
    modalHandle = App.ui.modal.open({
      title: title, sub: sub, width: 540,
      body: modalBodyHtml(), footer: modalFooterHtml(),
      onAction: function (act) {
        if (act === 'rep-cancel') { if (!st.busy) closeModal(); }
        else if (act === 'rep-submit') { submit(); }
      },
      onClose: function () { modalHandle = null; st.modal = null; },
    });
    var dlg = modalHandle.el;
    dlg.addEventListener('change', onModalChange);
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-action="rep-pintasan"],[data-action="rep-lepas"]') : null;
      if (!b) return;
      var act = b.getAttribute('data-action');
      if (act === 'rep-pintasan') {
        var p = PINTASAN.find(function (x) { return x.label === b.getAttribute('data-label'); });
        if (p) { var ab = p.hitung(); st.form.dari = ab[0]; st.form.sampai = ab[1]; refreshModal(); }
      } else if (act === 'rep-lepas') {
        var code = b.getAttribute('data-code');
        st.form.penerima = st.form.penerima.filter(function (x) { return x !== code; });
        refreshModal();
      }
    });
  }

  function gantiTemplate(id) {
    var t = templateById(id);
    if (!t || !st.form) return;
    var f = st.form;
    f.templateId = t.id;
    f.format = t.formats.indexOf(f.format) !== -1 ? f.format : t.formats[0];
    if (t.lingkup === false) f.scope = 'all';
    f.penerima = f.penerima.filter(function (c) {
      var u = st.users.find(function (x) { return x.code === c; });
      return !alasanTolakPenerima(u, t);
    });
    st.formErr = {};
  }
  function onModalChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute) return;
    var field = c.getAttribute('data-field');
    if (!field || !st.form) return;
    if (field === 'templateId') { gantiTemplate(c.value); refreshModal(); return; }
    if (field === 'penerima') {
      if (c.value) {
        if (st.form.penerima.indexOf(c.value) === -1) st.form.penerima.push(c.value);
        refreshModal();
      }
      return;
    }
    st.form[field] = c.value;
    // Freq affects following fields + next-run line.
    if (field === 'freq' || field === 'hari' || field === 'tanggal' || field === 'jam') refreshModal();
  }

  async function buatBerkas(opts) {
    var t = opts.t, scope = opts.scope, dari = opts.dari, sampai = opts.sampai, format = opts.format;
    var source = opts.source || 'manual', schedule = opts.schedule || null, retryOf = opts.retryOf || null;
    var punyaSaya = (st.reports || []).filter(function (r) { return r.status === 'generating' && r.created_by === userAktifNama && r.source === 'manual'; });
    if (source === 'manual' && punyaSaya.length >= MAKS_DIPROSES) {
      toast({ jenis: 'gagal', teks: 'Anda masih punya ' + MAKS_DIPROSES + ' laporan yang sedang dibuat. Tunggu salah satunya selesai.' });
      return null;
    }
    var code = await API.nextCode(tenantId, 'reports', 'RPT', 4);
    var posisi = t.jenis === 'posisi';
    var now = new Date();
    var base = {
      code: code, template: t.id, template_version: VERSI_TEMPLATE, name: t.name, module: t.module,
      period_kind: posisi ? 'position' : 'range',
      period_from: posisi ? null : dari, period_to: posisi ? null : sampai,
      period: posisi ? '—' : labelRentang(dari, sampai),
      scope: t.lingkup === false ? null : scope, format: format,
      status: 'generating', error: null, row_count: null, size_bytes: null,
      source: source, schedule_code: schedule ? schedule.code : null, retry_of: retryOf,
      created_by: source === 'schedule' ? 'system' : userAktifNama,
      requested_at: now.toISOString(), generated_at: null, expires_at: null, as_of: null,
    };
    var created = await API.Reports.create(tenantId, base);
    var row = Object.assign({}, base, created || {});
    await load();
    audit(retryOf ? 'report.retry' : 'report.generate', code, t.id + ' · ' + scopeLabel(scope) + ' · ' + (posisi ? 'posisi' : base.period) + (schedule ? ' · jadwal ' + schedule.code : ''));
    await new Promise(function (res) { var tm = setTimeout(res, JEDA_PROSES_MS); timers.push(tm); });
    var asOf = new Date();
    var patch;
    try {
      var data = await ambilBaris(t, { tenantId: tenantId, scope: t.lingkup === false ? 'all' : scope, dari: dari, sampai: sampai, asOf: asOf, allowed: allowed });
      var selesai = new Date();
      var rec = Object.assign({}, row, { status: 'ready', row_count: data.length, as_of: asOf.toISOString(), period: posisi ? labelPosisi(asOf) : base.period, generated_at: selesai.toISOString() });
      var blob = tulisBerkas(t, rec, data, { tenantName: tenantName, label: rec.period });
      ARSIP.set(tenantId + ':' + code, { rows: data, rec: rec });
      patch = { status: 'ready', row_count: data.length, size_bytes: blob.size, as_of: rec.as_of, period: rec.period, generated_at: rec.generated_at, expires_at: tambahHari(selesai, RETENSI_HARI).toISOString() };
    } catch (e) {
      patch = { status: 'failed', error: e.message || 'Pembuatan gagal', generated_at: new Date().toISOString() };
    }
    if (row.id) await API.Reports.update(row.id, patch);
    if (schedule) {
      var gagal = patch.status === 'failed';
      await API.ReportSchedules.update(schedule.id, { last_run: new Date().toISOString(), last_status: patch.status, last_report_code: code, consecutive_failures: gagal ? (schedule.consecutive_failures || 0) + 1 : 0 });
    }
    if (st.disposed) return null;
    await load();
    var final = Object.assign({}, row, patch);
    if (patch.status === 'ready') {
      toast({ jenis: 'ok', teks: code + ' ' + t.name + ' siap' + (patch.row_count === 0 ? ' · 0 baris' : '') + '.', aksi: { label: 'Unduh', type: 'unduh', code: code, report: final } });
    } else {
      toast({ jenis: 'gagal', teks: code + ' gagal dibuat.', aksi: { label: 'Lihat', type: 'lihat', code: code } });
    }
    return final;
  }

  async function unduh(r) {
    var t = templateById(r.template);
    if (!t || st.downloadingId) return;
    st.downloadingId = r.code; render();
    try {
      var kunci = tenantId + ':' + r.code;
      var arsip = ARSIP.get(kunci);
      if (!arsip) {
        var asOf = r.as_of ? new Date(r.as_of) : new Date();
        var data = await ambilBaris(t, { tenantId: tenantId, scope: r.scope || 'all', dari: r.period_from, sampai: r.period_to, asOf: asOf, allowed: allowed });
        arsip = { rows: data, rec: r };
        ARSIP.set(kunci, arsip);
      }
      var rec = Object.assign({}, arsip.rec, r, { row_count: arsip.rows.length });
      unduhBlob(tulisBerkas(t, rec, arsip.rows, { tenantName: tenantName, label: r.period }), namaBerkas(rec));
      audit('report.download', r.code, t.id + ' · ' + r.format);
    } catch (e) { st.err = e.message; } finally { st.downloadingId = null; if (!st.disposed) render(); }
  }
  async function cobaLagi(r) {
    var t = templateById(r.template);
    if (!t) return;
    try { await buatBerkas({ t: t, scope: r.scope || 'all', dari: r.period_from, sampai: r.period_to, format: r.format, retryOf: r.code }); }
    catch (e) { st.err = e.message; render(); }
  }

  async function submit() {
    if (st.busy || !st.modal || !st.form || !tplSel()) return;
    var t = tplSel(), mode = st.modal.mode, f = st.form, e = {};
    if (mode === 'generate' && t.jenis === 'periode') {
      if (!f.dari || !f.sampai) e.tanggal = 'Tanggal mulai dan akhir wajib diisi';
      else if (f.dari > f.sampai) e.tanggal = 'Tanggal mulai melewati tanggal akhir';
      else if (f.sampai > hariIni()) e.tanggal = 'Tanggal akhir melewati hari ini. Datanya belum ada.';
      else if ((new Date(f.sampai) - new Date(f.dari)) / 86400000 + 1 > t.maxHari)
        e.tanggal = 'Rentang maksimal ' + t.maxHari + ' hari untuk laporan ini. Pecah menjadi beberapa laporan.';
    }
    if (mode !== 'generate') {
      if (!f.penerima.length) e.penerima = 'Pilih minimal satu penerima. Jadwal tanpa penerima tidak mengirim apa pun.';
      else if (f.penerima.length > MAKS_PENERIMA) e.penerima = 'Maksimal ' + MAKS_PENERIMA + ' penerima per jadwal.';
      var kembar = st.schedules.find(function (s) {
        return s.id !== (st.modal.schedule && st.modal.schedule.id) && s.template === t.id
          && (s.scope || 'all') === f.scope && s.format === f.format && s.freq === f.freq && s.jam === f.jam
          && (f.freq !== 'Mingguan' || s.hari === f.hari) && (f.freq !== 'Bulanan' || s.tanggal === f.tanggal);
      });
      if (kembar) e.umum = 'Jadwal yang sama sudah ada: ' + kembar.code + '.';
    }
    st.formErr = e;
    if (Object.keys(e).length) { refreshModal(); return; }

    if (mode === 'generate') {
      var snap = { t: t, scope: f.scope, dari: f.dari, sampai: f.sampai, format: f.format };
      closeModal();
      toast({ jenis: 'info', teks: 'Laporan sedang dibuat. Anda akan diberi tahu saat siap.' });
      st.tab = 'history'; render();
      try { await buatBerkas(snap); } catch (ex) { st.err = ex.message; render(); }
      return;
    }
    st.busy = true; refreshModal();
    try {
      var isi = {
        scope: t.lingkup === false ? null : f.scope, format: f.format,
        freq: f.freq, jam: f.jam,
        hari: f.freq === 'Mingguan' ? f.hari : null,
        tanggal: f.freq === 'Bulanan' ? f.tanggal : null,
        frequency: jadwalLabel(f),
        recipient_codes: f.penerima.slice(),
        next_run: jalanBerikutnya(f).toISOString(),
      };
      if (mode === 'edit') {
        await API.ReportSchedules.update(st.modal.schedule.id, isi);
        audit('schedule.update', st.modal.schedule.code, jadwalLabel(f) + ' · ' + f.penerima.length + ' penerima');
      } else {
        var code2 = await API.nextCode(tenantId, 'report_schedules', 'SCH');
        var owner = st.users.find(function (u) { return u.name === userAktifNama; });
        await API.ReportSchedules.create(tenantId, Object.assign({
          code: code2, template: t.id, name: t.name, module: t.module,
          owner_code: owner ? owner.code : null, owner_name: userAktifNama,
          active: true, paused_reason: null, consecutive_failures: 0,
          last_run: null, last_status: null, last_report_code: null,
        }, isi));
        audit('schedule.create', code2, t.id + ' · ' + jadwalLabel(f));
      }
      closeModal();
      toast({ jenis: 'ok', teks: mode === 'edit' ? 'Jadwal diperbarui.' : 'Jadwal tersimpan dan aktif.' });
      st.tab = 'schedule';
      load();
    } catch (ex) { st.err = ex.message; } finally { st.busy = false; if (!st.disposed) render(); }
  }

  function ditunda(s) { var t = templateById(s.template); return !!(t && t.aktif === false); }
  async function toggleSchedule(s) {
    if (ditunda(s) || !izin.edit) return;
    var aktif = !s.active;
    try {
      await API.ReportSchedules.update(s.id, aktif
        ? { active: true, paused_reason: null, consecutive_failures: 0, next_run: jalanBerikutnya(s).toISOString() }
        : { active: false });
      audit('schedule.toggle', s.code, aktif ? 'diaktifkan' : 'dinonaktifkan');
      load();
    } catch (e) { st.err = e.message; render(); }
  }
  async function runSchedule(s) {
    var t = templateById(s.template);
    st.menuId = null;
    if (!t || ditunda(s)) return;
    var rng = rentangJadwal(s.freq);
    toast({ jenis: 'info', teks: s.code + ' dijalankan. Hasilnya masuk tab Riwayat; e-mail tidak dikirim.' });
    try { await buatBerkas({ t: t, scope: s.scope || 'all', dari: rng.dari, sampai: rng.sampai, format: s.format, source: 'schedule', schedule: s }); }
    catch (e) { st.err = e.message; render(); }
  }
  async function hapusJadwal(s) {
    st.busy = true;
    try {
      await API.ReportSchedules.remove(s.id);
      audit('schedule.delete', s.code, s.name);
      toast({ jenis: 'ok', teks: 'Jadwal ' + s.code + ' dihapus. Berkasnya tetap ada di Riwayat.' });
      load();
    } catch (e) { st.err = e.message; } finally { st.busy = false; if (!st.disposed) render(); }
  }
  function lihatRiwayatJadwal(s) { st.tab = 'history'; resetFilter(); st.cari = s.code; st.cariAktif = s.code; render(); }

  function exportList(d) {
    var rows = d.riwayat.map(function (r) {
      return Object.assign({}, r, {
        scope: scopeLabel(r.scope),
        status: { ready: 'Siap', generating: 'Diproses', failed: 'Gagal', expired: 'Kedaluwarsa' }[statusOf(r)],
        sumber: r.source === 'schedule' ? r.schedule_code : 'Manual',
        size: ukuran(r.size_bytes),
        dibuat: r.generated_at ? fmtDateTime(r.generated_at) : '',
      });
    });
    CSV.downloadCSV('riwayat_laporan', rows, [
      { key: 'code', label: 'ID' }, { key: 'name', label: 'Laporan' }, { key: 'template', label: 'Kode' },
      { key: 'module', label: 'Modul' }, { key: 'scope', label: 'Lingkup' }, { key: 'period', label: 'Periode' },
      { key: 'format', label: 'Format' }, { key: 'row_count', label: 'Baris' }, { key: 'size', label: 'Ukuran' },
      { key: 'sumber', label: 'Sumber' }, { key: 'created_by', label: 'Oleh' }, { key: 'dibuat', label: 'Dibuat' },
      { key: 'status', label: 'Status' }, { key: 'error', label: 'Alasan Gagal' },
    ]);
  }

  function findReport(code) {
    var r = (st.reports || []).find(function (x) { return x.code === code; });
    return r || null;
  }
  function findSchedule(id) {
    return st.schedules.find(function (x) { return String(x.id) === String(id); }) || null;
  }

  function render() {
    if (st.disposed) return;
    var list = tpls();
    if (!list.length) {
      el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Reports</h1></div><div class="card p-[15px] gap-0" style="font-size:12.5px;color:var(--text-300)">Tidak ada laporan yang tersedia untuk lisensi dan akses Anda.</div></div>`);
      return;
    }
    var d = derived();
    var kartu = d.kartu;
    var modList = moduls();
    var aktif = filterAktif();

    var kpiDefs = [
      { label: 'Laporan Siap', val: kartu.siap, sub: 'Siap diunduh', color: 'var(--up)', cls: 'c-up', ic: 'CheckCircle2', klik: false },
      { label: 'Sedang Diproses', val: kartu.proses, sub: 'Dalam antrean atau sedang dibuat', color: 'var(--warn)', cls: 'c-warn', ic: 'Loader2', klik: false },
      { label: 'Gagal', val: kartu.gagal, sub: '30 hari terakhir · perlu ditinjau', color: kartu.gagal ? 'var(--down)' : 'var(--text-100)', cls: 'c-down', ic: 'AlertTriangle', klik: true },
      { label: 'Jadwal Aktif', val: kartu.jadwal, sub: 'Akan dijalankan', color: 'var(--cyan)', cls: 'c-cyan', ic: 'Calendar', klik: false },
    ];

    var historyTable = '';
    if (st.tab === 'history') {
      var bodyRows = '';
      if (st.reports === null) {
        bodyRows = h`<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
      } else if (d.riwayat.length === 0) {
        bodyRows = d.rows.length
          ? h`<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada laporan yang cocok dengan filter ini. <button type="button" class="btn-sm-ghost" data-action="rep-reset">Reset</button></td></tr>`
          : h`<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Belum ada laporan yang dibuat. Klik <b>Buat Laporan</b> untuk membuat yang pertama.</td></tr>`;
      } else {
        bodyRows = d.tampil.map(function (r) {
          var stt = statusOf(r);
          var siap = stt === 'ready';
          var action = '';
          if (siap && izin.export) action = h`<button type="button" class="btn-sm-outline" data-action="rep-unduh" data-code="${r.code}"${st.downloadingId === r.code ? ' disabled' : ''}>${icon('Download', 11)} ${st.downloadingId === r.code ? 'Menyiapkan…' : 'Unduh'}</button>`;
          else if (stt === 'failed' && izin.export) action = h`<button type="button" class="btn-sm-outline" data-action="rep-coba" data-code="${r.code}">${icon('RefreshCw', 11)} Coba Lagi</button>`;
          else if (stt === 'expired' && izin.export) action = h`<button type="button" class="btn-sm-outline" data-action="rep-buat-ulang" data-code="${r.code}" title="Berkas dihapus setelah ${RETENSI_HARI} hari. Buat ulang dengan parameter yang sama.">${icon('RotateCcw', 11)} Buat Ulang</button>`;
          else if (stt === 'generating') action = h`<span style="font-size:11px;color:var(--text-300);white-space:nowrap"><span style="display:inline-flex;vertical-align:middle;margin-right:4px;animation:spin 1.2s linear infinite">${icon('RefreshCw', 11)}</span> Memproses…</span>`;
          return h`<tr${st.sorot === r.code ? ' style="background:var(--cyan-dim)"' : ''}>
            <td style="white-space:nowrap"><span style="${MONO}">${r.code}</span></td>
            <td style="min-width:210px"><span style="font-weight:500;color:var(--text-100)">${r.name}</span><span style="${MONO};font-size:9.5px;margin-left:6px">${r.template}</span>
            ${r.retry_of ? h`<div style="${MONO};font-size:9.5px;margin-top:2px">coba ulang ${r.retry_of}</div>` : ''}
            ${stt === 'failed' && r.error ? h`<div style="font-size:10.5px;color:var(--down);margin-top:2px;line-height:1.45;max-width:300px">${r.error}</div>` : ''}</td>
            <td><span class="badge badge-cyan">${r.module}</span></td>
            <td style="font-size:12px;color:var(--text-200)">${r.scope == null ? '—' : scopeLabel(r.scope)}</td>
            <td style="font-family:var(--font-mono);font-size:11.5px;white-space:nowrap">${r.status === 'generating' && r.period_kind === 'position' ? 'Posisi saat selesai' : r.period}</td>
            <td><span style="font-family:var(--font-mono);font-size:11px;background:var(--bg-overlay);padding:2px 6px;border-radius:4px">${r.format}</span></td>
            <td style="${MONO}">${siap || stt === 'expired' ? (r.row_count != null ? r.row_count : 0).toLocaleString('id-ID') : '—'}</td>
            <td style="${MONO}">${siap ? ukuran(r.size_bytes) : '—'}</td>
            <td style="font-size:11.5px">${r.source === 'schedule' ? h`<span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${r.schedule_code}</span>` : h`<span style="color:var(--text-200)">Manual</span>`}<div style="font-size:10.5px;color:var(--text-300)">${r.created_by || ''}</div></td>
            <td style="${MONO};white-space:nowrap">${r.generated_at ? fmtDateTime(r.generated_at) : r.requested_at ? fmtDateTime(r.requested_at) : '—'}</td>
            <td>${STATUS_BADGE[stt] || stt}</td>
            <td>${action}</td></tr>`;
        });
      }
      var pager = '';
      if (d.jmlHalaman > 1) {
        var pages = [];
        for (var n = 1; n <= d.jmlHalaman; n++) pages.push(h`<button type="button" class="${n === st.halaman ? 'btn-sm-primary' : 'btn-sm-ghost'}" data-action="rep-halaman" data-page="${n}">${n}</button>`);
        pager = h`<div style="display:flex;justify-content:center;align-items:center;gap:6px;padding:10px 0;border-top:1px solid var(--border-dim)"><button type="button" class="btn-sm-ghost" data-action="rep-prev"${st.halaman === 1 ? ' disabled' : ''}>Prev</button>${pages}<button type="button" class="btn-sm-ghost" data-action="rep-next"${st.halaman === d.jmlHalaman ? ' disabled' : ''}>Next</button></div>`;
      }
      historyTable = h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden"><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>ID</th><th>Nama Laporan</th><th>Modul</th><th>Lingkup</th><th>Periode</th><th>Format</th><th>Baris</th><th>Ukuran</th><th>Sumber</th><th>Dibuat</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${bodyRows}</tbody></table></div></div>${pager}</div>`;
    }

    var scheduleTable = '';
    if (st.tab === 'schedule') {
      var sRows = d.jadwal.length === 0
        ? h`<tr><td colspan="11" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Belum ada jadwal. Klik <b>Jadwalkan Laporan</b> di kanan atas.</td></tr>`
        : d.jadwal.map(function (s) {
          var t = templateById(s.template);
          var tunda = ditunda(s);
          var pen = (s.recipient_codes || []).map(function (c) { var u = st.users.find(function (x) { return x.code === c; }); return u || { code: c, name: c }; });
          var dilewati = tunda ? [] : pen.filter(function (u) { return alasanTolakPenerima(u, t); });
          var nama = pen.map(function (u) { return u.name; });
          var warnHtml = '';
          if (tunda || s.paused_reason || dilewati.length > 0) {
            warnHtml = h`<div style="font-size:10.5px;color:var(--warn);margin-top:3px;line-height:1.45;max-width:280px;display:flex;gap:4px"><span style="flex-shrink:0;margin-top:2px;display:inline-flex">${icon('AlertTriangle', 11)}</span><span>${tunda ? 'Laporan ini ditunda dan tidak dapat dijalankan' : s.paused_reason ? s.paused_reason : dilewati.length + ' penerima tidak lagi aktif atau tidak punya akses'}</span></div>`;
          }
          var titlePen = pen.map(function (u) { var al = alasanTolakPenerima(u, t); return u.name + (u.email ? ' <' + u.email + '>' : '') + (al ? ' — ' + al : ''); }).join('\n');
          var lastHtml = s.last_run
            ? h`<button type="button" data-action="rep-lihat-jadwal" data-id="${s.id}" title="Lihat berkas jadwal ini di Riwayat" style="background:none;border:none;padding:0;cursor:pointer;font:inherit;color:inherit;text-align:left">${fmtDateTime(s.last_run)}<span style="margin-left:4px;color:${s.last_status === 'failed' ? 'var(--down)' : 'var(--up)'}">· ${s.last_status === 'failed' ? 'Gagal' : 'Siap'}</span></button>`
            : 'belum pernah';
          var nextHtml = 'nonaktif';
          if (s.active && !tunda) { try { nextHtml = fmtDateTime(jalanBerikutnya(s).toISOString()); } catch (e) { nextHtml = 'nonaktif'; } }
          var menuHtml = '';
          if (st.menuId && String(st.menuId.id) === String(s.id)) {
            var items = [];
            if (izin.create) items.push(h`<button type="button" role="menuitem" data-action="rep-run" data-id="${s.id}"${tunda ? ' disabled' : ''} style="display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;background:none;border:none;border-radius:6px;cursor:${tunda ? 'not-allowed' : 'pointer'};font-size:12px;text-align:left;color:${tunda ? 'var(--text-300)' : 'var(--text-100)'}">${icon('Play', 12)} Jalankan Sekarang</button>`);
            if (izin.edit) items.push(h`<button type="button" role="menuitem" data-action="rep-edit" data-id="${s.id}"${tunda ? ' disabled' : ''} style="display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;background:none;border:none;border-radius:6px;cursor:${tunda ? 'not-allowed' : 'pointer'};font-size:12px;text-align:left;color:${tunda ? 'var(--text-300)' : 'var(--text-100)'}">${icon('Pencil', 12)} Ubah</button>`);
            if (izin.delete) items.push(h`<button type="button" role="menuitem" data-action="rep-hapus-menu" data-id="${s.id}" style="display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;background:none;border:none;border-radius:6px;cursor:pointer;font-size:12px;text-align:left;color:var(--down)">${icon('Trash2', 12)} Hapus</button>`);
            var posStyle = 'position:fixed;right:' + st.menuId.right + 'px;z-index:41;min-width:170px;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:8px;box-shadow:0 12px 32px rgba(0,0,0,.25);padding:4px;' + (st.menuId.bottom != null ? 'bottom:' + st.menuId.bottom + 'px;' : 'top:' + st.menuId.top + 'px;');
            menuHtml = h`<div style="position:fixed;inset:0;z-index:40" data-action="rep-menu-close"></div><div role="menu" style="${posStyle}">${items}</div>`;
          }
          return h`<tr style="opacity:${s.active ? '1' : '.6'}">
            <td style="white-space:nowrap"><span style="${MONO}">${s.code}</span></td>
            <td style="min-width:200px"><span style="font-weight:500;color:var(--text-100)">${s.name}</span><span style="${MONO};font-size:9.5px;margin-left:6px">${s.template}</span>${warnHtml}</td>
            <td><span class="badge badge-cyan">${s.module}</span></td>
            <td style="font-size:12px;white-space:nowrap">${jadwalLabel(s)}</td>
            <td style="font-size:12px;color:var(--text-200)">${t && t.lingkup === false ? '—' : scopeLabel(s.scope)}</td>
            <td><span style="font-family:var(--font-mono);font-size:11px;background:var(--bg-overlay);padding:2px 6px;border-radius:4px">${s.format}</span></td>
            <td style="font-size:11.5px;color:var(--text-200);max-width:200px;line-height:1.45" title="${titlePen}">${nama.slice(0, 2).join(', ')}${nama.length > 2 ? ' +' + (nama.length - 2) + ' lainnya' : ''}</td>
            <td style="${MONO};white-space:nowrap">${lastHtml}</td>
            <td style="${MONO};white-space:nowrap">${nextHtml}</td>
            <td><button type="button" class="badge ${s.active ? 'badge-up' : 'badge-unknown'}" data-action="rep-toggle" data-id="${s.id}"${(tunda || !izin.edit) ? ' disabled' : ''} style="cursor:${(tunda || !izin.edit) ? 'not-allowed' : 'pointer'};border:none;font:inherit" title="${tunda ? 'Laporan ditunda — jadwal terkunci' : s.active ? 'Klik untuk menonaktifkan' : 'Klik untuk mengaktifkan'}">${s.active ? 'Aktif' : 'Nonaktif'}</button></td>
            <td><button type="button" class="btn-sm-ghost" data-action="rep-menu" data-id="${s.id}" aria-label="Aksi ${s.code}" aria-haspopup="menu" aria-expanded="${st.menuId && String(st.menuId.id) === String(s.id) ? 'true' : 'false'}">${icon('MoreVertical', 13)}</button>${menuHtml}</td></tr>`;
        });
      scheduleTable = h`<div class="card p-[15px] gap-0" style="padding:0"><div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Jadwal Laporan</span><div style="font-size:10.5px;color:var(--text-300);margin-top:2px;line-height:1.55">Jadwal adalah definisi, bukan berkas. Setiap kali jalan, hasilnya masuk tab Riwayat dengan kode jadwalnya, dan penerima mendapat e-mail berisi tautan. Jadwal yang gagal 3 kali berturut-turut dihentikan otomatis.</div></div><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th>Kode</th><th>Laporan</th><th>Modul</th><th>Jadwal</th><th>Lingkup</th><th>Format</th><th>Penerima</th><th>Terakhir Jalan</th><th>Berikutnya</th><th>Aktif</th><th>Aksi</th></tr></thead><tbody>${sRows}</tbody></table></div></div></div>`;
    }

    var toastHtml = st.toasts.length ? h`<div aria-live="polite" style="position:fixed;right:20px;bottom:20px;z-index:100;display:flex;flex-direction:column;gap:8px">${st.toasts.map(function (t) {
      var ic = t.jenis === 'gagal' ? h`<span style="color:var(--down);flex-shrink:0">${icon('AlertTriangle', 14)}</span>` : t.jenis === 'ok' ? h`<span style="color:var(--up);flex-shrink:0">${icon('CheckCircle2', 14)}</span>` : h`<span style="color:var(--cyan);flex-shrink:0">${icon('Loader2', 14)}</span>`;
      var aksiBtn = t.aksi ? h`<button type="button" class="btn-sm-outline" data-action="rep-toast-aksi" data-tid="${t.id}">${t.aksi.label}</button>` : '';
      return h`<div role="status" style="display:flex;align-items:center;gap:10px;background:var(--bg-elevated);min-width:280px;max-width:420px;border:1px solid ${t.jenis === 'gagal' ? 'var(--down)' : t.jenis === 'ok' ? 'var(--up)' : 'var(--border-base)'};border-radius:8px;padding:10px 12px;box-shadow:0 12px 32px rgba(0,0,0,.25);font-size:12px;color:var(--text-100)">${ic}<span style="flex:1;line-height:1.45">${t.teks}</span>${aksiBtn}<button type="button" class="btn-sm-ghost" aria-label="Tutup notifikasi" data-action="rep-toast-close" data-tid="${t.id}">${icon('X', 11)}</button></div>`;
    })}</div>` : '';

    var searchBlock = st.tab === 'history' ? h`<div style="position:relative"><span style="position:absolute;left:9px;top:9px;color:var(--text-300);display:inline-flex">${icon('Search', 13)}</span><input class="input" data-action-input="rep-cari" aria-label="Cari laporan" placeholder="Cari ID, laporan, periode, pembuat, kode jadwal…" value="${st.cari}" style="width:300px;padding:6px 10px 6px 28px;font-size:12px"></div>` : '';
    var modulOpts = [h`<option value="all"${st.modul === 'all' ? ' selected' : ''}>Semua modul</option>`].concat(modList.map(function (m) { return h`<option value="${m}"${st.modul === m ? ' selected' : ''}>${m}</option>`; }));
    var sumberStatus = st.tab === 'history' ? h`
      <select class="select w-full" data-filter="sumber" aria-label="Saring sumber" style="cursor:pointer;width:auto;padding:6px 10px;font-size:12px"><option value="all"${st.sumber === 'all' ? ' selected' : ''}>Semua sumber</option><option value="manual"${st.sumber === 'manual' ? ' selected' : ''}>Manual</option><option value="schedule"${st.sumber === 'schedule' ? ' selected' : ''}>Terjadwal</option></select>
      <select class="select w-full" data-filter="statusF" aria-label="Saring status" style="cursor:pointer;width:auto;padding:6px 10px;font-size:12px"><option value="all"${st.statusF === 'all' ? ' selected' : ''}>Semua status</option><option value="ready"${st.statusF === 'ready' ? ' selected' : ''}>Siap</option><option value="generating"${st.statusF === 'generating' ? ' selected' : ''}>Diproses</option><option value="failed"${st.statusF === 'failed' ? ' selected' : ''}>Gagal</option><option value="expired"${st.statusF === 'expired' ? ' selected' : ''}>Kedaluwarsa</option></select>` : '';

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div><h1 class="page-title">Reports</h1><div class="page-sub">${kartu.siap} laporan siap diunduh · ${kartu.jadwal} jadwal aktif${kartu.gagal ? ' · ' + kartu.gagal + ' gagal perlu ditinjau' : ''}</div></div>
        <div style="display:flex;gap:8px">
          ${st.tab === 'history' ? h`<button type="button" class="btn-sm-outline" data-action="rep-export"${d.riwayat.length ? '' : ' disabled'}>${icon('Download', 13)} Export Daftar</button>` : ''}
          ${izin.create ? h`<button type="button" class="btn-sm-outline" data-action="rep-open-schedule">${icon('Calendar', 13)} Jadwalkan Laporan</button>` : ''}
          ${izin.export ? h`<button type="button" class="btn-sm-primary" data-action="rep-open-generate">${icon('FileText', 13)} Buat Laporan</button>` : ''}
        </div>
      </div>
      ${st.err ? h`<div class="card p-[15px] gap-0" style="border-color:var(--down);color:var(--down);font-size:12px;margin-bottom:14px;display:flex;justify-content:space-between">${st.err}<button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="rep-err-close">${icon('X', 12)}</button></div>` : ''}
      <div class="g4 mb-4">${kpiDefs.map(function (k) {
        return k.klik
          ? h`<div class="kpi ${k.cls}" data-action="rep-kpi-gagal" role="button" tabindex="0" style="cursor:pointer"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${k.sub}</div><span class="kpi-icon">${icon(k.ic, 40)}</span></div>`
          : h`<div class="kpi ${k.cls}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${k.sub}</div><span class="kpi-icon">${icon(k.ic, 40)}</span></div>`;
      })}</div>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
        <button type="button" data-action="rep-tab" data-tab="history" class="${st.tab === 'history' ? 'btn-sm-primary' : 'btn-sm-outline'}">Riwayat <span style="opacity:.7;font-family:var(--font-mono);font-size:10.5px;margin-left:4px">${d.riwayat.length}</span></button>
        <button type="button" data-action="rep-tab" data-tab="schedule" class="${st.tab === 'schedule' ? 'btn-sm-primary' : 'btn-sm-outline'}">Terjadwal <span style="opacity:.7;font-family:var(--font-mono);font-size:10.5px;margin-left:4px">${d.jadwal.length}</span></button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:10px;align-items:center;flex-wrap:wrap">
        ${searchBlock}
        <select class="select w-full" data-filter="modul" aria-label="Saring modul" style="cursor:pointer;width:auto;padding:6px 10px;font-size:12px">${modulOpts}</select>
        ${sumberStatus}
        ${aktif ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="rep-reset">${icon('RotateCcw', 11)} Reset</button>` : ''}
        ${st.tab === 'history' ? h`<span style="margin-left:auto;font-size:11px;color:var(--text-300)">${d.riwayat.length} dari ${d.rows.length} berkas</span>` : ''}
      </div>
      ${historyTable}
      ${scheduleTable}
      ${toastHtml}
    </div>`);

    // Restore search focus/caret after re-render triggered by typing.
    if (st._searchFocus) {
      var inp = el.querySelector('[data-action-input="rep-cari"]');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
      st._searchFocus = false;
    }
  }

  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) {
      if (st.menuId) { st.menuId = null; render(); }
      return;
    }
    var act = b.getAttribute('data-action');
    var code = b.getAttribute('data-code');
    var id = b.getAttribute('data-id');
    if (act === 'rep-open-generate') { openModal('generate'); }
    else if (act === 'rep-open-schedule') { openModal('schedule'); }
    else if (act === 'rep-tab') { st.tab = b.getAttribute('data-tab'); render(); }
    else if (act === 'rep-reset') { resetFilter(); render(); }
    else if (act === 'rep-err-close') { st.err = null; render(); }
    else if (act === 'rep-kpi-gagal') { st.tab = 'history'; st.statusF = 'failed'; st.halaman = 1; render(); }
    else if (act === 'rep-export') { var d = derived(); exportList(d); }
    else if (act === 'rep-unduh') { var r1 = findReport(code); if (r1) unduh(r1); }
    else if (act === 'rep-coba') { var r2 = findReport(code); if (r2) cobaLagi(r2); }
    else if (act === 'rep-buat-ulang') { var r3 = findReport(code); if (r3) openModal('generate', r3); }
    else if (act === 'rep-prev') { if (st.halaman > 1) { st.halaman--; render(); } }
    else if (act === 'rep-next') { st.halaman++; render(); }
    else if (act === 'rep-halaman') { st.halaman = Number(b.getAttribute('data-page')); render(); }
    else if (act === 'rep-toggle') { var s1 = findSchedule(id); if (s1) toggleSchedule(s1); }
    else if (act === 'rep-menu') {
      e.stopPropagation();
      var rect = b.getBoundingClientRect();
      if (st.menuId && String(st.menuId.id) === String(id)) { st.menuId = null; }
      else {
        var keAtas = rect.bottom + 130 > window.innerHeight;
        st.menuId = { id: id, right: window.innerWidth - rect.right };
        if (keAtas) st.menuId.bottom = window.innerHeight - rect.top + 4; else st.menuId.top = rect.bottom + 4;
      }
      render();
    }
    else if (act === 'rep-menu-close') { st.menuId = null; render(); }
    else if (act === 'rep-run') { var s2 = findSchedule(id); if (s2) runSchedule(s2); }
    else if (act === 'rep-edit') { var s3 = findSchedule(id); if (s3) { st.menuId = null; openModal('edit', s3); } }
    else if (act === 'rep-hapus-menu') { var s4 = findSchedule(id); if (s4) confirmDelete(s4); }
    else if (act === 'rep-lihat-jadwal') { var s5 = findSchedule(id); if (s5) lihatRiwayatJadwal(s5); }
    else if (act === 'rep-toast-close') {
      var tid = b.getAttribute('data-tid');
      st.toasts = st.toasts.filter(function (x) { return x.id !== tid; }); render();
    }
    else if (act === 'rep-toast-aksi') {
      var tid2 = b.getAttribute('data-tid');
      var t = st.toasts.find(function (x) { return x.id === tid2; });
      st.toasts = st.toasts.filter(function (x) { return x.id !== tid2; });
      if (t && t.aksi) {
        if (t.aksi.type === 'unduh') { var rr = t.aksi.report || findReport(t.aksi.code); if (rr) unduh(rr); else render(); }
        else if (t.aksi.type === 'lihat') { st.tab = 'history'; st.statusF = 'failed'; st.sorot = t.aksi.code; st.halaman = 1; render(); }
        else render();
      } else render();
    }
  }

  async function confirmDelete(s) {
    st.menuId = null; render();
    var ok = await App.ui.confirm({
      title: 'Hapus jadwal ' + s.code + ' ' + s.name + '?',
      body: 'Berkas yang sudah dibuat jadwal ini tetap ada di Riwayat. Penerima tidak akan menerima laporan ini lagi.',
      confirmLabel: 'Hapus Jadwal', danger: true,
    });
    if (ok) hapusJadwal(s);
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if (st.busy) return;
      if (st.menuId) { st.menuId = null; render(); }
      return;
    }
    if (e.key === 'Enter' && e.target && e.target.getAttribute && e.target.getAttribute('data-action') === 'rep-kpi-gagal') {
      st.tab = 'history'; st.statusF = 'failed'; st.halaman = 1; render();
    }
  }
  function onInput(e) {
    var inp = e.target;
    if (!inp || !inp.getAttribute) return;
    if (inp.getAttribute('data-action-input') === 'rep-cari') {
      st.cari = inp.value;
      st._searchFocus = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        st.cariAktif = st.cari; st.halaman = 1; st._searchFocus = false;
        if (!st.disposed) render();
        // Re-focus after render
        var el2 = el.querySelector('[data-action-input="rep-cari"]');
        if (el2) { el2.focus(); try { el2.setSelectionRange(el2.value.length, el2.value.length); } catch (err) {} }
      }, 300);
      timers.push(debounceTimer);
    }
  }
  function onChange(e) {
    var sel = e.target;
    if (!sel || !sel.getAttribute) return;
    var f = sel.getAttribute('data-filter');
    if (!f) return;
    st[f] = sel.value; st.halaman = 1; render();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);

  render();
  load();

  return function cleanup() {
    st.disposed = true;
    timers.forEach(function (tm) { clearTimeout(tm); });
    if (debounceTimer) clearTimeout(debounceTimer);
    if (modalHandle) { var hh = modalHandle; modalHandle = null; try { hh.close(); } catch (e) {} }
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
  };
});
