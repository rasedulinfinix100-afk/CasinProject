'use client';

import Link from 'next/link';
import SiteHeader from './SiteHeader';
import GlobalAviatorFooter from './GlobalAviatorFooter';
import './GlobalAviatorHomePage.css';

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

        <section className="rr-winners" id="winners" aria-label="Winners">
          <div className="rr-section-heading"><span className="rr-live-dot" /> <h2>Live Activity</h2><span className="rr-section-link">LIVE</span></div>
          <div className="rr-activity-empty">Verified player activity will appear here when available.</div>
        </section>
      </div>
      <GlobalAviatorFooter />
    </main>
  );
}
