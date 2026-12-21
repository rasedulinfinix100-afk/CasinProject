import Link from 'next/link';
import AdminDashboard from '../../../../components/admin/AdminDashboard';

export default function MainAdminPanelRoute() {
  return <>
    <AdminDashboard />
    <Link href="/Admin/Rasedul-Rakib-Aiman-Tushar/Panel/SkyCrashPro-Control/" style={{position:'fixed',right:14,bottom:88,zIndex:9999,padding:'11px 14px',borderRadius:10,background:'linear-gradient(110deg,#ff536d,#b90032)',color:'#fff',fontSize:10,fontWeight:900,letterSpacing:'.5px',textDecoration:'none',boxShadow:'0 5px 18px #ff304d44'}}>SKYCRASH PRO CONTROL ↗</Link>
  </>;
}
