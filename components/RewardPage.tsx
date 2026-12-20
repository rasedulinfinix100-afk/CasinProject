'use client';

import { useCallback, useEffect, useState } from 'react';
import SiteHeader from './SiteHeader';
import Link from 'next/link';
import { wagerBonusRequest } from '../lib/aviatorAdmin';
import './RewardPage.css';

const periods = [
  { period: 'daily', title: 'Daily Bonus', sub: '24-hour reward cycle', icon: 'gift', tone: 'daily', cadence: 'EVERY 24 HOURS', number: '01' },
  { period: 'weekly', title: 'Weekly Bonus', sub: 'Your weekly milestone', icon: 'calendar', tone: 'weekly', cadence: 'EVERY 7 DAYS', number: '02' },
  { period: 'monthly', title: 'Monthly Bonus', sub: 'Your monthly milestone', icon: 'medal', tone: 'monthly', cadence: 'EVERY 30 DAYS', number: '03' },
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
function Crown() {
  return <svg viewBox="0 0 48 42" aria-hidden="true"><path d="m5 13 10 8 9-15 9 15 10-8-5 22H10L5 13Z" fill="currentColor" opacity=".2"/><path d="m5 13 10 8 9-15 9 15 10-8-5 22H10L5 13Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M11 29h26" stroke="currentColor" strokeWidth="2"/></svg>;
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
    if (result.error) setError(result.data?.wallet_pending ? 'Claim is saved, but wallet credit is pending. Please try again shortly.' : result.error.message);
    else if (result.data?.wallet_credited) { setNotice('Bonus successfully added to your wallet balance.'); await load(); }
    else if (result.data?.wallet_pending) setError('Claim is saved, but wallet credit is pending. Your bonus has not been marked as paid.');
    else { setNotice('Claim status updated.'); await load(); }
    setBusy('');
  };

  const claims = data?.claims ?? [];
  const totalClaimed = claims.reduce((sum: number, item: any) => sum + Number(item.amount_bdt ?? 0), 0);
  const activeClaims = claims.filter((item: any) => item.status === 'credited_turnover_active').length;
  const periodsData = periods.map(item => {
    const row = (data?.periods ?? []).find((x: any) => x.period === item.period);
    const config = row?.config;
    const target = Number(config?.target_wager_bdt ?? 0);
    const progress = Number(row?.progress_wager_bdt ?? 0);
    return { item, row, config, target, progress, pct: target > 0 ? Math.min(100, progress / target * 100) : 0, available: Number(row?.available_bonus_bdt ?? 0), cooldown: !!row?.cooldown_active, enabled: !!config?.enabled };
  });
  const readyCount = periodsData.filter(x => x.enabled && x.available > 0 && !x.cooldown).length;

  return (
    <main className="rr-reward-page">
      <SiteHeader />
      <div className="rr-reward-content">
        <div className="rr-hub-title"><span>MEMBER EXCLUSIVE</span><h1>REWARDS <b>HUB</b></h1><p>Your play. Your progress. Your rewards.</p></div>

        <section className="rr-vip-panel">
          <div className="rr-vip-top"><span className="rr-vip-crown"><Crown/></span><div><small>CASINO REWARDS CLUB</small><strong>VIP REWARD MEMBER</strong></div><span className="rr-vip-tag">EXCLUSIVE</span></div>
          <div className="rr-vip-copy"><span>YOUR REWARD JOURNEY</span><h2>Every wager brings<br/><em>you closer.</em></h2><p>Unlock Daily, Weekly and Monthly bonuses as your verified wagers reach each milestone.</p></div>
          <div className="rr-vip-stats"><div><small>REWARD CYCLES</small><strong>03</strong></div><i/><div><small>READY TO CLAIM</small><strong>{String(readyCount).padStart(2,'0')}</strong></div><i/><div><small>ACTIVE TURNOVER</small><strong>{String(activeClaims).padStart(2,'0')}</strong></div></div>
          <div className="rr-vip-glow" aria-hidden="true"/>
        </section>

        <Link href="/User/My/LevelUp/" className="rr-level-feature">
          <span className="rr-level-icon"><Crown/></span><span className="rr-level-copy"><small>MORE WAYS TO EARN</small><strong>Level Up & Rebate</strong><em>Explore your level rewards and rebate benefits</em></span><b>↗</b>
        </Link>

        {error && <p className="rr-wager-feedback is-error" role="alert">{error}</p>}
        {notice && <p className="rr-wager-feedback" role="status">{notice}</p>}

        <section className="rr-hub-section">
          <div className="rr-hub-section-head"><div><small>YOUR MILESTONES</small><h2>Wager rewards</h2></div><span>01 <i>/</i> 03</span></div>
          <div className="rr-period-stack">
            {periodsData.map(({item,row,config,target,progress,pct,available,cooldown,enabled}) => {
              const canClaim = enabled && available > 0 && !cooldown && !loading && !busy;
              return <article className={'rr-period-panel rr-period-' + item.tone} key={item.period}>
                <div className="rr-period-top"><span>{item.number} / MILESTONE</span><span>{item.cadence}</span></div>
                <div className="rr-period-body">
                  <div className="rr-period-emblem"><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={item.icon}/></svg></div>
                  <div className="rr-period-name"><h3>{item.title}</h3><p>{item.sub}</p><small>{enabled ? 'BONUS ' + config.bonus_percent + '%  ·  ' + config.turnover_multiplier + '× TURNOVER' : 'AWAITING CONFIGURATION'}</small></div>
                  <span className={'rr-period-status' + (enabled ? ' active' : '')}>{enabled ? 'ACTIVE' : 'INACTIVE'}</span>
                </div>
                <div className="rr-period-progress-head"><span>WAGER PROGRESS</span><strong>{pct.toFixed(1)}<small>%</small></strong></div>
                <div className="rr-period-track"><i style={{width:pct+'%'}}/></div>
                <div className="rr-period-values"><span>{money(progress)} <small>COMPLETED</small></span><span>{money(target)} <small>TARGET</small></span></div>
                <div className="rr-period-bottom"><div><small>{cooldown ? 'NEXT CLAIM' : 'AVAILABLE BONUS'}</small><strong>{cooldown ? 'Locked' : money(available)}</strong>{cooldown && <em>{remaining(row?.cooldown_until)}</em>}</div><button type="button" disabled={!canClaim} onClick={()=>void claim(item.period)}>{busy===item.period ? 'Processing…' : cooldown ? 'Claim locked' : available>0 ? 'CLAIM BONUS  ↗' : 'KEEP WAGERING'}</button></div>
              </article>;
            })}
          </div>
        </section>

        <section className="rr-history-panel">
          <div className="rr-hub-section-head"><div><small>YOUR ACTIVITY</small><h2>Claim history</h2></div><span>{claims.length} <i>CLAIMS</i></span></div>
          <div className="rr-history-metrics"><div><small>TOTAL BONUS CLAIMED</small><strong>{money(totalClaimed)}</strong></div><div><small>ACTIVE TURNOVER</small><strong>{String(activeClaims).padStart(2,'0')}</strong></div></div>
          <div className="rr-history-list">{claims.length ? claims.map((claim:any)=><article key={claim.id}><span className="rr-history-emblem"><svg viewBox="0 0 24 24"><RewardIcon name={claim.period==='daily'?'gift':claim.period==='weekly'?'calendar':'medal'}/></svg></span><div><b>{claim.period.charAt(0).toUpperCase()+claim.period.slice(1)} Bonus</b><small>{new Date(claim.created_at).toLocaleString('en-GB')}</small><em>{claim.status.replaceAll('_',' ')}</em></div><strong>{money(claim.amount_bdt)}</strong></article>) : <p>{loading ? 'Loading claim history…' : 'Your reward journey starts with your first claim.'}</p>}</div>
        </section>
        {loading && <p className="rr-wager-loading">Syncing verified wager progress…</p>}
      </div>
    </main>
  );
}
