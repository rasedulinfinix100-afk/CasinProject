import { supabase } from './supabase';
import type { BetSlotState, RoundHistoryItem } from '../app/PlayGames/Aviator/Components/aviator.types';

export type AviatorGameCacheSnapshot = {
  balance: number | null;
  history: RoundHistoryItem[];
  myBets: any[];
  slots: BetSlotState[];
  currentRoundId: string | null;
  roundNo: number;
  currentProof: any;
  lastProof: any;
  savedAt: number;
};

const snapshots = new Map<string, AviatorGameCacheSnapshot>();
let observedAuthUser: string | null | undefined;

supabase.auth.onAuthStateChange((_event, session) => {
  const nextUser = session?.user.id ?? null;
  if (observedAuthUser !== undefined && observedAuthUser !== nextUser) {
    if (observedAuthUser) snapshots.delete(`user:${observedAuthUser}`);
    if (nextUser === null) snapshots.clear();
  }
  observedAuthUser = nextUser;
});
const cacheKey = (userId: string | null) => userId ? `user:${userId}` : 'guest';

export function readAviatorGameCache(userId: string | null): AviatorGameCacheSnapshot | null {
  const snapshot = snapshots.get(cacheKey(userId));
  if (!snapshot) return null;
  return {
    ...snapshot,
    history: snapshot.history.map(item => ({ ...item })),
    myBets: snapshot.myBets.map(item => ({ ...item })),
    slots: snapshot.slots.map(slot => ({ ...slot })),
  };
}

export function writeAviatorGameCache(userId: string | null, snapshot: Omit<AviatorGameCacheSnapshot, 'savedAt'>) {
  snapshots.set(cacheKey(userId), {
    ...snapshot,
    history: snapshot.history.map(item => ({ ...item })),
    myBets: snapshot.myBets.map(item => ({ ...item })),
    slots: snapshot.slots.map(slot => ({ ...slot })),
    savedAt: Date.now(),
  });
}

export function clearAviatorGameCache(userId: string | null) {
  snapshots.delete(cacheKey(userId));
}
