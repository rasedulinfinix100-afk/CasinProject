import './WalletActions.css';

export default function WalletActions() {
  return (
    <section className="wallet-actions" aria-label="Wallet actions">
      <button className="wallet-action wallet-action-primary" type="button" disabled>
        <span aria-hidden="true">＋</span> Deposit
      </button>
      <button className="wallet-action wallet-action-secondary" type="button" disabled>
        <span aria-hidden="true">↗</span> Withdraw
      </button>
    </section>
  );
}
