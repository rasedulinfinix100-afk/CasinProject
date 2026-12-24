"use client";
import { useCallback, useEffect, useState } from "react";
import AdminShell from "./AdminShell";
import { aviatorExposureRequest } from "../../lib/aviatorExposure";
import "./AviatorMultiplierExposureAdmin.css";

export default function AviatorMultiplierExposureAdmin() {
 const [enabled,setEnabled]=useState(false);const [hidden,setHidden]=useState(true);const [configured,setConfigured]=useState(false);const [credentialsValid,setCredentialsValid]=useState(false);
 const [username,setUsername]=useState("");const [password,setPassword]=useState("");const [sessionMinutes,setSessionMinutes]=useState(10);
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{setLoading(true);setError("");const r=await aviatorExposureRequest({action:"admin_get"},true);if(r.error){setError(r.error.message);setLoading(false);return;}setEnabled(r.data.enabled===true);setHidden(r.data.hidden!==false);setConfigured(r.data.credentials_configured===true);setCredentialsValid(r.data.credentials_valid===true);setSessionMinutes(Number(r.data.session_duration_minutes||10));setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const save=async()=>{if(saving)return;setSaving(true);setError("");setNotice("");const body:Record<string,unknown>={action:"admin_save",enabled,hidden,session_duration_minutes:sessionMinutes};
  if(!Number.isInteger(sessionMinutes)||sessionMinutes<1||sessionMinutes>1440){setError("Session duration must be between 1 and 1440 minutes.");setSaving(false);return;}
  const nextUsername=username.trim();
  if(nextUsername&&!/^[A-Za-z0-9._-]{4,32}$/.test(nextUsername)){setError("Username: use 4–32 English letters, numbers, dots, underscores or hyphens only.");setSaving(false);return;}
  if(password&& (password.trim().length<12||password.trim().length>128)){setError("Password: enter 12–128 characters. Leading/trailing spaces are ignored.");setSaving(false);return;}
  if(!configured&&(!nextUsername||!password)){setError("Initial setup requires both Username and Password.");setSaving(false);return;}
  if(configured&&!credentialsValid&&(!nextUsername||!password)){setError("Validation expired. Set a new Username, Password and Session Time.");setSaving(false);return;}
  if(nextUsername)body.username=nextUsername;if(password)body.password=password.trim();
  const r=await aviatorExposureRequest(body,true);if(r.error){const field=String(r.data?.field||"");const fieldNames:Record<string,string>={username:"Username",password:"Password"};setError(r.data?.error==="CREDENTIAL_MUST_BE_NEW"&&field&&fieldNames[field]?fieldNames[field]+" must be different from the previous session's value.":field&&fieldNames[field]?fieldNames[field]+" format is invalid. Check the rules shown below.":r.error.message);setSaving(false);return;}
  setUsername("");setPassword("");setNotice("Saved. Username and Password validation period has been updated.");await load();setSaving(false);
 };
 return <AdminShell title="Secure Multiplier Exposure" subtitle="Separate Project 2 access and page controls · Main Admin only" requireAviatorAdmin>
  <div className="aviator-exposure-admin">
   <div className="aviator-exposure-admin-banner"><strong>ISOLATED SECURE PAGE</strong><span>Dedicated Edge Function · Admin-controlled session duration</span></div>
   {error&&<div className="aviator-exposure-admin-error" role="alert">{error}</div>}{notice&&<div className="aviator-exposure-admin-success" role="status">{notice}</div>}
   {loading?<div className="aviator-exposure-admin-card">Loading secure settings…</div>:<>
    <section className="aviator-exposure-admin-card"><h2>Page Availability</h2><p>These controls affect only the separate multiplier exposure page.</p>
     <label className="aviator-exposure-admin-toggle"><span><b>Enable feature</b><small>Allow the separate page to authenticate and read the prepared waiting round.</small></span><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/></label>
     <label className="aviator-exposure-admin-toggle"><span><b>Hide page (404 mode)</b><small>Immediately block page access and invalidate existing sessions.</small></span><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/></label>
     <div className="aviator-exposure-admin-state"><span>Credential setup</span><b>{configured?"Configured":"Not configured"}</b></div>
     <div className="aviator-exposure-admin-state"><span>Credential validation</span><b>{!configured?"Not configured":credentialsValid?"Active":"Expired — new credentials required"}</b></div>
     <div className="aviator-exposure-admin-state"><span>Credential validation duration</span><b>{sessionMinutes} minutes</b></div>
     <label className="aviator-exposure-admin-duration">Session duration (minutes)<input type="number" inputMode="numeric" min={1} max={1440} step={1} value={sessionMinutes} onChange={e=>setSessionMinutes(Number(e.target.value))}/><small>Validation starts when new credentials are saved and expires after this duration. All active access ends when validation expires. Range: 1 minute to 24 hours.</small></label>
    </section>
    <section className="aviator-exposure-admin-card"><h2>Page Credentials</h2><p>Username and Password remain valid for the Admin-defined Session Time. During this period, users may sign in repeatedly with only these two credentials.</p>
     <label>Page-only Username<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="off" maxLength={32} placeholder={configured?"Optional: change username":"Set username"}/><small>4–32 English letters, numbers, dot (.), underscore (_) or hyphen (-). Username remains valid only during the configured validation period.</small></label>
     <label>Page-only Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" maxLength={128} placeholder={configured?"Set NEW password":"Set password"}/><small>After validation expires, Admin must set a new Username and Password. 12–128 characters.</small></label>
    </section>
    <button className="aviator-exposure-admin-save" type="button" disabled={saving} onClick={()=>void save()}>{saving?"SAVING…":"SAVE SECURE SETTINGS"}</button>
   </>}
  </div>
 </AdminShell>;
}
