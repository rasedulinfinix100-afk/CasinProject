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
type RequestRow={id:string;transaction_code:string;payout_method:Method;amount:number;status:'pending'|'approved'|'paid_out'|'rejected';rejection_reason:string|null;created_at:string;reviewed_at:string|null;paid_out_at?:string|null};
type Config={enabled:boolean;disabled_reason:string|null;min_amount:number;max_amount:number;methods:MethodConfig[];user_blocked?:boolean;user_block_reason?:string|null};
type WithdrawalSnapshot={config:Config;method:Method;amount:string;balance:number;available:number;reserved:number;locked:boolean;requests:RequestRow[]};
const WITHDRAWAL_CACHE_KEY='casino:withdrawal-page-cache:v1';
const BRANDS:Record<Method,{logoPath:string;mark:string;officialUrl:string}>={
 bkash:{logoPath:'/images/payment-methods/bkash.svg',mark:'bKash',officialUrl:'https://www.bkash.com/'},
 nagad:{logoPath:'/images/payment-methods/nagad.svg',mark:'নগদ',officialUrl:'https://nagad.com.bd/'},
 rocket:{logoPath:'/images/payment-methods/rocket.svg',mark:'ROCKET',officialUrl:'https://www.dutchbanglabank.com/rocket'},
 upay:{logoPath:'/images/payment-methods/upay.svg',mark:'উপায়',officialUrl:'https://www.upaybd.com/'}
};
const fmt=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const PRESETS=[100,200,500,1000,2000,5000];
export default function WithdrawalPage(){
 const router=useRouter();const {t}=useLanguage();
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [config,setConfig]=useState<Config|null>(null),[method,setMethod]=useState<Method>('bkash'),[amount,setAmount]=useState(''),[account,setAccount]=useState('');
 const [balance,setBalance]=useState(0),[available,setAvailable]=useState(0),[reserved,setReserved]=useState(0),[locked,setLocked]=useState(false),[requests,setRequests]=useState<RequestRow[]>([]);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const userIdRef=useRef<string|null>(null);
 const methodRef=useRef(method);methodRef.current=method;
 const amountRef=useRef(amount);amountRef.current=amount;
 const applySnapshot=(snapshot:WithdrawalSnapshot)=>{setConfig(snapshot.config);setMethod(snapshot.method);setAmount(snapshot.amount);setBalance(snapshot.balance);setAvailable(snapshot.available);setReserved(snapshot.reserved);setLocked(snapshot.locked);setRequests(snapshot.requests);};
 const load=useCallback(async(forceRefresh=false)=>{
  const {data:{session},error:se}=await supabase.auth.getSession();
  if(se||!session){clearWalletSessionCache();router.replace('/User/Account/login/');setLoading(false);return;}
  const userId=session.user.id;userIdRef.current=userId;
  if(!forceRefresh){
   const cached=readWalletPageCache<WithdrawalSnapshot>(WITHDRAWAL_CACHE_KEY,userId);
   if(cached){applySnapshot(cached);setLoading(false);return;}
   setLoading(true);
  }
  setError('');
  const showIntro=!forceRefresh&&!walletIntroWasShown('withdrawal',userId);
  let introDelay:Promise<void>=Promise.resolve();
  let introTimer:number|undefined;
  if(showIntro){markWalletIntroShown('withdrawal',userId);introDelay=new Promise(resolve=>{introTimer=window.setTimeout(resolve,2900);});}
  const [{data:history,error:he},{data:policy,error:pe}]=await Promise.all([
   supabase.functions.invoke('withdrawal-api',{body:{action:'history'}}),
   supabase.functions.invoke('withdrawal-api',{body:{action:'config'}})
  ]);
  await introDelay;
  if(he||pe){setError(he?.message||pe?.message||'Could not load Withdrawal settings.');setLoading(false);return;}
  const next=policy as Config;
  const first=next?.methods?.find(m=>m.enabled);
  const snapshot:WithdrawalSnapshot={
   config:next,method:first?.code??methodRef.current,amount:amountRef.current,balance:Number(history?.balance||0),
   available:Number(history?.available_balance||0),reserved:Number(history?.reserved_amount||0),
   locked:Boolean(history?.turnover_blocked),requests:history?.requests||[]
  };
  applySnapshot(snapshot);
  writeWalletPageCache(WITHDRAWAL_CACHE_KEY,userId,snapshot);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s){clearWalletSessionCache();userIdRef.current=null;router.replace('/User/Account/login/');}});return()=>sub.subscription.unsubscribe();},[load,router]);
 const enabledMethods=useMemo(()=>config?.methods?.filter(m=>m.enabled)||[],[config]);
 const amountN=Number(amount),mobileOk=/^01[3-9]\d{8}$/.test(account.replace(/[\s-]/g,''));
 const valid=!!config?.enabled&&!config.user_blocked&&!locked&&enabledMethods.some(m=>m.code===method)&&Number.isFinite(amountN)&&amountN>=Number(config?.min_amount)&&amountN<=Number(config?.max_amount)&&amountN<=available&&mobileOk;
 const choose=(id:string)=>{setMethod(id as Method);setError('');setNotice('');};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!valid||busy)return;setBusy(true);setError('');setNotice('');
  const {data,error:apiError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'create',method,account:account.replace(/[\s-]/g,''),amount:amountN,idempotency_key:crypto.randomUUID()}});
  setBusy(false);if(apiError||data?.error){setError(data?.error||apiError?.message||'Withdrawal request failed.');return;}
  setNotice((data?.reused?'This request was already submitted.':'Withdrawal request submitted successfully.')+(data?.transaction_id?' Transaction ID: '+data.transaction_id:''));if(userIdRef.current)markTransactionsCacheStale(userIdRef.current);setAmount('');amountRef.current='';setAccount('');
  // A successful withdrawal changes history/balance, not the admin policy.
  // Refresh only history and retain the already-loaded config to avoid a redundant config request.
  const {data:history,error:historyError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'history'}});
  const currentUserId=userIdRef.current;
  if(!historyError&&history&&currentUserId&&config){
   const snapshot:WithdrawalSnapshot={
    config,method,amount:'',balance:Number(history.balance||0),
    available:Number(history.available_balance||0),reserved:Number(history.reserved_amount||0),
    locked:Boolean(history.turnover_blocked),requests:history.requests||[]
   };
   applySnapshot(snapshot);
   writeWalletPageCache(WITHDRAWAL_CACHE_KEY,currentUserId,snapshot);
  }else if(historyError){
   setError(historyError.message||'Withdrawal was submitted, but history could not be refreshed.');
  }
 };
 const cards:DepositMethod[]=enabledMethods.map(m=>({id:m.code,name:m.name,mark:BRANDS[m.code].mark,logoPath:m.logo_path||BRANDS[m.code].logoPath,logoUrl:m.logo_url||undefined,officialUrl:BRANDS[m.code].officialUrl}));
 if(loading)return <main className="withdraw-page page-enter"><header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>Withdraw</h1><span className="deposit-topbar-space"/></header><div className="wallet-page-loading" role="status" aria-live="polite">{t("Loading")}</div><SiteFooter/></main>;
 return <main className="withdraw-page page-enter">
  <header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>Withdraw</h1><span className="deposit-topbar-space"/></header>
  <div className="deposit-content">
   <section className="deposit-panel">
    <div className="deposit-currency-row"><span>{t('Wallet Balance')}</span><div className="deposit-currency"><span className="currency-symbol">৳</span><strong>{fmt(balance)}</strong></div></div>
    <div className="withdraw-available-row"><span>{t('Available Balance')}</span><strong>{fmt(available)}</strong></div>
    {reserved>0&&<p className="withdraw-reserved">Pending requests reserved: {fmt(reserved)}</p>}
    {config&&!config.enabled&&<div className="withdraw-policy-alert"><strong>{t('Withdrawal Temporarily Unavailable')}</strong><p>{config.disabled_reason||'Withdrawal is currently disabled. Please check again later.'}</p></div>}
    {config?.user_blocked&&<div className="withdraw-policy-alert"><strong>{t('Withdrawal Restricted')}</strong><p>{config.user_block_reason||'Your account is currently blocked from withdrawals. Please contact support.'}</p></div>}
    {locked&&<div className="withdraw-policy-alert"><strong>{t('Withdrawal Locked')}</strong><p>{t('Complete all active or queued deposit turnover requirements before requesting a withdrawal.')}</p></div>}
    {loading?<p className="deposit-state">{t('Loading…')}</p>:enabledMethods.length===0?<p className="deposit-state">{t('No withdrawal methods are currently available.')}</p>:<>
     <div className="deposit-section-label">{t('Select Withdrawal Method')}</div>
     <div className="deposit-method-grid withdraw-method-grid">{cards.map(m=><DepositMethodCard key={m.id} method={m} selected={method===m.id} onSelect={choose}/>)}</div>
     <form onSubmit={submit}>
      <div className="deposit-amount-heading"><label htmlFor="withdraw-amount">{t('Withdrawal Amount')} <span>({fmt(Number(config?.min_amount||0))} – {fmt(Number(config?.max_amount||0))})</span></label></div>
      <div className={'deposit-amount-field'+(amount&&(amountN<Number(config?.min_amount)||amountN>Number(config?.max_amount)||amountN>available)?' invalid':'')}><input id="withdraw-amount" type="number" inputMode="decimal" min={config?.min_amount} max={config?.max_amount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/><strong>BDT</strong></div>
      <p className="deposit-amount-help">{amount&&amountN>available?t('Amount exceeds available balance.'):amount&&(amountN<Number(config?.min_amount)||amountN>Number(config?.max_amount))?t('Enter an amount within the configured limits.'):t('Admin-configured minimum and maximum withdrawal limits apply.')}</p>
      <div className="deposit-presets withdraw-presets">{PRESETS.filter(v=>config&&v>=config.min_amount&&v<=config.max_amount&&v<=available).map(v=><button type="button" key={v} className={amountN===v?'active':''} onClick={()=>setAmount(String(v))}><span className="preset-amount">৳ {v.toLocaleString('en-BD')}</span></button>)}</div>
      <label className="deposit-extra-field">bKash / Nagad / Rocket / Upay Account Number<input required inputMode="numeric" autoComplete="tel" maxLength={11} value={account} onChange={e=>setAccount(e.target.value.replace(/\D/g,'').slice(0,11))} placeholder="01XXXXXXXXX"/><small>Enter the registered 11-digit mobile wallet number.</small></label>
      {error&&<p className="deposit-notice error" role="alert">{error}</p>}{notice&&<p className="deposit-notice" role="status">{notice}</p>}
      <button className="deposit-submit" type="submit" disabled={!valid||busy}>{busy?t('Processing…'):t('Submit Withdrawal Request')} <span aria-hidden="true">↗</span></button>
     </form>
    </>}
    <div className="deposit-guidelines"><span className="guideline-alert" aria-hidden="true">!</span><ol><li>{t('Withdrawal requests are reviewed by Admin before approval.')}</li><li>{t('Approved requests debit your wallet; Paid Out confirms the external payout was sent.')}</li><li>{t('Complete all active or queued deposit turnover requirements before requesting a withdrawal.')}</li></ol></div>
   </section>
   <section className="deposit-history"><h2>{t('Withdrawal History')}</h2>{requests.length===0?<p>{t('No withdrawal requests yet.')}</p>:requests.map(r=><article key={r.id}><div><b>{fmt(Number(r.amount))}</b><small className="withdraw-history-id">Transaction ID: {r.transaction_code}</small><small>{r.payout_method.toUpperCase()} · {new Date(r.created_at).toLocaleString()}</small>{r.rejection_reason&&<small className="withdraw-history-reason">Reason: {r.rejection_reason}</small>}</div><span className={'deposit-history-status '+r.status}>{r.status.replace('_',' ')}</span></article>)}</section>
  </div><SiteFooter/>
 </main>;
}
