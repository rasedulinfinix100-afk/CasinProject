'use client';

import { CSSProperties, FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { clearWalletSessionCache } from '../wallet/WalletSessionCache';
import SiteFooter from '../SiteFooter';
import './SecurityCenterPage.css';

type Profile = {
  id: string;
  phone: string | null;
  game_id: string | null;
  full_name: string | null;
  email: string | null;
  full_address: string | null;
  birth_date: string | null;
  created_at: string | null;
  updated_at: string | null;
  submitted_at: string | null;
};

const emptyProfile = (id: string): Profile => ({
  id, phone: '', game_id: '', full_name: '', email: '', full_address: '',
  birth_date: '', created_at: null, updated_at: null, submitted_at: null,
});

function formatLoginTime(value?: string | null) {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(date).replace(',', '');
}

export default function SecurityCenterPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lastLogin, setLastLogin] = useState('');
  const [loading, setLoading] = useState(true);
  const [personalOpen, setPersonalOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [transactionOpen, setTransactionOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const detailsLocked = Boolean(profile?.submitted_at || profile?.full_name || profile?.email || profile?.full_address || profile?.birth_date);
  const detailsComplete = Boolean(profile?.full_name && profile?.email && profile?.full_address && profile?.birth_date);
  const loginPercent = useMemo(() => detailsComplete ? 36 : 16, [detailsComplete]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const user = userData.user;
      if (userError || !user) {
        if (mounted) router.replace('/User/Account/login/');
        return;
      }
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('id, phone, game_id, full_name, email, full_address, birth_date, created_at, updated_at, submitted_at')
        .eq('id', user.id)
        .maybeSingle();
      if (!mounted) return;
      if (profileError || !data) {
        setError('Unable to load your profile information. Please try again.');
        setProfile(emptyProfile(user.id));
      } else {
        setProfile(data as Profile);
      }
      setLastLogin(formatLoginTime(user.last_sign_in_at));
      setLoading(false);
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace('/User/Account/login/');
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [router]);

  useEffect(() => {
    const open = personalOpen || walletOpen || transactionOpen || passwordOpen || logoutOpen;
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [personalOpen, walletOpen, transactionOpen, passwordOpen, logoutOpen]);

  async function savePersonalDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || detailsLocked || saving) return;
    setError('');
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      full_name: String(form.get('full_name') || '').trim(),
      email: String(form.get('email') || '').trim().toLowerCase(),
      full_address: String(form.get('full_address') || '').trim(),
      birth_date: String(form.get('birth_date') || ''),
    };
    const { data, error: saveError } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', profile.id)
      .is('full_name', null)
      .select('id, phone, game_id, full_name, email, full_address, birth_date, created_at, updated_at, submitted_at')
      .maybeSingle();
    setSaving(false);
    if (saveError || !data) {
      setError('Your information could not be saved. It may already have been submitted and locked. Reload and check your profile.');
      return;
    }
    setProfile(data as Profile);
    setError('');
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) { setError(updateError.message || 'Password update failed.'); return; }
    setPassword('');
    setConfirmPassword('');
    setPasswordOpen(false);
    setError('');
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
    if (signOutError && signOutError.name !== 'AuthSessionMissingError') {
      setError(signOutError.message || 'Logout failed. Please try again.');
      setBusy(false);
      return;
    }
    clearWalletSessionCache();
    try { sessionStorage.removeItem('casino:account-cache:v1'); } catch {}
    router.replace('/User/Account/login/');
    router.refresh();
  }

  if (loading) {
    return <main className="security-center-page"><SecurityHeader/><div className="security-loading" role="status">Loading security information…</div></main>;
  }

  return (
    <main className="security-center-page">
      <SecurityHeader />
      <section className="security-score-card">
        <div className="security-ring" style={{ '--progress': loginPercent } as CSSProperties}>
          <span>{loginPercent}<small>%</small></span>
        </div>
        <div className="security-score-copy">
          <h2>Security Level: {detailsComplete ? 'Medium' : 'Low'}</h2>
          <div className="security-bolts" aria-label="Security progress"><span className="active">ϟ</span><span>ϟ</span><span>ϟ</span><span>ϟ</span><span>ϟ</span></div>
          <p>Last login</p>
          <p className="security-last-time">Last login time: <strong>{lastLogin}</strong></p>
          <p className="security-ip">IP: Not recorded</p>
        </div>
      </section>
      <p className="security-warning">Your account security level is {detailsComplete ? 'Medium' : 'Low'}, Please improve your safety information</p>
      {error && !personalOpen && !passwordOpen && <p className="security-page-error" role="alert">{error}</p>}
      <section className="security-options">
        <SecurityRow icon="person" title="Personal information" detail={detailsComplete ? 'Your personal information is completed.' : 'Complete personal information.'} status={detailsComplete ? 'done' : 'alert'} onClick={() => { setError(''); setPersonalOpen(true); }} />
        <SecurityRow icon="wallet" title="Link E-wallet" detail="Link E-wallet for withdrawal." status="alert" onClick={() => setWalletOpen(true)} />
        <SecurityRow icon="lock" title="Change login password" detail="Recommended letter and number combination" status="done" onClick={() => { setError(''); setPasswordOpen(true); }} />
        <SecurityRow icon="safe" title="Transaction Password" detail="Set a fund password to improve the security of fund operations" status="alert" onClick={() => setTransactionOpen(true)} />
        <SecurityRow icon="logout" title="Logout" detail="" onClick={() => { setError(''); setLogoutOpen(true); }} />
      </section>
      <SiteFooter />

      {personalOpen && profile && <Modal title="Personal information" onClose={() => setPersonalOpen(false)} wide>
        <div className="security-username">Game ID: <strong>{profile.game_id || '—'}</strong></div>
        <div className="security-profile-metadata">
          <ReadOnlyField label="Profile ID" value={profile.id}/>
          <ReadOnlyField label="Game ID" value={profile.game_id}/>
          <ReadOnlyField label="Account Created" value={profile.created_at}/>
        </div>
        {detailsLocked ? (
          <div className="security-profile-locked">
            <ReadOnlyField label="Full Name" value={profile.full_name}/>
            <ReadOnlyField label="Mobile Number" value={profile.phone}/>
            <ReadOnlyField label="Email Address" value={profile.email}/>
            <ReadOnlyField label="Full Address" value={profile.full_address}/>
            <ReadOnlyField label="Birth Date" value={profile.birth_date}/>
            <ReadOnlyField label="Last Profile Update" value={profile.updated_at}/>
            <ReadOnlyField label="Submitted At" value={profile.submitted_at}/>
            <p className="security-locked-note">Your personal information has been saved and is permanently locked. You cannot edit it.</p>
          </div>
        ) : (
          <form className="security-personal-form" onSubmit={savePersonalDetails}>
            <label htmlFor="security-full-name">Full Name</label>
            <input id="security-full-name" name="full_name" defaultValue={profile.full_name || ''} placeholder="Please fill in Full Name" minLength={2} maxLength={120} required/>
            <label htmlFor="security-mobile">Mobile Number</label>
            <input id="security-mobile" value={profile.phone || ''} readOnly disabled/>
            <label htmlFor="security-email">Email</label>
            <input id="security-email" name="email" type="email" defaultValue={profile.email || ''} placeholder="Please fill in Email" maxLength={254} required/>
            <label htmlFor="security-address">Full Address</label>
            <input id="security-address" name="full_address" defaultValue={profile.full_address || ''} placeholder="Please fill in Full Address" minLength={5} maxLength={500} required/>
            <label htmlFor="security-birth-date">Birth Date</label>
            <input id="security-birth-date" name="birth_date" type="date" defaultValue={profile.birth_date || ''} max={new Date().toISOString().slice(0,10)} required/>
            <ReadOnlyField label="Last Profile Update" value={profile.updated_at}/>
            <ReadOnlyField label="Submitted At" value={profile.submitted_at}/>
            {error && <p className="security-modal-error" role="alert">{error}</p>}
            <p className="security-privacy-title">We care about your privacy</p>
            <p className="security-privacy-copy">All user data is encrypted to protect your privacy.</p>
            <button className="security-submit" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </form>
        )}
      </Modal>}

      {walletOpen && <Modal title="Link E-wallet" onClose={() => setWalletOpen(false)}>
        <div className="security-design-panel">
          <p className="security-design-intro">Choose your withdrawal wallet</p>
          <div className="security-wallet-methods"><button type="button" className="selected">bKash</button><button type="button">Nagad</button><button type="button">Rocket</button><button type="button">Upay</button></div>
          <label htmlFor="security-wallet-number">E-wallet Number</label>
          <input id="security-wallet-number" placeholder="Enter wallet number" disabled/>
          <p className="security-design-note">Wallet linking is currently a visual preview. No wallet information will be saved.</p>
          <button type="button" className="security-design-disabled" disabled>Link E-wallet</button>
        </div>
      </Modal>}

      {transactionOpen && <Modal title="Transaction Password" onClose={() => setTransactionOpen(false)}>
        <div className="security-design-panel">
          <p className="security-design-intro">Create a secure fund transaction password</p>
          <label htmlFor="security-txn-password">Transaction Password</label>
          <input id="security-txn-password" type="password" placeholder="Enter transaction password" disabled/>
          <label htmlFor="security-txn-confirm">Confirm Transaction Password</label>
          <input id="security-txn-confirm" type="password" placeholder="Confirm transaction password" disabled/>
          <p className="security-design-note">Transaction password setup is a visual preview only and is not connected to any backend.</p>
          <button type="button" className="security-design-disabled" disabled>Save Transaction Password</button>
        </div>
      </Modal>}

      {passwordOpen && <Modal title="Change login password" onClose={() => { if (!busy) { setPasswordOpen(false); setPassword(''); setConfirmPassword(''); setError(''); } }}>
        <form className="security-personal-form" onSubmit={changePassword}>
          <label htmlFor="security-new-password">New Password</label>
          <input id="security-new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required/>
          <label htmlFor="security-confirm-password">Confirm New Password</label>
          <input id="security-confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required/>
          {error && <p className="security-modal-error" role="alert">{error}</p>}
          <button className="security-submit" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update Password'}</button>
        </form>
      </Modal>}

      {logoutOpen && <Modal title="Logout" onClose={() => setLogoutOpen(false)}>
        <div className="security-placeholder"><strong>Are you sure you want to log out?</strong>{error && <p className="security-modal-error">{error}</p>}<div className="security-modal-actions"><button type="button" onClick={() => setLogoutOpen(false)} disabled={busy}>Cancel</button><button type="button" onClick={logout} disabled={busy}>{busy ? 'Logging out…' : 'Logout'}</button></div></div>
      </Modal>}
    </main>
  );
}

function SecurityHeader() {
  return <header className="security-topbar"><Link href="/User/Account/Profiles/" aria-label="Back"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></Link><h1>Security Center</h1><span/></header>;
}

function SecurityRow({ icon, title, detail, status, onClick }: { icon: string; title: string; detail: string; status?: 'alert' | 'done'; onClick: () => void }) {
  return <button className="security-row" type="button" onClick={onClick}>
    <span className={'security-row-icon icon-' + icon}><SecurityIcon name={icon}/></span>
    <span className="security-row-content"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    {status && <span className={'security-status ' + status}>{status === 'done' ? '✓' : '!'}</span>}
    <span className="security-edit" aria-hidden="true">{status === 'done' && icon === 'lock' ? '✎' : status === 'alert' ? '✎' : ''}</span>
    <span className="security-chevron" aria-hidden="true">›</span>
  </button>;
}

function SecurityIcon({ name }: { name: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === 'person') return <svg viewBox="0 0 64 64" {...common}><circle cx="32" cy="18" r="13"/><path d="M8 57c2-15 11-23 24-23s22 8 24 23"/><path d="M8 57h48"/></svg>;
  if (name === 'wallet') return <svg viewBox="0 0 64 64" {...common}><rect x="7" y="13" width="50" height="40" rx="7"/><path d="M7 20h43a7 7 0 0 1 7 7v17H43a8 8 0 0 1 0-16h14"/><circle cx="44" cy="36" r="2"/></svg>;
  if (name === 'lock') return <svg viewBox="0 0 64 64" {...common}><rect x="12" y="27" width="40" height="31" rx="5"/><path d="M20 27v-9a12 12 0 0 1 24 0v9"/><path d="M32 37v10"/><circle cx="32" cy="36" r="3"/></svg>;
  if (name === 'safe') return <svg viewBox="0 0 64 64" {...common}><rect x="7" y="12" width="50" height="42" rx="6"/><circle cx="32" cy="33" r="11"/><circle cx="32" cy="33" r="3"/><path d="M32 22v-6M21 33h-7M43 33h7M32 44v5"/></svg>;
  return <svg viewBox="0 0 64 64" {...common}><path d="M22 13h20M32 13v31"/><path d="M18 25 8 43M46 25l10 18"/><path d="M8 43h48"/><path d="M24 52h16"/></svg>;
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="security-modal-backdrop" role="presentation" onClick={onClose}>
      <section className={'security-modal' + (wide ? ' security-modal-wide' : '')} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close">×</button></header>
        {children}
      </section>
    </div>,
    document.body
  );
}

function ReadOnlyField({ label, value }: { label: string; value?: string | null }) {
  return <div className="security-readonly-field"><span>{label}</span><strong>{value || '—'}</strong><b aria-label="Saved">✓</b></div>;
}
