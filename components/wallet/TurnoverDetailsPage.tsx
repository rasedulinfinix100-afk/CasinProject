'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import SiteFooter from '../SiteFooter';
import './TurnoverDetailsPage.css';

type Turnover={deposit_id:string;deposit_code:string;method:string;deposit_amount:number;bonus_amount:number;multiplier:number;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string;activated_at:string|null;completed_at:string|null;cleared_at:string|null};
type Payload={items:Turnover[];active_count:number;queued_count:number;required_total:number;completed_total:number;remaining_total:number};
const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function TurnoverDetailsPage(){
 const router=useRouter();const [data,setData]=useState<Payload|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session){router.replace('/User/Account/login/');return;}
  const {data:result,error:invokeError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'turnover_details'}});
  if(invokeError||result?.error){setError(result?.error||invokeError?.message||'Unable to load turnover details.');setLoading(false);return;}
  setData(result as Payload);setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 return <main className="turnover-page page-enter">
  <header className="turnover-top"><Link href="/User/Wallets/Withdrawal/" aria-label="Back to withdrawal">‹</Link><h1>Turnover Details</h1><button onClick={()=>void load()} aria-label="Refresh">↻</button></header>
  <section className="turnover-content">
   <div className="turnover-intro"><b>Deposit-wise Turnover</b><p>Each approved deposit has its own turnover requirement. Older deposits are processed first; queued deposits become active in order.</p></div>
   {loading?<div className="turnover-state">Loading turnover details…</div>:error?<div className="turnover-state error">{error}<button onClick={()=>void load()}>Retry</button></div>:!data?.items.length?<div className="turnover-state">No deposit turnover records found.</div>:<>
    <div className="turnover-summary">
     <div><span>Total Required</span><b>{money(data.required_total)}</b></div>
     <div><span>Completed</span><b>{money(data.completed_total)}</b></div>
     <div><span>Remaining</span><b>{money(data.remaining_total)}</b></div>
    </div>
    <div className="turnover-queue"><span>Active: <b>{data.active_count}</b></span><span>Queued: <b>{data.queued_count}</b></span></div>
    {data.items.map((item,index)=>{
     const pct=item.required_amount>0?Math.min(100,Math.max(0,item.completed_amount/item.required_amount*100)):100;
     return <article className="turnover-card" key={item.deposit_id}>
      <div className="turnover-card-head"><div><small>DEPOSIT {index+1}</small><b>{item.deposit_code}</b></div><em className={'turnover-status '+item.status}>{item.status}</em></div>
      <div className="turnover-meta"><span>{item.method}</span><span>Deposit {money(item.deposit_amount)}{item.bonus_amount>0?' + Bonus '+money(item.bonus_amount):''}</span></div>
      <div className="turnover-numbers"><div><span>Total Required</span><b>{money(item.required_amount)}</b></div><div><span>Completed</span><b>{money(item.completed_amount)}</b></div><div><span>Remaining</span><b>{money(item.remaining_amount)}</b></div></div>
      <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>Multiplier ×{Number(item.multiplier).toLocaleString('en-BD')}</span></div>
     </article>;
    })}
   </>}
   <Link className="turnover-back" href="/User/Wallets/Withdrawal/">Back to Withdrawal</Link>
  </section><SiteFooter/>
 </main>;
}
