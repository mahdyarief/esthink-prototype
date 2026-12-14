esp.define("lib/supabaseClient.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.supabase = exports.isSupabaseConfigured = void 0;
var _mockClient = require("./mockClient");
// Data is local fictional mock data.

const supabase = exports.supabase = _mockClient.mockClient;
const isSupabaseConfigured = exports.isSupabaseConfigured = true;
});
