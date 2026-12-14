esp.define("lib/sslCerts.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.CERT_XLS_TEMPLATE = exports.CERT_CSV_TEMPLATE = void 0;
exports.addCert = addCert;
exports.addCerts = addCerts;
exports.loadCerts = loadCerts;
exports.normCert = void 0;
exports.parseCertCSV = parseCertCSV;
exports.parseCertFile = parseCertFile;
exports.removeCert = removeCert;
exports.saveCerts = saveCerts;
exports.seedCerts = seedCerts;
exports.updateCert = updateCert;
// ============================================================================
// SSL/TLS Certificate registry (prototype) — localStorage per tenant.
// Seed awal diambil dari series 'ssl.certs'; setelah itu add/import/renew
// mengubah data lokal. .
// ============================================================================
const KEY = tid => `atlasone_ssl_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'c' + Math.random().toString(36).slice(2, 9);

// Bentuk baku sebuah cert dari sumber apa pun (series/DB/form/import).
const normCert = c => ({
  id: c.id || uid(),
  domain: c.domain ?? '—',
  issuer: c.issuer ?? '—',
  type: c.type ?? '—',
  issued: c.issued ?? c.valid_from ?? '',
  expiry: c.expiry ?? c.expires_at ?? c.valid_to ?? '',
  renewals: c.renewals || 0
});
exports.normCert = normCert;
function loadCerts(tid) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (Array.isArray(raw)) return raw;
  } catch {}
  return null; // null = belum di-seed
}
function saveCerts(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function seedCerts(tid, list) {
  const seeded = (list || []).map(normCert);
  saveCerts(tid, seeded);
  return seeded;
}
function addCert(tid, c) {
  const n = [normCert(c), ...(loadCerts(tid) || [])];
  saveCerts(tid, n);
  return n;
}
function addCerts(tid, cs) {
  const n = [...cs.map(normCert), ...(loadCerts(tid) || [])];
  saveCerts(tid, n);
  return n;
}
function updateCert(tid, id, patch) {
  const n = (loadCerts(tid) || []).map(c => c.id === id ? {
    ...c,
    ...patch
  } : c);
  saveCerts(tid, n);
  return n;
}
function removeCert(tid, id) {
  const n = (loadCerts(tid) || []).filter(c => c.id !== id);
  saveCerts(tid, n);
  return n;
}

// ── Import CSV / Excel(→CSV) ────────────────────────────────────────────────
const HEADER_MAP = {
  domain: 'domain',
  'nama domain': 'domain',
  issuer: 'issuer',
  penerbit: 'issuer',
  ca: 'issuer',
  type: 'type',
  tipe: 'type',
  jenis: 'type',
  issued: 'issued',
  terbit: 'issued',
  'tanggal terbit': 'issued',
  'valid from': 'issued',
  expiry: 'expiry',
  expired: 'expiry',
  'tanggal expiry': 'expiry',
  'valid to': 'expiry',
  kadaluarsa: 'expiry'
};
function splitLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;else cur += ch;
    } else if (ch === '"') q = true;else if (ch === ',' || ch === ';' || ch === '\t') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}
function parseCertCSV(text) {
  const lines = String(text).split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return {
    certs: [],
    error: 'File kosong atau tidak ada baris data.'
  };
  const headers = splitLine(lines[0]).map(h => HEADER_MAP[h.toLowerCase()] || null);
  const certs = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const rec = {};
    headers.forEach((k, idx) => {
      if (k) rec[k] = cells[idx] ?? '';
    });
    if (rec.domain || rec.issuer) certs.push(rec);
  }
  return {
    certs,
    error: certs.length ? null : 'Tidak ada baris valid. Pastikan header sesuai template.'
  };
}
function parseCertHTML(text) {
  try {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const rows = [...doc.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('th,td')].map(td => td.textContent.trim()));
    if (rows.length < 2) return {
      certs: [],
      error: 'File kosong.'
    };
    const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    return parseCertCSV(csv);
  } catch {
    return {
      certs: [],
      error: 'Gagal membaca file Excel. Simpan sebagai .csv.'
    };
  }
}
function parseCertFile(text) {
  return /<table[\s>]/i.test(String(text)) ? parseCertHTML(text) : parseCertCSV(text);
}
const COLS = ['domain', 'issuer', 'tipe', 'terbit', 'expiry'];
const ROWS = [['app.contoso.co.id', 'DigiCert', 'OV', '2026-01-10', '2027-01-10'], ['shop.contoso.co.id', "Let's Encrypt", 'DV', '2026-06-01', '2026-08-30']];
const CERT_CSV_TEMPLATE = exports.CERT_CSV_TEMPLATE = [COLS, ...ROWS].map(r => r.join(',')).join('\n') + '\n';
const CERT_XLS_TEMPLATE = exports.CERT_XLS_TEMPLATE = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body>` + `<table border="1"><thead><tr>${COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>` + `<tbody>${ROWS.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
});
