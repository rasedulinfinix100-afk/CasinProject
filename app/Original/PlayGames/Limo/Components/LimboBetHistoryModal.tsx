"use client";
import type { LimboBet } from "./limbo.types";
export default function LimboBetHistoryModal(p:{open:boolean;bets:LimboBet[];onClose:()=>void}) {
  if(!p.open) return null;
  return <div className="limbo-modal-overlay" onClick={p.onClose}>
    <div className="limbo-modal-content" onClick={e=>e.stopPropagation()}>
      <div className="limbo-modal-header"><h3>Bet History</h3><button onClick={p.onClose}>✕</button></div>
      <div className="limbo-modal-body" style={{maxHeight:400,overflowY:"auto"}}>
        {!p.bets.length ? <p style={{textAlign:"center",color:"#aaa"}}>No bets placed yet.</p> :
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12,color:"#fff"}}>
          <thead><tr style={{borderBottom:"1px solid #23332b",textAlign:"left"}}>
            <th style={{padding:"8px 4px"}}>Nonce</th><th style={{padding:"8px 4px"}}>Target</th>
            <th style={{padding:"8px 4px"}}>Multiplier</th><th style={{padding:"8px 4px"}}>Result</th>
            <th style={{padding:"8px 4px",textAlign:"right"}}>Profit</th>
          </tr></thead>
          <tbody>{p.bets.map(b=><tr key={b.id} style={{borderBottom:"1px dashed #23332b"}}>
            <td style={{padding:"8px 4px",color:"#a0aab2"}}>{b.nonce??"—"}</td>
            <td style={{padding:"8px 4px"}}>{b.target_multiplier.toFixed(2)}x</td>
            <td style={{padding:"8px 4px"}}>{Number(b.result_multiplier??0).toFixed(2)}x</td>
            <td style={{padding:"8px 4px",color:b.is_win?"#00e701":"#ff4d4d"}}>{b.status==="settled"?(b.is_win?"Win":"Loss"):"Pending"}</td>
            <td style={{padding:"8px 4px",textAlign:"right",color:b.profit_bdt>0?"#00e701":"#ff4d4d"}}>{b.profit_bdt>0?"+":""}{b.profit_bdt.toFixed(2)}</td>
          </tr>)}</tbody>
        </table>}
      </div>
    </div>
  </div>;
}
