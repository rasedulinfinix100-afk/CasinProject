import type { RoundHistoryItem } from './aviator.types';

export default function RecentRounds({ items }: { items: RoundHistoryItem[] }) {
  return (
    <div className="aviator-recent">
      <span className="aviator-recent-label">PREVIOUS</span>
      <div className="aviator-history-list">
        {items.map((item) => <span key={item.id} className={item.multiplier >= 2 ? 'history-chip history-chip-high' : 'history-chip'}>{item.multiplier.toFixed(2)}x</span>)}
      </div>
      <span className="aviator-history-more">•••</span>
    </div>
  );
}
