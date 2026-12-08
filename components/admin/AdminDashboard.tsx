import Link from 'next/link';
import AdminShell from './AdminShell';
import AdminMetricCard from './AdminMetricCard';
import './AdminDashboard.css';

const metrics=[
{label:'Total Users',value:'—',caption:'All registered accounts',icon:'users'},
{label:'New Users',value:'—',caption:'Reporting period: pending',icon:'new'},
{label:'Existing Users',value:'—',caption:'Outside selected new-user period',icon:'users'},
{label:'Deposit Pending',value:'—',caption:'Count and amount unavailable',icon:'down'},
{label:'Withdrawal Pending',value:'—',caption:'Count and amount unavailable',icon:'up'},
{label:'Lifetime Deposit',value:'৳ —',caption:'Successfully completed deposits',icon:'deposit',accent:true},
{label:'Lifetime Withdrawal',value:'৳ —',caption:'Successfully completed withdrawals',icon:'withdraw'},
];
export default function AdminDashboard(){return <AdminShell title="Overview" subtitle="Main Admin dashboard and financial activity overview."><div className="admin-preview-banner"><span>UI PREVIEW</span><p>Live metrics will appear after secure Supabase Edge Functions and admin permissions are connected.</p></div><section className="admin-welcome"><div><span className="admin-eyebrow">CONTROL CENTER</span><h2>Dashboard Overview</h2><p>Monitor users, pending requests and lifetime financial totals.</p></div><div className="admin-welcome-chip">BDT <span>•</span> Bangladesh</div></section><section className="admin-metrics-grid" aria-label="Dashboard metrics">{metrics.map(item=><AdminMetricCard key={item.label} {...item}/>)}</section><section className="admin-dashboard-bottom"><article className="admin-panel-card"><div className="admin-panel-heading"><div><h3>Pending Requests</h3><p>Deposit and withdrawal review queue</p></div><span className="admin-coming-tag">BACKEND PENDING</span></div><div className="admin-pending-row"><span className="pending-icon">↓</span><div><b>Deposit Requests</b><small>Waiting for data connection</small></div><strong>—</strong></div><div className="admin-pending-row"><span className="pending-icon">↑</span><div><b>Withdrawal Requests</b><small>Waiting for data connection</small></div><strong>—</strong></div></article><article className="admin-panel-card admin-quick-card"><div className="admin-panel-heading"><div><h3>Quick Access</h3><p>Admin workspace shortcuts</p></div></div><Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/User-dashboard/" className="admin-quick-link"><span className="quick-link-icon">♙</span><span><b>User Dashboard</b><small>Search and manage user records</small></span><i>›</i></Link><div className="admin-quick-link disabled"><span className="quick-link-icon">⇄</span><span><b>Deposit & Withdrawal</b><small>Available after backend integration</small></span><i>⌑</i></div></article></section></AdminShell>}
