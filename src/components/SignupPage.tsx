import { useState } from 'react';
import AuthLayout from './AuthLayout';
import { supabase, supabaseConfigReady } from '../lib/supabase';

type Props = { onBack: () => void; onLogin: () => void };

export default function SignupPage({ onBack, onLogin }: Props) {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  const [gameId, setGameId] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setGameId('');
    if (password !== confirm) { setNotice('Passwords do not match.'); return; }
    if (!supabaseConfigReady) { setNotice('Signup is not configured yet. Please try again later.'); return; }
    const phone = mobile.trim().replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      setNotice('Enter your mobile number in international format, for example +8801XXXXXXXXX.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({ phone, password });
      if (error) throw error;
      if (data.session) {
        const { data: profile, error: profileError } = await supabase
          .from('profiles').select('game_id').eq('id', data.user.id).single();
        if (profileError) throw profileError;
        setGameId(profile.game_id);
        setNotice('Account created successfully. Save your Game ID.');
      } else {
        setNotice('Registration started. Verify your mobile number using the SMS confirmation to activate your account.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to create account. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout title="Create your account" subtitle="Register with your mobile number. Your unique Game ID is generated automatically." onBack={onBack}>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="signup-mobile">Mobile number</label>
      <input id="signup-mobile" type="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+8801XXXXXXXXX" required />
      <label htmlFor="signup-password">Password</label>
      <input id="signup-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" required />
      <label htmlFor="signup-confirm">Confirm password</label>
      <input id="signup-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Enter password again" required />
      <button className="button button-primary button-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : 'Create account'} <span>↗</span></button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {gameId && <div className="game-id-result"><span>Your Game ID</span><strong>{gameId}</strong></div>}
    </form>
    <p className="auth-switch">Already have an account? <button onClick={onLogin}>Log in</button></p>
  </AuthLayout>;
}
