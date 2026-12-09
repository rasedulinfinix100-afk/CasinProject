import Link from 'next/link';
import './WalletActions.css';

export default function WalletActions() {
  return (
    <section className="wallet-actions" aria-label="Wallet actions">
      <button className="wallet-action wallet-action-primary" type="button" disabled aria-disabled="true">
        <span aria-hidden="true">＋</span> Deposit
      </button>
      <Link className="wallet-action wallet-action-secondary" href="/User/Wallets/Withdrawal/">
        <span aria-hidden="true">↗</span> Withdraw
      </Link>
    </section>
  );
}
