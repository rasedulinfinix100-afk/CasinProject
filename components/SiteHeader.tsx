'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAccountState } from '../lib/useAccountState';
import { useLanguage } from './LanguageProvider';

export default function SiteHeader() {
  const account = useAccountState();
  const {t}=useLanguage();
  const [unread, setUnread] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!account.userId) { setUnread(0); setBalance(null); return; }
    let active = true;
    let refreshInFlight = false;
    const refresh = async () => {
      if (refreshInFlight || document.visibilityState !== 'visible') return;
      refreshInFlight = true;
      try {
        await Promise.all([loadUnread(), loadWallet()]);
      } finally {
        refreshInFlight = false;
      }
    };
    const loadUnread = async () => {
      const { data, error } = await supabase.functions.invoke('notification-api', { body: { action: 'unread_count' } });
      if (active && !error) setUnread(Number(data?.unread_count || 0));
    };
    const loadWallet = async () => {
      const { data, error } = await supabase.functions.invoke('withdrawal-api', { body: { action: 'history' } });
      if (active && !error && data && typeof data.balance !== 'undefined') setBalance(Number(data.balance));
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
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
            <span className="balance-label">{t('BALANCE')}</span>
            <strong>{balance === null ? '৳—' : `৳${balance.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong>
          </div>
        ) : !account.loading ? (
          <Link className="button button-primary button-small" href="/User/Account/signup/">{t('Sign up')}</Link>
        ) : <span className="header-loading" aria-hidden="true"/>}
      </div>
    </header>
  );
}

      <style jsx global>{`
        html[data-theme-scope="player"] .site-header {
          background: rgba(8, 13, 24, .96) !important;
          border-bottom: 1px solid #29364B !important;
          color: #F5F7FC !important;
        }
        html[data-theme-scope="player"] .site-header .brand,
        html[data-theme-scope="player"] .site-header .brand > span:last-child {
          color: #F5F7FC !important;
        }
        html[data-theme-scope="player"] .site-header .brand-mark {
          background: #3563EB !important;
          color: #F5F7FC !important;
          border: 1px solid #64748B;
          box-shadow: none !important;
        }
        html[data-theme-scope="player"] .site-header .brand-dot {
          color: #F5F7FC !important;
        }
        html[data-theme-scope="player"] .site-header .balance-label {
          color: #AAB5C7 !important;
        }
        html[data-theme-scope="player"] .site-header .header-balance strong {
          color: #F5F7FC !important;
        }
        html[data-theme-scope="player"] .site-header .notification-button {
          background: #151F31 !important;
          color: #F5F7FC !important;
          border: 1px solid #29364B !important;
        }
        html[data-theme-scope="player"] .site-header .notification-dot {
          background: #3563EB !important;
          border: 1px solid #F5F7FC;
        }
        html[data-theme-scope="player"] .site-header .button-primary {
          background: #3563EB !important;
          border-color: #3563EB !important;
          color: #F5F7FC !important;
          box-shadow: none !important;
        }
        html[data-theme-scope="player"] .site-header :is(.notification-button, .button-small):focus-visible {
          outline: 2px solid #64748B !important;
          outline-offset: 3px;
        }
        @media (max-width: 360px) {
          html[data-theme-scope="player"] .site-header { gap: 8px; padding-left: 11px; padding-right: 11px; }
          html[data-theme-scope="player"] .site-header .header-left { gap: 8px; }
          html[data-theme-scope="player"] .site-header .brand { font-size: 14px; letter-spacing: 1px; }
          html[data-theme-scope="player"] .site-header .brand-mark { width: 28px; height: 28px; }
          html[data-theme-scope="player"] .site-header .header-balance strong { font-size: 14px; }
        }
      `}</style>
