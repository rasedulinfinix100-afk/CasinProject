'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import SiteFooter from '../SiteFooter';
import DepositMethodCard, { type DepositMethod } from './DepositMethodCard';
import { supabase } from '../../lib/supabase';
import './DepositPage.css';
type Method={id:string;code:string;name:string;instructions:string;required_fields:string[];min_amount:number;max_amount:number;bonus_enabled:boolean;bonus_percent:number;bonus_max_amount:number};
type DepositRow={id:string;method_name_snapshot:string;amount:number;bonus_amount_snapshot:number;payment_reference:string;status:string;rejection_reason:string|null;created_at:string};
type Turnover={id:string;deposit_amount:number;bonus_amount:number;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string};
export default function DepositPage(){
 const [methods,setMethods]=useState<Method[]>([]);const [selectedMethod,setSelectedMethod]=useState('');
 const [amount,setAmount]=useState('');const [reference,setReference]=useState('');const [sender,setSender]=useState('');
 const [deposits,setDeposits]=useState<DepositRow[]>([]);const [turnovers,setTurnovers]=useState<Turnover[]>([]);const [balance,setBalance]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);const [submitting,setSubmitting]=useState(false);const [notice,setNotice]=useState('');const [error,setError]=useState('');
 const selected=methods.find(m=>m.code===selectedMethod);
 const numericAmount=Number(amount);
 const validAmount=!!selected&&Number.isFinite(numericAmount)&&numericAmount>=Number(selected.min_amount)&&numericAmount<=Number(selected.max_amount);
 const bonus=useMemo(()=>selected?.bonus_enabled&&validAmount?Math.min(Math.round((numericAmount*Number(selected.bonus_percent)/100)*100)/100,Number(selected.bonus_max_amount)):0,[selected,validAmount,numericAmount]);
 const refresh=async()=>{const {data,error}=await supabase.functions.invoke('deposit-player-api',{body:{action:'history'}});if(!error&&data){setDeposits(data.deposits??[]);setBalance(Number(data.balance??0));setTurnovers(data.turnovers??[]);}};
 useEffect(()=>{let active=true;const load=async()=>{setLoading(true);setError('');const {data:session}=await supabase.auth.getSession();if(!session.session){if(active){setError('Please sign in to create a deposit request.');setLoading(false);}return;}const {data:config,error:configError}=await supabase.functions.invoke('deposit-player-api',{body:{action:'config'}});if(!active)return;if(configError||!config){setError(configError?.message??'Deposit methods are unavailable.');setLoading(false);return;}setMethods(config.methods??[]);setSelectedMethod(config.methods?.[0]?.code??'');const {data:history,error:historyError}=await supabase.functions.invoke('deposit-player-api',{body:{action:'history'}});if(!active)return;if(!historyError&&history){setDeposits(history.deposits??[]);setBalance(Number(history.balance??0));setTurnovers(history.turnovers??[]);}setLoading(false);};void load();return()=>{active=false;};},[]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!selected||!validAmount||reference.trim().length<3||sender.trim().length<5)return;setSubmitting(true);setError('');setNotice('');const {data,error}=await supabase.functions.invoke('deposit-player-api',{body:{action:'create',method_code:selected.code,amount:numericAmount,payment_reference:reference.trim(),sender_account:sender.trim(),idempotency_key:crypto.randomUUID()}});if(error||data?.error){setError(data?.error??error?.message??'Could not create deposit request.');}else{setNotice('Deposit request submitted. Your wallet will be credited only after Admin approval. Request ID: '+data.deposit_id);setReference('');setSender('');await refresh();}setSubmitting(false);};
 const cards:DepositMethod[]=methods.map(m=>({id:m.code,name:m.name,mark:m.name.slice(0,5)}));
 const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
 return <main className="deposit-page"><header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>Deposit</h1><span className="deposit-topbar-space"/></header>
 <div className="deposit-content"><section className="deposit-panel">
 <div className="deposit-currency-row"><span>Wallet Balance</span><div className="deposit-currency"><span className="currency-symbol">৳</span><strong>{balance===null?'—':money(balance)}</strong></div></div>
 {loading?<p className="deposit-state">Loading deposit methods…</p>:methods.length===0?<p className="deposit-state">No deposit methods are currently available. Please check again later.</p>:<>
 <div className="deposit-section-label">Deposit Method</div><div className="deposit-method-grid">{cards.map(method=><DepositMethodCard key={method.id} method={method} selected={selectedMethod===method.id} onSelect={id=>{setSelectedMethod(id);setNotice('');}}/>)}</div>
 {selected&&<div className="deposit-instructions"><b>{selected.name} Payment Instructions</b><p>{selected.instructions||'Follow the payment instructions provided by the administrator.'}</p></div>}
 <form onSubmit={submit}><div className="deposit-amount-heading"><label htmlFor="deposit-amount">Deposit Amount <span>({selected?.min_amount} - {selected?.max_amount} BDT)</span></label></div>
 <div className={'deposit-amount-field'+(amount&&!validAmount?' invalid':'')}><input id="deposit-amount" type="number" inputMode="decimal" min={selected?.min_amount} max={selected?.max_amount} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/><strong>{selected?.bonus_enabled?'Bonus '+money(bonus):'No bonus'}</strong></div>
 <p className="deposit-amount-help">{amount&&!validAmount?'Enter an amount within the selected method limits.':selected?.bonus_enabled?'Estimated bonus; final amount is calculated by the server.':'Bonus is not enabled for this method.'}</p>
 <label className="deposit-extra-field">Payment Reference / Transaction ID<input required minLength={3} maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Enter transaction reference"/></label>
 <label className="deposit-extra-field">Sender Account / Mobile Number<input required minLength={5} maxLength={40} value={sender} onChange={e=>setSender(e.target.value)} placeholder="Number used to send payment"/></label>
 <button type="submit" className="deposit-submit" disabled={!validAmount||reference.trim().length<3||sender.trim().length<5||submitting}>{submitting?'Submitting…':'Submit Deposit Request'} <span aria-hidden="true">↗</span></button></form></>}
 {error&&<p className="deposit-notice error" role="alert">{error}</p>}{notice&&<p className="deposit-notice" role="status">{notice}</p>}
 <div className="deposit-guidelines"><span className="guideline-alert" aria-hidden="true">!</span><ol><li>Send the exact amount shown in your deposit request.</li><li>Use a unique transaction reference for each request.</li><li>Submitting a request does not credit your wallet; wait for Admin verification.</li></ol></div>
 </section>
 <section className="deposit-history"><h2>Deposit History</h2>{deposits.length===0?<p>No deposit requests yet.</p>:deposits.map(d=><article key={d.id}><div><b>{d.method_name_snapshot} · {money(d.amount)}</b><small>{d.payment_reference} · {new Date(d.created_at).toLocaleString()}</small></div><span className={'deposit-history-status '+d.status}>{d.status}</span>{d.rejection_reason&&<small>{d.rejection_reason}</small>}</article>)}</section>
 <section className="deposit-history"><h2>Turnover Status</h2>{turnovers.length===0?<p>No turnover records yet.</p>:turnovers.map(t=><article key={t.id}><div><b>{money(t.deposit_amount)} deposit · {t.status}</b><small>Required {money(t.required_amount)} · Completed {money(t.completed_amount)} · Remaining {money(t.remaining_amount)}</small></div><span className={'deposit-history-status '+t.status}>{t.status}</span></article>)}</section>
 </div><SiteFooter/></main>;
}
