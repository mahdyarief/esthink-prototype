import { supabase } from './supabaseClient'

// ============================================================================
// AtlasOne data-access layer
// Every operational screen talks to the DB through these helpers. All reads
// and writes are scoped to a tenantId (resolved from the tenant switcher).
// ============================================================================

// ---- Tenants ---------------------------------------------------------------
export async function listTenants() {
  const { data, error } = await supabase.from('tenants').select('*').order('name')
  if (error) throw error
  return data
}

// ---- Generic helpers -------------------------------------------------------
// Most operational tables share the same tenant-scoped CRUD shape.
function tenantTable(table, { order = 'code' } = {}) {
  return {
    async list(tenantId, select = '*') {
      const { data, error } = await supabase
        .from(table)
        .select(select)
        .eq('tenant_id', tenantId)
        .order(order)
      if (error) throw error
      return data
    },
    async create(tenantId, row) {
      const { data, error } = await supabase
        .from(table)
        .insert({ ...row, tenant_id: tenantId })
        .select()
        .single()
      if (error) throw error
      return data
    },
    async update(id, patch) {
      const { data, error } = await supabase
        .from(table)
        .update(patch)
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    async remove(id) {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) throw error
    },
  }
}

// ---- Next-code generator ---------------------------------------------------
// Produces the next "PREFIX-NNN" code for a tenant (e.g. ST-008) so new records
// keep the human-readable codes the UI displays.
export async function nextCode(tenantId, table, prefix, pad = 3) {
  const { data, error } = await supabase
    .from(table)
    .select('code')
    .eq('tenant_id', tenantId)
    .like('code', `${prefix}-%`)
  if (error) throw error
  let max = 0
  for (const r of data ?? []) {
    const n = parseInt(String(r.code).split('-').pop(), 10)
    if (!Number.isNaN(n) && n > max) max = n
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`
}

// ---- Entity APIs -----------------------------------------------------------
export const Sites        = tenantTable('sites')
export const Roles        = tenantTable('roles', { order: 'name' })
export const Users        = tenantTable('app_users')
export const Assets       = tenantTable('assets')
export const Vehicles     = tenantTable('vehicles')
export const AlertRules   = tenantTable('alert_rules')
export const Maintenance  = tenantTable('maintenance_windows')
export const Integrations = tenantTable('integrations')
export const BackupJobs   = tenantTable('backup_jobs')
export const DRPlans      = tenantTable('dr_plans')
export const Servers      = tenantTable('servers')
export const Apps         = tenantTable('apps', { order: 'name' })
export const Drivers      = tenantTable('drivers')
export const Tickets      = tenantTable('tickets', { order: 'created_at' })
export const Reports      = tenantTable('reports')
export const ReportSchedules = tenantTable('report_schedules')
export const MaintenancePlans = tenantTable('maintenance_plans', { order: 'next_due' })

// ---- Analytics layer (0003) ------------------------------------------------
export const DeviceAlerts  = tenantTable('device_alerts')
export const AuditLogs     = tenantTable('audit_log',         { order: 'ts' })
export const TopologyLinks = tenantTable('topology_links',    { order: 'created_at' })
export const CapacityRes   = tenantTable('capacity_resources',{ order: 'created_at' })
export const AiAnomalies   = tenantTable('ai_anomalies',      { order: 'code' })
export const AiInsights    = tenantTable('ai_insights',       { order: 'created_at' })
export const AssetFinancials = tenantTable('asset_financials',{ order: 'created_at' })
export const DowntimeEvents  = tenantTable('downtime_events', { order: 'created_at' })
export const SlaContracts    = tenantTable('sla_contracts',   { order: 'created_at' })
export const FleetFinancials = tenantTable('fleet_financials',{ order: 'created_at' })
export const VehicleTelemetry= tenantTable('vehicle_telemetry',{ order: 'vehicle_code' })
export const FleetAlerts    = tenantTable('fleet_alerts',     { order: 'created_at' })
export const Zones          = tenantTable('zones',            { order: 'code' })
export const ZoneMetrics    = tenantTable('zone_metrics',     { order: 'created_at' })
export const ZoneFlows      = tenantTable('zone_flows',       { order: 'created_at' })
export const Queues         = tenantTable('queues',           { order: 'code' })
export const QueueSpikes    = tenantTable('queue_spikes',     { order: 'created_at' })
export const JourneyPatterns= tenantTable('journey_patterns', { order: 'created_at' })
export const RetailRecos    = tenantTable('retail_recos',     { order: 'created_at' })
export const RetailAlerts   = tenantTable('retail_alerts',    { order: 'created_at' })

export const FinanceSettingsTbl = tenantTable('finance_settings')

// ---- Finance settings (one row per tenant) ---------------------------------
// Returns the tenant's cost-rate row, or null if not configured yet.
export async function getFinanceSettings(tenantId) {
  const { data, error } = await supabase
    .from('finance_settings').select('*')
    .eq('tenant_id', tenantId).maybeSingle()
  if (error) throw error
  return data
}
// Upsert the tenant's cost-rate row (insert if missing, else update).
export async function saveFinanceSettings(tenantId, patch) {
  const { data, error } = await supabase
    .from('finance_settings')
    .upsert({ tenant_id: tenantId, ...patch }, { onConflict: 'tenant_id' })
    .select().single()
  if (error) throw error
  return data
}

// Generic chart-series fetch: returns the points array for a chart key (or []).
export async function getSeries(tenantId, key) {
  const { data, error } = await supabase
    .from('analytics_series').select('points')
    .eq('tenant_id', tenantId).eq('key', key).maybeSingle()
  if (error) throw error
  return data?.points ?? []
}
export async function getAllSeries(tenantId) {
  const { data, error } = await supabase
    .from('analytics_series').select('key,points').eq('tenant_id', tenantId)
  if (error) throw error
  return Object.fromEntries((data ?? []).map(r => [r.key, r.points]))
}

// ---- Tickets with timeline -------------------------------------------------
export async function getTicketTimeline(ticketId) {
  const { data, error } = await supabase
    .from('ticket_timeline')
    .select('*')
    .eq('ticket_id', ticketId)
    .order('ts')
  if (error) throw error
  return data
}

export async function addTimelineEvent(ticketId, ev) {
  const { data, error } = await supabase
    .from('ticket_timeline')
    .insert({ ticket_id: ticketId, ts: new Date().toISOString(), ...ev })
    .select()
    .single()
  if (error) throw error
  return data
}

// ---- Vehicle trips ---------------------------------------------------------
/**
 * Semua trip. Tabel trips di prototype belum ber-tenant, jadi penyaringan
 * tenant dilakukan lewat join ke kendaraan di sisi pemanggil.
 */
export async function listAllTrips() {
  const { data, error } = await supabase
    .from('trips').select('*').order('trip_date')
  if (error) throw error
  return data
}

export async function listTrips(vehicleId) {
  const { data, error } = await supabase
    .from('trips')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('trip_date', { ascending: false })
  if (error) throw error
  return data
}

