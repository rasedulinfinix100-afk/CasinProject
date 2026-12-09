'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import { useAccountState } from '../lib/useAccountState';

export default function SiteHeader() {
  const account = useAccountState();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  useEffect(() => { if (!account.userId) return; let active=true; const load=async()=>{const {data,error}=await supabase.functions.invoke('notification-api',{body:{action:'unread_count'}});if(active&&!error)setUnread(Number(data?.unread_count||0));}; void load(); const timer=window.setInterval(load,45000); return()=>{active=false;window.clearInterval(timer);}; },[account.userId]);

  return (
    <header className="site-header">
      <div className="header-left">
        <Link className="brand" href="/">
          <span className="brand-mark">C</span>
          <span>CASINO<span className="brand-dot">.</span></span>
        </Link>
        {!account.loading && account.userId && (
          <div className="header-notification-wrap">
            <button className="notification-button" type="button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
              {unread>0&&<span className="notification-dot">{unread>99?'99+':unread}</span>}
            </button>
            {notificationsOpen && <div className="notification-popover" role="status"><Link href="/Notification/">View notifications ({unread} unread)</Link></div>}
          </div>
        )}
      </div>
      <div className="header-right">
        {!account.loading && account.userId ? (
          <div className="header-balance" aria-label="Account balance">
            <span className="balance-label">BALANCE</span>
            <strong>৳—</strong>
          </div>
        ) : !account.loading ? (
          <Link className="button button-primary button-small" href="/User/Account/signup/">Sign up</Link>
        ) : <span className="header-loading" aria-hidden="true"/>}
      </div>
    </header>
  );
}
