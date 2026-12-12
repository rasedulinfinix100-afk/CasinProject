'use client';

import { useEffect, useState } from 'react';
import type { BetSlotState, RoundPhase } from './aviator.types';

type Props = { slot: BetSlotState; phase: RoundPhase; pendingAction: 'bet'|'cancel'|'cashout'|null; multiplier: number; onAmountChange: (id: 1|2, amount: number) => void; onBet: (id: 1|2) => void; onCashout: (id: 1|2) => void; onCancel: (id: 1|2) => void; onAutoBetChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutAtChange:(id:1|2,value:number)=>void };
export default function BetSlot({ slot, phase, multiplier, pendingAction, onAmountChange, onBet, onCashout, onCancel, onAutoBetChange, onAutoCashOutChange, onAutoCashOutAtChange }: Props) {
  const [auto, setAuto] = useState(false);
  const [cashoutTapMultiplier,setCashoutTapMultiplier]=useState<number|null>(null);
  const [amountDraft,setAmountDraft]=useState(String(slot.amount));
  const [autoCashOutDraft,setAutoCashOutDraft]=useState(slot.autoCashOutAt.toFixed(2));
  useEffect(()=>setAmountDraft(String(slot.amount)),[slot.amount]);
  useEffect(()=>setAutoCashOutDraft(slot.autoCashOutAt.toFixed(2)),[slot.autoCashOutAt]);
  useEffect(()=>{if(pendingAction!=='cashout')setCashoutTapMultiplier(null);},[pendingAction,slot.status]);
  const liveReturn = slot.status === 'active' ? slot.amount * multiplier : slot.payout;
  const locked = slot.status === 'active' || slot.status === 'queued';
  const canCashout = slot.status === 'active' || (slot.status === 'queued' && phase === 'flying');
  const canRequestCancelWhilePlacing = pendingAction === 'bet' && slot.status === 'queued' && phase === 'waiting';
  return (
    <section className="bet-slot">
      <div className="slot-top">
        <div className="slot-tabs"><button className={!auto?'selected':''} onClick={()=>setAuto(false)} type="button">BET</button><button className={auto?'selected':''} onClick={()=>setAuto(true)} type="button">AUTO</button></div>
        <span>BET {slot.id} · {slot.id===1?'FIRST SLOT':'SECOND SLOT'}</span>
      </div>
      <div className="slot-controls">
        <div className="slot-controls-left">
          <div className="slot-amount">
            <button type="button" aria-label="Decrease stake" onClick={()=>onAmountChange(slot.id,Math.max(1,slot.amount-1))} disabled={locked}>−</button>
            <div className="slot-amount-entry"><small>BET AMOUNT (BDT)</small><input aria-label="Manual bet amount" type="text" inputMode="numeric" value={amountDraft} disabled={locked} onChange={e=>setAmountDraft(e.target.value.replace(/[^0-9]/g,''))} onBlur={()=>{const n=Number(amountDraft);const next=Number.isFinite(n)?Math.min(25000,Math.max(1,Math.floor(n))):slot.amount;onAmountChange(slot.id,next);setAmountDraft(String(next));}} /></div>
            <button type="button" aria-label="Increase stake" onClick={()=>onAmountChange(slot.id,slot.amount+1)} disabled={locked}>＋</button>
          </div>
          <div className="slot-presets">{[1,5,10,100].map(v=><button key={v} type="button" disabled={locked} onClick={()=>onAmountChange(slot.id,v)}>{v.toLocaleString('en-US')}</button>)}</div>
        </div>
        <button
          className={`slot-action ${pendingAction?'is-processing ':''}${canCashout?'action-cashout':slot.status==='queued'&&phase==='waiting'?'action-cancel':'action-bet'}`}
          type="button"
          aria-label={canRequestCancelWhilePlacing?'Request cancellation for bet '+slot.id:pendingAction?pendingAction+' request pending for bet '+slot.id:canCashout? 'Cash out bet '+slot.id : slot.status==='queued'&&phase==='waiting'?'Cancel queued bet '+slot.id:slot.status==='queued'?'Bet locked for current round':phase==='waiting'?'Place bet '+slot.id:'Wait for next round'}
          onClick={()=>{if(canCashout){setCashoutTapMultiplier(multiplier);onCashout(slot.id);}else if(slot.status==='queued')onCancel(slot.id);else onBet(slot.id);}}
          disabled={(Boolean(pendingAction)&&!canRequestCancelWhilePlacing)|| (canCashout?false:slot.status==='queued'?phase!=='waiting':phase!=='waiting')}
        >
          <span>{canRequestCancelWhilePlacing?'CANCEL':pendingAction==='bet'?'PLACING BET...':pendingAction==='cancel'?'CANCELING...':pendingAction==='cashout'?`CASHING OUT @ ${(cashoutTapMultiplier??multiplier).toFixed(2)}x...`:canCashout?'CASH OUT':slot.status==='queued'?(phase==='waiting'?'CANCEL':'BET LOCKED'):phase==='waiting'?'BET':'WAIT FOR NEXT ROUND'}</span>
          {slot.status!=='queued' && <small>{canCashout?liveReturn.toLocaleString('en-US',{maximumFractionDigits:2}):slot.amount.toLocaleString('en-US',{maximumFractionDigits:2})} BDT</small>}
        </button>
      </div>
      {auto && <div className="auto-settings">
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoBet} onChange={e=>onAutoBetChange(slot.id,e.target.checked)}/><span>Auto bet</span></label>
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoCashOut} disabled={locked} onChange={e=>onAutoCashOutChange(slot.id,e.target.checked)}/><span className="auto-toggle-label">Auto Cash Out</span><input className="auto-cashout-value" type="number" inputMode="decimal" min="1.01" max="1000000" step="0.01" aria-label="Auto cash out multiplier" disabled={locked} value={autoCashOutDraft} onChange={e=>setAutoCashOutDraft(e.target.value.replace(/[^0-9.]/g,''))} onBlur={()=>{const n=Number(autoCashOutDraft);const next=Number.isFinite(n)?Math.min(1000000,Math.max(1.01,Math.round(n*100)/100)):slot.autoCashOutAt;onAutoCashOutAtChange(slot.id,next);setAutoCashOutDraft(next.toFixed(2));}}/><button className="auto-cashout-clear" type="button" aria-label="Disable auto cash out" disabled={locked} onClick={()=>onAutoCashOutChange(slot.id,false)}>×</button></label>
        <small>{slot.autoBet?'AUTO BET ACTIVE · REPEATS EACH ROUND':'AUTO BET OFF'}{slot.autoCashOut?' · AUTO CASH OUT ACTIVE':''}</small>
      </div>}
    </section>
  );
}
