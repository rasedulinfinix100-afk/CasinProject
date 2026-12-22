'use client';
import {useEffect,useRef} from 'react';
import type {SkyRound} from '../skycrash.types';

export default function SkyCrashStage({round,multiplier,clock,availability,onFairness}:{round:SkyRound|null;multiplier:number;clock:number;availability:string;onFairness:()=>void}){
 const running=round?.phase==='RUNNING',crashed=round?.phase==='CRASHED'||round?.phase==='SETTLED';
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 const serverValue=running?Math.max(1,Number(multiplier)||1):crashed?Math.max(1,Number(round?.crash_multiplier??multiplier??1)):1;
 const displayRef=useRef(1),targetRef=useRef(serverValue);
 const jetRef=useRef<HTMLDivElement|null>(null),hudValueRef=useRef<HTMLElement|null>(null);
 const fillRef=useRef<SVGPathElement|null>(null),trailRef=useRef<SVGPathElement|null>(null),trailBaseRef=useRef<SVGPathElement|null>(null),trailFlowRef=useRef<SVGPathElement|null>(null),highWaveRef=useRef<SVGPathElement|null>(null);
 const sampleRef=useRef({value:serverValue,at:0,roundId:round?.id??null});
 const segmentRef=useRef({from:1,to:1,start:0,duration:100});
 targetRef.current=serverValue;
 const p0={x:5,y:91},p1={x:18,y:91},p2={x:48,y:76},p3={x:92,y:9};
 const mix=(a:{x:number;y:number},b:{x:number;y:number},u:number)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
 const buildFlight=(v:number)=>{
  const t=Math.max(0,Math.min(1,1-Math.exp(-Math.log(Math.max(1,v))*0.42*1.7*1.4*4)));
  const a=mix(p0,p1,t),b=mix(p1,p2,t),d=mix(a,b,t),end=mix(d,mix(b,mix(p2,p3,t),t),t);
  const dx=3*(1-t)*(1-t)*(p1.x-p0.x)+6*(1-t)*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x);
  const dy=3*(1-t)*(1-t)*(p1.y-p0.y)+6*(1-t)*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y);
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const curve='M '+p0.x+' '+p0.y+' C '+a.x+' '+a.y+' '+d.x+' '+d.y+' '+end.x+' '+end.y;
  return {t,x:end.x,y:end.y,angle,curve,fill:curve+' L '+end.x+' 100 L 5 100 Z'};
 };
 // Treat each server multiplier update as a timed animation sample. The RAF loop
 // blends between samples using the measured arrival interval, like Aviator's
 // elapsed-time interpolation, instead of chasing each snapshot with a lagging spring.
 useEffect(()=>{
  const now=performance.now();
  if(!running){
   displayRef.current=serverValue;
   sampleRef.current={value:serverValue,at:now,roundId:round?.id??null};
   segmentRef.current={from:serverValue,to:serverValue,start:now,duration:100};
   return;
  }
  if(sampleRef.current.at===0||sampleRef.current.roundId!==(round?.id??null)||sampleRef.current.value!==serverValue){
   const newRound=sampleRef.current.roundId!==(round?.id??null);
   const previousAt=sampleRef.current.at;
   const interval=previousAt>0?now-previousAt:100;
   const from=newRound?1:displayRef.current;
   if(newRound)displayRef.current=1;
   segmentRef.current={from,to:Math.max(from,serverValue),start:now,duration:Math.max(50,Math.min(1000,interval))};
   sampleRef.current={value:serverValue,at:now,roundId:round?.id??null};
  }
 },[running,serverValue,round?.id]);
 useEffect(()=>{
  if(!running)return;
  let raf=0,live=true;
  const tick=(now:number)=>{
   if(!live)return;
   const segment=segmentRef.current;
   const progress=Math.max(0,Math.min(1,(now-segment.start)/segment.duration));
   const eased=progress*progress*(3-2*progress);
   const next=segment.from+(segment.to-segment.from)*eased;
   displayRef.current=Math.max(displayRef.current,next);
   const frame=buildFlight(displayRef.current);
   const d=frame.curve;
   if(jetRef.current){jetRef.current.style.left='0';jetRef.current.style.top='0';jetRef.current.style.transform='translate3d(calc('+frame.x+'% - 6px),calc('+frame.y+'% - 26px),0) rotate('+frame.angle+'deg)';}
   if(fillRef.current)fillRef.current.setAttribute('d',frame.fill);
   if(trailRef.current)trailRef.current.setAttribute('d',d);
   if(trailBaseRef.current)trailBaseRef.current.setAttribute('d',d);
   if(trailFlowRef.current)trailFlowRef.current.setAttribute('d',d);
   if(highWaveRef.current)highWaveRef.current.setAttribute('d',d);
   if(hudValueRef.current)hudValueRef.current.textContent=displayRef.current.toFixed(2)+'x';
   raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  return()=>{live=false;cancelAnimationFrame(raf);};
 },[running,round?.id]);
 // Render the static frame from server state; the live RAF loop updates only flight DOM nodes.
 const value=running?displayRef.current:serverValue;
 const {x,y,angle,curve,fill}=buildFlight(value);
 const tier=value<1.2?'low':value<4?'base':value<10?'purple':'gold';
 const high=value>=10,altitude=running?Math.min(99999,Math.floor((value-1)*125)):0;
 const speed=running?Math.max(1,Math.round(18*Math.pow(value,1.28))):0;
 const trailColor=crashed?'#DC2626':tier==='low'?'#EF4444':tier==='base'?'#59D2FE':tier==='purple'?'#8B5CF6':'#F59E0B';
 return <section className={'sky-stage '+(running?'is-running':crashed?'is-crashed':'is-waiting')+(high?' is-high':'')+(running?' tier-'+tier:'')}>
  <svg className="sky-stage-fx" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <defs>
    <linearGradient id="sky-flight-glow" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor={trailColor} stopOpacity=".05"/><stop offset="55%" stopColor={trailColor} stopOpacity=".2"/><stop offset="100%" stopColor={trailColor} stopOpacity=".48"/></linearGradient>
    <linearGradient id="sky-flight-line" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor={trailColor}/><stop offset="58%" stopColor={trailColor}/><stop offset="100%" stopColor={trailColor}/></linearGradient>
    <filter id="sky-trail-glow"><feGaussianBlur stdDeviation="1.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   </defs>
   {Array.from({length:6},(_,i)=>{const v=18+i*14;return <path key={'h'+i} d={'M0 '+v+' H100'} stroke="#94a3b8" strokeOpacity=".10" strokeWidth=".25"/>;})}
   {Array.from({length:5},(_,i)=>{const v=10+i*20;return <path key={'v'+i} d={'M'+v+' 0 V100'} stroke="#94a3b8" strokeOpacity=".07" strokeWidth=".25"/>;})}
   {[24,44,64,84].map(r=><path key={r} d={'M 4 94 A '+r+' '+r+' 0 0 1 '+(4+r)+' '+(94-r)} fill="none" stroke="#38bdf8" strokeOpacity=".12" strokeWidth=".25"/> )}
   {[1,2,3,4].map(i=><text key={i} x="2" y={92-i*18} fill="#aab5c7" fillOpacity=".55" fontSize="2.5">{i*250}m</text>)}
   {(running||crashed)&&<><path ref={fillRef} d={fill} fill="url(#sky-flight-glow)" opacity={crashed ? 0.22 : 0.9}/><path ref={trailRef} d={curve} fill="none" stroke={trailColor} strokeOpacity=".72" strokeWidth="4.2" strokeLinecap="round" filter="url(#sky-trail-glow)"/><path ref={trailBaseRef} className="sky-flight-trail-base" d={curve} fill="none" stroke="url(#sky-flight-line)" strokeOpacity=".95" strokeWidth="1.8" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>{running&&<path ref={trailFlowRef} className="sky-flight-trail-flow" d={curve} fill="none" stroke="#e0f7ff" strokeOpacity=".9" strokeWidth="1.15" strokeLinecap="round" strokeDasharray="10 7" vectorEffect="non-scaling-stroke"/>}</>}
   {running&&high&&<path d={curve} fill="none" stroke="#fef3c7" strokeOpacity=".25" strokeWidth="4" strokeDasharray="1 5" ref={highWaveRef} className="sky-high-wave"/>}
  </svg>
  {!crashed&&<div ref={jetRef} className={'sky-jet '+(running?'in-flight':'parked')+(high?' high-speed':'')} style={{left:running?'0':'8%',top:running?'0':'89%',transform:running?'translate3d(calc('+x+'% - 6px),calc('+y+'% - 26px),0) rotate('+angle+'deg)':'translate(-52px,-26px) rotate(0deg)',transformOrigin:'6px 26px'}}><svg viewBox="0 0 108 52" aria-hidden="true"><defs><linearGradient id="jet-body" x1="16" y1="16" x2="93" y2="36"><stop stopColor="#f8fafc"/><stop offset=".55" stopColor="#cbd5e1"/><stop offset="1" stopColor="#64748b"/></linearGradient><radialGradient id="jet-exhaust"><stop stopColor={high?'#fbbf24':'#38bdf8'}/><stop offset="1" stopColor="#3563eb" stopOpacity="0"/></radialGradient></defs><ellipse cx="12" cy="26" rx="12" ry="5" fill="url(#jet-exhaust)"/><path d="M36 27L20 46H42L58 27H36Z" fill="#334155"/><path d="M16 25L6 9H19L29 25H16Z" fill="#e11d48"/><path d="M16 26C24 18 40 15 68 17C82 18 90 22 93 26C90 30 82 34 68 35C40 37 24 34 16 26Z" fill="url(#jet-body)"/><path d="M56 17.5C65 17.5 72 19.5 76 23H56V17.5Z" fill="#0f172a"/><path d="M58 19.5L70 22.5H58V19.5Z" fill="#38bdf8" opacity=".8"/><path d="M89 22L97 26L89 30V22Z" fill="#f59e0b"/><g className="sky-propeller"><ellipse cx="94" cy="26" rx="2.2" ry="16" fill="#f8fafc"/></g></svg></div>}
  {crashed&&<div className="sky-crash-burst" key={round?.id??'crash'} style={{left:x+"%",top:y+"%"}}><i/><i/><i/><i/><b>✦</b></div>}
  <div className="sky-hud"><div className="sky-hud-sub">{running?(value>=5?'CRUISING...':'ASCENDING...'):crashed?'FLIGHT CRASHED':remain>0?'LAUNCHING...':'READY'}</div>{running||crashed?<strong ref={hudValueRef} className={'sky-hud-x '+(crashed?'crashed':'tier-'+tier)}>{value.toFixed(2)}x</strong>:<strong className="sky-hud-count">{remain>0?remain:availability==='disabled'?'—':'READY'}</strong>}{running&&<small>{high?'HIGH MULTIPLIER · ':'LIVE MULTIPLIER · '}SERVER SYNC</small>}{crashed&&<small>SERVER CRASH RESULT · ROUND COMPLETE</small>}{!running&&!crashed&&<small>{availability==='disabled'?'GAME UNAVAILABLE':'PLANE READY AT RUNWAY'}</small>}</div>
  {crashed&&<div className="sky-crash-flash">CRASHED</div>}
  <div className="sky-stage-bottom"><span>ROUND #{round?.round_no??'—'}</span><span>{round?.server_seed_hash?'HASH '+round.server_seed_hash.slice(0,12)+'…':'SERVER VERIFIED ROUND'}</span></div>
 </section>;
}
