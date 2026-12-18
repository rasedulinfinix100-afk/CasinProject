'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { aviatorAdminAccessRequest } from '../../lib/aviatorAdmin';
import './GameAdminManagement.css';
const roles=['game_admin','game_operator','game_auditor'];
const permissionNames=[['manage_settings','Manage game settings'],['manage_admins','Manage Admin roles'],['view_audit','View Admin audit'],['manage_rewards','Manage Level & Rebate']];
export default function GameAdminManagement(){
 const [admins,setAdmins]=useState<any[]>([]),[audit,setAudit]=useState<any[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [form,setForm]=useState<any>({user_id:'',role:'game_admin',game_scopes:'aviator,aviator_studio,limbo,jackpot_a',permissions:{manage_settings:false,manage_admins:false,view_audit:false,manage_rewards:false},reason:'',note:''});
 const load=useCallback(async()=>{setLoading(true);setError('');const [a,l]=await Promise.all([aviatorAdminAccessRequest({action:'list'}),aviatorAdminAccessRequest({action:'audit_list'})]);if(a.error)setError(a.error.message);else setAdmins(a.data.admins??[]);if(!l.error)setAudit(l.data.events??[]);setLoading(false);},[]);
 useEffect(()=>{void load();},[load]);
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');setNotice('');const r=await aviatorAdminAccessRequest({action:'grant',user_id:form.user_id.trim(),role:form.role,game_scopes:form.game_scopes.split(',').map((x:string)=>x.trim().toLowerCase()).filter(Boolean),permissions:form.permissions,reason:form.reason.trim(),note:form.note.trim()});if(r.error)setError(r.error.message);else{setNotice('Game Admin role saved.');setForm({...form,user_id:'',reason:'',note:''});await load();}setBusy(false);};
 const revoke=async(id:string)=>{const reason=window.prompt('Enter the reason for revoking this Admin (minimum 5 characters):');if(!reason||reason.trim().length<5)return;setBusy(true);setError('');setNotice('');const r=await aviatorAdminAccessRequest({action:'revoke',user_id:id,reason:reason.trim()});if(r.error)setError(r.error.message);else{setNotice('Admin access revoked.');await load();}setBusy(false);};
 return <div className="game-admin-page">
  <div className="game-admin-warning"><b>Privileged access management</b><span>Only the existing Project 2 Super Admin can grant or revoke roles. The existing Main Admin identity was not changed.</span></div>
  {error&&<div className="game-admin-error" role="alert">{error}</div>}{notice&&<div className="game-admin-notice" role="status">{notice}</div>}
  <section className="game-admin-panel"><div className="game-admin-head"><div><span>ROLE MANAGEMENT · OPTION C</span><h2>Grant Game Admin Access</h2><p>Use the exact existing Project 1 Auth UUID. Do not use phone number or Game ID.</p></div></div>
   <form className="game-admin-form" onSubmit={submit}>
    <label>Project 1 Auth User UUID<input required minLength={36} maxLength={36} value={form.user_id} onChange={e=>setForm({...form,user_id:e.target.value})} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"/></label>
    <label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Game Scopes (comma separated)<input required value={form.game_scopes} onChange={e=>setForm({...form,game_scopes:e.target.value})}/></label>
    <div className="game-admin-permissions"><b>Permissions</b>{permissionNames.map(([key,label])=><label key={key}><input type="checkbox" checked={!!form.permissions[key]} onChange={e=>setForm({...form,permissions:{...form.permissions,[key]:e.target.checked}})}/>{label}</label>)}</div>
    <label>Reason<input required minLength={5} maxLength={500} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="Why is this access required?"/></label>
    <label>Internal Note (optional)<input maxLength={500} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
    <button type="submit" disabled={busy||loading}>{busy?'Saving…':'Save Admin Role'}</button>
   </form>
  </section>
  <section className="game-admin-panel"><div className="game-admin-head"><div><h2>Registered Game Admins</h2><p>Active and revoked roles in Project 2.</p></div><button type="button" onClick={()=>void load()} disabled={busy||loading}>Refresh</button></div>
   <div className="game-admin-table-wrap"><table><thead><tr><th>Auth User UUID</th><th>Role</th><th>Game Scopes</th><th>Status</th><th>Permissions</th><th>Action</th></tr></thead><tbody>
    {admins.map(row=><tr key={row.user_id}><td><code>{row.user_id}</code></td><td>{row.role}</td><td>{(row.game_scopes??[]).join(', ')}</td><td><span className={row.status==='active'?'game-admin-active':'game-admin-revoked'}>{row.status}</span></td><td>{Object.entries(row.permissions??{}).filter(([,v])=>v===true).map(([k])=>k).join(', ')||'—'}</td><td>{row.status==='active'&&row.role!=='super_admin'?<button className="game-admin-revoke" type="button" disabled={busy} onClick={()=>void revoke(row.user_id)}>Revoke</button>:'Protected'}</td></tr>)}
    {!admins.length&&<tr><td colSpan={6} className="game-admin-empty">No Admin records found.</td></tr>}
   </tbody></table></div>
  </section>
  <section className="game-admin-panel"><div className="game-admin-head"><div><h2>Admin Audit Trail</h2><p>Role grants, updates and revocations.</p></div></div>
   <div className="game-admin-table-wrap"><table><thead><tr><th>Actor</th><th>Target</th><th>Action</th><th>Reason</th><th>Time</th></tr></thead><tbody>
    {audit.map(row=><tr key={row.id}><td><code>{row.actor_user_id}</code></td><td><code>{row.target_user_id}</code></td><td>{row.action}</td><td>{row.reason}</td><td>{new Date(row.created_at).toLocaleString('en-GB')}</td></tr>)}
    {!audit.length&&<tr><td colSpan={5} className="game-admin-empty">No audit records found.</td></tr>}
   </tbody></table></div>
  </section>{loading&&<div className="game-admin-loading">Loading Admin registry…</div>}
 </div>;
}