'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAccountState } from '../lib/useAccountState';

type IconName = 'home' | 'play' | 'winners' | 'wallet' | 'profile' | 'login';

function FooterIcon({ name }: { name: IconName }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></>,
    play: <><path d="M3 21 21 3l-5 18-4-7-9-4Z" /><path d="m12 14 4-4" /></>,
    winners: <><path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 8h18m-5 6h2" /><path d="M6 5V3h12" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    login: <><path d="m10 17 5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function GlobalAviatorFooter() {
  const account = useAccountState();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const home = pathname === '/' || pathname === '/CasinProject' || pathname === '/CasinProject/';
  const profileHref = account.userId ? '/User/Account/Profiles/' : '/User/Account/login/';

  const items: { label: string; href: string; icon: IconName; active?: boolean }[] = [
    { label: 'Home', href: '/', icon: 'home', active: home },
    { label: 'Play', href: '/PlayGames/Aviator/', icon: 'play', active: pathname?.toLowerCase().startsWith('/playgames/aviator/') && !pathname?.toLowerCase().startsWith('/playgames/aviatorstudio/') },
    { label: 'Winners', href: '/#winners', icon: 'winners' },
    { label: 'Wallet', href: '/User/Wallets/Transactions/', icon: 'wallet', active: pathname?.toLowerCase().startsWith('/user/wallets/') },
    { label: account.userId ? 'Profile' : 'Login', href: profileHref, icon: account.userId ? 'profile' : 'login', active: pathname?.toLowerCase().startsWith('/user/account/profiles/') || pathname?.toLowerCase().startsWith('/user/account/login/') },
  ];

  if (!mounted) return null;

  return createPortal(
    <nav className="rr-home-footer" aria-label="Main navigation">
      {items.map((item) => (
        <Link key={item.label} className={`rr-home-footer-item${item.active ? ' active' : ''}`} href={item.href}>
          <FooterIcon name={item.icon} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>,
    document.body
  );
}
