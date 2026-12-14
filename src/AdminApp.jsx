// ============================================================================
// ADMIN CONSOLE — pintu masuk Estrada (admin.estrada.test).
//
// Sifatnya lintas company. TIDAK ada satu pun layar operasional tenant di sini:
// dashboard, asset registry, alert center, ticketing, dan seluruh layar domain
// hanya bisa dilihat lewat SESI DUKUNGAN ke aplikasi produk.
//
// Karena itu shell ini juga tidak punya "tenant aktif" — tidak ada yang perlu
// dipilih, tidak ada yang bisa bocor.
// ============================================================================
import { useState } from 'react'
import {
  LayoutDashboard, Building2, CreditCard, Lock, Sliders, Boxes,
  Radio, KeyRound, Archive, Users, UserCog, LogOut, Menu, Shield, ChevronRight,
} from 'lucide-react'
import PlatformOverview from './screens/admin/PlatformOverview'
import { SupportSessions, TenantHealth, PlatformAudit } from './screens/admin/panels'
import EstradaUsers from './screens/admin/EstradaUsers'
import AiLimits from './screens/admin/AiLimits'
import CompanyUsers from './screens/admin/CompanyUsers'
import CompanyMaster from './screens/CompanyMaster'
import LicenseActivation from './screens/LicenseActivation'
import Subscriptions from './screens/Subscriptions'
import AiPackages from './screens/admin/AiPackages'
import { ROLE_META } from './lib/auth'
import { shellHost } from './lib/shell'

const NAV = [
  { sect: 'Ringkasan', items: [
    { id: 'overview', label: 'Ringkasan Platform', icon: LayoutDashboard, bc: ['Admin Console', 'Ringkasan Platform'] },
  ]},
  { sect: 'Pelanggan', items: [
    { id: 'company',  label: 'Company Master',      icon: Building2,  bc: ['Admin Console', 'Company Master'] },
    { id: 'subs',     label: 'Subscription / Paket', icon: CreditCard, bc: ['Admin Console', 'Subscription'] },
    { id: 'licenses', label: 'Lisensi & Aktivasi',   icon: KeyRound,   bc: ['Admin Console', 'Lisensi & Aktivasi'] },
    { id: 'co-users', label: 'Users & Roles Company', icon: UserCog,   bc: ['Admin Console', 'Users & Roles per Company'] },
  ]},
  { sect: 'AI', items: [
    { id: 'ai-limit', label: 'Kuota & Pemakaian AI', icon: Sliders, bc: ['Admin Console', 'Kuota & Pemakaian AI'] },
    { id: 'ai-pkg',   label: 'Package AI Analytics', icon: Boxes,   bc: ['Admin Console', 'Package AI Analytics'] },
  ]},
  { sect: 'Operasional Platform', items: [
    { id: 'health',   label: 'Kesehatan Tenant', icon: Radio,    bc: ['Admin Console', 'Kesehatan Tenant'] },
    { id: 'support-sessions', label: 'Sesi Dukungan', icon: KeyRound, bc: ['Admin Console', 'Sesi Dukungan'] },
    { id: 'audit',    label: 'Audit Platform',   icon: Archive,  bc: ['Admin Console', 'Audit Platform'] },
  ]},
  { sect: 'Internal', items: [
    { id: 'staff', label: 'Pengguna Estrada', icon: Users, bc: ['Admin Console', 'Pengguna Estrada'] },
  ]},
]
const ALL = NAV.flatMap(s => s.items)
const byId = id => ALL.find(i => i.id === id) || ALL[0]

export default function AdminApp({ tenants = [], auth, onLogout }) {
  const [nav, setNav] = useState('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const meta = ROLE_META[auth?.role] || ROLE_META.super_admin
  const cur = byId(nav)

  const go = id => { setNav(id); setSidebarOpen(false) }

  const Screen = () => {
    switch (nav) {
      case 'overview': return <PlatformOverview tenants={tenants} onNavigate={go} />
      case 'company':  return <CompanyMaster />
      case 'subs':     return <Subscriptions />
      case 'licenses': return <LicenseActivation />
      case 'co-users': return <CompanyUsers />
      case 'ai-limit': return <AiLimits tenants={tenants} />
      case 'ai-pkg':   return <AiPackages tenants={tenants} onNavigate={go} />
      case 'health':   return <TenantHealth />
      case 'support-sessions': return <SupportSessions />
      case 'audit':    return <PlatformAudit />
      case 'staff':    return <EstradaUsers />
      default:         return <PlatformOverview tenants={tenants} onNavigate={go} />
    }
  }

  return (
    <div className="app-wrap" onClick={() => { if (userMenu) setUserMenu(false) }}>
      <a href="#main-content" className="skip-link">Lewati ke konten utama</a>
      <div className={`sidebar-backdrop${sidebarOpen ? ' show' : ''}`} onClick={() => setSidebarOpen(false)} aria-hidden="true" />

      <aside className={`x-sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Navigasi Admin Console">
        <div className="logo-area">
          <div className="logo-icon" style={{ background: 'var(--text-300)' }}>E</div>
          <div className="logo-text">
            <div className="logo-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              ESTRADA
              <span style={{
                fontSize: 8, fontWeight: 700, letterSpacing: '.07em',
                background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
                color: 'var(--text-300)', padding: '1px 5px', borderRadius: 3, lineHeight: 1.6,
              }}>ADMIN</span>
            </div>
            <div className="logo-sub">Platform · lintas company</div>
          </div>
        </div>

        {NAV.map(s => (
          <div className="nav-sect" key={s.sect}>
            <span className="nav-sect-lbl">{s.sect}</span>
            {s.items.map(it => {
              const Icon = it.icon
              const active = nav === it.id
              return (
                <div key={it.id} className={`nav-item${active ? ' active' : ''}`} role="button" tabIndex={0}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => go(it.id)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(it.id) } }}>
                  <Icon size={15} aria-hidden="true" />
                  <span style={{ flex: 1 }}>{it.label}</span>
                </div>
              )
            })}
          </div>
        ))}

        <div className="nav-sect" style={{ marginTop: 'auto', borderTop: '1px solid var(--border-dim)', paddingTop: 12 }}>
          <div style={{ padding: '0 14px 10px', fontSize: 11, color: 'var(--text-300)', lineHeight: 1.55 }}>
            Data operasional pelanggan tidak dirender di sini. Buka lewat
            <b style={{ color: 'var(--text-200)' }}> sesi dukungan</b> dari Company Master.
          </div>
        </div>
      </aside>

      <div className="main-area">
        <div className="topbar">
          <button className="menu-btn" onClick={() => setSidebarOpen(o => !o)}
            aria-label="Buka menu navigasi" aria-expanded={sidebarOpen}>
            <Menu size={18} aria-hidden="true" />
          </button>
          <div className="breadcrumb">
            {cur.bc.map((b, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="bc-sep">/</span>}
                <span className={i === cur.bc.length - 1 ? 'bc-cur' : ''}>{b}</span>
              </span>
            ))}
          </div>

          <div className="topbar-right">
            <div className="tenant-pill" style={{ cursor: 'default' }} aria-label="Cakupan: lintas company">
              <Shield size={13} aria-hidden="true" />
              <span style={{ fontSize: 11.5 }}>Lintas semua company</span>
            </div>
            <div className="tenant-pill" style={{ cursor: 'default' }} title="Alamat shell">
              <span className="mono" style={{ fontSize: 10.5 }}>{shellHost('admin')}</span>
            </div>

            <div style={{ position: 'relative' }} onClick={e => e.stopPropagation()}>
              <button className="avatar" onClick={() => setUserMenu(o => !o)}
                aria-haspopup="menu" aria-expanded={userMenu} aria-label={`Menu pengguna: ${auth?.name}`}>
                {meta.initials}
              </button>
              {userMenu && (
                <div role="menu" aria-label="Menu pengguna" style={{
                  position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border-base)',
                  borderRadius: 'var(--radius)', minWidth: 220, zIndex: 50,
                  boxShadow: 'var(--shadow-md)', overflow: 'hidden',
                }}>
                  <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-dim)' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-100)' }}>{auth?.name}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 2 }}>{auth?.email}</div>
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8, fontSize: 10.5,
                      color: 'var(--cyan)', background: 'var(--cyan-dim)', padding: '2px 7px', borderRadius: 3,
                    }}>
                      <Shield size={11} aria-hidden="true" /> {meta.label}
                    </div>
                  </div>
                  <div role="menuitem" tabIndex={0} onClick={onLogout}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onLogout() } }}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 14px', fontSize: 12.5, cursor: 'pointer', color: 'var(--down)' }}>
                    <LogOut size={14} aria-hidden="true" /> Keluar
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <main className="content" id="main-content" tabIndex={-1}>
          <Screen />
        </main>
      </div>
    </div>
  )
}

/** Layar yang dilihat company user bila nekat membuka URL Admin Console. */
export function AdminDenied({ onBack, onLogout }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-base)', padding: 24 }}>
      <div className="card" style={{ maxWidth: 480, padding: '32px 32px 26px', textAlign: 'center' }}>
        <div style={{
          width: 42, height: 42, borderRadius: 10, display: 'grid', placeItems: 'center', margin: '0 auto 16px',
          background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
        }}>
          <Lock size={19} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 650, color: 'var(--text-100)' }}>
          Bukan halaman untuk pelanggan
        </h1>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text-300)', lineHeight: 1.6 }}>
          Admin Console hanya menerima akun internal Estrada.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button className="btn" onClick={onBack} style={{ gap: 6 }}>
            Kembali ke aplikasi <ChevronRight size={13} aria-hidden="true" />
          </button>
          <button className="btn-ghost" onClick={onLogout} style={{ gap: 6 }}>
            <LogOut size={13} aria-hidden="true" /> Keluar
          </button>
        </div>
        <div style={{
          marginTop: 20, paddingTop: 13, borderTop: '1px solid var(--border-dim)',
          fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.08em',
          textTransform: 'uppercase', color: 'var(--text-300)',
        }}>
          Berhenti di lapis: RBAC
        </div>
      </div>
    </div>
  )
}
