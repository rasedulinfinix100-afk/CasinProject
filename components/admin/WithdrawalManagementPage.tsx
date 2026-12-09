'use client';

import { useMemo, useState } from 'react';
import './WithdrawalManagementPage.css';

type Status = 'All' | 'Pending' | 'Approved' | 'Rejected';

export default function WithdrawalManagementPage() {
  const [status, setStatus] = useState<Status>('All');
  const [query, setQuery] = useState('');
  const tabs: Status[] = ['All', 'Pending', 'Approved', 'Rejected'];
  const empty = useMemo(() => status === 'All' && query.trim() === '', [status, query]);

  return (
    <section className="withdraw-admin">
      <div className="withdraw-admin-warning"><strong>Backend not connected</strong><span>This is the Admin frontend scaffold. No withdrawal records are loaded, and no approve/reject action is available until the separate Gaming/Financial Supabase project is connected.</span></div>
      <div className="withdraw-admin-stats">
        <article><span>Pending requests</span><strong>—</strong></article>
        <article><span>Pending amount</span><strong>৳ —</strong></article>
        <article><span>Approved today</span><strong>—</strong></article>
        <article><span>Rejected today</span><strong>—</strong></article>
      </div>
      <div className="withdraw-admin-toolbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Game ID / mobile / reference" aria-label="Search withdrawals" />
        <div className="withdraw-admin-tabs">{tabs.map((tab) => <button key={tab} className={status === tab ? 'active' : ''} onClick={() => setStatus(tab)}>{tab}</button>)}</div>
      </div>
      <div className="withdraw-admin-table-wrap">
        <table><thead><tr><th>Player</th><th>Method / Account</th><th>Amount</th><th>Requested</th><th>Status</th><th>Action</th></tr></thead><tbody><tr><td colSpan={6}><div className="withdraw-admin-empty"><strong>{empty ? 'No data connected' : 'No matching records'}</strong><span>{empty ? 'Withdrawal requests will appear here after the Gaming/Financial backend is connected.' : 'There are no records in this preview.'}</span></div></td></tr></tbody></table>
      </div>
      <p className="withdraw-admin-footnote">All financial decisions must be performed by trusted server-side operations with role checks, atomic ledger updates, idempotency and audit records. This page currently performs no database reads or writes.</p>
    </section>
  );
}
