'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAccountState } from '../lib/useAccountState';

export default function SiteHeader() {
  const account = useAccountState();
  const [notificationsOpen, setNotificationsOpen] = useState(false);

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
              <span className="notification-dot"/>
            </button>
            {notificationsOpen && <div className="notification-popover" role="status">No new notifications</div>}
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
