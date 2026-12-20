'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { wagerBonusRequest } from '../../lib/aviatorAdmin';
import './WagerBonusManagement.css';

const periods = ['daily','weekly','monthly'] as const;
const titles: Record<string,string> = { daily:'Daily Bonus', weekly:'Weekly Bonus', monthly:'Monthly Bonus' };
const money = (v: unknown) => '৳' + Number(v ?? 0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const blank = (period: string) => ({period,target_wager_bdt:'',bonus_percent:'',turnover_multiplier:'0',enabled:false});

export default function WagerBonusManagement() {
  const [configs,setConfigs] = useState<any[]>([]);
  const [form,setForm] = useState<any>(blank('daily'));
  const [claims,setClaims] = useState<any[]>([]);
  const [search,setSearch] = useState('');
  const [filter,setFilter] = useState('all');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const r = await wagerBonusRequest({action:'admin_summary'});
    if(r.error) setError(r.error.message);
    else { setConfigs(r.data.configs ?? []); setClaims(r.data.recent_claims ?? []); }
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  const edit = (period:string) => {
    const c = configs.find(x=>x.period===period);
    setForm(c ? {period,target_wager_bdt:String(c.target_wager_bdt),bonus_percent:String(c.bonus_percent),turnover_multiplier:String(c.turnover_multiplier),enabled:!!c.enabled} : blank(period));
  };
  const save = async (e:FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    const r = await wagerBonusRequest({action:'admin_save_config',...form});
    if(r.error) setError(r.error.message);
    else {setNotice(titles[form.period]+' settings saved.');await load();}
    setBusy(false);
  };
  const history = async () => {
    setBusy(true); setError('');
    const r=await wagerBonusRequest({action:'admin_claim_history',...(filter!=='all'?{period:filter}:{}),...(search.trim()?{player_user_id:search.trim()}: {})});
    if(r.error) setError(r.error.message); else setClaims(r.data.claims??[]);
    setBusy(false);
  };
  const choose = (period:string) => { edit(period); setNotice(''); setError(''); };

  return <div className="wager-bonus-admin">
    <section className="wba-intro"><span>WAGER BONUS CONTROL</span><h2>Daily · Weekly · Monthly</h2><p>Configure wager targets, percentage rewards and independent turnover multipliers. Each claim stores its own settings snapshot.</p></section>
    {error&&<p className="wba-message is-error" role="alert">{error}</p>}
    {notice&&<p className="wba-message" role="status">{notice}</p>}
    <section className="wba-config-grid">
      {periods.map(p=>{const c=configs.find(x=>x.period===p);return <button type="button" key={p} className={'wba-period-card'+(form.period===p?' selected':'')} onClick={()=>choose(p)}>
        <span>{titles[p]}</span><strong>{c?.enabled?'Enabled':'Disabled'}</strong>
        <small>{c?money(c.target_wager_bdt)+' target · '+c.bonus_percent+'% bonus':'Not configured'}</small>
        <small>{c?'Turnover '+c.turnover_multiplier+'×':'Tap to configure'}</small>
      </button>;})}
    </section>
    <section className="wba-panel">
      <header><div><h3>{titles[form.period]||'Bonus'} Configuration</h3><p>Set the qualifying wager, bonus percentage and turnover requirement.</p></div></header>
      <form onSubmit={save} className="wba-form">
        <label>Qualifying Wager Target (BDT)<input type="number" min="0.01" step="0.01" required value={form.target_wager_bdt} onChange={e=>setForm({...form,target_wager_bdt:e.target.value})}/></label>
        <label>Bonus Percentage (%)<input type="number" min="0.0001" max="100" step="0.0001" required value={form.bonus_percent} onChange={e=>setForm({...form,bonus_percent:e.target.value})}/></label>
        <label>Turnover Multiplier (×)<input type="number" min="0" max="10000" step="0.01" required value={form.turnover_multiplier} onChange={e=>setForm({...form,turnover_multiplier:e.target.value})}/></label>
        <label className="wba-toggle"><input type="checkbox" checked={!!form.enabled} onChange={e=>setForm({...form,enabled:e.target.checked})}/> Enable this bonus</label>
        <div className="wba-preview"><span>Example bonus</span><strong>{form.target_wager_bdt&&form.bonus_percent?money(Number(form.target_wager_bdt)*Number(form.bonus_percent)/100):money(0)}</strong><small>Turnover required: {form.target_wager_bdt&&form.bonus_percent?money(Number(form.target_wager_bdt)*Number(form.bonus_percent)/100*Number(form.turnover_multiplier||0)):money(0)}</small></div>
        <button type="submit" disabled={busy||loading}>{busy?'Saving…':'Save '+(titles[form.period]||'Bonus')+' Settings'}</button>
      </form>
    </section>
    <section className="wba-panel">
      <header><div><h3>Wager Bonus Claim History</h3><p>Search by player Auth UID and filter by bonus period.</p></div></header>
      <div className="wba-filter">
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Player Auth UID (optional)"/>
        <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All periods</option>{periods.map(p=><option key={p} value={p}>{titles[p]}</option>)}</select>
        <button type="button" disabled={busy} onClick={history}>Search</button>
        <button type="button" className="wba-secondary" disabled={busy} onClick={load}>Refresh</button>
      </div>
      <div className="wba-table-wrap"><table><thead><tr><th>Player</th><th>Period</th><th>Wager Target</th><th>Bonus</th><th>Turnover</th><th>Status</th><th>Claimed</th></tr></thead><tbody>
        {claims.map(c=><tr key={c.id}><td><code>{c.player_user_id}</code></td><td>{titles[c.period]||c.period}</td><td>{money(Number(c.target_wager_snapshot_bdt)*Number(c.target_units))}</td><td>{money(c.amount_bdt)}<small>{c.bonus_percent_snapshot}%</small></td><td>{money(c.turnover_progress_bdt)} / {money(c.turnover_required_bdt)}<small>{c.turnover_multiplier_snapshot}×</small></td><td><span className={'wba-status '+c.status}>{c.status.replaceAll('_',' ')}</span></td><td>{new Date(c.created_at).toLocaleString('en-GB')}</td></tr>)}
        {!claims.length&&<tr><td colSpan={7} className="wba-empty">{loading?'Loading…':'No claims found.'}</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
