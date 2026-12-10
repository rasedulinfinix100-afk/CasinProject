'use client';

import { useEffect, useMemo, useState } from 'react';
import AviatorHeader from './AviatorHeader';
import RecentRounds from './RecentRounds';
import GameStage from './GameStage';
import BettingPanel from './BettingPanel';
import BetsFeed from './BetsFeed';
import GameTutorial from './GameTutorial';
import type { BetSlotState, RoundHistoryItem, RoundPhase } from './aviator.types';
import './styles/aviator.css';

const initialSlots: BetSlotState[] = [
  {id:1,amount:100,status:'ready',cashoutAt:null,payout:0},
  {id:2,amount:200,status:'ready',cashoutAt:null,payout:0},
];

export default function AviatorGame() {
  const [phase,setPhase]=useState<RoundPhase>('waiting');
  const [countdown,setCountdown]=useState(8);
  const [multiplier,setMultiplier]=useState(1);
  const [crashAt,setCrashAt]=useState(2.5);
  const [slots,setSlots]=useState<BetSlotState[]>(initialSlots);
  const [history,setHistory]=useState<RoundHistoryItem[]>([{id:1,multiplier:1.42},{id:2,multiplier:2.18},{id:3,multiplier:1.09},{id:4,multiplier:4.72},{id:5,multiplier:1.67},{id:6,multiplier:8.23}]);
  const [demoCredits,setDemoCredits]=useState(10000);
  const [tutorial,setTutorial]=useState(false);
  const [menu,setMenu]=useState(false);
  const [toast,setToast]=useState('');
  const roundNumber=useMemo(()=>history.length+1,[history.length]);

  useEffect(()=>{
    const intervalMs = phase === 'waiting' ? 1000 : phase === 'crashed' ? 1500 : 16;
    let previousFlightTick = performance.now();
    const timer=window.setInterval(()=>{
      if(phase==='waiting'){
        setCountdown(value=>{
          if(value<=1){setPhase('flying');setMultiplier(1);setCrashAt(Number((1.25+Math.random()*5.5).toFixed(2)));return 8;}
          return value-1;
        });
      } else if(phase==='flying'){
        const now = performance.now();
        const elapsedMs = Math.max(0, Math.min(100, now - previousFlightTick));
        previousFlightTick = now;
        setMultiplier(value=>{
          const next=value*Math.pow(1.0009,(elapsedMs/16)*3.84);
          if(next>=crashAt){
            setPhase('crashed');
            setSlots(current=>current.map(slot=>slot.status==='active'?{...slot,status:'lost'}:slot));
            setHistory(current=>[{id:Date.now(),multiplier:crashAt},...current].slice(0,12));
            return crashAt;
          }
          return next;
        });
      } else {
        setPhase('waiting');setCountdown(8);
        setSlots(current=>current.map(slot=>slot.status==='lost'||slot.status==='cashed'?{...slot,status:'ready',cashoutAt:null,payout:0}:slot));
      }
    },intervalMs);
    return ()=>window.clearInterval(timer);
  },[phase,crashAt]);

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
  const cancel=(id:1|2)=>{
    const selected=slots.find(slot=>slot.id===id);
    if(selected?.status==='queued')setDemoCredits(value=>value+selected.amount);
    setSlots(current=>current.map(slot=>slot.id===id?{...slot,status:'ready'}:slot));
  };

  useEffect(()=>{
    if(phase!=='flying')return;
    setSlots(current=>current.map(slot=>slot.status==='queued'?{...slot,status:'active'}:slot));
  },[phase]);

  return <main className="aviator-page">
    <AviatorHeader demoCredits={demoCredits} onMenu={()=>setMenu(value=>!value)}/>
    {menu&&<div className="aviator-menu"><button onClick={()=>setTutorial(true)}>How to play</button><button onClick={()=>setMenu(false)}>Close menu</button></div>}
    <div className="aviator-layout">
      <BetsFeed phase={phase} multiplier={multiplier}/>
      <div className="aviator-main">
        <RecentRounds items={history}/>
        <GameStage phase={phase} multiplier={multiplier} countdown={countdown} crashAt={crashAt}/>
        <BettingPanel slots={slots} phase={phase} multiplier={multiplier} onAmountChange={changeAmount} onBet={placeBet} onCashout={cashout} onCancel={cancel}/>
        <div className="aviator-mobile-feed"><BetsFeed phase={phase} multiplier={multiplier}/></div>
        <div className="aviator-footer"><span>ROUND #{roundNumber}</span><span>DEMO MODE · NO REAL MONEY</span><button onClick={()=>setTutorial(true)}>HOW TO PLAY ?</button></div>
      </div>
    </div>
    {toast&&<div className="aviator-toast">✓ {toast}</div>}
    <GameTutorial open={tutorial} onClose={()=>setTutorial(false)}/>
  </main>;
}
