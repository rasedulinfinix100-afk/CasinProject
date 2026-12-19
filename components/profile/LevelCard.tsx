'use client';
import { useEffect, useState } from 'react';
import { rewardEngineRequest } from '../../lib/aviatorAdmin';
import { useLanguage } from '../LanguageProvider';
import './LevelCard.css';
type LevelSummary = { current_level?: number | string; total_wager_bdt?: number; levels?: Array<{ level_number: number; level_name: string; reached?: boolean; cumulative_wager_required_bdt: number; }>; };
export default function LevelCard() {
 const { t } = useLanguage();
 const [summary,setSummary] = useState<LevelSummary|null>(null);
 const [loading,setLoading] = useState(true);
 useEffect(() => { let active=true; void (async()=>{ const result=await rewardEngineRequest({action:'player_summary'}); if(!active)return; if(!result.error&&result.data)setSummary(result.data as LevelSummary); setLoading(false); })(); return ()=>{active=false;}; }, []);
 const levels=summary?.levels??[];
 const currentRow=levels.find(level=>Number(level.level_number)===Number(summary?.current_level));
 const nextRow=levels.find(level=>!level.reached);
 const currentName=currentRow?.level_name||(loading?'…':'—');
 const nextName=nextRow?.level_name||'';
 const totalWager=Number(summary?.total_wager_bdt??0);
 const targetWager=Number(nextRow?.cumulative_wager_required_bdt??0);
 const progress=loading||!summary?0:nextRow&&targetWager>0?Math.max(0,Math.min(100,totalWager/targetWager*100)):100;
 const progressText=loading?'—':String(Math.round(progress))+'%';
 return <section className="level-card" aria-label={t('Level progress')}>
  <div className="level-heading"><strong><span className="level-crown" aria-hidden="true">♛</span> {currentName}</strong><span>{t('LEVEL PROGRESS')}</span></div>
  <div className="level-progress-meta"><span>{currentName}</span><strong>{progressText}</strong><span>{nextName||(loading?'…':t('MAX LEVEL'))}</span></div>
  <div className="level-track" role="progressbar" aria-label={t('Level progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{width:progress+'%'}} /></div>
  <p className="level-progress-label">{loading?t('Loading level progress…'):nextRow?totalWager.toLocaleString('en-BD')+' / '+targetWager.toLocaleString('en-BD')+' '+t('qualified wager'):t('Highest configured level reached')}</p>
 </section>;
}