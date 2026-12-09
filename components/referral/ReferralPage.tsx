'use client';
import { useCallback,useEffect,useRef,useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import './ReferralPage.css';

type ReferralData={
 referral_code:string;referral_link:string;referral_active:boolean;blocked_reason:string|null;
 referred_count:number;bonus_eligible_count:number;referred_users:Array<{game_id_masked:string;bonus_status:string;created_at:string}>;
 commission_balance:number;minimum_transfer_amount:number;minimum_qualifying_deposit:number;
 earned_by_type:Record<string,number>;
 recent_commissions:Array<{event_type:string;source_reference:string;qualifying_amount:number;rate_per_100:number;commission_amount:number;created_at:string}>;
 turnovers:Array<{transfer_id:string;required:number;completed:number;remaining:number;status:string;created_at:string}>;
 rates:{signup:{enabled:boolean;amount:number};deposit:{enabled:boolean;per_100:number};withdrawal:{enabled:boolean;per_100:number}};
};
const money=(v:number)=>`৳${Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export default function ReferralPage(){
 const router=useRouter();const [data,setData]=useState<ReferralData|null>(null);const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');const [amount,setAmount]=useState('');const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');
 const [userId,setUserId]=useState('');const [transferKey,setTransferKey]=useState('');const transferLock=useRef(false);
 const load=useCallback(async()=>{
  setLoading(true);setError('');const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!sessionData.session){router.replace('/User/Account/login/');return;}
  const uid=sessionData.session.user.id;setUserId(uid);
  try{const pending=sessionStorage.getItem('casino:referral-transfer-pending:'+uid);if(pending){const p=JSON.parse(pending);if(typeof p?.key==='string'&&typeof p?.amount==='number'){setTransferKey(p.key);setAmount(String(p.amount));}}}catch{}
  const {data:result,error:requestError}=await supabase.functions.invoke('referral-system',{body:{action:'player_data'}});
  if(requestError){setError(requestError.message||'Unable to load Referral details.');setLoading(false);return;}
  setData(result as ReferralData);setLoading(false);
 },[router]);
 useEffect(()=>{void load();},[load]);
 async function copyLink(){if(!data?.referral_link)return;try{await navigator.clipboard.writeText(data.referral_link);setNotice('Referral link copied.');}catch{setNotice('Unable to copy automatically. Select and copy the link.');}}
 async function shareLink(){if(!data?.referral_link)return;try{if(navigator.share)await navigator.share({title:'Join me',url:data.referral_link});else await copyLink();}catch{}}
 async function transfer(){
  const value=Number(amount);
  if(!Number.isFinite(value)||value<=0||!Number.isInteger(value*100)){setNotice('Enter a valid amount up to 2 decimal places.');return;}
  if(!data||value<data.minimum_transfer_amount){setNotice(`Minimum transfer is ${money(data?.minimum_transfer_amount||0)}.`);return;}
  if(!transferKey&&value>data.commission_balance){setNotice('Insufficient Referral Commission Balance.');return;}
  if(transferLock.current)return;transferLock.current=true;setBusy(true);setNotice('');
  const key=transferKey||crypto.randomUUID();setTransferKey(key);
  try{if(userId)sessionStorage.setItem('casino:referral-transfer-pending:'+userId,JSON.stringify({key,amount:value}));}catch{}
  const {data:result,error:requestError}=await supabase.functions.invoke('referral-system',{body:{action:'transfer',amount:value,idempotency_key:key}});
  if(requestError){setNotice(requestError.message||'Transfer failed. Retry the same transfer to safely confirm its status.');setBusy(false);transferLock.current=false;return;}
  try{if(userId)sessionStorage.removeItem('casino:referral-transfer-pending:'+userId);}catch{}
  setTransferKey('');setNotice(`Transfer successful: ${money(Number(result.amount))}. Main Balance: ${money(Number(result.main_balance))}. 1× turnover is now required.`);
  setAmount('');setBusy(false);transferLock.current=false;await load();
 }
 if(loading)return <main className="referral-page"><div className="referral-loading">Loading</div></main>;
 if(error)return <main className="referral-page"><header className="referral-header"><button onClick={()=>router.back()} type="button">‹</button><h1>Referral</h1></header><p className="referral-error">{error}</p><button className="referral-primary" onClick={()=>void load()} type="button">Retry</button></main>;
 if(!data)return null;
 return <main className="referral-page">
  <header className="referral-header"><button onClick={()=>router.back()} type="button" aria-label="Go back">‹</button><div><h1>Referral</h1><p>Invite friends and earn commission</p></div></header>
  {!data.referral_active&&<section className="referral-blocked"><b>Referral Link Blocked</b><span>{data.blocked_reason||'Your referral link is temporarily blocked. Please contact Admin for review.'}</span></section>}
  <section className="referral-balance-card"><span>Referral Commission Balance</span><strong>{money(data.commission_balance)}</strong><small>Separate from your Main Wallet</small></section>
  <section className="referral-panel"><div className="referral-section-title"><h2>Your Referral Link</h2><span>{data.referred_count} referred</span></div>
   <div className="referral-link-field"><span>{data.referral_link}</span><button type="button" disabled={!data.referral_active} onClick={()=>void copyLink()}>Copy</button><button type="button" disabled={!data.referral_active} onClick={()=>void shareLink()}>Share</button></div>
   <p className="referral-muted">Bonus-eligible referrals: {data.bonus_eligible_count}. Signup bonus requires one successful approved deposit of at least {money(data.minimum_qualifying_deposit)}.</p>
  </section>
  <section className="referral-panel"><h2>Total Commission Earned</h2>
   <div className="referral-rate-row"><span>Signup</span><b>{money(data.earned_by_type.signup||0)}</b></div>
   <div className="referral-rate-row"><span>Deposit</span><b>{money(data.earned_by_type.deposit||0)}</b></div>
   <div className="referral-rate-row"><span>Withdrawal</span><b>{money(data.earned_by_type.withdrawal||0)}</b></div>
  </section>
  <section className="referral-panel"><h2>Commission Rates</h2>
   <div className="referral-rate-row"><span>Successful Signup</span><b>{data.rates.signup.enabled?money(data.rates.signup.amount):'Disabled'}</b></div>
   <div className="referral-rate-row"><span>Successful Deposit / ৳100</span><b>{data.rates.deposit.enabled?money(data.rates.deposit.per_100):'Disabled'}</b></div>
   <div className="referral-rate-row"><span>Paid-out Withdrawal / ৳100</span><b>{data.rates.withdrawal.enabled?money(data.rates.withdrawal.per_100):'Disabled'}</b></div>
   <p className="referral-muted">Deposit and withdrawal commissions are proportional and rounded to 2 decimal places (BDT).</p>
  </section>
  <section className="referral-panel"><h2>Transfer to Main Balance</h2>
   <p className="referral-muted">Minimum transfer: <b>{money(data.minimum_transfer_amount)}</b></p>
   <div className="referral-transfer-row"><input type="number" min={data.minimum_transfer_amount} step="0.01" value={amount} disabled={busy||!!transferKey} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount (BDT)"/><button className="referral-primary" type="button" disabled={busy||!amount||Number(amount)<data.minimum_transfer_amount||(!transferKey&&Number(amount)>data.commission_balance)} onClick={()=>void transfer()}>{busy?'Processing…':transferKey?'Retry Transfer':'Transfer Now'}</button></div>
   <p className="referral-warning">Each transfer creates its own 1× turnover requirement. Only net losing bets count. Until trusted game settlement integration is available, turnover remains locked.</p>
   {notice&&<p className="referral-notice" role="status">{notice}</p>}
  </section>
  <section className="referral-panel"><h2>Your Referred Accounts</h2><p className="referral-muted">Game IDs are partially hidden for privacy.</p>
   {data.referred_users.length===0?<p className="referral-muted">No referred accounts yet.</p>:data.referred_users.map((item,i)=><div className="referral-history-row" key={item.game_id_masked+'-'+i}><div><b>{item.game_id_masked}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className="referral-lock">{item.bonus_status==='credited'?'Bonus credited':item.bonus_status==='pending'?'Deposit required':item.bonus_status==='ineligible_device'?'Device already used':'Not eligible'}</span></div>)}
  </section>
  <section className="referral-panel"><h2>Recent Commission</h2>
   {data.recent_commissions.length===0?<p className="referral-muted">No commission earned yet.</p>:data.recent_commissions.map((item,i)=><div className="referral-history-row" key={item.source_reference+'-'+i}><div><b>{item.event_type==='signup'?'Signup':item.event_type==='deposit'?'Deposit':'Withdrawal'}</b><small>{item.source_reference} · {new Date(item.created_at).toLocaleString()}</small></div><strong>+{money(item.commission_amount)}</strong></div>)}
  </section>
  <section className="referral-panel"><h2>Transfer Turnover</h2>
   {data.turnovers.length===0?<p className="referral-muted">No referral transfers yet.</p>:data.turnovers.map(item=><div className="referral-history-row" key={item.transfer_id}><div><b>{money(item.required)} required</b><small>{money(item.completed)} completed · {money(item.remaining)} remaining</small></div><span className="referral-lock">{item.status==='completed'?'Completed':'Locked'}</span></div>)}
  </section>
 </main>;
}
