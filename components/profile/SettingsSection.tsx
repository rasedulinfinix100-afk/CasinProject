'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import { clearWalletSessionCache } from '../wallet/WalletSessionCache';
import SettingsRow from './SettingsRow';
import { useLanguage } from '../LanguageProvider';
import { useDisplayMode } from '../DisplayModeProvider';
import './SettingsSection.css';

export default function SettingsSection(){
const router=useRouter();
const {language,setLanguage,t}=useLanguage();
const {playerMode,setPlayerMode}=useDisplayMode();
const [languageOpen,setLanguageOpen]=useState(false);
const [confirmOpen,setConfirmOpen]=useState(false);
const [passwordOpen,setPasswordOpen]=useState(false);
const [busy,setBusy]=useState(false);
const [error,setError]=useState('');
const [success,setSuccess]=useState('');
const [newPassword,setNewPassword]=useState('');
const [confirmPassword,setConfirmPassword]=useState('');
useEffect(()=>{const dialogOpen=languageOpen||confirmOpen||passwordOpen;if(!dialogOpen)return;const previousOverflow=document.body.style.overflow;const previousOverscroll=document.body.style.overscrollBehavior;document.body.style.overflow='hidden';document.body.style.overscrollBehavior='none';return()=>{document.body.style.overflow=previousOverflow;document.body.style.overscrollBehavior=previousOverscroll;};},[languageOpen,confirmOpen,passwordOpen]);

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
const {error:signOutError}=await supabase.auth.signOut({scope:'local'});
if(signOutError && signOutError.name!=='AuthSessionMissingError'){setError(signOutError.message||'Logout failed. Please try again.');setBusy(false);return;}
clearWalletSessionCache();
try { sessionStorage.removeItem('casino:account-cache:v1'); } catch {}
setConfirmOpen(false);
router.replace('/User/Account/login/');
router.refresh();
}
return <div className="profile-settings">
<section className="settings-group security-shortcut-grid" aria-label="Security settings"><SettingsRow icon="shield" title={t("Security")} detail={t("Password and sessions")}/><SettingsRow icon="key" title={t("Change Password")} detail={t("Update your account password")} disabled={false} onClick={()=>{setError('');setSuccess('');setPasswordOpen(true);}}/></section>

<section className="settings-group account-action-shortcut-grid" aria-label="Account"><SettingsRow icon="help" title={t("Help & Support")} detail={t("Create and track support tickets")} disabled={false} onClick={()=>router.push("/Support-trick/")}/><SettingsRow icon="logout" title={t("Log out")} detail={t("Sign out of your account")} danger disabled={busy} onClick={()=>{setError('');setConfirmOpen(true);}}/></section>
<section className="settings-group" aria-label="Preferences"><SettingsRow icon="globe" title={t("Language")} detail={language==="bn"?"বাংলা":"English"} disabled={false} onClick={()=>setLanguageOpen(true)}/></section>
<section className="settings-group account-action-shortcut-grid" aria-label="Account"><SettingsRow icon="help" title={t("Help & Support")} detail={t("Create and track support tickets")} disabled={false} onClick={()=>router.push("/Support-trick/")}/><SettingsRow icon="logout" title={t("Log out")} detail={t("Sign out of your account")} danger disabled={busy} onClick={()=>{setError('');setConfirmOpen(true);}}/></section>
<section className="settings-group" aria-label="Display mode"><div className="display-mode-setting"><div className="display-mode-setting-copy"><span className="display-mode-setting-icon">◐</span><span><strong>{t("Display mode")}</strong><small>{t("Choose your preferred appearance")}</small></span></div><div className="display-mode-options" role="group" aria-label="Display mode"><button type="button" className={playerMode==="dark"?"active":""} aria-pressed={playerMode==="dark"} onClick={()=>setPlayerMode("dark")}><span aria-hidden="true">☾</span>{t("Dark")}</button><button type="button" className={playerMode==="light"?"active":""} aria-pressed={playerMode==="light"} onClick={()=>setPlayerMode("light")}><span aria-hidden="true">☼</span>{t("Light")}</button></div></div></section>
{success&&<p className="password-success" role="status">{success}</p>}
{error&&!confirmOpen&&!passwordOpen&&<p className="logout-error" role="alert">{error}</p>}
{languageOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={()=>setLanguageOpen(false)}><section className="logout-dialog" role="dialog" aria-modal="true" aria-labelledby="language-dialog-title" onClick={event=>event.stopPropagation()}><h2 id="language-dialog-title">{t("Language")}</h2><p>{t('Choose the language for the website.')}</p><div className="logout-dialog-actions"><button type="button" className="logout-cancel" onClick={()=>{setLanguage("en");setLanguageOpen(false);}}>English {language==="en"?"✓":""}</button><button type="button" className="logout-confirm" onClick={()=>{setLanguage("bn");setLanguageOpen(false);}}>বাংলা {language==="bn"?"✓":""}</button></div></section></div>}
{passwordOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={closePasswordDialog}>
<section className="logout-dialog password-dialog" role="dialog" aria-modal="true" aria-labelledby="password-dialog-title" onClick={event=>event.stopPropagation()}>
<div className="logout-dialog-icon password-dialog-icon" aria-hidden="true">⌑</div>
<h2 id="password-dialog-title">{t('Change Password')}</h2>
<p>{t('Choose a new password for your account.')}</p>
<form onSubmit={handlePasswordChange}>
<label className="password-field-label" htmlFor="new-account-password">{t('New Password')}</label>
<input id="new-account-password" className="password-dialog-input" type="password" value={newPassword} onChange={event=>setNewPassword(event.target.value)} autoComplete="new-password" minLength={8} required disabled={busy}/>
<label className="password-field-label" htmlFor="confirm-account-password">{t('Confirm New Password')}</label>
<input id="confirm-account-password" className="password-dialog-input" type="password" value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required disabled={busy}/>
{error&&<p className="logout-dialog-error" role="alert">{error}</p>}
<div className="logout-dialog-actions"><button type="button" className="logout-cancel" disabled={busy} onClick={closePasswordDialog}>{t('Cancel')}</button><button type="submit" className="logout-confirm password-save" disabled={busy}>{busy?t('Updating…'):t('Update Password')}</button></div>
</form>
</section></div>}
{confirmOpen&&<div className="logout-dialog-backdrop" role="presentation" onClick={()=>!busy&&setConfirmOpen(false)}>
<section className="logout-dialog" role="dialog" aria-modal="true" aria-labelledby="logout-dialog-title" onClick={event=>event.stopPropagation()}>
<div className="logout-dialog-icon" aria-hidden="true">↪</div><h2 id="logout-dialog-title">{t('Log out?')}</h2><p>{t('Are you sure you want to log out of your account?')}</p>
{error&&<p className="logout-dialog-error" role="alert">{error}</p>}
<div className="logout-dialog-actions"><button type="button" className="logout-cancel" disabled={busy} onClick={()=>setConfirmOpen(false)}>Cancel</button><button type="button" className="logout-confirm" disabled={busy} onClick={handleLogout}>{busy?t('Logging out…'):t('Yes, Log out')}</button></div>
</section></div>}
</div>;
}
