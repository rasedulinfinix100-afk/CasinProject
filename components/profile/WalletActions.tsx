import Link from 'next/link';
import './WalletActions.css';

export default function WalletActions() {
  return (
    <section className="wallet-actions" aria-label="Wallet actions">
      <Link className="wallet-action wallet-action-primary" href="/User/Wallets/Deposit/">
        <span aria-hidden="true">＋</span> Deposit
      </Link>
      <Link className="wallet-action wallet-action-secondary" href="/User/Wallets/Withdrawal/">
        <span aria-hidden="true">↗</span> Withdraw
      </Link>
    </section>
  );
}
