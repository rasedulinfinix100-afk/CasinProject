'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAccountState } from '../lib/useAccountState';

export default function SiteHeader() {
  const account = useAccountState();
  const [unread, setUnread] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);

  const loadBalance = useCallback(async () => {
    if (!account.userId) { setBalance(null); return; }
    const { data, error } = await supabase.functions.invoke('withdrawal-api', {
      body: { action: 'history' },
    });
    if (!error && data && typeof data.balance !== 'undefined') {
      setBalance(Number(data.balance));
    }
  }, [account.userId]);

  useEffect(() => {
    if (!account.userId) { setUnread(0); setBalance(null); return; }
    let active = true;
    const loadUnread = async () => {
      const { data, error } = await supabase.functions.invoke('notification-api', { body: { action: 'unread_count' } });
      if (active && !error) setUnread(Number(data?.unread_count || 0));
    };
    const loadWallet = async () => {
      const { data, error } = await supabase.functions.invoke('withdrawal-api', { body: { action: 'history' } });
      if (active && !error && data && typeof data.balance !== 'undefined') setBalance(Number(data.balance));
    };
    void loadUnread();
    void loadWallet();
    const timer = window.setInterval(() => { void loadUnread(); void loadWallet(); }, 30000);
    const refreshOnFocus = () => { if (document.visibilityState === 'visible') { void loadWallet(); void loadUnread(); } };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [account.userId]);

  return (
    <header className="site-header">
      <div className="header-left">
        <Link className="brand" href="/">
          <span className="brand-mark">C</span>
          <span>CASINO<span className="brand-dot">.</span></span>
        </Link>
        {!account.loading && account.userId && (
          <div className="header-notification-wrap">
            <Link className="notification-button" href="/Notification/" aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
              {unread > 0 && <span className="notification-dot">{unread > 99 ? '99+' : unread}</span>}
            </Link>
          </div>
        )}
      </div>
      <div className="header-right">
        {!account.loading && account.userId ? (
          <div className="header-balance" aria-label="Account balance">
            <span className="balance-label">BALANCE</span>
            <strong>{balance === null ? '৳—' : `৳${balance.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong>
          </div>
        ) : !account.loading ? (
          <Link className="button button-primary button-small" href="/User/Account/signup/">Sign up</Link>
        ) : <span className="header-loading" aria-hidden="true"/>}
      </div>
    </header>
  );
}
