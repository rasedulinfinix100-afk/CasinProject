'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAccountState } from '../../lib/useAccountState';
import { useLanguage } from '../LanguageProvider';
import { rewardEngineRequest } from '../../lib/aviatorAdmin';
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
  const [copied, setCopied] = useState(false);
  const [currentTier, setCurrentTier] = useState<{name:string;image:string}|null>(null);

  useEffect(() => {
    if (!account.userId) {
      setSelectedAvatar(null);
      setJoinedAt(null);
      return;
    }
    try {
      const saved = localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setSelectedAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch {
      setSelectedAvatar(null);
    }

    setJoinedAt(null);
    // Account creation timestamp is already part of the authenticated session metadata.
    // No wallet/balance API is called from the profile card.
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id === account.userId) {
        setJoinedAt(data.session.user.created_at ?? null);
      }
    })();

  }, [account.userId]);

  useEffect(() => {
    let active = true;
    setCurrentTier(null);
    if (!account.userId) return () => { active = false; };
    void (async () => {
      const result = await rewardEngineRequest({ action: 'player_summary' });
      if (!active || result.error || !result.data) return;
      const summary = result.data as { current_level?: number|string; levels?: Array<{level_number:number;level_name:string}> };
      const row = (summary.levels ?? []).find((level) => Number(level.level_number) === Number(summary.current_level));
      const tier = String(row?.level_name ?? '').trim().toLowerCase();
      const assets: Record<string,{name:string;image:string}> = {
        bronze:{name:'Bronze',image:'/images/level-badges/bronze.png'},
        silver:{name:'Silver',image:'/images/level-badges/silver.png'},
        gold:{name:'Gold',image:'/images/level-badges/gold.png'},
        platinum:{name:'Platinum',image:'/images/level-badges/platinum.png'},
        diamond:{name:'Diamond',image:'/images/level-badges/diamond.png'},
        obsidian:{name:'Obsidian',image:'/images/level-badges/obsidian.png'},
        obal:{name:'Obal',image:'/images/level-badges/obal.png'},
        opal:{name:'Obal',image:'/images/level-badges/obal.png'},
        plutonium:{name:'Plutonium',image:'/images/level-badges/plutonium.png'}
      };
      const found = assets[tier];
      if (found) setCurrentTier(found);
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
        </button>

        <div className="player-card-details">
          {currentTier && (
            <div className="player-vip-badge player-tier-badge" aria-label={currentTier.name}>
              <img src={currentTier.image} alt="" />
              <strong>{currentTier.name}</strong>
            </div>
          )}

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
