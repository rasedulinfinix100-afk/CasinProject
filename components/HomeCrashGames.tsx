'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { homeCrashGamesRequest } from '../lib/homeCrashGamesApi';
import './HomeCrashGames.css';
import { publicAssetUrl } from '../lib/publicAssetUrl';
import { useLanguage } from './LanguageProvider';

type Game = { id:string; game_key:string; game_name:string; image_path:string; media_type:'image'|'video'; game_route:string; badge:'none'|'new'|'hot'|'popular'; is_enabled:boolean; sort_order:number };

export default function HomeCrashGames() {
  const {t}=useLanguage();
  const [games,setGames]=useState<Game[]>([]);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{let alive=true;homeCrashGamesRequest({action:'public_list'}).then(({data})=>{if(alive&&Array.isArray(data?.games))setGames(data.games);if(alive)setLoaded(true);});return()=>{alive=false;};},[]);
  if(!loaded||!games.length)return null;
  return <section className="home-crash-games" id="games" aria-label={t('Games')}>
    <div className="home-crash-grid">{games.map(game=>{
      const tile=<><div className="home-crash-art">{game.media_type==='video'?<video src={publicAssetUrl(game.image_path)} autoPlay muted loop playsInline preload="metadata" aria-label={game.game_name}/>:<img src={game.image_path} alt={game.game_name} loading="lazy"/>}{game.badge!=='none'&&<b className={'home-crash-badge '+game.badge}>{t(game.badge.toUpperCase())}</b>}{!game.is_enabled&&<span className="home-crash-disabled">{t('UNAVAILABLE')}</span>}</div><strong>{game.game_name}</strong></>;
      return game.is_enabled?<Link className="home-crash-card" href={game.game_route} key={game.id} onClick={event => {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent('rrgd-open-game-modal', {
          detail: { id: game.id, game_name: game.game_name, game_route: game.game_route }
        }));
      }}>{tile}</Link>:<div className="home-crash-card disabled" key={game.id} aria-disabled="true">{tile}</div>;
    })}</div>
  </section>;
}
