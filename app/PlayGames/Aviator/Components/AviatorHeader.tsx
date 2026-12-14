'use client';

type Props = {
  balance: number | null;
  balanceLoading: boolean;
  signedIn: boolean;
  onMenu: () => void;
  onChat: () => void;
  menuOpen?: boolean;
  chatOpen?: boolean;
};

export default function AviatorHeader({ balance, balanceLoading, signedIn, onMenu, onChat, menuOpen = false, chatOpen = false }: Props) {
  return (
    <header className="aviator-header">
      <a className="aviator-brand" href="/CasinProject/PlayGames/Aviator/" aria-label="Aviator home">
        <img className="aviator-brand-logo" src="/CasinProject/images/aviator-header-logo.png" alt="AVIATOR" />
      </a>
      <span className="aviator-header-chevron" aria-hidden="true">▼</span>
      <div className="aviator-header-right">
        <div className="aviator-balance">
          <small>{signedIn ? "WALLET BALANCE" : "SIGN IN REQUIRED"}</small>
          <strong>{!signedIn ? "—" : balanceLoading ? "Loading…" : balance === null ? "Unavailable" : balance.toLocaleString("en-US", { maximumFractionDigits: 2 })} <span>BDT</span></strong>
        </div>
        <button className="aviator-icon-button" type="button" aria-label="Game menu" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="aviator-game-menu" onClick={onMenu}>☰</button>
        <button className="aviator-chat-icon" type="button" aria-label="Open game chat" aria-haspopup="dialog" aria-expanded={chatOpen} onClick={onChat}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.4a8.3 8.3 0 0 1-8.7 8.2 9.5 9.5 0 0 1-3.8-.8L3 20l1.3-4.1a7.7 7.7 0 0 1-1.2-4.2 8.3 8.3 0 0 1 8.7-8.2 8.3 8.3 0 0 1 8.7 7.9Z" /></svg>
        </button>
      </div>
    </header>
  );
}
