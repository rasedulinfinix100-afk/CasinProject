'use client';
import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminSidebar from './AdminSidebar';
import { supabase } from '../../lib/supabase';
import { aviatorAdminRequest } from '../../lib/aviatorAdmin';
import './AdminShell.css';
type Props={children:React.ReactNode;title:string;subtitle:string;requireDepositAdmin?:boolean;requireWithdrawalAdmin?:boolean;requireUserManagement?:boolean;requireReferralAdmin?:boolean;requirePromoBonusAdmin?:boolean;requireSupportAdmin?:boolean;requireAviatorAdmin?:boolean};
export default function AdminShell({children,title,subtitle,requireDepositAdmin=false,requireWithdrawalAdmin=false,requireUserManagement=false,requireReferralAdmin=false,requirePromoBonusAdmin=false,requireSupportAdmin=false,requireAviatorAdmin=false}:Props){
 const router=useRouter();const required=requireAviatorAdmin?'aviator':requireSupportAdmin?'support':requirePromoBonusAdmin?'promo-bonus':requireReferralAdmin?'referral':requireWithdrawalAdmin?'withdrawal':requireDepositAdmin?'deposit':requireUserManagement?'user-management':'none';
 const [access,setAccess]=useState<'checking'|'allowed'|'denied'>(required==='none'?'allowed':'checking');
 useEffect(()=>{if(required==='none')return;let active=true;
  const verify=async()=>{const {data:s,error:se}=await supabase.auth.getSession();if(se||!s.session){if(active){setAccess('denied');router.replace('/User/Account/login/');}return;}
   const {data,error}=required==='withdrawal'?await supabase.functions.invoke('withdrawal-api',{body:{action:'admin_list',status:'pending'}}):required==='user-management'?await supabase.functions.invoke('admin-user-dashboard',{body:{action:'summary'}}):required==='referral'?await supabase.functions.invoke('referral-system',{body:{action:'admin_check'}}):required==='promo-bonus'?await supabase.functions.invoke('promo-bonus-api',{body:{action:'admin_check'}}):required==='support'?await supabase.functions.invoke('support-ticket-api',{body:{action:'admin_list'}}):required==='aviator'?await aviatorAdminRequest({action:'admin_check'}):await supabase.functions.invoke('deposit-admin-check',{method:'POST'});
   if(!active)return;if(error||(required==='withdrawal'?!Array.isArray(data?.requests):required==='user-management'?!data?.summary:required==='referral'||required==='promo-bonus'?!data?.authorized:required==='support'?!Array.isArray(data?.tickets):data?.authorized!==true)){setAccess('denied');return;}setAccess('allowed');
  };void verify();return()=>{active=false;};
 },[required,router]);
 if(access==='checking')return <div className="admin-access-state" role="status">Verifying Admin access…</div>;
 if(access==='denied')return <div className="admin-access-state" role="alert"><strong>Access denied</strong><span>This account is not authorized to manage this section.</span><button type="button" onClick={()=>router.replace('/')}>Back to website</button></div>;
 return <div className="admin-shell"><AdminSidebar/><main className="admin-main"><header className="admin-topbar"><div><div className="admin-breadcrumb">CASINO / ADMIN</div><h1>{title}</h1><p>{subtitle}</p></div><div className="admin-topbar-right"><span className="admin-status-dot"/><span>{required==='withdrawal'?'Withdrawal Admin':required==='deposit'?'Deposit Main Admin':required==='user-management'?'User Management Admin':required==='referral'?'Referral Main Admin':required==='promo-bonus'?'Promo Bonus Main Admin':required==='support'?'Support Main Admin':required==='aviator'?'Aviator Main Admin':'Admin Workspace'}</span><b>MA</b></div></header><div className="admin-page-content">{children}</div><footer className="admin-footer">CASINO CONTROL CENTER <span>•</span> {required==='withdrawal'?'WITHDRAWAL ADMIN':required==='deposit'?'DEPOSIT ADMIN':required==='user-management'?'USER MANAGEMENT':required==='referral'?'REFERRAL ADMIN':required==='promo-bonus'?'PROMO BONUS ADMIN':required==='support'?'SUPPORT MAIN ADMIN':required==='aviator'?'AVIATOR GAME CONTROL':'MAIN ADMIN UI PREVIEW'}</footer></main></div>;
}
