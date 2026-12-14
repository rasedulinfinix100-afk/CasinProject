import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getProfileAvatarUrl } from '../../../../lib/profileAvatars';
import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; countdownProgress: number; crashAt: number; flightElapsedMs: number; minCrashMultiplier?: number | null; roundId?: string | null; virtualSummary?: { players?: number; active?: number; cashed_out?: number; lost?: number } | null; virtualAvatars?: string[] };
const planeBodySrc = '/CasinProject/images/aviator-plane-hq-body.png';
const planePropellerSrc = '/CasinProject/images/aviator-plane-hq-propeller.png';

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

function GameStage({ phase, multiplier, countdown, countdownProgress, crashAt, flightElapsedMs, minCrashMultiplier = null, roundId = null, virtualSummary = null, virtualAvatars = [] }: Props) {
  const virtualPlayers = Math.max(0, Number(virtualSummary?.players ?? 0));
  const planeRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const flightStartRef = useRef({ phase, elapsed: flightElapsedMs });
  if (phase !== flightStartRef.current.phase) flightStartRef.current = { phase, elapsed: flightElapsedMs };
  const flightLineRef = useRef<SVGPathElement>(null);
  const flightFillRef = useRef<SVGPathElement>(null);
  const multiplierTextRef = useRef<HTMLDivElement>(null);
  const [countdownPlayers, setCountdownPlayers] = useState(0);
  const countdownProgressRef = useRef(countdownProgress);
  countdownProgressRef.current = countdownProgress;
  useEffect(() => {
    if (phase !== 'waiting' || !roundId || virtualPlayers <= 0) {
      setCountdownPlayers(0);
      return;
    }
    const progressAtDataArrival = Math.max(0, Math.min(8, countdownProgressRef.current));
    const duration = Math.max(500, (8 - progressAtDataArrival) * 1000);
    const startedAt = performance.now();
    setCountdownPlayers(0);
    const timer = window.setInterval(() => {
      const elapsed = Math.max(0, performance.now() - startedAt);
      const progress = Math.min(1, elapsed / duration);
      const eased = progress * progress * (3 - 2 * progress);
      setCountdownPlayers(Math.min(virtualPlayers, Math.floor(virtualPlayers * eased)));
      if (progress >= 1) window.clearInterval(timer);
    }, 80);
    return () => window.clearInterval(timer);
  }, [phase, roundId, virtualPlayers]);
  const stagePlayerCount = phase === 'waiting' ? countdownPlayers : phase === 'flying' ? Math.max(0, Number(virtualSummary?.active ?? 0)) : 0;
  const stageAvatars = virtualAvatars.slice(0, 3);
  useLayoutEffect(() => {
    if (phase !== 'flying') return;
    let frame = 0;
    const startElapsed = flightStartRef.current.elapsed;
    const startedAt = performance.now();
    const update = () => {
      const elapsed = startElapsed + Math.max(0, performance.now() - startedAt);
      const progress = Math.max(0, Math.min(1, elapsed / 6200));
      const point = flightPoint(progress, elapsed);
      if (multiplierTextRef.current) multiplierTextRef.current.textContent = Math.exp(0.085 * elapsed / 1000).toFixed(2);
      const firstPoint = { x: 12, y: 486 };
      const dx = point.x - firstPoint.x;
      const control1 = { x: firstPoint.x + dx * 0.28, y: firstPoint.y };
      const control2 = { x: firstPoint.x + dx * 0.88, y: point.y };
      const fmt = (value: number) => Number(value.toFixed(2));
      const path = `M ${fmt(firstPoint.x)} ${fmt(firstPoint.y)} C ${fmt(control1.x)} ${fmt(control1.y)}, ${fmt(control2.x)} ${fmt(control2.y)}, ${fmt(point.x)} ${fmt(point.y)}`;
      const stage = stageRef.current;
      if (planeRef.current && stage) {
        const x = point.x / 1000 * stage.clientWidth;
        const y = point.y / 500 * stage.clientHeight;
        planeRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-2.8%, -66.5%)`;
      }
      flightLineRef.current?.setAttribute('d', path);
      flightFillRef.current?.setAttribute('d', `${path} L ${fmt(point.x)} 500 L ${fmt(firstPoint.x)} 500 Z`);
      frame = window.requestAnimationFrame(update);
    };
    update();
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

  const flightProgress = Math.max(0, Math.min(1, flightElapsedMs / 6200));
  const first = { x: 12, y: 486 };
  // Waiting aircraft and first takeoff frame share the exact same tail anchor.
  const last = phase === 'waiting' ? first : flightPoint(flightProgress, flightElapsedMs);

  // The owner-provided PNG aircraft's rear-tail tip is anchored at approximately (2.8%, 63.5%) of the artwork.
  // 'last' remains the trail attachment coordinate in stage space, not the plane-box center.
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
      ref={stageRef}
      className={`aviator-stage ${phase === 'flying' ? 'stage-flying' : ''} ${phase === 'crashed' ? 'stage-crashed' : ''}`}
    >
      <div className="stage-flight-aura" style={{ opacity: phase === 'flying' ? 0.08 + radialEnergy * 0.48 : 0 }} />
      <div className="stage-grid" />
      <div className="stage-stars" />
      {phase === 'waiting' && <div className="stage-waiting"><div className="stage-partner-logos"><img className="stage-partner-ufc" src="/CasinProject/images/aviator/ufc-logo.png" alt="UFC" draggable="false" /><span className="stage-partner-divider" aria-hidden="true" /><img className="stage-partner-aviator" src="/CasinProject/images/aviator/aviator-partner-logo.png" alt="Aviator" draggable="false" /></div><strong>OFFICIAL PARTNERS</strong><div className="waiting-track"><i style={{ width: `${Math.max(0,Math.min(8,countdownProgress))/8*100}%` }} /></div>{minCrashMultiplier!==null&&<small className="stage-rule-disclosure">Disclosed rule: no crash at or below {Number(minCrashMultiplier).toFixed(2)}x</small>}</div>}
      {phase !== 'waiting' && <>
        {phase === 'flying' && <div ref={multiplierTextRef} className="stage-multiplier">{multiplier.toFixed(2)}<span>x</span></div>}
        <svg className={`flight-svg ${phase === 'crashed' ? 'flight-svg-crashed' : ''}`} viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="flightFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff243f" stopOpacity=".62"/>
              <stop offset="100%" stopColor="#c8102e" stopOpacity=".16"/>
            </linearGradient>
          </defs>
          <path ref={flightFillRef} d={phase === 'flying' ? undefined : `${trailPath} L ${n(trailEnd.x)} 500 L ${n(first.x)} 500 Z`} fill="url(#flightFill)"/>
          <path ref={flightLineRef} d={phase === 'flying' ? undefined : trailPath} fill="none" stroke="#ff2945" strokeWidth="3.6" strokeOpacity=".98" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>

      </>}
      <div ref={planeRef} className={`stage-plane ${phase === 'crashed' ? 'stage-plane-falling' : ''}`} style={phase === 'flying' ? { left: '0%', top: '0%' } : { left: `${last.x / 10}%`, top: `${last.y / 5}%`, transform: 'rotate(0deg) translate(-2.8%, -66.5%)' }}>
        <div className="stage-plane-art">
          <img className="stage-plane-body" src={planeBodySrc} alt="Aviator aircraft" draggable="false"/>
          <div className="stage-plane-propeller" aria-hidden="true">
            <img src={planePropellerSrc} alt="" draggable="false"/>
          </div>
          <div className="stage-plane-hub" aria-hidden="true">
            <img src={planePropellerSrc} alt="" draggable="false"/>
          </div>
        </div>
      </div>
      {phase === 'crashed' && <div className="stage-result"><strong>FLEW AWAY!</strong><b>{crashAt.toFixed(2)}x</b><span>Round finished</span></div>}
      <div className="stage-players"><span className="stage-avatars">{stageAvatars.map((file, index) => <img key={`${roundId ?? 'round'}-${index}-${file}`} src={getProfileAvatarUrl(file)} alt="" />)}</span><b>{stagePlayerCount.toLocaleString('en-US')}</b></div>
    </section>
  );
}

function areStagePropsEqual(previous: Props, next: Props) {
  const previousAvatars = previous.virtualAvatars ?? [];
  const nextAvatars = next.virtualAvatars ?? [];
  const sameAvatars = previousAvatars === nextAvatars ||
    (previousAvatars.length === nextAvatars.length &&
      previousAvatars.every((avatar, index) => avatar === nextAvatars[index]));
  return previous.phase === next.phase &&
    previous.countdown === next.countdown &&
    previous.countdownProgress === next.countdownProgress &&
    previous.crashAt === next.crashAt &&
    previous.minCrashMultiplier === next.minCrashMultiplier &&
    previous.roundId === next.roundId &&
    previous.virtualSummary === next.virtualSummary &&
    sameAvatars;
}

export default memo(GameStage, areStagePropsEqual);
