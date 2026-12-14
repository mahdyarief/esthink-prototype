// ============================================================================
// Settings ▸ Setting AI Limit (tenant) — PRD AI Chat v2.0 · PRD B, K24/K25.
//
// Company Admin membagi plafon bulanan dari Estrada ke penggunanya:
//   1. Pemakaian company bulan ini (baca saja): pertanyaan & dokumen terhadap
//      plafon, persentase, progress bar, tanggal reset, Mode AI.
//   2. Override per grup (master Grouping, berlaku juga untuk sub-grup) dan
//      per user (daftar user company). Tanpa override, user hanya dibatasi
//      plafon company (section Default per User dihapus, 30 Nov 2026).
//
// Satuan: pertanyaan/bulan dan dokumen/bulan. Token dan Mode statis tidak
// diatur di sini — keduanya milik Estrada di Admin Console. Tidak ada lapis
// yang boleh melewati plafon company.
// ============================================================================
import { useState, useEffect, useMemo, useRef } from 'react'
import { Brain, Building2, Users, User, Plus, Pencil, Trash2, X, Search, ChevronDown, Info, Lock } from 'lucide-react'
import {
  loadQuota, monthUsage, ymOf, nextReset, pct, quotaStatus, loadTenantLimits, saveTenantLimits, clampToPlafon,
} from '../lib/aiQuota'
import { loadGroups, flattenTree, pathOf } from '../lib/groups'
import { Users as UsersApi, AuditLogs } from '../lib/api'
import { canEditAiLimit } from '../lib/permissions'

const INPUT = {
  width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
  borderRadius: 'var(--radius)', padding: '8px 10px', fontSize: 12.5, color: 'var(--text-100)', outline: 'none', boxSizing: 'border-box',
}
const fmt = (v) => Number(v).toLocaleString('id-ID')
const UNIT = { q: 'pertanyaan', d: 'dokumen' }
const STATUS_TONE = { Normal: ['var(--up)', 'var(--up-dim)'], 'Mendekati batas': ['var(--warn)', 'var(--warn-dim)'], Habis: ['var(--down)', 'var(--down-dim)'], 'Belum diatur': ['var(--text-300)', 'var(--bg-overlay)'] }
const toNum = (v) => (v === '' || v == null ? null : Math.max(0, parseInt(v, 10) || 0))

export default function AILimitSettings({ tenantId, tenantName, role, user }) {
  const quota = useMemo(() => loadQuota(tenantId), [tenantId])
  const usage = useMemo(() => monthUsage(tenantName || String(tenantId), ymOf()), [tenantId, tenantName])
  const cap = { q: quota.maxQuestions ?? null, d: quota.maxDocs ?? null }
  const belumDiatur = cap.q == null || cap.d == null
  const canEdit = canEditAiLimit(tenantId, role)

  const [limits, setLimits] = useState(() => loadTenantLimits(tenantId))
  const [groups, setGroups] = useState([])
  const [users, setUsers] = useState([])
  const [modal, setModal] = useState(null)      // { scope:'grup'|'user', mode:'create'|'edit', id, q, d, err }
  const [del, setDel] = useState(null)          // { scope, id, label }
  const [toast, setToast] = useState('')

  const audit = (action, object_id, detail, actor) => AuditLogs.create(tenantId, {
    action, object_id, detail, ts: new Date().toISOString(), actor_user: actor || user?.name || 'Company Admin',
  }).catch(() => {})
  const flash = (t) => { setToast(t); setTimeout(() => setToast(''), 2600) }

  useEffect(() => {
    // Lapis yang melewati plafon (mis. plafon diturunkan Estrada) dipotong
    // otomatis dan dicatat di Audit Log tenant oleh Sistem.
    const { limits: fixed, cut } = clampToPlafon(loadTenantLimits(tenantId), quota)
    if (cut.length) {
      saveTenantLimits(tenantId, fixed)
      cut.forEach(c => audit('AI limit dipotong ke plafon', `${c.scope}:${c.id}`, `${UNIT[c.unit]}/bulan ${fmt(c.from)} → ${fmt(c.to)} (plafon company)`, 'Sistem'))
    }
    setLimits(fixed)
    setGroups(flattenTree(loadGroups(tenantId)))
    UsersApi.list(tenantId).then(d => setUsers((d || []).filter(u => u.status !== 'inactive'))).catch(() => setUsers([]))
  }, [tenantId])

  const persist = (next) => { setLimits(next); saveTenantLimits(tenantId, next) }
  const groupName = (id) => groups.find(g => g.id === id)?.name || id
  const groupFull = (id) => { const all = loadGroups(tenantId); return (pathOf(all, id) || []).map(g => g.name || g).join(' › ') || groupName(id) }

  // ── Validasi terhadap plafon company ─────────────────────────────────────
  // PRD B AC-1: nilai di atas plafon company ditolak.
  const capErr = (u, v) => (cap[u] != null && v != null && v > cap[u]) ? `Melebihi plafon company (${fmt(cap[u])})` : null

  const openCreate = (scope) => setModal({ scope, mode: 'create', id: '', q: '', d: '', err: {} })
  const openEdit = (scope, id) => {
    const v = (scope === 'grup' ? limits.groups : limits.users)[id] || {}
    setModal({ scope, mode: 'edit', id, q: v.q == null ? '' : String(v.q), d: v.d == null ? '' : String(v.d), err: {} })
  }
  const saveOverride = () => {
    const m = modal
    const q = toNum(m.q), d = toNum(m.d)
    const err = {}
    if (!m.id) err.id = m.scope === 'grup' ? 'Pilih grup' : 'Pilih user'
    if (q == null && d == null) err.both = 'Isi minimal satu batas. Kosongkan yang ingin mengikuti plafon company.'
    if (capErr('q', q)) err.q = capErr('q', q)
    if (capErr('d', d)) err.d = capErr('d', d)
    if (Object.keys(err).length) { setModal({ ...m, err }); return }
    const key = m.scope === 'grup' ? 'groups' : 'users'
    const extra = m.scope === 'user' ? (() => { const u = users.find(x => (x.code || x.email) === m.id); return { name: u?.name, email: u?.email } })() : {}
    persist({ ...limits, [key]: { ...limits[key], [m.id]: { q, d, ...extra } } })
    const label = m.scope === 'grup' ? groupName(m.id) : (extra.name || m.id)
    audit(m.mode === 'create' ? `Override AI limit ${m.scope} dibuat` : `Override AI limit ${m.scope} diubah`, label,
      `pertanyaan/bulan ${q == null ? 'ikut plafon' : fmt(q)} · dokumen/bulan ${d == null ? 'ikut plafon' : fmt(d)}`)
    flash(m.mode === 'create' ? `Override ${m.scope} dibuat` : `Override ${m.scope} diperbarui`)
    setModal(null)
  }
  const doDelete = () => {
    const key = del.scope === 'grup' ? 'groups' : 'users'
    const next = { ...limits[key] }; delete next[del.id]
    persist({ ...limits, [key]: next })
    audit(`Override AI limit ${del.scope} dihapus`, del.label, 'Kembali memakai batas grup / plafon company')
    flash(`Override ${del.scope} dihapus`)
    setDel(null)
  }

  const reset = nextReset()
  const status = belumDiatur ? 'Belum diatur' : quotaStatus(usage, quota)
  const [stC, stBg] = STATUS_TONE[status] || STATUS_TONE.Normal
  // Tanpa override, user hanya dibatasi plafon company.
  const defLabel = belumDiatur ? 'plafon company (belum diatur)' : `plafon company (${fmt(cap.q)} pertanyaan · ${fmt(cap.d)} dokumen per bulan)`

  const groupRows = Object.entries(limits.groups)
  const userRows = Object.entries(limits.users)
  const groupOpts = groups.filter(g => !limits.groups[g.id] || (modal?.mode === 'edit' && modal.id === g.id))
    .map(g => ({ value: g.id, label: g.name, depth: g.depth, sub: groupFull(g.id) }))
  const userOpts = users.filter(u => !limits.users[u.code || u.email] || (modal?.mode === 'edit' && modal.id === (u.code || u.email)))
    .map(u => ({ value: u.code || u.email, label: u.name || u.email, sub: u.email }))

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Setting AI Limit</h1>
        <div className="page-sub">Bagi plafon AI Chat bulanan company ke grup dan user · pertanyaan dan dokumen per bulan</div>
      </div>

      {!canEdit && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text-200)', background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '8px 12px', marginBottom: 14, maxWidth: 960 }}>
          <Lock size={13} style={{ color: 'var(--text-300)' }} /> Anda hanya bisa melihat pengaturan ini.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 960 }}>
        {/* ── 1. Pemakaian company bulan ini ─────────────────────────────── */}
        <div className="card p-[15px] gap-0">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <Building2 size={15} style={{ color: 'var(--cyan)' }} />
            <span className="sect-lbl">Pemakaian Company · {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</span>
            <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 700, color: stC, background: stBg, borderRadius: 999, padding: '3px 10px' }}>{status}</span>
          </div>
          {belumDiatur ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-200)', background: 'var(--bg-overlay)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
              Plafon AI Chat company belum diatur oleh Estrada. AI Chat terkunci sampai plafon diisi. Hubungi tim Estrada.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              {[['q', 'Pertanyaan', usage.q], ['d', 'Dokumen di-generate', usage.d]].map(([u, label, used]) => {
                const p = pct(used, cap[u])
                const color = p >= 100 ? 'var(--down)' : p >= 80 ? 'var(--warn)' : 'var(--cyan)'
                return (
                  <div key={u} style={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{label}</span>
                      <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color }}>{cap[u] === 0 ? 'Plafon 0' : `${p}%`}</span>
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-100)', fontFamily: 'var(--font-mono)', margin: '4px 0 8px' }}>
                      {fmt(used)} <span style={{ fontSize: 12, color: 'var(--text-300)', fontWeight: 500 }}>/ {fmt(cap[u])}</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--border-dim)', borderRadius: 4, overflow: 'hidden' }} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} terpakai`}>
                      <div style={{ width: `${Math.min(100, p)}%`, height: '100%', background: color, borderRadius: 4 }} />
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 6 }}>Sisa {fmt(Math.max(0, cap[u] - used))} {UNIT[u]} bulan ini</div>
                  </div>
                )
              })}
            </div>
          )}
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-200)', marginTop: 12 }}>
            <span>Reset kuota: <b>{reset.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}, 00.00 WIB</b></span>
            <span>Mode AI: <b>{quota.aiMode === 'static' ? 'Statis' : 'Cloud'}</b></span>
            {quota.aiMode !== 'static' && <span>Saat kuota habis: <b>{quota.staticOnExhaust ? 'dialihkan ke menu statis' : 'AI Chat dikunci'}</b></span>}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', fontSize: 11, color: 'var(--text-300)', marginTop: 8 }}>
            <Info size={12} style={{ flexShrink: 0, marginTop: 1 }} />
            Plafon, Mode AI, dan perilaku saat kuota habis diatur oleh Estrada. Hubungi tim Estrada untuk menaikkan plafon.
          </div>
        </div>

        {/* ── 3. Override per grup ───────────────────────────────────────── */}
        <OverrideTable icon={<Users size={15} style={{ color: 'var(--cyan)' }} />} title="Override per Grup"
          hint="Batas per user untuk anggota grup dari master Grouping, termasuk sub-grupnya."
          addLabel="Buat Override Grup" canEdit={canEdit} onAdd={() => openCreate('grup')}
          nameHeader="Nama Grup" rows={groupRows} defLabel={defLabel}
          renderName={(id) => <><div style={{ fontWeight: 600, color: 'var(--text-100)' }}>{groupName(id)}</div>
            {groupFull(id) !== groupName(id) && <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{groupFull(id)}</div>}</>}
          empty="Belum ada override grup. Anggota grup hanya dibatasi plafon company."
          onEdit={(id) => openEdit('grup', id)} onDelete={(id) => setDel({ scope: 'grup', id, label: groupName(id) })} />

        {/* ── 4. Override per user ───────────────────────────────────────── */}
        <OverrideTable icon={<User size={15} style={{ color: 'var(--cyan)' }} />} title="Override per User"
          hint="Batas khusus untuk user tertentu — mengalahkan override grup dan default."
          addLabel="Buat Override User" canEdit={canEdit} onAdd={() => openCreate('user')}
          nameHeader="Nama User" rows={userRows} defLabel={defLabel}
          renderName={(id, v) => <><div style={{ fontWeight: 600, color: 'var(--text-100)' }}>{v.name || id}</div>
            {v.email && <div style={{ fontSize: 10.5, color: 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>{v.email}</div>}</>}
          empty="Belum ada override user. User memakai batas grupnya, atau plafon company bila grupnya tidak punya override."
          onEdit={(id) => openEdit('user', id)} onDelete={(id) => setDel({ scope: 'user', id, label: limits.users[id]?.name || id })} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-300)' }}>
          <Brain size={13} style={{ color: 'var(--cyan)' }} />
          Urutan batas: override User → override Grup → plafon company. User biasa hanya melihat sisa kuotanya di AI Chat. Perubahan tercatat di Audit Log.
        </div>
      </div>

      {/* ── Modal override ───────────────────────────────────────────────── */}
      {modal && (
        <Overlay onClose={() => setModal(null)}>
          <div role="dialog" aria-modal="true" aria-label={modal.mode === 'create' ? `Buat Override ${modal.scope}` : `Ubah Override ${modal.scope}`}
            style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: 20, width: 480, maxWidth: '92vw' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-100)' }}>
                {modal.mode === 'create' ? 'Buat' : 'Ubah'} Override {modal.scope === 'grup' ? 'Grup' : 'User'}
              </h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" style={{ marginLeft: 'auto' }} onClick={() => setModal(null)}><X size={14} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-300)', marginBottom: 5 }}>{modal.scope === 'grup' ? 'Grup' : 'User'} <span style={{ color: 'var(--down)' }}>*</span></div>
                <SearchSelect value={modal.id} disabled={modal.mode === 'edit'} options={modal.scope === 'grup' ? groupOpts : userOpts}
                  placeholder={modal.scope === 'grup' ? 'Pilih grup…' : 'Pilih user…'}
                  searchPlaceholder={modal.scope === 'grup' ? 'Cari nama grup…' : 'Cari nama atau email…'}
                  emptyText={modal.scope === 'grup' ? 'Semua grup sudah punya override' : 'Semua user sudah punya override'}
                  onChange={v => setModal(m => ({ ...m, id: v, err: { ...m.err, id: null } }))} />
                {modal.err.id && <div style={{ fontSize: 10.5, color: 'var(--down)', marginTop: 3 }}>{modal.err.id}</div>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {['q', 'd'].map(u => (
                  <label key={u} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-300)' }}>Maksimal {UNIT[u]} / bulan</span>
                    <input className="input" type="number" min={0} value={modal[u]} placeholder={cap[u] != null ? `Ikut plafon (${fmt(cap[u])})` : 'Ikut plafon company'}
                      onChange={e => setModal(m => ({ ...m, [u]: e.target.value, err: { ...m.err, [u]: null, both: null } }))}
                      style={{ borderColor: modal.err[u] ? 'var(--down)' : 'var(--border-base)' }} />
                    {modal.err[u] ? <span style={{ fontSize: 10.5, color: 'var(--down)' }}>{modal.err[u]}</span>
                      : cap[u] != null && <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>Kosong = ikut {modal.scope === 'user' ? 'grup / ' : ''}plafon company · maks. {fmt(cap[u])}</span>}
                  </label>
                ))}
              </div>
              {modal.err.both && <div style={{ fontSize: 11, color: 'var(--down)' }}>{modal.err.both}</div>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button className="btn btn-sm-outline" onClick={() => setModal(null)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={saveOverride}>Simpan</button>
            </div>
          </div>
        </Overlay>
      )}

      {/* ── Konfirmasi hapus ─────────────────────────────────────────────── */}
      {del && (
        <Overlay onClose={() => setDel(null)}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: 20, width: 420, maxWidth: '92vw' }} onClick={e => e.stopPropagation()}>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-100)' }}>Hapus override {del.scope}?</h2>
            <div style={{ fontSize: 12, color: 'var(--text-300)', margin: '8px 0 16px', lineHeight: 1.55 }}>
              {del.scope === 'grup' ? 'Anggota grup' : 'User'} <b>{del.label}</b> akan kembali memakai {del.scope === 'user' ? 'batas grupnya, atau ' : ''}{defLabel}.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-sm-outline" onClick={() => setDel(null)}>Batal</button>
              <button className="btn btn-sm-primary" style={{ background: 'var(--down)', borderColor: 'var(--down)' }} onClick={doDelete}>Hapus</button>
            </div>
          </div>
        </Overlay>
      )}

      {toast && (
        <div role="status" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 70, background: 'var(--text-100)', color: 'var(--bg-surface)', borderRadius: 8, padding: '10px 14px', fontSize: 12.5, boxShadow: 'var(--shadow-md)' }}>{toast}</div>
      )}
    </div>
  )
}

function Overlay({ onClose, children }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>{children}</div>
}

function OverrideTable({ icon, title, hint, addLabel, canEdit, onAdd, nameHeader, rows, renderName, empty, onEdit, onDelete, defLabel }) {
  const cell = (v) => v == null ? <i style={{ color: 'var(--text-300)' }}>Ikut plafon</i> : <span style={{ fontFamily: 'var(--font-mono)' }}>{fmt(v)}</span>
  return (
    <div className="card p-[15px] gap-0">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{icon}<span className="sect-lbl">{title}</span></div>
          <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 4 }}>{hint}</div>
        </div>
        {canEdit && <button className="btn btn-sm-primary" style={{ marginLeft: 'auto', flexShrink: 0 }} onClick={onAdd}><Plus size={13} /> {addLabel}</button>}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div className="table-container"><table className="table dtable">
          <thead><tr>
            <th style={{ width: 40 }}>#</th><th>{nameHeader}</th><th>Maksimal pertanyaan/bulan</th><th>Maksimal dokumen/bulan</th>{canEdit && <th style={{ width: 120 }}>Aksi</th>}
          </tr></thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={canEdit ? 5 : 4} style={{ textAlign: 'center', padding: '22px 12px', color: 'var(--text-300)', fontSize: 12 }}>
                <div style={{ fontWeight: 600, color: 'var(--text-200)', marginBottom: 2 }}>Belum ada data</div>{empty}
                <div style={{ fontSize: 11, marginTop: 2 }}>Tanpa override berlaku {defLabel}.</div>
              </td></tr>
            )}
            {rows.map(([id, v], i) => (
              <tr key={id}>
                <td style={{ color: 'var(--text-300)' }}>{i + 1}</td>
                <td style={{ fontSize: 12.5 }}>{renderName(id, v)}</td>
                <td>{cell(v.q)}</td>
                <td>{cell(v.d)}</td>
                {canEdit && <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-sm-outline" onClick={() => onEdit(id)}><Pencil size={12} /> Edit</button>
                    <button className="btn btn-sm-ghost" aria-label="Hapus override" onClick={() => onDelete(id)}><Trash2 size={13} style={{ color: 'var(--down)' }} /></button>
                  </div>
                </td>}
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}

/** Dropdown dengan kotak cari. Opsi: { value, label, sub?, depth? }. */
function SearchSelect({ value, options, onChange, placeholder, searchPlaceholder, emptyText, disabled }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [open])
  const sel = options.find(o => o.value === value)
  const list = options.filter(o => !q || `${o.label} ${o.sub || ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen(o => !o); setQ('') }}
        className="input" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? .75 : 1 }}>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: sel ? 'var(--text-100)' : 'var(--text-300)' }}>
          {sel ? sel.label : placeholder}{sel?.sub && sel.sub !== sel.label ? <span style={{ color: 'var(--text-300)' }}> · {sel.sub}</span> : null}
        </span>
        {!disabled && <ChevronDown size={14} style={{ color: 'var(--text-300)' }} />}
      </button>
      {open && (
        <div style={{ position: 'absolute', zIndex: 5, top: 'calc(100% + 4px)', left: 0, right: 0, background: 'var(--bg-surface)', border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ position: 'relative', padding: 8, borderBottom: '1px solid var(--border-dim)' }}>
            <Search size={12} style={{ position: 'absolute', left: 17, top: 18, color: 'var(--text-300)' }} />
            <input className="input" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={searchPlaceholder} style={{ paddingLeft: 26 }} />
          </div>
          <div role="listbox" style={{ maxHeight: 220, overflowY: 'auto' }}>
            {list.length === 0 && <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-300)' }}>{q && options.length ? `Tidak ada yang cocok dengan "${q}"` : emptyText}</div>}
            {list.map(o => (
              <button key={o.value} type="button" role="option" aria-selected={o.value === value}
                onClick={() => { onChange(o.value); setOpen(false) }}
                style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', font: 'inherit',
                  padding: `7px 12px 7px ${12 + (q ? 0 : (o.depth || 0) * 14)}px`, background: o.value === value ? 'var(--cyan-dim)' : 'transparent' }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-100)' }}>{o.label}</div>
                {o.sub && o.sub !== o.label && <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{o.sub}</div>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
