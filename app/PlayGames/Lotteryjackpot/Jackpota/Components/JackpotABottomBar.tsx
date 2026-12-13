'use client';

type Props = {
  balance: number | null;
  balanceLoading: boolean;
  betAmount: number;
  minBet: number;
  maxBet: number;
  spinning: boolean;
  busy: boolean;
  onBetChange: (value: number) => void;
  onUndo: () => void;
  onDouble: () => void;
  onSpin: () => void;
};

const money = (value: number | null) => value === null ? '—' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function JackpotABottomBar({ balance, balanceLoading, betAmount, minBet, maxBet, spinning, busy, onBetChange, onUndo, onDouble, onSpin }: Props) {
  return (
    <section className="jackpot-a-bottom-wrap">
      <div className="jackpot-a-actions">
        <button type="button" className="jackpot-a-action-button" onClick={onUndo} disabled={spinning || busy} aria-label="Undo bet amount"><span>↶</span><small>UNDO</small></button>
        <button type="button" className="jackpot-a-action-button jackpot-a-double" onClick={onDouble} disabled={spinning || busy || betAmount * 2 > maxBet} aria-label="Double bet and payout"><span>×2</span><small>DOUBLE</small></button>
        <button type="button" className="jackpot-a-spin-button" onClick={onSpin} disabled={spinning || busy || betAmount < minBet || betAmount > maxBet}>
          <span>{spinning || busy ? '…' : '⟳'}</span><strong>{spinning ? 'SPINNING' : busy ? 'PLEASE WAIT' : 'SPIN'}</strong>
        </button>
      </div>
      <div className="jackpot-a-wallet-bar">
        <div><small>WALLET BALANCE</small><strong>{balanceLoading ? 'Loading…' : '৳' + money(balance)}</strong></div>
        <label><small>BET AMOUNT (BDT)</small><input type="number" min={minBet} max={maxBet} step="0.01" value={betAmount} disabled={spinning || busy} onChange={e => onBetChange(Number(e.target.value))} /></label>
      </div>
    </section>
  );
}
