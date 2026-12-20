'use client';
import Link from 'next/link';
import { useLanguage } from '../LanguageProvider';
import './AccountShortcuts.css';

type ShortcutIconName = 'reward'|'history'|'profit'|'deposit'|'withdraw'|'transactions'|'account'|'security'|'invite'|'mission'|'message'|'suggestion'|'download'|'support';
const paths:Record<ShortcutIconName,string>={
 reward:'M12 2 15 8l6 1-4.5 4.5L18 21l-6-3-6 3 1.5-7.5L3 9l6-1 3-6Z',
 history:'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l4 2',
 profit:'M3 17 9 11l4 4 8-9M15 6h6v6',
 deposit:'M12 3v13m0 0 5-5m-5 5-5-5M4 21h16',
 withdraw:'M12 21V8m0 0 5 5m-5-5-5 5M4 3h16',
 transactions:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
 account:'M20 21a8 8 0 0 0-16 0M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z',
 security:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z',
 invite:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM19 8v6m-3-3h6',
 mission:'M4 4h16v16H4zM8 9h8M8 13h5M8 17h8',
 message:'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z',
 suggestion:'M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3ZM9 22h6M9 17h6',
 download:'M12 3v12m0 0 5-5m-5 5-5-5M4 17v4h16v-4',
 support:'M3 12a9 9 0 0 1 18 0v5a2 2 0 0 1-2 2h-3v-6h5M3 13h5v6H5a2 2 0 0 1-2-2Z'
};
function Icon({name}:{name:ShortcutIconName}){return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]}/></svg>}
export default function AccountShortcuts(){
 const {t}=useLanguage();
 const items:{icon:ShortcutIconName;label:string;href?:string;available:boolean}[]=[
  {icon:'reward',label:'My Reward',href:'/User/Reward/',available:true},
  {icon:'history',label:'Bet History',href:'/User/My/BetHistory/',available:true},
  {icon:'profit',label:'Profit And Loss',href:'/User/My/Profit-And-Loss/',available:true},
  {icon:'deposit',label:'Deposit Record',href:'/User/Wallets/Transactions/',available:true},
  {icon:'withdraw',label:'Withdrawal Record',href:'/User/Wallets/Transactions/',available:true},
  {icon:'transactions',label:'Transactions History',href:'/User/Wallets/Transactions/',available:true},
  {icon:'account',label:'My Account',href:'/User/Account/Profiles/',available:true},
  {icon:'security',label:'Security Center',href:'/User/Account/Profiles/#security-settings',available:true},
  {icon:'invite',label:'Invite Friend',href:'/User/Account/Referral/',available:true},
  {icon:'mission',label:'Mission',href:'/User/Promotion/',available:true},
  {icon:'message',label:'Internal Message',href:'/Notification/',available:true},
  {icon:'suggestion',label:'Suggestion',href:'/Support-trick/',available:true},
  {icon:'download',label:'Download App',available:false},
  {icon:'support',label:'Customer Service',href:'/Support-trick/',available:true},
 ];
 return <nav className="account-shortcuts" aria-label="Member Center">
  <h2 className="account-shortcuts-title">Member Center</h2>
  {items.map(item=>{
   const content=<><span className="shortcut-icon"><Icon name={item.icon}/></span><span className="account-shortcut__label">{t(item.label)}</span></>;
   return item.available&&item.href?<Link className="account-shortcut" href={item.href} key={item.label}>{content}</Link>:<button className="account-shortcut account-shortcut-unavailable" type="button" key={item.label} disabled aria-label={t(item.label)+' - coming soon'}>{content}</button>;
  })}
 </nav>;
}
