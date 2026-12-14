import { useState } from 'react'
import { Package, PencilLine, GitBranch, CheckCircle2, XCircle } from 'lucide-react'
import {
  EsthinkPage, SectionCard, Tabs, InlineNotice, Modal, ConfirmDialog, useToast,
  Field, useMockLoad, TableSkeleton, StatCell,
} from './_shared'
import { DOMAIN_PACK } from '../../lib/esthinkData'

// Domain Pack content — terminology, metric definitions, rule templates, validation pack.
// These are illustrative of what a Domain Pack authoring surface would manage (FR-A13/A14);
// not part of esthinkData.js since this content is specific to the pack-authoring workflow.
const TERMINOLOGY_SEED = [
  { canonical:'Site', alias:'Outlet', note:'Unit lokasi fisik (retail store / F&B outlet).' },
  { canonical:'Zone', alias:'Zone/Area', note:'Sub-area dalam Site untuk analitik spasial.' },
  { canonical:'ServicePoint', alias:'Service Point', note:'Titik layanan (kasir, order counter, dsb).' },
  { canonical:'Visitor', alias:'Pengunjung', note:'Entitas yang terdeteksi memasuki Site/Zone.' },
  { canonical:'Bill', alias:'Bill (dine-in)', note:'Transaksi F&B dine-in — bukan 1:1 dengan visitor.' },
]
const METRICS_SEED = [
  { kpi:'Conversion Rate', formula:'Transaksi ÷ Visitor × 100%', version:'v3', caveat:'Denominator dapat mencakup staff hingga staff filtering aktif.' },
  { kpi:'Bill-to-Visitor Ratio', formula:'Bill dine-in ÷ Visitor dine-in terdeteksi', version:'v2', caveat:'Bukan conversion — satu bill dapat mewakili beberapa orang.' },
  { kpi:'Occupancy Rate', formula:'Occupancy ÷ Capacity × 100%', version:'v1', caveat:'N/A bila capacity belum diisi pada Site.' },
  { kpi:'Staff Count', formula:'Σ staff terdeteksi standby / zone', version:'v2', caveat:'Estimated, aggregate & non-identifying (bukan face recognition).' },
]
const RULES_SEED = [
  { name:'Queue Overload', trigger:'Queue length > 8 orang selama 5 mnt', recommendation:'Buka/tambah kapasitas layanan; redistribusi staff dari zona overstaffed.', version:'v3' },
  { name:'Waiting Breach', trigger:'Avg waiting time > target selama 10 mnt', recommendation:'Sesuaikan staffing/proses pada service point terkait.', version:'v2' },
  { name:'CSAT Drop', trigger:'CSAT < target selama ≥ 10 respons valid', recommendation:'Review kategori komplain dominan & staffing pada zona/SP terkait.', version:'v2' },
  { name:'Source Stale', trigger:'Tidak ada event masuk > 10 menit', recommendation:'Periksa status connector, jaringan, dan kredensial sebelum interpretasi metric.', version:'v1' },
]
const VALIDATION_PACK = [
  { name:'Vision count validation', desc:'Sampling manual vs event count kamera', status:'pass' },
  { name:'POS reconciliation', desc:'Transaksi tercatat vs settlement POS harian', status:'pass' },
  { name:'Mapping 100%', desc:'Channel kamera termapping ke zona/service point', status:'warn', detail:'98,6% — belum 100%' },
  { name:'Metric formula regression', desc:'Output formula vs golden dataset referensi', status:'pass' },
  { name:'F&B segmentation check', desc:'Pemisahan order mode onsite vs delivery', status:'pass' },
]

const nextVersion = v => {
  const m = /v(\d+)\.(\d+)\.(\d+)/.exec(v)
  if (!m) return v
  return `v${m[1]}.${Number(m[2]) + 1}.0`
}

export default function DomainPackBuilder({ onNavigate }) {
  const { loading, ready } = useMockLoad('ok')
  const [tab, setTab] = useState('term')
  const [terminology, setTerminology] = useState(TERMINOLOGY_SEED)
  const [metrics, setMetrics] = useState(METRICS_SEED)
  const [rules, setRules] = useState(RULES_SEED)
  const [version, setVersion] = useState(DOMAIN_PACK.version)
  const [editing, setEditing] = useState(null)   // {kind, index, draft, error}
  const [confirmPublish, setConfirmPublish] = useState(false)
  const { show, node } = useToast()

  const openEdit = (kind, index) => {
    const row = kind === 'term' ? terminology[index] : kind === 'metric' ? metrics[index] : rules[index]
    setEditing({ kind, index, draft: { ...row }, error:null })
  }
  const saveEdit = () => {
    if (!editing) return
    const { kind, index, draft } = editing
    const requiredField = kind === 'term' ? draft.alias : kind === 'metric' ? draft.formula : draft.trigger
    if (!requiredField?.trim()) { setEditing(e => ({ ...e, error:'Kolom ini wajib diisi.' })); return }
    if (kind === 'term')   setTerminology(t => t.map((r, i) => i === index ? draft : r))
    if (kind === 'metric') setMetrics(m => m.map((r, i) => i === index ? draft : r))
    if (kind === 'rule')   setRules(r => r.map((x, i) => i === index ? draft : x))
    setEditing(null)
    show('Perubahan tersimpan sebagai draft — akan divalidasi saat publish.')
  }

  const publish = () => {
    setVersion(v => nextVersion(v))
    setConfirmPublish(false)
    show(`Domain Pack ${nextVersion(version)} berhasil dipublish & lulus validation pack.`)
  }

  return (
    <EsthinkPage
      title="Domain Pack Builder"
      subtitle="Kelola terminology, metric definitions, rule templates, dan validation pack per Domain Pack"
      actions={<button className="btn-sm" onClick={() => setConfirmPublish(true)}><GitBranch size={13}/> Publish versi baru</button>}
    >
      <div style={{ marginBottom:16 }}>
        <InlineNotice tone="info">
          Fitur lanjutan (FR-A13/A14) — direkomendasikan di LUAR MVP. Ditampilkan untuk kelengkapan platform-extensibility.
        </InlineNotice>
      </div>

      <SectionCard style={{ marginBottom:16 }}>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:14 }}>
          <div style={{ width:38, height:38, borderRadius:9, background:'linear-gradient(135deg,#5821B6,#818CF8)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
            <Package size={18} color="#fff"/>
          </div>
          <div>
            <div style={{ fontSize:14.5, fontWeight:600, color:'var(--text-100)' }}>{DOMAIN_PACK.name} Domain Pack</div>
            <div style={{ fontSize:11.5, color:'var(--text-300)' }}>{DOMAIN_PACK.id} · terakhir diperbarui {DOMAIN_PACK.updatedAt}</div>
          </div>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10 }}>
          <StatCell label="Versi Aktif" value={version} color="var(--cyan)"/>
          <StatCell label="Contract Version" value={DOMAIN_PACK.contractVersion}/>
          <StatCell label="Status" value={<span className={`badge ${DOMAIN_PACK.status === 'active' ? 'badge-up' : 'badge-warn'}`}>{DOMAIN_PACK.status === 'active' ? 'Active' : 'Locked'}</span>} mono={false}/>
          <StatCell label="Domain" value={DOMAIN_PACK.name}/>
        </div>
      </SectionCard>

      <SectionCard pad={false}>
        <Tabs value={tab} onChange={setTab} tabs={[
          { id:'term', label:'Terminology & Aliases', count:terminology.length },
          { id:'metric', label:'Metric Definitions', count:metrics.length },
          { id:'rule', label:'Rule Templates', count:rules.length },
          { id:'validation', label:'Validation Pack', count:VALIDATION_PACK.length },
        ]}/>

        {tab === 'term' && (
          <table className="table dtable">
            <thead><tr><th>Canonical</th><th>Alias tampilan</th><th>Catatan</th><th></th></tr></thead>
            {loading ? <TableSkeleton cols={4} rows={5}/> : (
              <tbody>
                {terminology.map((r, i) => (
                  <tr key={r.canonical}>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--text-300)' }}>{r.canonical}</td>
                    <td style={{ fontWeight:500, color:'var(--text-100)' }}>{r.alias}</td>
                    <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{r.note}</td>
                    <td><button className="btn-sm-outline" onClick={() => openEdit('term', i)}><PencilLine size={12}/> Edit</button></td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        )}

        {tab === 'metric' && (
          <table className="table dtable">
            <thead><tr><th>KPI</th><th>Formula</th><th>Versi</th><th>Caveat</th><th></th></tr></thead>
            {loading ? <TableSkeleton cols={5} rows={4}/> : (
              <tbody>
                {metrics.map((r, i) => (
                  <tr key={r.kpi}>
                    <td style={{ fontWeight:500, color:'var(--text-100)' }}>{r.kpi}</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-200)' }}>{r.formula}</td>
                    <td><span className="badge badge-unknown">{r.version}</span></td>
                    <td style={{ fontSize:11, color:'var(--text-300)', maxWidth:260 }}>{r.caveat}</td>
                    <td><button className="btn-sm-outline" onClick={() => openEdit('metric', i)}><PencilLine size={12}/> Edit</button></td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        )}

        {tab === 'rule' && (
          <table className="table dtable">
            <thead><tr><th>Rule Template</th><th>Trigger</th><th>Rekomendasi</th><th>Versi</th><th></th></tr></thead>
            {loading ? <TableSkeleton cols={5} rows={4}/> : (
              <tbody>
                {rules.map((r, i) => (
                  <tr key={r.name}>
                    <td style={{ fontWeight:500, color:'var(--text-100)' }}>{r.name}</td>
                    <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{r.trigger}</td>
                    <td style={{ fontSize:11, color:'var(--text-300)', maxWidth:260 }}>{r.recommendation}</td>
                    <td><span className="badge badge-unknown">{r.version}</span></td>
                    <td><button className="btn-sm-outline" onClick={() => openEdit('rule', i)}><PencilLine size={12}/> Edit</button></td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        )}

        {tab === 'validation' && (
          <div style={{ padding:16 }}>
            {loading && <div style={{ display:'flex', flexDirection:'column', gap:8 }}>{Array.from({ length:5 }).map((_, i) => <div key={i} style={{ height:44, borderRadius:8, background:'var(--bg-overlay)' }}/>)}</div>}
            {ready && (
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                {VALIDATION_PACK.map(v => (
                  <div key={v.name} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 13px', background:'var(--bg-overlay)', borderRadius:8 }}>
                    {v.status === 'pass' ? <CheckCircle2 size={16} style={{ color:'var(--up)', flexShrink:0 }}/> : <XCircle size={16} style={{ color:'var(--warn)', flexShrink:0 }}/>}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:12.5, fontWeight:500, color:'var(--text-100)' }}>{v.name}</div>
                      <div style={{ fontSize:11, color:'var(--text-300)' }}>{v.desc}{v.detail ? ` · ${v.detail}` : ''}</div>
                    </div>
                    <span className={`badge ${v.status === 'pass' ? 'badge-up' : 'badge-warn'}`}>{v.status === 'pass' ? 'PASS' : 'WARN'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* Edit modal — shared across the three editable tabs */}
      <Modal open={!!editing} title={editing ? `Edit ${editing.kind === 'term' ? 'Terminology' : editing.kind === 'metric' ? 'Metric Definition' : 'Rule Template'}` : ''}
        sub="Perubahan disimpan sebagai draft; wajib lulus validation pack saat publish."
        onClose={() => setEditing(null)}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setEditing(null)}>Batal</button>
          <button className="btn-sm" onClick={saveEdit}>Simpan</button>
        </>}>
        {editing?.kind === 'term' && (
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
            <Field label="Canonical" span={1}><input value={editing.draft.canonical} disabled className="input" /></Field>
            <Field label="Alias tampilan" required span={1} error={editing.error}>
              <input value={editing.draft.alias} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, alias:e.target.value }, error:null }))} className="input" />
            </Field>
            <Field label="Catatan" span={2}>
              <input value={editing.draft.note} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, note:e.target.value } }))} className="input" />
            </Field>
          </div>
        )}
        {editing?.kind === 'metric' && (
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
            <Field label="KPI" span={2}><input value={editing.draft.kpi} disabled className="input" /></Field>
            <Field label="Formula" required span={2} error={editing.error}>
              <input value={editing.draft.formula} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, formula:e.target.value }, error:null }))} className="input" />
            </Field>
            <Field label="Versi" span={1}><input value={editing.draft.version} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, version:e.target.value } }))} className="input" /></Field>
            <Field label="Caveat" span={2}>
              <textarea rows={2} value={editing.draft.caveat} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, caveat:e.target.value } }))} className="textarea" style={{ resize:'vertical' }} />
            </Field>
          </div>
        )}
        {editing?.kind === 'rule' && (
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
            <Field label="Nama Rule" span={2}><input value={editing.draft.name} disabled className="input" /></Field>
            <Field label="Trigger" required span={2} error={editing.error}>
              <input value={editing.draft.trigger} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, trigger:e.target.value }, error:null }))} className="input" />
            </Field>
            <Field label="Rekomendasi" span={2}>
              <textarea rows={2} value={editing.draft.recommendation} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, recommendation:e.target.value } }))} className="textarea" style={{ resize:'vertical' }} />
            </Field>
            <Field label="Versi" span={1}><input value={editing.draft.version} onChange={e => setEditing(s => ({ ...s, draft:{ ...s.draft, version:e.target.value } }))} className="input" /></Field>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={confirmPublish} title="Publish versi baru Domain Pack?"
        body="Perubahan divalidasi terhadap Domain Pack contract & harus lulus validation pack sebelum aktif. Versi lama tetap tertelusur (audit trail). Perubahan tidak dapat mem-bypass core-domain boundary."
        confirmLabel="Publish" onCancel={() => setConfirmPublish(false)} onConfirm={publish}/>
      {node}
    </EsthinkPage>
  )
}
