import { useState } from 'react'
import { Star, CheckCircle2, ArrowLeft, Clock, Hourglass, Store, ThumbsUp, ThumbsDown } from 'lucide-react'
import { BrandPill } from './_shared'
import { CSAT_SURVEYS, outletById } from '../../lib/esthinkData'

// Standalone PUBLIC respondent form (FR-G02/G04/G11): no login, mobile-first,
// opened via QR / kiosk URL. Rendered full-screen by App.jsx (like the NOC route).
// Isi form mengikuti konfigurasi survei: urutan Rating → anchor → Waktu Tunggu → Komentar.
const WAIT_OPTIONS = ['< 2 menit', '2–5 menit', '5–10 menit', '> 10 menit']
const ANCHOR_OPTIONS = ['Baru saja', '5–15 mnt lalu', '15–30 mnt lalu', '> 30 mnt lalu']
const COMMENT_MAX = 500

function ChipGroup({ options, value, onChange }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:18 }}>
      {options.map(o => (
        <button key={o} onClick={() => onChange(value === o ? '' : o)} aria-pressed={value === o} style={{
          padding:'9px', borderRadius:10, fontSize:12.5, cursor:'pointer',
          border:`1.5px solid ${value === o ? 'var(--cyan)' : 'var(--border-base)'}`,
          background: value === o ? 'var(--cyan-dim)' : '#fff', color: value === o ? 'var(--cyan)' : 'var(--text-200)', fontWeight: value === o ? 600 : 400,
        }}>{o}</button>
      ))}
    </div>
  )
}

// Skala 1–10 dan Thumbs dinormalisasi ke 1–5 agar CSAT antar outlet sebanding (EXP-B08).
const scaleKindOf = scale => (/1–10/.test(scale || '') ? 'ten' : /thumbs/i.test(scale || '') ? 'thumbs' : 'stars')
const toFive = (kind, r) => (kind === 'ten' ? Math.round((1 + (r - 1) * 4 / 9) * 10) / 10 : r)

const LABEL = { display:'flex', alignItems:'center', gap:6, fontSize:12, color:'var(--text-300)', marginBottom:8 }
// Judul pertanyaan dari Builder bisa sudah memuat "(opsional)" — jangan ditulis dua kali.
const Optional = ({ text }) => /opsional/i.test(text) ? null : <span style={{ fontSize:11 }}>(opsional)</span>

export default function CsatPublic({ survey = CSAT_SURVEYS[0], onExit }) {
  const qOf = type => (survey.questions || []).find(q => q.type === type)
  const ratingQ = qOf('rating'), waitQ = qOf('wait'), commentQ = qOf('comment')
  const scaleKind = scaleKindOf(survey.scale)
  const place = [outletById(survey.outletId)?.name, survey.sp !== '—' ? survey.sp : survey.zone].filter(Boolean).join(' · ')

  const [openedAt, setOpenedAt] = useState(() => new Date())
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [anchor, setAnchor] = useState('')
  const [wait, setWait] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(null)
  const [busy, setBusy] = useState(false)

  const pickRating = n => { setRating(n); setError('') }
  const ratingText = scaleKind === 'ten' ? `nilai ${rating}/10` : scaleKind === 'thumbs' ? (rating === 5 ? 'puas' : 'tidak puas') : `${rating} bintang`

  const submit = () => {
    if (rating === 0) { setError('Mohon pilih rating terlebih dahulu.'); return }
    setError(''); setBusy(true)
    // Payload yang dikirim FE; waitStartedAt dihitung BE dari openedAt − menit chip.
    const payload = {
      surveyId: survey.id,
      openedAt: openedAt.toISOString(),
      submittedAt: new Date().toISOString(),
      scale: survey.scale,
      rating,
      rating5: toFive(scaleKind, rating),
      ...(survey.waitAnchor && { waitStartChip: anchor || null }),
      ...(waitQ && { waitBucket: wait || null }),
      ...(commentQ && { comment: comment.trim() || null }),
    }
    setTimeout(() => { setBusy(false); setSubmitted(payload) }, 800)
  }
  const reset = () => { setRating(0); setAnchor(''); setWait(''); setComment(''); setSubmitted(null); setOpenedAt(new Date()) }

  return (
    <div className="esthink-theme" style={{
      position:'fixed', inset:0, zIndex:200, overflow:'auto',
      background:'linear-gradient(160deg,#F5F3FF 0%,#EEF2FF 60%,#F8FAFC 100%)',
      display:'flex', flexDirection:'column', alignItems:'center', padding:'24px 16px',
    }}>
      {/* Kiosk chrome — preview exit only (a real respondent never sees this) */}
      <button onClick={() => onExit?.(survey)} className="btn-sm-outline" style={{ position:'absolute', top:16, left:16, background:'#fff' }}>
        <ArrowLeft size={13}/> Keluar Preview
      </button>

      <div style={{ width:'100%', maxWidth:440, marginTop:24 }}>
        {/* Brand header */}
        <div style={{ textAlign:'center', marginBottom:20 }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:8, marginBottom:12 }}>
            <BrandPill size={11}/>
          </div>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:7, color:'var(--text-300)', fontSize:12.5 }}>
            <Store size={14}/> {place}
          </div>
        </div>

        <div style={{ background:'#fff', borderRadius:16, boxShadow:'0 12px 40px rgba(88,33,182,.12)', border:'1px solid var(--border-base)', padding:'28px 24px' }}>
          {!submitted ? (
            <>
              <h1 style={{ fontFamily:'var(--font-display)', fontSize:20, fontWeight:700, color:'var(--text-100)', textAlign:'center', marginBottom:6, lineHeight:1.3 }}>
                {ratingQ?.q || 'Bagaimana pengalaman Anda hari ini?'}
              </h1>
              <p style={{ fontSize:12.5, color:'var(--text-300)', textAlign:'center', marginBottom:22 }}>
                Masukan Anda anonim & membantu kami meningkatkan layanan.
              </p>

              {/* Rating — bentuknya mengikuti Skala survei (EXP-B08) */}
              {scaleKind === 'stars' && (
                <div style={{ display:'flex', justifyContent:'center', gap:8, marginBottom:6 }}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} onClick={() => pickRating(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
                      aria-label={`Beri ${n} bintang`}
                      style={{ background:'transparent', border:'none', cursor:'pointer', padding:4, lineHeight:0 }}>
                      <Star size={40} style={{ color: (hover || rating) >= n ? '#F59E0B' : 'var(--border-bright)', fill: (hover || rating) >= n ? '#F59E0B' : 'transparent', transition:'all .12s' }}/>
                    </button>
                  ))}
                </div>
              )}
              {scaleKind === 'ten' && (
                <>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(10, 1fr)', gap:4, marginBottom:4 }}>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                      <button key={n} onClick={() => pickRating(n)} aria-label={`Beri nilai ${n} dari 10`} aria-pressed={rating === n} style={{
                        padding:'9px 0', borderRadius:8, fontSize:13, cursor:'pointer', fontFamily:'var(--font-mono)',
                        border:`1.5px solid ${rating === n ? 'var(--cyan)' : 'var(--border-base)'}`,
                        background: rating === n ? 'var(--cyan)' : '#fff', color: rating === n ? '#fff' : 'var(--text-200)', fontWeight:600,
                      }}>{n}</button>
                    ))}
                  </div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:10.5, color:'var(--text-300)', marginBottom:6 }}>
                    <span>Sangat tidak puas</span><span>Sangat puas</span>
                  </div>
                </>
              )}
              {scaleKind === 'thumbs' && (
                <div style={{ display:'flex', justifyContent:'center', gap:14, marginBottom:6 }}>
                  {[[5, ThumbsUp, 'Puas'], [1, ThumbsDown, 'Tidak puas']].map(([n, Icon, label]) => (
                    <button key={n} onClick={() => pickRating(n)} aria-pressed={rating === n} style={{
                      display:'flex', flexDirection:'column', alignItems:'center', gap:6, width:110, padding:'14px 0', borderRadius:12, cursor:'pointer',
                      border:`1.5px solid ${rating === n ? 'var(--cyan)' : 'var(--border-base)'}`,
                      background: rating === n ? 'var(--cyan-dim)' : '#fff', color: rating === n ? 'var(--cyan)' : 'var(--text-200)', fontSize:12.5, fontWeight:600,
                    }}><Icon size={30}/>{label}</button>
                  ))}
                </div>
              )}
              <div style={{ textAlign:'center', height:18, fontSize:12.5, color:'var(--cyan)', fontWeight:600, marginBottom:18 }}>
                {scaleKind === 'stars' && ['','Sangat kurang','Kurang','Cukup','Baik','Sangat baik'][hover || rating]}
                {scaleKind === 'ten' && rating > 0 && `${rating} / 10`}
              </div>

              {error && (
                <div role="alert" style={{ display:'flex', alignItems:'center', gap:6, justifyContent:'center', color:'var(--down)', fontSize:12, marginBottom:14, background:'var(--down-dim)', padding:'8px', borderRadius:8 }}>
                  {error}
                </div>
              )}

              {/* Anchor waktu mulai menunggu (FR-G04) — muncul bila toggle anchor ON */}
              {survey.waitAnchor && (
                <>
                  <div style={LABEL}><Clock size={13}/> Kapan Anda mulai antre? <span style={{ fontSize:11 }}>(opsional)</span></div>
                  <ChipGroup options={ANCHOR_OPTIONS} value={anchor} onChange={setAnchor}/>
                </>
              )}

              {/* Pertanyaan kategori Waktu Tunggu — durasi yang dirasakan */}
              {waitQ && (
                <>
                  <div style={LABEL}><Hourglass size={13}/> {waitQ.q} <Optional text={waitQ.q}/></div>
                  <ChipGroup options={WAIT_OPTIONS} value={wait} onChange={setWait}/>
                </>
              )}

              {/* Pertanyaan kategori Komentar */}
              {commentQ && (
                <>
                  <label htmlFor="csat-comment" style={{ display:'block', fontSize:12, color:'var(--text-300)', marginBottom:8 }}>{commentQ.q} <Optional text={commentQ.q}/></label>
                  <textarea id="csat-comment" rows={3} value={comment} onChange={e => setComment(e.target.value)} placeholder="Ceritakan pengalaman Anda…"
                    className="textarea" style={{ resize:'vertical', marginBottom:6 }} maxLength={COMMENT_MAX}/>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', textAlign:'right', marginBottom:18 }}>
                    Jangan sertakan data pribadi. {comment.length}/{COMMENT_MAX}
                  </div>
                </>
              )}

              <button onClick={submit} disabled={busy} className="btn" style={{ width:'100%', justifyContent:'center', padding:'12px', fontSize:14, borderRadius:10 }}>
                {busy ? 'Mengirim…' : 'Kirim Masukan'}
              </button>
            </>
          ) : (
            <div style={{ textAlign:'center', padding:'20px 0' }}>
              <div style={{ width:64, height:64, borderRadius:'50%', background:'var(--up-dim)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px' }}>
                <CheckCircle2 size={34} style={{ color:'#0F766E' }}/>
              </div>
              <h1 style={{ fontFamily:'var(--font-display)', fontSize:20, fontWeight:700, color:'var(--text-100)', marginBottom:8 }}>Terima kasih! 🙏</h1>
              <p style={{ fontSize:13, color:'var(--text-300)', lineHeight:1.6, marginBottom:20 }}>
                Masukan Anda ({ratingText}{wait ? `, tunggu ${wait}` : ''}) telah kami terima dan akan membantu kami melayani lebih baik.
              </p>
              <button onClick={reset} className="btn-sm-outline">Isi lagi</button>
              {/* Hanya di mode preview: payload yang dikirim FE ke BE */}
              <details style={{ marginTop:18, textAlign:'left' }}>
                <summary style={{ fontSize:11.5, color:'var(--text-300)', cursor:'pointer' }}>Data yang dikirim (preview)</summary>
                <pre style={{ fontSize:11, fontFamily:'var(--font-mono)', background:'var(--bg-overlay)', borderRadius:8, padding:10, marginTop:8, overflowX:'auto' }}>
                  {JSON.stringify(submitted, null, 2)}
                </pre>
              </details>
            </div>
          )}
        </div>

        <p style={{ textAlign:'center', fontSize:11, color:'var(--text-300)', marginTop:16 }}>
          Formulir publik tanpa login · Ditenagai ESTHINK · Anonim
        </p>
      </div>
    </div>
  )
}
