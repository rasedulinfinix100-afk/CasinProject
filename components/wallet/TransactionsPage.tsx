'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import SiteFooter from '../SiteFooter';
import {supabase} from '../../lib/supabase';
import './TransactionsPage.css';
import {useLanguage} from '../LanguageProvider';
import {clearWalletSessionCache,markWalletIntroShown,readWalletPageCache,walletIntroWasShown,writeWalletPageCache,transactionsCacheIsStale,clearTransactionsCacheStale} from './WalletSessionCache';
type Kind='deposit'|'withdrawal';
type TurnoverSummary={required_amount:number;completed_amount:number;remaining_amount:number;status:string};
type Tx={id:string;transaction_id:string;type:Kind;method:string;amount:number;bonus_amount:number;reference:string|null;status:string;rejection_reason:string|null;created_at:string;completed_at:string|null;turnover?:TurnoverSummary|null};
type TransactionsSnapshot={items:Tx[]};
const TRANSACTIONS_CACHE_KEY='casino:transactions-page-cache:v1';
const BASE_PATH=process.env.NEXT_PUBLIC_BASE_PATH??'/CasinProject';
const METHOD_LOGOS:Record<string,string>={bkash:'/images/payment-methods/bkash.png',nagad:'/images/payment-methods/nagad.png',rocket:'/images/payment-methods/rocket.png',upay:'/images/payment-methods/upay.png'};
const methodKey=(method:string)=>{const value=method.toLowerCase().replace(/[^a-z]/g,'');return value.includes('bkash')?'bkash':value.includes('nagad')?'nagad':value.includes('rocket')?'rocket':value.includes('upay')?'upay':'';};
function TransactionTypeIcon({type}:{type:Kind}){return type==='deposit'?<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5h17v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/><path d="M3.5 8.5 5 5.8A2 2 0 0 1 6.8 4.5h10.4A2 2 0 0 1 19 5.8l1.5 2.7"/><path d="M12 1.8v10m-3.5-3.5L12 11.8l3.5-3.5"/><path d="M16.5 14.5h1"/></svg>:<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5h17v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/><path d="M3.5 8.5 5 5.8A2 2 0 0 1 6.8 4.5h10.4A2 2 0 0 1 19 5.8l1.5 2.7"/><path d="M12 13.8v-10m-3.5 3.5L12 3.8l3.5 3.5"/><path d="M16.5 14.5h1"/></svg>;}
function PaymentMethodLogo({method}:{method:string}){const key=methodKey(method);return key?<img className="transaction-method-logo" src={`${BASE_PATH}${METHOD_LOGOS[key]}`} alt={`${method} logo`} loading="lazy"/>:<span className="transaction-method-fallback">{method.slice(0,1).toUpperCase()}</span>;}
const money=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const statusLabel=(s:string)=>s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
export default function TransactionsPage(){
 const router=useRouter();const {t}=useLanguage();
 const [kind,setKind]=useState<Kind>('deposit'),[items,setItems]=useState<Tx[]>([]),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[error,setError]=useState('');
 const mountedRef=useRef(true);
 const load=useCallback(async(forceRefresh=false)=>{
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(!mountedRef.current)return;
  if(sessionError||!session){clearWalletSessionCache();router.replace('/User/Account/login/');setLoading(false);return;}
  const userId=session.user.id;
  const cached=!forceRefresh?readWalletPageCache<TransactionsSnapshot>(TRANSACTIONS_CACHE_KEY,userId):null;
  const hasCached=!!cached;
  const stale=hasCached&&transactionsCacheIsStale(userId);
  if(cached){setItems(cached.items);setLoading(false);}
  if(!forceRefresh){
   if(hasCached&&!stale)return;
   if(!hasCached)setLoading(true);
   else setRefreshing(true);
  }else{setRefreshing(true);}
  setError('');
  const showIntro=!forceRefresh&&!hasCached&&!walletIntroWasShown('transactions',userId);
  let introDelay:Promise<void>=Promise.resolve();
  if(showIntro){markWalletIntroShown('transactions',userId);introDelay=new Promise(resolve=>window.setTimeout(resolve,2900));}
  const [result]=await Promise.all([
   supabase.functions.invoke('wallet-transactions-api',{body:{action:'history'}}),
   introDelay
  ]);
  if(!mountedRef.current)return;
  const {data,error:apiError}=result;
  if(apiError||data?.error){
   setError(data?.error||apiError?.message||'Unable to load transactions.');
   if(!hasCached&&!forceRefresh)setItems([]);
  }else{
   const nextItems=Array.isArray(data?.transactions)?data.transactions as Tx[]:[];
   setItems(nextItems);
   writeWalletPageCache(TRANSACTIONS_CACHE_KEY,userId,{items:nextItems});
   clearTransactionsCacheStale(userId);
  }
  setLoading(false);setRefreshing(false);
 },[router]);
 useEffect(()=>{
  mountedRef.current=true;
  void load();
  const {data:sub}=supabase.auth.onAuthStateChange((_event,session)=>{
   if(!session){clearWalletSessionCache();router.replace('/User/Account/login/');}
  });
  return()=>{mountedRef.current=false;sub.subscription.unsubscribe();};
 },[load,router]);
 const visible=items.filter(x=>x.type===kind);
 if(loading)return <main className="transactions-page page-enter"><header className="transactions-topbar"><Link href="/User/Account/Profiles/" className="transactions-back" aria-label={t("Back to profile")}>‹</Link><h1>{t('Transactions')}</h1><span/></header><div className="transactions-page-loading" role="status" aria-live="polite">{t('Loading')}</div><SiteFooter/></main>;
 return <main className="transactions-page page-enter">
  <header className="transactions-topbar"><Link href="/User/Account/Profiles/" className="transactions-back" aria-label="Back to profile">‹</Link><h1>{t('Transactions')}</h1><button type="button" className="transactions-refresh" onClick={()=>void load(true)} aria-label={t("Refresh transactions")} disabled={refreshing}>{refreshing?"…":"↻"}</button></header>
  <div className="transactions-content">
   <div className="transactions-heading"><span className="transactions-kicker">{t('WALLET ACTIVITY')}</span><h2>{t('Transaction History')}</h2><p>{t('View your Deposit and Withdrawal records.')}</p></div>
   <div className="transactions-tabs" role="tablist" aria-label={t("Transaction type")}>
    <button type="button" role="tab" aria-selected={kind==='deposit'} className={kind==='deposit'?'active':''} onClick={()=>setKind('deposit')}><span className="transactions-tab-icon"><TransactionTypeIcon type="deposit"/></span>{t("Deposit")}</button>
    <button type="button" role="tab" aria-selected={kind==='withdrawal'} className={kind==='withdrawal'?'active':''} onClick={()=>setKind('withdrawal')}><span className="transactions-tab-icon"><TransactionTypeIcon type="withdrawal"/></span>{t("Withdrawal")}</button>
   </div>
   <section className="transactions-list" aria-live="polite">
    <div className="transactions-list-head"><h3>{t(kind==='deposit'?'Deposit History':'Withdrawal History')}</h3><span>{visible.length} {t('records')}</span></div>
    {error&&items.length===0?<div className="transactions-state transactions-error"><strong>{t('Unable to load history')}</strong><p>{error}</p><button type="button" onClick={()=>void load(true)}>{t('Try Again')}</button></div>:visible.length===0?<div className="transactions-empty"><span className="transactions-empty-icon"><TransactionTypeIcon type={kind}/></span><strong>{t(kind==='deposit'?'No deposit transactions yet':'No withdrawal transactions yet')}</strong><p>{t('Your {kind} records will appear here after you submit a request.')}</p></div>:visible.map(tx=><article className="transaction-item" key={tx.id}>
      <div className={'transaction-type-icon '+tx.type}><TransactionTypeIcon type={tx.type}/></div>
      <div className="transaction-main"><div className="transaction-title-row"><strong>{tx.type==='deposit'?'Deposit':'Withdrawal'}</strong><span className={'transaction-status '+tx.status}>{statusLabel(tx.status)}</span></div><div className="transaction-method"><PaymentMethodLogo method={tx.method}/><p>{tx.method}</p></div><time dateTime={tx.created_at}>{new Date(tx.created_at).toLocaleString('en-BD',{dateStyle:'medium',timeStyle:'short'})}</time><small className="transaction-reference-id">Transaction ID: {tx.transaction_id}</small>{tx.rejection_reason&&<small className="transaction-reason">Reason: {tx.rejection_reason}</small>}{tx.reference&&<small className="transaction-reference">Trx: {tx.reference}</small>}{tx.bonus_amount>0&&<small className="transaction-bonus">Bonus: +{money(tx.bonus_amount)}</small>}</div>
      <strong className="transaction-amount">{tx.type==='withdrawal'?'−':'+'}{money(tx.amount)}</strong>
     </article>)}
   </section>
   <p className="transactions-note">{t("Only transactions linked to your signed-in account are shown.")}</p>
  </div>
  <SiteFooter/>
 </main>;
}
