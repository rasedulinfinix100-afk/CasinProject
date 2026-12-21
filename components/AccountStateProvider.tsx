'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { clearPlayerRewardSummaryCache } from '../lib/playerRewardSummaryCache';
import { clearRewardPageSummaryCache } from '../lib/rewardPageSummaryCache';
import { clearAviatorGameCache } from '../lib/aviatorGameSessionCache';

export type AccountState = {
  loading: boolean;
  userId: string | null;
  gameId: string | null;
  phone: string | null;
  fullName: string | null;
};

const EMPTY: AccountState = { loading: true, userId: null, gameId: null, phone: null, fullName: null };
const ACCOUNT_CACHE_KEY = 'casino:account-cache:v1';
const AccountStateContext = createContext<AccountState>(EMPTY);

function readAccountCache(): AccountState | null {
  try {
    const raw = sessionStorage.getItem(ACCOUNT_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<AccountState>;
    if (typeof cached.userId !== 'string' || !cached.userId) return null;
    return {
      loading: false,
      userId: cached.userId,
      gameId: typeof cached.gameId === 'string' ? cached.gameId : null,
      phone: typeof cached.phone === 'string' ? cached.phone : null,
      fullName: typeof cached.fullName === 'string' ? cached.fullName : null,
    };
  } catch {
    return null;
  }
}

function writeAccountCache(account: AccountState) {
  if (!account.userId || account.loading) return;
  try {
    sessionStorage.setItem(ACCOUNT_CACHE_KEY, JSON.stringify({
      userId: account.userId,
      gameId: account.gameId,
      phone: account.phone,
      fullName: account.fullName,
    }));
  } catch {
    // The live account state remains usable when browser storage is unavailable.
  }
}

function clearAccountCache() {
  try { sessionStorage.removeItem(ACCOUNT_CACHE_KEY); } catch {}
  clearPlayerRewardSummaryCache();
  clearRewardPageSummaryCache();
}

export function AccountStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(EMPTY);
  const requestedUser = useRef<string | null | undefined>(undefined);
  const requestVersion = useRef(0);
  const previousAuthUser = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let cachedAccount = readAccountCache();
    // Restore the previous session's cached identity before awaiting Auth hydration.
    // The current Supabase session is still checked below; a missing/different user clears or replaces this cache.
    if (cachedAccount) setState(cachedAccount);

    const load = async (userId: string | null) => {
      if (previousAuthUser.current !== undefined && previousAuthUser.current !== userId && previousAuthUser.current) {
        clearAviatorGameCache(previousAuthUser.current);
      }
      previousAuthUser.current = userId;
      if (!userId) {
        if (requestedUser.current === null) return;
        requestedUser.current = null;
        requestVersion.current += 1;
        clearAccountCache();
        cachedAccount = null;
        if (active) setState({ loading: false, userId: null, gameId: null, phone: null, fullName: null });
        return;
      }

      if (cachedAccount?.userId === userId && typeof cachedAccount.fullName === 'string') {
        requestedUser.current = userId;
        if (active) setState(cachedAccount);
        return;
      }

      if (requestedUser.current === userId) return;
      requestedUser.current = userId;
      const version = ++requestVersion.current;
      clearAccountCache();
      if (active) setState({ loading: true, userId, gameId: null, phone: null, fullName: null });

      const { data, error } = await supabase
        .from('profiles')
        .select('game_id, phone, full_name')
        .eq('id', userId)
        .maybeSingle();

      if (!active || version !== requestVersion.current) return;
      const nextState: AccountState = {
        loading: false,
        userId,
        gameId: error ? null : data?.game_id ?? null,
        phone: error ? null : data?.phone ?? null,
        fullName: error ? null : data?.full_name ?? null,
      };
      setState(nextState);
      cachedAccount = nextState;
      writeAccountCache(nextState);
    };

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void load(session?.user.id ?? null);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error) {
        void load(data.session?.user.id ?? null);
      } else {
        requestedUser.current = null;
        clearAccountCache();
        setState({ loading: false, userId: null, gameId: null, phone: null, fullName: null });
      }
    });

    return () => {
      active = false;
      requestVersion.current += 1;
      listener.subscription.unsubscribe();
    };
  }, []);

  return <AccountStateContext.Provider value={state}>{children}</AccountStateContext.Provider>;
}

export function useSharedAccountState(): AccountState {
  return useContext(AccountStateContext);
}
