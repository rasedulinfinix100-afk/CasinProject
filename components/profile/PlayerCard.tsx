'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import { useAccountState } from '../../lib/useAccountState';
import { useLanguage } from '../LanguageProvider';
import { loadPlayerTierForUser } from '../../lib/playerRewardSummaryCache';
import './PlayerCard.css';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../../lib/profileAvatars';

export default function PlayerCard() {
  const account = useAccountState();
  const { t } = useLanguage();
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentTier, setCurrentTier] = useState<{name:string;image:string}|null>(null);

  useEffect(() => {
    if (!account.userId) {
      setSelectedAvatar(null);
      return;
    }
    try {
      const saved = localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setSelectedAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch {
      setSelectedAvatar(null);
    }


  }, [account.userId]);

  useEffect(() => {
    let active = true;
    setCurrentTier(null);
    if (!account.userId) return () => { active = false; };

    void loadPlayerTierForUser(account.userId).then((tier) => {
      if (active) setCurrentTier(tier);
    }).catch(() => {
      // The cache helper records the attempt so this session does not spam retries.
    });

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
        </button>

        <div className="player-card-details">
          {currentTier && (
            <Link href="/User/My/LevelUp/" className="player-vip-badge player-tier-badge player-tier-badge-link" aria-label={`Open ${currentTier.name} level details`}>
              <img src={currentTier.image} alt="" />
              <strong>{currentTier.name}</strong>
            </Link>
          )}

          <div className="player-game-id-row">
            <strong>{account.loading ? '…' : account.gameId ?? '—'}</strong>
            <button type="button" onClick={() => void copyGameId()} disabled={!account.gameId} aria-label={copied ? t('Copied') : t('Copy Game ID')} title={copied ? t('Copied') : t('Copy Game ID')}>
              {copied ? '✓' : <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="3.5" width="12" height="14" rx="1.8"/><rect x="3.5" y="7.5" width="12" height="14" rx="1.8"/></svg>}
            </button>
          </div>

          <div className="player-nickname-row">
            <span>{t('Name')}: <strong>{account.fullName || t('Not set')}</strong></span>
          </div>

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
