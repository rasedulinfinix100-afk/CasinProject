'use client';

import Link from 'next/link';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '../../../../lib/supabase';
import {skyCrashEngineStream,skyCrashRequest} from '../skycrashApi';
import type {AutoSettings,SkyBet,SkyRound,SkyState} from '../skycrash.types';
import SkyCrashStage from './SkyCrashStage';
import SkyCrashBetSlot from './SkyCrashBetSlot';
import SkyCrashRecentRounds from './SkyCrashRecentRounds';
import SkyCrashBetsFeed from './SkyCrashBetsFeed';
import SkyCrashFairnessModal from './SkyCrashFairnessModal';

const initialAuto:AutoSettings[]=[{enabled:false,autoCashout:2},{enabled:false,autoCashout:2}];
const openStatuses=['pending_debit','queued','active','settlement_pending','refund_pending'];
type ModalName='history'|'limits'|'rules'|'sound'|'fairness'|'topx'|'topp'|null;
export default function SkyCrashProGame(){
 const [state,setState]=useState<SkyState|null>(null),[round,setRound]=useState<SkyRound|null>(null),[multiplier,setMultiplier]=useState(1),[bets,setBets]=useState<SkyBet[]>([]),[balance,setBalance]=useState(0),[loading,setLoading]=useState(true),[signedIn,setSignedIn]=useState(false),[error,setError]=useState(''),[busySlot,setBusySlot]=useState<number|null>(null),[stakes,setStakes]=useState<[number,number]>([100,100]),[auto,setAuto]=useState<AutoSettings[]>(initialAuto),[activeSlot,setActiveSlot]=useState<1|2>(1),[feedMode,setFeedMode]=useState<'all'|'my'|'top'>('all'),[feed,setFeed]=useState<any[]>([]),[fairnessOpen,setFairnessOpen]=useState(false),[proofRound,setProofRound]=useState<number|null>(null),[clock,setClock]=useState(Date.now()),[drawerOpen,setDrawerOpen]=useState(false),[modal,setModal]=useState<ModalName>(null),[soundOn,setSoundOn]=useState(true),[volume,setVolume]=useState(80);
 const autoAttempted=useRef<Record<number,string|null>>({1:null,2:null}),lastCountdown=useRef<number|null>(null);
 const refresh=useCallback(async()=>{const r=await skyCrashRequest({action:'bootstrap'});if(r.error){setError(r.error.message);setLoading(false);return;}const d=r.data as SkyState;setState(d);setRound(d.round);setMultiplier(Number(d.live_multiplier??1));setBets(d.bets??[]);setBalance(Number(d.balance??0));setLoading(false);setError('');},[]);
 const loadFeed=useCallback(async(mode:'all'|'my'|'top')=>{if(mode==='my'){setFeed(bets);return;}const r=await skyCrashRequest({action:'feed',mode});if(!r.error)setFeed(r.data?.bets??[]);},[bets]);
 useEffect(()=>{document.body.classList.add('skycrash-route');return()=>document.body.classList.remove('skycrash-route');},[]);
 useEffect(()=>{let active=true;supabase.auth.getSession().then(({data})=>{if(!active)return;setSignedIn(Boolean(data.session));if(data.session)void refresh();else setLoading(false);});return()=>{active=false};},[refresh]);
 useEffect(()=>{if(!signedIn)return;let stopped=false,controller:AbortController|null=null;const connect=async()=>{while(!stopped){controller=new AbortController();try{await skyCrashEngineStream(s=>{if(stopped)return;setRound(s.round??null);setMultiplier(Number(s.live_multiplier??1));},controller.signal);}catch{}if(!stopped)await new Promise(r=>setTimeout(r,450));}};void connect();return()=>{stopped=true;controller?.abort();};},[signedIn]);
 useEffect(()=>{const t=window.setInterval(()=>setClock(Date.now()),200);return()=>window.clearInterval(t);},[]);
 useEffect(()=>{if(feedMode==='my')setFeed(bets);else void loadFeed(feedMode);},[feedMode,bets,loadFeed]);
 const config=state?.config??{},quickBase=Array.isArray(config.quick_bet_amounts)?config.quick_bet_amounts:[10,50,100,500],quick=[...quickBase.slice(0,4),5000,10000];
 const currentBets=useMemo(()=>[1,2].map(slot=>bets.filter(b=>b.slot_no===slot&&openStatuses.includes(b.status)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]??null),[bets]);
 const selectedBet=currentBets[activeSlot-1];
 const placeBet=useCallback(async(slot:1|2)=>{if(busySlot!==null)return;setBusySlot(slot);setError('');const setting=auto[slot-1],r=await skyCrashRequest({action:'bet',slot_no:slot,stake_bdt:stakes[slot-1],client_request_id:crypto.randomUUID(),auto_cashout_multiplier:setting.enabled&&setting.autoCashout>=1.01?setting.autoCashout:null});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[auto,busySlot,refresh,stakes]);
 const cashout=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlot!==null)return;setBusySlot(slot);setError('');const r=await skyCrashRequest({action:'cashout',bet_id:bet.id});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[busySlot,currentBets,refresh]);
 const cancel=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlot!==null)return;setBusySlot(slot);setError('');const r=await skyCrashRequest({action:'cancel',bet_id:bet.id});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[busySlot,currentBets,refresh]);
 useEffect(()=>{if(!signedIn||round?.phase!=='BETTING_OPEN'||busySlot!==null)return;([1,2] as const).forEach(slot=>{const setting=auto[slot-1],bet=currentBets[slot-1];if(setting.enabled&&!bet&&autoAttempted.current[slot]!==String(round.id)){autoAttempted.current[slot]=String(round.id);void placeBet(slot);}});},[auto,busySlot,currentBets,placeBet,round?.id,round?.phase,signedIn]);
 const setStake=(slot:1|2,value:number)=>setStakes(old=>{const next:[number,number]=[...old];next[slot-1]=Math.max(Number(config.min_bet_bdt??1),Math.min(Number(config.max_bet_bdt??10000),Number.isFinite(value)?Math.round(value*100)/100:Number(config.min_bet_bdt??1)));return next;});
 const updateAuto=(slot:1|2,patch:Partial<AutoSettings>)=>setAuto(old=>old.map((x,i)=>i===slot-1?{...x,...patch}:x));
 const openProof=(n?:number)=>{const target=n??round?.round_no;if(!target)return;setProofRound(target);setFairnessOpen(true);setDrawerOpen(false);setModal(null);};
 const history=state?.history??[],topX=[...history].sort((a,b)=>Number(b.crash_multiplier)-Number(a.crash_multiplier)).slice(0,10);
 const topPlayers=[...feed].filter(x=>Number(x.payout_bdt)>0).sort((a,b)=>Number(b.payout_bdt)-Number(a.payout_bdt)).slice(0,10);
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 useEffect(()=>{if(remain>0&&remain!==lastCountdown.current){lastCountdown.current=remain;if(soundOn){try{const Ctx=window.AudioContext||(window as any).webkitAudioContext;if(Ctx){const ctx=new Ctx(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=820;gain.gain.setValueAtTime((volume/100)*.08,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.09);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.09);osc.onended=()=>void ctx.close();}}catch{}}}},[remain,soundOn,volume]);
 if(!signedIn&&!loading)return <main className="sky-login"><div className="sky-login-card"><div className="sky-logo-mark">AX</div><h1>SkyCrashPro</h1><p>Sign in to play with your BDT wallet.</p><Link href="/User/Account/login/">LOGIN TO CONTINUE</Link></div></main>;
 return <main className="sky-app">
  <section className="sky-stage-shell">
  <div className="crash-sky-scene" aria-hidden="true">
   <div className="nebula"/>
   <div className="horizon-glow"/>
   <div className="stars"/>
   <div className="cloud-layer cloud-left-1"/>
   <div className="cloud-layer cloud-left-2"/>
   <div className="cloud-layer cloud-right-1"/>
   <div className="cloud-layer cloud-right-2"/>
   <div className="mountains"/>
  </div>
   <header className="sky-header"><div className="sky-header-left"><button className="sky-menu-button" onClick={()=>setDrawerOpen(true)} aria-label="Open menu">☰</button><Link href="/" className="sky-brand"><b>AVIATRIX</b></Link></div><div className="sky-balance"><b>৳{balance.toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></div></header>
   <div className="sky-round-strip"><SkyCrashRecentRounds items={history} onProof={n=>openProof(n)}/></div>
   <SkyCrashStage round={round} multiplier={multiplier} clock={clock} availability={state?.availability??'loading'} onFairness={()=>openProof()}/>
  </section>
  {error&&<div className="sky-error" role="alert">{error}</div>}
  {state?.availability==='disabled'&&<div className="sky-disabled-note">{state.reason==='MAINTENANCE'?'GAME UNDER MAINTENANCE':state.reason==='EMERGENCY_STOP'?'GAME TEMPORARILY STOPPED':'GAME IS CURRENTLY DISABLED'}<small>Admin must enable SkyCrash Pro before real-money play.</small></div>}
  <SkyCrashBetSlot slot={activeSlot} bet={selectedBet} otherBet={currentBets[activeSlot===1?1:0]} stake={stakes[activeSlot-1]} min={Number(config.min_bet_bdt??1)} max={Number(config.max_bet_bdt??10000)} quick={quick} phase={round?.phase??'BETTING_OPEN'} multiplier={multiplier} maxPayout={Number(config.maximum_gross_payout_bdt??100000)} busy={busySlot===activeSlot} auto={auto[activeSlot-1]} onSelectSlot={setActiveSlot} onStake={v=>setStake(activeSlot,v)} onAuto={p=>updateAuto(activeSlot,p)} onBet={()=>void placeBet(activeSlot)} onCashout={()=>void cashout(activeSlot)} onCancel={()=>void cancel(activeSlot)}/>
  <footer className="sky-foot-bar"><button onClick={()=>setModal('topx')}>♨ <span>Top X</span></button><button onClick={()=>{setFeedMode('top');setModal('topp');}}>♛ <span>Top Player</span></button><button onClick={()=>setModal('history')}>◷ <span>History</span></button></footer>
  <aside className={'sky-drawer '+(drawerOpen?'open':'')} aria-hidden={!drawerOpen}><div className="sky-drawer-head"><b>MENU</b><button onClick={()=>setDrawerOpen(false)}>×</button></div>{([{id:'history',label:'History',icon:'◷'},{id:'limits',label:'Bet Limit',icon:'☷'},{id:'rules',label:'Game Rules',icon:'▤'},{id:'sound',label:'Sound',icon:'♫'},{id:'fairness',label:'Fairness',icon:'⛨'}] as const).map(x=><button className="sky-drawer-item" key={x.id} onClick={()=>{setDrawerOpen(false);if(x.id==='fairness')openProof();else setModal(x.id);}}><span>{x.icon}</span>{x.label}</button>)}</aside>
  {drawerOpen&&<button className="sky-scrim" aria-label="Close menu" onClick={()=>setDrawerOpen(false)}/>}
  {modal&&<div className="sky-full-modal"><header><b>{modal==='topx'?'Top 10 Higher Multipliers':modal==='topp'?'Top 10 Players':modal==='history'?'History':modal==='limits'?'Bet Limit':modal==='rules'?'Game Rules':'Sound'}</b><button onClick={()=>setModal(null)}>×</button></header><div className="sky-modal-content">
   {modal==='history'&&<table><thead><tr><th>Round</th><th>Crash</th><th>Verify</th></tr></thead><tbody>{history.map(x=><tr key={x.round_no}><td>#{x.round_no}</td><td>{Number(x.crash_multiplier).toFixed(2)}×</td><td><button onClick={()=>openProof(x.round_no)}>Proof</button></td></tr>)}</tbody></table>}
   {modal==='limits'&&<><div className="sky-info-box"><b>Min Bet</b><span>৳{Number(config.min_bet_bdt??1).toFixed(2)}</span></div><div className="sky-info-box"><b>Max Bet</b><span>৳{Number(config.max_bet_bdt??10000).toFixed(2)}</span></div><div className="sky-info-box"><b>Max Multiplier</b><span>{Number(config.max_crash_multiplier??100).toFixed(2)}×</span></div><div className="sky-info-box"><b>Max Payout</b><span>৳{Number(config.maximum_gross_payout_bdt??100000).toLocaleString('en-BD')}</span></div></>}
   {modal==='rules'&&<><div className="sky-info-box">1. Every round result is generated and settled by the server.</div><div className="sky-info-box">2. Bets are accepted only during the server-controlled betting window.</div><div className="sky-info-box">3. The multiplier rises until the server crash point.</div><div className="sky-info-box">4. Cash out before the crash to settle your payout through the Central Wallet Bridge.</div><div className="sky-info-box">5. Pending wallet operations are reconciled by the game engine.</div></>}
   {modal==='sound'&&<div className="sky-info-box sky-sound-box"><div><b>Master Audio</b><button className="sky-sound-toggle" onClick={()=>setSoundOn(x=>!x)}>{soundOn?'ON':'OFF'}</button></div><label>Volume: {volume}%<input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>}
   {modal==='topx'&&<table><thead><tr><th>#</th><th>Round</th><th>Multiplier</th></tr></thead><tbody>{topX.map((x,i)=><tr key={x.round_no}><td>{i+1}</td><td>#{x.round_no}</td><td>{Number(x.crash_multiplier).toFixed(2)}×</td></tr>)}</tbody></table>}
   {modal==='topp'&&<table><thead><tr><th>#</th><th>Player</th><th>Won</th></tr></thead><tbody>{topPlayers.map((x:any,i:number)=><tr key={x.id??i}><td>{i+1}</td><td>{x.player??'Player'}</td><td>৳{Number(x.payout_bdt).toFixed(2)}</td></tr>)}</tbody></table>}
  </div></div>}
  {fairnessOpen&&<SkyCrashFairnessModal roundNo={proofRound??round?.round_no??0} round={proofRound===round?.round_no?round:undefined} onClose={()=>setFairnessOpen(false)} onLoad={async n=>{const r=await skyCrashRequest({action:'fairness',round_no:n});return r.data?.proof??null;}}/>}
  <div className="sky-bottom-safe"/>
 </main>;
}
