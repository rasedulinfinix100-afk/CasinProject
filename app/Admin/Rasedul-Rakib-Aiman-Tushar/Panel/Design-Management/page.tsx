import AdminShell from '../../../../../components/admin/AdminShell';
import DesignManagement from '../../../../../components/design-management/DesignManagement';

export const metadata = { title: 'Universal Design Management' };

export default function DesignManagementRoute() {
  return <AdminShell requireUserManagement title="Design Management" subtitle="Prepare and validate player-facing design packages without changing business functions."><DesignManagement /></AdminShell>;
}
