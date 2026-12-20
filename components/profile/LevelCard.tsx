'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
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
 const nextRow=levels.find(level=>!level.reached);
 const totalWager=Number(summary?.total_wager_bdt??0);
 const targetWager=Number(nextRow?.cumulative_wager_required_bdt??0);
 const progress=loading||!summary?0:nextRow&&targetWager>0?Math.max(0,Math.min(100,totalWager/targetWager*100)):100;
 return <Link href="/User/My/LevelUp/" className="level-card level-card-progress-link" aria-label={t('Open level up progress')}>
  <div className="level-track" role="progressbar" aria-label={t('Level progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{width:progress+'%'}} /></div>
 </Link>;
}