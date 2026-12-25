"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aviatorExposureHistoryRequest, aviatorExposureRequest } from "../../lib/aviatorExposure";
import "./AviatorMultiplierExposurePage.css";

declare global {
 interface Window {
  RRGD888Android?: { getAppMarker?: () => string };
 }
}

type Step = "detecting" | "browser" | "checking" | "stage1" | "result" | "unavailable";
type RoundState = { prepared: boolean; status: string; round_no?: number; multiplier?: string | number; session_expires_at?: string };
type HistoryItem = { id: number | string; round_no: number; multiplier: number };
const EXPOSURE_SESSION_KEY = "aviator_exposure_active_session";

function PlaneMark() {
 return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5L21 16Z" fill="currentColor"/></svg>;
}
function ServerMark() {
 return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="8" rx="2.2" fill="currentColor"/><rect x="3" y="13" width="18" height="8" rx="2.2" fill="currentColor"/><circle cx="7" cy="7" r="1" fill="#15131a"/><circle cx="7" cy="17" r="1" fill="#15131a"/><path d="M11 7h6M11 17h6" stroke="#15131a" strokeWidth="1.5" strokeLinecap="round"/></svg>;
}
function StabilityMark() {
 return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.6"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/></svg>;
}

export default function AviatorMultiplierExposurePage() {
 const [step,setStep]=useState<Step>("detecting");
 const [username,setUsername]=useState(""); const [password,setPassword]=useState("");
 const [accessToken,setAccessToken]=useState("");
 const [expiresAt,setExpiresAt]=useState<number|null>(null); const [remaining,setRemaining]=useState(600);
 const [round,setRound]=useState<RoundState|null>(null); const [history,setHistory]=useState<HistoryItem[]>([]); const [historyLoading,setHistoryLoading]=useState(false); const [historyError,setHistoryError]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState("");

 const loadHistory=useCallback(async(token:string)=>{
  setHistoryLoading(true);setHistoryError("");
  const r=await aviatorExposureHistoryRequest(token);
  if(r.error){setHistoryError(r.error.message);setHistoryLoading(false);return;}
  const items=Array.isArray(r.data?.items)?r.data.items:[];
  setHistory(items.filter((item:any)=>Number.isFinite(Number(item?.multiplier))&&Number(item.multiplier)>0).slice(0,8) as HistoryItem[]);
  setHistoryLoading(false);
 },[]);

 useEffect(()=>{let active=true;
  let isNativeApp=false;
  try { isNativeApp=window.RRGD888Android?.getAppMarker?.()==="RRGD888_ANDROID_APP_V1"; } catch {}
  if(!isNativeApp){window.location.replace("https://rasedulinfinix100-afk.github.io/AviatorApkDownloder/");return()=>{active=false;};}
  setStep("checking");
  void (async()=>{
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
  if(restored.error){setRound(null);await loadHistory(saved.token);setError("Session is retained. Round service is temporarily unavailable; use Get Signal to retry.");setStep("result");return;}
  const serverExpiry=Date.parse(String(restored.data.session_expires_at||""));
  if(!Number.isFinite(serverExpiry)||serverExpiry<=Date.now()){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setExpiresAt(null);setStep("stage1");return;}
  setExpiresAt(serverExpiry);setRemaining(Math.max(0,Math.ceil((serverExpiry-Date.now())/1000)));
  setRound(restored.data as RoundState);await loadHistory(saved.token);setStep("result");
 })();return()=>{active=false;};},[]);
 useEffect(()=>{
  let isNativeApp=false;
  try { isNativeApp=window.RRGD888Android?.getAppMarker?.()==="RRGD888_ANDROID_APP_V1"; } catch {}
  if(!isNativeApp)return;
  const root=document.documentElement;
  const className="aviator-exposure-no-copy";
  root.classList.add(className);
  const blockSelection=(event:Event)=>event.preventDefault();
  const blockedEvents=["copy","cut","contextmenu","selectstart","dragstart"] as const;
  blockedEvents.forEach(type=>document.addEventListener(type,blockSelection,true));
  const style=document.createElement("style");
  style.dataset.aviatorExposureNoCopy="true";
  style.textContent=".aviator-exposure-no-copy,.aviator-exposure-no-copy body,.aviator-exposure-no-copy body *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important;-webkit-tap-highlight-color:transparent!important;}";
  document.head.appendChild(style);
  return()=>{
   blockedEvents.forEach(type=>document.removeEventListener(type,blockSelection,true));
   root.classList.remove(className);
   style.remove();
  };
 },[]);
 useEffect(()=>{if(!expiresAt)return; const tick=()=>{const s=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));setRemaining(s);if(s<=0){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setRound(null);setExpiresAt(null);setStep("stage1");setError("Credential validation or access session expired. Please sign in again.");}};tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[expiresAt]);

 const loadRound=useCallback(async(token:string)=>{setBusy(true);setError("");const r=await aviatorExposureRequest({action:"read_multiplier",access_token:token});
  if(r.status===404){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setStep("unavailable");setAccessToken("");setBusy(false);return;}
  if(r.status===401){window.sessionStorage.removeItem(EXPOSURE_SESSION_KEY);setAccessToken("");setExpiresAt(null);setStep("stage1");setError("Access expired. Please sign in again.");setBusy(false);return;}
  if(r.error){setError(r.error.message);setBusy(false);return;}const expiry=Date.parse(String(r.data.session_expires_at||""));if(Number.isFinite(expiry)){setExpiresAt(expiry);setRemaining(Math.max(0,Math.ceil((expiry-Date.now())/1000)));}setRound(r.data as RoundState);await loadHistory(token);setBusy(false);
 },[loadHistory]);
 const submitStage1=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError("");const r=await aviatorExposureRequest({action:"verify_stage1",username,password});
  setPassword("");if(r.error){setError(r.status===423?"Credential validation expired. Ask Main Admin to set a new Username, Password and Session Time.":r.status===429?"Too many attempts. Try again later.":r.status===404?"Page unavailable.":"Username or password is incorrect.");if(r.status===404)setStep("unavailable");setBusy(false);return;}
  const token=String(r.data.access_token||"");const expiry=Date.parse(String(r.data.expires_at||""));if(!token||!Number.isFinite(expiry)||expiry<=Date.now()){setError("Secure login response was invalid. Please try again.");setBusy(false);return;}
  window.sessionStorage.setItem(EXPOSURE_SESSION_KEY,JSON.stringify({token,expiresAt:expiry}));setAccessToken(token);setExpiresAt(expiry);setRemaining(Math.max(0,Math.ceil((expiry-Date.now())/1000)));setStep("result");await loadRound(token);
 };
 const refreshRound=async()=>{if(accessToken&&!busy)await loadRound(accessToken);};
 const formatTime=(v:number)=>Math.floor(v/60).toString().padStart(2,"0")+":"+ (v%60).toString().padStart(2,"0");

 if(step==="detecting")return <main className="aviator-exposure-shell" aria-busy="true"/>;
 if(step==="browser")return <main className="aviator-exposure-shell aviator-browser-contact">
  <section className="aviator-browser-contact-card">
   <div className="aviator-browser-topline"><span>AVIATOR PREDICTION</span><i><b/> LIVE</i></div>
   <div className="aviator-browser-flight-art" aria-hidden="true"><span className="aviator-browser-flight-line"/><span className="aviator-browser-plane">✈</span><span className="aviator-browser-multiplier">×2.45</span></div>
   <div className="aviator-browser-contact-copy">
    <span className="aviator-browser-eyebrow">SMART SIGNAL • MULTIPLIER INSIGHTS</span>
    <h1>Contact Us</h1>
    <p>For access and support, please contact our team.</p>
    <div className="aviator-browser-contact-label"><span/> CONTACT SUPPORT</div>
    <a className="aviator-browser-download-button" href="https://drive.google.com/uc?export=download&id=1tq0gEVnVWtoh6J4rfNLyeRC9QuSZfGgs" target="_blank" rel="noopener noreferrer" download>
     <span aria-hidden="true">↓</span> DOWNLOAD AVIATOR APP
    </a>
   </div>
   <div className="aviator-browser-footer">AVIATOR PREDICTION PLATFORM</div>
  </section>
 </main>;
 if(step==="checking")return <main className="aviator-exposure-shell"><div className="aviator-exposure-card aviator-exposure-loading"><span className="aviator-exposure-spinner"/><p>Checking secure access…</p></div></main>;
 if(step==="unavailable")return <main className="aviator-exposure-shell"><div className="aviator-exposure-card aviator-exposure-unavailable"><span>404</span><h1>Page Not Found</h1><p>This page is unavailable.</p></div></main>;
 return <main className={"aviator-exposure-shell"+(step==="result"?" aviator-exposure-shell-result":"")}><section className={"aviator-exposure-card"+(step==="result"?" aviator-exposure-result-page":"")}>
  {step==="stage1"&&<>
   <form onSubmit={submitStage1} className="aviator-exposure-form">
    <div className="aviator-exposure-login-input"><input aria-label="Username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required maxLength={32} placeholder="Enter username"/></div>
    <div className="aviator-exposure-login-input"><input aria-label="Password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={128} placeholder="Enter password"/></div>
    {error&&<p className="aviator-exposure-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?"VERIFYING…":"CONTINUE"}</button>
   </form>
   <nav className="aviator-exposure-contact-actions" aria-label="Contact options">
    <button type="button" disabled aria-disabled="true">CONTACT US</button>
    <button type="button" disabled aria-disabled="true">TELEGRAM US</button>
   </nav>
   <div className="aviator-exposure-footer">CONTROL ON BACKEND SDR - DEVELOPMENT Via RASEDUL</div>
  </>}
  {step==="result"&&<>
   <header className="aviator-exposure-brand">
    <span className="aviator-exposure-logo"><PlaneMark/></span>
    <div className="aviator-exposure-brand-copy"><strong>AVIATOR</strong><small>SIGNAL ENGINE v4.2</small></div>
    <span className="aviator-exposure-live"><b/> LIVE</span>
   </header>
   <div className="aviator-exposure-brand-rule"/>
   <section className="aviator-exposure-recent" aria-label="Recent signals">
    
    <div className="aviator-exposure-signal-list">
     {history.map((item,index)=><span className={"aviator-exposure-signal-chip signal-"+(index%4)} key={item.id}>{item.multiplier.toFixed(2)}x</span>)}
    </div>
   </section>
   <section className="aviator-exposure-signal-core" aria-live="polite">
    <div className="aviator-exposure-signal-orbit"><span className="aviator-exposure-orbit-rotator" aria-hidden="true"/><div className="aviator-exposure-signal-inner">
     <span className="aviator-exposure-ready">{busy?"SYNCING":round?.prepared?"SIGNAL READY":"READY"}</span>
     {!busy&&round?.prepared&&<strong>{String(round.multiplier)}<small>x</small></strong>}
     <span className="aviator-exposure-round-label">{!busy&&round?.prepared&&round.round_no?"ROUND #"+round.round_no:"AWAITING LIVE ROUND DATA"}</span>
    </div></div>
   </section>
   <section className="aviator-exposure-metrics">
    <div className="aviator-exposure-metric-card">
     <span className="aviator-exposure-metric-icon server"><ServerMark/></span>
     <div><small>SERVER NODE</small><strong>SG-Main-01</strong></div>
    </div>
    <div className="aviator-exposure-metric-card">
     <span className="aviator-exposure-metric-icon stability"><StabilityMark/></span>
     <div><small>STABILITY</small><strong>100%</strong></div>
    </div>
   </section>
   <div className="aviator-exposure-session-strip"><span>SESSION REMAINING</span><strong>{formatTime(remaining)}</strong></div>
   {error&&<p className="aviator-exposure-error" role="alert">{error}</p>}
   <button className="aviator-exposure-get-signal" type="button" onClick={()=>void refreshRound()} disabled={busy||!accessToken}>
    <span aria-hidden="true">ϟ</span>{busy?"GETTING SIGNAL…":"GET SIGNAL"}
   </button>
   <div className="aviator-exposure-footer">SECURE MULTIPLIER EXPOSURE · CONTROL ON BACKEND SDR</div>
  </>}
 </section></main>;
}
