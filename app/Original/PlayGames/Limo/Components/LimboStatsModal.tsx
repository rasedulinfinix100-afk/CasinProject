"use client";
import type { LimboBet } from "./limbo.types";
import LimboProfitGraph from "./LimboProfitGraph";
export default function LimboStatsModal(p:{open:boolean;bets:LimboBet[];onClose:()=>void}) {
  if(!p.open) return null;
  const settled=p.bets.filter(b=>b.status==="settled");
  const wagered=settled.reduce((s,b)=>s+b.stake_bdt,0),profit=settled.reduce((s,b)=>s+b.profit_bdt,0);
  const wins=settled.filter(b=>b.is_win).length,losses=settled.length-wins;
  return <div className="limbo-modal-overlay no-blur" onClick={p.onClose}>
    <div className="limbo-modal-content" onClick={e=>e.stopPropagation()} style={{maxWidth:240}}>
      <div className="limbo-live-stats-header" style={{padding:"16px 12px 0"}}>
        <div className="limbo-live-stats-title"><i className="fa-solid fa-chart-simple" style={{fontSize:14,color:"#a0aab2"}}/><h3 style={{fontSize:".95rem",color:"#fff",margin:0,fontWeight:"bold"}}>Live Stats</h3></div>
        <button onClick={p.onClose} style={{background:"transparent",border:0,color:"#fff"}}>✕</button>
      </div>
      <div className="limbo-modal-body" style={{padding:12}}>
        <div className="limbo-stats-main-card"><div className="limbo-stats-layout">
          <div className="limbo-stats-column">
            <div className="limbo-stat-row-new"><span className="limbo-stat-label-new">Profit</span><span className="limbo-stat-value-new" style={{color:profit>=0?"#00E701":"#ff4d4d"}}>৳{profit.toFixed(2)}</span></div>
            <div className="limbo-stat-row-new"><span className="limbo-stat-label-new">Wagered</span><span className="limbo-stat-value-new" style={{color:"#fff"}}>৳{wagered.toFixed(2)}</span></div>
          </div><div className="limbo-stats-divider"/>
          <div className="limbo-stats-column" style={{paddingLeft:8}}>
            <div className="limbo-stat-row-new"><span className="limbo-stat-label-new">Wins</span><span className="limbo-stat-value-new" style={{color:"#00E701"}}>{wins}</span></div>
            <div className="limbo-stat-row-new"><span className="limbo-stat-label-new">Losses</span><span className="limbo-stat-value-new" style={{color:"#ff4d4d"}}>{losses}</span></div>
          </div>
        </div><div className="limbo-graph-card-wrapper"><div className="limbo-graph-area-new"><LimboProfitGraph values={settled.map(b=>b.profit_bdt)}/></div></div></div>
      </div>
    </div>
  </div>;
}
