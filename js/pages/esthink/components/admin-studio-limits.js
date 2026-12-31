// admin-studio-limits.js — ESTHINK Admin hub, tab "Batas Studio": izin tulis tujuan,
// kuota dan pemakaian, serta batas waktu. Hanya untuk akun dengan studio.limits.
import '../../../../src/lib/format.js';
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  // [kunci, label, satuan, batas atas menurut kontrak]
  var QUOTA = [['pipelines', 'Pipeline', 'pipeline', 50], ['datasets', 'Dataset', 'dataset', 100], ['runsPerDay', 'Run per hari', 'run', 500], ['rowsPerDataset', 'Baris per dataset', 'baris', 5000000]];
  var TIME = [['queryTimeoutSec', 'Batas waktu query', 'detik', 30], ['runTimeoutMin', 'Batas waktu run', 'menit', 120]];
  var num = App.libSync('lib/format.js').num;

  window.AdminStudioLimitsTab = { mount: mount };

  async function mount(el, env) {
    var B = env.libs.B, W = env.libs.W, SH = env.libs.SH;
    await App.load('js/pages/esthink/components/target-connections.js');
    if (env.isDisposed()) return function () {};
    var TC = window.__targetConnections;
    var draft = {}, error = '', gone = false;
    var studio = SH.createStudio(B, function () { render(); });

    function targetRow(t) {
      var ok = t.write.status === 'disetujui', wait = t.write.status === 'diajukan';
      var own = !ok && t.requestedBy === B.currentAccountInfo().email;
      return h`<div data-target-row="${t.id}" data-status="${t.write.status}" class="studio-target" style="padding:12px 0;border-bottom:1px solid var(--border-dim)">
        <div style="min-width:0"><div style="font-weight:600;font-size:13px">${t.name}</div><div style="font-size:11.5px;color:var(--text-300);overflow-wrap:anywhere">${t.detail} · ${TC.schemaText(t)}</div></div>
        <div style="min-width:0;font-size:11.5px;color:var(--text-300);overflow-wrap:anywhere">${TC.statusBadge(t)}<div style="margin-top:4px">Pengaju ${t.requestedBy}</div><div>${TC.decisionText(t)} · ${t.write.at}</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${own ? h`<span style="font-size:11.5px;color:var(--text-300)">Perlu disetujui admin lain</span>` : ok ? '' : h`<button type="button" class="btn-sm" data-target-approve="${t.id}" aria-label="Setujui izin tulis ${t.name}">Setujui</button>`}
          ${ok || wait ? h`<button type="button" class="btn-sm-outline" data-target-revoke="${t.id}" aria-label="Cabut izin tulis ${t.name}">Cabut</button>` : ''}
        </div>
      </div>`;
    }
    function usageHtml(key, unit, used, limit) {
      var pct = used / limit * 100, warn = pct > 85;
      var note = pct >= 100 ? 'Kuota habis' : warn ? 'Di atas 85% kuota' : '';
      return h`<div style="margin-top:6px"><div style="height:6px;border-radius:3px;background:var(--bg-overlay);overflow:hidden"><div style="width:${Math.min(100, pct)}%;height:100%;background:${warn ? 'var(--warn)' : 'var(--cyan)'}"></div></div>
        <div style="font-size:11.5px;color:var(--text-300);margin-top:4px"><span data-usage="${key}" data-value="${used}">${num(used)}</span> dari ${num(limit)} ${unit} terpakai${note ? h` <span class="badge badge-warn" data-usage-warn="${key}">${App.icon('AlertTriangle', 10)} ${note}</span>` : ''}</div></div>`;
    }
    function field(d, limits, used) {
      return h`<div>${ui.field({ label: used == null ? d[1] + ' (' + d[2] + ')' : d[1], span: 1, hint: 'Maksimal ' + num(d[3]), control: h`<input class="input" type="number" inputmode="numeric" min="1" max="${d[3]}" step="1" data-limit-field="${d[0]}" value="${draft[d[0]] == null ? limits[d[0]] : draft[d[0]]}">` })}
        ${used == null ? '' : usageHtml(d[0], d[2], used, limits[d[0]])}</div>`;
    }
    function render() {
      if (gone || env.isDisposed()) return;
      if (!SH.guardPage(el, 'studio.limits', B)) return;
      // Gambar ulang mengganti seluruh isi, jadi fokus dikembalikan ke isian yang sama.
      var active = document.activeElement, focus = active && el.contains(active) ? active.getAttribute('data-limit-field') : null;
      var limits = W.limits(), u = W.usage(studio.get());
      var biggest = W.tables().reduce(function (a, t) { return Math.max(a, t.rowCount); }, 0);
      var used = { pipelines: u.pipelines, datasets: u.datasets, runsPerDay: u.runsToday, rowsPerDataset: biggest };
      var grid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px';
      el.innerHTML = String(h`<div data-studio-limits><style>[data-studio-limits] .card{gap:0}[data-studio-limits] .card>section>.studio-target:first-child{padding-top:0!important}.studio-target{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 250px;gap:10px 16px;align-items:center}@media (max-width:900px){.studio-target{grid-template-columns:minmax(0,1fr)}}@media (max-width:600px){[data-studio-limits] button,[data-studio-limits] input{min-height:44px}}</style>${env.pageShell('Batas Studio', 'Izin tulis, kuota, dan batas waktu Analytics Studio untuk organisasi ini', '', h`
        ${ui.sectionCard({ title: 'Izin tulis', sub: 'Pipeline hanya bisa menulis ke tujuan yang disetujui. Pengaju tidak dapat menyetujui pengajuannya sendiri.', style: 'margin-bottom:16px', body: h`${W.targets().map(targetRow)}` })}
        ${ui.sectionCard({ title: 'Kuota dan pemakaian', sub: 'Pipeline, run, dan baris dihitung untuk organisasi. Dataset dihitung dari akun ini. Baris memakai tabel terbesar di DB Analitik.', style: 'margin-bottom:16px', body: h`<div style="${grid}">${QUOTA.map(function (d) { return field(d, limits, used[d[0]]); })}</div>` })}
        ${ui.sectionCard({ title: 'Batas waktu', sub: 'Batas waktu run adalah simulasi: run di prototype selesai seketika.', style: 'margin-bottom:16px', body: h`<div style="${grid}">${TIME.map(function (d) { return field(d, limits); })}</div>` })}
        <div role="alert" data-limit-error style="font-size:12px;color:var(--down)${error ? ';margin-bottom:12px' : ''}">${error}</div>
        <button type="button" class="btn-sm" data-limit-save>Simpan batas</button>`)}</div>`);
      var back = focus && el.querySelector('[data-limit-field="' + focus + '"]');
      if (back) back.focus();
    }

    function save() {
      var limits = W.limits(), patch = {}, bad = '';
      QUOTA.concat(TIME).forEach(function (d) {
        if (draft[d[0]] == null || String(draft[d[0]]) === String(limits[d[0]])) return;
        var n = Number(draft[d[0]]);
        if (!bad && !(Number.isInteger(n) && n >= 1 && n <= d[3])) bad = d[1] + ' harus bilangan bulat 1 sampai ' + num(d[3]) + '.';
        patch[d[0]] = n;
      });
      if (!bad && !Object.keys(patch).length) { env.toast('info', 'Tidak ada batas yang diubah.'); return; }
      var res = bad ? { ok: false, reason: bad } : W.setLimits(patch);
      error = res.ok ? '' : res.reason;
      if (res.ok) { draft = {}; env.toast('success', 'Batas Studio disimpan'); }
      render();
    }
    function decide(id, status) {
      var t = W.targets().filter(function (x) { return x.id === id; })[0];
      var res = W.decideTarget(id, status);
      if (!res.ok) env.toast('error', res.reason);
      else env.toast('success', (t ? t.name : 'Tujuan') + (status === 'disetujui' ? ' boleh ditulis pipeline' : ' tidak lagi boleh ditulis pipeline'));
      render();
      var next = !gone && el.querySelector('[data-target-row="' + id + '"] button');
      if (next) next.focus();
    }
    function onClick(e) {
      var hit = function (sel) { return e.target.closest ? e.target.closest(sel) : null; };
      var a = hit('[data-target-approve]'), r = hit('[data-target-revoke]');
      if (!a && !r && !hit('[data-limit-save]')) return;
      if (!B.can('studio.limits')) { env.toast('error', 'Peran akun aktif tidak berhak mengubah Batas Studio.'); return; }
      if (a) decide(a.getAttribute('data-target-approve'), 'disetujui');
      else if (r) {
        var id = r.getAttribute('data-target-revoke');
        ui.confirm({ title: 'Cabut izin tulis?', danger: true, confirmLabel: 'Cabut izin', body: 'Pipeline yang menulis ke tujuan ini akan gagal sampai izinnya disetujui lagi. Data yang sudah ada tidak dihapus.' })
          .then(function (yes) { if (yes && !gone) decide(id, 'dicabut'); });
      } else save();
    }
    function onInput(e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-limit-field');
      if (k) draft[k] = e.target.value;
    }
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    render();

    return function dispose() {
      gone = true;
      studio.dispose();
      el.removeEventListener('click', onClick);
      el.removeEventListener('input', onInput);
    };
  }
})();
