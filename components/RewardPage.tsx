'use client';

import { useCallback, useEffect, useState } from 'react';
import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';
import Link from 'next/link';
import { wagerBonusRequest } from '../lib/aviatorAdmin';
import { invalidateRewardSummaries, loadRewardLevelSummary, loadRewardWagerSummary } from '../lib/rewardPageSummaryCache';
import { useAccountState } from '../lib/useAccountState';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../lib/profileAvatars';
import './RewardPage.css';
import {useLanguage} from './LanguageProvider';

const periods = [
  { period: 'daily', title: 'Daily Bonus', sub: '24-hour reward cycle', icon: 'gift', tone: 'daily', cadence: 'EVERY 24 HOURS', number: '01' },
  { period: 'weekly', title: 'Weekly Bonus', sub: 'Your weekly milestone', icon: 'calendar', tone: 'weekly', cadence: 'EVERY 7 DAYS', number: '02' },
  { period: 'monthly', title: 'Monthly Bonus', sub: 'Your monthly milestone', icon: 'medal', tone: 'monthly', cadence: 'EVERY 30 DAYS', number: '03' },
];
const money = (v: unknown) => '৳' + Number(v ?? 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const remaining = (date: string | null | undefined, t: (value: string) => string) => {
  if (!date) return '';
  const ms = Math.max(0, new Date(date).getTime() - Date.now());
  if (!ms) return '';
  const hours = Math.floor(ms / 3600000), days = Math.floor(hours / 24), minutes = Math.floor((ms % 3600000) / 60000);
  return days ? `${t('Available in')} ${days}${t('d')} ${hours % 24}${t('h')}` : hours ? `${t('Available in')} ${hours}${t('h')} ${minutes}${t('m')}` : `${t('Available in')} ${minutes}${t('m')}`;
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
  const {t}=useLanguage();
  const account = useAccountState();
  const [levelData, setLevelData] = useState<any>(null);
  const [profileAvatar, setProfileAvatar] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [levelLoading, setLevelLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    if (!account.userId) return;
    setLoading(true); setError('');
    if (force) invalidateRewardSummaries(account.userId);
    const result = await loadRewardWagerSummary(account.userId);
    if (result.error) setError(result.error.message);
    else setData(result.data);
    setLoading(false);
  }, [account.userId]);

  const loadLevelData = useCallback(async (force = false) => {
    if (!account.userId) return;
    setLevelLoading(true);
    if (force) invalidateRewardSummaries(account.userId);
    const result = await loadRewardLevelSummary(account.userId);
    if (!result.error) setLevelData(result.data);
    else setError((current) => current || result.error!.message);
    setLevelLoading(false);
  }, [account.userId]);

  useEffect(() => {
    if (account.loading) return;
    if (!account.userId) { setLoading(false); setLevelLoading(false); setData(null); setLevelData(null); return; }
    void load();
    void loadLevelData();
  }, [account.loading, account.userId, load, loadLevelData]);
  useEffect(() => {
    if (!account.userId) { setProfileAvatar(null); return; }
    try {
      const saved = localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setProfileAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch { setProfileAvatar(null); }
  }, [account.userId]);
  useEffect(() => {
    document.body.classList.add('rr-reward-performance-mode');
    return () => document.body.classList.remove('rr-reward-performance-mode');
  }, []);

  const claim = async (period: string) => {
    setBusy(period); setError(''); setNotice('');
    const result = await wagerBonusRequest({ action: 'claim', period, idempotency_key: crypto.randomUUID() });
    if (result.error) setError(result.data?.wallet_pending ? t('Claim is saved, but wallet credit is pending. Please try again shortly.') : result.error.message);
    else if (result.data?.wallet_credited) { setNotice(t('Bonus successfully added to your wallet balance.')); await load(true); await loadLevelData(true); }
    else if (result.data?.wallet_pending) setError(t('Claim is saved, but wallet credit is pending. Your bonus has not been marked as paid.'));
    else { setNotice(t('Claim status updated.')); await load(); }
    setBusy('');
  };

  const claims = data?.claims ?? [];
  const totalClaimed = claims.reduce((sum: number, item: any) => sum + Number(item.amount_bdt ?? 0), 0);
  const totalRemainingTurnover = claims.reduce((sum: number, item: any) => {
    if (item.status !== 'credited_turnover_active') return sum;
    return sum + Math.max(0, Number(item.turnover_required_bdt ?? 0) - Number(item.turnover_progress_bdt ?? 0));
  }, 0);
  const periodsData = periods.map(item => {
    const row = (data?.periods ?? []).find((x: any) => x.period === item.period);
    const config = row?.config;
    const target = Number(config?.target_wager_bdt ?? 0);
    const progress = Number(row?.progress_wager_bdt ?? 0);
    return { item, row, config, target, progress, pct: target > 0 ? Math.min(100, progress / target * 100) : 0, available: Number(row?.available_bonus_bdt ?? 0), cooldown: !!row?.cooldown_active, enabled: !!config?.enabled };
  });
  const selected = periodsData.find(x => x.item.period === selectedPeriod);

  return (
    <>
    <main className="rr-reward-page">
      <SiteHeader />
      <div className="rr-reward-content">
        <section className="rr-reward-member-card" aria-label={t("Live member level")}>
          <div className="rr-member-top">
            <div className="rr-member-avatar">{profileAvatar ? <img src={getProfileAvatarUrl(profileAvatar)} alt="" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>}</div>
            <div className="rr-member-identity"><strong>{account.fullName || t('Player')}</strong><span>{account.gameId || '—'}</span></div>
            <span className="rr-member-tier">{t(String((levelData?.levels ?? []).find((l:any)=>Number(l.level_number)===Number(levelData?.current_level))?.level_name ?? 'Member'))}</span>
          </div>
          <div className="rr-member-level-line"><span>{t('LEVEL')} {Number(levelData?.current_level ?? 0)} <i>→</i> {t('LEVEL')} {Number(levelData?.current_level ?? 0)+1}</span><strong>{Math.round(Math.min(100, Number(levelData?.total_wager_bdt ?? 0) / Math.max(1, Number((levelData?.levels ?? []).find((l:any)=>!l.reached)?.cumulative_wager_required_bdt ?? 0)) * 100))}%</strong></div>
          <div className="rr-member-progress"><i style={{width:Math.min(100, Number(levelData?.total_wager_bdt ?? 0) / Math.max(1, Number((levelData?.levels ?? []).find((l:any)=>!l.reached)?.cumulative_wager_required_bdt ?? 0)) * 100)+'%'}}/></div>
          <div className="rr-member-progress-foot"><span>{money(levelData?.total_wager_bdt)} {t('wager completed')}</span><span>{money((levelData?.levels ?? []).find((l:any)=>!l.reached)?.cumulative_wager_required_bdt ?? 0)} {t('target')}</span></div>
        </section>
        {error && <p className="rr-wager-feedback is-error" role="alert">{error}</p>}
        {notice && <p className="rr-wager-feedback" role="status">{notice}</p>}

        <section className="rr-reward-selector" aria-label={t('Choose bonus period')}>
          {periodsData.map(({item, enabled}) => (
            <button type="button" key={item.period} className={'rr-period-choice' + (selectedPeriod === item.period ? ' is-selected' : '')} aria-pressed={selectedPeriod === item.period} onClick={() => setSelectedPeriod(selectedPeriod === item.period ? null : item.period)}>
              <span className="rr-choice-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><RewardIcon name={item.icon}/></svg></span>
              <strong>{t(item.title)}</strong>
              <small>{enabled ? t('AVAILABLE') : t('INACTIVE')}</small>
            </button>
          ))}
        </section>

        {selected && (
          <section className="rr-selected-progress" aria-live="polite">
            <div className="rr-selected-heading"><div><small>{t(selected.item.title).toUpperCase()} {t('WAGER TARGET')}</small><h2>{t("Wager Progress")}</h2></div><strong>{selected.pct.toFixed(1)}<small>%</small></strong></div>
            <div className="rr-selected-track"><i style={{width:selected.pct+'%'}}/></div>
            <div className="rr-selected-values"><span>{money(selected.progress)} <small>{t('COMPLETED')}</small></span><span>{money(selected.target)} <small>{t('TARGET')}</small></span></div>
            <div className="rr-selected-action"><div><small>{selected.cooldown ? t('NEXT CLAIM') : t('AVAILABLE BONUS')}</small><strong>{selected.cooldown ? t('Locked') : money(selected.available)}</strong>{selected.cooldown && <em>{remaining(selected.row?.cooldown_until, t)}</em>}</div><button type="button" disabled={!selected.enabled || selected.available <= 0 || selected.cooldown || loading || !!busy} onClick={() => void claim(selected.item.period)}>{busy === selected.item.period ? t('Processing…') : selected.cooldown ? t('Claim locked') : selected.available > 0 ? t('CLAIM BONUS') : t('KEEP WAGERING')}</button></div>
          </section>
        )}

        <section className="rr-reward-summary" aria-label="Reward totals">
          <div><small>{t('TOTAL CLAIM AMOUNT')}</small><strong>{money(totalClaimed)}</strong></div>
          <span className="rr-summary-divider"/>
          <div><small>{t('TURNOVER')}</small><strong>{money(totalRemainingTurnover)}</strong></div>
        </section>
        {(loading || levelLoading) && <p className="rr-wager-loading">{t("Syncing verified wager progress…")}</p>}
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
