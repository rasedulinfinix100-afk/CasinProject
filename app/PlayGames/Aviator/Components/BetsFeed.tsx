'use client';

import { useState } from 'react';
import { getProfileAvatarUrl } from '../../../../lib/profileAvatars';

type BetRow = {
  id:string; round_no:number; slot_no:number; stake_bdt:number|string;
  status:string; cashout_multiplier:number|string|null; payout_bdt:number|string;
};
type Props = { phase:string; multiplier:number; myItems?:BetRow[]; avatar?:string|null };

export default function BetsFeed({phase,multiplier,myItems=[],avatar=null}:Props) {
  const [tab,setTab]=useState('ALL BETS');
  const rows=tab==='MY BETS'?myItems:[];
  return <aside className="bets-feed">
    <div className="feed-tabs">{['ALL BETS','MY BETS','TOP'].map(t=><button type="button" key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <div className="feed-heading"><strong>{tab}</strong><span>{phase==='flying'?'LIVE':'WAITING'}</span></div>
    <div className="feed-columns"><span>PLAYER</span><span>BET BDT</span><span>x</span><span>WIN BDT</span></div>
    {rows.map((bet)=>{
      const cashedOut=bet.status==='cashed_out';
      const multiplierValue=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const multiplierClass=multiplierValue===null?'':multiplierValue<2?'is-low':multiplierValue<10?'is-medium':'is-high';
      return <div className={`feed-row my-bet-feed-row ${cashedOut?'is-cashed-out':'is-not-cashed-out'}`} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar">{avatar?<img src={getProfileAvatarUrl(avatar)} alt="" />:'Y'}</i><span>YOU · #{bet.round_no}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US')}</b>
        <span className="my-bet-multiplier">{multiplierValue===null?'—':<strong className={multiplierClass}>{multiplierValue.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US'):'—'}</strong>
      </div>;
    })}
    {rows.length===0&&<div className="feed-empty">{tab==='MY BETS'?'You have not placed any bets yet.':'No public player bets are available yet.'}</div>}
    <div className="feed-foot"><span>SERVER DATA</span><strong>Multiplier {multiplier.toFixed(2)}x</strong></div>
  </aside>;
}
