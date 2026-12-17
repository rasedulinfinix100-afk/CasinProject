"use client";
export default function LimboSettingsModal(p:{open:boolean;onClose:()=>void}) {
  if(!p.open) return null;
  return <div className="limbo-settings-corner-dismiss" onClick={p.onClose}>
    <section className="limbo-settings-corner-card" role="dialog" aria-modal="true" aria-labelledby="limbo-settings-title" onClick={e=>e.stopPropagation()}>
      <header className="limbo-settings-corner-header">
        <h3 id="limbo-settings-title">Game Information</h3>
        <button type="button" onClick={p.onClose} aria-label="Close">×</button>
      </header>
      <div className="limbo-settings-corner-content">
        <section className="limbo-info-section">
          <h4>Free Bet</h4>
          <p className="limbo-freebet-status">No Free Bet Available Now</p>
        </section>
        <section className="limbo-info-section">
          <h4>Bet Limit</h4>
          <div className="limbo-limit-line"><span>Minimum Bet</span><strong>৳1.00</strong></div>
          <div className="limbo-limit-line"><span>Maximum Bet</span><strong>৳10,000.00</strong></div>
          <div className="limbo-limit-line"><span>Target Multiplier</span><strong>1.01x – 1,000,000x</strong></div>
        </section>
        <article className="limbo-info-section limbo-rules-article">
          <h4>Game Rules</h4>
          <p><strong>1. Choose your bet.</strong> Enter an amount from ৳1.00 to ৳10,000.00. All bets are placed in BDT.</p>
          <p><strong>2. Set your target multiplier.</strong> Choose a target from 1.01x up to 1,000,000x. The game displays an estimated win chance for the selected target.</p>
          <p><strong>3. How a round is decided.</strong> Each round produces a result multiplier. If the result multiplier is equal to or higher than your selected target, the bet wins. If it is lower, the bet loses.</p>
          <p><strong>4. Payout.</strong> For a winning bet, the total payout is your stake multiplied by the selected target multiplier. Your net profit is the payout minus your original stake. A losing bet receives no payout.</p>
          <p><strong>5. Win probability.</strong> The game uses a 1% house edge. The theoretical win chance is approximately 99 ÷ target multiplier. For example, a 2.00x target has a 49.5% theoretical win chance; the game may display this rounded to 50%.</p>
          <p><strong>6. Provably fair results.</strong> Results are generated using the Limbo HMAC-SHA256 fairness process with a server seed, client seed and nonce. The server-seed hash is committed before the result. After settlement, use the Fairness button to inspect the seed details and verify the latest result.</p>
          <p><strong>7. Bet processing.</strong> The server confirms bet acceptance, determines the result and settles the payout. Do not submit another bet while the current bet is processing. If a round remains pending after a connection error, use the Bet button's retry flow to reconcile that same request; do not create a duplicate request.</p>
          <p><strong>8. Final result.</strong> The server-confirmed settled result and wallet balance are authoritative. The on-screen animation is only a visual presentation of that result.</p>
          <p className="limbo-rules-note">Please check your bet amount and target multiplier before placing each bet. Play responsibly.</p>
        </article>
      </div>
    </section>
  </div>;
}
