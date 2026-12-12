'use client';

import BetSlot from './BetSlot';
import type { BetSlotState, RoundPhase } from './aviator.types';

type Props = { slots: BetSlotState[]; phase: RoundPhase; pendingActions: Record<1|2,'bet'|'cancel'|'cashout'|null>; nextRoundQueued:Record<1|2,boolean>; multiplier: number; onAmountChange:(id:1|2,amount:number)=>void; onBet:(id:1|2)=>void; onCashout:(id:1|2)=>void; onCancel:(id:1|2)=>void; onAutoBetChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutChange:(id:1|2,enabled:boolean)=>void; onAutoCashOutAtChange:(id:1|2,value:number)=>void };
export default function BettingPanel({ slots, phase, multiplier, pendingActions, nextRoundQueued, onAmountChange, onBet, onCashout, onCancel, onAutoBetChange, onAutoCashOutChange, onAutoCashOutAtChange }: Props) {
  return <div className="betting-panel">{slots.map(slot=><BetSlot key={slot.id} slot={slot} phase={phase} multiplier={multiplier} pendingAction={pendingActions[slot.id]} nextRoundQueued={nextRoundQueued[slot.id]} onAmountChange={onAmountChange} onBet={onBet} onCashout={onCashout} onCancel={onCancel} onAutoBetChange={onAutoBetChange} onAutoCashOutChange={onAutoCashOutChange} onAutoCashOutAtChange={onAutoCashOutAtChange}/>)}</div>;
}
