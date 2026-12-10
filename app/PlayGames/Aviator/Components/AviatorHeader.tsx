'use client';

type Props = { demoCredits: number; onMenu: () => void };

export default function AviatorHeader({ demoCredits, onMenu }: Props) {
  return (
    <header className="aviator-header">
      <a className="aviator-brand" href="/CasinProject/PlayGames/Aviator/">
        <span className="aviator-brand-mark">✈</span>
        <span>AVIATOR</span>
        <i>DEMO</i>
      </a>
      <div className="aviator-header-right">
        <div className="aviator-balance"><small>DEMO CREDITS</small><strong>{demoCredits.toLocaleString('en-US', { maximumFractionDigits: 2 })} <span>BDT</span></strong></div>
        <button className="aviator-icon-button" type="button" aria-label="Game menu" onClick={onMenu}>☰</button>
      </div>
    </header>
  );
}
