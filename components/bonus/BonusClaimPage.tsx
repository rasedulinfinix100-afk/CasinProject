'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteFooter from '../SiteFooter';
import { supabase } from '../../lib/supabase';
import './BonusClaimPage.css';
import {useLanguage} from '../LanguageProvider';

export default function BonusClaimPage() {
  const {t}=useLanguage();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [animatedPlaceholder, setAnimatedPlaceholder] = useState('');
  const placeholderTarget = 'ENTER YOUR PROMO CODE';

  useEffect(() => {
    const deleting = animatedPlaceholder.length >= placeholderTarget.length;
    const delay = deleting ? 1050 : animatedPlaceholder.length === 0 ? 420 : 92;
    const timer = window.setTimeout(() => {
      setAnimatedPlaceholder(current => deleting
        ? current.slice(0, -1)
        : placeholderTarget.slice(0, current.length + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [animatedPlaceholder]);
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
      <header className="promo-bonus-topbar"><a href="/User/Account/Profiles/" aria-label="Back to Profile">‹</a><h1>{t("Bonus")}</h1><span/></header>
      <section className="promo-bonus-content">
        <form className="promo-bonus-card promo-bonus-card--hero" onSubmit={submit}>
          <div className="promo-bonus-watermark" aria-hidden="true">
            <svg viewBox="0 0 320 190"><path d="M28 36h264v18c-15 0-24 10-24 25s9 25 24 25v18H28v-18c15 0 24-10 24-25S43 54 28 54z"/><circle cx="122" cy="79" r="23"/><circle cx="208" cy="110" r="23"/><path d="M226 45 105 143"/></svg><span className="promo-watermark-orbit-dot" aria-hidden="true"/>
          </div>
          <div className="promo-bonus-prompt">
            <span className="promo-prompt-line" aria-hidden="true"/>
            <h2>Enter your promo code to claim<br/>bonus rewards instantly!</h2>
            <span className="promo-prompt-line" aria-hidden="true"/>
          </div>
          <label className="promo-code-label" htmlFor="promo-code-input">{t("Promo Code")}</label>
          <div className="promo-code-entry">
            <svg className="promo-ticket-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 14 36 7l5 9a6 6 0 0 0 2 11l-4 10-29 7-3-10a6 6 0 0 0 0-11z"/><path d="m19 18 15 15M31 17a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM17 28a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>
            <span className="promo-code-divider" aria-hidden="true"/>
            <input id="promo-code-input" name="promo_code" autoComplete="off" autoCapitalize="characters" spellCheck={false}
              maxLength={40} placeholder={code ? '' : animatedPlaceholder} value={code}
              onChange={event => setCode(event.target.value.toUpperCase())} required disabled={busy}/>
          </div>
          <button className="promo-hero-claim-button" type="submit" disabled={busy || !code.trim()}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 20h34v23H7zM4 14h40v8H4zM24 14v29M24 14c-13 0-16-10-8-10 6 0 8 10 8 10Zm0 0c13 0 16-10 8-10-6 0-8 10-8 10Z"/></svg>
            <span>{busy ? 'Verifying…' : 'Claim Bonus'}</span>
          </button>
          {error && <p className="promo-bonus-feedback error" role="alert">{error}</p>}
        </form>
      {showClaimModal && <div className="promo-claim-overlay" role="presentation">
        <section className={'promo-claim-modal' + (claimComplete ? ' is-complete' : ' is-loading')} role="dialog" aria-modal="true" aria-labelledby="promo-claim-title">
          {!claimComplete ? <>
            <div className="promo-celebration-orbit" aria-hidden="true"><span/><span/><span/><span/><span/><span/><div className="promo-gift-box"><i/><b/></div></div>
            <p className="promo-claim-eyebrow">A LITTLE SURPRISE FOR YOU</p>
            <h2 id="promo-claim-title">{t("Your Bonus Is On Its Way!")}</h2>
            <p className="promo-claim-subtitle">We are securely verifying your Promo Code…</p>
            <div className="promo-claim-progress"><span/></div>
            <small>{t("Please wait a moment")}</small>
          </> : <>
            <div className="promo-win-confetti" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
            <div className="promo-win-icon" aria-hidden="true">🎉</div>
            <p className="promo-claim-eyebrow">{t("CONGRATULATIONS!")}</p>
            <h2 id="promo-claim-title">{t("You Got a Bonus!")}</h2>
            <p className="promo-win-amount">{money(amount ?? 0)}</p>
            <p className="promo-claim-subtitle">{message}</p>
            <div className="promo-win-wallet"><span>✦</span> Added to your Main Wallet</div>
            <button type="button" className="promo-win-close" onClick={() => { setShowClaimModal(false); setClaimComplete(false); }}>{t("Awesome!")} <span>✦</span></button>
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
          <button type="button" onClick={() => setShowDuplicateModal(false)}>{t("Got it")}</button>
        </section>
      </div>}
      </section>
    </main>
    <SiteFooter/>
  </>;
}