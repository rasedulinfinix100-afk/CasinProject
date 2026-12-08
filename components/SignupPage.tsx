'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';
import { normalizeBangladeshPhone } from '../lib/phone';

export default function SignupPage() {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const [gameId, setGameId] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setGameId('');
    if (password !== confirm) { setNotice('Passwords do not match.'); return; }
    if (!supabaseConfigReady) { setNotice('Signup is temporarily unavailable.'); return; }
    const phone = normalizeBangladeshPhone(mobile);
    if (!phone) {
      setNotice('Enter a valid Bangladesh mobile number.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({ phone, password });
      if (error) throw error;
      if (data.session && data.user) {
        const { data: profile, error: profileError } = await supabase
          .from('profiles').select('game_id').eq('id', data.user.id).single();
        if (profileError) throw profileError;
        setGameId(profile.game_id);
        setNotice('Account created successfully.');
      } else {
        setNotice('Account created. Automatic sign-in is unavailable.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="signup-mobile">Mobile number</label>
      <div className="phone-field">
        <span className="phone-prefix">+88</span>
        <input id="signup-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01XXXXXXXXX" required />
      </div>
      <label htmlFor="signup-password">Password</label>
      <input id="signup-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required />
      <label htmlFor="signup-confirm">Confirm password</label>
      <input id="signup-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm password" required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : 'Create account'}</button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {gameId && <div className="game-id-result"><span>Your Game ID</span><strong>{gameId}</strong></div>}
      <p className="auth-switch">Already registered? <a href="/CasinProject/User/Account/login/">Log in</a></p>
    </form>
  </AuthLayout>;
}
