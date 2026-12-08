'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import SiteFooter from '../SiteFooter';
import DepositMethodCard, { type DepositMethod } from './DepositMethodCard';
import './DepositPage.css';

const methods: DepositMethod[] = [
  { id: 'nagad', name: 'Nagad', mark: 'নগদ' },
  { id: 'bkash', name: 'bKash', mark: 'bKash' },
  { id: 'bkash-alt', name: 'bKash-', mark: 'bKash' },
  { id: 'upay', name: 'upay', mark: 'উপায়' },
];

const presets = [150, 500, 5000, 50000];
const PREVIEW_BONUS_RATE = 1.8;

export default function DepositPage() {
  const [selectedMethod, setSelectedMethod] = useState('nagad');
  const [amount, setAmount] = useState('150');
  const [bonusOpen, setBonusOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount >= 100 && numericAmount <= 50000;
  const previewBonus = useMemo(
    () => validAmount ? numericAmount * PREVIEW_BONUS_RATE : 0,
    [numericAmount, validAmount],
  );
  const methodName = methods.find((method) => method.id === selectedMethod)?.name ?? 'Nagad';

  function chooseAmount(value: number) {
    setAmount(String(value));
    setNotice('');
  }

  return (
    <main className="deposit-page">
      <header className="deposit-topbar">
        <Link href="/User/Account/Profiles/" className="deposit-back" aria-label="Back to profile">‹</Link>
        <h1>Deposit</h1>
        <span className="deposit-topbar-space" />
      </header>

      <div className="deposit-content">
        <section className="deposit-panel">
          <div className="deposit-currency-row">
            <span>Currency</span>
            <div className="deposit-currency"><span className="currency-symbol">৳</span><strong>BDT</strong><span className="currency-chevron">⌄</span></div>
          </div>

          <div className="deposit-section-label">Deposit Method</div>
          <div className="deposit-method-grid">
            {methods.map((method) => (
              <DepositMethodCard
                key={method.id}
                method={method}
                selected={selectedMethod === method.id}
                onSelect={(id) => { setSelectedMethod(id); setNotice(''); }}
              />
            ))}
          </div>

          <div className="deposit-amount-heading">
            <label htmlFor="deposit-amount">Deposit Amount <span>(100 - 50,000 BDT)</span></label>
          </div>
          <div className={`deposit-amount-field${amount && !validAmount ? ' invalid' : ''}`}>
            <input
              id="deposit-amount"
              type="number"
              inputMode="numeric"
              min="100"
              max="50000"
              value={amount}
              onChange={(event) => { setAmount(event.target.value); setNotice(''); }}
              aria-describedby="deposit-amount-help"
            />
            <strong>Extra +BDT {previewBonus.toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
          </div>
          <p className="deposit-amount-help" id="deposit-amount-help">
            {amount && !validAmount ? 'Please enter an amount between 100 and 50,000 BDT.' : 'Bonus shown is a design preview only.'}
          </p>

          <div className="deposit-presets">
            {presets.map((value) => (
              <button
                type="button"
                key={value}
                className={Number(amount) === value ? 'active' : ''}
                onClick={() => chooseAmount(value)}
              >
                <span className="preset-bonus">+180%</span>
                <span className="preset-amount">BDT {value.toLocaleString('en-BD')}</span>
              </button>
            ))}
          </div>

          <div className="deposit-bonus-link-row">
            <button type="button" className="deposit-bonus-link" onClick={() => setBonusOpen(true)}>
              <span aria-hidden="true">◧</span> View Bonus Details
            </button>
          </div>

          <button
            type="button"
            className="deposit-submit"
            disabled={!validAmount}
            onClick={() => setNotice('Deposit is a UI preview. Payment processing will be connected after Admin Panel configuration.')}
          >
            Deposit Via {methodName} <span aria-hidden="true">↗</span>
          </button>
          {notice && <p className="deposit-notice" role="status">{notice}</p>}

          <div className="deposit-guidelines">
            <span className="guideline-alert" aria-hidden="true">!</span>
            <ol>
              <li>Your transfer amount has to MATCH the submission amount.</li>
              <li>Each Order ID can ONLY be used once to avoid duplicates.</li>
              <li>Please follow the deposit guideline to make deposit, otherwise your deposit will be missing.</li>
            </ol>
          </div>

          <div className="deposit-protection"><span aria-hidden="true">♢</span> 7DAY PROTECTED</div>
        </section>
      </div>

      {bonusOpen && (
        <div className="deposit-modal-backdrop" role="presentation" onClick={() => setBonusOpen(false)}>
          <section className="deposit-bonus-modal" role="dialog" aria-modal="true" aria-labelledby="bonus-title" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="bonus-modal-close" onClick={() => setBonusOpen(false)} aria-label="Close">×</button>
            <h2 id="bonus-title">Deposit Bonus</h2>
            <p className="bonus-preview-tag">UI PREVIEW</p>
            <div className="bonus-preview-rate">+180%</div>
            <p>Illustrative bonus display. Actual bonus rates, eligibility and rules will be managed from the Admin Panel.</p>
            <button type="button" className="bonus-modal-done" onClick={() => setBonusOpen(false)}>Got it</button>
          </section>
        </div>
      )}
      <SiteFooter />
    </main>
  );
}
