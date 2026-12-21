'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {supabase} from '../../lib/supabase';
import SiteFooter from '../SiteFooter';
import './TurnoverDetailsPage.css';
import {useLanguage} from '../LanguageProvider';

// Reward Engine lives in Gaming Project 2; the player session is still authenticated by Central Project 1.
const gamingSupabase = createClient(
 'https://tvmzoquucfxtqddmftid.supabase.co',
 'sb_publishable_E5DJybCJxRurLQNsiRZ6gg_G9QbcPg-',
 {auth:{persistSession:false,autoRefreshToken:false}}
);

type DepositTurnover={deposit_id:string;deposit_code:string;method:string;deposit_amount:number;bonus_amount:number;multiplier:number;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string;activated_at:string|null;completed_at:string|null;cleared_at:string|null};
type ReferralTurnover={transfer_id:string;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string;completed_at:string|null};
type PromoTurnover={code:string;required:number;completed:number;remaining:number;status:string;created_at:string};
type RewardTurnover={claim_id:string;reward_type:'level_bonus'|'rebate';level_number:number|null;amount_bdt:number;required_amount_bdt:number;completed_amount_bdt:number;remaining_amount_bdt:number;status:string;created_at:string};
type WagerBonusTurnover={id:string;period:'daily'|'weekly'|'monthly';amount_bdt:number;turnover_required_bdt:number;turnover_progress_bdt:number;turnover_multiplier_snapshot:number;status:string;created_at:string};
type Payload={items:DepositTurnover[];active_count:number;queued_count:number;required_total:number;completed_total:number;remaining_total:number;referral_transfer_items?:ReferralTurnover[];referral_transfer_active_count?:number;referral_transfer_required_total?:number;referral_transfer_completed_total?:number;referral_transfer_remaining_total?:number;promo_turnover_items?:PromoTurnover[];reward_turnover_items?:RewardTurnover[];wager_bonus_turnover_items?:WagerBonusTurnover[]};
type HistoryEntry={kind:'deposit';date:string;deposit:DepositTurnover}|{kind:'referral';date:string;referral:ReferralTurnover}|{kind:'promo';date:string;promo:PromoTurnover}|{kind:'reward';date:string;reward:RewardTurnover}|{kind:'wager_bonus';date:string;wagerBonus:WagerBonusTurnover};
const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateLabel=(value:string)=>new Date(value).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export default function TurnoverDetailsPage(){
 const {t}=useLanguage();
 const router=useRouter();const [data,setData]=useState<Payload|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session){router.replace('/User/Account/login/');return;}
  const [turnoverResponse,promoResponse,rewardResponse,wagerBonusResponse]=await Promise.all([
   supabase.functions.invoke('withdrawal-api',{body:{action:'turnover_details'}}),
   supabase.functions.invoke('promo-bonus-api',{body:{action:'player_status'}}),
   gamingSupabase.functions.invoke('reward-engine-api',{body:{action:'player_summary'},headers:{Authorization:`Bearer ${session.access_token}`}}),
   gamingSupabase.functions.invoke('wager-bonus-api',{body:{action:'player_summary'},headers:{Authorization:`Bearer ${session.access_token}`}})
  ]);
  const {data:result,error:invokeError}=turnoverResponse;
  if(invokeError||result?.error){setError(result?.error||invokeError?.message||'Unable to load turnover details.');setLoading(false);return;}
  if(promoResponse.error||promoResponse.data?.error){setError(promoResponse.data?.error||promoResponse.error?.message||'Unable to load Promo Bonus turnover history.');setLoading(false);return;}
  if(rewardResponse.error||rewardResponse.data?.error){setError(rewardResponse.data?.error||rewardResponse.error?.message||'Unable to load Reward turnover history.');setLoading(false);return;}
  if(wagerBonusResponse.error||wagerBonusResponse.data?.error){setError(wagerBonusResponse.data?.error||wagerBonusResponse.error?.message||'Unable to load Wager Bonus turnover history.');setLoading(false);return;}
  const promoItems:PromoTurnover[]=Array.isArray(promoResponse.data?.turnovers)?promoResponse.data.turnovers:[];
  const rewardItems:RewardTurnover[]=Array.isArray(rewardResponse.data?.reward_turnovers)?rewardResponse.data.reward_turnovers:[];
  const wagerBonusItems:WagerBonusTurnover[]=(Array.isArray(wagerBonusResponse.data?.claims)?wagerBonusResponse.data.claims:[])
   .filter((claim:any)=>claim.status==='credited_turnover_active'||claim.status==='turnover_complete')
   .map((claim:any)=>({...claim,turnover_required_bdt:Number(claim.turnover_required_bdt||0),turnover_progress_bdt:Number(claim.turnover_progress_bdt||0)}));
  setData({...result,promo_turnover_items:promoItems,reward_turnover_items:rewardItems,wager_bonus_turnover_items:wagerBonusItems} as Payload);setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 const combinedSummary=useMemo(()=>({
  remaining:(data?.remaining_total||0)+(data?.referral_transfer_remaining_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+(item.status==='active'||item.status==='queued'?Number(item.remaining||0):0),0)+(data?.reward_turnover_items||[]).reduce((sum,item)=>sum+(item.status==='credited_turnover_active'?Number(item.remaining_amount_bdt||0):0),0)+(data?.wager_bonus_turnover_items||[]).reduce((sum,item)=>sum+(item.status==='credited_turnover_active'?Math.max(0,Number(item.turnover_required_bdt||0)-Number(item.turnover_progress_bdt||0)):0),0),
  required:(data?.required_total||0)+(data?.referral_transfer_required_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+Number(item.required||0),0)+(data?.reward_turnover_items||[]).reduce((sum,item)=>sum+Number(item.required_amount_bdt||0),0)+(data?.wager_bonus_turnover_items||[]).reduce((sum,item)=>sum+Number(item.turnover_required_bdt||0),0),
  completed:(data?.completed_total||0)+(data?.referral_transfer_completed_total||0)+(data?.promo_turnover_items||[]).reduce((sum,item)=>sum+Number(item.completed||0),0)+(data?.reward_turnover_items||[]).reduce((sum,item)=>sum+Number(item.completed_amount_bdt||0),0)+(data?.wager_bonus_turnover_items||[]).reduce((sum,item)=>sum+Math.min(Number(item.turnover_required_bdt||0),Number(item.turnover_progress_bdt||0)),0)
 }),[data]);
 const history=useMemo<HistoryEntry[]>(()=>{
  if(!data)return [];
  const deposits:HistoryEntry[]=(data.items||[]).map(deposit=>({kind:'deposit',date:deposit.created_at,deposit}));
  const referrals:HistoryEntry[]=(data.referral_transfer_items||[]).map(referral=>({kind:'referral',date:referral.created_at,referral}));
  const promos:HistoryEntry[]=(data.promo_turnover_items||[]).map(promo=>({kind:'promo',date:promo.created_at,promo}));
  const rewards:HistoryEntry[]=(data.reward_turnover_items||[]).map(reward=>({kind:'reward',date:reward.created_at,reward}));
  const wagerBonuses:HistoryEntry[]=(data.wager_bonus_turnover_items||[]).map(wagerBonus=>({kind:'wager_bonus',date:wagerBonus.created_at,wagerBonus}));
  return [...deposits,...referrals,...promos,...rewards,...wagerBonuses].sort((a,b)=>new Date(a.date).getTime()-new Date(b.date).getTime());
 },[data]);
 return <main className="turnover-page page-enter">
  <header className="turnover-top"><Link href="/User/Wallets/Withdrawal/" aria-label={t('Back to withdrawal')}>‹</Link><h1>{t('Turnover Details')}</h1><button onClick={()=>void load()} aria-label={t('Refresh')}>↻</button></header>
  <section className="turnover-content">
   <div className="turnover-intro"><b>{t('Turnover History')}</b><p>Deposit, Referral Transfer, Promo Code, Level Bonus, Rebate and Daily, Weekly, Monthly Wager Bonus records are listed together with completed and remaining turnover.</p></div>
   {loading?<div className="turnover-state">{t('Loading turnover details…')}</div>:error?<div className="turnover-state error">{error}<button onClick={()=>void load()}>{t('Retry')}</button></div>:!history.length?<div className="turnover-state">{t('No turnover history found.')}</div>:<>
    <div className="turnover-summary-title">TOTAL TURNOVER SUMMARY · DEPOSIT + REFERRAL + PROMO + REWARDS + WAGER BONUS</div>
    <div className="turnover-summary">
     <div><span>Total Required</span><b>{money(combinedSummary.required)}</b></div>
     <div><span>Completed</span><b>{money(combinedSummary.completed)}</b></div>
     <div><span>Remaining</span><b>{money(combinedSummary.remaining)}</b></div>
    </div>
    <div className="turnover-queue"><span>Active Deposits: <b>{data?.active_count||0}</b></span><span>Queued: <b>{data?.queued_count||0}</b></span><span>Referral Active: <b>{data?.referral_transfer_active_count||0}</b></span><span>Promo Active: <b>{(data?.promo_turnover_items||[]).filter(item=>item.status==='active').length}</b></span><span>Reward Active: <b>{(data?.reward_turnover_items||[]).filter(item=>item.status==='credited_turnover_active').length}</b></span><span>Wager Bonus Active: <b>{(data?.wager_bonus_turnover_items||[]).filter(item=>item.status==='credited_turnover_active').length}</b></span></div>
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
     if(entry.kind==='promo'){
     const item=entry.promo;
     const pct=item.required>0?Math.min(100,Math.max(0,item.completed/item.required*100)):100;
     return <article className="turnover-card promo-turnover-card" key={'promo-'+item.code+'-'+item.created_at}>
      <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · PROMO CODE</small><b>{item.code}</b></div><em className={'turnover-status '+item.status}>{item.status}</em></div>
      <div className="turnover-date">{dateLabel(entry.date)}</div>
      <div className="turnover-numbers"><div><span>Total Required</span><b>{money(item.required)}</b></div><div><span>Completed</span><b>{money(item.completed)}</b></div><div><span>Remaining</span><b>{money(item.remaining)}</b></div></div>
      <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>Promo Bonus</span></div>
     </article>;
     }
     if(entry.kind==='wager_bonus'){
      const item=entry.wagerBonus;
      const required=Number(item.turnover_required_bdt||0);
      const completed=Math.min(required,Number(item.turnover_progress_bdt||0));
      const remaining=Math.max(0,required-completed);
      const pct=required>0?Math.min(100,Math.max(0,completed/required*100)):100;
      const period=item.period.charAt(0).toUpperCase()+item.period.slice(1);
      const status=item.status==='credited_turnover_active'?(remaining>0?'active':'completed'):'completed';
      return <article className="turnover-card reward-turnover-card wager-bonus-turnover-card" key={'wager-bonus-'+item.id}>
       <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · {period.toUpperCase()} WAGER BONUS</small><b>{period} Bonus · {money(item.amount_bdt)}</b></div><em className={'turnover-status '+status}>{status}</em></div>
       <div className="turnover-date">{dateLabel(entry.date)}</div>
       <div className="turnover-numbers"><div><span>Total Required</span><b>{money(required)}</b></div><div><span>Completed</span><b>{money(completed)}</b></div><div><span>Remaining</span><b>{money(remaining)}</b></div></div>
       <div className="turnover-track"><i style={{width:pct+'%'}}/></div><div className="turnover-progress-label">{pct.toFixed(1)}% completed <span>{period} Wager Bonus · Turnover ×{Number(item.turnover_multiplier_snapshot||0).toLocaleString('en-BD')}</span></div>
      </article>;
     }
     const reward=entry.reward;
     const rewardPct=reward.required_amount_bdt>0?Math.min(100,Math.max(0,reward.completed_amount_bdt/reward.required_amount_bdt*100)):100;
     const rewardName=reward.reward_type==='level_bonus'?'LEVEL BONUS':'REBATE';
     const rewardStatus=reward.status==='credited_turnover_active'?'active':reward.status==='turnover_complete'?'completed':reward.status;
     return <article className="turnover-card reward-turnover-card" key={'reward-'+reward.claim_id}>
      <div className="turnover-card-head"><div><small>HISTORY {String(index+1).padStart(2,'0')} · {rewardName} TURNOVER</small><b>{reward.reward_type==='level_bonus'?'Level '+reward.level_number+' Bonus':'Rebate Bonus'} · {money(reward.amount_bdt)}</b></div><em className={'turnover-status '+rewardStatus}>{rewardStatus.replaceAll('_',' ')}</em></div>
      <div className="turnover-date">{dateLabel(entry.date)}</div>
      <div className="turnover-numbers"><div><span>Total Required</span><b>{money(reward.required_amount_bdt)}</b></div><div><span>Completed</span><b>{money(reward.completed_amount_bdt)}</b></div><div><span>Remaining</span><b>{money(reward.remaining_amount_bdt)}</b></div></div>
      <div className="turnover-track"><i style={{width:rewardPct+'%'}}/></div><div className="turnover-progress-label">{rewardPct.toFixed(1)}% completed <span>{rewardName}</span></div>
     </article>;
    })}
   </>}
   <Link className="turnover-back" href="/User/Wallets/Withdrawal/">Back to Withdrawal</Link>
  </section><SiteFooter/>
 </main>;
}
