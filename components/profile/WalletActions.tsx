import Link from 'next/link';
import { useLanguage } from '../LanguageProvider';
import './WalletActions.css';

export default function WalletActions() {
  const {t}=useLanguage();
  return (
    <section className="wallet-actions" aria-label="Wallet actions">
      <Link className="wallet-action wallet-action-primary" href="/User/Wallets/Deposit/">
        <span aria-hidden="true">＋</span> {t("Deposit")}
      </Link>
      <Link className="wallet-action wallet-action-secondary" href="/User/Wallets/Withdrawal/">
        <span aria-hidden="true">↗</span> {t("Withdraw")}
      </Link>
    </section>
  );
}
