import './AccountShortcuts.css';

const shortcuts = [
  { icon: '▣', label: 'Transactions' },
  { icon: '◷', label: 'Bet History' },
  { icon: '▤', label: 'Game History' },
  { icon: '♧', label: 'Referral' },
];

export default function AccountShortcuts() {
  return (
    <section className="account-shortcuts" aria-label="Account shortcuts">
      {shortcuts.map((item) => (
        <button className="account-shortcut" type="button" key={item.label} disabled>
          <span className="shortcut-icon" aria-hidden="true">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </section>
  );
}
