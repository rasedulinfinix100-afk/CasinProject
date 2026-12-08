'use client';

import { useAccountState } from '../../lib/useAccountState';
import './PlayerCard.css';

export default function PlayerCard() {
  const account = useAccountState();
  return (
    <section className="player-card" aria-label="Player information">
      <div className="player-avatar" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
      </div>
      <div className="player-identity">
        <strong>{account.loading ? 'Loading account…' : 'Casino Player'}</strong>
        <span>Game ID: {account.gameId ?? '—'}</span>
      </div>
      <span className="player-chevron" aria-hidden="true">›</span>
    </section>
  );
}
