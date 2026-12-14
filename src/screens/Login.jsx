import { useState } from 'react'
import { LogIn, Eye, EyeOff, Shield, User } from 'lucide-react'
import { ACCOUNTS, authenticate } from '../lib/auth'


export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState(null)

  const submit = (e) => {
    e?.preventDefault?.()
    const session = authenticate(email, password)
    if (!session) { setErr('Email atau password salah.'); return }
    setErr(null)
    onLogin(session)
  }
  const quick = (acc) => { setEmail(acc.email); setPassword(acc.password); setErr(null) }

  return (
    <div style={{minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:24, background:'var(--bg-base)'}}>
      <div style={{width:'100%', maxWidth:400}}>
        {/* Brand */}
        <div style={{display:'flex', flexDirection:'column', alignItems:'center', gap:10, marginBottom:22}}>
          <div style={{display:'flex', alignItems:'center', gap:10}}>
            <div style={{width:38,height:38,background:'var(--cyan)',borderRadius:9,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-mono)',fontSize:18,fontWeight:800,color:'#fff'}}>E</div>
            <div>
              <div style={{fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'var(--text-100)', lineHeight:1}}>ESOPT</div>
              <div style={{fontFamily:'var(--font-mono)', fontSize:9, letterSpacing:'.14em', color:'var(--text-300)', textTransform:'uppercase'}}>Precision Performance</div>
            </div>
          </div>
        </div>

        {/* Card */}
        <form onSubmit={submit} className="card" style={{padding:24}}>
          <h1 style={{fontSize:16, fontWeight:700, color:'var(--text-100)', marginBottom:4}}>Masuk ke akun Anda</h1>
          <div style={{fontSize:12, color:'var(--text-300)', marginBottom:18}}>Platform SaaS multi-tenant — gunakan akun yang sesuai.</div>

          <label style={{display:'block', marginBottom:14}}>
            <span style={{display:'block', fontSize:11, color:'var(--text-300)', marginBottom:6}}>Email</span>
            <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@perusahaan.co" className="input" autoComplete="username"/>
          </label>
          <label style={{display:'block', marginBottom:6}}>
            <span style={{display:'block', fontSize:11, color:'var(--text-300)', marginBottom:6}}>Password</span>
            <div style={{position:'relative'}}>
              <input className="input" type={show?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" style={{ paddingRight:38 }} autoComplete="current-password"/>
              <button type="button" aria-label={show?'Sembunyikan password':'Tampilkan password'} onClick={()=>setShow(s=>!s)}
                style={{position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text-300)', display:'flex'}}>
                {show ? <EyeOff size={15}/> : <Eye size={15}/>}
              </button>
            </div>
          </label>

          {err && <div style={{fontSize:12, color:'var(--down)', marginTop:8}}>{err}</div>}

          <button type="submit" className="btn" style={{width:'100%', justifyContent:'center', marginTop:16}}>
            <LogIn size={15}/> Masuk
          </button>

          {/* Demo accounts */}
          <div style={{marginTop:18, paddingTop:16, borderTop:'1px solid var(--border-dim)'}}>
            <div style={{fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8}}>Akun Demo (klik untuk isi)</div>
            <div style={{display:'flex', flexDirection:'column', gap:8}}>
              {ACCOUNTS.map(a=>(
                <button type="button" key={a.email} onClick={()=>quick(a)}
                  style={{display:'flex', alignItems:'center', gap:10, textAlign:'left', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', cursor:'pointer'}}>
                  {a.role==='super_admin' ? <Shield size={15} style={{color:'var(--cyan)',flexShrink:0}}/> : <User size={15} style={{color:'var(--up)',flexShrink:0}}/>}
                  <div style={{flex:1, minWidth:0}}>
                    <div style={{fontSize:12, color:'var(--text-100)', fontWeight:600}}>{a.role==='super_admin'?'Super Admin':'Company User'}</div>
                    <div style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{a.email} · {a.password}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
