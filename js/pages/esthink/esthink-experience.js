// Experience hub — replaces HEAD:src/screens/esthink/hubs.jsx (ExperienceHub),
// Experience.jsx (CSAT Dashboard tab) and SurveyBuilder.jsx (Survey Builder tab).
// Libs: lib/esthinkData.js. Helper: experience-charts.js (Recharts ComposedChart port).
// useMockLoad('ok',650) ported inline (local timer state).
(function () {
  'use strict';
  var h = App.h, ui = App.ui;

  var RESP_BY_OUTLET = { 'OUT-01': 214, 'OUT-04': 186, 'OUT-06': 8 };
  var RATING_DIST = [
    { rating: 1, count: 8 }, { rating: 2, count: 14 }, { rating: 3, count: 22 },
    { rating: 4, count: 58 }, { rating: 5, count: 120 }
  ];
  var QUESTION_TYPES = { rating: 'Rating', wait: 'Waktu Tunggu', comment: 'Komentar' };
  var ANSWER_HINT = { rating: 'bintang 1–5 · wajib', wait: 'pilihan durasi (< 2 s.d. > 10 menit)', comment: 'teks bebas, maks 500 karakter' };
  var DEFAULT_Q = { rating: 'Seberapa puas Anda dengan layanan hari ini?', wait: 'Berapa lama Anda menunggu?', comment: 'Ada saran untuk kami?' };
  var TYPE_ORDER = ['rating', 'wait', 'comment'];
  var SCALES = ['1–5 ⭐', '1–10', 'Thumbs 👍/👎'];
  var EXTERNAL_TOOLS = ['Google Forms', 'Typeform', 'SurveyMonkey', 'Lainnya'];
  var INTEGRATION_METHODS = ['API', 'Webhook', 'CSV Upload'];
  var SENT_BADGE = { negative: 'badge-critical', positive: 'badge-up', neutral: 'badge-unknown' };
  var SENT_COLOR = { negative: 'var(--down)', positive: 'var(--up)', neutral: 'var(--text-300)' };

  function today() { return new Date().toISOString().slice(0, 10); }
  function periodOf(s) {
    var m = s.activeFrom == null && s.active ? String(s.active).match(/\d{4}-\d{2}-\d{2}/) : null;
    return { from: s.activeFrom != null ? s.activeFrom : (m ? m[0] : ''), to: s.activeTo != null ? s.activeTo : '' };
  }
  function overlaps(a, b) {
    var af = a.from || today(), at = a.to || '9999-12-31';
    var bf = b.from || today(), bt = b.to || '9999-12-31';
    return af <= bt && bf <= at;
  }
  function fmtDate(d) {
    if (!d) return '';
    return new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function ratingHint(scale) {
    if (/1–10/.test(scale || '')) return 'angka 1–10, dikonversi ke 1–5 · wajib';
    if (/thumbs/i.test(scale || '')) return '👍 / 👎 (dicatat 5 / 1) · wajib';
    return ANSWER_HINT.rating;
  }
  function qrCells(seed) {
    var hash = 0, str = String(seed || 'CS-01'), i;
    for (i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    var out = [];
    for (i = 0; i < 64; i++) { hash = (hash * 1103515245 + 12345) >>> 0; out.push(((hash >> 17) & 1) === 0); }
    return out;
  }
  function cloneSurveys(list) { return JSON.parse(JSON.stringify(list || [])); }
  function ratingColor(r) { return r <= 2 ? 'var(--down)' : r === 3 ? 'var(--warn)' : 'var(--up)'; }
  function starIcons(n, size) {
    var arr = [];
    for (var i = 1; i <= 5; i++) {
      arr.push(h`<span style="display:inline-flex">${App.icon('Star', size || 11, { style: 'color:' + (i <= n ? 'var(--warn)' : 'var(--border-bright)') })}</span>`);
    }
    return h`<span style="display:inline-flex;gap:1px" aria-label="${n} dari 5">${arr}</span>`;
  }

  App.page('esthink-experience', async function (el, ctx) {
    await App.load('js/pages/esthink/components/experience-charts.js');
    var D;
    try { D = await App.lib('lib/esthinkData.js'); }
    catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

    var OUTLETS = D.OUTLETS || [], CSAT_SURVEYS = D.CSAT_SURVEYS || [];
    var wantTab = (ctx.params && ctx.params._tab) || (ctx.query && ctx.query._tab) || 'dashboard';
    var back = (ctx.params && ctx.params.survey && typeof ctx.params.survey === 'object') ? ctx.params.survey
      : (window.__experienceSurvey && typeof window.__experienceSurvey === 'object' ? window.__experienceSurvey : null);

    var st = {
      tab: (wantTab === 'survey' || wantTab === 'dashboard') ? wantTab : 'dashboard',
      outlet: 'all',
      mock: 'loading',
      surveys: cloneSurveys(CSAT_SURVEYS),
      selectedId: null
    };
    if (back) {
      var idx = -1;
      st.surveys.forEach(function (s, i) { if (s.id === back.id) idx = i; });
      if (idx >= 0) st.surveys[idx] = JSON.parse(JSON.stringify(back)); else st.surveys = [JSON.parse(JSON.stringify(back))].concat(st.surveys);
      st.selectedId = back.id;
    } else {
      st.selectedId = CSAT_SURVEYS.length ? CSAT_SURVEYS[0].id : null;
    }
    var WEEK_RESP = (D.csatTrend || []).reduce(function (s, d) { return s + d.resp; }, 0);
    var Q_AVG_HOUR = (D.queueTrend || []).length
      ? (D.queueTrend).reduce(function (s, r) { return s + (r.co1 + r.fnb + r.co2) / 3; }, 0) / D.queueTrend.length : 0;
    var CORR = (D.csatTrend || []).map(function (d) { return { d: d.d, csat: d.csat, queue: +(Q_AVG_HOUR * (5.2 - d.csat)).toFixed(1) }; });
    var NEG_SHARE = Math.round(
      (D.CSAT_CATEGORIES || []).filter(function (c) { return c.sentiment === 'negative'; }).reduce(function (s, c) { return s + c.count; }, 0) /
      Math.max(1, (D.CSAT_CATEGORIES || []).reduce(function (s, c) { return s + c.count; }, 0)) * 100);

    var timers = [], chartDestroys = [], disposed = false;
    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function mockReload() { st.mock = 'loading'; later(function () { st.mock = 'ready'; render(); }, 650); }
    function sel() { return st.surveys.find(function (s) { return s.id === st.selectedId; }) || null; }
    function patch(p) {
      st.surveys = st.surveys.map(function (s) {
        if (s.id !== st.selectedId) return s;
        var o = {}; Object.keys(s).forEach(function (k) { o[k] = s[k]; });
        Object.keys(p).forEach(function (k) { o[k] = p[k]; });
        return o;
      });
    }
    function surveyOutlet(id) { var s = CSAT_SURVEYS.find(function (x) { return x.id === id; }); return s ? s.outletId : undefined; }
    function catSentiment(c) { var x = (D.CSAT_CATEGORIES || []).find(function (y) { return y.cat === c; }); return x ? x.sentiment : 'neutral'; }

    function renderDashboard() {
      var outlet = st.outlet;
      var respCount = outlet === 'all' ? WEEK_RESP : (RESP_BY_OUTLET[outlet] || 0);
      var noData = outlet !== 'all' && !RESP_BY_OUTLET[outlet];
      var lowSample = !noData && respCount < 10;
      var scopeObj = OUTLETS.find(function (o) { return o.id === outlet; });
      var scope = outlet === 'all' ? 'semua outlet' : (scopeObj ? scopeObj.name : outlet);
      var lowScore = (D.CSAT_RESPONSES || []).filter(function (r) {
        return (outlet === 'all' || surveyOutlet(r.surveyId) === outlet) && r.rating <= 3;
      });
      var maxDist = Math.max.apply(null, RATING_DIST.map(function (r) { return r.count; }));
      var maxCat = Math.max.apply(null, (D.CSAT_CATEGORIES || []).map(function (c) { return c.count; }));
      var loading = st.mock === 'loading', error = st.mock === 'error', ready = st.mock === 'ready';

      var body = h`<div class="g4 mb-4">
        ${ui.kpiCard({ label: 'CSAT Rata-rata', value: noData ? '' : '4,2 / 5', na: noData, tone: 'up', icon: 'Star', sub: noData ? 'tidak ada respons' : h`skala 1–5 · ${scope}`, methodology: D.METHODOLOGY.csat, quality: lowSample ? 'insufficient' : 'good' })}
        ${ui.kpiCard({ label: 'Total Respons', value: respCount.toLocaleString('id-ID'), tone: 'cyan', icon: 'MessageSquare', sub: h`7 hari terakhir · ${outlet === 'all' ? '3 survey aktif' : 'terfilter'}` })}
        ${ui.kpiCard({ label: 'Response Rate', value: noData ? '' : '6,4%', na: noData, tone: 'cyan', icon: 'Percent', sub: 'respons ÷ transaksi tervalidasi' })}
        ${ui.kpiCard({ label: 'Sentimen Negatif', value: noData ? '' : (NEG_SHARE + '%'), na: noData, tone: 'warn', icon: 'Frown', sub: 'dominan Queue/Wait & Staffing' })}
      </div>
      ${lowSample ? h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'warn', body: h`<b>Sampel rendah (&lt;10 respons)</b> — interpretasikan CSAT dengan hati-hati. ${scope} baru mengumpulkan ${respCount} respons pada periode ini ${ui.qualityBadge('insufficient', true)}.` })}</div>` : ''}
      ${error ? ui.sectionCard({ body: ui.errorState({ retryAction: 'experience-retry' }) }) : ''}
      ${!error && noData ? ui.sectionCard({ body: ui.emptyState({ icon: 'MessageSquare', title: 'Belum ada respons CSAT untuk outlet ini', hint: scope + ' belum memiliki survey aktif atau belum menerima respons pada periode ini. Aktifkan survey untuk mulai mengumpulkan sinyal pengalaman.', action: h`<div style="display:flex;gap:8px;justify-content:center"><button type="button" class="btn-sm-outline" data-action="experience-all-outlets">Lihat semua outlet</button><button type="button" class="btn-sm" data-action="experience-goto-survey">Kelola Survey</button></div>` }) }) : ''}
      ${!error && !noData ? h`
        <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:16px;margin-bottom:16px">
          ${ui.sectionCard({ title: 'Tren CSAT & Volume Respons — 7 Hari', sub: 'garis: rata-rata CSAT (skala 1–5) · batang: jumlah respons', actions: ui.methodologyTip(D.METHODOLOGY.csat), body: h`${loading ? h`<div style="height:210px"></div>` : ''}${ready ? h`<div data-e3-chart1 style="min-height:210px"></div>` : ''}<div style="display:flex;gap:16px;justify-content:center;margin-top:6px">${[['CSAT (1–5)', '#5821B6'], ['Respons', '#A78BFA']].map(function (p) { return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px"><div style="width:10px;height:10px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span></div>`; })}</div>` })}
          ${ui.sectionCard({ title: 'Distribusi Rating', sub: 'jumlah respons per skor (1–5)', body: h`<div style="display:flex;flex-direction:column;gap:10px;margin-top:4px">${RATING_DIST.slice().reverse().map(function (r) { return h`<div style="display:flex;align-items:center;gap:10px"><div style="width:44px;flex-shrink:0;display:flex;align-items:center;gap:3px"><span style="font-size:12px;font-family:var(--font-mono);color:var(--text-200);font-weight:600">${r.rating}</span>${App.icon('Star', 11, { style: 'color:' + ratingColor(r.rating) })}</div><div style="flex:1;height:14px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${Math.round(r.count / maxDist * 100)}%;height:100%;background:${ratingColor(r.rating)};border-radius:4px;transition:width .4s"></div></div><span style="width:34px;text-align:right;font-size:11.5px;font-family:var(--font-mono);color:var(--text-100)">${r.count}</span></div>`; })}</div><div style="margin-top:12px;font-size:10.5px;color:var(--text-300)">Total ${RATING_DIST.reduce(function (s, r) { return s + r.count; }, 0).toLocaleString('id-ID')} respons · skor ≤ 3 ditindaklanjuti sebagai sinyal pengalaman.</div>` })}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          ${ui.sectionCard({ title: 'Korelasi CSAT ↔ Antrean / Wait', sub: 'rata-rata antrean harian vs skor CSAT', body: h`${loading ? h`<div style="height:190px"></div>` : ''}${ready ? h`<div data-e3-chart2 style="min-height:190px"></div>` : ''}<div style="display:flex;gap:16px;justify-content:center;margin-top:6px;margin-bottom:10px">${[['CSAT (1–5)', '#5821B6'], ['Antrean rata-rata', 'var(--warn)']].map(function (p) { return h`<div style="display:flex;align-items:center;gap:5px;font-size:10.5px"><div style="width:10px;height:3px;background:${p[1]};border-radius:2px"></div><span style="color:var(--text-300)">${p[0]}</span></div>`; })}</div>${ui.inlineNotice({ tone: 'info', body: h`Skor CSAT cenderung turun saat antrean/wait memanjang (mis. Kam–Jum). <b>Menunjukkan asosiasi, bukan sebab-akibat</b> — gunakan bersama data antrean &amp; staffing sebelum mengambil tindakan.` })}` })}
          ${ui.sectionCard({ title: 'Klasifikasi Komentar', sub: 'tema respons diberi label sentimen (FR-G08)', body: h`<div style="display:flex;flex-direction:column;gap:11px;margin-top:2px">${(D.CSAT_CATEGORIES || []).map(function (c) { return h`<div><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="display:flex;align-items:center;gap:7px"><span style="color:var(--text-200);font-weight:500">${c.cat}</span><span class="badge ${SENT_BADGE[c.sentiment]}" style="font-size:8.5px;padding:1px 5px">${c.sentiment}</span></span><span style="font-family:var(--font-mono);color:var(--text-300)">${c.count} · ${c.pct}%</span></div><div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${Math.round(c.count / maxCat * 100)}%;height:100%;background:${SENT_COLOR[c.sentiment]};border-radius:4px;transition:width .4s"></div></div></div>`; })}</div><div style="margin-top:14px">${ui.aiNarrative({ cites: 'CSAT_CATEGORIES · korelasi antrean minggu ini', body: h`<b>Queue/Wait (38%)</b> adalah pemicu negatif dominan, sejalan dengan antrean puncak di Checkout &amp; Order Counter. Menutup alert antrean berpotensi menaikkan CSAT — <b>perlu review</b> sebelum dieksekusi.` })}</div>` })}
        </div>
        ${ui.sectionCard({ title: 'Sinyal Pengalaman — Respons Skor Rendah (≤ 3)', sub: 'respons yang perlu ditindaklanjuti CX / Ops', pad: false, actions: h`<button type="button" class="btn-sm-outline" data-action="experience-goto-survey">Kelola Survey ${App.icon('ArrowRight', 12)}</button>`, body: h`<table class="table"><thead><tr><th>ID</th><th>Outlet</th><th>Rating</th><th>Kategori</th><th>Wait</th><th>Komentar</th><th>Waktu</th></tr></thead><tbody>
          ${loading ? [0, 1, 2].map(function () { return h`<tr><td colspan="7" style="padding:14px"><div style="height:11px;border-radius:4px;background:var(--bg-overlay)"></div></td></tr>`; }) : ''}
          ${ready && lowScore.length === 0 ? h`<tr><td colspan="7">${ui.emptyState({ icon: 'Users', title: 'Tidak ada respons skor rendah', hint: 'Semua respons pada filter ini bernilai 4–5. Sinyal pengalaman negatif akan muncul di sini.' })}</td></tr>` : ''}
          ${ready ? lowScore.map(function (r) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.id}</td><td style="font-size:12px;color:var(--text-100)">${r.outlet}</td><td>${starIcons(r.rating)}</td><td><span class="badge ${SENT_BADGE[catSentiment(r.category)]}">${r.category}</span></td><td style="font-family:var(--font-mono);font-size:12px;color:${r.wait !== '—' ? 'var(--warn)' : 'var(--text-300)'}">${r.wait}</td><td style="font-size:12px;color:var(--text-200);max-width:280px">${r.comment}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.at}</td></tr>`; }) : ''}
        </tbody></table>` })}
      ` : ''}`;
      return ui.esthinkPage({
        title: 'Experience', subtitle: 'CSAT, sampel, distribusi, dan korelasi dengan kondisi operasional',
        domain: 'Retail & F&B',
        tabs: [{ id: 'dashboard', label: 'CSAT Dashboard' }, { id: 'survey', label: 'Survey Builder' }], activeTab: 'dashboard',
        actions: h`${ui.outletFilter({ outlets: OUTLETS, value: outlet })}<button type="button" class="btn-sm-outline" data-action="experience-goto-survey">Kelola Survey ${App.icon('ArrowRight', 12)}</button>`,
        body: body
      });
    }

    function renderSurvey() {
      var s = sel();
      var loading = st.mock === 'loading', error = st.mock === 'error', ready = st.mock === 'ready';
      var period = s ? periodOf(s) : null;
      var periodErr = period && period.from && period.to && period.to < period.from ? 'Tanggal berakhir tidak boleh sebelum tanggal mulai' : '';
      var clash = s && !periodErr ? st.surveys.find(function (x) { return x.id !== s.id && x.outletId === s.outletId && overlaps(periodOf(x), period); }) : null;
      var usedTypes = {};
      (s && s.questions || []).forEach(function (q) { usedTypes[q.type] = true; });
      var allUsed = TYPE_ORDER.every(function (t) { return usedTypes[t]; });

      var listBody;
      if (loading) listBody = h`<div style="height:220px"></div>`;
      else if (error) listBody = ui.errorState({ retryAction: 'experience-retry' });
      else listBody = st.surveys.map(function (sv) {
        var outlet = OUTLETS.find(function (o) { return o.id === sv.outletId; });
        var on = st.selectedId === sv.id;
        return h`<div role="button" tabindex="0" aria-pressed="${on ? 'true' : 'false'}" data-action="experience-select" data-id="${sv.id}" style="padding:11px 16px;cursor:pointer;border-bottom:1px solid var(--border-dim);background:${on ? 'var(--cyan-dim)' : 'transparent'}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:12.5px;font-weight:500;color:var(--text-100)">${sv.name}</span><span class="badge ${sv.source === 'native' ? 'badge-cyan' : 'badge-info'}">${sv.source === 'native' ? 'Native' : 'External'}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300)"><span>${outlet ? outlet.name : '—'}</span><span style="display:flex;gap:10px"><span>${sv.responses} resp</span><span style="display:inline-flex;align-items:center;gap:2px">${App.icon('Star', 10, { style: 'color:var(--warn)' })}${sv.avg || '—'}</span></span></div>
        </div>`;
      });

      var detail;
      if (!s) {
        detail = h`<div class="card">${ui.emptyState({ icon: 'ClipboardList', title: 'Belum ada survey dipilih', hint: 'Pilih survey dari daftar di sebelah kiri, atau buat survey baru.', action: h`<button type="button" class="btn-sm" data-action="experience-create">${App.icon('Plus', 13)} Buat Survey</button>` })}</div>`;
      } else {
        var questionsHtml;
        if (s.source === 'native') {
          questionsHtml = h`
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div class="sect-lbl">Pertanyaan</div><button type="button" class="btn-sm-outline" data-action="experience-add-q" ${allUsed ? h`disabled title="Maksimal 1 pertanyaan per kategori"` : ''}>${App.icon('Plus', 12)} Tambah Pertanyaan</button></div>
            ${(s.questions || []).length === 0 ? ui.emptyState({ title: 'Belum ada pertanyaan', hint: 'Survey native membutuhkan 1 pertanyaan Rating sebelum dapat dipublikasikan.' }) : ''}
            <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:8px">${(s.questions || []).map(function (q, i) {
              var locked = q.type === 'rating';
              return h`<div><div style="display:flex;gap:8px;align-items:center"><input class="input" style="flex:1" data-e3-qtext="${i}" value="${q.q}">
                <select class="select" style="width:190px" data-e3-qtype="${i}" ${locked ? h`disabled title="Rating wajib dan tidak bisa diganti kategorinya"` : ''}>
                  ${Object.keys(QUESTION_TYPES).map(function (k) { var taken = k !== q.type && usedTypes[k]; return h`<option value="${k}" ${q.type === k ? h`selected` : ''} ${taken ? h`disabled` : ''}>${QUESTION_TYPES[k]}${taken ? ' (sudah dipakai)' : ''}</option>`; })}
                </select>
                ${locked ? h`<span style="width:34px" aria-hidden="true"></span>` : h`<button type="button" class="btn-sm-ghost" aria-label="Hapus pertanyaan" data-action="experience-del-q" data-i="${i}">${App.icon('Trash2', 13)}</button>`}
              </div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px;padding-left:2px">Jawaban: ${q.type === 'rating' ? ratingHint(s.scale) : ANSWER_HINT[q.type]}</div></div>`;
            })}</div>
            <div style="font-size:10.5px;color:var(--text-300);margin-bottom:14px">Maksimal 1 pertanyaan per kategori · Rating wajib dan selalu di urutan pertama.</div>
            <div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">
              <div style="flex:1;min-width:260px">${ui.toggle({ id: 'experience-wait-anchor', checked: !!s.waitAnchor, label: 'Anchor waktu mulai menunggu (FR-G04)' })}
                <div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.5">${s.waitAnchor ? h`Form menambah pertanyaan opsional <b>"Kapan Anda mulai antre?"</b> setelah Rating. Jamnya dipakai untuk mencocokkan rating dengan data antrean; bila dilewati, sistem memakai jam kirim.${usedTypes.wait ? h` Berbeda dengan pertanyaan Waktu Tunggu (berapa lama menunggu).` : ''}` : h`Aktifkan bila service point ini punya data antrean (sensor/kamera antrean).`}</div></div>
              <div style="display:flex;align-items:center;gap:8px"><span style="font-size:11.5px;color:var(--text-300)">Skala</span>
                <select class="select" style="width:150px" data-e3-scale>${SCALES.map(function (sc) { return h`<option value="${sc}" ${s.scale === sc ? h`selected` : ''}>${sc}</option>`; })}</select></div>
            </div>`;
        } else {
          questionsHtml = h`
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
              ${ui.field({ label: 'Tool Eksternal', span: 1, control: h`<select class="select" data-e3-exttool>${EXTERNAL_TOOLS.map(function (t) { return h`<option value="${t}" ${(s.externalTool || 'Google Forms') === t ? h`selected` : ''}>${t}</option>`; })}</select>` })}
              ${ui.field({ label: 'Metode Integrasi', span: 1, control: h`<select class="select" data-e3-intmethod>${INTEGRATION_METHODS.map(function (m) { return h`<option value="${m}" ${(s.integrationMethod || 'API') === m ? h`selected` : ''}>${m}</option>`; })}</select>` })}
            </div>
            ${ui.inlineNotice({ tone: 'warn', body: 'Konfigurasi akses publik (link/embed) pada tool eksternal menjadi tanggung jawab pelanggan — ESTHINK hanya menarik hasil respons via integrasi ini.' })}`;
        }
        detail = h`
          ${ui.sectionCard({ title: s.name, sub: s.id + ' · ' + s.scale, style: 'margin-bottom:14px', body: h`
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
              ${ui.field({ label: 'Nama Survey', required: true, span: 2, control: h`<input class="input" data-e3-field="name" value="${s.name}">` })}
              ${ui.field({ label: 'Outlet', span: 2, control: h`<select class="select" data-e3-field="outletId">${OUTLETS.map(function (o) { return h`<option value="${o.id}" ${s.outletId === o.id ? h`selected` : ''}>${o.name}</option>`; })}</select>` })}
              ${ui.field({ label: 'Zona', span: 1, control: h`<select class="select" data-e3-field="zone"><option value="—" ${s.zone === '—' ? h`selected` : ''}>—</option>${(D.zonesForOutlet ? D.zonesForOutlet(s.outletId) : []).map(function (z) { return h`<option value="${z.name}" ${s.zone === z.name ? h`selected` : ''}>${z.name}</option>`; })}</select>` })}
              ${ui.field({ label: 'Service Point', span: 1, control: h`<select class="select" data-e3-field="sp"><option value="—" ${s.sp === '—' ? h`selected` : ''}>—</option>${(D.servicePointsForOutlet ? D.servicePointsForOutlet(s.outletId) : []).map(function (p) { return h`<option value="${p.name}" ${s.sp === p.name ? h`selected` : ''}>${p.name}</option>`; })}</select>` })}
              ${ui.field({ label: 'Mulai Aktif', span: 1, hint: 'Kosongkan = mulai saat dipublikasikan', control: h`<input type="date" class="input" data-e3-field="activeFrom" value="${period.from}">` })}
              ${ui.field({ label: 'Berakhir Aktif', span: 1, hint: 'Kosongkan = berjalan terus', error: periodErr, control: h`<input type="date" class="input" data-e3-field="activeTo" value="${period.to}" ${period.from ? h`min="${period.from}"` : ''}>` })}
            </div>
            ${clash ? h`<div style="margin-bottom:6px">${ui.inlineNotice({ tone: 'warn', body: h`Periode ini beririsan dengan <b>${clash.name}</b> di outlet yang sama (${fmtDate(periodOf(clash).from) || 'saat dipublikasikan'} – ${fmtDate(periodOf(clash).to) || 'tanpa tanggal akhir'}). Satu outlet hanya boleh punya satu survei aktif; atur tanggal agar tidak beririsan sebelum dipublikasikan.` })}</div>` : ''}
            <div class="sect-lbl" style="margin:14px 0 8px">Sumber Survey (FR-G09)</div>
            <div style="display:flex;gap:18px;margin-bottom:10px;flex-wrap:wrap">
              ${[['native', 'ESTHINK Native Form (QR/kiosk)'], ['external', 'Integrasi tool eksternal']].map(function (p) { return h`<label style="display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--text-200);cursor:pointer"><input type="radio" class="input" name="source" value="${p[0]}" data-e3-source ${s.source === p[0] ? h`checked` : ''} style="width:15px;height:15px;accent-color:var(--cyan)">${p[1]}</label>`; })}
            </div>
            <div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', body: 'Hanya satu sumber CSAT aktif per outlet/zona/service point untuk mencegah double counting; perubahan sumber tercatat di audit log.' })}</div>
            ${questionsHtml}
          ` })}
          ${ui.sectionCard({ title: 'QR / Kiosk URL', sub: 'FR-G02 — untuk ditempel di service point atau ditampilkan di kiosk', body: h`
            <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap">
              <svg width="128" height="128" viewBox="0 0 128 128" style="background:#fff;border-radius:6px;flex-shrink:0;border:1px solid var(--border-base)">${qrCells(s.qr || s.id).map(function (on, i) { return on ? h`<rect x="${(i % 8) * 16}" y="${Math.floor(i / 8) * 16}" width="16" height="16" fill="#111827"></rect>` : ''; })}</svg>
              <div style="flex:1;min-width:200px">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">${App.icon('QrCode', 13, { style: 'color:var(--cyan)' })}<span style="font-size:12.5px;font-family:var(--font-mono);color:var(--text-100)">${s.qr}</span></div>
                <div style="font-size:11px;color:var(--text-300);margin-bottom:14px">Setiap scan/akses membawa konteks outlet · zona · service point sesuai konfigurasi survey ini.</div>
                <div style="display:flex;gap:8px"><button type="button" class="btn-sm" data-action="experience-preview">${App.icon('Eye', 13)} Preview Form</button><button type="button" class="btn-sm-outline" data-action="experience-copy">${App.icon('Copy', 13)} Salin URL</button></div>
              </div>
            </div>` })}`;
      }
      return ui.esthinkPage({
        title: 'CSAT — Survey Builder', subtitle: 'Susun survei, pilih sumber native/eksternal, dan buat QR/kiosk URL',
        domain: 'Retail & F&B',
        tabs: [{ id: 'dashboard', label: 'CSAT Dashboard' }, { id: 'survey', label: 'Survey Builder' }], activeTab: 'survey',
        actions: h`<button type="button" class="btn-sm" data-action="experience-create">${App.icon('Plus', 13)} Buat Survey</button>`,
        body: h`<div class="g12">${ui.sectionCard({ title: 'Daftar Survey', sub: st.surveys.length + ' survey', pad: false, body: listBody })}<div>${detail}</div></div>`
      });
    }

    function destroyCharts() { chartDestroys.forEach(function (d) { try { d(); } catch (e) {} }); chartDestroys = []; }
    function render() {
      if (disposed) return;
      destroyCharts();
      el.innerHTML = String(st.tab === 'survey' ? renderSurvey() : renderDashboard());
      if (st.tab === 'dashboard' && st.mock === 'ready') {
        var c1 = el.querySelector('[data-e3-chart1]'), c2 = el.querySelector('[data-e3-chart2]');
        if (c1 && window.__experienceChart) window.__experienceChart(c1, { height: 210, legend: false, categories: (D.csatTrend || []).map(function (d) { return d.d; }), bar: { name: 'Respons', data: (D.csatTrend || []).map(function (d) { return d.resp; }), color: '#A78BFA' }, line: { name: 'CSAT', data: (D.csatTrend || []).map(function (d) { return d.csat; }), color: '#5821B6' }, yLeft: { min: 0, max: 5, tickAmount: 5 } }).then(function (d) { if (!disposed) chartDestroys.push(d); }).catch(function () {});
        if (c2 && window.__experienceChart) window.__experienceChart(c2, { height: 190, legend: false, categories: CORR.map(function (d) { return d.d; }), line: { name: 'CSAT', data: CORR.map(function (d) { return d.csat; }), color: '#5821B6' }, line2: { name: 'Antrean rata-rata', data: CORR.map(function (d) { return d.queue; }), color: 'var(--warn)', dashed: true }, yLeft: { min: 0, max: 5, tickAmount: 5 } }).then(function (d) { if (!disposed) chartDestroys.push(d); }).catch(function () {});
      }
    }

    function selectSurvey(id) { st.selectedId = (st.selectedId === id ? null : id); render(); }
    function addQuestion() {
      var s = sel(); if (!s) return;
      var used = {}; (s.questions || []).forEach(function (q) { used[q.type] = true; });
      var type = TYPE_ORDER.find(function (t) { return !used[t]; });
      if (!type) return;
      var q = { q: DEFAULT_Q[type], type: type };
      patch({ questions: type === 'rating' ? [q].concat(s.questions || []) : (s.questions || []).concat([q]) });
      render();
    }
    function setSource(v) {
      var s = sel(); if (!s) return;
      var qs = s.questions;
      if (v === 'native' && !(qs || []).some(function (q) { return q.type === 'rating'; })) qs = [{ q: DEFAULT_Q.rating, type: 'rating' }].concat(qs || []);
      patch({ source: v, questions: qs });
      render();
    }
    function updateQuestion(i, p) {
      var s = sel(); if (!s) return;
      patch({ questions: (s.questions || []).map(function (q, idx) { return idx === i ? Object.assign({}, q, p) : q; }) });
    }
    function openCreate() {
      var form = { name: '', source: 'native', outletId: 'OUT-01' };
      function formBody(err) {
        return h`
          ${ui.field({ label: 'Nama Survey', required: true, error: err || '', control: h`<input class="input" data-e3-new-name="" placeholder="cth. Kepuasan Checkout — Flagship" value="${form.name}">` })}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
            ${ui.field({ label: 'Sumber', span: 1, control: h`<select class="select" data-e3-new-source"><option value="native" ${form.source === 'native' ? h`selected` : ''}>ESTHINK Native Form</option><option value="external" ${form.source === 'external' ? h`selected` : ''}>Integrasi Eksternal</option></select>` })}
            ${ui.field({ label: 'Outlet', span: 1, control: h`<select class="select" data-e3-new-outlet">${OUTLETS.map(function (o) { return h`<option value="${o.id}" ${form.outletId === o.id ? h`selected` : ''}>${o.name}</option>`; })}</select>` })}
          </div>`;
      }
      var handle = ui.modal.open({
        title: 'Buat Survey Baru', sub: 'Konfigurasi detail dapat dilengkapi setelah survey dibuat', width: 520,
        body: formBody(''),
        footer: h`<button type="button" class="btn-sm-outline" data-va3-action="cancel">Batal</button><button type="button" class="btn-sm" data-va3-action="save">Simpan</button>`,
        onAction: function (action) {
          if (action === 'cancel') { handle.close(); return; }
          if (action !== 'save') return;
          if (!form.name.trim()) {
            handle.setBody(formBody('Nama survey wajib diisi'));
            wireForm(); return;
          }
          var id = 'CS-' + Math.floor(100 + Math.random() * 900);
          var created = {
            id: id, name: form.name.trim(), source: form.source, scale: '1–5 ⭐', outletId: form.outletId,
            zone: '—', sp: '—', activeFrom: '', activeTo: '', responses: 0, avg: 0,
            qr: 'esthink.app/s/' + id.toLowerCase(), waitAnchor: false,
            questions: form.source === 'native' ? [{ q: 'Seberapa puas Anda dengan layanan hari ini?', type: 'rating' }] : [],
            externalTool: form.source === 'external' ? 'Google Forms' : undefined,
            integrationMethod: form.source === 'external' ? 'API' : undefined
          };
          st.surveys = [created].concat(st.surveys);
          st.selectedId = id;
          handle.close();
          if (ui.toast) ui.toast('success', 'Survey berhasil dibuat');
          render();
        }
      });
      function wireForm() {
        var root = handle.el;
        var nm = root.querySelector('[data-e3-new-name]');
        if (nm) nm.addEventListener('input', function () { form.name = nm.value; });
        var src = root.querySelector('[data-e3-new-source]');
        if (src) src.addEventListener('change', function () { form.source = src.value; });
        var out = root.querySelector('[data-e3-new-outlet]');
        if (out) out.addEventListener('change', function () { form.outletId = out.value; });
      }
      wireForm();
    }

    function onClick(e) {
      var t = e.target.closest ? e.target.closest('[data-va3-page-tab]') : null;
      if (t) { st.tab = t.getAttribute('data-va3-page-tab'); render(); return; }
      var a = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!a) return;
      var act = a.getAttribute('data-action');
      var s = sel();
      if (act === 'experience-retry') { mockReload(); render(); }
      else if (act === 'experience-goto-survey') { st.tab = 'survey'; render(); }
      else if (act === 'experience-all-outlets') { st.outlet = 'all'; render(); }
      else if (act === 'experience-select') { selectSurvey(a.getAttribute('data-id')); }
      else if (act === 'experience-create') { openCreate(); }
      else if (act === 'experience-add-q') { addQuestion(); }
      else if (act === 'experience-del-q') { if (s) { patch({ questions: (s.questions || []).filter(function (_, idx) { return idx !== Number(a.getAttribute('data-i')); }) }); render(); } }
      else if (act === 'experience-preview') {
        if (!s) return;
        window.__experienceSurvey = JSON.parse(JSON.stringify(s));
        ctx.navigate('esthink-csat-form', { survey: window.__experienceSurvey });
      } else if (act === 'experience-copy') {
        if (!s) return;
        if (navigator.clipboard && navigator.clipboard.writeText) { try { navigator.clipboard.writeText(s.qr).catch(function () {}); } catch (err) {} }
        if (ui.toast) ui.toast('success', 'URL disalin: ' + s.qr);
      }
    }
    function onKey(e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-action') === 'experience-select') {
        e.preventDefault(); selectSurvey(e.target.getAttribute('data-id'));
      }
    }
    function onInput(e) {
      var t = e.target;
      if (t.getAttribute && t.getAttribute('data-e3-qtext') != null) { updateQuestion(Number(t.getAttribute('data-e3-qtext')), { q: t.value }); return; }
      if (t.getAttribute && t.getAttribute('data-e3-field') === 'name') { patch({ name: t.value }); var lbl = el.querySelector('[data-e3-name-title]'); return; }
    }
    function onChange(e) {
      var t = e.target;
      if (t.getAttribute && t.getAttribute('data-e3-qtext') != null) { render(); return; }
      if (t.getAttribute && t.getAttribute('data-e3-qtype') != null) { updateQuestion(Number(t.getAttribute('data-e3-qtype')), { type: t.value }); render(); return; }
      if (t.getAttribute && t.getAttribute('data-e3-scale') != null) { patch({ scale: t.value }); render(); return; }
      if (t.getAttribute && t.getAttribute('data-e3-exttool') != null) { patch({ externalTool: t.value }); render(); return; }
      if (t.getAttribute && t.getAttribute('data-e3-intmethod') != null) { patch({ integrationMethod: t.value }); render(); return; }
      if (t.hasAttribute && t.hasAttribute('data-e3-source')) { setSource(t.value); return; }
      var f = t.getAttribute && t.getAttribute('data-e3-field');
      if (f === 'name') { render(); return; }
      if (f === 'outletId') { patch({ outletId: t.value, zone: '—', sp: '—' }); render(); return; }
      if (f === 'zone') { patch({ zone: t.value }); render(); return; }
      if (f === 'sp') { patch({ sp: t.value }); render(); return; }
      if (f === 'activeFrom') { patch({ activeFrom: t.value }); render(); return; }
      if (f === 'activeTo') { patch({ activeTo: t.value }); render(); return; }
    }
    function onOutlet(e) {
      var wrap = e.target.closest ? e.target.closest('[data-va3-outlet]') : null;
      if (wrap && e.detail && e.detail.value != null) { st.outlet = e.detail.value; render(); }
    }
    function onToggle(e) {
      if (e.target && e.target.id === 'experience-wait-anchor') { patch({ waitAnchor: !!e.target.checked }); render(); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onChange);
    el.addEventListener('va3:outlet-change', onOutlet);
    el.addEventListener('va3:toggle', onToggle);

    render();
    mockReload();
    // mockReload already renders via timer; initial render shows loading state.

    return function () {
      disposed = true;
      timers.forEach(clearTimeout);
      destroyCharts();
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('input', onInput);
      el.removeEventListener('change', onChange);
      el.removeEventListener('va3:outlet-change', onOutlet);
      el.removeEventListener('va3:toggle', onToggle);
    };
  });
})();
