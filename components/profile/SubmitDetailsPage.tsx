'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import ProfileTopBar from './ProfileTopBar';
import './SubmitDetailsPage.css';

type Details = {
  full_name: string;
  phone: string;
  email: string;
  full_address: string;
  birth_date: string;
  submitted_at: string;
};

export default function SubmitDetailsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [details, setDetails] = useState<Details | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        router.replace('/User/Account/login/');
        return;
      }
      const [{ data: profile, error: profileError }, { data: saved, error: detailsError }] = await Promise.all([
        supabase.from('profiles').select('phone').eq('id', user.id).maybeSingle(),
        supabase.from('user_account_details').select('full_name, phone, email, full_address, birth_date, submitted_at').eq('user_id', user.id).maybeSingle(),
      ]);
      if (!active) return;
      if (profileError) setError('Unable to load the registered mobile number.');
      else setPhone(profile?.phone ?? '');
      if (detailsError && detailsError.code !== 'PGRST116' && detailsError.code !== '42P01') {
        setError('Unable to load submitted details. Please try again later.');
      }
      setUserId(user.id);
      setDetails(saved ?? null);
      setLoading(false);
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/User/Account/login/');
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || details || saving) return;
    setError('');
    setSuccess('');
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      user_id: userId,
      full_name: String(form.get('full_name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim().toLowerCase(),
      full_address: String(form.get('full_address') ?? '').trim(),
      birth_date: String(form.get('birth_date') ?? ''),
    };
    const { error: insertError } = await supabase.from('user_account_details').insert(payload);
    if (insertError) {
      setError(insertError.code === '23505'
        ? 'Your details have already been submitted. They cannot be changed.'
        : 'Submission failed. Please check your information and try again.');
      setSaving(false);
      return;
    }
    const { data: saved } = await supabase.from('user_account_details')
      .select('full_name, phone, email, full_address, birth_date, submitted_at')
      .eq('user_id', userId).maybeSingle();
    setDetails(saved ?? { ...payload, phone, submitted_at: new Date().toISOString() });
    setSuccess('Your details have been submitted and locked successfully.');
    setSaving(false);
  }

  if (loading) {
    return <main className="submit-details-page"><ProfileTopBar/><div className="details-loading">Loading your account details…</div></main>;
  }

  return (
    <main className="submit-details-page">
      <ProfileTopBar />
      <section className="details-card">
        <div className="details-heading">
          <h2>Personal Details</h2>
          <p>Submit your account information carefully. Once submitted, only an administrator can change it.</p>
        </div>

        {details ? (
          <div className="details-readonly">
            <div className="details-lock"><span>✓</span><div><strong>Details submitted</strong><small>Your information is locked and cannot be edited by your account.</small></div></div>
            <Detail label="Full Name" value={details.full_name}/>
            <Detail label="Mobile Number" value={details.phone || phone}/>
            <Detail label="Email Address" value={details.email}/>
            <Detail label="Full Address" value={details.full_address}/>
            <Detail label="Birth Date" value={details.birth_date}/>
            <p className="details-admin-note">For corrections, please contact an administrator.</p>
          </div>
        ) : (
          <form className="details-form" onSubmit={handleSubmit}>
            <label htmlFor="full_name">Full Name</label>
            <input id="full_name" name="full_name" type="text" minLength={2} maxLength={120} autoComplete="name" placeholder="Enter your full name" required/>
            <label htmlFor="phone">Mobile Number</label>
            <input id="phone" type="tel" value={phone || 'Loading registered number…'} readOnly disabled/>
            <label htmlFor="email">Email Address</label>
            <input id="email" name="email" type="email" maxLength={254} autoComplete="email" placeholder="Enter your email address" required/>
            <label htmlFor="full_address">Full Address</label>
            <textarea id="full_address" name="full_address" minLength={5} maxLength={500} autoComplete="street-address" placeholder="House, road, area, city and district" rows={3} required/>
            <label htmlFor="birth_date">Birth Date</label>
            <input id="birth_date" name="birth_date" type="date" max={new Date().toISOString().slice(0,10)} required/>
            {error && <p className="details-message details-error" role="alert">{error}</p>}
            {success && <p className="details-message details-success" role="status">{success}</p>}
            <button className="details-submit" type="submit" disabled={saving || !phone}>{saving ? 'Submitting…' : 'Submit Details'}</button>
            <p className="details-privacy-note">Your registered number is detected automatically. You can submit these details only once.</p>
          </form>
        )}
        {error && details && <p className="details-message details-error" role="alert">{error}</p>}
      </section>
    </main>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="details-value"><span>{label}</span><strong>{value || '—'}</strong></div>;
}
