'use client';
import {useCallback,useEffect,useState} from 'react';
import SiteHeader from './SiteHeader';
import {rewardEngineRequest} from '../lib/aviatorAdmin';
import './LevelUpPage.css';
const money=(v:unknown)=>'৳'+Number(v??0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const tierBadge=(name:string)=>{
 const tier=String(name??'').trim().toLowerCase();
 const badges:Record<string,{label:string;src:string}> = {
  bronze:{label:'Bronze',src:'/images/level-badges/bronze.png'},
  silver:{label:'Silver',src:'/images/level-badges/silver.png'},
  gold:{label:'Gold',src:'/images/level-badges/gold.png'},
  platinum:{label:'Platinum',src:'/images/level-badges/platinum.png'},
  diamond:{label:'Diamond',src:'/images/level-badges/diamond.png'},
  obsidian:{label:'Obsidian',src:'/images/level-badges/obsidian.png'},
  obal:{label:'Obal',src:'/images/level-badges/obal.png'},
  opal:{label:'Obal',src:'/images/level-badges/obal.png'},
  plutonium:{label:'Plutonium',src:'/images/level-badges/plutonium.png'}
 };
 return badges[tier]??null;
};
export default function LevelUpPage(){
 const [data,setData]=useState<any>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [levelsExpanded,setLevelsExpanded]=useState(false);
 const load=useCallback(async()=>{setLoading(true);setError('');const r=await rewardEngineRequest({action:'player_summary'});if(r.error)setError(r.error.message);else setData(r.data);setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const claim=async(action:string,n?:number)=>{setBusy(action);setError('');setNotice('');const r=await rewardEngineRequest({action,...(n?{level_number:n}:{}),idempotency_key:crypto.randomUUID()});if(r.error)setError(r.error.message);else{setNotice('Claim request saved. Wallet credit is pending.');await load();}setBusy('');};
 const next=(data?.levels??[]).find((x:any)=>!x.reached),pct=next?Math.min(100,Number(data?.total_wager_bdt??0)/Number(next.cumulative_wager_required_bdt)*100):100;
 return <main className="rr-levelup-page"><SiteHeader/><div className="rr-levelup-content">
 <header><span>UNIVERSAL WAGER REWARDS</span><h1>Level Up</h1><p>All eligible settled bets add to one cumulative Wager total.</p></header>
 {error&&<p className="rr-lu-error">{error}</p>}{notice&&<p className="rr-lu-notice">{notice}</p>}
 <section className="rr-lu-summary"><small>CURRENT LEVEL</small><strong>{data?.current_level?'LEVEL '+data.current_level:'STARTER'}</strong><small>TOTAL QUALIFIED WAGER</small><strong>{money(data?.total_wager_bdt)}</strong><div className="rr-lu-progress"><i style={{width:pct+'%'}}/></div><small>{next?money(data?.total_wager_bdt)+' / '+money(next.cumulative_wager_required_bdt)+' to '+next.level_name:'All configured Levels reached'}</small></section>
 <section className="rr-lu-rebate"><div><small>AVAILABLE PER-BET REBATE</small><h2>{money(data?.available_rebate_bdt)}</h2><p>No minimum claim threshold.</p></div><button disabled={busy!==''||loading||!data?.rebate_settings?.rebate_enabled||Number(data?.available_rebate_bdt??0)<=0} onClick={()=>claim('claim_rebate')}>{busy==='claim_rebate'?'…':'Claim Rebate'}</button></section>
 <div className="rr-lu-levelup-banner"><img src="/images/level-badges/levelup.png" alt="Level Up rewards" loading="lazy"/></div>
 <section className="rr-lu-panel rr-lu-levels-panel">
  <button className="rr-lu-levels-toggle" type="button" aria-expanded={levelsExpanded} onClick={()=>setLevelsExpanded(v=>!v)}>
   <span className="rr-lu-toggle-title"><i aria-hidden="true">✦</i>Level Rewards</span>
   <span className={'rr-lu-chevron'+(levelsExpanded?' is-open':'')} aria-hidden="true">⌄</span>
  </button>
  {levelsExpanded&&<div className="rr-lu-level-list">
   {(data?.levels??[]).map((l:any)=>{
    const badge=tierBadge(l.level_name);
    return <article key={l.level_number} data-tier={(badge?.label??'level').toLowerCase()}>
     <span className="rr-lu-tier-badge" aria-label={(badge?.label??l.level_name)+' badge'} title={badge?.label??l.level_name}>{badge?<img src={badge.src} alt="" loading="lazy"/>:<span aria-hidden="true">✧</span>}</span>
     <div><b>{l.level_name}</b><small>Level {l.level_number} · Wager {money(l.cumulative_wager_required_bdt)} · Bonus {money(l.bonus_amount_bdt)} · Turnover {l.turnover_multiplier}×</small></div>
     {l.claimed?<em>{l.claim_status==='credited_turnover_active'||l.claim_status==='turnover_complete'?'CLAIMED':'REQUESTED'}</em>:l.reached?<button disabled={busy!==''} onClick={()=>claim('claim_level',Number(l.level_number))}>{busy==='claim_level'?'…':'Claim'}</button>:<em>LOCKED</em>}
    </article>;
   })}
   {!data?.levels?.length&&<p>No Levels configured yet.</p>}
  </div>}
 </section>
 <section className="rr-lu-panel"><h2>Claim History</h2>{(data?.claims??[]).map((c:any)=><article key={c.id}><div><b>{c.reward_type==='level_bonus'?'Level '+c.level_number+' Bonus':'Rebate'}</b><small>{new Date(c.created_at).toLocaleString('en-GB')}</small></div><strong>{money(c.amount_bdt)}</strong><em>{c.status==='credited_turnover_active'||c.status==='turnover_complete'?'CLAIMED':c.status==='requested_wallet_pending'?'REQUESTED':c.status.replaceAll('_',' ')}</em></article>)}{!data?.claims?.length&&<p>No claims yet.</p>}</section>
 <p className="rr-lu-note">Claims are saved securely. Wallet credit and withdrawal-turnover enforcement remain disabled while Project 1 is unchanged.</p>
 {loading&&<p className="rr-lu-loading">Loading verified Wager progress…</p>}<button className="rr-lu-refresh" disabled={loading} onClick={()=>void load()}>Refresh Progress</button>
 </div></main>;
}
