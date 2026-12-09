'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import SiteFooter from '../SiteFooter';
import {supabase} from '../../lib/supabase';
import './TransactionsPage.css';
import {useLanguage} from '../LanguageProvider';
type Kind='deposit'|'withdrawal';
type TurnoverSummary={required_amount:number;completed_amount:number;remaining_amount:number;status:string};
type Tx={id:string;transaction_id:string;type:Kind;method:string;amount:number;bonus_amount:number;reference:string|null;status:string;rejection_reason:string|null;created_at:string;completed_at:string|null;turnover?:TurnoverSummary|null};
const money=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const statusLabel=(s:string)=>s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
export default function TransactionsPage(){
 const router=useRouter();const {t}=useLanguage();
 const [kind,setKind]=useState<Kind>('deposit'),[items,setItems]=useState<Tx[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session){router.replace('/User/Account/login/');return;}
  const {data,error:apiError}=await supabase.functions.invoke('wallet-transactions-api',{body:{action:'history'}});
  if(apiError||data?.error){setError(data?.error||apiError?.message||'Unable to load transactions.');setItems([]);}
  else setItems(Array.isArray(data?.transactions)?data.transactions:[]);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 const visible=items.filter(x=>x.type===kind);
 return <main className="transactions-page">
  <header className="transactions-topbar"><Link href="/User/Account/Profiles/" className="transactions-back" aria-label="Back to profile">‹</Link><h1>{t('Transactions')}</h1><button type="button" className="transactions-refresh" onClick={()=>void load()} aria-label="Refresh transactions">↻</button></header>
  <div className="transactions-content">
   <div className="transactions-heading"><span className="transactions-kicker">{t('WALLET ACTIVITY')}</span><h2>{t('Transaction History')}</h2><p>{t('View your Deposit and Withdrawal records.')}</p></div>
   <div className="transactions-tabs" role="tablist" aria-label="Transaction type">
    <button type="button" role="tab" aria-selected={kind==='deposit'} className={kind==='deposit'?'active':''} onClick={()=>setKind('deposit')}><span className="transactions-tab-icon">↓</span>Deposit</button>
    <button type="button" role="tab" aria-selected={kind==='withdrawal'} className={kind==='withdrawal'?'active':''} onClick={()=>setKind('withdrawal')}><span className="transactions-tab-icon">↑</span>Withdrawal</button>
   </div>
   <section className="transactions-list" aria-live="polite">
    <div className="transactions-list-head"><h3>{t(kind==='deposit'?'Deposit History':'Withdrawal History')}</h3><span>{visible.length} {t('records')}</span></div>
    {loading?<div className="transactions-state"><span className="transactions-spinner"/>{t('Loading transactions…')}</div>:error?<div className="transactions-state transactions-error"><strong>{t('Unable to load history')}</strong><p>{error}</p><button type="button" onClick={()=>void load()}>{t('Try Again')}</button></div>:visible.length===0?<div className="transactions-empty"><span className="transactions-empty-icon">{kind==='deposit'?'↓':'↑'}</span><strong>{t(kind==='deposit'?'No deposit transactions yet':'No withdrawal transactions yet')}</strong><p>{t('Your {kind} records will appear here after you submit a request.')}</p></div>:visible.map(tx=><article className="transaction-item" key={tx.id}>
      <div className={'transaction-type-icon '+tx.type}>{tx.type==='deposit'?'↓':'↑'}</div>
      <div className="transaction-main"><div className="transaction-title-row"><strong>{tx.type==='deposit'?'Deposit':'Withdrawal'}</strong><span className={'transaction-status '+tx.status}>{statusLabel(tx.status)}</span></div><p>{tx.method}</p><time dateTime={tx.created_at}>{new Date(tx.created_at).toLocaleString('en-BD',{dateStyle:'medium',timeStyle:'short'})}</time><small className="transaction-reference-id">Transaction ID: {tx.transaction_id}</small>{tx.rejection_reason&&<small className="transaction-reason">Reason: {tx.rejection_reason}</small>}{tx.reference&&<small className="transaction-reference">Reference: {tx.reference}</small>}{tx.bonus_amount>0&&<small className="transaction-bonus">Bonus: +{money(tx.bonus_amount)}</small>}{tx.type==='deposit'&&tx.turnover&&<div className="transaction-turnover"><div className="transaction-turnover-head"><b>Deposit Turnover</b><span className={'transaction-turnover-status '+tx.turnover.status}>{statusLabel(tx.turnover.status)}</span></div><div className="transaction-turnover-grid"><span><small>Required</small><strong>{money(tx.turnover.required_amount)}</strong></span><span><small>Completed</small><strong>{money(tx.turnover.completed_amount)}</strong></span><span><small>Remaining</small><strong>{money(tx.turnover.remaining_amount)}</strong></span></div></div>}</div>
      <strong className="transaction-amount">{tx.type==='withdrawal'?'−':'+'}{money(tx.amount)}</strong>
     </article>)}
   </section>
   <p className="transactions-note">Only transactions linked to your signed-in account are shown.</p>
  </div>
  <SiteFooter/>
 </main>;
}
