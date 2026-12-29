// Public CSAT form (preview) — replaces HEAD:src/screens/esthink/CsatPublic.jsx.
// Libs: lib/esthinkData.js. In React this renders full-screen outside the shell;
// here it renders inside the outlet as a fixed full-screen overlay (esthink-theme),
// matching the original chrome. Preview exit returns to the Survey Builder tab.
(function () {
  'use strict';
  var h = App.h, ui = App.ui;
  var WAIT_OPTIONS = ['< 2 menit', '2–5 menit', '5–10 menit', '> 10 menit'];
  var ANCHOR_OPTIONS = ['Baru saja', '5–15 mnt lalu', '15–30 mnt lalu', '> 30 mnt lalu'];
  var COMMENT_MAX = 500;
  var LABEL_STYLE = 'display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-300);margin-bottom:8px';

  function scaleKindOf(scale) {
    if (/1–10/.test(scale || '')) return 'ten';
    if (/thumbs/i.test(scale || '')) return 'thumbs';
    return 'stars';
  }
  function toFive(kind, r) { return kind === 'ten' ? Math.round((1 + (r - 1) * 4 / 9) * 10) / 10 : r; }
  function chipGroup(options, value) {
    return h`<div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px">${options.map(function (o) {
      var on = value === o;
      return h`<button type="button" data-action="experience-chip" data-v="${o}" aria-pressed="${on ? 'true' : 'false'}" style="padding:9px;border-radius:10px;font-size:12.5px;cursor:pointer;border:1.5px solid ${on ? 'var(--cyan)' : 'var(--border-base)'};background:${on ? 'var(--cyan-dim)' : '#fff'};color:${on ? 'var(--cyan)' : 'var(--text-200)'};font-weight:${on ? 600 : 400}">${o}</button>`;
    })}</div>`;
  }

  App.page('esthink-csat-form', async function (el, ctx) {
    var D;
    try { D = await App.lib('lib/esthinkData.js'); }
    catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

    var survey = (ctx.params && ctx.params.survey && typeof ctx.params.survey === 'object') ? ctx.params.survey
      : (window.__experienceSurvey && typeof window.__experienceSurvey === 'object' ? window.__experienceSurvey : (D.CSAT_SURVEYS || [])[0]);
    if (!survey) { el.innerHTML = String(ui.errorState({ message: 'Survey tidak tersedia' })); return function () {}; }
    survey = JSON.parse(JSON.stringify(survey));
    var qOf = function (type) { return (survey.questions || []).find(function (q) { return q.type === type; }); };
    var ratingQ = qOf('rating'), waitQ = qOf('wait'), commentQ = qOf('comment');
    var scaleKind = scaleKindOf(survey.scale);
    var outletObj = D.outletById ? D.outletById(survey.outletId) : null;
    var place = [outletObj ? outletObj.name : null, survey.sp !== '—' ? survey.sp : survey.zone].filter(Boolean).join(' · ');

    var st = {
      openedAt: new Date(), rating: 0, hover: 0, anchor: '', wait: '', comment: '',
      error: '', submitted: null, busy: false
    };
    var timer = null, disposed = false;

    function ratingText() {
      if (scaleKind === 'ten') return 'nilai ' + st.rating + '/10';
      if (scaleKind === 'thumbs') return st.rating === 5 ? 'puas' : 'tidak puas';
      return st.rating + ' bintang';
    }
    function optionalMark(text) { return /opsional/i.test(text || '') ? '' : h`<span style="font-size:11px">(opsional)</span>`; }

    function render() {
      if (disposed) return;
      var ratingBlock;
      if (scaleKind === 'stars') {
        ratingBlock = h`<div style="display:flex;justify-content:center;gap:8px;margin-bottom:6px">${[1, 2, 3, 4, 5].map(function (n) {
          var on = (st.hover || st.rating) >= n;
          return h`<button type="button" data-action="experience-star" data-n="${n}" aria-label="Beri ${n} bintang" style="background:transparent;border:none;cursor:pointer;padding:4px;line-height:0;color:${on ? '#F59E0B' : 'var(--border-bright)'}">${App.icon('Star', 40)}</button>`;
        })}</div>`;
      } else if (scaleKind === 'ten') {
        var cells = [];
        for (var i = 1; i <= 10; i++) cells.push(i);
        ratingBlock = h`<div style="display:grid;grid-template-columns:repeat(10, 1fr);gap:4px;margin-bottom:4px">${cells.map(function (n) {
          var on = st.rating === n;
          return h`<button type="button" data-action="experience-rate" data-n="${n}" aria-label="Beri nilai ${n} dari 10" aria-pressed="${on ? 'true' : 'false'}" style="padding:9px 0;border-radius:8px;font-size:13px;cursor:pointer;font-family:var(--font-mono);border:1.5px solid ${on ? 'var(--cyan)' : 'var(--border-base)'};background:${on ? 'var(--cyan)' : '#fff'};color:${on ? '#fff' : 'var(--text-200)'};font-weight:600">${n}</button>`;
        })}</div><div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-300);margin-bottom:6px"><span>Sangat tidak puas</span><span>Sangat puas</span></div>`;
      } else {
        ratingBlock = h`<div style="display:flex;justify-content:center;gap:14px;margin-bottom:6px">${[[5, 'ThumbsUp', 'Puas'], [1, 'ThumbsDown', 'Tidak puas']].map(function (p) {
          var on = st.rating === p[0];
          return h`<button type="button" data-action="experience-rate" data-n="${p[0]}" aria-pressed="${on ? 'true' : 'false'}" style="display:flex;flex-direction:column;align-items:center;gap:6px;width:110px;padding:14px 0;border-radius:12px;cursor:pointer;border:1.5px solid ${on ? 'var(--cyan)' : 'var(--border-base)'};background:${on ? 'var(--cyan-dim)' : '#fff'};color:${on ? 'var(--cyan)' : 'var(--text-200)'};font-size:12.5px;font-weight:600">${App.icon(p[1], 30)}${p[2]}</button>`;
        })}</div>`;
      }
      var starLabel = scaleKind === 'stars' ? ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'][st.hover || st.rating] : (scaleKind === 'ten' && st.rating > 0 ? st.rating + ' / 10' : '');

      var inner;
      if (!st.submitted) {
        inner = h`
          <h1 style="font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--text-100);text-align:center;margin-bottom:6px;line-height:1.3">${ratingQ ? ratingQ.q : 'Bagaimana pengalaman Anda hari ini?'}</h1>
          <p style="font-size:12.5px;color:var(--text-300);text-align:center;margin-bottom:22px">Masukan Anda anonim &amp; membantu kami meningkatkan layanan.</p>
          ${ratingBlock}
          <div style="text-align:center;height:18px;font-size:12.5px;color:var(--cyan);font-weight:600;margin-bottom:18px">${starLabel}</div>
          ${st.error ? h`<div role="alert" style="display:flex;align-items:center;gap:6px;justify-content:center;color:var(--down);font-size:12px;margin-bottom:14px;background:var(--down-dim);padding:8px;border-radius:8px">${st.error}</div>` : ''}
          ${survey.waitAnchor ? h`<div style="${LABEL_STYLE}">${App.icon('Clock', 13)} Kapan Anda mulai antre? <span style="font-size:11px">(opsional)</span></div>${chipGroup(ANCHOR_OPTIONS, st.anchor)}` : ''}
          ${waitQ ? h`<div style="${LABEL_STYLE}">${App.icon('Hourglass', 13)} ${waitQ.q} ${optionalMark(waitQ.q)}</div>${chipGroup(WAIT_OPTIONS, st.wait)}` : ''}
          ${commentQ ? h`<label for="csat-comment" style="display:block;font-size:12px;color:var(--text-300);margin-bottom:8px">${commentQ.q} ${optionalMark(commentQ.q)}</label><textarea id="csat-comment" rows="3" data-e3-comment placeholder="Ceritakan pengalaman Anda…" class="textarea" style="resize:vertical;margin-bottom:6px" maxlength="${COMMENT_MAX}">${st.comment}</textarea><div style="font-size:10.5px;color:var(--text-300);text-align:right;margin-bottom:18px">Jangan sertakan data pribadi. ${st.comment.length}/${COMMENT_MAX}</div>` : ''}
          <button type="button" data-action="experience-submit" ${st.busy ? h`disabled` : ''} class="btn" style="width:100%;justify-content:center;padding:12px;font-size:14px;border-radius:10px">${st.busy ? 'Mengirim…' : 'Kirim Masukan'}</button>`;
      } else {
        inner = h`<div style="text-align:center;padding:20px 0">
          <div style="width:64px;height:64px;border-radius:50%;background:var(--up-dim);display:flex;align-items:center;justify-content:center;margin:0 auto 16px;color:#0F766E">${App.icon('CheckCircle2', 34)}</div>
          <h1 style="font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--text-100);margin-bottom:8px">Terima kasih! 🙏</h1>
          <p style="font-size:13px;color:var(--text-300);line-height:1.6;margin-bottom:20px">Masukan Anda (${ratingText()}${st.wait ? ', tunggu ' + st.wait : ''}) telah kami terima dan akan membantu kami melayani lebih baik.</p>
          <button type="button" data-action="experience-reset" class="btn-sm-outline">Isi lagi</button>
          <details style="margin-top:18px;text-align:left"><summary style="font-size:11.5px;color:var(--text-300);cursor:pointer">Data yang dikirim (preview)</summary><pre style="font-size:11px;font-family:var(--font-mono);background:var(--bg-overlay);border-radius:8px;padding:10px;margin-top:8px;overflow-x:auto">${JSON.stringify(st.submitted, null, 2)}</pre></details>
        </div>`;
      }

      el.innerHTML = String(h`<div class="esthink-theme" style="position:fixed;inset:0;z-index:200;overflow:auto;background:linear-gradient(160deg,#F5F3FF 0%,#EEF2FF 60%,#F8FAFC 100%);display:flex;flex-direction:column;align-items:center;padding:24px 16px">
        <button type="button" data-action="experience-exit" class="btn-sm-outline" style="position:absolute;top:16px;left:16px;background:#fff">${App.icon('ArrowLeft', 13)} Keluar Preview</button>
        <div style="width:100%;max-width:440px;margin-top:24px">
          <div style="text-align:center;margin-bottom:20px">
            <div style="display:inline-flex;align-items:center;gap:8px;margin-bottom:12px">${ui.brandPill ? ui.brandPill(11) : ''}</div>
            <div style="display:flex;align-items:center;justify-content:center;gap:7px;color:var(--text-300);font-size:12.5px">${App.icon('Store', 14)} ${place}</div>
          </div>
          <div style="background:#fff;border-radius:16px;box-shadow:0 12px 40px rgba(88,33,182,.12);border:1px solid var(--border-base);padding:28px 24px">${inner}</div>
          <p style="text-align:center;font-size:11px;color:var(--text-300);margin-top:16px">Formulir publik tanpa login · Ditenagai ESTHINK · Anonim</p>
        </div>
      </div>`);
      var ta = el.querySelector('[data-e3-comment]');
      if (ta) { ta.value = st.comment; }
    }

    function pickRating(n) { st.rating = n; st.error = ''; render(); }
    function submit() {
      if (st.rating === 0) { st.error = 'Mohon pilih rating terlebih dahulu.'; render(); return; }
      st.error = ''; st.busy = true; render();
      var payload = {
        surveyId: survey.id,
        openedAt: st.openedAt.toISOString(),
        submittedAt: new Date().toISOString(),
        scale: survey.scale,
        rating: st.rating,
        rating5: toFive(scaleKind, st.rating)
      };
      if (survey.waitAnchor) payload.waitStartChip = st.anchor || null;
      if (waitQ) payload.waitBucket = st.wait || null;
      if (commentQ) payload.comment = st.comment.trim() || null;
      timer = setTimeout(function () { st.busy = false; st.submitted = payload; render(); }, 800);
    }
    function reset() { st.rating = 0; st.hover = 0; st.anchor = ''; st.wait = ''; st.comment = ''; st.error = ''; st.submitted = null; st.openedAt = new Date(); render(); }

    function onClick(e) {
      var a = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!a) return;
      var act = a.getAttribute('data-action');
      if (act === 'experience-exit') { ctx.navigate('esthink-experience', { _tab: 'survey' }); }
      else if (act === 'experience-star' || act === 'experience-rate') { pickRating(Number(a.getAttribute('data-n'))); }
      else if (act === 'experience-chip') {
        var v = a.getAttribute('data-v');
        // Determine which group by comparing to option lists.
        if (ANCHOR_OPTIONS.indexOf(v) >= 0 && survey.waitAnchor) st.anchor = (st.anchor === v ? '' : v);
        else if (WAIT_OPTIONS.indexOf(v) >= 0) st.wait = (st.wait === v ? '' : v);
        render();
      }
      else if (act === 'experience-submit') { submit(); }
      else if (act === 'experience-reset') { reset(); }
    }
    function onOver(e) {
      var b = e.target.closest ? e.target.closest('[data-action="experience-star"]') : null;
      if (b) { var n = Number(b.getAttribute('data-n')); if (st.hover !== n) { st.hover = n; render(); } }
    }
    function onInput(e) {
      if (e.target.getAttribute && e.target.getAttribute('data-e3-comment') != null) {
        st.comment = e.target.value;
        // Update counter without full re-render (keeps caret).
        var sib = e.target.parentNode;
        // counter div is next sibling
        var counter = e.target.nextElementSibling;
        if (counter) counter.textContent = 'Jangan sertakan data pribadi. ' + st.comment.length + '/' + COMMENT_MAX;
      }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('mouseover', onOver);
    el.addEventListener('input', onInput);
    render();
    return function () {
      disposed = true;
      if (timer) clearTimeout(timer);
      el.removeEventListener('click', onClick);
      el.removeEventListener('mouseover', onOver);
      el.removeEventListener('input', onInput);
    };
  });
})();
