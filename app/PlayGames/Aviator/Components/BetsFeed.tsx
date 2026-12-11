'use client';

import { useState } from 'react';

type BetRow = {
  id:string; round_no:number; slot_no:number; stake_bdt:number|string;
  status:string; cashout_multiplier:number|string|null; payout_bdt:number|string;
};
type Props = { phase:string; multiplier:number; myItems?:BetRow[] };

export default function BetsFeed({phase,multiplier,myItems=[]}:Props) {
  const [tab,setTab]=useState('ALL BETS');
  const rows=tab==='MY BETS'?myItems:[];
  return <aside className="bets-feed">
    <div className="feed-tabs">{['ALL BETS','MY BETS','TOP'].map(t=><button type="button" key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <div className="feed-heading"><strong>{tab}</strong><span>{phase==='flying'?'LIVE':'WAITING'}</span></div>
    <div className="feed-columns"><span>PLAYER</span><span>BET BDT</span><span>x</span><span>WIN BDT</span></div>
    {rows.map((bet)=><div className="feed-row" key={bet.id}>
      <span className="feed-player"><i>Y</i>YOU · #{bet.round_no}</span>
      <b>{Number(bet.stake_bdt).toLocaleString('en-US')}</b>
      <span>{bet.cashout_multiplier==null?'—':Number(bet.cashout_multiplier).toFixed(2)}</span>
      <strong className={Number(bet.payout_bdt)>0?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US'):'—'}</strong>
    </div>)}
    {rows.length===0&&<div className="feed-empty">{tab==='MY BETS'?'You have not placed any bets yet.':'No public player bets are available yet.'}</div>}
    <div className="feed-foot"><span>SERVER DATA</span><strong>Multiplier {multiplier.toFixed(2)}x</strong></div>
  </aside>;
}
