'use client';
import type {AutoSettings,SkyBet} from '../skycrash.types';

export default function SkyCrashBetSlot({slot,bet,otherBet,stake,min,max,quick,phase,multiplier,maxPayout,busy,auto,onSelectSlot,onStake,onAuto,onBet,onCashout,onCancel}:{slot:1|2;bet:SkyBet|null;otherBet:SkyBet|null;stake:number;min:number;max:number;quick:number[];phase:string;multiplier:number;maxPayout:number;busy:boolean;auto:AutoSettings;onSelectSlot:(s:1|2)=>void;onStake:(n:number)=>void;onAuto:(p:Partial<AutoSettings>)=>void;onBet:()=>void;onCashout:()=>void;onCancel:()=>void}){
 const active=bet?.status==='active',queued=bet?.status==='queued',collected=bet?.status==='cashed_out',refundPending=bet?.status==='refund_pending';
 const pending=bet?.status==='pending_debit'||bet?.status==='settlement_pending'||refundPending;
 const canCash=active&&phase==='RUNNING';
 const ended=active&&!canCash;
 const autoReturn=Math.min(Number(bet?.stake_bdt??stake)*multiplier,maxPayout);
 const buttonClass=canCash?'collect':queued?'cancel':collected?'collected':ended?'ended':pending?'pending':'ready';
 const mainLabel=busy?'PLEASE WAIT':canCash?'COLLECT':queued?'CANCEL':collected?'COLLECTED':ended?'ENDED':refundPending?'REFUND PROCESSING':pending?'SYNCING':'JOIN ROUND';
 const subLabel=canCash?'৳'+autoReturn.toFixed(2):queued?'Cancel Entry':collected?'+'+Number(bet?.payout_bdt??0).toFixed(2):ended?'Waiting Next':refundPending?'WAIT FOR REFUND':pending?'PROCESSING':'Next Flight';
 return <section className="sky-deck">
  <div className="sky-slot-switch">{([1,2] as const).map(s=>{const item=s===slot?bet:otherBet;const status=item?.status;const label=status==='active'?'ACTIVE':status==='queued'?'QUEUED':status==='cashed_out'?'COLLECTED':status==='lost'?'ENDED':status?.replaceAll('_',' ').toUpperCase()??'READY';return <button key={s} className={slot===s?'selected':''} onClick={()=>onSelectSlot(s)}>BET SLOT {s}<small>{label}</small></button>;})}</div>
  <div className="sky-deck-grid">
   <div className="sky-stake-box"><div className="sky-stake-label"><span>BET AMOUNT</span><span>BDT (৳)</span></div><div className="sky-stake-control"><button onClick={()=>onStake(Math.max(min,stake-1))} disabled={busy||!!bet}>−</button><input type="number" value={stake} min={min} max={max} onChange={e=>onStake(Number(e.target.value))} disabled={busy||!!bet}/><button onClick={()=>onStake(Math.min(max,stake+1))} disabled={busy||!!bet}>+</button></div><div className="sky-quick-bets">{quick.slice(0,4).map(q=><button key={q} onClick={()=>onStake(Number(q))} disabled={busy||!!bet}>{Number(q).toLocaleString('en-BD')}</button>)}</div></div>
   <button className={'sky-go-button '+buttonClass} onClick={canCash?onCashout:queued?onCancel:!bet?onBet:undefined} disabled={busy||pending||active&&!canCash||collected||ended}><span>{mainLabel}</span><small>{subLabel}</small></button>
  </div>
  <div className="sky-deck-options"><label className="sky-auto-toggle"><input type="checkbox" checked={auto.enabled} onChange={e=>onAuto({enabled:e.target.checked})} disabled={!!bet}/> AUTO BET</label>{auto.enabled&&<label className="sky-auto-cash">AUTO CASH OUT <input type="number" min="1.01" max="1000" step=".01" value={auto.autoCashout} onChange={e=>onAuto({autoCashout:Number(e.target.value)})}/> ×</label>}<span>{bet?'ROUND #'+bet.round_no+' · '+bet.status.replaceAll('_',' ').toUpperCase():'Central Wallet Bridge protected bet'}</span></div>
 </section>;
}
