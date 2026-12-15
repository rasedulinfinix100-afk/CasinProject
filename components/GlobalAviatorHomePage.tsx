'use client';

import Link from 'next/link';
import SiteHeader from './SiteHeader';
import HomeBanner from './HomeBanner';
import GlobalAviatorFooter from './GlobalAviatorFooter';
import './GlobalAviatorHomePage.css';

function ShortcutIcon({ type }: { type: 'deposit' | 'withdraw' | 'bonus' | 'support' }) {
  if (type === 'deposit') return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 14h28a4 4 0 0 1 4 4v20H8a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z" /><path d="m10 14 18-9 8 9M4 22h36M29 27h15v9H29a4 4 0 0 1 0-9Z" /><circle cx="33" cy="31.5" r="1" /></svg>;
  if (type === 'withdraw') return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5v27m-10-10 10-10 10 10M8 29v12h32V29" /></svg>;
  if (type === 'bonus') return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 20h38v24H5zM3 14h42v8H3zM24 14v30M24 14c-14 0-17-12-9-12 6 0 9 12 9 12Zm0 0c14 0 17-12 9-12-6 0-9 12-9 12Z" /></svg>;
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 29v-5a16 16 0 0 1 32 0v5M8 26H5a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h5V26H8Zm32 0h3a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-5V26h2Zm-6 12c-2 5-6 7-12 7" /></svg>;
}

export default function GlobalAviatorHomePage() {
  return (
    <main className="rr-home">
      <SiteHeader />
      <div className="rr-home-content">
        <section className="rr-aviator-hero" aria-label="Aviator Crash Game">
          <div className="rr-hero-sparks" aria-hidden="true" />
          <div className="rr-hero-plane" aria-hidden="true">
            <img className="rr-plane-body" src="/CasinProject/images/aviator-plane-hq-body.png" alt="" />
            <img className="rr-plane-propeller" src="/CasinProject/images/aviator-plane-hq-propeller.png" alt="" />
          </div>
          <div className="rr-hero-copy">
            <div className="rr-hero-title">Aviator</div>
            <div className="rr-hero-subtitle">Crash Game</div>
          </div>
          <Link className="rr-play-aviator" href="/PlayGames/Aviator/">
            <span aria-hidden="true">▶</span> PLAY AVIATOR
          </Link>
        </section>

        <section className="rr-shortcuts" aria-label="Quick actions">
          <Link href="/User/Wallets/Deposit/" className="rr-shortcut deposit"><ShortcutIcon type="deposit" /><span>Deposit</span></Link>
          <Link href="/User/Wallets/Withdrawal/" className="rr-shortcut withdraw"><ShortcutIcon type="withdraw" /><span>Withdraw</span></Link>
          <Link href="/User/Bonus/" className="rr-shortcut bonus"><ShortcutIcon type="bonus" /><span>Bonus</span></Link>
          <Link href="/Support-trick/" className="rr-shortcut support"><ShortcutIcon type="support" /><span>Support</span></Link>
        </section>

        <section className="rr-promo" aria-label="Promotions">
          <div className="rr-promo-gift" aria-hidden="true">🎁</div>
          <div className="rr-promo-copy">
            <strong>Deposit Bonus</strong>
            <span>Explore Available Offers</span>
            <small>Check your current deposit rewards</small>
          </div>
          <Link href="/User/Bonus/" aria-label="View bonus offers">›</Link>
        </section>

        <div className="rr-admin-banner"><HomeBanner /></div>

        <section className="rr-winners" id="winners" aria-label="Winners">
          <div className="rr-section-heading"><span className="rr-live-dot" /> <h2>Live Activity</h2><span className="rr-section-link">LIVE</span></div>
          <div className="rr-activity-empty">Verified player activity will appear here when available.</div>
        </section>
      </div>
      <GlobalAviatorFooter />
    </main>
  );
}
