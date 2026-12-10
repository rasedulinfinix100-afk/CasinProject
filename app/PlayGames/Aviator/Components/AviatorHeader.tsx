'use client';

type Props = { demoCredits: number; onMenu: () => void };

export default function AviatorHeader({ demoCredits, onMenu }: Props) {
  return (
    <header className="aviator-header">
      <a className="aviator-brand" href="/CasinProject/PlayGames/Aviator/">
        <span>AVIATOR</span>
        <i>DEMO</i>
      </a>
      <span className="aviator-header-chevron" aria-hidden="true">▼</span>
      <div className="aviator-header-right">
        <div className="aviator-balance"><small>DEMO CREDITS</small><strong>{demoCredits.toLocaleString('en-US', { maximumFractionDigits: 2 })} <span>BDT</span></strong></div>
        <button className="aviator-icon-button" type="button" aria-label="Game menu" onClick={onMenu}>☰</button>
        <span className="aviator-chat-icon" aria-hidden="true">◌</span>
      </div>
    </header>
  );
}
