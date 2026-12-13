'use client';

export type JackpotSegment = { index:number; prize_bdt:number; probability_bps:number; min_bet_bdt:number; max_bet_bdt:number };

type Props = {
  segments:JackpotSegment[]; rotation:number; spinning:boolean; onTransitionEnd:()=>void;
  durationMs:number; selectedSegments:number[]; onToggleSegment:(index:number)=>void; disabled:boolean;
};

const CX=250, CY=250, SECTOR_R=202;
const segmentColors=['#0754ff','#f8f7f2','#ff6500','#fffdf7','#8a00c9','#fffdf7','#0788ed','#fffdf7','#ed1118','#fffdf7','#f00080','#fffdf7','#9c00d6','#fffdf7','#00a92f','#fffdf7','#ed1018','#fffdf7','#0754ff','#fffdf7','#a45a08'];
const polar=(radius:number,degrees:number)=>{const rad=degrees*Math.PI/180;return{x:CX+radius*Math.cos(rad),y:CY+radius*Math.sin(rad)};};
const sectorPath=(start:number,end:number)=>{const a=polar(SECTOR_R,start),b=polar(SECTOR_R,end);return `M ${CX} ${CY} L ${a.x} ${a.y} A ${SECTOR_R} ${SECTOR_R} 0 0 1 ${b.x} ${b.y} Z`;};

export default function JackpotAWheel({segments,rotation,spinning,onTransitionEnd,durationMs,selectedSegments,onToggleSegment,disabled}:Props){
  const angle=360/Math.max(segments.length,1);
  return <div className="jackpot-a-wheel-shell jackpot-a-reference-shell">
    <svg className="jackpot-a-wheel-stand" viewBox="0 0 500 580" aria-hidden="true">
      <defs>
        <linearGradient id="ja-stand-red" x1="0" x2="1" y1="0" y2="0"><stop stopColor="#7d0710"/><stop offset=".18" stopColor="#ed151b"/><stop offset=".5" stopColor="#ff4a36"/><stop offset=".82" stopColor="#d20b16"/><stop offset="1" stopColor="#65040c"/></linearGradient>
        <linearGradient id="ja-base-red" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ff6c4b"/><stop offset=".18" stopColor="#f51c20"/><stop offset=".65" stopColor="#c60012"/><stop offset="1" stopColor="#69000a"/></linearGradient>
        <linearGradient id="ja-stand-gold" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff8a2"/><stop offset=".35" stopColor="#ffc51c"/><stop offset=".72" stopColor="#a75a00"/><stop offset="1" stopColor="#ffe879"/></linearGradient>
        <radialGradient id="ja-stand-glow"><stop stopColor="#075bff" stopOpacity=".34"/><stop offset="1" stopColor="#020817" stopOpacity="0"/></radialGradient>
        <filter id="ja-stand-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <ellipse cx="250" cy="520" rx="210" ry="54" fill="#004bff" opacity=".12" filter="url(#ja-stand-shadow)"/>
      <circle cx="250" cy="270" r="310" fill="url(#ja-stand-glow)"/>
      <path d="M112 492 L163 390 Q250 352 337 390 L388 492 Z" fill="url(#ja-stand-red)" stroke="url(#ja-stand-gold)" strokeWidth="7"/>
      <path d="M130 486 L174 405 Q250 375 326 405 L370 486" fill="none" stroke="#ffcf32" strokeWidth="3"/>
      <path d="M142 488 L181 414 Q250 388 319 414 L358 488" fill="none" stroke="#ff8b47" strokeWidth="2" opacity=".8"/>
      <path d="M86 490 Q250 477 414 490 L457 525 Q464 540 445 550 H55 Q36 540 43 525 Z" fill="url(#ja-base-red)" stroke="url(#ja-stand-gold)" strokeWidth="6"/>
      <path d="M54 519 Q250 532 446 519" fill="none" stroke="#fff6a0" strokeWidth="4"/>
      <path d="M61 541 H439" stroke="#79000a" strokeWidth="5" opacity=".75"/>
      <ellipse cx="250" cy="525" rx="190" ry="7" fill="#ffca35" opacity=".55"/>
      {Array.from({length:5},(_,i)=><ellipse key={i} cx={112+i*69} cy="520" rx="10" ry="3" fill="#fff4a4" opacity=".9" filter="url(#ja-stand-shadow)"/>)}
    </svg>
    <div className="jackpot-a-wheel-rotor" style={{transform:`rotate(${rotation}deg)`,transitionDuration:spinning?durationMs+'ms':'0ms'}} onTransitionEnd={onTransitionEnd}>
      <svg viewBox="0 0 500 500" role="img" aria-label="21 segment Jackpot A prize wheel">
        <defs>
          <linearGradient id="ja-rim-red" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ff8580"/><stop offset=".12" stopColor="#ff2722"/><stop offset=".38" stopColor="#e60013"/><stop offset=".62" stopColor="#a90012"/><stop offset=".84" stopColor="#fa1d19"/><stop offset="1" stopColor="#ff8c56"/></linearGradient>
          <linearGradient id="ja-rim-gold" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff9b0"/><stop offset=".22" stopColor="#ffdf4a"/><stop offset=".5" stopColor="#b66b09"/><stop offset=".78" stopColor="#fff080"/><stop offset="1" stopColor="#9a4b00"/></linearGradient>
          <radialGradient id="ja-hub"><stop stopColor="#fff9b5"/><stop offset=".28" stopColor="#ffe34d"/><stop offset=".57" stopColor="#f7a900"/><stop offset=".78" stopColor="#a95000"/><stop offset=".9" stopColor="#ffdd39"/><stop offset="1" stopColor="#fff4a1"/></radialGradient>
          <radialGradient id="ja-bulb"><stop stopColor="#fff"/><stop offset=".38" stopColor="#fffed0"/><stop offset=".72" stopColor="#ffd43b"/><stop offset="1" stopColor="#e87900"/></radialGradient>
          <filter id="ja-bulb-glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="ja-prize-shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="blur"/><feOffset dy="2" result="offset"/><feComponentTransfer><feFuncA type="linear" slope=".65"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        {/* Deep red metallic outer rim and twin gold pinstripes */}
        <circle cx="250" cy="250" r="247" fill="#6e0008" stroke="#ffef78" strokeWidth="2"/>
        <circle cx="250" cy="250" r="241" fill="url(#ja-rim-red)" stroke="url(#ja-rim-gold)" strokeWidth="5"/>
        <circle cx="250" cy="250" r="226" fill="none" stroke="#79000a" strokeWidth="5"/>
        <circle cx="250" cy="250" r="222" fill="none" stroke="#ffec67" strokeWidth="3"/>
        <circle cx="250" cy="250" r="216" fill="none" stroke="#fff5a0" strokeWidth="1.8"/>
        <circle cx="250" cy="250" r="210" fill="#9b090d" stroke="#ffcf25" strokeWidth="4"/>
        {segments.map((segment,index)=>{
          const start=-90-angle/2+index*angle,end=start+angle,mid=(start+end)/2;
          const selected=selectedSegments.includes(segment.index),pos=polar(145,mid);
          const label=segment.prize_bdt===0?'৳0':'৳'+Number(segment.prize_bdt).toLocaleString('en-US');
          const isZero=segment.prize_bdt===0;
          return <g key={segment.index} role={!isZero?'button':undefined} aria-label={!isZero?`Select prize row ${segment.index+1}, ${label}`:'Zero prize segment'} aria-pressed={selected} tabIndex={!isZero&&!disabled?0:-1}
            onClick={()=>{if(!isZero&&!disabled)onToggleSegment(segment.index);}}
            onKeyDown={event=>{if((event.key==='Enter'||event.key===' ')&&!isZero&&!disabled){event.preventDefault();onToggleSegment(segment.index);}}}
            style={{cursor:!isZero&&!disabled?'pointer':'default'}}>
            <path d={sectorPath(start,end)} fill={isZero?'#fffefa':segmentColors[index%segmentColors.length]} stroke="#e7a51d" strokeWidth="2.2"/>
            <path d={sectorPath(start,end)} fill="none" stroke={selected?'#fff7a0':'#fff1a2'} strokeWidth={selected?6:1.1} opacity={selected?1:.75}/>
            {selected&&<path d={sectorPath(start,end)} fill="#fff5a0" opacity=".13" pointerEvents="none"/>}
            <text x={pos.x} y={pos.y} fill={isZero?'#080808':'#fff000'} fontSize={segment.prize_bdt>=1000?18:segment.prize_bdt>=100?19:20} fontWeight="1000" textAnchor="middle" dominantBaseline="middle" stroke={isZero?'#fff':'#4b2100'} strokeWidth={isZero?'.7':'1.1'} paintOrder="stroke" filter="url(#ja-prize-shadow)" transform={`rotate(${mid+180} ${pos.x} ${pos.y})`}>{label}</text>
          </g>;
        })}
        {/* Inner hub, glossy gold metal */}
        <circle cx="250" cy="250" r="38" fill="#7d3100" opacity=".7"/>
        <circle cx="250" cy="250" r="36" fill="url(#ja-hub)" stroke="#fff7a0" strokeWidth="3"/>
        <circle cx="250" cy="250" r="28" fill="none" stroke="#a95000" strokeWidth="1.8"/>
        <circle cx="250" cy="250" r="23" fill="none" stroke="#fff3a0" strokeWidth="1.2" opacity=".8"/>
        {/* Gold studs on the inner rim */}
        {Array.from({length:21},(_,i)=>{const p=polar(211,-90+i*360/21);return <circle key={i} cx={p.x} cy={p.y} r="2.4" fill="#fff18a" stroke="#8d4500" strokeWidth="1"/>;})}
        {/* Large illuminated bulbs around the red bezel */}
        {Array.from({length:28},(_,i)=>{const p=polar(234,-90+i*360/28);return <g key={i} filter="url(#ja-bulb-glow)"><circle cx={p.x} cy={p.y} r="10" fill="#a84a00" stroke="#ffcf24" strokeWidth="2"/><circle cx={p.x} cy={p.y} r="6.5" fill="url(#ja-bulb)"/><circle cx={p.x-1.7} cy={p.y-2} r="2" fill="#fff"/></g>;})}
      </svg>
    </div>
    {/* Fixed top pointer and illuminated crown bulb */}
    <svg className="jackpot-a-fixed-pointer" viewBox="0 0 100 126" aria-hidden="true">
      <defs><radialGradient id="ja-pointer-bulb"><stop stopColor="#fff"/><stop offset=".42" stopColor="#fffbd0"/><stop offset=".78" stopColor="#ffd43b"/><stop offset="1" stopColor="#e87900"/></radialGradient><linearGradient id="ja-pointer-gold" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fffbd0"/><stop offset=".25" stopColor="#fff05a"/><stop offset=".55" stopColor="#ffb600"/><stop offset=".8" stopColor="#c45b00"/><stop offset="1" stopColor="#fff19a"/></linearGradient><filter id="ja-pointer-glow"><feGaussianBlur stdDeviation="5"/></filter></defs>
      <circle cx="50" cy="18" r="17" fill="#ffb900" opacity=".45" filter="url(#ja-pointer-glow)"/>
      <circle cx="50" cy="18" r="13" fill="url(#ja-pointer-bulb)" stroke="#ffb900" strokeWidth="3"/>
      <path d="M10 40 H90 L50 119 Z" fill="url(#ja-pointer-gold)" stroke="#ff8d00" strokeWidth="3"/>
      <path d="M18 44 H82 L50 101 Z" fill="#fff8b2" opacity=".34"/>
      <path d="M10 40 H90" stroke="#fff7a3" strokeWidth="4"/>
    </svg>
  </div>;
}
