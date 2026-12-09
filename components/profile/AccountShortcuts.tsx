import Link from 'next/link';
import './AccountShortcuts.css';

const shortcuts = [
  { icon: '▣', label: 'Transactions', href: '/User/Wallets/Transactions/', enabled: true },
  { icon: '◷', label: 'Bet History', href: '#', enabled: false },
  { icon: '▤', label: 'Game History', href: '#', enabled: false },
  { icon: '♧', label: 'Referral', href: '#', enabled: false },
];

export default function AccountShortcuts() {
  return (
    <section className="account-shortcuts" aria-label="Account shortcuts">
      {shortcuts.map((item) => item.enabled ? (
        <Link className="account-shortcut" href={item.href} key={item.label}>
          <span className="shortcut-icon" aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </Link>
      ) : (
        <button className="account-shortcut" type="button" key={item.label} disabled>
          <span className="shortcut-icon" aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </section>
  );
}
