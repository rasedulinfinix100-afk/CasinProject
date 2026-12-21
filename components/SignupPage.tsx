'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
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
  const {t,language,setLanguage}=useLanguage();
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

  function resetForm() {
    if (loading) return;
    setMobile('');
    setPassword('');
    setConfirm('');
    setNotice('');
    setGameId('');
  }

  return <AuthLayout>
    <div className="signup-screen">
      <header className="signup-topbar">
        <button type="button" className="signup-back" aria-label="Go back" onClick={() => window.history.length > 1 ? window.history.back() : window.location.assign('/')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
        </button>
        <h1>{t('Register')}</h1>
        <button type="button" className="signup-language" onClick={()=>setLanguage(language==='en'?'bn':'en')} aria-label={t("Change language")}>{language.toUpperCase()}</button>
      </header>

      <div className="signup-content">
        <img className="signup-brand-logo" src="/CasinProject/images/rrgd888-logo.png" alt="RRGD888" />

        <form className="signup-form signup-reference-form" onSubmit={submit}>
          <label className="signup-sr-only" htmlFor="signup-mobile">{t('Mobile Number')}</label>
          <div className="signup-phone-field">
            <span className="signup-phone-prefix">+88</span>
            <input id="signup-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder={t("Mobile Number")} aria-label={t('Mobile Number')} required />
          </div>

          <label className="signup-sr-only" htmlFor="signup-password">{t('Password')}</label>
          <input className="signup-input" id="signup-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password')} aria-label={t('Password')} required />

          <label className="signup-sr-only" htmlFor="signup-confirm">{t('Confirm Password')}</label>
          <input className="signup-input" id="signup-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('Confirm Password')} aria-label={t('Confirm Password')} required />

          <div className="signup-actions">
            <button className="signup-register-button" type="submit" disabled={loading}>{loading ? t('Please wait…') : t('Register')}</button>
            <button className="signup-reset-button" type="button" onClick={resetForm} disabled={loading}>{t('Reset')}</button>
          </div>

          {notice && <p className="signup-notice" role="status">{notice}</p>}
          {gameId && <div className="signup-game-id"><span>{t('Your Game ID')}</span><strong>{gameId}</strong></div>}
        </form>

        <div className="signup-connect">
          <p>{t("or connect with")}</p>
          <div className="signup-telegram-icon" role="img" aria-label="Telegram">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23.5 3.4 20 20.1c-.26 1.18-.96 1.47-1.94.85l-5.37-3.96-2.59 2.49c-.29.29-.53.53-1.09.53l.39-5.48L19.37 6.8c.34-.39-.08-.6-.53-.22L7.3 13.78l-5.28-1.65c-1.15-.36-1.17-1.15.24-1.7L22.9 2.6c.95-.35 1.78.23 1.47.8Z"/></svg>
          </div>
        </div>

        <p className="signup-switch">{t('Already have an account?')} <Link href="/User/Account/login/">{t('Login now')}</Link></p>
      </div>
    </div>

    <style jsx global>{`
      html[data-theme-scope="player"] body .auth-page:has(.signup-screen){
        display:block!important;box-sizing:border-box!important;width:100%!important;min-height:100svh!important;min-height:100dvh!important;
        margin:0!important;padding:0!important;overflow-x:hidden!important;
        background:radial-gradient(ellipse at 50% 34%,rgba(150,0,35,.18),transparent 58%),#080609!important;color:#FFF4F5!important;
      }
      html[data-theme-scope="player"] body .auth-page:has(.signup-screen)>.auth-card{
        display:block!important;box-sizing:border-box!important;width:100%!important;max-width:none!important;
        min-height:100svh!important;min-height:100dvh!important;margin:0!important;padding:0!important;
        border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;
      }
      .signup-screen{width:100%;min-height:100svh;min-height:100dvh;display:flex;flex-direction:column;overflow-x:clip;color:#FFF4F5}
      .signup-topbar{
        flex:0 0 50px;min-height:50px;display:grid;grid-template-columns:38px minmax(0,1fr) 38px;
        align-items:center;padding:0 10px;border-bottom:1px solid rgba(255,55,86,.22);
        background:linear-gradient(180deg,#1A0B11,#10080D);
      }
      .signup-topbar h1{margin:0;text-align:center;color:#FFF4F5;font-size:15.2px;font-weight:750}
      .signup-back{width:32px;height:32px;padding:4px;border:0;background:transparent;color:#FFF4F5;display:grid;place-items:center}
      .signup-back svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
      .signup-language{justify-self:end;min-width:32px;height:28px;padding:0 5px;border:1px solid rgba(255,55,86,.35);border-radius:5px;background:#160D12;color:#F4C75E;font-size:11px;font-weight:700}
      .signup-content{
        box-sizing:border-box;display:flex;flex:1 1 auto;flex-direction:column;justify-content:center;align-items:stretch;
        width:100%;max-width:480px;min-width:0;margin:0 auto;padding:18px 8% 16px;
      }
      .signup-brand-logo{display:block;align-self:center;width:min(68%,205px);max-width:100%;height:72px;object-fit:contain;margin:0 auto 18px}
      .signup-reference-form{display:flex;flex-direction:column;gap:0;width:100%;min-width:0;margin:0}
      .signup-sr-only{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      .signup-phone-field,.signup-input{
        box-sizing:border-box;width:100%;max-width:100%;min-width:0;height:44px;display:flex;align-items:center;
        margin:0 0 13px;padding:0 11px;border:1px solid rgba(255,55,86,.38);border-radius:8px;
        background:#080609!important;background-color:#080609!important;background-image:none!important;
        color:#FFF4F5!important;font-size:12px;box-shadow:none!important;outline:0;
      }
      .signup-phone-field{padding:0;overflow:hidden}
      .signup-phone-prefix{flex:0 0 auto;padding:0 0 0 11px;color:#FF718B;font-size:11px;font-weight:700}
      .signup-phone-field input{
        box-sizing:border-box;flex:1 1 0;width:1%;min-width:0;height:100%;padding:0 10px;border:0;
        background:transparent!important;color:#FFF4F5!important;font-size:12px;outline:0;box-shadow:none;
      }
      .signup-phone-field input::placeholder,.signup-input::placeholder{color:#BDAEB4;opacity:1}
      .signup-input:focus,.signup-phone-field:focus-within{border-color:rgba(255,55,86,.65)!important;box-shadow:none!important;outline:0!important}
      .signup-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin:25px 0 0}
      .signup-actions button{box-sizing:border-box;width:100%;min-width:0;height:44px;border-radius:8px;font-size:14px;font-weight:750}
      .signup-register-button{border:1px solid rgba(255,120,143,.58);background:linear-gradient(180deg,#FF3458,#C60035);color:#FFF;box-shadow:0 3px 12px rgba(220,0,48,.18)}
      .signup-reset-button{border:1px solid rgba(255,55,86,.38);background:#160D12;color:#E6D7DC}
      .signup-actions button:disabled{opacity:.65}
      .signup-notice{margin:12px 0 0;padding:8px 10px;border:1px solid rgba(255,55,86,.3);border-radius:7px;background:rgba(255,49,91,.08);color:#FFF4F5;font-size:11px;overflow-wrap:anywhere}
      .signup-game-id{display:flex;flex-direction:column;gap:5px;margin-top:10px;padding:10px;border:1px solid rgba(255,55,86,.38);border-radius:8px;background:#160D12;text-align:center}
      .signup-game-id span{color:#C6B8BE;font-size:11px}
      .signup-game-id strong{color:#F4C75E;font-size:16px;letter-spacing:.5px}
      .signup-connect{display:flex;flex-direction:column;align-items:center;gap:9px;margin:15px 0 0}
      .signup-connect p{margin:0;color:#FFF4F5;font-size:11px}
      .signup-telegram-icon{width:44px;height:44px;border-radius:8px;background:#229ED9;color:#fff;display:grid;place-items:center}
      .signup-telegram-icon svg{width:28px;height:28px;display:block}
      .signup-switch{margin:15px 0 0;text-align:center;color:#D7C8CE;font-size:11px}
      .signup-switch a{margin-left:3px;color:#F4C75E;font-weight:700;text-decoration:underline;text-underline-offset:3px}
      html[data-theme-scope="player"] .signup-screen :is(input,button,a):focus,
      html[data-theme-scope="player"] .signup-screen :is(input,button,a):focus-visible{outline:0!important;box-shadow:none!important}
      @media(max-width:360px){
        .signup-content{padding-left:7%;padding-right:7%}
        .signup-brand-logo{width:min(64%,190px)}
        .signup-actions{gap:9px}
      }
      @media(max-height:720px){
        .signup-content{padding-top:12px;padding-bottom:10px}
        .signup-brand-logo{height:62px;margin-bottom:12px}
        .signup-phone-field,.signup-input{height:40px;margin-bottom:10px}
        .signup-actions{margin-top:14px}
        .signup-connect{margin-top:11px;gap:7px}
        .signup-telegram-icon{width:40px;height:40px}
        .signup-switch{margin-top:11px}
      }
      @media(max-height:600px){.signup-content{justify-content:flex-start}}
    `}</style>
  </AuthLayout>;
}
