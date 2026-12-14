// ============================================================================
// Dialog "Buka data tenant" — satu-satunya pintu Estrada menuju data pelanggan.
// Alasan wajib, default hanya-lihat. Sesi tidak berbatas waktu — ditutup manual
// dari spanduk, dihentikan dari Admin Console, atau berakhir saat logout.
// Mencatat bukan efek samping: baris audit ditulis SEBELUM token diterbitkan.
// ============================================================================
import { useState } from 'react'
import { Eye, Pencil, ShieldAlert } from 'lucide-react'
import { startSupportSession, gotoShell, productLicensed, PRODUCTS } from '../../lib/shell'
import { companyByName, entitledMenus } from '../../lib/licenseMaster'

const LBL = { display:'block', fontSize:11, color:'var(--text-300)', marginBottom:6, letterSpacing:'.02em' }

export default function OpenTenantDialog({ tenant, onClose }) {
  const [product, setProduct] = useState('esopt')
  const [reason, setReason]   = useState('')
  const [mode, setMode]       = useState('read')
  const [err, setErr]         = useState('')

  const company  = companyByName(tenant?.name)
  const entitled = company ? entitledMenus(company) : null
  const licensed = productLicensed(entitled, product)

  const submit = e => {
    e.preventDefault()
    if (reason.trim().length < 5) { setErr('Tulis alasan yang bisa ditelusuri — minimal 5 karakter.'); return }
    startSupportSession({
      tenantId: tenant?.id, tenantName: tenant?.name, product,
      reason: reason.trim(), mode,
    })
    gotoShell(product)
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Buka data tenant"
        onClick={e => e.stopPropagation()} onSubmit={submit} style={{ maxWidth: 520 }}>
        <div className="modal-hdr">
          <h2 className="modal-title">Buka data tenant</h2>
          <div style={{ fontSize: 12, color: 'var(--text-300)', marginTop: 3 }}>{tenant?.name}</div>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 16 }}>
          <div>
            <span style={LBL}>Produk</span>
            <div style={{ display: 'flex', gap: 8 }}>
              {['esopt', 'esthink'].map(p => (
                <button key={p} type="button" onClick={() => setProduct(p)}
                  className={`${product === p ? 'btn-sm' : 'btn-sm-ghost'}`}
                  style={{ flex: 1 }}>{PRODUCTS[p].label}</button>
              ))}
            </div>
            {!licensed && (
              <div style={{
                display: 'flex', gap: 7, alignItems: 'flex-start', marginTop: 9,
                fontSize: 11.5, color: 'var(--warn)', lineHeight: 1.45,
              }}>
                <ShieldAlert size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
                <span>
                  Tenant ini tidak berlangganan {PRODUCTS[product].label}. Sesi tetap bisa dibuka
                  dalam <b>mode tinjauan</b> dan ditandai jelas di layar.
                </span>
              </div>
            )}
          </div>

          <div>
            <label style={LBL} htmlFor="ss-reason">Alasan <span style={{ color: 'var(--down)' }}>*</span></label>
            <input className="input" id="ss-reason" value={reason} autoFocus
              onChange={e => { setReason(e.target.value); setErr('') }}
              placeholder="mis. investigasi tiket #1234" />
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 5 }}>
              Tercatat di audit dan tampil di spanduk selama sesi berjalan.
            </div>
            {err && <div style={{ fontSize: 11.5, color: 'var(--down)', marginTop: 5 }}>{err}</div>}
          </div>

          <div>
            <span style={LBL}>Mode</span>
            <div style={{ display: 'flex', gap: 6, maxWidth: 260 }}>
              <button type="button" onClick={() => setMode('read')}
                className={`${mode === 'read' ? 'btn-sm' : 'btn-sm-ghost'}`}
                style={{ flex: 1, gap: 5 }}><Eye size={12} aria-hidden="true" /> Lihat</button>
              <button type="button" onClick={() => setMode('write')}
                className={`${mode === 'write' ? 'btn-sm' : 'btn-sm-ghost'}`}
                style={{ flex: 1, gap: 5 }}><Pencil size={12} aria-hidden="true" /> Ubah</button>
            </div>
          </div>

          <div style={{
            fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.55,
            background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)',
            borderRadius: 'var(--radius)', padding: '10px 12px',
          }}>
            Sesi berjalan sampai Anda menutupnya lewat tombol <b>Akhiri sesi</b> di spanduk,
            dihentikan dari Sesi Dukungan, atau Anda logout. Selama berjalan, spanduk bertanda
            selalu terlihat dan tidak bisa ditutup.
          </div>
        </div>

        <div className="modal-ftr">
          <button type="button" className="btn-ghost" onClick={onClose}>Batal</button>
          <button type="submit" className="btn">Buka sesi</button>
        </div>
      </form>
    </div>
  )
}
