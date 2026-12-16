'use client';

import { supabase } from './supabase';

const GAMING_URL = process.env.NEXT_PUBLIC_GAMING_SUPABASE_URL || 'https://tvmzoquucfxtqddmftid.supabase.co';
const GAMING_ANON_KEY = process.env.NEXT_PUBLIC_GAMING_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR2bXpvcXV1Y2Z4dHFkZG1mdGlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4Nzk2NjksImV4cCI6MjExMjQ1NTY2OX0.ttJz_XGiJnywiHVAblgR473759vzis0AECQPKyEQMIU';

export type BetHistoryGame = 'all' | 'aviator' | 'aviator_studio' | 'jackpot_a';
export type BetHistoryRecord = {
  id: string;
  game_key: Exclude<BetHistoryGame, 'all'>;
  game_name: string;
  created_at: string;
  bet_amount_bdt: number;
  status: string;
  multiplier: number | null;
  payout_bdt: number;
  round_no: number | null;
  slot_no: number | null;
  result_label: string | null;
};
export type BetHistoryPage = { bets: BetHistoryRecord[]; next_cursor: string | null; has_more: boolean; page_size: number };

export async function fetchBetHistory(game: BetHistoryGame, cursor: string | null): Promise<BetHistoryPage> {
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) throw new Error('Please sign in to view your bet history.');
  const response = await fetch(GAMING_URL + '/functions/v1/user-bet-history', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: GAMING_ANON_KEY,
      Authorization: 'Bearer ' + token,
    },
    cache: 'no-store',
    body: JSON.stringify({ game, cursor }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || 'Bet history could not be loaded.');
  return result as BetHistoryPage;
}
