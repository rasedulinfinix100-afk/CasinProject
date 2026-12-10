'use client';

export default function GameTutorial({open,onClose}:{open:boolean;onClose:()=>void}) {
  if(!open) return null;
  return <div className="tutorial-backdrop"><div className="tutorial-card"><button type="button" onClick={onClose} aria-label="Close tutorial">×</button><span>QUICK GUIDE</span><h3>How to play</h3><p>Place a demo bet before the round starts. During flight, cash out before the plane flies away. Each betting slot works independently.</p><small>This is a simulated demo. No real balance or wallet is connected.</small></div></div>;
}
