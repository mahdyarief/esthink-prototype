esp.define("lib/maintSchedule.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.PM_MODULES = exports.H_MINUS = void 0;
exports.addPlan = addPlan;
exports.licensedModules = exports.intervalDays = void 0;
exports.loadPlans = loadPlans;
exports.planStatus = exports.moduleLabel = void 0;
exports.removePlan = removePlan;
exports.syncPmTickets = syncPmTickets;
exports.ticketDate = void 0;
exports.updatePlan = updatePlan;
exports.windowStatus = windowStatus;
exports.windowTicketDate = void 0;
var _api = require("./api");
var _bldOps = require("./bldOps");
var _ticketing = require("./ticketing");
// ============================================================================
// Maintenance Schedule — jadwal preventive maintenance (PM) satu pintu untuk
// IT Infrastructure, Fleet & Vehicle, dan Building (MoM Building, Des 2026).
//
// - Jadwal PM Building tetap disimpan di store Building (bldOps › PMs) karena
//   dipakai juga oleh kesehatan sistem dan blokir life-safety. Jadwal IT dan
//   Fleet disimpan di store lokal milik berkas ini.
// - Setiap jadwal membuat tiket otomatis H-7 sebelum jatuh tempo, supaya
//   pekerjaan sudah punya tiket sebelum statusnya terlanjur jatuh tempo.
//   Tiket masuk Ticketing dengan modul sesuai asetnya; grup dan assignee kosong.
// - Tiket ditandai `source: 'maintenance'` dan `source_ref: KODE@TANGGAL`, jadi
//   satu siklus jadwal hanya punya satu tiket. Saat tiket itu ditutup, jadwal
//   bergeser ke siklus berikutnya.
// - Maintenance Window (blackout) yang terjadwal juga mendapat tiket otomatis
//   H-7 sebelum mulai (`source_ref: MW:KODE`), satu tiket per window. Tiketnya
//   ditutup otomatis saat window diselesaikan atau dibatalkan. Sebaliknya tidak:
//   menutup tiket tidak menyelesaikan window, karena penutupan window mencatat
//   waktu selesai dan biaya sebenarnya.
// Work order dan insiden/keluhan tidak dikelola di sini: ditangani di Ticketing.
// ============================================================================

const H_MINUS = exports.H_MINUS = 7;
const PM_MODULES = exports.PM_MODULES = [{
  key: 'IT',
  label: 'IT Infrastructure',
  menu: 'it',
  satuan: 'Aset',
  prefix: 'PM-IT'
}, {
  key: 'Fleet',
  label: 'Fleet & Vehicle',
  menu: 'fleet',
  satuan: 'Kendaraan',
  prefix: 'PM-FL'
}, {
  key: 'Building',
  label: 'Building',
  menu: 'building',
  satuan: 'Aset gedung',
  prefix: 'PM'
}];
const moduleLabel = k => PM_MODULES.find(m => m.key === k)?.label || k;
/** Modul yang dilisensikan tenant. `allowed` null = tanpa penyaring (mis. sesi Estrada). */
exports.moduleLabel = moduleLabel;
const licensedModules = allowed => PM_MODULES.filter(m => !allowed || allowed.has(m.menu)).map(m => m.key);
exports.licensedModules = licensedModules;
const DAY = 86400000;
const iso = ms => new Date(ms + 7 * 3600000).toISOString().slice(0, 10); // tanggal WIB
const fromNow = n => iso(Date.now() + n * DAY);
const uid = () => `pm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const KEY = tid => `atlasone_pm_plans_${tid ?? 'anon'}`;

// ── Store jadwal IT & Fleet ──────────────────────────────────────────────────
function readLocal(tid) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (v && Array.isArray(v.list)) return v;
  } catch {/* abaikan */}
  return null;
}
function writeLocal(tid, v) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(v));
  } catch {/* abaikan */}
}
const localList = tid => readLocal(tid)?.list || [];

/** Contoh jadwal awal, dibuat sekali per tenant dari aset dan kendaraan yang benar-benar ada. */
function seedLocal(tid, assets, vehicles) {
  const st = readLocal(tid) || {
    seeded: {},
    list: []
  };
  const add = (module, code, asset, assetName, task, interval, last, next, vendor) => st.list.push({
    id: uid(),
    module,
    code,
    asset,
    assetName,
    task,
    basis: 'Tanggal',
    interval,
    last: fromNow(last),
    next: fromNow(next),
    vendor,
    blockIfOverdue: false
  });
  if (!st.seeded.IT && assets.length) {
    const a = assets[0],
      b = assets[1] || assets[0];
    add('IT', 'PM-IT-001', a.code, a.name || a.type || '', 'Pembaruan firmware dan backup konfigurasi', '90 hari', -85, 5, 'Tim Network internal');
    add('IT', 'PM-IT-002', b.code, b.name || b.type || '', 'Pembersihan fisik, cek suhu dan kipas', '30 hari', -10, 20, 'Tim Network internal');
    st.seeded.IT = true;
  }
  if (!st.seeded.Fleet && vehicles.length) {
    const a = vehicles[0],
      b = vehicles[1] || vehicles[0];
    const nm = v => [v.plate, v.type].filter(Boolean).join(' · ');
    add('Fleet', 'PM-FL-001', a.code, nm(a), 'Servis berkala (oli, filter, rem)', '90 hari', -87, 3, 'Bengkel rekanan');
    add('Fleet', 'PM-FL-002', b.code, nm(b), 'Uji KIR dan pemeriksaan ban', '180 hari', -120, 60, 'Bengkel rekanan');
    st.seeded.Fleet = true;
  }
  writeLocal(tid, st);
}

// ── Daftar gabungan ──────────────────────────────────────────────────────────
const fromBuilding = p => ({
  ...p,
  module: 'Building',
  asset: p.system,
  assetName: '',
  key: `Building:${p.id}`
});
const fromLocal = p => ({
  ...p,
  key: `${p.module}:${p.id}`
});
/** Semua jadwal PM tenant untuk modul yang diminta, urut dari yang paling dekat jatuh tempo. */
function loadPlans(tid, modules = PM_MODULES.map(m => m.key)) {
  const list = [...localList(tid).map(fromLocal), ...(modules.includes('Building') ? _bldOps.PMs.load(tid).map(fromBuilding) : [])];
  return list.filter(p => modules.includes(p.module)).sort((a, b) => String(a.next || '9').localeCompare(String(b.next || '9')));
}
function addPlan(tid, f) {
  if (f.module === 'Building') {
    _bldOps.PMs.add(tid, {
      code: (0, _bldOps.nextCode)(_bldOps.PMs.load(tid), 'PM'),
      system: f.asset,
      task: f.task,
      basis: f.basis,
      interval: f.interval,
      last: f.last,
      next: f.next,
      vendor: f.vendor,
      blockIfOverdue: !!f.blockIfOverdue
    });
    return;
  }
  const st = readLocal(tid) || {
    seeded: {},
    list: []
  };
  const prefix = PM_MODULES.find(m => m.key === f.module).prefix;
  st.list.push({
    id: uid(),
    module: f.module,
    code: (0, _bldOps.nextCode)(st.list.filter(p => p.module === f.module), prefix),
    asset: f.asset,
    assetName: f.assetName || '',
    task: f.task,
    basis: f.basis,
    interval: f.interval,
    last: f.last,
    next: f.next,
    vendor: f.vendor,
    blockIfOverdue: false
  });
  writeLocal(tid, st);
}
function updatePlan(tid, plan, patch) {
  if (plan.module === 'Building') {
    const {
      asset,
      assetName,
      module,
      key,
      ...rest
    } = patch;
    _bldOps.PMs.update(tid, plan.id, {
      ...rest,
      ...(asset != null ? {
        system: asset
      } : {})
    });
    return;
  }
  const st = readLocal(tid);
  if (!st) return;
  const {
    module,
    key,
    ...rest
  } = patch;
  st.list = st.list.map(p => p.id === plan.id ? {
    ...p,
    ...rest
  } : p);
  writeLocal(tid, st);
}
function removePlan(tid, plan) {
  if (plan.module === 'Building') {
    _bldOps.PMs.remove(tid, plan.id);
    return;
  }
  const st = readLocal(tid);
  if (!st) return;
  st.list = st.list.filter(p => p.id !== plan.id);
  writeLocal(tid, st);
}
const planStatus = (plan, tid) => (0, _bldOps.pmStatus)(plan, tid);
exports.planStatus = planStatus;
const intervalDays = plan => parseInt(String(plan.interval).replace(/\D/g, ''), 10) || 30;
/** Tanggal tiket otomatis dibuat untuk siklus berjalan (H-7). */
exports.intervalDays = intervalDays;
const ticketDate = plan => plan.next ? iso(new Date(plan.next + 'T00:00:00+07:00').getTime() - H_MINUS * DAY) : null;
exports.ticketDate = ticketDate;
const refOf = plan => `${plan.code}@${plan.next}`;

// ── Maintenance Window ───────────────────────────────────────────────────────
/**
 * Status window dihitung dari waktu — kecuali selesai dan dibatalkan, yang hanya
 * dicapai lewat penutupan. Dipakai juga oleh tabel Maintenance Window.
 * 'upcoming' | 'ongoing' | 'overdue' (perlu ditutup) | 'completed' | 'cancelled'
 */
function windowStatus(m) {
  if (m.status === 'cancelled') return 'cancelled';
  if (m.status === 'completed' || m.actual_cost_idr) return 'completed';
  const kini = Date.now();
  const dari = m.from_ts ? new Date(m.from_ts).getTime() : null;
  const sampai = m.to_ts ? new Date(m.to_ts).getTime() : null;
  if (!dari || !sampai) return 'upcoming';
  if (kini < dari) return 'upcoming';
  if (sampai && kini > sampai) return 'overdue';
  return 'ongoing';
}
const windowModule = m => (m?.module || (m?.scope === 'Armada' ? 'FLEET' : 'IT')) === 'FLEET' ? 'Fleet' : 'IT';
const windowRef = m => `MW:${m.code}`;
/** Tanggal tiket otomatis dibuat untuk sebuah maintenance window (H-7 sebelum mulai). */
const windowTicketDate = m => m.from_ts ? iso(new Date(m.from_ts).getTime() - H_MINUS * DAY) : null;
exports.windowTicketDate = windowTicketDate;
const isClosed = t => t.status === 'Closed' || t.status === 'Resolved';

// ── Penghubung jadwal → Ticketing ────────────────────────────────────────────
const chain = new Map(); // antrean per tenant: sinkron dijalankan satu per satu supaya tiket tidak dobel
/**
 * Sinkronkan jadwal PM dengan Ticketing:
 *   1. tiket siklus berjalan sudah ditutup → jadwal bergeser ke siklus berikutnya;
 *   2. jatuh tempo ≤ H-7 dan belum ada tiket → tiket dibuat otomatis.
 *   3. maintenance window mulai ≤ H-7 dan belum ada tiket → tiket dibuat; window
 *      yang sudah selesai/dibatalkan → tiketnya ditutup.
 * Hasil: { tickets: { [plan.key]: { code, status } }, windows: { [kode window]: { code, status } },
 *          created: [kode], rolled: [kode jadwal], closed: [kode tiket], error }.
 * Aman dipanggil berulang; pemanggilan bersamaan untuk tenant yang sama diantrekan.
 */
function syncPmTickets(tid, modules = PM_MODULES.map(m => m.key)) {
  if (!tid) return Promise.resolve({
    tickets: {},
    windows: {},
    created: [],
    rolled: [],
    closed: [],
    error: null
  });
  const next = (chain.get(tid) || Promise.resolve()).then(() => run(tid, modules));
  chain.set(tid, next.catch(() => {}));
  return next;
}
async function run(tid, modules) {
  const out = {
    tickets: {},
    windows: {},
    created: [],
    rolled: [],
    closed: [],
    error: null
  };
  // Contoh jadwal IT/Fleet butuh daftar aset; gagal memuat aset tidak menghentikan sinkron.
  const st = readLocal(tid);
  if (!st?.seeded?.IT || !st?.seeded?.Fleet) {
    const [assets, vehicles] = await Promise.all([modules.includes('IT') && !st?.seeded?.IT ? _api.Assets.list(tid).catch(() => []) : [], modules.includes('Fleet') && !st?.seeded?.Fleet ? _api.Vehicles.list(tid).catch(() => []) : []]);
    seedLocal(tid, assets || [], vehicles || []);
  }
  let existing;
  try {
    existing = await _api.Tickets.list(tid);
  } catch (e) {
    out.error = e?.message || String(e);
    return out;
  }
  const byRef = new Map(existing.filter(t => t.source === 'maintenance' && t.source_ref).map(t => [t.source_ref, t]));
  // Tiket Building yang dibuat versi lama (tanpa source_ref) dikenali dari catatan lamanya.
  let legacy = {};
  try {
    legacy = JSON.parse(localStorage.getItem(`atlasone_bld_pm_h7_${tid ?? 'anon'}`)) || {};
  } catch {/* abaikan */}
  const byCode = new Map(existing.map(t => [t.code, t]));
  for (const plan of loadPlans(tid, modules)) {
    let t = byRef.get(refOf(plan)) || (plan.module === 'Building' ? byCode.get(legacy[`${plan.code}:${plan.next}`]) : null);
    if (t && isClosed(t)) {
      const done = String(t.closed_at || '').slice(0, 10) || (0, _bldOps.today)();
      updatePlan(tid, plan, {
        last: done,
        next: iso(new Date(done + 'T00:00:00+07:00').getTime() + intervalDays(plan) * DAY)
      });
      out.rolled.push(plan.code);
      continue;
    }
    const d = (0, _bldOps.daysUntil)(plan.next);
    if (!t && d != null && d <= H_MINUS) {
      try {
        // Kode tiket TPM-xxx (tiket PM), sengaja beda dari kode jadwal PM-xxx.
        const priority = d < 0 ? 'P1' : 'P3',
          created_at = new Date().toISOString();
        t = await _api.Tickets.create(tid, {
          code: await (0, _api.nextCode)(tid, 'tickets', 'TPM'),
          priority,
          status: 'New',
          wo_type: 'Preventive',
          created_at,
          sla_due: (0, _ticketing.slaDueFor)(created_at, priority),
          source: 'maintenance',
          source_ref: refOf(plan),
          title: `PM ${plan.asset}: ${plan.task}`,
          assignee: null,
          team: null,
          asset: plan.asset || null,
          site: null,
          created_by: 'system',
          sla_breach: false,
          module: plan.module,
          scheduled_date: plan.next,
          description: `Dibuat otomatis ${H_MINUS} hari sebelum jatuh tempo dari jadwal ${plan.code} (jatuh tempo ${plan.next}, interval ${plan.interval}${plan.vendor ? `, pelaksana ${plan.vendor}` : ''}).`
        });
        out.created.push(t.code);
      } catch (e) {
        console.warn('[Maintenance Schedule] gagal membuat tiket', plan.code, e?.message || e);
        out.error = e?.message || String(e);
      }
    }
    if (t) out.tickets[plan.key] = {
      code: t.code,
      status: t.status
    };
  }

  // Maintenance Window (aset IT dan Fleet).
  if (modules.includes('IT') || modules.includes('Fleet')) {
    let windows = [];
    try {
      windows = await _api.Maintenance.list(tid);
    } catch {
      windows = [];
    }
    for (const m of windows || []) {
      const mod = windowModule(m);
      if (!m.code || !modules.includes(mod)) continue;
      const st = windowStatus(m),
        ended = st === 'completed' || st === 'cancelled';
      let t = byRef.get(windowRef(m));
      try {
        if (t && ended && !isClosed(t)) {
          t = (await _api.Tickets.update(t.id, {
            status: 'Closed',
            closed_at: new Date().toISOString()
          })) || {
            ...t,
            status: 'Closed'
          };
          out.closed.push(t.code);
        } else if (!t && !ended && m.from_ts && new Date(m.from_ts).getTime() - Date.now() <= H_MINUS * DAY) {
          // Kode tiket TMW-xxx (tiket maintenance window).
          const priority = st === 'overdue' ? 'P2' : 'P3',
            created_at = new Date().toISOString();
          const tgl = x => new Date(x).toLocaleString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          });
          t = await _api.Tickets.create(tid, {
            code: await (0, _api.nextCode)(tid, 'tickets', 'TMW'),
            priority,
            status: 'New',
            wo_type: 'Preventive',
            created_at,
            sla_due: (0, _ticketing.slaDueFor)(created_at, priority),
            source: 'maintenance',
            source_ref: windowRef(m),
            title: `Maintenance window ${m.code}: ${m.name || ''}`.trim(),
            assignee: null,
            team: null,
            asset: m.target_code || null,
            site: null,
            created_by: 'system',
            sla_breach: false,
            module: mod,
            scheduled_date: iso(new Date(m.from_ts).getTime()),
            description: `Dibuat otomatis ${H_MINUS} hari sebelum maintenance window ${m.code} (${tgl(m.from_ts)} sampai ${tgl(m.to_ts)}). Selama window berlangsung, notifikasi alert asetnya dibungkam dan downtime tidak dihitung. Tiket ini ditutup otomatis saat window diselesaikan atau dibatalkan.`
          });
          out.created.push(t.code);
        }
      } catch (e) {
        console.warn('[Maintenance Schedule] gagal menyinkronkan tiket window', m.code, e?.message || e);
        out.error = e?.message || String(e);
      }
      if (t) out.windows[m.code] = {
        code: t.code,
        status: t.status
      };
    }
  }
  if ((out.created.length || out.closed.length) && typeof window !== 'undefined') window.dispatchEvent(new Event('atlasone:tickets-changed'));
  return out;
}
});
