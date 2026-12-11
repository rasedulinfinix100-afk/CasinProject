import type { RoundHistoryItem } from './aviator.types';

type Props = { items: RoundHistoryItem[]; onMore: () => void };

export function getRoundMultiplierClass(value: number) {
  if (value >= 10) return 'is-high';
  if (value >= 2) return 'is-medium';
  return 'is-low';
}

export default function RecentRounds({ items, onMore }: Props) {
  return (
    <div className="aviator-recent">
      <span className="aviator-recent-label">PREVIOUS</span>
      <div className="aviator-history-list" aria-live="polite" aria-label="Recent round results">
        {items.slice(0, 8).map((item) => <span key={item.id} className={`history-chip ${getRoundMultiplierClass(item.multiplier)}`}>{item.multiplier.toFixed(2)}x</span>)}
      </div>
      <button className="aviator-history-more" type="button" onClick={onMore} aria-label="Open all round history" aria-haspopup="dialog">•••</button>
    </div>
  );
}
