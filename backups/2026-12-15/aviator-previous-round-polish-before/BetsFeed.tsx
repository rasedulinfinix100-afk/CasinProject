'use client';

import { useEffect, useRef, useState } from 'react';
import { getProfileAvatarUrl } from '../../../../lib/profileAvatars';
import { GAMING_URL, GAMING_ANON_KEY } from '../../../../lib/aviatorAdmin';

type BetRow = {id:string;round_no:number;slot_no:number;stake_bdt:number|string;status:string;cashout_multiplier:number|string|null;payout_bdt:number|string;};
type PublicBet = BetRow & {player_label:string;avatar:string};

function formatVirtualPlayerLabel(label: string) {
  const clean = String(label ?? '').replace(/^VIRTUAL\s+/i, '');
  const match = clean.match(/^(GiD)(\d+)$/i);
  if (!match) return clean;
  const digits = match[2];
  if (digits.length <= 4) return match[1] + digits;
  return match[1] + digits.slice(0, 2) + '***' + digits.slice(-2);
}
type Props = {phase:string;multiplier:number;countdownProgress?:number;myItems?:BetRow[];avatar?:string|null;playerId?:string|null;roundId?:string|null;allItems?:PublicBet[];summary?:any;virtualItems?:PublicBet[];virtualSummary?:any};

export default function BetsFeed({phase,multiplier,countdownProgress=0,roundId=null,allItems=[],summary=null,virtualItems=[],virtualSummary=null}:Props) {
  const [tab,setTab]=useState('ALL BETS');
  const [previousActivity,setPreviousActivity]=useState<any>(null);
  const [previousLoading,setPreviousLoading]=useState(false);
  const [previousError,setPreviousError]=useState(false);
  useEffect(()=>{ if(tab!=='PREVIOUS'||!roundId)return; let active=true; setPreviousLoading(true); setPreviousError(false); fetch(GAMING_URL+'/functions/v1/aviator-virtual-activity',{method:'POST',headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY,Authorization:'Bearer '+GAMING_ANON_KEY},body:JSON.stringify({round_id:roundId,view:'previous'}),cache:'no-store'}).then(async response=>{const data=await response.json().catch(()=>null);if(!response.ok)throw new Error(data?.error||'PREVIOUS_ROUND_UNAVAILABLE');return data;}).then(data=>{if(active)setPreviousActivity(data?.phase==='crashed'&&Array.isArray(data?.virtual_bets)?data:null);}).catch(()=>{if(active){setPreviousActivity(null);setPreviousError(true);}}).finally(()=>{if(active)setPreviousLoading(false);});return()=>{active=false;}; },[tab,roundId]);
  const [virtualVisible,setVirtualVisible]=useState(0);
  const [virtualFlow,setVirtualFlow]=useState({roundId:null as string|null,players:0,cashedOut:0,totalWin:0});
  const flowRef=useRef(virtualFlow);
  const countdownProgressRef=useRef(countdownProgress);
  countdownProgressRef.current=countdownProgress;
  useEffect(()=>{flowRef.current=virtualFlow;},[virtualFlow]);
  const targetPlayers=Math.max(0,Number(virtualSummary?.players??0));
  const targetCashedOut=Math.max(0,Number(virtualSummary?.cashed_out??0));
  const targetTotalWin=Math.max(0,Number(virtualSummary?.cashout_total??0));
  useEffect(()=>{
    const sameRound=flowRef.current.roundId===roundId;
    const from=sameRound?flowRef.current:{roundId,players:0,cashedOut:0,totalWin:0};
    if(!sameRound){flowRef.current=from;setVirtualFlow(from);}
    const progress=Math.max(0,Math.min(8,Number(countdownProgressRef.current)||0));
    const duration=phase==='waiting'?Math.max(500,(8-progress)*1000):700;
    const startedAt=performance.now();
    const startValues={players:from.players,cashedOut:from.cashedOut,totalWin:from.totalWin};
    const endValues={players:targetPlayers,cashedOut:phase==='waiting'?0:targetCashedOut,totalWin:phase==='waiting'?0:targetTotalWin};
    const timer=window.setInterval(()=>{
      const t=Math.min(1,(performance.now()-startedAt)/duration);
      const eased=t*t*(3-2*t);
      const next={roundId,players:Math.round(startValues.players+(endValues.players-startValues.players)*eased),cashedOut:Math.round(startValues.cashedOut+(endValues.cashedOut-startValues.cashedOut)*eased),totalWin:Number((startValues.totalWin+(endValues.totalWin-startValues.totalWin)*eased).toFixed(2))};
      flowRef.current=next;setVirtualFlow(next);
      if(t>=1)window.clearInterval(timer);
    },50);
    return()=>window.clearInterval(timer);
  },[roundId,phase,targetPlayers,targetCashedOut,targetTotalWin]);
  useEffect(()=>{
    if(!roundId){setVirtualVisible(0);return;}
    if(phase!=='waiting'){setVirtualVisible(virtualItems.length);return;}
    const progress=Math.max(0,Math.min(8,Number(countdownProgressRef.current)||0));
    const duration=Math.max(500,(8-progress)*1000);
    const startedAt=performance.now();
    setVirtualVisible(0);
    const timer=window.setInterval(()=>{
      const t=Math.min(1,(performance.now()-startedAt)/duration);
      setVirtualVisible(Math.min(virtualItems.length,Math.floor(virtualItems.length*t)));
      if(t>=1)window.clearInterval(timer);
    },80);
    return()=>window.clearInterval(timer);
  },[roundId,phase,virtualItems.length]);
  const rows=tab==='ALL BETS'?allItems:[];
  return <aside className="bets-feed">
    <div className="feed-tabs">{['ALL BETS','PREVIOUS','TOP'].map(t=><button type="button" key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='ALL BETS'&&<div className="all-bets-summary">
      <div className="all-bets-players"><strong>{summary?.players??0}</strong><small>PLAYERS</small><div className="all-bets-avatars">{(summary?.latest_players??[]).map((p:any,i:number)=><img key={i} src={getProfileAvatarUrl(p.avatar)} alt="" />)}</div></div>
      <div className="all-bets-live"><strong>{summary?.not_cashed_out??0}</strong><small>NOT CASHED OUT</small></div>
      <div className="all-bets-payout"><strong>৳{Number(summary?.cashout_total??0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong><small>TOTAL CASH OUT</small></div>
    </div>}
    {tab==='PREVIOUS'&&<div className="previous-round-result">
      <small>Round Result</small>
      <strong>{previousActivity?.result_multiplier!=null?Number(previousActivity.result_multiplier).toFixed(2)+'x':previousLoading?'Loading…':'—'}</strong>
      {previousActivity?.round_no!=null&&<span>Round #{Number(previousActivity.round_no).toLocaleString('en-US')}</span>}
      {previousError&&<span>Previous round could not be loaded. Please retry.</span>}
      {!previousLoading&&!previousError&&!previousActivity&&<span>No completed previous round available.</span>}
    </div>}
    <div className="feed-heading feed-heading-compact" aria-hidden="true"></div>
    {tab!=='TOP'&&<div className={tab==='PREVIOUS'?'virtual-feed-columns previous-feed-columns':'feed-columns'}><span>PLAYER</span><span>BET BDT</span><span>X</span><span>WIN BDT</span></div>}
    {tab==='TOP'&&<div className="top-technical-message">Technical Problem<br/>We will solve it as soon as possible. This feature is under work.</div>}
    {rows.map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      const player=bet.player_label;
      const image=bet.avatar;
      return <div className={`feed-row my-bet-feed-row ${cashedOut?'is-cashed-out':'is-not-cashed-out'}`} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar">{image?<img src={getProfileAvatarUrl(image)} alt="" />:player.slice(0,1)}</i><span>{player}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US')}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US'):'—'}</strong>
      </div>;
    })}
    {tab==='ALL BETS'&&virtualItems.length>0&&<div className="virtual-feed-divider"><span>VIRTUAL ACTIVITY</span><small>{Number(virtualSummary?.players??0).toLocaleString('en-US')} PLAYERS</small></div>}
    {tab==='ALL BETS'&&virtualItems.length>0&&<>
    <div className="virtual-bets-summary">
      <div className="virtual-bets-top">
        <div className="virtual-bets-avatars">{virtualItems.slice(0,3).map((p:any,i:number)=><img key={p.id??i} src={getProfileAvatarUrl(p.avatar)} alt="" loading="lazy" />)}</div>
        <div className="virtual-bets-total"><strong>{virtualFlow.totalWin.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div>
      </div>
      <div className="virtual-bets-bottom">
        <strong className="virtual-bets-count">{virtualFlow.cashedOut.toLocaleString('en-US')}/{virtualFlow.players.toLocaleString('en-US')} Bets</strong>
        <small>Total win BDT</small>
      </div>
      <div className="virtual-bets-progress"><i style={{width:`${Math.min(100,virtualFlow.players>0?virtualFlow.cashedOut/virtualFlow.players*100:0)}%`}} /></div>
    </div>
    <div className="virtual-feed-columns"><span>PLAYER</span><span>BET BDT</span><span>X</span><span>WIN BDT</span></div>
    </>}
    {tab==='ALL BETS'&&virtualItems.slice(0,virtualVisible).map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      return <div className={`feed-row my-bet-feed-row virtual-feed-row ${cashedOut?'is-cashed-out':'is-not-cashed-out'}`} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar"><img src={getProfileAvatarUrl(bet.avatar)} alt="" loading="lazy" /></i><span>{formatVirtualPlayerLabel(bet.player_label)}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{bet.status==='lost'?'0':Number(bet.payout_bdt)>0?Number(bet.payout_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'}</strong>
      </div>;
    })}
    {tab==='PREVIOUS'&&previousActivity?.virtual_bets?.map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      return <div className={'feed-row my-bet-feed-row virtual-feed-row previous-feed-row '+(cashedOut?'is-cashed-out':'is-not-cashed-out')} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar"><img src={getProfileAvatarUrl(bet.avatar)} alt="" loading="lazy" /></i><span>{formatVirtualPlayerLabel(bet.player_label)}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{Number(bet.payout_bdt??0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
      </div>;
    })}
    {tab==='PREVIOUS'&&previousActivity?.virtual_bets?.map((bet:any)=>{
      const cashedOut=bet.status==='cashed_out';
      const mv=bet.cashout_multiplier==null?null:Number(bet.cashout_multiplier);
      const mc=mv===null?'':mv<2?'is-low':mv<10?'is-medium':'is-high';
      return <div className={'feed-row my-bet-feed-row virtual-feed-row previous-feed-row '+(cashedOut?'is-cashed-out':'is-not-cashed-out')} key={bet.id}>
        <span className="feed-player"><i className="my-bet-avatar"><img src={getProfileAvatarUrl(bet.avatar)} alt="" loading="lazy" /></i><span>{formatVirtualPlayerLabel(bet.player_label)}</span></span>
        <b>{Number(bet.stake_bdt).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>
        <span className="my-bet-multiplier">{mv===null?'—':<strong className={mc}>{mv.toFixed(2)}x</strong>}</span>
        <strong className={cashedOut?'feed-win':''}>{Number(bet.payout_bdt??0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
      </div>;
    })}
    {((tab==='ALL BETS'&&rows.length===0&&virtualItems.length===0)||(tab==='PREVIOUS'&&!previousLoading&&!previousError&&!previousActivity))&&<div className="feed-empty" aria-live="polite"></div>}

    <div className="feed-foot feed-foot-compact" aria-hidden="true"></div>
  </aside>;
}
