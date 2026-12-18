'use client';

import SiteHeader from './SiteHeader';
import HomeBanner from './HomeBanner';
import './PromotionPage.css';

export default function PromotionPage() {
  return (
    <main className="rr-promotion-page">
      <SiteHeader />
      <div className="rr-promotion-content">
        <HomeBanner location="promotion" layout="stack" />
      </div>
    </main>
  );
}
