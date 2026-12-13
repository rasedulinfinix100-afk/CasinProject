'use client';

import { useCallback,useEffect,useMemo,useState } from 'react';
import AdminShell from './AdminShell';
import { jackpotAAdminRequest } from '../../lib/jackpotAAdmin';
import './JackpotAAdminControl.css';

type Segment={index:number;prize_bdt:number;probability_bps:number;min_bet_bdt:number;max_bet_bdt:number};
type Settings={game_enabled:boolean;maintenance_mode:boolean;emergency_stop:boolean;background_music_enabled:boolean;wheel_sound_enabled:boolean;base_bet_bdt:number;min_bet_bdt:number;max_bet_bdt:number;maximum_payout_bdt:number;spin_duration_ms:number;rtp_percent:number;house_edge_percent:number;revision:number;segments:Segment[]};
const defaultSegments:Segment[]=[
{index:0,prize_bdt:10000,probability_bps:95,min_bet_bdt:1,max_bet_bdt:10000},
{index:1,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
{index:2,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
{index:3,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
{index:4,prize_bdt:9000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:5,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
{index:6,prize_bdt:200,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:7,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
{index:8,prize_bdt:8000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:9,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
{index:10,prize_bdt:300,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:11,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
{index:12,prize_bdt:7000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:13,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
{index:14,prize_bdt:400,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:15,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
{index:16,prize_bdt:6000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
{index:17,prize_bdt:0,probability_bps:892,min_bet_bdt:0,max_bet_bdt:0},
{index:18,prize_bdt:100,probability_bps:455,min_bet_bdt:1,max_bet_bdt:10000},
{index:19,prize_bdt:0,probability_bps:891,min_bet_bdt:0,max_bet_bdt:0},
{index:20,prize_bdt:5000,probability_bps:10,min_bet_bdt:1,max_bet_bdt:10000},
];
const defaults:Settings={game_enabled:false,maintenance_mode:false,emergency_stop:false,background_music_enabled:false,wheel_sound_enabled:false,base_bet_bdt:100,min_bet_bdt:1,max_bet_bdt:10000,maximum_payout_bdt:1000000,spin_duration_ms:7200,rtp_percent:95,house_edge_percent:5,revision:0,segments:defaultSegments};
const money=(v:number)=>Number(v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const zeroIndexes=[1,3,5,7,9,11,13,15,17,19];

export default function JackpotAAdminControl(){
 const [settings,setSettings]=useState<Settings>(defaults);
 const [registration,setRegistration]=useState('disabled');
 const [audit,setAudit]=useState<any[]>([]);
 const [ops,setOps]=useState<any>(null);
 const [reason,setReason]=useState('');
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const maxRowRtp=useMemo(()=>Math.max(0,...settings.segments.filter(s=>s.prize_bdt>0).map(s=>Number(s.probability_bps)*Number(s.prize_bdt)/10000/Math.max(.01,Number(settings.base_bet_bdt))*100)),[settings.segments,settings.base_bet_bdt]);
 const totalOdds=useMemo(()=>settings.segments.reduce((sum,s)=>sum+Number(s.probability_bps),0),[settings.segments]);
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  const [cfg,operations]=await Promise.all([jackpotAAdminRequest({action:'get'}),jackpotAAdminRequest({action:'operations'})]);
  if(cfg.error||!cfg.data?.settings){setError(cfg.error?.message||'Unable to load Jackpot A settings.');setLoading(false);return;}
  setRegistration(cfg.data.registration_status||'disabled');
  setSettings({...defaults,...cfg.data.settings,segments:Array.isArray(cfg.data.settings.segments)?cfg.data.settings.segments:defaultSegments});
  setAudit(Array.isArray(cfg.data.audit_history)?[...cfg.data.audit_history].reverse():[]);
  if(!operations.error)setOps(operations.data);
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const update=(key:keyof Settings,value:any)=>setSettings(current=>({...current,[key]:value}));
 const updateSegment=(index:number,key:'prize_bdt'|'probability_bps'|'min_bet_bdt'|'max_bet_bdt',value:number)=>{
  setSettings(current=>({...current,segments:current.segments.map(s=>s.index===index?{...s,[key]:value}:s)}));
 };
 const save=async()=>{
  if(reason.trim().length<5){setError('Admin audit reason must contain at least 5 characters.');return;}
  if(settings.segments.length!==21){setError('The wheel must contain exactly 21 segments.');return;}
  if(totalOdds!==10000){setError('All 21 segment probabilities must total exactly 10,000 basis points (100%).');return;}
  if(maxRowRtp>95){setError('Maximum row RTP cannot exceed 95%; minimum theoretical House Edge must remain at least 5%.');return;}
  if(settings.min_bet_bdt<=0||settings.max_bet_bdt<settings.min_bet_bdt||settings.base_bet_bdt<=0){setError('Check Base Bet and default minimum/maximum bet limits.');return;}
  if(settings.segments.filter(s=>s.prize_bdt===0).length!==10||settings.segments.filter(s=>s.prize_bdt>0).length!==11){setError('The wheel must contain eleven prize rows and ten separate zero rows.');return;}
  if(settings.segments.some((s,i)=>s.index!==i)){setError('Segment indexes must remain ordered from 1 to 21.');return;}
  if(settings.segments.some(s=>zeroIndexes.includes(s.index)?(s.prize_bdt!==0||s.min_bet_bdt!==0||s.max_bet_bdt!==0):(s.prize_bdt<=0||s.min_bet_bdt<settings.min_bet_bdt||s.max_bet_bdt<s.min_bet_bdt||s.max_bet_bdt>settings.max_bet_bdt))){setError('Check the per-row minimum and maximum bets. Zero rows cannot accept bets.');return;}
  setSaving(true);setError('');setNotice('');
  const payload={game_enabled:settings.game_enabled,maintenance_mode:settings.maintenance_mode,emergency_stop:settings.emergency_stop,background_music_enabled:settings.background_music_enabled,wheel_sound_enabled:settings.wheel_sound_enabled,base_bet_bdt:Number(settings.base_bet_bdt),min_bet_bdt:Number(settings.min_bet_bdt),max_bet_bdt:Number(settings.max_bet_bdt),maximum_payout_bdt:Number(settings.maximum_payout_bdt),spin_duration_ms:Number(settings.spin_duration_ms),segments:settings.segments.map(s=>({index:s.index,prize_bdt:Number(s.prize_bdt),probability_bps:Number(s.probability_bps),min_bet_bdt:Number(s.min_bet_bdt),max_bet_bdt:Number(s.max_bet_bdt)}))};
  const result=await jackpotAAdminRequest({action:'update',settings:payload,reason:reason.trim()});
  if(result.error||!result.data?.updated){setError(result.data?.error||result.error?.message||'Settings were not saved.');setSaving(false);return;}
  setReason('');setNotice('Configuration saved. New spins use this revision; in-progress spins retain their original configuration snapshot.');await load();setSaving(false);
 };
 if(loading)return <AdminShell title="Jackpot A Controls" subtitle="Project 2 · Main Admin only"><div className="jackpot-a-admin-loading">Loading Jackpot A configuration…</div></AdminShell>;
 return <AdminShell title="Jackpot A Controls" subtitle="Project 2 server configuration · Main Admin only" requireJackpotAAdmin>
  <div className="jackpot-a-admin">
   <section className="jackpot-a-admin-status"><div><small>GAME REGISTRATION</small><strong>Jackpot A · jackpot_a</strong><span>Bridge Game ID · a6a7f8d4-3b7a-4c29-9b5d-2e6c9f41a8b3</span></div><b className={registration==='active'?'is-active':''}>{registration.toUpperCase()}</b></section>
   <div className="jackpot-a-admin-warning"><strong>Real-money safety gate</strong><p>Registration remains disabled until wallet/Bridge conformance tests pass. Game ON cannot bypass this gate. In-progress spins retain their saved configuration snapshot.</p></div>
   {error&&<div className="jackpot-a-admin-error">{error}</div>}{notice&&<div className="jackpot-a-admin-success">{notice}</div>}
   <section className="jackpot-a-admin-card"><header><div><h2>Game Operations</h2><p>Revision {settings.revision}</p></div></header>
    <div className="jackpot-a-admin-row"><div><strong>Game ON / OFF</strong><small>Accept new real-money spins only after registration is active.</small></div><input type="checkbox" checked={settings.game_enabled} disabled={registration!=='active'} onChange={e=>update('game_enabled',e.target.checked)}/></div>
    <div className="jackpot-a-admin-row"><div><strong>Maintenance Mode</strong><small>Pause new spins; already debited spins can still settle.</small></div><input type="checkbox" checked={settings.maintenance_mode} onChange={e=>update('maintenance_mode',e.target.checked)}/></div>
    <div className="jackpot-a-admin-row"><div><strong>Emergency Stop</strong><small>Immediately reject new spins.</small></div><input type="checkbox" checked={settings.emergency_stop} onChange={e=>update('emergency_stop',e.target.checked)}/></div>
    <div className="jackpot-a-admin-row"><div><strong>Background Music Available</strong><small>Enable only after the music file and playback integration are verified.</small></div><input type="checkbox" checked={settings.background_music_enabled} onChange={e=>update('background_music_enabled',e.target.checked)}/></div>
    <div className="jackpot-a-admin-row"><div><strong>Wheel Sound Available</strong><small>Enable only after wheel sound files and playback integration are verified.</small></div><input type="checkbox" checked={settings.wheel_sound_enabled} onChange={e=>update('wheel_sound_enabled',e.target.checked)}/></div>
   </section>
   <section className="jackpot-a-admin-card"><header><div><h2>Base Bet & Default Limits</h2><p>Each prize row can override its own minimum and maximum stake.</p></div></header>
    <div className="jackpot-a-admin-fields">
     <label>Base Bet (BDT)<input type="number" min="0.01" step="0.01" value={settings.base_bet_bdt} onChange={e=>update('base_bet_bdt',Number(e.target.value))}/></label>
     <label>Default Minimum Bet / Row<input type="number" min="0.01" step="0.01" value={settings.min_bet_bdt} onChange={e=>update('min_bet_bdt',Number(e.target.value))}/></label>
     <label>Default Maximum Bet / Row<input type="number" min="0.01" step="0.01" value={settings.max_bet_bdt} onChange={e=>update('max_bet_bdt',Number(e.target.value))}/></label>
     <label>Maximum Payout (BDT)<input type="number" min="0.01" step="0.01" value={settings.maximum_payout_bdt} onChange={e=>update('maximum_payout_bdt',Number(e.target.value))}/></label>
     <label>Spin Duration (ms)<input type="number" min="4000" max="15000" step="100" value={settings.spin_duration_ms} onChange={e=>update('spin_duration_ms',Number(e.target.value))}/></label>
    </div>
    <div className="jackpot-a-admin-metrics"><div><small>MAXIMUM ROW RTP</small><strong>{maxRowRtp.toFixed(2)}%</strong></div><div><small>MINIMUM HOUSE EDGE</small><strong>{(100-maxRowRtp).toFixed(2)}%</strong></div><div><small>ODDS TOTAL</small><strong>{(totalOdds/100).toFixed(2)}%</strong></div></div>
   </section>
   <section className="jackpot-a-admin-card"><header><div><h2>21 Wheel Segments & Per-Row Limits</h2><p>Ten separate zero rows cannot be selected. Odds use basis points (100 = 1%).</p></div></header>
    <div className="jackpot-a-admin-segments">
     {settings.segments.map(s=><div className="jackpot-a-admin-segment" key={s.index}><b>#{s.index+1}</b><label>Prize (৳)<input type="number" min="0" step="0.01" value={s.prize_bdt} disabled={zeroIndexes.includes(s.index)} onChange={e=>updateSegment(s.index,'prize_bdt',Number(e.target.value))}/></label><label>Odds (bps)<input type="number" min="0" max="10000" step="1" value={s.probability_bps} onChange={e=>updateSegment(s.index,'probability_bps',Number(e.target.value))}/></label><label>Min Bet<input type="number" min="0" step="0.01" value={s.min_bet_bdt} disabled={zeroIndexes.includes(s.index)} onChange={e=>updateSegment(s.index,'min_bet_bdt',Number(e.target.value))}/></label><label>Max Bet<input type="number" min="0" step="0.01" value={s.max_bet_bdt} disabled={zeroIndexes.includes(s.index)} onChange={e=>updateSegment(s.index,'max_bet_bdt',Number(e.target.value))}/></label></div>)}
    </div>
    <p className="jackpot-a-admin-footnote">For each selectable row, RTP = Probability × Prize ÷ Base Bet. The server rejects any row above 95% RTP, any invalid per-row bet range, and any odds total other than 100%.</p>
   </section>
   <section className="jackpot-a-admin-card"><header><div><h2>Save Configuration</h2><p>Reason is stored with the essential Admin audit entry.</p></div></header><label className="jackpot-a-admin-reason">Change reason<textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why are these settings being changed?"/></label><button className="jackpot-a-admin-save" disabled={saving} onClick={save}>{saving?'SAVING…':'SAVE JACKPOT A SETTINGS'}</button></section>
   <section className="jackpot-a-admin-card"><header><div><h2>Spin Operations</h2><p>Recent server-recorded outcomes and settlement state.</p></div><button onClick={()=>void load()}>REFRESH</button></header>{ops?.summary&&<div className="jackpot-a-admin-metrics"><div><small>TOTAL</small><strong>{ops.summary.total_spins}</strong></div><div><small>SETTLED</small><strong>{ops.summary.settled_spins}</strong></div><div><small>PENDING</small><strong>{ops.summary.pending_spins}</strong></div><div><small>FAILED</small><strong>{ops.summary.failed_spins}</strong></div></div>}<div className="jackpot-a-admin-ops">{(ops?.spins??[]).map((s:any)=><div key={s.id}><span>{String(s.id).slice(0,8)} · {s.status}</span><b>Stake ৳{money(Number(s.stake_bdt))}</b><strong>Win ৳{money(Number(s.payout_bdt??0))}</strong></div>)}</div></section>
   <section className="jackpot-a-admin-card"><header><div><h2>Configuration Audit</h2><p>Latest retained settings changes.</p></div></header>{audit.slice(0,10).map((a:any,i)=><div className="jackpot-a-admin-audit" key={i}><strong>{a.action||'configuration_updated'}</strong><span>{a.reason}</span><small>{a.created_at?new Date(a.created_at).toLocaleString():'—'}</small></div>)}</section>
  </div>
 </AdminShell>;
}
