'use client';

import { useCallback, useEffect, useState } from 'react';
import SiteHeader from './SiteHeader';
import Link from 'next/link';
import { wagerBonusRequest } from '../lib/aviatorAdmin';
import './RewardPage.css';

const periods = [
  { period: 'daily', title: 'Daily Bonus', subtitle: 'A new reward every 24 hours', icon: 'gift', tone: 'daily', index: '01', cadence: 'EVERY 24 HOURS' },
  { period: 'weekly', title: 'Weekly Bonus', subtitle: 'Your weekly wager milestone', icon: 'calendar', tone: 'weekly', index: '02', cadence: 'EVERY 7 DAYS' },
  { period: 'monthly', title: 'Monthly Bonus', subtitle: 'A bigger milestone, once a month', icon: 'medal', tone: 'monthly', index: '03', cadence: 'EVERY 30 DAYS' },
];
const money = (v: unknown) => '৳' + Number(v ?? 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const remaining = (date?: string | null) => {
  if (!date) return '';
  const ms = Math.max(0, new Date(date).getTime() - Date.now());
  if (!ms) return '';
  const hours = Math.floor(ms / 3600000), days = Math.floor(hours / 24), minutes = Math.floor((ms % 3600000) / 60000);
  return days ? 'Available in ' + days + 'd ' + (hours % 24) + 'h' : hours ? 'Available in ' + hours + 'h ' + minutes + 'm' : 'Available in ' + minutes + 'm';
};
function RewardIcon({ name }: { name: string }) {
  if (name === 'gift') return <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M3 10h18v4H3zM12 10v11M12 10H8.5a2.5 2.5 0 1 1 2.5-2.5V10Zm0 0h3.5A2.5 2.5 0 1 0 12 7.5V10Z"/></>;
  if (name === 'calendar') return <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m3 0h2m-8 3h3"/></>;
  return <><circle cx="12" cy="9" r="6"/><path d="m8 14-1 8 5-3 5 3-1-8m-4-9 1.2 2.4 2.7.4-1.95 1.9.45 2.7L12 11.2l-2.4 1.2.45-2.7L8.1 7.8l2.7-.4L12 5Z"/></>;
}
function CrownMark() {
  return <svg viewBox="0 0 48 42" aria-hidden="true"><path d="m5 13 10 8 9-15 9 15 10-8-5 22H10L5 13Z" fill="currentColor" opacity=".18"/><path d="m5 13 10 8 9-15 9 15 10-8-5 22H10L5 13Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M11 29h26" stroke="currentColor" strokeWidth="2"/><circle cx="5" cy="11" r="2" fill="currentColor"/><circle cx="24" cy="5" r="2" fill="currentColor"/><circle cx="43" cy="11" r="2" fill="currentColor"/></svg>;
}

export default function RewardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const result = await wagerBonusRequest({ action: 'player_summary' });
    if (result.error) setError(result.error.message);
    else setData(result.data);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const claim = async (period: string) => {
    setBusy(period); setError(''); setNotice('');
    const result = await wagerBonusRequest({ action: 'claim', period, idempotency_key: crypto.randomUUID() });
    if (result.error) {
      setError(result.data?.wallet_pending ? 'Claim is saved, but wallet credit is pending. Please try again shortly.' : result.error.message);
    } else if (result.data?.wallet_credited) {
      setNotice('Bonus successfully added to your wallet balance.');
      await load();
    } else if (result.data?.wallet_pending) {
      setError('Claim is saved, but wallet credit is pending. Your bonus has not been marked as paid.');
    } else {
      setNotice('Claim status updated.');
      await load();
    }
    setBusy('');
  };

  const claims = data?.claims ?? [];
  const totalClaimed = claims.reduce((sum: number, item: any) => sum + Number(item.amount_bdt ?? 0), 0);
  const activeClaims = claims.filter((item: any) => item.status === 'credited_turnover_active').length;

  return (
    <main className="rr-reward-page">
      <SiteHeader />
      <div className="rr-reward-content">
        <section className="rr-reward-hero">
          <div className="rr-hero-copy">
            <span className="rr-hero-kicker"><i/> THE REWARDS CLUB</span>
            <h1>Earn more.<br/><span>Celebrate every win.</span></h1>
            <p>Your wager milestones unlock exclusive bonus rewards. Every settled wager moves you closer.</p>
            <div className="rr-hero-meta"><span><b>03</b> REWARD CYCLES</span><span className="rr-meta-divider"/><span>BUILT AROUND YOUR PLAY</span></div>
          </div>
          <div className="rr-hero-art" aria-hidden="true">
            <div className="rr-hero-orbit rr-orbit-one"/><div className="rr-hero-orbit rr-orbit-two"/>
            <div className="rr-hero-crown"><CrownMark/></div>
            <span className="rr-hero-spark rr-spark-one">✦</span><span className="rr-hero-spark rr-spark-two">✧</span>
            <span className="rr-hero-art-caption">EXCLUSIVE<br/>REWARDS</span>
          </div>
          <div className="rr-hero-bottom"><span>YOUR REWARDS. YOUR MILESTONES.</span><span>01 — 03</span></div>
        </section>

        <Link href="/User/My/LevelUp/" className="rr-levelup-link">
          <span className="rr-levelup-symbol"><CrownMark/></span>
          <span className="rr-levelup-copy"><small>CONTINUE YOUR JOURNEY</small><strong>Level Up & Rebate</strong><em>Explore your next milestone and rewards</em></span>
          <span className="rr-levelup-arrow">↗</span>
        </Link>

        <section className="rr-reward-section-head">
          <div><span className="rr-section-kicker">YOUR BENEFITS</span><h2>Reward milestones</h2></div>
          <span className="rr-section-count">01 <i>/</i> 03</span>
        </section>

        {error && <p className="rr-wager-feedback is-error" role="alert">{error}</p>}
        {notice && <p className="rr-wager-feedback" role="status">{notice}</p>}

        <section className="rr-reward-list" aria-label="Wager bonus categories">
          {periods.map((item) => {
            const row = (data?.periods ?? []).find((x: any) => x.period === item.period);
            const config = row?.config;
            const target = Number(config?.target_wager_bdt ?? 0);
            const progress = Number(row?.progress_wager_bdt ?? 0);
            const pct = target > 0 ? Math.min(100, progress / target * 100) : 0;
            const available = Number(row?.available_bonus_bdt ?? 0);
            const cooldown = !!row?.cooldown_active;
            const enabled = !!config?.enabled;
            const canClaim = enabled && available > 0 && !cooldown && !loading && !busy;
            return (
              <article className={'rr-reward-card rr-card-' + item.tone} key={item.period}>
                <div className="rr-card-topline"><span className="rr-card-index">{item.index} / MILESTONE</span><span className="rr-card-cadence">{item.cadence}</span></div>
                <div className="rr-card-main">
                  <div className="rr-card-emblem"><span className="rr-emblem-halo"/><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={item.icon}/></svg><i>✦</i></div>
                  <div className="rr-reward-info">
                    <span className="rr-reward-card-title">{item.title}</span>
                    <span className="rr-reward-card-subtitle">{item.subtitle}</span>
                    <span className="rr-reward-terms">{enabled ? 'BONUS ' + config.bonus_percent + '%  ·  ' + config.turnover_multiplier + '× TURNOVER' : 'AWAITING CONFIGURATION'}</span>
                  </div>
                  <div className="rr-card-state"><span className={enabled ? 'rr-state-dot is-on' : 'rr-state-dot'}/>{enabled ? 'ACTIVE' : 'INACTIVE'}</div>
                </div>
                <div className="rr-card-progress-head"><span>WAGER PROGRESS</span><strong>{pct.toFixed(1)}<small>%</small></strong></div>
                <div className="rr-wager-progress"><i style={{ width: pct + '%' }}/></div>
                <div className="rr-card-progress-values"><span>{money(progress)} <small>COMPLETED</small></span><span>{money(target)} <small>TARGET</small></span></div>
                <div className="rr-card-footer">
                  <div className="rr-card-reward-value"><small>{cooldown ? 'NEXT CLAIM' : available > 0 ? 'AVAILABLE BONUS' : 'BONUS OPPORTUNITY'}</small><strong>{cooldown ? 'Locked' : money(available)}</strong>{cooldown && <em>{remaining(row?.cooldown_until)}</em>}</div>
                  <button className="rr-reward-claim" type="button" disabled={!canClaim} onClick={() => void claim(item.period)}>
                    {busy === item.period ? <><i className="rr-button-spinner"/> Processing</> : cooldown ? 'Claim locked' : available > 0 ? <>Claim bonus <span>↗</span></> : 'Keep wagering'}
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        <section className="rr-reward-insight">
          <div className="rr-insight-heading"><span className="rr-insight-icon">✧</span><div><small>REWARD INSIGHT</small><h3>Every wager counts.</h3></div></div>
          <p>Complete your configured wager targets to unlock bonuses. Your progress is tracked from verified, settled wagers.</p>
          <div className="rr-insight-rule"><span/> VERIFIED WAGER ACTIVITY <i/> BONUS MILESTONES</div>
        </section>

        <section className="rr-history-section">
          <div className="rr-history-heading"><div><span className="rr-section-kicker">YOUR ACTIVITY</span><h2>Claim history</h2></div><span className="rr-history-total">{claims.length} CLAIMS</span></div>
          <div className="rr-history-summary">
            <div><small>TOTAL BONUS CLAIMED</small><strong>{money(totalClaimed)}</strong></div>
            <div><small>ACTIVE TURNOVER</small><strong>{activeClaims.toString().padStart(2, '0')}</strong></div>
          </div>
          <div className="rr-wager-history">
            {claims.length ? claims.map((claim: any) => (
              <article key={claim.id}>
                <span className="rr-history-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={claim.period === 'daily' ? 'gift' : claim.period === 'weekly' ? 'calendar' : 'medal'}/></svg></span>
                <div className="rr-history-detail"><b>{claim.period.charAt(0).toUpperCase() + claim.period.slice(1)} Bonus</b><small>{new Date(claim.created_at).toLocaleString('en-GB')}</small><em>{claim.status.replaceAll('_', ' ')}</em></div>
                <strong>{money(claim.amount_bdt)}</strong>
              </article>
            )) : <p>{loading ? 'Loading claim history…' : 'Your reward journey starts with your first claim.'}</p>}
          </div>
        </section>
        {loading && <p className="rr-wager-loading"><i/> Syncing verified wager progress…</p>}
      </div>
    </main>
  );
}
