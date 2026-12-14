esp.define("lib/backupHistory.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.VERSION_STATUS = void 0;
exports.addVersion = addVersion;
exports.diffConfig = diffConfig;
exports.downloadConfig = downloadConfig;
exports.fileNameFor = void 0;
exports.loadVersions = loadVersions;
exports.recordBackup = recordBackup;
exports.saveVersions = saveVersions;
exports.versionsOfJob = exports.versionsOfAsset = void 0;
// ============================================================================
// Riwayat versi config backup — per aset.
//
// Scope backup dipersempit menjadi BACKUP ASET saja: satu job selalu terikat ke
// satu aset di Asset Registry. Tidak ada job lepas tanpa aset, supaya "backup
// apa" selalu bisa dijawab dan riwayatnya dapat ditampilkan dari dua arah:
//   • Backup & DR   → detail job, seluruh versi, unduh, bandingkan
//   • Asset Registry → tab Backup pada aset tersebut
//
// Nilai sesungguhnya dari config backup bukan sekadar menyimpan berkas, tapi
// mengetahui APA YANG BERUBAH antar versi — karena itu di sini ada pembanding
// baris, bukan cuma daftar unduhan.
// ============================================================================

const KEY = tid => `atlasone_backup_versions_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'bv' + Math.random().toString(36).slice(2, 9);
const VERSION_STATUS = exports.VERSION_STATUS = {
  success: {
    label: 'Berhasil',
    badge: 'badge-up'
  },
  failed: {
    label: 'Gagal',
    badge: 'badge-critical'
  },
  partial: {
    label: 'Sebagian',
    badge: 'badge-warn'
  }
};

// ── Contoh isi config per vendor ──────────────────────────────────────────
const ciscoConfig = ({
  host,
  ip,
  ntp,
  banner,
  acl,
  vlanDesc
}) => `!
! Cisco IOS configuration
! hostname ${host}
!
version 17.9
service timestamps debug datetime msec
service password-encryption
!
hostname ${host}
!
banner motd ^${banner}^
!
interface GigabitEthernet0/0
 description Uplink-Core
 ip address ${ip} 255.255.255.0
 no shutdown
!
interface Vlan10
 description ${vlanDesc}
 ip address 10.10.10.1 255.255.255.0
!
ip access-list extended MGMT-IN
${acl.map(a => ` permit tcp host ${a} any eq 22`).join('\n')}
 deny   ip any any log
!
ntp server ${ntp}
!
snmp-server community public RO
snmp-server location Jakarta-DC
!
line vty 0 4
 transport input ssh
 exec-timeout 10 0
!
end`;
const fortinetConfig = ({
  host,
  ip,
  ntp,
  policyName,
  adminTimeout
}) => `#config-version=FGT600E-7.4
config system global
    set hostname "${host}"
    set admintimeout ${adminTimeout}
    set timezone 04
end
config system interface
    edit "port1"
        set ip ${ip} 255.255.255.0
        set allowaccess ping https ssh
        set alias "WAN-Uplink"
    next
end
config system ntp
    set ntpsync enable
    set server "${ntp}"
end
config firewall policy
    edit 1
        set name "${policyName}"
        set srcintf "port2"
        set dstintf "port1"
        set action accept
        set schedule "always"
        set service "HTTPS" "DNS"
        set nat enable
    next
end
config log setting
    set resolve-ip enable
end`;

// ── Seed: empat aset Cisco/Fortinet, masing-masing beberapa versi ─────────
// Versi disusun dari yang terbaru; perbedaan antar versi sengaja dibuat kecil
// dan realistis (NTP diganti, ACL ditambah, timeout diperketat).
function seed() {
  const V = (jobId, ts, size, dur, status, content, note) => ({
    id: uid(),
    jobId,
    ts,
    size,
    duration: dur,
    status,
    content,
    note
  });
  return [
  // AST-001 · JKT-CORE-01 (Cisco)
  V('BKP-001', '2026-08-24 02:00', '184 KB', '00:42', 'success', ciscoConfig({
    host: 'JKT-CORE-01',
    ip: '10.0.0.1',
    ntp: '10.0.0.250',
    banner: 'Authorized access only',
    acl: ['10.0.0.100', '10.0.0.101'],
    vlanDesc: 'MGMT'
  }), 'Penambahan host ACL 10.0.0.101'), V('BKP-001', '2026-08-23 02:00', '183 KB', '00:41', 'success', ciscoConfig({
    host: 'JKT-CORE-01',
    ip: '10.0.0.1',
    ntp: '10.0.0.250',
    banner: 'Authorized access only',
    acl: ['10.0.0.100'],
    vlanDesc: 'MGMT'
  }), null), V('BKP-001', '2026-08-22 02:00', '183 KB', '00:44', 'success', ciscoConfig({
    host: 'JKT-CORE-01',
    ip: '10.0.0.1',
    ntp: '10.0.0.9',
    banner: 'Authorized access only',
    acl: ['10.0.0.100'],
    vlanDesc: 'MGMT'
  }), 'NTP server diganti ke 10.0.0.250 pada versi berikutnya'),
  // AST-002 · FW-JKT-01 (Fortinet)
  V('BKP-002', '2026-08-24 02:10', '96 KB', '00:28', 'success', fortinetConfig({
    host: 'FW-JKT-01',
    ip: '10.0.1.1',
    ntp: 'id.pool.ntp.org',
    policyName: 'Office-to-Internet',
    adminTimeout: 15
  }), 'Admin timeout diperketat 30 → 15 menit'), V('BKP-002', '2026-08-23 02:10', '96 KB', '00:27', 'success', fortinetConfig({
    host: 'FW-JKT-01',
    ip: '10.0.1.1',
    ntp: 'id.pool.ntp.org',
    policyName: 'Office-to-Internet',
    adminTimeout: 30
  }), null),
  // AST-004 · DSW-JKT-01 (Cisco)
  V('BKP-003', '2026-08-24 02:20', '142 KB', '00:35', 'success', ciscoConfig({
    host: 'DSW-JKT-01',
    ip: '10.0.2.1',
    ntp: '10.0.0.250',
    banner: 'Authorized access only',
    acl: ['10.0.0.100'],
    vlanDesc: 'Distribution'
  }), null), V('BKP-003', '2026-08-23 02:20', '142 KB', '00:36', 'success', ciscoConfig({
    host: 'DSW-JKT-01',
    ip: '10.0.2.1',
    ntp: '10.0.0.250',
    banner: 'Authorized access only',
    acl: ['10.0.0.100'],
    vlanDesc: 'Distribution'
  }), null),
  // AST-006 · DSW-JKT-03 (Cisco) — perangkat sedang down, backup gagal
  V('BKP-004', '2026-08-24 02:30', '—', '00:15', 'failed', '', 'Koneksi SSH timeout — perangkat tidak merespons (lihat alert ALT-001)'), V('BKP-004', '2026-08-21 02:30', '138 KB', '00:33', 'success', ciscoConfig({
    host: 'DSW-JKT-03',
    ip: '10.0.2.3',
    ntp: '10.0.0.250',
    banner: 'Authorized access only',
    acl: ['10.0.0.100'],
    vlanDesc: 'Distribution'
  }), 'Versi berhasil terakhir sebelum perangkat down')];
}
function loadVersions(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  const s = seed();
  saveVersions(tid, s);
  return s;
}
function saveVersions(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}

/** Versi satu job, terbaru lebih dulu. */
const versionsOfJob = (tid, jobId) => loadVersions(tid).filter(v => v.jobId === jobId).sort((a, b) => b.ts.localeCompare(a.ts));

/** Versi milik satu aset — dipakai tab Backup di Asset Registry. */
exports.versionsOfJob = versionsOfJob;
const versionsOfAsset = (tid, assetCode, jobs = []) => {
  const ids = jobs.filter(j => j.asset === assetCode).map(j => j.id);
  return loadVersions(tid).filter(v => ids.includes(v.jobId)).sort((a, b) => b.ts.localeCompare(a.ts));
};

/** Catat versi baru setelah backup dijalankan. */
exports.versionsOfAsset = versionsOfAsset;
function addVersion(tid, jobId, patch) {
  const next = [{
    id: uid(),
    jobId,
    ...patch
  }, ...loadVersions(tid)];
  saveVersions(tid, next);
  return next;
}

/**
 * Simpan hasil backup HANYA kalau config-nya berbeda dari hasil tersimpan
 * terakhir.
 *
 * Ini aturan baku tool config backup (Oxidized, RANCID, NCM): perangkat tetap
 * ditarik sesuai jadwal, tapi yang disimpan cuma perubahan. Alasannya dua —
 * config router bisa ratusan KB dan 99% hari tidak berubah sama sekali, jadi
 * menyimpan tiap tarikan hanya menumpuk salinan identik; dan daftar hasil
 * jadi berguna, karena tiap barisnya berarti "di sini ada yang berubah",
 * bukan "di sini backup jalan".
 *
 * Mengembalikan { changed, version }. Saat changed=false, `version` adalah
 * hasil lama yang isinya sama — pemanggil cukup memperbarui waktu periksa.
 */
function recordBackup(tid, jobId, content, ts, extra = {}) {
  const latest = versionsOfJob(tid, jobId).find(v => v.content);
  if (latest && latest.content === content) return {
    changed: false,
    version: latest
  };
  const version = {
    id: uid(),
    jobId,
    ts,
    content,
    status: 'success',
    ...extra
  };
  saveVersions(tid, [version, ...loadVersions(tid)]);
  return {
    changed: true,
    version
  };
}

/**
 * Pembanding baris sederhana antara dua isi config.
 * Bukan diff algoritma penuh — cukup menandai baris yang hanya ada di salah
 * satu sisi, karena config perangkat jarang berpindah urutan.
 */
function diffConfig(oldText, newText) {
  const a = String(oldText || '').split('\n');
  const b = String(newText || '').split('\n');
  const setA = new Set(a),
    setB = new Set(b);
  return {
    removed: a.filter(l => l.trim() && !setB.has(l)),
    added: b.filter(l => l.trim() && !setA.has(l))
  };
}

/** Nama berkas unduhan yang konsisten di seluruh layar. */
const fileNameFor = (job, version) => `${(job?.asset || job?.name || 'backup').replace(/\s+/g, '_')}-${String(version?.ts || '').replace(/[:\s-]/g, '')}.cfg`;

/** Unduh isi satu versi sebagai berkas .cfg. */
exports.fileNameFor = fileNameFor;
function downloadConfig(job, version, fallbackText = '') {
  const text = version?.content || fallbackText;
  if (!text) return false;
  const blob = new Blob([text], {
    type: 'text/plain;charset=utf-8;'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileNameFor(job, version || {
    ts: job?.last
  });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}
});
