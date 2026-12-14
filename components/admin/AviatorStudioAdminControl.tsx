"use client";

import { useCallback, useEffect, useState } from "react";
import AdminShell from "./AdminShell";
import { aviatorStudioRequest } from "../../lib/aviatorStudio";
import "./AviatorStudioAdminControl.css";

type Settings = {
  game_enabled:boolean; maintenance_mode:boolean; emergency_stop:boolean;
  min_bet_bdt:number; max_bet_bdt:number; maximum_gross_payout_bdt:number;
  min_crash_multiplier:number|null; max_crash_multiplier:number|null;
  betting_duration_ms:number; intermission_duration_ms:number; max_autoplay_rounds:number;
  max_auto_cashout_multiplier:number; revision:number;
};
const initial:Settings={
  game_enabled:false,maintenance_mode:false,emergency_stop:false,
  min_bet_bdt:1,max_bet_bdt:10000,maximum_gross_payout_bdt:1000000,
  min_crash_multiplier:null,max_crash_multiplier:null,betting_duration_ms:8000,
  intermission_duration_ms:2000,max_autoplay_rounds:20,max_auto_cashout_multiplier:1000,revision:1,
};
export default function AviatorStudioAdminControl(){
  const [settings,setSettings]=useState<Settings>(initial);
  const [operations,setOperations]=useState<any>(null);
  const [reason,setReason]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [tab,setTab]=useState<"settings"|"operations"|"admins"|"audit">("settings");
  const [admins,setAdmins]=useState<any[]>([]);\n  const [adminRole,setAdminRole]=useState("");\n  const [adminRole,setAdminRole]=useState("");
  const [audit,setAudit]=useState<any[]>([]);
  const [target,setTarget]=useState("");
  const [role,setRole]=useState("studio_admin");
  const [adminReason,setAdminReason]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    const [config,ops,access,adminCheck]=await Promise.all([
      aviatorStudioRequest("aviator-studio-admin-control",{action:"get"}),
      aviatorStudioRequest("aviator-studio-admin-control",{action:"operations"}),
      aviatorStudioRequest("aviator-studio-admin-access",{action:"list"}),
      aviatorStudioRequest("aviator-studio-admin-access",{action:"check"}),
    ]);
    if(config.error||!config.data?.settings){setError(config.error?.message||"Studio Admin access is unavailable.");setLoading(false);return;}
    setSettings({...initial,...config.data.settings});\n    setAdminRole(adminCheck.error ? "" : String(adminCheck.data?.role ?? ""));\n    setAdminRole(String(config.data?.admin_access?.role ?? ""));
    if(!ops.error)setOperations(ops.data);
    if(!access.error)setAdmins(access.data?.admins??[]);
    const auditResult=await aviatorStudioRequest("aviator-studio-admin-control",{action:"audit"});
    if(!auditResult.error)setAudit(auditResult.data?.audit??[]);
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  const update=(key:keyof Settings,value:any)=>setSettings(s=>({...s,[key]:value}));
  const save=async()=>{
    if(reason.trim().length<5){setError("Please provide a reason of at least 5 characters.");return;}
    if(settings.min_crash_multiplier!==null&&settings.max_crash_multiplier!==null&&settings.min_crash_multiplier>settings.max_crash_multiplier){setError("Minimum crash multiplier cannot exceed maximum.");return;}
    setSaving(true);setError("");setNotice("");
    const result=await aviatorStudioRequest("aviator-studio-admin-control",{action:"update",settings,reason:reason.trim()});
    if(result.error){setError(result.error.message);setSaving(false);return;}
    setSettings({...initial,...result.data.settings});setReason("");setNotice("Aviator Studio settings saved.");setSaving(false);
  };
  const adminAction=async(action:"grant"|"revoke",user_id:string)=>{
    if(adminReason.trim().length<5){setError("Admin changes require a reason.");return;}
    const result=await aviatorStudioRequest("aviator-studio-admin-access",{action,user_id,role,permissions:{manage_settings:role==="studio_super_admin"||role==="studio_admin",manage_game_state:role==="studio_super_admin"||role==="studio_admin"||role==="studio_operator",view_operations:true,view_audit:role==="studio_super_admin"||role==="studio_auditor"||role==="studio_admin",manage_admins:role==="studio_super_admin"},reason:adminReason.trim()});
    if(result.error){setError(result.error.message);return;}
    setAdminReason("");setTarget("");await load();
  };

  return <AdminShell title="Aviator Studio Control" subtitle="Independent Aviator Studio game administration" requireAviatorAdmin><main className="studio-admin-page">
    <header className="studio-admin-heading"><div><span>GAME CONTROL</span><h1>Aviator Studio</h1><p>Independent game configuration and operations.</p></div><button onClick={()=>void load()}>Refresh</button></header>
    <div className="studio-admin-status"><i className={settings.game_enabled&&!settings.maintenance_mode&&!settings.emergency_stop?"on":""}/><span>{settings.emergency_stop?"Emergency Stop":settings.maintenance_mode?"Maintenance":settings.game_enabled?"Enabled":"Disabled"}</span><small>Revision {settings.revision}</small></div>
    <nav className="studio-admin-tabs"><button className={tab==="settings"?"selected":""} onClick={()=>setTab("settings")}>Settings</button><button className={tab==="operations"?"selected":""} onClick={()=>setTab("operations")}>Operations</button>{adminRole==="studio_super_admin"&&{adminRole==="super_admin"&&<button className={tab==="admins"?"selected":""} onClick={()=>setTab("admins")}>Admin Access</button>}}<button className={tab==="audit"?"selected":""} onClick={()=>setTab("audit")}>Audit</button></nav>
    {loading?<p className="studio-admin-message">Loading Studio settings…</p>:<>
      {tab==="settings"&&<section className="studio-admin-card">
        <h2>Game Operations</h2>
        <div className="studio-admin-switches">
          {(["game_enabled","maintenance_mode","emergency_stop"] as const).map(key=><label key={key}><span>{key==="game_enabled"?"Game ON/OFF":key==="maintenance_mode"?"Maintenance Mode":"Emergency Stop"}</span><input type="checkbox" checked={settings[key]} onChange={e=>update(key,e.target.checked)}/></label>)}
        </div>
        <h2>Betting Limits (BDT)</h2>
        <div className="studio-admin-grid">
          <label>Minimum Bet<input type="number" min="1" value={settings.min_bet_bdt} onChange={e=>update("min_bet_bdt",Number(e.target.value))}/></label>
          <label>Maximum Bet<input type="number" min="1" max="10000" value={settings.max_bet_bdt} onChange={e=>update("max_bet_bdt",Number(e.target.value))}/></label>
          <label>Maximum Gross Payout<input type="number" min="1" max="1000000" value={settings.maximum_gross_payout_bdt} onChange={e=>update("maximum_gross_payout_bdt",Number(e.target.value))}/></label>
        </div>
        <h2>Crash Multiplier Bounds</h2>
        <p className="studio-admin-help">These values apply to future rounds only and are displayed to players in Rules/Fairness before betting opens. Leave blank to use the system default.</p>
        <div className="studio-admin-grid">
          <label>Minimum Crash (x)<input type="number" min="1" max="1000" step="0.01" placeholder="Default 1.00x" value={settings.min_crash_multiplier??""} onChange={e=>update("min_crash_multiplier",e.target.value===""?null:Number(e.target.value))}/></label>
          <label>Maximum Crash (x)<input type="number" min="1" max="1000" step="0.01" placeholder="Default 1000.00x" value={settings.max_crash_multiplier??""} onChange={e=>update("max_crash_multiplier",e.target.value===""?null:Number(e.target.value))}/></label>
        </div>
        <h2>Round & Autoplay</h2>
        <div className="studio-admin-grid">
          <label>Betting Window (ms)<input type="number" min="3000" max="30000" value={settings.betting_duration_ms} onChange={e=>update("betting_duration_ms",Number(e.target.value))}/></label>
          <label>Intermission (ms)<input type="number" min="1000" max="15000" value={settings.intermission_duration_ms} onChange={e=>update("intermission_duration_ms",Number(e.target.value))}/></label>
          <label>Maximum Autoplay Rounds<input type="number" min="1" max="100" value={settings.max_autoplay_rounds} onChange={e=>update("max_autoplay_rounds",Number(e.target.value))}/></label>
          <label>Maximum Auto Cash Out (x)<input type="number" min="1.01" max="1000" step="0.01" value={settings.max_auto_cashout_multiplier} onChange={e=>update("max_auto_cashout_multiplier",Number(e.target.value))}/></label>
        </div>
        <label className="studio-admin-reason">Reason for changes<textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Required for audit history (5–500 characters)."/></label>
        <button className="studio-admin-save" disabled={saving} onClick={()=>void save()}>{saving?"Saving…":"Save Studio Settings"}</button>
      </section>}
      {tab==="operations"&&<section className="studio-admin-card"><h2>Live Operations</h2><div className="studio-admin-metrics">{Object.entries(operations?.summary??{}).map(([k,v])=><div key={k}><span>{k.replaceAll("_"," ")}</span><strong>{String(v)}</strong></div>)}</div><h3>Recent Rounds</h3><div className="studio-admin-table">{(operations?.rounds??[]).map((r:any)=><div key={r.id}><b>#{r.round_no}</b><span>{r.phase}</span><strong>{r.crash_multiplier?Number(r.crash_multiplier).toFixed(2)+"x":"—"}</strong></div>)}</div><h3>Recent Bets</h3><div className="studio-admin-table">{(operations?.bets??[]).map((b:any)=><div key={b.id}><b>#{b.round_no}</b><span>Slot {b.slot_no} · ৳{b.stake_bdt}</span><strong>{b.status}</strong></div>)}</div></section>}
      {tab==="audit"&&<section className="studio-admin-card"><h2>Admin Audit History</h2><div className="studio-admin-table">{audit.map((entry:any)=><div key={entry.id}><b>{entry.action}</b><span>{entry.reason}</span><strong>{new Date(entry.created_at).toLocaleString()}</strong></div>)}</div></section>}
      {tab==="admins"&&<section className="studio-admin-card"><h2>Studio Admin Access</h2><p className="studio-admin-help">Only a Studio Super Admin can grant or revoke Studio-specific roles.</p><div className="studio-admin-grid"><label>User UUID<input value={target} onChange={e=>setTarget(e.target.value)} placeholder="Project 1 Auth UUID"/></label><label>Role<select value={role} onChange={e=>setRole(e.target.value)}><option value="studio_super_admin">Studio Super Admin</option><option value="studio_admin">Studio Admin</option><option value="studio_operator">Studio Operator</option><option value="studio_auditor">Studio Auditor</option></select></label></div><label className="studio-admin-reason">Reason<textarea value={adminReason} onChange={e=>setAdminReason(e.target.value)}/></label><button className="studio-admin-save" onClick={()=>void adminAction("grant",target)}>Grant Access</button><div className="studio-admin-table">{admins.map(a=><div key={a.user_id}><b>{a.user_id.slice(0,8)}…</b><span>{a.role}</span><strong>{a.status}</strong><button onClick={()=>void adminAction("revoke",a.user_id)}>Revoke</button></div>)}</div></section>}
    </>}
    {error&&<p className="studio-admin-error">{error}</p>}{notice&&<p className="studio-admin-notice">{notice}</p>}
  </main></AdminShell>;
}
