'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccountState } from '../../lib/useAccountState';
import { useLanguage } from '../LanguageProvider';
import './PlayerCard.css';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../../lib/profileAvatars';


export default function PlayerCard() {
  const account = useAccountState();
  const { t } = useLanguage();
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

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
      localStorage.setItem(`casino:profile-avatar:v1:${account.userId}`, filename);
      setSelectedAvatar(filename);
      setPickerOpen(false);
    } catch {
      // Keep the selected avatar visible for this page even if storage is unavailable.
      setSelectedAvatar(filename);
      setPickerOpen(false);
    }
  }

  return (
    <>
      <div className="player-card">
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
        <Link className="player-identity player-identity-link" href="/User/Account/Profiles/Submit-Details/">
          <strong>{account.loading ? t('Loading account…') : t('Your Account')}</strong>
          <span>{t('Game ID')}: {account.gameId ?? '—'}</span>
        </Link>
        <Link className="player-chevron" href="/User/Account/Profiles/Submit-Details/" aria-label={t('Open account details')}>›</Link>
      </div>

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
