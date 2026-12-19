import Link from 'next/link';
import { useLanguage } from '../LanguageProvider';
import './AccountShortcuts.css';

type ShortcutIconName = 'transactions' | 'history' | 'bonus' | 'turnover' | 'levelup' | 'referral';

function ShortcutIcon({ name }: { name: ShortcutIconName }) {
  const common = {
    width: 21,
    height: 21,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'transactions':
      return <svg {...common}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
    case 'history':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case 'bonus':
      return <svg {...common}><path d="m12 2 2.3 6.2L21 11l-6.7 2.8L12 20l-2.3-6.2L3 11l6.7-2.8L12 2Z" /><path d="M19 16v5M16.5 18.5h5" /></svg>;
    case 'turnover':
      return <svg {...common}><path d="M4 7h13l-3-3M20 17H7l3 3" /><path d="M17 4l3 3-3 3M7 14l-3 3 3 3" /></svg>;
    case 'levelup':
      return <svg {...common}><path d="M3 17 9 11l4 4 8-9" /><path d="M15 6h6v6" /></svg>;
    case 'referral':
      return <svg {...common}><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M15 15a4.5 4.5 0 0 1 5.5 4.5" /></svg>;
  }
}

export default function AccountShortcuts() {
  const { t } = useLanguage();
  const shortcuts: { icon: ShortcutIconName; label: string; href: string; enabled: boolean }[] = [
    { icon: 'transactions', label: 'Transactions', href: '/User/Wallets/Transactions/', enabled: true },
    { icon: 'history', label: 'Bet History', href: '/User/My/BetHistory/', enabled: true },
    { icon: 'bonus', label: 'Bonus', href: '/User/Bonus/', enabled: true },
    { icon: 'turnover', label: 'Turnover', href: '/User/Wallets/Turnover/', enabled: true },
    { icon: 'levelup', label: 'Level Up Bonus', href: '/User/My/LevelUp/', enabled: true },
    { icon: 'referral', label: 'Referral', href: '/User/Account/Referral/', enabled: true },
  ];

  return (
    <nav className="account-shortcuts" aria-label="Account shortcuts">
      {shortcuts.map((item) => {
        const content = (
          <>
            <span className="shortcut-icon"><ShortcutIcon name={item.icon} /></span>
            <span className="account-shortcut__label">{t(item.label)}</span>
            <svg className="account-shortcut__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </>
        );
        return item.enabled ? (
          <Link className="account-shortcut" href={item.href} key={item.label}>{content}</Link>
        ) : (
          <button className="account-shortcut" type="button" key={item.label} disabled>{content}</button>
        );
      })}
    </nav>
  );
}
