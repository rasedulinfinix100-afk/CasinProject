import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; crashAt: number; flightElapsedMs: number };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

function flightPoint(progress: number, flightElapsedMs: number) {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * (3 - 2 * p);

  // The aircraft advances along the rising arc, then stays in the right-hand
  // flight zone while continuing a broad, smooth vertical flight cycle.
  const x = 12 + eased * 748;
  const curve = Math.pow(eased, 1.85);
  const baseY = 486 - 351 * curve;

  // Vertical movement is applied only to the aircraft endpoint. The complete
  // red curve is rebuilt from the fixed origin to this endpoint below.
  const lateFlight = Math.max(0, Math.min(1, (p - 0.70) / 0.22));
  const smoothLateFlight = lateFlight * lateFlight * (3 - 2 * lateFlight);
  const wave = Math.sin(flightElapsedMs / 1250) * 115 * smoothLateFlight;
  const y = Math.max(42, Math.min(455, baseY + wave));
  return { x, y };
}

export default function GameStage({ phase, multiplier, countdown, crashAt, flightElapsedMs }: Props) {
  const flightProgress = Math.max(0, Math.min(1, flightElapsedMs / 6200));
  const first = { x: 12, y: 486 };
  const last = phase === 'waiting'
    ? { x: 72, y: 478 }
    : flightPoint(flightProgress, flightElapsedMs);

  // Align the line with the actual rear-tail tip of the 1000x400 aircraft SVG.
  // The plane wrapper is positioned from the same point and rotated around this tail anchor.
  const trailEnd = { x: Math.max(first.x + 1, last.x - 68), y: last.y - 30 };
  const dx = trailEnd.x - first.x;

  // Rebuild one smooth concave-up Bézier from the permanently fixed lower-left
  // origin to the aircraft tail every frame. As the aircraft moves down/up, the
  // whole curve naturally flattens/steepens like the reference video.
  const control1 = { x: first.x + dx * 0.30, y: first.y };
  const control2 = { x: first.x + dx * 0.76, y: trailEnd.y };
  const n = (v: number) => Number(v.toFixed(1));
  const trailPath = `M ${n(first.x)} ${n(first.y)} C ${n(control1.x)} ${n(control1.y)}, ${n(control2.x)} ${n(control2.y)}, ${n(trailEnd.x)} ${n(trailEnd.y)}`;
  const radialEnergy = phase === 'flying' ? Math.min(1, flightElapsedMs / 5200) : 0;
  return (
    <section
      className={`aviator-stage ${phase === 'flying' ? 'stage-flying' : ''} ${phase === 'crashed' ? 'stage-crashed' : ''}`}
    >
      <div className="stage-flight-aura" style={{ opacity: phase === 'flying' ? 0.08 + radialEnergy * 0.48 : 0 }} />
      <div className="stage-grid" />
      <div className="stage-stars" />
      {phase === 'waiting' && <div className="stage-waiting"><strong>WAITING FOR NEXT ROUND</strong><div className="waiting-track"><i style={{ width: `${((8-countdown)/8)*100}%` }} /></div><small>Next round in <b>{countdown}s</b></small></div>}
      {phase !== 'waiting' && <>
        {phase === 'flying' && <div className="stage-multiplier">{multiplier.toFixed(2)}<span>x</span></div>}
        <svg className={`flight-svg ${phase === 'crashed' ? 'flight-svg-crashed' : ''}`} viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="flightFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff243f" stopOpacity=".62"/>
              <stop offset="100%" stopColor="#c8102e" stopOpacity=".16"/>
            </linearGradient>
          </defs>
          <path d={`${trailPath} L ${n(trailEnd.x)} 500 L ${n(first.x)} 500 Z`} fill="url(#flightFill)"/>
          <path d={trailPath} fill="none" stroke="#ff2945" strokeWidth="3.6" strokeOpacity=".98" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>

        {phase === 'flying' && <div className="stage-flight-caption">THE FLIGHT IS LIVE</div>}
      </>}
      <div className={`stage-plane ${phase === 'waiting' ? 'stage-plane-idle' : ''} ${phase === 'crashed' ? 'stage-plane-falling' : ''}`} style={{ left: `${(phase === 'waiting' ? 60 : last.x) / 10 - 7}%`, bottom: `${(500 - (phase === 'waiting' ? 478 : last.y)) / 5 - 0.1}%` }}><img src={planeSrc} alt="Aviator aircraft" draggable="false"/></div>
      {phase === 'crashed' && <div className="stage-result"><strong>FLEW AWAY!</strong><b>{crashAt.toFixed(2)}x</b><span>Round finished</span></div>}
      <div className="stage-live"><i /> DEMO ROUND</div>
      <div className="stage-players"><span className="stage-avatars"><i>A</i><i>R</i><i>M</i></span><b>1,333</b></div>
    </section>
  );
}
