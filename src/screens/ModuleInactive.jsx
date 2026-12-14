// ============================================================================
// "Modul belum aktif" — yang dilihat pelanggan saat membuka URL produk yang
// tidak ia langganan. Sengaja BUKAN halaman error: ini titik temu terbaik
// antara pelanggan yang penasaran dan tim penjualan.
// ============================================================================
import { Store, Server, ArrowRight, LogOut, KeyRound, Upload } from 'lucide-react'
import { PRODUCTS, gotoShell } from '../lib/shell'
import LicenseUpload from '../components/LicenseUpload'
import { isOnPrem } from '../lib/licenses'

/**
 * Yang dilihat Estrada bila membuka URL produk tanpa sesi dukungan.
 * Bukan penolakan yang ditambahkan — memang tidak ada tenant yang bisa dirender,
 * karena Estrada tidak terdaftar di company manapun.
 */
export function NeedSupportSession({ product, onOpenConsole, onLogout }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-base)', padding: 24 }}>
      <div className="card p-[15px] gap-0" style={{ maxWidth: 480, padding: '32px 32px 26px', textAlign: 'center' }}>
        <div style={{
          width: 42, height: 42, borderRadius: 10, display: 'grid', placeItems: 'center', margin: '0 auto 16px',
          background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
        }}>
          <KeyRound size={19} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 650, color: 'var(--text-100)' }}>
          Perlu sesi dukungan
        </h1>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text-300)', lineHeight: 1.6 }}>
          Estrada tidak terdaftar di company manapun, jadi tidak ada tenant yang bisa
          dirender di {PRODUCTS[product]?.label}. Buka sesi dukungan dari Company Master —
          berbatas waktu, wajib alasan, dan tercatat di audit.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={onOpenConsole} style={{ gap: 6 }}>
            Buka Admin Console <ArrowRight size={13} aria-hidden="true" />
          </button>
          <button className="btn btn-ghost" onClick={onLogout} style={{ gap: 6 }}>
            <LogOut size={13} aria-hidden="true" /> Keluar
          </button>
        </div>
        <div style={{
          marginTop: 20, paddingTop: 13, borderTop: '1px solid var(--border-dim)',
          fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.08em',
          textTransform: 'uppercase', color: 'var(--text-300)',
        }}>
          Berhenti di lapis: scope tenant
        </div>
      </div>
    </div>
  )
}

const PITCH = {
  esopt: {
    icon: Server,
    tagline: 'Pantau perangkat jaringan, kendaraan, dan biayanya dalam satu tempat.',
    points: [
      'Availability & SLA yang bisa dipertanggungjawabkan ke direksi',
      'IP, subnet, dan sertifikat tidak lagi tercecer di spreadsheet',
      'Biaya per perangkat, per lokasi, per kendaraan — sampai ke rupiah',
      'Alert menjadi tiket, tiket menjadi bukti kerja',
    ],
  },
  esthink: {
    icon: Store,
    tagline: 'Ketahui jam sibuk, panjang antrean, dan konversi tiap outlet Anda.',
    points: [
      'Berapa pengunjung masuk, berapa yang bertransaksi — per outlet, per jam',
      'Zona mana yang ramai dilewati tapi jarang menghasilkan penjualan',
      'Antrean menumpuk sejak menit ke berapa, dan di titik layanan mana',
      'Bandingkan antar outlet sejenis, bukan antar outlet yang tak sebanding',
    ],
  },
}

export default function ModuleInactive({ product, tenantName, otherProduct, onLogout, unknownTenant = false }) {
  const p = PRODUCTS[product]
  const c = PITCH[product] || PITCH.esopt
  const Icon = c.icon

  return (
    <div style={{
      minHeight: '100vh', display: 'grid', placeItems: 'center',
      background: 'var(--bg-base)', padding: 24,
    }}>
      <div className="card p-[15px] gap-0" style={{ maxWidth: 620, width: '100%', padding: '34px 34px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <div style={{
            width: 42, height: 42, borderRadius: 10, display: 'grid', placeItems: 'center',
            background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
          }}>
            <Icon size={20} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          </div>
          <div>
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.1em',
              textTransform: 'uppercase', color: 'var(--text-300)',
            }}>{p?.label}</div>
            <h1 style={{ margin: '2px 0 0', fontSize: 19, fontWeight: 650, color: 'var(--text-100)' }}>
              Modul {p?.label} belum aktif untuk {tenantName || 'perusahaan Anda'}
            </h1>
          </div>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--text-200)', lineHeight: 1.6 }}>
          {c.tagline}
        </p>

        <ul style={{ margin: '0 0 24px', padding: 0, listStyle: 'none', display: 'grid', gap: 9 }}>
          {c.points.map((t, i) => (
            <li key={i} style={{
              display: 'flex', gap: 9, fontSize: 13, color: 'var(--text-200)', lineHeight: 1.5,
            }}>
              <span style={{ color: 'var(--cyan)', flex: 'none' }} aria-hidden="true">—</span>{t}
            </li>
          ))}
        </ul>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn btn-primary" onClick={() => alert('Prototype — permintaan akan diteruskan ke tim penjualan.')}>
            Hubungi kami
          </button>
          {otherProduct && (
            <button className="btn btn-ghost" onClick={() => gotoShell(otherProduct)} style={{ gap: 6 }}>
              Kembali ke {PRODUCTS[otherProduct]?.label} <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
          <button className="btn btn-ghost" onClick={onLogout} style={{ gap: 6, marginLeft: 'auto' }}>
            <LogOut size={13} aria-hidden="true" /> Keluar
          </button>
        </div>

        {/* Jalan keluar bagi tenant yang lisensinya habis/belum aktif: tanpa ini
            ia terjebak — seluruh menu tertutup, termasuk halaman untuk mengunggah
            lisensinya sendiri. */}
        <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--border-dim)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Upload size={14} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
            <span style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--text-100)' }}>
              {unknownTenant ? 'Company belum terdaftar' : isOnPrem() ? 'Sudah punya file lisensi?' : 'Aktivasi lewat Estrada'}
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.65, marginBottom: 10 }}>
            {unknownTenant
              ? 'Aktivasi belum bisa dilakukan.'
              : isOnPrem()
                ? <>Unggah file <b>.lic</b> yang dikirim Estrada — tanda tangannya diverifikasi di instalasi ini, tanpa perlu koneksi ke Estrada.</>
                : <>Instalasi ini berjalan di cloud: begitu kontrak diaktifkan Estrada, akses terbuka sendiri tanpa perlu unggah file.</>}
          </div>
          {unknownTenant
            ? <div style={{ fontSize: 11.5, color: 'var(--down)', lineHeight: 1.65 }}>
                Perusahaan <b>{tenantName}</b> belum terdaftar di instalasi ini, jadi file lisensi belum bisa dicocokkan.
                Minta Estrada mendaftarkan companynya lebih dulu di Company Master.
              </div>
            : isOnPrem() ? <LicenseUpload tenantName={tenantName} compact /> : null}
        </div>

        <div style={{
          marginTop: 22, paddingTop: 14, borderTop: '1px solid var(--border-dim)',
          fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.08em',
          textTransform: 'uppercase', color: 'var(--text-300)',
        }}>
          Berhenti di lapis: lisensi
        </div>
      </div>
    </div>
  )
}
