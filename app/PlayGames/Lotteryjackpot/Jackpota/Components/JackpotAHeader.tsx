'use client';

type Props = { onSettings: () => void; gameEnabled: boolean };

export default function JackpotAHeader({ onSettings, gameEnabled }: Props) {
  return (
    <header className="jackpot-a-header">
      <a className="jackpot-a-brand" href="/CasinProject/PlayGames/Lotteryjackpot/Jackpota/">
        <span className="jackpot-a-brand-mark">★</span>
        <span><strong>JACKPOT A</strong><small>WHEEL LOTTERY</small></span>
      </a>
      <span className={`jackpot-a-live ${gameEnabled ? 'is-live' : ''}`} aria-label={gameEnabled ? 'Game live' : 'Game paused'}><i /></span>
      <button className="jackpot-a-settings-button" type="button" onClick={onSettings} aria-label="Open game settings">⚙</button>
    </header>
  );
}
