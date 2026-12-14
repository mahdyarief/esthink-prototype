// js/ui/kit.js — App.ui page parts (classic script, no imports, no network).
// Ports HEAD:src/screens/esthink/_shared.jsx + HEAD:src/components/HcUi.jsx.
// Contract section 6: every function returns a Safe value (App.h`` or App.raw()).
// Safe values and arrays of Safe values are interpolated straight into h`` and are
// never flattened with join('')/String() first. Text props are escaped by h``;
// markup props (body, children, actions, right, control, sub, render() results)
// are trusted HTML: pass Safe values (h, App.raw, App.icon) or plain HTML strings.
// Behaviour: one delegated document listener (installed once) handles the
// methodology tip, outlet filter, tabs, toggle and search; it also fires the
// bubbling CustomEvents 'va3:outlet-change', 'va3:tab-change', 'va3:toggle'
// and 'va3:search' for pages to listen on.
//
// Badge contrast fix (K1): app.css renders .badge.badge-critical and
// .badge.badge-down as --destructive text on a 10% color-mix tint of the same
// colour over a light background (about 4.1:1 on white, below WCAG AA 4.5:1;
// the critical blink animation also drops opacity to .25). Pages also emit
// these classes directly (severityBadge here, COLLECTOR_STATE.cls in admin),
// so the fix cannot live only in badge(). This file injects ONE <style>
// (id="va3-badge-contrast") once, overriding only those two classes to white
// text on solid #b91c1c (6.47:1 on the badge itself; the background is solid,
// so the page behind it does not matter) and removing the blink. The same
// colours are also inlined by badge()/qualityBadge() for critical/down as a
// belt-and-suspenders fallback if the stylesheet is ever blocked. No public
// API or return contract changes.
(function () {
  'use strict';
  window.App = window.App || {};
  var ui = (window.App.ui = window.App.ui || {});
  var seq = 0;

  function h(strings) {
    // js/core/app.js loads before js/ui/*.js (contract section 1), so App.h exists.
    // Delegate directly: interpolating Safe values must never flatten them here.
    if (typeof window.App.h !== 'function') throw new Error('App.h is not loaded (js/core/app.js must load before js/ui/kit.js)');
    var vals = Array.prototype.slice.call(arguments, 1);
    return window.App.h.apply(null, [strings].concat(vals));
  }
  function raw(v) {
    if (typeof window.App.raw !== 'function') throw new Error('App.raw is not loaded (js/core/app.js must load before js/ui/kit.js)');
    return window.App.raw(v);
  }
  function isSafe(v) { return !!(v && typeof v === 'object' && '__html' in v); }
  // Trusted-markup props: Safe passes through untouched, arrays map element-wise
  // (still an array for h`` to join), plain strings become raw once here.
  function trust(v) {
    if (v == null || v === false) return '';
    if (isSafe(v)) return v;
    if (Array.isArray(v)) return v.map(trust);
    return raw(v);
  }
  function icon(name, size, attrs) {
    if (!name) return '';
    if (isSafe(name) || Array.isArray(name)) return name;
    if (typeof name === 'string' && name.charAt(0) === '<') return raw(name);
    return window.App.icon ? window.App.icon(name, size == null ? 16 : size, attrs) : '';
  }
  function cssText(style) {
    if (!style) return '';
    if (typeof style === 'string') return style;
    return typeof window.App.css === 'function' ? window.App.css(style) : '';
  }

  // --- Badge contrast override (K1, see header comment) ---
  // Solid #b91c1c background with white text is 6.47:1 (WCAG AA pass, >=4.5:1)
  // regardless of the page background behind the badge, unlike the previous
  // destructive-colour-on-10%-tint pairing (about 4.1:1 on white).
  var BADGE_CRITICAL_STYLE = 'background:#b91c1c;color:#fff;border-color:#991b1b';
  (function injectBadgeContrastStyle() {
    try {
      if (document.getElementById('va3-badge-contrast')) return;
      var st = document.createElement('style');
      st.id = 'va3-badge-contrast';
      st.textContent =
        '.badge.badge-critical,.badge.badge-down{' + BADGE_CRITICAL_STYLE + ';animation:none}' +
        '.badge.badge-critical .dot,.badge.badge-down .dot{background:#fff}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { /* head not ready; inline style in badge() still applies */ }
  })();
  function badgeContrastAttr(tone) {
    return (tone === 'critical' || tone === 'down' || tone === 'badge-critical' || tone === 'badge-down')
      ? raw(' style="' + BADGE_CRITICAL_STYLE + '"') : '';
  }

  function badge(text, tone) {
    var cls = 'badge';
    var txt = text;
    if (text && typeof text === 'object') { txt = text.text != null ? text.text : text.label; if (!tone && text.tone) tone = text.tone; }
    if (tone) cls += ' ' + (tone.indexOf('badge') === 0 ? tone : 'badge-' + tone);
    return h`<span class="${cls}"${badgeContrastAttr(tone)}>${txt == null ? '' : txt}</span>`;
  }
  ui.badge = badge;

  // QUALITY_META copied from HEAD:src/lib/esthinkData.js (labels, colors, notes).
  var QUALITY_META = {
    good: { label: 'GOOD', color: 'up', note: 'Coverage & freshness memenuhi gate.' },
    partial: { label: 'PARTIAL', color: 'warn', note: 'Coverage/freshness sebagian — lihat caveat.' },
    insufficient: { label: 'INSUFFICIENT', color: 'down', note: 'Data tidak cukup untuk KPI — dikarantina/di-flag.' }
  };
  function qualityBadge(level, small) {
    var isSmall = small === true || (small && small.small === true);
    var lv = level && typeof level === 'object' ? (level.level || 'good') : (level == null ? 'good' : level);
    if (level && typeof level === 'object' && level.small) isSmall = true;
    var m = QUALITY_META[lv] || QUALITY_META.good;
    var cls = m.color === 'up' ? 'badge-up' : m.color === 'warn' ? 'badge-warn' : 'badge-down';
    var downAttr = m.color === 'down' ? badgeContrastAttr('down') : '';
    return isSmall
      ? h`<span class="badge ${cls}" title="${m.note}" style="${m.color === 'down' ? BADGE_CRITICAL_STYLE + ';' : ''}font-size:8.5px;padding:1px 5px">${m.label}</span>`
      : h`<span class="badge ${cls}"${downAttr} title="${m.note}">${m.label}</span>`;
  }
  ui.qualityBadge = qualityBadge;

  function freshnessDot(seconds, label) {
    var sec = seconds, lab = label;
    if (seconds && typeof seconds === 'object') { sec = seconds.seconds; lab = seconds.label; }
    var cls = sec == null ? 'down' : sec < 60 ? 'up' : sec < 600 ? 'warn' : 'down';
    var txt = lab != null ? lab : (sec == null ? 'stale' : sec < 60 ? sec + 's' : Math.round(sec / 60) + 'm');
    return h`<span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)"><span class="dot ${cls}"></span> ${txt}</span>`;
  }
  ui.freshnessDot = freshnessDot;

  var SOURCE_STATUS = {
    active: ['badge-up', 'Active'], offline: ['badge-unknown', 'Offline'],
    error: ['badge-critical', 'Error'], stale: ['badge-warn', 'Stale'],
    unknown: ['badge-unknown', 'Tidak diketahui']
  };
  ui.sourceStatusBadge = function (status) {
    var st = status && typeof status === 'object' ? status.status : status;
    var pair = SOURCE_STATUS[st] || ['badge-unknown', st];
    return h`<span class="badge ${pair[0]}">${pair[1] == null ? '' : pair[1]}</span>`;
  };
  var SEV = { critical: ['badge-critical', 'Critical'], warning: ['badge-warn', 'Warning'], info: ['badge-info', 'Info'] };
  ui.severityBadge = function (sev) {
    var s = sev && typeof sev === 'object' ? (sev.sev || sev.severity) : sev;
    var pair = SEV[s] || ['badge-unknown', s];
    return h`<span class="badge ${pair[0]}">${pair[1] == null ? '' : pair[1]}</span>`;
  };
  var ALERT_ST = {
    open: ['badge-info', 'Open'], acknowledged: ['badge-warn', 'Acknowledged'],
    in_progress: ['badge-info', 'In Progress'], resolved: ['badge-up', 'Resolved'],
    closed: ['badge-unknown', 'Closed'], reopened: ['badge-warn', 'Reopened']
  };
  ui.alertStatusBadge = function (status) {
    var st = status && typeof status === 'object' ? status.status : status;
    var pair = ALERT_ST[st] || ['badge-unknown', st];
    return h`<span class="badge ${pair[0]}">${pair[1] == null ? '' : pair[1]}</span>`;
  };

  function methodologyTip(meta) {
    if (!meta) return h``;
    var rows = [['Formula', meta.formula], ['Coverage', meta.coverage], ['Freshness', meta.freshness]].map(function (kv) {
      return h`<div style="display:flex;gap:8px;margin-bottom:4px"><span style="font-size:10.5px;color:var(--text-300);width:64px;flex-shrink:0">${kv[0]}</span><span style="font-size:11px;color:var(--text-100)">${kv[1] == null ? '' : kv[1]}</span></div>`;
    });
    var caveat = meta.caveat
      ? h`<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-dim);display:flex;gap:6px">${icon('AlertTriangle', 12, { style: 'color:var(--warn);flex-shrink:0;margin-top:1px' })}<span style="font-size:10.5px;color:var(--text-200);line-height:1.5">${meta.caveat}</span></div>`
      : '';
    return h`<span data-va3-tip style="position:relative;display:inline-flex"><button type="button" data-va3-tip-btn aria-label="Lihat metodologi & kualitas data" title="Metodologi & kualitas data" aria-expanded="false" class="btn-icon-ghost" data-variant="ghost" data-size="icon-sm" style="padding:2px;height:auto;min-height:0;width:auto;background:transparent;border:none;cursor:pointer;color:var(--text-300);line-height:0">${icon('Info', 12)}</button><div role="tooltip" hidden style="position:absolute;top:calc(100% + 6px);right:0;z-index:60;width:250px;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:8px;box-shadow:var(--shadow-lg);padding:11px 13px;text-align:left;font-family:var(--font-body)"><div style="font-size:9.5px;font-family:var(--font-mono);letter-spacing:.1em;color:var(--text-300);text-transform:uppercase;margin-bottom:6px">Metodologi</div>${rows}${caveat}</div></span>`;
  }
  ui.methodologyTip = methodologyTip;

  function brandPill(size) {
    return h`<span style="font-size:${size || 10}px;font-weight:700;letter-spacing:0.08em;background:linear-gradient(90deg,#5821B6,#818CF8);color:#fff;padding:2px 8px;border-radius:4px;line-height:1.6">ESTHINK</span>`;
  }
  ui.brandPill = brandPill;

  function esthinkPage(o) {
    o = o || {};
    var tabsHtml = '';
    if (o.tabs && o.tabs.length) {
      tabsHtml = h`<div class="tabs" style="margin-bottom:14px"><div role="tablist" data-variant="line" aria-orientation="horizontal" aria-label="Bagian halaman" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);overflow-x:auto">${o.tabs.map(function (t) {
        var on = o.activeTab === t.id;
        return h`<button type="button" data-va3-page-tab="${t.id}" role="tab" aria-selected="${on ? 'true' : 'false'}" data-state="${on ? 'active' : 'inactive'}" style="padding:9px 15px;background:transparent;border:none;white-space:nowrap;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px;display:flex;align-items:center;gap:6px">${t.label}${t.badge != null ? h`<span class="badge badge-unknown" style="margin:0">${t.badge}</span>` : ''}</button>`;
      })}</div></div>`;
    }
    var actions = o.actions || o.right || '';
    return h`<div class="esthink-theme">${trust(tabsHtml)}<div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap"><div style="min-width:0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">${brandPill()}<span style="font-size:10px;color:var(--text-300)">${o.domain || 'Retail & F&B'}</span></div><h1 class="page-title">${o.title || ''}</h1>${o.subtitle ? h`<div class="page-sub">${o.subtitle}</div>` : ''}</div>${actions ? h`<div style="display:flex;gap:8px;align-items:center;flex-shrink:0">${trust(actions)}</div>` : ''}</div>${trust(o.body || o.children || '')}</div>`;
  }
  ui.esthinkPage = esthinkPage;

  function kpiCard(o) {
    o = o || {};
    var tone = o.tone || 'cyan';
    var colorMap = { cyan: 'var(--cyan)', up: 'var(--up)', down: 'var(--down)', warn: 'var(--warn)', text: 'var(--text-100)' };
    var color = colorMap[tone] || 'var(--cyan)';
    var val = o.na ? 'N/A' : (o.value == null ? '' : o.value);
    var fontSize = !isSafe(val) && typeof val !== 'object' && ('' + val).length > 7 ? 20 : 26;
    return h`<div class="card kpi c-${tone === 'text' ? 'cyan' : tone}" style="padding:14px 16px 12px"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:6px"><span class="kpi-label" style="margin:0">${o.label || ''}</span><div style="display:flex;align-items:center;gap:4px">${o.quality ? qualityBadge(o.quality, true) : ''}${o.methodology ? methodologyTip(o.methodology) : ''}</div></div><div class="kpi-value" style="color:${o.na ? 'var(--text-300)' : color};font-size:${fontSize}px">${isSafe(val) || Array.isArray(val) ? trust(val) : val}</div>${o.sub ? h`<div style="font-size:11px;color:var(--text-300);margin-top:3px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">${trust(o.sub)}</div>` : ''}${o.freshnessSec !== undefined ? h`<div style="margin-top:6px">${freshnessDot(o.freshnessSec)}</div>` : ''}${o.icon ? icon(o.icon, 40, { class: 'kpi-icon' }) : ''}</div>`;
  }
  ui.kpiCard = kpiCard;
  ui.KpiCard = kpiCard;

  function sectionCard(o) {
    o = o || {};
    var pad = o.pad !== false;
    var extra = cssText(o.style);
    var header = (o.title || o.actions)
      ? h`<header style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between;gap:10px"><div>${o.title ? h`<div class="sect-lbl" data-title>${o.title}</div>` : ''}${o.sub ? h`<div style="font-size:11px;color:var(--text-300);margin-top:3px">${o.sub}</div>` : ''}</div>${o.actions ? h`<div class="card-action" style="display:flex;gap:8px;align-items:center">${trust(o.actions)}</div>` : ''}</header>`
      : '';
    return h`<div class="card" style="padding:0;overflow:hidden;${extra}">${trust(header)}<section style="padding:${pad ? '16px' : '0'};overflow-x:auto">${trust(o.body || o.children || '')}</section></div>`;
  }
  ui.sectionCard = sectionCard;

  function tableSkeleton(colsOrOpts, rowsArg) {
    var cols = 5, rows = 6;
    if (colsOrOpts && typeof colsOrOpts === 'object') { cols = colsOrOpts.cols || 5; rows = colsOrOpts.rows || 6; }
    else if (colsOrOpts != null) cols = colsOrOpts;
    if (rowsArg != null) rows = rowsArg;
    var rowList = [];
    for (var r = 0; r < rows; r++) {
      var cells = [];
      for (var c = 0; c < cols; c++) {
        cells.push(h`<td style="padding:12px 14px"><div class="skeleton" style="height:11px;border-radius:4px;width:${c === 0 ? '70%' : '45%'};background:linear-gradient(90deg,var(--bg-overlay) 25%,var(--bg-hover) 37%,var(--bg-overlay) 63%);background-size:400px 100%;animation:shimmer 1.3s infinite linear"></div></td>`);
      }
      rowList.push(h`<tr>${cells}</tr>`);
    }
    return h`<tbody>${rowList}</tbody>`;
  }
  ui.tableSkeleton = tableSkeleton;

  function emptyState(o) {
    o = (o && typeof o === 'object') ? o : { title: o };
    return h`<div class="empty" style="text-align:center;padding:44px 20px;color:var(--text-300)"><figure>${icon(o.icon || 'Inbox', 30, { style: 'opacity:.4;margin-bottom:10px' })}</figure><div style="font-size:13.5px;color:var(--text-200);font-weight:500;margin-bottom:4px">${o.title || 'Belum ada data'}</div>${o.hint ? h`<div style="font-size:12px;max-width:340px;margin:0 auto 14px">${o.hint}</div>` : ''}${trust(o.action || '')}</div>`;
  }
  ui.emptyState = emptyState;

  function errorState(o) {
    if (typeof o === 'string') o = { message: o };
    o = o || {};
    var retry = '';
    var ra = o.retryAction;
    if (ra) {
      if (isSafe(ra) || Array.isArray(ra)) retry = trust(ra);
      else if (typeof ra === 'object') retry = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-action="${ra.action || ''}">${icon('RefreshCw', 12)} ${ra.label || 'Coba lagi'}</button>`;
      else if (typeof ra === 'string' && ra.charAt(0) === '<') retry = raw(ra);
      else retry = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-action="${ra}">${icon('RefreshCw', 12)} Coba lagi</button>`;
    } else if (typeof o.onRetry === 'string') {
      retry = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-action="${o.onRetry}">${icon('RefreshCw', 12)} Coba lagi</button>`;
    }
    return h`<div class="empty" style="text-align:center;padding:44px 20px"><figure>${icon('AlertTriangle', 30, { style: 'color:var(--down);opacity:.7;margin-bottom:10px' })}</figure><div style="font-size:13.5px;color:var(--text-100);font-weight:500;margin-bottom:4px">Terjadi kesalahan</div><div style="font-size:12px;color:var(--text-300);max-width:360px;margin:0 auto 14px">${o.message || 'Gagal memuat data'}</div>${trust(retry)}</div>`;
  }
  ui.errorState = errorState;

  function inlineNotice(o) {
    if (typeof o === 'string') o = { body: o };
    o = o || {};
    var tone = o.tone || 'warn';
    var cMap = {
      warn: ['var(--warn-dim)', 'rgba(245,158,11,.25)', 'var(--warn)'],
      info: ['var(--info-dim)', 'rgba(59,130,246,.22)', 'var(--info)'],
      down: ['var(--down-dim)', 'rgba(220,38,38,.22)', 'var(--down)'],
      up: ['var(--up-dim)', 'rgba(20,184,166,.3)', '#0F766E']
    };
    var c = cMap[tone] || cMap.warn;
    return h`<div class="alert" role="note" style="display:flex;align-items:flex-start;gap:9px;padding:9px 13px;background:${c[0]};border:1px solid ${c[1]};border-radius:var(--radius);font-size:12px;color:var(--text-200);line-height:1.5">${icon(o.icon || 'AlertTriangle', 14, { style: 'color:' + c[2] + ';flex-shrink:0;margin-top:1px' })}<section><div>${trust(o.body || o.children || '')}</div></section></div>`;
  }
  ui.inlineNotice = inlineNotice;

  function aiNarrative(o, citesArg) {
    var body = '', cites = citesArg;
    if (typeof o === 'string') body = o;
    else if (o) { body = o.body || o.children || ''; cites = citesArg || o.cites; }
    return h`<div style="border:1px dashed rgba(88,33,182,.35);background:rgba(88,33,182,.05);border-radius:8px;padding:12px 14px"><div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">${icon('Sparkles', 13, { style: 'color:#5821B6' })}<span style="font-size:10px;font-family:var(--font-mono);letter-spacing:.08em;text-transform:uppercase;color:#5821B6;font-weight:600">AI Narrative Insight</span><span class="badge badge-cyan" style="margin-left:auto">Perlu review</span></div><div style="font-size:12.5px;color:var(--text-200);line-height:1.6">${trust(body)}</div>${cites ? h`<div style="margin-top:8px;font-size:10.5px;color:var(--text-300)">Sumber: ${cites}</div>` : ''}</div>`;
  }
  ui.aiNarrative = aiNarrative;

  function field(o) {
    o = o || {};
    var generatedId = o.id || ('va3-field-' + (++seq));
    var control = o.control || o.children || h`<input type="text" placeholder="">`;
    var span = o.span == null ? 2 : o.span;
    var labelFor = '';
    var controlOut;
    if (typeof control === 'string') {
      // Plain-string control: inject id/class/aria-invalid like the React cloneElement did.
      var str = control;
      var m = str.match(/^\s*<(input|select|textarea)/i);
      if (m) {
        var base = m[1].toLowerCase();
        var openTag = m[0];
        if (!/\bid\s*=/.test(str)) {
          str = str.replace(openTag, openTag + ' id="' + generatedId + '"');
          labelFor = generatedId;
        } else {
          var existingId = str.match(/\bid\s*=\s*"([^"]+)"|\bid\s*=\s*'([^']+)'/);
          labelFor = existingId ? (existingId[1] || existingId[2] || '') : '';
        }
        var clsMatch = str.match(/\bclass\s*=\s*"([^"]*)"|\bclass\s*=\s*'([^']*)'/);
        if (clsMatch) {
          var clsVal = clsMatch[1] || clsMatch[2] || '';
          if ((' ' + clsVal + ' ').indexOf(' ' + base + ' ') === -1) {
            str = str.replace(clsMatch[0], 'class="' + base + (clsVal ? ' ' + clsVal : '') + '"');
          }
        } else {
          var m2 = str.match(/^\s*<(input|select|textarea)/i);
          if (m2) str = str.replace(m2[0], m2[0] + ' class="' + base + '"');
        }
        if (o.error && !/\baria-invalid\s*=/.test(str)) {
          var gt = str.indexOf('>');
          if (gt > -1) str = str.slice(0, gt) + ' aria-invalid="true"' + str.slice(gt);
        }
      }
      controlOut = raw(str);
    } else {
      // Safe control: never flatten it. Reuse an existing id for the label if present.
      if (isSafe(control) && control.__html) {
        var idm = control.__html.match(/<[^>]*\bid="([^"]+)"/);
        if (idm) labelFor = idm[1];
      }
      controlOut = trust(control);
    }
    var labelAttr = labelFor ? raw(' for="' + labelFor + '"') : '';
    return h`<div class="field"${o.error ? raw(' data-invalid="true"') : ''} style="margin-bottom:14px;grid-column:span ${span}"><label${labelAttr} class="label" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">${o.label || ''}${o.required ? h`<span style="color:var(--down);margin-left:2px">*</span>` : ''}</label>${controlOut}${o.hint && !o.error ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${o.hint}</div>` : ''}${o.error ? h`<div role="alert" style="font-size:10.5px;color:var(--down);margin-top:4px;display:flex;align-items:center;gap:4px">${icon('AlertTriangle', 11)} ${o.error}</div>` : ''}</div>`;
  }
  ui.field = field;

  function tabs(o) {
    o = o || {};
    var groupId = o.id || ('va3-tabs-' + (++seq));
    var value = o.value;
    return h`<div class="tabs"><nav role="tablist" data-variant="line" aria-orientation="horizontal" data-va3-tabgroup="${groupId}" aria-label="${o.label || 'Tab'}" style="display:flex;border-bottom:1px solid var(--border-dim);padding:0 4px;gap:2px;overflow-x:auto">${(o.tabs || []).map(function (t) {
      var on = value === t.id;
      return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-state="${on ? 'active' : 'inactive'}" data-va3-tab="${t.id}"${o.dataAction ? raw(' data-action="' + o.dataAction + '"') : ''} tabindex="${on ? 0 : -1}" style="padding:10px 15px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-body);font-weight:${on ? 600 : 500};margin-bottom:-1px;display:flex;align-items:center;gap:6px;white-space:nowrap">${t.label}${t.count != null ? h`<span class="badge badge-unknown" style="font-size:10px;font-family:var(--font-mono);padding:0 5px">${t.count}</span>` : ''}${t.badge != null ? h`<span class="badge badge-unknown" style="margin:0">${t.badge}</span>` : ''}</button>`;
    })}</nav></div>`;
  }
  ui.tabs = tabs;

  function toggle(o) {
    if (typeof o === 'boolean') o = { checked: o };
    o = o || {};
    var id = o.id || ('va3-toggle-' + (++seq));
    return h`<label class="field" data-orientation="horizontal" style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;width:auto"><input id="${id}" type="checkbox" role="switch" class="input" data-state="${o.checked ? 'checked' : 'unchecked'}" data-va3-toggle${o.name ? raw(' name="' + o.name + '"') : ''}${o.dataAction ? raw(' data-action="' + o.dataAction + '"') : ''}${o.checked ? raw(' checked') : ''}${o.disabled ? raw(' disabled') : ''}>${o.label ? h`<span class="label" style="font-size:12.5px;color:var(--text-200)">${o.label}</span>` : ''}</label>`;
  }
  ui.toggle = toggle;

  function searchInput(o) {
    if (typeof o === 'string') o = { placeholder: o };
    o = o || {};
    var width = o.width == null ? 240 : o.width;
    var w = typeof width === 'number' ? width + 'px' : width;
    return h`<div style="display:flex;align-items:center;gap:8px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:0 10px;width:${w}">${icon('Search', 13, { style: 'color:var(--text-300);flex-shrink:0' })}<input class="input" data-va3-search${o.id ? raw(' id="' + o.id + '"') : ''}${o.name ? raw(' name="' + o.name + '"') : ''}${o.dataAction ? raw(' data-action="' + o.dataAction + '"') : ''} aria-label="${o.placeholder || 'Cari…'}" value="${o.value || ''}" placeholder="${o.placeholder || 'Cari…'}" style="border:none;background:transparent;padding:6px 0;font-size:12.5px;box-shadow:none;width:100%">${o.clearAction ? h`<button type="button" data-action="${o.clearAction}" aria-label="Bersihkan" style="background:none;border:none;cursor:pointer;color:var(--text-300);display:inline-flex">${icon('X', 13)}</button>` : ''}</div>`;
  }
  ui.searchInput = searchInput;

  function outletFilter(o) {
    o = o || {};
    var width = o.width == null ? 240 : o.width;
    var w = typeof width === 'number' ? width + 'px' : width;
    var outlets = o.outlets || [];
    var value = o.value;
    var currentObj = outlets.filter(function (x) { return x.id === value; })[0];
    var current = value === 'all' ? 'Semua outlet' : ((currentObj && currentObj.name) || 'Pilih outlet');
    var allowAll = o.allowAll !== false;
    function optRow(label, sub, val, active) {
      return h`<div role="option" tabindex="0" aria-selected="${active ? 'true' : 'false'}" data-va3-outlet-value="${val}"${o.dataAction ? raw(' data-action="' + o.dataAction + '"') : ''} style="padding:8px 13px;font-size:12.5px;cursor:pointer;display:flex;justify-content:space-between;gap:8px;color:${active ? 'var(--cyan)' : 'var(--text-200)'};background:${active ? 'var(--cyan-dim)' : 'transparent'}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${label}</span>${sub ? h`<span style="font-size:10.5px;color:var(--text-300);flex-shrink:0">${sub}</span>` : ''}</div>`;
    }
    var rows = [];
    if (allowAll) rows.push(optRow('Semua outlet', '', 'all', value === 'all'));
    outlets.forEach(function (ot) {
      rows.push(optRow(ot.name, ot.status === 'locked' ? '🔒 locked' : (ot.city || ''), ot.id, value === ot.id));
    });
    return h`<div data-va3-outlet style="position:relative"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-va3-outlet-btn${o.dataAction ? raw(' data-action="' + o.dataAction + '"') : ''} style="width:${w};justify-content:space-between;height:auto;min-height:28px" aria-haspopup="listbox" aria-expanded="false"><span data-va3-outlet-label style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${current}</span>${icon('ChevronDown', 13)}</button><div role="listbox" hidden data-va3-outlet-list style="position:absolute;top:calc(100% + 6px);right:0;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:var(--radius);min-width:${w};z-index:60;box-shadow:var(--shadow-md);max-height:320px;overflow-y:auto">${rows}</div></div>`;
  }
  ui.outletFilter = outletFilter;

  function statCell(o) {
    o = o || {};
    var val = o.value == null ? '' : o.value;
    return h`<div style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px"><div style="font-size:10px;color:var(--text-300);margin-bottom:3px">${o.label || ''}</div><div style="font-size:12.5px;font-family:${o.mono === false ? 'var(--font-body)' : 'var(--font-mono)'};color:${o.color || 'var(--text-100)'};font-weight:500">${isSafe(val) || Array.isArray(val) ? trust(val) : val}</div></div>`;
  }
  ui.statCell = statCell;

  function table(o) {
    o = o || {};
    var cols = o.columns || [];
    var rows = o.rows || [];
    var head = h`<thead><tr>${cols.map(function (c) {
      var st = [];
      if (c.align) st.push('text-align:' + c.align);
      if (c.width) st.push('width:' + (typeof c.width === 'number' ? c.width + 'px' : c.width));
      return h`<th${st.length ? raw(' style="' + st.join(';') + '"') : ''}>${c.title || c.label || ''}</th>`;
    })}</tr></thead>`;
    var bodyHtml;
    if (!rows.length) {
      var emptyHtml = (o.empty && typeof o.empty === 'object' && !isSafe(o.empty) && !Array.isArray(o.empty)) ? emptyState(o.empty) : trust(o.empty || emptyState({}));
      bodyHtml = h`<tbody><tr><td colspan="${Math.max(cols.length, 1)}">${emptyHtml}</td></tr></tbody>`;
    } else {
      bodyHtml = h`<tbody>${rows.map(function (row, ri) {
        return h`<tr${o.rowAction ? raw(' data-action="' + o.rowAction + '" data-va3-row-index="' + ri + '" tabindex="0" role="button"') : ''}>${cols.map(function (c) {
          var cell;
          if (typeof c.render === 'function') cell = c.render(row, ri);
          else if (c.key && row[c.key] != null) cell = row[c.key];
          else if (c.dataKey && row[c.dataKey] != null) cell = row[c.dataKey];
          else if (typeof c.render === 'string' && row[c.render] != null) cell = row[c.render];
          else cell = '';
          var cellOut = (isSafe(cell) || Array.isArray(cell) || (typeof c.render === 'function' && cell)) ? trust(cell) : cell;
          return c.align ? h`<td style="text-align:${c.align}">${cellOut}</td>` : h`<td>${cellOut}</td>`;
        })}</tr>`;
      })}</tbody>`;
    }
    return h`<table class="table${o.class ? ' ' + o.class : ''}">${head}${bodyHtml}</table>`;
  }
  ui.table = table;

  ui.sourceNote = function (children) {
    return h`<div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:8px;line-height:1.45">Sumber: ${trust(children || '')}</div>`;
  };
  ui.notAvailable = function () {
    return h`<span style="color:var(--text-300);font-style:italic">Not Available</span>`;
  };

  // ---- delegated behaviour (installed once) ----
  if (!window.__va3KitDelegated) {
    window.__va3KitDelegated = true;
    function closeTips(except) {
      document.querySelectorAll('[data-va3-tip]').forEach(function (wrap) {
        if (wrap === except) return;
        var tip = wrap.querySelector('[role="tooltip"]');
        var btn = wrap.querySelector('[data-va3-tip-btn]');
        if (tip) tip.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
    function closeOutlets(except) {
      document.querySelectorAll('[data-va3-outlet]').forEach(function (wrap) {
        if (wrap === except) return;
        var list = wrap.querySelector('[data-va3-outlet-list]');
        var btn = wrap.querySelector('[data-va3-outlet-btn]');
        if (list) list.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
    function fire(name, detail, target) {
      try { target.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: detail })); } catch (e) { /* ignore */ }
    }
    document.addEventListener('click', function (e) {
      var closest = function (sel) { return e.target.closest ? e.target.closest(sel) : null; };
      var tipBtn = closest('[data-va3-tip-btn]');
      if (tipBtn) {
        e.stopPropagation();
        var wrap = tipBtn.closest('[data-va3-tip]');
        var tip = wrap && wrap.querySelector('[role="tooltip"]');
        if (tip) {
          var willOpen = tip.hidden;
          closeTips(wrap);
          tip.hidden = !willOpen;
          tipBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        }
        return;
      }
      var outletBtn = closest('[data-va3-outlet-btn]');
      if (outletBtn) {
        var owrap = outletBtn.closest('[data-va3-outlet]');
        var list = owrap && owrap.querySelector('[data-va3-outlet-list]');
        if (list) {
          var willOpen2 = list.hidden;
          closeOutlets(owrap);
          list.hidden = !willOpen2;
          outletBtn.setAttribute('aria-expanded', willOpen2 ? 'true' : 'false');
        }
        return;
      }
      var opt = closest('[data-va3-outlet-value]');
      if (opt) {
        var ow = opt.closest('[data-va3-outlet]');
        var val = opt.getAttribute('data-va3-outlet-value');
        var labelEl = ow && ow.querySelector('[data-va3-outlet-label]');
        if (labelEl) labelEl.textContent = opt.textContent.replace(/🔒 locked.*$/, '').trim() || labelEl.textContent;
        if (ow) {
          ow.querySelectorAll('[data-va3-outlet-value]').forEach(function (el) {
            var active = el === opt;
            el.setAttribute('aria-selected', active ? 'true' : 'false');
            el.style.color = active ? 'var(--cyan)' : 'var(--text-200)';
            el.style.background = active ? 'var(--cyan-dim)' : 'transparent';
          });
          var lst = ow.querySelector('[data-va3-outlet-list]');
          var obtn = ow.querySelector('[data-va3-outlet-btn]');
          if (lst) lst.hidden = true;
          if (obtn) obtn.setAttribute('aria-expanded', 'false');
        }
        fire('va3:outlet-change', { value: val }, opt);
        return;
      }
      var tabBtn = closest('[data-va3-tab]');
      if (tabBtn) {
        var group = tabBtn.closest('[data-va3-tabgroup]');
        if (group) {
          group.querySelectorAll('[data-va3-tab]').forEach(function (b) {
            var on = b === tabBtn;
            b.setAttribute('aria-selected', on ? 'true' : 'false');
            b.setAttribute('data-state', on ? 'active' : 'inactive');
            b.tabIndex = on ? 0 : -1;
            b.style.borderBottom = on ? '2px solid var(--cyan)' : '2px solid transparent';
            b.style.color = on ? 'var(--cyan)' : 'var(--text-300)';
            b.style.fontWeight = on ? '600' : '500';
          });
        }
        fire('va3:tab-change', { id: tabBtn.getAttribute('data-va3-tab'), tab: tabBtn.getAttribute('data-va3-tab') }, tabBtn);
        return;
      }
      if (!closest('[data-va3-tip]')) closeTips(null);
      if (!closest('[data-va3-outlet]')) closeOutlets(null);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeTips(null); closeOutlets(null); }
      if (e.key === 'Enter' || e.key === ' ') {
        var opt = e.target.closest ? e.target.closest('[data-va3-outlet-value]') : null;
        if (opt && e.target === opt) { e.preventDefault(); opt.click(); }
      }
    });
    document.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-va3-toggle]') : null;
      if (t) {
        t.setAttribute('data-state', t.checked ? 'checked' : 'unchecked');
        fire('va3:toggle', { checked: t.checked, value: t.checked, name: t.getAttribute('name') }, t);
      }
    });
    document.addEventListener('input', function (e) {
      var s = e.target.closest ? e.target.closest('[data-va3-search]') : null;
      if (s) fire('va3:search', { value: s.value, query: s.value }, s);
    });
  }
})();
