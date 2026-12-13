'use client';

export type JackpotSegment = { index: number; prize_bdt: number; probability_bps: number; min_bet_bdt:number; max_bet_bdt:number };

type Props = {
  segments: JackpotSegment[];
  rotation: number;
  spinning: boolean;
  onTransitionEnd: () => void;
  durationMs: number;
  selectedSegments: number[];
  onToggleSegment: (index:number) => void;
  disabled: boolean;
};

const CX = 250;
const CY = 250;
const R = 224;
const polar = (radius: number, degrees: number) => {
  const rad = degrees * Math.PI / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
};
const sectorPath = (start: number, end: number) => {
  const a = polar(R, start);
  const b = polar(R, end);
  return `M ${CX} ${CY} L ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y} Z`;
};

export default function JackpotAWheel({ segments, rotation, spinning, onTransitionEnd, durationMs, selectedSegments, onToggleSegment, disabled }: Props) {
  const angle = 360 / segments.length;
  return (
    <div className="jackpot-a-wheel-shell">
      <div className="jackpot-a-pointer" aria-hidden="true" />
      <div
        className={`jackpot-a-wheel ${spinning ? 'is-spinning' : ''}`}
        style={{ transform: `rotate(${rotation}deg)`, transitionDuration: spinning ? durationMs + 'ms' : '0ms' }}
        onTransitionEnd={onTransitionEnd}
      >
        <svg viewBox="0 0 500 500" role="img" aria-label="21 segment prize wheel">
          <circle cx="250" cy="250" r="239" fill="#0b1220" stroke="#d9b45b" strokeWidth="7" />
          {segments.map((segment, index) => {
            const start = -90 + index * angle;
            const end = start + angle;
            const selected = selectedSegments.includes(segment.index);
            const mid = start + angle / 2;
            const label = segment.prize_bdt === 0 ? '৳0' : '৳' + Number(segment.prize_bdt).toLocaleString('en-US');
            const pos = polar(153, mid);
            return (
              <g key={segment.index} role={segment.prize_bdt>0?'button':undefined} aria-pressed={selected} tabIndex={segment.prize_bdt>0&&!disabled?0:-1} onClick={()=>{if(segment.prize_bdt>0&&!disabled)onToggleSegment(segment.index);}} onKeyDown={event=>{if((event.key==='Enter'||event.key===' ')&&segment.prize_bdt>0&&!disabled){event.preventDefault();onToggleSegment(segment.index);}}} style={{cursor:segment.prize_bdt>0&&!disabled?'pointer':'default'}}>
                <path d={sectorPath(start, end)} fill={segment.prize_bdt === 0 ? '#30394a' : index % 2 ? '#174b8e' : '#245fc0'} stroke={selected?"#fff2a6":"#e5c36b"} strokeWidth={selected?7:2} />
                <text
                  x={pos.x}
                  y={pos.y}
                  fill={segment.prize_bdt === 0 ? '#f2f4f8' : '#fff'}
                  fontSize={segment.prize_bdt >= 1000 ? '15' : '17'}
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${mid + 90} ${pos.x} ${pos.y})`}
                >{label}</text>
              </g>
            );
          })}
          <circle cx="250" cy="250" r="49" fill="#101a2a" stroke="#f1cf78" strokeWidth="6" />
          <circle cx="250" cy="250" r="34" fill="#1f51ff" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
          <text x="250" y="255" fill="#fff" textAnchor="middle" fontSize="17" fontWeight="900">J A</text>
          <circle cx="250" cy="250" r="229" fill="none" stroke="#f9e3a0" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}
