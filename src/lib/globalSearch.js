esp.define("lib/globalSearch.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.OBJECT_TYPES = void 0;
exports.collectSearchIndex = collectSearchIndex;
exports.searchObjects = searchObjects;
var _api = require("./api");
var _machines = require("./machines");
var _hcAssets = require("./hcAssets");
// ============================================================================
// Pencarian global lintas objek (FR-SPF-026).
//
// Sebelumnya pencarian topbar hanya menelusuri nama menu. Sesuai FR, pencarian
// harus menjangkau OBJEK: aset, alert, work order, alamat IP, kendaraan, mesin,
// dan peralatan kesehatan — dengan tipe, status, lokasi, dan tautan langsung.
//
// Dua aturan yang dipegang di sini:
//   1. Hasil dibatasi SCOPE IZIN. Modul yang tidak dilisensikan atau tidak
//      diberikan ke grup user tidak boleh bocor lewat pencarian.
//   2. Setiap hasil membawa navId + navParams sehingga dapat dibuka langsung
//      pada baris/entitas yang dimaksud, bukan sekadar halamannya.
// ============================================================================

// Tiap tipe objek: label tampilan, menu tujuan, dan menu-id lisensi yang
// menaunginya (dipakai untuk penyaringan scope izin).
const OBJECT_TYPES = exports.OBJECT_TYPES = {
  asset: {
    label: 'Aset',
    nav: 'registry',
    menu: 'it'
  },
  alert: {
    label: 'Alert',
    nav: 'alert-center',
    menu: 'alerts'
  },
  ticket: {
    label: 'Work Order',
    nav: 'ticket-all',
    menu: 'ticketing'
  },
  ip: {
    label: 'Alamat IP',
    nav: 'ip-management',
    menu: 'it'
  },
  vehicle: {
    label: 'Kendaraan',
    nav: 'fleet-registry',
    menu: 'fleet'
  },
  machine: {
    label: 'Mesin',
    nav: 'mfg-machines',
    menu: 'manufacturing'
  },
  hcasset: {
    label: 'Alat Medis',
    nav: 'hc-registry',
    menu: 'healthcare'
  },
  page: {
    label: 'Halaman',
    nav: null,
    menu: null
  }
};
const hit = (q, ...fields) => fields.some(f => String(f ?? '').toLowerCase().includes(q));

/**
 * Kumpulkan objek yang dapat dicari untuk satu tenant.
 * `can(menuId)` menentukan modul mana yang boleh muncul — dipasok App dari
 * entitlement lisensi ∩ permission grup. Sumber yang gagal dimuat diabaikan
 * agar satu modul bermasalah tidak mematikan seluruh pencarian.
 */
async function collectSearchIndex(tenantId, can = () => true) {
  if (!tenantId) return [];
  const allowed = t => !OBJECT_TYPES[t].menu || can(OBJECT_TYPES[t].menu);
  const safe = p => p.catch(() => []);
  const [assets, tickets, vehicles, alerts, ipPools, ipUnreg] = await Promise.all([allowed('asset') ? safe(_api.Assets.list(tenantId)) : [], allowed('ticket') ? safe(_api.Tickets.list(tenantId)) : [], allowed('vehicle') ? safe(_api.Vehicles.list(tenantId)) : [], allowed('alert') ? safe(_api.DeviceAlerts.list(tenantId)) : [], allowed('ip') ? safe((0, _api.getSeries)(tenantId, 'ip.pool')) : [], allowed('ip') ? safe((0, _api.getSeries)(tenantId, 'ip.unregistered')) : []]);
  const out = [];
  for (const a of assets ?? []) {
    out.push({
      kind: 'asset',
      id: a.code,
      title: a.name,
      subtitle: [a.vendor, a.model].filter(Boolean).join(' '),
      status: a.status,
      location: a.site,
      extra: a.ip,
      navId: 'registry',
      navParams: {
        assetCode: a.code
      }
    });
  }
  for (const t of tickets ?? []) {
    out.push({
      kind: 'ticket',
      id: t.code,
      title: t.title,
      subtitle: [t.module, t.assignee || t.team].filter(Boolean).join(' · '),
      status: t.status,
      location: t.site,
      navId: 'ticket-all',
      navParams: {
        ticketCode: t.code
      }
    });
  }
  for (const v of vehicles ?? []) {
    out.push({
      kind: 'vehicle',
      id: v.code,
      title: v.plate,
      subtitle: [v.brand, v.model, v.driver].filter(Boolean).join(' · '),
      status: v.status,
      location: v.site,
      extra: v.imei,
      navId: 'fleet-registry',
      navParams: {
        vehicleCode: v.code
      }
    });
  }
  for (const al of alerts ?? []) {
    out.push({
      kind: 'alert',
      id: al.code,
      title: `${al.device} — ${al.metric}`,
      subtitle: `${al.value} (threshold ${al.threshold}) · ${al.severity}`,
      status: al.status,
      location: al.site,
      navId: 'alert-center',
      navParams: {
        alertCode: al.code
      }
    });
  }

  // Alamat IP: gabungan pool terdaftar dan IP terpakai yang belum terdaftar.
  for (const p of ipPools ?? []) {
    out.push({
      kind: 'ip',
      id: p.cidr || p.subnet || p.name,
      title: p.cidr || p.subnet || p.name,
      subtitle: p.name || p.vlan || 'IP Pool',
      status: p.status,
      location: p.site,
      navId: 'ip-management',
      navParams: {
        ip: p.cidr || p.subnet
      }
    });
  }
  for (const p of ipUnreg ?? []) {
    out.push({
      kind: 'ip',
      id: p.ip,
      title: p.ip,
      subtitle: p.hostname || 'Belum terdaftar di NMS',
      status: 'unregistered',
      location: p.site,
      navId: 'ip-management',
      navParams: {
        ip: p.ip
      }
    });
  }
  if (allowed('machine')) {
    for (const m of (0, _machines.loadMachines)(tenantId) ?? []) {
      out.push({
        kind: 'machine',
        id: m.code,
        title: m.name,
        subtitle: [m.cap, m.maint].filter(Boolean).join(' · '),
        status: m.state,
        location: m.line || m.area || null,
        navId: 'mfg-machines',
        navParams: {
          machineCode: m.code
        }
      });
    }
  }
  if (allowed('hcasset')) {
    for (const h of (0, _hcAssets.loadHcAssets)(tenantId) ?? []) {
      out.push({
        kind: 'hcasset',
        id: h.code,
        title: h.name,
        subtitle: [h.cls, h.vendor].filter(Boolean).join(' · '),
        status: h.ready,
        location: h.ward,
        navId: 'hc-registry',
        navParams: {
          hcCode: h.code
        }
      });
    }
  }
  return out;
}

/** Saring indeks dengan kata kunci; cocok pada ID, judul, subjudul, dan lokasi. */
function searchObjects(index, query, limit = 12) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return index.filter(o => hit(q, o.id, o.title, o.subtitle, o.location, o.extra))
  // Kecocokan pada ID didahulukan — orang biasanya menempel kode persis.
  .sort((a, b) => {
    const ax = String(a.id ?? '').toLowerCase() === q ? 0 : String(a.id ?? '').toLowerCase().startsWith(q) ? 1 : 2;
    const bx = String(b.id ?? '').toLowerCase() === q ? 0 : String(b.id ?? '').toLowerCase().startsWith(q) ? 1 : 2;
    return ax - bx;
  }).slice(0, limit);
}
});
