'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import SiteHeader from './SiteHeader';
import HomeCrashGames from './HomeCrashGames';
import HomeBanner from './HomeBanner';
import './GlobalAviatorHomePage.css';

export default function GlobalAviatorHomePage() {
  useEffect(() => {
    document.body.classList.add('rr-main-compact');
    return () => document.body.classList.remove('rr-main-compact');
  }, []);


  return (
    <main className="rr-home">
      <SiteHeader />
      <div className="rr-home-content">
        <HomeBanner />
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

        <HomeCrashGames />


      </div>
    </main>
  );
}
