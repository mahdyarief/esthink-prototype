// pipeline-monitor.js — ESTHINK Analytics Studio "Pipeline Monitor".
// window.__pipelineMonitor.mount(el, ctx) → dispose. ctx: { _B, _P, params }.
// Lima baris contoh hanya hidup selama halaman terbuka; run pengguna dibaca dari state.pipelineRuns.
import '../../../../src/lib/csv.js';
import '../../../../src/lib/format.js';
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var SEED_RUNS = [
    { pipe: 'Energi per outlet (Retail)', at: '30 Nov 2026 03:00', dur: '42 dtk', input: 180, output: 6, rej: 0, status: 'Sukses' },
    { pipe: 'Energi per outlet (Retail)', at: '29 Nov 2026 03:00', dur: '39 dtk', input: 174, output: 6, rej: 0, status: 'Sukses' },
    { pipe: 'Target penjualan bulanan', at: '29 Nov 2026 09:14', dur: '12 dtk', input: 72, output: 68, rej: 4, status: 'Sukses dengan penolakan' },
    { pipe: 'Absensi staf (HRIS)', at: '29 Nov 2026 02:00', dur: '—', input: 0, output: 0, rej: 0, status: 'Gagal', error: 'Koneksi PostgreSQL HRIS timeout setelah 30 dtk' },
    { pipe: 'Absensi staf (HRIS)', at: '28 Nov 2026 02:00', dur: '1 mnt 4 dtk', input: 540, output: 540, rej: 0, status: 'Sukses' }
  ];
  var STATUS = {
    semua: function () { return true; },
    gagal: function (r) { return r.status === 'Gagal'; },
    sebagian: function (r) { return r.status === 'Sebagian'; },
    ok: function (r) { return r.status !== 'Gagal' && r.status !== 'Sebagian'; }
  };
  var num = App.libSync('lib/format.js').num, csvText = App.libSync('lib/csv.js').csvText;

  function mount(el, ctx) {
    var B = ctx._B, P = ctx._P, SH = window.__biStudio;
    var suppress = false, destroyed = false;
    var studio = SH.createStudio(B, function () { if (!suppress) render(); });
    var seedRuns = App.clone(SEED_RUNS), status = 'semua', pipe = 'semua', detail = -1;
    var wantedRun = ctx.params?.run;
    var wantedPipe = ctx.params && ctx.params.pipe ? String(ctx.params.pipe) : '';

    // IT Viewer punya pipeline.view tanpa prep.edit: hanya melihat status.
    var full = function () { return SH.can('prep.edit'); };
    var runsNow = function () { return seedRuns.concat(studio.get().pipelineRuns || []); };
    function quiet(fn) { suppress = true; try { return fn(); } finally { suppress = false; } }

    function title(text) { return h`<div style="font-weight:700;margin:10px 0 4px">${text}</div>`; }
    function table(attr, heads, rows) {
      return h`<div ${attr} style="overflow-x:auto;max-width:100%"><table class="table dtable"><thead><tr>${heads.map(function (x) { return h`<th scope="col">${x}</th>`; })}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    function reasonsText(s) {
      return [s.error].concat(Object.keys(s.reasons || {}).map(function (k) { return k + ': ' + num(s.reasons[k]); })).filter(Boolean).join(' · ');
    }
    function coverageText(r) { var c = r.coverage; return c && c.total ? c.unit + ' ' + c.ok + ' dari ' + c.total : ''; }

    // Bagian yang hanya ada pada run dari mesin pipeline.
    function engineDetail(r) {
      var impact = P.impactOf(studio.get(), r), T = r.target || {};
      return h`
        ${title('Langkah')}
        ${table(h`data-bi-mon-steps`, ['Langkah', 'Masuk', 'Keluar', 'Dibuang', 'Ditolak', 'Keterangan'], r.steps.map(function (s) {
          return h`<tr data-bi-mon-step="${s.nodeId}"><td style="font-weight:500">${s.label}</td>${[s.in, s.out, s.removed, s.rejected].map(function (n) { return h`<td style="font-family:var(--font-mono);text-align:right">${num(n)}</td>`; })}<td>${reasonsText(s)}</td></tr>`;
        }))}
        ${title('Sumber')}
        ${sourcesHtml(r)}
        ${title('Hasil Periksa')}
        <div data-bi-mon-checks style="display:grid;gap:3px">${(r.checks || []).length ? r.checks.map(function (c) {
          return h`<div>${App.icon(c.ok ? 'CheckCircle2' : 'AlertTriangle', 12)} <b>${c.ok ? 'Lolos' : c.act === 'hentikan' ? 'Dihentikan' : 'Peringatan'}</b> · ${c.text}</div>`;
        }) : 'Tidak ada pemeriksaan yang dijalankan.'}</div>
        ${title('Dampak')}
        <div data-bi-mon-impact>
          <div>Tujuan: ${[T.connName, [T.layer, T.table].filter(Boolean).join('.')].filter(Boolean).join(' · ')}</div>
          <div>Model: ${impact.datasets.map(function (d) { return d.name; }).join(', ') || 'belum ada'}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">Dashboard: ${impact.dashboards.length ? impact.dashboards.map(function (d) { return h`<a href="#/esthink-bi-dash?open=${encodeURIComponent(d.id)}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-dash="${d.id}">${App.icon('LayoutDashboard', 12)} ${d.name}</a>`; }) : 'belum ada'}</div>
        </div>`;
    }
    function sourcesHtml(r) {
      return h`<div data-bi-mon-sources style="display:grid;gap:3px">${(r.sources || []).map(function (s) {
        return h`<div>${App.icon(s.ok ? 'CheckCircle2' : 'AlertTriangle', 12)} <b>${s.name}</b> · ${s.ok ? num(s.rows) + ' baris terbaca' : 'tidak terbaca. ' + (s.error || '')}</div>`;
      })}</div>`;
    }
    function detailHtml(r, idx) {
      var edit = full(), engine = Array.isArray(r.steps), failed = r.status === 'Gagal';
      var note = failed
        ? (engine ? 'Tabel tujuan tidak diubah. Dashboard tetap memakai data terakhir. Perbaiki sumber atau langkah pipeline lalu jalankan ulang.' : 'Kegagalan eksekusi ini tercatat pada riwayat monitor. Perbaiki sumber atau langkah pipeline lalu jalankan ulang.')
        : 'Eksekusi selesai tanpa error. ' + (r.rej ? num(r.rej) + (engine ? ' baris ditolak.' : ' baris ditolak — rincian alasan tersedia dari unduhan penolakan pada unggahan.') : '');
      return h`<div data-bi-mon-panel="${idx}" style="grid-column:1/-1;min-width:0;font-size:11.5px;background:var(--bg-overlay);border-radius:6px;padding:8px 10px">
        ${r.error ? h`<div style="color:var(--text-100)">${r.error}</div>` : ''}
        <div style="margin-top:4px;color:var(--text-200)">${note}</div>
        ${!engine ? '' : edit ? engineDetail(r) : sourcesHtml(r)}
        ${!edit ? '' : h`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-retry="${idx}">${App.icon('RotateCcw', 12)} Coba ulang sekarang</button>
          ${r.rej > 0 ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-errors="${idx}">${App.icon('Download', 12)} Unduh alasan penolakan</button>` : ''}
          <a href="#/esthink-bi-prep${r.pipeId ? '?pipe=' + encodeURIComponent(r.pipeId) : ''}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-open-prep>${App.icon('ArrowLeft', 12)} Buka di Data Preparation</a>
        </div>`}
      </div>`;
    }
    function rowHtml(r, idx) {
      var col = r.status === 'Gagal' ? '#B91C1C' : (r.rej || r.status === 'Sebagian' ? '#B45309' : '#047857'), open = detail === idx;
      var small = 'font-size:10.5px;font-weight:400;color:var(--text-300)', cov = coverageText(r);
      var origin = [r.version ? 'v' + r.version : '', r.trigger].filter(Boolean).join(' · ');
      // Status harus tetap di span ke-5.
      return h`<div class="card px-[14px] py-[11px] bi-mon-row" style="border-left:3px solid ${col};display:grid;grid-template-columns:1.5fr 1.1fr 0.6fr 1.9fr 1.2fr 0.7fr;gap:10px;align-items:center;font-size:12px"><span style="font-weight:600">${r.pipe}${origin ? h`<div data-bi-mon-origin style="${small}">${origin}</div>` : ''}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.at}</span><span style="color:var(--text-300)">${r.dur}</span><span style="font-family:var(--font-mono)">${num(r.input)} masuk · ${num(r.output)} keluar · ${num(r.rej)} ditolak${cov ? h`<div data-bi-mon-coverage style="font-size:10.5px;color:var(--text-300)">${cov}</div>` : ''}</span><span style="color:${col};font-weight:700">${r.status}${r.error ? h`<div style="${small}">${r.error}</div>` : ''}</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-mon-detail="${idx}" aria-expanded="${open ? 'true' : 'false'}">${open ? 'Tutup' : 'Detail'} ${App.icon('ChevronRight', 12)}</button>${open ? detailHtml(r, idx) : ''}</div>`;
    }
    function savedHtml(pipes, runs) {
      return ui.sectionCard({
        title: 'Pipeline tersimpan', sub: pipes.length + ' pipeline · dibaca dari Data Preparation', style: 'gap:0;margin:10px 0',
        body: h`<div style="display:grid;gap:4px">${pipes.map(function (p) {
          var last = runs.filter(function (r) { return r.pipeId === p.id || r.pipe === p.name; }).pop();
          return h`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;padding:5px 0;border-bottom:1px solid var(--border-dim)"><b style="font-weight:600">${p.name}</b><span style="color:var(--text-300)">${p.version ? 'v' + p.version + ' · ' : ''}${p.status} · ${p.nodes.length} langkah · ${p.schedule}</span><span style="margin-left:auto;color:var(--text-300)">${last ? last.status : 'Belum dijalankan'}</span>${full() ? h`<a href="#/esthink-bi-prep?pipe=${encodeURIComponent(p.id)}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-to-prep-pipe="${p.id}">${App.icon('ArrowLeft', 12)} Buka di Data Preparation</a>` : ''}</div>`;
        })}</div>`
      });
    }

    function render() {
      if (destroyed || !SH.guardPage(el, 'pipeline.view', B)) return;
      var runs = runsNow(), pipes = P.pipelinesOf(studio.get()), edit = full();
      if (wantedRun) {
        detail = runs.findIndex(r => r.id === wantedRun && (!wantedPipe || r.pipeId === wantedPipe));
        if (detail >= 0) {
          pipe = runs[detail].pipe;
          wantedPipe = '';
        }
        wantedRun = null;
      }
      if (wantedPipe) {
        var hit = pipes.find(function (p) { return p.id === wantedPipe || p.name === wantedPipe; });
        if (hit) pipe = hit.name;
        wantedPipe = '';
      }
      var active = pipes.find(p => p.id === runs[detail]?.pipeId) || pipes.find(p => p.name === (runs[detail]?.pipe || pipe));
      var names = Array.from(new Set(pipes.concat(runs.map(function (r) { return { name: r.pipe }; })).map(function (p) { return p.name; }).filter(Boolean)));
      if (names.indexOf(pipe) < 0) pipe = 'semua';
      var rows = [], failed = runs.filter(STATUS.gagal).length;
      runs.forEach(function (r, i) { if (STATUS[status](r) && (pipe === 'semua' || r.pipe === pipe)) rows.push(rowHtml(r, i)); });
      var option = function (cur) { return function (o) { return h`<option value="${o[0]}"${cur === o[0] ? h` selected` : ''}>${o[1]}</option>`; }; };
      el.innerHTML = String(ui.esthinkPage({
        title: 'Pipeline Monitor', domain: 'Analytics Studio · Langkah 2',
        subtitle: 'Riwayat eksekusi pipeline, jumlah baris masuk/keluar/ditolak, dan kegagalan',
        body: h`<div class="bi-mon">${failed > 0 ? ui.inlineNotice({ tone: 'warn', body: failed + ' eksekusi gagal pada riwayat ini. Periksa detail untuk penyebabnya.' }) : ui.inlineNotice({ tone: 'info', body: 'Tidak ada eksekusi gagal pada riwayat ini. Semua pipeline yang ditampilkan berhasil.' })}
          <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin:10px 0">
            <label style="font-size:11px;color:var(--text-300)">Status<select aria-label="Filter status pipeline" data-bi-mon-status class="select" style="display:block;margin-top:4px">${[['semua', 'Semua status'], ['gagal', 'Gagal saja'], ['sebagian', 'Sebagian'], ['ok', 'Berhasil']].map(option(status))}</select></label>
            <label style="font-size:11px;color:var(--text-300);max-width:100%">Pipeline<select aria-label="Filter nama pipeline" data-bi-mon-pipe class="select" style="display:block;margin-top:4px;max-width:100%">${[['semua', 'Semua pipeline']].concat(names.map(function (n) { return [n, n]; })).map(option(pipe))}</select></label>
            ${edit ? h`<a href="#/esthink-bi-prep" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-to-prep>${App.icon('ArrowLeft', 12)} Data Preparation</a>
            <a href="#/esthink-bi-model?${new URLSearchParams(P.modelParams(studio.get(), active)).toString()}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-next-step="esthink-bi-model" style="margin-left:auto">Lanjut: Model Data ${App.icon('ArrowRight', 12)}</a>` : ''}
            <span role="status" style="font-size:11.5px;color:var(--text-300)">${rows.length} eksekusi ditampilkan · ${failed} gagal</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:10px 0">
            ${ui.kpiCard({ label: 'Eksekusi', value: runs.length, icon: 'Play' })}
            ${ui.kpiCard({ label: 'Gagal', value: failed, tone: failed ? 'down' : 'up' })}
            ${ui.kpiCard({ label: 'Baris ditolak', value: runs.reduce(function (a, r) { return a + (Number(r.rej) || 0); }, 0), tone: 'warn', sub: edit ? 'alasan dapat diunduh dari detail' : '' })}
          </div>
          ${savedHtml(pipes, runs)}
          <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:8px">${rows.length ? rows : h`<div style="font-size:12px;color:var(--text-300)">Tidak ada eksekusi yang cocok dengan filter. Ubah filter status atau pipeline.</div>`}</div>
        </div>`
      }));
    }

    function focusDetail(i) { var b = el.querySelector('[data-bi-mon-detail="' + i + '"]'); if (b) b.focus(); }
    function retrySeed(i) {
      var r = seedRuns[i];
      r.status = 'Sukses'; r.error = null; r.dur = r.dur && r.dur !== '—' ? r.dur : '18 dtk';
      if (r.input === 0) { r.input = 180; r.output = 175; }
      r.at = P.fmtAt(new Date());
      detail = -1; render(); if (i === 3) App.success('studio-pipeline-retried');
    }
    function retryRun(old) {
      var res = quiet(function () { return P.runPublished(studio, old.pipeId, { trigger: 'Coba ulang' }); });
      var run = res.runs[0];
      if (!run) { render(); ui.toast('error', 'Coba ulang tidak dijalankan. ' + res.reason); return; }
      status = 'semua'; pipe = 'semua';
      detail = seedRuns.length + studio.get().pipelineRuns.findIndex(function (r) { return r.id === run.id; });
      render(); focusDetail(detail);
      var skipped = (res.skipped || []).map(function (s) { return ' ' + s.name + ' tidak ikut berjalan: ' + s.reason; }).join('');
      if (run.status === 'Gagal') ui.toast('error', 'Run gagal. ' + run.error + skipped);
      else ui.toast(skipped ? 'info' : 'success', '"' + run.pipe + '" v' + run.version + ' dijalankan ulang (simulasi) · ' + run.status + skipped);
      if (res.runs.some(function (r) { return r.status !== 'Gagal'; })) App.success('studio-flow-ran');
    }
    function downloadRejects(r) {
      var rows;
      if (Array.isArray(r.rejects)) {
        var cols = Array.from(new Set([].concat.apply([], r.rejects.map(function (x) { return Object.keys(x.baris); }))));
        rows = [['baris', 'langkah', 'alasan'].concat(cols)].concat(r.rejects.map(function (x, i) {
          var step = (r.steps || []).find(function (s) { return s.nodeId === x.nodeId; });
          return [i + 1, step ? step.label : x.nodeId, x.alasan].concat(cols.map(function (c) { return x.baris[c]; }));
        }));
      } else {
        rows = [['baris', 'pipeline', 'alasan']];
        for (var k = 1; k <= r.rej; k++) rows.push([k, r.pipe, 'Contoh simulasi: baris ditolak saat eksekusi pipeline']);
      }
      ui.download('alasan-penolakan-pipeline.csv', csvText(rows));
      if (r.rejects && r.rejects.length < r.rej) ui.toast('info', 'Berkas memuat ' + num(r.rejects.length) + ' baris pertama dari ' + num(r.rej) + ' baris ditolak.');
    }

    function onClick(e) {
      var attr = function (name) { var b = e.target.closest('[' + name + ']'); return b ? +b.getAttribute(name) : -1; };
      var i = attr('data-bi-mon-detail');
      if (i >= 0) { detail = detail === i ? -1 : i; render(); focusDetail(i); if (detail === 3) App.success('studio-pipeline-detail-opened'); return; }
      i = attr('data-bi-mon-retry');
      if (i >= 0) { if (!full()) return; if (i < seedRuns.length) retrySeed(i); else retryRun(runsNow()[i]); return; }
      i = attr('data-bi-mon-errors');
      if (i >= 0 && full()) downloadRejects(runsNow()[i]);
    }
    function onChange(e) {
      var isStatus = e.target.matches('[data-bi-mon-status]');
      if (!isStatus && !e.target.matches('[data-bi-mon-pipe]')) return;
      if (isStatus) status = e.target.value; else pipe = e.target.value;
      detail = -1; render();
      el.querySelector(isStatus ? '[data-bi-mon-status]' : '[data-bi-mon-pipe]').focus();
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    render();
    if (detail >= 0) focusDetail(detail);
    return function () {
      destroyed = true;
      studio.dispose();
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
    };
  }
  window.__pipelineMonitor = { mount: mount };
})();
