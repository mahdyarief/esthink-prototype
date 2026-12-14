import { useState } from 'react'
import { Plus, RefreshCw, Database, FileSpreadsheet, Boxes, Server, CheckCircle2, Loader2, Eye, Lock } from 'lucide-react'
import { SectionCard, Modal, Drawer, Field, InlineNotice, useToast } from '../_shared'
import { Pill } from './_ui'
import { useStudio } from './biStore'
import { BI_CONNECTORS, BI_TABLES, uid, dimLabel } from '../../../lib/biStudio'

const ICON = { esthink: Boxes, esopt: Server, postgres: Database, mysql: Database, mssql: Database, file: FileSpreadsheet }
const CANDIDATE_TABLES = {
  postgres: ['public.penjualan_harian', 'public.absensi_harian', 'public.master_produk', 'public.promo'],
  mysql: ['erp.sales_order', 'erp.inventory_snapshot', 'erp.master_toko'],
  mssql: ['dbo.FactSales', 'dbo.DimStore', 'dbo.DimDate'],
  file: ['Sheet1', 'Sheet2'],
  esopt: ['Building · energy_meter_daily', 'Building · iaq_zone_hourly', 'IT · device_availability_daily', 'Fleet · trip_daily'],
}

// Langkah 1 Analytics Studio: sumber data untuk analitik (database, berkas, modul ESOPT).
// Tidak punya menu sendiri: ditanam di Data & Administration → Sumber Data, supaya semua
// sumber data ESTHINK dikelola di satu tempat.
export default function AnalyticsSources({ onNavigate }) {
  const [st, update] = useStudio()
  const [wiz, setWiz] = useState(null)
  const [detail, setDetail] = useState(null)
  const { show, node } = useToast()
  const sync = id => {
    update(s => ({ ...s, sources: s.sources.map(x => x.id === id ? { ...x, lastSync: '25 Nov 2026 14:35', status: 'ok' } : x) }))
    show('Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard')
  }
  return (
    <div style={{ marginTop: 16 }}>
      <SectionCard title="Sumber untuk Analytics Studio" sub={`${st.sources.length} sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Koneksi selalu read-only.`} pad={false} style={{ marginBottom: 16 }}
        actions={<div style={{ display: 'flex', gap: 6 }}>
          <button className="btn-sm-ghost" onClick={() => onNavigate?.('esthink-bi-model')}>Lanjut ke Model Data</button>
          <button className="btn-sm" onClick={() => setWiz({ step: 1 })}><Plus size={13}/> Tambah sumber analitik</button>
        </div>}>
        <table className="table dtable">
          <thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode & jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th><th/></tr></thead>
          <tbody>{st.sources.map(s => {
            const c = BI_CONNECTORS.find(x => x.key === s.connector); const Icon = ICON[s.connector] || Database
            return (
              <tr key={s.id}>
                <td><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon size={15} style={{ color: 'var(--cyan)' }}/>
                  <div><div style={{ fontWeight: 600 }}>{s.name}</div><div style={{ fontSize: 11, color: 'var(--text-300)' }}>{s.detail}</div></div></div></td>
                <td>{c?.name}</td>
                <td>{s.tables.length}</td>
                <td><div>{s.mode}</div><div style={{ fontSize: 11, color: 'var(--text-300)' }}>{s.schedule}</div></td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{s.lastSync}</td>
                <td>{s.status === 'ok' ? <Pill tone="ok">Sehat</Pill> : <Pill tone="warn">Data &gt; 14 hari</Pill>}</td>
                <td>{s.owner}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn-sm-ghost" onClick={() => setDetail(s)}><Eye size={12}/> Tabel</button>
                  {s.connector !== 'esthink' && <button className="btn-sm-ghost" onClick={() => sync(s.id)}><RefreshCw size={12}/> Sinkron</button>}
                </td>
              </tr>
            )
          })}</tbody>
        </table>
      </SectionCard>

      <SectionCard title="Katalog konektor analitik" sub="Database umum lebih dulu; konektor lain menyusul">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 10 }}>
          {BI_CONNECTORS.map(c => {
            const Icon = ICON[c.key] || Database
            return (
              <div key={c.key} className="card px-[12px] py-[12px]" style={{ opacity: c.status === 'soon' ? .6 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><Icon size={16} style={{ color: 'var(--cyan)' }}/><b style={{ fontSize: 12.5 }}>{c.name}</b></div>
                <div style={{ fontSize: 11, color: 'var(--text-300)', minHeight: 44 }}>{c.desc}</div>
                <div style={{ marginTop: 8 }}>{c.builtin ? <Pill tone="ok">Terhubung</Pill> : c.status === 'soon' ? <Pill>Menyusul</Pill>
                  : <button className="btn-sm-outline" onClick={() => setWiz({ step: 2, connector: c.key })}>Hubungkan</button>}</div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      {wiz && <Wizard wiz={wiz} setWiz={setWiz} onDone={src => { update(s => ({ ...s, sources: [...s.sources, src] })); setWiz(null); show(`${src.name} terhubung · lanjutkan ke Model Data untuk memakai tabelnya`) }}/>}
      <Drawer open={!!detail} title={detail?.name} sub={detail?.detail} onClose={() => setDetail(null)} width={640}>
        {detail && detail.tables.map(t => <TablePreview key={t} id={t}/>)}
        {detail && !detail.tables.some(t => BI_TABLES[t]) && <div style={{ fontSize: 12, color: 'var(--text-300)' }}>Tabel baru akan tampil setelah sinkron pertama selesai.</div>}
      </Drawer>
      {node}
    </div>
  )
}

function TablePreview({ id }) {
  const t = BI_TABLES[id]
  if (!t) return <div style={{ fontSize: 12, marginBottom: 10 }}>{id} · menunggu sinkron pertama</div>
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <b style={{ fontSize: 12.5 }}>{t.name}</b><span style={{ fontSize: 11, color: 'var(--text-300)' }}>{t.rows.length.toLocaleString('id-ID')} baris · {t.kind}</span>
      </div>
      <div style={{ overflowX: 'auto', border: '1px solid var(--border-dim)', borderRadius: 6 }}>
        <table className="table dtable">
          <thead><tr>{t.columns.map(c => <th key={c.name}>{c.name}<div style={{ fontSize: 9.5, fontWeight: 400, opacity: .7 }}>{c.type}</div></th>)}</tr></thead>
          <tbody>{t.rows.slice(0, 5).map((r, i) => <tr key={i}>{t.columns.map(c => <td key={c.name} style={{ fontSize: 11.5, fontFamily: c.type === 'number' ? 'var(--font-mono)' : undefined }}>{c.type === 'date' ? dimLabel('tanggal', r[c.name]) : String(r[c.name])}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  )
}

const WSTEPS = ['Jenis sumber', 'Koneksi', 'Pilih tabel', 'Jadwal sinkron']
function Wizard({ wiz, setWiz, onDone }) {
  const [form, setForm] = useState({ name: '', host: '', port: '5432', db: '', user: '', pass: '', file: '', tables: [], mode: 'Terjadwal', freq: 'Setiap hari 02:00' })
  const [test, setTest] = useState('idle')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const c = BI_CONNECTORS.find(x => x.key === wiz.connector)
  const isFile = wiz.connector === 'file'; const isEsopt = wiz.connector === 'esopt'
  const canNext = wiz.step === 1 ? !!wiz.connector : wiz.step === 2 ? (isEsopt || test === 'ok') && form.name : wiz.step === 3 ? form.tables.length > 0 : true
  const next = () => {
    if (wiz.step < 4) return setWiz({ ...wiz, step: wiz.step + 1 })
    onDone({ id: uid('src'), connector: wiz.connector, name: form.name, detail: isFile ? form.file : isEsopt ? 'Modul ESOPT tenant ini' : `${form.host}:${form.port} / ${form.db} (read-only)`,
      tables: form.tables, mode: isFile && form.mode === 'Manual' ? 'Manual' : form.mode, schedule: form.mode === 'Manual' ? 'Unggah ulang bila berubah' : form.freq,
      lastSync: '25 Nov 2026 14:36', status: 'ok', owner: 'Org Admin' })
  }
  const runTest = () => { setTest('run'); setTimeout(() => setTest(form.host && form.db && form.user ? 'ok' : 'fail'), 700) }
  return (
    <Modal open title="Tambah sumber data" sub={`Langkah ${wiz.step} dari 4 · ${WSTEPS[wiz.step - 1]}`} onClose={() => setWiz(null)} width={640}
      footer={<>
        {wiz.step > 1 && <button className="btn-sm-ghost" onClick={() => setWiz({ ...wiz, step: wiz.step - 1 })}>Kembali</button>}
        <button className="btn-sm" disabled={!canNext} onClick={next}>{wiz.step === 4 ? 'Hubungkan & sinkron' : 'Lanjut'}</button>
      </>}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {WSTEPS.map((s, i) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: i < wiz.step ? 'var(--cyan)' : 'var(--bg-overlay)' }} title={s}/>)}
      </div>
      {wiz.step === 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {BI_CONNECTORS.filter(x => !x.builtin).map(x => (
            <button key={x.key} disabled={x.status === 'soon'} onClick={() => setWiz({ ...wiz, connector: x.key })} className="card px-[10px] py-[10px]" style={{ textAlign: 'left', cursor: x.status === 'soon' ? 'not-allowed' : 'pointer', opacity: x.status === 'soon' ? .5 : 1, outline: wiz.connector === x.key ? '2px solid var(--cyan)' : 'none' }}>
              <b style={{ fontSize: 12.5 }}>{x.name}</b><div style={{ fontSize: 11, color: 'var(--text-300)' }}>{x.status === 'soon' ? 'Menyusul' : x.group}</div>
            </button>))}
        </div>
      )}
      {wiz.step === 2 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          <Field label="Nama sumber" required><input value={form.name} onChange={e => set('name', e.target.value)} placeholder={`${c?.name} · mis. ERP Penjualan`} className="input" /></Field>
          {isEsopt && <div style={{ gridColumn: 'span 2' }}><InlineNotice tone="info">Modul ESOPT berada di platform yang sama, jadi tidak perlu kredensial. Hak akses mengikuti lisensi modul tenant.</InlineNotice></div>}
          {isFile && <Field label="Berkas" required hint="CSV atau XLSX, maks. 50 MB. Baris pertama dianggap judul kolom.">
            <input value={form.file} onChange={e => { set('file', e.target.value); setTest(e.target.value ? 'ok' : 'idle') }} placeholder="mis. Target_Penjualan_2027.xlsx" className="input" /></Field>}
          {!isEsopt && !isFile && <>
            <Field label="Host" required span={1}><input value={form.host} onChange={e => set('host', e.target.value)} placeholder="db.perusahaan.co.id" className="input" /></Field>
            <Field label="Port" required span={1}><input value={form.port} onChange={e => set('port', e.target.value)} className="input" /></Field>
            <Field label="Nama database" required span={1}><input value={form.db} onChange={e => set('db', e.target.value)} className="input" /></Field>
            <Field label="Pengguna (read-only)" required span={1}><input value={form.user} onChange={e => set('user', e.target.value)} className="input" /></Field>
            <Field label="Kata sandi" required hint="Disimpan terenkripsi; tidak pernah ditampilkan lagi."><input type="password" value={form.pass} onChange={e => set('pass', e.target.value)} className="input" /></Field>
            <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 10 }}>
              <button className="btn-sm-outline" onClick={runTest}>{test === 'run' ? <Loader2 size={12} className="spin"/> : <Lock size={12}/>} Tes koneksi</button>
              {test === 'ok' && <span style={{ color: 'var(--up)', fontSize: 12 }}><CheckCircle2 size={12}/> Terhubung · akses read-only terverifikasi</span>}
              {test === 'fail' && <span style={{ color: 'var(--down)', fontSize: 12 }}>Gagal terhubung. Periksa host, database, dan pengguna.</span>}
            </div>
          </>}
        </div>
      )}
      {wiz.step === 3 && (
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-300)', marginBottom: 8 }}>Pilih tabel atau sheet yang akan disinkronkan. Kolom dan tipe data terbaca otomatis.</div>
          {(CANDIDATE_TABLES[wiz.connector] || []).map(t => (
            <label key={t} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 4px', borderBottom: '1px solid var(--border-dim)', fontSize: 12.5 }}>
              <input type="checkbox" checked={form.tables.includes(t)} onChange={e => set('tables', e.target.checked ? [...form.tables, t] : form.tables.filter(x => x !== t))} className="input" />
              <span style={{ fontFamily: 'var(--font-mono)' }}>{t}</span>
            </label>
          ))}
        </div>
      )}
      {wiz.step === 4 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          <Field label="Mode" span={1}><select value={form.mode} onChange={e => set('mode', e.target.value)} className="select"><option>Terjadwal</option><option>Manual</option></select></Field>
          {form.mode === 'Terjadwal' && <Field label="Frekuensi" span={1}><select value={form.freq} onChange={e => set('freq', e.target.value)} className="select">
            {['Setiap 15 menit', 'Setiap 1 jam', 'Setiap hari 02:00', 'Setiap Senin 02:00'].map(x => <option key={x}>{x}</option>)}</select></Field>}
          <div style={{ gridColumn: 'span 2' }}><InlineNotice tone="info">Sinkron pertama berjalan setelah disimpan. Bila sinkron gagal 3 kali berturut-turut, Org Admin menerima notifikasi dan status sumber menjadi "Gagal".</InlineNotice></div>
        </div>
      )}
    </Modal>
  )
}
