'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';
import { normalizeBangladeshPhone } from '../lib/phone';
import {useLanguage} from './LanguageProvider';

async function referralDeviceFingerprint(): Promise<string> {
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const signals = [
    nav.platform || '', screen.width + 'x' + screen.height, screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    nav.hardwareConcurrency || 0, nav.deviceMemory || 0, nav.maxTouchPoints || 0,
    (nav.languages || []).join(','), window.devicePixelRatio || 1,
  ].join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signals));
  return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
}

export default function SignupPage() {
  const {t}=useLanguage();
  const [mobile, setMobile] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const [gameId, setGameId] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('ref');
    if (value && /^[A-Fa-f0-9]{10}$/.test(value.trim())) setReferralCode(value.trim().toUpperCase());
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setGameId('');
    if (password !== confirm) { setNotice('Passwords do not match.'); return; }
    if (!supabaseConfigReady) { setNotice('Signup is temporarily unavailable.'); return; }
    const phone = normalizeBangladeshPhone(mobile);
    if (!phone) { setNotice('Enter a valid Bangladesh mobile number.'); return; }
    setLoading(true);
    try {
      const deviceFingerprint = referralCode ? await referralDeviceFingerprint() : '';
      const { data, error } = await supabase.functions.invoke('auth-mobile-signup', {
        body: { phone, password, ...(referralCode ? { referral_code: referralCode, referral_device_fingerprint: deviceFingerprint } : {}) },
      });
      if (error) throw error;
      if (!data?.access_token || !data?.refresh_token || !data?.game_id) throw new Error('Account created, but session setup failed. Please log in.');
      const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessionError) throw sessionError;
      setGameId(data.game_id);
      setNotice(data.referral_notice || 'Account created successfully.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to create account.');
    } finally { setLoading(false); }
  }

  return <AuthLayout>
    <form className="auth-form signup-form" onSubmit={submit}>
      <label htmlFor="signup-mobile">{t('Mobile Number')}</label>
      <div className="phone-field"><span className="phone-prefix">+88</span><input id="signup-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01XXXXXXXXX" required /></div>
      <label htmlFor="signup-password">{t('Password')}</label>
      <input id="signup-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password')} required />
      <label htmlFor="signup-confirm">{t('Confirm Password')}</label>
      <input id="signup-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('Confirm Password')} required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? t('Please wait…') : t('Create Account')}</button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {gameId && <div className="game-id-result"><span>{t('Your Game ID')}</span><strong>{gameId}</strong></div>}
      <p className="auth-switch">{t('Already registered?')} <a href="/CasinProject/User/Account/login/"> {t('Log in')}</a></p>
    </form>

    <style jsx global>{`
      /* Signup-only palette alignment; registration behavior remains unchanged. */
      html[data-theme-scope="player"] .auth-page:has(.signup-form) {
        background: #080D18 !important;
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .auth-page:has(.signup-form) .auth-card {
        background: #151F31 !important;
        border-color: #29364B !important;
      }
      html[data-theme-scope="player"] .signup-form label,
      html[data-theme-scope="player"] .signup-form input,
      html[data-theme-scope="player"] .signup-form .phone-prefix,
      html[data-theme-scope="player"] .signup-form svg {
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .signup-form input,
      html[data-theme-scope="player"] .signup-form .phone-field {
        border-color: #29364B !important;
      }
      html[data-theme-scope="player"] .signup-form input:focus,
      html[data-theme-scope="player"] .signup-form .phone-field:focus-within {
        border-color: #64748B !important;
        box-shadow: 0 0 0 2px rgba(100,116,139,.12) !important;
      }
      html[data-theme-scope="player"] .signup-form .button-submit {
        background: #3563EB !important;
        border-color: #3563EB !important;
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .signup-form .auth-switch {
        color: #AAB5C7 !important;
      }
      html[data-theme-scope="player"] .signup-form .auth-switch a,
      html[data-theme-scope="player"] .signup-form .game-id-result strong {
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .signup-form .form-notice,
      html[data-theme-scope="player"] .signup-form .game-id-result span {
        color: #AAB5C7 !important;
      }
      html[data-theme-scope="player"] .signup-form .game-id-result {
        background: #151F31 !important;
        border-color: #29364B !important;
      }
    `}</style>
  </AuthLayout>;
}
