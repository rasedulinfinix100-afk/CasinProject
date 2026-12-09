'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import { supabase } from '../../lib/supabase';
import './WithdrawalPage.css';

type PayoutMethod = 'bkash' | 'nagad' | 'rocket' | 'bank';
const METHODS: { id: PayoutMethod; label: string }[] = [
  { id: 'bkash', label: 'bKash' }, { id: 'nagad', label: 'Nagad' },
  { id: 'rocket', label: 'Rocket' }, { id: 'bank', label: 'Bank' },
];

export default function WithdrawalPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('bkash');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('');
  const [accountName, setAccountName] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error || !data.session) {
        router.replace('/User/Account/login/');
        return;
      }
      setSignedIn(true);
      setChecking(false);
    };
    void verify();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/User/Account/login/');
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  const numericAmount = Number(amount);
  const cleanAccount = account.trim().replace(/[\\s-]/g, '');
  const mobileValid = /^01[3-9]\\d{8}$/.test(cleanAccount);
  const accountValid = method === 'bank'
    ? accountName.trim().length >= 2 && cleanAccount.length >= 8 && cleanAccount.length <= 34
    : mobileValid;
  const amountValid = /^\\d+$/.test(amount) && Number.isSafeInteger(numericAmount) && numericAmount > 0;
  const formValid = accountValid && amountValid && acknowledged;
  const amountError = amount && !amountValid ? 'Enter a whole amount greater than ৳0.' : '';
  const accountError = account && !accountValid
    ? method === 'bank' ? 'Enter the account holder name and a valid bank account number.' : 'Enter a valid Bangladesh mobile number (01XXXXXXXXX).'
    : '';
  const methodLabel = METHODS.find(item => item.id === method)?.label ?? 'bKash';
  const money = useMemo(() => amountValid ? '৳ ' + numericAmount.toLocaleString('en-BD') : '৳ —', [amountValid, numericAmount]);

  if (checking || !signedIn) return <main className="withdraw-page"><header className="withdraw-top"><button onClick={() => router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1><span /></header><p className="withdraw-loading" role="status">Checking account…</p></main>;

  return (
    <main className="withdraw-page">
      <header className="withdraw-top"><button onClick={() => router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1><span /></header>
      <section className="withdraw-balance">
        <span>Available balance</span><strong>৳ —</strong>
        <small>Live balance and withdrawal eligibility are unavailable until the Gaming/Financial service is connected.</small>
      </section>
      <form className="withdraw-form" onSubmit={event => { event.preventDefault(); setNotice(''); if (formValid) setReviewOpen(true); }}>
        <div className="withdraw-section-title">Payout method</div>
        <div className="withdraw-methods" role="group" aria-label="Choose payout method">
          {METHODS.map(item => <button type="button" key={item.id} aria-pressed={method === item.id} className={method === item.id ? 'selected' : ''} onClick={() => { setMethod(item.id); setAccount(''); setAccountName(''); setNotice(''); }}>{item.label}</button>)}
        </div>
        {method === 'bank' && <>
          <label htmlFor="withdraw-account-name">Account holder name</label>
          <input id="withdraw-account-name" value={accountName} onChange={event => setAccountName(event.target.value)} autoComplete="name" maxLength={80} placeholder="Name as registered with the bank" />
        </>}
        <label htmlFor="withdraw-account">{method === 'bank' ? 'Bank account number' : 'Mobile wallet number'}</label>
        <input id="withdraw-account" value={account} onChange={event => setAccount(event.target.value.replace(/[^0-9\\s-]/g, '').slice(0, 34))} inputMode="numeric" autoComplete="off" maxLength={40} placeholder={method === 'bank' ? 'Enter bank account number' : '01XXXXXXXXX'} aria-invalid={Boolean(accountError)} />
        {accountError && <small className="withdraw-field-error" role="alert">{accountError}</small>}
        <label htmlFor="withdraw-amount">Withdrawal amount (BDT)</label>
        <input id="withdraw-amount" type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={event => setAmount(event.target.value)} placeholder="Enter amount" aria-invalid={Boolean(amountError)} />
        {amountError && <small className="withdraw-field-error" role="alert">{amountError}</small>}
        <div className="withdraw-note"><strong>Before you continue</strong><p>Minimum/maximum limits, fees, turnover lock, available balance and processing time must be confirmed by the secure server. They are not available in this preview.</p></div>
        <label className="withdraw-ack"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} /><span>I confirm the payout details are correct.</span></label>
        {notice && <p className="withdraw-notice" role="status">{notice}</p>}
        <button className="withdraw-submit" type="submit" disabled={!formValid}>Review withdrawal</button>
        <p className="withdraw-disclaimer">Preview only. No withdrawal request or financial record will be created.</p>
      </form>
      {reviewOpen && <div className="withdraw-review-backdrop" onClick={() => setReviewOpen(false)}>
        <section className="withdraw-review-modal" role="dialog" aria-modal="true" aria-labelledby="withdraw-review-title" onClick={event => event.stopPropagation()}>
          <button type="button" className="withdraw-review-close" onClick={() => setReviewOpen(false)} aria-label="Close review">×</button>
          <h2 id="withdraw-review-title">Review withdrawal</h2>
          <p className="withdraw-review-subtitle">Check the details before proceeding.</p>
          <dl><div><dt>Payout method</dt><dd>{methodLabel}</dd></div>{method === 'bank' && <div><dt>Account holder</dt><dd>{accountName.trim()}</dd></div>}<div><dt>Destination</dt><dd>{method === 'bank' ? cleanAccount : cleanAccount.replace(/(\\d{3})\\d+(\\d{2})$/, '$1••••••$2')}</dd></div><div><dt>Requested amount</dt><dd>{money}</dd></div></dl>
          <div className="withdraw-review-warning">The withdrawal service is not connected. This review is not a submission and no money will be transferred.</div>
          <button type="button" className="withdraw-submit" onClick={() => { setReviewOpen(false); setNotice('Your details were reviewed locally only. No withdrawal request was submitted or saved.'); }}>Close review</button>
        </section>
      </div>}
      <SiteFooter />
    </main>
  );
}
