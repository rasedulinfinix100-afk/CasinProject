'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import DepositMethodCard, { type DepositMethod } from './DepositMethodCard';
import { supabase } from '../../lib/supabase';
import './DepositPage.css';
import {useLanguage} from '../LanguageProvider';
import { clearWalletSessionCache, markWalletIntroShown, readWalletPageCache, walletIntroWasShown, writeWalletPageCache, markTransactionsCacheStale } from './WalletSessionCache';

type Method={id:string;code:string;name:string;instructions:string;receiver_number:string;required_fields:string[];min_amount:number;max_amount:number;bonus_enabled:boolean;bonus_percent:number;bonus_max_amount:number;logo_url?:string|null;logo_path?:string|null};
type DepositSnapshot={methods:Method[];selectedMethod:string;amount:string;balance:number|null};
const DEPOSIT_CACHE_KEY='casino:deposit-page-cache:v5';
const PRESETS=[100,500,1000];
const METHOD_BRANDS:Record<string,{logoPath:string;officialUrl:string;mark:string}>={
 bkash:{logoPath:'/images/payment-methods/bkash.png',officialUrl:'https://www.bkash.com/',mark:'bKash'},
 nagad:{logoPath:'/images/payment-methods/nagad.png',officialUrl:'https://nagad.com.bd/',mark:'নগদ'},
 rocket:{logoPath:'/images/payment-methods/rocket.png',officialUrl:'https://www.dutchbanglabank.com/rocket',mark:'ROCKET'},
 upay:{logoPath:'/images/payment-methods/upay.png',officialUrl:'https://www.upaybd.com/',mark:'উপায়'}
};
const BASE_PATH='/CasinProject';
const defaultAmount=(method:Method)=>String(PRESETS.find(v=>v>=Number(method.min_amount)&&v<=Number(method.max_amount))??Number(method.min_amount));

export default function DepositPage(){
 const router=useRouter();const {t,language,setLanguage}=useLanguage();
 const [methods,setMethods]=useState<Method[]>([]);const [selectedMethod,setSelectedMethod]=useState('');
 const [amount,setAmount]=useState('');const [reference,setReference]=useState('');const [referenceInputError,setReferenceInputError]=useState('');
 const [balance,setBalance]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);const [submitting,setSubmitting]=useState(false);const [notice,setNotice]=useState('');const [error,setError]=useState('');
 const [paymentOpen,setPaymentOpen]=useState(false);const [acceptBonus,setAcceptBonus]=useState(false);const [submittedTransactionId,setSubmittedTransactionId]=useState('');const [submitStage,setSubmitStage]=useState<'idle'|'preparing'|'processing'|'success'>('idle');const [bonusOpen,setBonusOpen]=useState(false);const [copiedNumber,setCopiedNumber]=useState('');
 const selected=methods.find(m=>m.code===selectedMethod);
 const receiverNumber=selected?.receiver_number??'';
 const selectedBrand=selected?(METHOD_BRANDS[selected.code.toLowerCase()]??METHOD_BRANDS[selected.name.toLowerCase()]):undefined;
 const selectedLogo=selected?.logo_url||(selected?.logo_path?(selected.logo_path.startsWith('http')?selected.logo_path:`${BASE_PATH}${selected.logo_path}`):selectedBrand?.logoPath?`${BASE_PATH}${selectedBrand.logoPath}`:'');
 const chooseMethod=(id:string)=>{setSelectedMethod(id);setAcceptBonus(false);const m=methods.find(x=>x.code===id);if(m&&(!amount||Number(amount)<m.min_amount||Number(amount)>m.max_amount))setAmount(defaultAmount(m));setNotice('');setError('');};
 const copyReceiver=async(number:string)=>{try{await navigator.clipboard.writeText(number);setCopiedNumber(number);window.setTimeout(()=>setCopiedNumber(''),1800);}catch{setError('Copy was blocked by the browser. Please select and copy the number manually.');}};
 
 const numericAmount=Number(amount);
 const validAmount=!!selected&&Number.isFinite(numericAmount)&&numericAmount>=Number(selected.min_amount)&&numericAmount<=Number(selected.max_amount);
 const estimatedBonus=useMemo(()=>selected?.bonus_enabled&&validAmount?Math.min(Math.round((numericAmount*Number(selected.bonus_percent)/100)*100)/100,Number(selected.bonus_max_amount)):0,[selected,validAmount,numericAmount]);
 const bonus=acceptBonus?estimatedBonus:0;
 const normalizedReference=reference.toUpperCase();
 const validReference=/^[A-Z0-9]{6,120}$/.test(normalizedReference);
 const referenceError=referenceInputError||(reference.length===0?'':normalizedReference.length<6?'Transaction ID must contain at least 6 characters.':normalizedReference.length>120?'Transaction ID cannot exceed 120 characters.':'');
 
 const money=(v:number)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
 const userIdRef=useRef<string|null>(null);
 const saveSnapshot=(snapshot:DepositSnapshot)=>{const userId=userIdRef.current;if(userId)writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,snapshot);};
 const refresh=async()=>{const {data,error}=await supabase.functions.invoke('deposit-player-api',{body:{action:'history'}});if(!error&&data){const nextBalance=Number(data.balance??0);setBalance(nextBalance);saveSnapshot({methods,selectedMethod,amount,balance:nextBalance});}};
 useEffect(()=>{
  let active=true;let introTimer:number|undefined;
  const applySnapshot=(snapshot:DepositSnapshot)=>{setMethods(snapshot.methods);setSelectedMethod(snapshot.selectedMethod);setAmount(snapshot.amount);setBalance(snapshot.balance);};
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
    // Keep the page cache for method selection, but always revalidate the live wallet balance on entry.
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
   const nextBalance=!historyError&&history?Number(history.balance??0):null;
   const snapshot:DepositSnapshot={methods:nextMethods,selectedMethod:nextSelected,amount:nextAmount,balance:nextBalance};
   applySnapshot(snapshot);
   if(!historyError&&history)writeWalletPageCache(DEPOSIT_CACHE_KEY,userId,snapshot);
   if(historyError)setError(historyError.message||'Wallet balance could not be loaded.');
   setLoading(false);
  };
  void load();
  const {data:authSub}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session){clearWalletSessionCache();userIdRef.current=null;router.replace('/User/Account/login/');}});
  return()=>{active=false;if(introTimer!==undefined)window.clearTimeout(introTimer);authSub.subscription.unsubscribe();};
 },[router]);
 const wait=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));
 const beginPaymentPreparation=async()=>{if(!validAmount||!selected||!receiverNumber)return;setPaymentOpen(true);setSubmitStage('preparing');await wait(3300);setSubmitStage(current=>current==='preparing'?'idle':current);};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!selected||!validAmount||!receiverNumber||!validReference||submitting)return;setError('');setNotice('');setSubmitting(true);const {data:check,error:checkError}=await supabase.functions.invoke('deposit-player-api',{body:{action:'check_reference',method_code:selected.code,payment_reference:normalizedReference}});if(checkError||check?.error){setError(check?.error??checkError?.message??'Could not validate this Transaction ID. Please try again.');setSubmitting(false);return;}if(check?.duplicate){setError('This Transaction ID already submitted');setSubmitting(false);return;}setSubmitStage('processing');const {data,error}=await supabase.functions.invoke('deposit-player-api',{body:{action:'create',method_code:selected.code,amount:numericAmount,payment_reference:normalizedReference,sender_account:null,accept_bonus:acceptBonus,idempotency_key:crypto.randomUUID()}});if(error||data?.error){setError(data?.error??error?.message??'Could not create deposit request. Please try again.');setPaymentOpen(false);setSubmitStage('idle');setSubmitting(false);return;}setSubmittedTransactionId(String(data?.transaction_id||''));setSubmitStage('success');if(userIdRef.current)markTransactionsCacheStale(userIdRef.current);setReference('');await refresh();await wait(3600);router.push('/');};
 const cards:DepositMethod[]=methods.map(m=>{const key=METHOD_BRANDS[m.code.toLowerCase()]?'':m.name.toLowerCase().includes('bkash')?'bkash':m.name.toLowerCase().includes('nagad')?'nagad':m.name.toLowerCase().includes('rocket')?'rocket':m.name.toLowerCase().includes('upay')?'upay':'';const brand=METHOD_BRANDS[m.code.toLowerCase()]??METHOD_BRANDS[key];return {id:m.code,name:m.name,mark:brand?.mark??m.name,logoPath:m.logo_path||brand?.logoPath||'',logoUrl:m.logo_url||undefined,officialUrl:brand?.officialUrl??''};});
 if(loading)return <main className="deposit-page page-enter" data-page-shell="deposit-no-footer"><header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>{t('Deposit')}</h1><span className="deposit-topbar-space"/></header><div className="wallet-page-loading" role="status" aria-live="polite">{t('Loading')}</div></main>;
 return <main className="deposit-page page-enter" data-page-shell="deposit-no-footer">
  <header className="deposit-topbar"><Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link><h1>{t('Deposit')}</h1><span className="deposit-topbar-space"/></header>
  <div className="deposit-content"><section className="deposit-panel">
   <div className="deposit-currency-row"><span>{t('Wallet Balance')}</span><div className="deposit-currency"><span className="currency-symbol">৳</span><strong>{balance===null?<span className="deposit-balance-skeleton" role="status" aria-label="Loading balance"/>:money(balance)}</strong></div></div>
   {methods.length===0?<p className="deposit-state">{t('No deposit methods are currently available. Please check again later.')}</p>:<>
    <div className="deposit-section-label">{t('Select Payment Method')}</div>
    <div className="deposit-method-grid">{cards.map(method=><DepositMethodCard key={method.id} method={method} selected={selectedMethod===method.id} onSelect={chooseMethod}/>)}</div>
    <form onSubmit={e=>{e.preventDefault();void beginPaymentPreparation();}}>
     <div className="deposit-amount-heading"><label htmlFor="deposit-amount">{t('Deposit Amount')} <span>({selected?.min_amount} - {Number(selected?.max_amount).toLocaleString('en-BD')} BDT)</span></label></div>
     <div className={'deposit-amount-field'+(amount&&!validAmount?' invalid':'')}><input id="deposit-amount" type="number" inputMode="decimal" min={selected?.min_amount} max={selected?.max_amount} step="1" value={amount} onChange={e=>setAmount(e.target.value)}/><strong>{acceptBonus&&bonus>0?'Extra +'+money(bonus):'No Bonus'}</strong></div>
     <p className="deposit-amount-help">{amount&&!validAmount?t('Enter an amount within the selected method limits.'):acceptBonus&&bonus>0?t('Bonus is estimated here; final bonus is confirmed by the server.'):t('No bonus selected. Your deposit will use the no-bonus turnover rule.')}</p>
     <div className="deposit-presets"><button type="button" className={!acceptBonus?'no-bonus-preset active':'no-bonus-preset'} aria-pressed={!acceptBonus} onClick={()=>setAcceptBonus(false)}><span className="preset-amount">No Bonus</span></button>{PRESETS.filter(v=>selected&&v>=selected.min_amount&&v<=selected.max_amount).map(v=><button type="button" key={v} className={numericAmount===v&&acceptBonus?'active':''} aria-pressed={numericAmount===v&&acceptBonus} onClick={()=>{setAmount(String(v));setAcceptBonus(!!selected?.bonus_enabled);}}>{selected?.bonus_enabled&&<span className="preset-bonus">+{selected.bonus_percent}%</span>}<span className="preset-amount">{v.toLocaleString('en-BD')}</span></button>)}</div>
     <div className="deposit-bonus-link-row"><button type="button" className="deposit-bonus-link" onClick={()=>setBonusOpen(true)}><span>▣</span> {t('View Bonus Details')}</button></div>
     <button type="submit" className="deposit-submit" disabled={!validAmount}>{t('Deposit')} Via {selected?.name??t('Payment Method')} <span aria-hidden="true">↗</span></button>
    </form>
   </>}
   {error&&<p className="deposit-notice error" role="alert">{error}</p>}{notice&&<p className="deposit-notice" role="status">{notice}</p>}
   <div className="deposit-guidelines"><span className="guideline-alert" aria-hidden="true">!</span><ol><li>{t('Your transfer amount must MATCH the submitted amount.')}</li><li>{t('Each transaction reference can ONLY be used once to avoid duplicates.')}</li><li>{t('Please follow the deposit instructions carefully. Your deposit is credited after Admin verification.')}</li></ol></div>
   <div className="deposit-protection"><span aria-hidden="true">♧</span> {t('7 DAY PROTECTED')}</div>
  </section>
  </div>
  {paymentOpen&&selected&&<div className="deposit-modal-backdrop deposit-fullscreen-backdrop"><section className="deposit-payment-modal deposit-fullscreen-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-payment-title">
   {submitStage==='preparing'?<div className="deposit-preparing-screen" role="status" aria-label="Preparing payment"><svg className="deposit-orbit-loader" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="deposit-orbit-fade-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".28" stop-color="#fff" stop-opacity=".95"/><stop offset=".72" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient><linearGradient id="deposit-orbit-fade-b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".3" stop-color="#fff" stop-opacity=".85"/><stop offset=".7" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient></defs><g className="deposit-orbit-plane deposit-orbit-plane-a"><path className="deposit-orbit-stroke deposit-orbit-stroke-a" d="M12 64 C22 25 78 9 105 38 C126 61 93 91 57 101 C28 109 4 91 12 64Z"/></g><g className="deposit-orbit-plane deposit-orbit-plane-b"><path className="deposit-orbit-stroke deposit-orbit-stroke-b" d="M22 27 C47 7 91 29 101 57 C112 87 79 109 48 92 C18 76 5 48 22 27Z"/></g></svg></div>:submitStage==='success'?<div className="deposit-verify-screen deposit-verified-screen"><svg className="deposit-success-check" viewBox="0 0 72 72" aria-hidden="true"><path d="M12 37 L29 53 L61 18"/></svg><h2>{t('Successfully Verified..')}</h2><p>{t('Your deposit request has been submitted successfully.')}</p>{submittedTransactionId&&<strong className="deposit-success-transaction-id">Transaction ID: {submittedTransactionId}</strong>}</div>:<>
    <header className="deposit-secure-header deposit-reference-header"><div className="deposit-reference-heading"><strong>BDT {numericAmount.toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><span>{language==='bn'?'টাকার পরিমাণ বেশি বা কম দেবেন না।':'Don’t over or under cash out.'}</span></div><div className="deposit-secure-header-actions"><span className="deposit-pay-service">PAY SERVICE</span><div className="deposit-header-controls"><div className="deposit-language-toggle" role="group" aria-label="Language"><button type="button" className={language==='en'?'active':''} aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>EN</button><button type="button" className={language==='bn'?'active':''} aria-pressed={language==='bn'} onClick={()=>setLanguage('bn')}>বাংলা</button></div><button type="button" className="bonus-modal-close" onClick={()=>{setPaymentOpen(false);setSubmitStage('idle');}} aria-label={t('Close')}>×</button></div></div></header>
    <p className="deposit-secure-warning">{language==='bn'?'আপনি পরিমাণ পরিবর্তন করলে (BDT '+numericAmount.toLocaleString('en-BD')+'), আপনার পেমেন্টের ক্রেডিট পাবেন না.':'If you change the amount (BDT '+numericAmount.toLocaleString('en-BD')+"), you won't get the credit."}</p>
    <div className="deposit-secure-method"><span className="deposit-secure-method-logo">{selectedLogo?<img src={selectedLogo} alt={selected.name+' logo'}/>:<b>{selected.name}</b>}</span><strong>{selected.name} Deposit</strong></div>
    <section className="deposit-secure-instructions"><h3>{t('Payment Instructions')}</h3><p>{selected.instructions||'Payment instructions are not configured yet. Please contact support.'}</p><div className="deposit-secure-receiver"><div><small>{language==='bn'?'ওয়ালেট নম্বর':'Wallet No*'}</small><strong>{receiverNumber||t('Receiver number is not configured. Please contact support.')}</strong></div>{receiverNumber&&<button type="button" onClick={()=>void copyReceiver(receiverNumber)} aria-label={t('Copy Number')}>{copiedNumber===receiverNumber?'✓':'▤'} <span>{copiedNumber===receiverNumber?t('Copied'):t('Copy Number')}</span></button>}</div></section>
    <form className="deposit-reference-form" onSubmit={submit}><label className="deposit-extra-field"><span>{language==='bn'?'ট্রানজেকশন আইডি (আবশ্যক)':'Transaction ID (Required)'}</span><input required minLength={6} maxLength={120} pattern="[A-Za-z0-9]{6,120}" autoCapitalize="characters" spellCheck={false} value={reference} onChange={e=>{const raw=e.target.value;const cleaned=raw.replace(/[^A-Za-z0-9]/g,'').toUpperCase();setReferenceInputError(/[^A-Za-z0-9]/.test(raw)?'Only English letters (A-Z) and numbers (0-9) are allowed. Other characters are removed.':'');setReference(cleaned.slice(0,120));setError('');}} placeholder={language==='bn'?'ট্রানজেকশন আইডি লিখুন':'TrxID Required!'}/><small>{t('Use English letters (A–Z) and numbers (0–9) only. Minimum 6 characters; input is automatically converted to UPPERCASE.')}</small>{referenceError&&<small className="deposit-notice error" role="alert">{t(referenceError)}</small>}</label>{error&&<p className="deposit-notice error" role="alert">{t(error)}</p>}<button type="submit" className="deposit-submit" disabled={submitting||!receiverNumber||!validReference}>{submitStage==='processing'?t('Processing'):submitting?t('Processing'):t('Submit Deposit Request')}</button></form>
    <aside className="deposit-reference-note"><strong>{language==='bn'?'সতর্কতা:':'Warning:'}</strong><p>{language==='bn'?'সঠিক Transaction ID প্রদান করুন, অন্যথায় জমা যাচাই ব্যর্থ হতে পারে।':'Transaction ID must be filled in correctly, otherwise the deposit verification may fail!'}</p><small>{selected.instructions||'Please make the payment to the selected payment method and use the same wallet.'}</small></aside>
   </>}
  </section></div>}
  {bonusOpen&&<div className="deposit-modal-backdrop" onClick={()=>setBonusOpen(false)}><section className="deposit-bonus-modal" role="dialog" aria-modal="true" aria-labelledby="deposit-bonus-title" onClick={e=>e.stopPropagation()}><button type="button" className="bonus-modal-close" onClick={()=>setBonusOpen(false)} aria-label="Close">×</button><h2 id="deposit-bonus-title">{t('Bonus Details')}</h2><p className="bonus-preview-tag">CURRENT PAYMENT METHOD</p><div className="bonus-preview-rate">{selected?.bonus_enabled?selected.bonus_percent+'%':'No Bonus'}</div><p>{selected?.bonus_enabled?(acceptBonus?'This deposit has the configured '+selected.bonus_percent+'% bonus selected. Estimated bonus: '+money(bonus)+'. Final bonus is confirmed by the server.':'Bonus is optional. Select 100, 500 or 1,000 in the amount grid to take the configured bonus, or choose No Bonus.'):'No bonus is currently configured for this payment method.'}</p><button type="button" className="bonus-modal-done" onClick={()=>setBonusOpen(false)}>{t('Done')}</button></section></div>}
  
 </main>;
}
