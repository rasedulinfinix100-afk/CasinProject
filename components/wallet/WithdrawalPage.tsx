'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import { supabase } from '../../lib/supabase';
import './WithdrawalPage.css';

type PayoutMethod = 'bkash' | 'nagad' | 'rocket' | 'bank';

export default function WithdrawalPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('bkash');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        router.replace('/User/Account/login/');
        return;
      }
      setSignedIn(true);
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/User/Account/login/');
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  if (checking || !signedIn) return <main className="withdraw-page"><header className="withdraw-top"><button onClick={() => router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1></header><p className="withdraw-loading">Checking account…</p></main>;

  return (
    <main className="withdraw-page">
      <header className="withdraw-top"><button onClick={() => router.back()} aria-label="Go back">‹</button><h1>Withdraw</h1><span /></header>
      <section className="withdraw-balance"><span>Available balance</span><strong>৳ —</strong><small>Balance and withdrawal eligibility will appear when the Gaming/Financial service is connected.</small></section>
      <form className="withdraw-form" onSubmit={(e) => { e.preventDefault(); setNotice('Withdrawal service is not connected yet. Your information has not been submitted or saved.'); }}>
        <div className="withdraw-section-title">Payout method</div>
        <div className="withdraw-methods">
          {(['bkash', 'nagad', 'rocket', 'bank'] as PayoutMethod[]).map((item) => <button type="button" key={item} className={method === item ? 'selected' : ''} onClick={() => setMethod(item)}>{item === 'bkash' ? 'bKash' : item === 'nagad' ? 'Nagad' : item === 'rocket' ? 'Rocket' : 'Bank'}</button>)}
        </div>
        <label htmlFor="withdraw-account">{method === 'bank' ? 'Bank account details' : 'Account number'}</label>
        <input id="withdraw-account" value={account} onChange={(e) => setAccount(e.target.value)} placeholder={method === 'bank' ? 'Account name, bank and account number' : '01XXXXXXXXX'} autoComplete="off" />
        <label htmlFor="withdraw-amount">Withdrawal amount (BDT)</label>
        <input id="withdraw-amount" type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter amount" />
        <div className="withdraw-note"><strong>Important</strong><p>Minimum/maximum limits, fees, turnover eligibility and available balance are checked securely by the Gaming/Financial service. They are not available yet.</p></div>
        {notice && <p className="withdraw-notice" role="status">{notice}</p>}
        <button className="withdraw-submit" type="submit" disabled={!account.trim() || !amount || Number(amount) <= 0}>Continue</button>
        <p className="withdraw-disclaimer">Preview only — clicking Continue will not create a withdrawal request.</p>
      </form>
      <SiteFooter />
    </main>
  );
}
