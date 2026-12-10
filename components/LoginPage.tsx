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
    <style jsx global>{`
      /* Login-only palette alignment; Signup remains untouched. */
      html[data-theme-scope="player"] .auth-page:has(.login-form) {
        background: #080D18 !important;
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .auth-page:has(.login-form) .auth-card {
        background: #151F31 !important;
        border-color: #29364B !important;
      }
      html[data-theme-scope="player"] .login-form label,
      html[data-theme-scope="player"] .login-form input,
      html[data-theme-scope="player"] .login-form .phone-prefix {
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .login-form input,
      html[data-theme-scope="player"] .login-form .phone-field {
        border-color: #29364B !important;
      }
      html[data-theme-scope="player"] .login-form input:focus,
      html[data-theme-scope="player"] .login-form .phone-field:focus-within {
        border-color: #64748B !important;
        box-shadow: 0 0 0 2px rgba(100,116,139,.12) !important;
      }
      html[data-theme-scope="player"] .login-form .button-submit {
        background: #3563EB !important;
        border-color: #3563EB !important;
        color: #F5F7FC !important;
      }
      html[data-theme-scope="player"] .login-form .auth-switch {
        color: #AAB5C7 !important;
      }
      html[data-theme-scope="player"] .login-form .auth-switch a {
        color: #F5F7FC !important;
      }
    `}</style>
  </AuthLayout>;
}
