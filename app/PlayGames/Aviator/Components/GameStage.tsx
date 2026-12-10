import type { RoundPhase } from './aviator.types';

type Props = { phase: RoundPhase; multiplier: number; countdown: number; crashAt: number };
const planeSrc = '/CasinProject/images/aviator-plane.svg';

export default function GameStage({ phase, multiplier, countdown, crashAt }: Props) {
  const progress = Math.max(0, Math.min(100, ((multiplier - 1) / Math.max(1, crashAt - 1)) * 100));
  return (
    <section className={`aviator-stage ${phase === 'crashed' ? 'stage-crashed' : ''}`}>
      <div className="stage-grid" />
      <div className="stage-stars" />
      {phase === 'waiting' && <div className="stage-waiting"><img className="waiting-plane-image" src={planeSrc} alt="" aria-hidden="true"/><strong>WAITING FOR NEXT ROUND</strong><div className="waiting-track"><i style={{ width: `${((8-countdown)/8)*100}%` }} /></div><small>Next round in <b>{countdown}s</b></small></div>}
      {phase === 'flying' && <>
        <div className="stage-multiplier">{multiplier.toFixed(2)}<span>x</span></div>
        <svg className="flight-svg" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="flightFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e51f35" stopOpacity=".42"/><stop offset="100%" stopColor="#e51f35" stopOpacity="0"/></linearGradient></defs>
          <path d={`M 25 475 Q 240 470 390 390 T ${Math.max(160, progress*8.1)} ${Math.max(55, 460-progress*3.5)} L ${Math.max(160, progress*8.1)} 500 L 25 500 Z`} fill="url(#flightFill)"/>
          <path d={`M 25 475 Q 240 470 390 390 T ${Math.max(160, progress*8.1)} ${Math.max(55, 460-progress*3.5)}`} fill="none" stroke="#e51f35" strokeWidth="5" strokeLinecap="round"/>
        </svg>
        <div className="stage-plane" style={{ left: `${Math.min(83, 8+progress*.76)}%`, bottom: `${Math.min(78, 9+progress*.67)}%` }}><img src={planeSrc} alt="Aviator aircraft" draggable="false"/></div>
        <div className="stage-flight-caption">THE FLIGHT IS LIVE</div>
      </>}
      {phase === 'crashed' && <div className="stage-result"><strong>FLEW AWAY!</strong><b>{crashAt.toFixed(2)}x</b><span>Round finished</span></div>}
      <div className="stage-live"><i /> DEMO ROUND</div>
      <div className="stage-players"><span className="stage-avatars"><i>A</i><i>R</i><i>M</i></span><b>1,333</b></div>
    </section>
  );
}
