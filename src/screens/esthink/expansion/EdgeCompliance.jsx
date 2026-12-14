import { useState } from 'react'
import { ShieldCheck, Cpu, Server, KeyRound, HardDrive, Thermometer, Network, Users, Lock } from 'lucide-react'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { PII_FIELDS, PII_QUARANTINE, OT_DEVICES, EDGE_BOX, LDAP } from '../../../lib/esthinkExpansion'

// ESTHINK v3.0 · Edge Deployment & Compliance (Epic P) — 4 screen sesuai Appendix B.
// Edge Box: lisensi via signed license file offline (ADR-26), update via signed bundle tanpa remote access (ADR-29),
// tidak menjalankan computer vision (ADR-27). Integrasi OT/BMS read-only (ADR-31). LDAP/AD khusus mode Edge (ADR-33).
const mono = { fontFamily:'var(--font-mono)' }
const DOMAIN = 'Edge & Compliance'
const Badge = ({ ok, children }) => <span className={`badge ${ok ? 'badge-up' : 'badge-warn'}`} style={{ fontSize:9 }}>{children}</span>

export function PiiPolicy() {
  const failed = PII_FIELDS.filter(f => !f.test.startsWith('Lulus')).length
  const quarantined = PII_QUARANTINE.reduce((a, q) => a + q.records, 0)
  return (
    <EsthinkPage title="PII Policy" domain={DOMAIN} subtitle="Aturan de-identifikasi field di connector SIMRS, hasil uji, dan record yang dikarantina">
      <InlineNotice tone="info">Baseline regulasi: UU 27/2022 PDP dan PMK 24/2022 RME. Record yang gagal di-scrub tidak masuk analitik dan dikarantina (ADR-30).</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Field diatur" value={PII_FIELDS.length} icon={ShieldCheck}/>
        <KpiCard label="Uji gagal" value={failed} tone={failed ? 'warn' : 'up'} sub="perlu perbaikan aturan"/>
        <KpiCard label="Record dikarantina" value={quarantined} tone={quarantined ? 'warn' : 'up'} sub="7 hari terakhir"/>
      </div>
      <SectionCard title="Aturan per field" sub="Metode scrub dan hasil uji terakhir">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10 }}>
          {PII_FIELDS.map(f => { const ok = f.test.startsWith('Lulus'); return (
            <div key={f.field} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${ok ? 'var(--up)' : 'var(--warn)'}` }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}><span style={{ fontSize:12.5, fontWeight:600 }}>{f.field}</span><Badge ok={ok}>{f.test}</Badge></div>
              <div style={{ fontSize:11.5, color:'var(--text-200)', marginTop:6 }}>{f.method}</div>
              <div style={{ fontSize:11, color:'var(--text-300)', marginTop:4 }}>Contoh hasil: <span style={mono}>{f.sample}</span></div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Karantina" sub="Record yang ditahan karena gagal de-identifikasi" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gap:8 }}>
          {PII_QUARANTINE.map(q => (
            <div key={q.at} className="card px-[14px] py-[10px]" style={{ display:'flex', gap:14, alignItems:'center', flexWrap:'wrap', borderLeft:'3px solid var(--warn)' }}>
              <span style={{ ...mono, fontSize:11, color:'var(--text-300)' }}>{q.at}</span>
              <span style={{ fontSize:12, flex:1 }}>{q.reason}</span>
              <span style={{ fontSize:11.5, color:'var(--text-300)' }}>{q.source} · {q.records} record</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function OtGateway() {
  return (
    <EsthinkPage title="OT/BMS Gateway" domain={DOMAIN} subtitle="Perangkat OT dan BMS yang dibaca lewat Edge Protocol Gateway (OPC-UA, MQTT, Modbus TCP, BACnet)">
      <InlineNotice tone="info"><Lock size={12} style={{ verticalAlign:-1 }}/> Semua koneksi terkunci <b>read-only</b>. Tidak ada write-back atau perintah ke PLC, MES, atau BMS (ADR-31).</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(250px, 1fr))', gap:10, marginTop:14 }}>
        {OT_DEVICES.map(d => { const ok = d.health === 'OK'; return (
          <div key={d.device} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${ok ? 'var(--up)' : 'var(--warn)'}` }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}><span style={{ fontSize:12.5, fontWeight:600 }}>{d.device}</span><Badge ok={ok}>{d.health}</Badge></div>
            <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>{d.site}</div>
            {[['Protokol', d.protocol], ['Mode', 'Read-only'], ['Polling', d.poll], ['Terakhir terlihat', d.lastSeen]].map(([k, v]) => (
              <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginTop:4 }}><span style={{ color:'var(--text-300)' }}>{k}</span><span style={{ ...mono, color:'var(--text-100)' }}>{v}</span></div>
            ))}
          </div>) })}
      </div>
    </EsthinkPage>
  )
}

export function EdgeAdmin() {
  const E = EDGE_BOX
  const [applied, setApplied] = useState(false)
  const H = [['CPU', E.health.cpu, Cpu], ['GPU', E.health.gpu, Cpu], ['RAM', E.health.ram, Server], ['Disk', E.health.disk, HardDrive], ['Suhu (°C)', E.health.temp, Thermometer]]
  return (
    <EsthinkPage title="Edge Administration" domain={DOMAIN} subtitle={`Mode deployment, lisensi offline, update bundle, backup, dan kesehatan Edge Box · ${E.site}`}>
      <InlineNotice tone="info">Edge Box berjalan 100% lokal dan siap air-gapped. Tidak ada remote access dari luar; update hanya lewat bundle bertanda tangan yang diunggah admin lokal.</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(250px, 1fr))', gap:14, marginTop:14 }}>
        <SectionCard title="Mode deployment">
          <div style={{ fontSize:16, fontWeight:700 }}>{E.mode}</div>
          <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:4 }}>Computer vision tetap di VMS eksternal; Edge Box hanya menerima metadata.</div>
        </SectionCard>
        <SectionCard title="Lisensi (signed license file)">
          {[['Status', <Badge ok key="s">{E.license.status}</Badge>], ['Ditandatangani', E.license.signedBy], ['Modul', E.license.modules], ['Kuota site', E.license.sites], ['Berlaku s.d.', E.license.until], ['Hardware fingerprint', E.license.fingerprint]].map(([k, v]) => (
            <div key={k} style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:11.5, marginBottom:4 }}><span style={{ color:'var(--text-300)' }}>{k}</span><span style={{ textAlign:'right' }}>{v}</span></div>
          ))}
          <button className="btn-sm-outline" style={{ marginTop:6 }}><KeyRound size={12}/> Unggah license file</button>
        </SectionCard>
        <SectionCard title="Update bundle (offline)">
          {[['Versi terpasang', applied ? E.bundle.available.split(' ')[0] : E.bundle.current], ['Bundle tersedia', applied ? '—' : E.bundle.available], ['Terakhir diterapkan', applied ? '2026-11-30' : E.bundle.lastApplied]].map(([k, v]) => (
            <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginBottom:4 }}><span style={{ color:'var(--text-300)' }}>{k}</span><span style={mono}>{v}</span></div>
          ))}
          <button className="btn-sm" disabled={applied} onClick={() => setApplied(true)} style={{ marginTop:6 }}>{applied ? 'Sudah diterapkan' : 'Verifikasi tanda tangan & terapkan'}</button>
        </SectionCard>
        <SectionCard title="Backup">
          {[['Terakhir', E.backup.last], ['Tujuan', E.backup.target], ['Status', <Badge ok key="b">{E.backup.status}</Badge>]].map(([k, v]) => (
            <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginBottom:4 }}><span style={{ color:'var(--text-300)' }}>{k}</span><span>{v}</span></div>
          ))}
        </SectionCard>
        <SectionCard title="Egress check">
          <div style={{ display:'flex', alignItems:'center', gap:8 }}><Network size={16} style={{ color:'var(--up)' }}/><span style={{ fontSize:13, fontWeight:600 }}>{E.egress.status}</span></div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginTop:4 }}>Pemeriksaan terakhir {E.egress.lastCheck}</div>
        </SectionCard>
      </div>
      <SectionCard title="Kesehatan box" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:10 }}>
          {H.map(([k, v, Ic]) => (
            <div key={k} className="card px-[14px] py-[12px]">
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ fontSize:11, color:'var(--text-300)' }}>{k}</span><Ic size={13} style={{ color:'var(--cyan)' }}/></div>
              <div style={{ ...mono, fontSize:20, fontWeight:700 }}>{v}{k.startsWith('Suhu') ? '' : '%'}</div>
              {!k.startsWith('Suhu') && <div style={{ height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', marginTop:4 }}><div style={{ width:`${v}%`, height:'100%', background: v > 85 ? 'var(--down)' : v > 70 ? 'var(--warn)' : 'var(--up)' }}/></div>}
            </div>
          ))}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function DirectoryLdap() {
  return (
    <EsthinkPage title="Directory (LDAP/AD)" domain={DOMAIN} subtitle="Koneksi direktori lokal, pemetaan group ke role, dan sinkronisasi pengguna">
      <InlineNotice tone="info">LDAP/AD hanya tersedia di mode Edge (ADR-33, [PROPOSED]). SSO untuk mode cloud masih roadmap.</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Status koneksi" value={LDAP.status} tone="up" icon={Network}/>
        <KpiCard label="Pengguna tersinkron" value={LDAP.users} icon={Users} sub={`sinkron terakhir ${LDAP.lastSync}`}/>
      </div>
      <SectionCard title="Koneksi">
        {[['Host', LDAP.host], ['Base DN', LDAP.baseDn]].map(([k, v]) => (
          <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}><span style={{ color:'var(--text-300)' }}>{k}</span><span style={mono}>{v}</span></div>
        ))}
      </SectionCard>
      <SectionCard title="Pemetaan group → role" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
          {LDAP.mapping.map(m => (
            <div key={m.group} className="card px-[14px] py-[12px]">
              <div style={{ ...mono, fontSize:11.5, color:'var(--cyan)' }}>{m.group}</div>
              <div style={{ fontSize:12.5, fontWeight:600, marginTop:4 }}>→ {m.role}</div>
            </div>
          ))}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}
