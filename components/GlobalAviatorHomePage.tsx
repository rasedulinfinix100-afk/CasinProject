'use client';

import { useEffect } from 'react';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';
import HomeCrashGames from './HomeCrashGames';
import HomeBanner from './HomeBanner';
import HomeQuickActions from './HomeQuickActions';
import './GlobalAviatorHomePage.css';

export default function GlobalAviatorHomePage() {
  useEffect(() => {
    document.body.classList.add('rr-main-compact');
    return () => document.body.classList.remove('rr-main-compact');
  }, []);

  return (
    <>
    <main className="rr-home">
      <SiteHeader />
      <div className="rr-home-content">
        <HomeBanner />
        <HomeQuickActions />
        <HomeCrashGames />
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
