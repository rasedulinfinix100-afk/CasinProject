'use client';

import { useEffect, useState } from 'react';
import type { BetSlotState, RoundPhase } from './aviator.types';

type Props = { slot: BetSlotState; betConfirmed:boolean; phase: RoundPhase; pendingAction: 'bet'|'cancel'|'cashout'|null; nextRoundQueued:boolean; multiplier: number; onAmountChange: (id: 1|2|3, amount: number) => void; onBet: (id: 1|2|3) => void; onCashout: (id: 1|2|3) => void; onCancel: (id: 1|2|3) => void; onAutoBetChange:(id:1|2|3,enabled:boolean)=>void; onAutoCashOutChange:(id:1|2|3,enabled:boolean)=>void; onAutoCashOutAtChange:(id:1|2|3,value:number)=>void };
export default function BetSlot({ slot, betConfirmed, phase, multiplier, pendingAction, nextRoundQueued, onAmountChange, onBet, onCashout, onCancel, onAutoBetChange, onAutoCashOutChange, onAutoCashOutAtChange }: Props) {
  const [auto, setAuto] = useState(false);
  const [amountDraft,setAmountDraft]=useState(slot.amount.toFixed(2));
  const [autoCashOutDraft,setAutoCashOutDraft]=useState(slot.autoCashOutAt.toFixed(2));
  useEffect(()=>setAmountDraft(slot.amount.toFixed(2)),[slot.amount]);
  useEffect(()=>setAutoCashOutDraft(slot.autoCashOutAt.toFixed(2)),[slot.autoCashOutAt]);
  const liveReturn = slot.status === 'active' ? slot.amount * multiplier : slot.payout;
  const locked = slot.status === 'active' || slot.status === 'queued' || nextRoundQueued;
  const betRequestPending = pendingAction === 'bet';
  // A queued slot becomes cash-out eligible only after the API has returned a persisted bet ID.
  const canCashout = !betRequestPending && betConfirmed && (slot.status === 'active' || (slot.status === 'queued' && phase === 'flying'));
  const canRequestCancelWhilePlacing = pendingAction === 'bet' && slot.status === 'queued' && phase === 'waiting';
  const roundBetLocked = phase === 'flying' && !canCashout && slot.status !== 'queued' && !nextRoundQueued;
  return (
    <section className="bet-slot">
      <div className="slot-top">
        <div className="slot-tabs"><button className={!auto?'selected':''} onClick={()=>setAuto(false)} type="button">BET</button><button className={auto?'selected':''} onClick={()=>setAuto(true)} type="button">AUTO</button></div>
        <span>BET {slot.id} · {slot.id===1?'FIRST SLOT':slot.id===2?'SECOND SLOT':'THIRD SLOT'}</span>
      </div>
      <div className="slot-controls">
        <div className="slot-controls-left">
          <div className="slot-amount">
            <button type="button" aria-label="Decrease stake" onClick={()=>onAmountChange(slot.id,Math.max(1,slot.amount-1))} disabled={locked}>−</button>
            <div className="slot-amount-entry"><small>BET AMOUNT (BDT)</small><input aria-label="Manual bet amount" type="text" inputMode="numeric" value={amountDraft} disabled={locked} onChange={e=>setAmountDraft(e.target.value.replace(/[^0-9]/g,''))} onBlur={()=>{const n=Number(amountDraft);const next=Number.isFinite(n)?Math.min(25000,Math.max(1,Math.floor(n))):slot.amount;onAmountChange(slot.id,next);setAmountDraft(next.toFixed(2));}} /></div>
            <button type="button" aria-label="Increase stake" onClick={()=>onAmountChange(slot.id,slot.amount+1)} disabled={locked}>＋</button>
          </div>
          <div className="slot-presets">{[1,5,10,100].map(v=><button key={v} type="button" disabled={locked} onClick={()=>onAmountChange(slot.id,v)}>{v.toLocaleString('en-US')}</button>)}</div>
        </div>
        <button
          className={`slot-action ${roundBetLocked?'round-bet-locked ':''}${betRequestPending?'action-pending ':pendingAction && pendingAction!=='cashout'?'is-processing ':''}${betRequestPending?'action-pending':canCashout?'action-cashout':nextRoundQueued||slot.status==='queued'&&phase==='waiting'?'action-cancel':'action-bet'}`}
          type="button"
          aria-label={betRequestPending?'Bet request awaiting server confirmation for bet '+slot.id:nextRoundQueued?'Cancel next-round bet '+slot.id:canRequestCancelWhilePlacing?'Request cancellation for bet '+slot.id:pendingAction?pendingAction+' request pending for bet '+slot.id:canCashout? 'Cash out bet '+slot.id : slot.status==='queued'&&phase==='waiting'?'Cancel queued bet '+slot.id:slot.status==='queued'?'Bet locked for current round':phase==='waiting'?'Place bet '+slot.id:phase==='flying'?'Queue bet for next round':'Wait for next round'}
          onClick={()=>{if(canCashout){onCashout(slot.id);}else if(nextRoundQueued||slot.status==='queued')onCancel(slot.id);else onBet(slot.id);}}
          disabled={betRequestPending || (Boolean(pendingAction)&&!canRequestCancelWhilePlacing)|| (canCashout?false:nextRoundQueued?false:slot.status==='queued'?phase!=='waiting':phase!=='waiting'&&phase!=='flying')}
        >
          <span>{betRequestPending?'WAIT...':nextRoundQueued?'CANCEL':canRequestCancelWhilePlacing?'CANCEL':pendingAction==='cancel'?'CANCELING...':pendingAction==='cashout'?'CASH OUT':canCashout?'CASH OUT':slot.status==='queued'?(phase==='waiting'?'CANCEL':'BET LOCKED'):'BET'}</span>
          {(!betRequestPending&&slot.status!=='queued'&&!nextRoundQueued) && <small>{canCashout?liveReturn.toLocaleString('en-US',{maximumFractionDigits:2}):slot.amount.toLocaleString('en-US',{maximumFractionDigits:2})} BDT</small>}
        </button>
      </div>
      {nextRoundQueued&&<small className="auto-note">WAITING FOR NEXT ROUND · CANCEL ANYTIME</small>}
      {auto && <div className="auto-settings">
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoBet} onChange={e=>onAutoBetChange(slot.id,e.target.checked)}/><span>Auto bet</span></label>
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoCashOut} disabled={locked} onChange={e=>onAutoCashOutChange(slot.id,e.target.checked)}/><span className="auto-toggle-label">Auto Cash Out</span><input className="auto-cashout-value" type="number" inputMode="decimal" min="1.01" max="1000000" step="0.01" aria-label="Auto cash out multiplier" disabled={locked} value={autoCashOutDraft} onChange={e=>setAutoCashOutDraft(e.target.value.replace(/[^0-9.]/g,''))} onBlur={()=>{const n=Number(autoCashOutDraft);const next=Number.isFinite(n)?Math.min(1000000,Math.max(1.01,Math.round(n*100)/100)):slot.autoCashOutAt;onAutoCashOutAtChange(slot.id,next);setAutoCashOutDraft(next.toFixed(2));}}/><button className="auto-cashout-clear" type="button" aria-label="Disable auto cash out" disabled={locked} onClick={()=>onAutoCashOutChange(slot.id,false)}>×</button></label>
        <small>{slot.autoBet?'AUTO BET ACTIVE · REPEATS EACH ROUND':'AUTO BET OFF'}{slot.autoCashOut?' · AUTO CASH OUT ACTIVE':''}</small>
      </div>}
    </section>
  );
}
