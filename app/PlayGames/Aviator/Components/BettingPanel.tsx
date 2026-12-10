'use client';

import BetSlot from './BetSlot';
import type { BetSlotState, RoundPhase } from './aviator.types';

type Props = { slots: BetSlotState[]; phase: RoundPhase; multiplier: number; onAmountChange:(id:1|2,amount:number)=>void; onBet:(id:1|2)=>void; onCashout:(id:1|2)=>void; onCancel:(id:1|2)=>void };
export default function BettingPanel({ slots, phase, multiplier, onAmountChange, onBet, onCashout, onCancel }: Props) {
  return <div className="betting-panel">{slots.map(slot=><BetSlot key={slot.id} slot={slot} phase={phase} multiplier={multiplier} onAmountChange={onAmountChange} onBet={onBet} onCashout={onCashout} onCancel={onCancel}/>)}</div>;
}
