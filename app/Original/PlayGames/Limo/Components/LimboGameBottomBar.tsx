"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";

export default function LimboGameBottomBar(p: {
  onSettingsClick:()=>void;
  onHistoryClick:()=>void;
  onFairnessClick:()=>void;
  onMusicClick:()=>void;
  soundEnabled:boolean;
  soundVolume:number;
  onVolumeChange:(volume:number)=>void;
  onToggleSound:()=>void;
}) {
  const [portalTarget,setPortalTarget]=useState<HTMLElement|null>(null);
  const [audioPanelOpen,setAudioPanelOpen]=useState(false);
  useEffect(()=>{setPortalTarget(document.body);},[]);
  if(!portalTarget) return null;
  return createPortal(
    <nav className="limbo-tools-bar" aria-label="Game tools">
      <button type="button" onClick={p.onSettingsClick} aria-label="Settings" title="Settings">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"/><path d="m19.4 13.5 1.1.8-1.6 2.8-1.3-.5a7.8 7.8 0 0 1-1.6.9l-.2 1.4h-3.2l-.2-1.4a7.8 7.8 0 0 1-1.6-.9l-1.3.5-1.6-2.8 1.1-.8a7.4 7.4 0 0 1 0-1.9l-1.1-.8 1.6-2.8 1.3.5a7.8 7.8 0 0 1 1.6-.9l.2-1.4h3.2l.2 1.4a7.8 7.8 0 0 1 1.6.9l1.3-.5 1.6 2.8-1.1.8a7.4 7.4 0 0 1 0 1.9Z"/></svg>
      </button>
      <button type="button" onClick={p.onHistoryClick} aria-label="Bet history" title="Bet history">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7v5h5"/><path d="M5.2 11a7.5 7.5 0 1 1 .3 4.2"/><path d="M12 7.5V12l3 1.8"/></svg>
      </button>
      <button type="button" onClick={p.onFairnessClick} aria-label="Fairness" title="Fairness">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12c2.4-7 4.7-7 7.1 0s4.7 7 7.1 0 4.7-7 6.8 0"/></svg>
      </button>
      <button type="button" onClick={()=>setAudioPanelOpen(value=>!value)} aria-label="Sound settings" title="Sound settings" aria-expanded={audioPanelOpen}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>
      </button>
      {audioPanelOpen&&<>
        <button type="button" className="limbo-audio-panel-dismiss" aria-label="Close sound settings" onClick={()=>setAudioPanelOpen(false)}/>
        <section className="limbo-audio-panel" aria-label="Sound settings">
          <div className="limbo-audio-panel-heading">
            <strong>Sound Settings</strong>
            <button type="button" className="limbo-audio-panel-close" onClick={()=>setAudioPanelOpen(false)} aria-label="Close">×</button>
          </div>
          <div className="limbo-audio-panel-toggle">
            <span>Game Sound</span>
            <button type="button" className={p.soundEnabled?"is-on":""} onClick={p.onToggleSound} aria-pressed={p.soundEnabled}>
              {p.soundEnabled?"ON":"OFF"}
            </button>
          </div>
          <label className="limbo-audio-volume">
            <span><span>Volume</span><strong>{p.soundVolume}%</strong></span>
            <input type="range" min="0" max="100" step="1" value={p.soundVolume}
              onChange={event=>p.onVolumeChange(Number(event.target.value))} disabled={!p.soundEnabled}/>
          </label>
        </section>
      </>}
    </nav>,
    portalTarget
  );
}
