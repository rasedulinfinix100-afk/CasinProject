'use client';

import SiteHeader from './SiteHeader';
import HomeBanner from './HomeBanner';
import './PromotionPage.css';

export default function PromotionPage() {
  return (
    <main className="rr-promotion-page">
      <SiteHeader />
      <div className="rr-promotion-content">
        <header className="rr-promotion-heading">
          <span className="rr-promotion-kicker">SPECIAL OFFERS</span>
          <h1>Promotion</h1>
          <p>Discover the latest offers and promotions.</p>
        </header>
        <section className="rr-promotion-banner-section" aria-label="Promotion offers">
          <div className="rr-promotion-section-heading">
            <span>EXCLUSIVE OFFERS</span>
            <h2>Latest Promotions</h2>
          </div>
          <HomeBanner location="promotion" />
        </section>
      </div>
    </main>
  );
}
