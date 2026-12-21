'use client';
import type {SkyRound} from '../skycrash.types';
export default function SkyCrashStage({round,multiplier,clock,availability,onFairness}:{round:SkyRound|null;multiplier:number;clock:number;availability:string;onFairness:()=>void}){
 const running=round?.phase==='RUNNING',crashed=round?.phase==='CRASHED'||round?.phase==='SETTLED';
 const remain=round?.phase==='BETTING_OPEN'?Math.max(0,Math.ceil((Date.parse(round.betting_closes_at)-clock)/1000)):0;
 const value=running?multiplier:crashed?Number(round?.crash_multiplier??1):1;
 const progress=Math.max(0,Math.min(1,Math.log(Math.max(1,value))/Math.log(12)));
 const x=10+progress*78,y=88-progress*70;
 const path=running?('M 3 92 Q '+(x*.44)+' 92 '+x+' '+y):'';
 const fill=running?(path+' L '+x+' 100 L 3 100 Z'):'';
 return <section className={'sky-stage '+(running?'is-running':crashed?'is-crashed':'is-waiting')}>
  <div className="sky-stage-top"><span className="sky-live-pill"><i/>{running?'LIVE ROUND':crashed?'ROUND RESULT':'NEXT ROUND'}</span><span>ROUND #{round?.round_no??'—'}</span></div>
  <svg className="sky-flight-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sky-line-gradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stopColor="#ff304d"/><stop offset="100%" stopColor="#ff9d57"/></linearGradient></defs><path d={fill} fill="rgba(255,48,77,.13)"/><path d={path} fill="none" stroke="url(#sky-line-gradient)" strokeWidth="1.1" vectorEffect="non-scaling-stroke"/></svg>
  {running&&<div className="sky-rocket" style={{left:x+'%',top:y+'%'}}>🚀</div>}
  <div className="sky-multiplier">{crashed?'CRASHED AT':running?'LIVE MULTIPLIER':'READY FOR TAKEOFF'}<strong className={crashed?'crashed-value':''}>{value.toFixed(2)}<small>×</small></strong>{!running&&!crashed&&<span className="sky-countdown">{remain>0?'STARTS IN 00:'+String(remain).padStart(2,'0'):availability==='disabled'?'WAITING FOR ADMIN ENABLE':'PREPARING ROUND'}</span>}{running&&<span className="sky-countdown">CASH OUT BEFORE THE CRASH</span>}{crashed&&<span className="sky-countdown">ROUND COMPLETE</span>}</div>
  <div className="sky-stage-bottom"><span>SERVER SEED HASH: {round?.server_seed_hash?round.server_seed_hash.slice(0,14)+'…':'WAITING'}</span><button onClick={onFairness}>FAIRNESS DETAILS</button></div>
 </section>;
}
