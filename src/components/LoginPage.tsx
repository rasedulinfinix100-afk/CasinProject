import { useState } from 'react';
import AuthLayout from './AuthLayout';

type Props = { onBack: () => void; onSignup: () => void };

export default function LoginPage({ onBack, onSignup }: Props) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('Login service is not connected yet. Your details have not been sent.');
  }

  return <AuthLayout title="Welcome back" subtitle="Log in with your mobile number or Game ID." onBack={onBack}>
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="login-id">Mobile number or Game ID</label>
      <input id="login-id" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Enter mobile number or GiD" required />
      <label htmlFor="login-password">Password</label>
      <input id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />
      <button className="button button-primary button-submit" type="submit">Log in <span>↗</span></button>
      {notice && <p className="form-notice" role="status">{notice}</p>}
    </form>
    <p className="auth-switch">New here? <button onClick={onSignup}>Create an account</button></p>
  </AuthLayout>;
}