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
    <form className="auth-form login-form" onSubmit={submit}>
      <label htmlFor="login-id">{t('Mobile number or Game ID')}</label>
      <div className={`phone-field ${isGameId ? 'game-id-field' : ''}`}>
        {!isGameId && <span className="phone-prefix">+88</span>}
        <input id="login-id" autoComplete="username" inputMode={isGameId ? 'text' : 'tel'} value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={isGameId ? 'GiD123456789' : '01XXXXXXXXX'} required />
      </div>
      <label htmlFor="login-password">{t('Password')}</label>
      <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Password')} required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? t('Please wait…') : t('Log in')}</button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <p className="auth-switch">{t('New account?')} <a href="/CasinProject/User/Account/signup/">{t('Sign up')}</a></p>
    </form>
    <style jsx global>{`\n
      /* RRGD888 Casino Red/Black login theme — visual only. */
      html[data-theme-scope="player"] .auth-page:has(.login-form) {
        background: radial-gradient(ellipse at 50% 0%,rgba(117,8,28,.22),transparent 42%),#080609 !important;
        color:#FFF4F5 !important;
      }
      html[data-theme-scope="player"] .auth-page:has(.login-form) .auth-card {
        background:linear-gradient(145deg,#1B1017,#100B10 72%) !important;
        border:1px solid rgba(255,55,86,.38) !important;
        box-shadow:0 10px 28px rgba(0,0,0,.3),0 0 18px rgba(220,0,48,.08) !important;
      }
      html[data-theme-scope="player"] .login-form label,
      html[data-theme-scope="player"] .login-form input,
      html[data-theme-scope="player"] .login-form .phone-prefix {
        color:#FFF4F5 !important;
      }
      html[data-theme-scope="player"] .login-form input,
      html[data-theme-scope="player"] .login-form .phone-field {
        background:#0B080B !important;
        border-color:rgba(255,55,86,.32) !important;
      }
      html[data-theme-scope="player"] .login-form input:focus,
      html[data-theme-scope="player"] .login-form .phone-field:focus-within {
        border-color:#FF315B !important;
        box-shadow:0 0 0 2px rgba(255,49,91,.15) !important;
      }
      html[data-theme-scope="player"] .login-form .button-submit {
        background:linear-gradient(100deg,#F21D49,#B90032) !important;
        border-color:rgba(255,120,143,.45) !important;color:#FFF !important;
        box-shadow:0 4px 14px rgba(220,0,48,.24) !important;
      }
      html[data-theme-scope="player"] .login-form .auth-switch {color:#C6B8BE !important;}
      html[data-theme-scope="player"] .login-form .auth-switch a {color:#F4C75E !important;}
      html[data-theme-scope="player"] .login-form .form-notice {color:#FFF4F5 !important;}
      html[data-theme-scope="player"] .login-form :is(input,button,a):focus-visible {
        outline:2px solid #F4C75E !important;outline-offset:2px !important;
      }
\n    `}</style>
  </AuthLayout>;
}
