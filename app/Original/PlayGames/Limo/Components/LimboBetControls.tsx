"use client";
import {useEffect,useRef,useState} from "react";
type Props = {
  betAmount: string; setBetAmount: (value: string) => void;
  targetMultiplier: number; onTargetChange: (value: string) => void;
  chance: number; balance: number; profit: number;
  isRolling: boolean; pending: boolean; playStage: "idle"|"debiting"|"accepted"|"resolving"; onPlay: () => void;
};
export default function LimboBetControls(p: Props) {
  const [payoutInput,setPayoutInput]=useState(String(p.targetMultiplier));
  const payoutInputFocused=useRef(false);
  useEffect(()=>{
    if(!payoutInputFocused.current)setPayoutInput(String(p.targetMultiplier));
  },[p.targetMultiplier]);
  const settling = p.pending && p.playStage === "resolving";
  const locked = p.isRolling || p.pending;
  const parsedPayout = payoutInput.trim()==="" ? NaN : Number(payoutInput);
  const payoutInvalid = !Number.isFinite(parsedPayout) || parsedPayout < 1.01 || parsedPayout > 1000000;
  const payout = Number(p.betAmount || 0) * p.targetMultiplier;
  const stage = p.isRolling || settling ? "Bet Accept" : p.pending ? "Retry Pending Round" : "Bet";
  return <section className="limbo-controls-card">
    <button className={`limbo-bet-btn ${p.isRolling ? "rolling" : ""} ${payoutInvalid ? "invalid-payout" : ""}`} onClick={()=>{if(!payoutInvalid)p.onPlay();}} disabled={p.isRolling || settling || payoutInvalid} aria-busy={p.isRolling || settling} aria-label={p.isRolling ? "Bet Accept" : settling ? "Bet accepted and settling" : p.pending ? "Retry pending round" : "Place bet"}>
      <strong>{stage}</strong>
    </button>
    <div className="limbo-mode-notice"><span className="limbo-info-icon">i</span> One manual round per bet</div>
    <div className="limbo-control-group">
      <div className="limbo-label-row"><label>Amount <span className="limbo-info-dot">ⓘ</span></label></div>
      <div className={`limbo-amount-input-wrap limbo-stake-input ${locked ? "disabled" : ""}`}>
        <span className="limbo-currency-badge">৳</span>
        <input type="number" min="1" step="0.01" value={p.betAmount} onChange={e=>p.setBetAmount(e.target.value)} placeholder="0" disabled={locked}/>
        <div className="limbo-quick-btns">
          <button type="button" onClick={()=>p.setBetAmount((Number(p.betAmount)/2).toFixed(2))} disabled={locked}>½</button>
          <button type="button" onClick={()=>p.setBetAmount((Number(p.betAmount)*2).toFixed(2))} disabled={locked}>2x</button>
          <div className="limbo-amount-arrows">
            <button type="button" onClick={()=>p.setBetAmount((Number(p.betAmount)+1).toFixed(2))} disabled={locked} aria-label="Increase amount">⌃</button>
            <button type="button" onClick={()=>p.setBetAmount(Math.max(1,Number((Number(p.betAmount)-1).toFixed(2))).toFixed(2))} disabled={locked} aria-label="Decrease amount">⌄</button>
          </div>
        </div>
      </div>
    </div>
    <div className="limbo-control-group">
      <div className="limbo-label-row"><label>Payout</label><span className="limbo-chance-label">Chance <strong>{p.chance.toFixed(0)}%</strong></span></div>
      <div className={`limbo-amount-input-wrap limbo-target-input ${locked ? "disabled" : ""}`}>
        <input aria-label="Target multiplier" type="text" inputMode="decimal" min="1.01" value={payoutInput}
          onFocus={()=>{payoutInputFocused.current=true;}}
          onChange={e=>{
            const value=e.target.value;
            if(value===""||/^\d*\.?\d*$/.test(value)){
              setPayoutInput(value);
              const parsed=Number(value);
              if(value!==""&&Number.isFinite(parsed)&&parsed>=1.01&&parsed<=1000000)p.onTargetChange(value);
            }
          }}
          onBlur={()=>{
            payoutInputFocused.current=false;
            const parsed=Number(payoutInput);
            if(payoutInput!==""&&Number.isFinite(parsed)&&parsed>=1.01&&parsed<=1000000){
              const normalized=String(parsed);
              setPayoutInput(normalized);
              p.onTargetChange(normalized);
            }
          }}
          disabled={locked}/>
        <span className="limbo-target-x">×</span>
        <div className="limbo-target-arrows">
          <button type="button" onClick={()=>p.onTargetChange(String(Math.max(1.01,Number((p.targetMultiplier-0.1).toFixed(2)))))} disabled={locked} aria-label="Decrease target">‹</button>
          <button type="button" onClick={()=>p.onTargetChange(String(Math.min(1000000,Number((p.targetMultiplier+0.1).toFixed(2)))))} disabled={locked} aria-label="Increase target">›</button>
        </div>
      </div>
      <div className="limbo-payout-preview">Potential payout <strong>৳{payout.toLocaleString("en-BD",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div>
    </div>
  </section>;
}
