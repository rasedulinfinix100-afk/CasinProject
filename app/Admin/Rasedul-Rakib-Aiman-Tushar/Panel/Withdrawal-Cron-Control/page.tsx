import AdminShell from '../../../../../components/admin/AdminShell';
import WithdrawalCronControl from '../../../../../components/admin/WithdrawalCronControl';

export default function WithdrawalCronControlRoute() {
  return <AdminShell requireWithdrawalAdmin title="Withdrawal Cron Control" subtitle="Manage the existing withdrawal processing schedule">
    <WithdrawalCronControl />
  </AdminShell>;
}
