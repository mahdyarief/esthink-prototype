import { useState, useEffect } from 'react'
import { Brain, Check } from 'lucide-react'
import { TIERS, ANALYSIS_BY_KEY, loadTier, saveTier } from '../lib/aiPackages'

// Settings ▸ Package AI Analytics — pilih tier package. Tier aktif menentukan
// jenis analisa yang dijalankan & data yang muncul di menu AI & Analytics.
export default function AnalyticsPackages({ tenantId }) {
  const [tier, setTier] = useState('standard')

  useEffect(() => { setTier(loadTier(tenantId)) }, [tenantId])

  const pick = (key) => { setTier(key); saveTier(tenantId, key) }

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Package AI Analytics</h1>
        <div className="page-sub">Pilih tier package — menentukan jenis analisa yang aktif di menu AI &amp; Analytics (per tenant)</div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))',gap:14}}>
        {TIERS.map(t=>{
          const active = tier === t.key
          return (
          <div key={t.key} onClick={()=>pick(t.key)} role="button" tabIndex={0}
            onKeyDown={e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); pick(t.key) } }}
            aria-pressed={active}
            className="card p-[15px] gap-0" style={{cursor:'pointer', border:`1px solid ${active?'var(--cyan)':'var(--border-dim)'}`, boxShadow: active ? '0 0 0 2px var(--cyan-dim)' : 'var(--shadow-md)'}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:6}}>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <Brain size={15} style={{color:'var(--cyan)'}}/>
                <span style={{fontSize:14,fontWeight:700,color:'var(--text-100)'}}>{t.name}</span>
              </div>
              {active
                ? <span className="badge badge-cyan" style={{fontSize:9}}><Check size={9}/> Aktif</span>
                : <span style={{fontSize:10,color:'var(--text-300)'}}>Pilih</span>}
            </div>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:10,lineHeight:1.5}}>{t.desc}</div>
            <div style={{fontSize:10,color:'var(--text-300)',marginBottom:6,textTransform:'uppercase',letterSpacing:'.06em'}}>Jenis Analisa ({t.analyses.length})</div>
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              {t.analyses.map(k=>{
                const a = ANALYSIS_BY_KEY[k]
                return (
                  <div key={k} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
                    <span style={{fontSize:12,color:'var(--text-200)'}}>{a.name}</span>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:9.5,color:'var(--text-300)',background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',padding:'1px 6px',borderRadius:4}}>{a.window}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )})}
      </div>

      <div style={{display:'flex',alignItems:'center',gap:8,marginTop:14,fontSize:11.5,color:'var(--text-300)'}}>
        <Brain size={13} style={{color:'var(--cyan)'}}/>
        Anomali di menu AI &amp; Analytics hanya menampilkan jenis analisa dari tier aktif.
      </div>
    </div>
  )
}
