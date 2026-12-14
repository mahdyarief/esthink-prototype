import { useState, useRef, useEffect } from 'react'
import { Send, Database, ChevronRight, Brain, User, Zap, Plus, MessageSquare, Trash2,
  Square, Pencil, RotateCcw, WifiOff, AlertTriangle, Ban, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import ChatMarkdown from '../components/ChatMarkdown'
import { DEFAULT_LIMITS, resolveLimit, loadAiUsage, usageKey, todayKey } from '../lib/aiSettings'
import { loadThreads, saveThreads, newThreadId, threadTitle, relTime } from '../lib/aiThreads'
import { answerFor } from '../lib/aiEngine'

// Pengaturan limit dipindah ke menu Settings ▸ Setting AI Limit; layar ini
// hanya membaca limit & mencatat pemakaian.
const estTokens  = (q, a) => Math.ceil(((q?.length || 0) + (a?.length || 0)) / 4)
// ── Mode statis / FAQ (fallback tanpa LLM) ──────────────────────
// Dipakai saat AI Chat/LLM cloud dinonaktifkan, tidak tersedia (air-gapped), atau
// kuota tenant habis. Menu bernomor ala WhatsApp: user ketik/klik angka → sistem
// memberi arahan navigasi ke menu/laporan terkait TANPA memanggil LLM.
const FAQ = [
  { t:'Cari aset yang perlu di-scale up', a:'**3 aset mendekati kapasitas:**\n- **SRV-JKT-APP-01** — RAM 88%, disk 84% (proyeksi penuh ~21 hari)\n- **WAN Link JKT–SBY** — utilisasi 91% (proyeksi penuh ~14 hari)\n- **FW-JKT-02** — CPU 92%\n\n➡️ Rekomendasi: tambah RAM / upgrade link. Detail di menu **Capacity**.' },
  { t:'Cari perangkat yang sedang down / bermasalah', a:'**2 perangkat down:**\n- **DSW-JKT-03** — Jakarta Pusat (down 43m)\n- **DSW-SBY-03** — Surabaya\n\n3 alert kritis aktif. Detail di **Alert Center**.' },
  { t:'Cari sertifikat SSL yang akan kedaluwarsa', a:'**2 sertifikat kritis:**\n- **noc.lintastol.test** — 6 hari lagi\n- **vpn.lintastol.test** — sudah kedaluwarsa (-4 hari)\n\n➡️ Segera perpanjang. Detail di **SSL Certificates**.' },
  { t:'Cari kendaraan idle / BBM rendah', a:'**BBM rendah:** B 1122 JMT (12%), BK 6677 JMT (5%).\n**Idle >30 menit:** D 5566 JMT (Bandung).\n\nDetail di **Live Map**.' },
  { t:'Ringkas kerugian downtime bulan ini', a:'Estimasi kerugian downtime **Mei 2026 ≈ Rp 78 jt** (kritis 6,3 jam × tarif kritikalitas). Proyeksi penalti SLA: Rp 12 jt.\n\nDetail di **Dashboard Finansial**.' },
]
const MENU_TEXT = `**Mode statis / FAQ aktif** — tanpa memanggil LLM (mis. deployment air-gapped atau kuota tenant habis).

Ketik **angka** pilihan Anda:
${FAQ.map((f, i) => `**${i + 1}.** ${f.t}`).join('\n')}
**0.** Kembali ke menu

_Ketik angka pilihan Anda…_`

const staticReply = (q) => {
  const s = q.trim().toLowerCase()
  if (s === '' || s === '0' || s === 'menu' || s === 'kembali') return MENU_TEXT
  const n = parseInt(s, 10)
  if (!Number.isNaN(n) && FAQ[n - 1]) {
    return `**${n}. ${FAQ[n - 1].t}**\n\n${FAQ[n - 1].a}\n\n———\nKetik **angka lain**, atau **0** untuk kembali ke menu.`
  }
  return `⚠️ Pilihan "${q.trim()}" tidak dikenali.\n\n${MENU_TEXT}`
}

// Contoh pertanyaan mengikuti produk yang sedang dibuka — orang bertanya soal
// benda yang ada di layarnya, bukan soal domain yang tidak ia langganan.
const EXAMPLES_ESOPT = [
  'Device mana yang paling sering down minggu ini?',
  'Berapa total kerugian downtime bulan ini dalam rupiah?',
  'Kendaraan mana yang idle lebih dari 2 jam hari ini di Bandung?',
  'Tunjukkan aset dengan utilisasi di bawah 5% selama 30 hari terakhir',
]
const EXAMPLES_ESTHINK = [
  'Outlet mana yang konversinya paling rendah minggu ini?',
  'Jam berapa antrean paling menumpuk di Kelapa Gading Flagship?',
  'Zona mana yang ramai dilewati tapi jarang menghasilkan penjualan?',
  'Bandingkan CSAT Kopi Lumbung Kemang dengan outlet café lain bulan ini',
]

export default function AIChat({ tenantId, tenantName, role, user, product }) {
  const isEsthink = product === 'esthink'
  const EXAMPLES  = isEsthink ? EXAMPLES_ESTHINK : EXAMPLES_ESOPT
  const [msgs, setMsgs] = useState([])
  const [input, setInput] = useState('')
  const [phase, setPhase] = useState('idle')    // idle | thinking | streaming
  const [simOutcome, setSimOutcome] = useState('normal') // kontrol demo: paksa state error berikutnya
  // Kutipan sumber data tampil HANYA setelah ada jawaban asli dari AI —
  // saat chat kosong / hanya error, kartu Supabase disembunyikan (tidak jadi hiasan).
  const [activeCitations, setActiveCitations] = useState([])
  const [settings, setSettings] = useState({ ...DEFAULT_LIMITS, source:'company' })
  const [usage, setUsage] = useState({ hits: 0, tokens: 0 })
  const [threads, setThreads] = useState([])   // riwayat percakapan (thread list)
  const [activeId, setActiveId] = useState(null)
  const [hoverId, setHoverId] = useState(null)
  const [editId, setEditId] = useState(null)   // thread yang sedang di-rename
  const [editText, setEditText] = useState('')
  const [histOpen, setHistOpen] = useState(() => { // panel riwayat expand/collapse (preferensi disimpan)
    try { return localStorage.getItem('atlasone_aichat_histopen') !== '0' } catch { return true }
  })
  const activeIdRef = useRef(null)              // id thread aktif untuk effect sinkronisasi
  const bottomRef = useRef(null)
  const thinkRef = useRef(null)                 // timer fase "berpikir"
  const streamRef = useRef(null)                // timer streaming teks
  const abortRef = useRef(false)                // flag Stop generating
  const busy = phase !== 'idle'

  const who = user?.email || 'anon'

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [msgs])

  // Muat limit efektif (user > grup > company), pemakaian harian & riwayat chat per-user.
  // Ganti tenant/user → reset percakapan aktif dan muat riwayat tenant tsb.
  useEffect(() => {
    const resolved = resolveLimit(tenantId, { email: user?.email, group: user?.group })
    setSettings(resolved)
    setUsage(loadAiUsage(tenantId, who))
    setThreads(loadThreads(tenantId, who))
    setMsgs([]); activeIdRef.current = null; setActiveId(null); setActiveCitations([])
  }, [tenantId, user?.email, user?.group])

  // Sinkronkan percakapan aktif ke riwayat — buat thread baru saat pesan pertama,
  // perbarui thread yang sama pada pesan berikutnya. Persist ke localStorage.
  useEffect(() => {
    if (!msgs.length) return
    const title = threadTitle(msgs)
    let id = activeIdRef.current
    if (!id) { id = newThreadId(); activeIdRef.current = id; setActiveId(id) }
    setThreads(prev => {
      const exists = prev.some(t => t.id === id)
      const next = exists
        ? prev.map(t => t.id === id ? { ...t, title: t.renamed ? t.title : title, msgs, updatedAt: Date.now() } : t)
        : [{ id, title, msgs, createdAt: Date.now(), updatedAt: Date.now() }, ...prev]
      saveThreads(tenantId, who, next)
      return next
    })
  }, [msgs])

  // Hentikan semua timer (fase berpikir & streaming) — dipakai saat Stop / ganti chat / unmount.
  const stopTimers = () => {
    abortRef.current = true
    if (thinkRef.current) { clearTimeout(thinkRef.current); thinkRef.current = null }
    if (streamRef.current) { clearInterval(streamRef.current); streamRef.current = null }
  }
  const newChat = () => {
    stopTimers(); setPhase('idle')
    setMsgs([]); activeIdRef.current = null; setActiveId(null); setActiveCitations([]); setInput('')
  }
  const openThread = (t) => {
    stopTimers(); setPhase('idle')
    activeIdRef.current = t.id; setActiveId(t.id)
    setMsgs(t.msgs || []); setActiveCitations([])
  }
  const delThread = (e, id) => {
    e.stopPropagation()
    setThreads(prev => { const next = prev.filter(t => t.id !== id); saveThreads(tenantId, who, next); return next })
    if (activeIdRef.current === id) newChat()
  }
  // Ganti nama thread — judul jadi permanen (renamed) agar tidak ditimpa judul-otomatis.
  const startRename = (e, t) => { e.stopPropagation(); setEditId(t.id); setEditText(t.title) }
  const cancelRename = () => { setEditId(null); setEditText('') }
  const commitRename = () => {
    const id = editId; const title = (editText || '').trim() || 'Chat baru'
    setThreads(prev => { const next = prev.map(t => t.id === id ? { ...t, title, renamed: true } : t); saveThreads(tenantId, who, next); return next })
    setEditId(null); setEditText('')
  }
  const sortedThreads = [...threads].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  const toggleHist = (open) => { setHistOpen(open); try { localStorage.setItem('atlasone_aichat_histopen', open ? '1' : '0') } catch {} }

  const bumpUsage = (tokens) => {
    setUsage(prev => {
      const next = { hits: prev.hits + 1, tokens: prev.tokens + (tokens || 0) }
      try { localStorage.setItem(usageKey(tenantId, who), JSON.stringify({ ...next, date: todayKey() })) } catch {}
      return next
    })
  }

  const now = () => new Date().toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' })

  // Perbarui pesan AI terakhir (dipakai saat streaming teks bertahap).
  const patchLastAi = (patch) => setMsgs(m => {
    const copy = [...m]
    for (let i = copy.length - 1; i >= 0; i--) {
      if (copy[i].role === 'ai') { copy[i] = { ...copy[i], ...(typeof patch === 'function' ? patch(copy[i]) : patch) }; break }
    }
    return copy
  })

  // Stream jawaban kata demi kata → efek "AI sedang mengetik jawaban".
  const streamAnswer = (full, citations, q) => {
    const tokens = full.split(/(\s+)/)   // pertahankan spasi antar kata
    let idx = 0
    abortRef.current = false
    setPhase('streaming')
    setMsgs(m => [...m, { role:'ai', text:'', ts: now(), streaming:true, q }])
    streamRef.current = setInterval(() => {
      if (abortRef.current) { clearInterval(streamRef.current); streamRef.current = null; return }
      idx += 2
      patchLastAi({ text: tokens.slice(0, idx).join('') })
      if (idx >= tokens.length) {
        clearInterval(streamRef.current); streamRef.current = null
        patchLastAi({ streaming:false, citations })
        setActiveCitations(citations)
        setPhase('idle')
        bumpUsage(estTokens(q, full))
      }
    }, 38)
  }

  const pushAiError = (errType, q) =>
    setMsgs(m => [...m, { role:'ai', isError:true, errType, q, ts: now() }])

  // Stop generating — hentikan fase berpikir/streaming; teks parsial dipertahankan.
  const stopGenerating = () => {
    const wasStreaming = phase === 'streaming'
    stopTimers()
    if (wasStreaming) patchLastAi(prev => (prev.streaming ? { streaming:false, stopped:true } : {}))
    setPhase('idle')
  }

  // Alur utama: kirim pertanyaan → fase berpikir (typing) → stream jawaban / state error.
  const send = (text) => {
    const q = (text || '').trim()
    if (!q || busy) return

    // 1) Kuota harian habis → mode statis (FAQ) atau state error "limit habis".
    const overHits   = usage.hits >= settings.maxHits
    const overTokens = settings.maxTokens > 0 && usage.tokens >= settings.maxTokens
    if (overHits || overTokens) {
      setMsgs(m => [...m, { role:'user', text: q, ts: now() }]); setInput('')
      if (settings.staticMode) setMsgs(m => [...m, { role:'ai', text: staticReply(q), ts: now() }])
      else pushAiError('quota', q)
      return
    }

    setMsgs(m => [...m, { role:'user', text: q, ts: now() }])
    setInput('')
    abortRef.current = false
    setPhase('thinking')

    // 2) Fase "berpikir" (~0,6 dtk) → tentukan hasil respons.
    thinkRef.current = setTimeout(() => {
      thinkRef.current = null
      if (abortRef.current) { setPhase('idle'); return }
      // Kontrol demo: paksa state error tertentu (sekali pakai, lalu kembali Normal).
      if (simOutcome !== 'normal') {
        const o = simOutcome; setSimOutcome('normal')
        setPhase('idle'); pushAiError(o, q); return
      }
      // Jawaban lokal; bila pertanyaan tidak dikenali → "data tidak tersedia".
      const ans = answerFor(q)
      if (!ans) { setPhase('idle'); pushAiError('nodata', q); return }
      streamAnswer(ans.text, ans.citations, q)
    }, 600)
  }

  const retry = (q) => { if (!busy) send(q) }

  // Bersihkan timer saat komponen dilepas.
  useEffect(() => () => stopTimers(), [])

  // Mode statis aktif HANYA saat kuota habis DAN Setting AI Limit mengaktifkan static.
  const quotaExhausted = usage.hits >= settings.maxHits || (settings.maxTokens > 0 && usage.tokens >= settings.maxTokens)
  const inStatic = Boolean(settings.staticMode && quotaExhausted)

  // Metadata state error → ikon, warna, judul, deskripsi (tombol "Coba lagi" kecuali kuota).
  const ERR = {
    failed:  { icon: AlertTriangle, color:'var(--down)', title:'Respons gagal', desc:'AI tidak dapat menyelesaikan jawaban. Silakan coba lagi.' },
    offline: { icon: WifiOff,       color:'var(--warn)', title:'Koneksi terputus', desc:'Sambungan ke server AI terputus. Periksa jaringan Anda lalu coba lagi.' },
    quota:   { icon: Ban,           color:'var(--warn)', title:'Batas harian tercapai', desc:`Kuota AI harian Anda habis (${usage.hits}/${settings.maxHits} pertanyaan). Coba lagi besok atau minta admin menaikkan limit.` },
    nodata:  { icon: Database,      color:'var(--text-300)', title:'Data tidak tersedia', desc:'Belum ada data yang cocok untuk pertanyaan ini. Coba ubah pertanyaan atau periksa modul terkait.' },
  }

  return (<div style={{display:'flex', flexDirection:'column', height:'calc(100vh - var(--topbar-h) - 32px)'}}>
      <div style={{marginBottom:8, display:'flex', alignItems:'center', gap:9, flexWrap:'wrap'}}>
        <Brain size={16} style={{color:'var(--cyan)', flexShrink:0}}/>
        <h1 style={{fontFamily:'var(--font-display)', fontSize:15, fontWeight:700, color:'var(--text-100)', margin:0}}>AI Chat Interface</h1>
        <span style={{fontSize:12, color:'var(--text-300)'}}>· {isEsthink
          ? 'Tanya kondisi outlet, antrean & konversi pakai bahasa sehari-hari — AI menjawab dari data Anda'
          : 'Tanya kondisi aset & armada pakai bahasa sehari-hari — AI menjawab dari data Anda'}</span>
        {inStatic && (<span className="badge badge-warn" style={{display:'flex',alignItems:'center',gap:5,fontSize:10.5, marginLeft:'auto'}} title="Kuota AI habis — menjawab dari menu statis tanpa LLM">
            ● Mode Statis (kuota habis)
          </span>)}
      </div>

      <div style={{display:'flex', flex:1, gap:12, overflow:'hidden', minHeight:0}}>
        {/* Riwayat / daftar thread — bisa expand/collapse */}
        {histOpen ? (<div style={{width:212, flexShrink:0}}>
          <div className="card p-[15px] gap-0" style={{height:'100%', padding:0, overflow:'hidden', display:'flex', flexDirection:'column'}}>
            <div style={{padding:'8px 12px', borderBottom:'1px solid var(--border-dim)', flexShrink:0, display:'flex', alignItems:'center', gap:6}}>
              <span className="sect-lbl">Riwayat Chat</span>
              <div style={{marginLeft:'auto', display:'flex', alignItems:'center', gap:5}}>
                <button className="btn btn-primary" onClick={newChat}
                  style={{padding:'3px 8px', fontSize:11, display:'flex', alignItems:'center', gap:4}}>
                  <Plus size={12}/> Baru
                </button>
                <button onClick={() => toggleHist(false)} title="Sembunyikan riwayat" aria-label="Sembunyikan riwayat"
                  style={{background:'none', border:'none', cursor:'pointer', padding:2, color:'var(--text-300)', display:'flex'}}>
                  <PanelLeftClose size={15}/>
                </button>
              </div>
            </div>
            <div style={{flex:1, overflowY:'auto', padding:6}}>
              {sortedThreads.length === 0 ? (<div style={{color:'var(--text-300)', fontSize:11, textAlign:'center', padding:'18px 8px', lineHeight:1.6}}>
                  Belum ada riwayat.<br/>Mulai bertanya untuk menyimpan percakapan.
                </div>) : sortedThreads.map(t => (editId === t.id ? (<div key={t.id} style={{padding:'4px 6px', marginBottom:3, display:'flex', gap:5, alignItems:'center'}}>
                    <input className="input" autoFocus value={editText} onChange={e=>setEditText(e.target.value)}
                      onKeyDown={e=>{ if(e.key==='Enter'){ e.preventDefault(); commitRename() } else if(e.key==='Escape'){ cancelRename() } }}
                      onBlur={commitRename}
                      style={{flex:1, fontSize:11.5, padding:'4px 7px', height:28}}/>
                  </div>) : (<div key={t.id} onClick={() => openThread(t)}
                    onMouseEnter={() => setHoverId(t.id)} onMouseLeave={() => setHoverId(null)}
                    style={{
                      padding:'6px 8px', marginBottom:3, borderRadius:5, cursor:'pointer',
                      background: t.id === activeId ? 'var(--cyan-dim)' : hoverId === t.id ? 'var(--bg-hover)' : 'transparent',
                      border:'1px solid ' + (t.id === activeId ? 'rgba(30,58,186,.2)' : 'transparent'),
                      display:'flex', alignItems:'flex-start', gap:6,
                    }}>
                    <MessageSquare size={12} style={{color: t.id===activeId ? 'var(--cyan)' : 'var(--text-300)', marginTop:2, flexShrink:0}}/>
                    <div style={{flex:1, minWidth:0}}>
                      <div style={{fontSize:11.5, color:'var(--text-100)', fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis'}}>{t.title}</div>
                      <div style={{fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:1}}>
                        {relTime(t.updatedAt)} · {(t.msgs||[]).filter(m=>m.role==='user').length} tanya
                      </div>
                    </div>
                    <div style={{display:'flex', gap:1, flexShrink:0, opacity: hoverId === t.id ? 1 : 0, transition:'opacity var(--t-fast)'}}>
                      <button onClick={(e) => startRename(e, t)} title="Ganti nama" aria-label="Ganti nama"
                        style={{background:'none', border:'none', cursor:'pointer', padding:2, color:'var(--text-300)'}}>
                        <Pencil size={11}/>
                      </button>
                      <button onClick={(e) => delThread(e, t.id)} title="Hapus riwayat" aria-label="Hapus riwayat"
                        style={{background:'none', border:'none', cursor:'pointer', padding:2, color:'var(--text-300)'}}>
                        <Trash2 size={11}/>
                      </button>
                    </div>
                  </div>)))}
            </div>
          </div>
        </div>) : (<div style={{width:38, flexShrink:0}}>
            <div className="card p-[15px] gap-0" style={{height:'100%', padding:6, display:'flex', flexDirection:'column', alignItems:'center', gap:6}}>
              <button onClick={() => toggleHist(true)} title="Tampilkan riwayat" aria-label="Tampilkan riwayat"
                className="btn btn-icon-primary" style={{width:26, height:26, padding:0, display:'flex', alignItems:'center', justifyContent:'center'}}>
                <PanelLeftOpen size={15}/>
              </button>
              <button onClick={newChat} title="Chat baru" aria-label="Chat baru"
                className="btn btn-icon-primary" style={{width:26, height:26, padding:0, display:'flex', alignItems:'center', justifyContent:'center'}}>
                <Plus size={14}/>
              </button>
            </div>
          </div>)}

        {/* Chat panel */}
        <div style={{flex:1, display:'flex', flexDirection:'column', overflow:'hidden'}}>
          <div className="card p-[15px] gap-0" style={{flex:1, overflow:'hidden', display:'flex', flexDirection:'column', padding:0}}>
            {/* Messages */}
            <div style={{flex:1, overflowY:'auto', padding:'12px 16px', display:'flex', flexDirection:'column', gap:11}}>
              {/* Welcome */}
              <div style={{display:'flex', alignItems:'flex-start', gap:8}}>
                <div style={{width:24, height:24, borderRadius:'50%', background:'var(--cyan-dim)', border:'1px solid rgba(30,58,186,.2)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0}}>
                  <Brain size={13} style={{color:'var(--cyan)'}}/>
                </div>
                <div style={{flex:1}}>
                  <div style={{display:'flex', gap:8, alignItems:'center', marginBottom:3}}>
                    <span style={{fontSize:12, fontWeight:600, color:'var(--cyan)'}}>{isEsthink ? 'ESTHINK AI' : 'ESOPT AI'}</span>
                    <span style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>09:11</span>
                    <span className="badge badge-cyan" style={{fontSize:9}}>read-only</span>
                  </div>
                  <div className="card p-[15px] gap-0" style={{padding:'8px 12px', background:'var(--bg-overlay)', borderColor:'var(--border-base)', fontSize:13, lineHeight:1.55}}>
                    Selamat pagi! Saya siap membantu Anda menganalisis data {isEsthink ? 'outlet' : 'aset'} {tenantName ?? 'perusahaan Anda'}.
                    {isEsthink
                      ? ' Tanyakan apa saja tentang traffic pengunjung, antrean, konversi, revenue per zona, atau CSAT outlet Anda.'
                      : ' Tanyakan apa saja tentang perangkat IT, armada, downtime, atau laporan finansial Anda.'}
                  </div>
                </div>
              </div>

              {msgs.map((m, i) => (<div key={i} style={{display:'flex', alignItems:'flex-start', gap:8, flexDirection: m.role==='user'?'row-reverse':'row'}}>
                  <div style={{
                    width:24, height:24, borderRadius:'50%', flexShrink:0,
                    background: m.role==='user' ? 'linear-gradient(135deg, var(--cyan) 0%, #3B82F6 100%)' : 'var(--cyan-dim)',
                    border: m.role==='ai' ? '1px solid rgba(30,58,186,.2)' : 'none',
                    display:'flex', alignItems:'center', justifyContent:'center',
                  }}>
                    {m.role==='user'
                      ? <User size={12} style={{color:'#fff'}}/>
                      : <Brain size={12} style={{color:'var(--cyan)'}}/>}
                  </div>
                  <div style={{flex:1, maxWidth:'80%'}}>
                    <div style={{display:'flex', gap:8, alignItems:'center', marginBottom:3, flexDirection: m.role==='user'?'row-reverse':'row'}}>
                      <span style={{fontSize:12, fontWeight:600, color: m.role==='user'?'var(--text-100)':'var(--cyan)'}}>
                        {m.role==='user' ? 'Anda' : 'ESOPT AI'}
                      </span>
                      <span style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>{m.ts}</span>
                    </div>
                    <div className="card p-[15px] gap-0" style={{
                      padding:'8px 12px',
                      background: m.role==='user' ? 'var(--cyan-dim)' : 'var(--bg-overlay)',
                      borderColor: m.role==='user' ? 'rgba(30,58,186,.15)' : 'var(--border-base)',
                      fontSize:13, lineHeight:1.55,
                      cursor: m.citations ? 'pointer' : 'default'
                    }}
                      onClick={() => m.citations && setActiveCitations(m.citations)}
                    >
                      {/* State error (respons gagal / koneksi terputus / limit habis / data tidak tersedia) */}
                      {m.isError && m.errType && (() => {
                        const E = ERR[m.errType] || ERR.failed; const Ico = E.icon
                        return (<div style={{display:'flex', gap:9, alignItems:'flex-start'}}>
                            <Ico size={16} style={{color:E.color, marginTop:1, flexShrink:0}}/>
                            <div style={{flex:1, minWidth:0}}>
                              <div style={{fontSize:12.5, fontWeight:600, color:E.color, marginBottom:2}}>{E.title}</div>
                              <div style={{fontSize:12, color:'var(--text-200)', lineHeight:1.5}}>{E.desc}</div>
                              {m.errType !== 'quota' && (<button className="btn btn-sm-primary" onClick={() => retry(m.q)} disabled={busy}
                                  style={{marginTop:8, display:'inline-flex', alignItems:'center', gap:5, fontSize:11, opacity: busy?0.5:1}}>
                                  <RotateCcw size={12}/> Coba lagi
                                </button>)}
                            </div>
                          </div>)
                      })()}

                      {/* Teks jawaban — caret berkedip saat masih di-stream */}
                      {m.text && (<div style={{marginBottom: (m.list||m.financial||m.note)?10:0}}>
                          {m.isError
                            ? <span style={{whiteSpace:'pre-wrap'}}>{m.text}</span>
                            : <><ChatMarkdown text={m.text} />{m.streaming && <span className="stream-caret"/>}</>}
                        </div>)}

                      {/* Respons dihentikan → kirim ulang */}
                      {m.stopped && (<div style={{marginTop:8, display:'flex', alignItems:'center', gap:8, flexWrap:'wrap'}}>
                          <span style={{fontSize:11, color:'var(--text-300)', fontStyle:'italic'}}>Dihentikan.</span>
                          <button className="btn btn-sm-primary" onClick={() => retry(m.q)} disabled={busy}
                            style={{display:'inline-flex', alignItems:'center', gap:5, fontSize:11, opacity: busy?0.5:1}}>
                            <RotateCcw size={12}/> Kirim ulang
                          </button>
                        </div>)}
                      {m.list && (<div style={{display:'flex', flexDirection:'column', gap:8}}>
                          {m.list.map((item,j)=>(<div key={j} style={{display:'flex', gap:10, padding:'8px 10px', background:'var(--bg-elevated)', borderRadius:5, border:'1px solid var(--border-dim)'}}>
                              <span style={{fontFamily:'var(--font-mono)', fontSize:14, fontWeight:800, color:'var(--cyan)', width:20}}>{item.rank}</span>
                              <div style={{flex:1}}>
                                <div style={{fontSize:12.5, fontWeight:600, color:'var(--text-100)', marginBottom:3}}>{item.name}</div>
                                <div style={{fontSize:11.5, color:'var(--text-300)', display:'flex', gap:12}}>
                                  <span>{item.site}</span>
                                  <span>Down <span style={{color:'var(--down)'}}>{item.downs}x</span></span>
                                  <span>Total <span style={{color:'var(--warn)'}}>{item.totalDown}</span></span>
                                </div>
                              </div>
                            </div>))}
                        </div>)}
                      {m.financial && (<div>
                          <div style={{fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'var(--down)', marginBottom:10}}>{m.financial.total}</div>
                          {m.financial.breakdown.map((b,j)=>(<div key={j} style={{display:'flex', justifyContent:'space-between', padding:'6px 0', borderBottom:'1px solid var(--border-dim)', fontSize:12}}>
                              <span style={{color:'var(--text-300)'}}>{b.label}</span>
                              <div style={{display:'flex', gap:12, fontFamily:'var(--font-mono)'}}>
                                <span style={{color:'var(--text-300)'}}>{b.hours} × {b.rate}</span>
                                <span style={{color:'var(--warn)', fontWeight:600}}>{b.val}</span>
                              </div>
                            </div>))}
                        </div>)}
                      {m.note && (<div style={{marginTop:10, padding:'8px 10px', background:'rgba(30,58,186,0.06)', borderRadius:4, border:'1px solid rgba(30,58,186,0.12)', fontSize:12, color:'var(--text-200)', fontStyle:'italic'}}>
                          <Zap size={11} style={{color:'var(--cyan)', marginRight:5, verticalAlign:'middle'}}/>
                          {m.note}
                        </div>)}
                      {m.citations && (<div style={{marginTop:8, display:'flex', flexWrap:'wrap', gap:5}}>
                          {m.citations.map((c,j)=>(<span key={j} className="tag" style={{fontSize:9.5, cursor:'pointer', color:'var(--cyan)', borderColor:'rgba(30,58,186,.2)'}}>
                              <Database size={9} style={{marginRight:3, verticalAlign:'middle'}}/>{c.label.split(' · ')[0]}
                            </span>))}
                        </div>)}
                    </div>
                  </div>
                </div>))}

              {/* AI sedang mengetik (fase berpikir) */}
              {phase === 'thinking' && (<div style={{display:'flex', alignItems:'flex-start', gap:8}}>
                  <div style={{width:24, height:24, borderRadius:'50%', background:'var(--cyan-dim)', border:'1px solid rgba(30,58,186,.2)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0}}>
                    <Brain size={13} style={{color:'var(--cyan)'}}/>
                  </div>
                  <div className="card p-[15px] gap-0" style={{padding:'10px 14px', background:'var(--bg-overlay)', borderColor:'var(--border-base)', display:'flex', gap:9, alignItems:'center'}}>
                    <span className="typing-dots"><i/><i/><i/></span>
                    <span style={{fontSize:12, color:'var(--text-300)'}}>ESOPT AI sedang mengetik…</span>
                  </div>
                </div>)}
              <div ref={bottomRef}/>
            </div>

            {/* Example queries / FAQ menu (mode statis) + kontrol simulasi (demo) */}
            <div style={{padding:'6px 14px', borderTop:'1px solid var(--border-dim)', display:'flex', gap:6, flexWrap:'wrap', alignItems:'center'}}>
              {inStatic
                ? [...FAQ.map((f,i) => (<button key={i} onClick={() =>send(String(i+1))}
                      style={{ background:'var(--warn-dim)', border:'1px solid rgba(255,184,0,.3)', borderRadius:5, padding:'4px 10px', fontSize:11, color:'var(--warn)', cursor:'pointer', fontFamily:'var(--font-body)', whiteSpace:'nowrap' }}>
                      <b style={{fontFamily:'var(--font-mono)'}}>{i+1}</b> · {f.t}
                    </button>)), (<button key="menu" onClick={() =>send('0')}
                      style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:5, padding:'4px 10px', fontSize:11, color:'var(--text-200)', cursor:'pointer', fontFamily:'var(--font-body)', whiteSpace:'nowrap' }}>
                      <b style={{fontFamily:'var(--font-mono)'}}>0</b> · Kembali ke menu
                    </button>)]
                : EXAMPLES.map((e,i) => (<button key={i} onClick={() =>send(e)}
                      style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:5, padding:'4px 10px', fontSize:11, color:'var(--text-200)', cursor:'pointer', transition:'all var(--t-fast)', fontFamily:'var(--font-body)', whiteSpace:'nowrap' }}
                      onMouseEnter={e=>{ e.target.style.borderColor='var(--cyan)'; e.target.style.color='var(--cyan)' }}
                      onMouseLeave={e=>{ e.target.style.borderColor='var(--border-base)'; e.target.style.color='var(--text-200)' }}>
                      <ChevronRight size={10} style={{marginRight:3, verticalAlign:'middle'}}/>{e}
                    </button>))}
              {!inStatic && (<div style={{marginLeft:'auto', display:'flex', alignItems:'center', gap:5}} title="Kontrol demo — paksa hasil respons berikutnya untuk memperagakan state error">
                  <span style={{fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>simulasi</span>
                  <select className="select w-full" aria-label="Simulasi status respons (demo)" value={simOutcome} onChange={e=>setSimOutcome(e.target.value)}
                    style={{fontSize:11, height:26, padding:'2px 6px', width:'auto'}}>
                    <option value="normal">Normal</option>
                    <option value="failed">Respons gagal</option>
                    <option value="offline">Koneksi terputus</option>
                    <option value="nodata">Data tidak tersedia</option>
                  </select>
                </div>)}
            </div>

            {/* Input */}
            <div style={{padding:'10px 14px', borderTop:'1px solid var(--border-dim)', display:'flex', gap:8}}>
              <textarea className="textarea"
                aria-label="Ketik pesan"
                value={input}
                onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); if(!busy) send(input) } }}
                placeholder={isEsthink
                  ? 'Tanyakan tentang traffic outlet, antrean, konversi, atau CSAT...'
                  : 'Tanyakan tentang aset, downtime, armada, atau laporan finansial...'}
                style={{flex:1, resize:'none', height:38, lineHeight:1.5, padding:'8px 12px', fontSize:13}}
              />
              {busy ? (<button className="btn btn-icon-primary" onClick={stopGenerating} title="Stop generating" aria-label="Stop generating"
                  style={{width:38, height:38, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(255,45,85,.12)', borderColor:'var(--down)', color:'var(--down)'}}>
                  <Square size={13} fill="currentColor"/>
                </button>) : (<button className="btn btn-icon-primary" onClick={() =>send(input)}
                  style={{width:38, height:38, display:'flex', alignItems:'center', justifyContent:'center'}}>
                  <Send size={16}/>
                </button>)}
            </div>
          </div>
        </div>

        {/* Citations panel */}
        <div style={{width:260, flexShrink:0}}>
          <div className="card p-[15px] gap-0" style={{height:'100%', padding:0, overflow:'hidden', display:'flex', flexDirection:'column'}}>
            <div style={{padding:'9px 14px', borderBottom:'1px solid var(--border-dim)', flexShrink:0, display:'flex', alignItems:'center', gap:7}}>
              <Database size={13} style={{color:'var(--cyan)'}}/>
              <span className="sect-lbl">Sumber Data</span>
              <span style={{fontSize:10.5, color:'var(--text-300)', marginLeft:'auto'}}>respons terakhir</span>
            </div>
            {/* Usage counter (limit harian) — ringkas 1 baris */}
            <div style={{padding:'8px 14px', borderBottom:'1px solid var(--border-dim)', flexShrink:0, background:'var(--bg-overlay)', display:'flex', alignItems:'center', gap:12, flexWrap:'wrap'}}>
              <span style={{fontSize:11, color:'var(--text-200)', fontWeight:600}}>
                Tanya <span style={{color: usage.hits >= settings.maxHits ? 'var(--down)' : 'var(--cyan)', fontFamily:'var(--font-mono)'}}>{usage.hits}/{settings.maxHits}</span>
              </span>
              <span style={{fontSize:11, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>
                {usage.tokens.toLocaleString('id-ID')}/{settings.maxTokens.toLocaleString('id-ID')} tok
              </span>
              {settings.staticMode && <span className="badge badge-warn" style={{fontSize:9, marginLeft:'auto'}}>statis</span>}
            </div>
            <div style={{flex:1, overflowY:'auto', padding:12}}>
              {activeCitations.length > 0 ? activeCitations.map((c,i)=>(<div key={i} style={{
                  padding:'8px 11px', marginBottom:7,
                  background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
                  borderRadius:5
                }}>
                  <div style={{display:'flex', gap:6, alignItems:'center', marginBottom:5}}>
                    <Database size={11} style={{color:'var(--cyan)', flexShrink:0}}/>
                    <span style={{fontSize:11.5, color:'var(--cyan)', fontWeight:600, fontFamily:'var(--font-mono)'}}>{c.label.split(' · ')[0]}</span>
                  </div>
                  <div style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', lineHeight:1.6}}>
                    <div>scope: {c.label.split(' · ')[1]}</div>
                    <div>range: {c.range}</div>
                    <div>metric: {c.metric}</div>
                  </div>
                </div>)) : (<div style={{color:'var(--text-300)', fontSize:11.5, textAlign:'center', padding:'20px 8px', lineHeight:1.6}}>
                  <Database size={18} style={{color:'var(--text-300)', opacity:.5, marginBottom:6}}/>
                  <div>Sumber data akan muncul di sini setelah AI menjawab dari data tenant Anda.</div>
                </div>)}

              <div className="divider" style={{margin:'10px 0'}}/>
              <div style={{fontSize:10.5, color:'var(--text-300)', lineHeight:1.55}}>
                <div style={{fontWeight:600, marginBottom:3, color:'var(--text-200)'}}>Jaminan Keamanan</div>
                <div>· Read-only · terbatas data tenant Anda</div>
                <div>· LLM: Claude (cloud) — prototipe</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>)
}
