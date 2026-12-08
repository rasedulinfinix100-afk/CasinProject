import './DepositMethodCard.css';

export type DepositMethod = {
  id: string;
  name: string;
  mark: string;
};

type Props = {
  method: DepositMethod;
  selected: boolean;
  onSelect: (id: string) => void;
};

export default function DepositMethodCard({ method, selected, onSelect }: Props) {
  return (
    <button
      className={`deposit-method-card${selected ? ' selected' : ''}`}
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(method.id)}
    >
      <span className={`deposit-method-mark mark-${method.id}`}>{method.mark}</span>
      <span className="deposit-method-name">{method.name}</span>
      {selected && <span className="deposit-method-check" aria-hidden="true">✓</span>}
    </button>
  );
}
