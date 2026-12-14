import { Database, Layers, PenTool, LayoutDashboard, BellRing, ChevronRight, Hash, CalendarDays, Type, Sigma } from 'lucide-react'

// Urutan langkah Analytics Studio. Dipakai di Beranda dan sebagai penunjuk posisi
// di setiap layar (bukan tab: setiap langkah adalah menu tersendiri).
export const STEPS = [
  { n: 1, id: 'esthink-admin', params: { _tab: 'sources' }, label: 'Sumber Data', icon: Database, who: 'Org Admin / Implementer', desc: 'Hubungkan ESTHINK, modul ESOPT, database, atau berkas. Dikelola di Data & Administration.' },
  { n: 2, id: 'esthink-bi-model', label: 'Model Data', icon: Layers, who: 'Org Admin / Data owner', desc: 'Pilih tabel, beri peran field, relasi, ukuran hitung, keamanan baris.' },
  { n: 3, id: 'esthink-bi-builder', label: 'Report Builder', icon: PenTool, who: 'Manager / Analyst', desc: 'Seret field ke visual, atur filter, buat alert per visual.' },
  { n: 4, id: 'esthink-bi-dash', label: 'Dashboard', icon: LayoutDashboard, who: 'Semua role sesuai akses', desc: 'Publikasikan, bagikan per role, jadwalkan, ekspor.' },
  { n: 5, id: 'esthink-alerts', label: 'Tindak lanjut', icon: BellRing, who: 'Outlet Manager / Operations', desc: 'Alert dari visual masuk Alert & Actions → Ticketing; AI Insight per dashboard.' },
]

export function StepBar({ current, onNavigate }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 14, padding: '8px 10px',
      background: 'var(--bg-elevated)', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }} aria-label="Alur Analytics Studio">
      {STEPS.slice(0, 4).map((s, i) => {
        const on = s.n === current; const Icon = s.icon
        return (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button className="btn-sm-ghost" data-variant="ghost" data-size="sm" onClick={() => onNavigate?.(s.id, s.params)} aria-current={on ? 'step' : undefined}
              style={{ color: on ? 'var(--cyan)' : 'var(--text-300)', fontWeight: on ? 700 : 500, gap: 6 }}>
              <span style={{ width: 18, height: 18, borderRadius: 9, display: 'grid', placeItems: 'center', fontSize: 10,
                background: on ? 'var(--cyan)' : 'var(--bg-overlay)', color: on ? '#fff' : 'var(--text-300)' }}>{s.n}</span>
              <Icon size={13}/>{s.label}
            </button>
            {i < 3 && <ChevronRight size={13} style={{ color: 'var(--text-300)' }}/>}
          </div>
        )
      })}
    </div>
  )
}

export const KIND_ICON = { date: CalendarDays, text: Type, number: Hash, calc: Sigma }

export function FieldChip({ field, kind, onAdd, draggable = true, active }) {
  const Icon = KIND_ICON[kind] || Type
  const color = kind === 'calc' ? '#8B5CF6' : kind === 'number' ? '#0EA5E9' : kind === 'date' ? '#F59E0B' : '#10B981'
  return (
    <div draggable={draggable} role="button" tabIndex={0}
      onDragStart={e => { e.dataTransfer.setData('text/bi-field', JSON.stringify({ id: field.id, role: kind === 'number' || kind === 'calc' ? 'measure' : 'dim' })); e.dataTransfer.effectAllowed = 'copy' }}
      onDoubleClick={onAdd} onKeyDown={e => { if (e.key === 'Enter') onAdd?.() }}
      title={`${field.label}${field.desc ? ' · ' + field.desc : ''} — seret ke visual, atau klik dua kali untuk menambah ke visual terpilih`}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderRadius: 6, cursor: 'grab', fontSize: 12,
        background: active ? 'rgba(99,102,241,.12)' : 'transparent', border: '1px solid transparent', color: 'var(--text-100)' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border-base)' }} onMouseLeave={e => { e.currentTarget.style.borderColor = 'transparent' }}>
      <Icon size={12} style={{ color, flexShrink: 0 }}/>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{field.label}</span>
    </div>
  )
}

export function Pill({ children, tone = 'neutral' }) {
  const c = { ok: 'badge-up', warn: 'badge-warn', bad: 'badge-down', neutral: 'badge-unknown', info: 'badge-info' }[tone]
  return <span className={`badge ${c}`}>{children}</span>
}

// Tombol di layar domain (Healthcare, Manufacturing, Building, Business Health): buka
// versi Studio dari layar itu, yang bisa disalin lalu diubah sendiri (FR-S03).
export function OpenInStudio({ onNavigate, tpl }) {
  return <button className="btn-sm-outline" data-variant="outline" data-size="sm" title="Buka versi yang bisa disalin dan diubah sendiri di Analytics Studio" onClick={() => onNavigate?.('esthink-bi-dash', { open: tpl })}><LayoutDashboard size={13}/> Buka di Studio</button>
}
