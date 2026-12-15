// Status Lini & K3 Live — port of HEAD:src/screens/esthink/expansion/Manufacturing.jsx (MfgLineLive)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js.
App.page('esthink-x-mfg-live', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  await App.load('js/pages/esthink/components/manufacturing-operations.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var STATE = { RUN: ['Berjalan', 'var(--up)'], IDLE: ['Idle', 'var(--warn)'], DOWN: ['Down', 'var(--down)'], PLANNED: ['Berhenti terencana', 'var(--info)'] };
  // Contoh simulasi lokal (bukan data ERP/MES nyata): faktor output per shift,
  // selisih ERP vs counter MES per lini, stasiun per lini. Direset saat halaman ditutup.
  var SHIFTS = ['Pagi', 'Siang', 'Malam'];
  var SHIFT_FACTOR = [1, 0.58, 0.31];
  var ERP_DELTA = [0.2, -0.6, 1.8, -0.3]; // % terhadap counter MES, contoh simulasi
  var STATIONS = {
    'Lini 1 — Filling': ['Pengisian', 'Penutupan awal', 'Pemeriksaan visual'],
    'Lini 2 — Capping': ['Pemasangan tutup', 'Pengencangan', 'Pemeriksaan torsi'],
    'Lini 3 — Labeling': ['Pemberian label', 'Pemeriksaan sensor label', 'QC akhir'],
    'Lini 4 — Packing': ['Pengemasan karton', 'Penyegelan', 'Paletisasi']
  };
  var selLine = '', selShift = 0;

  function parseOps(s) { var p = String(s || '').split('/'); return { actual: parseInt(p[0], 10) || 0, need: parseInt(p[1], 10) || 0 }; }
  function staffSignal(l) {
    var o = parseOps(l.operators);
    if (o.actual < o.need) return { label: 'Kurang staf', cls: 'badge-warn', note: o.actual + ' dari ' + o.need + ' operator terisi' };
    if (o.actual > o.need) return { label: 'Lebih staf', cls: 'badge-up', note: o.actual + ' dari ' + o.need + ' operator terisi' };
    return { label: 'Staf cukup', cls: 'badge-up', note: o.actual + ' dari ' + o.need + ' operator terisi' };
  }
  function mesOut(l, idx) { return Math.round(l.output * SHIFT_FACTOR[selShift]); }
  function erpOut(l, idx) { return Math.round(mesOut(l, idx) * (1 + ERP_DELTA[idx] / 100)); }
  function plannedStop(l, idx) {
    // Contoh simulasi: Lini 2 shift Siang berhenti terencana untuk changeover.
    if (idx === 1 && selShift === 1) return { start: '12.00', end: '12.30', text: 'Penggantian material (changeover)' };
    return null;
  }
  function stateOf(l, idx) { return plannedStop(l, idx) ? 'PLANNED' : l.state; }
  function bottleneck(l, idx) {
    var sts = STATIONS[l.line] || [];
    var bi = (idx + selShift) % Math.max(1, sts.length);
    var util = [97, 92, 99, 88];
    return { station: sts[bi] || '—', util: util[(idx + selShift) % util.length], wip: 14 + ((idx * 7 + selShift * 3) % 22), cycle: '+18%' };
  }
  function intrusionEvidence(l, idx) {
    var rows = [];
    for (var i = 0; i < l.intrusion; i++) {
      rows.push({ zone: 'Zona ' + l.line.split('—')[1].trim(), time: '0' + (8 + idx + i) + '.' + (12 + i * 17), dur: (2 + i) + ' mnt', people: 1 + ((idx + i) % 2) });
    }
    return rows;
  }

  function render() {
    if (disposed) return;
    var lines = X.MFG_LINES.map(function (l, i) { return { l: l, i: i }; })
      .filter(function (r) { return !selLine || r.l.line === selLine; });
    var down = lines.filter(function (r) { return stateOf(r.l, r.i) === 'DOWN'; }).length;
    var planned = lines.filter(function (r) { return stateOf(r.l, r.i) === 'PLANNED'; }).length;
    var intrusions = lines.reduce(function (a, r) { return a + Math.round(r.l.intrusion * SHIFT_FACTOR[selShift]); }, 0);
    var outTotal = lines.reduce(function (a, r) { return a + mesOut(r.l, r.i); }, 0);
    var tgtTotal = lines.reduce(function (a, r) { return a + Math.round(r.l.target * SHIFT_FACTOR[selShift]); }, 0);
    var ppeValid = X.MFG_PPE_ZONES.reduce(function (a, z) { return a + z.valid; }, 0);
    var ppeOk = X.MFG_PPE_ZONES.reduce(function (a, z) { return a + z.ok; }, 0);
    var worst = null, worstDiff = 0;
    lines.forEach(function (r) {
      var d = Math.abs(erpOut(r.l, r.i) - mesOut(r.l, r.i)) / Math.max(1, mesOut(r.l, r.i)) * 100;
      if (d > worstDiff) { worstDiff = d; worst = r; }
    });
    var shortStaff = lines.filter(function (r) { var o = parseOps(r.l.operators); return o.actual < o.need; }).length;
    var alerts = [];
    lines.forEach(function (r) {
      var st = stateOf(r.l, r.i);
      if (st === 'DOWN') alerts.push({ tone: 'down', text: r.l.line + ' down — alert terbit < 1 menit sejak perubahan state (contoh simulasi).' });
      if (st === 'PLANNED') alerts.push({ tone: 'info', text: r.l.line + ' berhenti terencana ' + plannedStop(r.l, r.i).start + '–' + plannedStop(r.l, r.i).end + ' (' + plannedStop(r.l, r.i).text + ') — tidak memicu alert.' });
      intrusionEvidence(r.l, r.i).forEach(function (e) {
        alerts.push({ tone: 'down', text: 'Intrusi zona bahaya · ' + e.zone + ' · ' + e.time + ' · durasi ' + e.dur + ' · ' + e.people + ' orang · alert < 1 menit.' });
      });
    });

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data mesin dibaca dari PLC/MES lewat gateway read-only. ESTHINK tidak mengirim perintah ke mesin. Angka shift, ERP, dan bukti di bawah adalah contoh simulasi lokal untuk prototipe.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Lini down', value: down + ' / ' + lines.length, sub: planned ? planned + ' berhenti terencana (tanpa alert)' : 'tidak ada berhenti terencana', tone: down ? 'down' : 'up', icon: 'Factory', freshnessSec: 20 })}
        ${ui.kpiCard({ label: 'Output vs target (shift ' + SHIFTS[selShift] + ')', value: X.pct(tgtTotal ? outTotal / tgtTotal * 100 : 0), sub: X.num(outTotal) + ' dari ' + X.num(tgtTotal) + ' unit (MES)', tone: 'warn', icon: 'Gauge' })}
        ${ui.kpiCard({ label: 'Selisih ERP vs MES terbesar', value: worst ? X.pct(worstDiff) : '—', sub: worst ? worst.l.line + ' · target rekonsiliasi ≥ 99,5% per shift' : 'pilih lini', tone: worstDiff > 0.5 ? 'down' : 'up', icon: 'Scale' })}
        ${ui.kpiCard({ label: 'Latensi ingestion P95', value: '4,2 dtk', sub: 'target < 10 detik [Rekomendasi AI] · contoh simulasi', icon: 'Timer' })}
        ${ui.kpiCard({ label: 'Kepatuhan APD', value: X.pct(ppeOk / ppeValid * 100), sub: X.num(ppeValid) + ' observasi valid', icon: 'HardHat', methodology: X.METH.ppe })}
        ${ui.kpiCard({ label: 'Intrusi zona bahaya', value: String(intrusions), sub: 'saat mesin aktif · agregat zona, tanpa identitas', tone: intrusions ? 'down' : 'up', icon: 'ShieldAlert' })}
        ${ui.kpiCard({ label: 'Sinyal staf lini', value: shortStaff ? shortStaff + ' lini kurang staf' : 'Semua cukup', sub: 'per lini, bukan penilaian individu', tone: shortStaff ? 'warn' : 'up', icon: 'Users' })}
      </div>
      ${alerts.length ? ui.sectionCard({ title: 'Alert & berhenti terencana', sub: 'Alert terbit < 1 menit sejak perubahan state. Berhenti terencana tidak memicu alert.', body: h`
        <div style="display:grid;gap:8px">${alerts.map(function (a) { return ui.inlineNotice({ tone: a.tone, body: a.text }); })}</div>` }) : ''}
      ${ui.sectionCard({ title: 'Status lini — shift ' + SHIFTS[selShift], sub: 'State per Service Point dari PLC/MES, output terhadap target shift, bottleneck, dan sinyal staf per lini.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">
          ${lines.map(function (r) {
            var l = r.l;
            var pair = STATE[stateOf(l, r.i)], lab = pair[0], col = pair[1];
            var mes = mesOut(l, r.i), tgt = Math.round(l.target * SHIFT_FACTOR[selShift]);
            var p = tgt ? mes / tgt * 100 : 0, bn = bottleneck(l, r.i), sig = staffSignal(l), ps = plannedStop(l, r.i);
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${col}" data-mfg-line-card="${l.line}">
              <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:12.5px;font-weight:600">${l.line}</span><span style="font-size:10px;font-weight:700;color:${col};text-transform:uppercase">${lab}</span></div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:8px">${X.num(mes)}<span style="font-size:12px;color:var(--text-300)"> / ${X.num(tgt)} unit MES</span></div>
              <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:6px 0"><div style="width:${Math.min(100, p)}%;height:100%;background:${col}"></div></div>
              ${ps ? h`<div style="font-size:11.5px;margin:6px 0">${ps.text} · ${ps.start}–${ps.end} · tidak memicu alert</div>` : ''}
              <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--text-300);flex-wrap:wrap"><span>Operator ${l.operators}</span><span>APD ${l.ppe}%</span><span style="color:${l.intrusion ? 'var(--down)' : ''}">Intrusi ${l.intrusion}</span></div>
              <div style="font-size:11.5px;margin-top:8px">Bottleneck shift ini: <strong>${bn.station}</strong> · utilisasi ${bn.util}% · antrean WIP ${bn.wip} unit · siklus ${bn.cycle} dari ideal</div>
              <div style="margin-top:8px"><span class="badge ${sig.cls}">${sig.label}</span> <span style="font-size:11px;color:var(--text-300)">${sig.note}</span></div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Rekonsiliasi output ERP vs counter MES — shift ' + SHIFTS[selShift], sub: 'Target kesesuaian ≥ 99,5% per shift (selisih ≤ 0,5%). Sumber ERP; angka contoh simulasi.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${lines.map(function (r) {
            var mes = mesOut(r.l, r.i), erp = erpOut(r.l, r.i), diff = erp - mes;
            var pctD = mes ? Math.abs(diff) / mes * 100 : 0, ok = pctD <= 0.5;
            return h`<div style="display:grid;grid-template-columns:170px 130px 130px 150px 1fr;gap:10px;align-items:center;font-size:12px" data-mfg-reconcile="${r.l.line}">
              <span>${r.l.line}</span>
              <span>MES <strong style="font-family:var(--font-mono)">${X.num(mes)}</strong></span>
              <span>ERP <strong style="font-family:var(--font-mono)">${X.num(erp)}</strong></span>
              <span style="color:${ok ? 'var(--up)' : 'var(--down)'}">Selisih ${diff > 0 ? '+' : ''}${X.num(diff)} unit (${X.pct(pctD)})</span>
              <span class="badge ${ok ? 'badge-up' : 'badge-warn'}">${ok ? 'Dalam toleransi 0,5%' : 'Lampaui ambang 0,5% — perlu ditelusuri'}</span>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Bukti intrusi zona bahaya', sub: 'Agregat zona saja: zona, waktu, durasi, jumlah orang. Tidak ada snapshot wajah atau identitas tersimpan.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${lines.flatMap(function (r) { return intrusionEvidence(r.l, r.i); }).map(function (e) {
            return h`<div style="font-size:12px" data-mfg-intrusion><span class="badge badge-warn">Intrusi</span> ${e.zone} · pukul ${e.time} · durasi ${e.dur} · ${e.people} orang di zona · tanpa identitas</div>`;
          })}
          ${!lines.some(function (r) { return r.l.intrusion; }) ? h`<div style="font-size:12px;color:var(--text-300)">Tidak ada intrusi pada filter ini (contoh simulasi).</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Kepatuhan APD per zona', sub: 'Observasi patuh ÷ observasi valid. Agregat zona, tanpa identitas pekerja.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.MFG_PPE_ZONES.map(function (z) {
            var v = z.ok / z.valid * 100;
            return h`<div style="display:grid;grid-template-columns:160px 1fr 70px;gap:10px;align-items:center;font-size:12px">
              <span>${z.zone}</span>
              <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${v}%;height:100%;background:${v < 90 ? 'var(--warn)' : 'var(--up)'}"></div></div>
              <span style="font-family:var(--font-mono);text-align:right;font-weight:700">${X.pct(v)}</span>
            </div>`;
          })}
        </div>` })}`;
    var actions = h`<label style="font-size:12px">Lini <select aria-label="Pilih lini" class="select" style="width:auto;min-width:180px" data-mfg-line>
        <option value="">Semua lini</option>
        ${X.MFG_LINES.map(function (l) { return h`<option${selLine === l.line ? ' selected' : ''}>${l.line}</option>`; })}
      </select></label>
      <label style="font-size:12px">Shift <select aria-label="Pilih shift" class="select" style="width:auto;min-width:130px" data-mfg-shift>
        ${SHIFTS.map(function (s, i) { return h`<option value="${i}"${selShift === i ? ' selected' : ''}>${s}</option>`; })}
      </select></label>${shared.studioButton('tpl-mfg-mutu')}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Status Lini & K3 Live', domain: 'Manufacturing', subtitle: 'State mesin, rekonsiliasi ERP vs MES, bottleneck, APD per zona, intrusi, dan sinyal staf per lini · Pabrik Cikarang', actions: actions, body: body })) + '<div data-gap-n-box style="margin-top:14px"></div>';
    if (window.MfgGap) window.MfgGap.mount(el.querySelector('[data-gap-n-box]'), ctx);
  }
  function onChange(e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-mfg-line]')) { selLine = e.target.value; render(); }
    if (e.target.closest('[data-mfg-shift]')) { selShift = parseInt(e.target.value, 10) || 0; render(); }
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  render();
  return function () { disposed = true; el.removeEventListener('change', onChange); el.removeEventListener('click', onClick); };
});
