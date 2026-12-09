import {useLanguage} from '../LanguageProvider';
import './WalletOverview.css';
export default function WalletOverview(){const {t}=useLanguage();return <section className="wallet-overview" aria-label={t("Wallet balance")}><div className="wallet-title"><span className="wallet-icon" aria-hidden="true">৳</span><span>{t("Total Balance")}</span></div><strong>৳ —</strong></section>;}