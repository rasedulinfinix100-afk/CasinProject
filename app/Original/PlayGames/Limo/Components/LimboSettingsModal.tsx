"use client";
export default function LimboSettingsModal(p: {
  open:boolean; instantBet:boolean; soundEnabled:boolean; setInstantBet:(v:boolean)=>void;
  setSoundEnabled:(v:boolean)=>void; onClose:()=>void; onHistory:()=>void;
}) {
  if(!p.open) return null;
  return <div className="limbo-modal-overlay" onClick={p.onClose}>
    <div className="limbo-modal-content" onClick={e=>e.stopPropagation()}>
      <div className="limbo-modal-header"><h3>Settings</h3><button onClick={p.onClose}>✕</button></div>
      <div className="limbo-modal-body">
        <div className="limbo-setting-row"><span>Instant Bet (Turbo)</span>
          <div className={`toggle-switch ${p.instantBet?"active":""}`} onClick={()=>p.setInstantBet(!p.instantBet)}><div className="toggle-knob"/></div>
        </div>
        <div className="limbo-setting-row"><span>Sound Effects</span>
          <div className={`toggle-switch ${p.soundEnabled?"active":""}`} onClick={()=>p.setSoundEnabled(!p.soundEnabled)}><div className="toggle-knob"/></div>
        </div>
        <button className="limbo-btn-secondary" style={{width:"100%",marginTop:15}} onClick={p.onHistory}>View Bet History</button>
      </div>
    </div>
  </div>;
}
