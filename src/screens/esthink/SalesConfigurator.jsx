import { useState, useMemo } from 'react'
import { ClipboardList, ArrowRight, ShieldOff } from 'lucide-react'
import {
  EsthinkPage, SectionCard, InlineNotice, Field, useToast, useMockLoad,
} from './_shared'

const SOURCES = [
  { id:'vision', label:'Vision / CCTV', dep:'Memerlukan kredensial VMS & channel mapping per outlet.' },
  { id:'pos',    label:'POS',           dep:'Memerlukan integrasi API/OAuth sesuai vendor POS outlet.' },
  { id:'csat',   label:'CSAT',          dep:'Native form aktif otomatis; tool eksternal (Google Forms dsb) opsional.' },
  { id:'iot',    label:'IoT Sensor',    dep:'Memerlukan gateway MQTT terpasang on-site.' },
  { id:'kds',    label:'KDS',           dep:'Memerlukan webhook dari vendor Kitchen Display System.' },
  { id:'crm',    label:'CRM',           dep:'Memerlukan API key platform CRM/campaign pelanggan.' },
]
const FREE_OUTLETS = 3

const scaleLabel = n => n <= FREE_OUTLETS ? 'Starter (dalam kuota gratis)' : n <= 10 ? 'Growth' : 'Enterprise'

export default function SalesConfigurator({ onNavigate }) {
  const { loading, ready } = useMockLoad('ok')
  const [outlets, setOutlets] = useState(5)
  const [sources, setSources] = useState(['vision', 'pos'])
  const [retention, setRetention] = useState('12')
  const [support, setSupport] = useState('Standard')
  const { show, node } = useToast()

  const toggleSource = id => setSources(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  const addon = Math.max(0, outlets - FREE_OUTLETS)
  const selectedSources = useMemo(() => SOURCES.filter(s => sources.includes(s.id)), [sources])

  return (
    <EsthinkPage title="Sales Configurator" subtitle="Alat internal — susun paket berdasarkan source, module, dan scale">
      <div style={{ marginBottom:16 }}>
        <InlineNotice tone="info">
          Alat INTERNAL (Estrada) — FR-L04/L05. Tidak memberi akses ke data customer (role terpisah). Ditampilkan untuk kelengkapan.
        </InlineNotice>
      </div>

      {loading && <div style={{ height:380 }}/>}

      {ready && (
        <>
          <div className="g12">
            {/* LEFT — config form */}
            <SectionCard title="Konfigurasi Paket">
              <Field label="Domain Pack" span={2}>
                <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'not-allowed' }}>
                  <input type="checkbox" checked disabled className="input" style={{ width:15, height:15 }} />
                  <span style={{ fontSize:12.5, color:'var(--text-200)' }}>Retail &amp; F&amp;B</span>
                </label>
              </Field>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:-8, marginBottom:14 }}>Domain Pack tunggal tersedia pada MVP — pemilihan lain akan aktif setelah pack tambahan dirilis.</div>

              <Field label="Jumlah outlet" required hint={`${FREE_OUTLETS} outlet pertama termasuk gratis pada Module License.`} span={1}>
                <input type="number" min={1} value={outlets}
                  onChange={e => setOutlets(Math.max(1, Number(e.target.value) || 1))} className="input" />
              </Field>
              <Field label="Retention data" span={1}>
                <select value={retention} onChange={e => setRetention(e.target.value)} className="select">
                  <option value="6">6 bulan</option>
                  <option value="12">12 bulan</option>
                  <option value="24">24 bulan</option>
                </select>
              </Field>

              <Field label="Sources" hint="Menentukan connector & dependency yang perlu disiapkan tim implementasi." span={2}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'6px 12px' }}>
                  {SOURCES.map(s => (
                    <label key={s.id} style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer' }}>
                      <input type="checkbox" checked={sources.includes(s.id)} onChange={() => toggleSource(s.id)} className="input" style={{ width:15, height:15, cursor:'pointer' }} />
                      <span style={{ fontSize:12.5, color:'var(--text-200)' }}>{s.label}</span>
                    </label>
                  ))}
                </div>
              </Field>

              <Field label="Support tier" span={2}>
                <select value={support} onChange={e => setSupport(e.target.value)} className="select">
                  <option value="Standard">Standard</option>
                  <option value="Premium">Premium</option>
                </select>
              </Field>

              <button className="btn-sm" onClick={() => show('Proposal ringkasan dibuat.')}>Generate Proposal</button>
              <div style={{ display:'flex', alignItems:'flex-start', gap:6, marginTop:10, fontSize:10.5, color:'var(--text-300)' }}>
                <ShieldOff size={12} style={{ flexShrink:0, marginTop:1 }}/>
                <span>Catatan (FR-L05): Configurator tidak menampilkan data tenant customer.</span>
              </div>
            </SectionCard>

            {/* RIGHT — live proposal summary */}
            <SectionCard title="Proposal Summary" sub="Recompute otomatis mengikuti konfigurasi di kiri (FR-L05)">
              <div style={{ display:'flex', flexDirection:'column', gap:9, marginBottom:16 }}>
                <div className="stat-row" style={{ padding:'9px 12px', background:'var(--bg-overlay)', borderRadius:8 }}>
                  <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Module License</span>
                  <span style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:500 }}>1 × Retail &amp; F&amp;B (Yearly)</span>
                </div>
                <div className="stat-row" style={{ padding:'9px 12px', background:'var(--bg-overlay)', borderRadius:8 }}>
                  <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Outlet Add-on</span>
                  <span style={{ fontSize:12.5, color: addon > 0 ? 'var(--cyan)' : 'var(--text-200)', fontWeight:600, fontFamily:'var(--font-mono)' }}>
                    {addon} outlet {addon > 0 ? '(3 dari ' + outlets + ' termasuk gratis)' : '(dalam kuota gratis)'}
                  </span>
                </div>
                <div className="stat-row" style={{ padding:'9px 12px', background:'var(--bg-overlay)', borderRadius:8 }}>
                  <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Scale</span>
                  <span className="badge badge-cyan">{scaleLabel(outlets)}</span>
                </div>
                <div className="stat-row" style={{ padding:'9px 12px', background:'var(--bg-overlay)', borderRadius:8 }}>
                  <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Retention</span>
                  <span style={{ fontSize:12.5, color:'var(--text-100)' }}>{retention} bulan</span>
                </div>
                <div className="stat-row" style={{ padding:'9px 12px', background:'var(--bg-overlay)', borderRadius:8 }}>
                  <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Support tier</span>
                  <span style={{ fontSize:12.5, color:'var(--text-100)' }}>{support}</span>
                </div>
              </div>

              <div className="sect-lbl" style={{ marginBottom:8 }}>Dependency Implementasi</div>
              {selectedSources.length === 0 ? (
                <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Pilih minimal satu source untuk melihat dependency.</div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
                  {selectedSources.map(s => (
                    <div key={s.id} style={{ display:'flex', gap:8, fontSize:11.5, color:'var(--text-200)', lineHeight:1.5 }}>
                      <span style={{ color:'var(--cyan)', fontWeight:600, flexShrink:0 }}>{s.label}</span>
                      <span style={{ color:'var(--text-300)' }}>{s.dep}</span>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>

          <SectionCard title="Implementation Checklist" sub="FR-L06 — tahapan onboarding setelah proposal disepakati" style={{ marginTop:16 }}
            actions={<button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-readiness')}><ClipboardList size={12}/> Buka Readiness <ArrowRight size={12}/></button>}>
            <div style={{ fontSize:12, color:'var(--text-300)', lineHeight:1.6 }}>
              Checklist readiness (assessment source/API, connector &amp; mapping, baseline, alert → action) dikelola pada layar Implementation Readiness dan diisi oleh tim implementasi setelah proposal ini disepakati.
            </div>
          </SectionCard>
        </>
      )}
      {node}
    </EsthinkPage>
  )
}
