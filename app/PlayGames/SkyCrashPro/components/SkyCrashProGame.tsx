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
const openStatuses=['pending_debit','queued','active','settlement_pending'];
export default function SkyCrashProGame(){
 const [state,setState]=useState<SkyState|null>(null),[round,setRound]=useState<SkyRound|null>(null),[multiplier,setMultiplier]=useState(1),[bets,setBets]=useState<SkyBet[]>([]),[balance,setBalance]=useState(0),[loading,setLoading]=useState(true),[signedIn,setSignedIn]=useState(false),[error,setError]=useState(''),[busySlot,setBusySlot]=useState<number|null>(null),[stakes,setStakes]=useState<[number,number]>([100,100]),[auto,setAuto]=useState<AutoSettings[]>(initialAuto),[feedMode,setFeedMode]=useState<'all'|'my'|'top'>('all'),[feed,setFeed]=useState<any[]>([]),[fairnessOpen,setFairnessOpen]=useState(false),[proofRound,setProofRound]=useState<number|null>(null),[clock,setClock]=useState(Date.now());
 const autoAttempted=useRef<Record<number,string|null>>({1:null,2:null});
 const refresh=useCallback(async()=>{const r=await skyCrashRequest({action:'bootstrap'});if(r.error){setError(r.error.message);setLoading(false);return;}const d=r.data as SkyState;setState(d);setRound(d.round);setMultiplier(Number(d.live_multiplier??1));setBets(d.bets??[]);setBalance(Number(d.balance??0));setLoading(false);setError('');},[]);
 const loadFeed=useCallback(async(mode:'all'|'my'|'top')=>{if(mode==='my'){setFeed(bets);return;}const r=await skyCrashRequest({action:'feed',mode});if(!r.error)setFeed(r.data?.bets??[]);},[bets]);
 useEffect(()=>{document.body.classList.add('skycrash-route');return()=>document.body.classList.remove('skycrash-route');},[]);
 useEffect(()=>{let active=true;supabase.auth.getSession().then(({data})=>{if(!active)return;setSignedIn(Boolean(data.session));if(data.session)void refresh();else setLoading(false);});return()=>{active=false};},[refresh]);
 useEffect(()=>{if(!signedIn)return;let stopped=false,controller:AbortController|null=null;const connect=async()=>{while(!stopped){controller=new AbortController();try{await skyCrashEngineStream(s=>{if(stopped)return;setRound(s.round??null);setMultiplier(Number(s.live_multiplier??1));},controller.signal);}catch{}if(!stopped)await new Promise(r=>setTimeout(r,450));}};void connect();return()=>{stopped=true;controller?.abort();};},[signedIn]);
 useEffect(()=>{const t=window.setInterval(()=>setClock(Date.now()),200);return()=>window.clearInterval(t);},[]);
 useEffect(()=>{if(feedMode==='my')setFeed(bets);else void loadFeed(feedMode);},[feedMode,bets,loadFeed]);
 const config=state?.config??{},quick=Array.isArray(config.quick_bet_amounts)?config.quick_bet_amounts:[50,100,500,1000];
 const currentBets=useMemo(()=>[1,2].map(slot=>bets.filter(b=>b.slot_no===slot&&openStatuses.includes(b.status)).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]??null),[bets]);
 const placeBet=useCallback(async(slot:1|2)=>{if(busySlot!==null)return;setBusySlot(slot);setError('');const setting=auto[slot-1],r=await skyCrashRequest({action:'bet',slot_no:slot,stake_bdt:stakes[slot-1],client_request_id:crypto.randomUUID(),auto_cashout_multiplier:setting.enabled&&setting.autoCashout>=1.01?setting.autoCashout:null});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[auto,busySlot,refresh,stakes]);
 const cashout=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlot!==null)return;setBusySlot(slot);setError('');const r=await skyCrashRequest({action:'cashout',bet_id:bet.id});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[busySlot,currentBets,refresh]);
 const cancel=useCallback(async(slot:1|2)=>{const bet=currentBets[slot-1];if(!bet||busySlot!==null)return;setBusySlot(slot);setError('');const r=await skyCrashRequest({action:'cancel',bet_id:bet.id});if(r.error)setError(r.error.message);await refresh();setBusySlot(null);},[busySlot,currentBets,refresh]);
 useEffect(()=>{if(!signedIn||round?.phase!=='BETTING_OPEN'||busySlot!==null)return;([1,2] as const).forEach(slot=>{const setting=auto[slot-1],bet=currentBets[slot-1];if(setting.enabled&&!bet&&autoAttempted.current[slot]!==String(round.id)){autoAttempted.current[slot]=String(round.id);void placeBet(slot);}});},[auto,busySlot,currentBets,placeBet,round?.id,round?.phase,signedIn]);
 const setStake=(slot:1|2,value:number)=>setStakes(old=>{const next:[number,number]=[...old];next[slot-1]=Math.max(Number(config.min_bet_bdt??1),Math.min(Number(config.max_bet_bdt??10000),Number.isFinite(value)?Math.round(value*100)/100:Number(config.min_bet_bdt??1)));return next;});
 const updateAuto=(slot:1|2,patch:Partial<AutoSettings>)=>setAuto(old=>old.map((x,i)=>i===slot-1?{...x,...patch}:x));
 const openProof=()=>{if(!round)return;setProofRound(round.round_no);setFairnessOpen(true);};
 if(!signedIn&&!loading)return <main className="sky-login"><div className="sky-login-card"><div className="sky-logo-mark">SC</div><h1>SKYCRASH PRO</h1><p>Sign in to play with your BDT wallet.</p><Link href="/User/Account/login/">LOGIN TO CONTINUE</Link></div></main>;
 return <main className="sky-app">
  <header className="sky-header"><Link href="/" className="sky-brand"><span className="sky-logo-mark">SC</span><span><b>SKYCRASH PRO</b><small>LIVE CRASH GAME</small></span></Link><div className="sky-head-right"><div className="sky-balance"><small>WALLET BALANCE</small><b>৳{balance.toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></div><button className="sky-refresh" onClick={()=>void refresh()} aria-label="Refresh balance">↻</button></div></header>
  <div className="sky-round-strip"><span>RECENT</span><SkyCrashRecentRounds items={state?.history??[]} onProof={n=>{setProofRound(n);setFairnessOpen(true);}}/></div>
  <div className="sky-main-grid"><section className="sky-game-column">
    <SkyCrashStage round={round} multiplier={multiplier} clock={clock} availability={state?.availability??'loading'} onFairness={openProof}/>
    {error&&<div className="sky-error" role="alert">{error}</div>}
    {state?.availability==='disabled'&&<div className="sky-disabled-note">{state.reason==='MAINTENANCE'?'GAME UNDER MAINTENANCE':state.reason==='EMERGENCY_STOP'?'GAME TEMPORARILY STOPPED':'GAME IS CURRENTLY DISABLED'}<small>Admin must enable SkyCrash Pro before real-money play.</small></div>}
    <div className="sky-slots-grid">{([1,2] as const).map(slot=><SkyCrashBetSlot key={slot} slot={slot} bet={currentBets[slot-1]} stake={stakes[slot-1]} min={Number(config.min_bet_bdt??10)} max={Number(config.max_bet_bdt??10000)} quick={quick} phase={round?.phase??'BETTING_OPEN'} multiplier={multiplier} maxPayout={Number(config.maximum_gross_payout_bdt??100000)} busy={busySlot===slot} auto={auto[slot-1]} onStake={v=>setStake(slot,v)} onAuto={p=>updateAuto(slot,p)} onBet={()=>void placeBet(slot)} onCashout={()=>void cashout(slot)} onCancel={()=>void cancel(slot)}/>)}</div>
    <div className="sky-proof-row"><span><i/> SERVER-SETTLED • BDT WALLET</span><button onClick={openProof}>PROVABLY FAIR ↗</button></div>
   </section><aside className="sky-feed-column"><SkyCrashBetsFeed mode={feedMode} onMode={setFeedMode} bets={feedMode==='my'?bets:feed}/></aside></div>
  {fairnessOpen&&<SkyCrashFairnessModal roundNo={proofRound??round?.round_no??0} round={proofRound===round?.round_no?round:undefined} onClose={()=>setFairnessOpen(false)} onLoad={async n=>{const r=await skyCrashRequest({action:'fairness',round_no:n});return r.data?.proof??null;}}/>}
  <div className="sky-bottom-safe"/>
 </main>;
}
