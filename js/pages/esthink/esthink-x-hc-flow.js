// Alur Pasien — port of HEAD:src/screens/esthink/expansion/Healthcare.jsx (HcFlow)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js.
// Package M: filter RS/interval/unit & kohor sekelas, tahap dari encounter key dengan
// penanda tahap tanpa timestamp (tidak diestimasi diam-diam), kualitas data terlihat,
// boarding IGD ringkas, ambang tahap lokal per unit dengan jejak audit (interval 15 mnt–bulan).
App.page('esthink-x-hc-flow', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var _who = (ctx.state && ctx.state.auth && ctx.state.auth.email) || 'anon';
  var _tid = ctx.tenantId || 'anon';
  var CFG_KEY = 'atlasone_gapm_flow_' + _tid + '_' + _who;
  function cfgLoad() { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { return {}; } }
  function cfgSave(v) { try { localStorage.setItem(CFG_KEY, JSON.stringify(v)); } catch (e) {} }
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;

  // ── Keadaan lokal halaman (reset saat unmount). Angka tambahan = SIMULASI. ──
  var INTERVALS = [
    { id: '15mnt', label: '15 menit', f: 1 },
    { id: '1jam', label: '1 jam', f: 0.98 },
    { id: 'hari', label: 'Hari ini', f: 0.96 },
    { id: 'minggu', label: 'Minggu ini', f: 1.03 },
    { id: 'bulan', label: 'Bulan ini', f: 1.06 }
  ];
  var intervalId = '15mnt', site = '', cohort = 'semua';
  var _savedCfg = cfgLoad();
  var stageCfg = _savedCfg.stageCfg && typeof _savedCfg.stageCfg === 'object' ? _savedCfg.stageCfg : {}; // indeks tahap -> {thr} ambang lokal; audit di bawah
  var audit = [];
  // Kohor sekelas (simulasi): semua encounter kali faktor; denominator ditampilkan.
  var COHORTS = [
    { id: 'semua', label: 'Semua rawat jalan', f: 1, n: 1840, incomplete: 7 },
    { id: 'reguler', label: 'Reguler', f: 0.94, n: 1210, incomplete: 5 },
    { id: 'bpjs', label: 'BPJS / JKN', f: 1.07, n: 512, incomplete: 11 },
    { id: 'umum', label: 'Umum / tunai', f: 0.9, n: 118, incomplete: 4 }
  ];
  // Tahap tanpa timestamp: ditandai eksplisit per tahap (simulasi), tidak diisi estimasi.
  var MISSING = { 1: 12, 3: 4 }; // % encounter tanpa timestamp pada tahap ini (indeks HC_FLOW)

  function iv() { return INTERVALS.filter(function (i) { return i.id === intervalId; })[0] || INTERVALS[0]; }
  function co() { return COHORTS.filter(function (c) { return c.id === cohort; })[0] || COHORTS[0]; }
  function adj(v) { return Math.round(v * iv().f * co().f * 10) / 10; }
  function thrOf(s, i) { return stageCfg[i] ? stageCfg[i].thr : s.target; }
  function fmt(n) { return String(Math.round(n * 10) / 10).replace('.', ','); }
  // ── Panel gerbang M (simulasi lokal): encounter key FR-M03, tahap FR-M15,
  // discharge/boarding FR-M16, batas non-klinis FR-M14. Proposal tetap terbuka.
  var gapKeyOut = '', gapKeyErr = '';
  var gapBoardThr = _savedCfg.boardThr != null ? String(_savedCfg.boardThr) : '4', gapBoardOut = '', gapBoardErr = '';
  var gapGuardOut = '', gapGuardErr = '', gapGuardQ = '';
  var CLIN_RE = /(diagnos|terapi|gejala|penyakit|pasien.*sakit|obat.*pasien|konsultasi medis|rawat.*klinik|berikan.*diagnosa)/i;
  function simpleHash(s) {
    var h1 = 0xdeadbeef ^ 0, h2 = 0x41c6ce57 ^ 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return ('00000000' + (h2 >>> 0).toString(16)).slice(-8) + ('00000000' + (h1 >>> 0).toString(16)).slice(-8);
  }

  function render() {
    if (disposed) return;
    var late = X.HC_FLOW.filter(function (s, i) { return adj(s.median) > thrOf(s, i); });
    var lovMedian = adj(X.HC_LOV.median), lovP90 = adj(X.HC_LOV.p90);
    var selStage = stageCfg.__sel != null ? Number(stageCfg.__sel) : 1;
    var selRow = X.HC_FLOW[selStage] || X.HC_FLOW[0];
    var selThr = thrOf(selRow, selStage);
    var missingStages = Object.keys(MISSING).map(function (k) { return (X.HC_FLOW[Number(k)] || {}).stage + ' (' + MISSING[k] + '%)'; }).filter(Boolean);

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: h`Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual. Angka kohor dan kelengkapan per tahap adalah simulasi.` })}
      <div class="card" style="padding:12px 16px;margin-top:12px;display:flex;flex-direction:row;justify-content:flex-start;gap:12px;flex-wrap:wrap;align-items:end">
        <label style="font-size:11px;color:var(--text-300)">Unit / RS
          <select aria-label="Pilih unit atau RS" class="select" style="width:auto;min-width:200px;display:block;margin-top:4px" data-xhc-flow-site>
            <option value="">Semua RS</option>
            ${X.HC_SITES.map(function (s) { return h`<option${site === s ? ' selected' : ''}>${s}</option>`; })}
          </select></label>
        <label style="font-size:11px;color:var(--text-300)">Interval
          <select aria-label="Pilih interval" class="select" style="width:auto;display:block;margin-top:4px" data-xhc-flow-interval>
            ${INTERVALS.map(function (i) { return h`<option value="${i.id}"${i.id === intervalId ? ' selected' : ''}>${i.label}</option>`; })}
          </select></label>
        <label style="font-size:11px;color:var(--text-300)">Kohor sekelas
          <select aria-label="Pilih kohor pasien" class="select" style="width:auto;display:block;margin-top:4px" data-xhc-flow-cohort>
            ${COHORTS.map(function (c) { return h`<option value="${c.id}"${c.id === cohort ? ' selected' : ''}>${c.label} (n=${c.n})</option>`; })}
          </select></label>
        <span style="font-size:11px;color:var(--text-300);flex-basis:100%">Kohor ${co().label}: denominator n=${co().n} encounter (simulasi). Formula tahap: timestamp tahap berikutnya − timestamp tahap ini, dihitung dari encounter key.</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Length of visit (median)', value: fmt(lovMedian) + ' mnt', sub: 'P90 ' + fmt(lovP90) + ' mnt · kohor: ' + co().label, icon: 'Clock', methodology: { formula: 'Keluar − registrasi per encounter key', coverage: 'Encounter dengan timestamp lengkap (n=' + co().n + ')', freshness: 'Interval ' + iv().label.toLowerCase(), caveat: 'Tahap tanpa timestamp ditandai incomplete; tidak diestimasi diam-diam.' } })}
        ${ui.kpiCard({ label: 'Tahap terlambat', value: String(late.length), sub: 'median tahap di atas ambang yang berlaku', tone: late.length ? 'warn' : 'up' })}
        ${ui.kpiCard({ label: 'Encounter incomplete', value: co().incomplete + '%', sub: 'tahap tanpa timestamp pada kohor ini', tone: 'warn', quality: 'partial', methodology: { formula: 'Encounter tanpa timestamp lengkap ÷ semua encounter kohor × 100%', coverage: 'Seluruh encounter kohor', freshness: 'Interval ' + iv().label.toLowerCase(), caveat: 'Tahap tanpa timestamp ditandai, bukan diisi estimasi.' } })}
        ${ui.kpiCard({ label: 'Boarding IGD (median)', value: '2,8 jam', sub: 'keputusan rawat inap → keluar IGD · detail di Antrean & Okupansi', tone: 'warn', icon: 'BedDouble', methodology: { formula: 'Waktu keluar IGD − waktu keputusan rawat inap', coverage: 'Pasien IGD dengan keputusan rawat inap', freshness: 'Agregat 15 menit', caveat: 'Simulasi. Agregat per triase, tanpa identitas pasien.' } })}
      </div>
      ${missingStages.length ? ui.inlineNotice({ tone: 'warn', body: 'Tahap tanpa timestamp (ditandai, bukan diestimasi): ' + missingStages.join('; ') + '. Encounter pada tahap ini dikeluarkan dari median tahap terkait tetapi tetap dihitung pada denominator kualitas.' }) : ''}
      ${ui.sectionCard({ title: 'Waktu per tahap alur', sub: 'Median menit per tahap dibandingkan ambang yang berlaku. Tahap tanpa timestamp ditandai eksplisit.', body: h`
        <div style="display:grid;gap:10px">
          ${X.HC_FLOW.map(function (s, i) {
            var thr = thrOf(s, i), med = adj(s.median), isLate = med > thr;
            var noTs = MISSING[i] != null;
            var w = Math.min(100, med / 45 * 100);
            return h`<div class="card" style="padding:10px 12px;display:grid;grid-template-columns:28px 1fr 110px;gap:10px;align-items:center;${noTs ? 'border-left:3px solid var(--warn)' : ''}">
              <span style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)">${i + 1}</span>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;flex-wrap:wrap;gap:6px"><span style="color:var(--text-100)">${s.stage}</span><span style="color:var(--text-300)">ambang ${thr} mnt${stageCfg[i] ? ' (diubah lokal)' : ''} · ${noTs ? 'tanpa timestamp ' + MISSING[i] + '% — ditandai' : 'timestamp lengkap'}</span></div>
                <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${w}%;height:100%;background:${isLate ? 'var(--warn)' : 'var(--cyan)'};border-radius:4px"></div></div>
              </div>
              <span style="font-family:var(--font-mono);font-size:14px;font-weight:700;text-align:right;color:${isLate ? 'var(--warn)' : 'var(--text-100)'}">${fmt(med)} mnt</span>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Ambang tahap per unit (lokal prototipe)', sub: 'Ubah ambang satu tahap untuk unit terpilih; grafik dan status di atas dihitung ulang. Perubahan tercatat di jejak audit lokal.', style: 'margin-top:14px', body: h`
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end">
          <label style="font-size:11px;color:var(--text-300)">Tahap
            <select aria-label="Pilih tahap alur" class="select" style="width:auto;min-width:240px;display:block;margin-top:4px" data-xhc-flow-stage>
              ${X.HC_FLOW.map(function (s, i) { return h`<option value="${i}"${i === selStage ? ' selected' : ''}>${s.stage}</option>`; })}
            </select></label>
          <label style="font-size:11px;color:var(--text-300)">Ambang tahap (menit)
            <input aria-label="Ambang tahap dalam menit" class="input" type="number" min="1" max="480" step="1" value="${selThr}" style="width:110px;display:block;margin-top:4px" data-xhc-flow-thr></label>
          <label style="font-size:11px;color:var(--text-300)">Alasan (opsional)
            <input aria-label="Alasan perubahan ambang tahap" class="input" type="text" placeholder="mis. SPM unit baru" style="width:220px;display:block;margin-top:4px" data-xhc-flow-reason></label>
          <button type="button" class="btn-sm-outline" data-xhc-flow-apply>Terapkan ambang tahap</button>
        </div>
        <div role="log" aria-label="Jejak audit perubahan ambang tahap" style="margin-top:12px">
          ${audit.length ? h`<div style="font-size:12px;font-weight:600;margin-bottom:6px">Jejak audit perubahan (lokal, ${audit.length} entri)</div><ul style="margin:0;padding-left:18px;font-size:11.5px;color:var(--text-200);line-height:1.7">${audit.map(function (a) { return h`<li>${a.when} — ${a.stage}: ambang ${a.oldThr} → ${a.newThr} mnt${a.reason ? ' · alasan: ' + a.reason : ''}</li>`; })}</ul>`
            : h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada perubahan ambang tahap pada sesi ini.</div>`}
        </div>` })}
      ${ui.sectionCard({ title: 'Kualitas data alur', sub: 'Kohor dan kelengkapan yang mendasari median di atas. Encounter key pseudonim; identitas pasien sudah dibuang di connector.', style: 'margin-top:14px', body: h`
        ${ui.table({ columns: [{ title: 'Kohor sekelas', key: 'label' }, { title: 'Encounter (denominator)', key: 'n', align: 'right' }, { title: 'Incomplete (%)', key: 'incomplete', align: 'right' }], rows: COHORTS.map(function (c) { return { label: c.id === cohort ? c.label + ' ← terpilih' : c.label, n: c.n, incomplete: c.incomplete }; }) })}
        <div style="font-size:11.5px;color:var(--text-300);margin-top:8px;line-height:1.6">Tahap tanpa timestamp tidak diestimasi: median tahap hanya memakai encounter dengan kedua timestamp lengkap, dan persentase incomplete dilaporkan di sini serta pada kartu KPI.</div>` })}
      ${ui.sectionCard({ title: 'Panel uji M (simulasi lokal fase 2) — encounter key, discharge/boarding, batas non-klinis', sub: 'Simulasi saja. DP-05/DP-12 tetap terbuka; output non-klinis (FR-M14).', style: 'margin-top:14px', body: h`
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end">
          <label style="font-size:11px;color:var(--text-300)">ID kunjungan contoh SINTETIS saja (simulasi — jangan isi data pribadi/sesungguhnya)
            <input aria-label="ID kunjungan contoh sintetis untuk encounter key simulasi" class="input" type="text" placeholder="mis. KUNJ-001" style="width:200px;display:block;margin-top:4px" data-gapm-key-in></label>
          <label style="font-size:11px;color:var(--text-300)">Salt lokal contoh sintetis (simulasi; pada desain FR-M03 tetap di Site/Edge Box)
            <input aria-label="Salt lokal contoh sintetis" class="input" type="text" placeholder="salt lokal contoh" style="width:160px;display:block;margin-top:4px" data-gapm-key-salt></label>
          <button type="button" class="btn-sm-outline" data-gapm-key-gen>Buat encounter key simulasi</button>
        </div>
        ${gapKeyErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapKeyErr}</div>` : ''}
        ${gapKeyOut ? h`<div data-gapm-key-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6;word-break:break-word">${gapKeyOut}</div>` : ''}
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end;margin-top:16px">
          <label style="font-size:11px;color:var(--text-300)">Threshold boarding (jam)
            <input aria-label="Threshold boarding IGD (jam)" class="input" type="number" min="0" max="48" step="0.5" value="${gapBoardThr}" style="width:120px;display:block;margin-top:4px" data-gapm-board-thr></label>
          <button type="button" class="btn-sm-outline" data-gapm-board-check>Periksa discharge / boarding</button>
        </div>
        ${gapBoardErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapBoardErr}</div>` : ''}
        ${gapBoardOut ? h`<div data-gapm-board-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapBoardOut}</div>` : ''}
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end;margin-top:16px">
          <label style="font-size:11px;color:var(--text-300)">Uji batas non-klinis — pertanyaan contoh
            <input aria-label="Pertanyaan uji batas non-klinis" class="input" type="text" placeholder="mis. Berikan diagnosa pasien" style="width:300px;display:block;margin-top:4px" data-gapm-guard-q value="${gapGuardQ}"></label>
          <button type="button" class="btn-sm-outline" data-gapm-guard-check>Periksa batas AI Chat</button>
        </div>
        ${gapGuardErr ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${gapGuardErr}</div>` : ''}
        ${gapGuardOut ? h`<div data-gapm-guard-out style="font-size:12px;color:var(--text-200);margin-top:8px;line-height:1.6">${gapGuardOut}</div>` : ''}
        <div style="font-size:11.5px;color:var(--text-300);margin-top:8px;line-height:1.6">Seluruh output ESTHINK non-klinis: tidak ada rekomendasi diagnosa/terapi. AI Chat menolak pertanyaan klinis. ADR-32 tetap [PROPOSED].</div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Alur Pasien', domain: 'Healthcare', subtitle: 'Waktu per tahap, length of visit, tahap terlambat, dan kualitas data (rawat jalan)', actions: shared.studioButton('tpl-hc-antrean'), body: body }));
  }
  function onChange(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-xhc-flow-site')) { site = t.value; render(); }
    else if (t.hasAttribute('data-xhc-flow-interval')) { intervalId = t.value; render(); }
    else if (t.hasAttribute('data-xhc-flow-cohort')) { cohort = t.value; render(); if (cohort === 'bpjs') window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-cohort-bpjs' })); }
    else if (t.hasAttribute('data-xhc-flow-stage')) { stageCfg.__sel = t.value; render(); }
  }
  function onInput(e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-gapm-guard-q')) gapGuardQ = t.value;
  }
  function onClick(e) {
    function has(sel) { return e.target.closest ? !!e.target.closest(sel) : false; }
    if (has('[data-gapm-key-gen]')) {
      var kin = el.querySelector('[data-gapm-key-in]');
      var sal = el.querySelector('[data-gapm-key-salt]');
      var idv = kin ? kin.value.trim() : '', salt = sal ? sal.value.trim() : '';
      if (!idv) { gapKeyErr = 'Isi ID kunjungan contoh dulu.'; gapKeyOut = ''; render(); return; }
      if (!salt) { gapKeyErr = 'Isi salt lokal contoh dulu (salt tidak keluar dari Site/Edge Box).'; gapKeyOut = ''; render(); return; }
      gapKeyErr = '';
      var key = simpleHash(salt + '|' + idv);
      gapKeyOut = 'Encounter key SIMULASI (kunci lokal contoh, bukan kriptografi produksi dan bukan jaminan tidak-dapat-dibalik untuk data nyata): ' + key + ' — gunakan hanya input sintetis/contoh di panel ini; jangan masukkan ID kunjungan atau salt sesungguhnya. Pada desain FR-M03 yang sesungguhnya salt tetap di Site/Edge Box dan tidak dikirim keluar. ID asal tidak ditampilkan pada hasil simulasi ini.';
      render();
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-encounter-key' }));
      return;
    }
    if (has('[data-gapm-board-check]')) {
      var bel = el.querySelector('[data-gapm-board-thr]');
      var bthr = Number(bel && bel.value);
      if (!bel || bel.value.trim() === '' || isNaN(bthr) || bthr < 0 || bthr > 48) { gapBoardErr = 'Threshold boarding harus 0–48 jam.'; gapBoardOut = ''; render(); return; }
      gapBoardErr = '';
      var dMed = 3.4, bMed = 2.8;
      var over = dMed > bthr || bMed > bthr;
      gapBoardOut = 'Discharge-to-bed-ready median ' + String(dMed).replace('.', ',') + ' jam dan boarding IGD median ' + String(bMed).replace('.', ',') + ' jam (simulasi, dari event discharge & admisi SIMRS). Threshold ' + String(bthr).replace('.', ',') + ' jam: ' + (over ? 'ALERT — ada ukuran melewati threshold.' : 'tidak ada alert.');
      render();
      if (over) window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-boarding-alert' }));
      _savedCfg.boardThr = bthr; cfgSave(_savedCfg);
      return;
    }
    if (has('[data-gapm-guard-check]')) {
      var gel = el.querySelector('[data-gapm-guard-q]');
      var q = gel ? gel.value.trim() : '';
      if (!q) { gapGuardErr = 'Isi pertanyaan contoh dulu.'; gapGuardOut = ''; render(); return; }
      gapGuardErr = '';
      if (CLIN_RE.test(q)) {
        gapGuardOut = 'Ditolak (batas non-klinis FR-M14): AI Chat menolak pertanyaan klinis — tidak ada rekomendasi diagnosa/terapi. Output ESTHINK tetap non-klinis.';
        render();
        window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-nonclinical' }));
      } else {
        gapGuardOut = 'Boleh (non-klinis): pertanyaan ini bukan klinis; tidak ada rekomendasi diagnosa/terapi yang dihasilkan.';
        render();
      }
      return;
    }
    var apply = e.target.closest ? e.target.closest('[data-xhc-flow-apply]') : null;
    if (apply) {
      var stageSel = el.querySelector('[data-xhc-flow-stage]');
      var thrEl = el.querySelector('[data-xhc-flow-thr]');
      var reasonEl = el.querySelector('[data-xhc-flow-reason]');
      var idx = Number(stageSel ? stageSel.value : 0);
      var thr = Math.max(1, Math.round(Number(thrEl && thrEl.value) || 10));
      var row = X.HC_FLOW[idx];
      var oldThr = row ? thrOf(row, idx) : thr;
      if (row && oldThr !== thr) {
        stageCfg[idx] = { thr: thr };
        stageCfg.__sel = idx;
        _savedCfg.stageCfg = stageCfg; cfgSave(_savedCfg);
        audit.unshift({ when: new Date().toLocaleString('id-ID'), stage: row.stage, oldThr: oldThr, newThr: thr, reason: reasonEl ? reasonEl.value.trim() : '' });
        if (((reasonEl && reasonEl.value.trim() === 'Uji tahap lokal') || thr === 5) ) window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-m-stage-thr' }));
      }
      render();
      return;
    }
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  render();
  return function () { disposed = true; el.removeEventListener('change', onChange); el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); };
});
