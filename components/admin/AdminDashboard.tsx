'use client';

import { useCallback,useEffect,useState } from 'react';
import Link from 'next/link';
import AdminShell from './AdminShell';
import AdminMetricCard from './AdminMetricCard';
import { supabase } from '../../lib/supabase';
import './AdminDashboard.css';

const money=(v:any)=>'৳ '+Number(v||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
export default function AdminDashboard(){
 const [summary,setSummary]=useState<any>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{setLoading(true);setError('');try{
  const {data,error}=await supabase.functions.invoke('admin-user-dashboard',{body:{action:'summary'}});
  if(error)throw error;if(data?.error)throw new Error(data.error);setSummary(data.summary);
 }catch(e:any){setError(e?.message||'Dashboard data could not be loaded.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const metrics=[
  {label:'Total Users',value:summary?.total_users?.toLocaleString('en-BD')??'—',caption:'All registered accounts',icon:'users'},
  {label:'New Users',value:summary?.new_users_30d?.toLocaleString('en-BD')??'—',caption:'Last 30 days',icon:'new'},
  {label:'Existing Users',value:summary?.existing_users?.toLocaleString('en-BD')??'—',caption:'Older than 30 days',icon:'users'},
  {label:'Deposit Pending',value:summary?summary.pending_deposit_count+' · '+money(summary.pending_deposit_amount):'—',caption:'Count · pending amount',icon:'down'},
  {label:'Withdrawal Pending',value:summary?summary.pending_withdrawal_count+' · '+money(summary.pending_withdrawal_amount):'—',caption:'Count · pending amount',icon:'up'},
  {label:'Lifetime Deposit',value:summary?money(summary.lifetime_deposit):'—',caption:'Approved deposits',icon:'deposit',accent:true},
  {label:'Lifetime Withdrawal',value:summary?money(summary.lifetime_withdrawal):'—',caption:'Paid out withdrawals',icon:'withdraw'},
 ];
 return <AdminShell title="Overview" subtitle="Main Admin dashboard and financial activity overview." requireUserManagement>
  <div className="admin-live-banner"><span>LIVE CENTRAL USER SYSTEM</span><p>{loading?'Loading live metrics…':'Metrics verified from secure server-side queries · BDT · Asia/Dhaka'}</p><button type="button" onClick={()=>void load()} disabled={loading}>Refresh</button></div>
  {error&&<div className="admin-dashboard-error" role="alert">{error}</div>}
  <section className="admin-welcome"><div><span className="admin-eyebrow">CONTROL CENTER</span><h2>Dashboard Overview</h2><p>Monitor users, pending requests and lifetime financial totals.</p></div><div className="admin-welcome-chip">BDT <span>•</span> Bangladesh</div></section>
  <section className="admin-metrics-grid" aria-label="Dashboard metrics">{metrics.map(item=><AdminMetricCard key={item.label} {...item}/>)}</section>
  <section className="admin-dashboard-bottom">
   <article className="admin-panel-card"><div className="admin-panel-heading"><div><h3>Pending Requests</h3><p>Deposit and withdrawal review queue</p></div><span className="admin-live-tag">LIVE</span></div>
    <div className="admin-pending-row"><span className="pending-icon">↓</span><div><b>Deposit Requests</b><small>{summary?money(summary.pending_deposit_amount)+' awaiting review':'Loading…'}</small></div><strong>{summary?.pending_deposit_count??'—'}</strong></div>
    <div className="admin-pending-row"><span className="pending-icon">↑</span><div><b>Withdrawal Requests</b><small>{summary?money(summary.pending_withdrawal_amount)+' awaiting review':'Loading…'}</small></div><strong>{summary?.pending_withdrawal_count??'—'}</strong></div>
   </article>
   <article className="admin-panel-card admin-quick-card"><div className="admin-panel-heading"><div><h3>Quick Access</h3><p>Admin workspace shortcuts</p></div></div>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/User-dashboard/" className="admin-quick-link"><span className="quick-link-icon">♙</span><span><b>User Dashboard</b><small>Search and manage user records</small></span><i>›</i></Link>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Deposit-management/" className="admin-quick-link"><span className="quick-link-icon">↓</span><span><b>Deposit Management</b><small>Review Deposit requests</small></span><i>›</i></Link>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Withdrawal-management/" className="admin-quick-link"><span className="quick-link-icon">↑</span><span><b>Withdrawal Management</b><small>Review Withdrawal requests</small></span><i>›</i></Link>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Reward-management/" className="admin-quick-link"><span className="quick-link-icon">✦</span><span><b>Level Up & Rebate</b><small>Manage cumulative Wager and Rebate</small></span><i>›</i></Link>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Game-Admin-Management/" className="admin-quick-link"><span className="quick-link-icon">♙</span><span><b>Game Admin Management</b><small>Manage game roles and permissions</small></span><i>›</i></Link>
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/Aviator-Multiplier-Exposure/" className="admin-quick-link"><span className="quick-link-icon">✦</span><span><b>Secure Multiplier Access</b><small>Manage separate protected page</small></span><i>›</i></Link>
   </article>
  </section>
 </AdminShell>;
}
