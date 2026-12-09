'use client';
import { useCallback,useEffect,useState } from 'react';
import { supabase } from '../../lib/supabase';
import './AdminReferralControl.css';

type Settings={signup_enabled:boolean;signup_amount:number;signup_min_deposit:number;minimum_transfer_amount:number;deposit_enabled:boolean;deposit_per_100:number;withdrawal_enabled:boolean;withdrawal_per_100:number};
type AdminData={settings:Settings;summary:Record<string,number>;commissions:Array<Record<string,any>>;referrals:Array<Record<string,any>>;transfers:Array<Record<string,any>>;referral_links:Array<Record<string,any>>};
const money=(v:number)=>`৳${Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export default function AdminReferralControl(){
 const [data,setData]=useState<AdminData|null>(null);
 const [settings,setSettings]=useState<Settings>({signup_enabled:false,signup_amount:0,signup_min_deposit:0,minimum_transfer_amount:1,deposit_enabled:false,deposit_per_100:0,withdrawal_enabled:false,withdrawal_per_100:0});
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const [reason,setReason]=useState('');const [busyUser,setBusyUser]=useState('');
 const load=useCallback(async()=>{setLoading(true);setError('');const {data:result,error:requestError}=await supabase.functions.invoke('referral-system',{body:{action:'admin_data'}});
  if(requestError){setError(requestError.message||'Unable to load Referral report.');setLoading(false);return;}
  const value=result as AdminData;setData(value);setSettings(value.settings);setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 async function save(e:React.FormEvent){e.preventDefault();setSaving(true);setNotice('');setError('');
  const {error:saveError}=await supabase.functions.invoke('referral-system',{body:{action:'admin_save',...settings}});
  if(saveError){setError(saveError.message||'Unable to save Referral settings.');setSaving(false);return;}
  setNotice('Referral settings saved.');setSaving(false);await load();
 }
 async function setLink(userId:string,active:boolean){const why=active?'Admin review completed and referral link restored.':reason.trim();
  if(why.length<5){setError('Enter a block/unblock reason of at least 5 characters.');return;}
  setBusyUser(userId);setError('');setNotice('');
  const {error:actionError}=await supabase.functions.invoke('referral-system',{body:{action:'admin_link_status',referrer_user_id:userId,is_active:active,reason:why}});
  if(actionError){setError(actionError.message||'Unable to update referral link.');setBusyUser('');return;}
  setNotice(active?'Referral link unblocked.':'Referral link blocked.');setReason('');setBusyUser('');await load();
 }
 if(loading)return <div className="ref-admin-loading">Loading Referral Control…</div>;
 if(error&&!data)return <div className="ref-admin-error">{error}<button type="button" onClick={()=>void load()}>Retry</button></div>;
 if(!data)return null;
 return <div className="ref-admin">
  <div className="ref-admin-intro"><div><h2>Referral Overview</h2><p>Commission activity and transfer turnover in BDT.</p></div><button type="button" onClick={()=>void load()}>Refresh</button></div>
  <div className="ref-admin-stats">
   <article><span>Total Referred Accounts</span><b>{Number(data.summary.total_referrals||0).toLocaleString('en-BD')}</b></article>
   <article><span>Signup Commission</span><b>{money(data.summary.signup_commission_total)}</b></article>
   <article><span>Deposit Commission</span><b>{money(data.summary.deposit_commission_total)}</b></article>
   <article><span>Withdrawal Commission</span><b>{money(data.summary.withdrawal_commission_total)}</b></article>
   <article><span>Locked Turnover</span><b>{money(data.summary.outstanding_referral_turnover)}</b></article>
  </div>
  <form className="ref-admin-settings" onSubmit={save}>
   <div className="ref-admin-section-head"><div><h2>Referral Rules & Commission Settings</h2><p>All values are enforced by the database, not the browser.</p></div></div>
   <div className="ref-admin-setting-row"><label><input type="checkbox" checked={settings.signup_enabled} onChange={e=>setSettings(s=>({...s,signup_enabled:e.target.checked}))}/> Signup commission</label><div><span>Fixed bonus (BDT)</span><input type="number" min="0" step="0.01" value={settings.signup_amount} onChange={e=>setSettings(s=>({...s,signup_amount:Number(e.target.value)}))}/></div></div>
   <div className="ref-admin-setting-row"><label>Minimum successful deposit for signup bonus</label><div><span>BDT</span><input type="number" min="0" step="0.01" value={settings.signup_min_deposit} onChange={e=>setSettings(s=>({...s,signup_min_deposit:Number(e.target.value)}))}/></div></div>
   <div className="ref-admin-setting-row"><label>Minimum Referral Balance transfer</label><div><span>BDT</span><input type="number" min="0.01" step="0.01" value={settings.minimum_transfer_amount} onChange={e=>setSettings(s=>({...s,minimum_transfer_amount:Number(e.target.value)}))}/></div></div>
   <div className="ref-admin-setting-row"><label><input type="checkbox" checked={settings.deposit_enabled} onChange={e=>setSettings(s=>({...s,deposit_enabled:e.target.checked}))}/> Deposit commission</label><div><span>Per ৳100 deposit</span><input type="number" min="0" step="0.01" value={settings.deposit_per_100} onChange={e=>setSettings(s=>({...s,deposit_per_100:Number(e.target.value)}))}/></div></div>
   <div className="ref-admin-setting-row"><label><input type="checkbox" checked={settings.withdrawal_enabled} onChange={e=>setSettings(s=>({...s,withdrawal_enabled:e.target.checked}))}/> Withdrawal commission</label><div><span>Per ৳100 paid out</span><input type="number" min="0" step="0.01" value={settings.withdrawal_per_100} onChange={e=>setSettings(s=>({...s,withdrawal_per_100:Number(e.target.value)}))}/></div></div>
   <p className="ref-admin-note">Signup bonus is credited only after one successful approved deposit meets the minimum. Deposit/withdrawal commissions remain proportional to each ৳100 and rounded to 2 decimal places. Every Referral transfer creates its own 1× turnover requirement.</p>
   <div className="ref-admin-save-row">{notice&&<span className="ref-admin-success" role="status">{notice}</span>}{error&&<span className="ref-admin-error-text" role="alert">{error}</span>}<button type="submit" disabled={saving}>{saving?'Saving…':'Save Settings'}</button></div>
  </form>
  <section className="ref-admin-table-panel"><h2>Referral Link Security & Controls</h2><p>Block suspicious referral links with a reason, or restore them after review.</p>
   <div className="ref-admin-setting-row"><label>Admin review reason</label><div><input type="text" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Enter reason (minimum 5 characters)" style={{width:230}}/></div></div>
   <div className="ref-admin-table-wrap"><table><thead><tr><th>Referrer Game ID</th><th>Link Status</th><th>Reason</th><th>Action</th></tr></thead><tbody>{data.referral_links.map((x,i)=><tr key={x.referrer_user_id+'-'+i}><td>{x.referrer_game_id}</td><td>{x.is_active===false?'Blocked':'Active'}</td><td>{x.blocked_reason||'—'}</td><td><button type="button" disabled={!!busyUser} onClick={()=>void setLink(x.referrer_user_id,x.is_active===false)}>{busyUser===x.referrer_user_id?'Saving…':x.is_active===false?'Unblock':'Block'}</button></td></tr>)}</tbody></table></div>
  </section>
  <section className="ref-admin-table-panel"><h2>Commission Ledger</h2>{data.commissions.length===0?<p>No commission events yet.</p>:<div className="ref-admin-table-wrap"><table><thead><tr><th>Type</th><th>Referrer</th><th>Referred</th><th>Source</th><th>Eligible Amount</th><th>Rate / ৳100</th><th>Commission</th><th>Date</th></tr></thead><tbody>{data.commissions.map((x,i)=><tr key={x.source_reference+'-'+i}><td>{x.event_type}</td><td>{x.referrer_game_id}</td><td>{x.referred_game_id}</td><td>{x.source_reference}</td><td>{money(x.qualifying_amount)}</td><td>{money(x.rate_per_100)}</td><td>{money(x.commission_amount)}</td><td>{new Date(x.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</section>
  <section className="ref-admin-table-panel"><h2>Referral Registrations</h2>{data.referrals.length===0?<p>No referred accounts yet.</p>:<div className="ref-admin-table-wrap"><table><thead><tr><th>Referrer Game ID</th><th>New User Game ID</th><th>Signup Bonus</th><th>Link</th><th>Attributed</th></tr></thead><tbody>{data.referrals.map((x,i)=><tr key={x.referred_game_id+'-'+i}><td>{x.referrer_game_id}</td><td>{x.referred_game_id}</td><td>{x.signup_bonus_status||'—'}</td><td>{x.referral_is_active===false?'Blocked':'Active'}</td><td>{new Date(x.attributed_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</section>
  <section className="ref-admin-table-panel"><h2>Referral Transfers & Turnover</h2>{data.transfers.length===0?<p>No transfers yet.</p>:<div className="ref-admin-table-wrap"><table><thead><tr><th>Game ID</th><th>Transfer</th><th>Main Balance After</th><th>Turnover</th><th>Completed</th><th>Remaining</th><th>Status</th><th>Created</th></tr></thead><tbody>{data.transfers.map((x,i)=><tr key={x.game_id+'-'+i}><td>{x.game_id}</td><td>{money(x.amount)}</td><td>{money(x.main_balance_after)}</td><td>{money(x.required_amount)}</td><td>{money(x.completed_amount)}</td><td>{money(x.remaining_amount)}</td><td>{x.turnover_status}</td><td>{new Date(x.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>}</section>
 </div>;
}
