'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAccountState } from '../lib/useAccountState';

function NavIcon({ name }: { name: 'home' | 'games' | 'jackpot' | 'profile' | 'login' }) {
  const paths = {
    home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>,
    games: <><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M7 12h4m-2-2v4m7-2h.01m3 2h.01M8 7V5h8v2"/></>,
    jackpot: <><path d="M5 4h14l-1 6a6 6 0 0 1-12 0zM12 16v4m-4 0h8M5 6H3v2a4 4 0 0 0 4 4m12-6h2v2a4 4 0 0 1-4 4"/><path d="m12 6 .8 2 2.2.2-1.7 1.4.5 2.1-1.8-1.2-1.8 1.2.5-2.1L9 8.2l2.2-.2z"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    login: <><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function SiteFooter() {
  const account = useAccountState();
  const pathname = usePathname();
  const profilePath = '/User/Account/Profiles/';
  const isProfile = pathname?.toLowerCase().startsWith(profilePath.toLowerCase()) ?? false;
  const isHome = pathname === '/' || pathname === '/CasinProject/' || pathname === '/CasinProject';

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <Link className={`bottom-nav-item${isHome ? ' active' : ''}`} href="/"><NavIcon name="home"/><span>Home</span></Link>
      <Link className="bottom-nav-item" href="/#games"><NavIcon name="games"/><span>Games</span></Link>
      <Link className="bottom-nav-item" href="/#jackpot"><NavIcon name="jackpot"/><span>Jackpot</span></Link>
      {!account.loading && (account.userId
        ? <Link className={`bottom-nav-item${isProfile ? ' active' : ''}`} href={profilePath}><NavIcon name="profile"/><span>Profile</span></Link>
        : <Link className="bottom-nav-item" href="/User/Account/login/"><NavIcon name="login"/><span>Login</span></Link>
      )}
      {account.loading && <span className="bottom-nav-item nav-loading" aria-hidden="true"/>}
    </nav>
  );
}
