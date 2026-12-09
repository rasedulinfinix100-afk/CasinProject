'use client';

import { useEffect, useState } from 'react';
import AdminShell from './AdminShell';
import { supabase } from '../../lib/supabase';
import './AdminDepositControl.css';

type Method = {
 id:string; code:string; name:string; instructions:string; receiver_number:string; min_amount:number; max_amount:number;
 bonus_enabled:boolean; bonus_percent:number; bonus_max_amount:number; is_active:boolean;
 sort_order:number; logo_url:string|null; logo_path:string|null; archived_at:string|null;
};
type Settings={turnover_multiplier_with_bonus:number;turnover_multiplier_without_bonus:number;loss_balance_threshold:number};
const blank={id:'',code:'',name:'',instructions:'',receiver_number:'',min_amount:'100',max_amount:'50000',bonus_enabled:false,bonus_percent:'0',bonus_max_amount:'0',is_active:false,sort_order:'0',logo_url:'',logo_path:''};
const readFunctionError=async(error:unknown,fallback:string)=>{
 if(error&&typeof error==='object'&&'context' in error){
  const context=(error as {context?:unknown}).context;
  if(context instanceof Response){
   try{const body=await context.clone().json() as {error?:string;message?:string};if(body?.error||body?.message)return body.error||body.message||fallback;}catch{}
  }
 }
 if(error instanceof Error&&error.message)return error.message;
 return fallback;
};

export default function AdminDepositControl(){
 const [settings,setSettings]=useState<Settings>({turnover_multiplier_with_bonus:1,turnover_multiplier_without_bonus:1,loss_balance_threshold:30});
 const [methods,setMethods]=useState<Method[]>([]);
 const [form,setForm]=useState(blank);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const load=async()=>{
  setLoading(true);setError('');
  const {data,error}=await supabase.functions.invoke('deposit-admin-control',{body:{action:'get'}});
  if(error||!data){setError(error?.message??'Could not load settings');setLoading(false);return;}
  setSettings(data.settings);setMethods(data.methods??[]);setLoading(false);
 };
 useEffect(()=>{void load();},[]);
 const saveSettings=async()=>{
  setSaving(true);setMessage('');setError('');
  const {data,error}=await supabase.functions.invoke('deposit-admin-control',{body:{action:'save_settings',...settings}});
  if(error||data?.error){setError(data?.error??error?.message??'Save failed');}
  else {setSettings(data.settings);setMessage('Deposit rules saved successfully.');}
  setSaving(false);
 };
 const saveMethod=async(e:React.FormEvent)=>{
  e.preventDefault();setSaving(true);setMessage('');setError('');
  if(form.is_active&&form.instructions.trim().length<5){setError('To activate this payment method, enter verified player payment instructions.');setSaving(false);return;}
  if(form.is_active&&!/^01[3-9]\d{8}$/.test(form.receiver_number.replace(/[\s-]/g,''))){setError('Enter a valid Bangladesh receiver number (01XXXXXXXXX) before activating this method.');setSaving(false);return;}
  if(!form.code.trim()||!form.name.trim()||Number(form.min_amount)<=0||Number(form.max_amount)<Number(form.min_amount)){setError('Check the method code, name and deposit amount limits.');setSaving(false);return;}
  const payload={...form,receiver_number:form.receiver_number.replace(/[\s-]/g,''),min_amount:Number(form.min_amount),max_amount:Number(form.max_amount),bonus_percent:Number(form.bonus_percent),bonus_max_amount:Number(form.bonus_max_amount),sort_order:Number(form.sort_order),required_fields:['payment_reference','sender_account']};
  const {data,error}=await supabase.functions.invoke('deposit-admin-control',{body:{action:'save_method',...payload}});
  if(error||data?.error){setError(data?.error??await readFunctionError(error,'Method save failed'));}
  else {setMessage('Payment method saved.');setForm(blank);await load();}
  setSaving(false);
 };
 const edit=(m:Method)=>setForm({id:m.id,code:m.code,name:m.name,instructions:m.instructions,receiver_number:m.receiver_number??'',min_amount:String(m.min_amount),max_amount:String(m.max_amount),bonus_enabled:m.bonus_enabled,bonus_percent:String(m.bonus_percent),bonus_max_amount:String(m.bonus_max_amount),is_active:m.is_active,sort_order:String(m.sort_order),logo_url:m.logo_url??'',logo_path:m.logo_path??''});
 const archive=async(id:string)=>{
  if(!confirm('Archive this payment method?'))return;
  const {data,error}=await supabase.functions.invoke('deposit-admin-control',{body:{action:'archive_method',id}});
  if(error||data?.error)setError(data?.error??await readFunctionError(error,'Archive failed'));
  else {setMessage('Payment method archived.');await load();}
 };
 return <AdminShell title="Deposit Control" subtitle="Manage payment methods, deposit limits, bonuses and turnover policy." requireDepositAdmin>
  <div className="adc-warning"><b>LIVE DEPOSIT CONFIGURATION</b><span>Only active methods are shown to players. Every submitted amount is checked again by the backend.</span></div>
  {error&&<p className="adc-feedback error" role="alert">{error}</p>}{message&&<p className="adc-feedback" role="status">{message}</p>}
  <section className="adc-rule"><div><small>TURNOVER FORMULA</small><strong>(Deposit + Bonus) × Multiplier</strong><p>Each approved deposit receives its own turnover record.</p></div><div><small>QUALIFYING PROGRESS</small><strong>Net Loss Only</strong><p>Settled stake minus returned amount, minimum zero.</p></div><div><small>WITHDRAWAL LOCK</small><strong>Active / Queued</strong><p>Withdrawal is blocked while either status exists.</p></div></section>
  <section className="adc-card adc-settings">
   <div><h2>Turnover Rules</h2><p>Changes apply to new deposits only. Existing turnover snapshots remain unchanged.</p></div>
   <label>Multiplier with bonus<input type="number" min="0" step="0.01" value={settings.turnover_multiplier_with_bonus} onChange={e=>setSettings({...settings,turnover_multiplier_with_bonus:Number(e.target.value)})}/></label>
   <label>Multiplier without bonus<input type="number" min="0" step="0.01" value={settings.turnover_multiplier_without_bonus} onChange={e=>setSettings({...settings,turnover_multiplier_without_bonus:Number(e.target.value)})}/></label>
   <label>Loss balance threshold (BDT)<input type="number" min="0" step="0.01" value={settings.loss_balance_threshold} onChange={e=>setSettings({...settings,loss_balance_threshold:Number(e.target.value)})}/></label>
   <button type="button" disabled={saving||loading} onClick={()=>void saveSettings()}>{saving?'Saving…':'Save Turnover Rules'}</button>
  </section>
  <section className="adc-methods">
   <div className="adc-section-heading"><div><h2>Payment Methods</h2><p>Create, edit, activate, reorder or archive methods</p></div><span>{methods.filter(m=>m.is_active&&!m.archived_at).length} active</span></div>
   {loading?<p>Loading payment configuration…</p>:methods.map(m=><article className="adc-method-row" key={m.id}><div><b>{m.name}</b><small>{m.code} · BDT {m.min_amount}–{m.max_amount} · {m.bonus_enabled?m.bonus_percent+'% bonus':'No bonus'} · {m.is_active&&!m.archived_at?'Active':m.archived_at?'Archived':'Disabled'}</small></div><button type="button" onClick={()=>edit(m)} disabled={!!m.archived_at}>Edit</button><button type="button" onClick={()=>void archive(m.id)} disabled={!!m.archived_at}>Archive</button></article>)}
  </section>
  <form className="adc-card adc-method-form" onSubmit={saveMethod}>
   <h2>{form.id?'Edit Payment Method':'Add Payment Method'}</h2>
   <div className="adc-form-grid">
    <label>Method code<input required pattern="[a-z0-9][a-z0-9_-]{1,39}" value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="bkash"/></label>
    <label>Player-visible name<input required minLength={2} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="bKash"/></label>
    <label>Minimum amount<input required type="number" min="1" step="0.01" value={form.min_amount} onChange={e=>setForm({...form,min_amount:e.target.value})}/></label>
    <label>Maximum amount<input required type="number" min="1" step="0.01" value={form.max_amount} onChange={e=>setForm({...form,max_amount:e.target.value})}/></label>
    <label>Bonus percentage<input type="number" min="0" max="500" step="0.01" value={form.bonus_percent} onChange={e=>setForm({...form,bonus_percent:e.target.value})}/></label>
    <label>Bonus maximum (BDT)<input type="number" min="0" step="0.01" value={form.bonus_max_amount} onChange={e=>setForm({...form,bonus_max_amount:e.target.value})}/></label>
    <label>Display order<input type="number" step="1" value={form.sort_order} onChange={e=>setForm({...form,sort_order:e.target.value})}/></label>
    <label>Logo Image URL (optional)<input type="url" value={form.logo_url} onChange={e=>setForm({...form,logo_url:e.target.value,logo_path:''})} placeholder="https://example.com/logo.svg"/></label>
    <label>Local Logo Path (optional)<input value={form.logo_path} onChange={e=>setForm({...form,logo_path:e.target.value,logo_url:''})} placeholder="public/images/payment-methods/bkash.svg"/></label>
   </div>
   <label>Receiver mobile number<input type="tel" inputMode="numeric" maxLength={17} value={form.receiver_number} onChange={e=>setForm({...form,receiver_number:e.target.value})} placeholder="01XXXXXXXXX"/></label>
   <label className="adc-wide">Player payment instructions<textarea maxLength={2000} rows={3} value={form.instructions} onChange={e=>setForm({...form,instructions:e.target.value})} placeholder="Payment account and transfer instructions"/></label>
   {(form.logo_url||form.logo_path)&&<div className="adc-logo-preview"><small>Logo Preview</small><img src={form.logo_url||`/CasinProject${form.logo_path.startsWith("public/")?"/"+form.logo_path.slice(7):form.logo_path}`} alt="Payment method logo preview" onError={e=>{e.currentTarget.style.display="none";}}/></div>}
   <div className="adc-toggle-row"><label><input type="checkbox" checked={form.bonus_enabled} onChange={e=>setForm({...form,bonus_enabled:e.target.checked})}/> Enable bonus</label><label><input type="checkbox" checked={form.is_active} onChange={e=>setForm({...form,is_active:e.target.checked})}/> Active for players</label></div>
   <div className="adc-form-actions"><button type="submit" disabled={saving}>{saving?'Saving…':'Save Method'}</button><button type="button" onClick={()=>setForm(blank)}>Clear</button></div>
  </form>
 </AdminShell>;
}
