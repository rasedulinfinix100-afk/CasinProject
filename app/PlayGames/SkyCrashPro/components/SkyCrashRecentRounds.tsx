'use client';
export default function SkyCrashRecentRounds({items,onProof}:{items:any[];onProof:(n:number)=>void}){
 if(!items.length)return <div className="sky-no-rounds">No completed rounds yet</div>;
 return <div className="sky-recent-list">{items.slice(0,12).map((x:any)=><button key={x.round_no} onClick={()=>onProof(Number(x.round_no))} className={'tier-'+(Number(x.crash_multiplier)<1.2?'low':Number(x.crash_multiplier)<4?'base':Number(x.crash_multiplier)<10?'purple':'gold')}>{Number(x.crash_multiplier||1).toFixed(2)}×</button>)}</div>;
}
