// Chat page — port of HEAD:src/screens/AIChat.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/aiSettings.js, lib/aiThreads.js, lib/aiEngine.js. Markdown via
// the chat-markdown.js helper (App.load), loaded before anything renders.
App.page('chat', async function (el, ctx) {
  var h = App.h;
  var SET = null, THR = null, ENG = null, ED = null;
  try {
    await App.load('js/pages/esopt/platform/utils/chat-markdown.js');
    SET = await App.lib('lib/aiSettings.js');
    THR = await App.lib('lib/aiThreads.js');
    ENG = await App.lib('lib/aiEngine.js');
    // ESTHINK saja: data contoh lokal untuk jawaban bersitasi. ESOPT tidak memuatnya.
    if (ctx.state && ctx.state.shell === 'esthink') {
      try { ED = await App.lib('lib/esthinkData.js'); } catch (e) { ED = null; }
    }
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var MD = window.ChatMarkdownRender;

  var auth = (ctx.state && ctx.state.auth) || null;
  var who = (auth && auth.email) || 'anon';
  var tenantId = ctx.tenantId || null;
  var isEsthink = !!(ctx.state && ctx.state.shell === 'esthink');

  var FAQ = [
    { t: 'Cari aset yang perlu di-scale up', a: '**3 aset mendekati kapasitas:**\n- **SRV-JKT-APP-01** — RAM 88%, disk 84% (proyeksi penuh ~21 hari)\n- **WAN Link JKT–SBY** — utilisasi 91% (proyeksi penuh ~14 hari)\n- **FW-JKT-02** — CPU 92%\n\n➡️ Rekomendasi: tambah RAM / upgrade link. Detail di menu **Capacity**.' },
    { t: 'Cari perangkat yang sedang down / bermasalah', a: '**2 perangkat down:**\n- **DSW-JKT-03** — Jakarta Pusat (down 43m)\n- **DSW-SBY-03** — Surabaya\n\n3 alert kritis aktif. Detail di **Alert Center**.' },
    { t: 'Cari sertifikat SSL yang akan kedaluwarsa', a: '**2 sertifikat kritis:**\n- **noc.lintastol.test** — 6 hari lagi\n- **vpn.lintastol.test** — sudah kedaluwarsa (-4 hari)\n\n➡️ Segera perpanjang. Detail di **SSL Certificates**.' },
    { t: 'Cari kendaraan idle / BBM rendah', a: '**BBM rendah:** B 1122 JMT (12%), BK 6677 JMT (5%).\n**Idle >30 menit:** D 5566 JMT (Bandung).\n\nDetail di **Live Map**.' },
    { t: 'Ringkas kerugian downtime bulan ini', a: 'Estimasi kerugian downtime **Mei 2026 ≈ Rp 78 jt** (kritis 6,3 jam × tarif kritikalitas). Proyeksi penalti SLA: Rp 12 jt.\n\nDetail di **Dashboard Finansial**.' },
  ];
  var MENU_TEXT = '**Mode statis / FAQ aktif** — tanpa memanggil LLM (mis. deployment air-gapped atau kuota tenant habis).\n\nKetik **angka** pilihan Anda:\n' +
    FAQ.map(function (f, i) { return '**' + (i + 1) + '.** ' + f.t; }).join('\n') +
    '\n**0.** Kembali ke menu\n\n_Ketik angka pilihan Anda…_';
  function staticReply(q) {
    var s = q.trim().toLowerCase();
    if (s === '' || s === '0' || s === 'menu' || s === 'kembali') return MENU_TEXT;
    var n = parseInt(s, 10);
    if (!isNaN(n) && FAQ[n - 1]) {
      return '**' + n + '. ' + FAQ[n - 1].t + '**\n\n' + FAQ[n - 1].a + '\n\n———\nKetik **angka lain**, atau **0** untuk kembali ke menu.';
    }
    return '⚠️ Pilihan "' + q.trim() + '" tidak dikenali.\n\n' + MENU_TEXT;
  }
  var EXAMPLES_ESOPT = [
    'Device mana yang paling sering down minggu ini?',
    'Berapa total kerugian downtime bulan ini dalam rupiah?',
    'Kendaraan mana yang idle lebih dari 2 jam hari ini di Bandung?',
    'Tunjukkan aset dengan utilisasi di bawah 5% selama 30 hari terakhir',
  ];
  var EXAMPLES_ESTHINK = [
    'Outlet mana yang konversinya paling rendah minggu ini?',
    'Jam berapa antrean paling menumpuk di Kelapa Gading Flagship?',
    'Zona mana yang ramai dilewati tapi jarang menghasilkan penjualan?',
    'Bandingkan CSAT Kopi Lumbung Kemang dengan outlet café lain bulan ini',
  ];
  var EXAMPLES = isEsthink ? EXAMPLES_ESTHINK : EXAMPLES_ESOPT;

  // ----- ESTHINK saja: jawaban lokal bersitasi, tanpa panggilan LLM -----
  // Ruang lingkup: hanya shell ESTHINK. Pertanyaan klinis dan saran
  // kredit/investasi selalu ditolak. Jawaban hanya memakai outlet milik
  // pengguna (auth.outlets; manager demo: OUT-04). Angka diambil dari data
  // contoh lokal dengan cap waktu yang sama untuk teks dan sitasi.
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var estAuth = (ctx.state && ctx.state.auth) || {};
  var estRole = String(estAuth.esthinkRole || estAuth.role || (ctx.state && ctx.state.role) || '').trim().toLowerCase();
  var isOutletMgr = estRole === 'outlet_mgr';
  var KNOWN_ESTHINK_ROLES = ['outlet_mgr', 'executive', 'finance', 'company_user'];
  var canApproveNarrative = !isOutletMgr && KNOWN_ESTHINK_ROLES.indexOf(estRole) >= 0;
  var myOutletIds = isOutletMgr ? (Array.isArray(estAuth.outlets) ? estAuth.outlets.map(function (v) { return String(v); }) : []) : null;
  var estOutlets = ED && ED.OUTLETS ? ED.OUTLETS.slice() : [];
  if (myOutletIds) {
    estOutlets = estOutlets.filter(function (o) { return myOutletIds.indexOf(String(o.id)) >= 0 || myOutletIds.indexOf(String(o.name)) >= 0; });
  }
  var estByName = {};
  estOutlets.forEach(function (o) { estByName[String(o.name).toLowerCase()] = o; });
  var estStamp = 'simulasi · 14 Des 2026 09:11 WIB';
  var ESTHINK_SRC = {
    live: { label: 'Metric Engine (simulasi) · LIVE_TODAY', range: estStamp, metric: 'pengunjung, conversion' },
    queue: { label: 'Metric Engine (simulasi) · QUEUES', range: estStamp, metric: 'antrean, tunggu rata-rata' },
    csat: { label: 'Metric Engine (simulasi) · CSAT_RESPONSES', range: estStamp, metric: 'CSAT, jumlah respons' }
  };
  var CLINICAL_RE = /(klinis|klinik|medis|pasien|diagnos|penyakit|obat|terapi|rawat\s*inap|rawat\s*jalan|dokter|sakit|gejala|triage|konsultasi\s*medis)/i;
  var FINANCE_ADVICE_RE = /(investasi|invest|kredit|saham|obligasi|reksa\s*dana|portofolio|pinjaman|bunga\s*pinjaman|harus\s*(beli|jual|invest)|sebaiknya\s*invest|layak\s*(kredit|pinjam))/i;
  var ESOPT_ONLY_RE = /(perangkat|server|downtime|kendaraan|armada|ssl|sertifikat|kapasitas\s*aset|utilisasi|bandwidth|jaringan)/i;
  function estAnswer(q) {
    var s = String(q || '').trim();
    var low = s.toLowerCase();
    if (CLINICAL_RE.test(s)) {
      return { kind: 'refused', text: 'Maaf, saya tidak dapat menjawab pertanyaan klinis atau medis. Chat ini hanya untuk data operasional ESTHINK (traffic, antrean, konversi, dan CSAT outlet). Untuk kebutuhan medis, hubungi tenaga kesehatan yang berwenang.' };
    }
    if (FINANCE_ADVICE_RE.test(s)) {
      return { kind: 'refused', text: 'Maaf, saya tidak dapat memberi saran investasi atau kredit. Saya hanya dapat menampilkan angka yang sudah dicatat pada data outlet Anda beserta sumbernya.' };
    }
    if (ESOPT_ONLY_RE.test(s)) {
      return { kind: 'refused', text: 'Pertanyaan itu berada di luar ruang lingkup ESTHINK. Saya hanya menjawab tentang traffic, antrean, konversi, revenue per zona, dan CSAT outlet Anda.' };
    }
    var LT = (ED && ED.LIVE_TODAY) || {};
    function fmt(n) { return Number(n || 0).toLocaleString('id-ID'); }
    function want(o) { return estOutlets.some(function (x) { return x.id === o.id; }); }
    function rowFor(o) { return LT[o.id] || null; }
    function zeroLeakNote() { return myOutletIds ? ' (hanya outlet Anda)' : ''; }
    if (/(konversi|conversion)/i.test(s)) {
      var rows = estOutlets.filter(function (o) { return rowFor(o) && o.status === 'active'; }).map(function (o) { return { o: o, r: rowFor(o) }; }).sort(function (a, b) { return a.r.conv - b.r.conv; });
      if (!rows.length) return { kind: 'unverified', text: 'Tidak ada data konversi untuk outlet Anda pada cap waktu simulasi ini. Status: tidak terverifikasi — tidak ada angka yang ditampilkan.' };
      var w = rows[0];
      return { kind: 'answer', text: 'Outlet dengan konversi terendah' + zeroLeakNote() + ': **' + w.o.name + '** — conversion **' + String(w.r.conv).replace('.', ',') + '%**, pengunjung ' + fmt(w.r.visitors) + '. Dibandingkan ' + rows.length + ' outlet pada data yang sama (' + estStamp + ').', citations: [ESTHINK_SRC.live] };
    }
    if (/(antre|antrean|queue|menumpuk|tunggu)/i.test(s)) {
      var qs = ((ED && ED.QUEUES) || []).filter(function (x) { return estOutlets.some(function (o) { return o.id === x.outletId; }); });
      if (!qs.length) return { kind: 'unverified', text: 'Tidak ada data antrean untuk outlet Anda pada cap waktu simulasi ini. Status: tidak terverifikasi — tidak ada angka yang ditampilkan.' };
      var lines = qs.slice().sort(function (a, b) { return b.length - a.length; }).slice(0, 3).map(function (x) { return '- **' + x.sp + '** (' + (estByName[String(x.outlet || '').toLowerCase()] ? x.outlet : (estOutlets.filter(function (o) { return o.id === x.outletId; })[0] || {}).name || x.outletId) + ') — antrean **' + x.length + '**, tunggu rata-rata **' + x.avgWait + '** (SLA ' + x.sla + ')'; });
      return { kind: 'answer', text: 'Antrean tertinggi' + zeroLeakNote() + ' (' + estStamp + '):\n' + lines.join('\n'), citations: [ESTHINK_SRC.queue] };
    }
    if (/(csat|kepuasan|respons)/i.test(s)) {
      var cs = ((ED && ED.CSAT_RESPONSES) || []).filter(function (x) { return estOutlets.some(function (o) { return o.id === x.outletId || String(o.name).toLowerCase() === String(x.outlet || '').toLowerCase(); }); });
      if (!cs.length) return { kind: 'unverified', text: 'Tidak ada data CSAT untuk outlet Anda pada cap waktu simulasi ini. Status: tidak terverifikasi — tidak ada angka yang ditampilkan.' };
      var avg = cs.reduce(function (a, x) { return a + Number(x.rating || 0); }, 0) / cs.length;
      return { kind: 'answer', text: 'CSAT rata-rata dari ' + cs.length + ' respons contoh' + zeroLeakNote() + ': **' + String(Math.round(avg * 10) / 10).replace('.', ',') + '** dari 5 (' + estStamp + ').', citations: [ESTHINK_SRC.csat] };
    }
    if (/(pengunjung|traffic|ramai|visit)/i.test(s)) {
      var rows2 = estOutlets.filter(function (o) { return rowFor(o) && o.status === 'active'; }).map(function (o) { return { o: o, r: rowFor(o) }; }).sort(function (a, b) { return b.r.visitors - a.r.visitors; });
      if (!rows2.length) return { kind: 'unverified', text: 'Tidak ada data pengunjung untuk outlet Anda pada cap waktu simulasi ini. Status: tidak terverifikasi — tidak ada angka yang ditampilkan.' };
      var top = rows2[0];
      return { kind: 'answer', text: 'Pengunjung tertinggi' + zeroLeakNote() + ': **' + top.o.name + '** — ' + fmt(top.r.visitors) + ' pengunjung, conversion ' + String(top.r.conv).replace('.', ',') + '% (' + estStamp + ').', citations: [ESTHINK_SRC.live] };
    }
    var named = estOutlets.filter(function (o) { return low.indexOf(String(o.name).toLowerCase()) >= 0; });
    if (named.length) {
      var o = named[0];
      var rr = rowFor(o);
      if (!rr) return { kind: 'unverified', text: 'Data untuk ' + o.name + ' tidak tersedia pada cap waktu simulasi ini. Status: tidak terverifikasi — tidak ada angka yang ditampilkan.' };
      return { kind: 'answer', text: '**' + o.name + '** (' + (o.city || '') + '): pengunjung ' + fmt(rr.visitors) + ', conversion ' + String(rr.conv).replace('.', ',') + '% (' + estStamp + ').', citations: [ESTHINK_SRC.live] };
    }
    return { kind: 'unverified', text: 'Saya tidak menemukan data yang cocok untuk pertanyaan itu pada outlet Anda. Status: tidak terverifikasi — tidak ada angka yang ditampilkan. Coba tanyakan tentang konversi, antrean, pengunjung, atau CSAT outlet Anda.' };
  }

  var estTokens = function (q, a) { return Math.ceil((((q || '').length) + ((a || '').length)) / 4); };
  function now() {
    try { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  var histOpenInit = true;
  try { histOpenInit = localStorage.getItem('atlasone_aichat_histopen') !== '0'; } catch (e) {}

  var st = {
    msgs: [], input: '', phase: 'idle', simOutcome: 'normal',
    activeCitations: [],
    narrativeStatus: 'idle', draftText: '', lastEst: null,
    settings: Object.assign({}, SET.DEFAULT_LIMITS, { source: 'company' }),
    usage: { hits: 0, tokens: 0 },
    threads: [], activeId: null, activeIdRef: null,
    hoverId: null, editId: null, editText: '',
    histOpen: histOpenInit, disposed: false,
    thinkTimer: null, streamTimer: null, abort: false,
  };

  function busy() { return st.phase !== 'idle'; }
  function quotaExhausted() {
    return st.usage.hits >= st.settings.maxHits || (st.settings.maxTokens > 0 && st.usage.tokens >= st.settings.maxTokens);
  }
  function inStatic() { return Boolean(st.settings.staticMode && quotaExhausted()); }

  function persistThreads() {
    try { THR.saveThreads(tenantId, who, st.threads); } catch (e) {}
  }
  function syncActiveThread() {
    if (!st.msgs.length || st.disposed) return;
    var title = THR.threadTitle(st.msgs);
    var id = st.activeIdRef;
    if (!id) {
      id = THR.newThreadId();
      st.activeIdRef = id;
      st.activeId = id;
    }
    var exists = st.threads.some(function (t) { return t.id === id; });
    if (exists) {
      st.threads = st.threads.map(function (t) {
        return t.id === id ? Object.assign({}, t, { title: t.renamed ? t.title : title, msgs: st.msgs, updatedAt: Date.now() }) : t;
      });
    } else {
      st.threads = [{ id: id, title: title, msgs: st.msgs, createdAt: Date.now(), updatedAt: Date.now() }].concat(st.threads);
    }
    persistThreads();
  }
  function bumpUsage(tokens) {
    st.usage = { hits: st.usage.hits + 1, tokens: st.usage.tokens + (tokens || 0) };
    try { localStorage.setItem(SET.usageKey(tenantId, who), JSON.stringify(Object.assign({}, st.usage, { date: SET.todayKey() }))); } catch (e) {}
  }

  // initial load (effect on tenant/user)
  try { st.settings = SET.resolveLimit(tenantId, { email: who, group: (auth && auth.group) || undefined }); } catch (e) {}
  try { st.usage = SET.loadAiUsage(tenantId, who); } catch (e) {}
  try { st.threads = THR.loadThreads(tenantId, who) || []; } catch (e) { st.threads = []; }
  // ESTHINK: jangan tampilkan jawaban ESOPT lama dari riwayat (cegah bocor lintas lingkup).
  if (isEsthink) {
    st.threads = st.threads.map(function (t) {
      return Object.assign({}, t, { msgs: (t.msgs || []).filter(function (m) { return m.role === 'user' || m.estKind; }) });
    });
  }

  function stopTimers() {
    st.abort = true;
    if (st.thinkTimer) { clearTimeout(st.thinkTimer); st.thinkTimer = null; }
    if (st.streamTimer) { clearInterval(st.streamTimer); st.streamTimer = null; }
  }
  function patchLastAi(patch) {
    for (var i = st.msgs.length - 1; i >= 0; i--) {
      if (st.msgs[i].role === 'ai') {
        var p = typeof patch === 'function' ? patch(st.msgs[i]) : patch;
        st.msgs[i] = Object.assign({}, st.msgs[i], p || {});
        break;
      }
    }
    syncActiveThread();
    render();
  }
  function streamAnswer(full, citations, q) {
    var tokens = String(full).split(/(\s+)/);
    var idx = 0;
    st.abort = false;
    st.phase = 'streaming';
    st.msgs = st.msgs.concat([{ role: 'ai', text: '', ts: now(), streaming: true, q: q }]);
    syncActiveThread();
    render();
    st.streamTimer = setInterval(function () {
      if (st.disposed) { clearInterval(st.streamTimer); st.streamTimer = null; return; }
      if (st.abort) { clearInterval(st.streamTimer); st.streamTimer = null; return; }
      idx += 2;
      patchLastAi({ text: tokens.slice(0, idx).join('') });
      if (idx >= tokens.length) {
        clearInterval(st.streamTimer); st.streamTimer = null;
        patchLastAi({ streaming: false, citations: citations });
        st.activeCitations = citations || [];
        st.phase = 'idle';
        bumpUsage(estTokens(q, full));
        syncActiveThread();
        render();
      }
    }, 38);
  }
  function pushAiError(errType, q) {
    st.msgs = st.msgs.concat([{ role: 'ai', isError: true, errType: errType, q: q, ts: now() }]);
    syncActiveThread();
    render();
  }
  function send(text) {
    var q = (text || '').trim();
    if (!q || busy() || st.disposed) return;
    if (isEsthink) {
      st.msgs = st.msgs.concat([{ role: 'user', text: q, ts: now() }]);
      st.input = '';
      var est = estAnswer(q);
      if (est.kind === 'refused') {
        st.msgs = st.msgs.concat([{ role: 'ai', text: est.text, ts: now(), estKind: 'refused', q: q }]);
        st.activeCitations = [];
      } else if (est.kind === 'unverified') {
        st.msgs = st.msgs.concat([{ role: 'ai', text: est.text, ts: now(), estKind: 'unverified', q: q }]);
        st.activeCitations = [];
      } else {
        st.msgs = st.msgs.concat([{ role: 'ai', text: est.text, ts: now(), estKind: 'answer', citations: est.citations || [], q: q }]);
        st.activeCitations = est.citations || [];
        st.lastEst = est;
        st.draftText = '';
        if (st.narrativeStatus === 'approved') st.narrativeStatus = 'idle';
      }
      st.phase = 'thinking';
      syncActiveThread();
      render();
      st.thinkTimer = setTimeout(function () { st.thinkTimer = null; st.phase = 'idle'; render(); }, 120);
      return;
    }
    if (quotaExhausted()) {
      st.msgs = st.msgs.concat([{ role: 'user', text: q, ts: now() }]);
      st.input = '';
      if (st.settings.staticMode) {
        st.msgs = st.msgs.concat([{ role: 'ai', text: staticReply(q), ts: now() }]);
      } else {
        st.msgs = st.msgs.concat([{ role: 'ai', isError: true, errType: 'quota', q: q, ts: now() }]);
      }
      syncActiveThread();
      render();
      return;
    }
    st.msgs = st.msgs.concat([{ role: 'user', text: q, ts: now() }]);
    st.input = '';
    st.abort = false;
    st.phase = 'thinking';
    syncActiveThread();
    render();
    st.thinkTimer = setTimeout(function () {
      st.thinkTimer = null;
      if (st.disposed) return;
      if (st.abort) { st.phase = 'idle'; render(); return; }
      if (st.simOutcome !== 'normal') {
        var o = st.simOutcome;
        st.simOutcome = 'normal';
        st.phase = 'idle';
        pushAiError(o, q);
        return;
      }
      var ans = null;
      try { ans = ENG.answerFor(q); } catch (e) {}
      if (!ans) { st.phase = 'idle'; pushAiError('nodata', q); return; }
      streamAnswer(ans.text, ans.citations, q);
    }, 600);
  }
  function retry(q) { if (!busy()) send(q); }
  function stopGenerating() {
    var wasStreaming = st.phase === 'streaming';
    stopTimers();
    if (wasStreaming) patchLastAi(function (prev) { return prev.streaming ? { streaming: false, stopped: true } : {}; });
    st.phase = 'idle';
    syncActiveThread();
    render();
  }
  function newChat() {
    stopTimers();
    st.phase = 'idle';
    st.msgs = [];
    st.activeIdRef = null;
    st.activeId = null;
    st.activeCitations = [];
    st.input = '';
    render();
  }
  function openThread(t) {
    stopTimers();
    st.phase = 'idle';
    st.activeIdRef = t.id;
    st.activeId = t.id;
    st.msgs = t.msgs || [];
    st.activeCitations = [];
    render();
  }
  function delThread(id) {
    st.threads = st.threads.filter(function (t) { return t.id !== id; });
    persistThreads();
    if (st.activeIdRef === id) { newChat(); return; }
    render();
  }
  function startRename(t) { st.editId = t.id; st.editText = t.title; render(); }
  function cancelRename() { st.editId = null; st.editText = ''; render(); }
  function commitRename() {
    if (!st.editId) return;
    var id = st.editId;
    var title = (st.editText || '').trim() || 'Chat baru';
    st.threads = st.threads.map(function (t) { return t.id === id ? Object.assign({}, t, { title: title, renamed: true }) : t; });
    persistThreads();
    st.editId = null;
    st.editText = '';
    render();
  }
  function toggleHist(open) {
    st.histOpen = open;
    try { localStorage.setItem('atlasone_aichat_histopen', open ? '1' : '0'); } catch (e) {}
    render();
  }

  var ERR = {
    failed: { icon: 'AlertTriangle', color: 'var(--down)', title: 'Respons gagal', desc: 'AI tidak dapat menyelesaikan jawaban. Silakan coba lagi.' },
    offline: { icon: 'WifiOff', color: 'var(--warn)', title: 'Koneksi terputus', desc: 'Sambungan ke server AI terputus. Periksa jaringan Anda lalu coba lagi.' },
    quota: { icon: 'Ban', color: 'var(--warn)', title: 'Batas harian tercapai', desc: '' },
    nodata: { icon: 'Database', color: 'var(--text-300)', title: 'Data tidak tersedia', desc: 'Belum ada data yang cocok untuk pertanyaan ini. Coba ubah pertanyaan atau periksa modul terkait.' },
  };

  function msgHtml(m) {
    var isUser = m.role === 'user';
    var errBlock = '';
    if (m.isError && m.errType) {
      var E = ERR[m.errType] || ERR.failed;
      var desc = m.errType === 'quota'
        ? 'Kuota AI harian Anda habis (' + st.usage.hits + '/' + st.settings.maxHits + ' pertanyaan). Coba lagi besok atau minta admin menaikkan limit.'
        : E.desc;
      errBlock = h`<div style="display:flex;gap:9px;align-items:flex-start">${icon(E.icon, 16, { style: 'color:' + E.color + ';margin-top:1px;flex-shrink:0' })}<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:600;color:${E.color};margin-bottom:2px">${E.title}</div><div style="font-size:12px;color:var(--text-200);line-height:1.5">${desc}</div>${m.errType !== 'quota' ? h`<button type="button" class="btn-sm-primary" data-action="chat-retry" style="margin-top:8px;display:inline-flex;align-items:center;gap:5px;font-size:11px;opacity:${busy() ? 0.5 : 1}" ${busy() ? h`disabled` : ''}>${icon('RotateCcw', 12)} Coba lagi</button>` : ''}</div></div>`;
    }
    var textBlock = '';
    if (m.text) {
      if (m.isError) textBlock = h`<div style="margin-bottom:${(m.list || m.financial || m.note) ? 10 : 0}px"><span style="white-space:pre-wrap">${m.text}</span></div>`;
      else textBlock = h`<div style="margin-bottom:${(m.list || m.financial || m.note) ? 10 : 0}px">${MD ? MD.render(m.text) : h`${m.text}`}${m.streaming ? h`<span class="stream-caret"></span>` : ''}</div>`;
    }
    var stoppedBlock = m.stopped
      ? h`<div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:11px;color:var(--text-300);font-style:italic">Dihentikan.</span><button type="button" class="btn-sm-primary" data-action="chat-retry" disabled="${busy()}" style="display:inline-flex;align-items:center;gap:5px;font-size:11px;opacity:${busy() ? 0.5 : 1}">${icon('RotateCcw', 12)} Kirim ulang</button></div>`
      : '';
    var listBlock = '';
    if (m.list && m.list.length) {
      listBlock = h`<div style="display:flex;flex-direction:column;gap:8px">${m.list.map(function (item) {
        return h`<div style="display:flex;gap:10px;padding:8px 10px;background:var(--bg-elevated);border-radius:5px;border:1px solid var(--border-dim)"><span style="font-family:var(--font-mono);font-size:14px;font-weight:800;color:var(--cyan);width:20px">${item.rank}</span><div style="flex:1"><div style="font-size:12.5px;font-weight:600;color:var(--text-100);margin-bottom:3px">${item.name}</div><div style="font-size:11.5px;color:var(--text-300);display:flex;gap:12px"><span>${item.site}</span><span>Down <span style="color:var(--down)">${item.downs}x</span></span><span>Total <span style="color:var(--warn)">${item.totalDown}</span></span></div></div></div>`;
      })}</div>`;
    }
    var financialBlock = '';
    if (m.financial) {
      financialBlock = h`<div><div style="font-family:var(--font-display);font-size:22px;font-weight:800;color:var(--down);margin-bottom:10px">${m.financial.total}</div>${(m.financial.breakdown || []).map(function (b) {
        return h`<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border-dim);font-size:12px"><span style="color:var(--text-300)">${b.label}</span><div style="display:flex;gap:12px;font-family:var(--font-mono)"><span style="color:var(--text-300)">${b.hours} × ${b.rate}</span><span style="color:var(--warn);font-weight:600">${b.val}</span></div></div>`;
      })}</div>`;
    }
    var noteBlock = m.note
      ? h`<div style="margin-top:10px;padding:8px 10px;background:rgba(30,58,186,0.06);border-radius:4px;border:1px solid rgba(30,58,186,0.12);font-size:12px;color:var(--text-200);font-style:italic">${icon('Zap', 11, { style: 'color:var(--cyan);margin-right:5px;vertical-align:middle' })}${m.note}</div>`
      : '';
    var citBlock = '';
    if (m.estKind === 'unverified') {
      citBlock = h`<div style="margin-top:8px"><span class="badge badge-warn" style="font-size:10px">tidak terverifikasi</span><span style="font-size:11px;color:var(--text-300);margin-left:6px">tanpa sitasi — tidak ada angka yang dapat dipakai</span></div>`;
    } else if (m.estKind === 'refused') {
      citBlock = h`<div style="margin-top:8px"><span class="badge badge-warn" style="font-size:10px">ditolak — di luar lingkup</span></div>`;
    } else if (m.citations && m.citations.length) {
      citBlock = h`<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:5px">${m.citations.map(function (c) {
        return h`<span class="tag" style="font-size:9.5px;cursor:pointer;color:var(--cyan);border-color:rgba(30,58,186,.2)">${icon('Database', 9, { style: 'margin-right:3px;vertical-align:middle' })}${String(c.label).split(' · ')[0]}</span>`;
      })}</div>`;
    }
    return h`<div style="display:flex;align-items:flex-start;gap:8px;flex-direction:${isUser ? 'row-reverse' : 'row'}">
      <div style="width:24px;height:24px;border-radius:50%;flex-shrink:0;background:${isUser ? 'linear-gradient(135deg, var(--cyan) 0%, #3B82F6 100%)' : 'var(--cyan-dim)'};border:${isUser ? 'none' : '1px solid rgba(30,58,186,.2)'};display:flex;align-items:center;justify-content:center">${isUser ? icon('User', 12, { style: 'color:#fff' }) : icon('Brain', 12, { style: 'color:var(--cyan)' })}</div>
      <div style="flex:1;max-width:80%">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:3px;flex-direction:${isUser ? 'row-reverse' : 'row'}"><span style="font-size:12px;font-weight:600;color:${isUser ? 'var(--text-100)' : 'var(--cyan)'}">${isUser ? 'Anda' : 'ESOPT AI'}</span><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${m.ts}</span></div>
        <div class="card p-[15px] gap-0" data-action="chat-msg-citations" style="padding:8px 12px;background:${isUser ? 'var(--cyan-dim)' : 'var(--bg-overlay)'};border-color:${isUser ? 'rgba(30,58,186,.15)' : 'var(--border-base)'};font-size:13px;line-height:1.55;cursor:${m.citations ? 'pointer' : 'default'}">
          ${errBlock}${textBlock}${stoppedBlock}${listBlock}${financialBlock}${noteBlock}${citBlock}
        </div>
      </div>
    </div>`;
  }

  function render() {
    if (st.disposed) return;
    var ae = document.activeElement;
    var focusChatInput = ae && el.contains(ae) && ae.hasAttribute && ae.hasAttribute('data-chat-input');
    var focusRename = ae && el.contains(ae) && ae.hasAttribute && ae.hasAttribute('data-chat-rename');
    var renameCaret = focusRename ? ae.selectionStart : null;
    var taSel = null, taLen = 0;
    if (focusChatInput) {
      try { taSel = ae.selectionStart; taLen = ae.selectionEnd; } catch (e) {}
    }

    var sorted = st.threads.slice().sort(function (a, b) { return ((b.updatedAt || 0) - (a.updatedAt || 0)); });
    var histHtml;
    if (st.histOpen) {
      histHtml = h`<div style="width:212px;flex-shrink:0">
        <div class="card p-[15px] gap-0" style="height:100%;padding:0;overflow:hidden;display:flex;flex-direction:column">
          <div style="padding:8px 12px;border-bottom:1px solid var(--border-dim);flex-shrink:0;display:flex;align-items:center;gap:6px">
            <span class="sect-lbl">Riwayat Chat</span>
            <div style="margin-left:auto;display:flex;align-items:center;gap:5px">
              <button type="button" class="btn-primary" data-action="chat-new" style="padding:3px 8px;font-size:11px;display:flex;align-items:center;gap:4px">${icon('Plus', 12)} Baru</button>
              <button type="button" data-action="chat-hist-toggle" data-open="0" title="Sembunyikan riwayat" aria-label="Sembunyikan riwayat" style="background:none;border:none;cursor:pointer;padding:2px;color:var(--text-300);display:flex">${icon('PanelLeftClose', 15)}</button>
            </div>
          </div>
          <div style="flex:1;overflow-y:auto;padding:6px">
            ${sorted.length === 0
              ? h`<div style="color:var(--text-300);font-size:11px;text-align:center;padding:18px 8px;line-height:1.6">Belum ada riwayat.<br>Mulai bertanya untuk menyimpan percakapan.</div>`
              : sorted.map(function (t) {
              if (st.editId === t.id) {
                return h`<div style="padding:4px 6px;margin-bottom:3px;display:flex;gap:5px;align-items:center"><input class="input" data-chat-rename data-thread-id="${t.id}" style="flex:1;font-size:11.5px;padding:4px 7px;height:28px" value="${st.editText}"></div>`;
              }
              var on = t.id === st.activeId;
              var uCount = (t.msgs || []).filter(function (m) { return m.role === 'user'; }).length;
              return h`<div data-action="chat-open-thread" data-thread-id="${t.id}" data-chat-thread tabindex="0" role="button" aria-label="Buka chat: ${t.title}" style="padding:6px 8px;margin-bottom:3px;border-radius:5px;cursor:pointer;background:${on ? 'var(--cyan-dim)' : st.hoverId === t.id ? 'var(--bg-hover)' : 'transparent'};border:1px solid ${on ? 'rgba(30,58,186,.2)' : 'transparent'};display:flex;align-items:flex-start;gap:6px">
                ${icon('MessageSquare', 12, { style: 'color:' + (on ? 'var(--cyan)' : 'var(--text-300)') + ';margin-top:2px;flex-shrink:0' })}
                <div style="flex:1;min-width:0">
                  <div style="font-size:11.5px;color:var(--text-100);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.title}</div>
                  <div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:1px">${THR.relTime(t.updatedAt)} · ${uCount} tanya</div>
                </div>
                <div style="display:flex;gap:1px;flex-shrink:0;opacity:${st.hoverId === t.id ? 1 : 0};transition:opacity var(--t-fast)">
                  <button type="button" data-action="chat-rename-thread" data-thread-id="${t.id}" title="Ganti nama" aria-label="Ganti nama" style="background:none;border:none;cursor:pointer;padding:2px;color:var(--text-300)">${icon('Pencil', 11)}</button>
                  <button type="button" data-action="chat-delete-thread" data-thread-id="${t.id}" title="Hapus riwayat" aria-label="Hapus riwayat" style="background:none;border:none;cursor:pointer;padding:2px;color:var(--text-300)">${icon('Trash2', 11)}</button>
                </div>
              </div>`;
            })}
          </div>
        </div>
      </div>`;
    } else {
      histHtml = h`<div style="width:38px;flex-shrink:0">
        <div class="card p-[15px] gap-0" style="height:100%;padding:6px;display:flex;flex-direction:column;align-items:center;gap:6px">
          <button type="button" data-action="chat-hist-toggle" data-open="1" title="Tampilkan riwayat" aria-label="Tampilkan riwayat" class="btn-icon-primary" style="width:26px;height:26px;padding:0;display:flex;align-items:center;justify-content:center">${icon('PanelLeftOpen', 15)}</button>
          <button type="button" data-action="chat-new" title="Chat baru" aria-label="Chat baru" class="btn-icon-primary" style="width:26px;height:26px;padding:0;display:flex;align-items:center;justify-content:center">${icon('Plus', 14)}</button>
        </div>
      </div>`;
    }

    var staticNow = inStatic();
    var chipsHtml = staticNow
      ? h`<div>${FAQ.map(function (f, i) {
          return h`<button type="button" data-action="chat-faq" data-idx="${i}" style="background:var(--warn-dim);border:1px solid rgba(255,184,0,.3);border-radius:5px;padding:4px 10px;font-size:11px;color:var(--warn);cursor:pointer;font-family:var(--font-body);white-space:nowrap;margin-right:6px;margin-bottom:6px"><b style="font-family:var(--font-mono)">${i + 1}</b> · ${f.t}</button>`;
        })}<button type="button" data-action="chat-faq" data-idx="menu" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:5px;padding:4px 10px;font-size:11px;color:var(--text-200);cursor:pointer;font-family:var(--font-body);white-space:nowrap"><b style="font-family:var(--font-mono)">0</b> · Kembali ke menu</button></div>`
      : h`<div style="display:flex;gap:6px;flex-wrap:wrap">${EXAMPLES.map(function (e) {
          return h`<button type="button" data-action="chat-example" data-q="${e}" style="display:inline-flex;align-items:center;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:5px;padding:4px 10px;font-size:11px;color:var(--text-200);cursor:pointer;transition:all var(--t-fast);font-family:var(--font-body);white-space:nowrap">${icon('ChevronRight', 10, { style: 'margin-right:3px;vertical-align:middle' })}${e}</button>`;
        })}</div>`;

    var simHtml = staticNow ? '' :
      h`<div style="margin-left:auto;display:flex;align-items:center;gap:5px" title="Kontrol demo — paksa hasil respons berikutnya untuk memperagakan state error">
        <span style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">simulasi</span>
        <select class="select w-full" data-chat-sim aria-label="Simulasi status respons (demo)" style="font-size:11px;height:26px;padding:2px 6px;width:auto">
          <option value="normal" ${st.simOutcome === 'normal' ? h`selected` : ''}>Normal</option>
          <option value="failed" ${st.simOutcome === 'failed' ? h`selected` : ''}>Respons gagal</option>
          <option value="offline" ${st.simOutcome === 'offline' ? h`selected` : ''}>Koneksi terputus</option>
          <option value="nodata" ${st.simOutcome === 'nodata' ? h`selected` : ''}>Data tidak tersedia</option>
        </select>
      </div>`;

    var welcome = h`<div style="display:flex;align-items:flex-start;gap:8px">
      <div style="width:24px;height:24px;border-radius:50%;background:var(--cyan-dim);border:1px solid rgba(30,58,186,.2);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon('Brain', 13, { style: 'color:var(--cyan)' })}</div>
      <div style="flex:1">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:3px">
          <span style="font-size:12px;font-weight:600;color:var(--cyan)">${isEsthink ? 'ESTHINK AI' : 'ESOPT AI'}</span>
          <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">09:11</span>
          <span class="badge badge-cyan" style="font-size:9px">read-only</span>
        </div>
        <div class="card p-[15px] gap-0" style="padding:8px 12px;background:var(--bg-overlay);border-color:var(--border-base);font-size:13px;line-height:1.55">Selamat pagi! Saya siap membantu Anda menganalisis data ${isEsthink ? 'outlet' : 'aset'} ${ctx.tenantName || 'perusahaan Anda'}.${isEsthink ? ' Tanyakan apa saja tentang traffic pengunjung, antrean, konversi, revenue per zona, atau CSAT outlet Anda.' : ' Tanyakan apa saja tentang perangkat IT, armada, downtime, atau laporan finansial Anda.'}</div>
      </div>
    </div>`;

    var thinking = st.phase === 'thinking'
      ? h`<div style="display:flex;align-items:flex-start;gap:8px">
          <div style="width:24px;height:24px;border-radius:50%;background:var(--cyan-dim);border:1px solid rgba(30,58,186,.2);display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon('Brain', 13, { style: 'color:var(--cyan)' })}</div>
          <div class="card p-[15px] gap-0" style="padding:10px 14px;background:var(--bg-overlay);border-color:var(--border-base);display:flex;gap:9px;align-items:center"><span class="typing-dots"><i></i><i></i><i></i></span><span style="font-size:12px;color:var(--text-300)">ESOPT AI sedang mengetik…</span></div>
        </div>`
      : '';

    var sendBtn = busy()
      ? h`<button type="button" class="btn-icon-primary" data-action="chat-stop" title="Stop generating" aria-label="Stop generating" style="width:38px;height:38px;display:flex;align-items:center;justify-content:center;background:rgba(255,45,85,.12);border-color:var(--down);color:var(--down)">${icon('Square', 13)}</button>`
      : h`<button type="button" class="btn-icon-primary" data-action="chat-send" title="Kirim" aria-label="Kirim pesan" style="width:38px;height:38px;display:flex;align-items:center;justify-content:center">${icon('Send', 16)}</button>`;

    var cites = st.activeCitations || [];
    var citePanel = cites.length > 0
      ? h`<div>${cites.map(function (c) {
          var parts = String(c.label).split(' · ');
          return h`<div style="padding:8px 11px;margin-bottom:7px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:5px">
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:5px">${icon('Database', 11, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="font-size:11.5px;color:var(--cyan);font-weight:600;font-family:var(--font-mono)">${parts[0]}</span></div>
            <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);line-height:1.6"><div>scope: ${parts[1] === undefined ? '' : parts[1]}</div><div>range: ${c.range}</div><div>metric: ${c.metric}</div></div>
          </div>`;
        })}</div>`
      : h`<div style="color:var(--text-300);font-size:11.5px;text-align:center;padding:20px 8px;line-height:1.6">${icon('Database', 18, { style: 'color:var(--text-300);opacity:.5;margin-bottom:6px' })}<div>Sumber data akan muncul di sini setelah AI menjawab dari data tenant Anda.</div></div>`;

    el.innerHTML = String(h`<div style="display:flex;flex-direction:column;height:calc(100vh - var(--topbar-h) - 32px)">
      <div style="margin-bottom:8px;display:flex;align-items:center;gap:9px;flex-wrap:wrap">
        ${icon('Brain', 16, { style: 'color:var(--cyan);flex-shrink:0' })}
        <h1 style="font-family:var(--font-display);font-size:15px;font-weight:700;color:var(--text-100);margin:0">AI Chat Interface</h1>
        <span style="font-size:12px;color:var(--text-300)">· ${isEsthink ? 'Tanya kondisi outlet, antrean & konversi pakai bahasa sehari-hari — AI menjawab dari data Anda' : 'Tanya kondisi aset & armada pakai bahasa sehari-hari — AI menjawab dari data Anda'}</span>
        ${staticNow ? h`<span class="badge badge-warn" style="display:flex;align-items:center;gap:5px;font-size:10.5px;margin-left:auto" title="Kuota AI habis — menjawab dari menu statis tanpa LLM">● Mode Statis (kuota habis)</span>` : ''}
      </div>
      <div style="display:flex;flex:1;gap:12px;overflow:hidden;min-height:0">
        ${histHtml}
        <div style="flex:1;display:flex;flex-direction:column;overflow:hidden">
          <div class="card p-[15px] gap-0" style="flex:1;overflow:hidden;display:flex;flex-direction:column;padding:0">
            <div data-chat-scroll style="flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:11px">
              ${welcome}
              ${st.msgs.map(msgHtml)}
              ${thinking}
              <div data-chat-bottom></div>
            </div>
            <div style="padding:6px 14px;border-top:1px solid var(--border-dim);display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              ${chipsHtml}${simHtml}
            </div>
            <div style="padding:10px 14px;border-top:1px solid var(--border-dim);display:flex;gap:8px">
              <textarea class="textarea" data-chat-input aria-label="Ketik pesan" placeholder="${isEsthink ? 'Tanyakan tentang traffic outlet, antrean, konversi, atau CSAT...' : 'Tanyakan tentang aset, downtime, armada, atau laporan finansial...'}" style="flex:1;resize:none;height:38px;line-height:1.5;padding:8px 12px;font-size:13px">${st.input}</textarea>
              ${sendBtn}
            </div>
          </div>
        </div>
        <div style="width:260px;flex-shrink:0">
          <div class="card p-[15px] gap-0" style="height:100%;padding:0;overflow:hidden;display:flex;flex-direction:column">
            <div style="padding:9px 14px;border-bottom:1px solid var(--border-dim);flex-shrink:0;display:flex;align-items:center;gap:7px">
              ${icon('Database', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Sumber Data</span><span style="font-size:10.5px;color:var(--text-300);margin-left:auto">respons terakhir</span>
            </div>
            <div style="padding:8px 14px;border-bottom:1px solid var(--border-dim);flex-shrink:0;background:var(--bg-overlay);display:flex;align-items:center;gap:12px;flex-wrap:wrap">
              <span style="font-size:11px;color:var(--text-200);font-weight:600">Tanya <span style="color:${st.usage.hits >= st.settings.maxHits ? 'var(--down)' : 'var(--cyan)'};font-family:var(--font-mono)">${st.usage.hits}/${st.settings.maxHits}</span></span>
              <span style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${Number(st.usage.tokens).toLocaleString('id-ID')}/${Number(st.settings.maxTokens).toLocaleString('id-ID')} tok</span>
              ${st.settings.staticMode ? h`<span class="badge badge-warn" style="font-size:9px;margin-left:auto">statis</span>` : ''}
            </div>
            <div style="flex:1;overflow-y:auto;padding:12px">
              ${citePanel}
              ${isEsthink ? h`<div class="divider" style="margin:10px 0"></div>
              <div data-chat-narrative>
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">${icon('FileText', 12, { style: 'color:var(--cyan)' })}<span style="font-size:11px;font-weight:600;color:var(--text-200)">Draf narasi</span><span class="badge ${st.narrativeStatus === 'approved' ? 'badge-up' : 'badge-warn'}" style="font-size:9px;margin-left:auto" data-chat-narrative-status>${st.narrativeStatus === 'approved' ? 'disetujui' : st.narrativeStatus === 'draft' ? 'draf — menunggu tinjauan' : 'belum ada draf'}</span></div>
                ${st.narrativeStatus === 'approved'
                  ? h`<div style="font-size:11.5px;line-height:1.55;color:var(--text-200);white-space:pre-wrap" data-chat-narrative-approved>${st.draftText}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:6px">Sudah diperiksa manusia. Tetap hanya tampilan contoh lokal — tidak diterbitkan.</div>`
                  : h`<textarea class="textarea" data-chat-draft aria-label="Tulis draf narasi" placeholder="Tulis ringkasan untuk ditinjau manusia…" style="width:100%;min-height:72px;resize:vertical;font-size:12px">${st.draftText}</textarea><div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn-sm" data-action="chat-draft-save" ${st.lastEst ? h`data-chat-can-draft` : h`disabled title="Butuh jawaban bersitasi dulu"`}>Simpan sebagai draf</button>${canApproveNarrative ? h`<button type="button" class="btn-sm-outline" data-action="chat-draft-approve" ${st.narrativeStatus === 'draft' ? h`data-chat-can-approve` : h`disabled title="Simpan draf dulu"`}>Setujui (tinjauan manusia)</button>` : h`<span class="badge badge-warn" data-chat-approve-readonly>izin tinjauan belum terkonfirmasi — tanpa tombol setuju</span>`}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:6px;line-height:1.5">Draf tetap menunggu tinjauan. Draf tidak diterbitkan otomatis. Persetujuan hanya mengubah status tampilan di halaman ini.</div>`}
              </div>
              <div class="divider" style="margin:10px 0"></div>
              <div style="font-size:10.5px;color:var(--text-300);line-height:1.55">
                <div style="font-weight:600;margin-bottom:3px;color:var(--text-200)">Jaminan Keamanan</div>
                <div>· Read-only · terbatas data tenant Anda</div>
                <div>· Tanpa panggilan LLM eksternal (simulasi lokal)</div>
              </div>` : h`<div class="divider" style="margin:10px 0"></div>
              <div style="font-size:10.5px;color:var(--text-300);line-height:1.55">
                <div style="font-weight:600;margin-bottom:3px;color:var(--text-200)">Jaminan Keamanan</div>
                <div>· Read-only · terbatas data tenant Anda</div>
                <div>· LLM: Claude (cloud) — prototipe</div>
              </div>`}
            </div>
          </div>
        </div>
      </div>
    </div>`);

    var bottom = el.querySelector('[data-chat-bottom]');
    if (bottom) { try { bottom.scrollIntoView({ behavior: 'smooth' }); } catch (e) {} }
    if (focusChatInput) {
      var ta = el.querySelector('[data-chat-input]');
      if (ta) {
        ta.focus();
        try { if (taSel != null) ta.setSelectionRange(taSel, taSel); } catch (e) {}
      }
    }
    var draftEl = el.querySelector('[data-chat-draft]');
    if (draftEl && document.activeElement !== draftEl) draftEl.value = st.draftText || '';
    if (focusRename) {
      var rn = el.querySelector('[data-chat-rename]');
      if (rn) { rn.focus(); try { rn.setSelectionRange(rn.value.length, rn.value.length); } catch (e) {} }
    }
  }

  function threadById(id) {
    return st.threads.find(function (t) { return t.id === id; }) || null;
  }
  function nearestMsgIndex(node) {
    var card = node.closest ? node.closest('[data-action="chat-msg-citations"]') : null;
    if (!card) return -1;
    var wrap = card.parentElement;
    if (!wrap || !wrap.parentElement || !wrap.parentElement.parentElement) return -1;
    var container = wrap.parentElement.parentElement;
    var kids = container.querySelectorAll(':scope > div');
    var idx = -1;
    for (var i = 0; i < kids.length; i++) { if (kids[i] === wrap) { idx = i; break; } }
    return idx - 1; // welcome bubble is first child
  }

  function onClick(e) {
    var t = e.target;
    var closest = function (sel) { return t.closest ? t.closest(sel) : null; };

    var renameBtn = closest('[data-action="chat-rename-thread"]');
    if (renameBtn) {
      e.stopPropagation();
      var rt = threadById(renameBtn.getAttribute('data-thread-id'));
      if (rt) startRename(rt);
      return;
    }
    var delBtn = closest('[data-action="chat-delete-thread"]');
    if (delBtn) {
      e.stopPropagation();
      delThread(delBtn.getAttribute('data-thread-id'));
      return;
    }
    var sendBtn = closest('[data-action="chat-send"]');
    if (sendBtn) {
      var ta0 = el.querySelector('[data-chat-input]');
      send(ta0 ? ta0.value : st.input);
      return;
    }
    var stopBtn = closest('[data-action="chat-stop"]');
    if (stopBtn) { stopGenerating(); return; }
    var retryBtn = closest('[data-action="chat-retry"]');
    if (retryBtn) {
      var idx = nearestMsgIndex(retryBtn);
      var mm = idx >= 0 ? st.msgs[idx] : null;
      if (mm && mm.q) retry(mm.q);
      return;
    }
    var exBtn = closest('[data-action="chat-example"]');
    if (exBtn) { send(exBtn.getAttribute('data-q')); return; }
    var faqBtn = closest('[data-action="chat-faq"]');
    if (faqBtn) {
      var fi = faqBtn.getAttribute('data-idx');
      send(fi === 'menu' ? '0' : String(Number(fi) + 1));
      return;
    }
    var newBtn = closest('[data-action="chat-new"]');
    if (newBtn) { newChat(); return; }
    var histBtn = closest('[data-action="chat-hist-toggle"]');
    if (histBtn) { toggleHist(histBtn.getAttribute('data-open') === '1'); return; }
    var openBtn = closest('[data-action="chat-open-thread"]');
    if (openBtn) {
      var ot = threadById(openBtn.getAttribute('data-thread-id'));
      if (ot) openThread(ot);
      return;
    }
    var draftSave = closest('[data-action="chat-draft-save"]');
    if (draftSave) {
      var ta = el.querySelector('[data-chat-draft]');
      var txt = ta ? ta.value.trim() : '';
      if (!txt) { if (ta) ta.focus(); return; }
      st.draftText = txt;
      st.narrativeStatus = 'draft';
      render();
      return;
    }
    var draftApprove = closest('[data-action="chat-draft-approve"]');
    if (draftApprove) {
      if (!canApproveNarrative) return;
      if (st.narrativeStatus !== 'draft' || !st.draftText) return;
      st.narrativeStatus = 'approved';
      render();
      return;
    }
    var msgCard = closest('[data-action="chat-msg-citations"]');
    if (msgCard) {
      var mi = nearestMsgIndex(msgCard);
      var m = mi >= 0 ? st.msgs[mi] : null;
      if (m && m.citations && m.citations.length) {
        st.activeCitations = m.citations;
        render();
      }
    }
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-chat-input')) { st.input = t.value; }
    else if (t.hasAttribute('data-chat-rename')) { st.editText = t.value; }
    else if (t.hasAttribute('data-chat-draft')) { st.draftText = t.value; }
  }
  function onChange(e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-chat-sim')) {
      st.simOutcome = t.value;
    }
  }
  function onKeydown(e) {
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-chat-input')) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!busy()) send(t.value);
      }
      return;
    }
    if (t.hasAttribute('data-chat-rename')) {
      if (e.key === 'Enter') { e.preventDefault(); st.editText = t.value; commitRename(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancelRename(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t.hasAttribute('data-chat-thread')) {
      e.preventDefault();
      var ot = threadById(t.getAttribute('data-thread-id'));
      if (ot) openThread(ot);
    }
  }
  function onFocusOut(e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-chat-rename')) {
      if (st.editId) { st.editText = t.value; commitRename(); }
    }
  }
  function onMouseOver(e) {
    var th = e.target.closest ? e.target.closest('[data-chat-thread]') : null;
    if (th) {
      var id = th.getAttribute('data-thread-id');
      if (st.hoverId !== id) { st.hoverId = id; render(); }
    }
  }
  function onMouseLeave(e) {
    if (st.hoverId) { st.hoverId = null; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('focusout', onFocusOut);
  el.addEventListener('mouseover', onMouseOver);
  el.addEventListener('mouseleave', onMouseLeave);

  render();

  return function () {
    st.disposed = true;
    stopTimers();
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('focusout', onFocusOut);
    el.removeEventListener('mouseover', onMouseOver);
    el.removeEventListener('mouseleave', onMouseLeave);
  };
});
