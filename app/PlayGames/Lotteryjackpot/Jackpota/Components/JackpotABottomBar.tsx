'use client';

type Props = {
  balance: number | null;
  balanceLoading: boolean;
  betAmount: number;
  minBet: number;
  maxBet: number;
  spinning: boolean;
  busy: boolean;
  selectedCount: number;
  totalBet: number;
  canUndo: boolean;
  canDouble: boolean;
  onBetChange: (value: number) => void;
  onUndo: () => void;
  onDouble: () => void;
  onSpin: () => void;
};

const money = (value: number | null) => value === null ? '—' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function JackpotABottomBar({ balance, balanceLoading, betAmount, minBet, maxBet, spinning, busy, selectedCount, totalBet, canUndo, canDouble, onBetChange, onUndo, onDouble, onSpin }: Props) {
  return (
    <section className="jackpot-a-bottom-wrap">
      <div className="jackpot-a-actions">
        <button type="button" className="jackpot-a-action-button" onClick={onUndo} disabled={spinning || busy || !canUndo} aria-label="Undo last selected prize row"><span>↶</span><small>UNDO</small></button>
        <button type="button" className="jackpot-a-action-button jackpot-a-double" onClick={onDouble} disabled={spinning || busy || !canDouble} aria-label="Double each selected row bet and payout"><span>×2</span><small>DOUBLE</small></button>
        <button type="button" className="jackpot-a-spin-button" onClick={onSpin} disabled={spinning || busy || selectedCount===0 || betAmount < minBet || betAmount > maxBet}>
          <span>{spinning || busy ? '…' : '⟳'}</span><strong>{spinning ? 'SPINNING' : busy ? 'PLEASE WAIT' : 'SPIN'}</strong>
        </button>
      </div>
      <div className="jackpot-a-total-bet"><span>{selectedCount} ROW{selectedCount===1?'':'S'} SELECTED</span><strong>TOTAL BET ৳{money(totalBet)}</strong></div>
      <div className="jackpot-a-wallet-bar">
        <div><small>WALLET BALANCE</small><strong>{balanceLoading ? 'Loading…' : '৳' + money(balance)}</strong></div>
        <label><small>BET PER SELECTED ROW (BDT)</small><input type="number" min={minBet} max={maxBet} step="0.01" value={betAmount} disabled={spinning || busy} onChange={e => onBetChange(Number(e.target.value))} /></label>
      </div>
    </section>
  );
}
