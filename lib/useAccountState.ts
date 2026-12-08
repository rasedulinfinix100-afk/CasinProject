'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type AccountState = {
  loading: boolean;
  userId: string | null;
  gameId: string | null;
  phone: string | null;
};

export function useAccountState(): AccountState {
  const [state, setState] = useState<AccountState>({ loading: true, userId: null, gameId: null, phone: null });

  useEffect(() => {
    let active = true;
    const load = async (userId: string | null) => {
      if (!userId) {
        if (active) setState({ loading: false, userId: null, gameId: null, phone: null });
        return;
      }
      const { data } = await supabase.from('profiles').select('game_id, phone').eq('id', userId).maybeSingle();
      if (active) setState({ loading: false, userId, gameId: data?.game_id ?? null, phone: data?.phone ?? null });
    };

    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void load(session?.user.id ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return state;
}
