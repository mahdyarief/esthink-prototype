esp.define("lib/a11y.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.rowProps = exports.onActivateKey = exports.buttonProps = void 0;
exports.useFocusTrap = useFocusTrap;
var _react = require("react");
// Enter/Space activation for non-button interactive elements (WCAG 2.1.1).
const onActivateKey = fn => e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
};

// Props bundle to make a clickable <div>/card/tile keyboard-operable.
exports.onActivateKey = onActivateKey;
const buttonProps = (fn, label) => ({
  role: 'button',
  tabIndex: 0,
  onClick: fn,
  onKeyDown: onActivateKey(fn),
  ...(label ? {
    'aria-label': label
  } : {})
});

// Props for a clickable table row — keeps <tr> table semantics but adds
// keyboard operability + an accessible name.
exports.buttonProps = buttonProps;
const rowProps = (fn, label) => ({
  tabIndex: 0,
  onClick: fn,
  onKeyDown: onActivateKey(fn),
  ...(label ? {
    'aria-label': label
  } : {}),
  style: {
    cursor: 'pointer'
  }
});

// Focus management for dialogs (WCAG 2.4.3): when `active`, move focus into the
// container, trap Tab within it, and restore focus to the prior element on close.
// Returns a ref to attach to the dialog panel (which should have tabIndex={-1}).
exports.rowProps = rowProps;
function useFocusTrap(active) {
  const ref = (0, _react.useRef)(null);
  (0, _react.useEffect)(() => {
    if (!active || !ref.current) return;
    const node = ref.current;
    const prevFocus = document.activeElement;
    const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const focusables = () => [...node.querySelectorAll(SEL)].filter(el => el.offsetParent !== null);

    // Move focus into the dialog.
    const first = focusables()[0];
    (first || node).focus();
    const onKey = e => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) {
        e.preventDefault();
        node.focus();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    node.addEventListener('keydown', onKey);
    return () => {
      node.removeEventListener('keydown', onKey);
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };
  }, [active]);
  return ref;
}
});
