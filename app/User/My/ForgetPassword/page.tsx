'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../../../lib/supabase';

type Step = 1 | 2 | 3;

export default function ForgetPasswordPage() {
  const [step, setStep] = useState<Step>(1);
  const [gameId, setGameId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [birthday, setBirthday] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [token, setToken] = useState('');
  const [notice, setNotice] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function submitIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setSuccess('');
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('auth-forgot-password', {
        body: {
          action: 'verify_identity',
          game_id: gameId.trim(),
          full_name: fullName.trim(),
          email: email.trim(),
        },
      });
      if (error) throw error;
      if (!data?.token) throw new Error(data?.error || 'The information could not be verified.');
      setToken(data.token);
      setStep(2);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to verify account information.');
    } finally {
      setLoading(false);
    }
  }

  async function submitBirthday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setSuccess('');
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('auth-forgot-password', {
        body: { action: 'verify_birthday', token, birthday },
      });
      if (error) throw error;
      if (!data?.token) throw new Error(data?.error || 'Birthday verification failed.');
      setToken(data.token);
      setStep(3);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to verify birthday.');
    } finally {
      setLoading(false);
    }
  }

  async function submitNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setSuccess('');
    if (password.length < 8 || password.length > 128) {
      setNotice('Password must be between 8 and 128 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setNotice('The passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('auth-forgot-password', {
        body: { action: 'reset_password', token, password },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Password reset failed.');
      setSuccess('Your password has been changed successfully.');
      setToken('');
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="forgot-password-page">
      <section className="forgot-password-card">
        <header className="forgot-password-header">
          <Link href="/User/Account/login/" className="forgot-back" aria-label="Back to login">‹</Link>
          <span className="forgot-header-space" />
          <span className="forgot-header-space" />
        </header>

        <div className="forgot-content">
          <h1>Forget Password</h1>

          <div className="forgot-progress" aria-label={'Step ' + step + ' of 3'}>
            {[1, 2, 3].map((item) => <span key={item} className={item <= step ? 'active' : ''} />)}
          </div>
          <div className="forgot-step-label">STEP {step} OF 3</div>

          {step === 1 && (
            <form className="forgot-form" onSubmit={submitIdentity}>
              <label htmlFor="forgot-game-id">Game ID</label>
              <input id="forgot-game-id" value={gameId} onChange={(e) => setGameId(e.target.value)} placeholder="Enter your Game ID" autoComplete="username" required />
              <label htmlFor="forgot-full-name">Name</label>
              <input id="forgot-full-name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter your registered name" autoComplete="name" required />
              <label htmlFor="forgot-email">Email Address</label>
              <input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your registered email" autoComplete="email" required />
              <button className="forgot-submit" type="submit" disabled={loading}>{loading ? 'Verifying…' : 'Next'}</button>
            </form>
          )}

          {step === 2 && (
            <form className="forgot-form" onSubmit={submitBirthday}>
              <label htmlFor="forgot-birthday">Birthday</label>
              <input id="forgot-birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} max={new Date().toISOString().slice(0, 10)} required />
              <button className="forgot-submit" type="submit" disabled={loading}>{loading ? 'Checking…' : 'Confirm'}</button>
            </form>
          )}

          {step === 3 && !success && (
            <form className="forgot-form" onSubmit={submitNewPassword}>
              <label htmlFor="forgot-new-password">New Password</label>
              <div className="forgot-password-input">
                <input id="forgot-new-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter new password" autoComplete="new-password" minLength={8} maxLength={128} required />
                <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'HIDE' : 'SHOW'}</button>
              </div>
              <label htmlFor="forgot-confirm-password">Confirm New Password</label>
              <div className="forgot-password-input">
                <input id="forgot-confirm-password" type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" minLength={8} maxLength={128} required />
                <button type="button" onClick={() => setShowConfirmPassword(v => !v)} aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}>{showConfirmPassword ? 'HIDE' : 'SHOW'}</button>
              </div>
              <button className="forgot-submit" type="submit" disabled={loading}>{loading ? 'Updating…' : 'Reset Password'}</button>
            </form>
          )}

          {notice && <p className="forgot-notice" role="alert">{notice}</p>}
          {success && <div className="forgot-success" role="status"><strong>✓</strong><span>{success}</span><Link href="/User/Account/login/">Back to Login</Link></div>}
          <p className="forgot-footer"><Link href="/User/Account/login/">Back to Login</Link></p>
        </div>
      </section>

      <style jsx global>{`
        .forgot-password-page{min-height:100svh;width:100%;display:flex;justify-content:center;align-items:stretch;background:radial-gradient(ellipse at 50% 22%,rgba(255,0,45,.16),transparent 48%),#080507;color:#fff}
        .forgot-password-card{width:100%;max-width:480px;min-height:100svh;background:linear-gradient(180deg,rgba(24,0,5,.98),rgba(10,4,8,.97) 62%,#080507);border-left:1px solid rgba(255,35,70,.12);border-right:1px solid rgba(255,35,70,.12)}
        .forgot-password-header{height:58px;display:grid;grid-template-columns:44px 1fr 44px;align-items:center;padding:0 13px;border-bottom:1px solid rgba(255,35,70,.55);background:linear-gradient(180deg,rgba(24,0,5,.98),rgba(10,4,8,.97))}
        .forgot-back{width:34px;height:34px;display:grid;place-items:center;color:#fff;text-decoration:none;font-size:31px;line-height:1;border-radius:8px}
        .forgot-brand{display:flex;justify-content:center;align-items:center;gap:8px;color:#fff;font-size:13px;font-weight:800;letter-spacing:1.2px}
        .forgot-brand b{color:#FF1744}.forgot-crown{color:#FF1744;font-size:23px;text-shadow:0 0 12px #FF304D}
        .forgot-header-space{width:34px}
        .forgot-content{width:100%;max-width:390px;margin:0 auto;padding:34px 25px 28px}
        .forgot-emblem{width:58px;height:58px;margin:0 auto 12px;display:grid;place-items:center;border:1px solid rgba(255,23,68,.65);border-radius:17px;background:linear-gradient(145deg,#3A0009,#171015);color:#FF1744;font-size:31px;box-shadow:0 0 25px rgba(255,0,45,.18),0 0 20px rgba(255,23,68,.14)}
        .forgot-kicker{margin:0;text-align:center;color:#FF536D;font-size:9px;font-weight:800;letter-spacing:2.4px}
        .forgot-content h1{margin:7px 0 4px;text-align:center;color:#fff;font-size:23px;font-weight:850;letter-spacing:-.5px}
        .forgot-subtitle{margin:0;text-align:center;color:#BCB1B5;font-size:12px}
        .forgot-progress{display:flex;gap:7px;margin:25px 0 8px}
        .forgot-progress span{height:4px;flex:1;border-radius:99px;background:#24131A}
        .forgot-progress span.active{background:linear-gradient(90deg,#FF536D,#FF1744,#C90032);box-shadow:0 0 10px rgba(255,0,45,.32)}
        .forgot-step-label{text-align:right;color:#BCB1B5;font-size:9px;font-weight:800;letter-spacing:1.2px;margin-bottom:20px}
        .forgot-form{display:flex;flex-direction:column;gap:8px}
        .forgot-form label{margin-top:7px;color:#fff;font-size:12px;font-weight:700}
         .forgot-form input{width:100%;height:47px;padding:0 13px;border:1px solid rgba(255,30,67,.65);border-radius:9px;background:linear-gradient(180deg,#171015,#100D13);color:#fff;font-size:13px;outline:none;color-scheme:dark}
        .forgot-form input::placeholder{color:#BCB1B5}
        .forgot-password-page,.forgot-password-card,.forgot-password-card *{-webkit-tap-highlight-color:transparent}
        .forgot-form input,.forgot-password-input,.forgot-password-input input,.forgot-password-input button{accent-color:#FF1744}
        .forgot-form input,.forgot-form input:focus,.forgot-form input:focus-visible,.forgot-form input:active,.forgot-form input:-webkit-autofill,.forgot-form input:-webkit-autofill:focus,.forgot-form input:-webkit-autofill:active{border-color:#FF1744!important;outline:0!important;box-shadow:0 0 0 1px rgba(255,23,68,.28)!important}
        .forgot-form input:-webkit-autofill,.forgot-form input:-webkit-autofill:hover,.forgot-form input:-webkit-autofill:focus,.forgot-form input:-webkit-autofill:active{-webkit-text-fill-color:#fff!important;-webkit-box-shadow:0 0 0 1000px #171015 inset,0 0 0 1px rgba(255,23,68,.28)!important;box-shadow:0 0 0 1000px #171015 inset,0 0 0 1px rgba(255,23,68,.28)!important}
        .forgot-password-input:focus-within{border-color:#FF1744!important;outline:0!important;box-shadow:0 0 0 1px rgba(255,23,68,.28)!important}
        .forgot-password-input input:focus,.forgot-password-input input:focus-visible{outline:0!important;box-shadow:none!important}
        .forgot-form input[type="date"]::-webkit-calendar-picker-indicator{filter:invert(24%) sepia(95%) saturate(6000%) hue-rotate(330deg) brightness(105%)}

        .forgot-form input:-webkit-autofill,.forgot-form input:-webkit-autofill:hover,.forgot-form input:-webkit-autofill:focus{-webkit-text-fill-color:#fff!important;-webkit-box-shadow:0 0 0 1000px #171015 inset!important;box-shadow:0 0 0 1000px #171015 inset!important;border:1px solid rgba(255,30,67,.75)!important;caret-color:#fff;transition:background-color 9999s ease-out 0s}
        .forgot-form input:focus-visible{border-color:#FF1744!important;outline:1px solid rgba(255,23,68,.35)!important;outline-offset:1px}
        .forgot-form input:focus{border-color:#FF1744!important;outline:none;box-shadow:0 0 0 2px rgba(255,23,68,.2)!important}
        .forgot-password-input{display:flex;align-items:center;border:1px solid rgba(255,30,67,.45);border-radius:9px;background:#171015;overflow:hidden}
        .forgot-password-input:focus-within{border-color:#FF1744}
        .forgot-password-input input{border:0;border-radius:0;box-shadow:none!important;min-width:0}
        .forgot-password-input button{height:44px;padding:0 11px;border:0;background:transparent;color:#FF536D;font-size:9px;font-weight:800;letter-spacing:.6px}
        .forgot-submit{height:48px;margin-top:17px;border:1px solid #FF7188;border-radius:9px;background:linear-gradient(180deg,#FF536D 0%,#FF1744 58%,#C90032 100%);color:#FFFFFF;font-size:14px;font-weight:900;box-shadow:0 5px 17px rgba(255,23,68,.28)}
        .forgot-submit:disabled{opacity:.65;cursor:wait}
        .forgot-notice{margin:14px 0 0;padding:10px 12px;border:1px solid rgba(255,23,68,.42);border-radius:8px;background:rgba(255,23,68,.09);color:#FF9AAA;font-size:11px;line-height:1.5}
        .forgot-success{margin-top:18px;padding:17px 14px;display:flex;flex-direction:column;align-items:center;gap:10px;border:1px solid rgba(0,227,75,.35);border-radius:10px;background:rgba(0,200,60,.07);color:#fff;text-align:center;font-size:13px}
        .forgot-success strong{color:#00E34B;font-size:27px}.forgot-success a{color:#FF536D;font-weight:800;text-decoration:none}
        .forgot-footer{margin:24px 0 0;text-align:center;font-size:12px}
        .forgot-footer a{color:#FF536D;text-decoration:none;font-weight:700}
        @media(max-width:390px){.forgot-content{padding:27px 21px 22px}.forgot-emblem{width:52px;height:52px}.forgot-content h1{font-size:21px}.forgot-form input{height:44px}.forgot-submit{height:45px}}
        @media(max-height:690px){.forgot-content{padding-top:19px}.forgot-emblem{width:46px;height:46px;margin-bottom:8px}.forgot-progress{margin-top:17px}.forgot-step-label{margin-bottom:12px}.forgot-form{gap:5px}.forgot-form label{margin-top:4px}.forgot-submit{margin-top:11px}}
      `}</style>
    </main>
  );
}
