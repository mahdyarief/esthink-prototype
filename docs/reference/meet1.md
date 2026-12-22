Impromptu Google Meet Meeting - December 22
VIEW RECORDING: https://fathom.video/share/csPDcxEHfKAgQLJDK_PyyZPojhB4zxYx
Tujuan Pertemuan

Menentukan arsitektur dan alur kerja untuk fitur dashboard kustom Pest 2.

Poin Utama

  - Strategi: Mengadopsi model Metabase untuk dashboard kustom, menggantikan dashboard preset Pest 1. Strategi ini memungkinkan pengguna mengelola sumber data eksternal (DB, API) dan membangun visualisasi mereka sendiri.
  - Arsitektur: Menggunakan arsitektur "virtual" di mana data eksternal di-query secara langsung dan di-cache dalam memori (Redis), bukan disimpan di database utama. Hal ini menjaga integritas data sumber dan menghindari masalah skalabilitas.
  - Alur Kerja: Mengikuti alur kerja Metabase: membuat Questions (query) dari sumber data, menggabungkannya menjadi Models (view), lalu menyusunnya menjadi Dashboards.
  - Langkah Berikutnya: Mahdy akan membuat prototipe UI/UX dalam HTML berdasarkan model Metabase. Agung akan meninjau prototipe tersebut untuk mendapatkan umpan balik sebelum pengembangan teknis dimulai.

Topik

Masalah: Dashboard Preset Pest 1

  - Pest 1 menggunakan dashboard preset yang tidak dapat dikustomisasi, sehingga tidak memenuhi kebutuhan pengguna akan pelaporan yang fleksibel.
  - Tujuan Pest 2 adalah menyediakan dashboard kustom yang mirip dengan Tableau atau Power BI.

Solusi: Mengadopsi Model Metabase

  - Metabase dipilih sebagai model arsitektur karena kemampuannya dalam mengelola sumber data eksternal dan alur kerja yang sudah terbukti.
  - Alur kerja Metabase:
    1.  Sumber Data: Terhubung ke database eksternal (Postgres, MySQL, dll.).
    2.  Questions: Membuat query SQL terhadap sumber data.
    3.  Models: Menggabungkan hasil dari beberapa Questions (mis. dari database yang berbeda) menjadi view tunggal di layer aplikasi.
    4.  Dashboards: Menyusun Models menjadi visualisasi.

Arsitektur Data Pest 2

  - Alur Data Saat Ini: Data dari kolektor (mis. kamera) disimpan di database utama Postgres Pest 2.
  - Arsitektur Baru:
      - Sumber Data Eksternal: Terhubung langsung ke DB eksternal (Postgres, MySQL, MS SQL) atau API REST.
      - File: CSV/Excel harus diunggah ke Pest 2, karena tidak ada cara untuk meng-query-nya secara langsung.
      - Caching: Data dari sumber eksternal di-cache dalam memori (Redis) untuk performa.
      - Pipelines: Modul pipeline akan digunakan untuk mengubah struktur data dari API REST (mis. meratakan JSON bertingkat) dan memungkinkan pemetaan field oleh pengguna.

UI/UX dan Alur Kerja Pengguna

  - Admin Data: Pengguna mengelola koneksi sumber data (host, kredensial, SSH).
  - Query Builder: Pengguna membuat Questions menggunakan query builder atau SQL mentah.
  - Data Models: Daftar Models yang dibuat pengguna.
  - Dashboard Builder: Pengguna menyusun Models menjadi visualisasi.
  - Tampilan Dashboard: Dashboard kustom akan muncul di daftar dashboard Analytics Studio.

Langkah Selanjutnya

  - Mahdy: Membuat prototipe UI/UX dalam HTML berdasarkan model Metabase.
  - Agung: Meninjau prototipe untuk mendapatkan umpan balik sebelum pengembangan teknis dimulai.
