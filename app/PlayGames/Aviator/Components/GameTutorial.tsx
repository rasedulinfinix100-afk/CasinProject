'use client';

export default function GameTutorial({open,onClose}:{open:boolean;onClose:()=>void}) {
  if(!open) return null;
  return <div className="tutorial-backdrop"><div className="tutorial-card"><button type="button" onClick={onClose} aria-label="Close tutorial">×</button><span>QUICK GUIDE</span><h3>How to play</h3><p>Place a BDT bet during the betting countdown. During flight, cash out before the plane crashes. Each betting slot works independently.</p><small>Accepted bets are debited from your signed-in wallet and settled by the game server.</small></div></div>;
}
