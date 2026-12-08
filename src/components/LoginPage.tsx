import { useState } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';

type Props = { onBack: () => void; onSignup: () => void };

export default function LoginPage({ onBack, onSignup }: Props) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    if (!supabaseConfigReady) {
      setNotice('Login is not configured yet. Please try again later.');
      return;
    }
    setLoading(true);
    try {
      const value = identifier.trim();
      if (/^GiD\d{9}$/i.test(value)) {
        const { data, error } = await supabase.functions.invoke('auth-gid-login', {
          body: { gameId: value, password },
        });
        if (error) throw error;
        if (!data?.access_token || !data?.refresh_token) throw new Error('Login failed. Please check your details.');
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });
        if (sessionError) throw sessionError;
      } else {
        const phone = value.replace(/[\s()-]/g, '');
        if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
          throw new Error('Enter your mobile number in international format, for example +8801XXXXXXXXX.');
        }
        const { error } = await supabase.auth.signInWithPassword({ phone, password });
        if (error) throw error;
      }
      setNotice('Login successful.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to log in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout title="Welcome back" subtitle="Log in with your mobile number or Game ID." onBack={onBack}>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="login-id">Mobile number or Game ID</label>
      <input id="login-id" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Mobile number (+880...) or GiD..." required />
      <label htmlFor="login-password">Password</label>
      <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : 'Log in'} <span>↗</span></button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
    </form>
    <p className="auth-switch">New here? <button onClick={onSignup}>Create an account</button></p>
  </AuthLayout>;
}
