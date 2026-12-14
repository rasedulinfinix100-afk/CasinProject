'use client';

import { useEffect, useState } from 'react';
import { getProfileAvatarUrl } from '../../../../lib/profileAvatars';

type BetRow = {id:string;round_no:number;slot_no:number;stake_bdt:number|string;status:string;cashout_multiplier:number|string|null;payout_bdt:number|string;};
type PublicBet = BetRow & {player_label:string;avatar:string};
type Props = {phase:string;multiplier:number;myItems?:BetRow[];avatar?:string|null;roundId?:string|null;allItems?:PublicBet[];summary?:any;virtualItems?:PublicBet[];virtualSummary?:any};

export default function BetsFeed({phase,multiplier,myItems=[],avatar=null,roundId=null,allItems=[],summary=null,virtualItems=[],virtualSummary=null}:Props) {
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
    <div className="feed-heading feed-heading-compact" aria-hidden="true"></div>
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
    {tab==='ALL BETS'&&virtualItems.length>0&&<div className="virtual-feed-divider"><span>VIRTUAL ACTIVITY</span><small>{Number(virtualSummary?.players??0).toLocaleString('en-US')} PLAYERS</small></div>}
    {tab==='ALL BETS'&&virtualItems.length>0&&<div className="virtual-bets-summary">
      <div className="virtual-bets-left">
        <div className="virtual-bets-avatars">{virtualItems.slice(0,3).map((p:any,i:number)=><img key={p.id??i} src={getProfileAvatarUrl(p.avatar)} alt="" loading="lazy" />)}</div>
        <strong>{Number(virtualSummary?.cashed_out??0).toLocaleString('en-US')}/{Number(virtualSummary?.players??0).toLocaleString('en-US')} Bets</strong>
        <div className="virtual-bets-progress"><i style={{width:`${Math.min(100,Number(virtualSummary?.players)>0?Number(virtualSummary?.cashed_out??0)/Number(virtualSummary.players)*100:0)}%`}} /></div>
      </div>
      <div className="virtual-bets-total"><strong>{Number(virtualSummary?.cashout_total??0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><small>Total win BDT</small></div>
    </div>}
    {tab==='ALL BETS'&&virtualItems.map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      return <div className={`feed-row my-bet-feed-row virtual-feed-row ${cashedOut?'is-cashed-out':'is-not-cashed-out'}`} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar"><img src={getProfileAvatarUrl(bet.avatar)} alt="" loading="lazy" /></i><span>{bet.player_label} · #{bet.round_no}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'}</strong>
      </div>;
    })}
    {tab==='ALL BETS'&&virtualSummary&&<div className="virtual-feed-summary">
      <span>VIRTUAL CASHED OUT <strong>{Number(virtualSummary.cashed_out??0).toLocaleString('en-US')}</strong></span>
      <span>VIRTUAL LOST <strong>{Number(virtualSummary.lost??0).toLocaleString('en-US')}</strong></span>
      <span>VIRTUAL CASH OUT <strong>৳{Number(virtualSummary.cashout_total??0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong></span>
      <small>Showing {Number(virtualSummary.displayed_rows??0)} of {Number(virtualSummary.total_rows??0).toLocaleString('en-US')} virtual entries</small>
    </div>}
    {rows.length===0&&<div className="feed-empty" aria-live="polite"></div>}
    {tab==='MY BETS'&&myItems.length>myVisible&&<button type="button" className="feed-load-more" onClick={()=>setMyVisible(n=>n+10)}>LOAD MORE · 10</button>}
    <div className="feed-foot feed-foot-compact" aria-hidden="true"></div>
  </aside>;
}
