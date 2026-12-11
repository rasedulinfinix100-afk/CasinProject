'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccountState } from '../../lib/useAccountState';
import { useLanguage } from '../LanguageProvider';
import './PlayerCard.css';

const AVATARS = ['av-1.png', 'av-2.png', 'av-3.png', 'av-4.png', 'av-5.png', 'av-6.png', 'av-7.png', 'av-8.png', 'av-9.png', 'av-10.png', 'av-11.png', 'av-12.png', 'av-13.png', 'av-14.png', 'av-15.png', 'av-16.png', 'av-17.png', 'av-18.png', 'av-19.png', 'av-20.png', 'av-21.png', 'av-22.png', 'av-23.png', 'av-24.png', 'av-25.png', 'av-26.png', 'av-27.png', 'av-28.png', 'av-30.png', 'av-33.png', 'av-34.png', 'av-35.png', 'av-36.png', 'av-37.png', 'av-38.png', 'av-39.png', 'av-40.png', 'av-41.png', 'av-42.png', 'av-43.png', 'av-44.png', 'av-45.png', 'av-46.png', 'av-47.png', 'av-48.png', 'av-49.png', 'av-50.png', 'av-51.png', 'av-52.png', 'av-53.png', 'av-54.png', 'av-55.png', 'av-56.png', 'av-57.png', 'av-58.png', 'av-59.png', 'av-60.png', 'av-61.png', 'av-62.png', 'av-63.png', 'av-64.png', 'av-65.png', 'av-66.png', 'av-67.png', 'av-68.png', 'av-69.png', 'av-70.png', 'av-71.png', 'av-72.png'];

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
      const saved = localStorage.getItem(`casino:profile-avatar:v1:${account.userId}`);
      setSelectedAvatar(saved && AVATARS.includes(saved) ? saved : null);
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
            <img src={`/CasinProject/images/avatars/${selectedAvatar}`} alt="" />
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
              {AVATARS.map((filename) => (
                <button
                  type="button"
                  key={filename}
                  className={`avatar-picker-option${selectedAvatar === filename ? ' is-selected' : ''}`}
                  onClick={() => chooseAvatar(filename)}
                  aria-label={`Select avatar ${filename.replace('av-', '').replace('.png', '')}`}
                  aria-pressed={selectedAvatar === filename}
                >
                  <img src={`/CasinProject/images/avatars/${filename}`} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
