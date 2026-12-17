"use client";
import {useState} from "react";
import type {LimboBet} from "./limbo.types";

async function verifyBet(b:LimboBet) {
  if(!b.server_seed||!b.server_seed_hash||!b.client_seed||b.nonce==null||b.result_multiplier==null) return false;
  const enc=new TextEncoder(),seed=enc.encode(b.server_seed);
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",seed));
  const hashHex=Array.from(hash,x=>x.toString(16).padStart(2,"0")).join("");
  const key=await crypto.subtle.importKey("raw",seed,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode("limbo-hmac-sha256-v1|"+b.id+"|"+b.client_seed+"|"+b.nonce)));
  let sample=0;
  for(let i=0;i<6;i++) sample=sample*256+sig[i];
  const unit=sample/(2**48);
  const multiplier=Math.max(1,Math.min(1000000,Math.floor((0.99/(1-unit))*100)/100));
  return hashHex===b.server_seed_hash && Number(multiplier.toFixed(2))===b.result_multiplier;
}

export default function LimboFairnessModal(p:{
  open:boolean;bet:LimboBet|null;clientSeed:string;commitmentHash?:string|null;setClientSeed:(v:string)=>void;onClose:()=>void;
}) {
  const [verified,setVerified]=useState<boolean|null>(null);
  const [view,setView]=useState<"main"|"change_seed"|"verify_seed">("main");
  if(!p.open) return null;
  const runVerify=async()=>{try{setVerified(p.bet?await verifyBet(p.bet):false);}catch{setVerified(false);}};
  return <div className="limbo-unified-modal-overlay" onClick={p.onClose}>
    <section className="limbo-unified-modal-card" role="dialog" aria-modal="true" aria-labelledby="limbo-fairness-title" onClick={e=>e.stopPropagation()}>
      <header className="limbo-unified-modal-header"><h3 id="limbo-fairness-title">Provably Fair</h3><button type="button" onClick={p.onClose} aria-label="Close">×</button></header>
      <div className="limbo-unified-modal-body">
        {view==="main"&&<>
          <p style={{color:"#aaa",fontSize:13,marginBottom:15}}>Limbo uses a provably fair system to verify each completed roll.</p>
          <div className="limbo-fairness-group"><label>Server Seed (Hashed)</label><div className="limbo-fairness-input"><code>{p.bet?.server_seed_hash??p.commitmentHash??"Available after first round"}</code></div></div>
          <div className="limbo-fairness-group"><label>Client Seed</label><div className="limbo-fairness-input"><code>{p.bet?.client_seed??p.clientSeed}</code></div></div>
          <div className="limbo-fairness-group"><label>Seed Verify Number</label><div className="limbo-fairness-input"><code>{p.bet?.nonce??"—"}</code></div></div>
          <div className="limbo-fairness-btn-group"><button className="limbo-btn-secondary" onClick={()=>setView("change_seed")}>Change Seed</button><button className="limbo-btn-secondary" onClick={()=>setView("verify_seed")}>Verify Seed</button></div>
        </>}
        {view==="change_seed"&&<>
          <button className="limbo-back-btn" onClick={()=>setView("main")}>← Back</button>
          <h4 style={{color:"#fff",marginTop:0,marginBottom:15}}>Change Client Seed</h4>
          <div className="limbo-fairness-group"><label>New Client Seed</label><div className="limbo-fairness-input"><input value={p.clientSeed} maxLength={64} onChange={e=>p.setClientSeed(e.target.value.replace(/[^a-zA-Z0-9_-]/g,""))}/></div></div>
          <button className="limbo-btn-secondary" style={{width:"100%",marginTop:10}} onClick={()=>{setVerified(null);setView("main");}}>Save Seed</button>
        </>}
        {view==="verify_seed"&&<>
          <button className="limbo-back-btn" onClick={()=>setView("main")}>← Back</button>
          <h4 style={{color:"#fff",marginTop:0,marginBottom:15}}>Verify Latest Result</h4>
          {p.bet?.server_seed?<div className="limbo-verify-result-box"><p>Last Multiplier:</p><h4 style={{color:p.bet.is_win?"#00E701":"#ff4d4d"}}>{p.bet.result_multiplier?.toFixed(2)}x ({p.bet.is_win?"Win":"Loss"})</h4><p style={{marginTop:10}}>Server Seed: <code>{p.bet.server_seed}</code></p><p>Nonce: <strong>{p.bet.nonce}</strong></p></div>:<p style={{color:"#aaa",fontSize:13}}>A settled round is required for verification.</p>}
          <button className={`limbo-btn-secondary ${verified?"verified":""}`} style={{width:"100%",marginTop:10}} onClick={runVerify}>{verified===null?"Run Verification":verified?"Verified ✓":"Verification Failed"}</button>
        </>}
      </div>
    </section>
  </div>;
}
