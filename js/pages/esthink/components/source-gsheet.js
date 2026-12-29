// source-gsheet.js — bantuan Google Sheets untuk wizard sumber dan drawer detail.
// Data contoh, mode akses, dan hasil tes ada di src/lib/biStudio.js.
(function () {
  'use strict';
  var App = window.App;
  function B() {
    try { return App.libSync('lib/biStudio.js') || {}; } catch (e) { return {}; }
  }
  function sample() { return B().GSHEET_SAMPLE || { id: '', url: '', title: '', tabs: [] }; }
  function serviceAccount() { return B().GSHEET_SERVICE_ACCOUNT || ''; }
  function sampleUrl() { return sample().url || ''; }
  function sampleId() { return sample().id || ''; }
  function accessModes() {
    return (B().GSHEET_ACCESS_MODES || [['service-account', 'Akun layanan (service account)']]).slice();
  }
  function accessLabel(key) {
    var list = accessModes(), v = key === 'oauth' ? 'oauth' : 'service-account';
    for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1];
    return v;
  }
  function parseSpreadsheetId(input) {
    var lib = B();
    return typeof lib.parseSpreadsheetId === 'function' ? lib.parseSpreadsheetId(input) : '';
  }
  function canonicalUrl(id) {
    return id ? 'https://docs.google.com/spreadsheets/d/' + id + '/edit' : '';
  }
  function discoverTabs(spreadsheetId) {
    var s = sample();
    var known = !!spreadsheetId && spreadsheetId === s.id;
    var tabs = (s.tabs || []).map(function (t) {
      return { name: t.name, rows: Number(t.rows) || 0, cols: Number(t.cols) || 0, headers: (t.headers || []).slice() };
    });
    return {
      title: known ? s.title : 'Spreadsheet ' + String(spreadsheetId || '').slice(0, 10) + '…',
      tabs: tabs
    };
  }
  function testOptions() {
    return (B().GSHEET_TEST_OPTIONS || [['ok', 'Berhasil']]).slice();
  }
  function testResult(sim) {
    var map = B().GSHEET_TEST_RESULT || {};
    return map[sim] || map.ok || ['ok', 'Terhubung'];
  }
  function sourceDetailOf(title, tabs) {
    var list = tabs || [];
    var total = list.reduce(function (acc, t) { return acc + (Number(t.rows) || 0); }, 0);
    return (title || 'Google Sheets') + ' · ' + list.length + ' tab · ' + total.toLocaleString('id-ID') + ' baris';
  }

  window.__sourceGsheet = {
    serviceAccount: serviceAccount,
    sampleUrl: sampleUrl,
    sampleId: sampleId,
    accessModes: accessModes,
    accessLabel: accessLabel,
    parseSpreadsheetId: parseSpreadsheetId,
    canonicalUrl: canonicalUrl,
    discoverTabs: discoverTabs,
    testOptions: testOptions,
    testResult: testResult,
    sourceDetailOf: sourceDetailOf
  };
})();
