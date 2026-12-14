'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import SiteFooter from '../SiteFooter';
import './TurnoverDetailsPage.css';

type DepositTurnover={deposit_id:string;deposit_code:string;method:string;deposit_amount:number;bonus_amount:number;multiplier:number;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string;activated_at:string|null;completed_at:string|null;cleared_at:string|null};
type ReferralTurnover={transfer_id:string;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string;completed_at:string|null};
type PromoTurnover={code:string;required:number;completed:number;remaining:number;status:string;created_at:string};
type Payload={items:DepositTurnover[];active_count:number;queued_count:number;required_total:number;completed_total:number;remaining_total:number;referral_transfer_items?:ReferralTurnover[];referral_transfer_active_count?:number;referral_transfer_required_total?:number;referral_transfer_completed_total?:number;referral_transfer_remaining_total?:number;promo_turnover_items?:PromoTurnover[]};
type HistoryEntry={kind:'deposit';date:string;deposit:DepositTurnover}|{kind:'referral';date:string;referral:ReferralTurnover}|{kind:'promo';date:string;promo:PromoTurnover};
const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateLabel=(value:string)=>new Date(value).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export default function TurnoverDetailsPage(){
 const router=useRouter();const [data,setData]=useState<Payload|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session){router.replace('/User/Account/login/');return;}
  const [turnoverResponse,promoResponse]=await Promise.all([
   supabase.functions.invoke('withdrawal-api',{body:{action:'turnover_details'}}),
   supabase.functions.invoke('promo-bonus-api',{body:{action:'player_status'}})
  ]);
  const {data:result,error:invokeError}=turnoverResponse;
  if(invokeError||result?.error){setError(result?.error||invokeError?.message||'Unable to load turnover details.');setLoading(false);return;}
  if(promoResponse.error||promoResponse.data?.error){setError(promoResponse.data?.error||promoResponse.error?.message||'Unable to load Promo Bonus turnover history.');setLoading(false);return;}
  const promoItems:PromoTurnover[]=Array.isArray(promoResponse.data?.turnovers)?promoResponse.data.turnovers:[];
  setData({...result,promo_turnover_items:promoItems} as Payload);setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 const combinedSummary=useMemo(()=>({
  required:(data?.required_total||0)+(data?.referral_transfer_required_total||0),
  completed:(data?.completed_total||0)+(data?.referral_transfer_completed_total||0),
  remaining:(data?.remaining_total||0)+(data?.referral_transfer_remaining_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+(item.status==='active'||item.status==='queued'?Number(item.remaining||0):0),0),
  required:(data?.required_total||0)+(data?.referral_transfer_required_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+Number(item.required||0),0),
  completed:(data?.completed_total||0)+(data?.referral_transfer_completed_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+Number(item.completed||0),0)
 }),[data]);
 const history=useMemo<HistoryEntry[]>(()=>{
  if(!data)return [];
  const deposits:HistoryEntry[]=(data.items||[]).map(deposit=>({kind:'deposit',date:deposit.created_at,deposit}));
  const referrals:HistoryEntry[]=(data.referral_transfer_items||[]).map(referral=>({kind:'referral',date:referral.created_at,referral}));
  const promos:HistoryEntry[]=(data.promo_turnover_items||[]).map(promo=>({kind:'promo',date:promo.created_at,promo}));
  return [...deposits,...referrals,...promos].sort((a,b)=>new Date(a.date).getTime()-new Date(b.date).getTime());
 },[data]);
 return <main className="turnover-page page-enter">
  <header className="turnover-top"><Link href="/User/Wallets/Withdrawal/" aria-label="Back to withdrawal">‹</Link><h1>Turnover Details</h1><button onClick={()=>void load()} aria-label="Refresh">↻</button></header>
  <section className="turnover-content">
   <div className="turnover-intro"><b>Turnover History</b><p>Deposit, Referral Transfer and Promo Code records are listed together in chronological order, from oldest to newest.</p></div>
   {loading?<div className="turnover-state">Loading turnover details…</div>:error?<div className="turnover-state error">{error}<button onClick={()=>void load()}>Retry</button></div>:!history.length?<div className="turnover-state">No turnover history found.</div>:<>
    <div className="turnover-summary-title">TOTAL TURNOVER SUMMARY · DEPOSIT + REFERRAL + PROMO</div>
    <div className="turnover-summary">
     <div><span>Total Required</span><b>{money(combinedSummary.required)}</b></div>
     <div><span>Completed</span><b>{money(combinedSummary.completed)}</b></div>
     <div><span>Remaining</span><b>{money(combinedSummary.remaining)}</b></div>
    </div>
    <div className="turnover-queue"><span>Active Deposits: <b>{data?.active_count||0}</b></span><span>Queued: <b>{data?.queued_count||0}</b></span><span>Referral Active: <b>{data?.referral_transfer_active_count||0}</b></span><span>Promo Active: <b>{(data?.promo_turnover_items||[]).filter(item=>item.status==='active').length}</b></span></div>
    {history.map((entry,index)=>{
     if(entry.kind==='deposit'){
      const item=entry.deposit;
      const pct=item.required_amount>0?Math.min(100,Math.max(0,item.completed_amount/item.required_amount*100)):100;
      return <article className="turnover-card" key={'deposit-'+item.deposit_id}>
       <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · DEPOSIT</small><b>{item.deposit_code}</b></div><em className={'turnover-status '+item.status}>{item.status}</em></div>
       <div className="turnover-date">{dateLabel(entry.date)}</div>
       <div className="turnover-meta"><span>{item.method}</span><span>Deposit {money(item.deposit_amount)}{item.bonus_amount>0?' + Bonus '+money(item.bonus_amount):''}</span></div>
       <div className="turnover-numbers"><div><span>Total Required</span><b>{money(item.required_amount)}</b></div><div><span>Completed</span><b>{money(item.completed_amount)}</b></div><div><span>Remaining</span><b>{money(item.remaining_amount)}</b></div></div>
       <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>Multiplier ×{Number(item.multiplier).toLocaleString('en-BD')}</span></div>
      </article>;
     }
     if(entry.kind==='referral'){
      const item=entry.referral;
      const pct=item.required_amount>0?Math.min(100,Math.max(0,item.completed_amount/item.required_amount*100)):100;
      return <article className="turnover-card referral-turnover-card" key={'referral-'+item.transfer_id}>
       <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · REFERRAL TRANSFER</small><b>Transfer {item.transfer_id}</b></div><em className={'turnover-status '+item.status}>{item.status}</em></div>
       <div className="turnover-date">{dateLabel(entry.date)}</div>
       <div className="turnover-numbers"><div><span>Total Required</span><b>{money(item.required_amount)}</b></div><div><span>Completed</span><b>{money(item.completed_amount)}</b></div><div><span>Remaining</span><b>{money(item.remaining_amount)}</b></div></div>
       <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>Referral Transfer</span></div>
      </article>;
     }
     const item=entry.promo;
     const pct=item.required>0?Math.min(100,Math.max(0,item.completed/item.required*100)):100;
     return <article className="turnover-card promo-turnover-card" key={'promo-'+item.code+'-'+item.created_at}>
      <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · PROMO CODE</small><b>{item.code}</b></div><em className={'turnover-status '+item.status}>{item.status}</em></div>
      <div className="turnover-date">{dateLabel(entry.date)}</div>
      <div className="turnover-numbers"><div><span>Total Required</span><b>{money(item.required)}</b></div><div><span>Completed</span><b>{money(item.completed)}</b></div><div><span>Remaining</span><b>{money(item.remaining)}</b></div></div>
      <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>Promo Bonus</span></div>
     </article>;
    })}
   </>}
   <Link className="turnover-back" href="/User/Wallets/Withdrawal/">Back to Withdrawal</Link>
  </section><SiteFooter/>
 </main>;
}
