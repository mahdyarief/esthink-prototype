// source-rest.js — bantuan REST API simulasi untuk wizard sumber dan drawer detail.
// Data, aturan, dan pemetaan ada di src/lib/biStudio.js; tidak ada request HTTP nyata.
(function () {
  'use strict';
  var App = window.App;
  var B0 = {};
  try { B0 = App.libSync('lib/biStudio.js') || {}; } catch (e) { B0 = {}; }
  function sample() { return B0.REST_SAMPLE || { url: '', params: [], headers: [], pagination: {}, records: [] }; }
  function sampleFields() {
    var s = sample(), p = s.pagination || {};
    return {
      restUrl: s.url || '',
      restAuthMode: s.authMode || 'api-key',
      restHeader: s.header || 'X-API-Key',
      restSecret: s.secret || '',
      restParams: B0.restPairLines(s.params),
      restHeaders: B0.restPairLines(s.headers),
      restPagination: p.mode || 'page',
      restPageParam: p.pageParam || 'page',
      restSizeParam: p.sizeParam || 'per_page',
      restPageSize: String(p.pageSize || 100),
      restRoot: s.root || 'data',
      restTable: s.table || 'orders',
      restPreviewSim: 'ok'
    };
  }
  function authModes() { return (B0.REST_AUTH_MODES || [['api-key', 'API Key']]).slice(); }
  function authLabel(key) {
    var list = authModes(), v = key === 'bearer' ? 'bearer' : 'api-key';
    for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1];
    return v;
  }
  function paginationModes() { return (B0.REST_PAGINATION_MODES || [['none', 'Tanpa paginasi']]).slice(); }
  function paginationLabel(key) {
    var list = paginationModes(), v = String(key || 'none');
    for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1];
    return v;
  }
  function testOptions() { return (B0.REST_TEST_OPTIONS || [['ok', 'Berhasil']]).slice(); }
  function testResult(sim) {
    var map = B0.REST_TEST_RESULT || {};
    return map[sim] || map.ok || ['ok', 'Terhubung (simulasi)'];
  }
  function previewOptions() { return (B0.REST_PREVIEW_OPTIONS || [['ok', 'Berhasil']]).slice(); }
  function previewResult(sim, root) {
    return B0.restPreviewResult ? B0.restPreviewResult(sim, root) : { state: sim === 'cors' || sim === 'error' ? 'error' : sim === 'empty' ? 'empty' : 'ready', message: '' };
  }
  function previewTable(map) {
    return B0.restPreviewTable ? B0.restPreviewTable(map) : { columns: [], rows: [] };
  }
  function validate(f) { return B0.restValidate ? B0.restValidate(f) : 'Modul REST API belum siap.'; }
  function defaultMapping() { return B0.restDefaultMapping ? B0.restDefaultMapping() : []; }
  function mappingError(map) { return B0.restMappingError ? B0.restMappingError(map) : ''; }
  function parsePairs(text) { return B0.restParsePairs ? B0.restParsePairs(text) : []; }
  function pairLines(list) { return B0.restPairLines ? B0.restPairLines(list) : ''; }
  function safePairs(list) { return B0.restSafePairs ? B0.restSafePairs(list) : []; }
  function previewResponse() { return B0.REST_SAMPLE_RESPONSE || { data: [] }; }
  function sampleRecords() { return sample().records || previewResponse().data || []; }
  function root() { return sample().root || 'data'; }
  function valueAt(obj, path) { return B0.restValueAt ? B0.restValueAt(obj, path) : undefined; }
  function sourceDetail(url) { return B0.restSourceDetail ? B0.restSourceDetail(url) : String(url || ''); }
  function endpointUrl(raw) { return B0.restEndpointUrl ? B0.restEndpointUrl(raw) : String(raw || ''); }

  window.__sourceRest = {
    sample: sample,
    sampleFields: sampleFields,
    sampleRecords: sampleRecords,
    previewResponse: previewResponse,
    root: root,
    authModes: authModes,
    authLabel: authLabel,
    paginationModes: paginationModes,
    paginationLabel: paginationLabel,
    testOptions: testOptions,
    testResult: testResult,
    previewOptions: previewOptions,
    previewResult: previewResult,
    previewTable: previewTable,
    validate: validate,
    defaultMapping: defaultMapping,
    mappingError: mappingError,
    parsePairs: parsePairs,
    pairLines: pairLines,
    safePairs: safePairs,
    valueAt: valueAt,
    sourceDetail: sourceDetail,
    endpointUrl: endpointUrl
  };
})();
