'use client';

import { useState } from 'react';
import DesignReplacementStudio from './DesignReplacementStudio';
import './DesignManagement.css';

const PLAYER_PAGES = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'login', label: 'Login', path: '/User/Account/login/' },
  { id: 'signup', label: 'Signup', path: '/User/Account/signup/' },
  { id: 'profile', label: 'Profile', path: '/User/Account/Profiles/' },
  { id: 'deposit', label: 'Deposit', path: '/User/Wallets/Deposit/' },
  { id: 'withdrawal', label: 'Withdrawal', path: '/User/Wallets/Withdrawal/' },
  { id: 'notification', label: 'Notification', path: '/Notification/' },
  { id: 'aviator', label: 'Aviator', path: '/PlayGames/Aviator/' },
  { id: 'aviator-studio', label: 'Aviator Studio', path: '/PlayGames/AviatorStudio/' },
  { id: 'skycrash-pro', label: 'SkyCrash Pro', path: '/PlayGames/SkyCrashPro/' },
  { id: 'limbo', label: 'Limbo', path: '/Original/PlayGames/Limo/' },
  { id: 'jackpot-a', label: 'Jackpot A', path: '/PlayGames/Lotteryjackpot/Jackpota/' },
];

export default function DesignManagement() {
  const [pageId, setPageId] = useState('home');
  const page = PLAYER_PAGES.find(item => item.id === pageId) ?? PLAYER_PAGES[0];

  return <section className="udms">
    <header className="udms-heading">
      <div>
        <span className="udms-eyebrow">AUTOMATED DESIGN WORKSPACE</span>
        <h2>Universal Design Replacement</h2>
        <p>Import a visual template, map existing interactive components, validate compatibility, and preview safely.</p>
      </div>
    </header>
    <section className="udms-panel">
      <label htmlFor="udms-page-target">যে পেজের ডিজাইন পরিবর্তন করবেন</label>
      <select id="udms-page-target" value={pageId} onChange={event => setPageId(event.target.value)}>
        {PLAYER_PAGES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <div className="udms-route"><b>{page.path}</b></div>
    </section>
    <div className="udms-safety">
      <strong>সুরক্ষিত ফাংশন অপরিবর্তিত থাকবে</strong>
      <span>Login · Session · Wallet · Deposit · Withdrawal · Turnover · Rewards · API · Bridge · Game Logic · SQL · Edge Functions · Cron</span>
      <small>এই Workspace-এ Import ও Compatibility Preview করা যায়। Slot Mapping সম্পূর্ণ যাচাই এবং অনুমোদিত source integration ছাড়া কোনো ডিজাইন Live হবে না।</small>
    </div>
    <DesignReplacementStudio key={page.id} pageLabel={page.label} pagePath={page.path} />
  </section>;
}
