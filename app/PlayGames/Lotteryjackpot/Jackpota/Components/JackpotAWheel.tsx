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
        <linearGradient id="ja-stand-gold" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fffde0"/><stop offset=".16" stopColor="#fff078"/><stop offset=".34" stopColor="#d98208"/><stop offset=".52" stopColor="#fff5a0"/><stop offset=".72" stopColor="#a64b00"/><stop offset=".9" stopColor="#ffd747"/><stop offset="1" stopColor="#fff8c0"/></linearGradient>
        <linearGradient id="ja-base-glass" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ff8b75" stopOpacity=".95"/><stop offset=".18" stopColor="#ff3b35" stopOpacity=".55"/><stop offset=".48" stopColor="#d80018" stopOpacity="0"/><stop offset="1" stopColor="#5d0008" stopOpacity=".72"/></linearGradient>
        <linearGradient id="ja-rim-chrome" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fffde1"/><stop offset=".16" stopColor="#ffc52c"/><stop offset=".3" stopColor="#8b3000"/><stop offset=".48" stopColor="#fff8a0"/><stop offset=".68" stopColor="#c36a06"/><stop offset=".84" stopColor="#fff4a0"/><stop offset="1" stopColor="#7a2300"/></linearGradient>
        <radialGradient id="ja-stand-glow"><stop stopColor="#075bff" stopOpacity=".34"/><stop offset="1" stopColor="#020817" stopOpacity="0"/></radialGradient>
        <filter id="ja-stand-shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <ellipse cx="250" cy="535" rx="232" ry="39" fill="#090205" opacity=".98" filter="url(#ja-stand-shadow)"/>
      <ellipse cx="250" cy="528" rx="205" ry="18" fill="#ff9b19" opacity=".12" filter="url(#ja-stand-shadow)"/>
      <ellipse cx="250" cy="520" rx="218" ry="28" fill="#ff4b18" opacity=".12" filter="url(#ja-stand-shadow)"/>
      <circle cx="250" cy="270" r="310" fill="url(#ja-stand-glow)"/>
      <path d="M104 499 L158 382 Q250 342 342 382 L396 499 Z" fill="#4b0008" stroke="#ffdf45" strokeWidth="10"/>
      <path d="M112 492 L163 390 Q250 352 337 390 L388 492 Z" fill="url(#ja-stand-red)" stroke="url(#ja-stand-gold)" strokeWidth="7"/>
      <path d="M137 477 L177 402 Q250 368 323 402 L363 477" fill="none" stroke="#ff9b63" strokeWidth="7" opacity=".62"/>
      <path d="M151 476 L187 416 Q250 386 313 416 L349 476" fill="none" stroke="#fff2a0" strokeWidth="2.2" opacity=".85"/>
      <path d="M130 486 L174 405 Q250 375 326 405 L370 486" fill="none" stroke="#ffcf32" strokeWidth="3"/>
      <path d="M142 488 L181 414 Q250 388 319 414 L358 488" fill="none" stroke="#ff8b47" strokeWidth="2" opacity=".8"/>
      <path d="M76 489 Q250 471 424 489 L465 524 Q474 548 445 559 H55 Q26 548 35 524 Z" fill="#4a0008" stroke="#7c2b00" strokeWidth="5"/>
      <path d="M86 490 Q250 477 414 490 L457 525 Q464 540 445 550 H55 Q36 540 43 525 Z" fill="url(#ja-base-red)" stroke="url(#ja-rim-chrome)" strokeWidth="7"/>
      <path d="M88 493 Q250 482 412 493 L447 523 Q250 536 53 523 Z" fill="url(#ja-base-glass)" opacity=".9"/>
      <path d="M62 518 Q250 532 438 518" fill="none" stroke="#ffef8c" strokeWidth="2.2" opacity=".9"/>
      <path d="M80 540 Q250 550 420 540" fill="none" stroke="#ff7d40" strokeWidth="2" opacity=".65"/>
      <path d="M54 519 Q250 532 446 519" fill="none" stroke="#fff6a0" strokeWidth="4"/>
      <path d="M61 541 H439" stroke="#79000a" strokeWidth="5" opacity=".75"/>
      <ellipse cx="250" cy="525" rx="190" ry="7" fill="#ffca35" opacity=".55"/>
      {Array.from({length:5},(_,i)=><ellipse key={i} cx={112+i*69} cy="520" rx="10" ry="3" fill="#fff4a4" opacity=".9" filter="url(#ja-stand-shadow)"/>)}
    </svg>
    <div className="jackpot-a-wheel-rotor" style={{transform:`rotate(${rotation}deg)`,transitionDuration:spinning?durationMs+'ms':'0ms'}} onTransitionEnd={onTransitionEnd}>
      <svg viewBox="0 0 500 500" role="img" aria-label="21 segment Jackpot A prize wheel">
        <defs>
          <linearGradient id="ja-rim-red" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff0ce"/><stop offset=".08" stopColor="#ffb95a"/><stop offset=".2" stopColor="#a81718"/><stop offset=".43" stopColor="#3a080d"/><stop offset=".63" stopColor="#8d1118"/><stop offset=".82" stopColor="#f04a32"/><stop offset="1" stopColor="#26050a"/></linearGradient>
          <linearGradient id="ja-rim-gold" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fffde8"/><stop offset=".12" stopColor="#fff0a0"/><stop offset=".26" stopColor="#c88727"/><stop offset=".43" stopColor="#fff4c0"/><stop offset=".6" stopColor="#8b4b12"/><stop offset=".78" stopColor="#f6c45b"/><stop offset=".92" stopColor="#fff8d8"/><stop offset="1" stopColor="#8a4a13"/></linearGradient>
          <linearGradient id="ja-titanium" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff6df"/><stop offset=".07" stopColor="#77727a"/><stop offset=".18" stopColor="#24232b"/><stop offset=".38" stopColor="#090a10"/><stop offset=".55" stopColor="#4b4140"/><stop offset=".72" stopColor="#15141b"/><stop offset=".9" stopColor="#8d7770"/><stop offset="1" stopColor="#fff0c2"/></linearGradient>
          <linearGradient id="ja-hub-shell" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fffde2"/><stop offset=".13" stopColor="#c88a2b"/><stop offset=".28" stopColor="#4a220e"/><stop offset=".5" stopColor="#f8d36a"/><stop offset=".72" stopColor="#6d320d"/><stop offset=".88" stopColor="#f4bd42"/><stop offset="1" stopColor="#fff4b4"/></linearGradient>
          <radialGradient id="ja-hub"><stop offset="0" stopColor="#fffef0"/><stop offset=".16" stopColor="#fff3a1"/><stop offset=".34" stopColor="#ffc52c"/><stop offset=".55" stopColor="#ed8a08"/><stop offset=".72" stopColor="#9d3f08"/><stop offset=".83" stopColor="#f9c94c"/><stop offset=".94" stopColor="#6b2a08"/><stop offset="1" stopColor="#fff4b1"/></radialGradient>
          <linearGradient id="ja-hub-glass" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff" stopOpacity=".82"/><stop offset=".22" stopColor="#fff" stopOpacity=".24"/><stop offset=".48" stopColor="#fff" stopOpacity="0"/><stop offset=".78" stopColor="#5b1800" stopOpacity=".08"/><stop offset="1" stopColor="#fff" stopOpacity=".2"/></linearGradient>
          <radialGradient id="ja-bulb"><stop stopColor="#fff"/><stop offset=".38" stopColor="#fffed0"/><stop offset=".72" stopColor="#ffd43b"/><stop offset="1" stopColor="#e87900"/></radialGradient>
          <radialGradient id="ja-led-lens"><stop stopColor="#fff"/><stop offset=".32" stopColor="#fffbd8"/><stop offset=".68" stopColor="#ffd34b"/><stop offset="1" stopColor="#e58a12"/></radialGradient>
          <radialGradient id="ja-face-light" cx="42%" cy="34%" r="76%"><stop stopColor="#fff8d7" stopOpacity=".24"/><stop offset=".42" stopColor="#ffb52b" stopOpacity=".06"/><stop offset=".82" stopColor="#29000a" stopOpacity=".13"/><stop offset="1" stopColor="#120006" stopOpacity=".36"/></radialGradient>
          <linearGradient id="ja-face-sheen" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff" stopOpacity=".26"/><stop offset=".34" stopColor="#fff" stopOpacity=".04"/><stop offset=".62" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#3d0000" stopOpacity=".18"/></linearGradient>
          <linearGradient id="ja-rim-specular" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fffbd0" stopOpacity=".95"/><stop offset=".13" stopColor="#fff1a0" stopOpacity=".16"/><stop offset=".45" stopColor="#4d0008" stopOpacity=".2"/><stop offset=".8" stopColor="#ffad23" stopOpacity=".3"/><stop offset="1" stopColor="#fff8b0" stopOpacity=".85"/></linearGradient>
          <filter id="ja-bulb-glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="5" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          <filter id="ja-prize-shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="blur"/><feOffset dy="2" result="offset"/><feComponentTransfer><feFuncA type="linear" slope=".65"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        {/* Modern precision-machined 3D bezel: titanium shell, champagne-gold bevel and inset LED race */}
        <circle cx="250" cy="250" r="248" fill="#050409" stroke="#fff0bd" strokeWidth="1.8"/>
        <circle cx="250" cy="250" r="243" fill="url(#ja-titanium)" stroke="#17131a" strokeWidth="5"/>
        <circle cx="250" cy="250" r="236" fill="none" stroke="#08070c" strokeWidth="8"/>
        <circle cx="250" cy="250" r="231" fill="url(#ja-rim-red)" stroke="url(#ja-rim-gold)" strokeWidth="5"/>
        <circle cx="250" cy="250" r="225" fill="none" stroke="#2b080c" strokeWidth="5"/>
        <circle cx="250" cy="250" r="221" fill="none" stroke="#fff0b1" strokeWidth="2.4" opacity=".95"/>
        <circle cx="250" cy="250" r="217" fill="none" stroke="#a75b1b" strokeWidth="2"/>
        <circle cx="250" cy="250" r="212" fill="#25070c" stroke="#f7d47c" strokeWidth="3"/>
        <circle cx="250" cy="250" r="207" fill="#790c15" stroke="#2a080c" strokeWidth="3"/>
        <circle cx="250" cy="250" r="203.5" fill="none" stroke="#fff4c5" strokeWidth="1.4" opacity=".86"/>
        <circle cx="250" cy="250" r="244" fill="none" stroke="#fff" strokeWidth="1.2" opacity=".58"/>
        <path d="M78 169 A202 202 0 0 1 422 169" fill="none" stroke="#fff7df" strokeWidth="2.2" opacity=".62"/>
        <path d="M91 332 A177 177 0 0 0 409 332" fill="none" stroke="#ffb85d" strokeWidth="2" opacity=".35"/>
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
        {/* Integrated face lighting: soft center reflection and edge falloff */}
        <circle cx="250" cy="250" r="202" fill="url(#ja-face-light)" pointerEvents="none"/>
        <path d="M82 175 Q250 45 418 175 Q380 93 250 82 Q120 93 82 175Z" fill="url(#ja-face-sheen)" opacity=".55" pointerEvents="none"/>
        <circle cx="250" cy="250" r="240" fill="none" stroke="url(#ja-rim-specular)" strokeWidth="8" opacity=".72" pointerEvents="none"/>
        <circle cx="250" cy="250" r="224" fill="none" stroke="#fff6bb" strokeWidth="1.1" opacity=".5" pointerEvents="none"/>
        {/* Sculpted 3D center cap: machined metal socket, raised gold dome and glass specular */}
        <circle cx="250" cy="250" r="48" fill="#08060a" stroke="#1d0c0b" strokeWidth="3"/>
        <circle cx="250" cy="250" r="45" fill="url(#ja-titanium)" stroke="#fff0bd" strokeWidth="2.2"/>
        <circle cx="250" cy="250" r="40.5" fill="#381308" stroke="url(#ja-hub-shell)" strokeWidth="4.5"/>
        <circle cx="250" cy="250" r="35.5" fill="url(#ja-hub)" stroke="#5b2608" strokeWidth="2"/>
        <circle cx="250" cy="250" r="29.5" fill="none" stroke="#fff2a1" strokeWidth="1.5" opacity=".92"/>
        <circle cx="250" cy="250" r="25.5" fill="url(#ja-hub-glass)" opacity=".72"/>
        <ellipse cx="238" cy="235" rx="14" ry="7" fill="#fff" opacity=".62" transform="rotate(-32 238 235)"/>
        <ellipse cx="264" cy="265" rx="10" ry="4" fill="#6a2700" opacity=".22" transform="rotate(-32 264 265)"/>
        <circle cx="250" cy="250" r="48" fill="none" stroke="#fff7d4" strokeWidth="1.4" opacity=".72"/>
        {/* Gold studs on the inner rim */}
        {Array.from({length:21},(_,i)=>{const p=polar(211,-90+i*360/21);return <circle key={i} cx={p.x} cy={p.y} r="2.4" fill="#fff18a" stroke="#8d4500" strokeWidth="1"/>;})}
        {/* Large illuminated bulbs around the red bezel */}
        {Array.from({length:28},(_,i)=>{const p=polar(234,-90+i*360/28);return <g key={i} className="ja-wheel-bulb" filter="url(#ja-bulb-glow)"><circle cx={p.x} cy={p.y} r="11.2" fill="#09090e" stroke="url(#ja-rim-gold)" strokeWidth="1.7"/><circle cx={p.x} cy={p.y} r="8.5" fill="#24120c" stroke="#6b3a14" strokeWidth="1.2"/><circle cx={p.x} cy={p.y} r="6.1" fill="url(#ja-led-lens)"/><circle cx={p.x-1.8} cy={p.y-2.1} r="2.1" fill="#fff" opacity=".96"/></g>;})}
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
