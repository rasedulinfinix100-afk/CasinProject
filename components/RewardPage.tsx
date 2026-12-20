'use client';

import { useCallback, useEffect, useState } from 'react';
import SiteHeader from './SiteHeader';
import Link from 'next/link';
import { wagerBonusRequest } from '../lib/aviatorAdmin';
import './RewardPage.css';

const periods = [
  { period: 'daily', title: 'Daily Bonus', subtitle: 'Claim every 24 hours', icon: 'gift', tone: 'daily', mark: '01' },
  { period: 'weekly', title: 'Weekly Bonus', subtitle: 'Claim every 7 days', icon: 'calendar', tone: 'weekly', mark: '02' },
  { period: 'monthly', title: 'Monthly Bonus', subtitle: 'Claim every 30 days', icon: 'medal', tone: 'monthly', mark: '03' },
];
const money = (v: unknown) => '৳' + Number(v ?? 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const remaining = (date?: string | null) => {
  if (!date) return '';
  const ms = Math.max(0, new Date(date).getTime() - Date.now());
  if (!ms) return '';
  const hours = Math.floor(ms / 3600000), days = Math.floor(hours / 24), minutes = Math.floor((ms % 3600000) / 60000);
  return days ? `Available in ${days}d ${hours % 24}h` : hours ? `Available in ${hours}h ${minutes}m` : `Available in ${minutes}m`;
};
function RewardIcon({ name }: { name: string }) {
  if (name === 'gift') return <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M3 10h18v4H3zM12 10v11M12 10H8.5a2.5 2.5 0 1 1 2.5-2.5V10Zm0 0h3.5A2.5 2.5 0 1 0 12 7.5V10Z"/></>;
  if (name === 'calendar') return <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m3 0h2m-8 3h3"/></>;
  return <><circle cx="12" cy="9" r="6"/><path d="m8 14-1 8 5-3 5 3-1-8m-4-9 1.2 2.4 2.7.4-1.95 1.9.45 2.7L12 11.2l-2.4 1.2.45-2.7L8.1 7.8l2.7-.4L12 5Z"/></>;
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

  return (
    <main className="rr-reward-page">
      <SiteHeader />
      <div className="rr-reward-content">
        <section className="rr-reward-heading">
          <span className="rr-reward-eyebrow">REWARDS</span>
          <h1>My Rewards</h1>
          <p>Daily, weekly and monthly rewards based on your verified settled Wager.</p>
        </section>
        <Link href="/User/My/LevelUp/" className="rr-levelup-link"><span>LEVEL UP & REBATE</span><strong>View your Wager progress and rewards <i>›</i></strong></Link>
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
              <article className={'rr-reward-row rr-reward-' + item.tone} key={item.period}>
                <span className="rr-reward-mark">{item.mark}</span>
                <span className="rr-reward-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={item.icon}/></svg></span>
                <span className="rr-reward-info">
                  <span className="rr-reward-card-title">{item.title}</span>
                  <span className="rr-reward-card-subtitle">{enabled ? `Bonus ${config.bonus_percent}% · Turnover ${config.turnover_multiplier}×` : 'Bonus is not available yet'}</span>
                  <span className="rr-wager-progress-label">{enabled ? `${money(progress)} / ${money(target)} Wager` : 'Waiting for Admin configuration'}</span>
                  <span className="rr-wager-progress"><i style={{ width: pct + '%' }}/></span>
                  {cooldown && <span className="rr-wager-cooldown">{remaining(row?.cooldown_until)}</span>}
                  {available > 0 && !cooldown && <span className="rr-wager-available">Available bonus: {money(available)}</span>}
                </span>
                <button className="rr-reward-claim" type="button" disabled={!canClaim} onClick={() => void claim(item.period)}>
                  {busy === item.period ? '…' : cooldown ? 'Locked' : available > 0 ? 'Claim' : 'Locked'}
                </button>
              </article>
            );
          })}
        </section>
        <section className="rr-wager-history">
          <h2>Recent Wager Bonus Claims</h2>
          {(data?.claims ?? []).length ? (data.claims as any[]).map((claim: any) => (
            <article key={claim.id}>
              <div><b>{claim.period.charAt(0).toUpperCase() + claim.period.slice(1)} Bonus</b><small>{new Date(claim.created_at).toLocaleString('en-GB')}</small></div>
              <strong>{money(claim.amount_bdt)}</strong>
              <em>{claim.status.replaceAll('_', ' ')}</em>
            </article>
          )) : <p>{loading ? 'Loading claim history…' : 'No Wager Bonus claims yet.'}</p>}
        </section>
        {loading && <p className="rr-wager-loading">Loading verified Wager progress…</p>}
      </div>
    </main>
  );
}
