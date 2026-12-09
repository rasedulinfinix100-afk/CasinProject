'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import ProfileTopBar from './ProfileTopBar';
import {useLanguage} from '../LanguageProvider';
import './SubmitDetailsPage.css';

type Details = {
  full_name: string;
  phone: string;
  email: string;
  full_address: string;
  birth_date: string;
  submitted_at: string;
};

const INTRO_PREFIX = 'casino:submit-details-intro:v1:';
const INTRO_MS = 2900;
function delay(ms: number) { return new Promise(resolve => window.setTimeout(resolve, ms)); }
type DetailsMemorySnapshot = { userId: string; phone: string; details: Details | null };
let detailsMemorySnapshot: DetailsMemorySnapshot | null = null;

function clearIntroMarkers() {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(INTRO_PREFIX)) sessionStorage.removeItem(key); } catch {}
  detailsMemorySnapshot = null;
}

export default function SubmitDetailsPage() {
  const {t}=useLanguage();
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
    let activeUserId: string | null = null;
    const load = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        clearIntroMarkers();
        router.replace('/User/Account/login/');
        return;
      }
      activeUserId = user.id;
      const memorySnapshot = detailsMemorySnapshot?.userId === user.id ? detailsMemorySnapshot : null;
      if (memorySnapshot) {
        // The same authenticated tab already has this profile snapshot.
        // Reuse it without another profiles SELECT; a full browser reload
        // naturally clears this in-memory snapshot and performs a fresh read.
        setPhone(memorySnapshot.phone);
        setDetails(memorySnapshot.details);
        setUserId(user.id);
        setLoading(false);
        setError('');
        return;
      }
      let firstVisit = true;
      if (!memorySnapshot) {
        try { firstVisit = sessionStorage.getItem(INTRO_PREFIX + user.id) !== '1'; } catch {}
      }
      const minimumLoading = firstVisit ? delay(INTRO_MS) : Promise.resolve();
      const profileRequest = supabase
        .from('profiles')
        .select('phone, full_name, email, full_address, birth_date, submitted_at')
        .eq('id', user.id)
        .maybeSingle();
      const [{ data: profile, error: profileError }] = await Promise.all([profileRequest, minimumLoading]);

      if (!active) return;
      if (profileError || !profile) {
        setError('Unable to load your account profile. Please try again later.');
      } else {
        const nextPhone = profile.phone ?? '';
        const nextDetails = profile.full_name && profile.email && profile.full_address && profile.birth_date && profile.submitted_at
          ? {
              full_name: profile.full_name,
              phone: profile.phone,
              email: profile.email,
              full_address: profile.full_address,
              birth_date: profile.birth_date,
              submitted_at: profile.submitted_at,
            }
          : null;
        setPhone(nextPhone);
        setDetails(nextDetails);
        detailsMemorySnapshot = { userId: user.id, phone: nextPhone, details: nextDetails };
        setError('');
      }
      setUserId(user.id);
      setLoading(false);
      if (firstVisit) {
        try { sessionStorage.setItem(INTRO_PREFIX + user.id, '1'); } catch {}
      }
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        activeUserId = null;
        clearIntroMarkers();
        setDetails(null);
        setPhone('');
        setUserId(null);
        router.replace('/User/Account/login/');
      } else if (activeUserId && activeUserId !== session.user.id) {
        detailsMemorySnapshot = null;
        setLoading(true);
        setDetails(null);
        setPhone('');
        setUserId(null);
        setError('');
        void load();
      }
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
      full_name: String(form.get('full_name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim().toLowerCase(),
      full_address: String(form.get('full_address') ?? '').trim(),
      birth_date: String(form.get('birth_date') ?? ''),
    };

    const { data: saved, error: updateError } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .is('full_name', null)
      .select('full_name, phone, email, full_address, birth_date, submitted_at')
      .maybeSingle();

    if (updateError || !saved) {
      setError(updateError?.message.includes('already been submitted')
        ? 'Your details have already been submitted. They cannot be changed.'
        : 'Submission failed. Your details may already be locked; please reload the page.');
      setSaving(false);
      return;
    }

    const savedDetails = {
      full_name: saved.full_name,
      phone: saved.phone,
      email: saved.email,
      full_address: saved.full_address,
      birth_date: saved.birth_date,
      submitted_at: saved.submitted_at,
    };
    setDetails(savedDetails);
    detailsMemorySnapshot = { userId, phone: saved.phone ?? phone, details: savedDetails };
    setSuccess('Your details have been submitted and locked successfully.');
    setSaving(false);
  }

  if (loading) {
    return <main className="submit-details-page page-enter"><ProfileTopBar/><div className="details-loading">{t('Loading')}</div></main>;
  }

  return (
    <main className="submit-details-page page-enter">
      <ProfileTopBar />
      <section className="details-card">
        <div className="details-heading">
          <h2>{t('Personal Details')}</h2>
          <p>{t('Submit your account information carefully. Once submitted, only an administrator can change it.')}</p>
        </div>

        {details ? (
          <div className="details-readonly">
            <Detail label={t('Full Name')} value={details.full_name}/>
            <Detail label={t('Mobile Number')} value={details.phone || phone} verified/>
            <Detail label={t('Email Address')} value={details.email} verified/>
            <Detail label={t('Full Address')} value={details.full_address}/>
            <Detail label={t('Birth Date')} value={details.birth_date}/>
          </div>
        ) : (
          <form className="details-form" onSubmit={handleSubmit}>
            <label htmlFor="full_name">{t('Full Name')}</label>
            <input id="full_name" name="full_name" type="text" minLength={2} maxLength={120} autoComplete="name" placeholder={t('Enter your full name')} required/>
            <label htmlFor="phone">{t('Mobile Number')}</label>
            <input id="phone" type="tel" value={phone || 'Loading registered number…'} readOnly disabled/>
            <label htmlFor="email">{t('Email Address')}</label>
            <input id="email" name="email" type="email" maxLength={254} autoComplete="email" placeholder={t('Enter your email address')} required/>
            <label htmlFor="full_address">{t('Full Address')}</label>
            <textarea id="full_address" name="full_address" minLength={5} maxLength={500} autoComplete="street-address" placeholder={t('House, road, area, city and district')} rows={3} required/>
            <label htmlFor="birth_date">{t('Birth Date')}</label>
            <input id="birth_date" name="birth_date" type="date" max={new Date().toISOString().slice(0,10)} required/>
            {error && <p className="details-message details-error" role="alert">{error}</p>}
            {success && <p className="details-message details-success" role="status">{success}</p>}
            <button className="details-submit" type="submit" disabled={saving || !phone}>{saving ? t('Submitting…') : t('Submit Details')}</button>
            <p className="details-privacy-note">{t('Your registered number is detected automatically. You can submit these details only once.')}</p>
          </form>
        )}
        {error && details && <p className="details-message details-error" role="alert">{error}</p>}
      </section>
    </main>
  );
}

function Detail({ label, value, verified = false }: { label: string; value: string; verified?: boolean }) {
  return (
    <div className="details-value">
      <span className="details-value-label">{label}</span>
      <div className="details-value-field">
        <strong>{value || '—'}</strong>
        {verified && <span className="details-verified" aria-label="Verified"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.4 12.2 2.6 14.7 2.5 16 4.7 18.2 6 17.9 8.5 19 10.7 17.6 12.8 17.4 15.3 15 16.4 13.7 18.5 11.2 18.1 9 19.2 7 17.6 4.5 17.4 3.5 15 1.4 13.7 1.8 11.2 .8 9 2.4 7 2.6 4.5 5 3.5 6.3 1.4 8.8 1.8Z"/><path d="m6 10.2 2.5 2.5 5.6-5.6"/></svg>Verified</span>}
      </div>
    </div>
  );
}
