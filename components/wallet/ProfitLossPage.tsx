'use client';

import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {supabase} from '../../lib/supabase';
import './ProfitLossPage.css';
import {useLanguage} from '../LanguageProvider';

const gamingSupabase=createClient(
 'https://tvmzoquucfxtqddmftid.supabase.co',
 'sb_publishable_E5DJybCJxRurLQNsiRZ6gg_G9QbcPg-',
 {auth:{persistSession:false,autoRefreshToken:false}}
);
type Summary={total_bets:number;total_bet_bdt:number;total_return_bdt:number;net_profit_loss_bdt:number;result:'profit'|'loss'|'break_even';winning_bets:number;losing_bets:number;break_even_bets:number;total_rebate_bdt_separate:number;game_wise:Record<string,{total_bets:number;total_bet_bdt:number;total_return_bdt:number;net_profit_loss_bdt:number;winning_bets:number;losing_bets:number;break_even_bets:number;result:string}>};
type Report={currency:string;timezone:string;local_date:string;all_time:Summary;today:Summary;this_week:Summary;this_month:Summary;custom_range?:Summary&{start_date:string;end_date:string}};
const profitLossCache=new Map<string,Report>();
const profitLossInFlight=new Map<string,Promise<{data:Report|null;error:string}>>();
const money=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const titleFor=(key:string)=>key==='aviator'?'Aviator':key==='aviator_studio'?'Aviator Studio':key==='limbo'?'Limbo':key.replaceAll('_',' ').replace(/\\b\\w/g,c=>c.toUpperCase());
function EmptyIllustration(){return <svg className="pl-empty-art" viewBox="0 0 300 220" role="img" aria-label="No report data"><g fill="none" stroke="#159bd0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M65 111h170l15 87H50z"/><path d="M65 111l15-52h140l15 52"/><path d="M66 111h58c0 18 12 27 26 27s26-9 26-27h58"/><path d="M145 79c-15-25 8-44 24-30 17 15-4 35-19 45"/><path d="M151 94c28-12 54-35 72-65" strokeDasharray="7 8"/><path d="m208 28 29-18-8 34-8-12-13-4z" fill="#159bd0"/></g><g fill="#159bd0"><circle cx="37" cy="48" r="4"/><circle cx="264" cy="68" r="5"/><path d="m40 92 4 8 8 4-8 4-4 8-4-8-8-4 8-4zM257 15l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></g></svg>}
export default function ProfitLossPage(){
 const {t}=useLanguage();
 const router=useRouter();
 const [report,setReport]=useState<Report|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [filter,setFilter]=useState<'today'|'yesterday'|'7days'|'custom'>('today');
 const [startDate,setStartDate]=useState('');
 const [endDate,setEndDate]=useState('');
 const [rangeApplied,setRangeApplied]=useState(false);
 const load=useCallback(async(force=false)=>{
  setLoading(true);setError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session){router.replace('/User/Account/login/');setLoading(false);return;}
  const body:Record<string,string>={};
  if(filter==='today'){body.start_date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const d=new Date(body.start_date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);body.end_date=body.start_date;}
  if(filter==='yesterday'){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);body.start_date=d.toISOString().slice(0,10);body.end_date=body.start_date;}
  if(filter==='7days'){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const end=new Date(today+'T00:00:00Z');const start=new Date(end);start.setUTCDate(start.getUTCDate()-6);body.start_date=start.toISOString().slice(0,10);body.end_date=today;}
  if(filter==='custom'&&rangeApplied){body.start_date=startDate;body.end_date=endDate;}
  const cacheKey=session.user.id+':'+JSON.stringify(body);
  if(!force){
   const cached=profitLossCache.get(cacheKey);
   if(cached){setReport(cached);setLoading(false);return;}
   const pending=profitLossInFlight.get(cacheKey);
   if(pending){const result=await pending;if(result.error){setError(result.error);setReport(null);}else if(result.data)setReport(result.data);setLoading(false);return;}
  }else{profitLossCache.delete(cacheKey);}
  const request=gamingSupabase.functions.invoke('profit-loss-api',{body,headers:{Authorization:'Bearer '+session.access_token}})
   .then(({data,error:invokeError})=>{
    if(invokeError||data?.error)return {data:null,error:data?.error||invokeError?.message||'Unable to load report.'};
    const result=data as Report;profitLossCache.set(cacheKey,result);return {data:result,error:''};
   }).catch((e:unknown)=>({data:null,error:e instanceof Error?e.message:'Unable to load report.'}));
  profitLossInFlight.set(cacheKey,request);
  const result=await request;
  if(profitLossInFlight.get(cacheKey)===request)profitLossInFlight.delete(cacheKey);
  if(result.error){setError(result.error);setReport(null);}else if(result.data)setReport(result.data);
  setLoading(false);
 },[filter,rangeApplied,startDate,endDate,router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 const selected=filter==='custom'?(rangeApplied?report?.custom_range:undefined):filter==='today'?report?.today:filter==='yesterday'?report?.custom_range:filter==='7days'?report?.custom_range:report?.today;
 const current=selected||report?.today;
 const applyRange=()=>{if(startDate&&endDate&&startDate<=endDate){setRangeApplied(true);setFilter('custom');}};
 return <main className="profit-loss-page">
  <header className="pl-topbar"><button onClick={()=>router.back()} aria-label={t('Back')}>‹</button><h1>{t('Personal Report')}</h1><button className="pl-refresh" onClick={()=>void load(true)} aria-label={t('Refresh report')}>↻</button></header>
  <section className="pl-filterbar" aria-label="Report date filters">
   {([{id:'today',label:t('Today')},{id:'yesterday',label:t('Yesterday')},{id:'7days',label:t('7-days')},{id:'custom',label:t('Date')}] as const).map(item=><button key={item.id} className={filter===item.id?'active':''} onClick={()=>{setFilter(item.id);if(item.id!=='custom')setRangeApplied(false);}}>{filter===item.id&&<span className="pl-check">✓</span>}{item.label}</button>)}
  </section>
  {filter==='custom'&&<section className="pl-date-range"><label>{t('From')} <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>{t('To')} <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label><button onClick={applyRange} disabled={!startDate||!endDate||startDate>endDate}>{t('Apply')}</button></section>}
  <section className="pl-report-content">
   {loading?<div className="pl-state">{t('Loading report…')}</div>:error?<div className="pl-state pl-error">{error}<button onClick={()=>void load(true)}>{t('Retry')}</button></div>:!current||current.total_bets===0?<div className="pl-empty"><EmptyIllustration/><strong>{t('No data')}</strong></div>:<>
    <div className="pl-period-caption">{filter==='today'?'Today':filter==='yesterday'?'Yesterday':filter==='7days'?'Last 7 days':'Selected date range'} · {report?.timezone}</div>
    <article className={'pl-net-card '+(current.net_profit_loss_bdt>=0?'positive':'negative')}><span>{t('Net Profit / Loss')}</span><strong>{current.net_profit_loss_bdt>0?'+':''}{money(current.net_profit_loss_bdt)}</strong><small>{current.result==='profit'?t('Player Profit'):current.result==='loss'?t('Player Loss'):t('Break-even')}</small></article>
    <div className="pl-metrics"><article><span>Total Bet</span><b>{money(current.total_bet_bdt)}</b></article><article><span>Total Return</span><b>{money(current.total_return_bdt)}</b></article></div>
    <div className="pl-counts"><div><b>{current.total_bets}</b><span>Total Bets</span></div><div><b>{current.winning_bets}</b><span>Winning</span></div><div><b>{current.losing_bets}</b><span>Losing</span></div><div><b>{current.break_even_bets}</b><span>Break-even</span></div></div>
    <section className="pl-game-section"><h2>{t('Game Report')}</h2>{Object.entries(current.game_wise||{}).map(([key,g])=><article className="pl-game-row" key={key}><div><b>{titleFor(key)}</b><small>{g.total_bets} bets · Win {g.winning_bets} · Loss {g.losing_bets}</small></div><strong className={g.net_profit_loss_bdt>=0?'pl-green':'pl-red'}>{g.net_profit_loss_bdt>0?'+':''}{money(g.net_profit_loss_bdt)}</strong><div className="pl-game-sub"><span>Bet {money(g.total_bet_bdt)}</span><span>Return {money(g.total_return_bdt)}</span></div></article>)}</section>
    <div className="pl-rebate-note">{t('Rebate (separate):')} <b>{money(current.total_rebate_bdt_separate)}</b><small>{t('Not included in wager Profit / Loss.')}</small></div>
   </>}
  </section>
  <footer className="pl-time-note"><span>!</span> Reminder: The data above is based on GMT +6 (Bangladesh Time)</footer>
 </main>;
}
