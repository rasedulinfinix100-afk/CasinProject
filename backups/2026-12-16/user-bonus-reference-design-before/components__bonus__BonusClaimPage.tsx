'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import { supabase } from '../../lib/supabase';
import './BonusClaimPage.css';

export default function BonusClaimPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimComplete, setClaimComplete] = useState(false);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('Already Claimed');
  const [noticeMessage, setNoticeMessage] = useState('You have already claimed this Promo Code.');
  const [noticeHint, setNoticeHint] = useState('Each Promo Code can only be claimed once per account.');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true); setError(''); setMessage(''); setAmount(null); setClaimComplete(false); setShowDuplicateModal(false); setShowClaimModal(true);
    const startedAt = Date.now();
    const { data, error: invokeError } = await supabase.functions.invoke('promo-bonus-api', {
      body: { action: 'claim', code: code.trim().toUpperCase(), idempotency_key: crypto.randomUUID() },
    });
    if (data?.error_code) {
      setShowClaimModal(false);
      const notices: Record<string, { title: string; message: string; hint: string }> = {
        INVALID_PROMO_CODE: { title: 'Invalid Promo Code', message: 'This Promo Code is not valid.', hint: 'Please check the spelling or ask the Admin for a valid code.' },
        ALREADY_CLAIMED: { title: 'Already Claimed', message: 'You have already claimed this Promo Code.', hint: 'Each Promo Code can only be claimed once per account.' },
        PROMO_CODE_DISABLED: { title: 'Code Unavailable', message: 'This Promo Code is currently unavailable.', hint: 'Please contact the Admin if you think this is a mistake.' },
        PROMO_CODE_EXPIRED: { title: 'Code Expired', message: 'This Promo Code has expired.', hint: 'Please use a Promo Code that is still within its validity period.' },
        PROMO_CODE_NOT_STARTED: { title: 'Not Active Yet', message: 'This Promo Code is not active yet.', hint: 'Please try again after its start date.' },
        PROMO_CODE_LIMIT_REACHED: { title: 'Claim Limit Reached', message: 'This Promo Code has reached its claim limit.', hint: 'Please ask the Admin for another available Promo Code.' },
      };
      const notice = notices[data.error_code] ?? { title: 'Unable to Claim', message: data.error ?? 'We could not claim this Promo Code.', hint: 'Please try again or contact the Admin.' };
      setNoticeTitle(notice.title); setNoticeMessage(notice.message); setNoticeHint(notice.hint); setShowDuplicateModal(true);
    } else if (invokeError || data?.error) {
      setShowClaimModal(false);
      setError('We could not connect to the Promo Bonus service. Please try again.');
    } else if (data?.already_claimed) {
      setShowClaimModal(false);
      setNoticeTitle('Already Claimed'); setNoticeMessage('You have already claimed this Promo Code.'); setNoticeHint('Each Promo Code can only be claimed once per account.');
      setShowDuplicateModal(true);
    } else {
      const remaining = Math.max(0, 3500 - (Date.now() - startedAt));
      await new Promise(resolve => window.setTimeout(resolve, remaining));
      setAmount(Number(data?.bonus_amount ?? 0));
      setMessage('Bonus credited to your Main Wallet.');
      setClaimComplete(true);
      setCode('');
      router.refresh();
    }
    setBusy(false);
  };

  const money = (value: number) => '৳ ' + value.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return <>
    <main className="promo-bonus-page">
      <header className="promo-bonus-topbar"><a href="/User/Account/Profiles/" aria-label="Back to Profile">‹</a><h1>Bonus</h1><span/></header>
      <section className="promo-bonus-content">
        <form className="promo-bonus-card" onSubmit={submit}>
          <h2>Claim Bonus</h2>
          <label htmlFor="promo-code-input">Promo Code</label>
          <input id="promo-code-input" name="promo_code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
            maxLength={40} placeholder="Enter Promo Code" value={code}
            onChange={event => setCode(event.target.value.toUpperCase())} required disabled={busy}/>
          <button type="submit" disabled={busy || !code.trim()}>{busy ? 'Verifying…' : 'CLAIM BONUS'}</button>
          {error && <p className="promo-bonus-feedback error" role="alert">{error}</p>}
        </form>
      {showClaimModal && <div className="promo-claim-overlay" role="presentation">
        <section className={'promo-claim-modal' + (claimComplete ? ' is-complete' : ' is-loading')} role="dialog" aria-modal="true" aria-labelledby="promo-claim-title">
          {!claimComplete ? <>
            <div className="promo-celebration-orbit" aria-hidden="true"><span/><span/><span/><span/><span/><span/><div className="promo-gift-box"><i/><b/></div></div>
            <p className="promo-claim-eyebrow">A LITTLE SURPRISE FOR YOU</p>
            <h2 id="promo-claim-title">Your Bonus Is On Its Way!</h2>
            <p className="promo-claim-subtitle">We are securely verifying your Promo Code…</p>
            <div className="promo-claim-progress"><span/></div>
            <small>Please wait a moment</small>
          </> : <>
            <div className="promo-win-confetti" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
            <div className="promo-win-icon" aria-hidden="true">🎉</div>
            <p className="promo-claim-eyebrow">CONGRATULATIONS!</p>
            <h2 id="promo-claim-title">You Got a Bonus!</h2>
            <p className="promo-win-amount">{money(amount ?? 0)}</p>
            <p className="promo-claim-subtitle">{message}</p>
            <div className="promo-win-wallet"><span>✦</span> Added to your Main Wallet</div>
            <button type="button" className="promo-win-close" onClick={() => { setShowClaimModal(false); setClaimComplete(false); }}>Awesome! <span>✦</span></button>
          </>}
        </section>
      </div>}
      {showDuplicateModal && <div className="promo-duplicate-overlay" role="presentation" onClick={() => setShowDuplicateModal(false)}>
        <section className="promo-duplicate-modal" role="alertdialog" aria-modal="true" aria-labelledby="promo-duplicate-title" onClick={event => event.stopPropagation()}>
          <div className="promo-duplicate-icon" aria-hidden="true"><span>✓</span></div>
          <p className="promo-duplicate-eyebrow">PROMO CODE NOTICE</p>
          <h2 id="promo-duplicate-title">{noticeTitle}</h2>
          <p className="promo-duplicate-message">{noticeMessage}</p>
          <p className="promo-duplicate-hint">{noticeHint}</p>
          <button type="button" onClick={() => setShowDuplicateModal(false)}>Got it</button>
        </section>
      </div>}
      </section>
    </main>
    <SiteFooter/>
  </>;
}