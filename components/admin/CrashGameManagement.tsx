'use client';
import {useCallback,useEffect,useState} from 'react';
import AdminShell from './AdminShell';
import {homeCrashGamesRequest} from '../../lib/homeCrashGamesApi';
import './CrashGameManagement.css';
import { publicAssetUrl } from '../../lib/publicAssetUrl';

type Game={id:string;game_key:string;game_name:string;image_path:string;media_type:'image'|'video';game_route:string;badge:'none'|'new'|'hot'|'popular';is_enabled:boolean;is_visible:boolean;sort_order:number};
type FormState={game_key:string;game_name:string;image_path:string;media_type:'image'|'video';game_route:string;badge:Game['badge'];is_enabled:boolean;is_visible:boolean;sort_order:number};
const blank:FormState={game_key:'',game_name:'',image_path:'/images/',media_type:'image',game_route:'/PlayGames/',badge:'none',is_enabled:true,is_visible:true,sort_order:10};
export default function CrashGameManagement(){
 const [games,setGames]=useState<Game[]>([]);const [form,setForm]=useState({...blank});const [editing,setEditing]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const load=useCallback(async()=>{const r=await homeCrashGamesRequest({action:'admin_list'},true);if(r.error){setMessage(r.error.message);return;}setGames(r.data?.games??[]);},[]);
 useEffect(()=>{void load();},[load]);
 const save=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setMessage('');const r=await homeCrashGamesRequest({action:editing?'admin_update':'admin_create',...(editing?{id:editing}:{}),...form},true);setBusy(false);if(r.error){setMessage(r.error.message);return;}setMessage('Crash game saved.');setEditing(null);setForm({...blank});await load();};
 const remove=async(id:string)=>{if(!window.confirm('Delete this Crash Game tile?'))return;const r=await homeCrashGamesRequest({action:'admin_delete',id},true);if(r.error){setMessage(r.error.message);return;}setMessage('Game deleted.');await load();};
 const edit=(g:Game)=>{setEditing(g.id);setForm({game_key:g.game_key,game_name:g.game_name,image_path:g.image_path,media_type:g.media_type??'image',game_route:g.game_route,badge:g.badge,is_enabled:g.is_enabled,is_visible:g.is_visible,sort_order:g.sort_order});};
 return <AdminShell title="Crash Game Management" subtitle="Manage homepage Crash Games tiles and badges"><div className="crash-admin">
 <form className="crash-admin-form" onSubmit={save}><h2>{editing?'Edit Crash Game':'Add Crash Game'}</h2>
 <label>Game Key<input required maxLength={64} value={form.game_key} onChange={e=>setForm({...form,game_key:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,'')})} placeholder="aviator"/></label>
 <label>Game Name<input required maxLength={100} value={form.game_name} onChange={e=>setForm({...form,game_name:e.target.value})} placeholder="Aviator"/></label>
 <label>Media Type<select value={form.media_type} onChange={e=>setForm({...form,media_type:e.target.value as 'image'|'video',image_path:e.target.value==='video'?'/videos/':'/images/'})}><option value="image">Image</option><option value="video">Video</option></select></label>
 <label>Media Path<input required value={form.image_path} onChange={e=>setForm({...form,image_path:e.target.value})} placeholder={form.media_type==='video'?'/videos/aviator-footer.webm':'/images/game.png'}/></label>
 <small>{form.media_type==='video'?'Use an existing /videos/... .mp4, .webm or .ogg file.':'Use an existing /images/... image file.'}</small>
 <label>Game Route<input required value={form.game_route} onChange={e=>setForm({...form,game_route:e.target.value})} placeholder="/PlayGames/Aviator/"/></label>
 <div className="crash-admin-two"><label>Badge<select value={form.badge} onChange={e=>setForm({...form,badge:e.target.value as Game['badge']})}><option value="none">No Badge</option><option value="new">NEW</option><option value="hot">HOT</option><option value="popular">POPULAR</option></select></label><label>Sort Order<input type="number" min="0" max="1000000" value={form.sort_order} onChange={e=>setForm({...form,sort_order:Number(e.target.value)})}/></label></div>
 <div className="crash-admin-checks"><label><input type="checkbox" checked={form.is_visible} onChange={e=>setForm({...form,is_visible:e.target.checked})}/> Show on Home</label><label><input type="checkbox" checked={form.is_enabled} onChange={e=>setForm({...form,is_enabled:e.target.checked})}/> Enable game link</label></div>
 <div className="crash-admin-actions"><button disabled={busy}>{busy?'Saving…':editing?'Save Changes':'Add Game'}</button>{editing&&<button type="button" className="secondary" onClick={()=>{setEditing(null);setForm({...blank});}}>Cancel</button>}</div>
 {message&&<p role="status">{message}</p>}</form>
 <section className="crash-admin-list"><h2>Crash Games ({games.length})</h2>{games.map(g=><article key={g.id}>{g.media_type==='video'?<video src={publicAssetUrl(g.image_path)} muted loop playsInline preload="metadata"/>:<img src={g.image_path} alt=""/>}<div className="crash-admin-info"><strong>{g.game_name}</strong><small>{g.game_key} · {g.badge.toUpperCase()} · Order {g.sort_order}</small><small>{g.is_visible?'Visible':'Hidden'} · {g.is_enabled?'Enabled':'Disabled'}</small></div><button type="button" onClick={()=>edit(g)}>Edit</button><button type="button" className="danger" onClick={()=>void remove(g.id)}>Delete</button></article>)}</section>
 </div></AdminShell>;
}
