'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAccountState } from '../../lib/useAccountState';
import { useLanguage } from '../LanguageProvider';
import './PlayerCard.css';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../../lib/profileAvatars';

function formatJoinedDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export default function PlayerCard() {
  const account = useAccountState();
  const { t } = useLanguage();
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [joinedAt, setJoinedAt] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!account.userId) {
      setSelectedAvatar(null);
      setJoinedAt(null);
      setBalance(null);
      return;
    }
    try {
      const saved = localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setSelectedAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch {
      setSelectedAvatar(null);
    }

    let active = true;
    setJoinedAt(null);
    setBalance(null);
    void (async () => {
      const [{ data: sessionResult }, { data: walletData, error: walletError }] = await Promise.all([
        supabase.auth.getSession(),
        supabase.functions.invoke('withdrawal-api', { body: { action: 'history' } }),
      ]);
      if (!active) return;
      const session = sessionResult.session;
      if (session?.user.id === account.userId) {
        setJoinedAt(session.user.created_at ?? null);
      }
      if (!walletError && walletData && Number.isFinite(Number(walletData.balance))) {
        setBalance(Number(walletData.balance));
      }
    })();

    return () => { active = false; };
  }, [account.userId]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [pickerOpen]);

  function chooseAvatar(filename: string) {
    if (!account.userId) return;
    try {
      localStorage.setItem(getProfileAvatarStorageKey(account.userId), filename);
      setSelectedAvatar(filename);
    } catch {
      setSelectedAvatar(filename);
    }
    setPickerOpen(false);
  }

  async function copyGameId() {
    if (!account.gameId) return;
    try {
      await navigator.clipboard.writeText(account.gameId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <section className="player-card player-card--premium" aria-label={t('Player account information')}>
        <button
          className="player-avatar player-avatar-button"
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label={t('Choose profile avatar')}
          title={t('Choose profile avatar')}
        >
          {selectedAvatar ? (
            <img src={getProfileAvatarUrl(selectedAvatar)} alt="" />
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          )}
          <span className="player-avatar-edit" aria-hidden="true">✎</span>
        </button>

        <div className="player-card-details">
          <div className="player-vip-badge" aria-label="VIP 3">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 3h12v5l3 3v7l-5 3-4 8-4-8-5-3v-7l3-3z" fill="currentColor" opacity=".2"/><path d="M10 3h12v5l3 3v7l-5 3-4 8-4-8-5-3v-7l3-3zM10 8h12M7 11h18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><circle cx="16" cy="14" r="5" fill="currentColor" opacity=".45"/></svg>
            <strong>VIP3</strong>
          </div>

          <div className="player-game-id-row">
            <strong>{account.loading ? '…' : account.gameId ?? '—'}</strong>
            <button type="button" onClick={() => void copyGameId()} disabled={!account.gameId} aria-label={copied ? t('Copied') : t('Copy Game ID')} title={copied ? t('Copied') : t('Copy Game ID')}>
              {copied ? '✓' : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="13" height="16" rx="2"/><path d="M5 7v14h13"/></svg>}
            </button>
          </div>

          <div className="player-nickname-row">
            <span>{t('Nickname')}: <strong>{account.fullName || t('Not set')}</strong></span>
            <span className="player-nickname-edit" aria-hidden="true">✎</span>
          </div>

          <div className="player-joined-row">
            <span>{t('Joined')}: <strong>{formatJoinedDate(joinedAt)}</strong></span>
          </div>
        </div>

        <div className="player-card-balance" aria-label={t('Wallet balance')}>
          {balance === null ? (
            <span className="player-balance-skeleton" role="status" aria-label={t('Loading balance')}><i/><i/><i/></span>
          ) : (
            <strong>৳ {balance.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          )}
        </div>
      </section>

      {pickerOpen && (
        <div className="avatar-picker-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPickerOpen(false);
        }}>
          <section className="avatar-picker" role="dialog" aria-modal="true" aria-labelledby="avatar-picker-title">
            <div className="avatar-picker-header">
              <div>
                <h2 id="avatar-picker-title">{t('Choose Avatar')}</h2>
                <p>{t('Select a profile picture')}</p>
              </div>
              <button type="button" className="avatar-picker-close" onClick={() => setPickerOpen(false)} aria-label={t('Close')}>×</button>
            </div>
            <div className="avatar-picker-grid">
              {PROFILE_AVATARS.map((filename) => (
                <button
                  type="button"
                  key={filename}
                  className={`avatar-picker-option${selectedAvatar === filename ? ' is-selected' : ''}`}
                  onClick={() => chooseAvatar(filename)}
                  aria-label={`Select avatar ${filename.replace('av-', '').replace('.png', '')}`}
                  aria-pressed={selectedAvatar === filename}
                >
                  <img src={getProfileAvatarUrl(filename)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
