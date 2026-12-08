'use client';

import { useMemo, useState } from 'react';
import AdminShell from './AdminShell';
import './AdminUserDashboard.css';

const filters=['All Users','New Users','Existing Users'];
export default function AdminUserDashboard(){
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState('All Users');
 const [selected,setSelected]=useState(false);
 const normalized=query.trim().toLowerCase();
 const emptyMessage=useMemo(()=>normalized?'No matching user found. User search will query the Central User System after backend connection.':'User records will appear here after secure admin API connection.',[normalized]);
 return <AdminShell title="User Dashboard" subtitle="Find user accounts and review their complete account and wallet records.">
 <div className="admin-preview-banner user-preview-banner"><span>UI PREVIEW</span><p>User data and search are not connected yet. No sample or fabricated account records are shown.</p></div>
 <section className="user-dashboard-heading"><div><span className="admin-eyebrow">USER MANAGEMENT</span><h2>All Users</h2><p>Search by Game ID or mobile number.</p></div><div className="user-total-pill"><b>—</b><span>Total users</span></div></section>
 <section className="user-search-panel"><label htmlFor="admin-user-search">Search users</label><div className="user-search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input id="admin-user-search" value={query} onChange={e=>{setQuery(e.target.value);setSelected(false)}} placeholder="Enter Game ID or mobile number" autoComplete="off"/>{query&&<button type="button" onClick={()=>setQuery('')} aria-label="Clear search">×</button>}</div><div className="user-filter-row">{filters.map(item=><button key={item} type="button" className={filter===item?'active':''} onClick={()=>setFilter(item)}>{item}</button>)}</div></section>
 <section className="admin-user-table-card"><div className="admin-user-table-head"><div><h3>User List</h3><p>Ordered account directory</p></div><span className="admin-coming-tag">API NOT CONNECTED</span></div><div className="admin-user-table-scroll"><table className="admin-user-table"><thead><tr><th>USER / GAME ID</th><th>MOBILE NUMBER</th><th>JOINED</th><th>STATUS</th><th>DETAILS</th></tr></thead><tbody><tr><td colSpan={5}><div className="user-empty-state"><span className="user-empty-icon">⌕</span><b>{emptyMessage}</b><small>{filter} · Live records will load from Supabase after Edge Functions are ready.</small></div></td></tr></tbody></table></div></section>
 <section className="admin-user-detail-placeholder"><div className="user-detail-title"><div><h3>User Details</h3><p>Complete profile, wallet and transaction information</p></div><span className="admin-coming-tag">AWAITING SELECTION</span></div><div className="user-detail-tabs"><span className="active">Overview</span><span>Transactions</span><span>Deposit / Withdrawal</span><span>Adjustments</span></div><div className="user-detail-grid">{['Game ID','Mobile Number','Full Name','Email Address','Full Address','Birth Date','Lifetime Deposit','Lifetime Withdrawal','Pending Deposit','Pending Withdrawal','Wallet Balance','Account Status'].map(label=><div className="user-detail-field" key={label}><small>{label}</small><b>—</b></div>)}</div><div className="user-admin-actions"><button disabled>Edit User Details</button><button disabled>Manual Deposit</button><button disabled>Manual Withdrawal</button><button disabled>Balance + / −</button></div><p className="user-action-note">All management and financial controls remain disabled until role authorization, audit logging and secure Edge Functions are implemented.</p></section>
 </AdminShell>
}
