import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; countdownProgress: number; crashAt: number; flightElapsedMs: number; minCrashMultiplier?: number | null };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

function flightPoint(progress: number, flightElapsedMs: number) {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * (3 - 2 * p);

  // Start exactly at the waiting aircraft's tail. Move forward smoothly, then
  // hold a safe right-side x position instead of crossing the stage boundary.
  const x = 12 + eased * 688;
  const curve = Math.pow(eased, 1.85);
  const risingY = 486 - 351 * curve;

  // Only after the aircraft reaches the right-side flight zone, blend into a
  // broad, slow vertical cycle. Phase is relative to the blend start so there
  // is no sudden jump when the oscillation begins.
  const lateFlight = Math.max(0, Math.min(1, (p - 0.70) / 0.22));
  const smoothLateFlight = lateFlight * lateFlight * (3 - 2 * lateFlight);
  const cycleTime = Math.max(0, flightElapsedMs - 4340);
  const verticalCycle = 235 + Math.sin(cycleTime / 1250) * 115;
  const blendedY = risingY + (verticalCycle - risingY) * smoothLateFlight;

  // Keep the complete aircraft safely inside the stage with clear space from
  // both the upper and lower borders throughout every vertical cycle.
  const y = lateFlight > 0 ? Math.max(112, Math.min(388, blendedY)) : risingY;
  return { x, y };
}

export default function GameStage({ phase, multiplier, countdown, countdownProgress, crashAt, flightElapsedMs, minCrashMultiplier = null }: Props) {
  const flightProgress = Math.max(0, Math.min(1, flightElapsedMs / 6200));
  const first = { x: 12, y: 486 };
  // Waiting aircraft and first takeoff frame share the exact same tail anchor.
  const last = phase === 'waiting' ? first : flightPoint(flightProgress, flightElapsedMs);

  // The SVG aircraft's rear-tail tip is its (1.2%, 55.5%) artwork coordinate.
  // 'last' is now that exact tail coordinate in stage SVG space, not the plane-box center.
  const trailEnd = { x: last.x, y: last.y };
  const dx = trailEnd.x - first.x;

  // Rebuild one smooth concave-up Bézier from the permanently fixed lower-left
  // origin to the aircraft tail every frame. As the aircraft moves down/up, the
  // whole curve naturally flattens/steepens like the reference video.
  const control1 = { x: first.x + dx * 0.28, y: first.y };
  const control2 = { x: first.x + dx * 0.88, y: trailEnd.y };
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
      {phase === 'waiting' && <div className="stage-waiting"><strong>WAITING FOR NEXT ROUND</strong><div className="waiting-track"><i style={{ width: `${Math.max(0,Math.min(8,countdownProgress))/8*100}%` }} /></div><small>Next round in <b>{countdown}s</b></small>{minCrashMultiplier!==null&&<small className="stage-rule-disclosure">Disclosed rule: no crash at or below {Number(minCrashMultiplier).toFixed(2)}x</small>}</div>}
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
      <div className={`stage-plane ${phase === 'crashed' ? 'stage-plane-falling' : ''}`} style={{ left: `${last.x / 10}%`, top: `${last.y / 5}%`, transform: 'rotate(-20deg) translate(-1.2%, -55.5%)' }}><img src={planeSrc} alt="Aviator aircraft" draggable="false"/></div>
      {phase === 'crashed' && <div className="stage-result"><strong>FLEW AWAY!</strong><b>{crashAt.toFixed(2)}x</b><span>Round finished</span></div>}
      <div className="stage-live"><i /> SERVER ROUND</div>
      <div className="stage-players"><span className="stage-avatars"><i>A</i><i>R</i><i>M</i></span><b>1,333</b></div>
    </section>
  );
}
