'use client';

import './HomeQuickActions.css';

const actions = [
  { label: 'Deposit', href: '/User/Wallets/Deposit/', icon: 'deposit', kind: 'link' },
  { label: 'Withdrawal', href: '/User/Wallets/Withdrawal/', icon: 'withdrawal', kind: 'link' },
  { label: 'Cashback', href: '/User/Reward/', icon: 'cashback', kind: 'link' },
  { label: 'Mission', href: '', icon: 'mission', kind: 'button' },
];

function ActionIcon({ name }: { name: string }) {
  if (name === 'deposit') return <><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/></>;
  if (name === 'withdrawal') return <><path d="M12 15V3m-5 5 5-5 5 5"/><path d="M4 17v3h16v-3"/></>;
  if (name === 'cashback') return <><path d="M20 7v5h-5"/><path d="M4.8 9A8 8 0 0 1 19 6l1 1M4 17v-5h5"/><path d="M19.2 15A8 8 0 0 1 5 18l-1-1"/></>;
  return <><path d="M4 7h16v13H4zM3 4h18v3H3z"/><path d="m9 13 2 2 4-4"/></>;
}

export default function HomeQuickActions() {
  return (
    <nav className="rr-home-quick-actions" aria-label="Quick actions">
      {actions.map((action) => {
        const content = <><span className="rr-home-quick-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><ActionIcon name={action.icon} /></svg></span><span className="rr-home-quick-label">{action.label}</span></>;
        return action.kind === 'link'
          ? <a className="rr-home-quick-button" href={action.href} key={action.label}>{content}</a>
          : <button className="rr-home-quick-button" type="button" key={action.label} aria-label="Mission (coming soon)">{content}</button>;
      })}
    </nav>
  );
}
