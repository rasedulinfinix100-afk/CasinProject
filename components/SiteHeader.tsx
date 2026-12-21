'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAccountState } from '../lib/useAccountState';
import { useLanguage } from './LanguageProvider';
import { clearHeaderBalance, readHeaderBalance, writeHeaderBalance } from '../lib/headerBalanceCache';

export default function SiteHeader() {
  const account = useAccountState();
  const [mounted, setMounted] = useState(false);
  const {t,language,setLanguage}=useLanguage();
  const [menuOpen,setMenuOpen]=useState(false);
  const [languageOpen,setLanguageOpen]=useState(false);
  const [unread, setUnread] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const previousBalanceUser = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
    document.body.classList.add('has-fixed-player-header');
    return () => document.body.classList.remove('has-fixed-player-header');
  }, []);

  useEffect(() => {
    if (!account.userId) {
      if (previousBalanceUser.current) clearHeaderBalance(previousBalanceUser.current);
      previousBalanceUser.current = null;
      setUnread(0); setBalance(null); setBalanceLoading(false); return;
    }
    if (previousBalanceUser.current && previousBalanceUser.current !== account.userId) {
      clearHeaderBalance(previousBalanceUser.current);
    }
    previousBalanceUser.current = account.userId;
    const cachedBalance = readHeaderBalance(account.userId);
    setBalance(cachedBalance);
    setBalanceLoading(cachedBalance === null);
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
        const nextBalance = Number(data.balance);
        setBalance(nextBalance);
        writeHeaderBalance(account.userId as string, nextBalance);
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
        <div className="header-brand-group">
          <div className="header-menu-wrap">
            <button type="button" className="header-menu-trigger" aria-label={t("Open menu")} aria-expanded={menuOpen} aria-controls="header-menu-panel" onClick={()=>{setMenuOpen(value=>!value);setLanguageOpen(false);}}>
              <span/><span/><span/>
            </button>
            {menuOpen&&(
              <div className="header-menu-panel" id="header-menu-panel">
                <button type="button" className="header-menu-item" onClick={()=>setLanguageOpen(false)}>{t("Live Chat")}</button>
                <button type="button" className="header-menu-item" onClick={()=>setLanguageOpen(false)}>{t("App")}</button>
                <button type="button" className="header-menu-item" aria-expanded={languageOpen} onClick={()=>setLanguageOpen(value=>!value)}>{t('Language')}<span className="header-menu-chevron">{languageOpen?'−':'+'}</span></button>
                {languageOpen&&(
                  <div className="header-language-options" role="group" aria-label={t('Language')}>
                    <button type="button" className={language==='en'?'active':''} aria-pressed={language==='en'} onClick={()=>{setLanguage('en');setMenuOpen(false);setLanguageOpen(false);}}>English {language==='en'?'✓':''}</button>
                    <button type="button" className={language==='bn'?'active':''} aria-pressed={language==='bn'} onClick={()=>{setLanguage('bn');setMenuOpen(false);setLanguageOpen(false);}}>বাংলা {language==='bn'?'✓':''}</button>
                  </div>
                )}
              </div>
            )}
          </div>
          <Link className="brand" href="/">
            <span>CASINO<span className="brand-dot">.</span></span>
          </Link>
        </div>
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
            {balanceLoading || balance === null ? (
              <span className="balance-skeleton" role="status" aria-label="Loading balance">
                <i /><i /><i />
              </span>
            ) : (
              <strong className="balance-value">
                <span className="balance-icon" aria-hidden="true">৳</span>
                <span>{balance.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </strong>
            )}
          </div>
        ) : !account.loading ? (
          <Link className="button button-primary button-small" href="/User/Account/signup/">{t('Sign up')}</Link>
        ) : <span className="header-loading" aria-hidden="true"/>}
      </div>
      <style jsx global>{`
        body.has-fixed-player-header { padding-top: calc(56px + env(safe-area-inset-top)); }
        .site-header {
          position: fixed !important; z-index: 10000; top: 0 !important; left: 0; right: 0;
          width: 100%; min-height: calc(56px + env(safe-area-inset-top));
          box-sizing: border-box; padding: calc(5px + env(safe-area-inset-top)) 12px 5px;
          display: flex; align-items: center; justify-content: space-between;
          border: 1px solid rgba(255,35,70,.72) !important; border-top: 0 !important;
          border-radius: 0 !important;
          background: linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%) !important;
          color: #fff !important;
          box-shadow: 0 5px 22px rgba(255,0,42,.28), inset 0 -1px 0 rgba(255,255,255,.2);
          backdrop-filter: blur(15px); -webkit-backdrop-filter: blur(15px);
        }
        .site-header .header-brand-group { display:flex;align-items:center;gap:9px;min-width:0; }
        .site-header .header-menu-wrap { position:relative;flex:0 0 auto; }
        .site-header .header-menu-trigger { width:32px;height:32px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0;border:1px solid rgba(255,255,255,.35);border-radius:9px;background:rgba(7,5,9,.22);color:#fff;cursor:pointer; }
        .site-header .header-menu-trigger span { display:block;width:15px;height:2px;border-radius:2px;background:currentColor; }
        .site-header .header-menu-panel { position:absolute;top:calc(100% + 10px);left:0;z-index:10002;width:190px;padding:7px;border:1px solid rgba(255,255,255,.2);border-radius:12px;background:#171018;box-shadow:0 12px 30px rgba(0,0,0,.35); }
        .site-header .header-menu-item { width:100%;display:flex;align-items:center;justify-content:space-between;padding:11px 10px;border:0;border-radius:8px;background:transparent;color:#fff;text-align:left;font:inherit;font-size:13px;cursor:pointer; }
        .site-header .header-menu-item:active,.site-header .header-menu-item:hover { background:rgba(255,255,255,.09); }
        .site-header .header-menu-chevron { color:#ff6b83;font-size:17px;line-height:1; }
        .site-header .header-language-options { display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:7px 4px 3px; }
        .site-header .header-language-options button { min-height:34px;border:1px solid rgba(255,255,255,.18);border-radius:7px;background:rgba(255,255,255,.06);color:#fff;font:inherit;font-size:12px;cursor:pointer; }
        .site-header .header-language-options button.active { border-color:#ff536d;background:rgba(255,83,109,.2); }
        .site-header .brand,.site-header .brand > span:last-child { color:#fff !important; }
        .site-header .brand-mark {
          background: radial-gradient(circle at 35% 25%,#ff536e,#a90028 70%) !important;
          color:#fff !important; border:1px solid rgba(255,35,70,.72) !important;
          box-shadow:0 0 12px rgba(255,0,42,.25) !important;
        }
        .site-header .brand-dot { color:#ff4768 !important; }
        .site-header .balance-label { color:rgba(255,255,255,.72) !important; }
        .site-header .header-balance .balance-value,
        .site-header .header-balance .balance-value > span:not(.balance-icon) { color:#fff !important; }
        .site-header .balance-value { display:flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap; }
        .site-header .balance-icon { display:inline-flex;align-items:center;justify-content:center;width:auto;height:auto;flex:0 0 auto;color:#ff315b !important;font-size:16px;line-height:1;font-weight:800;fill:currentColor;stroke:none; }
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
        html[data-theme-scope="player"] body .site-header .header-right > a.button.button-primary.button-small {
          background:linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%) !important;
          background-color:#F32950 !important;
          border-color:rgba(255,100,125,.8) !important;
          color:#fff !important;
          box-shadow:0 0 12px rgba(255,0,42,.2) !important;
        }
        .site-header .header-right > .button.button-primary {
          background:linear-gradient(112deg,#FF536D 0%,#F32950 48%,#B90032 100%) !important;
          background-color:#F32950 !important;
          border:1px solid rgba(255,100,125,.8) !important; color:#fff !important;
          box-shadow:0 0 12px rgba(255,0,42,.2) !important;
        }
        .site-header :is(.notification-button,.button-small):focus-visible {
          outline:2px solid #ff4768 !important; outline-offset:3px;
        }
        @media(max-width:390px) {
          .site-header { gap:8px; padding-left:11px; padding-right:11px; }
          .site-header .header-left { gap:8px; }
          .site-header .header-menu-trigger { width:29px;height:29px; }
          .site-header .header-brand-group { gap:7px; }
          .site-header .brand { font-size:14px; letter-spacing:1px; }
          .site-header .brand-mark { width:26px; height:26px; }
          .site-header .header-balance strong { font-size:14px; }
        }
      `}</style>
    </header>,
    document.body
  );
}
