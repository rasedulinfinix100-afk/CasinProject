"use client";
export default function LimboGameBottomBar(p: {
  onSettingsClick:()=>void; onStatsClick:()=>void; onFairnessClick:()=>void; onHistoryClick:()=>void;
}) {
  return <div style={{display:"flex",gap:8,justifyContent:"space-between",marginTop:12}}>
    <button className="limbo-btn-secondary" onClick={p.onSettingsClick}>Settings</button>
    <button className="limbo-btn-secondary" onClick={p.onStatsClick}>Stats</button>
    <button className="limbo-btn-secondary" onClick={p.onFairnessClick}>Fairness</button>
    <button className="limbo-btn-secondary" onClick={p.onHistoryClick}>History</button>
  </div>;
}
