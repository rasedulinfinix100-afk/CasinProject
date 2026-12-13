'use client';

type Props = {
  open: boolean;
  musicOn: boolean;
  wheelSoundOn: boolean;
  musicAvailable: boolean;
  wheelSoundAvailable: boolean;
  onMusic: (value: boolean) => void;
  onWheelSound: (value: boolean) => void;
  onHistory: () => void;
  onRules: () => void;
  onLimits: () => void;
  onClose: () => void;
};

export default function JackpotASettings({ open, musicOn, wheelSoundOn, musicAvailable, wheelSoundAvailable, onMusic, onWheelSound, onHistory, onRules, onLimits, onClose }: Props) {
  if (!open) return null;
  return (
    <div className="jackpot-a-overlay" role="presentation" onClick={onClose}>
      <section className="jackpot-a-modal jackpot-a-settings-modal" role="dialog" aria-modal="true" aria-label="Jackpot A settings" onClick={e => e.stopPropagation()}>
        <header><strong>GAME SETTINGS</strong><button onClick={onClose} aria-label="Close settings">×</button></header>
        <div className="jackpot-a-setting-row"><span>Background Music</span><button disabled={!musicAvailable} className={musicOn ? 'is-on' : ''} onClick={() => onMusic(!musicOn)}>{!musicAvailable ? 'UNAVAILABLE' : musicOn ? 'ON' : 'OFF'}</button></div>
        <div className="jackpot-a-setting-row"><span>Wheel Sound</span><button disabled={!wheelSoundAvailable} className={wheelSoundOn ? 'is-on' : ''} onClick={() => onWheelSound(!wheelSoundOn)}>{!wheelSoundAvailable ? 'UNAVAILABLE' : wheelSoundOn ? 'ON' : 'OFF'}</button></div>
        <button className="jackpot-a-menu-row" onClick={onHistory}>My Spin History <span>›</span></button>
        <button className="jackpot-a-menu-row" onClick={onRules}>Game Rules <span>›</span></button>
        <button className="jackpot-a-menu-row" onClick={onLimits}>Game Limit <span>›</span></button>
        <p className="jackpot-a-asset-note">Audio playback is not connected yet. The controls will be enabled after audio files and playback integration are completed.</p>
      </section>
    </div>
  );
}
