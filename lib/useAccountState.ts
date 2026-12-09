'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export type AccountState = {
  loading: boolean;
  userId: string | null;
  gameId: string | null;
  phone: string | null;
};

const EMPTY: AccountState = { loading: true, userId: null, gameId: null, phone: null };
const AccountStateContext = createContext<AccountState>(EMPTY);

export function AccountStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(EMPTY);
  const requestedUser = useRef<string | null | undefined>(undefined);
  const requestVersion = useRef(0);

  useEffect(() => {
    let active = true;

    const load = async (userId: string | null) => {
      if (requestedUser.current === userId) return;
      requestedUser.current = userId;
      const version = ++requestVersion.current;

      if (!userId) {
        if (active) setState({ loading: false, userId: null, gameId: null, phone: null });
        return;
      }

      setState(previous => previous.userId === userId
        ? { ...previous, loading: true }
        : { loading: true, userId, gameId: null, phone: null });

      const { data, error } = await supabase
        .from('profiles')
        .select('game_id, phone')
        .eq('id', userId)
        .maybeSingle();

      if (!active || version !== requestVersion.current) return;
      setState({
        loading: false,
        userId,
        gameId: error ? null : data?.game_id ?? null,
        phone: error ? null : data?.phone ?? null,
      });
    };

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void load(session?.user.id ?? null);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!error) void load(data.session?.user.id ?? null);
      else if (active) setState({ loading: false, userId: null, gameId: null, phone: null });
    });

    return () => {
      active = false;
      requestVersion.current += 1;
      listener.subscription.unsubscribe();
    };
  }, []);

  return <AccountStateContext.Provider value={state}>{children}</AccountStateContext.Provider>;
}

export function useAccountState(): AccountState {
  return useContext(AccountStateContext);
}
