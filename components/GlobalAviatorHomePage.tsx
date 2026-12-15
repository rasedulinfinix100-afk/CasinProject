'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import SiteHeader from './SiteHeader';
import { GAMING_ANON_KEY, GAMING_URL } from '../lib/aviatorAdmin';
import './GlobalAviatorHomePage.css';

type ActivityRow = {
  id: string;
  player_label: string;
  avatar: string;
  stake_bdt: number;
  status: 'active' | 'cashed_out' | 'lost';
  cashout_multiplier: number | null;
  payout_bdt: number;
};
type ActivityFeed = {
  round_no: number;
  phase: string;
  virtual_bets: ActivityRow[];
  summary: { players: number; cashed_out: number; active: number; lost: number };
};

const money = (value: number) => '৳' + Number(value || 0).toLocaleString('en-BD', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function GlobalAviatorHomePage() {
  const [activity, setActivity] = useState<ActivityFeed | null>(null);
  const [activityState, setActivityState] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const inFlight = useRef(false);

  const refreshActivity = useCallback(async () => {
    if (inFlight.current || document.visibilityState !== 'visible') return;
    inFlight.current = true;
    try {
      const response = await fetch(GAMING_URL + '/functions/v1/home-live-activity', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: GAMING_ANON_KEY,
          Authorization: 'Bearer ' + GAMING_ANON_KEY,
        },
        body: '{}',
        cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'ACTIVITY_UNAVAILABLE');
      if (Array.isArray(result?.virtual_bets) && result.virtual_bets.length > 0) {
        setActivity(result as ActivityFeed);
        setActivityState('ready');
      } else {
        setActivity(null);
        setActivityState('empty');
      }
    } catch {
      setActivityState(current => current === 'ready' ? current : 'error');
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void refreshActivity();
    const timer = window.setInterval(() => { void refreshActivity(); }, 12000);
    const onVisibility = () => { if (document.visibilityState === 'visible') void refreshActivity(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshActivity]);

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

        <section className="rr-winners" id="winners" aria-label="Live Activity">
          <div className="rr-section-heading">
            <span className="rr-live-dot" />
            <h2>Live Activity</h2>
            <span className="rr-section-link">LIVE</span>
          </div>
          <div className="rr-activity-panel">
            <div className="rr-activity-disclosure">
              <span>SIMULATED FEED</span>
              <small>Server-generated sample participants, not real player wagers.</small>
            </div>
            {activityState === 'loading' && <div className="rr-activity-state">Loading activity…</div>}
            {activityState === 'error' && <div className="rr-activity-state">Live activity is temporarily unavailable.</div>}
            {activityState === 'empty' && <div className="rr-activity-state">No activity is available right now.</div>}
            {activityState === 'ready' && activity && (
              <>
                <div className="rr-activity-summary">
                  <div><strong>{activity.summary.players.toLocaleString('en-BD')}</strong><span>Participants</span></div>
                  <div><strong>{activity.summary.cashed_out.toLocaleString('en-BD')}</strong><span>Cashed Out</span></div>
                  <div><strong>#{activity.round_no}</strong><span>Round</span></div>
                </div>
                <div className="rr-activity-list">
                  {activity.virtual_bets.slice(0, 8).map((item) => (
                    <div className="rr-activity-row" key={item.id}>
                      <img
                        className="rr-activity-avatar"
                        src={`/CasinProject/images/avatars/${item.avatar}`}
                        alt=""
                        loading="lazy"
                      />
                      <div className="rr-activity-player">
                        <strong>{item.player_label.replace(/^VIRTUAL\\s+/i, '')}</strong>
                        <span>Bet {money(item.stake_bdt)}</span>
                      </div>
                      <div className={`rr-activity-result rr-result-${item.status}`}>
                        {item.status === 'cashed_out'
                          ? <><strong>{Number(item.cashout_multiplier || 0).toFixed(2)}x</strong><span>{money(item.payout_bdt)}</span></>
                          : item.status === 'lost'
                            ? <strong>Lost</strong>
                            : <strong>In Flight</strong>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
