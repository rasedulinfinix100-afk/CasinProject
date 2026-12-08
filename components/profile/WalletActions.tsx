import Link from 'next/link';
import './WalletActions.css';

export default function WalletActions() {
  return (
    <section className="wallet-actions" aria-label="Wallet actions">
      <Link className="wallet-action wallet-action-primary" href="/User/Wallets/Deposit/">
        <span aria-hidden="true">＋</span> Deposit
      </Link>
      <button className="wallet-action wallet-action-secondary" type="button" disabled>
        <span aria-hidden="true">↗</span> Withdraw
      </button>
    </section>
  );
}
