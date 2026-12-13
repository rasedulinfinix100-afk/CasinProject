"use client";
import { useCallback, useEffect, useState } from "react";
import AdminShell from "./AdminShell";
import { aviatorExposureRequest } from "../../lib/aviatorExposure";
import "./AviatorMultiplierExposureAdmin.css";

export default function AviatorMultiplierExposureAdmin() {
 const [enabled,setEnabled]=useState(false);const [hidden,setHidden]=useState(true);const [configured,setConfigured]=useState(false);const [credentialsReady,setCredentialsReady]=useState(false);
 const [username,setUsername]=useState("");const [password,setPassword]=useState("");const [pin1,setPin1]=useState("");const [pin2,setPin2]=useState("");const [sessionMinutes,setSessionMinutes]=useState(10);
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{setLoading(true);setError("");const r=await aviatorExposureRequest({action:"admin_get"},true);if(r.error){setError(r.error.message);setLoading(false);return;}setEnabled(r.data.enabled===true);setHidden(r.data.hidden!==false);setConfigured(r.data.credentials_configured===true);setCredentialsReady(r.data.credentials_ready===true);setSessionMinutes(Number(r.data.session_duration_minutes||10));setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const save=async()=>{if(saving)return;setSaving(true);setError("");setNotice("");const body:Record<string,unknown>={action:"admin_save",enabled,hidden,session_duration_minutes:sessionMinutes};
  if(!Number.isInteger(sessionMinutes)||sessionMinutes<1||sessionMinutes>1440){setError("Session duration must be between 1 and 1440 minutes.");setSaving(false);return;}
  const nextUsername=username.trim();
  if(nextUsername&&!/^[A-Za-z0-9._-]{4,32}$/.test(nextUsername)){setError("Username: use 4–32 English letters, numbers, dots, underscores or hyphens only.");setSaving(false);return;}
  if(password&& (password.trim().length<12||password.trim().length>128)){setError("Password: enter 12–128 characters. Leading/trailing spaces are ignored.");setSaving(false);return;}
  if(pin1&&!/^\\d{8,16}$/.test(pin1)){setError("Secret PIN 1: enter 8–16 digits only.");setSaving(false);return;}
  if(pin2&&!/^\\d{8,16}$/.test(pin2)){setError("Secret PIN 2: enter 8–16 digits only.");setSaving(false);return;}
  const secretCount=[password,pin1,pin2].filter(Boolean).length;
  if(secretCount!==0&&secretCount!==3){setError("Password, Secret PIN 1 and Secret PIN 2 must always be set together.");setSaving(false);return;}
  if(!configured&&(!nextUsername||secretCount!==3)){setError("Initial setup requires Username, Password and both PINs.");setSaving(false);return;}
  if(configured&&!credentialsReady&&secretCount!==3){setError("This credential set has already been used. Set a new Password and both PINs to enable the next session.");setSaving(false);return;}
  if(nextUsername)body.username=nextUsername;if(password)body.password=password.trim();if(pin1)body.pin1=pin1;if(pin2)body.pin2=pin2;
  const r=await aviatorExposureRequest(body,true);if(r.error){const field=String(r.data?.field||"");const fieldNames:Record<string,string>={username:"Username",password:"Password",pin1:"Secret PIN 1",pin2:"Secret PIN 2"};setError(r.data?.error==="CREDENTIAL_MUST_BE_NEW"&&field&&fieldNames[field]?fieldNames[field]+" must be different from the previous session's value.":field&&fieldNames[field]?fieldNames[field]+" format is invalid. Check the rules shown below.":r.error.message);setSaving(false);return;}
  setUsername("");setPassword("");setPin1("");setPin2("");setNotice("Saved. Credential values are not displayed or returned.");await load();setSaving(false);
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
     <div className="aviator-exposure-admin-state"><span>Next session credentials</span><b>{!configured?"Initial setup required":credentialsReady?"Ready — one session only":"Used — new Password and PINs required"}</b></div>
     <div className="aviator-exposure-admin-state"><span>Configured session lifetime</span><b>{sessionMinutes} minutes</b></div>
     <label className="aviator-exposure-admin-duration">Session duration (minutes)<input type="number" inputMode="numeric" min={1} max={1440} step={1} value={sessionMinutes} onChange={e=>setSessionMinutes(Number(e.target.value))}/><small>Admin sets the duration for the next successful login. Range: 1 minute to 24 hours. Existing active sessions keep their already-issued expiry.</small></label>
    </section>
    <section className="aviator-exposure-admin-card"><h2>Page Credentials</h2><p>Username stays active until Main Admin changes it. Password and both PINs must be replaced together after every successful session; the same set cannot be reused for another session.</p>
     <label>Page-only Username<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="off" maxLength={32} placeholder={configured?"Optional: change username":"Set username"}/><small>4–32 English letters, numbers, dot (.), underscore (_) or hyphen (-). Username remains valid until changed by Admin.</small></label>
     <label>Page-only Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" maxLength={128} placeholder={configured?"Set NEW password":"Set password"}/><small>Required together with both new PINs for every next session. 12–128 characters.</small></label>
     <label>Secret PIN 1<input type="password" inputMode="numeric" value={pin1} onChange={e=>setPin1(e.target.value.replace(/\D/g,"").slice(0,16))} autoComplete="new-password" placeholder={configured?"Set NEW PIN 1":"Set PIN 1"}/><small>Must be newly set together with Password and PIN 2. 8–16 digits.</small></label>
     <label>Secret PIN 2<input type="password" inputMode="numeric" value={pin2} onChange={e=>setPin2(e.target.value.replace(/\D/g,"").slice(0,16))} autoComplete="new-password" placeholder={configured?"Set NEW PIN 2":"Set PIN 2"}/><small>Must be newly set together with Password and PIN 1. 8–16 digits.</small></label>
    </section>
    <button className="aviator-exposure-admin-save" type="button" disabled={saving} onClick={()=>void save()}>{saving?"SAVING…":"SAVE SECURE SETTINGS"}</button>
   </>}
  </div>
 </AdminShell>;
}
