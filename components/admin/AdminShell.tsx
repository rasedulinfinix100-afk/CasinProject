import AdminSidebar from './AdminSidebar';
import './AdminShell.css';

type Props = { children: React.ReactNode; title: string; subtitle: string };

export default function AdminShell({ children, title, subtitle }: Props) {
  return <div className="admin-shell"><AdminSidebar/><main className="admin-main"><header className="admin-topbar"><div><div className="admin-breadcrumb">CASINO / ADMIN</div><h1>{title}</h1><p>{subtitle}</p></div><div className="admin-topbar-right"><span className="admin-status-dot"/><span>Admin Workspace</span><b>MA</b></div></header><div className="admin-page-content">{children}</div><footer className="admin-footer">CASINO CONTROL CENTER <span>•</span> MAIN ADMIN UI PREVIEW</footer></main></div>;
}
