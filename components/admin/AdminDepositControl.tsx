import AdminShell from './AdminShell';
import './AdminDepositControl.css';

const controls = [
  ['Payment methods', 'Create, edit, enable, disable, reorder and archive methods'],
  ['Deposit limits', 'Minimum and maximum amount per active method'],
  ['Bonus configuration', 'Bonus rate, eligibility and campaign rules'],
  ['Turnover multipliers', 'Separate multiplier for bonus and no-bonus deposits'],
  ['Loss threshold', 'Clear Active turnover when authoritative balance falls below this value'],
];
export default function AdminDepositControl() {
  return <AdminShell title="Deposit Control" subtitle="Configure payment methods, bonuses and per-deposit turnover policy." requireDepositAdmin>
    <div className="adc-warning"><b>CONFIGURATION PREVIEW</b><span>Values are not saved or enforced until the new backend and approved schema are connected.</span></div>
    <section className="adc-rule"><div><small>CONFIRMED TURNOVER FORMULA</small><strong>(Deposit + Bonus) × Multiplier</strong><p>Example: ৳100 deposit + ৳50 bonus = ৳150 × multiplier.</p></div><div><small>QUALIFYING PROGRESS</small><strong>Net Loss Only</strong><p>Bet stake − returned amount, minimum zero.</p></div><div><small>THRESHOLD CLEAR</small><strong>Balance below threshold</strong><p>Active turnover remaining becomes zero and status becomes Cleared.</p></div></section>
    <section className="adc-grid">{controls.map(([title,description],i)=><article className="adc-card" key={title}><div className="adc-number">0{i+1}</div><div><h2>{title}</h2><p>{description}</p></div><span className="adc-pending">Backend pending</span></article>)}</section>
    <section className="adc-card adc-sequence"><div><h2>Turnover sequence & withdrawal lock</h2><p>New deposit turnover waits in Queued while an earlier record is Active. Server-side withdrawal lock must be enforced before any withdrawal request is accepted.</p></div><span className="adc-pending">Policy confirmation pending</span></section>
  </AdminShell>;
}
