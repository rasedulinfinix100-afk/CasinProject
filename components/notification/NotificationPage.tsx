'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import './NotificationPage.css';
import {useLanguage} from '../LanguageProvider';

type Notice={id:string;notification_type:string;title:string;message:string;action_url:string|null;is_read:boolean;created_at:string;source_type:string};
type NoticeCache={userId:string;items:Notice[];savedAt:number};
const CACHE_KEY='casino:notification-page-cache:v1';
const INTRO_PREFIX='casino:notification-intro:v1:';
const INTRO_MS=2900;

function readCache(userId:string):Notice[]|null{
  try{
    const raw=sessionStorage.getItem(CACHE_KEY);
    if(!raw)return null;
    const cache=JSON.parse(raw) as NoticeCache;
    return cache.userId===userId&&Array.isArray(cache.items)?cache.items:null;
  }catch{return null;}
}
function writeCache(userId:string,items:Notice[]){
  try{sessionStorage.setItem(CACHE_KEY,JSON.stringify({userId,items,savedAt:Date.now()} satisfies NoticeCache));}catch{}
}
function clearCache(){
  try{
    sessionStorage.removeItem(CACHE_KEY);
    for(const key of Object.keys(sessionStorage))if(key.startsWith(INTRO_PREFIX))sessionStorage.removeItem(key);
  }catch{}
}
function delay(ms:number){return new Promise(resolve=>window.setTimeout(resolve,ms));}
function NoticeTypeIcon({type}:{type:string}){if(type.startsWith('deposit'))return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5h17v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/><path d="M3.5 8.5 5 5.8A2 2 0 0 1 6.8 4.5h10.4A2 2 0 0 1 19 5.8l1.5 2.7"/><path d="M12 1.8v10m-3.5-3.5L12 11.8l3.5-3.5"/><path d="M16.5 14.5h1"/></svg>;if(type.startsWith('withdrawal'))return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5h17v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z"/><path d="M3.5 8.5 5 5.8A2 2 0 0 1 6.8 4.5h10.4A2 2 0 0 1 19 5.8l1.5 2.7"/><path d="M12 13.8v-10m-3.5 3.5L12 3.8l3.5 3.5"/><path d="M16.5 14.5h1"/></svg>;return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 14.8 9l6.2.8-4.5 4.3 1.1 6.2L12 17.2l-5.6 3.1 1.1-6.2L3 9.8 9.2 9 12 3Z"/></svg>;}

const noticeTranslations:Record<string,string>={
 'Unable to load notifications':'নোটিফিকেশন লোড করা যায়নি',
 'Deposit request submitted':'ডিপোজিট অনুরোধ জমা হয়েছে',
 'Your deposit request is pending review.':'আপনার ডিপোজিট অনুরোধ পর্যালোচনার অপেক্ষায় আছে।',
 'Deposit approved':'ডিপোজিট অনুমোদিত হয়েছে',
 'Your deposit has been approved and added to your balance.':'আপনার ডিপোজিট অনুমোদিত হয়েছে এবং ব্যালেন্সে যোগ হয়েছে।',
 'Deposit rejected':'ডিপোজিট বাতিল হয়েছে',
 'Your deposit request was rejected.':'আপনার ডিপোজিট অনুরোধ বাতিল করা হয়েছে।',
 'Withdrawal request submitted':'উত্তোলনের অনুরোধ জমা হয়েছে',
 'Your withdrawal request is pending review.':'আপনার উত্তোলনের অনুরোধ পর্যালোচনার অপেক্ষায় আছে।',
 'Withdrawal approved':'উত্তোলন অনুমোদিত হয়েছে',
 'Your withdrawal request has been approved.':'আপনার উত্তোলনের অনুরোধ অনুমোদিত হয়েছে।',
 'Withdrawal paid':'উত্তোলন পরিশোধ করা হয়েছে',
 'Your withdrawal has been paid successfully.':'আপনার উত্তোলন সফলভাবে পরিশোধ করা হয়েছে।',
 'Withdrawal rejected':'উত্তোলন বাতিল হয়েছে',
 'Your withdrawal request was rejected.':'আপনার উত্তোলনের অনুরোধ বাতিল করা হয়েছে।',
 'Promotion':'প্রমোশন',
 'Announcement':'ঘোষণা',
 'New promotion':'নতুন প্রমোশন',
 'Bonus credited':'বোনাস যোগ হয়েছে',
 'Your bonus has been credited to your wallet.':'আপনার বোনাস ওয়ালেটে যোগ হয়েছে।',
 'Turnover completed':'টার্নওভার সম্পন্ন হয়েছে',
 'Your turnover requirement has been completed.':'আপনার টার্নওভারের শর্ত পূরণ হয়েছে।'
};
const getNoticeText=(value:string,t:(value:string)=>string)=>t(noticeTranslations[value]??value);

export default function NotificationPage(){
 const router=useRouter();const {t}=useLanguage();
 const [items,setItems]=useState<Notice[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const userIdRef=useRef<string|null>(null);
 const applyItems=useCallback((userId:string,next:Notice[])=>{setItems(next);writeCache(userId,next);},[]);
 const load=useCallback(async(userId:string,showError=true)=>{
   const {data,error:invokeError}=await supabase.functions.invoke('notification-api',{body:{action:'list',limit:100}});
   if(invokeError||data?.error){
     if(showError)setError(getNoticeText(data?.error||invokeError?.message||'Unable to load notifications',t));
     return false;
   }
   applyItems(userId,data.notifications??[]);
   setError('');
   return true;
 },[applyItems,t]);

 useEffect(()=>{
   let alive=true;let channel:any;let refreshTimer:number|undefined;
   const start=async()=>{
     const {data:{session}}=await supabase.auth.getSession();
     if(!alive)return;
     const userId=session?.user.id;
     if(!userId){clearCache();setLoading(false);router.replace('/User/Account/login/');return;}
     userIdRef.current=userId;
     const cached=readCache(userId);
     if(cached){
       // Render the session snapshot immediately, but never treat it as current.
       // Always revalidate against notification-api so newly-created server
       // notifications cannot remain hidden behind a stale session cache.
       setItems(cached);setLoading(false);
       try{sessionStorage.setItem(INTRO_PREFIX+userId,'1');}catch{}
       await load(userId,false);
       if(!alive)return;
     }else{
       const firstKey=INTRO_PREFIX+userId;
       let first=true;
       try{first=sessionStorage.getItem(firstKey)!=='1';}catch{}
       const started=Date.now();
       const [ok]=await Promise.all([load(userId),first?delay(INTRO_MS):Promise.resolve()]);
       if(!alive)return;
       if(first){try{sessionStorage.setItem(firstKey,'1');}catch{}}
       if(!ok&&items.length===0)setItems([]);
       setLoading(false);
       // The timer is a minimum, not a fixed delay; a slow API remains the limiting factor.
       void started;
     }
     if(!alive)return;
     channel=supabase.channel('notifications-'+userId).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'recipient_user_id=eq.'+userId},()=>{
       if(refreshTimer)window.clearTimeout(refreshTimer);
       refreshTimer=window.setTimeout(()=>{if(alive)void load(userId,false);},500);
     }).subscribe();
   };
   void start();
   const {data:sub}=supabase.auth.onAuthStateChange((_event,session)=>{
     const nextId=session?.user.id??null;
     if(!nextId){clearCache();userIdRef.current=null;if(refreshTimer)window.clearTimeout(refreshTimer);if(channel){void supabase.removeChannel(channel);channel=null;}router.replace('/User/Account/login/');}
     else if(userIdRef.current&&userIdRef.current!==nextId){clearCache();userIdRef.current=nextId;setItems([]);setLoading(true);if(refreshTimer)window.clearTimeout(refreshTimer);if(channel)void supabase.removeChannel(channel);channel=supabase.channel('notifications-'+nextId).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'recipient_user_id=eq.'+nextId},()=>{if(refreshTimer)window.clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>{if(alive)void load(nextId,false);},500);}).subscribe();void load(nextId).finally(()=>{if(alive)setLoading(false);});}
   });
   return()=>{alive=false;if(refreshTimer)window.clearTimeout(refreshTimer);sub.subscription.unsubscribe();if(channel)supabase.removeChannel(channel);};
 },[load,router]);

 const refresh=()=>{const id=userIdRef.current;if(id)void load(id);};
 const read=async(id:string)=>{
   const {error}=await supabase.functions.invoke('notification-api',{body:{action:'mark_read',notification_id:id}});
   if(!error&&userIdRef.current)setItems(old=>{const next=old.map(x=>x.id===id?{...x,is_read:true}:x);writeCache(userIdRef.current!,next);return next;});
 };
 const allRead=async()=>{
   const {error}=await supabase.functions.invoke('notification-api',{body:{action:'mark_all_read'}});
   if(!error&&userIdRef.current)setItems(old=>{const next=old.map(x=>({...x,is_read:true}));writeCache(userIdRef.current!,next);return next;});
 };
 return <main className="notice-page page-enter"><header className="notice-top"><Link href="/User/Account/Profiles/" aria-label={t("Back")}>‹</Link><div><h1>{t('Notifications')}</h1><p>{t('Updates about your account and activity')}</p></div><button onClick={refresh} aria-label={t("Refresh")}>↻</button></header><div className="notice-toolbar"><span>{items.filter(x=>!x.is_read).length} {t('unread')}</span><button onClick={()=>void allRead()} disabled={!items.some(x=>!x.is_read)}>{t('Mark all as read')}</button></div>{loading?<div className="notice-state notice-loading">{t('Loading')}</div>:error?<div className="notice-state">{getNoticeText(error,t)}<button onClick={refresh}>{t('Retry')}</button></div>:items.length===0?<div className="notice-state"><b>{t('You’re all caught up')}</b><p>{t('New account and promotion updates will appear here.')}</p></div>:items.map(n=><article className={'notice-card '+(!n.is_read?'unread':'')} key={n.id} onClick={()=>{if(!n.is_read)void read(n.id);}}><span className="notice-icon"><NoticeTypeIcon type={n.notification_type}/></span><div className="notice-body"><div className="notice-title"><b>{getNoticeText(n.title,t)}</b>{!n.is_read&&<i>{t("NEW")}</i>}</div><p>{getNoticeText(n.message,t)}</p><time>{new Date(n.created_at).toLocaleString('en-BD',{dateStyle:'medium',timeStyle:'short'})}</time>{n.action_url&&<Link href={n.action_url} onClick={e=>e.stopPropagation()}>{n.notification_type==='withdrawal_auto_rejected'?t('See Turnover'):t('View Promotion')} ↗</Link>}</div></article>)}</main>;
}
