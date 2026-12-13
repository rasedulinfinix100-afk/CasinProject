import React from 'react';

type Props = {
  onClose: () => void;
  onDetailedRules: () => void;
};

function MoneyIcon() {
  return <svg viewBox="0 0 80 80" aria-hidden="true"><g fill="none" stroke="white" strokeWidth="2.7" strokeLinejoin="round"><path d="M13 35 43 17 67 30 37 49Z"/><path d="m13 35 0 8 24 14 30-19v-8"/><path d="m20 40 23-14 17 9-23 14Z"/><path d="m20 48 23 14 24-15v-8"/><path d="m29 53 0 8m8-3v8m8-13v8m8-13v8"/></g></svg>;
}
function PlaneIcon() {
  return <svg viewBox="0 0 80 80" aria-hidden="true"><g fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 39c1-18 15-31 32-31 13 0 24 7 29 18M71 42C69 59 55 72 38 72 25 72 14 65 9 54"/><path d="M16 31c4-10 14-17 25-17m23 35c-4 10-14 17-25 17"/><path d="m12 50 8-5 4 8-8 5Zm46-30 8 6-6 7-8-6Z"/><path d="m18 58 35-35 11-6-4 12-35 35-12 4Z"/><path d="m43 33 7 7m-17 1 7 7"/></g></svg>;
}
export default function AviatorHowToPlay({onClose,onDetailedRules}:Props) {
  const steps = [
    {number:'01',icon:<MoneyIcon/>,text:'Make a bet, or even two at same time and wait for the round to start.'},
    {number:'02',icon:<PlaneIcon/>,text:'Look after the lucky plane. Your win is bet multiplied by a coefficient of lucky plane.'},
    {number:'03',icon:<MoneyIcon/>,text:'Cash Out before plane flies away and money is yours!'},
  ];
  return <div className="aviator-how-to-play-backdrop" onMouseDown={onClose}>
    <section className="aviator-how-to-play-card" role="dialog" aria-modal="true" aria-label="How to play" onMouseDown={event=>event.stopPropagation()}>
      <div className="aviator-how-to-play-notch" aria-hidden="true">▼</div>
      <header className="aviator-how-to-play-header"><h2>HOW TO PLAY?</h2><button type="button" aria-label="Close how to play" onClick={onClose}>×</button></header>
      <div className="aviator-how-to-play-steps">
        {steps.map(step=><div className="aviator-how-to-play-step" key={step.number}>
          <strong className="aviator-how-to-play-number">{step.number}</strong>
          <span className="aviator-how-to-play-icon">{step.icon}</span>
          <p>{step.text}</p>
        </div>)}
      </div>
      <button type="button" className="aviator-how-to-play-detailed" onClick={onDetailedRules}>detailed rules</button>
    </section>
  </div>;
}
