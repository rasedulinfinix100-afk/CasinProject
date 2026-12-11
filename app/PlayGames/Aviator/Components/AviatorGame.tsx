'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import AviatorHeader from './AviatorHeader';
import RecentRounds from './RecentRounds';
import GameStage from './GameStage';
import BettingPanel from './BettingPanel';
import BetsFeed from './BetsFeed';
import GameTutorial from './GameTutorial';
import AviatorChat from './AviatorChat';
import { useAviatorAudio } from './useAviatorAudio';
import { useAccountState } from '../../../../lib/useAccountState';
import { PROFILE_AVATARS, getProfileAvatarStorageKey, getProfileAvatarUrl } from '../../../../lib/profileAvatars';
import { GAMING_URL, GAMING_ANON_KEY } from '../../../../lib/aviatorAdmin';
import type { BetSlotState, RoundHistoryItem, RoundPhase } from './aviator.types';
import './styles/aviator.css';

const initialSlots: BetSlotState[] = [
  {id:1,amount:1,status:'ready',cashoutAt:null,payout:0,autoBet:false,autoCashOut:false,autoCashOutAt:1.10},
  {id:2,amount:1,status:'ready',cashoutAt:null,payout:0,autoBet:false,autoCashOut:false,autoCashOutAt:1.10},
];

const initialRoundHistory: RoundHistoryItem[] = [{id:250,multiplier:1.42},{id:249,multiplier:2.18},{id:248,multiplier:1.09},{id:247,multiplier:4.72},{id:246,multiplier:1.67},{id:245,multiplier:8.23},{id:244,multiplier:1.31},{id:243,multiplier:3.46},{id:242,multiplier:1.02},{id:241,multiplier:12.64},{id:240,multiplier:2.75},{id:239,multiplier:1.88},{id:238,multiplier:5.21},{id:237,multiplier:1.14},{id:236,multiplier:22.35},{id:235,multiplier:1.56},{id:234,multiplier:3.08},{id:233,multiplier:1.23},{id:232,multiplier:7.91},{id:231,multiplier:1.04},{id:230,multiplier:2.42},{id:229,multiplier:1.76},{id:228,multiplier:15.8},{id:227,multiplier:1.11},{id:226,multiplier:4.09}];

export default function AviatorGame() {
  const [phase,setPhase]=useState<RoundPhase>('waiting');
  const [countdown,setCountdown]=useState(8);
  const [multiplier,setMultiplier]=useState(1);
  const [flightElapsedMs,setFlightElapsedMs]=useState(0);
  const flightClock=useRef({elapsedMs:0,receivedAt:0});
  const [crashAt,setCrashAt]=useState(2.5);
  const [slots,setSlots]=useState<BetSlotState[]>(initialSlots);
  const [history,setHistory]=useState<RoundHistoryItem[]>(initialRoundHistory);
  const [roundHistoryOpen,setRoundHistoryOpen]=useState(false);
  const [demoCredits,setDemoCredits]=useState(10000);
  const [tutorial,setTutorial]=useState(false);
  const [menu,setMenu]=useState(false);
  const [chatOpen,setChatOpen]=useState(false);
  const [menuPage,setMenuPage]=useState<'free-bets'|'history'|'limits'|'rules'|'fair'|'avatar'|null>(null);
  const audio = useAviatorAudio(phase);
  const [animationsEnabled,setAnimationsEnabled]=useState(true);
  const account = useAccountState();
  const [avatar,setAvatar]=useState<string | null>(null);
  const [toast,setToast]=useState('');
  const [roundNo,setRoundNo]=useState(0);
  const [engineStatus,setEngineStatus]=useState('');
  const [currentProof,setCurrentProof]=useState<any>(null);
  const [lastProof,setLastProof]=useState<any>(null);
  const [proofStatus,setProofStatus]=useState('');
  const roundNumber=useMemo(()=>roundNo||history.length+1,[roundNo,history.length]);

  useEffect(() => {
    if (!account.userId) { setAvatar(null); return; }
    try {
      const saved = window.localStorage.getItem(getProfileAvatarStorageKey(account.userId));
      setAvatar(saved && PROFILE_AVATARS.includes(saved) ? saved : null);
    } catch { setAvatar(null); }
  }, [account.userId]);

  useEffect(() => {
    const syncAvatar = (event: StorageEvent) => {
      if (!account.userId || event.key !== getProfileAvatarStorageKey(account.userId)) return;
      setAvatar(event.newValue && PROFILE_AVATARS.includes(event.newValue) ? event.newValue : null);
    };
    window.addEventListener('storage', syncAvatar);
    return () => window.removeEventListener('storage', syncAvatar);
  }, [account.userId]);

  useEffect(()=>{
    let active=true;
    let reconnectTimer:ReturnType<typeof setTimeout>|null=null;
    let controller:AbortController|null=null;
    let lastPhase='';
    const applyEvent=(event:any)=>{
      if(event.phase==='history'){
        if(Array.isArray(event.items))setHistory(event.items.map((item:any)=>({id:Number(item.id),multiplier:Number(item.multiplier)})));
        return;
      }
      if(event.phase==='disabled'){
        setEngineStatus(event.message||'Aviator server game is disabled.');
        return;
      }
      if(event.phase==='error'){
        setEngineStatus(event.message||'Aviator server connection failed.');
        return;
      }
      setEngineStatus('');
      lastPhase=event.phase||'';
      if(event.round_no)setRoundNo(Number(event.round_no));
      if(event.server_seed_hash)setCurrentProof(event);
      if(event.phase==='waiting'){
        setPhase('waiting');
        setCountdown(Number(event.countdown??8));
        setMultiplier(1);
        setFlightElapsedMs(0);
        setSlots(current=>current.some(slot=>slot.status==='lost'||slot.status==='cashed')
          ?current.map(slot=>slot.status==='lost'||slot.status==='cashed'?{...slot,status:'ready',cashoutAt:null,payout:0}:slot)
          :current);
      }else if(event.phase==='flying'){
        const elapsed=Number(event.flight_elapsed_ms||0);
        flightClock.current={elapsedMs:elapsed,receivedAt:performance.now()};
        setPhase('flying');
        setFlightElapsedMs(elapsed);
        setMultiplier(Number(event.multiplier)||1);
      }else if(event.phase==='crashed'){
        const crashedAt=Number(event.crash_at||1);
        setPhase('crashed');
        setCountdown(8);
        setMultiplier(crashedAt);
        setCrashAt(crashedAt);
        setFlightElapsedMs(Number(event.flight_elapsed_ms||0));
        setLastProof(event);
        setProofStatus('');
        setHistory(current=>current.some(item=>item.id===Number(event.round_no))
          ?current:[{id:Number(event.round_no),multiplier:crashedAt},...current]);
        setSlots(current=>current.map(slot=>slot.status==='active'?{...slot,status:'lost'}:slot));
      }
    };
    const connect=async()=>{
      if(!active)return;
      controller=new AbortController();
      lastPhase='';
      try{
        const response=await fetch(GAMING_URL+'/functions/v1/aviator-engine',{
          method:'POST',
          headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY},
          body:JSON.stringify({action:'stream'}),
          cache:'no-store',
          signal:controller.signal,
        });
        if(!response.ok||!response.body){
          const payload=await response.json().catch(()=>({}));
          setEngineStatus(payload?.error||'Unable to connect to the Aviator server.');
          if(active)reconnectTimer=setTimeout(connect,5000);
          return;
        }
        const reader=response.body.getReader();
        const decoder=new TextDecoder();
        let buffer='';
        while(active){
          const {done,value}=await reader.read();
          if(done)break;
          buffer+=decoder.decode(value,{stream:true});
          let boundary=buffer.indexOf('\n\n');
          while(boundary>=0){
            const block=buffer.slice(0,boundary);
            buffer=buffer.slice(boundary+2);
            const line=block.split(/\r?\n/).find(item=>item.startsWith('data:'));
            if(line){try{applyEvent(JSON.parse(line.slice(5).trim()));}catch{}}
            boundary=buffer.indexOf('\n\n');
          }
        }
      }catch{
        if(active&&!controller?.signal.aborted)setEngineStatus('Reconnecting to the Aviator server…');
      }
      if(active)reconnectTimer=setTimeout(connect,lastPhase==='crashed'?1600:5000);
    };
    void connect();
    return ()=>{
      active=false;
      if(reconnectTimer)clearTimeout(reconnectTimer);
      controller?.abort();
    };
  },[]);

  useEffect(()=>{
    if(phase!=='flying')return;
    const timer=window.setInterval(()=>{
      const elapsed=flightClock.current.elapsedMs+Math.max(0,performance.now()-flightClock.current.receivedAt);
      setFlightElapsedMs(elapsed);
      setMultiplier(Math.exp(0.085*elapsed/1000));
    },16);
    return ()=>window.clearInterval(timer);
  },[phase]);

  // Always enter/reload the game at the top. Prevent mobile browser scroll
  // restoration from reopening the page part-way down after a refresh.
  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';

    const resetScroll = () => window.scrollTo(0, 0);
    resetScroll();
    window.addEventListener('pageshow', resetScroll);

    return () => {
      window.removeEventListener('pageshow', resetScroll);
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(()=>{
    if(!menu && !chatOpen && !roundHistoryOpen)return;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenu(false);setMenuPage(null);setChatOpen(false);setRoundHistoryOpen(false);}};
    window.addEventListener('keydown',closeOnEscape);
    return ()=>window.removeEventListener('keydown',closeOnEscape);
  },[menu,chatOpen,roundHistoryOpen]);

  const changeAmount=(id:1|2,amount:number)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,amount}:slot));
  const placeBet=(id:1|2)=>{
    if(phase==='crashed')return;
    const selected=slots.find(slot=>slot.id===id);
    if(!selected||selected.status==='active'||selected.status==='queued'||selected.amount>demoCredits)return;
    setDemoCredits(value=>value-selected.amount);
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:phase==='waiting'?'queued':phase==='flying'?'active':'ready'}:slot));
  };
  const cashout=(id:1|2)=>{
    const selected=slots.find(slot=>slot.id===id);
    if(!selected||selected.status!=='active'||phase!=='flying')return;
    const win=Number((selected.amount*multiplier).toFixed(2));
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'cashed',cashoutAt:multiplier,payout:win}:slot));
    setDemoCredits(value=>value+win);
    setToast(`Cashed out at ${multiplier.toFixed(2)}x · Win ${win.toLocaleString('en-US')} BDT (demo)`);
    window.setTimeout(()=>setToast(''),2600);
  };
  const toggleAutoBet=(id:1|2,enabled:boolean)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoBet:enabled}:slot));
  const toggleAutoCashOut=(id:1|2,enabled:boolean)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoCashOut:enabled}:slot));
  const setAutoCashOutAt=(id:1|2,value:number)=>setSlots(current=>current.map(slot=>slot.id===id?{...slot,autoCashOutAt:value}:slot));

  const cancel=(id:1|2)=>{
    const selected=slots.find(slot=>slot.id===id);
    if(selected?.status==='queued')setDemoCredits(value=>value+selected.amount);
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'ready'}:slot));
  };

  useEffect(()=>{
    if(phase!=='flying')return;
    setSlots(current=>current.map(slot=>slot.status==='queued'?{...slot,status:'active'}:slot));
  },[phase]);

  // Auto Bet repeats the configured stake once at the start of each new round.
  useEffect(()=>{
    if(phase!=='waiting')return;
    let availableCredits=demoCredits;
    slots.forEach(slot=>{
      if(slot.autoBet&&slot.status==='ready'&&slot.amount<=availableCredits){
        placeBet(slot.id);
        availableCredits-=slot.amount;
      }
    });
  },[phase,slots,demoCredits]);

  // Auto Cash Out exits an active slot as soon as its target multiplier is reached.
  useEffect(()=>{
    if(phase!=='flying')return;
    slots.forEach(slot=>{if(slot.status==='active'&&slot.autoCashOut&&multiplier>=slot.autoCashOutAt)cashout(slot.id);});
  },[phase,multiplier,slots]);

  const verifyLastRound=async()=>{
    if(!lastProof?.server_seed)return;
    try{
      const seed=String(lastProof.server_seed);
      const hash=bufferHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed)));
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(String(lastProof.client_seed)+':'+String(lastProof.nonce)+':aviator-hmac-sha256-v1'));
      const digest=bufferHex(signature);
      const sample=Number(BigInt('0x'+digest.slice(0,13)))/4503599627370496;
      const base=Math.max(1,Math.min(1000,Math.floor(99/(1-sample))/100));
      const threshold=lastProof.config_snapshot?.min_crash_multiplier==null?1:Number(lastProof.config_snapshot.min_crash_multiplier);
      const expected=Math.max(base,threshold);
      const valid=hash===lastProof.server_seed_hash
        &&base.toFixed(2)===Number(lastProof.base_crash_at).toFixed(2)
        &&expected.toFixed(2)===Number(lastProof.crash_at).toFixed(2);
      setProofStatus(valid?'Verified · server seed and crash result match.':'Verification failed · proof does not match.');
    }catch{setProofStatus('Verification unavailable in this browser.');}
  };

  return <main className={`aviator-page ${animationsEnabled?'':'animations-off'}`}>
    <AviatorHeader demoCredits={demoCredits} menuOpen={menu} chatOpen={chatOpen} onMenu={()=>{setMenu(value=>!value);setMenuPage(null);setChatOpen(false);}} onChat={()=>{setChatOpen(true);setMenu(false);setMenuPage(null);}}/>
    {chatOpen&&<AviatorChat onClose={()=>setChatOpen(false)}/>}
    {roundHistoryOpen&&<div className="aviator-round-history-backdrop" onMouseDown={()=>setRoundHistoryOpen(false)}><section className="aviator-round-history-panel" role="dialog" aria-modal="true" aria-label="Round history" onMouseDown={event=>event.stopPropagation()}><header><span>Round History</span><button type="button" aria-label="Close round history" onClick={()=>setRoundHistoryOpen(false)}>×</button></header><div className="aviator-round-history-list">{history.map(item=><span className={item.multiplier<2?'is-low':item.multiplier<10?'is-medium':'is-high'} key={item.id}>{item.multiplier.toFixed(2)}x</span>)}</div></section></div>}
    {menu&&<div className="aviator-menu-backdrop" onMouseDown={()=>{setMenu(false);setMenuPage(null);}}>
      <section id="aviator-game-menu" className="aviator-menu-panel" role="dialog" aria-modal="true" aria-label="Game menu" onMouseDown={event=>event.stopPropagation()}>
        {menuPage===null ? <>
          <div className="aviator-menu-profile">
            <div className="aviator-menu-avatar">{avatar ? <img src={getProfileAvatarUrl(avatar)} alt="Selected avatar" /> : <span>👤</span>}</div>
            <div className="aviator-menu-player"><strong>Demo Player</strong><small>Guest account</small></div>
            <button className="aviator-menu-change-avatar" onClick={()=>setMenuPage('avatar')}><span>◎</span> Change<br/>Avatar</button>
          </div>
          <div className="aviator-menu-settings">
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">♫</span><span>Background Music</span><button className={audio.musicEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.musicEnabled} aria-label="Background Music" onClick={()=>audio.setMusicEnabled(!audio.musicEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">✈</span><span>Flying Sound</span><button className={audio.flyingEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.flyingEnabled} aria-label="Flying Sound" onClick={()=>audio.setFlyingEnabled(!audio.flyingEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">◉</span><span>Crash Sound</span><button className={audio.crashEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={audio.crashEnabled} aria-label="Crash Sound" onClick={()=>audio.setCrashEnabled(!audio.crashEnabled)}><i/></button></div>
            <div className="aviator-menu-setting"><span className="aviator-menu-symbol">♧</span><span>Animation</span><button className={animationsEnabled?'aviator-switch is-on':'aviator-switch'} role="switch" aria-checked={animationsEnabled} aria-label="Animation" onClick={()=>setAnimationsEnabled(v=>!v)}><i/></button></div>
          </div>
          <nav className="aviator-menu-links" aria-label="Game options">
            <button onClick={()=>setMenuPage('free-bets')}><span>☆</span>Free Bets</button>
            <button onClick={()=>setMenuPage('history')}><span>◴</span>My Bet History</button>
            <button onClick={()=>setMenuPage('limits')}><span>▣</span>Game Limits</button>
            <button onClick={()=>{setMenu(false);setTutorial(true);}}><span>?</span>How To Play</button>
            <button onClick={()=>setMenuPage('rules')}><span>▤</span>Game Rules</button>
            <button onClick={()=>setMenuPage('fair')}><span>♢</span>Provably Fair Settings</button>
          </nav>
        </> : <>
          <div className="aviator-menu-subhead"><button onClick={()=>setMenuPage(null)} aria-label="Back to menu">‹</button><strong>{menuPage==='free-bets'?'Free Bets':menuPage==='history'?'My Bet History':menuPage==='limits'?'Game Limits':menuPage==='avatar'?'Change Avatar':menuPage==='rules'?'Game Rules':'Provably Fair Settings'}</strong></div>
          {menuPage==='avatar'&&<div className="aviator-avatar-picker">{PROFILE_AVATARS.map(filename=><button type="button" key={filename} className={avatar===filename?'selected':''} aria-label={`Select avatar ${filename}`} aria-pressed={avatar===filename} onClick={()=>{if(account.userId){try{window.localStorage.setItem(getProfileAvatarStorageKey(account.userId),filename);}catch{}}setAvatar(filename);setMenuPage(null);}}><img src={getProfileAvatarUrl(filename)} alt="" loading="lazy" /></button>)}</div>}
          {menuPage==='free-bets'&&<div className="aviator-menu-info"><strong>No Free Bets Available</strong><p>This demo game does not issue promotional or free bets.</p></div>}
          {menuPage==='history'&&<div className="aviator-menu-history">{history.map((item,index)=><div key={item.id}><span>Round {history.length-index}</span><strong>{item.multiplier.toFixed(2)}x</strong></div>)}</div>}
          {menuPage==='limits'&&<div className="aviator-menu-info"><strong>Demo Game Limits</strong><p>Demo credits: {demoCredits.toLocaleString('en-US')} BDT</p><p>Bet controls are limited to the amounts shown on the game screen. No real-money deposits or withdrawals are available in this demo.</p></div>}
          {menuPage==='rules'&&<div className="aviator-menu-info"><strong>Game Rules</strong><p>Place a demo bet before the round starts. The server controls the round start and crash result. The displayed multiplier follows server time. Cash out before the server crash event to receive the displayed demo payout. If the round ends first, an active demo bet is lost.</p><p>Each betting slot operates independently. Demo credits and demo payouts remain local and have no cash value.</p></div>}
          {menuPage==='fair'&&<div className="aviator-menu-info"><strong>Server-side Provably Fair</strong><p>Each round publishes a SHA-256 server-seed commitment before betting. After the crash, the server reveals the seed so the outcome can be independently checked.</p><p>Algorithm: HMAC-SHA256 · 1% house edge · maximum 1000.00x.</p><p>Current commitment: {currentProof?.server_seed_hash||'Waiting for server round…'}</p><p>Client seed: {currentProof?.client_seed||'—'} · Nonce: {currentProof?.nonce??'—'}</p>{lastProof?.server_seed&&<><p>Last crash: {Number(lastProof.crash_at).toFixed(2)}x · Base result: {Number(lastProof.base_crash_at).toFixed(2)}x</p><p>Revealed server seed: {lastProof.server_seed}</p><button type="button" onClick={verifyLastRound}>Verify Last Round</button>{proofStatus&&<p>{proofStatus}</p>}</>}</div>}
        </>}
        <button className="aviator-menu-close" onClick={()=>{setMenu(false);setMenuPage(null);}}>×</button>
      </section>
    </div>}
    <div className="aviator-layout">
      <BetsFeed phase={phase} multiplier={multiplier}/>
      <div className="aviator-main">
        <RecentRounds items={history} onMore={()=>setRoundHistoryOpen(true)}/>
        {engineStatus&&<div className="aviator-engine-status" role="status">{engineStatus}</div>}
        <GameStage phase={phase} multiplier={multiplier} countdown={countdown} crashAt={crashAt} flightElapsedMs={flightElapsedMs} minCrashMultiplier={currentProof?.config_snapshot?.min_crash_multiplier??null}/>
        <BettingPanel slots={slots} phase={phase} multiplier={multiplier} onAmountChange={changeAmount} onBet={placeBet} onCashout={cashout} onCancel={cancel} onAutoBetChange={toggleAutoBet} onAutoCashOutChange={toggleAutoCashOut} onAutoCashOutAtChange={setAutoCashOutAt}/>
        <div className="aviator-mobile-feed"><BetsFeed phase={phase} multiplier={multiplier}/></div>
        <div className="aviator-footer"><span>ROUND #{roundNumber}</span><span>DEMO MODE · NO REAL MONEY</span><button onClick={()=>setTutorial(true)}>HOW TO PLAY ?</button></div>
      </div>
    </div>
    {toast&&<div className="aviator-toast">✓ {toast}</div>}
    <GameTutorial open={tutorial} onClose={()=>setTutorial(false)}/>
  </main>;
}
