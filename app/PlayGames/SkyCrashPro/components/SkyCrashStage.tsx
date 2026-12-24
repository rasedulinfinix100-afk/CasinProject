'use client';
import {useEffect,useRef,type CSSProperties} from 'react';
import type {SkyRound} from '../skycrash.types';

export default function SkyCrashStage({round,multiplier,clock,availability,onFairness}:{round:SkyRound|null;multiplier:number;clock:number;availability:string;onFairness:()=>void}){
 const running=round?.phase==='RUNNING',crashed=round?.phase==='CRASHED'||round?.phase==='SETTLED';
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 const serverValue=running?Math.max(1,Number(multiplier)||1):crashed?Math.max(1,Number(round?.crash_multiplier??multiplier??1)):1;
 const displayRef=useRef(1);
 const jetRef=useRef<HTMLDivElement|null>(null),rocketImageRef=useRef<HTMLImageElement|null>(null),hudValueRef=useRef<HTMLElement|null>(null);
 const fillRef=useRef<SVGPathElement|null>(null),trailBaseRef=useRef<SVGPathElement|null>(null),trailFlowRef=useRef<SVGPathElement|null>(null),highWaveRef=useRef<SVGPathElement|null>(null);

 const p0={x:9,y:88},p1={x:22,y:80},p2={x:48,y:76},p3={x:92,y:9};
 const mix=(a:{x:number;y:number},b:{x:number;y:number},u:number)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});
 const extension=-0.3;
 const pathScale=1-extension;
 const pointAt=(t:number)=>{
  const u=1-t;
  return {x:u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,y:u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y};
 };
 const derivativeAt=(t:number)=>{
  const u=1-t;
  return {x:3*u*u*(p1.x-p0.x)+6*u*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x),y:3*u*u*(p1.y-p0.y)+6*u*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y)};
 };
 const pathP0=pointAt(extension),pathP3=p3;
 const startDerivative=derivativeAt(extension),endDerivative=derivativeAt(1);
 const pathP1={x:pathP0.x+startDerivative.x*pathScale/3,y:pathP0.y+startDerivative.y*pathScale/3};
 const pathP2={x:pathP3.x-endDerivative.x*pathScale/3,y:pathP3.y-endDerivative.y*pathScale/3};
 const buildFlight=(v:number)=>{
  const t=Math.max(0,Math.min(0.985,1-Math.exp(-(0.42*1.7*1.4*4)*Math.log(Math.max(1,v)))));
  const u=(t-extension)/pathScale;
  const a=mix(pathP0,pathP1,u),b=mix(pathP1,pathP2,u),c=mix(pathP2,pathP3,u);
  const d=mix(a,b,u),e=mix(b,c,u),end=mix(d,e,u);
  const dx=3*(1-t)*(1-t)*(p1.x-p0.x)+6*(1-t)*t*(p2.x-p1.x)+3*t*t*(p3.x-p2.x);
  const dy=3*(1-t)*(1-t)*(p1.y-p0.y)+6*(1-t)*t*(p2.y-p1.y)+3*t*t*(p3.y-p2.y);
  const angle=Math.atan2(dy,dx)*180/Math.PI;
  const curve='M '+pathP0.x+' '+pathP0.y+' C '+a.x+' '+a.y+' '+d.x+' '+d.y+' '+end.x+' '+end.y;
  return {t,x:end.x,y:end.y,angle,curve,fill:curve+' L '+end.x+' 100 L '+pathP0.x+' 100 Z'};
 };
 // The server emits rounded multiplier snapshots every 350ms. Do not animate
 // toward those snapshots: derive the visual multiplier continuously from the
 // authoritative round start timestamp using the same growth curve as the engine.
 // This is display-only; crash, cashout and settlement remain server-authoritative.
 useEffect(()=>{
  if(running)return;
  displayRef.current=serverValue;
 },[running,serverValue,round?.id]);
 useEffect(()=>{
  if(!hudValueRef.current)return;
  hudValueRef.current.textContent=running?serverValue.toFixed(2)+'x':crashed?serverValue.toFixed(2)+'x':remain>0?String(remain):availability==='disabled'?'—':'READY';
 },[running,crashed,serverValue,remain,availability,round?.id]);
 useEffect(()=>{
  if(!running)return;
  let raf=0,live=true;
  const startedAt=performance.now();
  const serverStartedAt=round?.started_at?Date.parse(round.started_at):NaN;
  const elapsedAtStart=Number.isFinite(serverStartedAt)?Math.max(0,Date.now()-serverStartedAt):0;
  const tick=(now:number)=>{
   if(!live)return;
   const elapsedMs=elapsedAtStart+Math.max(0,now-startedAt);
   const flowingValue=Math.exp(0.00006*elapsedMs);
   displayRef.current=Math.max(1,flowingValue);
   const frame=buildFlight(displayRef.current);
   const d=frame.curve;
   if(jetRef.current){jetRef.current.style.left=frame.x+'%';jetRef.current.style.top=frame.y+'%';jetRef.current.style.transform='translate3d(0,0,0)';}if(rocketImageRef.current){rocketImageRef.current.style.transform='rotate('+(frame.angle+61.5)+'deg)';}
   if(fillRef.current)fillRef.current.setAttribute('d',frame.fill);
   if(trailBaseRef.current)trailBaseRef.current.setAttribute('d',d);
   if(trailFlowRef.current)trailFlowRef.current.setAttribute('d',d);
   if(hudValueRef.current)hudValueRef.current.textContent=flowingValue.toFixed(2)+'x';
   raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  return()=>{live=false;cancelAnimationFrame(raf);};
 },[running,round?.id,round?.started_at]);
 // Render the static frame from server state; the live RAF loop updates only flight DOM nodes.
 const value=running?displayRef.current:serverValue;
 const {x,y,angle,curve,fill}=buildFlight(value);
 const trailPath=curve;
 const tier=value<1.2?'low':value<4?'base':value<10?'purple':'gold';
 const high=value>=10,altitude=running?Math.min(99999,Math.floor((value-1)*125)):0;
 const speed=running?Math.max(1,Math.round(18*Math.pow(value,1.28))):0;
 const trailColor=crashed?'#DC2626':tier==='low'?'#EF4444':tier==='base'?'#59D2FE':tier==='purple'?'#8B5CF6':'#F59E0B';
 return <section style={{'--sky-trail-color':trailColor} as CSSProperties} className={'sky-stage '+(running?'is-running':crashed?'is-crashed':'is-waiting')+(high?' is-high':'')+(running?' tier-'+tier:'')}>
  <svg className="sky-stage-fx" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <defs>
    <linearGradient id="sky-flight-glow" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor={trailColor} stopOpacity=".05"/><stop offset="55%" stopColor={trailColor} stopOpacity=".2"/><stop offset="100%" stopColor={trailColor} stopOpacity=".48"/></linearGradient><filter id="sky-trail-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.15" result="trailBlur"/><feMerge><feMergeNode in="trailBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   </defs>
   {Array.from({length:6},(_,i)=>{const v=18+i*14;return <path key={'h'+i} d={'M0 '+v+' H100'} stroke="#94a3b8" strokeOpacity=".10" strokeWidth=".25"/>;})}
   {Array.from({length:5},(_,i)=>{const v=10+i*20;return <path key={'v'+i} d={'M'+v+' 0 V100'} stroke="#94a3b8" strokeOpacity=".07" strokeWidth=".25"/>;})}
   {[24,44,64,84].map(r=><path key={r} d={'M 4 94 A '+r+' '+r+' 0 0 1 '+(4+r)+' '+(94-r)} fill="none" stroke="#38bdf8" strokeOpacity=".12" strokeWidth=".25"/> )}
   {[1,2,3,4].map(i=><text key={i} x="2" y={92-i*18} fill="#aab5c7" fillOpacity=".55" fontSize="2.5">{i*250}m</text>)}
   {(running||crashed)&&<path ref={fillRef} d={fill} fill="url(#sky-flight-glow)" opacity={crashed ? 0.22 : 0.9}/>}<path ref={trailBaseRef} className="sky-flight-trail-base" d={trailPath} fill="none" stroke={trailColor} strokeOpacity=".95" strokeWidth="1.45" strokeLinecap="round" vectorEffect="non-scaling-stroke" filter="url(#sky-trail-glow)"/>{<path ref={trailFlowRef} className="sky-flight-trail-flow" d={trailPath} fill="none" stroke="#e0f7ff" strokeOpacity={running?".62":".34"} strokeWidth="0.85" strokeLinecap="round" strokeDasharray="none" vectorEffect="non-scaling-stroke"/>}
  </svg>
  {!crashed&&<div ref={jetRef} className={'sky-jet '+(running?'in-flight':'parked')+(high?' high-speed':'')} style={{left:(running?x:9)+'%',top:(running?y:88)+'%',transform:'translate3d(0,0,0)'}}><img ref={rocketImageRef} src="/images/skycrash-rocket.png" alt="" draggable={false} style={{transform:'rotate('+(angle+61.5)+'deg)'}}/></div>}
  {crashed&&<div className="sky-crash-burst" key={round?.id??'crash'} style={{left:x+"%",top:y+"%"}}><i/><i/><i/><i/><b>✦</b></div>}
  <div className="sky-hud"><div className="sky-hud-sub">{running?(value>=5?'CRUISING...':'ASCENDING...'):crashed?'FLIGHT CRASHED':remain>0?'LAUNCHING...':'READY'}</div><strong ref={hudValueRef} className={running?'sky-hud-x tier-'+tier:crashed?'sky-hud-x crashed':'sky-hud-count'}/>{running&&<small>{high?'HIGH MULTIPLIER · ':'LIVE MULTIPLIER · '}SERVER SYNC</small>}{crashed&&<small>SERVER CRASH RESULT · ROUND COMPLETE</small>}{!running&&!crashed&&<small>{availability==='disabled'?'GAME UNAVAILABLE':'PLANE READY AT RUNWAY'}</small>}</div>
  {crashed&&<div className="sky-crash-flash">CRASHED</div>}
  <div className="sky-stage-bottom"><span>ROUND #{round?.round_no??'—'}</span><span>{round?.server_seed_hash?'HASH '+round.server_seed_hash.slice(0,12)+'…':'SERVER VERIFIED ROUND'}</span></div>
 </section>;
}
