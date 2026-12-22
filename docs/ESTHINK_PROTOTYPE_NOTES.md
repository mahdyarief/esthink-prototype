# ESTHINK — High-Fidelity Prototype Notes

Prototype modul **ESTHINK — Cross-Industry Business Intelligence (MVP: Retail & F&B)**,
dibangun berdasarkan `ESTHINK_PRD_v2.0` dan `Mapping FR ke UI ESTHINK.xlsx`.
Dibangun **di dalam platform ESOPT yang sudah ada** agar ESTHINK terasa sebagai bagian
dari ekosistem yang sama (shared login, layout, sidebar, topbar, komponen umum).

## Cara menjalankan
```bash
npm install
npm run dev
```
Buka `http://localhost:3333` → login dengan akun demo (lihat `../README.md`). Setelah login, landing langsung ke **ESTHINK › Overview**.

## Arsitektur & shared module (reuse ESOPT)
| Lapisan | File | Keterangan |
|---|---|---|
| Shared platform | `src/App.jsx`, `src/screens/Login.jsx`, `src/styles.css` | Login/session, sidebar, topbar, tenant switcher, tema — pola ESOPT dipakai ulang. |
| ESTHINK theme | `.esthink-theme` di `styles.css` | Aksen Cognitive Violet (#5821B6) di atas base ESOPT. |
| Data mock ESTHINK | `src/lib/esthinkData.js` | Sumber tunggal data prototype (outlet, zona, source, alert, CSAT, lisensi, dst). Deterministik. |
| Komponen bersama ESTHINK | `src/screens/esthink/_shared.jsx` | `EsthinkPage`, `KpiCard`+`MethodologyTip`, `QualityBadge`, `Drawer`, `Modal`, `ConfirmDialog`, `useToast`, `Field`, `Tabs`, `OutletFilter`, states (loading/empty/error). |
| Layar ESTHINK | `src/screens/esthink/*.jsx` | 24 layar. |

## Information Architecture (sidebar ESTHINK) & cakupan PRD
Mengikuti PRD §10 (IA) dan Appendix B (Screen Inventory).

**Intelligence** — Overview `FR-J01–J05,C06` · Live Operations `FR-C01,C05` · Customer Flow `FR-D01–D05` ·
Service & Queue `FR-E01–E08,C09,C10` · Sales & Conversion `FR-F01–F11` · Experience/CSAT `FR-G05–G08` · Benchmarking `FR-H01–H06`

**Decision & Action** — Alerts & Actions (inbox + detail drawer + lifecycle) `FR-I02–I08,I11` ·
Action Tracking `FR-I06,I08,I13` · Alert Rules `FR-I01,I09,I10,I12`

**Reports** — `FR-K01–K09` (template, generate, jadwal, riwayat, export, AI narrative)

**Experience Setup** — Survey Builder `FR-G01,G02,G09,G10` · Public Form (Preview) `FR-G02,G04,G11` (full-screen, tanpa login)

**Data & Administration** — Outlets & Domain Pack `FR-A01,A02,A04,A06,A07,H02,H05` · Zone & Service Point `FR-A03,C03,E05,E06` ·
Sumber Data & Connector `FR-B01–B11` · Pemetaan Kamera `FR-B07` · Lisensi & Kuota `FR-A09–A12,§2.5` ·
Users & Roles `FR-A05,§16` · Audit Log `FR-L01–L03` · Impl. Readiness `FR-L06`

**Beyond-MVP** (ditandai jelas di UI, sesuai rekomendasi mapping) — Domain Pack Builder `FR-A13/A14` ·
White-label `FR-K05` · Saved Views `FR-J07` · Sales Configurator `FR-L04–L06`

## Prinsip PRD yang tampil di UI
- **Methodology-before-metric** — setiap KPI punya tooltip ℹ️ (formula, coverage, freshness, caveat).
- **Data-quality is a feature** — badge `GOOD / PARTIAL / INSUFFICIENT` + freshness dot di kartu & source.
- **Exception-first** — Overview & Alerts memprioritaskan exception + drill-down evidence.
- **Explainable + AI as complement** — blok "AI Narrative Insight (perlu review)" dengan sitasi evidence, tidak menggantikan rule engine.
- **State lengkap** — loading (skeleton), empty, error+retry, validation, success (toast), confirmation (dialog), permission-restricted, processing.

## Asumsi UX untuk direview PM (⚠️ ditandai)
1. **Landing default diubah ke ESTHINK › Overview** (semula ESOPT dashboard) agar prototype ESTHINK langsung terlihat. Mudah dikembalikan bila ESOPT tetap ingin jadi default.
2. **People Flow (FR-D06 = Won't / out of scope)** sengaja **tidak** dimasukkan ke navigasi customer ESTHINK — PRD menyatakan out of scope & UI tak boleh mengimplikasikan multi-camera individual tracking. Layar lama (Lumora People Flow) masih ada di kode namun disembunyikan dari nav & search.
3. **Beyond-MVP** (Domain Pack Builder, White-label, Saved Views, Sales Configurator) tetap dibuat untuk kelengkapan platform, namun setiap layar diawali notice "beyond-MVP/di luar brief".
4. **Angka live per-outlet** (traffic harian, occupancy, revenue/target) di sebagian layar adalah sampel — PRD tidak menetapkan angka, tujuannya memvalidasi flow & metodologi.
5. **Kuota lisensi dikunci 6/6** agar enforcement FR-A10 (blokir buat outlet) selalu terdemonstrasi; **CSAT OUT-06 = 8 respons** untuk memicu low-sample warning FR-G05; **Readiness** hanya terisi untuk OUT-01 (outlet lain → empty state).
6. **Nilai benchmark Target/Historical** ditambahkan agar selector sumber benchmark (FR-H05) benar-benar mengubah kolom Gap.
7. Semua layar admin tetap dapat dibuka untuk review; **status permission-restricted** dirender untuk role non-admin (bukan disembunyikan) agar reviewer melihat state-nya.

## Verifikasi
- `npm run build` sukses (2488 modul, semua import resolve).
- Ke-24 layar dirender tanpa error runtime; **0 console error**.
- Diuji: public CSAT (validation + success), Alerts drawer (Open→Acknowledged + toast), License state machine (Active→Grace→Locked→Reactivated), OutletMaster quota-block (FR-A10), responsive 768px (tanpa horizontal overflow).
