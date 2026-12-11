import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; crashAt: number; flightElapsedMs: number };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

function flightPoint(progress: number, flightElapsedMs: number, flightProgress: number) {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p * p * (3 - 2 * p);
  // Keep the reference's concave-up rising path, with a slightly fuller bow.
  const x = eased * 760;
  const curve = Math.pow(eased, 1.85);
  const baseY = 500 - 365 * curve;
  // Keep the trail root pinned: the extra bow is zero at the lower-left origin.
  const trailT = flightProgress > 0 ? Math.max(0, Math.min(1, p / flightProgress)) : 0;
  const extraSag = 42 * flightProgress * Math.sin(Math.PI * trailT);
  // No oscillation during takeoff. Only the aircraft's late-flight section begins a
  // broad, smooth down-up wave; the same endpoint value drives the trail and aircraft.
  const lateFlight = Math.max(0, Math.min(1, (p - 0.70) / 0.22));
  const smoothLateFlight = lateFlight * lateFlight * (3 - 2 * lateFlight);
  const bob = Math.sin(flightElapsedMs / 760 - (1 - p) * 0.55) * 52 * smoothLateFlight;
  return { x, y: baseY + extraSag + bob };
}

export default function GameStage({ phase, multiplier, countdown, crashAt, flightElapsedMs }: Props) {
  const flightProgress = Math.max(0, Math.min(1, flightElapsedMs / 6200));
  const pointCount = Math.max(2, Math.ceil(flightProgress * 100));
  const points = Array.from({ length: pointCount + 1 }, (_, index) => flightPoint(flightProgress * index / pointCount, flightElapsedMs, flightProgress));
  const first = points[0];
  const last = points[points.length - 1];
  // The trail endpoint is offset to the aircraft's rear/lower tail anchor, not its center.
  const trailEnd = { x: Math.max(0, last.x - 60), y: Math.min(500, last.y + 16) };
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
