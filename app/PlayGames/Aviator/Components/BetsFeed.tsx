'use client';

import { useState } from 'react';
type Props = { phase: string; multiplier: number };
const demoBets = [{name:'Player_8***2',bet:250,at:2.31,win:577.5},{name:'Lucky_***91',bet:100,at:1.84,win:184},{name:'BD_***704',bet:500,at:0,win:0},{name:'Avi_***116',bet:200,at:3.12,win:624}];
export default function BetsFeed({phase,multiplier}:Props) {
  const [tab,setTab]=useState('ALL BETS');
  return <aside className="bets-feed">
    <div className="feed-tabs">{['ALL BETS','MY BETS','TOP'].map(t=><button type="button" key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <div className="feed-heading"><strong>{tab}</strong><span>{phase==='flying'?'LIVE':'DEMO'}</span></div>
    <div className="feed-columns"><span>PLAYER</span><span>BET BDT</span><span>x</span><span>WIN BDT</span></div>
    {demoBets.map((b,i)=><div className="feed-row" key={b.name}><span className="feed-player"><i>{['A','L','B','A'][i]}</i>{b.name}</span><b>{b.bet.toLocaleString('en-US')}</b><span>{b.at?b.at.toFixed(2):'—'}</span><strong className={b.win?'feed-win':''}>{b.win?b.win.toLocaleString('en-US'):'—'}</strong></div>)}
    <div className="feed-foot"><span>DEMO DATA ONLY</span><strong>Multiplier {multiplier.toFixed(2)}x</strong></div>
  </aside>;
}
