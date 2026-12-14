"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccountState } from "../../../../lib/useAccountState";
import { aviatorStudioRequest } from "../../../../lib/aviatorStudio";
import "./aviator-studio.css";

type Round = {
  id:string; round_no:number; phase:string; betting_opens_at:string; betting_closes_at:string;
  started_at:string|null; crashed_at:string|null; server_seed_hash:string;
  min_crash_multiplier:number; max_crash_multiplier:number; crash_multiplier:number|null;
};
type Slot = { amount:number; autoplay:boolean; autoCashout:boolean; target:number };
const quickAmounts=[200,500,1000,2000];
const initialSlots:Slot[]=[{amount:150,autoplay:false,autoCashout:false,target:2},{amount:150,autoplay:false,autoCashout:false,target:2}];

function formatMultiplier(value:number|null|undefined) {
  return value == null ? "WAITING" : value.toFixed(2)+"x";
}

export default function AviatorStudioGame() {
  const account=useAccountState();
  const [slots,setSlots]=useState<Slot[]>(initialSlots);
  const [round,setRound]=useState<Round|null>(null);
  const [config,setConfig]=useState<any>(null);
  const [menu,setMenu]=useState(false);
  const [modal,setModal]=useState<"rules"|"limits"|"bets"|"free"|null>(null);
  const [darkMode,setDarkMode]=useState(true);
  const [animation,setAnimation]=useState(true);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [balance,setBalance]=useState<number|null>(null);
  const [notice,setNotice]=useState("Wallet integration is not enabled yet. Betting is safely disabled.");

  const refresh=useCallback(async()=>{
    const result=await aviatorStudioRequest("aviator-studio-player-api",{action:"state"});
    if(result.error){setError(result.error.message);setLoading(false);return;}
    setRound(result.data?.round??null);
    setConfig(result.data?.config??null);
    setLoading(false);
  },[]);
  useEffect(()=>{
    if(account.loading)return;
    if(!account.userId){setLoading(false);setError("Please sign in to view Aviator Studio.");return;}
    void refresh();
    const timer=window.setInterval(()=>void refresh(),2000);
    return()=>window.clearInterval(timer);
  },[account.loading,account.userId,refresh]);

  const multiplier=useMemo(()=>{
    if(!round?.started_at||round.phase!=="RUNNING")return null;
    const elapsed=Math.max(0,Date.now()-Date.parse(round.started_at));
    return Math.floor(Math.exp(0.00006*elapsed)*100)/100;
  },[round]);
  const updateSlot=(index:number,patch:Partial<Slot>)=>setSlots(current=>current.map((slot,i)=>i===index?{...slot,...patch}:slot));
  const changeAmount=(index:number,delta:number)=>updateSlot(index,{amount:Math.max(1,Math.min(10000,Math.round((slots[index].amount+delta)*100)/100))});
  const selectAmount=(index:number,amount:number)=>updateSlot(index,{amount});
  const openModal=(value:typeof modal)=>{setModal(value);setMenu(false);};

  return <main className={`aviator-studio-page ${darkMode?"":"studio-light"}`}>
    <header className="studio-header">
      <div className="studio-logo">Aviator <span>Studio</span></div>
      <div className="studio-balance"><strong>{balance==null?"—":balance.toLocaleString("en-BD")}</strong> BDT</div>
      <button className="studio-menu-button" onClick={()=>setMenu(v=>!v)} aria-label="Open game menu">☰</button>
    </header>
    <div className="studio-history-strip"><span>—</span><span>—</span><span>—</span><span>—</span><span>—</span><span>—</span><span>—</span></div>
    <section className="studio-stage">
      <div className="studio-stars" />
      <div className="studio-stage-status">{loading?"CONNECTING":round?.phase??"WAITING"}</div>
      <div className="studio-multiplier">{multiplier?formatMultiplier(multiplier):round?.phase==="CRASHED"||round?.phase==="SETTLED"?formatMultiplier(round.crash_multiplier):"1.00x"}</div>
      <div className="studio-flight-curve"><svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 298 C145 285 230 230 320 150 S470 35 600 4 L600 300 L0 300Z" /><path d="M0 298 C145 285 230 230 320 150 S470 35 600 4" /></svg></div>
      <div className="studio-plane" aria-hidden="true">✈</div>
      {(!config?.game_enabled||config?.maintenance_mode||config?.emergency_stop)&&<div className="studio-disabled-note">GAME TEMPORARILY UNAVAILABLE</div>}
    </section>
    <section className="studio-bet-panels">
      {slots.map((slot,index)=><article className="studio-bet-panel" key={index}>
        <div className="studio-bet-top">
          <div className="studio-amount-control">
            <button onClick={()=>changeAmount(index,-1)} aria-label="Decrease bet">−</button>
            <strong>{slot.amount.toLocaleString("en-BD")}</strong>
            <button onClick={()=>changeAmount(index,1)} aria-label="Increase bet">＋</button>
          </div>
          <button className="studio-bet-button" disabled><span>BET</span><strong>{slot.amount.toLocaleString("en-BD")} BDT</strong></button>
        </div>
        <div className="studio-quick-amounts">{quickAmounts.map(amount=><button key={amount} className={slot.amount===amount?"selected":""} onClick={()=>selectAmount(index,amount)}>{amount>=1000?amount/1000+"K":amount}</button>)}</div>
        <div className="studio-auto-row">
          <button className={slot.autoplay?"active":""} onClick={()=>updateSlot(index,{autoplay:!slot.autoplay})}>◉ Autoplay {slot.autoplay?"ON":""}</button>
          <button className={slot.autoCashout?"active":""} onClick={()=>updateSlot(index,{autoCashout:!slot.autoCashout})}>Auto Cash Out {slot.autoCashout?slot.target.toFixed(2)+"x":""}</button>
        </div>
        {slot.autoCashout&&<label className="studio-target">Target multiplier <input type="number" min="1.01" max="1000" step="0.01" value={slot.target} onChange={e=>updateSlot(index,{target:Math.max(1.01,Math.min(1000,Number(e.target.value)||1.01))})}/></label>}
      </article>)}
    </section>
    <section className="studio-stats"><div><span>Total Bets</span><strong>—</strong></div><div><span>Total Win BDT</span><strong>—</strong></div></section>
    {error&&<p className="studio-error">{error}</p>}
    <p className="studio-notice">{notice}</p>
    <nav className="studio-bottom-nav"><button onClick={()=>location.href="/"} aria-label="Home">⌂</button><button className="studio-nav-main" onClick={()=>openModal("rules")}>＋</button><button onClick={()=>openModal("bets")} aria-label="My bets">▣</button></nav>

    {menu&&<div className="studio-menu-backdrop" onClick={()=>setMenu(false)}><div className="studio-menu" onClick={e=>e.stopPropagation()}>
      <button onClick={()=>setAnimation(v=>!v)}><span>✈</span>Animation <b>{animation?"ON":"OFF"}</b></button>
      <button onClick={()=>setDarkMode(v=>!v)}><span>☾</span>Dark Mode <b>{darkMode?"ON":"OFF"}</b></button>
      <div className="studio-menu-group">
        <button onClick={()=>openModal("free")}><span>F</span>Free Bets</button>
        <button onClick={()=>openModal("bets")}><span>◷</span>My Bets</button>
        <button onClick={()=>openModal("rules")}><span>▤</span>Rules</button>
        <button onClick={()=>openModal("limits")}><span>ⓘ</span>Limits</button>
      </div>
      <button className="studio-menu-close" onClick={()=>setMenu(false)}>Close</button>
    </div></div>}
    {modal&&<div className="studio-modal-backdrop" onClick={()=>setModal(null)}><section className="studio-modal" onClick={e=>e.stopPropagation()}>
      <button className="studio-modal-close" onClick={()=>setModal(null)}>×</button>
      <h2>{modal==="rules"?"Game Rules":modal==="limits"?"Game Limits":modal==="bets"?"My Bets":"Free Bets"}</h2>
      {modal==="rules"&&<div className="studio-modal-copy">
        <p>All round results and crash multipliers are generated by the server.</p>
        <p>Effective crash range: <strong>{round?round.min_crash_multiplier.toFixed(2):"1.00"}x – {round?round.max_crash_multiplier.toFixed(2):"1000.00"}x</strong></p>
        <p>The current round range is committed before betting opens and is included in the fairness proof.</p>
        <p>No house-edge or RTP target is configured or promised.</p>
      </div>}
      {modal==="limits"&&<div className="studio-modal-copy"><p>Minimum bet: BDT {config?.min_bet_bdt??1}</p><p>Maximum bet: BDT {config?.max_bet_bdt??10000}</p><p>Maximum gross payout: BDT {config?.maximum_gross_payout_bdt??1000000}</p><p>Crash range: {round?.min_crash_multiplier??1}x – {round?.max_crash_multiplier??1000}x</p></div>}
      {modal==="bets"&&<p>Bet history will appear here when the game wallet integration is enabled.</p>}
      {modal==="free"&&<p>Free Bets are not enabled.</p>}
    </section></div>}
  </main>;
}
