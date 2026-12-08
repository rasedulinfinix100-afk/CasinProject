'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';
import { normalizeBangladeshPhone } from '../lib/phone';

export default function LoginPage() {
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
    setLoading(true);
    try {
      const value = identifier.trim();
      if (/^GiD\\d{9}$/i.test(value)) {
        const { data, error } = await supabase.functions.invoke('auth-gid-login', {
          body: { gameId: value, password },
        });
        if (error) throw error;
        if (!data?.access_token || !data?.refresh_token) throw new Error('Invalid login details.');
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });
        if (sessionError) throw sessionError;
      } else {
        const phone = normalizeBangladeshPhone(value);
        if (!phone) throw new Error('Enter a valid Bangladesh mobile number.');
        const { error } = await supabase.auth.signInWithPassword({ phone, password });
        if (error) throw error;
      }
      setNotice('Logged in successfully.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="login-id">Mobile number or Game ID</label>
      <div className={`phone-field ${isGameId ? 'game-id-field' : ''}`}>
        {!isGameId && <span className="phone-prefix">+88</span>}
        <input id="login-id" autoComplete="username" inputMode={isGameId ? 'text' : 'tel'} value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={isGameId ? 'GiD123456789' : '01XXXXXXXXX'} required />
      </div>
      <label htmlFor="login-password">Password</label>
      <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : 'Log in'}</button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <p className="auth-switch">New account? <a href="/CasinProject/User/Account/signup/">Sign up</a></p>
    </form>
  </AuthLayout>;
}
