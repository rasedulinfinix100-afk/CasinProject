import AdminShell from './AdminShell';
import './AdminDepositManagement.css';

const rows = [
  { id: '—', player: 'Awaiting backend connection', method: '—', amount: '—', reference: '—', submitted: '—', status: 'Pending' },
];

export default function AdminDepositManagement() {
  return <AdminShell title="Deposit Management" subtitle="Review incoming deposit requests and their approval state." requireDepositAdmin>
    <div className="adm-info"><b>BACKEND NOT CONNECTED</b><span>Safe UI scaffold only. No request is approved, rejected or credited from this screen yet.</span></div>
    <section className="adm-stats"><article><small>Pending Requests</small><strong>—</strong></article><article><small>Approved Today</small><strong>—</strong></article><article><small>Rejected Today</small><strong>—</strong></article><article><small>Pending Amount</small><strong>৳ —</strong></article></section>
    <section className="adm-card"><div className="adm-head"><div><h2>Deposit Requests</h2><p>Approval must be idempotent and ledger-backed.</p></div><span>BDT</span></div>
      <div className="adm-filters"><input aria-label="Search deposits" placeholder="Search Game ID / reference"/><select aria-label="Deposit status" defaultValue="all"><option value="all">All statuses</option><option>Pending</option><option>Approved</option><option>Rejected</option></select></div>
      <div className="adm-table-wrap"><table><thead><tr><th>Player</th><th>Method</th><th>Amount</th><th>Reference</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{row.player}</td><td>{row.method}</td><td>{row.amount}</td><td>{row.reference}</td><td>{row.submitted}</td><td><span className="adm-status">{row.status}</span></td><td><button disabled>Review</button></td></tr>)}</tbody></table></div>
      <p className="adm-footnote">No live deposit records are displayed. Connect the verified deposit API after the target backend schema is approved.</p>
    </section>
  </AdminShell>;
}
