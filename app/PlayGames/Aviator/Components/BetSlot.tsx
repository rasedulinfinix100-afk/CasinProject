'use client';

import { useState } from 'react';
import type { BetSlotState, RoundPhase } from './aviator.types';

type Props = { slot: BetSlotState; phase: RoundPhase; pendingAction: 'bet'|'cancel'|'cashout'|null; multiplier: number; onAmountChange: (id: 1|2, amount: number) => void; onBet: (id: 1|2) => void; onCashout: (id: 1|2) => void; onCancel: (id: 1|2) => void; onAutoBetChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutAtChange:(id:1|2,value:number)=>void };
export default function BetSlot({ slot, phase, multiplier, pendingAction, onAmountChange, onBet, onCashout, onCancel, onAutoBetChange, onAutoCashOutChange, onAutoCashOutAtChange }: Props) {
  const [auto, setAuto] = useState(false);
  const liveReturn = slot.status === 'active' ? slot.amount * multiplier : slot.payout;
  const locked = slot.status === 'active' || slot.status === 'queued';
  const canCashout = slot.status === 'active' || (slot.status === 'queued' && phase === 'flying');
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
            <div><small>BET AMOUNT</small><strong>{slot.amount.toLocaleString('en-US')} <span>BDT</span></strong></div>
            <button type="button" aria-label="Increase stake" onClick={()=>onAmountChange(slot.id,slot.amount+1)} disabled={locked}>＋</button>
          </div>
          <div className="slot-presets">{[1,5,10,100].map(v=><button key={v} type="button" disabled={locked} onClick={()=>onAmountChange(slot.id,v)}>{v.toLocaleString('en-US')}</button>)}</div>
          {slot.status==='queued' && <small className="slot-state">Waiting for next round</small>}
          {slot.status==='cashed' && <small className="slot-state slot-win">Cashed out · {slot.cashoutAt?.toFixed(2)}x</small>}
          {slot.status==='lost' && <small className="slot-state slot-loss">Round lost</small>}
        </div>
        <button
          className={`slot-action ${pendingAction?'is-processing ':''}${canCashout?'action-cashout':slot.status==='queued'&&phase==='waiting'?'action-cancel':'action-bet'}`}
          type="button"
          aria-label={pendingAction?pendingAction+' request pending for bet '+slot.id:canCashout? 'Cash out bet '+slot.id : slot.status==='queued'&&phase==='waiting'?'Cancel queued bet '+slot.id:slot.status==='queued'?'Bet locked for current round':phase==='waiting'?'Place bet '+slot.id:'Wait for next round'}
          onClick={()=>canCashout?onCashout(slot.id):slot.status==='queued'?onCancel(slot.id):onBet(slot.id)}
          disabled={Boolean(pendingAction)|| (canCashout?false:slot.status==='queued'?phase!=='waiting':phase!=='waiting')}
        >
          <span>{pendingAction==='bet'?(phase==='waiting'?'CANCEL':'CONFIRMING...'):pendingAction==='cancel'?'CANCELING...':pendingAction==='cashout'?'CASHING OUT...':canCashout?'CASH OUT':slot.status==='queued'?(phase==='waiting'?'CANCEL':'BET LOCKED'):phase==='waiting'?'BET':'WAIT FOR NEXT ROUND'}</span>
          {slot.status!=='queued' && <small>{canCashout?liveReturn.toLocaleString('en-US',{maximumFractionDigits:2}):slot.amount.toLocaleString('en-US',{maximumFractionDigits:2})} BDT</small>}
        </button>
        <small className="slot-action-hint">
          {pendingAction==='bet'?'Bet request sent · awaiting server approval':pendingAction==='cancel'?'Cancellation sent · awaiting confirmed refund':pendingAction==='cashout'?'Cash-out sent · awaiting confirmed payout':canCashout?'Tap to collect your live payout':slot.status==='queued'?(phase==='waiting'?'Queued for this round · cancel before betting closes':'Betting is closed · this bet is locked') :phase==='waiting'?'Select amount, then place this bet':'Betting closed · ready for next round'}
        </small>
      </div>
      {auto && <div className="auto-settings">
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoBet} onChange={e=>onAutoBetChange(slot.id,e.target.checked)}/><span>Auto bet</span></label>
        <label className="auto-toggle"><input type="checkbox" checked={slot.autoCashOut} onChange={e=>onAutoCashOutChange(slot.id,e.target.checked)}/><span className="auto-toggle-label">Auto Cash Out</span><input className="auto-cashout-value" type="number" inputMode="decimal" min="1.01" max="1000000" step="0.01" aria-label="Auto cash out multiplier" value={slot.autoCashOutAt.toFixed(2)} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=1.01&&n<=1000000)onAutoCashOutAtChange(slot.id,n);}}/><button className="auto-cashout-clear" type="button" aria-label="Disable auto cash out" onClick={()=>onAutoCashOutChange(slot.id,false)}>×</button></label>
        <small>{slot.autoBet?'AUTO BET ACTIVE · REPEATS EACH ROUND':'AUTO BET OFF'}{slot.autoCashOut?' · AUTO CASH OUT ACTIVE':''}</small>
      </div>}
    </section>
  );
}
