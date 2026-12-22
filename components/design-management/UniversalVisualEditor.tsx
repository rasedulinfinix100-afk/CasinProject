'use client';

import { useMemo, useState } from 'react';

type Props = { css: string; setCss: (value: string) => void };
const PRESETS: Record<string, { background: string; surface: string; text: string; accent: string }> = {
  'Casino Red': { background: '#080507', surface: '#1b0b12', text: '#fff1f4', accent: '#ff536d' },
  'Gold Luxury': { background: '#090806', surface: '#21190b', text: '#fff4d5', accent: '#d9a441' },
  'Blue Neon': { background: '#050914', surface: '#0d1830', text: '#edf5ff', accent: '#39a8ff' },
  'Minimal Dark': { background: '#101010', surface: '#1c1c1c', text: '#f5f5f5', accent: '#b8b8b8' },
};
const safeSelector = (value: string) => value.trim().replace(/[{}<>;]/g, '').slice(0, 180);

export default function UniversalVisualEditor({ css, setCss }: Props) {
  const [selector, setSelector] = useState('.skycrash-game-stage');
  const [color, setColor] = useState('#ffffff');
  const [background, setBackground] = useState('#1b0b12');
  const [width, setWidth] = useState(100);
  const [padding, setPadding] = useState(12);
  const [radius, setRadius] = useState(12);
  const [fontSize, setFontSize] = useState(14);
  const [weight, setWeight] = useState('700');
  const [shadow, setShadow] = useState(false);
  const [preset, setPreset] = useState('Casino Red');
  const [device, setDevice] = useState('390px');
  const [history, setHistory] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);
  const declaration = useMemo(() => `width:${width}%;padding:${padding}px;border-radius:${radius}px;color:${color};background:${background};font-size:${fontSize}px;font-weight:${weight};${shadow ? 'box-shadow:0 0 18px ' + color + '55;' : ''}`, [width,padding,radius,color,background,fontSize,weight,shadow]);
  const apply = () => {
    const target = safeSelector(selector);
    if (!target || !/^[.#\[]/.test(target)) return;
    setHistory(items => [...items.slice(-19), css]); setFuture([]);
    const rule = `\n/* UDMS visual editor: ${target} */\n${target} { ${declaration} }\n`;
    const marker = `/* UDMS visual editor: ${target} */`;
    const start = css.indexOf(marker);\n    let next = css + rule;\n    if (start >= 0) { const end = css.indexOf('}', start); next = css.slice(0, start) + rule.trim() + css.slice(end >= 0 ? end + 1 : css.length); }
    setCss(next);
  };
  const usePreset = (name: string) => {
    const p = PRESETS[name]; setPreset(name); setBackground(p.surface); setColor(p.text);
  };
  const undo = () => { if (!history.length) return; setFuture(items => [css, ...items]); setCss(history[history.length - 1]); setHistory(items => items.slice(0, -1)); };
  const redo = () => { if (!future.length) return; setHistory(items => [...items, css]); setCss(future[0]); setFuture(items => items.slice(1)); };
  return <section className="udms-panel udms-visual">
    <div className="udms-panel-title"><span>V</span><div><h3>Universal Visual Editor</h3><p>Mobile-friendly controls · generates CSS in the local draft only.</p></div></div>
    <label htmlFor="udms-selector">Element CSS selector</label><input id="udms-selector" value={selector} onChange={e => setSelector(e.target.value)} placeholder=".game-card or #game-stage"/>
    <div className="udms-visual-grid">
      <label>Text / icon color<input type="color" value={color} onChange={e => setColor(e.target.value)}/></label>
      <label>Background color<input type="color" value={background} onChange={e => setBackground(e.target.value)}/></label>
      <label>Width <b>{width}%</b><input type="range" min="20" max="100" value={width} onChange={e => setWidth(+e.target.value)}/></label>
      <label>Padding <b>{padding}px</b><input type="range" min="0" max="40" value={padding} onChange={e => setPadding(+e.target.value)}/></label>
      <label>Corner radius <b>{radius}px</b><input type="range" min="0" max="32" value={radius} onChange={e => setRadius(+e.target.value)}/></label>
      <label>Font size <b>{fontSize}px</b><input type="range" min="9" max="32" value={fontSize} onChange={e => setFontSize(+e.target.value)}/></label>
      <label>Font weight<select value={weight} onChange={e => setWeight(e.target.value)}><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semi-bold</option><option value="700">Bold</option><option value="800">Extra-bold</option><option value="900">Black</option></select></label>
      <label className="udms-check"><input type="checkbox" checked={shadow} onChange={e => setShadow(e.target.checked)}/> Accent glow / shadow</label>
    </div>
    <label htmlFor="udms-preset">Theme preset</label><select id="udms-preset" value={preset} onChange={e => usePreset(e.target.value)}>{Object.keys(PRESETS).map(name => <option key={name}>{name}</option>)}</select>
    <div className="udms-device"><span>Preview target width</span>{['360px','390px','430px','768px','100%'].map(value => <button type="button" className={device === value ? 'active' : ''} key={value} onClick={() => setDevice(value)}>{value}</button>)}</div>
    <div className="udms-style-preview" style={{maxWidth:device, color, background, padding, borderRadius:radius, fontSize, fontWeight:weight as '400' | '500' | '600' | '700' | '800' | '900', width:`${width}%`, boxShadow:shadow ? `0 0 18px ${color}55` : 'none'}}>Live style sample · {selector}</div>
    <div className="udms-actions"><button type="button" onClick={apply}>Apply style to CSS draft</button><button type="button" className="udms-secondary" disabled={!history.length} onClick={undo}>Undo</button><button type="button" className="udms-secondary" disabled={!future.length} onClick={redo}>Redo</button></div>
    <p className="udms-status">Applying writes only to the CSS editor draft. It does not edit a source file, run game code, or publish the website.</p>
  </section>;
}
