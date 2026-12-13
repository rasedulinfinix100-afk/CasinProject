export type RoundPhase = 'waiting' | 'flying' | 'crashed';
export type SlotStatus = 'ready' | 'queued' | 'active' | 'cashed' | 'lost';

export type BetSlotState = {
  id: 1 | 2 | 3;
  amount: number;
  status: SlotStatus;
  cashoutAt: number | null;
  payout: number;
  autoBet: boolean;
  autoCashOut: boolean;
  autoCashOutAt: number;
};

export type RoundHistoryItem = {
  id: number | string;
  multiplier: number;
};
