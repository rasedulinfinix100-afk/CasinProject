import './WalletOverview.css';

export default function WalletOverview() {
  return (
    <section className="wallet-overview" aria-label="Wallet balance">
      <div className="wallet-title">
        <span className="wallet-icon" aria-hidden="true">৳</span>
        <span>Total Balance</span>
      </div>
      <strong>৳ —</strong>
    </section>
  );
}
