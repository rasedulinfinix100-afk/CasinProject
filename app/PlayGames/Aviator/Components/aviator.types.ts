export type RoundPhase = 'waiting' | 'flying' | 'crashed';
export type SlotStatus = 'ready' | 'queued' | 'active' | 'cashed' | 'lost';

export type BetSlotState = {
  id: 1 | 2;
  amount: number;
  status: SlotStatus;
  cashoutAt: number | null;
  payout: number;
};

export type RoundHistoryItem = {
  id: number;
  multiplier: number;
};
