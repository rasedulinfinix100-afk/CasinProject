import './DepositMethodCard.css';

export type DepositMethod = {
  id: string;
  name: string;
  mark: string;
  logoPath?: string;
  officialUrl?: string;
  imageUrl?: string;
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
      <span className={`deposit-method-mark mark-${method.id}`}>{method.imageUrl&&method.logoPath?<img src={method.imageUrl} alt={`${method.name} logo`} onError={e=>{e.currentTarget.onerror=null;e.currentTarget.src=`/CasinProject${method.logoPath}`;}}/>:method.logoPath?<img src={`/CasinProject${method.logoPath}`} alt={`${method.name} logo`}/>:method.mark}</span>
      <span className="deposit-method-name">{method.name}</span>
      {selected && <span className="deposit-method-check" aria-hidden="true">✓</span>}
    </button>
  );
}
