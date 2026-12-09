'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import SettingsRow from './SettingsRow';
import './SettingsSection.css';

export default function SettingsSection(){
const router=useRouter();
const [confirmOpen,setConfirmOpen]=useState(false);
const [passwordOpen,setPasswordOpen]=useState(false);
const [busy,setBusy]=useState(false);
const [error,setError]=useState('');
const [success,setSuccess]=useState('');
const [newPassword,setNewPassword]=useState('');
const [confirmPassword,setConfirmPassword]=useState('');

function closePasswordDialog(){
if(busy)return;
setPasswordOpen(false);setNewPassword('');setConfirmPassword('');setError('');
}
async function handlePasswordChange(event:React.FormEvent<HTMLFormElement>){
event.preventDefault();
if(busy)return;
setError('');setSuccess('');
if(newPassword.length<8){setError('Password must be at least 8 characters long.');return;}
if(newPassword!==confirmPassword){setError('The passwords do not match.');return;}
setBusy(true);
const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
if(sessionError||!sessionData.session){
setError('Your session has expired. Please log in again.');
setBusy(false);
return;
}
const {error:updateError}=await supabase.auth.updateUser({password:newPassword});
setBusy(false);
if(updateError){setError(updateError.message||'Password could not be changed. Please try again.');return;}
setSuccess('Your password has been changed successfully.');
setNewPassword('');setConfirmPassword('');
setPasswordOpen(false);
}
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
<section className="settings-group" aria-label="Security settings"><SettingsRow icon="shield" title="Security" detail="Password and sessions"/><SettingsRow icon="key" title="Change Password" detail="Update your account password" disabled={false} onClick={()=>{setError('');setSuccess('');setPasswordOpen(true);}}/></section>
<section className="settings-group" aria-label="Preferences"><SettingsRow icon="globe" title="Language" detail="English"/><SettingsRow icon="volume" title="Sound" detail="Coming soon"/></section>
<section className="settings-group" aria-label="Account"><SettingsRow icon="help" title="Help & Support" detail="Coming soon"/><SettingsRow icon="logout" title="Log out" detail="Sign out of your account" danger disabled={busy} onClick={()=>{setError('');setConfirmOpen(true);}}/></section>
{success&&<p className="password-success" role="status">{success}</p>}
{error&&!confirmOpen&&!passwordOpen&&<p className="logout-error" role="alert">{error}</p>}
{passwordOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={closePasswordDialog}>
<section className="logout-dialog password-dialog" role="dialog" aria-modal="true" aria-labelledby="password-dialog-title" onClick={event=>event.stopPropagation()}>
<div className="logout-dialog-icon password-dialog-icon" aria-hidden="true">⌑</div>
<h2 id="password-dialog-title">Change Password</h2>
<p>Choose a new password for your account.</p>
<form onSubmit={handlePasswordChange}>
<label className="password-field-label" htmlFor="new-account-password">New Password</label>
<input id="new-account-password" className="password-dialog-input" type="password" value={newPassword} onChange={event=>setNewPassword(event.target.value)} autoComplete="new-password" minLength={8} required disabled={busy}/>
<label className="password-field-label" htmlFor="confirm-account-password">Confirm New Password</label>
<input id="confirm-account-password" className="password-dialog-input" type="password" value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required disabled={busy}/>
{error&&<p className="logout-dialog-error" role="alert">{error}</p>}
<div className="logout-dialog-actions"><button type="button" className="logout-cancel" disabled={busy} onClick={closePasswordDialog}>Cancel</button><button type="submit" className="logout-confirm password-save" disabled={busy}>{busy?'Updating…':'Update Password'}</button></div>
</form>
</section></div>}
{confirmOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={()=>!busy&&setConfirmOpen(false)}>
<section className="logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-dialog-title" onClick={event=>event.stopPropagation()}>
<div className="logout-dialog-icon" aria-hidden="true">↪</div><h2 id="logout-dialog-title">Log out?</h2><p>Are you sure you want to log out of your account?</p>
{error&&<p className="logout-dialog-error" role="alert">{error}</p>}
<div className="logout-dialog-actions"><button type="button" className="logout-cancel" disabled={busy} onClick={()=>setConfirmOpen(false)}>Cancel</button><button type="button" className="logout-confirm" disabled={busy} onClick={handleLogout}>{busy?'Logging out…':'Yes, Log out'}</button></div>
</section></div>}
</div>;
}
