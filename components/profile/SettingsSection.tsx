'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import SettingsRow from './SettingsRow';
import './SettingsSection.css';

export default function SettingsSection(){
const router=useRouter();
const [confirmOpen,setConfirmOpen]=useState(false);
const [busy,setBusy]=useState(false);
const [error,setError]=useState('');
async function handleLogout(){
if(busy)return;
setBusy(true);setError('');
const {error:signOutError}=await supabase.auth.signOut();
if(signOutError){setError('Logout failed. Please check your connection and try again.');setBusy(false);return;}
setConfirmOpen(false);
router.replace('/User/Account/login/');
router.refresh();
}
return <div className="profile-settings">
<section className="settings-group" aria-label="Account settings"><SettingsRow icon="bell" title="Notifications" detail="Manage alerts"/><SettingsRow icon="moon" title="Do Not Disturb" detail="Coming soon"/></section>
<section className="settings-group" aria-label="Security settings"><SettingsRow icon="shield" title="Security" detail="Password and sessions"/><SettingsRow icon="key" title="Change Password" detail="Coming soon"/></section>
<section className="settings-group" aria-label="Preferences"><SettingsRow icon="globe" title="Language" detail="English"/><SettingsRow icon="volume" title="Sound" detail="Coming soon"/></section>
<section className="settings-group" aria-label="Account"><SettingsRow icon="help" title="Help & Support" detail="Coming soon"/><SettingsRow icon="logout" title="Log out" detail="Sign out of your account" danger disabled={busy} onClick={()=>{setError('');setConfirmOpen(true);}}/></section>
{error&&!confirmOpen&&<p className="logout-error" role="alert">{error}</p>}
{confirmOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={()=>!busy&&setConfirmOpen(false)}>
<section className="logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-dialog-title" onClick={event=>event.stopPropagation()}>
<div className="logout-dialog-icon" aria-hidden="true">↪</div><h2 id="logout-dialog-title">Log out?</h2><p>Are you sure you want to log out of your account?</p>
{error&&<p className="logout-dialog-error" role="alert">{error}</p>}
<div className="logout-dialog-actions"><button type="button" className="logout-cancel" disabled={busy} onClick={()=>setConfirmOpen(false)}>Cancel</button><button type="button" className="logout-confirm" disabled={busy} onClick={handleLogout}>{busy?'Logging out…':'Yes, Log out'}</button></div>
</section></div>}
</div>;
}
