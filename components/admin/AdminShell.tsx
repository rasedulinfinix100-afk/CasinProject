'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminSidebar from './AdminSidebar';
import { supabase } from '../../lib/supabase';
import './AdminShell.css';

type Props = {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  requireDepositAdmin?: boolean;
};

export default function AdminShell({ children, title, subtitle, requireDepositAdmin = false }: Props) {
  const router = useRouter();
  const [access, setAccess] = useState<'checking' | 'allowed' | 'denied'>(
    requireDepositAdmin ? 'checking' : 'allowed'
  );

  useEffect(() => {
    if (!requireDepositAdmin) return;
    let active = true;

    const verify = async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        if (active) {
          setAccess('denied');
          router.replace('/User/Account/login/');
        }
        return;
      }

      const { data, error } = await supabase.functions.invoke('deposit-admin-check', {
        method: 'POST',
      });
      if (!active) return;
      if (error || data?.authorized !== true) {
        setAccess('denied');
        return;
      }
      setAccess('allowed');
    };

    void verify();
    return () => { active = false; };
  }, [requireDepositAdmin, router]);

  if (access === 'checking') {
    return <div className="admin-access-state" role="status">Verifying Deposit Admin access…</div>;
  }
  if (access === 'denied') {
    return <div className="admin-access-state" role="alert">
      <strong>Access denied</strong>
      <span>This account is not authorized to manage deposits.</span>
      <button type="button" onClick={() => router.replace('/')}>Back to website</button>
    </div>;
  }

  return <div className="admin-shell"><AdminSidebar/><main className="admin-main"><header className="admin-topbar"><div><div className="admin-breadcrumb">CASINO / ADMIN</div><h1>{title}</h1><p>{subtitle}</p></div><div className="admin-topbar-right"><span className="admin-status-dot"/><span>{requireDepositAdmin ? "Deposit Main Admin" : "Admin Workspace"}</span><b>MA</b></div></header><div className="admin-page-content">{children}</div><footer className="admin-footer">CASINO CONTROL CENTER <span>•</span> {requireDepositAdmin ? "DEPOSIT ADMIN" : "MAIN ADMIN UI PREVIEW"}</footer></main></div>;
}
