'use client';

import { FormEvent, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import './AdminPromoBonus.css';

type PromoCode = {id:string;code:string;bonus_amount:number;turnover_multiplier:number;max_claims:number;claimed_count:number;starts_at:string;expires_at:string;is_active:boolean;created_at:string};
type Claim = {id:string;user_id:string;promo_code:string;game_id:string;bonus_amount:number;turnover_multiplier:number;turnover_required:number;created_at:string;turnover_status:string|null;turnover_completed:number;turnover_remaining:number};
type Audit = {id:string;actor_id:string;promo_code_id:string|null;action:string;before_state:unknown;after_state:unknown;created_at:string};

const localDateTime=(value:string)=>{const d=new Date(value);const pad=(n:number)=>String(n).padStart(2,'0');return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());};
const money=(n:number)=>'৳ '+Number(n||0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});

export default function AdminPromoBonus(){
 const [codes,setCodes]=useState<PromoCode[]>([]);
 const [claims,setClaims]=useState<Claim[]>([]);
 const [audit,setAudit]=useState<Audit[]>([]);
 const [selected,setSelected]=useState<PromoCode|null>(null);
 const [code,setCode]=useState('');const [amount,setAmount]=useState('');const [multiplier,setMultiplier]=useState('5');
 const [limit,setLimit]=useState('100');const [starts,setStarts]=useState('');const [expires,setExpires]=useState('');
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');
 const call=async(body:Record<string,unknown>)=>{const {data,error}=await supabase.functions.invoke('promo-bonus-api',{body});if(error||data?.error)throw new Error(data?.error??error?.message??'Promo Bonus request failed');return data;};
 const load=async()=>{setLoading(true);setError('');try{const data=await call({action:'admin_list'});setCodes(data.codes??[]);}catch(e){setError(e instanceof Error?e.message:'Could not load Promo Codes');}finally{setLoading(false);}};
 useEffect(()=>{void load();},[]);
 const reset=()=>{setSelected(null);setCode('');setAmount('');setMultiplier('5');setLimit('100');setStarts('');setExpires('');};
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');setMessage('');try{
  const payload={bonus_amount:Number(amount),turnover_multiplier:Number(multiplier),max_claims:Number(limit),starts_at:new Date(starts).toISOString(),expires_at:new Date(expires).toISOString()};
  if(selected){await call({action:'admin_update',code_id:selected.id,...payload,is_active:selected.is_active});setMessage('Promo Code settings updated.');}
  else{await call({action:'admin_create',code:code.trim().toUpperCase(),...payload});setMessage('New Promo Code created.');}
  reset();await load();
 }catch(e){setError(e instanceof Error?e.message:'Could not save Promo Code.');}finally{setBusy(false);}};
 const edit=(row:PromoCode)=>{setSelected(row);setCode(row.code);setAmount(String(row.bonus_amount));setMultiplier(String(row.turnover_multiplier));setLimit(String(row.max_claims));setStarts(localDateTime(row.starts_at));setExpires(localDateTime(row.expires_at));};
 const toggle=async(row:PromoCode)=>{setBusy(true);setError('');setMessage('');try{await call({action:'admin_update',code_id:row.id,bonus_amount:row.bonus_amount,turnover_multiplier:row.turnover_multiplier,max_claims:row.max_claims,starts_at:row.starts_at,expires_at:row.expires_at,is_active:!row.is_active});setMessage(row.is_active?'Promo Code disabled.':'Promo Code enabled.');await load();}catch(e){setError(e instanceof Error?e.message:'Status update failed.');}finally{setBusy(false);}};
 const showClaims=async(row:PromoCode|null)=>{setBusy(true);setError('');try{const data=await call({action:'admin_claims',code_id:row?.id??null});setClaims(data.claims??[]);}catch(e){setError(e instanceof Error?e.message:'Could not load claim history.');}finally{setBusy(false);}};
 const showAudit=async()=>{setBusy(true);setError('');try{const data=await call({action:'admin_audit'});setAudit(data.audit??[]);}catch(e){setError(e instanceof Error?e.message:'Could not load audit history.');}finally{setBusy(false);}};
 return <div className="promo-admin">
  <div className="promo-admin-intro"><strong>PROMO BONUS CONTROL</strong><span>Create and manage every Promo Code, reward amount, turnover requirement, expiry and claim limit from this panel.</span></div>
  {error&&<p className="promo-admin-feedback error" role="alert">{error}</p>}{message&&<p className="promo-admin-feedback" role="status">{message}</p>}
  <section className="promo-admin-card">
   <div className="promo-admin-heading"><div><h2>{selected?'Edit Promo Code':'Create Promo Code'}</h2><p>All settings are enforced by the secure database transaction.</p></div><span>BDT</span></div>
   <form className="promo-admin-form" onSubmit={submit}>
    <label>Promo Code<input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={40} minLength={3} placeholder="WELCOME500" required disabled={!!selected||busy}/></label>
    <div className="promo-admin-fields">
     <label>Bonus Amount (৳)<input type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required disabled={busy}/></label>
     <label>Turnover Multiplier (x)<input type="number" min="0" max="1000" step="0.01" value={multiplier} onChange={e=>setMultiplier(e.target.value)} required disabled={busy}/></label>
     <label>Maximum Claims<input type="number" min="1" max="1000000" step="1" value={limit} onChange={e=>setLimit(e.target.value)} required disabled={busy}/></label>
     <label>Starts At<input type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)} required disabled={busy}/></label>
     <label>Expires At<input type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)} required disabled={busy}/></label>
    </div>
    {selected&&<p className="promo-admin-note">Editing settings affects future claims only. Existing claim and turnover snapshots remain unchanged.</p>}
    <div className="promo-admin-actions"><button type="submit" disabled={busy}>{busy?'Saving…':selected?'Save Changes':'Create Promo Code'}</button>{selected&&<button type="button" className="secondary" onClick={reset} disabled={busy}>Cancel Edit</button>}</div>
   </form>
  </section>
  <section className="promo-admin-card">
   <div className="promo-admin-heading"><div><h2>Promo Codes</h2><p>Review claim usage, edit settings or disable a code.</p></div><button type="button" className="secondary" onClick={()=>void load()} disabled={busy}>Refresh</button></div>
   <div className="promo-admin-table-wrap"><table><thead><tr><th>Code</th><th>Bonus</th><th>Turnover</th><th>Claims</th><th>Expiry</th><th>Status</th><th>Controls</th></tr></thead><tbody>
    {loading?<tr><td colSpan={7}>Loading Promo Codes…</td></tr>:codes.length===0?<tr><td colSpan={7}>No Promo Codes created yet.</td></tr>:codes.map(row=><tr key={row.id}><td><strong>{row.code}</strong></td><td>{money(row.bonus_amount)}</td><td>{row.turnover_multiplier}x</td><td>{row.claimed_count} / {row.max_claims}</td><td>{new Date(row.expires_at).toLocaleString()}</td><td><span className={row.is_active?'active':'inactive'}>{row.is_active?'Active':'Disabled'}</span></td><td><div className="promo-admin-row-actions"><button type="button" onClick={()=>edit(row)} disabled={busy}>Edit</button><button type="button" className="secondary" onClick={()=>void toggle(row)} disabled={busy}>{row.is_active?'Disable':'Enable'}</button><button type="button" className="secondary" onClick={()=>void showClaims(row)} disabled={busy}>Claims</button></div></td></tr>)}
   </tbody></table></div>
  </section>
  <section className="promo-admin-card">
   <div className="promo-admin-heading"><div><h2>Claim History</h2><p>Players, credited amounts and each Promo Bonus turnover status.</p></div><button type="button" className="secondary" onClick={()=>void showClaims(null)} disabled={busy}>All Claims</button></div>
   <div className="promo-admin-table-wrap"><table><thead><tr><th>Player</th><th>Promo Code</th><th>Bonus</th><th>Turnover</th><th>Status</th><th>Claimed</th></tr></thead><tbody>
    {claims.length===0?<tr><td colSpan={6}>Choose Claims on a Promo Code or All Claims to load history.</td></tr>:claims.map(row=><tr key={row.id}><td>{row.game_id||row.user_id}</td><td>{row.promo_code}</td><td>{money(row.bonus_amount)}</td><td>{money(row.turnover_completed)} / {money(row.turnover_required)}<small>Remaining {money(row.turnover_remaining)}</small></td><td>{row.turnover_status??'—'}</td><td>{new Date(row.created_at).toLocaleString()}</td></tr>)}
   </tbody></table></div>
  </section>
  <section className="promo-admin-card">
   <div className="promo-admin-heading"><div><h2>Admin Audit</h2><p>Record of Promo Code creation and configuration changes.</p></div><button type="button" className="secondary" onClick={()=>void showAudit()} disabled={busy}>Load Audit</button></div>
   <div className="promo-admin-table-wrap"><table><thead><tr><th>Action</th><th>Promo Code ID</th><th>Changed At</th></tr></thead><tbody>{audit.length===0?<tr><td colSpan={3}>Load audit history to review admin actions.</td></tr>:audit.map(row=><tr key={row.id}><td>{row.action}</td><td>{row.promo_code_id??'—'}</td><td>{new Date(row.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>
  </section>
 </div>;
}