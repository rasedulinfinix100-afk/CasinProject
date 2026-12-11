import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; crashAt: number; flightElapsedMs: number };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

function flightPoint(progress: number, flightElapsedMs: number, flightProgress: number) {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * (3 - 2 * p);
  // Reference-style rising arc, beginning at the fixed lower-left stage border.
  const x = 12 + eased * 748;
  const curve = Math.pow(eased, 1.85);
  const baseY = 486 - 351 * curve;

  // Kite-string / reel behaviour: one shared vertical wave moves the complete
  // trail with the aircraft. The fixed root stays on the bottom border; as the
  // line is pulled down, each section progressively rests on that border instead
  // of going outside the stage. On the up-swing it lifts off from the aircraft end.
  const lateFlight = Math.max(0, Math.min(1, (flightProgress - 0.70) / 0.22));
  const smoothLateFlight = lateFlight * lateFlight * (3 - 2 * lateFlight);
  const sharedWave = Math.sin(flightElapsedMs / 760) * 330 * smoothLateFlight;
  const movedY = baseY + sharedWave;
  const y = p === 0 ? 486 : Math.min(486, Math.max(8, movedY));
  return { x, y };
}

export default function GameStage({ phase, multiplier, countdown, crashAt, flightElapsedMs }: Props) {
  const flightProgress = Math.max(0, Math.min(1, flightElapsedMs / 6200));
  const pointCount = Math.max(2, Math.ceil(flightProgress * 100));
  const points = Array.from({ length: pointCount + 1 }, (_, index) => flightPoint(flightProgress * index / pointCount, flightElapsedMs, flightProgress));
  const first = points[0];
  const last = points[points.length - 1];
  // Anchor the trail at the aircraft's rear tail. The plane wrapper is positioned
  // from the same flight point; this small rearward offset meets the rotated SVG tail.
  const trailEnd = { x: Math.max(0, last.x - 59), y: last.y - 5 };
  const trailPoints = [...points.slice(0, -1), trailEnd];
  const trailPath = trailPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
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
          <path d={`${trailPath} L ${trailEnd.x.toFixed(1)} 500 L ${first.x.toFixed(1)} 500 Z`} fill="url(#flightFill)"/>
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
