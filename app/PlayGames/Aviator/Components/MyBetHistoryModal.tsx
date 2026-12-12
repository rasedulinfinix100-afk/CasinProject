'use client';

import type { RoundHistoryItem } from './aviator.types';
import './styles/MyBetHistoryModal.css';

type BetHistoryItem = {
  id: string;
  round_id: string;
  round_no: number;
  stake_bdt: number | string;
  status: string;
  cashout_multiplier: number | string | null;
  payout_bdt: number | string | null;
  created_at: string;
};

type MyBetHistoryModalProps = {
  bets: BetHistoryItem[];
  rounds: RoundHistoryItem[];
  onClose: () => void;
  onVerifyProof: (roundId: string, roundNo: number, multiplier: number | null) => void;
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { time: '--:--', date: '-- -- --' };
  const pad = (part: number) => String(part).padStart(2, '0');
  return {
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    date: `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${String(date.getFullYear()).slice(-2)}`,
  };
}

function formatAmount(value: number | string | null | undefined) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toFixed(2) : '—';
}

function ShieldCheck() {
  return (
    <svg className="my-bet-history-shield" viewBox="0 0 32 36" aria-hidden="true">
      <path d="M16 2 29 7v10c0 8-5.4 13.2-13 17C8.4 30.2 3 25 3 17V7L16 2Z" />
      <path d="m9 18 4.5 4.5L23 13" />
    </svg>
  );
}

export default function MyBetHistoryModal({ bets, rounds, onClose, onVerifyProof }: MyBetHistoryModalProps) {
  const roundMultipliers = new Map(rounds.map((round) => [Number(round.id), Number(round.multiplier)]));
  const latestTwentyBets = [...bets]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 20);

  return (
    <div className="my-bet-history-backdrop" onMouseDown={onClose}>
      <section
        className="my-bet-history-modal"
        role="dialog"
        aria-modal="true"
        aria-label="My bet history"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="my-bet-history-header">
          <h2>MY BET HISTORY</h2>
          <button type="button" onClick={onClose} aria-label="Close bet history">×</button>
        </header>

        <div className="my-bet-history-scroll">
          <div className="my-bet-history-columns" aria-hidden="true">
            <span>Date</span>
            <span>Bet BDT</span>
            <span>X</span>
            <span>Cash out BDT</span>
            <span />
          </div>

          {latestTwentyBets.length ? (
            <>
            <div className="my-bet-history-rows">
              {latestTwentyBets.map((bet) => {
                const cashedOut = bet.status === 'cashed_out';
                const date = formatDate(bet.created_at);
                const multiplier = cashedOut
                  ? Number(bet.cashout_multiplier)
                  : roundMultipliers.get(Number(bet.round_no));
                const hasMultiplier = typeof multiplier === 'number' && Number.isFinite(multiplier);
                const multiplierClass = !hasMultiplier
                  ? ''
                  : multiplier < 2 ? 'is-low' : multiplier < 10 ? 'is-medium' : 'is-high';

                return (
                  <div className={`my-bet-history-row ${cashedOut ? 'is-cashed-out' : 'is-not-cashed-out'}`} key={bet.id}>
                    <span className="my-bet-history-date">
                      <strong>{date.time}</strong>
                      <small>{date.date}</small>
                    </span>
                    <strong className="my-bet-history-amount">{formatAmount(bet.stake_bdt)}</strong>
                    <span className="my-bet-history-multiplier">
                      <strong className={multiplierClass}>{hasMultiplier ? `${multiplier.toFixed(2)}x` : '—'}</strong>
                    </span>
                    <strong className="my-bet-history-payout">
                      {cashedOut ? formatAmount(bet.payout_bdt) : ''}
                    </strong>
                    <span className="my-bet-history-proof"><button type="button" onClick={() => onVerifyProof(bet.round_id, bet.round_no, hasMultiplier ? multiplier : null)} aria-label={'Verify fairness for round ' + bet.round_no}><ShieldCheck /></button></span>
                  </div>
                );
              })}
            </div>
            <p className="my-bet-history-fairness-note">
              For transparency and easy verification, this page shows your 20 most recent bet results. Each available round proof can be checked independently. Older results are not shown in this view.
            </p>
            </>
          ) : (
            <p className="my-bet-history-empty">No bets placed yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
