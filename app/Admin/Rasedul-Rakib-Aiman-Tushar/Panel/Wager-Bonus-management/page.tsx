import AdminShell from '../../../../../components/admin/AdminShell';
import WagerBonusManagement from '../../../../../components/admin/WagerBonusManagement';

export default function WagerBonusManagementRoute() {
  return <AdminShell requireRewardAdmin title="Wager Bonus Management" subtitle="Configure Daily, Weekly and Monthly wager bonuses, turnover and claim history."><WagerBonusManagement /></AdminShell>;
}
