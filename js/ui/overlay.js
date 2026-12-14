// js/ui/overlay.js — App.ui.modal / drawer / confirm / toast (classic script).
// Ports HEAD:src/screens/esthink/_shared.jsx Modal/Drawer/ConfirmDialog/useToast
// and the focus-trap behaviour of HEAD:src/lib/a11y.js (focus first element,
// trap Tab inside, restore focus on close) to native <dialog showModal()>.
// Escape closes via the native dialog "cancel" event; backdrop click closes.
// Contract section 6: markup is built with h``/Safe values; body/footer props may be
// Safe (h, App.raw, App.icon) or arrays of Safe, interpolated straight into h``.
// Only the final assignment to innerHTML flattens, with String(...) at the very end.
//
// Focus trap for page-owned panels (K1): App.ui.trapFocus(container) -> release()
// reuses the same trap() as the dialogs. It listens for Tab on the container
// (Tab events from inside bubble to it), keeps Tab/Shift+Tab cycling inside,
// and restore() returns focus to the element focused before the call. It does
// not move focus on install (callers focus the first control themselves, as
// buildDialog does after trap()). Invalid containers return a no-op release.
// Existing modal/drawer/confirm behaviour is unchanged.
(function () {
  'use strict';
  window.App = window.App || {};
  var ui = (window.App.ui = window.App.ui || {});
  var seq = 0;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  function h(strings) {
    if (typeof window.App.h !== 'function') throw new Error('App.h is not loaded (js/core/app.js must load before js/ui/overlay.js)');
    return window.App.h.apply(null, [strings].concat(Array.prototype.slice.call(arguments, 1)));
  }
  function isSafe(v) { return !!(v && typeof v === 'object' && '__html' in v); }
  function trust(v) {
    if (v == null || v === false) return '';
    if (isSafe(v)) return v;
    if (Array.isArray(v)) return v.map(trust);
    return typeof window.App.raw === 'function' ? window.App.raw(v) : v;
  }
  function icon(name, size, attrs) { return window.App.icon ? window.App.icon(name, size || 16, attrs) : ''; }
  function focusables(node) {
    return Array.prototype.slice.call(node.querySelectorAll(FOCUSABLE)).filter(function (el) { return el.offsetParent !== null; });
  }

  function trap(dlg, prevFocus) {
    var onKey = function (e) {
      if (e.key !== 'Tab') return;
      var items = focusables(dlg);
      if (!items.length) { e.preventDefault(); dlg.focus(); return; }
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    dlg.addEventListener('keydown', onKey);
    return function release() {
      dlg.removeEventListener('keydown', onKey);
      if (prevFocus && typeof prevFocus.focus === 'function') { try { prevFocus.focus(); } catch (e) { /* gone */ } }
    };
  }

  function buildDialog(o, kind) {
    o = o || {};
    var prevFocus = document.activeElement;
    var dlg = document.createElement('dialog');
    var titleId = 'va3-title-' + (++seq);
    dlg.className = (o.className || kind) + ' esthink-theme';
    dlg.setAttribute('tabindex', '-1');
    dlg.setAttribute('role', kind === 'alert-dialog' ? 'alertdialog' : 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', titleId);
    if (o.title) dlg.setAttribute('aria-label', o.title);
    if (kind === 'sheet') dlg.setAttribute('data-side', 'right');

    var isDrawer = kind === 'sheet';
    var width = o.width || (isDrawer ? 520 : 560);
    var panelStyle = isDrawer
      ? 'width:' + width + 'px;max-width:100vw;max-height:100dvh;height:100dvh;background:var(--bg-elevated);border-left:1px solid var(--border-base);box-shadow:var(--shadow-lg);display:flex;flex-direction:column;overflow:hidden;padding:0;margin:0;position:fixed;top:0;right:0;z-index:50'
      : 'width:' + width + 'px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;box-shadow:var(--shadow-lg);display:flex;flex-direction:column;overflow:hidden;padding:0;margin:0';

    var tabsHtml = '';
    if (isDrawer && o.tabs && o.tabs.length) {
      var bodyTabActive = o.activeTab || o.tabs[0].id;
      tabsHtml = h`<div class="tabs"><div role="tablist" data-variant="line" aria-orientation="horizontal" style="display:flex;border-bottom:1px solid var(--border-dim);padding:0 12px;gap:2px;overflow-x:auto;flex-shrink:0">${o.tabs.map(function (t) {
        var on = bodyTabActive === t.id;
        return h`<button type="button" id="${titleId + '-tab-' + t.id}" role="tab" tabindex="${on ? 0 : -1}" aria-selected="${on ? 'true' : 'false'}" data-state="${on ? 'active' : 'inactive'}" data-va3-drawer-tab="${t.id}" style="padding:10px 12px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px;white-space:nowrap">${t.label}</button>`;
      })}</div></div>`;
    }

    var headerIcon = o.danger ? icon('AlertTriangle', 17, { style: 'color:var(--down)' }) : '';
    var header = h`<header style="padding:18px 22px;border-bottom:1px solid var(--border-dim);display:flex;flex-direction:row;align-items:flex-start;justify-content:space-between;gap:12px"><div style="min-width:0">${o.title ? h`<div style="display:flex;align-items:center;gap:9px">${trust(headerIcon)}<span id="${titleId}" style="font-weight:700;font-family:var(--font-display)">${o.title}</span></div>` : ''}${o.sub ? h`<div style="font-size:11px;color:var(--text-300);margin-top:2px">${o.sub}</div>` : ''}</div><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-va3-close aria-label="Tutup" style="min-height:36px;min-width:36px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">${icon('X', isDrawer ? 15 : 14)}</button></header>`;

    var bodyStyle = isDrawer
      ? 'flex:1;overflow-y:auto;padding:22px'
      : (kind === 'alert-dialog' ? 'padding:18px 22px;font-size:13px;color:var(--text-200);line-height:1.6;overflow-y:auto;flex:1' : 'padding:22px;overflow-y:auto;flex:1');
    var footerHtml = o.footer
      ? h`<footer data-va3-footer style="padding:14px 22px;border-top:1px solid var(--border-dim);display:flex;flex-direction:row;justify-content:flex-end;align-items:center;gap:9px;flex-shrink:0;min-height:36px;flex-wrap:wrap">${trust(o.footer)}</footer>`
      : '';

    dlg.innerHTML = String(h`<div style="${panelStyle}">${trust(header)}${trust(tabsHtml)}<section data-va3-body role="${isDrawer ? 'tabpanel' : 'document'}" style="${bodyStyle}">${trust(o.body || '')}</section>${trust(footerHtml)}</div>`);
    document.body.appendChild(dlg);

    var releaseTrapFn = null;
    var closed = false;
    function finish() {
      if (closed) return;
      closed = true;
      if (releaseTrapFn) releaseTrapFn();
      // Remove after close so dialog 'close' handlers in callers still see node briefly.
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      if (typeof o.onClose === 'function') { try { o.onClose(); } catch (e) { /* caller error */ } }
    }
    function close(result) {
      if (closed) return;
      if (dlg.open) { try { dlg.close(result); } catch (e) { /* not open */ } }
      finish();
    }
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); }); // Escape key
    dlg.addEventListener('close', function () { finish(); });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) { close(); return; } // backdrop (dialog element itself)
      var closeBtn = e.target.closest ? e.target.closest('[data-va3-close]') : null;
      if (closeBtn) { close(); return; }
      var actBtn = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (actBtn && typeof o.onAction === 'function') o.onAction(actBtn.getAttribute('data-va3-action'), actBtn);
      var tabBtn = e.target.closest ? e.target.closest('[data-va3-drawer-tab]') : null;
      if (tabBtn) {
        var activeId = tabBtn.getAttribute('data-va3-drawer-tab');
        dlg.querySelectorAll('[data-va3-drawer-tab]').forEach(function (b) {
          var on = b === tabBtn;
          b.setAttribute('aria-selected', on ? 'true' : 'false');
          b.setAttribute('data-state', on ? 'active' : 'inactive');
          b.tabIndex = on ? 0 : -1;
          b.style.borderBottom = on ? '2px solid var(--cyan)' : '2px solid transparent';
          b.style.color = on ? 'var(--cyan)' : 'var(--text-300)';
          b.style.fontWeight = on ? '600' : '500';
        });
        if (typeof o.onTab === 'function') o.onTab(activeId, tabBtn);
        try { tabBtn.dispatchEvent(new CustomEvent('va3:drawer-tab', { bubbles: true, detail: { id: activeId } })); } catch (err) { /* ignore */ }
      }
    });
    dlg.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-va3-drawer-tab')) {
        e.preventDefault();
        e.target.click();
      }
    });

    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    releaseTrapFn = trap(dlg, prevFocus);
    dlg.setAttribute('data-state', 'open');
    var first = focusables(dlg)[0];
    (first || dlg).focus();

    var bodyEl = dlg.querySelector('[data-va3-body]');
    return {
      el: dlg,
      dialog: dlg,
      body: bodyEl,
      close: close,
      setBody: function (html) {
        // Final assignment only (section 6): Safe -> string here, never before.
        if (!bodyEl) return;
        bodyEl.innerHTML = html == null ? '' : String(html);
      },
      setFooter: function (html) {
        var f = dlg.querySelector('[data-va3-footer]');
        if (f) f.innerHTML = html == null ? '' : String(html);
      }
    };
  }

  ui.modal = { open: function (o) { return buildDialog(o || {}, 'dialog'); } };
  ui.drawer = { open: function (o) { return buildDialog(o || {}, 'sheet'); } };

  // K1: expose the dialog focus trap for page-owned slide-over panels.
  ui.trapFocus = function (container) {
    if (!container || typeof container.addEventListener !== 'function' || typeof container.querySelectorAll !== 'function') {
      return function release() {};
    }
    return trap(container, document.activeElement);
  };

  ui.confirm = function (o) {
    o = o || {};
    return new Promise(function (resolve) {
      var settled = false;
      function done(ok) {
        if (settled) return;
        settled = true;
        resolve(ok);
      }
      var handle = buildDialog({
        title: o.title || 'Konfirmasi',
        body: o.body || '',
        danger: !!o.danger,
        width: o.width || 440,
        footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-va3-confirm-cancel style="min-height:36px">Batal</button><button type="button" class="${o.danger ? 'btn-sm-destructive' : 'btn-sm-primary'}" data-variant="${o.danger ? 'destructive' : 'default'}" data-size="sm" data-va3-confirm-ok${o.confirmDisabled ? h` disabled` : ''} style="min-width:110px;min-height:36px;justify-content:center">${o.confirmLabel || 'Konfirmasi'}</button>`,
        onClose: function () { done(false); }
      }, 'alert-dialog');
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-va3-confirm-ok]')) {
          done(true);
          handle.close(true);
        } else if (e.target.closest && e.target.closest('[data-va3-confirm-cancel]')) {
          handle.close(false); // onClose resolves false
        }
      });
    });
  };

  // useToast port: toast(kind, msg). kind: 'success' | 'error' | 'info' (default success).
  // Also accepts the _shared.jsx order toast(msg, tone) for compatibility.
  ui.toast = function (kind, msg) {
    if (msg == null) { msg = kind; kind = 'success'; }
    if (kind !== 'success' && kind !== 'error' && kind !== 'info') {
      var swap = kind; kind = msg; msg = swap;
      if (kind !== 'success' && kind !== 'error' && kind !== 'info') kind = 'success';
    }
    var wrap = document.createElement('div');
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    wrap.style.cssText = 'position:fixed;bottom:22px;right:22px;z-index:300;animation:slideRight .28s ease';
    var borderColor = kind === 'success' ? 'var(--up)' : kind === 'error' ? 'var(--down)' : 'var(--cyan)';
    var ic = kind === 'success' ? icon('CheckCircle2', 16, { style: 'color:var(--up)' })
      : kind === 'error' ? icon('AlertTriangle', 16, { style: 'color:var(--down)' })
      : icon('Info', 16, { style: 'color:var(--cyan)' });
    wrap.innerHTML = String(h`<div style="display:flex;align-items:center;gap:9px;padding:11px 16px;background:var(--bg-elevated);border:1px solid var(--border-base);border-left:3px solid ${borderColor};border-radius:8px;box-shadow:var(--shadow-lg);font-size:13px;color:var(--text-100);max-width:360px">${trust(ic)}<span>${msg}</span></div>`);
    document.body.appendChild(wrap);
    var timer = setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 3200);
    return function dismiss() { clearTimeout(timer); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
  };
})();
