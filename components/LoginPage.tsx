'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';
import { normalizeBangladeshPhone } from '../lib/phone';
import {useLanguage} from './LanguageProvider';

export default function LoginPage() {
  const router = useRouter();
  const {t}=useLanguage();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const isGameId = /^gid/i.test(identifier.trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    if (!supabaseConfigReady) {
      setNotice('Login is temporarily unavailable.');
      return;
    }
    const value = identifier.trim();
    if (!isGameId && !normalizeBangladeshPhone(value)) {
      setNotice('Enter a valid Bangladesh mobile number or Game ID.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('auth-account-login', {
        body: { identifier: value, password },
      });
      if (error) throw error;
      if (!data?.access_token || !data?.refresh_token) throw new Error('Invalid login details.');
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessionError) throw sessionError;
      router.replace('/');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout>
    <div className="login-screen">
      <header className="login-topbar">
        <button type="button" className="login-back" aria-label="Go back" onClick={() => router.back()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
        </button>
        <h1>{t('Login')}</h1>
        <span className="login-topbar-spacer" />
      </header>

      <div className="login-content">
        <img className="login-brand-logo" src="/CasinProject/images/rrgd888-logo.png" alt="RRGD888" />

        <form className="auth-form login-form" onSubmit={submit}>
          <label className="login-sr-only" htmlFor="login-id">{t('Mobile number or Game ID')}</label>
          <div className={`phone-field login-input-shell ${isGameId ? 'game-id-field' : ''}`}>
            {!isGameId && <span className="phone-prefix">+88</span>}
            <input id="login-id" autoComplete="username" inputMode={isGameId ? 'text' : 'tel'} value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={isGameId ? 'GiD123456789' : 'Mobile number or Game ID'} aria-label={t('Mobile number or Game ID')} required />
          </div>

          <label className="login-sr-only" htmlFor="login-password">{t('Password')}</label>
          <div className="login-password-shell">
            <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password')} aria-label={t('Password')} required />
            <button className="login-password-toggle" type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 9 5.5 9 7a9.8 9.8 0 01-3.1 4.2M6.2 6.2C4.1 7.6 3 10.1 3 12c0 1.5 3.8 7 9 7 1 0 1.9-.2 2.8-.6" /></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.4 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.6" /></svg>}
            </button>
          </div>

          <div className="login-options">
            <label className="login-remember">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              <span className="login-checkmark" aria-hidden="true" />
              <span>Remember</span>
            </label>
            <span className="login-forgot" aria-label="Password recovery is not available yet">Forgot password?</span>
          </div>

          <button className="button button-primary button-submit" type="submit" disabled={loading}>
            {loading ? t('Please wait…') : t('Login')}
          </button>
          {notice && <p className="form-notice" role="status">{notice}</p>}
        </form>

        <div className="login-connect">
          <p>or connect with</p>
          <div className="login-telegram-icon" role="img" aria-label="Telegram">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M23.5 3.4 20 20.1c-.26 1.18-.96 1.47-1.94.85l-5.37-3.96-2.59 2.49c-.29.29-.53.53-1.09.53l.39-5.48L19.37 6.8c.34-.39-.08-.6-.53-.22L7.3 13.78l-5.28-1.65c-1.15-.36-1.17-1.15.24-1.7L22.9 2.6c.95-.35 1.78.23 1.47.8Z"/>
            </svg>
          </div>
        </div>
        <p className="login-signup">{t('No account yet?')} <a href="/CasinProject/User/Account/signup/">{t('Sign Up')}</a></p>
      </div>
    </div>

    <style jsx global>{`
      /* Flat full-screen layout overrides: no centered card frame. */
      .auth-page:has(.login-screen){
        min-height:100svh!important;width:100%!important;padding:0!important;margin:0!important;
        display:block!important;overflow-x:hidden!important;align-items:stretch!important;justify-content:flex-start!important;
        background:radial-gradient(ellipse at 50% 35%,rgba(150,0,35,.18),transparent 58%),#080609!important;
        color:#FFF4F5!important;
      }
      .auth-page:has(.login-screen) .auth-card{
        width:100%!important;max-width:none!important;min-height:100svh!important;
        margin:0!important;padding:0!important;border:0!important;border-radius:0!important;
        background:transparent!important;box-shadow:none!important;
      }
      .login-screen{width:100%;min-height:100svh;border:0;outline:0}
      .login-topbar{min-height:64px!important;border:0!important;border-bottom:1px solid rgba(255,55,86,.22)!important;box-shadow:none!important}
      .login-content{width:min(100%,480px)!important;padding:clamp(42px,7vh,64px) 11.2% 34px!important}
      .login-brand-logo{width:min(74%,245px)!important;height:96px!important;margin-bottom:clamp(34px,6vh,52px)!important}
      .login-connect{display:flex;flex-direction:column;align-items:center;gap:18px;margin:30px 0 0}
      .login-connect p{margin:0;color:#FFF4F5;font-size:14px;line-height:1.4}
      .login-telegram-icon{
        width:58px;height:58px;border-radius:10px;background:#229ED9;color:#fff;
        display:grid;place-items:center;box-shadow:0 3px 10px rgba(0,0,0,.18);
      }
      .login-telegram-icon svg{width:36px;height:36px;display:block}
      .login-signup{margin-top:30px!important}
      @media(max-width:390px){
        .login-content{padding-left:11%!important;padding-right:11%!important}
        .login-brand-logo{height:90px!important;margin-bottom:30px!important}
        .login-connect{margin-top:25px;gap:15px}
        .login-telegram-icon{width:54px;height:54px}
        .login-telegram-icon svg{width:33px;height:33px}
      }
      @media(max-height:700px){
        .login-content{padding-top:28px!important}
        .login-brand-logo{height:76px!important;margin-bottom:22px!important}
        .login-connect{margin-top:20px;gap:12px}
        .login-signup{margin-top:20px!important}
      }

      /* User-requested 20% compact sizing for every login content element. */
      .login-topbar{min-height:51px!important;grid-template-columns:38px 1fr 38px!important;padding:0 11px!important}
      .login-topbar h1{font-size:15.2px!important}
      .login-back{width:32px!important;height:32px!important;padding:5px!important}
      .login-back svg{width:21.6px!important;height:21.6px!important}
      .login-topbar-spacer{width:32px!important}
      .login-content{zoom:.8!important;width:min(125%,600px)!important;max-width:600px!important}
      /* Reference-matched login layout using the existing RRGD888 site palette. */
      html[data-theme-scope="player"] .auth-page:has(.login-screen) {
        min-height:100svh;padding:0;display:block;overflow-x:hidden;
        background:radial-gradient(ellipse at 50% 34%,rgba(150,0,35,.22),transparent 55%),#080609 !important;
        color:#FFF4F5 !important;
      }
      html[data-theme-scope="player"] .auth-page:has(.login-screen) .auth-card {
        width:100%;max-width:none;min-height:100svh;padding:0;border:0;border-radius:0;
        background:transparent !important;box-shadow:none !important;
      }
      .login-screen{min-height:100svh;display:flex;flex-direction:column}
      .login-topbar{
        min-height:62px;display:grid;grid-template-columns:48px 1fr 48px;align-items:center;
        padding:0 14px;border-bottom:1px solid rgba(255,55,86,.25);
        background:linear-gradient(180deg,#1A0B11,#10080D);
      }
      .login-topbar h1{margin:0;text-align:center;color:#FFF4F5;font-size:19px;font-weight:750;letter-spacing:.1px}
      .login-back{width:40px;height:40px;padding:7px;border:0;background:transparent;color:#FFF4F5;display:grid;place-items:center}
      .login-back svg{width:27px;height:27px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
      .login-topbar-spacer{width:40px}
      .login-content{
        width:min(100%,480px);margin:0 auto;padding:clamp(44px,9vh,86px) 11.2% 38px;
        display:flex;flex-direction:column;align-items:stretch;flex:1;
      }
      .login-brand-logo{display:block;width:min(72%,235px);height:108px;object-fit:contain;align-self:center;margin:0 auto clamp(38px,8vh,76px)}
      .login-form{gap:0}
      .login-sr-only{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      .login-input-shell,.login-password-shell{
        width:100%;height:56px;display:flex;align-items:center;overflow:hidden;
        border:1px solid rgba(255,55,86,.34);border-radius:10px;
        background:linear-gradient(180deg,#160D12,#10090D);
        box-shadow:inset 0 1px 5px rgba(0,0,0,.22),0 0 9px rgba(255,0,45,.05);
      }
      .login-input-shell{margin-bottom:28px}
      .login-form .login-input-shell input,.login-password-shell input{
        width:100%;height:100%;min-width:0;padding:0 15px;border:0;border-radius:0;
        background:transparent!important;color:#FFF4F5!important;box-shadow:none!important;
        font-size:15px;letter-spacing:.25px;outline:none;
      }
      .login-form .login-input-shell input::placeholder,.login-password-shell input::placeholder{color:#BDAEB4;opacity:1}
      .login-input-shell .phone-prefix{height:100%;padding:0 0 0 15px;display:flex;align-items:center;color:#FF718B!important;font-size:14px;font-weight:700}
      .login-input-shell:focus-within,.login-password-shell:focus-within{border-color:#FF315B;box-shadow:0 0 0 2px rgba(255,49,91,.13)}
      .login-password-shell{margin-bottom:24px}
      .login-password-toggle{flex:0 0 48px;height:100%;display:grid;place-items:center;border:0;background:transparent;color:#C9AEB7}
      .login-password-toggle svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
      .login-options{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 30px}
      .login-remember{display:inline-flex;align-items:center;gap:9px;color:#FFF4F5;font-size:14px;cursor:pointer}
      .login-remember input{position:absolute;opacity:0;width:1px;height:1px}
      .login-checkmark{width:19px;height:19px;display:inline-grid;place-items:center;border:1px solid rgba(255,55,86,.75);border-radius:4px;background:#10090D}
      .login-remember input:checked+.login-checkmark{background:#FF315B;border-color:#FF315B}
      .login-remember input:checked+.login-checkmark:after{content:"";width:5px;height:9px;border:solid white;border-width:0 2px 2px 0;transform:rotate(45deg);margin-top:-2px}
      .login-forgot{color:#F4C75E;font-size:13px;font-weight:650;text-decoration:underline;text-underline-offset:3px}
      .login-form .button-submit{
        width:100%;height:54px;margin:0;border-radius:9px;
        background:linear-gradient(180deg,#FF3458,#C60035)!important;
        border:1px solid rgba(255,120,143,.58)!important;color:#FFF!important;
        font-size:17px;font-weight:750;box-shadow:0 4px 15px rgba(220,0,48,.2)!important;
      }
      .login-form .button-submit:disabled{opacity:.7}
      .login-form .form-notice{margin-top:14px;color:#FFF4F5;background:rgba(255,49,91,.1);border:1px solid rgba(255,49,91,.22)}
      .login-signup{margin:32px 0 0;text-align:center;color:#D7C8CE;font-size:14px}
      .login-signup a{color:#F4C75E;font-weight:700;text-decoration:underline;text-underline-offset:3px;margin-left:4px}
      html[data-theme-scope="player"] .login-screen :is(button,a,input):focus-visible{outline:2px solid #F4C75E!important;outline-offset:3px!important}
      @media(max-width:390px){
        .login-topbar{min-height:58px}
        .login-content{padding-left:11%;padding-right:11%;padding-top:clamp(38px,8vh,68px)}
        .login-brand-logo{height:96px;margin-bottom:clamp(34px,7vh,60px)}
        .login-input-shell,.login-password-shell{height:53px}
        .login-input-shell{margin-bottom:24px}
        .login-password-shell{margin-bottom:21px}
        .login-options{margin-bottom:26px}
        .login-form .button-submit{height:51px}
        .login-signup{margin-top:29px}
      }
      @media(max-height:700px){
        .login-content{padding-top:28px}
        .login-brand-logo{height:78px;margin-bottom:25px}
        .login-input-shell{margin-bottom:17px}
        .login-password-shell{margin-bottom:16px}
        .login-options{margin-bottom:18px}
        .login-signup{margin-top:22px}
      }
    `}</style>
  </AuthLayout>;
}
