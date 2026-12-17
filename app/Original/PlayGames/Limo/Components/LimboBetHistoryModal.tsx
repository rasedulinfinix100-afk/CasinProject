"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";
import type { LimboBet } from "./limbo.types";
export default function LimboBetHistoryModal(p:{open:boolean;bets:LimboBet[];onClose:()=>void}) {
  const [visibleCount,setVisibleCount]=useState(6);
  const [portalTarget,setPortalTarget]=useState<HTMLElement|null>(null);
  useEffect(()=>{setPortalTarget(document.body);},[]);
  useEffect(()=>{if(p.open)setVisibleCount(6);},[p.open]);
  useEffect(()=>{
    if(!p.open)return;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return()=>{document.body.style.overflow=previousOverflow;};
  },[p.open]);
  if(!p.open||!portalTarget) return null;
  const visibleBets=p.bets.slice(0,visibleCount);
  return createPortal(<div className="limbo-unified-modal-overlay limbo-history-portal-overlay" onClick={p.onClose}>
    <section className="limbo-unified-modal-card limbo-history-modal-card" role="dialog" aria-modal="true" aria-labelledby="limbo-history-title" onClick={e=>e.stopPropagation()}>
      <header className="limbo-unified-modal-header"><h3 id="limbo-history-title">Bet History</h3><button type="button" onClick={p.onClose} aria-label="Close">×</button></header>
      <div className="limbo-unified-modal-body limbo-history-modal-body">
        {!p.bets.length ? <p style={{textAlign:"center",color:"#aaa"}}>No bets placed yet.</p> :
        <>
          <div className="limbo-history-grid">
            <div className="limbo-history-grid-head"><span>Nonce</span><span>Multiplier</span><span>Result</span><span>Profit</span></div>
            {visibleBets.map(b=><div className="limbo-history-grid-row" key={b.id}>
              <span className="nonce">{b.nonce??"—"}</span>
              <span>{Number(b.result_multiplier??0).toFixed(2)}x</span>
              <span className={b.status==="settled"?(b.is_win?"win":"loss"):"pending"}>{b.status==="settled"?(b.is_win?"Win":"Loss"):"Pending"}</span>
              <span className={b.profit_bdt>0?"win":"loss"}>{b.profit_bdt>0?"+":""}{b.profit_bdt.toFixed(2)}</span>
            </div>)}
          </div>
        </>}
      </div>
      {visibleCount<p.bets.length&&<div className="limbo-history-load-more-wrap">
        <button type="button" className="limbo-history-load-more" onClick={()=>setVisibleCount(count=>Math.min(count+6,p.bets.length))}>Load more</button>
      </div>}
    </section>
  </div>,portalTarget);
}
