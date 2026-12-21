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
type Tab='Overview'|'Rewards'|'Earnings'|'Records'|'Invited List';
const tabs:Tab[]=['Overview','Rewards','Earnings','Records','Invited List'];
const money=(v:number)=>`৳${Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const dateKey=(v:string)=>{const d=new Date(v);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export default function ReferralPage(){
 const router=useRouter();const [data,setData]=useState<ReferralData|null>(null);const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');const [amount,setAmount]=useState('');const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');
 const [userId,setUserId]=useState('');const [transferKey,setTransferKey]=useState('');const transferLock=useRef(false);
 const [tab,setTab]=useState<Tab>('Overview');const [recordFilter,setRecordFilter]=useState('All');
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
 async function copyLink(){if(!data?.referral_link)return;try{await navigator.clipboard.writeText(`https://rrgd888.2bd.net/User/Account/signup/?ref=${encodeURIComponent(data.referral_code)}`);setNotice('Referral link copied.');}catch{setNotice('Unable to copy automatically. Select and copy the link.');}}
 async function shareLink(){if(!data?.referral_link)return;try{const link=`https://rrgd888.2bd.net/User/Account/signup/?ref=${encodeURIComponent(data.referral_code)}`;if(navigator.share)await navigator.share({title:'Join me',url:link});else await copyLink();}catch{}}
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
 if(loading)return <main className="referral-page"><div className="referral-loading">Loading invite details…</div></main>;
 if(error)return <main className="referral-page"><header className="invite-topbar"><button onClick={()=>router.back()} type="button" aria-label="Go back">‹</button><b>Invite Friends</b></header><p className="referral-error">{error}</p><button className="invite-action" onClick={()=>void load()} type="button">Retry</button></main>;
 if(!data)return null;
 const inviteLink= data.referral_code ? `https://rrgd888.2bd.net/User/Account/signup/?ref=${encodeURIComponent(data.referral_code)}` : data.referral_link;\n const today=dateKey(new Date().toISOString());
 const yesterday=dateKey(new Date(Date.now()-86400000).toISOString());
 const todayIncome=data.recent_commissions.filter(x=>dateKey(x.created_at)===today).reduce((s,x)=>s+Number(x.commission_amount||0),0);
 const yesterdayIncome=data.recent_commissions.filter(x=>dateKey(x.created_at)===yesterday).reduce((s,x)=>s+Number(x.commission_amount||0),0);
 const totalEarned=Object.values(data.earned_by_type||{}).reduce((s,x)=>s+Number(x||0),0);
 const visibleRecords=data.recent_commissions.filter(x=>recordFilter==='All'||x.event_type.toLowerCase()===recordFilter.toLowerCase());
 return <main className="referral-page invite-page">
  <header className="invite-topbar"><button onClick={()=>router.back()} type="button" aria-label="Go back">‹</button><b>Invite Friends</b><button className="invite-share-top" type="button" onClick={()=>void shareLink()} aria-label="Share referral link">↗</button></header>
  <nav className="invite-tabs" aria-label="Invite sections">{tabs.map(item=><button key={item} type="button" className={tab===item?'active':''} onClick={()=>setTab(item)}>{item}</button>)}</nav>
  {!data.referral_active&&<section className="invite-blocked"><b>Referral Link Blocked</b><span>{data.blocked_reason||'Your referral link is temporarily blocked. Please contact Admin for review.'}</span></section>}
  {tab==='Overview'&&<>
   <section className="invite-leaderboard">
    <h2>Leaderboard</h2><div className="invite-reward-highlight"><b>Who received the rewards</b>
     {data.referred_users.length===0?<span className="invite-empty-inline">No referred accounts yet.</span>:data.referred_users.slice(0,4).map((item,i)=><div className="invite-winner" key={item.game_id_masked+'-'+i}><span>{item.game_id_masked}</span><b>{item.bonus_status==='credited'?'Received':item.bonus_status==='pending'?'Pending':'Not eligible'}</b><strong>{item.bonus_status==='credited'?'✓':'—'}</strong></div>)}
    </div>
    <div className="invite-stat-grid"><div><small>Today's Income</small><b>{money(todayIncome)}</b></div><div><small>Yesterday's Income</small><b>{money(yesterdayIncome)}</b></div><div><small>Registers</small><b>{data.referred_count}</b></div><div><small>Valid Referral</small><b>{data.bonus_eligible_count}</b></div></div>
   </section>
   <section className="invite-share-card"><div><b>Share with your friends</b><p>Invite friends with your referral link</p></div><div className="invite-link-copy"><span>{inviteLink}</span><button type="button" disabled={!data.referral_active} onClick={()=>void copyLink()}>Copy</button></div><div className="invite-share-actions"><button type="button" disabled={!data.referral_active} onClick={()=>void shareLink()}>↗ Share Invite Link</button><button type="button" disabled={!data.referral_active} onClick={()=>void copyLink()}>▣ Copy Link</button></div></section>
   <section className="invite-panel"><div className="invite-panel-title"><h2>Referral Commission Balance</h2><strong>{money(data.commission_balance)}</strong></div><p>Minimum transfer: {money(data.minimum_transfer_amount)}</p><div className="invite-transfer"><input type="number" min={data.minimum_transfer_amount} step="0.01" value={amount} disabled={busy||!!transferKey} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount (BDT)"/><button type="button" disabled={busy||!amount||Number(amount)<data.minimum_transfer_amount||(!transferKey&&Number(amount)>data.commission_balance)} onClick={()=>void transfer()}>{busy?'Processing…':transferKey?'Retry Transfer':'Transfer'}</button></div><small>Each transfer creates its own 1× turnover requirement. Only net losing bets count.</small>{notice&&<p className="invite-notice" role="status">{notice}</p>}</section>
  </>}
  {tab==='Rewards'&&<section className="invite-content"><div className="invite-section-heading"><h2>Rewards</h2><span>Commission opportunities</span></div>
   <div className="invite-reward-list">
    <article className="invite-reward-card"><div className="invite-medal">💎</div><div><b>Successful Signup</b><p>Reward for an eligible referred account</p><strong>{data.rates.signup.enabled?money(data.rates.signup.amount):'Disabled'}</strong></div><em>{data.rates.signup.enabled?'Active':'Off'}</em></article>
    <article className="invite-reward-card"><div className="invite-medal">👑</div><div><b>Successful Deposit</b><p>Commission for each approved deposit · per ৳100</p><strong>{data.rates.deposit.enabled?money(data.rates.deposit.per_100):'Disabled'}</strong></div><em>{data.rates.deposit.enabled?'Active':'Off'}</em></article>
    <article className="invite-reward-card"><div className="invite-medal">🏅</div><div><b>Paid-out Withdrawal</b><p>Commission for each paid withdrawal · per ৳100</p><strong>{data.rates.withdrawal.enabled?money(data.rates.withdrawal.per_100):'Disabled'}</strong></div><em>{data.rates.withdrawal.enabled?'Active':'Off'}</em></article>
   </div><p className="invite-footnote">Signup bonus requires one successful approved deposit of at least {money(data.minimum_qualifying_deposit)}.</p>
  </section>}
  {tab==='Earnings'&&<section className="invite-content"><div className="invite-section-heading"><h2>Earnings</h2><span>Commission summary</span></div><div className="invite-total-card"><small>Total Income</small><strong>{money(totalEarned)}</strong><span>Available balance: {money(data.commission_balance)}</span></div><div className="invite-earnings-list">{[['Invitation Rewards',data.earned_by_type.signup||0],['Deposit Rebates',data.earned_by_type.deposit||0],['Withdrawal Rebates',data.earned_by_type.withdrawal||0]].map(([label,value])=><div className="invite-earning-row" key={String(label)}><span>{label}</span><b>{money(Number(value))}</b></div>)}</div><p className="invite-footnote">Deposit and withdrawal commissions are proportional and rounded to 2 decimal places (BDT).</p></section>}
  {tab==='Records'&&<section className="invite-content"><div className="invite-section-heading"><h2>Records</h2><span>Commission history</span></div><div className="invite-record-toolbar"><select value={recordFilter} onChange={e=>setRecordFilter(e.target.value)}><option>All</option><option>Signup</option><option>Deposit</option><option>Withdrawal</option></select><span>{visibleRecords.length} records</span></div>{visibleRecords.length===0?<div className="invite-no-data"><span>♧</span>No data</div>:visibleRecords.map((item,i)=><div className="invite-record-row" key={item.source_reference+'-'+i}><div><b>{item.event_type==='signup'?'Invitation Reward':item.event_type==='deposit'?'Deposit Rebate':'Withdrawal Rebate'}</b><small>{item.source_reference} · {new Date(item.created_at).toLocaleString()}</small></div><strong>+{money(item.commission_amount)}</strong></div>)}</section>}
  {tab==='Invited List'&&<section className="invite-content"><div className="invite-section-heading"><h2>Invited List</h2><span>{data.referred_count} registered</span></div><div className="invite-invited-summary"><div><b>{data.referred_count}</b><small>Registers</small></div><div><b>{data.bonus_eligible_count}</b><small>Valid Referral</small></div></div>{data.referred_users.length===0?<div className="invite-no-data"><span>♧</span>No data</div>:data.referred_users.map((item,i)=><div className="invite-record-row" key={item.game_id_masked+'-'+i}><div><b>{item.game_id_masked}</b><small>Registration date: {new Date(item.created_at).toLocaleDateString()}</small></div><strong>{item.bonus_status==='credited'?'Bonus credited':item.bonus_status==='pending'?'Deposit required':item.bonus_status==='ineligible_device'?'Device already used':'Not eligible'}</strong></div>)}</section>}
  {data.turnovers.length>0&&tab==='Overview'&&<section className="invite-panel"><h2>Transfer Turnover</h2>{data.turnovers.map(item=><div className="invite-record-row" key={item.transfer_id}><div><b>{money(item.required)} required</b><small>{money(item.completed)} completed · {money(item.remaining)} remaining</small></div><strong>{item.status==='completed'?'Completed':'Locked'}</strong></div>)}</section>}
 </main>;
}
