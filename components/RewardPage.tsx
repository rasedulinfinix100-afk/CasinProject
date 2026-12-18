'use client';

import SiteHeader from './SiteHeader';
import Link from 'next/link';
import './RewardPage.css';

const rewards = [
  { title: 'Daily Bonus', subtitle: 'A little reward every day', icon: 'gift', tone: 'daily', mark: '01' },
  { title: 'Weekly Bonus', subtitle: 'Weekly reward collection', icon: 'calendar', tone: 'weekly', mark: '02' },
  { title: 'Monthly Bonus', subtitle: 'Monthly special rewards', icon: 'medal', tone: 'monthly', mark: '03' },
  { title: 'Extra Bonus', subtitle: 'Special bonus opportunities', icon: 'gem', tone: 'extra', mark: '04' },
];

function RewardIcon({ name }: { name: string }) {
  if (name === 'gift') return <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M3 10h18v4H3zM12 10v11M12 10H8.5a2.5 2.5 0 1 1 2.5-2.5V10Zm0 0h3.5A2.5 2.5 0 1 0 12 7.5V10Z"/></>;
  if (name === 'calendar') return <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m3 0h2m-8 3h3"/></>;
  if (name === 'medal') return <><circle cx="12" cy="9" r="6"/><path d="m8 14-1 8 5-3 5 3-1-8m-4-9 1.2 2.4 2.7.4-1.95 1.9.45 2.7L12 11.2l-2.4 1.2.45-2.7L8.1 7.8l2.7-.4L12 5Z"/></>;
  return <><path d="m12 2 2.6 5.3L20 10l-5.4 2.7L12 18l-2.6-5.3L4 10l5.4-2.7L12 2Z"/><path d="m19 16 .9 1.8L22 19l-2.1 1.1L19 22l-1-1.9-2-1.1 2-1.2L19 16Z"/></>;
}

export default function RewardPage() {
  return (
    <main className="rr-reward-page">
      <SiteHeader />
      <div className="rr-reward-content">
        <section className="rr-reward-heading">
          <span className="rr-reward-eyebrow">REWARDS</span>
          <h1>My Rewards</h1>
          <p>Choose a reward and claim it when available.</p>
        </section>
        <Link href="/User/My/LevelUp/" className="rr-levelup-link"><span>LEVEL UP & REBATE</span><strong>View your Wager progress and rewards <i>›</i></strong></Link>
        <section className="rr-reward-list" aria-label="Reward categories">
          {rewards.map((reward) => (
            <article className={'rr-reward-row rr-reward-' + reward.tone} key={reward.title}>
              <span className="rr-reward-mark">{reward.mark}</span>
              <span className="rr-reward-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={reward.icon} /></svg></span>
              <span className="rr-reward-info">
                <span className="rr-reward-card-title">{reward.title}</span>
                <span className="rr-reward-card-subtitle">{reward.subtitle}</span>
              </span>
              <button className="rr-reward-claim" type="button">Claim</button>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
