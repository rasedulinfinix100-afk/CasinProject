'use client';
import {useEffect,useState} from 'react';
import type {SkyRound} from '../skycrash.types';
export default function SkyCrashStage({round,multiplier,clock,availability,onFairness}:{round:SkyRound|null;multiplier:number;clock:number;availability:string;onFairness:()=>void}){
 const running=round?.phase==='RUNNING',crashed=round?.phase==='CRASHED'||round?.phase==='SETTLED';
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 const value=running?multiplier:crashed?Number(round?.crash_multiplier??1):1;
 const [flightElapsed,setFlightElapsed]=useState(0);
 useEffect(()=>{
  if(!running||!round?.started_at){setFlightElapsed(0);return;}
  let raf=0,active=true;
  const start=Date.parse(round.started_at);
  const frame=()=>{if(!active)return;setFlightElapsed(Math.max(0,performance.now()+performance.timeOrigin-start));raf=requestAnimationFrame(frame);};
  raf=requestAnimationFrame(frame);
  return()=>{active=false;cancelAnimationFrame(raf);};
 },[running,round?.started_at]);
 // Aircraft and its trail share one frame clock and one linear position curve.
 const progress=running?Math.min(1,flightElapsed/14000):0;
 const x=7+progress*78,y=88-progress*70;
 const path=running?('M 4 91 L '+x.toFixed(3)+' '+y.toFixed(3)):'';
 const fill=running?(path+' L '+x.toFixed(3)+' 100 L 4 100 Z'):'';
 const altitude=running?Math.min(9999,Math.floor((value-1)*840)):0;
 return <section className={'sky-stage '+(running?'is-running':crashed?'is-crashed':'is-waiting')}>
  <svg className="sky-stage-fx" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sky-flight-glow" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor="#3563eb" stopOpacity=".08"/><stop offset="100%" stopColor="#38bdf8" stopOpacity=".42"/></linearGradient></defs>{[18,34,50,66,82].map(v=><path key={'h'+v} d={'M0 '+v+' H100'} stroke="#94a3b8" strokeOpacity=".10" strokeWidth=".25"/>)}{[20,40,60,80].map(v=><path key={'v'+v} d={'M'+v+' 0 V100'} stroke="#94a3b8" strokeOpacity=".07" strokeWidth=".25"/>)}{[24,44,64,84].map(r=><path key={r} d={'M 4 94 A '+r+' '+r+' 0 0 1 '+(4+r)+' '+(94-r)} fill="none" stroke="#38bdf8" strokeOpacity=".12" strokeWidth=".25"/>)}{[1,2,3,4].map(i=><text key={i} x="2" y={92-i*18} fill="#aab5c7" fillOpacity=".55" fontSize="2.5">{i*250}m</text>)}{running&&<><path d={fill} fill="url(#sky-flight-glow)"/><path d={path} fill="none" stroke="#38bdf8" strokeWidth="1.05" strokeLinecap="round" vectorEffect="non-scaling-stroke"/></>}</svg>
  <div className="sky-telemetry"><span>ALT {String(altitude).padStart(4,'0')}m</span><button onClick={onFairness}>PROVABLY FAIR</button></div>
  {!crashed&&<div className={'sky-jet '+(running?'in-flight':'parked')} style={{left:(running?x:50)+'%',top:(running?y:72)+'%'}}><svg viewBox="0 0 108 52" aria-hidden="true"><defs><linearGradient id="jet-body" x1="16" y1="16" x2="93" y2="36"><stop stopColor="#f8fafc"/><stop offset=".55" stopColor="#cbd5e1"/><stop offset="1" stopColor="#64748b"/></linearGradient><radialGradient id="jet-exhaust"><stop stopColor="#38bdf8"/><stop offset="1" stopColor="#3563eb" stopOpacity="0"/></radialGradient></defs><ellipse cx="12" cy="26" rx="12" ry="5" fill="url(#jet-exhaust)"/><path d="M36 27L20 46H42L58 27H36Z" fill="#334155"/><path d="M16 25L6 9H19L29 25H16Z" fill="#e11d48"/><path d="M16 26C24 18 40 15 68 17C82 18 90 22 93 26C90 30 82 34 68 35C40 37 24 34 16 26Z" fill="url(#jet-body)"/><path d="M56 17.5C65 17.5 72 19.5 76 23H56V17.5Z" fill="#0f172a"/><path d="M58 19.5L70 22.5H58V19.5Z" fill="#38bdf8" opacity=".8"/><path d="M89 22L97 26L89 30V22Z" fill="#f59e0b"/><g className="sky-propeller"><ellipse cx="94" cy="26" rx="2.2" ry="16" fill="#f8fafc"/></g></svg></div>}
  <div className="sky-hud"><div className="sky-hud-sub">{running?'LIVE':crashed?'FLEW AWAY':remain>0?'TAKEOFF IN':'STANDBY'}</div>{running||crashed?<strong className={'sky-hud-x '+(crashed?'crashed':'')}>{value.toFixed(2)}x</strong>:<strong className="sky-hud-count">{remain>0?remain:availability==='disabled'?'—':'READY'}</strong>}{running&&<small>LIVE MULTIPLIER</small>}{crashed&&<small>CRASH RESULT</small>}{!running&&!crashed&&<small>{availability==='disabled'?'GAME UNAVAILABLE':'NEXT ROUND'}</small>}</div>
  {crashed&&<div className="sky-crash-flash">CRASHED</div>}
  <div className="sky-stage-bottom"><span>ROUND #{round?.round_no??'—'}</span><span>{round?.server_seed_hash?'HASH '+round.server_seed_hash.slice(0,12)+'…':'SERVER VERIFIED ROUND'}</span></div>
 </section>;
}
