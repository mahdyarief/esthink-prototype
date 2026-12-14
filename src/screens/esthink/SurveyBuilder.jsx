import { useState } from 'react'
import { Star, QrCode, Copy, Plus, Trash2, Eye, ClipboardList } from 'lucide-react'
import {
  EsthinkPage, SectionCard, Field, Modal, Toggle, InlineNotice, useToast,
  useMockLoad, EmptyState, ErrorState,
} from './_shared'
import { CSAT_SURVEYS, OUTLETS, zonesForOutlet, servicePointsForOutlet } from '../../lib/esthinkData'
import { onActivateKey } from '../../lib/a11y'

const QUESTION_TYPES = { rating: 'Rating', wait: 'Waktu Tunggu', comment: 'Komentar' }
// Kategori menentukan komponen jawaban di form pelanggan (bukan sekadar label).
const ANSWER_HINT = { rating: 'bintang 1–5 · wajib', wait: 'pilihan durasi (< 2 s.d. > 10 menit)', comment: 'teks bebas, maks 500 karakter' }
const ratingHint = scale => (/1–10/.test(scale || '') ? 'angka 1–10, dikonversi ke 1–5 · wajib'
  : /thumbs/i.test(scale || '') ? '👍 / 👎 (dicatat 5 / 1) · wajib' : ANSWER_HINT.rating)
const DEFAULT_Q = { rating: 'Seberapa puas Anda dengan layanan hari ini?', wait: 'Berapa lama Anda menunggu?', comment: 'Ada saran untuk kami?' }
const TYPE_ORDER = ['rating', 'wait', 'comment']
const SCALES = ['1–5 ⭐', '1–10', 'Thumbs 👍/👎']
const EXTERNAL_TOOLS = ['Google Forms', 'Typeform', 'SurveyMonkey', 'Lainnya']
const INTEGRATION_METHODS = ['API', 'Webhook', 'CSV Upload']

// Periode aktif: data lama menyimpan string "2026-06-01 → aktif" — tanggal mulainya diambil dari sana.
// Mulai kosong = mulai saat dipublikasikan; berakhir kosong = berjalan terus.
const today = () => new Date().toISOString().slice(0, 10)
const periodOf = s => ({ from: s.activeFrom ?? (s.active?.match(/\d{4}-\d{2}-\d{2}/)?.[0] || ''), to: s.activeTo ?? '' })
const overlaps = (a, b) => {
  const [af, at] = [a.from || today(), a.to || '9999-12-31']
  const [bf, bt] = [b.from || today(), b.to || '9999-12-31']
  return af <= bt && bf <= at
}
const fmtDate = d => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

// Deterministic pseudo-random 8x8 fill so the "QR" stays stable per survey.
function qrCells(seed) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  const out = []
  for (let i = 0; i < 64; i++) { h = (h * 1103515245 + 12345) >>> 0; out.push(((h >> 17) & 1) === 0) }
  return out
}

export default function SurveyBuilder({ onNavigate, navParams }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  // Kembali dari Preview Form membawa survei yang sedang diedit agar perubahan tidak hilang.
  const back = navParams?.survey
  const [surveys, setSurveys] = useState(() => {
    if (!back) return CSAT_SURVEYS
    return CSAT_SURVEYS.some(s => s.id === back.id) ? CSAT_SURVEYS.map(s => (s.id === back.id ? back : s)) : [back, ...CSAT_SURVEYS]
  })
  const [selectedId, setSelectedId] = useState(back?.id ?? CSAT_SURVEYS[0]?.id ?? null)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ name: '', source: 'native', outletId: 'OUT-01' })
  const [nameErr, setNameErr] = useState('')
  const { show, node } = useToast()

  const sel = surveys.find(s => s.id === selectedId) || null
  const patch = p => setSurveys(list => list.map(s => (s.id === selectedId ? { ...s, ...p } : s)))
  const selectSurvey = id => setSelectedId(cur => (cur === id ? null : id))

  // 1 outlet = 1 survei aktif: periode tidak boleh beririsan dengan survei lain di outlet yang sama.
  const period = sel ? periodOf(sel) : null
  const periodErr = period?.from && period?.to && period.to < period.from ? 'Tanggal berakhir tidak boleh sebelum tanggal mulai' : ''
  const clash = sel && !periodErr
    ? surveys.find(s => s.id !== sel.id && s.outletId === sel.outletId && overlaps(periodOf(s), period)) : null

  // Maks 1 pertanyaan per kategori; Rating wajib dan selalu di urutan pertama (EXP-B05/B06).
  const usedTypes = new Set((sel?.questions || []).map(q => q.type))
  const allUsed = TYPE_ORDER.every(t => usedTypes.has(t))
  const addQuestion = () => {
    const type = TYPE_ORDER.find(t => !usedTypes.has(t))
    if (!type) return
    const q = { q: DEFAULT_Q[type], type }
    patch({ questions: type === 'rating' ? [q, ...(sel.questions || [])] : [...(sel.questions || []), q] })
  }
  const setSource = v => patch({
    source: v,
    questions: v === 'native' && !(sel.questions || []).some(q => q.type === 'rating')
      ? [{ q: DEFAULT_Q.rating, type: 'rating' }, ...(sel.questions || [])] : sel.questions,
  })
  const removeQuestion = i => patch({ questions: sel.questions.filter((_, idx) => idx !== i) })
  const updateQuestion = (i, p) => patch({ questions: sel.questions.map((q, idx) => (idx === i ? { ...q, ...p } : q)) })

  const createNew = () => { setForm({ name: '', source: 'native', outletId: 'OUT-01' }); setNameErr(''); setModalOpen(true) }
  const saveNew = () => {
    if (!form.name.trim()) { setNameErr('Nama survey wajib diisi'); return }
    const id = `CS-${Math.floor(100 + Math.random() * 900)}`
    // FR-G01: native survey harus punya minimal 1 pertanyaan — diseed otomatis, dapat diedit di question builder.
    const created = {
      id, name: form.name.trim(), source: form.source, scale: '1–5 ⭐', outletId: form.outletId,
      zone: '—', sp: '—', activeFrom: '', activeTo: '', responses: 0, avg: 0,
      qr: `esthink.app/s/${id.toLowerCase()}`, waitAnchor: false,
      questions: form.source === 'native' ? [{ q: 'Seberapa puas Anda dengan layanan hari ini?', type: 'rating' }] : [],
      externalTool: form.source === 'external' ? 'Google Forms' : undefined,
      integrationMethod: form.source === 'external' ? 'API' : undefined,
    }
    setSurveys(list => [created, ...list])
    setSelectedId(id)
    setModalOpen(false)
    show('Survey berhasil dibuat')
  }
  const copyUrl = () => { show(`URL disalin: ${sel.qr}`) }

  return (
    <EsthinkPage title="CSAT — Survey Builder" subtitle="Susun survei, pilih sumber native/eksternal, dan buat QR/kiosk URL"
      actions={<button className="btn-sm" onClick={createNew}><Plus size={13}/> Buat Survey</button>}>

      <div className="g12">
        <SectionCard title="Daftar Survey" sub={`${surveys.length} survey`} pad={false}>
          {loading && <div style={{ height: 220 }}/>}
          {error && <ErrorState onRetry={reload}/>}
          {ready && surveys.map(s => {
            const outlet = OUTLETS.find(o => o.id === s.outletId)
            return (
              <div key={s.id} role="button" tabIndex={0} aria-pressed={selectedId === s.id}
                onClick={() => selectSurvey(s.id)} onKeyDown={onActivateKey(() => selectSurvey(s.id))}
                style={{ padding: '11px 16px', cursor: 'pointer', borderBottom: '1px solid var(--border-dim)',
                  background: selectedId === s.id ? 'var(--cyan-dim)' : 'transparent' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-100)' }}>{s.name}</span>
                  <span className={`badge ${s.source === 'native' ? 'badge-cyan' : 'badge-info'}`}>{s.source === 'native' ? 'Native' : 'External'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-300)' }}>
                  <span>{outlet?.name ?? '—'}</span>
                  <span style={{ display: 'flex', gap: 10 }}>
                    <span>{s.responses} resp</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}><Star size={10} style={{ color: 'var(--warn)' }}/>{s.avg || '—'}</span>
                  </span>
                </div>
              </div>
            )
          })}
        </SectionCard>

        <div>
          {!sel ? (
            <div className="card">
              <EmptyState icon={ClipboardList} title="Belum ada survey dipilih" hint="Pilih survey dari daftar di sebelah kiri, atau buat survey baru."
                action={<button className="btn-sm" onClick={createNew}><Plus size={13}/> Buat Survey</button>}/>
            </div>
          ) : (
            <>
              <SectionCard title={sel.name} sub={`${sel.id} · ${sel.scale}`} style={{ marginBottom: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
                  <Field label="Nama Survey" required span={2}>
                    <input className="input" value={sel.name} onChange={e => patch({ name: e.target.value })}/>
                  </Field>
                  <Field label="Outlet" span={2}>
                    <select className="select" value={sel.outletId} onChange={e => patch({ outletId: e.target.value, zone: '—', sp: '—' })}>
                      {OUTLETS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Zona" span={1}>
                    <select className="select" value={sel.zone} onChange={e => patch({ zone: e.target.value })}>
                      <option value="—">—</option>
                      {zonesForOutlet(sel.outletId).map(z => <option key={z.id} value={z.name}>{z.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Service Point" span={1}>
                    <select className="select" value={sel.sp} onChange={e => patch({ sp: e.target.value })}>
                      <option value="—">—</option>
                      {servicePointsForOutlet(sel.outletId).map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Mulai Aktif" span={1} hint="Kosongkan = mulai saat dipublikasikan">
                    <input type="date" className="input" value={period.from} onChange={e => patch({ activeFrom: e.target.value })}/>
                  </Field>
                  <Field label="Berakhir Aktif" span={1} hint="Kosongkan = berjalan terus" error={periodErr}>
                    <input type="date" className="input" value={period.to} min={period.from || undefined} onChange={e => patch({ activeTo: e.target.value })}/>
                  </Field>
                </div>
                {clash && (
                  <div style={{ marginBottom: 6 }}>
                    <InlineNotice tone="warn">
                      Periode ini beririsan dengan <b>{clash.name}</b> di outlet yang sama
                      ({fmtDate(periodOf(clash).from) || 'saat dipublikasikan'} – {fmtDate(periodOf(clash).to) || 'tanpa tanggal akhir'}).
                      Satu outlet hanya boleh punya satu survei aktif; atur tanggal agar tidak beririsan sebelum dipublikasikan.
                    </InlineNotice>
                  </div>
                )}

                <div className="sect-lbl" style={{ margin: '14px 0 8px' }}>Sumber Survey (FR-G09)</div>
                <div style={{ display: 'flex', gap: 18, marginBottom: 10, flexWrap: 'wrap' }}>
                  {[['native', 'ESTHINK Native Form (QR/kiosk)'], ['external', 'Integrasi tool eksternal']].map(([v, l]) => (
                    <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: 'var(--text-200)', cursor: 'pointer' }}>
                      <input type="radio" className="input" name="source" checked={sel.source === v} onChange={() => setSource(v)}
                        style={{ width: 15, height: 15, accentColor: 'var(--cyan)' }}/>
                      {l}
                    </label>
                  ))}
                </div>
                <div style={{ marginBottom: 16 }}>
                  <InlineNotice tone="info">
                    Hanya satu sumber CSAT aktif per outlet/zona/service point untuk mencegah double counting; perubahan sumber tercatat di audit log.
                  </InlineNotice>
                </div>

                {sel.source === 'native' ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div className="sect-lbl">Pertanyaan</div>
                      <button className="btn-sm-outline" onClick={addQuestion} disabled={allUsed}
                        title={allUsed ? 'Maksimal 1 pertanyaan per kategori' : undefined}><Plus size={12}/> Tambah Pertanyaan</button>
                    </div>
                    {(sel.questions || []).length === 0 && (
                      <EmptyState title="Belum ada pertanyaan" hint="Survey native membutuhkan 1 pertanyaan Rating sebelum dapat dipublikasikan."/>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 8 }}>
                      {(sel.questions || []).map((q, i) => {
                        const locked = q.type === 'rating'
                        return (
                          <div key={i}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input className="input" style={{ flex: 1 }} value={q.q} onChange={e => updateQuestion(i, { q: e.target.value })}/>
                              <select className="select" style={{ width: 190 }} value={q.type} disabled={locked}
                                title={locked ? 'Rating wajib dan tidak bisa diganti kategorinya' : undefined}
                                onChange={e => updateQuestion(i, { type: e.target.value })}>
                                {Object.entries(QUESTION_TYPES).map(([k, l]) => {
                                  const taken = k !== q.type && usedTypes.has(k)
                                  return <option key={k} value={k} disabled={taken}>{l}{taken ? ' (sudah dipakai)' : ''}</option>
                                })}
                              </select>
                              {locked
                                ? <span style={{ width: 34 }} aria-hidden="true"/>
                                : <button className="btn-sm-ghost" aria-label="Hapus pertanyaan" onClick={() => removeQuestion(i)}><Trash2 size={13}/></button>}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 4, paddingLeft: 2 }}>
                              Jawaban: {q.type === 'rating' ? ratingHint(sel.scale) : ANSWER_HINT[q.type]}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginBottom: 14 }}>
                      Maksimal 1 pertanyaan per kategori · Rating wajib dan selalu di urutan pertama.
                    </div>
                    <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <Toggle checked={!!sel.waitAnchor} onChange={v => patch({ waitAnchor: v })} label="Anchor waktu mulai menunggu (FR-G04)"/>
                        <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 4, lineHeight: 1.5 }}>
                          {sel.waitAnchor
                            ? <>Form menambah pertanyaan opsional <b>"Kapan Anda mulai antre?"</b> setelah Rating. Jamnya dipakai untuk mencocokkan rating dengan data antrean; bila dilewati, sistem memakai jam kirim.{usedTypes.has('wait') && <> Berbeda dengan pertanyaan Waktu Tunggu (berapa lama menunggu).</>}</>
                            : <>Aktifkan bila service point ini punya data antrean (sensor/kamera antrean).</>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>Skala</span>
                        <select className="select" style={{ width: 150 }} value={sel.scale} onChange={e => patch({ scale: e.target.value })}>
                          {SCALES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
                      <Field label="Tool Eksternal" span={1}>
                        <select className="select" value={sel.externalTool || 'Google Forms'} onChange={e => patch({ externalTool: e.target.value })}>
                          {EXTERNAL_TOOLS.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </Field>
                      <Field label="Metode Integrasi" span={1}>
                        <select className="select" value={sel.integrationMethod || 'API'} onChange={e => patch({ integrationMethod: e.target.value })}>
                          {INTEGRATION_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                        </select>
                      </Field>
                    </div>
                    <InlineNotice tone="warn">
                      Konfigurasi akses publik (link/embed) pada tool eksternal menjadi tanggung jawab pelanggan — ESTHINK hanya menarik hasil respons via integrasi ini.
                    </InlineNotice>
                  </>
                )}
              </SectionCard>

              <SectionCard title="QR / Kiosk URL" sub="FR-G02 — untuk ditempel di service point atau ditampilkan di kiosk">
                <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
                  <svg width={128} height={128} viewBox="0 0 128 128" style={{ background: '#fff', borderRadius: 6, flexShrink: 0, border: '1px solid var(--border-base)' }}>
                    {qrCells(sel.qr).map((on, i) => on && <rect key={i} x={(i % 8) * 16} y={Math.floor(i / 8) * 16} width={16} height={16} fill="#111827"/>)}
                  </svg>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <QrCode size={13} style={{ color: 'var(--cyan)' }}/>
                      <span style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', color: 'var(--text-100)' }}>{sel.qr}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-300)', marginBottom: 14 }}>
                      Setiap scan/akses membawa konteks outlet · zona · service point sesuai konfigurasi survey ini.
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn-sm" onClick={() => onNavigate?.('esthink-csat-form', { survey: sel })}><Eye size={13}/> Preview Form</button>
                      <button className="btn-sm-outline" onClick={copyUrl}><Copy size={13}/> Salin URL</button>
                    </div>
                  </div>
                </div>
              </SectionCard>
            </>
          )}
        </div>
      </div>

      <Modal open={modalOpen} title="Buat Survey Baru" sub="Konfigurasi detail dapat dilengkapi setelah survey dibuat" onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModalOpen(false)}>Batal</button>
          <button className="btn-sm" onClick={saveNew}>Simpan</button>
        </>}>
        <Field label="Nama Survey" required error={nameErr}>
          <input className="input" placeholder="cth. Kepuasan Checkout — Flagship" value={form.name}
            onChange={e => { setForm({ ...form, name: e.target.value }); if (nameErr) setNameErr('') }}/>
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
          <Field label="Sumber" span={1}>
            <select className="select" value={form.source} onChange={e => setForm({ ...form, source: e.target.value })}>
              <option value="native">ESTHINK Native Form</option>
              <option value="external">Integrasi Eksternal</option>
            </select>
          </Field>
          <Field label="Outlet" span={1}>
            <select className="select" value={form.outletId} onChange={e => setForm({ ...form, outletId: e.target.value })}>
              {OUTLETS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
        </div>
      </Modal>
      {node}
    </EsthinkPage>
  )
}
