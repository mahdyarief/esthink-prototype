// ============================================================================
// Pengguna Estrada — siapa yang boleh membuka Admin Console.
//
// CRUD penuh. MFA wajib (proposal butir 2a): akun tanpa MFA ditandai jelas dan
// tidak bisa dipakai masuk. Setiap perubahan tercatat di Audit Platform, karena
// menambah orang di sini berarti menambah orang yang bisa membuka sesi dukungan
// ke data seluruh pelanggan.
// ============================================================================
import { useEffect, useMemo, useState } from 'react'
import {
  Users, Plus, Edit2, Trash2, ShieldCheck, ShieldAlert, Search, KeyRound, X, Check, Minus,
} from 'lucide-react'
import { logAdmin } from '../../lib/adminAudit'
import { useFocusTrap } from '../../lib/a11y'
import {
  ADMIN_RESOURCES, ADMIN_RESOURCE_GROUPS, adminActionLabel, loadAdminRoles,
  getAdminPerms, saveAdminRole, removeAdminRole, adminPermSummary, canOpenSupport,
  isBuiltinRole, roleIdFrom,
} from '../../lib/adminPermissions'

const KEY = 'atlasone_estrada_users'
const uid = () => (globalThis.crypto?.randomUUID?.() || ('eu' + Math.random().toString(36).slice(2, 9)))

// Centang tiga-keadaan: penuh · sebagian · kosong.
function TriCheck({ state, onClick, label }) {
  return (
    <span role="checkbox" aria-checked={state === 'mixed' ? 'mixed' : state === 'on'} aria-label={label} tabIndex={0}
      onClick={onClick} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onClick() } }}
      style={{
        width: 18, height: 18, borderRadius: 5, cursor: 'pointer', flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: state === 'off' ? 'transparent' : 'var(--up)',
        border: '1.5px solid ' + (state === 'off' ? 'var(--border-bright)' : 'var(--up)'),
        color: '#fff',
      }}>
      {state === 'on' && <Check size={13} aria-hidden="true" />}
      {state === 'mixed' && <Minus size={13} aria-hidden="true" />}
    </span>
  )
}

const SEED = [
  { id: uid(), name: 'Estrada Admin', email: 'admin@estrada.test', role: 'super_admin', mfa: true,  active: true,  last: 'hari ini' },
  { id: uid(), name: 'Rina Kusuma',   email: 'rina@estrada.test',  role: 'support',     mfa: true,  active: true,  last: '2 hari lalu' },
  { id: uid(), name: 'Bagas Prakoso', email: 'bagas@estrada.test', role: 'sales',       mfa: false, active: true,  last: '9 hari lalu' },
]

const load = () => {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(r)) return r } catch {}
  try { localStorage.setItem(KEY, JSON.stringify(SEED)) } catch {}
  return SEED
}
const save = list => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch {} }

const LBL = { display: 'block', fontSize: 11, color: 'var(--text-300)', marginBottom: 6 }
const EMPTY = { name: '', email: '', role: 'support', mfa: true, active: true }

export default function EstradaUsers() {
  const [rows, setRows] = useState(load)
  const [tab, setTab] = useState('users')
  const [roles, setRoles] = useState(loadAdminRoles)
  const [roleForm, setRoleForm] = useState(null)   // { id, label, hint, perms, isNew }
  const [roleConfirm, setRoleConfirm] = useState(null)
  const [openRes, setOpenRes] = useState(() => new Set())
  const [q, setQ] = useState('')
  const [form, setForm] = useState(null)      // null = tertutup
  const [editId, setEditId] = useState(null)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState(null)
  const modalRef = useFocusTrap(!!form)

  useEffect(() => { save(rows) }, [rows])

  const roleLabel = id => roles.find(r => r.id === id)?.label ?? id
  const roleHint  = id => roles.find(r => r.id === id)?.hint ?? ''
  const userCount = id => rows.filter(u => u.role === id).length

  // ── Peran & permission ────────────────────────────────────────────────
  const openRolePerm = (r) => {
    setRoleForm({ id: r.id, label: r.label, hint: r.hint || '', perms: getAdminPerms(r.id), isNew: false })
    setOpenRes(new Set()); setErr('')
  }
  const openRoleNew = () => {
    setRoleForm({ id: '', label: '', hint: '', perms: getAdminPerms('__kosong__'), isNew: true })
    setOpenRes(new Set()); setErr('')
  }
  const toggleRes = (k) => setOpenRes(s2 => { const n = new Set(s2); n.has(k) ? n.delete(k) : n.add(k); return n })
  const togglePerm = (resKey, act) => setRoleForm(f => ({
    ...f, perms: { ...f.perms, [resKey]: { ...(f.perms[resKey] || {}), [act]: !(f.perms[resKey]?.[act]) } },
  }))
  const toggleResAll = (res) => setRoleForm(f => {
    const row = f.perms[res.key] || {}
    const all = res.actions.every(a => row[a])
    const next = { ...row }; res.actions.forEach(a => { next[a] = !all })
    return { ...f, perms: { ...f.perms, [res.key]: next } }
  })

  const submitRole = (e) => {
    e.preventDefault()
    const label = roleForm.label.trim()
    if (!label) { setErr('Nama peran wajib diisi.'); return }
    const id = roleForm.isNew ? roleIdFrom(label) : roleForm.id
    if (roleForm.isNew && roles.some(r => r.id === id)) { setErr('Peran dengan nama itu sudah ada.'); return }
    saveAdminRole(id, { label, hint: roleForm.hint.trim(), perms: roleForm.perms })
    setRoles(loadAdminRoles())
    const sum = adminPermSummary(roleForm.perms)
    logAdmin({
      action: roleForm.isNew ? 'Tambah peran internal' : 'Ubah permission peran internal',
      company: '—', target: label,
      detail: `${sum.count} izin · ${sum.screens}/${sum.total} layar${canOpenSupport(roleForm.perms) ? ' · boleh buka sesi dukungan' : ''}`,
    })
    setRoleForm(null); setErr('')
  }

  const removeRole = (r) => {
    removeAdminRole(r.id)
    setRoles(loadAdminRoles())
    logAdmin({ action: 'Hapus peran internal', company: '—', target: r.label })
    setRoleConfirm(null)
  }

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return rows
    return rows.filter(u => `${u.name} ${u.email} ${roleLabel(u.role)}`.toLowerCase().includes(t))
  }, [rows, q])

  const noMfa = rows.filter(u => u.active && !u.mfa).length

  const openNew  = () => { setForm({ ...EMPTY }); setEditId(null); setErr('') }
  const openEdit = u => { setForm({ ...u }); setEditId(u.id); setErr('') }
  const close    = () => { setForm(null); setEditId(null); setErr('') }

  const submit = e => {
    e.preventDefault()
    const name = form.name.trim(), email = form.email.trim().toLowerCase()
    if (!name) { setErr('Nama wajib diisi.'); return }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setErr('Format email belum benar.'); return }
    if (rows.some(u => u.email.toLowerCase() === email && u.id !== editId)) {
      setErr('Email itu sudah terdaftar.'); return
    }
    if (editId) {
      setRows(rs => rs.map(u => (u.id === editId ? { ...u, ...form, name, email } : u)))
      logAdmin({ action: 'Ubah pengguna Estrada', company: '—', target: email,
        detail: `${roleLabel(form.role)} · MFA ${form.mfa ? 'aktif' : 'belum'} · ${form.active ? 'aktif' : 'nonaktif'}` })
    } else {
      setRows(rs => [...rs, { ...form, name, email, id: uid(), last: 'belum pernah' }])
      logAdmin({ action: 'Tambah pengguna Estrada', company: '—', target: email,
        detail: `${roleLabel(form.role)} · MFA ${form.mfa ? 'aktif' : 'belum'}` })
    }
    close()
  }

  const remove = u => {
    setRows(rs => rs.filter(x => x.id !== u.id))
    logAdmin({ action: 'Hapus pengguna Estrada', company: '—', target: u.email, detail: roleLabel(u.role) })
    setConfirm(null)
  }

  const toggleMfa = u => {
    setRows(rs => rs.map(x => (x.id === u.id ? { ...x, mfa: !x.mfa } : x)))
    logAdmin({ action: u.mfa ? 'Nonaktifkan MFA' : 'Aktifkan MFA', company: '—', target: u.email,
      detail: u.mfa ? 'Akun tidak bisa dipakai masuk sampai MFA dipasang ulang' : 'MFA TOTP aktif' })
  }

  const toggleActive = u => {
    setRows(rs => rs.map(x => (x.id === u.id ? { ...x, active: !x.active } : x)))
    logAdmin({ action: u.active ? 'Nonaktifkan akun' : 'Aktifkan akun', company: '—', target: u.email })
  }

  return (
    <div>
      <div className="page-hdr" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Pengguna Estrada</h1>
          <div className="page-sub">
            {rows.filter(u => u.active).length} akun aktif · {roles.length} peran internal
            {noMfa > 0 && <> · <span style={{ color: 'var(--warn)' }}>{noMfa} belum memasang MFA</span></>}
          </div>
        </div>
        <button className="btn" onClick={tab === 'users' ? openNew : openRoleNew} style={{ gap: 6 }}>
          <Plus size={14} aria-hidden="true" /> {tab === 'users' ? 'Tambah pengguna' : 'Tambah peran'}
        </button>
      </div>

      {noMfa > 0 && (
        <div className="card" style={{
          padding: '11px 15px', marginBottom: 14, display: 'flex', gap: 9, alignItems: 'flex-start',
          borderLeft: '3px solid var(--warn)',
        }}>
          <ShieldAlert size={15} style={{ color: 'var(--warn)', flex: 'none', marginTop: 1 }} aria-hidden="true" />
          <div style={{ fontSize: 12.5, color: 'var(--text-200)', lineHeight: 1.55 }}>
            <b>{noMfa} akun aktif belum memasang MFA.</b> Setiap akun di sini bisa membuka sesi
            dukungan ke data seluruh pelanggan — MFA wajib sebelum akun dipakai.
          </div>
        </div>
      )}

      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border-dim)', padding: '0 15px' }}>
          {[['users', 'Pengguna'], ['roles', 'Peran & Permission']].map(([v, l]) => (
            <button key={v} onClick={() => setTab(v)} style={{
              padding: '11px 14px', background: 'transparent', border: 'none', cursor: 'pointer',
              borderBottom: tab === v ? '2px solid var(--cyan)' : '2px solid transparent',
              color: tab === v ? 'var(--cyan)' : 'var(--text-300)',
              fontSize: 12.5, fontFamily: 'var(--font-mono)', marginBottom: -1,
            }}>{l}</button>
          ))}
        </div>

        {tab === 'users' ? (<>
        <div style={{ padding: '11px 15px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 9 }}>
          <Search size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari nama, email, atau peran…"
            aria-label="Cari pengguna Estrada"
            style={{ border: 'none', background: 'transparent', padding: '4px 0', maxWidth: 320, outline: 'none', color: 'var(--text-100)', fontSize: 12.5 }} />
          <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-300)' }}>
            {list.length} dari {rows.length}
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead>
              <tr><th>Nama</th><th>Email</th><th>Peran</th><th>MFA</th><th>Status</th><th>Terakhir masuk</th><th style={{ textAlign: 'right' }}>Aksi</th></tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-300)', padding: 26 }}>
                  Tidak ada pengguna yang cocok.
                </td></tr>
              )}
              {list.map(u => (
                <tr key={u.id} style={u.active ? undefined : { opacity: .55 }}>
                  <td style={{ fontWeight: 600, color: 'var(--text-100)' }}>{u.name}</td>
                  <td className="mono" style={{ fontSize: 12 }}>{u.email}</td>
                  <td style={{ fontSize: 12 }} title={roleHint(u.role)}>{roleLabel(u.role)}</td>
                  <td>
                    <button className="btn-sm-ghost" onClick={() => toggleMfa(u)}
                      aria-label={`${u.mfa ? 'Nonaktifkan' : 'Aktifkan'} MFA untuk ${u.email}`}
                      style={{ gap: 5, padding: '2px 8px' }}>
                      {u.mfa
                        ? <><ShieldCheck size={12} style={{ color: 'var(--up)' }} aria-hidden="true" /><span style={{ color: 'var(--up)' }}>aktif</span></>
                        : <><ShieldAlert size={12} style={{ color: 'var(--down)' }} aria-hidden="true" /><span style={{ color: 'var(--down)' }}>belum</span></>}
                    </button>
                  </td>
                  <td>
                    <button className="btn-sm-ghost" onClick={() => toggleActive(u)} style={{ padding: '2px 8px' }}
                      aria-label={`${u.active ? 'Nonaktifkan' : 'Aktifkan'} akun ${u.email}`}>
                      <span className={u.active ? 'badge badge-up' : 'badge badge-critical'}>{u.active ? 'aktif' : 'nonaktif'}</span>
                    </button>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text-300)' }}>{u.last}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn-sm-ghost" onClick={() => openEdit(u)} aria-label={`Ubah ${u.email}`}>
                      <Edit2 size={12} aria-hidden="true" />
                    </button>
                    <button className="btn-sm-ghost" onClick={() => setConfirm(u)} aria-label={`Hapus ${u.email}`}
                      style={{ color: 'var(--down)' }}>
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        </>) : (
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead>
              <tr><th>Peran</th><th>Keterangan</th><th>Pengguna</th><th>Layar terbuka</th><th>Sesi dukungan</th><th style={{ textAlign: 'right' }}>Aksi</th></tr>
            </thead>
            <tbody>
              {roles.map(r => {
                const perms = getAdminPerms(r.id)
                const sum = adminPermSummary(perms)
                return (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, color: 'var(--text-100)' }}>
                      {r.label}
                      {!isBuiltinRole(r.id) && <span className="badge badge-cyan" style={{ marginLeft: 7, fontSize: 9.5 }}>custom</span>}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-300)' }}>{r.hint || '—'}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{userCount(r.id)}</td>
                    <td className="mono" style={{ fontSize: 12 }}>{sum.screens}/{sum.total}</td>
                    <td>
                      {canOpenSupport(perms)
                        ? <span className="badge badge-critical" title="Peran ini bisa melihat data operasional pelanggan">boleh</span>
                        : <span className="badge badge-unknown">tidak</span>}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button className="btn-sm-ghost" onClick={() => openRolePerm(r)} aria-label={`Ubah permission ${r.label}`}>
                        <Edit2 size={12} aria-hidden="true" />
                      </button>
                      <button className="btn-sm-ghost" disabled={isBuiltinRole(r.id) || userCount(r.id) > 0}
                        title={isBuiltinRole(r.id) ? 'Peran bawaan tidak bisa dihapus'
                          : userCount(r.id) > 0 ? 'Masih dipakai pengguna' : 'Hapus peran'}
                        onClick={() => setRoleConfirm(r)} aria-label={`Hapus peran ${r.label}`}
                        style={{ color: 'var(--down)' }}>
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
        )}
      </div>

      <div style={{ marginTop: 14, display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.55 }}>
        <KeyRound size={13} style={{ flex: 'none', marginTop: 2 }} aria-hidden="true" />
        <span>
          Peran internal menentukan layar Admin Console mana yang terbuka, dan siapa yang boleh
          membuka <b>sesi dukungan</b> — satu-satunya jalan melihat data operasional pelanggan.
          Karena itu izin <b>Buka sesi</b> dipisah dari <b>Lihat</b>: seseorang bisa memantau daftar
          sesi tanpa boleh memulainya. Setiap perubahan di layar ini tercatat di Audit Platform.
        </span>
      </div>

      {/* ── Form tambah / ubah ─────────────────────────────────── */}
      {form && (
        <div className="modal-back" onClick={close}>
          <form ref={modalRef} tabIndex={-1} className="modal" role="dialog" aria-modal="true"
            aria-label={editId ? 'Ubah pengguna Estrada' : 'Tambah pengguna Estrada'}
            onClick={e => e.stopPropagation()} onSubmit={submit} style={{ maxWidth: 480 }}>
            <div className="modal-hdr" style={{ display: 'flex', alignItems: 'center' }}>
              <h2 className="modal-title">{editId ? 'Ubah pengguna' : 'Tambah pengguna Estrada'}</h2>
              <button type="button" className="btn-sm-ghost" onClick={close}
                style={{ marginLeft: 'auto' }} aria-label="Tutup"><X size={14} aria-hidden="true" /></button>
            </div>

            <div className="modal-body" style={{ display: 'grid', gap: 14 }}>
              <div>
                <label style={LBL} htmlFor="eu-name">Nama</label>
                <input id="eu-name" className="input" value={form.name} autoFocus
                  onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setErr('') }}
                  placeholder="mis. Rina Kusuma" />
              </div>
              <div>
                <label style={LBL} htmlFor="eu-email">Email</label>
                <input id="eu-email" className="input" value={form.email} type="email"
                  onChange={e => { setForm(f => ({ ...f, email: e.target.value })); setErr('') }}
                  placeholder="nama@estrada.test" />
              </div>
              <div>
                <label style={LBL} htmlFor="eu-role">Peran internal</label>
                <select id="eu-role" className="select" value={form.role}
                  onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
                <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 5 }}>
                  {roleHint(form.role)}
                  {canOpenSupport(getAdminPerms(form.role)) && (
                    <span style={{ color: 'var(--warn)' }}> · peran ini boleh membuka sesi dukungan</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-200)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.mfa}
                    onChange={e => setForm(f => ({ ...f, mfa: e.target.checked }))} />
                  MFA TOTP terpasang
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-200)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.active}
                    onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
                  Akun aktif
                </label>
              </div>

              {!form.mfa && (
                <div style={{
                  display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5,
                  color: 'var(--warn)', lineHeight: 1.5, background: 'var(--bg-overlay)',
                  border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '9px 11px',
                }}>
                  <ShieldAlert size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
                  <span>Tanpa MFA, akun ini tidak bisa dipakai masuk ke Admin Console.</span>
                </div>
              )}

              {err && <div style={{ fontSize: 12, color: 'var(--down)' }}>{err}</div>}
            </div>

            <div className="modal-ftr">
              <button type="button" className="btn-ghost" onClick={close}>Batal</button>
              <button type="submit" className="btn">{editId ? 'Simpan' : 'Tambah'}</button>
            </div>
          </form>
        </div>
      )}

      {/* -- Peran & permission: pohon izin per layar -------------- */}
      {roleForm && (
        <div className="modal-back" onClick={() => { setRoleForm(null); setErr('') }}>
          <form className="modal" role="dialog" aria-modal="true"
            aria-label={roleForm.isNew ? 'Tambah peran internal' : 'Ubah permission peran'}
            onClick={e => e.stopPropagation()} onSubmit={submitRole} style={{ maxWidth: 560 }}>
            <div className="modal-hdr" style={{ display: 'flex', alignItems: 'center' }}>
              <h2 className="modal-title">{roleForm.isNew ? 'Tambah peran internal' : `Permission — ${roleForm.label}`}</h2>
              <button type="button" className="btn-sm-ghost" onClick={() => { setRoleForm(null); setErr('') }}
                style={{ marginLeft: 'auto' }} aria-label="Tutup"><X size={14} aria-hidden="true" /></button>
            </div>

            <div className="modal-body" style={{ display: 'grid', gap: 13 }}>
              <div>
                <label style={LBL} htmlFor="er-label">Nama peran</label>
                <input id="er-label" className="input" value={roleForm.label} autoFocus
                  disabled={!roleForm.isNew && isBuiltinRole(roleForm.id)}
                  onChange={e => { setRoleForm(f => ({ ...f, label: e.target.value })); setErr('') }}
                  placeholder="mis. Billing Ops" />
                {!roleForm.isNew && isBuiltinRole(roleForm.id) && (
                  <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 5 }}>
                    Peran bawaan — namanya tetap, permission-nya tetap bisa diubah.
                  </div>
                )}
              </div>
              <div>
                <label style={LBL} htmlFor="er-hint">Keterangan</label>
                <input id="er-hint" className="input" value={roleForm.hint}
                  onChange={e => setRoleForm(f => ({ ...f, hint: e.target.value }))}
                  placeholder="satu kalimat, muncul di daftar peran" />
              </div>

              {canOpenSupport(roleForm.perms) && (
                <div style={{
                  display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5, color: 'var(--warn)',
                  lineHeight: 1.5, background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)',
                  borderRadius: 'var(--radius)', padding: '9px 11px',
                }}>
                  <ShieldAlert size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
                  <span>Peran ini boleh membuka sesi dukungan, artinya bisa melihat data operasional seluruh pelanggan.</span>
                </div>
              )}

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-100)' }}>Permission per layar</span>
                  <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>· induk mencakup semua aksi</span>
                  <button type="button" className="btn-sm-ghost" style={{ marginLeft: 'auto', fontSize: 10.5, padding: '2px 8px' }}
                    onClick={() => setOpenRes(p2 => p2.size === ADMIN_RESOURCES.length ? new Set() : new Set(ADMIN_RESOURCES.map(r => r.key)))}>
                    {openRes.size === ADMIN_RESOURCES.length ? 'Tutup semua' : 'Buka semua'}
                  </button>
                </div>
                <div style={{ border: '1px solid var(--border-dim)', borderRadius: 8, padding: '4px 2px', maxHeight: '42vh', overflowY: 'auto' }}>
                  {ADMIN_RESOURCE_GROUPS.map(g => (
                    <div key={g}>
                      <div style={{ padding: '8px 8px 3px', fontSize: 9.5, fontWeight: 700, color: 'var(--text-300)', textTransform: 'uppercase', letterSpacing: '.07em' }}>{g}</div>
                      {ADMIN_RESOURCES.filter(r => r.group === g).map(res => {
                        const row = roleForm.perms[res.key] || {}
                        const on = res.actions.filter(a => row[a]).length
                        const state = on === 0 ? 'off' : on === res.actions.length ? 'on' : 'mixed'
                        const open = openRes.has(res.key)
                        return (
                          <div key={res.key}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px' }}>
                              <button type="button" onClick={() => toggleRes(res.key)} aria-expanded={open}
                                aria-label={`${open ? 'Tutup' : 'Buka'} ${res.label}`}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-300)', width: 16, padding: 0 }}>
                                {open ? '▾' : '▸'}
                              </button>
                              <TriCheck state={state} onClick={() => toggleResAll(res)} label={`${res.label} — semua aksi`} />
                              <span style={{ fontSize: 12.5, color: 'var(--text-100)', cursor: 'pointer' }} onClick={() => toggleRes(res.key)}>{res.label}</span>
                              <span className="mono" style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-300)' }}>{on}/{res.actions.length}</span>
                            </div>
                            {open && res.actions.map(a => (
                              <div key={a} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px 4px 40px' }}>
                                <TriCheck state={row[a] ? 'on' : 'off'} onClick={() => togglePerm(res.key, a)}
                                  label={`${res.label} — ${adminActionLabel(a)}`} />
                                <span style={{ fontSize: 12.5, color: a === 'open' ? 'var(--warn)' : 'var(--text-200)' }}>
                                  {adminActionLabel(a)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {err && <div style={{ fontSize: 12, color: 'var(--down)' }}>{err}</div>}
            </div>

            <div className="modal-ftr">
              <button type="button" className="btn-ghost" onClick={() => { setRoleForm(null); setErr('') }}>Batal</button>
              <button type="submit" className="btn">{roleForm.isNew ? 'Tambah' : 'Simpan'}</button>
            </div>
          </form>
        </div>
      )}

      {/* -- Konfirmasi hapus peran --------------------------------- */}
      {roleConfirm && (
        <div className="modal-back" onClick={() => setRoleConfirm(null)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-label="Konfirmasi hapus peran"
            onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-hdr"><h2 className="modal-title">Hapus peran?</h2></div>
            <div className="modal-body" style={{ fontSize: 13, color: 'var(--text-200)', lineHeight: 1.6 }}>
              Peran <b style={{ color: 'var(--text-100)' }}>{roleConfirm.label}</b> akan dihapus beserta
              seluruh permission-nya. Peran ini sedang tidak dipakai pengguna manapun.
            </div>
            <div className="modal-ftr">
              <button className="btn-ghost" onClick={() => setRoleConfirm(null)}>Batal</button>
              <button className="btn" style={{ background: 'var(--down)', borderColor: 'var(--down)' }}
                onClick={() => removeRole(roleConfirm)}>Hapus</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Konfirmasi hapus ───────────────────────────────────── */}
      {confirm && (
        <div className="modal-back" onClick={() => setConfirm(null)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-label="Konfirmasi hapus"
            onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <div className="modal-hdr"><h2 className="modal-title">Hapus pengguna?</h2></div>
            <div className="modal-body" style={{ fontSize: 13, color: 'var(--text-200)', lineHeight: 1.6 }}>
              <b style={{ color: 'var(--text-100)' }}>{confirm.name}</b> ({confirm.email}) akan kehilangan
              akses ke Admin Console. Sesi dukungan yang sedang berjalan atas namanya tetap tercatat di audit.
            </div>
            <div className="modal-ftr">
              <button className="btn-ghost" onClick={() => setConfirm(null)}>Batal</button>
              <button className="btn" style={{ background: 'var(--down)', borderColor: 'var(--down)' }}
                onClick={() => remove(confirm)}>Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
