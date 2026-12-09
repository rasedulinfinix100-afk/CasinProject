'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import { supabase } from '../../lib/supabase';
import './WithdrawalPage.css';

type Method='bkash'|'nagad'|'rocket'|'bank';
type RequestRow={id:string;payout_method:Method;amount:number;status:'pending'|'approved'|'rejected';rejection_reason:string|null;created_at:string;reviewed_at:string|null};
const methods:{id:Method;label:string}[]=[{id:'bkash',label:'bKash'},{id:'nagad',label:'Nagad'},{id:'rocket',label:'Rocket'},{id:'bank',label:'Bank'}];
const fmt=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function WithdrawalPage(){
 const router=useRouter();
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [method,setMethod]=useState<Method>('bkash'),[amount,setAmount]=useState(''),[account,setAccount]=useState(''),[accountName,setAccountName]=useState('');
 const [balance,setBalance]=useState(0),[available,setAvailable]=useState(0),[locked,setLocked]=useState(false),[requests,setRequests]=useState<RequestRow[]>([]);
 const [notice,setNotice]=useState(''),[error,setError]=useState('');
 const load=useCallback(async()=>{
  const {data:{session},error:se}=await supabase.auth.getSession();
  if(se||!session){router.replace('/User/Account/login/');return;}
  const {data,error:apiError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'history'}});
  if(apiError){setError(apiError.message||'Could not load wallet information.');setLoading(false);return;}
  setBalance(Number(data?.balance||0));setAvailable(Number(data?.available_balance||0));setLocked(Boolean(data?.turnover_blocked));setRequests(data?.requests||[]);setLoading(false);
 },[router]);
 useEffect(()=>{void load();const {data:sub}=supabase.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace('/User/Account/login/');});return()=>sub.subscription.unsubscribe();},[load,router]);
 const amountN=Number(amount);
 const mobileOk=/^01[3-9]\d{8}$/.test(account.replace(/[\s-]/g,''));
 const valid=Number.isFinite(amountN)&&amountN>0&&amountN<=available&&(method==='bank'?accountName.trim().length>=2&&account.trim().length>=8:mobileOk);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!valid||busy)return;setBusy(true);setError('');setNotice('');
  const {data,error:apiError}=await supabase.functions.invoke('withdrawal-api',{body:{action:'create',method,account:account.trim(),account_name:accountName.trim(),amount:amountN,idempotency_key:crypto.randomUUID()}});
  setBusy(false);
  if(apiError){setError(apiError.message||'Withdrawal request failed.');return;}
  setNotice(data?.reused?'This request was already submitted.':'Withdrawal request submitted successfully.');setAmount('');setAccount('');setAccountName('');await load();
 };
 if(loading)return <main className="withdraw-page"><header className="withdraw-top"><button onClick={()=>router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1><span/></header><p className="withdraw-loading">Loading wallet…</p></main>;
 return <main className="withdraw-page">
  <header className="withdraw-top"><button onClick={()=>router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1><span/></header>
  <section className="withdraw-balance"><span>Wallet balance</span><strong>{fmt(balance)}</strong><small>Available for new withdrawal: {fmt(available)}</small></section>
  <form className="withdraw-form" onSubmit={submit}>
   <div className="withdraw-section-title">Payout method</div>
   <div className="withdraw-methods" role="group" aria-label="Choose payout method">{methods.map(m=><button type="button" key={m.id} aria-pressed={method===m.id} className={method===m.id?'selected':''} onClick={()=>setMethod(m.id)}>{m.label}</button>)}</div>
   {method==='bank'&&<><label htmlFor="withdraw-account-name">Account holder name</label><input id="withdraw-account-name" value={accountName} onChange={e=>setAccountName(e.target.value)} maxLength={80} placeholder="Name as registered with the bank"/></>}
   <label htmlFor="withdraw-account">{method==='bank'?'Bank account number':'Mobile wallet number'}</label>
   <input id="withdraw-account" value={account} onChange={e=>setAccount(e.target.value.replace(/[^0-9\s-]/g,'').slice(0,34))} inputMode="numeric" maxLength={40} placeholder={method==='bank'?'Enter bank account number':'01XXXXXXXXX'}/>
   <label htmlFor="withdraw-amount">Withdrawal amount (BDT)</label>
   <input id="withdraw-amount" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/>
   <div className="withdraw-note"><strong>Withdrawal eligibility</strong><p>{locked?'Withdrawal is locked because you have an active or queued deposit turnover. Complete the turnover before requesting a withdrawal.':'No active or queued deposit turnover is currently blocking withdrawals.'} Pending requests reserve wallet balance. No additional fee or minimum limit is applied by this form.</p></div>
   {error&&<p className="withdraw-field-error" role="alert">{error}</p>}{notice&&<p className="withdraw-notice" role="status">{notice}</p>}
   <button className="withdraw-submit" type="submit" disabled={!valid||busy||locked}>{busy?'Submitting…':'Submit withdrawal request'}</button>
  </form>
  <section className="withdraw-history"><h2>Withdrawal history</h2>{requests.length===0?<p>No withdrawal requests yet.</p>:requests.map(r=><article key={r.id}><div><strong>{fmt(Number(r.amount))}</strong><small>{methods.find(m=>m.id===r.payout_method)?.label} · {new Date(r.created_at).toLocaleString()}</small>{r.rejection_reason&&<small className="withdraw-field-error">Reason: {r.rejection_reason}</small>}</div><span className={'withdraw-status '+r.status}>{r.status}</span></article>)}</section>
  <SiteFooter/>
 </main>;
}
