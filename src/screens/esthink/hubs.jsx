// ============================================================================
// ESTHINK hubs — consolidate related screens into one tabbed page.
// Each hub provides EsthinkTabsContext; the active sub-screen's EsthinkPage
// renders the shared tab bar. Only the active sub-screen is mounted (keeps
// charts sized correctly and demonstrates each screen's loading state).
// The hub accepts navParams._tab to open a specific tab from a cross-link.
// ============================================================================
import { useState, useEffect } from 'react'
import { EsthinkTabsContext } from './_shared'
import Experience from './Experience'
import SurveyBuilder from './SurveyBuilder'
import Alerts from './Alerts'
import AlertRules from './AlertRules'
import { useEsthinkAlerts, esthinkAccess, canSeeAlert } from '../../lib/esthinkAlerts'
import DataSources from './DataSources'
import DataImport from './DataImport'
import CameraMapping from './CameraMapping'
import OutletMaster from './OutletMaster'
import ZoneEditor from './ZoneEditor'
import License from './License'
import AuditLog from './AuditLog'

function makeHub(allDefs) {
  return function Hub(props) {
    // Tab yang menjual menu shared (mis. Audit Log) ikut hilang bila paket
    // tenant tidak memuatnya — `props.allowed` datang dari entitlement di App.
    const defs = allDefs.filter(d => (!d.menu || !props.allowed || props.allowed.has(d.menu)) && !props.hiddenTabs?.includes(d.id))
    const wanted = props.navParams?._tab
    const valid = id => defs.some(d => d.id === id)
    const [tab, setTab] = useState(valid(wanted) ? wanted : defs[0].id)
    // Respond to cross-links that request a specific tab.
    useEffect(() => { if (valid(props.navParams?._tab)) setTab(props.navParams._tab) }, [props.navParams])
    const tabs = defs.map(d => ({ id: d.id, label: d.label, badge: props.badges?.[d.id] ?? d.badge }))
    const Active = (defs.find(d => d.id === tab) || defs[0]).Comp
    return (
      <EsthinkTabsContext.Provider value={{ tabs, activeTab: tab, onTab: setTab }}>
        <Active {...props} />
      </EsthinkTabsContext.Provider>
    )
  }
}

export const ExperienceHub = makeHub([
  { id: 'dashboard', label: 'CSAT Dashboard', Comp: Experience },
  { id: 'survey',    label: 'Survey Builder', Comp: SurveyBuilder },
])

const AlertsTabs = makeHub([
  { id: 'inbox',   label: 'Inbox',       Comp: Alerts },
  { id: 'rules',   label: 'Alert Rules', Comp: AlertRules },
])

// Badge Inbox = jumlah alert Open dalam cakupan pengguna; tab mengikuti hak akses.
export function AlertsHub(props) {
  const alerts = useEsthinkAlerts()
  const access = esthinkAccess(props.user)
  const open = alerts.filter(a => a.status === 'open' && canSeeAlert(a, access)).length
  const hiddenTabs = [!access.inbox && 'inbox', !access.rules && 'rules'].filter(Boolean)
  return <AlertsTabs {...props} hiddenTabs={hiddenTabs} badges={open ? { inbox: String(open) } : undefined} />
}

export const AdminHub = makeHub([
  { id: 'sources', label: 'Sumber Data',          Comp: DataSources },
  { id: 'import',  label: 'Import POS & KDS',      Comp: DataImport },
  { id: 'mapping', label: 'Pemetaan Kamera',      Comp: CameraMapping },
  { id: 'outlets', label: 'Site & Domain Pack', Comp: OutletMaster },
  { id: 'zones',   label: 'Zona & Service Point', Comp: ZoneEditor },
  { id: 'license', label: 'Lisensi & Kuota',      Comp: License },
  { id: 'audit',   label: 'Audit Log',            Comp: AuditLog, menu: 'audit' },
])
