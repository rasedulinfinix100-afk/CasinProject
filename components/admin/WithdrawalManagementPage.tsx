'use client';

import { useMemo, useState } from 'react';
import './WithdrawalManagementPage.css';

type Status = 'All' | 'Pending' | 'Approved' | 'Rejected';

export default function WithdrawalManagementPage() {
  const [status, setStatus] = useState<Status>('All');
  const [query, setQuery] = useState('');
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const tabs: Status[] = ['All', 'Pending', 'Approved', 'Rejected'];
  const normalizedQuery = query.trim();
  const emptyMessage = useMemo(() => {
    if (normalizedQuery) return 'No matching withdrawal requests';
    if (status !== 'All') return `No ${status.toLowerCase()} requests`;
    return 'No withdrawal data connected';
  }, [normalizedQuery, status]);

  const resetFilters = () => { setStatus('All'); setQuery(''); };
  const refreshPreview = () => { resetFilters(); setRefreshedAt(new Date()); };

  return (
    <section className="withdraw-admin">
      <div className="withdraw-admin-warning">
        <strong>Frontend preview — live service not connected</strong>
        <span>This workspace does not read withdrawal records or perform approvals. No financial data is shown and no request can be changed here.</span>
      </div>
      <div className="withdraw-admin-stats">
        <article><span>Pending requests</span><strong>—</strong></article>
        <article><span>Pending amount</span><strong>৳ —</strong></article>
        <article><span>Approved today</span><strong>—</strong></article>
        <article><span>Rejected today</span><strong>—</strong></article>
      </div>
      <div className="withdraw-admin-toolbar">
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search Game ID / mobile / reference" aria-label="Search withdrawals" />
        <div className="withdraw-admin-toolbar-actions">
          <div className="withdraw-admin-tabs" role="group" aria-label="Filter by request status">
            {tabs.map(tab => <button type="button" key={tab} aria-pressed={status === tab} className={status === tab ? 'active' : ''} onClick={() => setStatus(tab)}>{tab}</button>)}
          </div>
          <button type="button" className="withdraw-admin-reset" onClick={refreshPreview}>Reset / Refresh</button>
        </div>
      </div>
      {refreshedAt && <p className="withdraw-admin-refresh" role="status">Preview refreshed at {refreshedAt.toLocaleTimeString()} — no server data was requested.</p>}
      <div className="withdraw-admin-table-wrap">
        <table><thead><tr><th>Player</th><th>Method / Account</th><th>Amount</th><th>Requested</th><th>Status</th><th>Action</th></tr></thead>
          <tbody><tr><td colSpan={6}><div className="withdraw-admin-empty"><strong>{emptyMessage}</strong><span>{normalizedQuery ? 'Try another Game ID, mobile number or transaction reference.' : status !== 'All' ? 'There are no connected records for this status.' : 'Withdrawal requests will appear here after a separately authorized Gaming/Financial backend is implemented.'}</span>{(normalizedQuery || status !== 'All') && <button type="button" onClick={resetFilters}>Clear filters</button>}</div></td></tr></tbody>
        </table>
      </div>
      <div className="withdraw-admin-footnote"><strong>Production requirements</strong><p>Dedicated withdrawal-admin authorization, server-side request data, atomic approve/reject operations, idempotency, concurrency protection, turnover-lock enforcement, immutable ledger entries and audit history are not implemented. Deposit Admin access is not treated as withdrawal permission.</p></div>
    </section>
  );
}
