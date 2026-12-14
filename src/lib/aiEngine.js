esp.define("lib/aiEngine.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.answerFor = answerFor;
// Engine jawaban lokal untuk AI Chat (mode prototype).
// Selama endpoint LLM cloud (/api/chat) belum aktif, jawaban di-generate lokal
// dari knowledge base ringkas + di-stream bertahap agar UX terasa nyata.
// Pertanyaan yang tidak dikenali → null → memicu state "data tidak tersedia".

// Sumber data untuk panel kutipan (dipetakan per jenis jawaban).
const SRC = {
  assets: {
    label: 'Supabase · assets / asset_financials',
    range: 'real-time',
    metric: 'status, util, biaya'
  },
  downtime: {
    label: 'Supabase · downtime_events',
    range: 'Mei 2026',
    metric: 'jam × tarif kritikalitas'
  },
  alerts: {
    label: 'Supabase · device_alerts / sla_contracts',
    range: 'real-time',
    metric: 'severity, SLA%'
  },
  fleet: {
    label: 'Supabase · vehicles / tickets',
    range: 'real-time',
    metric: 'status armada, insiden'
  },
  certs: {
    label: 'Supabase · ssl_certificates',
    range: 'real-time',
    metric: 'expiry, issuer'
  }
};
const KB = [{
  match: /(down|mati|bermasalah|sering|gangguan|offline)/i,
  text: `**2 perangkat paling sering down minggu ini:**
- **DSW-JKT-03** — Jakarta Pusat · 4× down (total 1j 12m)
- **DSW-SBY-03** — Surabaya · 3× down (total 48m)

Ada **3 alert kritis** masih aktif. Detail lengkap di menu **Alert Center**.`,
  citations: [SRC.alerts, SRC.assets]
}, {
  match: /(kerugian|downtime|rupiah|biaya|rugi|kerugian)/i,
  text: `**Estimasi kerugian downtime Mei 2026 ≈ Rp 78 jt.**
- Downtime kritis 6,3 jam × tarif kritikalitas
- Proyeksi penalti SLA bulan ini: **Rp 12 jt**

Rincian per aset ada di **Dashboard Finansial**.`,
  citations: [SRC.downtime]
}, {
  match: /(idle|bbm|bahan bakar|armada|kendaraan|mobil|truk|fuel)/i,
  text: `**Armada yang perlu perhatian hari ini:**
- **BBM rendah:** B 1122 JMT (12%), BK 6677 JMT (5%)
- **Idle > 2 jam:** D 5566 JMT — Bandung (idle 2j 18m)

Posisi real-time ada di **Live Map**.`,
  citations: [SRC.fleet]
}, {
  match: /(utilisasi|scale|kapasitas|capacity|penuh|upgrade)/i,
  text: `**3 aset mendekati kapasitas:**
- **SRV-JKT-APP-01** — RAM 88%, disk 84% (proyeksi penuh ~21 hari)
- **WAN Link JKT–SBY** — utilisasi 91% (proyeksi penuh ~14 hari)
- **FW-JKT-02** — CPU 92%

Rekomendasi: tambah RAM / upgrade link. Detail di **Capacity**.`,
  citations: [SRC.assets]
}, {
  match: /(ssl|sertifikat|expire|kedaluwarsa|https|tls)/i,
  text: `**2 sertifikat SSL kritis:**
- **noc.lintastol.test** — kedaluwarsa 6 hari lagi
- **vpn.lintastol.test** — sudah kedaluwarsa (-4 hari)

Segera perpanjang. Detail di **SSL Certificates**.`,
  citations: [SRC.certs, SRC.alerts]
}];

// Kembalikan { text, citations } bila pertanyaan dikenali, atau null bila tidak.
function answerFor(q) {
  const s = (q || '').trim();
  if (!s) return null;
  const hit = KB.find(k => k.match.test(s));
  return hit ? {
    text: hit.text,
    citations: hit.citations
  } : null;
}
});
