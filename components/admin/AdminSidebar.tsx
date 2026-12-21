'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useDisplayMode } from '../DisplayModeProvider';
import './AdminSidebar.css';

const root = '/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/';
const items = [
  { label: 'Overview', href: root, icon: 'grid' },
  { label: 'User Dashboard', href: root + 'User-dashboard/', icon: 'users' },
  { label: 'Deposit Management', href: root + 'Deposit-management/', icon: 'down' },
  { label: 'Deposit Control', href: root + 'Deposit-Control-Dashboard/', icon: 'shield' },
  { label: 'Withdrawal Management', href: root + 'Withdrawal-management/', icon: 'down' },
  { label: 'Notifications', href: root + 'Notifications/', icon: 'grid' },
  { label: 'Referral Control', href: root + 'Referral-Control/', icon: 'users' },
  { label: 'Promo Bonus', href: root + 'Promo-Bonus/', icon: 'shield' },
  { label: 'Level Up & Rebate', href: root + 'Reward-management/', icon: 'shield' },
  { label: 'Wager Bonus', href: root + 'Wager-Bonus-management/', icon: 'shield' },
  { label: 'Game Admin Management', href: root + 'Game-Admin-Management/', icon: 'users' },
  { label: 'Support Management', href: root + 'Support-management/', icon: 'users' },
  { label: 'Aviator Controls', href: root + 'Aviator-Control/', icon: 'shield' },
  { label: 'Aviator Studio Control', href: root + 'Aviator-Studio-Control/', icon: 'shield' },
  { label: 'Jackpot A Controls', href: root + 'Jackpot-A/', icon: 'shield' },
  { label: 'Banner Management', href: root + 'Banner-Management/', icon: 'grid' },
  { label: 'Crash Game Management', href: root + 'Crash-Game-Management/', icon: 'grid' },
  { label: 'Design Management', href: root + 'Design-Management/', icon: 'grid' },
];

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name] ?? paths.grid}</svg>;
}

export default function AdminSidebar() {
  const pathname = usePathname() ?? '';
  const {adminMode,setAdminMode}=useDisplayMode();
  return (
    <aside className="admin-sidebar">
      <Link className="admin-brand" href={root}>
        <span className="admin-brand-mark">C</span>
        <span><strong>CASINO</strong><small>CONTROL CENTER</small></span>
      </Link>
      <div className="admin-side-label">ADMIN MENU</div>
      <section className="admin-display-mode" aria-label="Admin display mode"><div><strong>Display mode</strong><small>Admin preference</small></div><div className="admin-display-mode-options" role="group" aria-label="Admin display mode"><button type="button" className={adminMode==="dark"?"active":""} aria-pressed={adminMode==="dark"} onClick={()=>setAdminMode("dark")}>☾ Dark</button><button type="button" className={adminMode==="light"?"active":""} aria-pressed={adminMode==="light"} onClick={()=>setAdminMode("light")}>☼ Light</button></div></section>
      <nav className="admin-side-nav" aria-label="Admin navigation">
        {items.map(item => {
          const active = item.href === root ? pathname === root || pathname.endsWith('/Panel') : pathname.startsWith(item.href);
          return <Link key={item.href} href={item.href} className={`admin-side-link${active ? ' active' : ''}`}><Icon name={item.icon}/><span>{item.label}</span>{active && <i/>}</Link>;
        })}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-access-card"><Icon name="shield"/><span><b>Main Admin</b><small>Preview workspace</small></span></div>
        <Link className="admin-exit-link" href="/"><Icon name="logout"/>Back to Website</Link>
      </div>
    </aside>
  );
}
