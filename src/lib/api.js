esp.define("lib/api.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.Zones = exports.ZoneMetrics = exports.ZoneFlows = exports.Vehicles = exports.VehicleTelemetry = exports.Users = exports.TopologyLinks = exports.Tickets = exports.SlaContracts = exports.Sites = exports.Servers = exports.Roles = exports.RetailRecos = exports.RetailAlerts = exports.Reports = exports.ReportSchedules = exports.Queues = exports.QueueSpikes = exports.MaintenancePlans = exports.Maintenance = exports.JourneyPatterns = exports.Integrations = exports.FleetFinancials = exports.FleetAlerts = exports.FinanceSettingsTbl = exports.Drivers = exports.DowntimeEvents = exports.DeviceAlerts = exports.DRPlans = exports.CapacityRes = exports.BackupJobs = exports.AuditLogs = exports.Assets = exports.AssetFinancials = exports.Apps = exports.AlertRules = exports.AiInsights = exports.AiAnomalies = void 0;
exports.addTimelineEvent = addTimelineEvent;
exports.getAllSeries = getAllSeries;
exports.getFinanceSettings = getFinanceSettings;
exports.getSeries = getSeries;
exports.getTicketTimeline = getTicketTimeline;
exports.listAllTrips = listAllTrips;
exports.listTenants = listTenants;
exports.listTrips = listTrips;
exports.nextCode = nextCode;
exports.saveFinanceSettings = saveFinanceSettings;
var _supabaseClient = require("./supabaseClient");
var _esthinkAlerts = require("./esthinkAlerts");
var _biStudio = require("./biStudio");
// ============================================================================
// AtlasOne data-access layer
// Every operational screen talks to the DB through these helpers. All reads
// and writes are scoped to a tenantId (resolved from the tenant switcher).
// ============================================================================

// ---- Tenants ---------------------------------------------------------------
async function listTenants() {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('tenants').select('*').order('name');
  if (error) throw error;
  return data;
}

function ticketVisible(ticket) {
  try {
    if (_esthinkAlerts && typeof _esthinkAlerts.ticketVisible === 'function') {
      var visible = _esthinkAlerts.ticketVisible(ticket);
      if (typeof visible === 'boolean') return visible;
    }
  } catch (e) {/* jatuh ke cadangan */}
  if (!ticket || typeof ticket !== 'object') return true;
  var aid = ticket.alertId || ticket.source_ref || '';
  if (!aid) {
    var m = /^\[ALERT (.+?)\]/.exec(ticket.title || '');
    aid = m ? m[1] : '';
  }
  return !/^ALT-D-/i.test(String(aid || ''));
}
function ticketIdLooksDashboardAlert(ticketId) {
  return /^(?:tk-)?alt-d-/i.test(String(ticketId || ''));
}
// ---- Generic helpers -------------------------------------------------------
// Most operational tables share the same tenant-scoped CRUD shape.
function tenantTable(table, {
  order = 'code'
} = {}) {
  return {
    async list(tenantId, select = '*') {
      const {
        data,
        error
      } = await _supabaseClient.supabase.from(table).select(select).eq('tenant_id', tenantId).order(order);
      if (error) throw error;
      if (table === 'tickets' && Array.isArray(data)) return data.filter(ticketVisible);
      return data;
    },
    async create(tenantId, row) {
      const {
        data,
        error
      } = await _supabaseClient.supabase.from(table).insert({
        ...row,
        tenant_id: tenantId
      }).select().single();
      if (error) throw error;
      return data;
    },
    async update(id, patch) {
      const {
        data,
        error
      } = await _supabaseClient.supabase.from(table).update(patch).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    async remove(id) {
      const {
        error
      } = await _supabaseClient.supabase.from(table).delete().eq('id', id);
      if (error) throw error;
    }
  };
}

// ---- Next-code generator ---------------------------------------------------
// Produces the next "PREFIX-NNN" code for a tenant (e.g. ST-008) so new records
// keep the human-readable codes the UI displays.
async function nextCode(tenantId, table, prefix, pad = 3) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from(table).select('code').eq('tenant_id', tenantId).like('code', `${prefix}-%`);
  if (error) throw error;
  let max = 0;
  for (const r of data ?? []) {
    const n = parseInt(String(r.code).split('-').pop(), 10);
    if (!Number.isNaN(n) && n > max) max = n;
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`;
}

// ---- Entity APIs -----------------------------------------------------------
const Sites = exports.Sites = tenantTable('sites');
const Roles = exports.Roles = tenantTable('roles', {
  order: 'name'
});
const Users = exports.Users = tenantTable('app_users');
const Assets = exports.Assets = tenantTable('assets');
const Vehicles = exports.Vehicles = tenantTable('vehicles');
const AlertRules = exports.AlertRules = tenantTable('alert_rules');
const Maintenance = exports.Maintenance = tenantTable('maintenance_windows');
const Integrations = exports.Integrations = tenantTable('integrations');
const BackupJobs = exports.BackupJobs = tenantTable('backup_jobs');
const DRPlans = exports.DRPlans = tenantTable('dr_plans');
const Servers = exports.Servers = tenantTable('servers');
const Apps = exports.Apps = tenantTable('apps', {
  order: 'name'
});
const Drivers = exports.Drivers = tenantTable('drivers');
const Tickets = exports.Tickets = tenantTable('tickets', {
  order: 'created_at'
});
const Reports = exports.Reports = tenantTable('reports');
const ReportSchedules = exports.ReportSchedules = tenantTable('report_schedules');
const MaintenancePlans = exports.MaintenancePlans = tenantTable('maintenance_plans', {
  order: 'next_due'
});

// ---- Analytics layer (0003) ------------------------------------------------
const DeviceAlerts = exports.DeviceAlerts = tenantTable('device_alerts');
const AuditLogs = exports.AuditLogs = tenantTable('audit_log', {
  order: 'ts'
});
const TopologyLinks = exports.TopologyLinks = tenantTable('topology_links', {
  order: 'created_at'
});
const CapacityRes = exports.CapacityRes = tenantTable('capacity_resources', {
  order: 'created_at'
});
const AiAnomalies = exports.AiAnomalies = tenantTable('ai_anomalies', {
  order: 'code'
});
const AiInsights = exports.AiInsights = tenantTable('ai_insights', {
  order: 'created_at'
});
const AssetFinancials = exports.AssetFinancials = tenantTable('asset_financials', {
  order: 'created_at'
});
const DowntimeEvents = exports.DowntimeEvents = tenantTable('downtime_events', {
  order: 'created_at'
});
const SlaContracts = exports.SlaContracts = tenantTable('sla_contracts', {
  order: 'created_at'
});
const FleetFinancials = exports.FleetFinancials = tenantTable('fleet_financials', {
  order: 'created_at'
});
const VehicleTelemetry = exports.VehicleTelemetry = tenantTable('vehicle_telemetry', {
  order: 'vehicle_code'
});
const FleetAlerts = exports.FleetAlerts = tenantTable('fleet_alerts', {
  order: 'created_at'
});
const Zones = exports.Zones = tenantTable('zones', {
  order: 'code'
});
const ZoneMetrics = exports.ZoneMetrics = tenantTable('zone_metrics', {
  order: 'created_at'
});
const ZoneFlows = exports.ZoneFlows = tenantTable('zone_flows', {
  order: 'created_at'
});
const Queues = exports.Queues = tenantTable('queues', {
  order: 'code'
});
const QueueSpikes = exports.QueueSpikes = tenantTable('queue_spikes', {
  order: 'created_at'
});
const JourneyPatterns = exports.JourneyPatterns = tenantTable('journey_patterns', {
  order: 'created_at'
});
const RetailRecos = exports.RetailRecos = tenantTable('retail_recos', {
  order: 'created_at'
});
const RetailAlerts = exports.RetailAlerts = tenantTable('retail_alerts', {
  order: 'created_at'
});
const FinanceSettingsTbl = exports.FinanceSettingsTbl = tenantTable('finance_settings');

// ---- Finance settings (one row per tenant) ---------------------------------
// Returns the tenant's cost-rate row, or null if not configured yet.
async function getFinanceSettings(tenantId) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('finance_settings').select('*').eq('tenant_id', tenantId).maybeSingle();
  if (error) throw error;
  return data;
}
// Upsert the tenant's cost-rate row (insert if missing, else update).
async function saveFinanceSettings(tenantId, patch) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('finance_settings').upsert({
    tenant_id: tenantId,
    ...patch
  }, {
    onConflict: 'tenant_id'
  }).select().single();
  if (error) throw error;
  return data;
}

// Generic chart-series fetch: returns the points array for a chart key (or []).
async function getSeries(tenantId, key) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('analytics_series').select('points').eq('tenant_id', tenantId).eq('key', key).maybeSingle();
  if (error) throw error;
  return data?.points ?? [];
}
async function getAllSeries(tenantId) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('analytics_series').select('key,points').eq('tenant_id', tenantId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map(r => [r.key, r.points]));
}

// ---- Tickets with timeline -------------------------------------------------
async function getTicketTimeline(ticketId) {
  try {
    const parent = await _supabaseClient.supabase.from('tickets').select('*').eq('id', ticketId).maybeSingle();
    if (parent && !parent.error) {
      if (parent.data) {
        if (!ticketVisible(parent.data)) return [];
      } else if (ticketIdLooksDashboardAlert(ticketId)) {
        return [];
      }
    } else if (ticketIdLooksDashboardAlert(ticketId)) {
      return [];
    }
  } catch (e) {
    if (ticketIdLooksDashboardAlert(ticketId)) return [];
  }
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('ticket_timeline').select('*').eq('ticket_id', ticketId).order('ts');
  if (error) throw error;
  return data;
}
async function addTimelineEvent(ticketId, ev) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('ticket_timeline').insert({
    ticket_id: ticketId,
    ts: new Date().toISOString(),
    ...ev
  }).select().single();
  if (error) throw error;
  return data;
}

// ---- Vehicle trips ---------------------------------------------------------
/**
 * Semua trip. Tabel trips di prototype belum ber-tenant, jadi penyaringan
 * tenant dilakukan lewat join ke kendaraan di sisi pemanggil.
 */
async function listAllTrips() {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('trips').select('*').order('trip_date');
  if (error) throw error;
  return data;
}
async function listTrips(vehicleId) {
  const {
    data,
    error
  } = await _supabaseClient.supabase.from('trips').select('*').eq('vehicle_id', vehicleId).order('trip_date', {
    ascending: false
  });
  if (error) throw error;
  return data;
}
});
