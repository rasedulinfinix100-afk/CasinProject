'use client';

export default function JackpotALoading() {
  return (
    <div className="jackpot-a-loading" role="status" aria-live="polite" aria-label="Loading Jackpot A game data">
      <div className="jackpot-a-loading-scene">
        <svg className="jackpot-a-loading-art" viewBox="0 0 360 290" role="img" aria-label="A smiling cartoon host presses Spin while the prize wheel turns">
          <defs>
            <radialGradient id="jal-bg"><stop stopColor="#163c76"/><stop offset="1" stopColor="#030817"/></radialGradient>
            <linearGradient id="jal-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f8f5ff"/><stop offset=".25" stopColor="#8b8eaa"/><stop offset=".52" stopColor="#252b42"/><stop offset=".78" stopColor="#c8d1e6"/><stop offset="1" stopColor="#343b55"/></linearGradient>
            <linearGradient id="jal-neon" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#39e8ff"/><stop offset=".5" stopColor="#a43cff"/><stop offset="1" stopColor="#ff4bc8"/></linearGradient>
            <radialGradient id="jal-face" cx=".35" cy=".25" r=".8"><stop stopColor="#ffe4c4"/><stop offset=".72" stopColor="#eaa36f"/><stop offset="1" stopColor="#a95842"/></radialGradient>
            <linearGradient id="jal-coat" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#38c8ff"/><stop offset=".48" stopColor="#174c9a"/><stop offset="1" stopColor="#081a45"/></linearGradient>
            <linearGradient id="jal-button" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff7cae"/><stop offset=".5" stopColor="#ed145c"/><stop offset="1" stopColor="#7d0736"/></linearGradient>
            <filter id="jal-glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <filter id="jal-shadow"><feGaussianBlur stdDeviation="4"/></filter>
          </defs>
          <ellipse cx="184" cy="264" rx="155" ry="15" fill="#000" opacity=".5" filter="url(#jal-shadow)"/>
          <g className="jackpot-a-loading-wheel">
            <circle cx="255" cy="113" r="91" fill="#02040c" stroke="url(#jal-neon)" strokeWidth="5" filter="url(#jal-glow)"/>
            <circle cx="255" cy="113" r="83" fill="#151b2b" stroke="url(#jal-metal)" strokeWidth="5"/>
            <g transform="translate(255 113)">
              {Array.from({length:12},(_,i)=>{const a=i*30-90,b=a+30;const p=(r:number,d:number)=>({x:r*Math.cos(d*Math.PI/180),y:r*Math.sin(d*Math.PI/180)});const s=p(77,a),e=p(77,b);return <path key={i} d={`M0 0 L${s.x} ${s.y} A77 77 0 0 1 ${e.x} ${e.y} Z`} fill={['#f9f4ec','#1763b7','#ef7b23','#f9f4ec','#933bd0','#f9f4ec','#e32778','#f9f4ec','#15976b','#f9f4ec','#e35b20','#f9f4ec'][i]} stroke="#252b3c" strokeWidth="1.5"/>;})}
              <circle r="18" fill="url(#jal-metal)" stroke="#ffd56c" strokeWidth="3"/><circle r="8" fill="#10182a"/>
            </g>
          </g>
          <path d="M244 21 L255 42 L266 21 Z" fill="#ffd45d" stroke="#fff1a5" strokeWidth="2"/>
          <circle cx="255" cy="14" r="7" fill="#ffe07a" stroke="#9c5c16" strokeWidth="2"/>
          <g className="jackpot-a-loading-host">
            <path d="M30 247 Q27 196 49 166 Q70 143 111 151 Q147 155 158 191 L170 253 Z" fill="url(#jal-coat)" stroke="#6de4ff" strokeWidth="2"/>
            <path d="M78 159 L104 178 L130 158 L145 246 L64 246 Z" fill="#f5f6ff"/>
            <path d="M93 164 L105 180 L118 164 L112 202 L100 202 Z" fill="#e84d73"/>
            <path d="M55 170 Q40 127 56 83 Q69 48 108 48 Q146 50 153 93 Q160 131 134 161 L119 177 L75 176 Z" fill="url(#jal-face)" stroke="#a85b45" strokeWidth="2"/>
            <path d="M52 100 Q37 63 70 38 Q103 10 137 37 Q165 55 150 91 Q139 65 115 62 Q91 84 53 80 Z" fill="#291b25" stroke="#65404a" strokeWidth="3"/>
            <path d="M58 67 Q83 22 128 39 Q108 34 94 57 Q79 72 58 67" fill="#563044"/>
            <ellipse cx="84" cy="103" rx="6" ry="9" fill="#fff"/><ellipse cx="122" cy="103" rx="6" ry="9" fill="#fff"/><circle cx="86" cy="105" r="3.5" fill="#252033"/><circle cx="124" cy="105" r="3.5" fill="#252033"/>
            <path d="M77 91 Q86 84 94 91 M114 90 Q124 83 132 90" fill="none" stroke="#442532" strokeWidth="4" strokeLinecap="round"/>
            <path d="M91 128 Q106 145 126 125 Q110 157 91 128" fill="#8e2344" stroke="#682039" strokeWidth="2"/><path d="M96 129 Q108 135 121 128" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
            <path d="M52 181 Q71 173 87 184 L100 207 L84 218 L65 199 Z" fill="url(#jal-coat)" stroke="#78dfff" strokeWidth="2"/>
            <path d="M139 179 Q157 190 168 211 L192 231" fill="none" stroke="#d99468" strokeWidth="17" strokeLinecap="round"/>
            <path d="M186 225 Q195 214 202 221 Q207 227 199 236 L189 244 Q180 244 177 237 Z" fill="url(#jal-face)" stroke="#a85b45" strokeWidth="2"/>
            <path d="M70 174 L84 188 L96 180" fill="none" stroke="#ffd36d" strokeWidth="3"/>
          </g>
          <g className="jackpot-a-loading-spin-button">
            <ellipse cx="188" cy="253" rx="47" ry="12" fill="#020611" opacity=".7"/>
            <ellipse cx="188" cy="244" rx="43" ry="13" fill="#152d56" stroke="#39dfff" strokeWidth="3" filter="url(#jal-glow)"/>
            <ellipse cx="188" cy="239" rx="34" ry="10" fill="url(#jal-button)" stroke="#ff9cbe" strokeWidth="2"/>
            <text x="188" y="242" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff">SPIN</text>
          </g>
          <path d="M22 273 H338" stroke="#3bdfff" strokeWidth="2" opacity=".45" filter="url(#jal-glow)"/>
        </svg>
      </div>
      <strong>PREPARING YOUR WHEEL</strong>
      <span>Loading your game data securely…</span>
      <div className="jackpot-a-loading-track"><i/></div>
    </div>
  );
}
