// ============================================================================
// Spanduk Sesi Dukungan — permanen, tidak bisa ditutup.
// Selalu memberi tahu: sedang berada di data siapa, dengan mode apa, atas alasan
// apa, dan sudah berapa lama. Karena sesi tidak berakhir sendiri, penghitung yang
// terus naik inilah pengingat utamanya.
// ============================================================================
import { useEffect, useState } from 'react'
import { AlertTriangle, Eye, Pencil, X } from 'lucide-react'
import { elapsedLabel, startedAtLabel, MODE_LABEL } from '../lib/shell'

export default function SupportBanner({ session, review = false, onEnd }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  if (!session) return null

  const Ico = session.mode === 'write' ? Pencil : Eye
  return (
    <div role="status" style={{
      display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
      padding: '8px 16px', background: 'var(--warn-dim, rgba(217,119,6,.12))',
      borderBottom: '1px solid var(--warn, #D97706)', fontSize: 12.5, lineHeight: 1.45,
    }}>
      <AlertTriangle size={15} style={{ color: 'var(--warn, #D97706)', flex: 'none' }} aria-hidden="true" />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
        <b style={{ color: 'var(--warn, #B45309)', letterSpacing: '.02em' }}>
          {review ? 'MODE TINJAUAN' : 'SESI DUKUNGAN'}
        </b>
        <span style={{ color: 'var(--text-100)', fontWeight: 600 }}>{session.tenantName}</span>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11,
          border: '1px solid var(--warn, #D97706)', borderRadius: 20, padding: '1px 8px',
          color: 'var(--warn, #B45309)',
        }}>
          <Ico size={11} aria-hidden="true" /> {MODE_LABEL[session.mode] || session.mode}
        </span>
        {review && (
          <span style={{ color: 'var(--text-300)' }}>
            tenant ini tidak berlangganan produk ini — dibuka untuk peninjauan
          </span>
        )}
        {session.reason && (
          <span style={{ color: 'var(--text-300)' }}>· alasan: {session.reason}</span>
        )}
      </div>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
        <span style={{
          fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--warn, #B45309)',
          border: '1px solid var(--warn, #D97706)', borderRadius: 4, padding: '2px 8px',
        }}>
          berjalan {elapsedLabel(session)} · mulai {startedAtLabel(session)}
        </span>
        <button className="btn-sm-ghost" onClick={onEnd} style={{ gap: 5 }}>
          <X size={12} aria-hidden="true" /> Akhiri sesi
        </button>
      </div>
    </div>
  )
}
