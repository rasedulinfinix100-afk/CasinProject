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

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true); setError(''); setMessage(''); setAmount(null);
    const { data, error: invokeError } = await supabase.functions.invoke('promo-bonus-api', {
      body: { action: 'claim', code: code.trim().toUpperCase(), idempotency_key: crypto.randomUUID() },
    });
    if (invokeError || data?.error) {
      setError(data?.error ?? invokeError?.message ?? 'Promo Code claim failed.');
    } else if (data?.already_claimed) {
      setError('You have already claimed this Promo Code.');
    } else {
      setAmount(Number(data?.bonus_amount ?? 0));
      setMessage('Bonus credited to your Main Wallet.');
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
          {message && <div className="promo-bonus-success" role="status"><strong>{money(amount ?? 0)}</strong><span>{message}</span></div>}
        </form>
      </section>
    </main>
    <SiteFooter/>
  </>;
}