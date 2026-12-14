// ============================================================================
// Package AI Analytics per Company — Admin Console.
//
// Paket menentukan DUA hal sekaligus:
//   1. Jenis analisa yang dijalankan di menu AI & Analytics tenant (per modul)
//   2. PLAFON kuota AI Chat harian (FR-SPF-032) — batas per Company/Group/User
//      boleh lebih rendah, tidak boleh melebihi plafon ini.
//
// Karena itu layar ini dan "Kuota & Pemakaian AI" saling terkait: di sini
// plafonnya ditentukan, di sana nilai efektifnya disetel.
//
// Ganti paket selalu lewat dialog (PRD 8.3): klik tier tidak langsung
// menyimpan, karena satu salah klik bisa menurunkan paket dan memangkas kuota.
// ============================================================================
import { useMemo, useState } from 'react'
import { Brain, Check, AlertTriangle, ArrowRight, Plus, Minus } from 'lucide-react'
import {
  TIERS, TIER_OPTIONS, TIER_BY_KEY, ANALYSIS_BY_KEY, AI_MODULES, NO_TIER,
  loadTier, saveTier, ceilingOf, overCeiling, tierDiff, clampToCeiling, countOverCeiling,
} from '../../lib/aiPackages'
import { loadCompanies, companyMenus } from '../../lib/licensing'
import { loadAiConfig, DEFAULT_LIMITS } from '../../lib/aiSettings'
import { logAdmin } from '../../lib/adminAudit'

const n = v => Number(v || 0).toLocaleString('id-ID')
const LBL = { display:'block', fontSize:11, color:'var(--text-300)', marginBottom:6, letterSpacing:'.02em' }

/** Modul AI & Analytics yang dilisensi company ini. */
const aiModulesOf = c => {
  const menus = companyMenus(c)
  return AI_MODULES.filter(m => menus.has(m.key))
}

export default function AiPackages({ tenants = [], onNavigate }) {
  const companies = loadCompanies()
  const [bump, setBump] = useState(0)        // paksa hitung ulang setelah paket diganti
  const [dialog, setDialog] = useState(null) // { row, to }

  const tenantIdOf = c => tenants.find(t => t.name === c?.name)?.id ?? c?.id ?? null

  const rows = useMemo(() => companies.map(c => {
    const tid = tenantIdOf(c)
    const tier = loadTier(tid)
    const ceiling = ceilingOf(tier)
    const limit = { ...DEFAULT_LIMITS, ...loadAiConfig(tid).company }
    return { c, tid, tier, ceiling, limit, modules: aiModulesOf(c), over: tier !== NO_TIER.key && overCeiling(limit, ceiling) }
  }), [companies, tenants, bump])

  const overCount = rows.filter(r => r.over).length

  const apply = (row, to, reason) => {
    saveTier(row.tid, to)
    const before = TIER_BY_KEY[row.tier]?.name ?? row.tier
    const after  = TIER_BY_KEY[to]?.name ?? to
    const cl = ceilingOf(to)
    const clipped = TIER_BY_KEY[to].rank < TIER_BY_KEY[row.tier].rank && to !== NO_TIER.key
      ? clampToCeiling(row.tid, cl) : []
    logAdmin({
      action: 'Ubah Package AI', company: row.c.name, target: after,
      detail: `${before} → ${after} · plafon ${cl.maxHits} pertanyaan/hari · ${n(cl.maxTokens)} token/hari`
        + (clipped.length ? ` · kuota dipotong: ${clipped.join(', ')}` : '')
        + (reason ? ` · alasan: ${reason}` : ''),
    })
    setDialog(null)
    setBump(b => b + 1)
  }

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Package AI Analytics</h1>
        <div className="page-sub">
          Paket menentukan jenis analisa yang aktif <b>dan</b> plafon kuota AI Chat harian.
          Batas per company hanya boleh disetel di bawah plafonnya.
        </div>
      </div>

      {/* Katalog paket — apa isi tiap tier, dikelompokkan per modul */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: 14, marginBottom: 18 }}>
        {TIERS.map(t => (
          <div key={t.key} className="card" style={{ padding: '15px 17px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Brain size={15} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-100)' }}>{t.name}</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-300)' }}>
                {rows.filter(r => r.tier === t.key).length} company
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginBottom: 11, lineHeight: 1.5 }}>{t.desc}</div>

            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 11,
              background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)',
              borderRadius: 'var(--radius)', padding: '9px 11px',
            }}>
              <div>
                <div style={{ fontSize: 9.5, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text-300)' }}>Plafon tanya/hari</div>
                <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-100)', marginTop: 2 }}>{t.ceiling.maxHits}</div>
              </div>
              <div>
                <div style={{ fontSize: 9.5, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text-300)' }}>Plafon token/hari</div>
                <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-100)', marginTop: 2 }}>{n(t.ceiling.maxTokens)}</div>
              </div>
            </div>

            {AI_MODULES.map(m => {
              const keys = t.analyses.filter(k => ANALYSIS_BY_KEY[k]?.module === m.key)
              return (
                <div key={m.key} style={{ marginBottom: 9 }}>
                  <div style={{ fontSize: 9.5, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text-300)', marginBottom: 6 }}>
                    {m.name} ({keys.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {keys.map(k => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-200)' }}>{ANALYSIS_BY_KEY[k].name}</span>
                        <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-300)' }}>tiap {ANALYSIS_BY_KEY[k].window}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {/* Penetapan paket per company */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          <span className="sect-lbl">Paket per company</span>
          {overCount > 0 && (
            <span className="badge badge-critical" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={11} aria-hidden="true" /> {overCount} melebihi plafon
            </span>
          )}
          {onNavigate && (
            <button className="btn-sm-ghost" style={{ marginLeft: 'auto', gap: 5 }}
              onClick={() => onNavigate('ai-limit')}>
              Setel kuota <ArrowRight size={12} aria-hidden="true" />
            </button>
          )}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead>
              <tr>
                <th>Company</th><th>Modul</th><th>Paket aktif</th><th>Plafon tanya/hari</th><th>Plafon token/hari</th>
                <th>Kuota disetel</th><th>Ganti paket</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const none = r.tier === NO_TIER.key
                return (
                  <tr key={r.c.id}>
                    <td style={{ fontWeight: 600, color: 'var(--text-100)' }}>{r.c.name}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {r.modules.length
                          ? r.modules.map(m => <span key={m.key} className="badge badge-cyan" style={{ fontSize: 9.5 }}>{m.key === 'it' ? 'IT' : 'Fleet'}</span>)
                          : <span style={{ fontSize: 11, color: 'var(--text-300)' }}>—</span>}
                      </div>
                    </td>
                    <td>
                      {none
                        ? <span className="badge" style={{ color: 'var(--text-300)' }}>{NO_TIER.name}</span>
                        : <span className="badge badge-up" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Check size={10} aria-hidden="true" /> {TIER_BY_KEY[r.tier]?.name}
                          </span>}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>{none ? '—' : r.ceiling.maxHits}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{none ? '—' : n(r.ceiling.maxTokens)}</td>
                    <td className="mono" style={{ fontSize: 12, color: r.over ? 'var(--down)' : 'var(--text-200)' }}>
                      {none ? '—' : <>{r.limit.maxHits} · {n(r.limit.maxTokens)}</>}
                      {r.over && (
                        <div style={{ fontSize: 10.5, color: 'var(--down)', fontFamily: 'var(--font-sans)', marginTop: 2 }}>
                          melebihi plafon — akan dipangkas
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        {TIER_OPTIONS.map(t => (
                          <button key={t.key} className={`${r.tier === t.key ? 'btn-sm' : 'btn-sm-ghost'}`}
                            onClick={() => r.tier !== t.key && setDialog({ row: r, to: t.key })}
                            aria-pressed={r.tier === t.key}
                            aria-label={`Ganti paket ${r.c.name} ke ${t.name}`}>
                            {t.key === NO_TIER.key ? 'Nonaktif' : t.name}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 14, fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.55 }}>
        <Brain size={13} style={{ color: 'var(--cyan)', flex: 'none', marginTop: 2 }} aria-hidden="true" />
        <span>
          Menurunkan paket ikut menurunkan plafon. Bila batas yang sudah disetel melebihi plafon
          baru, nilainya dipotong otomatis ke plafon. Company berstatus Tidak aktif tidak melihat
          menu AI &amp; Analytics. Setiap penggantian paket tercatat di Audit Platform.
        </span>
      </div>

      {dialog && (
        <ChangeDialog row={dialog.row} initialTo={dialog.to}
          onClose={() => setDialog(null)} onSave={(to, reason) => apply(dialog.row, to, reason)} />
      )}
    </div>
  )
}

// ── Dialog Ganti Paket (PRD 8.3) ────────────────────────────────────────────
function ChangeDialog({ row, initialTo, onClose, onSave }) {
  const [to, setTo] = useState(initialTo)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')

  const from = row.tier
  const down = TIER_BY_KEY[to].rank < TIER_BY_KEY[from].rank
  const ownMods = new Set(row.modules.map(m => m.key))
  // Hanya analisa untuk modul yang dilisensi company yang relevan ditampilkan.
  const diff = tierDiff(from, to)
  const added = diff.added.filter(k => ownMods.has(ANALYSIS_BY_KEY[k].module))
  const removed = diff.removed.filter(k => ownMods.has(ANALYSIS_BY_KEY[k].module))
  const cFrom = ceilingOf(from), cTo = ceilingOf(to)
  const willClip = down && to !== NO_TIER.key ? countOverCeiling(row.tid, cTo) : 0

  const submit = e => {
    e.preventDefault()
    if (to === from) { onClose(); return }
    if (down && reason.trim().length < 5) { setErr('Turun paket wajib diberi alasan / nomor referensi — minimal 5 karakter.'); return }
    onSave(to, reason.trim())
  }

  const Item = ({ k, plus }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: plus ? 'var(--up)' : 'var(--down)' }}>
      {plus ? <Plus size={12} aria-hidden="true" /> : <Minus size={12} aria-hidden="true" />}
      <span>{ANALYSIS_BY_KEY[k].name}</span>
      <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>· {AI_MODULES.find(m => m.key === ANALYSIS_BY_KEY[k].module)?.name}</span>
    </div>
  )

  return (
    <div className="modal-back" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Ganti paket AI Analytics"
        onClick={e => e.stopPropagation()} onSubmit={submit} style={{ maxWidth: 540 }}>
        <div className="modal-hdr">
          <h2 className="modal-title">Ganti paket AI Analytics</h2>
          <div style={{ fontSize: 12, color: 'var(--text-300)', marginTop: 3 }}>
            {row.c.name} · saat ini <b>{TIER_BY_KEY[from].name}</b>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 16 }}>
          <div>
            <span style={LBL}>Paket tujuan</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {TIER_OPTIONS.map(t => (
                <button key={t.key} type="button" onClick={() => { setTo(t.key); setErr('') }}
                  className={`${to === t.key ? 'btn-sm' : 'btn-sm-ghost'}`} style={{ flex: 1 }}
                  aria-pressed={to === t.key}>
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span style={LBL}>Jenis analisa</span>
            {row.modules.length === 0
              ? <div style={{ fontSize: 12, color: 'var(--text-300)' }}>Company ini belum melisensi modul yang punya AI &amp; Analytics.</div>
              : added.length + removed.length === 0
                ? <div style={{ fontSize: 12, color: 'var(--text-300)' }}>Tidak ada perubahan analisa untuk modul company ini.</div>
                : <div style={{ display: 'grid', gap: 5 }}>
                    {added.map(k => <Item key={k} k={k} plus />)}
                    {removed.map(k => <Item key={k} k={k} />)}
                  </div>}
            {removed.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 6, lineHeight: 1.45 }}>
                Analisa yang dihentikan berhenti dijalankan. Riwayat anomalinya disimpan dan
                tampil lagi bila paket dinaikkan kembali.
              </div>
            )}
          </div>

          <div>
            <span style={LBL}>Plafon AI Chat per orang / hari</span>
            <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-100)' }}>
              {cFrom.maxHits} → <b>{cTo.maxHits}</b> pertanyaan · {n(cFrom.maxTokens)} → <b>{n(cTo.maxTokens)}</b> token
            </div>
            {to === NO_TIER.key && (
              <div style={{ fontSize: 11.5, color: 'var(--warn)', marginTop: 6 }}>
                Menu AI &amp; Analytics disembunyikan dari semua modul company ini.
              </div>
            )}
            {willClip > 0 && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 11.5, color: 'var(--down)', marginTop: 6 }}>
                <AlertTriangle size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
                <span>{willClip} lapis kuota (company/grup/user) melebihi plafon baru dan akan dipotong ke plafon.</span>
              </div>
            )}
          </div>

          <div>
            <label style={LBL} htmlFor="pkg-reason">
              Alasan / nomor referensi {down && <span style={{ color: 'var(--down)' }}>*</span>}
            </label>
            <input id="pkg-reason" className="input" value={reason}
              onChange={e => { setReason(e.target.value); setErr('') }}
              placeholder="mis. PO-2026-118 atau tiket CS #1234" />
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 5 }}>
              Tercatat di Audit Platform. {down ? 'Wajib untuk turun paket.' : 'Opsional untuk naik paket.'}
            </div>
            {err && <div style={{ fontSize: 11.5, color: 'var(--down)', marginTop: 5 }}>{err}</div>}
          </div>
        </div>

        <div className="modal-ftr">
          <button type="button" className="btn-ghost" onClick={onClose}>Batal</button>
          <button type="submit" className="btn" disabled={to === from}>Simpan perubahan</button>
        </div>
      </form>
    </div>
  )
}
