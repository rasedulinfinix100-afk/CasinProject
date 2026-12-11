'use client';

import { useCallback, useEffect, useState } from 'react';
import AdminShell from './AdminShell';
import { aviatorAdminRequest } from '../../lib/aviatorAdmin';
import './AviatorAdminControl.css';

type Settings = {
  game_enabled: boolean; maintenance_mode: boolean; emergency_stop: boolean;
  min_bet_bdt: number; max_bet_bdt: number; min_crash_multiplier: number | null;
  revision: number; updated_at?: string;
};
type AuditEntry = {
  action?: string; reason?: string; after?: Partial<Settings>; created_at?: string;
};
const defaults: Settings = {
  game_enabled:false,maintenance_mode:false,emergency_stop:false,
  min_bet_bdt:1,max_bet_bdt:25000,min_crash_multiplier:null,revision:0,
};

export default function AviatorAdminControl() {
  const [settings,setSettings]=useState<Settings>(defaults);
  const [audit,setAudit]=useState<AuditEntry[]>([]);
  const [reason,setReason]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [registrationStatus,setRegistrationStatus]=useState('disabled');

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    const {data,error}=await aviatorAdminRequest({action:'get'});
    if(error||!data||data.error){setError(data?.error||error?.message||'Unable to load Aviator settings.');setLoading(false);return;}
    setSettings({...defaults,...data.settings});
    setAudit(Array.isArray(data.audit_history)?[...data.audit_history].reverse():[]);
    setRegistrationStatus(data.registration_status||'disabled');
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  const update=<K extends keyof Settings>(key:K,value:Settings[K])=>setSettings(current=>({...current,[key]:value}));
  const save=async()=>{
    if(reason.trim().length<5){setError('Please enter a reason of at least 5 characters for the Admin audit.');return;}
    if(settings.min_bet_bdt<1||settings.max_bet_bdt<settings.min_bet_bdt||settings.max_bet_bdt>25000){setError('Bet limits must be between 1 and 25,000 BDT, and maximum must be at least minimum.');return;}
    if(settings.min_crash_multiplier!==null&&(settings.min_crash_multiplier<1.01||settings.min_crash_multiplier>1000)){setError('Minimum crash multiplier must be between 1.01x and 1000x, or cleared.');return;}
    setSaving(true);setError('');setNotice('');
    const payload={
      game_enabled:settings.game_enabled,maintenance_mode:settings.maintenance_mode,emergency_stop:settings.emergency_stop,
      min_bet_bdt:Number(settings.min_bet_bdt),max_bet_bdt:Number(settings.max_bet_bdt),
      min_crash_multiplier:settings.min_crash_multiplier===null?null:Number(settings.min_crash_multiplier),
    };
    const {data,error}=await aviatorAdminRequest({action:'update',settings:payload,reason:reason.trim()});
    if(error||!data?.updated){setError(data?.error||error?.message||'Configuration was not saved.');setSaving(false);return;}
    setReason('');setNotice('Configuration saved in Project 2. Server demo rounds will follow these settings; real-money wallet operations remain disabled.');
    await load();setSaving(false);
  };

  return <AdminShell title="Aviator Controls" subtitle="Project 2 server configuration · Main Admin only" requireAviatorAdmin>
    <div className="aviator-admin-control">
      <div className="aviator-admin-status">
        <div><span className="aviator-admin-eyebrow">GAME REGISTRATION</span><strong>Aviator Crash</strong><small>Game ID · 376de24c-e65a-453c-a566-46b7ce11ec4e</small></div>
        <span className="aviator-admin-disabled">WALLET BRIDGE {registrationStatus.toUpperCase()} · DEMO ONLY</span>
      </div>
      <div className="aviator-admin-notice"><strong>Server-authoritative demo mode</strong><p>Game ON starts server-generated demo rounds. The Project 1 wallet adapter and both game registrations remain disabled, so this control cannot move real money. Configured minimum crash rules must be disclosed to players and included in each round proof.</p></div>
      {error&&<div className="aviator-admin-error" role="alert">{error}</div>}
      {notice&&<div className="aviator-admin-success" role="status">{notice}</div>}

      <section className="aviator-admin-card">
        <header><div><h2>Game Operations</h2><p>Operational switches are saved for the Project 2 engine.</p></div><span>REV {settings.revision}</span></header>
        <div className="aviator-admin-setting-row"><div><strong>Game ON / OFF</strong><small>Controls server-authoritative demo rounds only. Real-money wallet integration is disabled.</small></div><label className="aviator-admin-switch"><input type="checkbox" checked={settings.game_enabled} onChange={e=>update('game_enabled',e.target.checked)}/><i/></label></div>
        <div className="aviator-admin-setting-row"><div><strong>Maintenance Mode</strong><small>Prepare a no-new-play maintenance state.</small></div><label className="aviator-admin-switch"><input type="checkbox" checked={settings.maintenance_mode} onChange={e=>update('maintenance_mode',e.target.checked)}/><i/></label></div>
        <div className="aviator-admin-setting-row"><div><strong>Emergency Stop</strong><small>Prepare an immediate stop for new rounds and bets.</small></div><label className="aviator-admin-switch is-danger"><input type="checkbox" checked={settings.emergency_stop} onChange={e=>update('emergency_stop',e.target.checked)}/><i/></label></div>
      </section>

      <section className="aviator-admin-card">
        <header><div><h2>Betting Limits</h2><p>Server-side BDT limits · Allowed range 1–25,000.</p></div></header>
        <div className="aviator-admin-fields">
          <label>Minimum Bet (BDT)<input type="number" min="1" max="25000" step="0.01" value={settings.min_bet_bdt} onChange={e=>update('min_bet_bdt',Number(e.target.value))}/></label>
          <label>Maximum Bet (BDT)<input type="number" min="1" max="25000" step="0.01" value={settings.max_bet_bdt} onChange={e=>update('max_bet_bdt',Number(e.target.value))}/></label>
        </div>
      </section>

      <section className="aviator-admin-card">
        <header><div><h2>Minimum Crash Multiplier Rule</h2><p>Optional disclosed rule; clear it to return to the normal server-generated distribution.</p></div></header>
        <label className="aviator-admin-crash-field">Minimum crash threshold (x)<input type="number" min="1.01" max="1000" step="0.01" placeholder="Disabled — normal distribution" value={settings.min_crash_multiplier??''} onChange={e=>update('min_crash_multiplier',e.target.value===''?null:Number(e.target.value))}/></label>
        <p className="aviator-admin-warning">Important: if a 20x threshold is saved, the future engine must disclose that altered crash rule to players before they wager and include it in the round verification proof. It is not a guaranteed player win or payout. This setting is stored only; it is not active in the current demo.</p>
      </section>

      <section className="aviator-admin-card">
        <header><div><h2>Admin Audit</h2><p>Configuration changes only · Last 100 entries retained.</p></div><span>{audit.length} RECORDS</span></header>
        <label className="aviator-admin-reason">Reason for this configuration change<textarea value={reason} maxLength={500} rows={2} placeholder="Explain why these settings are being changed…" onChange={e=>setReason(e.target.value)}/></label>
        <div className="aviator-admin-actions"><button type="button" onClick={()=>void load()} disabled={loading||saving}>Refresh</button><button type="button" onClick={()=>void save()} disabled={loading||saving}>{saving?'Saving…':'Save Configuration'}</button></div>
        {audit.length>0&&<div className="aviator-admin-audit-list">{audit.slice(0,20).map((entry,index)=><article key={entry.created_at||index}><div><strong>{entry.action||'Configuration updated'}</strong><time>{entry.created_at?new Date(entry.created_at).toLocaleString('en-GB'):'—'}</time></div><p>{entry.reason||'No reason provided'}</p><small>Min crash: {entry.after?.min_crash_multiplier==null?'Normal':String(entry.after.min_crash_multiplier)+'x'} · Bet: {entry.after?.min_bet_bdt??'—'}–{entry.after?.max_bet_bdt??'—'} BDT</small></article>)}</div>}
        {audit.length===0&&!loading&&<p className="aviator-admin-empty">No configuration changes have been recorded yet.</p>}
      </section>
      {loading&&<div className="aviator-admin-loading">Loading secure server configuration…</div>}
    </div>
  </AdminShell>;
}
