import { useState, useMemo } from 'react'
import {
  Star, MessageSquare, Percent, Frown, ArrowRight, Users,
} from 'lucide-react'
import {
  ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, OutletFilter, MethodologyTip, InlineNotice,
  AiNarrative, QualityBadge, EmptyState, ErrorState, useMockLoad,
} from './_shared'
import {
  OUTLETS, csatTrend, CSAT_RESPONSES, CSAT_CATEGORIES, CSAT_SURVEYS, queueTrend, METHODOLOGY,
} from '../../lib/esthinkData'

// ── Per-outlet response counts (7 hari) ─────────────────────────────────────
// ASSUMPTION: esthinkData tidak menyimpan CSAT per-outlet harian. Angka di bawah
// disintesis agar totalnya = Σ csatTrend.resp (408) dan sekaligus mendemokan
// low-sample warning (FR-G05, OUT-06 = 8 < 10) serta empty state (outlet tanpa survey).
const RESP_BY_OUTLET = { 'OUT-01': 214, 'OUT-04': 186, 'OUT-06': 8 }
const WEEK_RESP = csatTrend.reduce((s, d) => s + d.resp, 0) // 408

// Distribusi rating 1..5 — histogram ilustratif (FR-G05 sampel & distribusi).
const RATING_DIST = [
  { rating: 1, count: 8 },
  { rating: 2, count: 14 },
  { rating: 3, count: 22 },
  { rating: 4, count: 58 },
  { rating: 5, count: 120 },
]
const ratingColor = r => (r <= 2 ? 'var(--down)' : r === 3 ? 'var(--warn)' : 'var(--up)')

// Korelasi CSAT ↔ antrean (FR-G06). Rata-rata antrean/jam diagregasi dari
// queueTrend, lalu diproyeksikan ke seri harian (asosiasi, bukan sebab-akibat).
const Q_AVG_HOUR = queueTrend.reduce((s, r) => s + (r.co1 + r.fnb + r.co2) / 3, 0) / queueTrend.length
const CORR = csatTrend.map(d => ({
  d: d.d,
  csat: d.csat,
  queue: +(Q_AVG_HOUR * (5.2 - d.csat)).toFixed(1),
}))

// Sentiment helpers
const SENT_BADGE = { negative: 'badge-critical', positive: 'badge-up', neutral: 'badge-unknown' }
const SENT_COLOR = { negative: 'var(--down)', positive: 'var(--up)', neutral: 'var(--text-300)' }
const catSentiment = c => CSAT_CATEGORIES.find(x => x.cat === c)?.sentiment || 'neutral'
const surveyOutlet = id => CSAT_SURVEYS.find(s => s.id === id)?.outletId

// Bagian negatif dari klasifikasi komentar (Queue/Wait + Staffing).
const NEG_SHARE = Math.round(
  CSAT_CATEGORIES.filter(c => c.sentiment === 'negative').reduce((s, c) => s + c.count, 0) /
  CSAT_CATEGORIES.reduce((s, c) => s + c.count, 0) * 100,
)

function Stars({ n }) {
  return (
    <span style={{ display: 'inline-flex', gap: 1 }} aria-label={`${n} dari 5`}>
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} size={11} style={{ color: i <= n ? 'var(--warn)' : 'var(--border-bright)' }} fill={i <= n ? 'var(--warn)' : 'none'} />
      ))}
    </span>
  )
}

export default function EsthinkExperience({ onNavigate, role, navParams }) {
  const [outlet, setOutlet] = useState('all')
  const { loading, error, ready, reload } = useMockLoad('ok')

  const respCount = outlet === 'all' ? WEEK_RESP : (RESP_BY_OUTLET[outlet] || 0)
  const noData = outlet !== 'all' && !RESP_BY_OUTLET[outlet]
  const lowSample = !noData && respCount < 10
  const scope = outlet === 'all' ? 'semua outlet' : (OUTLETS.find(o => o.id === outlet)?.name || outlet)

  const lowScore = useMemo(
    () => CSAT_RESPONSES.filter(r => (outlet === 'all' || surveyOutlet(r.surveyId) === outlet) && r.rating <= 3),
    [outlet],
  )
  const maxDist = Math.max(...RATING_DIST.map(r => r.count))
  const maxCat = Math.max(...CSAT_CATEGORIES.map(c => c.count))

  return (
    <EsthinkPage
      title="Experience"
      subtitle="CSAT, sampel, distribusi, dan korelasi dengan kondisi operasional"
      actions={
        <>
          <OutletFilter outlets={OUTLETS} value={outlet} onChange={setOutlet} />
          <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-survey')}>
            Kelola Survey <ArrowRight size={12} />
          </button>
        </>
      }
    >
      {/* KPI row — methodology-before-metric (FR-J05) */}
      <div className="g4 mb-4">
        <KpiCard
          label="CSAT Rata-rata" value={noData ? '' : '4,2 / 5'} na={noData} tone="up" icon={Star}
          sub={noData ? 'tidak ada respons' : <>skala 1–5 · {scope}</>}
          methodology={METHODOLOGY.csat} quality={lowSample ? 'insufficient' : 'good'} />
        <KpiCard
          label="Total Respons" value={respCount.toLocaleString('id-ID')} tone="cyan" icon={MessageSquare}
          sub={<>7 hari terakhir · {outlet === 'all' ? '3 survey aktif' : 'terfilter'}</>} />
        <KpiCard
          label="Response Rate" value={noData ? '' : '6,4%'} na={noData} tone="cyan" icon={Percent}
          sub="respons ÷ transaksi tervalidasi" />
        <KpiCard
          label="Sentimen Negatif" value={noData ? '' : `${NEG_SHARE}%`} na={noData} tone="warn" icon={Frown}
          sub="dominan Queue/Wait & Staffing" />
      </div>

      {/* Low-sample warning (FR-G05) */}
      {lowSample && (
        <div style={{ marginBottom: 16 }}>
          <InlineNotice tone="warn">
            <b>Sampel rendah (&lt;10 respons)</b> — interpretasikan CSAT dengan hati-hati. {scope} baru mengumpulkan {respCount} respons pada periode ini <QualityBadge level="insufficient" small />.
          </InlineNotice>
        </div>
      )}

      {error && <SectionCard><ErrorState onRetry={reload} /></SectionCard>}

      {!error && noData && (
        <SectionCard>
          <EmptyState
            icon={MessageSquare}
            title="Belum ada respons CSAT untuk outlet ini"
            hint={`${scope} belum memiliki survey aktif atau belum menerima respons pada periode ini. Aktifkan survey untuk mulai mengumpulkan sinyal pengalaman.`}
            action={
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                <button className="btn-sm-outline" onClick={() => setOutlet('all')}>Lihat semua outlet</button>
                <button className="btn-sm" onClick={() => onNavigate?.('esthink-survey')}>Kelola Survey</button>
              </div>
            }
          />
        </SectionCard>
      )}

      {!error && !noData && (
        <>
          {/* Trend + distribution */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 16, marginBottom: 16 }}>
            <SectionCard title="Tren CSAT & Volume Respons — 7 Hari"
              sub="garis: rata-rata CSAT (skala 1–5) · batang: jumlah respons"
              actions={<MethodologyTip meta={METHODOLOGY.csat} />}>
              {loading && <div style={{ height: 210 }} />}
              {ready && (
                <ResponsiveContainer width="100%" height={210}>
                  <ComposedChart data={csatTrend}>
                    <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" />
                    <XAxis dataKey="d" tick={{ fontSize: 9, fill: 'var(--text-300)', fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={22} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={26} />
                    <Tooltip contentStyle={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', fontSize: 11 }} />
                    <Bar yAxisId="right" dataKey="resp" name="Respons" fill="#A78BFA" radius={[2, 2, 0, 0]} barSize={20} isAnimationActive={false} />
                    <Line yAxisId="left" type="monotone" dataKey="csat" name="CSAT" stroke="#5821B6" strokeWidth={2.4} dot={{ r: 3, fill: '#5821B6' }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
              <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 6 }}>
                {[['CSAT (1–5)', '#5821B6'], ['Respons', '#A78BFA']].map(([l, c]) => (
                  <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
                    <div style={{ width: 10, height: 10, background: c, borderRadius: 2 }} /><span style={{ color: 'var(--text-300)' }}>{l}</span>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Distribusi Rating" sub="jumlah respons per skor (1–5)">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                {[...RATING_DIST].reverse().map(r => (
                  <div key={r.rating} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 44, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 3 }}>
                      <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-200)', fontWeight: 600 }}>{r.rating}</span>
                      <Star size={11} style={{ color: ratingColor(r.rating) }} fill={ratingColor(r.rating)} />
                    </div>
                    <div style={{ flex: 1, height: 14, background: 'var(--bg-overlay)', borderRadius: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.round(r.count / maxDist * 100)}%`, height: '100%', background: ratingColor(r.rating), borderRadius: 4, transition: 'width .4s' }} />
                    </div>
                    <span style={{ width: 34, textAlign: 'right', fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-100)' }}>{r.count}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 12, fontSize: 10.5, color: 'var(--text-300)' }}>
                Total {RATING_DIST.reduce((s, r) => s + r.count, 0).toLocaleString('id-ID')} respons · skor ≤ 3 ditindaklanjuti sebagai sinyal pengalaman.
              </div>
            </SectionCard>
          </div>

          {/* Correlation panel (FR-G06) + comment classification (FR-G08) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <SectionCard title="Korelasi CSAT ↔ Antrean / Wait"
              sub="rata-rata antrean harian vs skor CSAT">
              {loading && <div style={{ height: 190 }} />}
              {ready && (
                <ResponsiveContainer width="100%" height={190}>
                  <ComposedChart data={CORR}>
                    <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" />
                    <XAxis dataKey="d" tick={{ fontSize: 9, fill: 'var(--text-300)', fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="csat" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={22} />
                    <YAxis yAxisId="q" orientation="right" tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={24} />
                    <Tooltip contentStyle={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', fontSize: 11 }} />
                    <Line yAxisId="csat" type="monotone" dataKey="csat" name="CSAT" stroke="#5821B6" strokeWidth={2.4} dot={{ r: 3, fill: '#5821B6' }} isAnimationActive={false} />
                    <Line yAxisId="q" type="monotone" dataKey="queue" name="Antrean rata-rata" stroke="var(--warn)" strokeWidth={2.2} strokeDasharray="4 3" dot={{ r: 3, fill: 'var(--warn)' }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
              <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 6, marginBottom: 10 }}>
                {[['CSAT (1–5)', '#5821B6'], ['Antrean rata-rata', 'var(--warn)']].map(([l, c]) => (
                  <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
                    <div style={{ width: 10, height: 3, background: c, borderRadius: 2 }} /><span style={{ color: 'var(--text-300)' }}>{l}</span>
                  </div>
                ))}
              </div>
              <InlineNotice tone="info">
                Skor CSAT cenderung turun saat antrean/wait memanjang (mis. Kam–Jum). <b>Menunjukkan asosiasi, bukan sebab-akibat</b> — gunakan bersama data antrean & staffing sebelum mengambil tindakan.
              </InlineNotice>
            </SectionCard>

            <SectionCard title="Klasifikasi Komentar" sub="tema respons diberi label sentimen (FR-G08)">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 2 }}>
                {CSAT_CATEGORIES.map(c => (
                  <div key={c.cat}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{ color: 'var(--text-200)', fontWeight: 500 }}>{c.cat}</span>
                        <span className={`badge ${SENT_BADGE[c.sentiment]}`} style={{ fontSize: 8.5, padding: '1px 5px' }}>{c.sentiment}</span>
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-300)' }}>{c.count} · {c.pct}%</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--bg-overlay)', borderRadius: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.round(c.count / maxCat * 100)}%`, height: '100%', background: SENT_COLOR[c.sentiment], borderRadius: 4, transition: 'width .4s' }} />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 14 }}>
                <AiNarrative cites="CSAT_CATEGORIES · korelasi antrean minggu ini">
                  <b>Queue/Wait (38%)</b> adalah pemicu negatif dominan, sejalan dengan antrean puncak di Checkout & Order Counter. Menutup alert antrean berpotensi menaikkan CSAT — <b>perlu review</b> sebelum dieksekusi.
                </AiNarrative>
              </div>
            </SectionCard>
          </div>

          {/* Low-score responses (FR-G07) — experience signals */}
          <SectionCard title="Sinyal Pengalaman — Respons Skor Rendah (≤ 3)"
            sub="respons yang perlu ditindaklanjuti CX / Ops"
            actions={<button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-survey')}>Kelola Survey <ArrowRight size={12} /></button>}
            pad={false}>
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th><th>Outlet</th><th>Rating</th><th>Kategori</th><th>Wait</th><th>Komentar</th><th>Waktu</th>
                </tr>
              </thead>
              <tbody>
                {loading && Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i}><td colSpan={7} style={{ padding: '14px' }}><div style={{ height: 11, borderRadius: 4, background: 'var(--bg-overlay)' }} /></td></tr>
                ))}
                {ready && lowScore.length === 0 && (
                  <tr><td colSpan={7}><EmptyState icon={Users} title="Tidak ada respons skor rendah" hint="Semua respons pada filter ini bernilai 4–5. Sinyal pengalaman negatif akan muncul di sini." /></td></tr>
                )}
                {ready && lowScore.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-300)' }}>{r.id}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-100)' }}>{r.outlet}</td>
                    <td><Stars n={r.rating} /></td>
                    <td><span className={`badge ${SENT_BADGE[catSentiment(r.category)]}`}>{r.category}</span></td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: r.wait !== '—' ? 'var(--warn)' : 'var(--text-300)' }}>{r.wait}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-200)', maxWidth: 280 }}>{r.comment}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-300)' }}>{r.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>
        </>
      )}
    </EsthinkPage>
  )
}
