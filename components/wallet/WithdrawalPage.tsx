'use client';
import { useCallback,useEffect,useMemo,useRef,useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import DepositMethodCard,{type DepositMethod} from './DepositMethodCard';
import { supabase } from '../../lib/supabase';
import './WithdrawalPage.css';
import {useLanguage} from '../LanguageProvider';
import { clearWalletSessionCache, markWalletIntroShown, readWalletPageCache, walletIntroWasShown, writeWalletPageCache, markTransactionsCacheStale } from './WalletSessionCache';

type Method='bkash'|'nagad'|'rocket'|'upay';
type MethodConfig={code:Method;name:string;enabled:boolean;logo_url?:string|null;logo_path?:string|null};
type Config={enabled:boolean;disabled_reason:string|null;min_amount:number;max_amount:number;methods:MethodConfig[];user_blocked?:boolean;user_block_reason?:string|null};
type WithdrawalSnapshot={config:Config;method:Method;amount:string;balance:number;available:number;reserved:number;locked:boolean};
const WITHDRAWAL_CACHE_KEY='casino:withdrawal-page-cache:v2';
const BRANDS:Record<Method,{logoPath:string;mark:string;officialUrl:string}>={
 bkash:{logoPath:'/images/payment-methods/bkash.png',mark:'bKash',officialUrl:'https://www.bkash.com/'},
 nagad:{logoPath:'/images/payment-methods/nagad.png',mark:'নগদ',officialUrl:'https://nagad.com.bd/'},
 rocket:{logoPath:'/images/payment-methods/rocket.png',mark:'ROCKET',officialUrl:'https://www.dutchbanglabank.com/rocket'},
 upay:{logoPath:'/images/payment-methods/upay.png',mark:'উপায়',officialUrl:'https://www.upaybd.com/'}
};
const fmt=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const PRESETS=[100,500,1000];
export default function WithdrawalPage(){
 const router=useRouter();const {t}=useLanguage();
 const [loading,setLoading]=useState(true),[balanceLoading,setBalanceLoading]=useState(true),[busy,setBusy]=useState(false);
 const [config,setConfig]=useState<Config|null>(null),[method,setMethod]=useState<Method>('bkash'),[amount,setAmount]=useState(''),[account,setAccount]=useState('');
 const [balance,setBalance]=useState(0),[available,setAvailable]=useState(0),[reserved,setReserved]=useState(0),[locked,setLocked]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const userIdRef=useRef<string|null>(null);
 const methodRef=useRef(method);methodRef.current=method;
 const amountRef=useRef(amount);amountRef.current=amount;
 const applySnapshot=(snapshot:WithdrawalSnapshot)=>{setConfig(snapshot.config);setMethod(snapshot.method);setAmount(snapshot.amount);setBalance(snapshot.balance);setAvailable(snapshot.available);setReserved(snapshot.reserved);setLocked(snapshot.locked);};
 const load=useCallback(async(forceRefresh=false)=>{
  const {data:{session},error:se}=await supabase.auth.getSession();
  if(se||!session){clearWalletSessionCache();router.replace('/User/Account/login/');setLoading(false);return;}
  const userId=session.user.id;userIdRef.current=userId;
  if(!forceRefresh){
   const cached=readWalletPageCache<WithdrawalSnapshot>(WITHDRAWAL_CACHE_KEY,userId);
   if(cached){applySnapshot(cached);setLoading(false);setBalanceLoading(true);const [{data:latest,error:latestError},{data:promoStatus,error:promoError}]=await Promise.all([supabase.functions.invoke('withdrawal-api',{body:{action:'history'}}),supabase.functions.invoke('promo-bonus-api',{body:{action:'player_status'}})]);if(!latestError&&latest){const promoLocked=(promoStatus?.turnovers??[]).some((item:any)=>item.status==='active'||item.status==='queued');const refreshed:WithdrawalSnapshot={...cached,balance:Number(latest.balance||0),available:Number(latest.available_balance||0),reserved:Number(latest.reserved_amount||0),locked:Boolean(latest.turnover_blocked)||promoLocked};applySnapshot(refreshed);writeWalletPageCache(WITHDRAWAL_CACHE_KEY,userId,refreshed);}else if(latestError||promoError){setError(latestError?.message||promoError?.message||'Could not refresh wallet balance.');}setBalanceLoading(false);return;}
   setLoading(true);
  }
  setError('');
  const showIntro=!forceRefresh&&!walletIntroWasShown('withdrawal',userId);
  let introDelay:Promise<void>=Promise.resolve();
  let introTimer:number|undefined;
  if(showIntro){markWalletIntroShown('withdrawal',userId);introDelay=new Promise(resolve=>{introTimer=window.setTimeout(resolve,2900);});}
  const [{data:history,error:he},{data:policy,error:pe},{data:promoStatus,error:promoError}]=await Promise.all([
   supabase.functions.invoke('withdrawal-api',{body:{action:'history'}}),
   supabase.functions.invoke('withdrawal-api',{body:{action:'config'}}),
   supabase.functions.invoke('promo-bonus-api',{body:{action:'player_status'}})
  ]);
  await introDelay;
  if(he||pe||promoError){setError(he?.message||pe?.message||promoError?.message||'Could not load Withdrawal settings.');setLoading(false);setBalanceLoading(false);return;}
  const next=policy as Config;
  const first=next?.methods?.find(m=>m.enabled);
  const snapshot:WithdrawalSnapshot={
   config:next,method:first?.code??methodRef.current,amount:amountRef.current,balance:Number(history?.balance||0),
   available:Number(history?.available_balance||0),reserved:Number(history?.reserved_amount||0),
   locked:Boolean(history?.turnover_blocked)||(promoStatus?.turnovers??[]).some((item:any)=>item.status==='active'||item.status==='queued')
  };
  applySnapshot(snapshot);
  writeWalletPageCache(WITHDRAWAL_CACHE_KEY,userId,snapshot);
  setBalanceLoading(false);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s){clearWalletSessionCache();userIdRef.current=null;router.replace('/User/Account/login/');}});return()=>sub.subscription.unsubscribe();},[load,router]);
 const enabledMethods=useMemo(()=>config?.methods?.filter(m=>m.enabled)||[],[config]);
 const amountN=Number(amount),mobileOk=/^01[3-9]\d{8}$/.test(account.replace(/[\s-]/g,''));
 const valid=!!config?.enabled&&!config.user_blocked&&enabledMethods.some(m=>m.code===method)&&Number.isFinite(amountN)&&amountN>=Number(config?.min_amount)&&amountN<=Number(config?.max_amount)&&amountN<=available&&mobileOk&&!locked;
 const choose=(id:string)=>{setMethod(id as Method);setError('');setNotice('');};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!valid||busy)return;setBusy(true);setError('');setNotice('');
  const {data,error:apiError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'create',method,account:account.replace(/[\s-]/g,''),amount:amountN,idempotency_key:crypto.randomUUID()}});
  setBusy(false);if(apiError||data?.error){setError(data?.error||apiError?.message||'Withdrawal request failed.');return;}
  const statusMessage=data?.status==='processing'?'Your withdrawal is under 3-minute verification. The amount has been temporarily deducted. The final status will update automatically within 3 minutes.':data?.status==='pending'?'Your withdrawal is awaiting Admin review.':data?.status==='rejected'?'This withdrawal request was rejected. Any held amount has been returned to your wallet.':data?.reused?'This request was already submitted.':'Withdrawal request submitted.';setNotice(statusMessage+(data?.transaction_id?' Transaction ID: '+data.transaction_id:''));if(userIdRef.current)markTransactionsCacheStale(userIdRef.current);setAmount('');amountRef.current='';setAccount('');
  // A successful withdrawal changes history/balance, not the admin policy.
  // Refresh only history and retain the already-loaded config to avoid a redundant config request.
  setBalanceLoading(true);
  const [{data:history,error:historyError},{data:promoStatus,error:promoError}]=await Promise.all([supabase.functions.invoke('withdrawal-api',{body:{action:'history'}}),supabase.functions.invoke('promo-bonus-api',{body:{action:'player_status'}})]);
  const currentUserId=userIdRef.current;
  if(!historyError&&!promoError&&history&&currentUserId&&config){
   const snapshot:WithdrawalSnapshot={
    config,method,amount:'',balance:Number(history.balance||0),
    available:Number(history.available_balance||0),reserved:Number(history.reserved_amount||0),
    locked:Boolean(history.turnover_blocked)||(promoStatus?.turnovers??[]).some((item:any)=>item.status==='active'||item.status==='queued')
   };
   applySnapshot(snapshot);
   writeWalletPageCache(WITHDRAWAL_CACHE_KEY,currentUserId,snapshot);
  }else if(historyError||promoError){
   setError(historyError?.message||promoError?.message||'Withdrawal was submitted, but history could not be refreshed.');
  }
  setBalanceLoading(false);
 };
 const cards:DepositMethod[]=enabledMethods.map(m=>({id:m.code,name:m.name,mark:BRANDS[m.code].mark,logoPath:m.logo_path||BRANDS[m.code].logoPath,logoUrl:m.logo_url||undefined,officialUrl:BRANDS[m.code].officialUrl}));

 return <main className="withdraw-page page-enter">
  <header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>Withdraw</h1><span className="deposit-topbar-space"/></header>
  <div className="deposit-content">
   <section className="deposit-panel">
    <div className="deposit-currency-row"><span>{t('Wallet Balance')}</span><div className="deposit-currency"><span className="currency-symbol">৳</span>{balanceLoading?<span className="withdraw-balance-skeleton" aria-label="Loading wallet balance"/>:<strong>{fmt(balance)}</strong>}</div></div>
    {config&&!config.enabled&&<div className="withdraw-policy-alert"><strong>{t('Withdrawal Temporarily Unavailable')}</strong><p>{config.disabled_reason||'Withdrawal is currently disabled. Please check again later.'}</p></div>}
    {config?.user_blocked&&<div className="withdraw-policy-alert"><strong>{t('Withdrawal Restricted')}</strong><p>{config.user_block_reason||'Your account is currently blocked from withdrawals. Please contact support.'}</p></div>}
    {locked&&<div className="withdraw-policy-alert"><strong>Turnover Requirement Incomplete</strong><p>Complete your active Deposit, Referral or Promo Bonus turnover before requesting a withdrawal.</p></div>}
    {loading?<p className="deposit-state">{t('Loading…')}</p>:enabledMethods.length===0?<p className="deposit-state">{t('No withdrawal methods are currently available.')}</p>:<>
     <div className="deposit-section-label">{t('Select Withdrawal Method')}</div>
     <div className="deposit-method-grid withdraw-method-grid">{cards.map(m=><DepositMethodCard key={m.id} method={m} selected={method===m.id} onSelect={choose}/>)}</div>
     <form onSubmit={submit}>
      <div className="deposit-amount-heading"><label htmlFor="withdraw-amount">{t('Min')} <span>({fmt(Number(config?.min_amount||0))} – {fmt(Number(config?.max_amount||0))})</span></label></div>
      <div className={'deposit-amount-field'+(amount&&(amountN<Number(config?.min_amount)||amountN>Number(config?.max_amount)||amountN>available)?' invalid':'')}><input id="withdraw-amount" type="number" inputMode="decimal" min={config?.min_amount} max={config?.max_amount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/><strong>BDT</strong></div>
      <p className="deposit-amount-help">{amount&&amountN>available?t('Amount exceeds available balance.'):amount&&(amountN<Number(config?.min_amount)||amountN>Number(config?.max_amount))?t('Enter an amount within the configured limits.'):t('Admin-configured minimum and maximum withdrawal limits apply.')}</p>
      <div className="deposit-presets withdraw-presets">{PRESETS.filter(v=>config&&v>=config.min_amount&&v<=config.max_amount&&v<=available).map(v=><button type="button" key={v} className={amountN===v?'active':''} onClick={()=>setAmount(String(v))}><span className="preset-amount">৳ {v.toLocaleString('en-BD')}</span></button>)}</div>
      <label className="deposit-extra-field">bKash / Nagad / Rocket / Upay Account Number<input required inputMode="numeric" autoComplete="tel" maxLength={11} value={account} onChange={e=>setAccount(e.target.value.replace(/\D/g,'').slice(0,11))} placeholder="01XXXXXXXXX"/><small>Enter the registered 11-digit mobile wallet number.</small></label>
      {error&&<p className="deposit-notice error" role="alert">{error}</p>}{notice&&<p className="deposit-notice" role="status">{notice}</p>}
      <button className="deposit-submit" type="submit" disabled={!valid||busy}>{busy?t('Processing…'):t('Submit Withdrawal Request')} <span aria-hidden="true">↗</span></button>
     </form>
    </>}
   </section>
  </div><SiteFooter/>
 </main>;
}
