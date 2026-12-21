'use client';
import {useCallback,useEffect,useState} from 'react';
import {useAccountState} from '../lib/useAccountState';
import {PROFILE_AVATARS,getProfileAvatarStorageKey,getProfileAvatarUrl} from '../lib/profileAvatars';
import {invalidateRewardSummaries,loadRewardLevelSummary} from '../lib/rewardPageSummaryCache';
import {rewardEngineRequest} from '../lib/aviatorAdmin';
import './LevelUpPage.css';
import {useLanguage} from './LanguageProvider';
const money=(v:unknown)=>'৳'+Number(v??0).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2});
const tierBadge=(name:string)=>{
 const tier=String(name??'').trim().toLowerCase();
 const badges:Record<string,{label:string;src:string}> = {
  bronze:{label:'Bronze',src:'/images/level-badges/bronze.png'},
  silver:{label:'Silver',src:'/images/level-badges/silver.png'},
  gold:{label:'Gold',src:'/images/level-badges/gold.png'},
  platinum:{label:'Platinum',src:'/images/level-badges/platinum.png'},
  diamond:{label:'Diamond',src:'/images/level-badges/diamond.png'},
  obsidian:{label:'Obsidian',src:'/images/level-badges/obsidian.png'},
  obal:{label:'Obal',src:'/images/level-badges/obal.png'},
  opal:{label:'Obal',src:'/images/level-badges/obal.png'},
  plutonium:{label:'Plutonium',src:'/images/level-badges/plutonium.png'}
 };
 return badges[tier]??null;
};
export default function LevelUpPage(){
 const {t}=useLanguage();
 const account=useAccountState();
 const [profileAvatar,setProfileAvatar]=useState<string|null>(null);
 useEffect(()=>{if(!account.userId){setProfileAvatar(null);return;}try{const saved=localStorage.getItem(getProfileAvatarStorageKey(account.userId));setProfileAvatar(saved&&PROFILE_AVATARS.includes(saved)?saved:null);}catch{setProfileAvatar(null);}},[account.userId]);
 const [data,setData]=useState<any>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [levelsExpanded,setLevelsExpanded]=useState(false),[selectedTier,setSelectedTier]=useState<string|null>(null),[claimModal,setClaimModal]=useState<{title:string;amount:string;detail:string}|null>(null),[historyExpanded,setHistoryExpanded]=useState(false),[historyFilter,setHistoryFilter]=useState<'rebate'|'level'|null>(null);
 useEffect(()=>{if(!claimModal)return;const timer=window.setTimeout(()=>setClaimModal(null),2700);return()=>window.clearTimeout(timer);},[claimModal]);
 const load=useCallback(async(force=false)=>{if(!account.userId)return;setLoading(true);setError('');if(force)invalidateRewardSummaries(account.userId);const r=await loadRewardLevelSummary(account.userId);if(r.error)setError(r.error.message);else setData(r.data);setLoading(false);},[account.userId]);
 useEffect(()=>{if(account.loading)return;if(!account.userId){setLoading(false);setData(null);return;}void load();},[account.loading,account.userId,load]);
 const claim=async(action:string,n?:number)=>{
  setBusy(action);setError('');setNotice('');
  const selectedLevel=(data?.levels??[]).find((l:any)=>Number(l.level_number)===Number(n));
  const rewardAmount=action==='claim_rebate'?money(data?.available_rebate_bdt):money(selectedLevel?.bonus_amount_bdt);
  const rewardName=action==='claim_rebate'?'Rebate':(tierBadge(String(selectedLevel?.level_name??''))?.label??String(selectedLevel?.level_name??'Level'))+' Bonus';
  const r=await rewardEngineRequest({action,...(n?{level_number:n}:{}),idempotency_key:crypto.randomUUID()});
  if(r.error)setError(r.error.message);
  else{setClaimModal({title:rewardName,amount:rewardAmount,detail:'Claim request accepted. Wallet credit is pending.'});await load(true);}
  setBusy('');
 };
 const next=(data?.levels??[]).find((x:any)=>!x.reached),pct=next?Math.min(100,Number(data?.total_wager_bdt??0)/Number(next.cumulative_wager_required_bdt)*100):100;
 const tierOrder=['bronze','silver','gold','platinum','diamond','obsidian','obal','plutonium'];
 const tierGroups=tierOrder.map(name=>({name,levels:(data?.levels??[]).filter((l:any)=>{const n=String(l.level_name??'').trim().toLowerCase();return n===name||(name==='obal'&&n==='opal');})})).filter(group=>group.levels.length>0);
 const tierTitle=(name:string)=>name==='obal'?'Obal':name.charAt(0).toUpperCase()+name.slice(1);
 const currentLevelRow=(data?.levels??[]).find((l:any)=>Number(l.level_number)===Number(data?.current_level));
 const currentTierName=tierBadge(String(currentLevelRow?.level_name??''))?.label??String(currentLevelRow?.level_name??'Starter');
 return <main className="rr-levelup-page"><div className="rr-levelup-content">
 <section className="rr-lu-profile-card" aria-label="Player level profile">
  <div className="rr-lu-profile-identity">
   <div className="rr-lu-profile-avatar">{profileAvatar?<img src={getProfileAvatarUrl(profileAvatar)} alt="" />:<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>}</div>
   <div className="rr-lu-profile-details">
    <strong className="rr-lu-account-name">{account.fullName||'Player'}</strong>
    <span className="rr-lu-game-id">{account.gameId||'—'}</span>
   </div>
   <div className="rr-lu-current-level">{currentTierName}</div>
  </div>
  <div className="rr-lu-profile-progress"><div className="rr-lu-profile-progress-track"><i style={{width:pct+'%'}}/></div><span>{Math.round(pct)}%</span></div>
 </section>
 {error&&<p className="rr-lu-error">{error}</p>}{notice&&<p className="rr-lu-notice">{notice}</p>}

 <section className="rr-lu-rebate"><div><small>AVAILABLE PER-BET REBATE</small><h2>{money(data?.available_rebate_bdt)}</h2><p>No minimum claim threshold.</p></div><button disabled={busy!==''||loading||!data?.rebate_settings?.rebate_enabled||Number(data?.available_rebate_bdt??0)<=0} onClick={()=>claim('claim_rebate')}>{busy==='claim_rebate'?'…':'Claim Rebate'}</button></section>
 <section className="rr-lu-panel rr-lu-levels-panel">
  <button className="rr-lu-levels-toggle" type="button" aria-expanded={levelsExpanded} onClick={()=>{setLevelsExpanded(v=>{if(v)setSelectedTier(null);return !v;});}}>
   <span className="rr-lu-toggle-title"><img className="rr-lu-toggle-art" src="/images/level-badges/levelup.png" alt="" loading="lazy"/>{t("Level Rewards")}</span>
   <span className={'rr-lu-chevron'+(levelsExpanded?' is-open':'')} aria-hidden="true">⌄</span>
  </button>
  {levelsExpanded&&<div className="rr-lu-tier-groups">
   {!tierGroups.length&&<p className="rr-lu-empty">No Levels configured yet.</p>}
   {tierGroups.map(group=>{
    const badge=tierBadge(group.name);
    const opened=selectedTier===group.name;
    return <div className="rr-lu-tier-group" key={group.name}>
     <button type="button" className="rr-lu-tier-select" aria-expanded={opened} onClick={()=>setSelectedTier(opened?null:group.name)}>
      <span className="rr-lu-tier-select-label">{badge&&<img src={badge.src} alt="" loading="lazy"/>}<b>{tierTitle(group.name)}</b></span>
      <small>{group.levels.length} {group.levels.length===1?'Level':'Levels'}</small>
      <span className={'rr-lu-chevron'+(opened?' is-open':'')} aria-hidden="true">⌄</span>
     </button>
     {opened&&<div className="rr-lu-level-list">
      {group.levels.map((l:any)=><article key={l.level_number} data-tier={group.name}>
       <span className="rr-lu-tier-badge" aria-label={tierTitle(group.name)+' badge'} title={tierTitle(group.name)}>{badge?<img src={badge.src} alt="" loading="lazy"/>:<span aria-hidden="true">✧</span>}</span>
       <div><b>Level {l.level_number}</b><small>Wager {money(l.cumulative_wager_required_bdt)} · Bonus {money(l.bonus_amount_bdt)}</small></div>
       {l.claimed?<em>{l.claim_status==='credited_turnover_active'||l.claim_status==='turnover_complete'?'CLAIMED':'REQUESTED'}</em>:l.reached?<button disabled={busy!==''} onClick={()=>claim('claim_level',Number(l.level_number))}>{busy==='claim_level'?'…':'Claim'}</button>:<em>LOCKED</em>}
      </article>)}
     </div>}
    </div>;
   })}
  </div>}
 </section>
 <section className="rr-lu-panel rr-lu-history-panel">
  <button type="button" className="rr-lu-history-toggle" aria-expanded={historyExpanded} onClick={()=>{setHistoryExpanded(v=>!v);setHistoryFilter(null);}}>
   <span className="rr-lu-history-heading"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>{t("Claim History")}</span>
   <span className={'rr-lu-chevron'+(historyExpanded?' is-open':'')} aria-hidden="true">⌄</span>
  </button>
  {historyExpanded&&<>
   <div className="rr-lu-history-filters">
    <button type="button" className={historyFilter==='rebate'?'active':''} aria-pressed={historyFilter==='rebate'} onClick={()=>setHistoryFilter(historyFilter==='rebate'?null:'rebate')}>{t("Rebate Bonus")}</button>
    <button type="button" className={historyFilter==='level'?'active':''} aria-pressed={historyFilter==='level'} onClick={()=>setHistoryFilter(historyFilter==='level'?null:'level')}>{t("Level Bonus")}</button>
   </div>
   {historyFilter&&<div className="rr-lu-history-list">
    {(data?.claims??[]).filter((claim:any)=>historyFilter==='level'?claim.reward_type==='level_bonus':claim.reward_type!=='level_bonus').map((claim:any)=><article key={claim.id}>
     <div><b>{historyFilter==='level'?'Level '+claim.level_number+' Bonus':'Rebate Bonus'}</b><small>{new Date(claim.created_at).toLocaleString('en-GB')}</small></div>
     <strong>{money(claim.amount_bdt)}</strong>
     <em>{claim.status==='credited_turnover_active'||claim.status==='turnover_complete'?'CLAIMED':claim.status==='requested_wallet_pending'?'REQUESTED':claim.status.replaceAll('_',' ')}</em>
    </article>)}
    {!(data?.claims??[]).some((claim:any)=>historyFilter==='level'?claim.reward_type==='level_bonus':claim.reward_type!=='level_bonus')&&<p>No {historyFilter==='level'?'Level':'Rebate'} Bonus history yet.</p>}
   </div>}
  </>}
 </section>
 {loading&&<p className="rr-lu-loading">{t("Loading verified Wager progress…")}</p>}
 </div>{claimModal&&<div className="rr-lu-claim-overlay" role="dialog" aria-modal="true" aria-label="Claim success"><div className="rr-lu-claim-card"><div className="rr-lu-success-mark"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 33l12 12 25-27"/></svg></div><span className="rr-lu-claim-kicker">REWARD CLAIM</span><h2>{claimModal.title}</h2><strong className="rr-lu-claim-amount">{claimModal.amount}</strong><p>{claimModal.detail}</p></div></div>}</main>;
}
