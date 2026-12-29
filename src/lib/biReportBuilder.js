esp.define("lib/biReportBuilder.js", function (require, module, exports) {
  "use strict";

  // Satu tabel untuk visual pertama. Editor selanjutnya memakai seluruh model.
  exports.firstVisual = function (B, st, ds, choice) {
    const fields = B.fieldsOf(ds, st.measures, st.calcs);
    const tables = ds.tables.filter(id => B.BI_TABLES[id] && fields.measures.some(m => m.table === id));
    const preferred = B.tablesOfMeasure(choice.metric, st.measures, st.calcs)[0];
    const table = tables.includes(choice.table) ? choice.table :
      tables.includes(preferred) ? preferred : (tables.includes('transactions') ? 'transactions' : tables[0]);
    const dims = fields.dims.filter(d => d.tables.includes(table));
    const metrics = fields.measures.filter(m => m.table === table).concat(fields.calcs.filter(m =>
      B.tablesOfMeasure(m.id, st.measures, st.calcs).every(id => id === table)));
    const dim = dims.find(d => d.id === choice.dim) || dims.find(d => d.id === ds.siteDim) || dims[0];
    const metric = metrics.find(m => m.id === choice.metric) || metrics.find(m => m.id === 'pendapatan') || metrics[0];
    const name = metric ? metric.label + (dim ? ' per ' + dim.label : '') : '';
    const desc = metric ? (dim ? 'Bandingkan ' + metric.label + ' berdasarkan ' + dim.label + ' selama periode laporan.' :
      'Pantau ' + metric.label + ' selama periode laporan.') : '';
    return { tables, table, dims, metrics, dim, metric, name, desc };
  };

  exports.publishError = function (B, draft, fields) {
    if (!draft.visuals.length) return 'Tambahkan setidaknya satu visual sebelum diterbitkan.';
    const metrics = fields.measures.concat(fields.calcs);
    for (const [i, v] of draft.visuals.entries()) {
      const label = 'Visual ' + (i + 1) + ' — ';
      if (v.type === 'text') {
        if (!String(v.text || '').trim()) return label + 'isi catatan atau hapus visual kosong.';
        continue;
      }
      if (!v.values.length || v.values.some(id => !metrics.some(m => m.id === id)))
        return label + 'pilih metrik yang tersedia untuk Nilai.';
      if ((!B.NO_AXIS_NEEDED.includes(v.type) && !v.axis.length) ||
          v.axis.concat(v.legend || []).some(id => !fields.dims.some(d => d.id === id)))
        return label + 'periksa dimensi Sumbu dan Legenda.';
    }
    return '';
  };
});
