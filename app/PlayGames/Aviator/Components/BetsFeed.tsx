'use client';

import { useEffect, useState } from 'react';
import { getProfileAvatarUrl } from '../../../../lib/profileAvatars';

type BetRow = {id:string;round_no:number;slot_no:number;stake_bdt:number|string;status:string;cashout_multiplier:number|string|null;payout_bdt:number|string;};
type PublicBet = BetRow & {player_label:string;avatar:string};
type Props = {phase:string;multiplier:number;myItems?:BetRow[];avatar?:string|null;roundId?:string|null;allItems?:PublicBet[];summary?:any};

export default function BetsFeed({phase,multiplier,myItems=[],avatar=null,roundId=null,allItems=[],summary=null}:Props) {
  const [tab,setTab]=useState('ALL BETS');
  const [myVisible,setMyVisible]=useState(25);
  useEffect(()=>setMyVisible(25),[roundId,myItems.length]);
  const rows=tab==='MY BETS'?myItems.slice(0,myVisible):allItems;
  return <aside className="bets-feed">
    <div className="feed-tabs">{['ALL BETS','MY BETS','TOP'].map(t=><button type="button" key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='ALL BETS'&&<div className="all-bets-summary">
      <div className="all-bets-players"><strong>{summary?.players??0}</strong><small>PLAYERS</small><div className="all-bets-avatars">{(summary?.latest_players??[]).map((p:any,i:number)=><img key={i} src={getProfileAvatarUrl(p.avatar)} alt="" />)}</div></div>
      <div className="all-bets-live"><strong>{summary?.not_cashed_out??0}</strong><small>NOT CASHED OUT</small></div>
      <div className="all-bets-payout"><strong>৳{Number(summary?.cashout_total??0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong><small>TOTAL CASH OUT</small></div>
    </div>}
    <div className="feed-heading"><strong>{tab}</strong><span>{phase==='flying'?'LIVE':'WAITING'}</span></div>
    <div className="feed-columns"><span>PLAYER</span><span>BET BDT</span><span>x</span><span>WIN BDT</span></div>
    {rows.map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      const player=tab==='MY BETS'?'YOU':bet.player_label;
      const image=tab==='MY BETS'?avatar:bet.avatar;
      return <div className={`feed-row my-bet-feed-row ${cashedOut?'is-cashed-out':'is-not-cashed-out'}`} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar">{image?<img src={getProfileAvatarUrl(image)} alt="" />:player.slice(0,1)}</i><span>{player} · #{bet.round_no}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US')}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US'):'—'}</strong>
      </div>;
    })}
    {rows.length===0&&<div className="feed-empty">{tab==='MY BETS'?'You have not placed any bets yet.':tab==='ALL BETS'?'No bets in this round yet.':'No top players available.'}</div>}
    {tab==='MY BETS'&&myItems.length>myVisible&&<button type="button" className="feed-load-more" onClick={()=>setMyVisible(n=>n+10)}>LOAD MORE · 10</button>}
    <div className="feed-foot"><span>SERVER DATA</span><strong>Multiplier {multiplier.toFixed(2)}x</strong></div>
  </aside>;
}
