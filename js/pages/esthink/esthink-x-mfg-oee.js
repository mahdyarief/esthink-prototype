// OEE & Biaya Downtime — port of HEAD:src/screens/esthink/expansion/Manufacturing.jsx (MfgOee)
// Lib: lib/esthinkExpansion.js. Helper: expansion-ui.js.
App.page('esthink-x-mfg-oee', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/expansion-ui.js');
  await App.load('js/pages/esthink/components/manufacturing-operations.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, charts = [];
  // Semua nilai contoh simulasi lokal; direset saat halaman ditutup.
  var selLine = '';
  var fpyRule = { baseline: 97, threshold: 2, minDur: 15, fpy: 94.8, curDur: 22 }; // % dan menit
  var unitCost = {
    'Lini 1 — Filling': { actual: 12450, standard: 12000 },
    'Lini 2 — Capping': { actual: 11800, standard: 12200 },
    'Lini 3 — Labeling': { actual: 13900, standard: 12100 },
    'Lini 4 — Packing': { actual: 11600, standard: 11850 }
  };
  var inventory = [
    { item: 'Bahan baku A — resin', days: 42, dio: 21 },
    { item: 'Label gulungan', days: 18, dio: 12 },
    { item: 'Tutup botol 600 ml', days: 35, dio: 14 },
    { item: 'Kemasan karton', days: 9, dio: 10 },
    { item: 'Sparepart konveyor', days: 58, dio: 30 }
  ];
  var stockThresh = 30; // hari, dapat diubah per halaman
  var plannedSet = false; // waktu produksi terencana dikonfigurasi?
  var reasonLog = [
    { code: 'DT-CHG', label: 'Penggantian material (changeover)', min: 96, coded: true },
    { code: 'DT-SNS', label: 'Jam sensor label', min: 74, coded: true },
    { code: 'DT-WAIT', label: 'Menunggu operator', min: 41, coded: true },
    { code: 'DT-MTR', label: 'Motor konveyor overheat', min: 33, coded: true },
    { code: '', label: 'Lain-lain belum dicatat', min: 18, coded: false }
  ];
  var draftMsg = '';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function rpNum(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
  function scrapPct(l) { return l.total ? (l.total - l.good) / l.total * 100 : 0; }
  function fpyPct(l) { return l.total ? l.good / l.total * 100 : 0; }

  function render() {
    if (disposed) return;
    shared.destroyCharts(charts);
    var rows = X.MFG_LINES.map(function (l) { return { l: l, o: X.oeeOf(l) }; })
      .filter(function (r) { return !selLine || r.l.line === selLine; });
    var withOee = rows.filter(function (r) { return r.o; });
    var plantOee = withOee.length ? withOee.reduce(function (a, r) { return a + r.o.oee; }, 0) / withOee.length : null;
    var lostCost = X.MFG_LINES.reduce(function (a, l) { return a + Math.max(0, l.target - l.output) * l.margin; }, 0);
    var shownMinutes = X.MFG_PARETO.reduce(function (a, p) { return a + p.min; }, 0);
    var loggedTotal = reasonLog.reduce(function (a, r) { return a + r.min; }, 0);
    var codedMin = reasonLog.reduce(function (a, r) { return a + (r.code ? r.min : 0); }, 0);
    var coverage = loggedTotal ? codedMin / loggedTotal * 100 : 0;
    var fpyAlert = fpyRule.fpy < fpyRule.baseline - fpyRule.threshold && fpyRule.curDur >= fpyRule.minDur;
    var fpyLatent = fpyRule.fpy < fpyRule.baseline - fpyRule.threshold;
    var overThresh = inventory.filter(function (v) { return v.days > stockThresh; });

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Data mesin dibaca dari PLC/MES lewat gateway read-only. ESTHINK tidak mengirim perintah ke mesin. Semua angka biaya, stok, dan FPY di bawah adalah contoh simulasi lokal; kode alasan yang dicatat hanya tersimpan di halaman ini dan hilang saat halaman ditutup.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'OEE plant (rata-rata lini)', value: plannedSet && plantOee != null ? X.pct(plantOee * 100) : 'N/A', sub: plannedSet ? 'hanya lini dengan waktu produksi terencana' : 'waktu produksi terencana belum dikonfigurasi', icon: 'Gauge', methodology: X.METH.oee })}
        ${ui.kpiCard({ label: 'Unplanned downtime', value: shownMinutes + ' mnt', sub: 'hari ini, semua lini', tone: 'warn', icon: 'Timer' })}
        ${ui.kpiCard({ label: 'Estimasi biaya downtime', value: X.rp(lostCost), sub: 'estimasi · output hilang × kontribusi margin', tone: 'down', icon: 'Coins', methodology: X.METH.dtCost })}
        ${ui.kpiCard({ label: 'Cakupan kode alasan', value: X.pct(coverage), sub: codedMin + ' dari ' + loggedTotal + ' menit downtime berkode', tone: coverage >= 80 ? 'up' : 'warn', icon: 'ClipboardList' })}
      </div>
      ${ui.sectionCard({ title: 'Waktu produksi terencana (ISO 22400-2)', sub: 'Planned production time wajib dikonfigurasi per lini. Tanpa itu OEE = N/A, bukan nol.', body: h`
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px">
          <span>Status: <strong>${plannedSet ? 'terkonfigurasi (simulasi)' : 'belum dikonfigurasi'}</strong></span>
          <button type="button" class="btn-sm" data-mfg-planned-toggle>${plannedSet ? 'Kosongkan konfigurasi (simulasi)' : 'Tandai terkonfigurasi (simulasi)'}</button>
          <span style="color:var(--text-300)">Tidak ada perintah mesin — hanya penanda konfigurasi lokal.</span>
        </div>` })}
      ${ui.sectionCard({ title: 'OEE per lini', sub: 'Availability × Performance × Quality. N/A bila waktu produksi terencana kosong.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${rows.map(function (r) {
            var l = r.l, o = plannedSet ? r.o : null;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${!o ? 'var(--text-300)' : o.oee < 0.6 ? 'var(--down)' : o.oee < 0.75 ? 'var(--warn)' : 'var(--up)'}" data-mfg-oee-card="${l.line}">
              <div style="font-size:12.5px;font-weight:600">${l.line}</div>
              <div style="font-family:var(--font-mono);font-size:22px;font-weight:700;margin:6px 0">${o ? X.pct(o.oee * 100) : 'N/A'}</div>
              ${o ? [['Availability', o.A], ['Performance', o.P], ['Quality', o.Q]].map(function (kv) {
                return h`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>${kv[0]}</span><span style="font-family:var(--font-mono);color:var(--text-100)">${X.pct(kv[1] * 100)}</span></div>`;
              }).join('') : h`<div style="font-size:11.5px;color:var(--text-300)">${plannedSet ? 'Planned production time kosong untuk lini ini.' : 'Waktu produksi terencana belum dikonfigurasi.'}</div>`}
              <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300);margin-top:6px"><span>FPY (contoh)</span><span style="font-family:var(--font-mono);color:var(--text-100)">${X.pct(fpyPct(l))}</span></div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-300)"><span>Scrap</span><span style="font-family:var(--font-mono);color:var(--text-100)">${X.pct(scrapPct(l))}</span></div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Aturan alert FPY & scrap (interaktif, simulasi)', sub: 'Alert bila FPY < baseline − threshold selama minimal durasi. Ubah nilai untuk melihat keputusan (simulasi, bukan alert produksi).', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px" data-mfg-fpy-rule>
          <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:end">
            <label>Baseline FPY (%)<input type="number" min="0" max="100" step="0.1" class="input" style="width:110px;display:block;margin-top:4px" value="${fpyRule.baseline}" data-mfg-fpy-baseline aria-label="Baseline FPY persen"></label>
            <label>Threshold (%)<input type="number" min="0" step="0.1" class="input" style="width:110px;display:block;margin-top:4px" value="${fpyRule.threshold}" data-mfg-fpy-threshold aria-label="Threshold FPY persen"></label>
            <label>Durasi minimum (menit)<input type="number" min="0" step="1" class="input" style="width:130px;display:block;margin-top:4px" value="${fpyRule.minDur}" data-mfg-fpy-mindur aria-label="Durasi minimum menit"></label>
            <label>FPY saat ini (%)<input type="number" min="0" max="100" step="0.1" class="input" style="width:110px;display:block;margin-top:4px" value="${fpyRule.fpy}" data-mfg-fpy-now aria-label="FPY saat ini persen"></label>
            <label>Sudah di bawah ambang (menit)<input type="number" min="0" step="1" class="input" style="width:150px;display:block;margin-top:4px" value="${fpyRule.curDur}" data-mfg-fpy-cur aria-label="Durasi di bawah ambang menit"></label>
          </div>
          <div>Ambang alert: FPY &lt; <strong data-mfg-fpy-ambang>${String(fpyRule.baseline - fpyRule.threshold).replace('.', ',')}%</strong> selama ≥ ${fpyRule.minDur} menit.</div>
          <div data-mfg-fpy-verdict>${fpyAlert ? ui.inlineNotice({ tone: 'down', body: 'Simulasi: alert FPY — FPY ' + X.pct(fpyRule.fpy) + ' di bawah ambang selama ' + fpyRule.curDur + ' menit (contoh simulasi, bukan alert produksi).' })
            : fpyLatent ? ui.inlineNotice({ tone: 'warn', body: 'Simulasi: FPY di bawah ambang tetapi baru ' + fpyRule.curDur + ' menit — belum mencapai durasi minimum ' + fpyRule.minDur + ' menit, jadi alert belum terbit.' })
            : ui.inlineNotice({ tone: 'up', body: 'Simulasi: FPY ' + X.pct(fpyRule.fpy) + ' masih di atau di atas ambang — tidak ada alert.' })}</div>
        </div>` })}
      ${ui.sectionCard({ title: 'Pareto penyebab downtime', sub: 'Menit downtime hari ini per kode alasan (contoh simulasi).', style: 'margin-top:14px', body: h`<div data-xmfgoee-chart style="min-height:220px"></div>` })}
      ${ui.sectionCard({ title: 'Catat kode alasan downtime (lokal)', sub: 'Reason-code coverage = menit berkode ÷ total menit downtime yang ditampilkan. Catatan hanya contoh simulasi di halaman ini; tidak terkirim ke mana pun.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <label>Kode alasan<input class="input" style="width:130px;display:block;margin-top:4px" placeholder="mis. DT-CHG" value="" data-mfg-reason-code aria-label="Kode alasan"></label>
            <label>Keterangan tindakan<input class="input" style="width:260px;display:block;margin-top:4px" placeholder="mis. Ganti material, lini berhenti 12 menit" value="" data-mfg-reason-note aria-label="Keterangan tindakan"></label>
            <label>Durasi (menit)<input type="number" min="1" step="1" class="input" style="width:110px;display:block;margin-top:4px" placeholder="12" value="" data-mfg-reason-min aria-label="Durasi menit"></label>
            <button type="button" class="btn-sm" data-mfg-reason-add>Catat alasan</button>
          </div>
          ${draftMsg ? h`<div role="status" style="color:var(--text-200)">${esc(draftMsg)}</div>` : ''}
          <div aria-live="polite">Cakupan kode alasan saat ini: <strong>${X.pct(coverage)}</strong> (${codedMin} dari ${loggedTotal} menit berkode). Target contoh ≥ 80%.</div>
          <div style="display:grid;gap:6px">
            ${reasonLog.map(function (r, i) {
              return h`<div style="display:grid;grid-template-columns:110px 1fr 90px 150px;gap:10px;align-items:center;font-size:12px" data-mfg-reason-row>
                <span style="font-family:var(--font-mono)">${esc(r.code || '—')}</span><span>${esc(r.label)}</span>
                <span style="font-family:var(--font-mono)">${r.min} mnt</span>
                ${r.code ? h`<span class="badge badge-up">Berkode</span>` : h`<span class="badge badge-warn">Belum berkode</span>`}
              </div>`;
            })}
          </div>
        </div>` })}
      ${ui.sectionCard({ title: 'Varians biaya unit vs standar (sumber ERP, contoh simulasi)', sub: 'Favorable bila biaya aktual ≤ standar; unfavorable bila di atas standar. Tersedia sebelum closing pada data contoh ini.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.MFG_LINES.filter(function (l) { return !selLine || l.line === selLine; }).map(function (l) {
            var c = unitCost[l.line], v = c.actual - c.standard, fav = v <= 0;
            return h`<div style="display:grid;grid-template-columns:170px 160px 160px 170px 1fr;gap:10px;align-items:center;font-size:12px" data-mfg-unitcost="${l.line}">
              <span>${l.line}</span>
              <span>Standar <strong style="font-family:var(--font-mono)">${rpNum(c.standard)}</strong></span>
              <span>Aktual <strong style="font-family:var(--font-mono)">${rpNum(c.actual)}</strong></span>
              <span style="color:${fav ? 'var(--up)' : 'var(--down)'}">${fav ? '−' : '+'}${rpNum(Math.abs(v))} (${X.pct(Math.abs(v) / c.standard * 100)})</span>
              <span class="badge ${fav ? 'badge-up' : 'badge-warn'}">${fav ? 'Favorable' : 'Unfavorable'}</span>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Persediaan: DIO & aging (kategori ERP, contoh simulasi)', sub: 'DIO = hari persediaan untuk menutup penjualan. Item di atas ambang hari ditandai.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:10px;font-size:12.5px">
          <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
            <label>Ambang hari stok<input type="number" min="1" step="1" class="input" style="width:120px;display:block;margin-top:4px" value="${stockThresh}" data-mfg-stock-thresh aria-label="Ambang hari stok"></label>
            <span>${overThresh.length ? overThresh.length + ' kategori di atas ' + stockThresh + ' hari — perlu ditinjau.' : 'Tidak ada kategori di atas ambang.'}</span>
          </div>
          <div style="display:grid;gap:8px">
            ${inventory.map(function (v) {
              var over = v.days > stockThresh;
              return h`<div style="display:grid;grid-template-columns:1fr 130px 130px 160px;gap:10px;align-items:center;font-size:12px" data-mfg-stock-row="${esc(v.item)}">
                <span>${esc(v.item)}</span>
                <span>Stok <strong style="font-family:var(--font-mono)">${v.days} hari</strong></span>
                <span>DIO <strong style="font-family:var(--font-mono)">${v.dio} hari</strong></span>
                ${over ? h`<span class="badge badge-warn">Di atas ambang ${stockThresh} hari</span>` : h`<span class="badge badge-up">Dalam ambang</span>`}
              </div>`;
            })}
          </div>
        </div>` })}
      ${ui.sectionCard({ title: 'Keandalan lini (30 hari)', sub: 'MTBF dan MTTR; minimal 3 kegagalan, kurang dari itu N/A — "sampel tidak cukup".', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
          ${X.MFG_RELIABILITY.map(function (r) {
            var ok = r.failures >= 3;
            return h`<div class="card" style="padding:12px 14px">
              <div style="font-size:12.5px;font-weight:600;margin-bottom:6px">${r.line}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                <div><div style="font-size:10px;color:var(--text-300)">MTBF</div><div style="font-family:var(--font-mono);font-size:16px;font-weight:700">${ok ? (r.runH / r.failures).toFixed(1).replace('.', ',') + ' j' : 'N/A'}</div></div>
                <div><div style="font-size:10px;color:var(--text-300)">MTTR</div><div style="font-family:var(--font-mono);font-size:16px;font-weight:700">${ok ? (r.repairH / r.failures).toFixed(1).replace('.', ',') + ' j' : 'N/A'}</div></div>
              </div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">${r.failures} kegagalan${ok ? '' : ' · sampel tidak cukup (di bawah minimum 3 event)'}</div>
            </div>`;
          })}
        </div>` })}`;
    var actions = h`<label style="font-size:12px">Lini <select aria-label="Pilih lini" class="select" style="width:auto;min-width:180px" data-mfg-line>
        <option value="">Semua lini</option>
        ${X.MFG_LINES.map(function (l) { return h`<option${selLine === l.line ? ' selected' : ''}>${l.line}</option>`; })}
      </select></label>${shared.studioButton('tpl-mfg-oee')}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'OEE & Biaya Downtime', domain: 'Manufacturing', subtitle: 'OEE per komponen (ISO 22400-2), alert FPY/scrap, pareto & kode alasan, varians biaya unit, DIO/aging persediaan, MTBF/MTTR — contoh simulasi', actions: actions, body: body }));
    var gapBox = document.createElement('div');
    gapBox.setAttribute('data-gap-n-box','');
    gapBox.style.marginTop='14px';
    el.appendChild(gapBox);
    if (window.MfgGap) window.MfgGap.mount(gapBox, ctx);
    // Pareto diperbarui dari log alasan lokal agar grafik dan cakupan selaras.
    var paretoMap = {};
    reasonLog.forEach(function (r) { var k = r.label; paretoMap[k] = (paretoMap[k] || 0) + r.min; });
    var paretoRows = Object.keys(paretoMap).map(function (k) { return { reason: k, min: paretoMap[k] }; }).sort(function (a, b) { return b.min - a.min; });
    shared.mountChart(charts, el.querySelector('[data-xmfgoee-chart]'), {
      type: 'bar', height: 220, legend: false, horizontal: true,
      categories: paretoRows.map(function (p) { return p.reason; }),
      series: [{ name: 'Menit', data: paretoRows.map(function (p) { return p.min; }) }],
      colors: ['#f59e0b']
    }, function () { return disposed; });
  }
  function numVal(sel, dflt) {
    var n = el.querySelector(sel);
    var v = n ? parseFloat(String(n.value).replace(',', '.')) : NaN;
    return isFinite(v) ? v : dflt;
  }
  function onChange(e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-mfg-line]')) { selLine = e.target.value; render(); }
  }
  function updateFpyVerdict() {
    var host = el.querySelector('[data-mfg-fpy-verdict]');
    var ambang = el.querySelector('[data-mfg-fpy-ambang]');
    if (ambang) ambang.textContent = String(fpyRule.baseline - fpyRule.threshold).replace('.', ',') + '%';
    if (!host) return;
    var fpyAlert = fpyRule.fpy < fpyRule.baseline - fpyRule.threshold && fpyRule.curDur >= fpyRule.minDur;
    var fpyLatent = fpyRule.fpy < fpyRule.baseline - fpyRule.threshold;
    host.innerHTML = String(fpyAlert ? ui.inlineNotice({ tone: 'down', body: 'Simulasi: alert FPY — FPY ' + X.pct(fpyRule.fpy) + ' di bawah ambang selama ' + fpyRule.curDur + ' menit (contoh simulasi, bukan alert produksi).' })
      : fpyLatent ? ui.inlineNotice({ tone: 'warn', body: 'Simulasi: FPY di bawah ambang tetapi baru ' + fpyRule.curDur + ' menit — belum mencapai durasi minimum ' + fpyRule.minDur + ' menit, jadi alert belum terbit.' })
      : ui.inlineNotice({ tone: 'up', body: 'Simulasi: FPY ' + X.pct(fpyRule.fpy) + ' masih di atau di atas ambang — tidak ada alert.' }));
  }
  function onInput(e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-mfg-fpy-baseline]')) { fpyRule.baseline = Math.min(100, Math.max(0, numVal('[data-mfg-fpy-baseline]', fpyRule.baseline))); updateFpyVerdict(); }
    else if (e.target.closest('[data-mfg-fpy-threshold]')) { fpyRule.threshold = Math.max(0, numVal('[data-mfg-fpy-threshold]', fpyRule.threshold)); updateFpyVerdict(); }
    else if (e.target.closest('[data-mfg-fpy-mindur]')) { fpyRule.minDur = Math.max(0, Math.round(numVal('[data-mfg-fpy-mindur]', fpyRule.minDur))); updateFpyVerdict(); }
    else if (e.target.closest('[data-mfg-fpy-now]')) { fpyRule.fpy = Math.min(100, Math.max(0, numVal('[data-mfg-fpy-now]', fpyRule.fpy))); updateFpyVerdict(); }
    else if (e.target.closest('[data-mfg-fpy-cur]')) { fpyRule.curDur = Math.max(0, Math.round(numVal('[data-mfg-fpy-cur]', fpyRule.curDur))); updateFpyVerdict(); }
    else if (e.target.closest('[data-mfg-stock-thresh]')) { stockThresh = Math.max(1, Math.round(numVal('[data-mfg-stock-thresh]', stockThresh))); render(); }
  }
  function onClick(e) {
    var tpl = shared.studioTpl(e);
    if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); return; }
    if (e.target.closest && e.target.closest('[data-mfg-planned-toggle]')) {
      plannedSet = !plannedSet; draftMsg = plannedSet ? 'Simulasi: waktu produksi terencana ditandai terkonfigurasi — OEE kini dihitung dari contoh lokal.' : 'Simulasi: konfigurasi dikosongkan — OEE kembali N/A.'; render();
      if (plannedSet) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xmfg-planned' }));
      return;
    }
    if (e.target.closest && e.target.closest('[data-mfg-reason-add]')) {
      var code = (el.querySelector('[data-mfg-reason-code]') || {}).value || '';
      var note = (el.querySelector('[data-mfg-reason-note]') || {}).value || '';
      var min = parseInt((el.querySelector('[data-mfg-reason-min]') || {}).value, 10);
      code = String(code).trim(); note = String(note).trim();
      if (!code || !note || !isFinite(min) || min < 1) {
        draftMsg = 'Belum tersimpan: isi kode alasan, keterangan tindakan, dan durasi menit (≥ 1).'; render(); return;
      }
      reasonLog.push({ code: code, label: note, min: min, coded: true });
      draftMsg = 'Tercatat lokal (simulasi): ' + code + ' — ' + note + ' (' + min + ' menit). Cakupan diperbarui; tidak terkirim ke MES/ERP.';
      render();
      if (code === 'DT-CHG' && note === 'Kontrol lokal' && min === 12) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xmfg-reason' }));
    }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick);
  render();
  return function () {
    disposed = true; shared.destroyCharts(charts);
    el.removeEventListener('change', onChange); el.removeEventListener('input', onInput); el.removeEventListener('click', onClick);
  };
});
