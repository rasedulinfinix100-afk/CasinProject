'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import AdminShell from './AdminShell';
import { supabase } from '../../lib/supabase';
import './AdminUserDashboard.css';

type UserRow = { id:string; game_id:string; phone:string; full_name:string|null; email:string|null; created_at:string; submitted_at:string|null; account_status:string };
type Detail = { profile:any; account_status:string; wallet_balance:number; summary:any; deposits:any[]; withdrawals:any[]; ledger:any[]; adjustments:any[] };
type Permissions = { canEditProfile:boolean; canAdjustWallet:boolean; canManageRoles:boolean };
const money=(v:any)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=(v?:string|null)=>v?new Date(v).toLocaleString('en-BD',{dateStyle:'medium',timeStyle:'short'}):'—';
const errText=(e:any)=>e?.message||'Request failed. Please try again.';
const emptyProfile={full_name:'',email:'',full_address:'',birth_date:''};

export default function AdminUserDashboard(){
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState('all');
 const [page,setPage]=useState(1);
 const [users,setUsers]=useState<UserRow[]>([]);
 const [total,setTotal]=useState(0);
 const [summary,setSummary]=useState<any>(null);
 const [adminUserId,setAdminUserId]=useState('');
 const [permissions,setPermissions]=useState<Permissions>({canEditProfile:false,canAdjustWallet:false,canManageRoles:false});
 const [selected,setSelected]=useState<UserRow|null>(null);
 const [detail,setDetail]=useState<Detail|null>(null);
 const [tab,setTab]=useState<'overview'|'deposits'|'withdrawals'|'ledger'|'audit'>('overview');
 const [loading,setLoading]=useState(true);
 const [detailLoading,setDetailLoading]=useState(false);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [editOpen,setEditOpen]=useState(false);
 const [adjustOpen,setAdjustOpen]=useState(false);
 const [rolesOpen,setRolesOpen]=useState(false);
 const [profile,setProfile]=useState(emptyProfile);
 const [profileReason,setProfileReason]=useState('');
 const [direction,setDirection]=useState<'credit'|'debit'>('credit');
 const [adjustCategory,setAdjustCategory]=useState<'deposit_adjustment'|'withdrawal_adjustment'|'wallet_adjustment'>('wallet_adjustment');
 const [amount,setAmount]=useState('');
 const [adjustReason,setAdjustReason]=useState('');
 const [roles,setRoles]=useState<any[]>([]);
 const [roleReason,setRoleReason]=useState('');

 const invoke=useCallback(async(body:any)=>{
  const {data,error}=await supabase.functions.invoke('admin-user-dashboard',{body});
  if(error)throw error;
  if(data?.error)throw new Error(data.error);
  return data;
 },[]);

 const loadUsers=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const [s,l]=await Promise.all([
    invoke({action:'summary'}),
    invoke({action:'list',query,filter,page,page_size:20})
   ]);
   setSummary(s.summary);setAdminUserId(s.admin_user_id||'');setPermissions(s.permissions||{canEditProfile:false,canAdjustWallet:false,canManageRoles:false});
   setUsers(l.users||[]);setTotal(Number(l.total||0));
  }catch(e){setError(errText(e));}
  finally{setLoading(false);}
 },[invoke,query,filter,page]);

 useEffect(()=>{void loadUsers();},[loadUsers]);

 const loadDetail=useCallback(async(user:UserRow)=>{
  setSelected(user);setDetail(null);setTab('overview');setDetailLoading(true);setError('');
  try{setDetail(await invoke({action:'detail',user_id:user.id}));}
  catch(e){setError(errText(e));}
  finally{setDetailLoading(false);}
 },[invoke]);

 const openEdit=()=>{
  if(!detail)return;
  setProfile({full_name:detail.profile.full_name||'',email:detail.profile.email||'',full_address:detail.profile.full_address||'',birth_date:detail.profile.birth_date||''});
  setProfileReason('');setEditOpen(true);
 };
 const saveProfile=async(e:FormEvent)=>{
  e.preventDefault();if(!selected)return;setSaving(true);setError('');setNotice('');
  try{
   await invoke({action:'profile_update',user_id:selected.id,fields:profile,reason:profileReason});
   setEditOpen(false);setNotice('User profile updated and audit record saved.');await loadDetail(selected);await loadUsers();
  }catch(e){setError(errText(e));}finally{setSaving(false);}
 };
 const saveAdjustment=async(e:FormEvent)=>{
  e.preventDefault();if(!selected)return;setSaving(true);setError('');setNotice('');
  try{
   const idempotency_key=crypto.randomUUID();
   const result=await invoke({action:'wallet_adjustment',user_id:selected.id,direction,category:adjustCategory,amount:Number(amount),reason:adjustReason,idempotency_key});
   setAdjustOpen(false);setAmount('');setAdjustReason('');
   setNotice(`Wallet ${direction} completed. New balance: ${money(result.balance_after)}`);
   await loadDetail(selected);await loadUsers();
  }catch(e){setError(errText(e));}finally{setSaving(false);}
 };
 const loadRoles=async()=>{
  try{const r=await invoke({action:'roles_list'});setRoles(r.roles||[]);setRolesOpen(true);}
  catch(e){setError(errText(e));}
 };
 const setUserRole=async(user:UserRow,granted:boolean)=>{
  const reason=roleReason.trim();if(reason.length<3){setError('Role change reason is required.');return;}
  setSaving(true);setError('');
  try{await invoke({action:'role_set',user_id:user.id,granted,reason});setNotice(granted?'User Manager permission granted.':'User Manager permission revoked.');setRoleReason('');await loadRoles();}
  catch(e){setError(errText(e));}finally{setSaving(false);}
 };

 const pages=Math.max(1,Math.ceil(total/20));
 const selectedRole=useMemo(()=>roles.find(r=>r.user_id===selected?.id),[roles,selected]);
 const stats=[
  ['Total Users',summary?.total_users??'—','All registered accounts'],
  ['New Users',summary?.new_users_30d??'—','Last 30 days'],
  ['Existing Users',summary?.existing_users??'—','Older than 30 days'],
  ['Pending Deposits',summary?summary.pending_deposit_count+' · '+money(summary.pending_deposit_amount):'—','Waiting for review'],
  ['Pending Withdrawals',summary?summary.pending_withdrawal_count+' · '+money(summary.pending_withdrawal_amount):'—','Waiting for review'],
  ['Lifetime Deposit',summary?money(summary.lifetime_deposit):'—','Approved deposits'],
  ['Lifetime Withdrawal',summary?money(summary.lifetime_withdrawal):'—','Paid out withdrawals'],
 ];
 return <AdminShell title="User Dashboard" subtitle="Search users, inspect account activity and manage authorized user operations." requireUserManagement>
  <div className="user-live-banner"><span>LIVE CENTRAL USER SYSTEM</span><p>Authenticated admin access · Role-checked server API · BDT</p></div>
  {error&&<div className="user-alert error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
  {notice&&<div className="user-alert success" role="status">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
  <section className="user-stats-grid">{stats.map(([label,value,caption])=><article className="user-stat" key={label}><small>{label}</small><b>{value}</b><span>{caption}</span></article>)}</section>
  <section className="user-search-panel">
   <div className="user-search-title"><div><span className="admin-eyebrow">USER MANAGEMENT</span><h2>All Users <small>{total.toLocaleString('en-BD')}</small></h2></div><button className="user-secondary-btn" onClick={()=>void loadUsers()}>Refresh</button></div>
   <label htmlFor="admin-user-search">Search by Game ID, mobile number or name</label>
   <form className="user-search-box" onSubmit={e=>{e.preventDefault();setPage(1);void loadUsers();}}>
    <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
    <input id="admin-user-search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="e.g. GiD123456789 or 01XXXXXXXXX" autoComplete="off"/>
    {query&&<button type="button" onClick={()=>{setQuery('');setPage(1);}}>×</button>}
    <button className="user-search-submit" type="submit">Search</button>
   </form>
   <div className="user-filter-row">{[['all','All Users'],['new','New Users'],['existing','Existing Users']].map(([value,label])=><button key={value} className={filter===value?'active':''} onClick={()=>{setFilter(value);setPage(1);}}>{label}</button>)}</div>
  </section>
  <section className="admin-user-table-card">
   <div className="admin-user-table-head"><div><h3>User Directory</h3><p>Newest accounts first · 20 users per page</p></div><span className="user-live-tag">LIVE DATA</span></div>
   <div className="admin-user-table-scroll"><table className="admin-user-table"><thead><tr><th>USER / GAME ID</th><th>MOBILE NUMBER</th><th>JOINED</th><th>STATUS</th><th>DETAILS</th></tr></thead><tbody>
    {loading?<tr><td colSpan={5}><div className="user-empty-state">Loading users…</div></td></tr>:users.length===0?<tr><td colSpan={5}><div className="user-empty-state"><b>No users found</b><small>Try another Game ID or mobile number.</small></div></td></tr>:users.map(u=><tr key={u.id} className={selected?.id===u.id?'selected':''}><td><b>{u.full_name||'Unnamed User'}</b><small>{u.game_id}</small></td><td>{u.phone}</td><td>{date(u.created_at)}</td><td><span className={'user-status '+u.account_status}>{u.account_status}</span></td><td><button className="user-open-btn" onClick={()=>void loadDetail(u)}>View</button></td></tr>)}
   </tbody></table></div>
   <div className="user-pagination"><span>Showing {total?((page-1)*20+1):0}–{Math.min(page*20,total)} of {total}</span><div><button disabled={page<=1||loading} onClick={()=>setPage(v=>v-1)}>Previous</button><b>{page} / {pages}</b><button disabled={page>=pages||loading} onClick={()=>setPage(v=>v+1)}>Next</button></div></div>
  </section>

  <section className="admin-user-detail-placeholder">
   <div className="user-detail-title"><div><span className="admin-eyebrow">ACCOUNT INSPECTION</span><h3>{detail?.profile?.full_name||selected?.full_name||'User Details'}</h3><p>{selected?selected.game_id+' · '+selected.phone:'Select a user from the directory to view full details.'}</p></div>
    {selected&&<button className="user-secondary-btn" onClick={()=>void loadDetail(selected)} disabled={detailLoading}>Refresh details</button>}
   </div>
   {detailLoading?<div className="user-empty-state">Loading account details…</div>:!detail?<div className="user-empty-state">No user selected.</div>:<>
    <div className="user-detail-tabs">{[['overview','Overview'],['deposits','Deposits'],['withdrawals','Withdrawals'],['ledger','Wallet Ledger'],['audit','Adjustments / Audit']].map(([v,l])=><button key={v} className={tab===v?'active':''} onClick={()=>setTab(v as any)}>{l}</button>)}</div>
    {tab==='overview'&&<>
     <div className="user-detail-grid">{[
      ['Game ID',detail.profile.game_id],['Mobile Number',detail.profile.phone],['Full Name',detail.profile.full_name],['Email Address',detail.profile.email],['Full Address',detail.profile.full_address],['Birth Date',detail.profile.birth_date],['Submitted At',date(detail.profile.submitted_at)],['Account Status',detail.account_status],['Lifetime Deposit',money(detail.summary.lifetime_deposit)],['Lifetime Withdrawal',money(detail.summary.lifetime_withdrawal)],['Pending Deposit',detail.summary.pending_deposit_count+' · '+money(detail.summary.pending_deposit_amount)],['Pending Withdrawal',detail.summary.pending_withdrawal_count+' · '+money(detail.summary.pending_withdrawal_amount)],['Wallet Balance',money(detail.wallet_balance)]
     ].map(([label,value])=><div className="user-detail-field" key={label}><small>{label}</small><b>{value||'—'}</b></div>)}</div>
     <div className="user-admin-actions">
      {permissions.canEditProfile&&selected?.id!==adminUserId&&<button onClick={openEdit}>Edit Profile</button>}
      {permissions.canAdjustWallet&&selected?.id!==adminUserId&&<button onClick={()=>{setDirection('credit');setAdjustOpen(true);}}>Wallet Credit / Debit</button>}
      {permissions.canManageRoles&&<button onClick={()=>void loadRoles()}>Role Management</button>}
     </div>
    </>}
    {tab==='deposits'&&<HistoryTable rows={detail.deposits} columns={['transaction_code','method_name_snapshot','amount','status','created_at']} />}
    {tab==='withdrawals'&&<HistoryTable rows={detail.withdrawals} columns={['transaction_code','payout_method','amount','status','created_at']} />}
    {tab==='ledger'&&<HistoryTable rows={detail.ledger} columns={['entry_type','amount','balance_after','description','created_at']} />}
    {tab==='audit'&&<HistoryTable rows={detail.adjustments} columns={['action','category','reason','reference_id','created_at']} />}
   </>}
  </section>

  {editOpen&&detail&&<div className="user-modal-backdrop"><form className="user-modal" onSubmit={saveProfile}><h3>Edit User Profile</h3><p>Core identity fields (Auth UID, Game ID, Mobile Number) are locked.</p>
   <label>Full Name<input value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})} maxLength={120}/></label>
   <label>Email<input type="email" value={profile.email} onChange={e=>setProfile({...profile,email:e.target.value})} maxLength={254}/></label>
   <label>Full Address<textarea value={profile.full_address} onChange={e=>setProfile({...profile,full_address:e.target.value})} maxLength={500}/></label>
   <label>Birth Date<input type="date" value={profile.birth_date} onChange={e=>setProfile({...profile,birth_date:e.target.value})}/></label>
   <label>Reason for correction<input required minLength={3} maxLength={500} value={profileReason} onChange={e=>setProfileReason(e.target.value)} placeholder="Why is this profile being corrected?"/></label>
   <div className="user-modal-actions"><button disabled={saving} type="submit">{saving?'Saving…':'Save Changes'}</button><button type="button" disabled={saving} onClick={()=>setEditOpen(false)}>Cancel</button></div>
  </form></div>}

  {adjustOpen&&selected&&<div className="user-modal-backdrop"><form className="user-modal" onSubmit={saveAdjustment}><h3>Wallet Adjustment</h3><p>Current balance: <b>{money(detail?.wallet_balance)}</b>. This creates an immutable ledger entry.</p>
   <label>Adjustment Category<select value={adjustCategory} onChange={e=>setAdjustCategory(e.target.value as any)}><option value="deposit_adjustment">Deposit Adjustment</option><option value="withdrawal_adjustment">Withdrawal Adjustment</option><option value="wallet_adjustment">General Wallet Adjustment</option></select></label>
   <label>Adjustment Type<select value={direction} onChange={e=>setDirection(e.target.value as any)}><option value="credit">Credit (+)</option><option value="debit">Debit (−)</option></select></label>
   <label>Amount (BDT)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
   <label>Reason<input required minLength={3} maxLength={500} value={adjustReason} onChange={e=>setAdjustReason(e.target.value)} placeholder="Required audit reason"/></label>
   <p className="user-warning">Confirm only after checking the selected account and amount. Debit cannot exceed the current wallet balance.</p>
   <div className="user-modal-actions"><button disabled={saving} type="submit">{saving?'Processing…':'Confirm Adjustment'}</button><button type="button" disabled={saving} onClick={()=>setAdjustOpen(false)}>Cancel</button></div>
  </form></div>}

  {rolesOpen&&<div className="user-modal-backdrop"><section className="user-modal user-roles-modal"><h3>User Manager Roles</h3><p>Main Admin can grant/revoke the limited User Manager role. It cannot perform financial adjustments or assign Main Admin.</p>
   <div className="user-role-list">{roles.filter(r=>r.role==='user_manager').length===0?<p>No User Manager roles assigned.</p>:roles.filter(r=>r.role==='user_manager').map(r=><div key={r.user_id}><span><b>{r.game_id}</b><small>{r.full_name||r.phone} · {r.role}</small></span><button disabled={saving} onClick={()=>{const target=users.find(u=>u.id===r.user_id)||({id:r.user_id} as UserRow);void setUserRole(target,false);}}>Revoke</button></div>)}</div>
   {selected&&permissions.canManageRoles&&selected.id!==adminUserId&&<div className="user-grant-role"><span><b>Selected: {selected.game_id}</b><small>{selected.full_name||selected.phone}</small></span><button disabled={saving||roles.some(r=>r.user_id===selected.id&&r.is_active)} onClick={()=>void setUserRole(selected,true)}>Grant User Manager</button></div>}
   <label>Reason for role change<input value={roleReason} onChange={e=>setRoleReason(e.target.value)} placeholder="Required reason"/></label>
   <p className="user-role-hint">Only the limited User Manager role can be assigned here. Main Admin and financial roles are managed separately and cannot be granted from this screen.</p>
   <div className="user-modal-actions"><button type="button" onClick={()=>setRolesOpen(false)}>Close</button></div>
  </section></div>}
 </AdminShell>;
}

function HistoryTable({rows,columns}:{rows:any[];columns:string[]}){
 return <div className="admin-user-table-scroll"><table className="admin-user-table"><thead><tr>{columns.map(c=><th key={c}>{c.replaceAll('_',' ').toUpperCase()}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={r.id||i}>{columns.map(c=><td key={c}>{c==='amount'||c==='balance_after'?money(r[c]):c.endsWith('_at')?date(r[c]):String(r[c]??'—')}</td>)}</tr>):<tr><td colSpan={columns.length}><div className="user-empty-state">No records found.</div></td></tr>}</tbody></table></div>;
}
