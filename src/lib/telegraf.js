esp.define("lib/telegraf.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.AGENT_STATUS = void 0;
exports.addAgent = addAgent;
exports.agentForAsset = agentForAsset;
exports.agentSites = agentSites;
exports.generateAgentConfig = generateAgentConfig;
exports.generateSnmpBlock = generateSnmpBlock;
exports.installScript = installScript;
exports.loadAgents = loadAgents;
exports.newAgentToken = void 0;
exports.removeAgent = removeAgent;
exports.saveAgents = saveAgents;
exports.updateAgent = updateAgent;
var _monitorTemplates = require("./monitorTemplates");
// ============================================================================
// Telegraf / Probe Agent Management (prototype). Tiap "probe agent" = satu
// instance Telegraf yang jalan di suatu site & nge-poll device via SNMP.
// Menjawab: platform tahu config Telegraf MANA yang di-update saat aset baru
// diregistrasi (aset → probe agent → blok [[inputs.snmp]] di config agent itu).
//
// Disimpan di localStorage per tenant (tanpa migrasi DB).
// ============================================================================

const KEY = tid => `atlasone_probe_agents_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'a' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  name: 'telegraf-jkt-01',
  site: 'Jakarta Pusat',
  host: '10.0.100.5',
  status: 'online',
  version: '1.30.2',
  output: 'InfluxDB · esopt/metrics',
  interval: '30s',
  last_seen: '15s lalu'
}, {
  name: 'telegraf-sby-01',
  site: 'Surabaya',
  host: '10.10.100.5',
  status: 'online',
  version: '1.30.2',
  output: 'InfluxDB · esopt/metrics',
  interval: '30s',
  last_seen: '22s lalu'
}, {
  name: 'telegraf-bdg-01',
  site: 'Bandung',
  host: '10.20.100.5',
  status: 'offline',
  version: '1.29.5',
  output: 'InfluxDB · esopt/metrics',
  interval: '60s',
  last_seen: '8 mnt lalu'
}, {
  name: 'telegraf-ckr-01',
  site: 'Cikarang',
  host: '10.50.100.5',
  status: 'online',
  version: '1.30.2',
  output: 'InfluxDB · esopt/metrics',
  interval: '30s',
  last_seen: '18s lalu'
}];
const AGENT_STATUS = exports.AGENT_STATUS = {
  online: {
    label: 'Online',
    color: 'var(--up)'
  },
  pending: {
    label: 'Pending',
    color: 'var(--warn)'
  },
  offline: {
    label: 'Offline',
    color: 'var(--down)'
  },
  degraded: {
    label: 'Degraded',
    color: 'var(--warn)'
  }
};

// Token pendaftaran agent (dibuat di BE; dipakai script install untuk auto-enroll).
const newAgentToken = () => 'tlgf_' + String(globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 28);

// Script install manual — dijalankan di host agent untuk mendaftar otomatis via token.
exports.newAgentToken = newAgentToken;
function installScript(agent) {
  return [`# Pasang ESOPT probe agent (Telegraf) di host — ${agent.site || 'lokasi'}`, `# Jalankan sebagai root di server collector (${agent.host || '<host>'}).`, ``, `curl -sSL https://enroll.esopt.id/agent/install.sh | sudo bash -s -- \\`, `  --token ${agent.token || '<TOKEN>'} \\`, `  --name ${agent.name || '<agent-name>'} \\`, `  --site "${agent.site || '<site>'}" \\`, `  --controller https://api.esopt.id`, ``, `# Agent akan otomatis terdaftar & mengambil config polling dari controller.`].join('\n');
}
function loadAgents(tid) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (Array.isArray(raw)) return raw;
  } catch {}
  const seeded = SEED.map(a => ({
    id: uid(),
    ...a
  }));
  saveAgents(tid, seeded);
  return seeded;
}
function saveAgents(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addAgent(tid, a) {
  const n = [{
    id: uid(),
    status: 'online',
    ...a
  }, ...loadAgents(tid)];
  saveAgents(tid, n);
  return n;
}
function updateAgent(tid, id, patch) {
  const n = loadAgents(tid).map(a => a.id === id ? {
    ...a,
    ...patch
  } : a);
  saveAgents(tid, n);
  return n;
}
function removeAgent(tid, id) {
  const n = loadAgents(tid).filter(a => a.id !== id);
  saveAgents(tid, n);
  return n;
}

// Daftar site unik dari probe agent yang terdaftar di Agent Management.
// Dipakai sebagai sumber dropdown "Site" pada registry aset (mesin/medis/gedung):
// aset hanya di-assign ke site yang punya agent untuk mem-poll-nya.
function agentSites(tid) {
  return [...new Set(loadAgents(tid).map(a => a.site).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

// Agent efektif untuk sebuah aset: assignment eksplisit > field aset > default per-site.
function agentForAsset(asset, agents, probeAssign = {}) {
  const explicit = probeAssign[asset.code || asset.id] || asset.probe_agent;
  if (explicit) return agents.find(a => a.name === explicit) || null;
  return agents.find(a => a.site === asset.site) || null;
}

// ── Generate config Telegraf (.conf) untuk sebuah agent dari daftar aset ─────
const snmpVersionNum = v => v === 'v3' ? 3 : v === 'v1' ? 1 : 2;
function snmpAuthBlock(asset) {
  const v = asset.snmp_version || 'v2c';
  if (v === 'v3') {
    return [`  version       = 3`, `  sec_name      = "${asset.snmp_user || 'nms-monitor'}"`, `  sec_level     = "${asset.snmp_seclevel || 'authPriv'}"`, `  auth_protocol = "${asset.snmp_auth_proto || 'SHA'}"`, `  auth_password = "$SNMP_AUTH_PASS"   # dari secret store`, `  priv_protocol = "${asset.snmp_priv_proto || 'AES'}"`, `  priv_password = "$SNMP_PRIV_PASS"   # dari secret store`].join('\n');
  }
  return [`  version   = ${snmpVersionNum(v)}`, `  community = "${asset.snmp_community || 'public'}"`].join('\n');
}
function generateSnmpBlock(asset, interval = '30s') {
  const tplKey = asset.monitor_template || (0, _monitorTemplates.templateForType)(asset.type) || 'Router';
  const tpl = _monitorTemplates.MONITOR_TEMPLATES[tplKey] || _monitorTemplates.MONITOR_TEMPLATES.Router;
  const fields = tpl.fields.map(f => `  [[inputs.snmp.field]]\n    name = "${f.name}"\n    oid  = "${f.oid}"` + (f.note ? `   # ${f.note}` : '')).join('\n');
  return [`# ${asset.name || asset.code} — template: ${tplKey}`, `[[inputs.snmp]]`, `  agents   = ["udp://${asset.ip || '0.0.0.0'}:161"]`, `  name     = "${asset.name || asset.code}"`, `  interval = "${interval}"`, snmpAuthBlock(asset), fields].join('\n');
}
function generateAgentConfig(agent, assets) {
  const header = [`# ==========================================================================`, `# Telegraf config — ${agent.name}  (auto-generated dari Asset Registry)`, `# Site: ${agent.site} · Host: ${agent.host} · ${assets.length} aset`, `# ==========================================================================`, ``, `[agent]`, `  interval = "${agent.interval || '30s'}"`, `  hostname = "${agent.name}"`, ``, `[[outputs.influxdb_v2]]`, `  # ${agent.output || 'InfluxDB'}`, `  urls = ["http://influxdb:8086"]`, ``].join('\n');
  if (!assets.length) return header + `# (belum ada aset yang di-assign ke probe agent ini)\n`;
  return header + assets.map(a => generateSnmpBlock(a, agent.interval)).join('\n\n') + '\n';
}
});
