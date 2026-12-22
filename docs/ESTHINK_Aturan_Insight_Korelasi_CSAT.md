# ESTHINK — Aturan Insight Korelasi CSAT ↔ Antrean

| | |
| --- | --- |
| Menu | ESTHINK — Retail & F&B → Intelligence → Experience → CSAT Dashboard |
| Komponen | Kartu "Korelasi CSAT ↔ Antrean / Wait" (EXP-D09), teks insight di bawah grafik |
| Requirement induk | FR-G06 (korelasi CSAT dengan queue/wait, bahasa asosiasi), FR-K07 (rekomendasi dapat ditelusuri, tanpa teks AI) |
| Versi aturan | 1.0.0 |
| Tanggal | 29 Oktober 2026 |

## 1. Ringkasan

Teks insight di bawah grafik korelasi dibuat **otomatis berbasis aturan**, tanpa AI. Sistem menghitung korelasi antara CSAT harian dan antrean harian pada periode terpilih, lalu memilih satu dari empat template kalimat. Kalimat penutup tentang asosiasi selalu tampil.

Contoh hasil:

> ⚠ Skor CSAT cenderung turun saat antrean/wait memanjang (mis. Kam–Jum). **Menunjukkan asosiasi, bukan sebab-akibat** — gunakan bersama data antrean & staffing sebelum mengambil tindakan.

## 2. Data masukan

Dihitung per filter **Outlet** dan **Rentang Waktu** yang aktif di dashboard.

| Data | Sumber | Keterangan |
| --- | --- | --- |
| CSAT harian | Respons CSAT valid | Rata-rata `rating5` per hari. Respons dipasangkan ke hari berdasarkan `anchorAt` (jam mulai antre; fallback `submittedAt`). |
| Antrean harian | Modul Service & Queue | Rata-rata panjang antrean per hari selama jam operasional outlet, untuk service point yang sama dengan survei. |
| Jumlah respons harian | Respons CSAT valid | Dipakai untuk syarat minimal. |

Satu titik data = satu hari yang punya **CSAT harian** dan **antrean harian** sekaligus. Hari tanpa salah satunya tidak dihitung.

Untuk rentang lebih dari 31 hari, titik data dikelompokkan per minggu, mengikuti granularitas grafik (EXP-D07).

## 3. Syarat minimal

Insight hanya dihitung bila:

- ada **minimal 5 titik data** (hari), dan
- setiap titik data punya **minimal 10 respons**.

Titik data dengan respons < 10 dikeluarkan dari perhitungan. Bila sisa titik data < 5, tampilkan:

> ⓘ Data belum cukup untuk melihat hubungan CSAT dan antrean (min. 5 hari dengan ≥ 10 respons).

## 4. Perhitungan

### 4.1 Korelasi

Gunakan koefisien korelasi Pearson **r** antara CSAT harian (x) dan antrean harian (y):

```
r = Σ (x − x̄)(y − ȳ) / √( Σ (x − x̄)² × Σ (y − ȳ)² )
```

- x̄ = rata-rata CSAT harian pada periode, ȳ = rata-rata antrean harian pada periode.
- Bila salah satu penyebut = 0 (CSAT atau antrean sama persis setiap hari), r dianggap 0.
- Nilai r dibulatkan 2 desimal sebelum dicocokkan ke template.

### 4.2 Pemilihan template

| Nilai r | Template kalimat | Warna notice |
| --- | --- | --- |
| r ≤ −0,50 | Skor CSAT cenderung turun saat antrean/wait memanjang (mis. {hari}). | Kuning (warn) |
| −0,50 < r ≤ −0,30 | Ada kecenderungan lemah CSAT turun saat antrean memanjang (mis. {hari}). | Kuning (warn) |
| −0,30 < r < 0,30 | Belum terlihat hubungan antara CSAT dan antrean pada periode ini. | Biru (info) |
| r ≥ 0,30 | CSAT tidak turun saat antrean memanjang; faktor lain kemungkinan lebih berpengaruh. | Biru (info) |

### 4.3 Isi {hari}

Hanya untuk dua template pertama.

1. Ambil hari yang **antreannya ≥ ȳ** dan **CSAT-nya < x̄**.
2. Dari hari-hari itu, ambil maksimal **2 hari** dengan antrean tertinggi (seri → pilih CSAT terendah).
3. Urutkan berdasarkan tanggal. Dua hari yang berurutan ditulis sebagai rentang dengan tanda "–" (mis. "Kam–Jum"); yang tidak berurutan dipisah koma (mis. "Sen, Kam").
4. Format nama hari: Sen, Sel, Rab, Kam, Jum, Sab, Min. Untuk granularitas mingguan pakai "minggu ke-n" atau tanggal awal minggu (mis. "14 Okt").
5. Bila tidak ada hari yang memenuhi, hilangkan bagian "(mis. {hari})".

### 4.4 Kalimat penutup

Selalu tampil di belakang kalimat template, kecuali pada pesan "Data belum cukup":

> **Menunjukkan asosiasi, bukan sebab-akibat** — gunakan bersama data antrean & staffing sebelum mengambil tindakan.

## 5. Contoh perhitungan

Data 7 hari:

| Hari | CSAT harian | Antrean harian |
| --- | --- | --- |
| Sen | 4,4 | 3 |
| Sel | 4,5 | 4 |
| Rab | 4,3 | 5 |
| Kam | 3,6 | 8 |
| Jum | 3,5 | 9 |
| Sab | 4,0 | 6 |
| Min | 4,4 | 4 |

- x̄ = 4,10, ȳ = 5,57
- r = **−0,97** → template "Skor CSAT cenderung turun saat antrean/wait memanjang"
- Hari dengan antrean ≥ 5,57 dan CSAT < 4,10: Kam (8), Jum (9), Sab (6)
- 2 hari dengan antrean tertinggi: Jum dan Kam → berurutan → **Kam–Jum**

Hasil:

> ⚠ Skor CSAT cenderung turun saat antrean/wait memanjang (mis. Kam–Jum). **Menunjukkan asosiasi, bukan sebab-akibat** — gunakan bersama data antrean & staffing sebelum mengambil tindakan.

## 6. Output untuk FE

BE mengirim hasil insight bersama data grafik:

```json
{
  "ruleVersion": "1.0.0",
  "status": "ok",
  "r": -0.97,
  "points": 7,
  "template": "strong_negative",
  "tone": "warn",
  "examples": ["Kam–Jum"],
  "text": "Skor CSAT cenderung turun saat antrean/wait memanjang (mis. Kam–Jum).",
  "disclaimer": "Menunjukkan asosiasi, bukan sebab-akibat — gunakan bersama data antrean & staffing sebelum mengambil tindakan."
}
```

| Field | Nilai |
| --- | --- |
| `status` | `ok` atau `insufficient_data` |
| `template` | `strong_negative`, `weak_negative`, `no_relation`, `positive` |
| `tone` | `warn` atau `info` |
| `disclaimer` | `null` bila `status` = `insufficient_data` |

FE tidak menghitung apa pun; FE hanya menampilkan `text` + `disclaimer` dengan warna sesuai `tone`.

## 7. Catatan untuk prototype

- Teks insight di prototype saat ini ditulis manual, tidak dihitung dari data grafik.
- Data contoh di grafik saat ini **tidak mendukung** kalimat "cenderung turun (mis. Kam–Jum)": hari Kamis antreannya tertinggi (8) tetapi CSAT-nya juga tinggi (4,5), sehingga r ≈ +0,36 dan aturan ini akan memilih template "CSAT tidak turun saat antrean memanjang". Data contoh perlu disesuaikan, misalnya memakai data di bagian 5.

## 8. Pertanyaan terbuka

- [ ] Ambang r (−0,50 dan −0,30) dan syarat minimal (5 hari × 10 respons) perlu disetujui saat fase Baseline pilot.
- [ ] Apakah ambang ini perlu bisa diubah per tenant?
