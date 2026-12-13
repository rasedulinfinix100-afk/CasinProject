'use client';

export type JackpotSegment = { index:number; prize_bdt:number; probability_bps:number; min_bet_bdt:number; max_bet_bdt:number };

type Props = {
  segments:JackpotSegment[]; rotation:number; spinning:boolean; onTransitionEnd:()=>void;
  durationMs:number; selectedSegments:number[]; onToggleSegment:(index:number)=>void; disabled:boolean;
};

const CX=250, CY=250, R=214;
const palette=['#e51d25','#087eaa','#f4a51c','#f04b1b','#f2eee8','#a80d1d','#079bb1','#ef8b12','#7d188c','#f05a23','#e2a017'];
const polar=(radius:number,degrees:number)=>{const rad=degrees*Math.PI/180;return{x:CX+radius*Math.cos(rad),y:CY+radius*Math.sin(rad)};};
const sectorPath=(start:number,end:number)=>{const a=polar(R,start),b=polar(R,end);return `M ${CX} ${CY} L ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y} Z`;};

export default function JackpotAWheel({segments,rotation,spinning,onTransitionEnd,durationMs,selectedSegments,onToggleSegment,disabled}:Props){
  const angle=360/segments.length;
  return <div className="jackpot-a-wheel-shell jackpot-a-reference-shell">
    <svg className="jackpot-a-wheel-stand" viewBox="0 0 500 580" aria-hidden="true">
      <defs>
        <linearGradient id="ja-stand" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ff4b4d"/><stop offset=".48" stopColor="#d80d1e"/><stop offset="1" stopColor="#780718"/></linearGradient>
        <linearGradient id="ja-base" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ff5b59"/><stop offset=".45" stopColor="#d51020"/><stop offset="1" stopColor="#720b19"/></linearGradient>
        <radialGradient id="ja-glow"><stop stopColor="#3c8dff" stopOpacity=".65"/><stop offset="1" stopColor="#071329" stopOpacity="0"/></radialGradient>
      </defs>
      <rect width="500" height="580" fill="transparent"/>
      <circle cx="250" cy="250" r="282" fill="url(#ja-glow)"/>
      {Array.from({length:42},(_,i)=>{const x=(i*83+23)%500,y=(i*137+31)%560;return <circle key={i} cx={x} cy={y} r={i%5===0?2.1:1.15} fill="#69a8ff" opacity={i%4===0?".8":".38"}/>;})}
      <path d="M158 423 L342 423 L365 490 L135 490 Z" fill="url(#ja-stand)" stroke="#8e0b1b" strokeWidth="4"/>
      <rect x="125" y="482" width="250" height="22" rx="3" fill="url(#ja-base)" stroke="#ff6b54" strokeWidth="4"/>
      <rect x="137" y="504" width="226" height="28" fill="#310b19" opacity=".8"/>
      <path d="M140 532 H360" stroke="#e84c50" strokeWidth="3" opacity=".45"/>
      {Array.from({length:16},(_,i)=>{const a=(-90+i*22.5)*Math.PI/180;const x=250+232*Math.cos(a),y=250+232*Math.sin(a);return <g key={i}><circle cx={x} cy={y} r="9" fill="#f4d58a" stroke="#9d6724" strokeWidth="2"/><circle cx={x-2} cy={y-2} r="3.5" fill="#fff3c2"/></g>;})}
    </svg>
    <div className="jackpot-a-wheel-rotor" style={{transform:`rotate(${rotation}deg)`,transitionDuration:spinning?durationMs+'ms':'0ms'}} onTransitionEnd={onTransitionEnd}>
      <svg viewBox="0 0 500 500" role="img" aria-label="21 segment Jackpot A prize wheel">
        <defs>
          <radialGradient id="ja-hub"><stop stopColor="#fff4b4"/><stop offset=".45" stopColor="#e5b64b"/><stop offset=".78" stopColor="#a9681d"/><stop offset="1" stopColor="#ffe69a"/></radialGradient>
          <linearGradient id="ja-rim" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ff6460"/><stop offset=".35" stopColor="#d80d20"/><stop offset=".7" stopColor="#a8081a"/><stop offset="1" stopColor="#ff5149"/></linearGradient>
        </defs>
        <circle cx="250" cy="250" r="244" fill="#780b19" stroke="#ffd65c" strokeWidth="5"/>
        <circle cx="250" cy="250" r="235" fill="url(#ja-rim)" stroke="#ff8a55" strokeWidth="3"/>
        <circle cx="250" cy="250" r="218" fill="#8c101c" stroke="#ffce45" strokeWidth="4"/>
        {segments.map((segment,index)=>{
          const start=-90+index*angle,end=start+angle,mid=start+angle/2,selected=selectedSegments.includes(segment.index),pos=polar(151,mid);
          const label=segment.prize_bdt===0?'৳0':'৳'+Number(segment.prize_bdt).toLocaleString('en-US');
          return <g key={segment.index} role={segment.prize_bdt>0?'button':undefined} aria-label={segment.prize_bdt>0?`Select prize row ${segment.index+1}, ${label}`:'Zero prize segment'} aria-pressed={selected} tabIndex={segment.prize_bdt>0&&!disabled?0:-1}
            onClick={()=>{if(segment.prize_bdt>0&&!disabled)onToggleSegment(segment.index);}}
            onKeyDown={event=>{if((event.key==='Enter'||event.key===' ')&&segment.prize_bdt>0&&!disabled){event.preventDefault();onToggleSegment(segment.index);}}}
            style={{cursor:segment.prize_bdt>0&&!disabled?'pointer':'default'}}>
            <path d={sectorPath(start,end)} fill={segment.prize_bdt===0?'#f1eee7':palette[index%palette.length]} stroke={selected?'#fff9bf':'#f9d879'} strokeWidth={selected?7:2.3}/>
            <path d={sectorPath(start,end)} fill="url(#ja-gloss)" opacity="0"/>
            <text x={pos.x} y={pos.y} fill={segment.prize_bdt===0?'#171717':'#fff'} fontSize={segment.prize_bdt>=1000?'14':'16'} fontWeight="900" textAnchor="middle" dominantBaseline="middle" stroke={segment.prize_bdt===0?'#fff':'#3c1820'} strokeWidth=".5" paintOrder="stroke" transform={`rotate(${mid+90} ${pos.x} ${pos.y})`}>{label}</text>
            {selected&&<circle cx={pos.x} cy={pos.y-20} r="5" fill="#fff5a7" stroke="#9b681c" strokeWidth="2"/>}
          </g>;
        })}
        <circle cx="250" cy="250" r="48" fill="url(#ja-hub)" stroke="#fff0a4" strokeWidth="4"/>
        <circle cx="250" cy="250" r="31" fill="url(#ja-hub)" stroke="#a96c20" strokeWidth="2"/>
        <circle cx="250" cy="250" r="8" fill="#fff1b2" opacity=".9"/>
        <circle cx="250" cy="250" r="224" fill="none" stroke="#ffdf83" strokeWidth="2"/>
        {Array.from({length:21},(_,i)=>{const a=(-90+i*360/21)*Math.PI/180,x=250+232*Math.cos(a),y=250+232*Math.sin(a);return <g key={i}><circle cx={x} cy={y} r="3.4" fill="#ffe6a1" stroke="#8e4b19" strokeWidth="1.2"/></g>;})}
      </svg>
    </div>
    <svg className="jackpot-a-fixed-pointer" viewBox="0 0 70 92" aria-hidden="true"><defs><linearGradient id="ja-pointer" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff4b6"/><stop offset=".48" stopColor="#e8b94e"/><stop offset="1" stopColor="#9c5d19"/></linearGradient></defs><path d="M8 7 H62 L35 82 Z" fill="url(#ja-pointer)" stroke="#7d4c16" strokeWidth="4"/><path d="M18 13 H52 L35 57 Z" fill="#fff0ad" opacity=".8"/></svg>
  </div>;
}
