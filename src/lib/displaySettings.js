esp.define("lib/displaySettings.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.saveDisplay = exports.loadDisplay = exports.displayKey = exports.DEFAULT_DISPLAY = void 0;
// ============================================================================
// Display preferences — shared by the Settings ▸ Display submenu and the
// screens that honour them (e.g. Dashboard Finansial SLA section). Per-tenant.
// ============================================================================
const DEFAULT_DISPLAY = exports.DEFAULT_DISPLAY = {
  showSlaSection: true
};
const displayKey = tid => `atlasone_display_settings_${tid ?? 'anon'}`;
exports.displayKey = displayKey;
const loadDisplay = tid => {
  try {
    const d = JSON.parse(localStorage.getItem(displayKey(tid)) || 'null');
    return d ? {
      ...DEFAULT_DISPLAY,
      ...d
    } : {
      ...DEFAULT_DISPLAY
    };
  } catch {
    return {
      ...DEFAULT_DISPLAY
    };
  }
};
exports.loadDisplay = loadDisplay;
const saveDisplay = (tid, next) => {
  try {
    localStorage.setItem(displayKey(tid), JSON.stringify(next));
  } catch {}
};
exports.saveDisplay = saveDisplay;
});
