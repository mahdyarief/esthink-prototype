// ============================================================================
// Badge "Paket: Standard" + popover isi paket, dan layar "belum aktif" — dipakai
// oleh layar AI & Analytics tiap modul (PRD Package AI Analytics 9.1 & 9.3).
// Pelanggan hanya melihat; paket diganti dari Admin Console.
// ============================================================================
import { useState } from 'react'
import { Brain, Check, Lock } from 'lucide-react'
import { TIERS, TIER_BY_KEY, ANALYSES, activeAnalyses } from '../lib/aiPackages'

/** Tier terendah yang memuat analisa ini. */
const lowestTierWith = k => TIERS.find(t => t.analyses.includes(k))?.name

export function AiPackageBadge({ tier, module }) {
  const [open, setOpen] = useState(false)
  const on = new Set(activeAnalyses(tier, module))
  const all = ANALYSES.filter(a => a.module === module)

  return (
    <span style={{ position:'relative', fontSize:11.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}>
      Paket:
      <button type="button" className="badge badge-cyan" onClick={() => setOpen(o => !o)}
        aria-expanded={open} style={{ cursor:'pointer', border:'none' }}>
        {TIER_BY_KEY[tier]?.name}
      </button>
      {open && (
        <div role="dialog" aria-label="Isi paket Anda" className="card"
          style={{ position:'absolute', right:0, top:'calc(100% + 6px)', zIndex:20, width:280, padding:'12px 14px', boxShadow:'0 8px 24px rgba(0,0,0,.18)' }}>
          <div style={{ fontSize:12.5, fontWeight:700, color:'var(--text-100)', marginBottom:8 }}>Isi paket Anda</div>
          <div style={{ display:'grid', gap:6 }}>
            {all.map(a => (
              <div key={a.key} style={{ display:'flex', alignItems:'flex-start', gap:7, fontSize:12 }}>
                {on.has(a.key)
                  ? <Check size={12} style={{ color:'var(--up)', marginTop:2, flex:'none' }} aria-hidden="true" />
                  : <Lock size={12} style={{ color:'var(--text-300)', marginTop:2, flex:'none' }} aria-hidden="true" />}
                <div>
                  <div style={{ color: on.has(a.key) ? 'var(--text-100)' : 'var(--text-300)' }}>{a.name}</div>
                  <div style={{ fontSize:10.5, color:'var(--text-300)' }}>
                    {on.has(a.key) ? `tiap ${a.window}` : `Tersedia di paket ${lowestTierWith(a.key)} — hubungi Estrada`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </span>
  )
}

export function AiInactive() {
  return (
    <div className="card" style={{ padding:'48px 24px', textAlign:'center', maxWidth:520, margin:'40px auto' }}>
      <Brain size={32} style={{ color:'var(--text-300)', marginBottom:12 }} aria-hidden="true" />
      <div style={{ fontSize:15, fontWeight:700, color:'var(--text-100)', marginBottom:6 }}>AI Analytics belum aktif</div>
      <div style={{ fontSize:12.5, color:'var(--text-300)', lineHeight:1.55 }}>
        Fitur AI Analytics belum aktif untuk company Anda. Hubungi admin company atau Estrada.
      </div>
    </div>
  )
}
