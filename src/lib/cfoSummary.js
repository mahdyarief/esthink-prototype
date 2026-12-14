// ============================================================================
// Ringkasan eksekutif untuk CFO Dashboard (PRD CFO Dashboard v1.0).
//
// CFO Dashboard tidak punya rumus sendiri. Modul ini memanggil engine domain
// dengan masukan yang SAMA PERSIS dengan layar domainnya:
//   • IT    — computeCfo + computeItFinance, seperti Dashboard Finansial IT
//             (CFODashboard.jsx)
//   • Fleet — computeFleetFinance, seperti Dashboard Finansial Fleet
//             (FleetFinance.jsx)
// lalu hanya menjumlahkan. Dengan begitu angka domain di CFO Dashboard selalu
// sama dengan Dashboard Finansial domain itu untuk periode yang sama (CFO-02).
//
// Periode terkunci (Tutup Periode, C4 / CFO-09): bila snapshot periode itu
// memuat ringkasan eksekutif, angka dibaca dari sana. Snapshot lama yang
// belum memuatnya dihitung ulang memakai TARIF YANG DIBEKUKAN di snapshot,
// sehingga mengubah tarif sesudah tutup periode tidak mengubah angkanya.
// ============================================================================
import {
  AssetFinancials, DowntimeEvents, SlaContracts, getFinanceSettings, Assets,
  Tickets, Maintenance, FleetFinancials, Vehicles,
} from './api'
import {
  computeCfo, computeItFinance, computeFleetFinance, withBookValue, withSlaFacts,
  isInactive, DEFAULT_SETTINGS, FLEET_DEFAULTS, QUALITY, asOfPeriod,
} from './finance'
import { loadIncidentCosts, costMaps, periodStatus } from './finCosts'
import { loadSlaInputs } from './downtime'
import { loadTrips } from './trips'
import { loadExcursions, loadCompartments } from './coldchain'

/** Label kualitas gabungan (PRD 5.1). */
export function qualityOf(qs) {
  if (!qs.length) return QUALITY.NONE
  if (qs.every(q => q === QUALITY.FULL)) return QUALITY.FULL
  if (qs.every(q => q === QUALITY.NONE)) return QUALITY.NONE
  return QUALITY.PARTIAL
}
const worst = (...qs) => qs.includes(QUALITY.NONE) ? QUALITY.NONE : qs.includes(QUALITY.PARTIAL) ? QUALITY.PARTIAL : QUALITY.FULL

/** Muat semua masukan sekali; perhitungan per periode memakai hasil ini. */
export async function loadExecInputs(tenantId) {
  const [af, ev, sla, fs, reg, tk, mw, ffin, veh] = await Promise.all([
    AssetFinancials.list(tenantId), DowntimeEvents.list(tenantId), SlaContracts.list(tenantId),
    getFinanceSettings(tenantId), Assets.list(tenantId), Tickets.list(tenantId), Maintenance.list(tenantId),
    FleetFinancials.list(tenantId), Vehicles.list(tenantId),
  ])
  return {
    tenantId,
    finRows: af ?? [], events: ev ?? [], slas: sla ?? [], settings: fs ?? null,
    registry: reg ?? [], tickets: tk ?? [], maintenance: mw ?? [],
    fleetFin: ffin ?? [], vehicles: veh ?? [],
    trips: loadTrips(tenantId), excursions: loadExcursions(tenantId), compartments: loadCompartments(tenantId),
  }
}

/**
 * Hitung angka eksekutif satu periode.
 * slaInputs opsional (hasil loadSlaInputs) — hanya untuk kolom Risiko lain.
 * lang 'EN' membuat teks keterangan (catatan domain, penyebab, rincian sumber)
 * dalam bahasa Inggris. Angka tidak terpengaruh. Snapshot periode terkunci
 * menyimpan teks apa adanya, jadi keterangannya tetap bahasa saat ditutup.
 */
export function computeExecutive(inp, periode, slaInputs = null, lang = 'ID') {
  const en = lang === 'EN'
  const T = (id, enText) => (en ? enText : id)
  const rp = (n) => money(n, en)
  const per = periodStatus(inp.tenantId, periode)
  const locked = per.status === 'closed'
  const snap = locked ? per.snapshot : null
  if (snap?.exec) return { ...snap.exec, periode, locked, closedAt: per.closed_at, fromSnapshot: true }

  // Tarif: periode terkunci memakai tarif yang dibekukan di snapshot.
  const base = (locked && snap?.settings) || inp.settings || DEFAULT_SETTINGS
  const sIT = { ...DEFAULT_SETTINGS, ...base }
  const sFL = { ...DEFAULT_SETTINGS, ...FLEET_DEFAULTS, ...base }
  const asOf = asOfPeriod(periode)
  const costs = loadIncidentCosts(inp.tenantId)

  // ── IT (sama dengan CFODashboard.jsx) ────────────────────────────────────
  const itRows = inp.finRows.filter(r => (r.module || 'IT') === 'IT')
  const registryByCode = Object.fromEntries(inp.registry.map(r => [r.code, r]))
  const assetsCalc = withBookValue(itRows, registryByCode, sIT, asOf)
  const mtd = inp.events.filter(e => e.month === periode)
  const mapsIT = costMaps({ tickets: inp.tickets, maintenance: inp.maintenance, periode, costs, assets: inp.registry, vehicles: [] })
  const recovery = Object.values(mapsIT.itRecovery).reduce((n, v) => n + v, 0)
  const slasCalc = slaInputs ? inp.slas.map(c => withSlaFacts(c, slaInputs.events, asOf, slaInputs.windows)) : []
  const cfo = computeCfo({ assets: assetsCalc, events: mtd, slas: slasCalc, settings: sIT, asOf, recovery })
  const itf = computeItFinance({ finRows: assetsCalc, registryByCode, events: mtd, settings: sIT, asOf,
    recoveryByAsset: mapsIT.itRecovery, maintByAsset: mapsIT.itMaint })
  const itWhy = [
    itf.noBook ? T(`IT: ${itf.noBook} aset belum punya data pembelian di Asset Registry`, `IT: ${itf.noBook} asset(s) have no purchase data in Asset Registry`) : '',
    itf.noUtil ? T(`IT: ${itf.noUtil} aset tanpa data utilisasi dari monitoring`, `IT: ${itf.noUtil} asset(s) have no utilization data from monitoring`) : '',
  ].filter(Boolean).join(' · ')

  // Sumber exposure per aset IT: beban idle + opportunity + dampak downtime.
  const wacc = Number(sIT.idle_wacc_pct || 0) / 100 / 12
  const bookOf = Object.fromEntries(assetsCalc.map(a => [a.asset_code, a]))
  const itSources = itf.perAsset.map(a => {
    const row = bookOf[a.code] || {}
    const idle = isInactive(sIT, row, asOf)
    const beban = idle ? a.monthly : 0
    const opp = idle ? Math.round(Number(row.book_value || 0) * wacc) : 0
    const days = idle && row.idle_since ? Math.floor((asOf - new Date(row.idle_since)) / 86400000) : null
    const sebab = [idle ? T(`Aset tidak aktif ${days} hari`, `Asset inactive for ${days} days`) : '', a.downtime ? 'Downtime' : ''].filter(Boolean).join(' + ')
    const rinci = [beban && `${T('beban', 'idle burden')} ${rp(beban)}`, idle && `opportunity ${rp(opp)}`, a.downtime && `downtime ${rp(a.downtime)}`].filter(Boolean).join(' + ')
    return { name: a.name, code: a.code, domain: 'IT', kind: sebab, amt: beban + opp + a.downtime, rinci }
  }).filter(x => x.amt > 0)

  // ── Fleet (sama dengan FleetFinance.jsx) ─────────────────────────────────
  const mapsFL = costMaps({ tickets: inp.tickets, maintenance: inp.maintenance, periode, costs, assets: [], vehicles: inp.vehicles })
  const fl = computeFleetFinance({
    vehicles: inp.vehicles, finRows: inp.fleetFin, costRows: inp.finRows.filter(r => r.module === 'FLEET'),
    trips: inp.trips, excursions: inp.excursions, compartments: inp.compartments,
    settings: sFL, asOf, periode, extraMaint: mapsFL.fleetMaint || {},
  })
  const waccFL = Number(sFL.idle_wacc_pct || 0) / 100 / 12
  const flSources = fl.rows.filter(r => r.inactive).map(r => {
    const opp = Math.round((r.bv?.book || 0) * waccFL)
    return { name: r.plate, code: r.type || r.code, domain: 'Fleet', kind: T(`Kendaraan tidak aktif ${r.idleDays} hari`, `Vehicle inactive for ${r.idleDays} days`),
      amt: r.fixed + opp, rinci: `${T('beban', 'idle burden')} ${rp(r.fixed)} + opportunity ${rp(opp)}` }
  }).filter(x => x.amt > 0)

  const domains = [
    { key: 'it', menu: 'it',
      sunk: cfo.sunkCost, opp: cfo.opportunityCost, tco: itf.tcoTotal, hidden: cfo.inactiveBurden + itf.leakage,
      sunkNote: T(`beban aset idle ${rp(cfo.inactiveBurden)} + dampak downtime ${rp(cfo.downtimeImpact)}`,
        `idle asset burden ${rp(cfo.inactiveBurden)} + downtime impact ${rp(cfo.downtimeImpact)}`),
      oppNote: T(`modal idle ${rp(cfo.idleCapital)} × WACC ${Number(sIT.idle_wacc_pct)}%/th ÷ 12`,
        `idle capital ${rp(cfo.idleCapital)} × WACC ${Number(sIT.idle_wacc_pct)}%/yr ÷ 12`),
      hiddenNote: T(`beban idle ${rp(cfo.inactiveBurden)} + leakage ${rp(itf.leakage)}`,
        `idle burden ${rp(cfo.inactiveBurden)} + leakage ${rp(itf.leakage)}`),
      risk: [
        cfo.mttrCostGap ? `${T('Gap MTTR', 'MTTR Cost Gap')} ${rp(cfo.mttrCostGap)}` : T('Gap MTTR: tidak ada', 'MTTR Cost Gap: none'),
        !inp.slas.length ? T('Penalti SLA: belum ada kontrak', 'SLA Penalty: no contract yet')
          : slaInputs ? `${T('Penalti SLA', 'SLA Penalty')} ${rp(cfo.slaExposure)}` : T('Penalti SLA: memuat…', 'SLA Penalty: loading…'),
      ].join(' · '),
      q: worst(itf.qualityBook, itf.qualityUtil), why: itWhy },
    { key: 'fleet', menu: 'fleet',
      sunk: fl.inactiveBurden, opp: fl.opportunity, tco: fl.tco, hidden: fl.idleCost + fl.fuelVariance,
      sunkNote: T(`beban kendaraan tidak aktif ${rp(fl.inactiveBurden)} (${fl.inactiveCount} kendaraan)`,
        `inactive vehicle burden ${rp(fl.inactiveBurden)} (${fl.inactiveCount} vehicle(s))`),
      oppNote: T(`nilai buku ${rp(fl.idleCapital)} × WACC ${Number(sFL.idle_wacc_pct)}%/th ÷ 12`,
        `book value ${rp(fl.idleCapital)} × WACC ${Number(sFL.idle_wacc_pct)}%/yr ÷ 12`),
      hiddenNote: `Idle Cost ${rp(fl.idleCost)} + Fuel Variance ${rp(fl.fuelVariance)}`,
      risk: `Cold-chain Exposure ${rp(fl.exposure)} ${T('(sudah di TCO)', '(already in TCO)')}`,
      // Mesin Fleet menulis penyebabnya dalam bahasa Indonesia; versi Inggris
      // disusun dari jumlah kendaraan di awal kalimat itu.
      q: fl.q.book, why: fl.why.book
        ? T(`Fleet: ${fl.why.book}`, `Fleet: ${parseInt(fl.why.book, 10)} vehicle(s) are missing Purchase Price / Purchase Year / Economic Life in Fleet Registry`)
        : '' },
  ]

  const sources = [...itSources, ...flSources].sort((a, b) => b.amt - a.amt)
  return { periode, locked, closedAt: per.closed_at || null, fromSnapshot: false, domains, sources }
}

/** Muat masukan SLA periode (asinkron) — hanya dipakai kolom Risiko lain. */
export const loadExecSla = (tenantId, periode) => loadSlaInputs(tenantId, asOfPeriod(periode))

/** Ringkasan yang disimpan ke snapshot Tutup Periode supaya CFO Dashboard terkunci. */
export function execSnapshot(exec) {
  const { domains, sources } = exec
  return { domains, sources }
}

// Rupiah penuh. Bahasa Inggris memakai pemisah ribuan koma (Rp 30,550,000).
const money = (n, en = false) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString(en ? 'en-US' : 'id-ID')
