'use client';
import {useEffect,useRef,type CSSProperties} from 'react';
import type {SkyRound} from '../skycrash.types';

export default function SkyCrashStage({round,multiplier,clock,availability,onFairness}:{round:SkyRound|null;multiplier:number;clock:number;availability:string;onFairness:()=>void}){
 const running=round?.phase==='RUNNING',crashed=round?.phase==='CRASHED'||round?.phase==='SETTLED';
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 const serverValue=running?Math.max(1,Number(multiplier)||1):crashed?Math.max(1,Number(round?.crash_multiplier??multiplier??1)):1;
 const displayRef=useRef(1);
 const serverAnchorRef=useRef({multiplier:1,fromMultiplier:1,performanceAt:0});
 const jetRef=useRef<HTMLDivElement|null>(null),rocketImageRef=useRef<HTMLImageElement|null>(null),hudValueRef=useRef<HTMLElement|null>(null);
 const fillRef=useRef<SVGPathElement|null>(null),trailBaseRef=useRef<SVGPathElement|null>(null),trailFlowRef=useRef<SVGPathElement|null>(null),highWaveRef=useRef<SVGPathElement|null>(null);
 const altitudeAxisRef=useRef<SVGGElement|null>(null);
 const updateAltitudeAxis=(altitude:number)=>{
  const axis=altitudeAxisRef.current;
  if(!axis)return;
  // Eight fixed altitude marks flow down continuously. Their values follow
  // the requested scale from top to bottom; each recycled mark advances the
  // scale upward as altitude grows, without changing text mid-flight.
  const progress=Math.max(0,altitude)*10/250;
  const spacing=12,visibleTicks=8;
  const scale=[50,100,250,500,1000,1500,2000,2500];
  axis.querySelectorAll<SVGGElement>('[data-altitude-tick]').forEach((tick)=>{
   const index=Number(tick.getAttribute('data-altitude-tick'));
   const travelled=index+progress;
   const completedCycles=Math.floor(travelled/visibleTicks);
   const y=4+(travelled%visibleTicks)*spacing;
   const sequenceIndex=visibleTicks-1-index+completedCycles*visibleTicks;
   const value=sequenceIndex<scale.length?scale[sequenceIndex]:2500+(sequenceIndex-7)*500;
   const line=tick.querySelector('line');
   const label=tick.querySelector('text');
   if(line){line.setAttribute('y1',String(y));line.setAttribute('y2',String(y));}
   if(label){label.setAttribute('y',String(y+1));label.textContent=String(value)+'m';}
  });
 };

 const p0={x:9,y:88},p1={x:22,y:80},p2={x:48,y:76},p3={x:83,y:20};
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
 // Server snapshots arrive about every 350ms and are rounded to 2 decimals.
 // Use each snapshot as a fresh authoritative time anchor, then animate locally
 // with the engine's exact exponential growth curve between snapshots. Keeping
 // the greater of the new snapshot and the current display prevents visual
 // rollback from rounding. This is display-only: server crash/cashout/settlement
 // remain authoritative and the terminal crash snapshot replaces this estimate.
 useEffect(()=>{
  if(running)return;
  displayRef.current=serverValue;
  updateAltitudeAxis(0);
 },[running,serverValue,round?.id]);
 useEffect(()=>{
  if(!hudValueRef.current)return;
  hudValueRef.current.textContent=running?serverValue.toFixed(2)+'x':crashed?serverValue.toFixed(2)+'x':remain>0?String(remain):availability==='disabled'?'—':'READY';
 },[running,crashed,serverValue,remain,availability,round?.id]);
 useEffect(()=>{
  if(!running)return;
  let raf=0,live=true;
  const snapshot=Math.max(1,Number(serverValue)||1);
  // Never move backwards when a rounded server snapshot catches up with the
  // locally rendered value. The server's next snapshot re-anchors the curve.
  const anchorMultiplier=Math.max(snapshot,displayRef.current,1);
  serverAnchorRef.current={multiplier:anchorMultiplier,fromMultiplier:anchorMultiplier,performanceAt:performance.now()};
  const tick=(now:number)=>{
   if(!live)return;
   const elapsed=Math.max(0,now-serverAnchorRef.current.performanceAt);
   const flowingValue=serverAnchorRef.current.multiplier*Math.exp(0.00006*elapsed);
   displayRef.current=Math.max(1,flowingValue);
   const frame=buildFlight(displayRef.current);
   updateAltitudeAxis(Math.max(0,(flowingValue-1)*125));
   const d=frame.curve;
   if(jetRef.current){jetRef.current.style.left=frame.x+'%';jetRef.current.style.top=frame.y+'%';jetRef.current.style.transform='translate3d(0,0,0)';}if(rocketImageRef.current){rocketImageRef.current.style.transform='rotate('+(frame.angle+61.5)+'deg)';}
   if(fillRef.current)fillRef.current.setAttribute('d',frame.fill);
   if(trailBaseRef.current)trailBaseRef.current.setAttribute('d',d);
   if(trailFlowRef.current)trailFlowRef.current.setAttribute('d',d);
   if(hudValueRef.current)hudValueRef.current.textContent={flowingValue}.toFixed(2)+'x';
   raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  return()=>{live=false;cancelAnimationFrame(raf);};
 },[running,round?.id,serverValue]);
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
    <linearGradient id="sky-flight-glow" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor={trailColor} stopOpacity=".05"/><stop offset="55%" stopColor={trailColor} stopOpacity=".2"/><stop offset="100%" stopColor={trailColor} stopOpacity=".48"/></linearGradient><filter id="sky-trail-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.45" result="trailBlur"/><feMerge><feMergeNode in="trailBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   </defs>
   {Array.from({length:5},(_,i)=>{const v=10+i*20;return <path key={'v'+i} d={'M'+v+' 0 V100'} stroke="#94a3b8" strokeOpacity=".07" strokeWidth=".25"/>;})}
   <g ref={altitudeAxisRef} aria-hidden="true">{Array.from({length:8},(_,i)=>{const y=4+i*12;const scale=[50,100,250,500,1000,1500,2000,2500];return <g key={'alt'+i} data-altitude-tick={i}><line x1="0" x2="100" y1={y} y2={y} stroke="#94a3b8" strokeOpacity=".10" strokeWidth=".25"/><text x="2" textAnchor="start" y={y+1} fill="#aab5c7" fillOpacity=".72" fontSize="2.5">{scale[7-i]}m</text></g>;})}</g>
   {[24,44,64,84].map(r=><path key={r} d={'M 4 94 A '+r+' '+r+' 0 0 1 '+(4+r)+' '+(94-r)} fill="none" stroke="#38bdf8" strokeOpacity=".12" strokeWidth=".25"/> )}
   {(running||crashed)&&<path ref={fillRef} className="sky-flight-fill" d={fill} fill="url(#sky-flight-glow)" opacity={crashed ? 0.22 : 0.9}/>}<path ref={trailBaseRef} className="sky-flight-trail-base" d={trailPath} fill="none" stroke={trailColor} strokeOpacity="1" strokeWidth="2.15" strokeLinecap="round" vectorEffect="non-scaling-stroke" filter="url(#sky-trail-glow)"/>{<path ref={trailFlowRef} className="sky-flight-trail-flow" d={trailPath} fill="none" stroke="#e0f7ff" strokeOpacity={running?".88":".62"} strokeWidth="1.15" strokeLinecap="round" strokeDasharray="none" vectorEffect="non-scaling-stroke"/>}
  </svg>
  {<div ref={jetRef} className={'sky-jet '+(running?'in-flight':crashed?'is-crashing':'parked')+(high?' high-speed':'')} style={{left:(running?x:crashed?x:9)+'%',top:(running?y:crashed?y:88)+'%',transform:'translate3d(0,0,0)'}}><img ref={rocketImageRef} src="/images/skycrash-rocket.png" alt="" draggable={false} style={{transform:'rotate(' +(angle+61.5)+'deg)'}}/></div>}
  {crashed&&<div className="sky-crash-burst" key={round?.id??'crash'} style={{left:x+"%",top:y+"%"}}><i/><i/><i/><i/><b>✦</b></div>}
  <div className="sky-hud" style={{position:"absolute",left:"50%",top:"50%",width:"100%",transform:"translate(-50%, -50%)",textAlign:"center",pointerEvents:"none",zIndex:8}}><strong ref={hudValueRef} className={running?'sky-hud-x tier-'+tier:crashed?'sky-hud-x crashed':'sky-hud-count'}/></div>
  {crashed&&<div className="sky-crash-flash">CRASHED</div>}
 </section>;
}
