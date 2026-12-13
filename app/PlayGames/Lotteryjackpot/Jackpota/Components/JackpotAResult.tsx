'use client';

type Props = {
  open: boolean;
  spin: any;
  player: { name: string; phone: string; gameId: string };
  onClose: () => void;
};

export default function JackpotAResult({ open, spin, player, onClose }: Props) {
  if (!open || !spin) return null;
  const prize = Number(spin.prize_bdt ?? 0);
  const payout = Number(spin.payout_bdt ?? 0);
  const selected = Array.isArray(spin.selected_segments) && spin.selected_segments.some((item:any)=>Number(item.segment_index)===Number(spin.segment_index));
  const won = selected && payout>0;
  return (
    <div className="jackpot-a-overlay" role="presentation">
      <section className="jackpot-a-modal jackpot-a-result-modal" role="dialog" aria-modal="true" aria-label="Spin result">
        <div className="jackpot-a-result-star">★</div>
        <small>JACKPOT A RESULT</small>
        <h2>{prize === 0 ? 'ZERO SEGMENT' : won ? 'CONGRATULATIONS' : 'UNSELECTED PRIZE ROW'}</h2>
        <strong className={`jackpot-a-result-prize ${prize === 0 ? 'is-zero' : ''}`}>{prize === 0 ? '৳0' : '৳' + prize.toLocaleString('en-US')}</strong>
        <div className="jackpot-a-result-payout"><span>Total stake</span><b>৳{Number(spin.stake_bdt||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></div><div className="jackpot-a-result-payout"><span>Wallet payout</span><b>৳{payout.toLocaleString('en-US', {minimumFractionDigits:2,maximumFractionDigits:2})}</b></div>
        <div className="jackpot-a-player-details">
          <div><small>NAME</small><strong>{player.name || 'Player'}</strong></div>
          <div><small>MOBILE</small><strong>{player.phone || '—'}</strong></div>
          <div><small>GAME ID</small><strong>{player.gameId || '—'}</strong></div>
        </div>
        <p className="jackpot-a-proof-hash">Server seed hash: {String(spin.server_seed_hash || '').slice(0, 22)}…</p>
        <button className="jackpot-a-primary-button" onClick={onClose}>CONTINUE</button>
      </section>
    </div>
  );
}
