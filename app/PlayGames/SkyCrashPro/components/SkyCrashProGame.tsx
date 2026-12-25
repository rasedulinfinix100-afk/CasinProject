'use client';

import Link from 'next/link';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '../../../../lib/supabase';
import {skyCrashEngineStream,skyCrashRequest} from '../skycrashApi';
import type {AutoSettings,SkyBet,SkyRound,SkyState} from '../skycrash.types';
import SkyCrashStage from './SkyCrashStage';
import SkyCrashBetSlot from './SkyCrashBetSlot';
import SkyCrashRecentRounds from './SkyCrashRecentRounds';
import SkyCrashFairnessModal from './SkyCrashFairnessModal';

const initialAuto:AutoSettings[]=[{enabled:false,autoCashout:2},{enabled:false,autoCashout:2}];
const openStatuses=['pending_debit','queued','active','settlement_pending','refund_pending'];
type SkyHistoryBet={id:string;round_no:number;slot_no:1|2;stake_bdt:number;status:string;cashout_multiplier:number|null;payout_bdt:number;crash_multiplier:number|null;created_at:string;settled_at:string|null};
type ModalName='history'|'limits'|'rules'|'sound'|'fairness'|'topx'|'topp'|null;
export default function SkyCrashProGame(){
 const [state,setState]=useState<SkyState|null>(null),[round,setRound]=useState<SkyRound|null>(null),[multiplier,setMultiplier]=useState(1),[bets,setBets]=useState<SkyBet[]>([]),[cashoutPendingIds,setCashoutPendingIds]=useState<Set<string>>(()=>new Set()),[balance,setBalance]=useState(0),[loading,setLoading]=useState(true),[signedIn,setSignedIn]=useState(false),[error,setError]=useState(''),[busySlots,setBusySlots]=useState<[boolean,boolean]>([false,false]),[stakes,setStakes]=useState<[number,number]>([100,100]),[auto,setAuto]=useState<AutoSettings[]>(initialAuto),[leaderboardTop,setLeaderboardTop]=useState<any[]>([]),[leaderboardPlayers,setLeaderboardPlayers]=useState<any[]>([]),[fairnessOpen,setFairnessOpen]=useState(false),[proofRound,setProofRound]=useState<number|null>(null),[clock,setClock]=useState(Date.now()),[drawerOpen,setDrawerOpen]=useState(false),[modal,setModal]=useState<ModalName>(null),[soundOn,setSoundOn]=useState(true),[volume,setVolume]=useState(80),[backgroundMusicOn,setBackgroundMusicOn]=useState(true),[historyBets,setHistoryBets]=useState<SkyHistoryBet[]>([]),[historyOffset,setHistoryOffset]=useState(0),[historyHasMore,setHistoryHasMore]=useState(false),[historyLoading,setHistoryLoading]=useState(false),[historyError,setHistoryError]=useState('');
 const autoAttempted=useRef<Record<number,string|null>>({1:null,2:null}),lastCountdown=useRef<number|null>(null);
 const backgroundMusicRef=useRef<HTMLAudioElement|null>(null);
 const refresh=useCallback(async()=>{const r=await skyCrashRequest({action:'bootstrap'});if(r.error){setError(r.error.message);setLoading(false);return;}const d=r.data as SkyState;setState(d);setRound(d.round);setMultiplier(Number(d.live_multiplier??1));setBets(d.bets??[]);setBalance(Number(d.balance??0));setLoading(false);setError('');},[]);
 const loadLeaderboard=useCallback(async(mode:'top_x'|'player_x')=>{const r=await skyCrashRequest({action:'leaderboard',mode});if(r.error){setError(r.error.message);return;}const items=Array.isArray(r.data?.items)?r.data.items:[];if(mode==='top_x')setLeaderboardTop(items);else setLeaderboardPlayers(items);},[]);
 const loadHistory=useCallback(async(reset:boolean)=>{if(historyLoading)return;setHistoryLoading(true);setHistoryError('');const offset=reset?0:historyOffset;const r=await skyCrashRequest({action:'history',offset});if(r.error){setHistoryError(r.error.message);setHistoryLoading(false);return;}const items=Array.isArray(r.data?.bets)?r.data.bets as SkyHistoryBet[]:[];setHistoryBets(old=>reset?items:[...old,...items]);setHistoryOffset(Number(r.data?.next_offset??offset+12));setHistoryHasMore(Boolean(r.data?.has_more));setHistoryLoading(false);},[historyLoading,historyOffset]);
 useEffect(()=>{document.body.classList.add('skycrash-route');return()=>document.body.classList.remove('skycrash-route');},[]);
 useEffect(()=>{
  const audio=backgroundMusicRef.current;
  if(!audio)return;
  const inForeground=()=>document.visibilityState==='visible'&&document.hasFocus();
  const syncPlayback=()=>{
   if(!backgroundMusicOn||!inForeground()){audio.pause();return;}
   const result=audio.play();
   if(result&&typeof result.catch==='function')result.catch(()=>{});
  };
  const onVisibility=()=>syncPlayback();
  const onFocus=()=>syncPlayback();
  const onBlur=()=>audio.pause();
  const onFirstInteraction=()=>syncPlayback();
  document.addEventListener('visibilitychange',onVisibility);
  window.addEventListener('focus',onFocus);
  window.addEventListener('blur',onBlur);
  window.addEventListener('pointerdown',onFirstInteraction,{passive:true});
  window.addEventListener('keydown',onFirstInteraction);
  syncPlayback();
  return()=>{
   document.removeEventListener('visibilitychange',onVisibility);
   window.removeEventListener('focus',onFocus);
   window.removeEventListener('blur',onBlur);
   window.removeEventListener('pointerdown',onFirstInteraction);
   window.removeEventListener('keydown',onFirstInteraction);
   audio.pause();
  };
 },[backgroundMusicOn]);
 useEffect(()=>{let active=true;supabase.auth.getSession().then(({data})=>{if(!active)return;setSignedIn(Boolean(data.session));if(data.session)void refresh();else setLoading(false);});return()=>{active=false};},[refresh]);
 useEffect(()=>{if(!signedIn)return;let stopped=false,controller:AbortController|null=null;const connect=async()=>{while(!stopped){controller=new AbortController();try{await skyCrashEngineStream(s=>{if(stopped)return;setRound(s.round??null);setMultiplier(Number(s.live_multiplier??1));if(Array.isArray(s.bets)){setBets(s.bets);setCashoutPendingIds(old=>{const next=new Set(old);for(const serverBet of s.bets){if(['settlement_pending','cashed_out','lost','rejected','refunded'].includes(serverBet.status))next.delete(serverBet.id);}return next;});}if(Array.isArray(s.history))setState(old=>old?{...old,history:s.history}:old);},controller.signal);}catch{}if(!stopped)await new Promise(r=>setTimeout(r,450));}};void connect();return()=>{stopped=true;controller?.abort();};},[signedIn]);
 useEffect(()=>{const t=window.setInterval(()=>setClock(Date.now()),1000);return()=>window.clearInterval(t);},[]);
 const config=state?.config??{},quickBase=Array.isArray(config.quick_bet_amounts)?config.quick_bet_amounts:[10,50,100,500],quick=[...quickBase.slice(0,4),5000,10000];
 const currentBets=useMemo(()=>[1,2].map(slot=>bets.filter(b=>b.slot_no===slot&&openStatuses.includes(b.status)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]??null),[bets]);
 const placeBet=useCallback(async(slot:1|2)=>{if(busySlots[slot-1])return;setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=true;return next;});setError('');try{const setting=auto[slot-1],r=await skyCrashRequest({action:'bet',slot_no:slot,stake_bdt:stakes[slot-1],client_request_id:crypto.randomUUID(),auto_cashout_multiplier:setting.enabled&&setting.autoCashout>=1.01?setting.autoCashout:null});if(r.error)setError(r.error.message);await refresh();}finally{setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=false;return next;});}},[auto,busySlots,refresh,stakes]);
 const cashout=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlots[slot-1])return;setCashoutPendingIds(old=>new Set(old).add(bet.id));setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=true;return next;});setError('');try{const r=await skyCrashRequest({action:'cashout',bet_id:bet.id});if(r.error){setError(r.error.message);setCashoutPendingIds(old=>{const next=new Set(old);next.delete(bet.id);return next;});}else if(r.data?.bet){setBets(old=>old.map(x=>x.id===bet.id?{...x,...r.data.bet}:x));if(!['settlement_pending','cashed_out'].includes(r.data.bet.status))setCashoutPendingIds(old=>{const next=new Set(old);next.delete(bet.id);return next;});}}finally{setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=false;return next;});}},[busySlots,currentBets]);
 const cancel=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlots[slot-1])return;setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=true;return next;});setError('');try{const r=await skyCrashRequest({action:'cancel',bet_id:bet.id});if(r.error)setError(r.error.message);await refresh();}finally{setBusySlots(old=>{const next:[boolean,boolean]=[...old];next[slot-1]=false;return next;});}},[busySlots,currentBets,refresh]);
 useEffect(()=>{if(!signedIn||round?.phase!=='BETTING_OPEN')return;([1,2] as const).forEach(slot=>{const setting=auto[slot-1],bet=currentBets[slot-1];if(setting.enabled&&!bet&&!busySlots[slot-1]&&autoAttempted.current[slot]!==String(round.id)){autoAttempted.current[slot]=String(round.id);void placeBet(slot);}});},[auto,busySlots,currentBets,placeBet,round?.id,round?.phase,signedIn]);
 const setStake=(slot:1|2,value:number)=>setStakes(old=>{const next:[number,number]=[...old];next[slot-1]=Math.max(Number(config.min_bet_bdt??1),Math.min(Number(config.max_bet_bdt??10000),Number.isFinite(value)?Math.round(value*100)/100:Number(config.min_bet_bdt??1)));return next;});
 const updateAuto=(slot:1|2,patch:Partial<AutoSettings>)=>setAuto(old=>old.map((x,i)=>i===slot-1?{...x,...patch}:x));
 const openProof=(n?:number)=>{const target=n??round?.round_no;if(!target)return;setProofRound(target);setFairnessOpen(true);setDrawerOpen(false);setModal(null);};
 const history=state?.history??[],topX=leaderboardTop,topPlayers=leaderboardPlayers;
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 useEffect(()=>{if(remain>0&&remain!==lastCountdown.current){lastCountdown.current=remain;if(soundOn){try{const Ctx=window.AudioContext||(window as any).webkitAudioContext;if(Ctx){const ctx=new Ctx(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=820;gain.gain.setValueAtTime((volume/100)*.08,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.09);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.09);osc.onended=()=>void ctx.close();}}catch{}}}},[remain,soundOn,volume]);
 if(!signedIn&&!loading)return <main className="sky-login"><div className="sky-login-card"><div className="sky-logo-mark">AX</div><h1>SkyCrashPro</h1><p>Sign in to play with your BDT wallet.</p><Link href="/User/Account/login/">LOGIN TO CONTINUE</Link></div></main>;
 return <main className="sky-app">
  <audio ref={backgroundMusicRef} src="/audio/SkyCrashPro/public_audio_skycrashpro-background-music.mp3" loop preload="auto" />
  <section className="sky-stage-shell">
  <div className="crash-sky-scene" aria-hidden="true"/>
   <header className="sky-header"><div className="sky-header-left"><button className="sky-menu-button" onClick={()=>setDrawerOpen(true)} aria-label="Open menu">☰</button><Link href="/" className="sky-brand"><b>SkyCrashPro</b></Link></div><div className="sky-balance"><b>৳{balance.toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></div></header>
   <div className="sky-round-strip"><SkyCrashRecentRounds items={history} onProof={n=>openProof(n)}/></div>
   <SkyCrashStage round={round} multiplier={multiplier} clock={clock} availability={state?.availability??'loading'} onFairness={()=>openProof()}/>
   {state?.availability==='disabled'&&<div className="sky-disabled-overlay">{state.reason==='MAINTENANCE'?'GAME UNDER MAINTENANCE':state.reason==='EMERGENCY_STOP'?'GAME TEMPORARILY STOPPED':'GAME IS CURRENTLY DISABLED'}</div>}
  </section>
  {error&&<div className="sky-error" role="alert">{error}</div>}
  <SkyCrashBetSlot slot={1} bet={currentBets[0]} stake={stakes[0]} min={Number(config.min_bet_bdt??1)} max={Number(config.max_bet_bdt??10000)} quick={quick} phase={round?.phase??'BETTING_OPEN'} multiplier={multiplier} maxPayout={Number(config.maximum_gross_payout_bdt??100000)} busy={busySlots[0]} cashoutPending={Boolean(currentBets[0]&&(cashoutPendingIds.has(currentBets[0].id)||(currentBets[0].status==='active'&&round?.phase==='RUNNING'&&currentBets[0].auto_cashout_multiplier!=null&&multiplier>=Number(currentBets[0].auto_cashout_multiplier))))} auto={auto[0]} onStake={v=>setStake(1,v)} onAuto={p=>updateAuto(1,p)} onBet={()=>void placeBet(1)} onCashout={()=>void cashout(1)} onCancel={()=>void cancel(1)}/>
  <SkyCrashBetSlot slot={2} bet={currentBets[1]} stake={stakes[1]} min={Number(config.min_bet_bdt??1)} max={Number(config.max_bet_bdt??10000)} quick={quick} phase={round?.phase??'BETTING_OPEN'} multiplier={multiplier} maxPayout={Number(config.maximum_gross_payout_bdt??100000)} busy={busySlots[1]} cashoutPending={Boolean(currentBets[1]&&(cashoutPendingIds.has(currentBets[1].id)||(currentBets[1].status==='active'&&round?.phase==='RUNNING'&&currentBets[1].auto_cashout_multiplier!=null&&multiplier>=Number(currentBets[1].auto_cashout_multiplier))))} auto={auto[1]} onStake={v=>setStake(2,v)} onAuto={p=>updateAuto(2,p)} onBet={()=>void placeBet(2)} onCashout={()=>void cashout(2)} onCancel={()=>void cancel(2)}/>
  <footer className="sky-foot-bar"><button onClick={()=>{setModal('topx');void loadLeaderboard('top_x');}}>♨ <span>TOP X</span></button><button onClick={()=>{setModal('topp');void loadLeaderboard('player_x');}}>♛ <span>PLAYER X</span></button></footer>
  <aside className={'sky-drawer '+(drawerOpen?'open':'')} aria-hidden={!drawerOpen}><div className="sky-drawer-head"><b>MENU</b><button onClick={()=>setDrawerOpen(false)}>×</button></div>{([{id:'history',label:'History',icon:'◷'},{id:'limits',label:'Bet Limit',icon:'☷'},{id:'rules',label:'Game Rules',icon:'▤'},{id:'sound',label:'Sound',icon:'♫'},{id:'fairness',label:'Fairness',icon:'⛨'}] as const).map(x=><button className="sky-drawer-item" key={x.id} onClick={()=>{setDrawerOpen(false);if(x.id==='fairness')openProof();else{setModal(x.id);if(x.id==='history')void loadHistory(true);}}}><span>{x.icon}</span>{x.label}</button>)}<button className="sky-drawer-item sky-background-music-toggle" aria-pressed={backgroundMusicOn} onClick={()=>setBackgroundMusicOn(x=>!x)}><span>♫</span><span className="sky-background-music-label">Background Music</span><b>{backgroundMusicOn?'ON':'OFF'}</b></button></aside>
  {drawerOpen&&<button className="sky-scrim" aria-label="Close menu" onClick={()=>setDrawerOpen(false)}/>}
  {modal&&<>{(modal==='topx'||modal==='topp')&&<div className="sky-leaderboard-scrim" onClick={()=>setModal(null)}/>}<div className={'sky-full-modal '+((modal==='topx'||modal==='topp')?'sky-leaderboard-drawer':'')}><header><b>{modal==='topx'?'Top 10 Higher Multipliers':modal==='topp'?'Top 10 Player Cashouts':modal==='history'?'History':modal==='limits'?'Bet Limit':modal==='rules'?'Game Rules':'Sound'}</b><button onClick={()=>setModal(null)}>×</button></header><div className="sky-modal-content">
   {modal==='history'&&<section className="sky-history-table-wrap">{historyError&&<p className="sky-history-error">{historyError}</p>}{historyBets.length===0&&!historyLoading&&!historyError&&<p className="sky-history-empty">No bet history yet.</p>}{historyBets.length>0&&<div className="sky-history-cards">{historyBets.map(b=><article className="sky-info-box sky-history-card" key={b.id}><div><b>BET AMOUNT</b><span>৳{Number(b.stake_bdt??0).toFixed(2)}</span></div><div><b>CASH OUT AMOUNT</b><span>৳{Number(b.payout_bdt??0).toFixed(2)}</span></div><div><b>CASH OUT X</b><span>{b.cashout_multiplier==null?'—':Number(b.cashout_multiplier).toFixed(2)+'×'}</span></div><div><b>CRASH MULTIPLIER</b><span>{b.crash_multiplier==null?'—':Number(b.crash_multiplier).toFixed(2)+'×'}</span></div></article>)}</div>}{historyHasMore&&<button className="sky-history-load-more" onClick={()=>void loadHistory(false)} disabled={historyLoading}>{historyLoading?'LOADING...':'LOAD MORE'}</button>}{historyLoading&&historyBets.length===0&&<p className="sky-history-loading">Loading your history...</p>}</section>}
   {modal==='limits'&&<><div className="sky-info-box"><b>Min Bet</b><span>৳{Number(config.min_bet_bdt??1).toFixed(2)}</span></div><div className="sky-info-box"><b>Max Bet</b><span>৳{Number(config.max_bet_bdt??10000).toFixed(2)}</span></div><div className="sky-info-box"><b>Max Multiplier</b><span>{Number(config.max_crash_multiplier??100).toFixed(2)}×</span></div><div className="sky-info-box"><b>Max Payout</b><span>৳{Number(config.maximum_gross_payout_bdt??100000).toLocaleString('en-BD')}</span></div></>}
   {modal==='rules'&&<><div className="sky-info-box">1. Every round result is generated and settled by the server.</div><div className="sky-info-box">2. Bets are accepted only during the server-controlled betting window.</div><div className="sky-info-box">3. The multiplier rises until the server crash point.</div><div className="sky-info-box">4. Cash out before the crash to settle your payout through the Central Wallet Bridge.</div><div className="sky-info-box">5. Pending wallet operations are reconciled by the game engine.</div></>}
   {modal==='sound'&&<div className="sky-info-box sky-sound-box"><div><b>Master Audio</b><button className="sky-sound-toggle" onClick={()=>setSoundOn(x=>!x)}>{soundOn?'ON':'OFF'}</button></div><label>Volume: {volume}%<input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>}
   {modal==='topx'&&<table className="sky-top-x-table"><thead><tr><th>ROUND</th><th>MULTIPLIER</th><th>FAIRNESS</th></tr></thead><tbody>{topX.map((x,i)=><tr key={x.round_no}><td>#{x.round_no}</td><td>{Number(x.crash_multiplier).toFixed(2)}×</td><td><button className="sky-top-x-proof" onClick={()=>openProof(Number(x.round_no))}>FAIRNESS</button></td></tr>)}</tbody></table>}
   {modal==='topp'&&<table className="sky-player-x-table"><thead><tr><th>PLAYER</th><th>MAX CASHOUT</th><th>MULTIPLIER</th></tr></thead><tbody>{topPlayers.map((x:any,i:number)=><tr key={x.player_user_id??x.id??i}><td>{x.game_id??x.player??'Player'}</td><td>৳{Number(x.payout_bdt??0).toFixed(2)}</td><td>{Number(x.cashout_multiplier??0).toFixed(2)}×</td></tr>)}</tbody></table>}
  </div></div></>}
  {fairnessOpen&&<SkyCrashFairnessModal roundNo={proofRound??round?.round_no??0} round={proofRound===round?.round_no?round:undefined} onClose={()=>setFairnessOpen(false)} onLoad={async n=>{const r=await skyCrashRequest({action:'fairness',round_no:n});return r.data?.proof??null;}}/>}
  <div className="sky-bottom-safe"/>
 </main>;
}
