# Changelog — ESOPT / AtlasOne Prototype

Catatan perubahan prototype untuk presentasi klien. Tanggal dalam format YYYY-MM-DD.

---

## 2026-08-06 — Refinement Industri
Branch: `feat/prototype-industri-refinement`

Ringkasan perubahan sejak `main`.

### Dashboard & Finansial

| No | Menu | Perubahan |
|----|------|-----------|
| 1 | **Dashboard ▸ CFO Dashboard → Dashboard Finansial** | Rename wording di seluruh UI: nav, judul halaman, breadcrumb, permission, dan referensi teks (AI Chat, Dashboard Operasional, Display & Finance Settings). |
| 2 | **Dashboard Finansial ▸ tab Fleet & Vehicle** | Menampilkan layar **Fleet Finance** penuh (Budget vs Realisasi, tab Per Kendaraan / Per Trip) menggantikan tampilan statis. |
| 3 | **CFO Dashboard** (menu baru, di atas Alert Center) | Financial Dashboard eksekutif yang mengonsolidasi **5 domain**: headline total biaya + eksposur + potensi saving, KPI per domain, chart biaya & tren 6 bulan, tabel ringkasan per domain, dan prioritas tindakan lintas domain. |

### IT Infrastructure

| No | Menu | Perubahan |
|----|------|-----------|
| 4 | **Device Map** (menu baru, di bawah Asset Registry) | Geo/site tracking aset IT di peta OpenStreetMap: marker per-site lintas Indonesia (28 site), warna status **Up / Warning / Down**, legend berhitung, filter status, banner perangkat down, pencarian site/perangkat/IP, daftar site + panel detail perangkat (tipe, IP, uptime, last seen), ringkasan & alert. |
| 5 | **Asset Registry ▸ detail aset** | Tab **Server Monitoring** dihapus → diganti tab **Syslog** untuk semua aset. |
| 6 | **Asset Registry ▸ form aset** | Saat tipe = **Application**, field **Vendor / Model / IP Address** disembunyikan (tidak relevan untuk aplikasi). |
| 7 | **Asset Registry ▸ form aset (Application)** | Tambah field **Kategori Aplikasi** — opsi **API · Database** · Web App · Message Queue · Lainnya. Tampil juga di detail Overview aset. |

### Fleet & Vehicle

| No | Menu | Perubahan |
|----|------|-----------|
| 8 | **Fleet Finance** (halaman standalone) | Dihapus dari sidebar — tampilannya sudah tersedia sebagai tab Fleet & Vehicle di Dashboard Finansial (No. 2). |
| 9 | **Live Map** | Tombol **Riwayat** & **Perjalanan** kini aktif: Riwayat = log aktivitas telemetri terkini; Perjalanan = detail trip aktif kendaraan. |

### Settings

| No | Menu | Perubahan |
|----|------|-----------|
| 10 | **Sites** | Tambah field **Negara** & **Provinsi** (free input) di form, tabel data, dan edit — urutan **Negara → Provinsi → Kota**. |

---

### Catatan teknis
- Peta (Fleet Live Map & IT Device Map) memakai OpenStreetMap via Leaflet — data marker bersifat prototipe (presentational).
- CFO Dashboard & tampilan finansial per-domain memakai angka yang saling selaras agar rekonsiliasi konsisten.
- Permission per-halaman diperbarui: menu baru (CFO Dashboard, Device Map) berstatus view-only; entri Fleet Finance dihapus.
