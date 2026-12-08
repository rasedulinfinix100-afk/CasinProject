import { useState } from 'react';
import AuthLayout from './AuthLayout';

type Props = { onBack: () => void; onLogin: () => void };

export default function SignupPage({ onBack, onLogin }: Props) {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) { setNotice('Passwords do not match.'); return; }
    setNotice('Signup service is not connected yet. Your details have not been sent.');
  }

  return <AuthLayout title="Create your account" subtitle="Join in a few simple steps. Your unique Game ID will be created during registration." onBack={onBack}>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="signup-mobile">Mobile number</label>
      <input id="signup-mobile" type="tel" autoComplete="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Enter your mobile number" required />
      <label htmlFor="signup-password">Password</label>
      <input id="signup-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" required />
      <label htmlFor="signup-confirm">Confirm password</label>
      <input id="signup-confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Enter password again" required />
      <button className="button button-primary button-submit" type="submit">Create account <span>↗</span></button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
    </form>
    <p className="auth-switch">Already have an account? <button onClick={onLogin}>Log in</button></p>
  </AuthLayout>;
}