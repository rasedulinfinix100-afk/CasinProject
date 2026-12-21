export type RoundPhase = 'BETTING_OPEN' | 'RUNNING' | 'CRASHED' | 'SETTLED' | string;
export type SkyRound = { id:string; round_no:number; phase:RoundPhase; betting_opens_at:string; betting_closes_at:string; started_at:string|null; crashed_at:string|null; settled_at:string|null; server_seed_hash:string; crash_multiplier:number|null; client_seed?:string|null; server_seed?:string|null };
export type SkyBet = { id:string; round_id:string; round_no:number; slot_no:1|2; stake_bdt:number; status:string; auto_cashout_multiplier:number|null; cashout_multiplier:number|null; payout_bdt:number; created_at:string; settled_at?:string|null };
export type SkyState = { availability:string; reason?:string|null; balance:number; round:SkyRound|null; live_multiplier:number; bets:SkyBet[]; history:{round_no:number;phase:string;crash_multiplier:number}[]; config:Record<string,any> };
export type AutoSettings = { enabled:boolean; autoCashout:number };
