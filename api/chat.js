// Vercel Serverless Function — AtlasOne AI chatbot backed by Claude.
// The ANTHROPIC_API_KEY stays server-side here; it is NEVER exposed to the browser.
// The function grounds Claude in the tenant's real Supabase data so answers are
// factual, not hallucinated.
//
// Required Vercel env vars:
//   ANTHROPIC_API_KEY        (server-side only — set in Vercel project settings)
//   VITE_SUPABASE_URL        (already set; readable by functions too)
//   VITE_SUPABASE_ANON_KEY   (already set)
import Anthropic from '@anthropic-ai/sdk'

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY

async function sb(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  })
  if (!res.ok) return []
  return res.json()
}

// Compact, tenant-scoped snapshot of the operational data Claude can reason over.
async function buildSnapshot(tenantId) {
  const f = `tenant_id=eq.${tenantId}`
  const [assets, vehicles, downtime, alerts, sla, settingsRows, fin, tickets] = await Promise.all([
    sb(`assets?${f}&select=code,name,type,vendor,status,util,site`),
    sb(`vehicles?${f}&select=plate,type,driver,status,site,fuel`),
    sb(`downtime_events?${f}&select=asset_code,month,hours,criticality,cause`),
    sb(`device_alerts?${f}&select=device,site,severity,status,metric,value`),
    sb(`sla_contracts?${f}&select=service,target_pct,actual_pct,projected_pct,penalty_per_tenth_idr,penalty_cap_idr`),
    sb(`finance_settings?${f}&select=fuel_price_idr,downtime_rate_crit_idr,downtime_rate_high_idr,downtime_rate_norm_idr,idle_wacc_pct,mttr_target_hours,mttr_actual_hours,mttr_incidents_mtd,mttr_cost_idr_per_hour`),
    sb(`asset_financials?${f}&select=asset_code,asset_name,monthly_cost,status,criticality,book_value`),
    sb(`tickets?${f}&select=code,priority,status,title,asset,site,module`),
  ])
  return {
    assets, vehicles, downtime_events: downtime, device_alerts: alerts,
    sla_contracts: sla, finance_settings: settingsRows?.[0] || null,
    asset_financials: fin, tickets,
  }
}

const SYSTEM = (tenantName, data) => `Anda adalah asisten analitik AI di platform AtlasOne — sistem optimasi aset IT & armada untuk ${tenantName || 'tenant ini'}.

ATURAN:
- Jawab HANYA berdasarkan DATA di bawah. Jangan mengarang angka atau entitas yang tidak ada di data.
- Jika pertanyaan tidak bisa dijawab dari data, katakan terus terang ("Data untuk itu belum tersedia di sistem").
- Jawab dalam Bahasa Indonesia, ringkas dan langsung. Gunakan poin bila membantu.
- Antarmuka menampilkan jawaban sebagai teks kaya (rich text). Gunakan **tebal** untuk angka/nama penting, daftar "- " untuk poin, dan tabel Markdown ("| Kolom | ... |" dengan baris pemisah "| --- |") untuk ranking/perbandingan. Jangan berlebihan menebalkan — secukupnya agar rapi.
- Berikan langsung jawaban final untuk pengguna; jangan tampilkan langkah berpikir/penalaran internal Anda.
- Format rupiah seperti "Rp 1.250.000.000".
- Untuk kerugian downtime: rugi sebuah event = jam (hours) × tarif sesuai kritikalitas dari finance_settings
  (criticality 'critical'→downtime_rate_crit_idr, 'high'→downtime_rate_high_idr, 'normal'→downtime_rate_norm_idr). Hitung dan jumlahkan bila diminta.
- Bulan saat ini dalam dataset adalah '2026-05' (Mei 2026). "Minggu ini"/"bulan ini" mengacu ke periode Mei 2026.
- Saat menyebut angka penting, sebutkan sumbernya singkat (mis. "dari downtime_events", "dari device_alerts").

DATA (JSON, tenant ${tenantName || ''}):
${JSON.stringify(data)}`

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  if (!process.env.ANTHROPIC_API_KEY) {
    res.status(500).json({ error: 'ANTHROPIC_API_KEY belum diset di server (Vercel env). Tambahkan dulu lalu redeploy.' })
    return
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    res.status(500).json({ error: 'Konfigurasi Supabase tidak ditemukan di server.' }); return
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const { question, tenantId, tenantName, history } = body
    if (!question || !tenantId) { res.status(400).json({ error: 'question & tenantId wajib diisi' }); return }

    const data = await buildSnapshot(tenantId)

    // Map UI history → Claude messages; drop leading assistant turns so the
    // conversation starts with a user message.
    let messages = (Array.isArray(history) ? history : [])
      .filter(m => m && m.text && (m.role === 'user' || m.role === 'ai'))
      .slice(-8)
      .map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: String(m.text) }))
    while (messages.length && messages[0].role === 'assistant') messages.shift()
    messages.push({ role: 'user', content: String(question) })

    const client = new Anthropic() // reads ANTHROPIC_API_KEY from env
    // Thinking left off (default on Opus 4.8) to stay well within the serverless
    // time limit; the data is small and the system prompt forbids reasoning leakage.
    const response = await client.messages.create({
      model: 'claude-opus-4-8',
      max_tokens: 1500,
      system: SYSTEM(tenantName, data),
      messages,
    })

    const answer = response.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('\n')
      .trim()

    res.status(200).json({ answer: answer || '(tidak ada jawaban)' })
  } catch (e) {
    res.status(500).json({ error: e?.message || 'Kesalahan tak terduga di server' })
  }
}
