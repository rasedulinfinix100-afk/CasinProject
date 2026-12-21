'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import './WithdrawalCronControl.css';

type CronState = { job_id: number; active: boolean; schedule: string };

export default function WithdrawalCronControl() {
  const [state, setState] = useState<CronState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: requestError } = await supabase.functions.invoke('withdrawal-cron-control', {
      body: { action: 'status' },
    });
    if (requestError || data?.error) {
      setError(data?.error || requestError?.message || 'Could not read Cron status.');
      setState(null);
    } else {
      setState(data as CronState);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const changeState = async () => {
    if (!state || busy) return;
    const next = !state.active;
    const prompt = next
      ? 'Withdrawal Cron চালু করবেন? Processing অবস্থায় থাকা অনুরোধগুলো আবার পরীক্ষা হবে।'
      : 'Withdrawal Cron বন্ধ করবেন? Processing অবস্থায় থাকা অনুরোধগুলো hold-এ থাকবে এবং Cron চালু না করা পর্যন্ত এগোবে না।';
    if (!window.confirm(prompt)) return;
    setBusy(true);
    setError('');
    setMessage('');
    const { data, error: requestError } = await supabase.functions.invoke('withdrawal-cron-control', {
      body: { action: 'set', enabled: next },
    });
    if (requestError || data?.error) {
      setError(data?.error || requestError?.message || 'Cron status update failed.');
    } else {
      setState(data as CronState);
      setMessage(next ? 'Withdrawal Cron সফলভাবে ON হয়েছে।' : 'Withdrawal Cron সফলভাবে OFF হয়েছে।');
    }
    setBusy(false);
  };

  return <section className="withdraw-cron-control">
    <div className="withdraw-cron-card">
      <div className="withdraw-cron-head">
        <div><span className="withdraw-cron-eyebrow">SYSTEM CONTROL / WITHDRAWAL</span><h2>Withdrawal Cron Control</h2><p>শুধু বিদ্যমান Withdrawal processing Cron চালু বা বন্ধ করুন।</p></div>
        {state && <span className={state.active ? 'withdraw-cron-status is-on' : 'withdraw-cron-status is-off'}>{state.active ? 'CRON ON' : 'CRON OFF'}</span>}
      </div>
      {loading ? <div className="withdraw-cron-loading">Cron status যাচাই হচ্ছে…</div> : state ? <>
        <div className="withdraw-cron-details">
          <div><span>Current Status</span><strong>{state.active ? 'Active' : 'Inactive'}</strong></div>
          <div><span>Job ID</span><strong>{state.job_id}</strong></div>
          <div><span>Existing Schedule</span><strong>{state.schedule}</strong></div>
        </div>
        <button className={state.active ? 'withdraw-cron-button turn-off' : 'withdraw-cron-button turn-on'} disabled={busy} onClick={() => void changeState()}>
          {busy ? 'Updating…' : state.active ? 'Turn Withdrawal Cron OFF' : 'Turn Withdrawal Cron ON'}
        </button>
      </> : <button className="withdraw-cron-button turn-on" disabled={busy} onClick={() => void refresh()}>Retry Status Check</button>}
      {error && <p className="withdraw-cron-error" role="alert">{error}</p>}
      {message && <p className="withdraw-cron-success" role="status">{message}</p>}
    </div>
    <div className="withdraw-cron-warning"><strong>গুরুত্বপূর্ণ সতর্কতা</strong><p>Cron OFF করলে নতুন Withdrawal Request বন্ধ হবে না—এটি শুধু processing request-গুলোকে পরবর্তী ধাপে নেওয়ার স্বয়ংক্রিয় কাজ থামাবে। তখন processing অবস্থার অনুরোধ এবং hold করা টাকা অপেক্ষায় থাকবে। Cron ON করলে প্রসেসিং আবার চলবে। Withdrawal API, Wallet, Turnover বা Cron schedule/command এখানে পরিবর্তন করা হয় না।</p></div>
  </section>;
}
