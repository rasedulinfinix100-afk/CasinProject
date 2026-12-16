'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAccountState } from '../lib/useAccountState';
import { useLanguage } from './LanguageProvider';

export default function SiteHeader() {
  const account = useAccountState();
  const [mounted, setMounted] = useState(false);
  const {t}=useLanguage();
  const [unread, setUnread] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);

  useEffect(() => {
    setMounted(true);
    document.body.classList.add('has-fixed-player-header');
    return () => document.body.classList.remove('has-fixed-player-header');
  }, []);

  useEffect(() => {
    if (!account.userId) { setUnread(0); setBalance(null); setBalanceLoading(false); return; }
    setBalance(null);
    setBalanceLoading(true);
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
      if (active && !error && data && typeof data.balance !== 'undefined' && Number.isFinite(Number(data.balance))) {
        setBalance(Number(data.balance));
        setBalanceLoading(false);
      }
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

  if (!mounted) return null;

  return createPortal(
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
            {balanceLoading || balance === null ? (
              <span className="balance-skeleton" role="status" aria-label="Loading balance">
                <i /><i /><i />
              </span>
            ) : (
              <strong className="balance-value">
                <svg className="balance-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M14.8 8.5c-.6-.6-1.5-.9-2.7-.9-1.6 0-2.7.8-2.7 2s1 1.8 2.7 2.2 2.7 1 2.7 2.2-1.1 2.1-2.8 2.1c-1.2 0-2.2-.4-2.9-1.1M12 6.3v11.4" />
                </svg>
                <span>৳{balance.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </strong>
            )}
          </div>
        ) : !account.loading ? (
          <Link className="button button-primary button-small" href="/User/Account/signup/">{t('Sign up')}</Link>
        ) : <span className="header-loading" aria-hidden="true"/>}
      </div>
      <style jsx global>{`
        body.has-fixed-player-header { padding-top: calc(68px + env(safe-area-inset-top)); }
        .site-header {
          position: fixed !important; z-index: 10000; top: 0 !important; left: 0; right: 0;
          width: 100%; min-height: calc(68px + env(safe-area-inset-top));
          box-sizing: border-box; padding: calc(9px + env(safe-area-inset-top)) 14px 9px;
          display: flex; align-items: center; justify-content: space-between;
          border: 1px solid rgba(255,35,70,.72) !important; border-top: 0 !important;
          border-radius: 0 0 23px 23px;
          background: linear-gradient(180deg,rgba(22,7,13,.98),rgba(7,5,9,.99)) !important;
          color: #fff !important;
          box-shadow: 0 5px 22px rgba(255,0,42,.2), inset 0 -1px 0 rgba(255,255,255,.05);
          backdrop-filter: blur(15px); -webkit-backdrop-filter: blur(15px);
        }
        .site-header .brand,.site-header .brand > span:last-child { color:#fff !important; }
        .site-header .brand-mark {
          background: radial-gradient(circle at 35% 25%,#ff536e,#a90028 70%) !important;
          color:#fff !important; border:1px solid rgba(255,35,70,.72) !important;
          box-shadow:0 0 12px rgba(255,0,42,.25) !important;
        }
        .site-header .brand-dot { color:#ff4768 !important; }
        .site-header .balance-label { color:rgba(255,255,255,.72) !important; }
        .site-header .header-balance strong { color:#fff !important; }
        .site-header .balance-value { display:flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap; }
        .site-header .balance-icon { width:14px;height:14px;flex:0 0 14px;fill:none;stroke:#ff4768;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round; }
        .site-header .balance-skeleton { display:flex;align-items:center;justify-content:flex-end;gap:4px;height:22px;min-width:82px; }
        .site-header .balance-skeleton i { display:block;width:13px;height:13px;border-radius:50%;background:linear-gradient(90deg,rgba(255,255,255,.08),rgba(255,255,255,.32),rgba(255,255,255,.08));background-size:200% 100%;animation:balanceShimmer 1.15s ease-in-out infinite; }
        .site-header .balance-skeleton i:nth-child(2){width:27px;height:10px;border-radius:5px;animation-delay:.12s}
        .site-header .balance-skeleton i:nth-child(3){width:18px;height:10px;border-radius:5px;animation-delay:.24s}
        @keyframes balanceShimmer { 0%{background-position:100% 0;opacity:.55} 100%{background-position:-100% 0;opacity:1} }
        @media(prefers-reduced-motion:reduce){.site-header .balance-skeleton i{animation:none;background:rgba(255,255,255,.18)}}
        .site-header .header-balance {
          border:1px solid rgba(255,35,70,.72); border-radius:18px;
          background:rgba(7,5,9,.72); padding:6px 10px;
        }
        .site-header .notification-button {
          background:rgba(7,5,9,.72) !important; color:#fff !important;
          border:1px solid rgba(255,35,70,.72) !important;
        }
        .site-header .notification-dot { background:#ff1744 !important; border:1px solid #fff; }
        .site-header .button-primary {
          background:linear-gradient(180deg,#ff3458,#b90032) !important;
          border:1px solid rgba(255,100,125,.8) !important; color:#fff !important;
          box-shadow:0 0 12px rgba(255,0,42,.2) !important;
        }
        .site-header :is(.notification-button,.button-small):focus-visible {
          outline:2px solid #ff4768 !important; outline-offset:3px;
        }
        @media(max-width:390px) {
          .site-header { gap:8px; padding-left:11px; padding-right:11px; }
          .site-header .header-left { gap:8px; }
          .site-header .brand { font-size:14px; letter-spacing:1px; }
          .site-header .brand-mark { width:28px; height:28px; }
          .site-header .header-balance strong { font-size:14px; }
        }
      `}</style>
    </header>,
    document.body
  );
}
