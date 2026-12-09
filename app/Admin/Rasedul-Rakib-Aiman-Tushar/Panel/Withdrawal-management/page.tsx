import AdminShell from '../../../../../components/admin/AdminShell';
import WithdrawalManagementPage from '../../../../../components/admin/WithdrawalManagementPage';

export default function WithdrawalManagementRoute() {
  return <AdminShell title="Withdrawal Management" subtitle="Review and control player withdrawal requests"><WithdrawalManagementPage /></AdminShell>;
}
