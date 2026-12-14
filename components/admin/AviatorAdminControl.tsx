'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import AdminShell from './AdminShell';
import { aviatorAdminRequest, aviatorAdminAccessRequest } from '../../lib/aviatorAdmin';
import './AviatorAdminControl.css';
import AviatorVirtualActivityControlModal from './AviatorVirtualActivityControlModal';

type Settings = {
  game_enabled: boolean; maintenance_mode: boolean; emergency_stop: boolean;
  min_bet_bdt: number; max_bet_bdt: number; maximum_win_bdt: number; min_crash_multiplier: number | null;
  revision: number; updated_at?: string;
};
type GameAdmin = {user_id:string;role:string;status:string;game_scopes:string[];permissions:Record<string,boolean>;created_at:string};
type Operations = { summary:{total_rounds:number;active_bets:number;cashed_out_bets:number;lost_bets:number;refunded_bets:number;pending_recovery:number}; rounds:any[]; bets:any[] };
type AuditEntry = {
  action?: string; reason?: string; after?: Partial<Settings>; created_at?: string;
};
const defaults: Settings = {
  game_enabled:false,maintenance_mode:false,emergency_stop:false,
  min_bet_bdt:1,max_bet_bdt:25000,maximum_win_bdt:100000,min_crash_multiplier:null,revision:0,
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
  const [operations,setOperations]=useState<Operations|null>(null);
  const [operationsLoading,setOperationsLoading]=useState(false);
  const [operationsError,setOperationsError]=useState('');
  const [admins,setAdmins]=useState<GameAdmin[]>([]);
  const [adminsLoading,setAdminsLoading]=useState(false);
  const [adminsError,setAdminsError]=useState('');
  const [adminUserId,setAdminUserId]=useState('');
  const [adminRole,setAdminRole]=useState('game_admin');
  const [adminReason,setAdminReason]=useState('');
  const [adminPermissions,setAdminPermissions]=useState({manage_settings:false,view_audit:false,manage_games:false,manage_admins:false});
  const [adminSaving,setAdminSaving]=useState(false);
  const [historyView,setHistoryView]=useState<'bets'|'rounds'|'audit'|null>(null);

  useEffect(()=>{
    if(!historyView)return;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')setHistoryView(null);};
    window.addEventListener('keydown',closeOnEscape);
    return()=>{document.body.style.overflow=previousOverflow;window.removeEventListener('keydown',closeOnEscape);};
  },[historyView]);

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    const {data,error}=await aviatorAdminRequest({action:'get'});
    if(error||!data||data.error){setError(data?.error||error?.message||'Unable to load Aviator settings.');setLoading(false);return;}
    setSettings({...defaults,...data.settings});
    setAudit(Array.isArray(data.audit_history)?[...data.audit_history].reverse():[]);
    setRegistrationStatus(data.registration_status||'disabled');
    setLoading(false);
  },[]);
  const loadOperations=useCallback(async()=>{
    setOperationsLoading(true);setOperationsError('');
    const {data,error}=await aviatorAdminRequest({action:'operations'});
    if(error||!data||data.error){setOperationsError(data?.error||error?.message||'Unable to load game operations.');setOperationsLoading(false);return;}
    setOperations(data);setOperationsLoading(false);
  },[]);
  const loadAdmins=useCallback(async()=>{
    setAdminsLoading(true);setAdminsError('');
    const {data,error}=await aviatorAdminAccessRequest({action:'list'});
    if(error||!Array.isArray(data?.admins)){setAdminsError(data?.error||error?.message||'Unable to load Game Admins.');setAdminsLoading(false);return;}
    setAdmins(data.admins);setAdminsLoading(false);
  },[]);
  useEffect(()=>{void load();void loadOperations();void loadAdmins();},[load,loadOperations,loadAdmins]);

  const grantAdmin=async()=>{
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(adminUserId.trim())){setAdminsError('Enter a valid Project 1 Auth User UUID.');return;}
    if(adminReason.trim().length<5){setAdminsError('Enter a reason of at least 5 characters.');return;}
    setAdminSaving(true);setAdminsError('');
    const {data,error}=await aviatorAdminAccessRequest({action:'grant',user_id:adminUserId.trim(),role:adminRole,game_scopes:['aviator'],permissions:adminPermissions,reason:adminReason.trim(),note:adminReason.trim()});
    if(error||!data?.updated){setAdminsError(data?.error||error?.message||'Admin access was not saved.');setAdminSaving(false);return;}
    setAdminUserId('');setAdminReason('');await loadAdmins();setAdminSaving(false);
  };
  const revokeAdmin=async(userId:string,role:string)=>{
    if(role==='super_admin'||!window.confirm('Revoke this Game Admin access?'))return;
    const reason=window.prompt('Reason for revoking access (minimum 5 characters):')||'';
    if(reason.trim().length<5)return;
    setAdminsError('');
    const {data,error}=await aviatorAdminAccessRequest({action:'revoke',user_id:userId,reason:reason.trim()});
    if(error||!data?.updated){setAdminsError(data?.error||error?.message||'Admin access could not be revoked.');return;}
    await loadAdmins();
  };

  const update=<K extends keyof Settings>(key:K,value:Settings[K])=>setSettings(current=>({...current,[key]:value}));
  const save=async()=>{
    if(reason.trim().length<5){setError('Please enter a reason of at least 5 characters for the Admin audit.');return;}
    if(settings.min_bet_bdt<1||settings.max_bet_bdt<settings.min_bet_bdt||settings.max_bet_bdt>25000){setError('Bet limits must be between 1 and 25,000 BDT, and maximum must be at least minimum.');return;}
    if(settings.maximum_win_bdt<settings.max_bet_bdt||settings.maximum_win_bdt>100000000||!Number.isFinite(settings.maximum_win_bdt)||Math.round(settings.maximum_win_bdt*100)!==settings.maximum_win_bdt*100){setError('Maximum Win must be at least the Maximum Bet, at most 100,000,000 BDT, with up to 2 decimals.');return;}
    if(settings.min_crash_multiplier!==null&&(settings.min_crash_multiplier<1.01||settings.min_crash_multiplier>999.99)){setError('No-crash-through value must be between 1.01x and 999.99x, or cleared.');return;}
    setSaving(true);setError('');setNotice('');
    const payload={
      game_enabled:settings.game_enabled,maintenance_mode:settings.maintenance_mode,emergency_stop:settings.emergency_stop,
      min_bet_bdt:Number(settings.min_bet_bdt),max_bet_bdt:Number(settings.max_bet_bdt),
      maximum_win_bdt:Number(settings.maximum_win_bdt),
      min_crash_multiplier:settings.min_crash_multiplier===null?null:Number(settings.min_crash_multiplier),
    };
    const {data,error}=await aviatorAdminRequest({action:'update',settings:payload,reason:reason.trim()});
    if(error||!data?.updated){setError(data?.error||error?.message||'Configuration was not saved.');setSaving(false);return;}
    setReason('');setNotice('Configuration saved in Project 2. New bets are accepted only when both game registration and Game ON are enabled. Existing settlements and refunds remain available during a pause.');
    await load();setSaving(false);
  };

  return <AdminShell title="Aviator Controls" subtitle="Project 2 server configuration · Main Admin only" requireAviatorAdmin>
    <div className="aviator-admin-control">
      <div className="aviator-admin-status">
        <div><span className="aviator-admin-eyebrow">GAME REGISTRATION</span><strong>Aviator Crash</strong><small>Game ID · 376de24c-e65a-453c-a566-46b7ce11ec4e</small></div>
        <span className="aviator-admin-disabled">WALLET REGISTRATION · {registrationStatus.toUpperCase()}</span>
      </div>
      <div className="aviator-admin-notice"><strong>Real-wallet safety gate</strong><p>New sessions and bet debits require an active game registration and Game ON. Cashout settlement and refunds remain available for already-debited bets while maintenance or emergency stop is enabled. Do not enable the game until both Project registrations and end-to-end tests are verified.</p></div>
      {error&&<div className="aviator-admin-error" role="alert">{error}</div>}
      {notice&&<div className="aviator-admin-success" role="status">{notice}</div>}

      <AviatorVirtualActivityControlModal />

      <section className="aviator-admin-card">
        <header><div><h2>Game Operations</h2><p>Operational switches are saved for the Project 2 engine.</p></div><span>REV {settings.revision}</span></header>
        <div className="aviator-admin-setting-row"><div><strong>Game ON / OFF</strong><small>Enables new real-wallet sessions and bets only after registration is active.</small></div><label className="aviator-admin-switch"><input type="checkbox" checked={settings.game_enabled} disabled={registrationStatus!=='active'} onChange={e=>update('game_enabled',e.target.checked)}/><i/></label></div>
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
        <header><div><h2>Maximum Win</h2><p>Server-enforced maximum gross payout per bet, including the original stake. Applies to new rounds only.</p></div></header>
        <label className="aviator-admin-crash-field">Maximum payout (BDT)<input type="number" min={settings.max_bet_bdt} max="100000000" step="0.01" value={settings.maximum_win_bdt} onChange={e=>update('maximum_win_bdt',Number(e.target.value))}/></label>
        <p className="aviator-admin-warning">Example: ৳5,000 stake × 20.00x = ৳100,000 total payout. The server automatically cashes out at the cap; a lower personal Auto Cashout target still takes priority. Maximum Win must be at least the Maximum Bet.</p>
      </section>

      <section className="aviator-admin-card">
        <header><div><h2>No-crash-through Rule</h2><p>The server must not crash at or below this value; clear it to return to the normal server-generated distribution.</p></div></header>
        <label className="aviator-admin-crash-field">No-crash-through multiplier (x)<input type="number" min="1.01" max="999.99" step="0.01" placeholder="Disabled — normal distribution" value={settings.min_crash_multiplier??''} onChange={e=>update('min_crash_multiplier',e.target.value===''?null:Number(e.target.value))}/></label>
        <p className="aviator-admin-warning">Important: if 20.00x is set, the server will not crash at 20.00x or below; the earliest permitted crash point is 20.01x. This altered rule is disclosed before betting and included in the round proof. It is not a guaranteed player win or payout.</p>
      </section>

      <section className="aviator-admin-card aviator-admin-operations">
        <header><div><h2>Live Game Operations</h2><p>Server-side round and player bet activity from Project 2.</p></div><button type="button" onClick={()=>void loadOperations()} disabled={operationsLoading}>{operationsLoading?'Refreshing…':'Refresh'}</button></header>
        {operationsError&&<div className="aviator-admin-error" role="alert">{operationsError}</div>}
        <div className="aviator-admin-operation-stats">{[
          ['Recent Rounds',operations?.summary.total_rounds??0],['Active Bets',operations?.summary.active_bets??0],['Cashed Out',operations?.summary.cashed_out_bets??0],['Lost',operations?.summary.lost_bets??0],['Refunded',operations?.summary.refunded_bets??0],['Recovery Pending',operations?.summary.pending_recovery??0],
        ].map(([label,value])=><div key={String(label)}><strong>{Number(value).toLocaleString('en-US')}</strong><small>{label}</small></div>)}</div>
        <div className="aviator-admin-history-launchers">
          <h3>Recent Bets</h3>
          <button type="button" className="aviator-admin-history-icon" aria-label="Open recent bet history" title="View recent bet history" onClick={()=>setHistoryView('bets')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg></button>
        </div>
        <div className="aviator-admin-history-launchers">
          <h3>Recent Rounds</h3>
          <button type="button" className="aviator-admin-history-icon" aria-label="Open recent round history" title="View recent round history" onClick={()=>setHistoryView('rounds')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg></button>
        </div>
      </section>

      <section className="aviator-admin-card aviator-admin-management">
        <header><div><h2>Game Admin Management</h2><p>Project 2 role registry · changes are audit logged.</p></div><button type="button" onClick={()=>void loadAdmins()} disabled={adminsLoading}>{adminsLoading?'Loading…':'Refresh'}</button></header>
        {adminsError&&<div className="aviator-admin-error" role="alert">{adminsError}</div>}
        <div className="aviator-admin-admin-list">{admins.map(admin=><article key={admin.user_id}>
          <div><strong>{admin.role .replace(/_/g,' ').toUpperCase()}</strong><small>{admin.user_id}</small><small>{admin.game_scopes.join(', ')} · {admin.status}</small></div>
          <div><small>{Object.entries(admin.permissions||{}).filter(([,enabled])=>enabled).map(([name])=>name).join(', ')||'No extra permissions'}</small><button type="button" disabled={admin.role==='super_admin'} onClick={()=>void revokeAdmin(admin.user_id,admin.role)}>Revoke</button></div>
        </article>)}</div>
        <h3>Grant Game Admin Access</h3>
        <label className="aviator-admin-reason">Project 1 Auth User UUID<input value={adminUserId} onChange={e=>setAdminUserId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label>
        <label className="aviator-admin-reason">Role<select value={adminRole} onChange={e=>setAdminRole(e.target.value)}><option value="game_admin">Game Admin</option><option value="game_operator">Game Operator</option><option value="game_auditor">Game Auditor</option></select></label>
        <div className="aviator-admin-permissions">
          {(['manage_settings','view_audit','manage_games','manage_admins'] as const).map(permission=><label key={permission}><input type="checkbox" checked={adminPermissions[permission]} onChange={e=>setAdminPermissions(current=>({...current,[permission]:e.target.checked}))}/>{permission .replace(/_/g,' ')}</label>)}
        </div>
        <label className="aviator-admin-reason">Reason for granting access<textarea rows={2} maxLength={500} value={adminReason} onChange={e=>setAdminReason(e.target.value)} placeholder="Why does this user need Aviator access?"/></label>
        <div className="aviator-admin-actions"><button type="button" onClick={()=>void grantAdmin()} disabled={adminSaving||adminsLoading}>{adminSaving?'Saving…':'Grant Access'}</button></div>
      </section>

      <section className="aviator-admin-card">
        <header><div><h2>Admin Audit</h2><p>Configuration changes only · Last 100 entries retained.</p></div><div className="aviator-admin-audit-heading-actions"><span>{audit.length} RECORDS</span><button type="button" className="aviator-admin-history-icon" aria-label="Open audit history" title="View audit history" onClick={()=>setHistoryView('audit')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 10h16M4 15h10M4 20h7"/><circle cx="18" cy="18" r="3"/><path d="M18 16.5V18l1 1"/></svg></button></div></header>
        <label className="aviator-admin-reason">Reason for this configuration change<textarea value={reason} maxLength={500} rows={2} placeholder="Explain why these settings are being changed…" onChange={e=>setReason(e.target.value)}/></label>
        <div className="aviator-admin-actions"><button type="button" onClick={()=>void load()} disabled={loading||saving}>Refresh</button><button type="button" onClick={()=>void save()} disabled={loading||saving}>{saving?'Saving…':'Save Configuration'}</button></div>
        {audit.length>0&&<div className="aviator-admin-audit-list">{audit.slice(0,20).map((entry,index)=><article key={entry.created_at||index}><div><strong>{entry.action||'Configuration updated'}</strong><time>{entry.created_at?new Date(entry.created_at).toLocaleString('en-GB'):'—'}</time></div><p>{entry.reason||'No reason provided'}</p><small>No crash through: {entry.after?.min_crash_multiplier==null?'Normal':String(entry.after.min_crash_multiplier)+'x'} · Bet: {entry.after?.min_bet_bdt??'—'}–{entry.after?.max_bet_bdt??'—'} BDT · Maximum Win: ৳{entry.after?.maximum_win_bdt??100000}</small></article>)}</div>}
        {audit.length===0&&!loading&&<p className="aviator-admin-empty">No configuration changes have been recorded yet.</p>}
      </section>
      {loading&&<div className="aviator-admin-loading">Loading secure server configuration…</div>}
      {historyView&&typeof document!=='undefined'&&createPortal(<div className="aviator-admin-history-modal" role="dialog" aria-modal="true" aria-labelledby="aviator-history-title" onClick={(event)=>{if(event.target===event.currentTarget)setHistoryView(null);}}>
        <div className="aviator-admin-history-panel" onClick={(event)=>event.stopPropagation()}>
          <header><div><span className="aviator-admin-eyebrow">AVIATOR CONTROL CENTER</span><h2 id="aviator-history-title">{historyView==='bets'?'Recent Bet History':historyView==='rounds'?'Recent Round History':'Admin Audit History'}</h2><p>{historyView==='bets'?'Latest 50 bet records available from the existing operations response.':historyView==='rounds'?'Latest 20 round records available from the existing operations response.':'Configuration audit entries currently loaded in this Admin session.'}</p></div><button type="button" className="aviator-admin-history-close" aria-label="Close history" onClick={()=>setHistoryView(null)}>×</button></header>
          <div className="aviator-admin-history-body">
            {historyView==='bets'&&<div className="aviator-admin-table-wrap"><table><thead><tr><th>Round</th><th>Slot</th><th>Stake</th><th>Status</th><th>Payout</th></tr></thead><tbody>{(Array.isArray(operations?.bets)?operations.bets:[]).map((bet:any)=><tr key={bet.id}><td>#{bet.round_no}</td><td>{bet.slot_no}</td><td>৳{Number(bet.stake_bdt).toFixed(2)}</td><td>{bet.status}</td><td>৳{Number(bet.payout_bdt??0).toFixed(2)}</td></tr>)}</tbody></table>{!operationsLoading&&operations?.bets.length===0&&<p className="aviator-admin-empty">No bets have been recorded.</p>}</div>}
            {historyView==='rounds'&&<div className="aviator-admin-table-wrap"><table><thead><tr><th>Round</th><th>Phase</th><th>Crash</th><th>Created</th></tr></thead><tbody>{(Array.isArray(operations?.rounds)?operations.rounds:[]).map((round:any)=><tr key={round.id}><td>#{round.round_no}</td><td>{round.phase}</td><td>{round.crash_multiplier==null?'—':Number(round.crash_multiplier).toFixed(2)+'x'}</td><td>{new Date(round.created_at).toLocaleString('en-GB')}</td></tr>)}</tbody></table>{!operationsLoading&&operations?.rounds.length===0&&<p className="aviator-admin-empty">No rounds have been generated.</p>}</div>}
            {historyView==='audit'&&<div className="aviator-admin-audit-list">{audit.map((entry,index)=><article key={entry.created_at||index}><div><strong>{entry.action||'Configuration updated'}</strong><time>{entry.created_at?new Date(entry.created_at).toLocaleString('en-GB'):'—'}</time></div><p>{entry.reason||'No reason provided'}</p><small>No crash through: {entry.after?.min_crash_multiplier==null?'Normal':String(entry.after.min_crash_multiplier)+'x'} · Bet: {entry.after?.min_bet_bdt??'—'}–{entry.after?.max_bet_bdt??'—'} BDT · Maximum Win: ৳{entry.after?.maximum_win_bdt??100000}</small></article>)}{audit.length===0&&!loading&&<p className="aviator-admin-empty">No configuration changes have been recorded yet.</p>}</div>}
          </div>
        </div>
      </div>,document.body)}

    </div>
  </AdminShell>;
}
