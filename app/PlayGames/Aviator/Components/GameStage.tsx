import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; crashAt: number };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

function flightPoint(progress: number) {
  const p = Math.max(0, Math.min(1, progress));
  const x = 60 + p * 850;
  // Reference-style flight arc: shallow take-off, then a smooth accelerating climb.
  const risingY = 462 - 390 * Math.pow(p, 1.72);
  // A restrained, gradual wave begins only near the right side; it never snaps.
  const oscillationStart = 0.76;
  const amplitudeProgress = Math.max(0, Math.min(1, (p - oscillationStart) / 0.14));
  const smoothAmplitude = amplitudeProgress * amplitudeProgress * (3 - 2 * amplitudeProgress);
  const oscillation = Math.sin(((p - oscillationStart) / 0.24) * Math.PI * 2) * 13 * smoothAmplitude;
  return { x, y: risingY + oscillation };
}

export default function GameStage({ phase, multiplier, countdown, crashAt }: Props) {
  const progress = Math.max(0, Math.min(1, Math.log(Math.max(1, multiplier)) / Math.max(0.0001, Math.log(Math.max(1.01, crashAt)))));
  const pointCount = Math.max(2, Math.ceil(progress * 100));
  const points = Array.from({ length: pointCount + 1 }, (_, index) => flightPoint(progress * index / pointCount));
  const first = points[0];
  const last = points[points.length - 1];
  const trailPath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');

  return (
    <section
      className={`aviator-stage ${phase === 'flying' ? 'stage-flying' : ''} ${phase === 'crashed' ? 'stage-crashed' : ''}`}
      style={{ ['--ray-progress' as string]: phase === 'flying' ? progress : 0 }}
    >
      <div className="stage-grid" />
      <div className="stage-stars" />
      {phase === 'waiting' && <div className="stage-waiting"><img className="waiting-plane-image" src={planeSrc} alt="" aria-hidden="true"/><strong>WAITING FOR NEXT ROUND</strong><div className="waiting-track"><i style={{ width: `${((8-countdown)/8)*100}%` }} /></div><small>Next round in <b>{countdown}s</b></small></div>}
      {phase === 'flying' && <>
        <div className="stage-multiplier">{multiplier.toFixed(2)}<span>x</span></div>
        <svg className="flight-svg" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="flightFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff243f" stopOpacity=".62"/>
              <stop offset="100%" stopColor="#c8102e" stopOpacity=".16"/>
            </linearGradient>
          </defs>
          <path d={`${trailPath} L ${last.x.toFixed(1)} 500 L ${first.x.toFixed(1)} 500 Z`} fill="url(#flightFill)"/>
          <path d={trailPath} fill="none" stroke="#ff2945" strokeWidth="3.6" strokeOpacity=".98" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <div className="stage-plane" style={{ left: `${last.x / 10 - 7}%`, bottom: `${(500 - last.y) / 5 - 4.5}%` }}><img src={planeSrc} alt="Aviator aircraft" draggable="false"/></div>
        <div className="stage-flight-caption">THE FLIGHT IS LIVE</div>
      </>}
      {phase === 'crashed' && <div className="stage-result"><strong>FLEW AWAY!</strong><b>{crashAt.toFixed(2)}x</b><span>Round finished</span></div>}
      <div className="stage-live"><i /> DEMO ROUND</div>
      <div className="stage-players"><span className="stage-avatars"><i>A</i><i>R</i><i>M</i></span><b>1,333</b></div>
    </section>
  );
}
