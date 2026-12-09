import './DepositMethodCard.css';

export type DepositMethod = {
  id: string;
  name: string;
  mark: string;
  logoPath?: string;\n  logoUrl?: string;
  officialUrl?: string;
};

type Props = {
  method: DepositMethod;
  selected: boolean;
  onSelect: (id: string) => void;
};

const BASE_PATH = '/CasinProject';

export default function DepositMethodCard({ method, selected, onSelect }: Props) {
  return (
    <button
      className={`deposit-method-card${selected ? ' selected' : ''}`}
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(method.id)}
    >
      <span className={`deposit-method-mark mark-${method.id}`}>{(method.logoUrl||method.logoPath)?<><img src={method.logoUrl||`${BASE_PATH}${method.logoPath}`} alt={`${method.name} logo`} onError={e=>{e.currentTarget.hidden=true;e.currentTarget.nextElementSibling?.removeAttribute('hidden');}}/><span hidden>{method.mark}</span></>:method.mark}</span>
      <span className="deposit-method-name">{method.name}</span>
      {selected && <span className="deposit-method-check" aria-hidden="true">✓</span>}
    </button>
  );
}
