"use client";
type Props = {
  betAmount: string; setBetAmount: (value: string) => void;
  targetMultiplier: number; onTargetChange: (value: string) => void;
  chance: number; balance: number; profit: number;
  isRolling: boolean; pending: boolean; errorMsg: string; onPlay: () => void;
};
export default function LimboBetControls(p: Props) {
  const locked = p.isRolling || p.pending;
  return <>
    {p.errorMsg && <div style={{background:"rgba(255,77,77,0.1)",color:"#ff4d4d",padding:"10px",borderRadius:"6px",marginBottom:"15px",fontSize:"13px",textAlign:"center"}}>{p.errorMsg}</div>}
    <div className="limbo-inputs-grid">
      <div className="limbo-input-group"><label>Target Multiplier</label>
        <div className={`limbo-input-wrapper ${locked ? "disabled" : ""}`}>
          <input type="number" min="1.01" step="0.01" value={p.targetMultiplier} onChange={e=>p.onTargetChange(e.target.value)} disabled={locked}/><span>x</span>
        </div>
      </div>
      <div className="limbo-input-group"><label>Win Chance</label>
        <div className="limbo-input-wrapper"><input type="number" value={p.chance.toFixed(2)} readOnly/><span>%</span></div>
      </div>
    </div>
    <button className={`limbo-bet-btn ${p.isRolling ? "rolling" : ""}`} onClick={p.onPlay} disabled={p.isRolling}>
      {p.isRolling ? "Playing..." : p.pending ? "Retry Pending Round" : "Bet"}
    </button>
    <div className="limbo-amount-section">
      <div className="limbo-amount-group">
        <div className="limbo-label-row"><label>Bet Amount</label><span className="limbo-currency">Balance: {p.balance.toFixed(2)} BDT</span></div>
        <div className={`limbo-amount-input-wrap ${locked ? "disabled" : ""}`}>
          <span style={{color:"var(--limbo-muted)",fontSize:"1.1rem",fontWeight:"bold",marginRight:"8px"}}>৳</span>
          <input type="number" min="1" step="0.01" value={p.betAmount} onChange={e=>p.setBetAmount(e.target.value)} placeholder="0.00" disabled={locked}/>
          <div className="limbo-quick-btns">
            <button type="button" onClick={()=>p.setBetAmount((Number(p.betAmount)/2).toFixed(2))} disabled={locked}>½</button>
            <button type="button" onClick={()=>p.setBetAmount((Number(p.betAmount)*2).toFixed(2))} disabled={locked}>2x</button>
          </div>
        </div>
      </div>
      <div className="limbo-amount-group">
        <div className="limbo-label-row"><label>Profit</label><span className="limbo-currency">BDT</span></div>
        <div className="limbo-amount-input-wrap"><span style={{color:"var(--limbo-muted)",fontSize:"1.1rem",fontWeight:"bold",marginRight:"8px"}}>৳</span>
          <input type="number" value={p.profit.toFixed(2)} readOnly placeholder="0.00"/>
        </div>
      </div>
    </div>
    <div className="limbo-bottom-tabs">
      <button className="active" type="button">Manual</button>
      <button type="button" disabled aria-disabled="true" title="Automatic betting is unavailable">Auto</button>
    </div>
  </>;
}
