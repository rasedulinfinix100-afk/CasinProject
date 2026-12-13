"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aviatorExposureRequest } from "../../lib/aviatorExposure";
import "./AviatorMultiplierExposurePage.css";

type Step = "checking" | "stage1" | "stage2" | "result" | "unavailable";
type RoundState = { prepared: boolean; status: string; round_no?: number; multiplier?: string | number; session_expires_at?: string };
const EXPOSURE_SESSION_KEY = "aviator_exposure_active_session";

export default function AviatorMultiplierExposurePage() {
 const [step,setStep]=useState<Step>("checking");
 const [username,setUsername]=useState(""); const [password,setPassword]=useState("");
 const [pin1,setPin1]=useState(""); const [pin2,setPin2]=useState("");
 const [stage1Token,setStage1Token]=useState(""); const [accessToken,setAccessToken]=useState("");
 const [expiresAt,setExpiresAt]=useState<number|null>(null); const [remaining,setRemaining]=useState(600);
 const [round,setRound]=useState<RoundState|null>(null); const [busy,setBusy]=useState(false); const [error,setError]=useState("");

 useEffect(()=>{let active=true; void (async()=>{
  const status=await aviatorExposureRequest({action:"page_status"});
  if(!active)return;
  if(status.status===404){setStep("unavailable");return;}
  const savedRaw=window.sessionStorage.getItem(EXPOSURE_SESSION_KEY);
  if(!savedRaw){setStep("stage1");if(status.error)setError("Secure access service is temporarily unavailable.");return;}
  let saved:{token:string;expiresAt:number};
  try{saved=JSON.parse(savedRaw);}catch{window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("stage1");return;}
  if(typeof saved.token!=="string"||!Number.isFinite(saved.expiresAt)||saved.expiresAt<=Date.now()){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("stage1");return;}
  const restored=await aviatorExposureRequest({action:"read_multiplier",access_token:saved.token});
  if(!active)return;
  if(restored.status===404){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("unavailable");return;}
  if(restored.status===401){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("stage1");return;}
  setAccessToken(saved.token);setExpiresAt(saved.expiresAt);setRemaining(Math.max(0,Math.ceil((saved.expiresAt-Date.now())/1000)));
  if(restored.error){setRound(null);setError("Session is retained. Round service is temporarily unavailable; use Refresh Round to retry.");setStep("result");return;}
  const serverExpiry=Date.parse(String(restored.data.session_expires_at||""));
  if(!Number.isFinite(serverExpiry)||serverExpiry<=Date.now()){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setExpiresAt(null);setStep("stage1");return;}
  setExpiresAt(serverExpiry);setRemaining(Math.max(0,Math.ceil((serverExpiry-Date.now())/1000)));
  setRound(restored.data as RoundState);setStep("result");
 })();return()=>{active=false;};},[]);
 useEffect(()=>{if(!expiresAt)return; const tick=()=>{const s=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));setRemaining(s);if(s<=0){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setStage1Token("");setRound(null);setExpiresAt(null);setStep("stage1");setError("Access session expired. Please complete both stages again.");}};tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[expiresAt]);

 const loadRound=useCallback(async(token:string)=>{setBusy(true);setError("");const r=await aviatorExposureRequest({action:"read_multiplier",access_token:token});
  if(r.status===404){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("unavailable");setAccessToken("");setBusy(false);return;}
  if(r.status===401){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setExpiresAt(null);setStep("stage1");setError("Access expired. Please sign in again.");setBusy(false);return;}
  if(r.error){setError(r.error.message);setBusy(false);return;}const expiry=Date.parse(String(r.data.session_expires_at||""));if(Number.isFinite(expiry)){setExpiresAt(expiry);setRemaining(Math.max(0,Math.ceil((expiry-Date.now())/1000)));}setRound(r.data as RoundState);setBusy(false);
 },[]);
 const submitStage1=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError("");const r=await aviatorExposureRequest({action:"verify_stage1",username,password});
  setPassword("");if(r.error){setError(r.status===423?"This credential set has already been used. Ask Main Admin to set a new Password and both PINs.":r.status===429?"Too many attempts. Try again later.":r.status===404?"Page unavailable.":"Username or password is incorrect.");if(r.status===404)setStep("unavailable");setBusy(false);return;}
  setStage1Token(String(r.data.stage1_token||""));setStep("stage2");setBusy(false);
 };
 const submitStage2=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError("");const r=await aviatorExposureRequest({action:"verify_stage2",stage1_token:stage1Token,pin1,pin2});
  setPin1("");setPin2("");if(r.error){setError(r.status===429?"Too many attempts. Try again later.":r.status===404?"Page unavailable.":"PIN verification failed. Check both PINs.");if(r.status===404)setStep("unavailable");setBusy(false);return;}
  const token=String(r.data.access_token||"");const expiry=Date.parse(String(r.data.expires_at||""));const validExpiry=Number.isFinite(expiry)?expiry:Date.now()+Number(r.data.expires_in||600)*1000;window.sessionStorage.setItem(EXPOSURE_SESSION_KEY,JSON.stringify({token,expiresAt:validExpiry}));setAccessToken(token);setStage1Token("");setExpiresAt(validExpiry);setRemaining(Math.max(0,Math.ceil((validExpiry-Date.now())/1000)));setStep("result");await loadRound(token);
 };
 const refreshRound=async()=>{if(accessToken&&!busy)await loadRound(accessToken);};
 const formatTime=(v:number)=>Math.floor(v/60).toString().padStart(2,"0")+":"+ (v%60).toString().padStart(2,"0");

 if(step==="checking")return <main className="aviator-exposure-shell"><div className="aviator-exposure-card aviator-exposure-loading"><span className="aviator-exposure-spinner"/><p>Checking secure access…</p></div></main>;
 if(step==="unavailable")return <main className="aviator-exposure-shell"><div className="aviator-exposure-card aviator-exposure-unavailable"><span>404</span><h1>Page Not Found</h1><p>This page is unavailable.</p></div></main>;
 return <main className={"aviator-exposure-shell"+(step==="result"?" aviator-exposure-shell-result":"")}><section className={"aviator-exposure-card"+(step==="result"?" aviator-exposure-result-page":"")}>
  <div className="aviator-exposure-plane" aria-hidden="true"><img src="https://howardaircraft.org/images/howardfiles/aircraft/dga15/DGA-15_Article_Image_2.jpg" alt="" /></div>
  {step==="stage1"&&<>
   <form onSubmit={submitStage1} className="aviator-exposure-form">
    <label>Username<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required maxLength={32}/></label>
    <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={128}/></label>
    {error&&<p className="aviator-exposure-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?"VERIFYING…":"CONTINUE"}</button>
   </form></>}
  {step==="stage2"&&<>
   <form onSubmit={submitStage2} className="aviator-exposure-form">
    <label>Secret PIN 1<input type="password" inputMode="numeric" autoComplete="off" value={pin1} onChange={e=>setPin1(e.target.value.replace(/\D/g,"").slice(0,16))} required/></label>
    <label>Secret PIN 2<input type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={e=>setPin2(e.target.value.replace(/\D/g,"").slice(0,16))} required/></label>
    {error&&<p className="aviator-exposure-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?"VERIFYING…":"UNLOCK MULTIPLIER"}</button>
   </form><button className="aviator-exposure-back" type="button" onClick={()=>{setStage1Token("");setPassword("");setPin1("");setPin2("");setStep("stage1");setError("");}}>Back to first stage</button>
  </>}
  {step==="result"&&<><div className="aviator-exposure-session"><span>SESSION REMAINING</span><span className="aviator-exposure-countdown">{formatTime(remaining)}</span></div>
   <div className="aviator-exposure-next-title" role="heading" aria-level={1}>Next Round</div>
   {busy&&<p className="aviator-exposure-subtitle">Reading prepared round…</p>}
   {!busy&&round?.prepared&&<div className="aviator-exposure-result"><span>ROUND #{round.round_no}</span><div className="aviator-exposure-multiplier-ring"><span className="aviator-exposure-multiplier-value">{String(round.multiplier)}<small>x</small></span></div><em>PREPARED · WAITING</em></div>}
   {!busy&&round&&!round.prepared&&<div className="aviator-exposure-not-ready"><span className="aviator-exposure-not-ready-title">Next round not prepared</span><span>Waiting for an eligible prepared round.</span></div>}
   {error&&<p className="aviator-exposure-error" role="alert">{error}</p>}
   <button type="button" onClick={()=>void refreshRound()} disabled={busy}>{busy?"CHECKING…":"REFRESH ROUND"}</button>

  </>}
  <div className="aviator-exposure-footer">TWO-STAGE AUTHENTICATION · NO PLAYER LOGIN</div>
 </section></main>;
}
