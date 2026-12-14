// ============================================================================
// ESTHINK — shared UI primitives
// Every ESTHINK screen composes these so the module stays visually consistent
// and inherits the ESOPT design language (styles.css tokens + .esthink-theme).
// Principles baked in: Methodology-before-metric, Data-quality-is-a-feature,
// complete states (loading / empty / error / success / confirmation).
// ============================================================================
import { useState, useEffect, useRef, cloneElement, useId, createContext, useContext } from 'react'
import {
  Info, X, Check, AlertTriangle, CheckCircle2, Inbox, RefreshCw, Search,
  ChevronDown, Sparkles,
} from 'lucide-react'
import { QUALITY_META } from '../../lib/esthinkData'
import { useFocusTrap, onActivateKey } from '../../lib/a11y'

// Secondary-tab context: a hub sets this so each sub-screen's EsthinkPage header
// renders the shared tab bar (used to consolidate related screens into one page).
export const EsthinkTabsContext = createContext(null)

// ── Brand pill + page shell ─────────────────────────────────────────────────
export function BrandPill({ size = 10 }) {
  return (
    <span style={{
      fontSize:size, fontWeight:700, letterSpacing:'0.08em',
      background:'linear-gradient(90deg,#5821B6,#818CF8)',
      color:'#fff', padding:'2px 8px', borderRadius:4, lineHeight:1.6,
    }}>ESTHINK</span>
  )
}

// Page wrapper — applies the ESTHINK theme + a consistent branded header.
// If rendered inside a hub (EsthinkTabsContext present), a secondary tab bar is
// shown under the header so related screens read as one consolidated page.
export function EsthinkPage({ title, subtitle, domain = 'Retail & F&B', actions, children, right }) {
  const tabCtx = useContext(EsthinkTabsContext)
  return (
    <div className="esthink-theme">
      {tabCtx && (
        <div className="tabs" style={{ marginBottom: 14 }}>
          <div role="tablist" data-variant="line" aria-orientation="horizontal" aria-label="Bagian halaman"
            style={{ display:'flex', gap:2, borderBottom:'1px solid var(--border-dim)', overflowX:'auto' }}>
            {tabCtx.tabs.map(t => {
              const on = tabCtx.activeTab === t.id
              return (
                <button key={t.id} type="button" onClick={() => tabCtx.onTab(t.id)} role="tab" aria-selected={on} data-state={on ? 'active' : 'inactive'}
                  style={{ padding:'9px 15px', background:'transparent', border:'none', whiteSpace:'nowrap',
                    borderBottom: on ? '2px solid var(--cyan)' : '2px solid transparent',
                    color: on ? 'var(--cyan)' : 'var(--text-300)', cursor:'pointer', fontSize:12.5,
                    fontWeight: on ? 600 : 500, marginBottom:-1, display:'flex', alignItems:'center', gap:6 }}>
                  {t.label}
                  {t.badge != null && <span className="badge badge-unknown" style={{ margin:0 }}>{t.badge}</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:16, flexWrap:'wrap' }}>
        <div style={{ minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
            <BrandPill/>
            <span style={{ fontSize:10, color:'var(--text-300)' }}>{domain}</span>
          </div>
          <h1 className="page-title">{title}</h1>
          {subtitle && <div className="page-sub">{subtitle}</div>}
        </div>
        {(actions || right) && <div style={{ display:'flex', gap:8, alignItems:'center', flexShrink:0 }}>{actions || right}</div>}
      </div>
      {children}
    </div>
  )
}

// ── Methodology tooltip (Methodology-before-metric, FR-J05) ─────────────────
export function MethodologyTip({ meta }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    window.addEventListener('mousedown', h)
    return () => window.removeEventListener('mousedown', h)
  }, [open])
  if (!meta) return null
  return (
    <span ref={ref} style={{ position:'relative', display:'inline-flex' }}>
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        aria-label="Lihat metodologi & kualitas data"
        title="Metodologi & kualitas data"
        className="btn-icon-ghost" data-variant="ghost" data-size="icon-sm"
        style={{ padding:2, height:'auto', minHeight:0, width:'auto', background:'transparent', border:'none', cursor:'pointer', color:'var(--text-300)', lineHeight:0 }}
      >
        <Info size={12}/>
      </button>
      {open && (
        <div role="tooltip" style={{
          position:'absolute', top:'calc(100% + 6px)', right:0, zIndex:60, width:250,
          background:'var(--bg-elevated)', border:'1px solid var(--border-base)',
          borderRadius:8, boxShadow:'var(--shadow-lg)', padding:'11px 13px', textAlign:'left',
          fontFamily:'var(--font-body)',
        }}>
          <div style={{ fontSize:9.5, fontFamily:'var(--font-mono)', letterSpacing:'.1em', color:'var(--text-300)', textTransform:'uppercase', marginBottom:6 }}>Metodologi</div>
          {[['Formula', meta.formula], ['Coverage', meta.coverage], ['Freshness', meta.freshness]].map(([k,v]) => (
            <div key={k} style={{ display:'flex', gap:8, marginBottom:4 }}>
              <span style={{ fontSize:10.5, color:'var(--text-300)', width:64, flexShrink:0 }}>{k}</span>
              <span style={{ fontSize:11, color:'var(--text-100)' }}>{v}</span>
            </div>
          ))}
          {meta.caveat && (
            <div style={{ marginTop:8, paddingTop:8, borderTop:'1px solid var(--border-dim)', display:'flex', gap:6 }}>
              <AlertTriangle size={12} style={{ color:'var(--warn)', flexShrink:0, marginTop:1 }}/>
              <span style={{ fontSize:10.5, color:'var(--text-200)', lineHeight:1.5 }}>{meta.caveat}</span>
            </div>
          )}
        </div>
      )}
    </span>
  )
}

// ── Data-quality badge (FR-B09) ─────────────────────────────────────────────
export function QualityBadge({ level = 'good', small }) {
  const m = QUALITY_META[level] || QUALITY_META.good
  const cls = m.color === 'up' ? 'badge-up' : m.color === 'warn' ? 'badge-warn' : 'badge-down'
  return <span className={`badge ${cls}`} title={m.note} style={small ? { fontSize:8.5, padding:'1px 5px' } : undefined}>{m.label}</span>
}

// Freshness dot — green (<60s) / amber (<10m) / red (stale/null)
export function FreshnessDot({ seconds, label }) {
  const cls = seconds == null ? 'down' : seconds < 60 ? 'up' : seconds < 600 ? 'warn' : 'down'
  const txt = label ?? (seconds == null ? 'stale' : seconds < 60 ? `${seconds}s` : `${Math.round(seconds/60)}m`)
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>
      <span className={`dot ${cls}`}/> {txt}
    </span>
  )
}

// ── KPI card with methodology + quality + freshness ─────────────────────────
export function KpiCard({ label, value, sub, tone = 'cyan', icon, methodology, quality, freshnessSec, na }) {
  const color = { cyan:'var(--cyan)', up:'var(--up)', down:'var(--down)', warn:'var(--warn)', text:'var(--text-100)' }[tone] || 'var(--cyan)'
  const Icon = icon
  return (
    <div className={`card kpi c-${tone === 'text' ? 'cyan' : tone}`} style={{ padding:'14px 16px 12px' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8, gap:6 }}>
        <span className="kpi-label" style={{ margin:0 }}>{label}</span>
        <div style={{ display:'flex', alignItems:'center', gap:4 }}>
          {quality && <QualityBadge level={quality} small/>}
          {methodology && <MethodologyTip meta={methodology}/>}
        </div>
      </div>
      <div className="kpi-value" style={{ color: na ? 'var(--text-300)' : color, fontSize: String(value).length > 7 ? 20 : 26 }}>
        {na ? 'N/A' : value}
      </div>
      {sub && <div style={{ fontSize:11, color:'var(--text-300)', marginTop:3, display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>{sub}</div>}
      {freshnessSec !== undefined && <div style={{ marginTop:6 }}><FreshnessDot seconds={freshnessSec}/></div>}
      {Icon && <Icon size={40} className="kpi-icon"/>}
    </div>
  )
}

// ── Status / severity badges ────────────────────────────────────────────────
const SOURCE_STATUS = {
  active:  ['badge-up', 'Active'], offline: ['badge-unknown', 'Offline'],
  error:   ['badge-critical', 'Error'], stale: ['badge-warn', 'Stale'],
  // Collector yang menangani source ini sedang putus, jadi kondisi perangkat
  // TIDAK diketahui — berbeda dari perangkat yang jelas-jelas error.
  unknown: ['badge-unknown', 'Tidak diketahui'],
}
export function SourceStatusBadge({ status }) {
  const [cls, txt] = SOURCE_STATUS[status] || ['badge-unknown', status]
  return <span className={`badge ${cls}`}>{txt}</span>
}
const SEV = { critical:['badge-critical','Critical'], warning:['badge-warn','Warning'], info:['badge-info','Info'] }
export function SeverityBadge({ sev }) {
  const [cls, txt] = SEV[sev] || ['badge-unknown', sev]
  return <span className={`badge ${cls}`}>{txt}</span>
}
const ALERT_ST = {
  open:['badge-info','Open'], acknowledged:['badge-warn','Acknowledged'],
  in_progress:['badge-info','In Progress'], resolved:['badge-up','Resolved'],
  closed:['badge-unknown','Closed'], reopened:['badge-warn','Reopened'],
}
export function AlertStatusBadge({ status }) {
  const [cls, txt] = ALERT_ST[status] || ['badge-unknown', status]
  return <span className={`badge ${cls}`}>{txt}</span>
}

// ── Section card (titled panel) ─────────────────────────────────────────────
export function SectionCard({ title, sub, actions, children, pad = true, style }) {
  return (
    <div className="card" style={{ padding:0, overflow:'hidden', ...style }}>
      {(title || actions) && (
        <header style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between', gap:10 }}>
          <div>
            {title && <div className="sect-lbl" data-title>{title}</div>}
            {sub && <div style={{ fontSize:11, color:'var(--text-300)', marginTop:3 }}>{sub}</div>}
          </div>
          {actions && <div className="card-action" style={{ display:'flex', gap:8, alignItems:'center' }}>{actions}</div>}
        </header>
      )}
      <section style={{ padding: pad ? 16 : 0, overflowX:'auto' }}>{children}</section>
    </div>
  )
}

// ── States: loading / empty / error ─────────────────────────────────────────
export function TableSkeleton({ cols = 5, rows = 6 }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} style={{ padding:'12px 14px' }}>
              <div className="skeleton" style={{
                height:11, borderRadius:4, width: c === 0 ? '70%' : '45%',
                background:'linear-gradient(90deg,var(--bg-overlay) 25%,var(--bg-hover) 37%,var(--bg-overlay) 63%)',
                backgroundSize:'400px 100%', animation:'shimmer 1.3s infinite linear',
              }}/>
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

export function EmptyState({ icon:Icon = Inbox, title = 'Belum ada data', hint, action }) {
  return (
    <div className="empty" style={{ textAlign:'center', padding:'44px 20px', color:'var(--text-300)' }}>
      <figure><Icon size={30} style={{ opacity:.4, marginBottom:10 }}/></figure>
      <div style={{ fontSize:13.5, color:'var(--text-200)', fontWeight:500, marginBottom:4 }}>{title}</div>
      {hint && <div style={{ fontSize:12, maxWidth:340, margin:'0 auto 14px' }}>{hint}</div>}
      {action}
    </div>
  )
}

export function ErrorState({ message = 'Gagal memuat data', onRetry }) {
  return (
    <div className="empty" style={{ textAlign:'center', padding:'44px 20px' }}>
      <figure><AlertTriangle size={30} style={{ color:'var(--down)', opacity:.7, marginBottom:10 }}/></figure>
      <div style={{ fontSize:13.5, color:'var(--text-100)', fontWeight:500, marginBottom:4 }}>Terjadi kesalahan</div>
      <div style={{ fontSize:12, color:'var(--text-300)', maxWidth:360, margin:'0 auto 14px' }}>{message}</div>
      {onRetry && <button className="btn-sm-outline" data-variant="outline" data-size="sm" onClick={onRetry}><RefreshCw size={12}/> Coba lagi</button>}
    </div>
  )
}

// Low-sample warning banner (FR-G05)
export function InlineNotice({ tone = 'warn', icon:Icon = AlertTriangle, children }) {
  const c = { warn:['var(--warn-dim)','rgba(245,158,11,.25)','var(--warn)'], info:['var(--info-dim)','rgba(59,130,246,.22)','var(--info)'], down:['var(--down-dim)','rgba(220,38,38,.22)','var(--down)'], up:['var(--up-dim)','rgba(20,184,166,.3)','#0F766E'] }[tone]
  return (
    <div className="alert" style={{ display:'flex', alignItems:'flex-start', gap:9, padding:'9px 13px', background:c[0], border:`1px solid ${c[1]}`, borderRadius:'var(--radius)', fontSize:12, color:'var(--text-200)', lineHeight:1.5 }}>
      <Icon size={14} style={{ color:c[2], flexShrink:0, marginTop:1 }}/>
      <section><div>{children}</div></section>
    </div>
  )
}

// AI narrative insight block (FR-K09) — clearly evidence-cited & reviewable.
export function AiNarrative({ children, cites }) {
  return (
    <div style={{ border:'1px dashed rgba(88,33,182,.35)', background:'rgba(88,33,182,.05)', borderRadius:8, padding:'12px 14px' }}>
      <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:6 }}>
        <Sparkles size={13} style={{ color:'#5821B6' }}/>
        <span style={{ fontSize:10, fontFamily:'var(--font-mono)', letterSpacing:'.08em', textTransform:'uppercase', color:'#5821B6', fontWeight:600 }}>AI Narrative Insight</span>
        <span className="badge badge-cyan" style={{ marginLeft:'auto' }}>Perlu review</span>
      </div>
      <div style={{ fontSize:12.5, color:'var(--text-200)', lineHeight:1.6 }}>{children}</div>
      {cites && <div style={{ marginTop:8, fontSize:10.5, color:'var(--text-300)' }}>Sumber: {cites}</div>}
    </div>
  )
}

// ── Toast ───────────────────────────────────────────────────────────────────
export function useToast() {
  const [toast, setToast] = useState(null)
  const show = (msg, tone = 'success') => {
    setToast({ msg, tone, key: Math.random() })
    setTimeout(() => setToast(null), 3200)
  }
  const node = toast && (
    <div role="status" aria-live="polite" style={{ position:'fixed', bottom:22, right:22, zIndex:300, animation:'slideRight .28s ease' }}>
      <div style={{
        display:'flex', alignItems:'center', gap:9, padding:'11px 16px',
        background:'var(--bg-elevated)', border:'1px solid var(--border-base)',
        borderLeft:`3px solid ${toast.tone === 'success' ? 'var(--up)' : toast.tone === 'error' ? 'var(--down)' : 'var(--cyan)'}`,
        borderRadius:8, boxShadow:'var(--shadow-lg)', fontSize:13, color:'var(--text-100)', maxWidth:360,
      }}>
        {toast.tone === 'success' ? <CheckCircle2 size={16} style={{ color:'var(--up)' }}/>
          : toast.tone === 'error' ? <AlertTriangle size={16} style={{ color:'var(--down)' }}/>
          : <Info size={16} style={{ color:'var(--cyan)' }}/>}
        {toast.msg}
      </div>
    </div>
  )
  return { show, node }
}

// ── Confirm dialog (destructive actions) ────────────────────────────────────
export function ConfirmDialog({ open, title, body, confirmLabel = 'Konfirmasi', danger, confirmDisabled, onConfirm, onCancel }) {
  const ref = useFocusTrap(open)
  useEffect(() => {
    if (!open) return
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} tabIndex={-1} role="alertdialog" aria-modal="true" aria-label={title}
      className={`alert-dialog esthink-theme`} data-state="open"
      onCancel={e => { e.preventDefault(); onCancel?.() }}
      onClick={e => { if (e.target === e.currentTarget) onCancel?.() }}>
      <div style={{ width:440, maxWidth:'calc(100vw - 32px)', maxHeight:'calc(100vh - 32px)', background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, boxShadow:'var(--shadow-lg)', display:'flex', flexDirection:'column', overflow:'hidden', padding:0, margin:0 }}>
        <header style={{ padding:'18px 22px', borderBottom:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', alignItems:'center', justifyContent:'space-between', gap:12 }}>
          <div style={{ display:'flex', alignItems:'center', gap:9 }}>
            {danger && <AlertTriangle size={17} style={{ color:'var(--down)' }}/>}
            <span style={{ fontWeight:700, fontFamily:'var(--font-display)' }}>{title}</span>
          </div>
          <button className="btn-sm-ghost" data-variant="ghost" data-size="sm" aria-label="Tutup" style={{ minHeight:36, minWidth:36, display:'inline-flex', alignItems:'center', justifyContent:'center', flexShrink:0 }} onClick={onCancel}><X size={14}/></button>
        </header>
        <section style={{ padding:'18px 22px', fontSize:13, color:'var(--text-200)', lineHeight:1.6, overflowY:'auto', flex:1 }}>{body}</section>
        <footer style={{ padding:'14px 22px', borderTop:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', justifyContent:'flex-end', gap:9, flexShrink:0 }}>
          <button className="btn-sm-outline" data-variant="outline" data-size="sm" onClick={onCancel} style={{ minHeight:36 }}>Batal</button>
          <button className={danger ? 'btn-sm-destructive' : 'btn-sm-primary'} data-variant={danger ? 'destructive' : 'default'} data-size="sm" onClick={onConfirm} disabled={confirmDisabled} style={{ minWidth:110, minHeight:36, justifyContent:'center' }}>{confirmLabel}</button>
        </footer>
      </div>
    </dialog>
  )
}

// ── Modal (create/edit forms) ───────────────────────────────────────────────
export function Modal({ open, title, sub, onClose, children, footer, width = 560 }) {
  const ref = useFocusTrap(open)
  useEffect(() => {
    if (!open) return
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [open])
  if (!open) return null
  return (
    <dialog ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
      className="dialog esthink-theme" data-state="open"
      onCancel={e => { e.preventDefault(); onClose?.() }}
      onClick={e => { if (e.target === e.currentTarget) onClose?.() }}>
      <div style={{ width, maxWidth:'calc(100vw - 32px)', maxHeight:'calc(100vh - 32px)', background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, boxShadow:'var(--shadow-lg)', display:'flex', flexDirection:'column', overflow:'hidden', padding:0, margin:0 }}>
        <header style={{ padding:'18px 22px', borderBottom:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', alignItems:'flex-start', justifyContent:'space-between', gap:12 }}>
          <div>
            <div style={{ fontWeight:700, fontFamily:'var(--font-display)' }}>{title}</div>
            {sub && <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>{sub}</div>}
          </div>
          <button className="btn-sm-ghost" data-variant="ghost" data-size="sm" aria-label="Tutup" style={{ minHeight:36, minWidth:36, display:'inline-flex', alignItems:'center', justifyContent:'center', flexShrink:0 }} onClick={onClose}><X size={14}/></button>
        </header>
        <section style={{ padding:'22px', overflowY:'auto', flex:1 }}>{children}</section>
        {footer && <footer style={{ padding:'14px 22px', borderTop:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', justifyContent:'flex-end', alignItems:'center', gap:9, flexShrink:0, minHeight:36, flexWrap:'wrap' }}>{footer}</footer>}
      </div>
    </dialog>
  )
}

// ── Drawer / slide-over (detail views) ──────────────────────────────────────
export function Drawer({ open, title, sub, onClose, tabs, activeTab, onTab, children, footer, width = 520 }) {
  const ref = useFocusTrap(open)
  useEffect(() => {
    if (!open) return
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [open])
  if (!open) return null
  const tabId = t => `drawer-tab-${t.id}`
  return (
    <dialog ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
      className="sheet esthink-theme" data-side="right" data-state="open"
      onCancel={e => { e.preventDefault(); onClose?.() }}
      onClick={e => { if (e.target === e.currentTarget) onClose?.() }}>
      <div style={{ width, maxWidth:'100vw', maxHeight:'100dvh', height:'100dvh', background:'var(--bg-elevated)', borderLeft:'1px solid var(--border-base)', boxShadow:'var(--shadow-lg)', display:'flex', flexDirection:'column', overflow:'hidden', padding:0, margin:0, position:'fixed', top:0, right:0, zIndex:50 }}>
        <header style={{ padding:'18px 22px', borderBottom:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', alignItems:'flex-start', justifyContent:'space-between', gap:12 }}>
          <div style={{ minWidth:0 }}>
            <div style={{ fontWeight:700, fontFamily:'var(--font-display)' }}>{title}</div>
            {sub && <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:2 }}>{sub}</div>}
          </div>
          <button className="btn-sm-ghost" data-variant="ghost" data-size="sm" aria-label="Tutup" style={{ minHeight:36, minWidth:36, display:'inline-flex', alignItems:'center', justifyContent:'center', flexShrink:0 }} onClick={onClose}><X size={15}/></button>
        </header>
        {tabs && (
          <div className="tabs"><div role="tablist" data-variant="line" aria-orientation="horizontal" style={{ display:'flex', borderBottom:'1px solid var(--border-dim)', padding:'0 12px', gap:2, overflowX:'auto', flexShrink:0 }}>
            {tabs.map(t => (
              <button key={t.id} type="button" id={tabId(t)} role="tab" tabIndex={activeTab === t.id ? 0 : -1}
                aria-selected={activeTab === t.id} data-state={activeTab === t.id ? 'active' : 'inactive'} onClick={() => onTab(t.id)} onKeyDown={onActivateKey(() => onTab(t.id))}
                style={{ padding:'10px 12px', background:'transparent', border:'none', borderBottom: activeTab === t.id ? '2px solid var(--cyan)' : '2px solid transparent', color: activeTab === t.id ? 'var(--cyan)' : 'var(--text-300)', cursor:'pointer', fontSize:12.5, fontWeight: activeTab === t.id ? 600 : 500, marginBottom:-1, whiteSpace:'nowrap' }}>
                {t.label}
              </button>
            ))}
          </div></div>
        )}
        <section role="tabpanel" aria-labelledby={tabs ? tabId(tabs.find(t => t.id === activeTab) || tabs[0]) : undefined} style={{ flex:1, overflowY:'auto', padding:'22px' }}>{children}</section>
        {footer && <footer style={{ padding:'14px 22px', borderTop:'1px solid var(--border-dim)', display:'flex', flexDirection:'row', justifyContent:'flex-end', alignItems:'center', gap:9, flexShrink:0, minHeight:36, flexWrap:'wrap' }}>{footer}</footer>}
      </div>
    </dialog>
  )
}

// ── Form field ──────────────────────────────────────────────────────────────
export function Field({ label, required, hint, error, children, span = 2 }) {
  const id = useId()
  return (
    <div className="field" data-invalid={error ? 'true' : undefined} style={{ marginBottom:14, gridColumn:`span ${span}` }}>
      <label htmlFor={id} className="label" style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>
        {label}{required && <span style={{ color:'var(--down)', marginLeft:2 }}>*</span>}
      </label>
      {cloneElement(children, { id, className: (() => { const base = children.type === 'select' ? 'select' : children.type === 'textarea' ? 'textarea' : 'input'; const existing = (children.props.className || '').split(/\s+/).filter(Boolean); return [...new Set(existing.includes(base) ? existing : [base, ...existing])].join(' ') })(), 'aria-invalid': error ? 'true' : undefined })}
      {hint && !error && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{hint}</div>}
      {error && <div role="alert" style={{ fontSize:10.5, color:'var(--down)', marginTop:4, display:'flex', alignItems:'center', gap:4 }}><AlertTriangle size={11}/> {error}</div>}
    </div>
  )
}

// ── Tabs (inline, in-card) ──────────────────────────────────────────────────
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs"><nav role="tablist" data-variant="line" aria-orientation="horizontal" style={{ display:'flex', borderBottom:'1px solid var(--border-dim)', padding:'0 4px', gap:2, overflowX:'auto' }}>
      {tabs.map(t => {
        const on = value === t.id
        return (
        <button key={t.id} type="button" role="tab" aria-selected={on} data-state={on ? 'active' : 'inactive'} tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)} style={{
          padding:'10px 15px', background:'transparent', border:'none',
          borderBottom: on ? '2px solid var(--cyan)' : '2px solid transparent',
          color: on ? 'var(--cyan)' : 'var(--text-300)',
          cursor:'pointer', fontSize:12.5, fontFamily:'var(--font-body)', fontWeight: on ? 600 : 500, marginBottom:-1,
          display:'flex', alignItems:'center', gap:6, whiteSpace:'nowrap',
        }}>
          {t.label}{t.count != null && <span className="badge badge-unknown" style={{ fontSize:10, fontFamily:'var(--font-mono)', padding:'0 5px' }}>{t.count}</span>}
        </button>
        )
      })}
    </nav></div>
  )
}

// ── Toggle switch ───────────────────────────────────────────────────────────
export function Toggle({ checked, onChange, label }) {
  return (
    <label className="field" data-orientation="horizontal" style={{ display:'inline-flex', alignItems:'center', gap:8, cursor:'pointer', width:'auto' }}>
      <input type="checkbox" role="switch" className="input" data-state={checked ? 'checked' : 'unchecked'} checked={checked} onChange={e => onChange(e.target.checked)}/>
      {label && <span className="label" style={{ fontSize:12.5, color:'var(--text-200)' }}>{label}</span>}
    </label>
  )
}

// ── Search input ────────────────────────────────────────────────────────────
export function SearchInput({ value, onChange, placeholder = 'Cari…', width = 240 }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'0 10px', width }}>
      <Search size={13} style={{ color:'var(--text-300)', flexShrink:0 }}/>
      <input className="input" aria-label={placeholder} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{ border:'none', background:'transparent', padding:'6px 0', fontSize:12.5, boxShadow:'none', width:'100%' }}/>
    </div>
  )
}

// Outlet dropdown selector
export function OutletFilter({ outlets, value, onChange, allowAll = true, width = 240 }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    window.addEventListener('mousedown', h); return () => window.removeEventListener('mousedown', h)
  }, [])
  const current = value === 'all' ? 'Semua outlet' : outlets.find(o => o.id === value)?.name || 'Pilih outlet'
  return (
    <div ref={ref} style={{ position:'relative' }}>
      <button className="btn-sm-outline" data-variant="outline" data-size="sm" onClick={() => setOpen(o => !o)} style={{ width, justifyContent:'space-between', height:'auto', minHeight:28 }} aria-haspopup="listbox" aria-expanded={open}>
        <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{current}</span>
        <ChevronDown size={13}/>
      </button>
      {open && (
        <div role="listbox" style={{ position:'absolute', top:'calc(100% + 6px)', right:0, background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', minWidth:width, zIndex:60, boxShadow:'var(--shadow-md)', maxHeight:320, overflowY:'auto' }}>
          {allowAll && <OptRow label="Semua outlet" active={value === 'all'} onClick={() => { onChange('all'); setOpen(false) }}/>}
          {outlets.map(o => <OptRow key={o.id} label={o.name} sub={o.status === 'locked' ? '🔒 locked' : o.city} active={value === o.id} onClick={() => { onChange(o.id); setOpen(false) }}/>)}
        </div>
      )}
    </div>
  )
}
function OptRow({ label, sub, active, onClick }) {
  return (
    <div role="option" tabIndex={0} aria-selected={active} onClick={onClick} onKeyDown={onActivateKey(onClick)}
      style={{ padding:'8px 13px', fontSize:12.5, cursor:'pointer', display:'flex', justifyContent:'space-between', gap:8,
        color: active ? 'var(--cyan)' : 'var(--text-200)', background: active ? 'var(--cyan-dim)' : 'transparent' }}>
      <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{label}</span>
      {sub && <span style={{ fontSize:10.5, color:'var(--text-300)', flexShrink:0 }}>{sub}</span>}
    </div>
  )
}

// ── Simulated async load (demonstrates loading / empty / error states) ──────
// mode: 'ok' | 'empty' | 'error' — lets screens showcase every state.
export function useMockLoad(mode = 'ok', delay = 650) {
  const [state, setState] = useState('loading')
  const reload = () => {
    setState('loading')
    const t = setTimeout(() => setState(mode === 'error' ? 'error' : mode === 'empty' ? 'empty' : 'ready'), delay)
    return () => clearTimeout(t)
  }
  useEffect(reload, [mode])
  return { state, reload, loading: state === 'loading', error: state === 'error', empty: state === 'empty', ready: state === 'ready' }
}

// Small labelled stat cell (used in drawers / detail grids)
export function StatCell({ label, value, mono = true, color }) {
  return (
    <div style={{ background:'var(--bg-overlay)', borderRadius:6, padding:'8px 10px' }}>
      <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:12.5, fontFamily: mono ? 'var(--font-mono)' : 'var(--font-body)', color: color || 'var(--text-100)', fontWeight:500 }}>{value}</div>
    </div>
  )
}

export const INPUT = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 11px', fontSize:12.5, color:'var(--text-100)', outline:'none',
}
