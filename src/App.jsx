import { useState, useEffect, useMemo } from 'react'
import { listTenants, Tickets } from './lib/api'
import {
  LayoutDashboard, Database, DollarSign,
  Truck, MessageSquare, Monitor, Bell,
  Server, Activity, BarChart3, Map, Brain,
  Shield, Users, Archive, Zap,
  ChevronDown, ChevronRight, Globe, FileText, HardDrive, Radio, MapPin,
  BarChart2, Thermometer, GitBranch, ShoppingBag,
  ClipboardList, List, Clock, User, Menu, Network, Lock,
  Sliders, Boxes, LogOut, Route, Antenna, CreditCard,
  Factory, HeartPulse, Building2, Smartphone, Landmark, LayoutTemplate, FileSignature,
  Smile, Camera, Palette, Bookmark, ClipboardCheck, Store, Layers, Snowflake, Wrench, Wallet
} from 'lucide-react'
import Dashboard from './screens/Dashboard'
import DashboardHub from './screens/DashboardHub'
import NetworkTopology from './screens/NetworkTopology'
import AssetRegistry from './screens/AssetRegistry'
import ITDeviceMap from './screens/ITDeviceMap'
import CFODashboard from './screens/CFODashboard'
import FleetMap from './screens/FleetMap'
import AIChat from './screens/AIChat'
import NOCWallboard from './screens/NOCWallboard'
import AlertRules from './screens/AlertRules'
import AlertCenter from './screens/AlertCenter'
import Reports from './screens/Reports'
import AuditLog from './screens/AuditLog'
import ServersApps from './screens/ServersApps'
import Capacity from './screens/Capacity'
import DeviceMonitoring from './screens/DeviceMonitoring'
import ITAnalytics from './screens/ITAnalytics'
import FleetRegistry from './screens/FleetRegistry'
import FleetColdchain from './screens/FleetColdchain'
import DriverMaster from './screens/DriverMaster'
import DriverBehaviour from './screens/DriverBehaviour'
import CFOExecutive from './screens/CFOExecutive'
import FleetTrips from './screens/FleetTrips'
import TelegrafManagement from './screens/TelegrafManagement'
import UsersRoles from './screens/UsersRoles'
import Integrations from './screens/Integrations'
import BackupDR from './screens/BackupDR'
import LumoraDashboard from './screens/LumoraDashboard'
import LumoraHeatmap from './screens/LumoraHeatmap'
import LumoraQueue from './screens/LumoraQueue'
import LumoraFlow from './screens/LumoraFlow'
import Ticketing from './screens/Ticketing'
import FleetAnalytics from './screens/FleetAnalytics'
import Manufacturing from './screens/Manufacturing'
import MfgMachines from './screens/MfgMachines'
import MfgCondition from './screens/MfgCondition'
import MfgShiftReport from './screens/MfgShiftReport'
import DeviceProfiles from './screens/DeviceProfiles'
import LocationHierarchy from './screens/LocationHierarchy'
import MfgProduction from './screens/MfgProduction'
import MfgEnergy from './screens/MfgEnergy'
import MfgMobile from './screens/MfgMobile'
import MfgReports from './screens/MfgReports'
import MfgAnalytics from './screens/MfgAnalytics'
import Healthcare from './screens/Healthcare'
import HcRegistry from './screens/HcRegistry'
import HcReadiness from './screens/HcReadiness'
import HcColdchain from './screens/HcColdchain'
import HcMobile from './screens/HcMobile'
import HcReports from './screens/HcReports'
import Building from './screens/Building'
import BldRegistry from './screens/BldRegistry'
import BldBms from './screens/BldBms'
import BldEnergy from './screens/BldEnergy'
import BldMobile from './screens/BldMobile'
import BldReports from './screens/BldReports'
import HcAnalytics from './screens/HcAnalytics'
import HcMaintenance from './screens/HcMaintenance'
import HcSettings from './screens/HcSettings'
import BldAnalytics from './screens/BldAnalytics'
import BldCompliance from './screens/BldCompliance'
import BldSpaces from './screens/BldSpaces'
import BldTemplates from './screens/BldTemplates'
import BldContracts from './screens/BldContracts'
import MaintenanceSchedule from './screens/MaintenanceSchedule'
import BldFinance from './screens/BldFinance'
import Subscriptions from './screens/Subscriptions'
import CompanyMaster from './screens/CompanyMaster'
import MySubscription from './screens/MySubscription'
import { companyByName, effectiveMenus } from './lib/licenseMaster'
import { myGroupScope } from './lib/ticketing'
import { syncPmTickets, licensedModules } from './lib/maintSchedule'
import { useStudio } from './screens/esthink/bi/biStore'
import { dashDomain, pinnedDashboards } from './lib/biStudio'
import { collectSearchIndex } from './lib/globalSearch'
import Sites from './screens/Sites'
import LocationMaster from './screens/LocationMaster'
import GlobalSearch from './components/GlobalSearch'
import CountryMaster from './screens/CountryMaster'
import FinanceSettings from './screens/FinanceSettings'
import IPManagement from './screens/IPManagement'
import SSLCertificates from './screens/SSLCertificates'
import SlaContracts from './screens/SlaContracts'
import AILimitSettings from './screens/AILimitSettings'
import AnalyticsPackages from './screens/AnalyticsPackages'
import DisplaySettings from './screens/DisplaySettings'
import TopologyGroupSettings from './screens/TopologyGroupSettings'
import Login from './screens/Login'
// ── ESTHINK — Retail & F&B Domain Pack (Business Intelligence module) ──
import EsthinkOverview from './screens/esthink/Overview'
import EsthinkLiveOps from './screens/esthink/LiveOps'
import EsthinkCustomerFlow from './screens/esthink/CustomerFlow'
import EsthinkServiceQueue from './screens/esthink/ServiceQueue'
import EsthinkSales from './screens/esthink/SalesConversion'
import EsthinkExperience from './screens/esthink/Experience'
import EsthinkBenchmark from './screens/esthink/Benchmark'
import { useEsthinkAlerts, esthinkAccess, canSeeAlert } from './lib/esthinkAlerts'
import EsthinkAlerts from './screens/esthink/Alerts'
import EsthinkRules from './screens/esthink/AlertRules'
import EsthinkSurvey from './screens/esthink/SurveyBuilder'
import EsthinkCsatPublic from './screens/esthink/CsatPublic'
import EsthinkOutlets from './screens/esthink/OutletMaster'
import EsthinkZones from './screens/esthink/ZoneEditor'
import EsthinkSources from './screens/esthink/DataSources'
import EsthinkMapping from './screens/esthink/CameraMapping'
import EsthinkLicense from './screens/esthink/License'
import EsthinkAudit from './screens/esthink/AuditLog'
import EsthinkReadiness from './screens/esthink/Readiness'
import EsthinkDomainPack from './screens/esthink/DomainPackBuilder'
import EsthinkBiModel from './screens/esthink/bi/BiModel'
import EsthinkBiBuilder from './screens/esthink/bi/BiBuilder'
import EsthinkBiDashboards from './screens/esthink/bi/BiDashboards'
import { PinnedDashboard } from './screens/esthink/bi/BiDashboards'
import { StudioMetricBuilder, StudioDataPrep, StudioPipelineMonitor, StudioLineage, StudioExplore } from './screens/esthink/bi/StudioPlus'
import EsthinkWhiteLabel from './screens/esthink/WhiteLabel'
import EsthinkSavedViews from './screens/esthink/SavedViews'
import EsthinkConfigurator from './screens/esthink/SalesConfigurator'
import { HcQueue, HcFlow, HcEfficiency } from './screens/esthink/expansion/Healthcare'
import { MfgLineLive, MfgOee } from './screens/esthink/expansion/Manufacturing'
import { BldOccupancyLive, BldEnergyRevenue } from './screens/esthink/expansion/Building'
import { BhOverview, BhFinancialHealth, BhProfitability, BhCash, BhGrowth, BhCoaMapping } from './screens/esthink/expansion/BusinessHealth'
import { PiiPolicy, OtGateway, EdgeAdmin, DirectoryLdap } from './screens/esthink/expansion/EdgeCompliance'
import { ExperienceHub, AlertsHub, AdminHub } from './screens/esthink/hubs'
import { loadAuth, saveAuth, clearAuth, ROLE_META } from './lib/auth'
// ── Model akses: tiga shell, tanpa ganti tenant di aplikasi produk ──
import AdminApp, { AdminDenied } from './AdminApp'
import ModuleInactive, { NeedSupportSession } from './screens/ModuleInactive'
import SupportBanner from './components/SupportBanner'
import {
  resolveShell, gotoShell, clearShellParam, shellHost, productLicensed, inShell, navInShell,
  getSupportSession, endSupportSession, PRODUCTS,
} from './lib/shell'
import { entitledMenus } from './lib/licenseMaster'
import { aiActive } from './lib/aiPackages'

// ── Screens (komponen yang dirender) ──────────────────
// Menu Building membuka halaman Maintenance Schedule yang sama, terkunci ke modul Building.
const BldMaintenanceSchedule = (props) => <MaintenanceSchedule {...props} module="Building" />

const SCREENS = {
  dashboard:      DashboardHub,
  'dashboard-cfo': DashboardHub,
  topology:       NetworkTopology,
  registry:       AssetRegistry,
  'it-devicemap': ITDeviceMap,
  telegraf:       TelegrafManagement,
  cfo:            CFODashboard,
  fleet:          FleetMap,
  chat:           AIChat,
  noc:            NOCWallboard,
  'noc-it':       NOCWallboard,
  'noc-fleet':    NOCWallboard,
  'noc-mfg':      NOCWallboard,
  'noc-hc':       NOCWallboard,
  'noc-bld':      NOCWallboard,
  alerts:         AlertRules,
  'alert-center': AlertCenter,
  reports:        Reports,
  'audit-log':    AuditLog,
  servers:        ServersApps,
  capacity:       Capacity,
  nms:            DeviceMonitoring,
  'ip-management': IPManagement,
  'ssl-certs':    SSLCertificates,
  'it-analytics': ITAnalytics,
  'fleet-analytics': FleetAnalytics,
  manufacturing:  Manufacturing,
  'mfg-machines':    MfgMachines,
  'mfg-condition':   MfgCondition,
  'mfg-shift':       MfgShiftReport,
  'device-profiles': DeviceProfiles,
  'location-hierarchy': LocationHierarchy,
  'mfg-production':  MfgProduction,
  'mfg-energy':      MfgEnergy,
  'mfg-mobile':      MfgMobile,
  'mfg-reports':     MfgReports,
  'mfg-analytics':   MfgAnalytics,
  healthcare:     Healthcare,
  'hc-registry':    HcRegistry,
  'hc-readiness':   HcReadiness,
  'hc-coldchain':   HcColdchain,
  'hc-mobile':      HcMobile,
  'hc-reports':     HcReports,
  'hc-analytics':   HcAnalytics,
  'hc-maintenance': HcMaintenance,
  'hc-settings':    HcSettings,
  building:       Building,
  'bld-registry':    BldRegistry,
  'bld-bms':         BldBms,
  'bld-energy':      BldEnergy,
  'bld-mobile':      BldMobile,
  'bld-reports':     BldReports,
  'bld-analytics':   BldAnalytics,
  'bld-compliance':  BldCompliance,
  'bld-spaces':      BldSpaces,
  'bld-templates':   BldTemplates,
  'bld-contracts':   BldContracts,
  'bld-maintenance': BldMaintenanceSchedule,
  'maint-schedule':  MaintenanceSchedule,
  'bld-finance':     BldFinance,
  'subscriptions':   Subscriptions,
  'company-master':  CompanyMaster,
  'my-subscription': MySubscription,
  'fleet-registry': FleetRegistry,
  'fleet-coldchain': FleetColdchain,
  'fleet-trips':  FleetTrips,
  'driver-master': DriverMaster,
  driver:         DriverBehaviour,
  'cfo-exec':     CFOExecutive,
  users:          UsersRoles,
  integrations:   Integrations,
  backup:         BackupDR,
  sites:          Sites,
  locations:      LocationMaster,
  'country-master': CountryMaster,
  'finance-settings': FinanceSettings,
  'sla-contracts':  SlaContracts,
  'ai-limit':       AILimitSettings,
  'ai-packages':    AnalyticsPackages,
  'display-settings': DisplaySettings,
  'topo-groups':    TopologyGroupSettings,
  // Ticketing / Work Order
  'ticket-all':      Ticketing,
  'ticket-progress': Ticketing,
  'ticket-mine':     Ticketing,
  'ticket-group':    Ticketing,
  'ticket-reported': Ticketing,
  // Lumora (legacy ESTHINK placeholder screens — retained for NOC reference)
  'lumora-dashboard': LumoraDashboard,
  'lumora-heatmap':   LumoraHeatmap,
  'lumora-queue':     LumoraQueue,
  'lumora-flow':      LumoraFlow,
  // ── ESTHINK — Retail & F&B Domain Pack ──
  // MVP (10-page IA): standalone Intelligence + tabbed hubs
  'esthink-overview':   EsthinkOverview,
  'esthink-liveops':    EsthinkLiveOps,
  'esthink-flow':       EsthinkCustomerFlow,
  'esthink-queue':      EsthinkServiceQueue,
  'esthink-sales':      EsthinkSales,
  'esthink-benchmark':  EsthinkBenchmark,
  'esthink-experience': ExperienceHub,   // hub: CSAT Dashboard | Survey Builder
  'esthink-alerts':     AlertsHub,        // hub: Inbox | Alert Rules
  'esthink-admin':      AdminHub,         // hub: Sources | Mapping | Outlets | Zones | Users | License | Audit
  'esthink-csat-form':  EsthinkCsatPublic,
  // Phase 2 (deferred — collapsed group)
  'esthink-domainpack': EsthinkDomainPack,
  'esthink-bi-model': EsthinkBiModel,
  'esthink-bi-builder': EsthinkBiBuilder,
  'esthink-bi-dash': EsthinkBiDashboards,
  'esthink-pinned':  PinnedDashboard,   // dashboard Studio yang ditampilkan di menu Intelligence
  'esthink-bi-metric': StudioMetricBuilder, 'esthink-bi-prep': StudioDataPrep, 'esthink-bi-pipeline': StudioPipelineMonitor, 'esthink-bi-lineage': StudioLineage, 'esthink-bi-explore': StudioExplore,
  'esthink-whitelabel': EsthinkWhiteLabel,
  'esthink-savedviews': EsthinkSavedViews,
  'esthink-configurator': EsthinkConfigurator,
  'esthink-readiness':  EsthinkReadiness,
  // ESTHINK v3.0 Expansion (Wave 2) — PRD ESTHINK v3.0, Appendix B
  'esthink-x-hc-queue': HcQueue, 'esthink-x-hc-flow': HcFlow, 'esthink-x-hc-eff': HcEfficiency,
  'esthink-x-mfg-live': MfgLineLive, 'esthink-x-mfg-oee': MfgOee,
  'esthink-x-bld-live': BldOccupancyLive, 'esthink-x-bld-energy': BldEnergyRevenue,
  'esthink-x-bh-overview': BhOverview, 'esthink-x-bh-fin': BhFinancialHealth, 'esthink-x-bh-profit': BhProfitability, 'esthink-x-bh-cash': BhCash, 'esthink-x-bh-growth': BhGrowth, 'esthink-x-bh-coa': BhCoaMapping,
  'esthink-x-edge-pii': PiiPolicy, 'esthink-x-edge-ot': OtGateway, 'esthink-x-edge-admin': EdgeAdmin, 'esthink-x-edge-ldap': DirectoryLdap,
}

// ── Nav map: setiap navId unik, menunjuk ke screen + breadcrumb ──
const NAV = {
  'dashboard':      { screen:'dashboard',       view:'ops', bc:['Dashboard','Operasional'] },
  'dashboard-cfo':  { screen:'dashboard-cfo',   view:'cfo', bc:['Dashboard','Dashboard Finansial'] },
  'cfo-exec':       { screen:'cfo-exec',        bc:['Dashboard','CFO Dashboard'] },
  'alert-center':   { screen:'alert-center',    bc:['Platform','Alert Center'] },
  'reports':        { screen:'reports',         bc:['Platform','Reports'] },
  'audit-log':      { screen:'audit-log',       bc:['Platform','Audit Log'] },
  'chat':           { screen:'chat',            bc:['AI Chat Interface'] },
  'noc':            { screen:'noc',             module:'all',     moduleName:'',                 bc:['NOC Wallboard','Semua'] },
  'noc-it':         { screen:'noc-it',          module:'it',      moduleName:'IT Infrastructure',bc:['NOC Wallboard','IT Infrastructure'] },
  'noc-fleet':      { screen:'noc-fleet',       module:'fleet',   moduleName:'Fleet & Vehicle',  bc:['NOC Wallboard','Fleet & Vehicle'] },
  'noc-mfg':        { screen:'noc-mfg',         module:'mfg',        moduleName:'Manufacturing', bc:['NOC Wallboard','Manufacturing'] },
  'noc-hc':         { screen:'noc-hc',          module:'healthcare', moduleName:'Healthcare',    bc:['NOC Wallboard','Healthcare'] },
  'noc-bld':        { screen:'noc-bld',         module:'building',   moduleName:'Building',      bc:['NOC Wallboard','Building'] },
  'topology':       { screen:'topology',        bc:['IT Infrastructure','Monitoring','Network Topology'] },
  'servers':        { screen:'servers',         bc:['IT Infrastructure','Monitoring','Servers & Apps'] },
  'telegraf':       { screen:'telegraf',         bc:['Platform','Agent Management'] },
  'registry':       { screen:'registry',        bc:['IT Infrastructure','Asset Intelligence','Registry'] },
  'it-devicemap':   { screen:'it-devicemap',     bc:['IT Infrastructure','Monitoring','Device Map'] },
  'capacity':       { screen:'capacity',        bc:['IT Infrastructure','Asset Intelligence','Capacity'] },
  'nms':            { screen:'nms',             bc:['IT Infrastructure','Monitoring','Monitoring Perangkat'] },
  'ip-management':  { screen:'ip-management',    bc:['IT Infrastructure','Asset NMS','IP Management'] },
  'ssl-certs':      { screen:'ssl-certs',        bc:['IT Infrastructure','Asset NMS','SSL Certificates'] },
  'it-analytics':   { screen:'it-analytics',    bc:['IT Infrastructure','AI & Analytics'] },
  'cfo':            { screen:'cfo',             bc:['IT Infrastructure','Financial Intelligence','Dashboard Finansial'] },
  'fleet-map':      { screen:'fleet',           bc:['Fleet & Vehicle','Monitoring','Live Map'] },
  'fleet-registry': { screen:'fleet-registry',  bc:['Fleet & Vehicle','Asset Intelligence','Fleet Registry'] },
  'fleet-coldchain': { screen:'fleet-coldchain', bc:['Fleet & Vehicle','Cold-Chain Monitoring'] },
  'fleet-trips':    { screen:'fleet-trips',      bc:['Fleet & Vehicle','Operations','Trip Management'] },
  'driver-master':  { screen:'driver-master',   bc:['Fleet & Vehicle','Driver Master'] },
  'driver':         { screen:'driver',          bc:['Fleet & Vehicle','Driver Behaviour'] },
  'fleet-analytics':{ screen:'fleet-analytics', bc:['Fleet & Vehicle','AI & Analytics'] },
  'manufacturing':    { screen:'manufacturing',   bc:['Industri','Manufacturing','Overview'] },
  'mfg-machines':     { screen:'mfg-machines',     bc:['Industri','Manufacturing','Machine Registry'] },
  'mfg-condition':    { screen:'mfg-condition',    bc:['Industri','Manufacturing','Condition Monitoring'] },
  'mfg-shift':        { screen:'mfg-shift',        bc:['Industri','Manufacturing','Shift Report'] },
  'mfg-production':   { screen:'mfg-production',    bc:['Industri','Manufacturing','Production & Quality'] },
  'mfg-energy':       { screen:'mfg-energy',        bc:['Industri','Manufacturing','Energy & Cost'] },
  'mfg-mobile':       { screen:'mfg-mobile',        bc:['Industri','Manufacturing','Shop-Floor Mobile'] },
  'mfg-reports':      { screen:'mfg-reports',       bc:['Industri','Manufacturing','Reports'] },
  'mfg-analytics':    { screen:'mfg-analytics',     bc:['Industri','Manufacturing','AI & Analytics'] },
  'healthcare':       { screen:'healthcare',       bc:['Industri','Healthcare','Overview'] },
  'hc-registry':      { screen:'hc-registry',      bc:['Industri','Healthcare','Asset Registry & Allocation'] },
  'hc-readiness':     { screen:'hc-readiness',     bc:['Industri','Healthcare','Readiness & Device Health'] },
  'hc-coldchain':     { screen:'hc-coldchain',     bc:['Industri','Healthcare','Cold-Chain & Facility'] },
  'hc-mobile':        { screen:'hc-mobile',        bc:['Industri','Healthcare','Mobile'] },
  'hc-reports':       { screen:'hc-reports',       bc:['Industri','Healthcare','Reports'] },
  'hc-analytics':     { screen:'hc-analytics',     bc:['Industri','Healthcare','AI & Analytics'] },
  'hc-maintenance':   { screen:'hc-maintenance',   bc:['Industri','Healthcare','Kalibrasi, PM & Biaya'] },
  'hc-settings':      { screen:'hc-settings',      bc:['Industri','Healthcare','Konfigurasi'] },
  'building':         { screen:'building',          bc:['Industri','Building','Overview'] },
  'bld-registry':     { screen:'bld-registry',      bc:['Industri','Building','Asset Registry'] },
  'bld-bms':          { screen:'bld-bms',           bc:['Industri','Building','BMS Monitoring'] },
  'bld-energy':       { screen:'bld-energy',        bc:['Industri','Building','Energy & Environment'] },
  'bld-mobile':       { screen:'bld-mobile',        bc:['Industri','Building','Mobile Technician'] },
  'bld-reports':      { screen:'bld-reports',       bc:['Industri','Building','Reports'] },
  'bld-analytics':    { screen:'bld-analytics',     bc:['Industri','Building','AI & Analytics'] },
  'bld-compliance':   { screen:'bld-compliance',    bc:['Industri','Building','Compliance & Sertifikasi'] },
  'bld-spaces':       { screen:'bld-spaces',        bc:['Industri','Building','Gedung & Ruang'] },
  'bld-templates':    { screen:'bld-templates',     bc:['Industri','Building','Template Ruang & Aset'] },
  'bld-maintenance':  { screen:'bld-maintenance',   bc:['Industri','Building','Maintenance Schedule'] },
  'maint-schedule':   { screen:'maint-schedule',    bc:['Maintenance Schedule'] },
  'bld-finance':      { screen:'bld-finance',       bc:['Industri','Building','Finansial'] },
  'bld-contracts':    { screen:'bld-contracts',     bc:['Industri','Building','Kontrak & Vendor'] },
  'subscriptions':    { screen:'subscriptions',     bc:['Lisensi','Subscription'] },
  'company-master':   { screen:'company-master',    bc:['Lisensi','Company Master'] },
  'my-subscription':  { screen:'my-subscription',   bc:['Langganan','Langganan Saya'] },
  'sites':          { screen:'sites',            bc:['Settings','Sites'] },
  'country-master': { screen:'country-master',    bc:['Settings','Country Master'] },
  'locations':      { screen:'locations',        bc:['Settings','Location Master'] },
  'device-profiles': { screen:'device-profiles',   bc:['Settings','Device Profile Type'] },
  'finance-settings': { screen:'finance-settings', bc:['Settings','Pengaturan Keuangan'] },
  'sla-contracts':   { screen:'sla-contracts',   bc:['Settings','Kontrak SLA'] },
  'ai-limit':         { screen:'ai-limit',         bc:['Settings','Setting AI Limit'] },
  'ai-packages':      { screen:'ai-packages',      bc:['Settings','Package AI Analytics'] },
  'display-settings': { screen:'display-settings', bc:['Settings','Display'] },
  'location-hierarchy': { screen:'location-hierarchy', bc:['Settings','Hierarki Lokasi'] },
  'topo-groups':      { screen:'topo-groups',      bc:['Settings','Group / Departemen'] },
  'users':          { screen:'users',           bc:['Settings','Users & Roles'] },
  'alerts':         { screen:'alerts',          bc:['Settings','Alert Rules'] },
  'integrations':   { screen:'integrations',    bc:['Settings','Integrations'] },
  'backup':         { screen:'backup',          bc:['Settings','Backup & DR'] },
  // Ticketing / Work Order
  'ticket-all':      { screen:'ticket-all',      view:'all',      bc:['Ticketing','Semua Tiket'] },
  'ticket-progress': { screen:'ticket-progress', view:'progress', bc:['Ticketing','Sedang Dikerjakan'] },
  'ticket-mine':     { screen:'ticket-mine',     view:'mine',     bc:['Ticketing','Tugas Saya'] },
  'ticket-reported': { screen:'ticket-reported', view:'reported', bc:['Ticketing','Laporan Saya'] },
  'ticket-group':    { screen:'ticket-group',    view:'group',    bc:['Ticketing','Antrian Group'] },
  // Lumora (legacy)
  'lumora-dashboard': { screen:'lumora-dashboard', bc:['ESTHINK','BI Dashboard'] },
  'lumora-heatmap':   { screen:'lumora-heatmap',   bc:['ESTHINK','Heatmap & Footfall'] },
  'lumora-queue':     { screen:'lumora-queue',     bc:['ESTHINK','Queue Monitor'] },
  'lumora-flow':      { screen:'lumora-flow',      bc:['ESTHINK','People Flow & Journey'] },
  // ── ESTHINK — Retail & F&B ──
  'esthink-overview':   { screen:'esthink-overview',   bc:['ESTHINK','Intelligence','Retail & F&B','Overview'] },
  'esthink-liveops':    { screen:'esthink-liveops',    bc:['ESTHINK','Intelligence','Retail & F&B','Live Operations'] },
  'esthink-flow':       { screen:'esthink-flow',       bc:['ESTHINK','Intelligence','Retail & F&B','Customer Flow'] },
  'esthink-queue':      { screen:'esthink-queue',      bc:['ESTHINK','Intelligence','Retail & F&B','Service & Queue'] },
  'esthink-sales':      { screen:'esthink-sales',      bc:['ESTHINK','Intelligence','Retail & F&B','Sales & Conversion'] },
  'esthink-experience': { screen:'esthink-experience', bc:['ESTHINK','Intelligence','Retail & F&B','Experience'] },
  'esthink-benchmark':  { screen:'esthink-benchmark',  bc:['ESTHINK','Intelligence','Retail & F&B','Benchmarking'] },
  'esthink-alerts':     { screen:'esthink-alerts',     bc:['ESTHINK','Decision & Action','Alert & Actions'] },
  'esthink-rules':      { screen:'esthink-rules',      bc:['ESTHINK','Decision & Action','Alert Rules'] },
  'esthink-survey':     { screen:'esthink-survey',     bc:['ESTHINK','Experience Setup','Survey Builder'] },
  'esthink-csat-form':  { screen:'esthink-csat-form',  bc:['ESTHINK','Experience Setup','Public Form (Preview)'] },
  'esthink-outlets':    { screen:'esthink-outlets',    bc:['ESTHINK','Data & Administration','Outlets & Domain Pack'] },
  'esthink-zones':      { screen:'esthink-zones',      bc:['ESTHINK','Data & Administration','Zone & Service Point'] },
  'esthink-sources':    { screen:'esthink-sources',    bc:['ESTHINK','Data & Administration','Sumber Data & Connector'] },
  'esthink-import':     { screen:'esthink-import',     bc:['ESTHINK','Data & Administration','Import POS & KDS'] },
  'esthink-mapping':    { screen:'esthink-mapping',    bc:['ESTHINK','Data & Administration','Pemetaan Kamera'] },
  'esthink-license':    { screen:'esthink-license',    bc:['ESTHINK','Data & Administration','Lisensi & Kuota'] },
  'esthink-audit':      { screen:'esthink-audit',      bc:['ESTHINK','Data & Administration','Audit Log'] },
  'esthink-admin':      { screen:'esthink-admin',      bc:['ESTHINK','Data & Administration'] },
  'esthink-readiness':  { screen:'esthink-readiness',  bc:['ESTHINK','Phase 2','Implementation Readiness'] },
  'esthink-domainpack': { screen:'esthink-domainpack', bc:['ESTHINK','Phase 2','Domain Pack Builder'] },
  'esthink-bi-model': { screen:'esthink-bi-model', bc:['ESTHINK','Analytics Studio','Model Data'] },
  'esthink-bi-builder': { screen:'esthink-bi-builder', bc:['ESTHINK','Analytics Studio','Report Builder'] },
  'esthink-bi-dash': { screen:'esthink-bi-dash', bc:['ESTHINK','Analytics Studio','Dashboard'] },
  'esthink-pinned':  { screen:'esthink-pinned', bc:['ESTHINK','Intelligence','Dashboard'] },
  'esthink-bi-metric':   { screen:'esthink-bi-metric',   bc:['ESTHINK','Analytics Studio','Metric Builder'] },
  'esthink-bi-prep':     { screen:'esthink-bi-prep',     bc:['ESTHINK','Analytics Studio','Data Preparation'] },
  'esthink-bi-pipeline': { screen:'esthink-bi-pipeline', bc:['ESTHINK','Analytics Studio','Pipeline Monitor'] },
  'esthink-bi-lineage':  { screen:'esthink-bi-lineage',  bc:['ESTHINK','Analytics Studio','Lineage Explorer'] },
  'esthink-bi-explore':  { screen:'esthink-bi-explore',  bc:['ESTHINK','Analytics Studio','Explore'] },
  'esthink-whitelabel': { screen:'esthink-whitelabel', bc:['ESTHINK','Phase 2','White-label'] },
  'esthink-savedviews': { screen:'esthink-savedviews', bc:['ESTHINK','Phase 2','Saved Views'] },
  'esthink-configurator': { screen:'esthink-configurator', bc:['ESTHINK','Phase 2','Sales Configurator'] },
  'esthink-x-hc-queue':   { screen:'esthink-x-hc-queue',   bc:['ESTHINK','Intelligence','Healthcare','Antrean & Okupansi Unit'] },
  'esthink-x-hc-flow':    { screen:'esthink-x-hc-flow',    bc:['ESTHINK','Intelligence','Healthcare','Alur Pasien'] },
  'esthink-x-hc-eff':     { screen:'esthink-x-hc-eff',     bc:['ESTHINK','Intelligence','Healthcare','Efisiensi SDM & TT'] },
  'esthink-x-mfg-live':   { screen:'esthink-x-mfg-live',   bc:['ESTHINK','Intelligence','Manufacturing','Status Lini & K3 Live'] },
  'esthink-x-mfg-oee':    { screen:'esthink-x-mfg-oee',    bc:['ESTHINK','Intelligence','Manufacturing','OEE & Biaya Downtime'] },
  'esthink-x-bld-live':   { screen:'esthink-x-bld-live',   bc:['ESTHINK','Intelligence','Building','Okupansi & Utilitas Live'] },
  'esthink-x-bld-energy': { screen:'esthink-x-bld-energy', bc:['ESTHINK','Intelligence','Building','Energi & Pendapatan Sewa'] },
  'esthink-x-bh-overview':{ screen:'esthink-x-bh-overview',bc:['ESTHINK','Intelligence','Business Health','Overview'] },
  'esthink-x-bh-fin':     { screen:'esthink-x-bh-fin',     bc:['ESTHINK','Intelligence','Business Health','Financial Health'] },
  'esthink-x-bh-profit':  { screen:'esthink-x-bh-profit',  bc:['ESTHINK','Intelligence','Business Health','Profitability'] },
  'esthink-x-bh-cash':    { screen:'esthink-x-bh-cash',    bc:['ESTHINK','Intelligence','Business Health','Cash & Working Capital'] },
  'esthink-x-bh-growth':  { screen:'esthink-x-bh-growth',  bc:['ESTHINK','Intelligence','Business Health','Growth & Efficiency'] },
  'esthink-x-bh-coa':     { screen:'esthink-x-bh-coa',     bc:['ESTHINK','Intelligence','Business Health','COA Mapping'] },
  'esthink-x-edge-pii':   { screen:'esthink-x-edge-pii',   bc:['ESTHINK','Edge & Compliance','PII Policy'] },
  'esthink-x-edge-ot':    { screen:'esthink-x-edge-ot',    bc:['ESTHINK','Edge & Compliance','OT/BMS Gateway'] },
  'esthink-x-edge-admin': { screen:'esthink-x-edge-admin', bc:['ESTHINK','Edge & Compliance','Edge Administration'] },
  'esthink-x-edge-ldap':  { screen:'esthink-x-edge-ldap',  bc:['ESTHINK','Edge & Compliance','Directory (LDAP/AD)'] },
}

const TENANTS = ['PT Lintas Tol Tbk','PJR Polda Metro Jaya','Mandiri Taspen Finance','Jamkrindo','KRI Indonesia']

// Menu "Phase 2 (nanti)" disembunyikan dari sidebar. Layarnya sengaja TETAP
// terdaftar di SCREENS/NAV supaya deep-link dan breadcrumb yang sudah ada tidak
// putus — yang hilang hanya jalur masuknya. Ubah ke true untuk memunculkannya
// kembali di sidebar sekaligus di pencarian global.
const SHOW_PHASE2 = false
const PHASE2_IDS = ['esthink-readiness', 'esthink-domainpack', 'esthink-whitelabel',
  'esthink-savedviews', 'esthink-configurator']

// Item pencarian global (topbar) — dari peta NAV; sembunyikan menu yang di-hide.
// Layar lintas-company sudah pindah ke Admin Console, jadi tidak boleh lagi
// muncul di pencarian aplikasi produk.
const HIDDEN_SEARCH = new Set(['esthink-pinned', 'locations', 'country-master', 'lumora-dashboard', 'lumora-heatmap', 'lumora-queue', 'lumora-flow', 'esthink-csat-form',
  'subscriptions', 'company-master', 'ai-packages',
  // Menu yang disembunyikan tidak boleh muncul lewat pencarian — kalau tidak,
  // "hide" cuma setengah jadi.
  ...(SHOW_PHASE2 ? [] : PHASE2_IDS)])
const SEARCH_ITEMS = Object.entries(NAV)
  .filter(([id]) => !HIDDEN_SEARCH.has(id))
  .map(([navId, m]) => ({ navId, label: m.bc[m.bc.length - 1], group: m.bc.slice(0, -1).join(' · ') }))

// ── Roles ──────────────────────────────────────────────
// Estrada (pemilik produk) = Super Admin (lintas tenant). Company User =
// pengguna tenant biasa. Menu konfigurasi khusus admin disembunyikan untuk user.
// Display TIDAK admin-only: company user boleh buka (tapi hanya lihat bagian
// Ikon Perangkat; toggle SLA disembunyikan di dalam layar Display).
const ADMIN_ONLY = new Set(['ai-packages', 'subscriptions', 'company-master'])

// Catatan: TENANT_ONLY dihapus — Estrada tidak lagi masuk lewat shell produk,
// jadi tidak ada lagi menu tenant yang perlu disembunyikan darinya.

// ESTHINK: former standalone screens are now tabs inside a hub. Any cross-link or
// global-search hit for a sub-screen id is routed to its hub with the right tab open.
const SUB_TO_HUB = {
  'esthink-survey':  ['esthink-experience', 'survey'],
  'esthink-actions': ['esthink-alerts', 'inbox'],   // Action Board dihapus — tautan lama ke Inbox
  'esthink-rules':   ['esthink-alerts', 'rules'],
  'esthink-sources': ['esthink-admin', 'sources'],
  'esthink-import':  ['esthink-admin', 'import'],
  'esthink-mapping': ['esthink-admin', 'mapping'],
  'esthink-outlets': ['esthink-admin', 'outlets'],
  'esthink-zones':   ['esthink-admin', 'zones'],
  'esthink-license': ['esthink-admin', 'license'],
  'esthink-audit':   ['esthink-admin', 'audit'],
}

export default function App() {
  const SHELL = resolveShell()
  const HOME  = SHELL === 'esthink' ? 'esthink-overview' : 'dashboard'
  const [activeNav, setActiveNav]   = useState(HOME)
  const [screen, setScreen]         = useState(HOME)
  const [lang, setLang]             = useState('ID')
  const [tenants, setTenants]       = useState([])
  const [activeTenant, setActiveTenant] = useState(null)
  const [tenantOpen, setTenantOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [auth, setAuth]             = useState(loadAuth)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [navParams, setNavParams]   = useState(null)   // parameter antar-menu (mis. buka tiket tertentu)
  const role    = auth?.role
  const isAdmin = role === 'super_admin'
  const meta    = ROLE_META[role] || ROLE_META.company_user

  // ── Tenant aktif: SATU sumber, tanpa percabangan peran di jalur data ──
  // Company user  → tenant yang tertulis di akunnya (tidak bisa diubah dari UI).
  // Estrada       → tenant yang tertulis di Sesi Dukungan; tanpa sesi, tidak ada
  //                 tenant sama sekali. Tidak ada dropdown ganti tenant di sini.
  const [support, setSupport] = useState(() => getSupportSession())
  const tenantName = isAdmin ? (support?.tenantName ?? null) : (auth?.tenant ?? null)

  // GAGAL-TERTUTUP: punya tenant tapi companynya tidak ditemukan berarti tidak
  // ada entitlement yang bisa dibuktikan — bukan berarti boleh semuanya.
  // (Estrada tanpa tenant memang tidak difilter; itu kasus yang berbeda.)
  const company  = useMemo(() => companyByName(tenantName), [tenantName])
  const unknownTenant = !!tenantName && !company
  const allowed  = useMemo(() => (tenantName ? (company ? effectiveMenus(company, auth?.group) : new Set()) : null), [tenantName, company, auth])
  const entitled = useMemo(() => (tenantName ? (company ? entitledMenus(company) : new Set()) : null), [tenantName, company])

  // Shell yang berlaku. Bila URL tidak menyebut, ikuti peran & lisensi.
  const fallbackProduct = productLicensed(entitled, 'esopt') ? 'esopt' : 'esthink'
  const shell = SHELL ?? (isAdmin && !support ? 'admin' : (support?.product ?? fallbackProduct))
  const isEsopt   = shell === 'esopt'
  const isEsthink = shell === 'esthink'
  // Dashboard Studio yang ditampilkan di menu Intelligence, dikelompokkan per domain.
  const [studio] = useStudio()
  const pinned = isEsthink ? pinnedDashboards(studio) : []
  const pinOpen = activeNav === 'esthink-pinned' ? pinned.find(d => d.id === navParams?.open) : null
  const groupActive = dom => (pinOpen && dashDomain(pinOpen) === dom ? 'esthink-pinned' : activeNav)
  const pinnedItems = dom => pinned.filter(d => dashDomain(d) === dom).map(d => (
    <NavItem key={d.id} icon={<LayoutDashboard size={13}/>} label={d.name.replace(new RegExp(`^${dom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*·\\s*`), '')} navId="esthink-pinned"
      active={pinOpen?.id === d.id ? 'esthink-pinned' : null} go={() => navigate('esthink-pinned', { open: d.id })} sub />
  ))

  // Menu tersaring dua kali: milik shell ini, lalu entitlement tenant.
  const can = (menuId) => inShell(shell, menuId) && (!allowed || allowed.has(menuId))
  const esthinkAlerts = useEsthinkAlerts()
  const esthinkOpenAlerts = esthinkAlerts.filter(x => x.status === 'open' && canSeeAlert(x, esthinkAccess(auth))).length

  // Pencarian global hanya menawarkan layar milik shell yang sedang dibuka.
  const shellSearchItems = useMemo(
    () => SEARCH_ITEMS.filter(i => navInShell(shell, i.navId)),
    [shell])

  // Load tenants from DB; default to the first (PT Lintas Tol Tbk).
  useEffect(() => {
    let alive = true
    listTenants()
      .then(rows => {
        if (alive && rows.length) {
          setTenants(rows)
          // Default to the primary tenant (the one carrying the seeded data).
          const primary = rows.find(t => t.code === 'JM') ?? rows[0]
          setActiveTenant(primary)
        }
      })
      .catch(e => console.error('Failed to load tenants:', e.message))
    return () => { alive = false }
  }, [])

  // Samakan objek tenant (butuh id untuk query) dengan nama yang sudah ditetapkan.
  useEffect(() => {
    if (!tenants.length || !tenantName) return
    const t = tenants.find(x => x.name === tenantName)
    if (t && t.id !== activeTenant?.id) setActiveTenant(t)
  }, [tenants, tenantName])

  // ESOPT dan ESTHINK dijual sebagai produk terpisah. Tenant yang hanya membeli
  // salah satunya tidak boleh mendarat di produk lain sama sekali — kalau URL
  // menunjuk produk yang salah, lempar diam-diam ke produk miliknya. Halaman
  // penawaran hanya untuk tenant yang memang tidak punya keduanya.
  useEffect(() => {
    if (!auth || isAdmin || !entitled) return
    if (productLicensed(entitled, shell)) return
    const other = shell === 'esopt' ? 'esthink' : 'esopt'
    if (productLicensed(entitled, other)) gotoShell(other)
  }, [auth, isAdmin, entitled, shell])

  // Judul tab mengikuti produk yang dibuka — tenant ESTHINK-only tidak sepatutnya
  // melihat tulisan "ESOPT" di tab browsernya.
  useEffect(() => {
    const p = PRODUCTS[shell]
    if (p) document.title = `${p.label} — ${p.sub}`
  }, [shell])

  // Menu yang tidak dimiliki shell ini dikembalikan ke beranda shell.
  useEffect(() => {
    const esth = activeNav.startsWith('esthink-')
    if (isEsthink && !esth) { setActiveNav('esthink-overview'); setScreen('esthink-overview') }
    if (isEsopt && esth)    { setActiveNav('dashboard');        setScreen('dashboard') }
  }, [shell])

  const tenant = tenantName ?? activeTenant?.name ?? TENANTS[0]

  // Indeks pencarian global (FR-SPF-026) — objek lintas modul, dibatasi scope
  // izin user. Dibangun ulang saat tenant / hak akses berubah, bukan tiap ketik.
  const [searchIndex, setSearchIndex] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  useEffect(() => {
    if (!activeTenant?.id) { setSearchIndex([]); return }
    let alive = true
    setSearchLoading(true)
    collectSearchIndex(activeTenant.id, can)
      .then(ix => { if (alive) setSearchIndex(ix) })
      .catch(() => { if (alive) setSearchIndex([]) })
      .finally(() => { if (alive) setSearchLoading(false) })
    return () => { alive = false }
  }, [activeTenant, allowed])

  // Badge "Antrian Group": jumlah tiket yang masih menganggur di antrian grup user.
  // Dihitung ulang tiap pindah menu supaya angkanya ikut turun setelah diambil.
  const [queueCount, setQueueCount] = useState(0)
  useEffect(() => {
    if (!activeTenant?.id) { setQueueCount(0); return }
    let alive = true
    const scope = myGroupScope(activeTenant.id, auth?.group)
    const recount = () => {
      Tickets.list(activeTenant.id)
        .then(rows => {
          if (!alive) return
          setQueueCount(rows.filter(t =>
            !t.assignee && t.team && t.status !== 'Closed' &&
            (scope === null || scope.includes(t.team))).length)
        })
        .catch(() => {})
    }
    recount()
    // Layar Ticketing memancarkan event ini setiap daftar tiket dimuat ulang,
    // sehingga badge ikut turun begitu tiket ditugaskan ke perorangan.
    window.addEventListener('atlasone:tickets-changed', recount)
    return () => { alive = false; window.removeEventListener('atlasone:tickets-changed', recount) }
  }, [activeTenant, auth, activeNav])

  // Tiket PM otomatis H-7: dibuat begitu tenant dibuka di ESOPT, tidak menunggu
  // halaman Maintenance Schedule dibuka.
  useEffect(() => {
    if (!activeTenant?.id || shell !== 'esopt') return
    const mods = licensedModules(allowed)
    if (mods.length) syncPmTickets(activeTenant.id, mods).catch(() => {})
  }, [activeTenant?.id, shell, allowed])

  const navigate = (navId, params = null) => {
    // Route former standalone screens to their hub + tab.
    let hubTab
    const hub = SUB_TO_HUB[navId]
    if (hub) { navId = hub[0]; hubTab = hub[1] }
    // Layar lintas-company sudah pindah ke Admin Console, jadi tidak ada lagi
    // menu khusus admin di shell produk. Sisa penjagaan: menu yang bukan milik
    // shell ini tidak boleh dibuka lewat pencarian atau tautan silang.
    if (ADMIN_ONLY.has(navId) || !NAV[navId]) navId = HOME
    if (!navInShell(shell, navId)) navId = HOME
    setActiveNav(navId)
    setScreen(NAV[navId].screen)
    setNavParams(hubTab ? { ...(params || {}), _tab: hubTab } : params)
    setSidebarOpen(false)   // close the mobile drawer after selecting
  }

  const onLogin = (session) => {
    setAuth(session); saveAuth(session)
    // Estrada mendarat di Admin Console; pelanggan mendarat di produknya.
    if (session.role === 'super_admin') { gotoShell('admin'); return }
    // Pelanggan mendarat di produk yang BENAR-BENAR dia langganan. Entitlement
    // dihitung ulang dari sesi baru, bukan dari state `entitled` — state itu
    // masih memuat user sebelumnya saat fungsi ini berjalan.
    const ent = session.tenant ? entitledMenus(companyByName(session.tenant)) : null
    const target = productLicensed(ent, 'esopt') ? 'esopt' : 'esthink'
    if (resolveShell() !== target) { gotoShell(target); return }
    setActiveNav(HOME); setScreen(HOME)
  }
  const logout = () => {
    endSupportSession('logout')
    clearAuth(); setAuth(null); setUserMenuOpen(false)
    // Buang penanda shell dari URL. Tanpa ini, user berikutnya yang login di tab
    // yang sama ikut terbawa ke shell milik user sebelumnya — dan kalau produk
    // itu tidak dilisensikan, dia mendarat di halaman "modul belum aktif".
    clearShellParam()
    setActiveNav(HOME); setScreen(HOME)
  }
  const stopSupport = () => { endSupportSession('ended'); setSupport(null); gotoShell('admin') }

  // Belum login → tampilkan halaman login (setelah semua hook dipanggil).
  if (!auth) return <Login onLogin={onLogin} />

  // ── Gerbang 1: Admin Console ──────────────────────────────────────────
  if (shell === 'admin') {
    if (!isAdmin) return <AdminDenied onBack={() => gotoShell(fallbackProduct)} onLogout={logout} />
    return <AdminApp tenants={tenants} auth={auth} onLogout={logout} />
  }

  // ── Gerbang 2: scope tenant ───────────────────────────────────────────
  // Estrada tidak memiliki tenant. Tanpa sesi dukungan, tidak ada yang dirender.
  if (isAdmin && !support) {
    return <NeedSupportSession product={shell} onOpenConsole={() => gotoShell('admin')} onLogout={logout} />
  }

  // ── Gerbang 3: lisensi modul ──────────────────────────────────────────
  const licensedHere = productLicensed(entitled, shell)
  const reviewMode   = !licensedHere && !!support        // keputusan U7
  if (!licensedHere && !reviewMode) {
    const other = shell === 'esopt' ? 'esthink' : 'esopt'
    return <ModuleInactive product={shell} tenantName={tenant} onLogout={logout} unknownTenant={unknownTenant}
      otherProduct={productLicensed(entitled, other) ? other : null} />
  }

  if (screen.startsWith('noc')) {
    const nv = NAV[activeNav]
    return <NOCWallboard tenantId={activeTenant?.id} tenantName={tenant} module={nv.module} moduleName={nv.moduleName} go={navigate}
      onExit={() => navigate(['all', 'it', 'fleet', 'mfg', 'healthcare', 'building'].includes(nv.module) ? 'dashboard' : 'esthink-overview')} />
  }

  // ESTHINK public CSAT form — standalone full-screen page, no chrome (no-login preview).
  if (activeNav === 'esthink-csat-form') {
    return <EsthinkCsatPublic survey={navParams?.survey} onExit={s => navigate('esthink-survey', s ? { survey: s } : null)} />
  }

  const Screen = SCREENS[screen]
  const bc     = NAV[activeNav].bc

  return (
    <div className="app-wrap" onClick={() => { if(tenantOpen) setTenantOpen(false); if(userMenuOpen) setUserMenuOpen(false) }}>
      <a href="#main-content" className="skip-link">Lewati ke konten utama</a>
      <div className={`sidebar-backdrop${sidebarOpen ? ' show' : ''}`} onClick={() => setSidebarOpen(false)} aria-hidden="true"/>
      {/* ── Sidebar ─────────────────────────── */}
      <aside className={`x-sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Navigasi utama">
        <div className="logo-area">
          <div className="logo-icon">E</div>
          <div className="logo-text">
            <div className="logo-name" style={{display:'flex',alignItems:'center',gap:6}}>
              {isEsthink ? 'ESTHINK' : 'ESOPT'}
              {isEsthink && (
                <span style={{
                  fontSize:8,fontWeight:700,letterSpacing:'0.07em',
                  background:'linear-gradient(90deg,#5821B6,#818CF8)',
                  color:'#fff',padding:'1px 5px',borderRadius:3,lineHeight:1.6,
                }}>RETAIL &amp; F&amp;B</span>
              )}
            </div>
            <div className="logo-sub">{PRODUCTS[shell]?.sub}</div>
          </div>
        </div>

        {/* Platform — ESTHINK punya IA-nya sendiri, jadi seksi ini milik ESOPT. */}
        {isEsopt && (<>
        <div className="nav-sect">
          <span className="nav-sect-lbl">Platform</span>
          <NavGroup icon={<LayoutDashboard/>} label="Dashboard" defaultOpen={true} active={activeNav} ids={['dashboard','dashboard-cfo']}>
            <NavItem icon={<LayoutDashboard size={13}/>} label="Dashboard Operasional" navId="dashboard"     active={activeNav} go={navigate} sub />
            <NavItem icon={<DollarSign size={13}/>}      label="Dashboard Finansial"   navId="dashboard-cfo" active={activeNav} go={navigate} sub />
          </NavGroup>
          {can('finance') && <NavItem icon={<Landmark/>} label="CFO Dashboard" navId="cfo-exec"     active={activeNav} go={navigate} />}
          {can('alerts')  && <NavItem icon={<Bell/>}     label="Alert Center"  navId="alert-center" active={activeNav} go={navigate} badge="7" />}
          {(can('it') || can('fleet') || can('building')) && <NavItem icon={<Wrench/>} label="Maintenance Schedule" navId="maint-schedule" active={activeNav} go={navigate} />}
          {can('reports') && <NavItem icon={<FileText/>} label="Reports"       navId="reports"      active={activeNav} go={navigate} />}
          {can('audit')   && <NavItem icon={<Archive/>}  label="Audit Log"     navId="audit-log"    active={activeNav} go={navigate} />}
          {can('ai-chat') && <NavItem icon={<MessageSquare/>} label="AI Chat"  navId="chat"         active={activeNav} go={navigate} />}
          {can('it')      && <NavItem icon={<Antenna/>}  label="Agent Management" navId="telegraf"  active={activeNav} go={navigate} />}
          {can('noc') && (
          <NavGroup icon={<Monitor/>} label="NOC Wallboard" defaultOpen={false} active={activeNav} ids={['noc','noc-it','noc-fleet','noc-mfg','noc-hc','noc-bld']}>
            <NavItem icon={<Monitor size={13}/>}   label="Semua"            navId="noc"         active={activeNav} go={navigate} sub />
            {can('it')     && <NavItem icon={<Server size={13}/>}    label="IT Infrastructure" navId="noc-it"     active={activeNav} go={navigate} sub />}
            {can('fleet')  && <NavItem icon={<Truck size={13}/>}     label="Fleet & Vehicle"  navId="noc-fleet"   active={activeNav} go={navigate} sub />}
            {can('manufacturing') && <NavItem icon={<Factory size={13}/>}    label="Manufacturing"   navId="noc-mfg"     active={activeNav} go={navigate} sub />}
            {can('healthcare')    && <NavItem icon={<HeartPulse size={13}/>} label="Healthcare"      navId="noc-hc"      active={activeNav} go={navigate} sub />}
            {can('building')      && <NavItem icon={<Building2 size={13}/>}  label="Building"        navId="noc-bld"     active={activeNav} go={navigate} sub />}
          </NavGroup>
          )}
        </div>
        </>)}

        {can('it') && (
        <div className="nav-sect">
          <span className="nav-sect-lbl">IT Infrastructure</span>
          <NavItem icon={<Radio/>}      label="Network Topology" navId="topology"     active={activeNav} go={navigate} />
          <NavItem icon={<Server/>}     label="Servers & Apps"   navId="servers"      active={activeNav} go={navigate} />
          <NavItem icon={<Database/>}   label="Asset Registry"   navId="registry"     active={activeNav} go={navigate} />
          <NavItem icon={<MapPin/>}     label="Device Map"       navId="it-devicemap" active={activeNav} go={navigate} />
          <NavItem icon={<Activity/>}   label="Monitoring Perangkat" navId="nms"     active={activeNav} go={navigate} />
          <NavItem icon={<BarChart3/>}  label="Capacity"         navId="capacity"     active={activeNav} go={navigate} />
          <NavItem icon={<Network/>}    label="IP Management"    navId="ip-management" active={activeNav} go={navigate} />
          <NavItem icon={<Lock/>}       label="SSL Certificates" navId="ssl-certs"    active={activeNav} go={navigate} />
          {aiActive(activeTenant?.id) && <NavItem icon={<Brain/>} label="AI & Analytics" navId="it-analytics" active={activeNav} go={navigate} />}
        </div>
        )}

        {can('fleet') && (
        <div className="nav-sect">
          <span className="nav-sect-lbl">Fleet & Vehicle</span>
          <NavItem icon={<Map/>}        label="Live Map"         navId="fleet-map"      active={activeNav} go={navigate} />
          <NavItem icon={<Route/>}      label="Trip Management"  navId="fleet-trips"    active={activeNav} go={navigate} />
          <NavItem icon={<Truck/>}      label="Fleet Registry"   navId="fleet-registry" active={activeNav} go={navigate} />
          <NavItem icon={<Snowflake/>}  label="Cold-Chain"       navId="fleet-coldchain" active={activeNav} go={navigate} />
          <NavItem icon={<CreditCard/>} label="Driver Master"    navId="driver-master"  active={activeNav} go={navigate} />
          <NavItem icon={<Activity/>}   label="Driver Behaviour" navId="driver"         active={activeNav} go={navigate} />
          {/* Paket AI "Tidak aktif" → menu AI & Analytics disembunyikan (PRD Package AI 9.3) */}
          {aiActive(activeTenant?.id) && <NavItem icon={<Brain/>} label="AI & Analytics" navId="fleet-analytics" active={activeNav} go={navigate} />}
        </div>
        )}

        {/* Industri — Manufacturing / Healthcare / Building.
            Tiap NavGroup punya lisensinya sendiri; seluruh seksi hilang bila
            tenant tidak memegang satu pun di antaranya. */}
        {(can('manufacturing') || can('healthcare') || can('building')) && (
        <div className="nav-sect">
          <span className="nav-sect-lbl">Industri</span>
          {can('manufacturing') && (
          <NavGroup icon={<Factory/>} label="Manufacturing" defaultOpen={false} active={activeNav} ids={['mfg-machines','mfg-condition','mfg-production','mfg-shift','mfg-energy','mfg-analytics']}>
            <NavItem icon={<HardDrive size={13}/>}    label="Machine Registry"        navId="mfg-machines"    active={activeNav} go={navigate} sub />
            <NavItem icon={<Activity size={13}/>}     label="Condition Monitoring"    navId="mfg-condition"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Boxes size={13}/>}        label="Production & Quality"    navId="mfg-production"   active={activeNav} go={navigate} sub />
            <NavItem icon={<ClipboardList size={13}/>} label="Shift Report"           navId="mfg-shift"       active={activeNav} go={navigate} sub />
            <NavItem icon={<Zap size={13}/>}          label="Energy & Cost"           navId="mfg-energy"      active={activeNav} go={navigate} sub />
            <NavItem icon={<Brain size={13}/>}        label="AI & Analytics"          navId="mfg-analytics"   active={activeNav} go={navigate} sub />
          </NavGroup>
          )}
          {can('healthcare') && (
          <NavGroup icon={<HeartPulse/>} label="Healthcare" defaultOpen={false} active={activeNav} ids={['hc-registry','hc-readiness','hc-maintenance','hc-coldchain','hc-analytics','hc-settings']}>
            <NavItem icon={<Boxes size={13}/>}         label="Asset Registry & Allocation" navId="hc-registry"    active={activeNav} go={navigate} sub />
            <NavItem icon={<Activity size={13}/>}      label="Readiness & Device Health"   navId="hc-readiness"   active={activeNav} go={navigate} sub />
            <NavItem icon={<ClipboardCheck size={13}/>} label="Kalibrasi, PM & Biaya"       navId="hc-maintenance" active={activeNav} go={navigate} sub />
            <NavItem icon={<Thermometer size={13}/>}   label="Cold-Chain & Facility"       navId="hc-coldchain"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Brain size={13}/>}         label="AI & Analytics"              navId="hc-analytics"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Sliders size={13}/>}       label="Konfigurasi"                 navId="hc-settings"    active={activeNav} go={navigate} sub />
          </NavGroup>
          )}
          {can('building') && (
          <NavGroup icon={<Building2/>} label="Building" defaultOpen={false} active={activeNav} ids={['bld-spaces','bld-templates','bld-registry','bld-mobile','bld-bms','bld-energy','bld-maintenance','bld-contracts','bld-compliance','bld-finance','bld-analytics']}>
            <NavItem icon={<Layers size={13}/>}    label="Gedung & Ruang"           navId="bld-spaces"      active={activeNav} go={navigate} sub />
            <NavItem icon={<LayoutTemplate size={13}/>} label="Template Ruang & Aset" navId="bld-templates"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Boxes size={13}/>}     label="Asset Registry"           navId="bld-registry"    active={activeNav} go={navigate} sub />
            <NavItem icon={<Smartphone size={13}/>} label="Mobile Technician"       navId="bld-mobile"      active={activeNav} go={navigate} sub />
            <NavItem icon={<Monitor size={13}/>}   label="BMS Monitoring"           navId="bld-bms"         active={activeNav} go={navigate} sub />
            <NavItem icon={<Zap size={13}/>}       label="Energy & Environment"     navId="bld-energy"      active={activeNav} go={navigate} sub />
            <NavItem icon={<Wrench size={13}/>}    label="Maintenance Schedule" navId="bld-maintenance" active={activeNav} go={navigate} sub />
            <NavItem icon={<FileSignature size={13}/>} label="Kontrak & Vendor"       navId="bld-contracts"   active={activeNav} go={navigate} sub />
            <NavItem icon={<ClipboardCheck size={13}/>} label="Compliance & Sertifikasi" navId="bld-compliance" active={activeNav} go={navigate} sub />
            <NavItem icon={<Wallet size={13}/>}    label="Finansial"                navId="bld-finance"     active={activeNav} go={navigate} sub />
            <NavItem icon={<Brain size={13}/>}     label="AI & Analytics"           navId="bld-analytics"   active={activeNav} go={navigate} sub />
          </NavGroup>
          )}
        </div>
        )}

        {/* ── ESTHINK — Intelligence, satu grup per Domain Pack (Retail & F&B, Healthcare, Manufacturing, Building) + Business Health ── */}
        {can('retail') && (
        <div className="nav-sect">
          <span className="nav-sect-lbl" style={{
            background:'linear-gradient(90deg,#5821B6,#818CF8)',
            WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
            fontWeight:700, letterSpacing:'0.07em',
          }}>ESTHINK — INTELLIGENCE</span>

          <NavGroup icon={<Store/>} label="Retail & F&B" defaultOpen={true} active={groupActive('Retail & F&B')}
            ids={['esthink-pinned','esthink-overview','esthink-liveops','esthink-flow','esthink-queue','esthink-sales','esthink-experience','esthink-benchmark']}>
            <NavItem icon={<LayoutDashboard size={13}/>} label="Overview"           navId="esthink-overview"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Activity size={13}/>}        label="Live Operations"    navId="esthink-liveops"    active={activeNav} go={navigate} sub />
            <NavItem icon={<Thermometer size={13}/>}     label="Customer Flow"      navId="esthink-flow"       active={activeNav} go={navigate} sub />
            <NavItem icon={<Clock size={13}/>}           label="Service & Queue"    navId="esthink-queue"      active={activeNav} go={navigate} sub />
            <NavItem icon={<DollarSign size={13}/>}      label="Sales & Conversion" navId="esthink-sales"      active={activeNav} go={navigate} sub />
            <NavItem icon={<Smile size={13}/>}           label="Experience"         navId="esthink-experience" active={activeNav} go={navigate} sub />
            <NavItem icon={<BarChart3 size={13}/>}       label="Benchmarking"       navId="esthink-benchmark"  active={activeNav} go={navigate} sub />
            {pinnedItems('Retail & F&B')}
          </NavGroup>
          <NavGroup icon={<HeartPulse/>} label="Healthcare" defaultOpen={false} active={groupActive('Healthcare')} ids={['esthink-pinned','esthink-x-hc-queue','esthink-x-hc-flow','esthink-x-hc-eff']}>
            <NavItem icon={<Clock size={13}/>}    label="Antrean & Okupansi" navId="esthink-x-hc-queue" active={activeNav} go={navigate} sub />
            <NavItem icon={<Route size={13}/>}    label="Alur Pasien"        navId="esthink-x-hc-flow"  active={activeNav} go={navigate} sub />
            <NavItem icon={<Users size={13}/>}    label="Efisiensi SDM & TT" navId="esthink-x-hc-eff"   active={activeNav} go={navigate} sub />
            {pinnedItems('Healthcare')}
          </NavGroup>
          <NavGroup icon={<Factory/>} label="Manufacturing" defaultOpen={false} active={groupActive('Manufacturing')} ids={['esthink-pinned','esthink-x-mfg-live','esthink-x-mfg-oee']}>
            <NavItem icon={<Activity size={13}/>}  label="Status Lini & K3"     navId="esthink-x-mfg-live" active={activeNav} go={navigate} sub />
            <NavItem icon={<BarChart3 size={13}/>} label="OEE & Biaya Downtime" navId="esthink-x-mfg-oee"  active={activeNav} go={navigate} sub />
            {pinnedItems('Manufacturing')}
          </NavGroup>
          <NavGroup icon={<Building2/>} label="Building" defaultOpen={false} active={groupActive('Building')} ids={['esthink-pinned','esthink-x-bld-live','esthink-x-bld-energy']}>
            <NavItem icon={<Users size={13}/>} label="Okupansi & Utilitas"  navId="esthink-x-bld-live"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Zap size={13}/>}   label="Energi & Sewa"        navId="esthink-x-bld-energy" active={activeNav} go={navigate} sub />
            {pinnedItems('Building')}
          </NavGroup>
          <NavGroup icon={<Landmark/>} label="Business Health" defaultOpen={false} active={groupActive('Business Health')} ids={['esthink-pinned','esthink-x-bh-overview','esthink-x-bh-fin','esthink-x-bh-profit','esthink-x-bh-cash','esthink-x-bh-growth','esthink-x-bh-coa']}>
            <NavItem icon={<LayoutDashboard size={13}/>} label="Overview"               navId="esthink-x-bh-overview" active={activeNav} go={navigate} sub />
            <NavItem icon={<Shield size={13}/>}          label="Financial Health"       navId="esthink-x-bh-fin"      active={activeNav} go={navigate} sub />
            <NavItem icon={<DollarSign size={13}/>}      label="Profitability"          navId="esthink-x-bh-profit"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Wallet size={13}/>}          label="Cash & Working Capital" navId="esthink-x-bh-cash"     active={activeNav} go={navigate} sub />
            <NavItem icon={<BarChart2 size={13}/>}       label="Growth & Efficiency"    navId="esthink-x-bh-growth"   active={activeNav} go={navigate} sub />
            <NavItem icon={<List size={13}/>}            label="COA Mapping"            navId="esthink-x-bh-coa"      active={activeNav} go={navigate} sub />
            {pinnedItems('Business Health')}
          </NavGroup>
        </div>
        )}

        {/* ── ESTHINK — tindak lanjut, data, dan administrasi (berlaku untuk semua domain) ── */}
        {can('retail') && (
        <div className="nav-sect">
          <span className="nav-sect-lbl" style={{
            background:'linear-gradient(90deg,#5821B6,#818CF8)',
            WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
            fontWeight:700, letterSpacing:'0.07em',
          }}>ESTHINK — ALAT & ADMINISTRASI</span>
          {/* Decision & Admin dalam hub bertab. Reports ESTHINK di luar lingkup sejak 1 Des 2026. */}
          {can('alerts')  && <NavItem icon={<Bell/>}     label="Alert & Actions"  navId="esthink-alerts"  active={activeNav} go={navigate} badge={esthinkOpenAlerts ? String(esthinkOpenAlerts) : undefined} />}
          <NavItem icon={<Database/>} label="Data & Administration" navId="esthink-admin"  active={activeNav} go={navigate} />
          <NavGroup icon={<Layers/>} label="Analytics Studio" defaultOpen={false} active={activeNav}
            ids={['esthink-bi-dash','esthink-bi-prep','esthink-bi-pipeline','esthink-bi-model','esthink-bi-metric','esthink-bi-builder','esthink-bi-explore','esthink-bi-lineage']}>
            {/* Dashboard = pintu masuk Studio (Beranda Studio dihapus 1 Des 2026). */}
            <NavItem icon={<LayoutDashboard size={13}/>} label="Dashboard"        navId="esthink-bi-dash"     active={activeNav} go={navigate} sub />
            <NavItem icon={<Sliders size={13}/>}         label="Data Preparation" navId="esthink-bi-prep"     active={activeNav} go={navigate} sub />
            <NavItem icon={<Activity size={13}/>}        label="Pipeline Monitor" navId="esthink-bi-pipeline" active={activeNav} go={navigate} sub />
            <NavItem icon={<Layers size={13}/>}          label="Model Data"       navId="esthink-bi-model"    active={activeNav} go={navigate} sub />
            <NavItem icon={<ClipboardCheck size={13}/>}  label="Metric Builder"   navId="esthink-bi-metric"   active={activeNav} go={navigate} sub />
            <NavItem icon={<BarChart3 size={13}/>}       label="Report Builder"   navId="esthink-bi-builder"  active={activeNav} go={navigate} sub />
            <NavItem icon={<List size={13}/>}            label="Explore"          navId="esthink-bi-explore"  active={activeNav} go={navigate} sub />
            <NavItem icon={<GitBranch size={13}/>}       label="Lineage Explorer" navId="esthink-bi-lineage"  active={activeNav} go={navigate} sub />
          </NavGroup>
          {/* Lintas produk — cakupannya tetap dibatasi lisensi & hak akses. */}
          {can('ai-chat') && <NavItem icon={<MessageSquare/>} label="AI Chat" navId="chat" active={activeNav} go={navigate} />}
          <NavGroup icon={<Lock/>} label="Edge & Compliance" defaultOpen={false} active={activeNav} ids={['esthink-x-edge-pii','esthink-x-edge-ot','esthink-x-edge-admin','esthink-x-edge-ldap']}>
            <NavItem icon={<Shield size={13}/>}    label="PII Policy"          navId="esthink-x-edge-pii"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Network size={13}/>}   label="OT/BMS Gateway"      navId="esthink-x-edge-ot"    active={activeNav} go={navigate} sub />
            <NavItem icon={<HardDrive size={13}/>} label="Edge Administration" navId="esthink-x-edge-admin" active={activeNav} go={navigate} sub />
            <NavItem icon={<Users size={13}/>}     label="Directory (LDAP/AD)" navId="esthink-x-edge-ldap"  active={activeNav} go={navigate} sub />
          </NavGroup>

          {SHOW_PHASE2 && (
          <NavGroup icon={<Boxes/>} label="Phase 2 (nanti)" defaultOpen={false} active={activeNav}
            ids={PHASE2_IDS}>
            <NavItem icon={<ClipboardCheck size={13}/>} label="Impl. Readiness"     navId="esthink-readiness"   active={activeNav} go={navigate} sub />
            <NavItem icon={<Layers size={13}/>}   label="Domain Pack Builder" navId="esthink-domainpack"  active={activeNav} go={navigate} sub />
            <NavItem icon={<Palette size={13}/>}  label="White-label"         navId="esthink-whitelabel"  active={activeNav} go={navigate} sub />
            <NavItem icon={<Bookmark size={13}/>} label="Saved Views"         navId="esthink-savedviews"  active={activeNav} go={navigate} sub />
            <NavItem icon={<Sliders size={13}/>}  label="Sales Configurator"  navId="esthink-configurator" active={activeNav} go={navigate} sub />
          </NavGroup>
          )}
        </div>
        )}

        {can('ticketing') && (
        <div className="nav-sect">
          <span className="nav-sect-lbl">Ticketing</span>
          {/* Dua grup menu, seperti semula — penamaan disesuaikan.
              "Tiket"    → tiket yang ditugaskan ke ORANG (buat tiket → assign user)
              "Antrian Group" → antrian GRUP (buat tiket → assign grup) */}
          {/* Satu grup menu; "Antrian Group" adalah tab di halaman tiket yang sama,
              bukan halaman terpisah. */}
          <NavGroup icon={<ClipboardList/>} label="Tiket" defaultOpen={true} active={activeNav}
            ids={['ticket-all','ticket-progress','ticket-mine','ticket-reported','ticket-group']}>
            <NavItem icon={<List size={13}/>}  label="Semua Tiket"       navId="ticket-all"      active={activeNav} go={navigate} sub />
            <NavItem icon={<Clock size={13}/>} label="Sedang Dikerjakan" navId="ticket-progress" active={activeNav} go={navigate} sub />
            <NavItem icon={<User size={13}/>}  label="Tugas Saya"        navId="ticket-mine"     active={activeNav} go={navigate} sub />
            <NavItem icon={<FileText size={13}/>} label="Laporan Saya"   navId="ticket-reported" active={activeNav} go={navigate} sub />
            <NavItem icon={<Users size={13}/>} label="Antrian Group"     navId="ticket-group"    active={activeNav} go={navigate} sub
              badge={queueCount > 0 ? String(queueCount) : undefined} />
          </NavGroup>
        </div>
        )}

        {/* ── Fondasi platform untuk shell ESTHINK ──────────────────────────
            Group/Departemen dan kanal notifikasi adalah Lapis 0 — dibutuhkan
            tenant ESTHINK-only juga. Hierarki Lokasi TIDAK ada di sini: PRD
            ESTHINK memakai Organization → Outlet → Zone → ServicePoint yang
            kedalamannya tetap, dan seluruhnya dikelola di hub Data &
            Administration. */}
        {isEsthink && (
        <div className="nav-sect" style={{marginTop:'auto', borderTop:'1px solid var(--border-dim)', paddingTop:12}}>
          <span className="nav-sect-lbl">Platform</span>
          <NavItem icon={<Globe/>}   label="Hierarki Lokasi"    navId="location-hierarchy" active={activeNav} go={navigate} />
          <NavItem icon={<Network/>} label="Group / Departemen" navId="topo-groups"        active={activeNav} go={navigate} />
          <NavItem icon={<Users/>}   label="Users & Roles"      navId="users"              active={activeNav} go={navigate} />
          <NavItem icon={<Shield/>}  label="Integrations"       navId="integrations"       active={activeNav} go={navigate} />
          {/* Tanpa "Langganan Saya": di ESTHINK isinya dibawa tab
              Data & Administration ▸ Lisensi & Kuota. */}
        </div>
        )}

        {/* Settings — milik ESOPT. ESTHINK memakai seksi Platform di atas. */}
        {isEsopt && (
        <div className="nav-sect" style={{marginTop:'auto', borderTop:'1px solid var(--border-dim)', paddingTop:12}}>
          <span className="nav-sect-lbl">Settings</span>
          <NavItem icon={<MapPin/>}    label="Sites"         navId="sites"        active={activeNav} go={navigate} />
          {/* Country Master & Location Master disembunyikan sementara (atas permintaan) */}
          {/* <NavItem icon={<Map/>}       label="Country Master"  navId="country-master" active={activeNav} go={navigate} /> */}
          {/* <NavItem icon={<MapPin/>}    label="Location Master" navId="locations"  active={activeNav} go={navigate} /> */}
          <NavItem icon={<DollarSign/>} label="Pengaturan Keuangan" navId="finance-settings" active={activeNav} go={navigate} />
          {/* Konfigurasi Skor dan Status tidak lagi berdiri sebagai halaman Settings:
              pengaturannya ada di Driver Behaviour ▸ tombol "Pengaturan Skor",
              menempel pada layar yang memakainya. */}
          <NavItem icon={<FileText/>}  label="Kontrak SLA"   navId="sla-contracts" active={activeNav} go={navigate} />
          {/* Setting AI Limit kembali ke tenant (PRD AI Chat v2.0 · PRD B):
              Company Admin membagi plafon bulanan dari Estrada ke grup & user.
              Plafon company sendiri tetap diatur di Admin Console. */}
          <NavItem icon={<Brain/>}     label="Setting AI Limit" navId="ai-limit"   active={activeNav} go={navigate} />
          {/* Package AI Analytics disembunyikan (route & kode dipertahankan untuk next dev) */}
          <NavItem icon={<Monitor/>}   label="Display"       navId="display-settings" active={activeNav} go={navigate} />
          <NavItem icon={<Globe/>}     label="Hierarki Lokasi"  navId="location-hierarchy" active={activeNav} go={navigate} />
          {/* Struktur departemen saja. Menu "Permission Group" dihapus 31 Agu
              2026 — belum diputuskan apakah permission per grup masuk MVP.
              Mesinnya masih hidup (effectiveMenus di lib/licenseMaster.js
              membaca izin per grup bila datanya ada), hanya editornya yang
              tidak ada. */}
          <NavItem icon={<Network/>}   label="Group / Departemen" navId="topo-groups" active={activeNav} go={navigate} />
          <NavItem icon={<Users/>}     label="Users & Roles" navId="users"        active={activeNav} go={navigate} />
          <NavItem icon={<Zap/>}       label="Alert Rules"   navId="alerts"       active={activeNav} go={navigate} />
          <NavItem icon={<Shield/>}    label="Integrations"  navId="integrations" active={activeNav} go={navigate} />
          <NavItem icon={<Antenna/>}   label="Device Profile Type" navId="device-profiles" active={activeNav} go={navigate} />
          <NavItem icon={<HardDrive/>} label="Backup & DR"   navId="backup"       active={activeNav} go={navigate} />
        </div>
        )}

        {/* Subscription / Company Master / License Master sudah pindah ke
            Admin Console (admin.*) — layar lintas company tidak lagi berada di
            aplikasi yang dipakai pelanggan. */}

        {/* Langganan — hanya tenant. Estrada tidak berlangganan apa pun. */}
        {isEsopt && !isAdmin && (
          <div className="nav-sect">
            <span className="nav-sect-lbl">Langganan</span>
            <NavItem icon={<CreditCard/>} label="Langganan Saya" navId="my-subscription" active={activeNav} go={navigate} />
          </div>
        )}

        <div style={{height:12}}/>
      </aside>

      {/* ── Main area ────────────────────────── */}
      <div className="main-area">
        {/* Spanduk sesi dukungan — permanen, tidak bisa ditutup. */}
        <SupportBanner session={support} review={reviewMode} onEnd={stopSupport} />
        {/* Topbar */}
        <div className="topbar">
          <button className="menu-btn" onClick={() => setSidebarOpen(o => !o)}
            aria-label="Buka menu navigasi" aria-expanded={sidebarOpen}>
            <Menu size={18} aria-hidden="true"/>
          </button>
          <div className="breadcrumb">
            {bc.map((b, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="bc-sep">/</span>}
                <span className={i === bc.length - 1 ? 'bc-cur' : ''}>{b}</span>
              </span>
            ))}
          </div>

          <div className="topbar-right">
            {/* Pencarian global */}
            <GlobalSearch items={shellSearchItems} index={searchIndex} loading={searchLoading} onNavigate={navigate}
              placeholder={isEsthink ? 'Cari outlet, zona, alert, laporan…' : undefined}/>
            {/* Tenant aktif — STATIS untuk semua peran.
                Aplikasi produk tidak punya cara mengganti tenant: nilainya
                berasal dari akun (company user) atau dari Sesi Dukungan. */}
            <div className="tenant-pill" style={{ cursor:'default' }} aria-label={`Company: ${tenant}`}>
              <Globe size={13} aria-hidden="true"/>
              <span style={{maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', fontSize:11.5}}>{tenant}</span>
            </div>

            {/* Pindah produk — hanya muncul bila tenant memegang keduanya. */}
            {productLicensed(entitled, isEsopt ? 'esthink' : 'esopt') && (
              <button className="tenant-pill" style={{ borderStyle:'dashed' }}
                onClick={() => gotoShell(isEsopt ? 'esthink' : 'esopt')}
                title={`Buka ${shellHost(isEsopt ? 'esthink' : 'esopt')}`}
                aria-label={`Pindah ke ${PRODUCTS[isEsopt ? 'esthink' : 'esopt'].label}`}>
                <Layers size={13} aria-hidden="true"/>
                <span style={{fontSize:11.5}}>{PRODUCTS[isEsopt ? 'esthink' : 'esopt'].label}</span>
              </button>
            )}

            {/* Alerts bell */}
            <button className="alert-btn" aria-label="Notifikasi: 7 alert aktif">
              <Bell size={16} aria-hidden="true"/>
              <span className="alert-badge-dot" aria-hidden="true">7</span>
            </button>

            {/* Lang toggle */}
            <button className="lang-btn" onClick={() => setLang(l => l === 'ID' ? 'EN' : 'ID')}
              aria-label={`Bahasa: ${lang}. Ganti bahasa`}>
              {lang}
            </button>

            {/* Avatar + user menu */}
            <div style={{position:'relative'}} onClick={e => e.stopPropagation()}>
              <button className="avatar" onClick={() => setUserMenuOpen(o => !o)}
                aria-haspopup="menu" aria-expanded={userMenuOpen} aria-label={`Menu pengguna: ${auth.name}`}>
                {meta.initials}
              </button>
              {userMenuOpen && (
                <div role="menu" aria-label="Menu pengguna" style={{
                  position:'absolute', top:'calc(100% + 8px)', right:0,
                  background:'var(--bg-elevated)', border:'1px solid var(--border-base)',
                  borderRadius:'var(--radius)', minWidth:220, zIndex:50,
                  boxShadow:'var(--shadow-md)', overflow:'hidden'
                }}>
                  <div style={{padding:'12px 14px', borderBottom:'1px solid var(--border-dim)'}}>
                    <div style={{fontSize:13, fontWeight:600, color:'var(--text-100)'}}>{auth.name}</div>
                    <div style={{fontSize:11, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{auth.email}</div>
                    <div style={{display:'inline-flex', alignItems:'center', gap:5, marginTop:8, fontSize:10.5, color:'var(--cyan)', background:'var(--cyan-dim)', padding:'3px 8px', borderRadius:999}}>
                      <Shield size={11} aria-hidden="true"/> {meta.label}
                    </div>
                  </div>
                  <div role="menuitem" tabIndex={0} onClick={logout} onKeyDown={onActivateKey(logout)}
                    style={{display:'flex', alignItems:'center', gap:8, padding:'11px 14px', fontSize:12.5, cursor:'pointer', color:'var(--down)'}}
                    onMouseEnter={e => e.currentTarget.style.background='var(--bg-overlay)'}
                    onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                    <LogOut size={14} aria-hidden="true"/> Keluar
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Screen content */}
        <main className="content" id="main-content" tabIndex={-1}>
          <Screen product={shell} lang={lang} view={NAV[activeNav].view} tenantId={activeTenant?.id} tenantName={tenant} role={role} user={auth} onNavigate={navigate} navParams={navParams} allowed={allowed} entitled={entitled} />
        </main>
      </div>
    </div>
  )
}

// Activate a keyboard handler on Enter/Space for non-button interactive elements.
const onActivateKey = (fn) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() }
}

function NavItem({ icon, label, navId, active, go, badge, sub }) {
  const isActive = active === navId
  return (
    <div
      className={`nav-item${isActive ? ' active' : ''}`}
      onClick={() => go(navId)}
      onKeyDown={onActivateKey(() => go(navId))}
      role="button"
      tabIndex={0}
      aria-current={isActive ? 'page' : undefined}
      aria-label={badge ? `${label}, ${badge} notifikasi` : label}
      style={sub ? { paddingLeft:28, fontSize:12, opacity: isActive ? 1 : 0.8 } : {}}
    >
      {icon}
      <span style={{flex:1}}>{label}</span>
      {badge && <span className="nav-badge" aria-hidden="true">{badge}</span>}
    </div>
  )
}

function NavGroup({ icon, label, children, defaultOpen, active, ids }) {
  const isAnyActive = ids?.some(id => id === active)
  const [open, setOpen] = useState(defaultOpen || isAnyActive)
  useEffect(() => { if (isAnyActive) setOpen(true) }, [isAnyActive])
  return (
    <div>
      <div
        className={`nav-item${isAnyActive ? ' active' : ''}`}
        onClick={() => setOpen(o => !o)}
        onKeyDown={onActivateKey(() => setOpen(o => !o))}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        style={{ cursor:'pointer' }}
      >
        {icon}
        <span style={{flex:1}}>{label}</span>
        <ChevronRight size={11} aria-hidden="true" style={{
          color:'var(--text-300)',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          transition:'transform .2s',
          flexShrink:0,
        }}/>
      </div>
      {open && (
        <div style={{ borderLeft:'1px solid var(--border-dim)', marginLeft:16, marginTop:2, marginBottom:2 }}>
          {children}
        </div>
      )}
    </div>
  )
}
