export type LimboBet = {
  id: string;
  client_request_id: string;
  stake_bdt: number;
  target_multiplier: number;
  result_multiplier: number | null;
  is_win: boolean | null;
  payout_bdt: number;
  profit_bdt: number;
  status: string;
  client_seed: string | null;
  server_seed_hash: string | null;
  server_seed: string | null;
  nonce: number | null;
  proof_algorithm: string | null;
  created_at: string;
  settled_at: string | null;
};
export type LimboApiResponse = {
  balance?: number | null;
  currency?: string;
  bets?: LimboBet[];
  bet?: LimboBet;
  pending?: boolean;
  recovery_pending?: boolean;
  recovered_bet?: LimboBet | null;
  error?: string;
  pending_request_id?: string | null;
};
