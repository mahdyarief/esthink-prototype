import { useState, useEffect } from 'react'
import { Search, Download, Filter } from 'lucide-react'
import { AuditLogs } from '../lib/api'
import { fmtDateTime } from '../lib/format'

// Map an audit_log row to the shape this screen renders.
const fromDB = r => ({
  id: r.id,
  ts: fmtDateTime(r.ts),
  user: r.actor_user || '—',
  role: r.actor_role || '—',
  action: r.action || '—',
  object: r.object_type ? `${r.object_type}:${r.object_id}` : (r.object_id || '—'),
  detail: r.detail || '',
  ip: r.ip || '—',
  result: r.result,
})

const actionColor = {
  UPDATE:'var(--warn)', CREATE:'var(--up)', DELETE:'var(--down)',
  ACK:'var(--info)', RESOLVE:'var(--up)', EXPORT:'var(--cyan)',
  LOGIN:'var(--text-200)', BACKUP:'var(--up)', VIEW:'var(--text-300)',
  INGEST:'var(--info)',
}

const ACTIONS = ['Semua','UPDATE','CREATE','DELETE','ACK','RESOLVE','EXPORT','LOGIN','BACKUP','INGEST']

export default function AuditLog({ tenantId }) {
  const [search, setSearch] = useState('')
  const [actionF, setActionF] = useState('Semua')
  const [LOGS, setLOGS] = useState([])

  useEffect(() => {
    if(!tenantId) return
    AuditLogs.list(tenantId)
      .then(d => setLOGS([...d].sort((a,b)=>String(b.ts).localeCompare(String(a.ts))).map(fromDB)))
      .catch(()=>{})
  }, [tenantId])

  const filtered = LOGS.filter(l => {
    const q = search.toLowerCase()
    const matchQ = !q || l.user.toLowerCase().includes(q) || l.object.toLowerCase().includes(q) || l.detail.toLowerCase().includes(q)
    const matchA = actionF === 'Semua' || l.action === actionF
    return matchQ && matchA
  })

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Audit Log</h1>
          <div className="page-sub">Catatan lengkap seluruh aktivitas platform — real-time</div>
        </div>
        <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{opacity:.5, cursor:'not-allowed'}}><Download size={13}/> Export CSV</button>
      </div>

      {/* Filter bar */}
      <div style={{display:'flex',gap:10,marginBottom:14,alignItems:'center',flexWrap:'wrap'}}>
        <div style={{position:'relative',flex:1,maxWidth:320}}>
          <Search size={13} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-300)'}}/>
          <input className="input" aria-label="Cari log" style={{paddingLeft:30}} placeholder="Cari user, object, detail..."
            value={search} onChange={e=>setSearch(e.target.value)}/>
        </div>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          {ACTIONS.map(a=>(
            <button key={a} onClick={()=>setActionF(a)} className={`btn ${actionF===a?'btn-sm-primary':'btn-sm-outline'}`}>
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{padding:'10px 16px',borderBottom:'1px solid var(--border-dim)',display:'flex',gap:8,alignItems:'center'}}>
          <span className="sect-lbl">Menampilkan {filtered.length} dari {LOGS.length} entri</span>
        </div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead>
              <tr>
                <th>Timestamp</th><th>User</th><th>Role</th>
                <th>Action</th><th>Object</th><th>Detail</th><th>IP</th><th>Hasil</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(l=>(
                <tr key={l.id}>
                  <td>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{l.ts}</span>
                  </td>
                  <td>
                    <div style={{fontSize:12.5,color:'var(--text-100)',fontWeight:500}}>{l.user}</div>
                  </td>
                  <td>
                    <span style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{l.role}</span>
                  </td>
                  <td>
                    <span style={{
                      fontFamily:'var(--font-mono)',fontSize:10.5,fontWeight:700,
                      color:actionColor[l.action]||'var(--text-200)',
                      background:'var(--bg-overlay)',padding:'2px 6px',borderRadius:4
                    }}>{l.action}</span>
                  </td>
                  <td>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--cyan)'}}>{l.object}</span>
                  </td>
                  <td style={{fontSize:12,color:'var(--text-200)',maxWidth:260}}>{l.detail}</td>
                  <td><span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{l.ip}</span></td>
                  <td>
                    <span className={`badge ${l.result==='success'?'badge-up':'badge-critical'}`}>
                      {l.result==='success'?'OK':'GAGAL'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>
  )
}
