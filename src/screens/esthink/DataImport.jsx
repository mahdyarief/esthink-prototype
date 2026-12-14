import { useState, useMemo } from 'react'
import {
  Upload, FileSpreadsheet, Download, CheckCircle2, AlertTriangle, XCircle,
  RotateCcw, Trash2, ChevronRight, ChevronDown, Clock,
} from 'lucide-react'
import {
  EsthinkPage, SectionCard, KpiCard, Modal, Field, InlineNotice, EmptyState,
  useToast, useMockLoad, TableSkeleton, } from './_shared'
import { OUTLETS } from '../../lib/esthinkData'

// ESTHINK ▸ Data & Administration ▸ Import Data (POS & KDS)
//
// ESTHINK TIDAK terhubung langsung ke sistem POS/KDS milik tenant. Data
// transaksi dan waktu dapur masuk sebagai BERKAS yang diunggah per outlet per
// periode, lalu divalidasi dan disimpan sebagai batch. Pendekatan ini dipilih
// supaya onboarding tidak bergantung pada kesiapan integrasi vendor POS yang
// berbeda-beda di tiap tenant.
//
// Kunci idempotensi satu batch = tipe sumber + outlet + tanggal periode.
// Mengunggah ulang periode yang sama menggantikan batch lama (replace), bukan
// menambah duplikat.
//
// Kolom mengikuti template BE (POS-FNB v1, KDS-FNB v2) — lihat FSD ESTHINK
// v1.3 §3.9.2–3.9.3. `req`: true = wajib, 'cond' = bersyarat (lihat desc),
// false = opsional.

const SOURCES = {
  pos: {
    id: 'pos',
    label: 'POS — Transaksi Penjualan',
    version: 'POS-FNB v1',
    hint: 'Struk/bill per transaksi. Dipakai untuk Sales & Conversion, Revenue per Visitor, Order Mix, Party Size.',
    columns: [
      { key: 'transaction_id', label: 'transaction_id', req: true, desc: 'ID transaksi unik per outlet; tidak boleh ganda dalam satu berkas' },
      { key: 'outlet_code', label: 'outlet_code', req: true, desc: 'Kode outlet — terdaftar di Outlet Master dan sama dengan outlet batch' },
      { key: 'transaction_time', label: 'transaction_time', req: true, desc: 'ISO 8601 dengan zona waktu, mis. 2026-09-28T10:00:00+07:00; tanggalnya = periode batch' },
      { key: 'order_mode', label: 'order_mode', req: true, desc: 'dine_in | takeaway | drive_thru | delivery | unknown — isi unknown bila tidak diketahui' },
      { key: 'status', label: 'status', req: true, desc: 'completed | void | refund — hanya completed yang dihitung sebagai transaksi' },
      { key: 'net_amount', label: 'net_amount', req: true, desc: 'gross − discount, sebelum pajak & service charge (angka tanpa pemisah ribuan)' },
      { key: 'gross_amount', label: 'gross_amount', req: true, desc: 'Nilai sebelum diskon & pajak' },
      { key: 'discount_amount', label: 'discount_amount', req: false, desc: 'Kosong = 0' },
      { key: 'tax_amount', label: 'tax_amount', req: false, desc: 'Untuk rekonsiliasi dengan laporan POS; tidak masuk revenue' },
      { key: 'currency', label: 'currency', req: false, desc: 'ISO 4217, mis. IDR. Kosong = mata uang outlet' },
      { key: 'item_count', label: 'item_count', req: true, desc: 'Jumlah item dalam transaksi' },
      { key: 'party_size', label: 'party_size', req: false, desc: 'Jumlah tamu — hanya dibaca untuk dine_in' },
      { key: 'order_id', label: 'order_id', req: 'cond', desc: 'Wajib bila outlet memakai KDS — kunci gabung ke order_id KDS' },
      { key: 'terminal_id', label: 'terminal_id', req: false, desc: 'ID terminal kasir' },
      { key: 'service_point_code', label: 'service_point_code', req: false, desc: 'Kode service point (mis. kasir) — untuk metrik Served' },
      { key: 'zone_code', label: 'zone_code', req: false, desc: 'Area tempat transaksi terjadi (mis. dining indoor/outdoor)' },
      { key: 'category', label: 'category', req: false, desc: 'Kategori utama transaksi — disimpan, belum dipakai di KPI' },
      { key: 'cashier_id', label: 'cashier_id', req: false, desc: 'Disimpan untuk rekonsiliasi; tidak ditampilkan per individu' },
    ],
  },
  kds: {
    id: 'kds',
    label: 'KDS — Order, Meja & Drive-thru',
    version: 'KDS-FNB v2',
    hint: 'Stempel waktu per order. Dipakai untuk Order-to-Pickup, Table Utilization, dan Drive-thru Cycle Time.',
    columns: [
      { key: 'order_id', label: 'order_id', req: true, desc: 'ID order unik per outlet — dicocokkan ke order_id pada data POS' },
      { key: 'outlet_code', label: 'outlet_code', req: true, desc: 'Kode outlet — terdaftar di Outlet Master dan sama dengan outlet batch' },
      { key: 'service_point_code', label: 'service_point_code', req: true, desc: 'Kode service point terdaftar — nilai contoh REPLACE_WITH_… ditolak' },
      { key: 'order_received_ts', label: 'order_received_ts', req: true, desc: 'Waktu order diterima (ISO 8601 + zona waktu)' },
      { key: 'pickup_ts', label: 'pickup_ts', req: 'cond', desc: 'Waktu order diambil pelanggan. Isi minimal satu dari pickup_ts / ready_ts / service_complete_ts' },
      { key: 'status', label: 'status', req: true, desc: 'completed | cancelled — cancelled disimpan, tidak dihitung' },
      { key: 'prep_start_ts', label: 'prep_start_ts', req: false, desc: 'Waktu mulai disiapkan' },
      { key: 'ready_ts', label: 'ready_ts', req: 'cond', desc: 'Waktu order siap' },
      { key: 'order_mode', label: 'order_mode', req: false, desc: 'Sama dengan POS; bila berbeda, nilai POS yang dipakai' },
      { key: 'party_size', label: 'party_size', req: false, desc: 'Dipakai bila POS kosong' },
      { key: 'table_id', label: 'table_id', req: false, desc: 'Meja — harus terdaftar di master meja outlet' },
      { key: 'table_seats', label: 'table_seats', req: false, desc: 'Kursi meja; bila beda dengan master, nilai master dipakai' },
      { key: 'occupied_start_ts', label: 'occupied_start_ts', req: false, desc: 'Meja mulai terisi — berpasangan dengan occupied_end_ts' },
      { key: 'occupied_end_ts', label: 'occupied_end_ts', req: false, desc: 'Meja kosong kembali' },
      { key: 'lane_enter_ts', label: 'lane_enter_ts', req: false, desc: 'Kendaraan masuk lajur drive-thru' },
      { key: 'service_complete_ts', label: 'service_complete_ts', req: 'cond', desc: 'Layanan drive-thru selesai' },
      { key: 'station', label: 'station', req: false, desc: 'Stasiun dapur, mis. grill / beverage' },
      { key: 'transaction_id', label: 'transaction_id', req: false, desc: 'Referensi cadangan ke POS bila order_id POS kosong' },
    ],
  },
}

const REQ_BADGE = {
  true:   <span className="badge badge-critical" style={{ fontSize: 9 }}>WAJIB</span>,
  cond:   <span className="badge badge-warn" style={{ fontSize: 9 }}>BERSYARAT</span>,
}

// Riwayat batch (mock). `rows` = baris diterima, `rejected` = ditolak validasi.
const SEED_BATCHES = [
  { id: 'BATCH-0189', source: 'pos', outlet: 'OUT-01', period: '2026-08-19', rows: 1284, rejected: 0, status: 'applied', at: '2026-08-20 06:12', by: 'Rahmat Hidayat' },
  { id: 'BATCH-0188', source: 'kds', outlet: 'OUT-01', period: '2026-08-19', rows: 1190, rejected: 12, status: 'partial', at: '2026-08-20 06:10', by: 'Rahmat Hidayat' },
  { id: 'BATCH-0187', source: 'pos', outlet: 'OUT-04', period: '2026-08-19', rows: 402, rejected: 0, status: 'applied', at: '2026-08-20 05:58', by: 'Sari Puspita' },
  { id: 'BATCH-0186', source: 'kds', outlet: 'OUT-05', period: '2026-08-18', rows: 0, rejected: 318, status: 'rejected', at: '2026-08-19 07:30', by: 'Sari Puspita' },
  { id: 'BATCH-0185', source: 'pos', outlet: 'OUT-05', period: '2026-08-18', rows: 318, rejected: 0, status: 'applied', at: '2026-08-19 07:24', by: 'Sari Puspita' },
]

const STATUS_META = {
  applied:  { label: 'Diterapkan', badge: 'badge-up',       icon: CheckCircle2 },
  partial:  { label: 'Sebagian',   badge: 'badge-warn',     icon: AlertTriangle },
  rejected: { label: 'Ditolak',    badge: 'badge-critical', icon: XCircle },
}

const outletName = code => OUTLETS.find(o => o.code === code || o.id === code)?.name || code

export default function DataImport({ role }) {
  const { loading, ready } = useMockLoad('ok')
  const { show, node } = useToast()
  const [batches, setBatches] = useState(SEED_BATCHES)
  const [filterSource, setFilterSource] = useState('all')
  const [expanded, setExpanded] = useState(null)

  const [modal, setModal] = useState(null)      // 'pos' | 'kds'
  const [form, setForm] = useState({ outlet: '', period: '', file: '' })
  const [result, setResult] = useState(null)    // hasil validasi sebelum diterapkan

  const isAdmin = role === 'super_admin' || role === 'company_user'

  const rows = useMemo(
    () => batches.filter(b => filterSource === 'all' || b.source === filterSource),
    [batches, filterSource],
  )

  const kpi = useMemo(() => ({
    applied: batches.filter(b => b.status === 'applied').length,
    partial: batches.filter(b => b.status === 'partial').length,
    rejected: batches.filter(b => b.status === 'rejected').length,
    rowsTotal: batches.reduce((s, b) => s + b.rows, 0),
  }), [batches])

  const openImport = (source) => {
    setModal(source)
    setForm({ outlet: OUTLETS[0]?.code || '', period: '2026-08-20', file: '' })
    setResult(null)
  }

  // Simulasi validasi berkas: prototype tidak mem-parsing file sungguhan.
  const validate = () => {
    if (!form.outlet || !form.period || !form.file) return
    const total = 200 + Math.round(form.file.length * 7)
    const rejected = form.file.toLowerCase().includes('error') ? Math.round(total * 0.12) : 0
    const replaces = batches.find(b => b.source === modal && b.outlet === form.outlet && b.period === form.period)
    setResult({ total, rejected, accepted: total - rejected, replaces: replaces?.id || null })
  }

  const apply = () => {
    const status = result.accepted === 0 ? 'rejected' : result.rejected > 0 ? 'partial' : 'applied'
    const next = {
      id: `BATCH-${String(190 + batches.length).padStart(4, '0')}`,
      source: modal, outlet: form.outlet, period: form.period,
      rows: result.accepted, rejected: result.rejected, status,
      at: '2026-08-20 09:15', by: 'Rahmat Hidayat',
    }
    // Idempotent: batch lama untuk kunci yang sama digantikan, bukan ditumpuk.
    setBatches(b => [next, ...b.filter(x => !(x.source === modal && x.outlet === form.outlet && x.period === form.period))])
    setModal(null)
    show(result.replaces
      ? `Batch ${result.replaces} digantikan — ${result.accepted} baris diterapkan.`
      : `${result.accepted} baris diterapkan${result.rejected ? `, ${result.rejected} ditolak` : ''}.`,
      status === 'rejected' ? 'error' : status === 'partial' ? 'warn' : undefined)
  }

  const rollback = (b) => {
    setBatches(list => list.filter(x => x.id !== b.id))
    show(`Batch ${b.id} ditarik kembali — data periode ${b.period} dihapus dari ESTHINK.`, 'warn')
  }

  const src = modal ? SOURCES[modal] : null

  return (
    <EsthinkPage
      title="Import Data (POS & KDS)"
      subtitle="ESTHINK mengonsumsi berkas, bukan terhubung langsung ke sistem POS/KDS tenant"
      actions={isAdmin && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-sm-outline" onClick={() => openImport('kds')}><Upload size={13}/> Import KDS</button>
          <button className="btn-sm" onClick={() => openImport('pos')}><Upload size={13}/> Import POS</button>
        </div>
      )}>

      <div style={{ marginBottom: 14 }}>
        <InlineNotice tone="info">
          <b>Tanpa integrasi langsung.</b> Tenant mengekspor data dari sistem POS/KDS miliknya, lalu mengunggahnya
          ke sini per outlet per hari. ESTHINK tidak menyimpan kredensial dan tidak mengakses sistem kasir maupun
          dapur. Satu batch dikunci oleh kombinasi <b>sumber + outlet + periode</b> — unggah ulang periode yang sama
          akan <b>menggantikan</b> batch sebelumnya, bukan menambah duplikat.
        </InlineNotice>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 16 }}>
        <KpiCard label="Batch diterapkan" value={kpi.applied} tone="up" icon={CheckCircle2}/>
        <KpiCard label="Sebagian ditolak" value={kpi.partial} tone="warn" icon={AlertTriangle}/>
        <KpiCard label="Batch ditolak" value={kpi.rejected} tone="down" icon={XCircle}/>
        <KpiCard label="Total baris masuk" value={kpi.rowsTotal.toLocaleString('id-ID')} tone="cyan" icon={FileSpreadsheet}/>
      </div>

      {/* Spesifikasi berkas */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {Object.values(SOURCES).map(s => (
          <SectionCard key={s.id} title={s.label} sub={`${s.hint} · Template ${s.version}, ${s.columns.length} kolom`}
            actions={<button className="btn-sm-ghost" onClick={() => show(`Template ${s.version} diunduh (sheet ${s.id.toUpperCase()} + Petunjuk, contoh 1 baris).`)}>
              <Download size={12}/> Template
            </button>}>
            <table className="table dtable" style={{ background: 'transparent' }}>
              <thead><tr><th>Kolom</th><th style={{ width: 80 }}>Wajib</th><th>Keterangan</th></tr></thead>
              <tbody>
                {s.columns.map(c => (
                  <tr key={c.key}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-100)' }}>{c.label}</td>
                    <td>{REQ_BADGE[c.req] || <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>opsional</span>}</td>
                    <td style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{c.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>
        ))}
      </div>

      {/* Riwayat batch */}
      <SectionCard title="Riwayat Import" sub="Setiap batch dapat ditarik kembali (rollback) bila datanya keliru" pad={false}
        actions={
          <select aria-label="Filter sumber" value={filterSource} onChange={e => setFilterSource(e.target.value)} className="select" style={{ width: 190, padding: '5px 10px', cursor: 'pointer' }}>
            <option value="all">Semua sumber</option>
            <option value="pos">POS</option>
            <option value="kds">KDS</option>
          </select>
        }>
        <table className="table dtable">
          <thead>
            <tr>
              <th style={{ width: 28 }}></th>
              <th>Batch</th><th>Sumber</th><th>Outlet</th><th>Periode</th>
              <th>Baris</th><th>Status</th><th>Diunggah</th><th>Aksi</th>
            </tr>
          </thead>
          {loading && <TableSkeleton cols={9} rows={4}/>}
          {ready && (
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={9} style={{ padding: 0 }}>
                  <EmptyState icon={FileSpreadsheet} title="Belum ada batch" hint="Unggah berkas POS atau KDS untuk mulai mengisi data ESTHINK."/>
                </td></tr>
              )}
              {rows.map(b => {
                const meta = STATUS_META[b.status]
                const Icon = meta.icon
                const open = expanded === b.id
                return [
                  <tr key={b.id}>
                    <td>
                      <button className="btn-sm-ghost" aria-label={open ? 'Tutup detail' : 'Lihat detail batch'}
                        onClick={() => setExpanded(open ? null : b.id)} style={{ padding: '2px 4px' }}>
                        {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                      </button>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-300)' }}>{b.id}</td>
                    <td><span className="tag" style={{ fontSize: 9.5 }}>{b.source.toUpperCase()}</span></td>
                    <td style={{ fontSize: 12, color: 'var(--text-100)' }}>{outletName(b.outlet)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{b.period}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                      {b.rows.toLocaleString('id-ID')}
                      {b.rejected > 0 && <span style={{ color: 'var(--down)' }}> · {b.rejected} ditolak</span>}
                    </td>
                    <td><span className={`badge ${meta.badge}`}><Icon size={10}/> {meta.label}</span></td>
                    <td style={{ fontSize: 11, color: 'var(--text-300)' }}>
                      <div style={{ fontFamily: 'var(--font-mono)' }}>{b.at}</div>
                      <div>{b.by}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        {b.rejected > 0 && (
                          <button className="btn-sm-ghost" title="Unduh baris yang ditolak" style={{ padding: '3px 8px' }}
                            onClick={() => show(`${b.rejected} baris ditolak dari ${b.id} diunduh sebagai CSV.`)}>
                            <Download size={12}/>
                          </button>
                        )}
                        <button className="btn-sm-ghost" title="Tarik kembali batch ini" disabled={!isAdmin}
                          style={{ padding: '3px 8px', color: 'var(--down)' }} onClick={() => rollback(b)}>
                          <Trash2 size={12}/>
                        </button>
                      </div>
                    </td>
                  </tr>,
                  open && (
                    <tr key={`${b.id}-d`}>
                      <td colSpan={9} style={{ background: 'var(--bg-overlay)', padding: '12px 16px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, fontSize: 11.5 }}>
                          <Meta label="Kunci idempotensi" value={`${b.source}·${b.outlet}·${b.period}`} mono/>
                          <Meta label="Baris diterima" value={b.rows.toLocaleString('id-ID')} mono/>
                          <Meta label="Baris ditolak" value={b.rejected ? b.rejected.toLocaleString('id-ID') : '—'} mono/>
                          <Meta label="Diunggah oleh" value={b.by}/>
                        </div>
                        {b.rejected > 0 && (
                          <div style={{ marginTop: 10 }}>
                            <InlineNotice tone="warn">
                              {b.rejected} baris ditolak — penyebab tersering: <b>order_mode</b> atau <b>status</b> di luar
                              daftar nilai, timestamp tanpa zona waktu, <b>net_amount</b> tidak sama dengan gross − discount,
                              atau kode outlet/service point tidak terdaftar. Unduh berkas penolakan, perbaiki, lalu unggah
                              ulang periode yang sama.
                            </InlineNotice>
                          </div>
                        )}
                        {b.status === 'rejected' && (
                          <div style={{ marginTop: 10 }}>
                            <InlineNotice tone="down">
                              Seluruh baris ditolak — tidak ada data periode ini di ESTHINK. KPI outlet terkait
                              ditandai <b>PARTIAL</b> sampai batch valid diunggah.
                            </InlineNotice>
                          </div>
                        )}
                      </td>
                    </tr>
                  ),
                ]
              })}
            </tbody>
          )}
        </table>
      </SectionCard>

      <div style={{ marginTop: 12, fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.7 }}>
        <Clock size={12} style={{ verticalAlign: -2, marginRight: 5 }}/>
        Data yang belum diunggah membuat KPI outlet terkait ditandai <b>PARTIAL</b>, bukan dihitung sebagai nol —
        supaya angka rendah karena data belum masuk tidak terbaca sebagai penurunan performa.
      </div>

      {/* Modal import */}
      <Modal open={!!modal} onClose={() => setModal(null)} width={620}
        title={src ? `Import ${src.label}` : ''}
        sub="Unggah berkas .csv atau .xlsx hasil ekspor dari sistem tenant"
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModal(null)}>Batal</button>
          {!result
            ? <button className="btn-sm" disabled={!form.outlet || !form.period || !form.file} onClick={validate}>
                Validasi Berkas
              </button>
            : <button className="btn-sm" disabled={result.accepted === 0} onClick={apply}>
                <CheckCircle2 size={13}/> Terapkan {result.accepted.toLocaleString('id-ID')} baris
              </button>}
        </>}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Field label="Outlet" required>
            <select value={form.outlet} onChange={e => { setForm(f => ({ ...f, outlet: e.target.value })); setResult(null) }} className="select" style={{ cursor: 'pointer' }}>
              {OUTLETS.map(o => <option key={o.id} value={o.code}>{o.name}</option>)}
            </select>
          </Field>
          <Field label="Periode (tanggal data)" required>
            <input type="date" value={form.period} onChange={e => { setForm(f => ({ ...f, period: e.target.value })); setResult(null) }} className="input" />
          </Field>
        </div>

        <Field label="Berkas" required hint="Prototype: ketik nama berkas untuk mensimulasikan unggahan. Sisipkan kata 'error' untuk melihat penanganan baris tertolak.">
          <input placeholder={`mis. ${modal === 'kds' ? 'KDS' : 'POS'}-fnb-2026-08-20-v1.xlsx`} value={form.file}
            onChange={e => { setForm(f => ({ ...f, file: e.target.value })); setResult(null) }} className="input" />
        </Field>

        {!result && src && (
          <InlineNotice tone="info">
            Kolom wajib: {src.columns.filter(c => c.req === true).map(c => c.label).join(', ')}.
            {modal === 'kds' && ' Isi minimal satu dari pickup_ts, ready_ts, atau service_complete_ts.'}{' '}
            Satu berkas hanya untuk <b>satu outlet dan satu tanggal</b> sesuai pilihan di atas. Baris yang tidak
            memenuhi akan ditolak dan dapat diunduh untuk diperbaiki.
          </InlineNotice>
        )}

        {result && (
          <div style={{ marginTop: 4 }}>
            {result.replaces && (
              <div style={{ marginBottom: 10 }}>
                <InlineNotice tone="warn">
                  Periode ini sudah pernah diunggah pada batch <b>{result.replaces}</b>. Melanjutkan akan
                  <b> menggantikan</b> batch tersebut, bukan menambah data baru.
                </InlineNotice>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
              <Meta label="Baris terbaca" value={result.total.toLocaleString('id-ID')} mono/>
              <Meta label="Valid" value={result.accepted.toLocaleString('id-ID')} mono color="var(--up)"/>
              <Meta label="Ditolak" value={result.rejected ? result.rejected.toLocaleString('id-ID') : '—'} mono color={result.rejected ? 'var(--down)' : undefined}/>
            </div>
            {result.rejected > 0 && (
              <div style={{ marginTop: 10 }}>
                <InlineNotice tone="warn">
                  {result.rejected} baris tidak lolos validasi.{' '}
                  <b style={{ cursor: 'pointer', textDecoration: 'underline' }} onClick={() => show('Berkas baris tertolak diunduh.')}>
                    Unduh baris tertolak
                  </b>{' '}— perbaiki lalu unggah ulang periode yang sama.
                </InlineNotice>
              </div>
            )}
            {result.accepted === 0 && (
              <div style={{ marginTop: 10 }}>
                <InlineNotice tone="down">Tidak ada baris valid — berkas tidak dapat diterapkan.</InlineNotice>
              </div>
            )}
          </div>
        )}
      </Modal>

      {node}
    </EsthinkPage>
  )
}

function Meta({ label, value, mono, color }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: color || 'var(--text-100)', fontFamily: mono ? 'var(--font-mono)' : undefined }}>{value}</div>
    </div>
  )
}
