// ============================================================================
// Users & Roles per company — Admin Console.
//
// Estrada membantu mendaftarkan pengguna & peran untuk pelanggan. Ini SAH karena
// pengguna dan peran adalah data Lapis 0 (platform), bukan data operasional
// tenant: yang terlihat di sini hanya identitas, peran, dan grup — bukan aset,
// tiket, kendaraan, atau outlet.
//
// Garis yang dijaga: menyiapkan akun ≠ melihat data pelanggan. Untuk yang kedua
// tetap harus lewat Sesi Dukungan.
//
// Layar ini sengaja TIDAK punya pemilih company. Daftar penggunanya sudah lintas
// tenant dan punya penyaring company sendiri, jadi pemilih di atas hanya
// menduakan kendali yang sama — dan membuat orang mengira isi tabel di bawah
// mengikutinya, padahal tidak.
// ============================================================================
import UsersRoles from '../UsersRoles'

export default function CompanyUsers() {
  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Users &amp; Roles per Company</h1>
        <div className="page-sub">
          Bantu pelanggan menyiapkan akun, peran, dan grup — tanpa perlu masuk ke data operasionalnya.
        </div>
      </div>

      {/* Layar tenant dipakai ulang — satu sumber data, dua pintu masuk. */}
      <UsersRoles role="super_admin" />
    </div>
  )
}
