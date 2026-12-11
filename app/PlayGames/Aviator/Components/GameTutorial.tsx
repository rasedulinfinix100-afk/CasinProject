'use client';

export default function GameTutorial({open,onClose}:{open:boolean;onClose:()=>void}) {
  if(!open) return null;
  return <div className="tutorial-backdrop"><div className="tutorial-card"><button type="button" onClick={onClose} aria-label="Close tutorial">×</button><span>QUICK GUIDE</span><h3>How to play</h3>
    <p><strong>1. Choose a Bet slot.</strong> The game has two independent slots: BET 1 (top) and BET 2 (bottom). Set the amount in the slot you want to use.</p>
    <p><strong>2. Place your bet.</strong> Tap BET while the countdown says betting is open. The button shows PROCESSING while the server confirms your request. After the server accepts your bet, the button shows CANCEL until betting closes. When the plane starts flying, it changes to CASH OUT.</p>
    <p><strong>3. Cash out or wait.</strong> While your bet is active and the plane is flying, tap CASH OUT to collect the displayed payout. If the plane crashes first, that stake is lost.</p>
    <p><strong>Cancel:</strong> CANCEL is available only before the round starts. At flight start, the accepted bet becomes active and the button changes to CASH OUT.</p>
    <small>Each accepted bet is debited from your signed-in BDT wallet and settled by the game server. AUTO settings are optional.</small>
  </div></div>;
}
