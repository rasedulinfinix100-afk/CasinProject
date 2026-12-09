'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import DepositMethodCard, { type DepositMethod } from './DepositMethodCard';
import { supabase } from '../../lib/supabase';
import './DepositPage.css';
import {useLanguage} from '../LanguageProvider';
import { clearWalletSessionCache, markWalletIntroShown, readWalletPageCache, walletIntroWasShown, writeWalletPageCache, markTransactionsCacheStale } from './WalletSessionCache';

type Method={id:string;code:string;name:string;instructions:string;receiver_number:string;required_fields:string[];min_amount:number;max_amount:number;bonus_enabled:boolean;bonus_percent:number;bonus_max_amount:number;logo_url?:string|null;logo_path?:string|null};
type DepositRow={id:string;transaction_code:string;method_name_snapshot:string;amount:number;bonus_amount_snapshot:number;payment_reference:string;status:string;rejection_reason:string|null;created_at:string;turnover?:Turnover|null};
type Turnover={id:string;deposit_id:string;deposit_amount:number;bonus_amount:number;required_amount:number;completed_amount:number;remaining_amount:number;status:string;created_at:string};
type DepositSnapshot={methods:Method[];selectedMethod:string;amount:string;deposits:DepositRow[];turnovers:Turnover[];balance:number|null};
const DEPOSIT_CACHE_KEY='casino:deposit-page-cache:v3';
const PRESETS=[150,500,5000,50000];
const METHOD_BRANDS:Record<string,{logoPath:string;officialUrl:string;mark:string}>={
 bkash:{logoPath:'/images/payment-methods/bkash.png',officialUrl:'https://www.bkash.com/',mark:'bKash'},
 nagad:{logoPath:'/images/payment-methods/nagad.png',officialUrl:'https://nagad.com.bd/',mark:'নগদ'},
 rocket:{logoPath:'/images/payment-methods/rocket.png',officialUrl:'https://www.dutchbanglabank.com/rocket',mark:'ROCKET'},
 upay:{logoPath:'/images/payment-methods/upay.png',officialUrl:'https://www.upaybd.com/',mark:'উপায়'}
};
const BASE_PATH='/CasinProject';
const defaultAmount=(method:Method)=>String(PRESETS.find(v=>v>=Number(method.min_amount)&&v<=Number(method.max_amount))??Number(method.min_amount));

export default function DepositPage(){
 const router=useRouter();const {t}=useLanguage();
 const [methods,setMethods]=useState<Method[]>([]);const [selectedMethod,setSelectedMethod]=useState('');
 const [amount,setAmount]=useState('');const [reference,setReference]=useState('');const [referenceInputError,setReferenceInputError]=useState('');const [sender,setSender]=useState('');
 const [deposits,setDeposits]=useState<DepositRow[]>([]);const [turnovers,setTurnovers]=useState<Turnover[]>([]);const [balance,setBalance]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);const [submitting,setSubmitting]=useState(false);const [notice,setNotice]=useState('');const [error,setError]=useState('');
 const [paymentOpen,setPaymentOpen]=useState(false);const [submittedTransactionId,setSubmittedTransactionId]=useState('');const [submitStage,setSubmitStage]=useState<'idle'|'processing'|'verifying'|'success'>('idle');const [bonusOpen,setBonusOpen]=useState(false);const [copiedNumber,setCopiedNumber]=useState('');
 const selected=methods.find(m=>m.code===selectedMethod);
 const receiverNumber=selected?.receiver_number??'';
 const chooseMethod=(id:string)=>{setSelectedMethod(id);const m=methods.find(x=>x.code===id);if(m&&(!amount||Number(amount)<m.min_amount||Number(amount)>m.max_amount))setAmount(defaultAmount(m));setNotice('');setError('');};
 const copyReceiver=async(number:string)=>{try{await navigator.clipboard.writeText(number);setCopiedNumber(number);window.setTimeout(()=>setCopiedNumber(''),1800);}catch{setError('Copy was blocked by the browser. Please select and copy the number manually.');}};
 
 const numericAmount=Number(amount);
 const validAmount=!!selected&&Number.isFinite(numericAmount)&&numericAmount>=Number(selected.min_amount)&&numericAmount<=Number(selected.max_amount);
 const normalizedReference=reference.toUpperCase();
 const validReference=/^[A-Z0-9]{6,120}$/.test(normalizedReference);
 const referenceError=referenceInputError||(reference.length===0?'':normalizedReference.length<6?'Transaction ID must contain at least 6 characters.':normalizedReference.length>120?'Transaction ID cannot exceed 120 characters.':'');
 const bonus=useMemo(()=>selected?.bonus_enabled&&validAmount?Math.min(Math.round((numericAmount*Number(selected.bonus_percent)/100)*100)/100,Number(selected.bonus_max_amount)):0,[selected,validAmount,numericAmount]);
 const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
 const userIdRef=useRef<string|null>(null);
 const saveSnapshot=(snapshot:DepositSnapshot)=>{const userId=userIdRef.current;if(userId)writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,snapshot);};
 const refresh=async()=>{const {data,error}=await supabase.functions.invoke('deposit-player-api',{body:{action:'history'}});if(!error&&data){const next={deposits:data.deposits??[],balance:Number(data.balance??0),turnovers:data.turnovers??[]};setDeposits(next.deposits);setBalance(next.balance);setTurnovers(next.turnovers);saveSnapshot({methods,selectedMethod,amount,...next});}};
 useEffect(()=>{
  let active=true;let introTimer:number|undefined;
  const applySnapshot=(snapshot:DepositSnapshot)=>{setMethods(snapshot.methods);setSelectedMethod(snapshot.selectedMethod);setAmount(snapshot.amount);setDeposits(snapshot.deposits);setTurnovers(snapshot.turnovers);setBalance(snapshot.balance);};
  const load=async()=>{
   setError('');
   const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
   if(!active)return;
   const session=sessionData.session;
   if(sessionError||!session){clearWalletSessionCache();if(active){setError('Please sign in to create a deposit request.');setLoading(false);}return;}
   const userId=session.user.id;userIdRef.current=userId;
   const cached=readWalletPageCache<DepositSnapshot>(DEPOSIT_CACHE_KEY,userId);
   if(cached){
    applySnapshot(cached);
    // Keep the page cache for methods/history, but always revalidate the live wallet balance on entry.
    setBalance(null);
    setLoading(false);
    const [{data:latestConfig,error:latestConfigError},{data:latestHistory,error:latestHistoryError}]=await Promise.all([
     supabase.functions.invoke('deposit-player-api',{body:{action:'config'}}),
     supabase.functions.invoke('deposit-player-api',{body:{action:'history'}})
    ]);
    if(!active)return;
    if(!latestConfigError&&latestConfig){
     const latestMethods=(latestConfig.methods??[]) as Method[];
     const selectedStillEnabled=latestMethods.some((m:Method)=>m.code===cached.selectedMethod);
     const nextSelected=selectedStillEnabled?cached.selectedMethod:(latestMethods[0]?.code??'');
     const selectedChanged=nextSelected!==cached.selectedMethod;
     const nextAmount=selectedChanged&&latestMethods[0]?defaultAmount(latestMethods.find((m:Method)=>m.code===nextSelected)!):cached.amount;
     const nextSnapshot:DepositSnapshot={
      ...cached,methods:latestMethods,selectedMethod:nextSelected,amount:nextAmount,
      deposits:!latestHistoryError&&latestHistory?(latestHistory.deposits??[]):cached.deposits,
      turnovers:!latestHistoryError&&latestHistory?(latestHistory.turnovers??[]):cached.turnovers,
      balance:!latestHistoryError&&latestHistory?Number(latestHistory.balance??0):cached.balance
     };
     applySnapshot(nextSnapshot);
     writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,nextSnapshot);
    }else if(latestConfigError){
     setError(latestConfigError.message||'Deposit methods could not be refreshed.');
     if(!latestHistoryError&&latestHistory)setBalance(Number(latestHistory.balance??0));
    }else if(!latestHistoryError&&latestHistory){
     const latestBalance=Number(latestHistory.balance??0);
     setBalance(latestBalance);
     writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,{...cached,balance:latestBalance});
    }else if(latestHistoryError){
     setError(latestHistoryError.message||'Wallet balance could not be refreshed.');
    }
    return;
   }
   setLoading(true);
   const showIntro=!walletIntroWasShown('deposit',userId);
   let introDelay:Promise<void>=Promise.resolve();
   if(showIntro){markWalletIntroShown('deposit',userId);introDelay=new Promise(resolve=>{introTimer=window.setTimeout(resolve,2900);});}
   const [{data:config,error:configError},{data:history,error:historyError}]=await Promise.all([
    supabase.functions.invoke('deposit-player-api',{body:{action:'config'}}),
    supabase.functions.invoke('deposit-player-api',{body:{action:'history'}})
   ]);
   await introDelay;
   if(!active)return;
   if(configError||!config){setError(configError?.message??'Deposit methods are unavailable.');setLoading(false);return;}
   const nextMethods=(config.methods??[]) as Method[];
   const nextSelected=nextMethods[0]?.code??'';
   const nextAmount=nextMethods[0]?defaultAmount(nextMethods[0]):'';
   const nextDeposits=!historyError&&history?(history.deposits??[]):[];
   const nextBalance=!historyError&&history?Number(history.balance??0):null;
   const nextTurnovers=!historyError&&history?(history.turnovers??[]):[];
   const snapshot:DepositSnapshot={methods:nextMethods,selectedMethod:nextSelected,amount:nextAmount,deposits:nextDeposits,turnovers:nextTurnovers,balance:nextBalance};
   applySnapshot(snapshot);
   if(!historyError&&history)writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,snapshot);
   if(historyError)setError(historyError.message||'Deposit history could not be loaded.');
   setLoading(false);
  };
  void load();
  const {data:authSub}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session){clearWalletSessionCache();userIdRef.current=null;router.replace('/User/Account/login/');}});
  return()=>{active=false;if(introTimer!==undefined)window.clearTimeout(introTimer);authSub.subscription.unsubscribe();};
 },[router]);
 const wait=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!selected||!validAmount||!receiverNumber||!validReference||sender.trim().length<5||submitting)return;setSubmitting(true);setSubmitStage('processing');setError('');setNotice('');const request=supabase.functions.invoke('deposit-player-api',{body:{action:'create',method_code:selected.code,amount:numericAmount,payment_reference:normalizedReference,sender_account:sender.trim(),idempotency_key:crypto.randomUUID()}});await wait(1900);setPaymentOpen(true);setSubmitStage('verifying');const [{data,error}]=await Promise.all([request,wait(2700)]);if(error||data?.error){setError(data?.error??error?.message??'Could not create deposit request. Please try again.');setPaymentOpen(false);setSubmitStage('idle');setSubmitting(false);return;}setSubmittedTransactionId(String(data?.transaction_id||''));setSubmitStage('success');if(userIdRef.current)markTransactionsCacheStale(userIdRef.current);setReference('');setSender('');await refresh();await wait(2100);router.push('/');};
 const cards:DepositMethod[]=methods.map(m=>{const key=METHOD_BRANDS[m.code.toLowerCase()]?'':m.name.toLowerCase().includes('bkash')?'bkash':m.name.toLowerCase().includes('nagad')?'nagad':m.name.toLowerCase().includes('rocket')?'rocket':m.name.toLowerCase().includes('upay')?'upay':'';const brand=METHOD_BRANDS[m.code.toLowerCase()]??METHOD_BRANDS[key];return {id:m.code,name:m.name,mark:brand?.mark??m.name,logoPath:m.logo_path||brand?.logoPath||'',logoUrl:m.logo_url||undefined,officialUrl:brand?.officialUrl??''};});
 if(loading)return <main className="deposit-page page-enter"><header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>{t('Deposit')}</h1><span className="deposit-topbar-space"/></header><div className="wallet-page-loading" role="status" aria-live="polite">{t('Loading')}</div><SiteFooter/></main>;
 return <main className="deposit-page page-enter">
  <header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>{t('Deposit')}</h1><span className="deposit-topbar-space"/></header>
  <div className="deposit-content"><section className="deposit-panel">
   <div className="deposit-currency-row"><span>{t('Wallet Balance')}</span><div className="deposit-currency"><span className="currency-symbol">৳</span><strong>{balance===null?<span className="deposit-balance-skeleton" role="status" aria-label="Loading balance"/>:money(balance)}</strong></div></div>
   {methods.length===0?<p className="deposit-state">{t('No deposit methods are currently available. Please check again later.')}</p>:<>
    <div className="deposit-section-label">{t('Select Payment Method')}</div>
    <div className="deposit-method-grid">{cards.map(method=><DepositMethodCard key={method.id} method={method} selected={selectedMethod===method.id} onSelect={chooseMethod}/>)}</div>
    <form onSubmit={e=>{e.preventDefault();if(validAmount)setPaymentOpen(true);}}>
     <div className="deposit-amount-heading"><label htmlFor="deposit-amount">{t('Deposit Amount')} <span>({selected?.min_amount} - {Number(selected?.max_amount).toLocaleString('en-BD')} BDT)</span></label></div>
     <div className={'deposit-amount-field'+(amount&&!validAmount?' invalid':'')}><input id="deposit-amount" type="number" inputMode="decimal" min={selected?.min_amount} max={selected?.max_amount} step="1" value={amount} onChange={e=>setAmount(e.target.value)}/><strong>{selected?.bonus_enabled?'Extra +'+money(bonus):'No bonus available'}</strong></div>
     <p className="deposit-amount-help">{amount&&!validAmount?t('Enter an amount within the selected method limits.'):selected?.bonus_enabled?t('Bonus is estimated here; final bonus is confirmed by the server.'):t('Bonus is currently unavailable for this method.')}</p>
     <div className="deposit-presets">{PRESETS.filter(v=>selected&&v>=selected.min_amount&&v<=selected.max_amount).map(v=><button type="button" key={v} className={numericAmount===v?'active':''} onClick={()=>setAmount(String(v))}><span className="preset-bonus">{selected?.bonus_enabled?('+'+selected.bonus_percent+'%'):'—'}</span><span className="preset-amount">BDT {v.toLocaleString('en-BD')}</span></button>)}</div>
     <div className="deposit-bonus-link-row"><button type="button" className="deposit-bonus-link" onClick={()=>setBonusOpen(true)}><span>▣</span> {t('View Bonus Details')}</button></div>
     <button type="submit" className="deposit-submit" disabled={!validAmount}>{t('Deposit')} Via {selected?.name??t('Payment Method')} <span aria-hidden="true">↗</span></button>
    </form>
   </>}
   {error&&<p className="deposit-notice error" role="alert">{error}</p>}{notice&&<p className="deposit-notice" role="status">{notice}</p>}
   <div className="deposit-guidelines"><span className="guideline-alert" aria-hidden="true">!</span><ol><li>{t('Your transfer amount must MATCH the submitted amount.')}</li><li>{t('Each transaction reference can ONLY be used once to avoid duplicates.')}</li><li>{t('Please follow the deposit instructions carefully. Your deposit is credited after Admin verification.')}</li></ol></div>
   <div className="deposit-protection"><span aria-hidden="true">♧</span> {t('7 DAY PROTECTED')}</div>
  </section>
  <section className="deposit-history"><h2>{t('Deposit History')}</h2>{deposits.length===0?<p>{t('No deposit requests yet.')}</p>:deposits.map(d=><article key={d.id}><div><b>{d.method_name_snapshot} · {money(d.amount)}</b><small className="deposit-transaction-code">Transaction ID: {d.transaction_code}</small><small>{d.payment_reference} · {new Date(d.created_at).toLocaleString()}</small>{d.turnover&&<div className="deposit-turnover-card"><div className="deposit-turnover-card-heading"><b>Deposit Turnover</b><span className={'deposit-turnover-state '+d.turnover.status}>{d.turnover.status}</span></div><div className="deposit-turnover-values"><span><small>Required</small><strong>{money(d.turnover.required_amount)}</strong></span><span><small>Completed</small><strong>{money(d.turnover.completed_amount)}</strong></span><span><small>Remaining</small><strong>{money(d.turnover.remaining_amount)}</strong></span></div></div>}</div><span className={'deposit-history-status '+d.status}>{d.status}</span>{d.rejection_reason&&<small>{d.rejection_reason}</small>}</article>)}</section>
  <section className="deposit-history"><h2>{t('Turnover Status')}</h2>{turnovers.length===0?<p>No turnover records yet.</p>:turnovers.map(t=><article key={t.id}><div><b>{deposits.find(d=>d.id===t.deposit_id)?.transaction_code??money(t.deposit_amount)+' deposit'} · {t.status}</b><small>Required {money(t.required_amount)} · Completed {money(t.completed_amount)} · Remaining {money(t.remaining_amount)}</small></div><span className={'deposit-history-status '+t.status}>{t.status}</span></article>)}</section>
  </div>
  {paymentOpen&&selected&&<div className="deposit-modal-backdrop deposit-fullscreen-backdrop"><section className="deposit-payment-modal deposit-fullscreen-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-payment-title">{submitStage==='verifying'?<div className="deposit-verify-screen"><span className="deposit-verify-spinner" aria-hidden="true"/><h2>Verify Your Transaction..</h2><p>Please wait while we verify your deposit request.</p></div>:submitStage==='success'?<div className="deposit-verify-screen deposit-verified-screen"><span className="deposit-verified-check" aria-hidden="true">✓</span><h2>Successfully Verified..</h2><p>Your deposit request has been submitted successfully.</p>{submittedTransactionId&&<strong className="deposit-success-transaction-id">Transaction ID: {submittedTransactionId}</strong>}</div>:<><header className="deposit-modal-header"><h2 id="deposit-payment-title">{t('Deposit')} Via {selected.name}</h2><button type="button" className="bonus-modal-close" onClick={()=>setPaymentOpen(false)} aria-label="Close">×</button></header><div className="deposit-payment-instructions"><b>{t('Payment Instructions')}</b><p>{selected.instructions||'Payment instructions are not configured yet. Please contact support.'}</p><strong>Amount: {money(numericAmount)}</strong>{bonus>0&&<strong>Estimated bonus: {money(bonus)}</strong>}</div><section className="deposit-receiver-list" aria-label="Receiver mobile number"><div className="deposit-receiver-heading">{t('Receiver Number')}</div>{receiverNumber?<div className="deposit-receiver-row"><strong>{receiverNumber}</strong><button type="button" onClick={()=>void copyReceiver(receiverNumber)}>{copiedNumber===receiverNumber?t('Copied'):t('Copy Number')}</button></div>:<p className="deposit-receiver-missing">Receiver number is not configured. Please contact support.</p>}</section><form onSubmit={submit}><label className="deposit-extra-field">{t('Payment Reference / Transaction ID')}<input required minLength={6} maxLength={120} pattern="[A-Za-z0-9]{6,120}" autoCapitalize="characters" spellCheck={false} value={reference} onChange={e=>{const raw=e.target.value;const cleaned=raw.replace(/[^A-Za-z0-9]/g,'').toUpperCase();setReferenceInputError(/[^A-Za-z0-9]/.test(raw)?'Only English letters (A-Z) and numbers (0-9) are allowed. Other characters are removed.':'');setReference(cleaned.slice(0,120));}} placeholder="A-Z and 0-9 only, minimum 6 characters"/><small>Use English letters (A–Z) and numbers (0–9) only. Minimum 6 characters; input is automatically converted to UPPERCASE.</small>{referenceError&&<small className="deposit-notice error" role="alert">{referenceError}</small>}</label><label className="deposit-extra-field">{t('Sender Account / Mobile Number')}<input required minLength={5} maxLength={40} value={sender} onChange={e=>setSender(e.target.value)} placeholder="Number used to send payment"/></label><button type="submit" className="deposit-submit" disabled={submitting||!receiverNumber||!validReference||sender.trim().length<5}>{submitStage==='processing'?t('Processing'):submitting?t('Processing'):t('Submit Deposit Request')}</button></form></>}</section></div>}
  {bonusOpen&&<div className="deposit-modal-backdrop" onClick={()=>setBonusOpen(false)}><section className="deposit-bonus-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-bonus-title" onClick={e=>e.stopPropagation()}><button type="button" className="bonus-modal-close" onClick={()=>setBonusOpen(false)} aria-label="Close">×</button><h2 id="deposit-bonus-title">{t('Bonus Details')}</h2><p className="bonus-preview-tag">CURRENT PAYMENT METHOD</p><div className="bonus-preview-rate">{selected?.bonus_enabled?selected.bonus_percent+'%':'No Bonus'}</div><p>{selected?.bonus_enabled?'Bonus is calculated from the deposit amount, subject to the configured maximum bonus.':'No bonus is currently configured for this payment method.'}</p><button type="button" className="bonus-modal-done" onClick={()=>setBonusOpen(false)}>{t('Done')}</button></section></div>}
  <SiteFooter/>
 </main>;
}
