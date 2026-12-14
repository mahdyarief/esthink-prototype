// ============================================================================
// Pemilih company untuk layar Admin Console yang bersifat per-company.
//
// Penting: ini BUKAN "ganti tenant" seperti switcher lama. Yang dipilih di sini
// hanya menentukan company mana yang sedang DIKONFIGURASI (kuota AI, pengguna,
// peran) — semuanya data Lapis 0 / platform. Data operasional tenant tetap tidak
// bisa dibuka dari Admin Console; itu hanya lewat Sesi Dukungan.
// ============================================================================
import { Building2, Info } from 'lucide-react'

export default function CompanyScope({ companies, value, onChange, note }) {
  return (
    <div className="card" style={{ padding: '13px 17px', marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Building2 size={15} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
        <label htmlFor="admin-company" style={{ fontSize: 11.5, color: 'var(--text-300)', letterSpacing: '.04em' }}>
          MENGATUR COMPANY
        </label>
        <select id="admin-company" value={value?.id ?? ''} className="mono"
          onChange={e => onChange(companies.find(c => c.id === e.target.value) || null)}
          style={{
            background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
            borderRadius: 'var(--radius)', padding: '7px 10px', fontSize: 12.5,
            color: 'var(--text-100)', outline: 'none', minWidth: 240,
          }}>
          {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {note && (
        <div style={{
          display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 11, paddingTop: 11,
          borderTop: '1px solid var(--border-dim)', fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.5,
        }}>
          <Info size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
          <span>{note}</span>
        </div>
      )}
    </div>
  )
}
