// building-zone-form.js — kolom zona, sumber utama, ambang, dan jadwal yang sama di Okupansi Live dan Energi.
// prefix membedakan atribut data tiap halaman ('ob' | 'en'); st memuat { zone, primary, thr, schedStart, schedEnd, excludePrecool }.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  function fields(X, prefix, st, thrHint) {
    var a = 'data-' + prefix;
    return [
      ui.field({ label: 'Zona', span: 1, control: h`<select class="select" ${a}-zone aria-label="Pilih zona"><option value="all"${st.zone === 'all' ? ' selected' : ''}>Semua zona</option>${X.BLD_FLOORS.map(function (f) { return h`<option value="${f.floor}"${st.zone === f.floor ? ' selected' : ''}>${f.floor}</option>`; })}</select>` }),
      ui.field({ label: 'Sumber utama tunggal', span: 1, hint: 'berlaku per zona terpilih (atau semua zona)', control: h`<select class="select" ${a}-source aria-label="Pilih sumber utama">${X.BLD_SOURCES.map(function (s, i) { return h`<option value="${i}"${(st.primary[st.zone] || 0) === i ? ' selected' : ''}>${s.name}</option>`; })}</select>` }),
      ui.field({ label: 'Ambang okupansi rendah (%)', span: 1, hint: thrHint, control: h`<input type="number" min="0" max="100" class="input" ${a}-thr aria-label="Ambang okupansi persen" value="${st.zone === 'all' ? 15 : st.thr[st.zone]}">` }),
      ui.field({ label: 'Jadwal operasional mulai', span: 1, control: h`<input type="time" class="input" ${a}-sched-start aria-label="Jadwal operasional mulai" value="${st.schedStart}">` }),
      ui.field({ label: 'Jadwal operasional selesai', span: 1, control: h`<input type="time" class="input" ${a}-sched-end aria-label="Jadwal operasional selesai" value="${st.schedEnd}">` }),
      ui.field({ label: 'Kecualikan jendela pre-cooling', span: 1, control: h`<input type="checkbox" ${a}-precool aria-label="Kecualikan jendela pre-cooling"${st.excludePrecool ? ' checked' : ''} style="width:18px;height:18px;margin-top:6px">` })
    ];
  }

  // Tulis nilai kolom t ke st. True bila t memang salah satu kolom di atas.
  function apply(X, prefix, t, st) {
    var has = function (n) { return t.hasAttribute('data-' + prefix + '-' + n); };
    var zones = X.floorsOf(st.zone);
    if (has('zone')) st.zone = t.value;
    else if (has('source')) zones.forEach(function (f) { st.primary[f.floor] = Number(t.value) || 0; });
    else if (has('thr')) zones.forEach(function (f) { st.thr[f.floor] = Math.max(0, Math.min(100, Number(t.value) || 0)); });
    else if (has('sched-start')) st.schedStart = t.value || '00:00';
    else if (has('sched-end')) st.schedEnd = t.value || '23:59';
    else if (has('precool')) st.excludePrecool = !!t.checked;
    else return false;
    return true;
  }

  window.BuildingZoneForm = { fields: fields, apply: apply };
})();
