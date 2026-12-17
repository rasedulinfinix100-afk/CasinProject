"use client";
import {useEffect,useState} from "react";

type Props={open:boolean;initialAmount:string;onStart:(amount:number,roundLimit:number)=>void;onDismiss:()=>void;};

export default function AutoBetModal({open,initialAmount,onStart,onDismiss}:Props){
  const [amount,setAmount]=useState(initialAmount||"10.00");
  const [roundLimit,setRoundLimit]=useState(0);
  useEffect(()=>{if(open){setAmount(initialAmount||"10.00");setRoundLimit(0);}},[open,initialAmount]);
  if(!open)return null;
  const value=Number(amount);
  const valid=Number.isFinite(value)&&value>=1&&value<=10000&&Math.round(value*100)===value*100;
  return <div className="limbo-auto-modal-overlay" onClick={onDismiss}>
    <section className="limbo-auto-modal" role="dialog" aria-modal="true" aria-labelledby="limbo-auto-title" onClick={event=>event.stopPropagation()}>
      <div className="limbo-auto-modal-handle" aria-hidden="true"/>
      <h2 id="limbo-auto-title">Auto Bet</h2>
      <p className="limbo-auto-modal-description">Automatically place the next bet after each round is fully settled.</p>
      <label className="limbo-auto-field-label" htmlFor="limbo-auto-amount">Bet Amount</label>
      <div className="limbo-auto-amount-wrap">
        <span>৳</span>
        <input id="limbo-auto-amount" type="number" min="1" max="10000" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)} inputMode="decimal"/>
      </div>
      <span className="limbo-auto-field-label">Number of Bets</span>
      <div className="limbo-auto-round-options" role="group" aria-label="Number of bets">
        <button type="button" className={roundLimit===0?"selected":""} onClick={()=>setRoundLimit(0)}>∞</button>
        <button type="button" className={roundLimit===10?"selected":""} onClick={()=>setRoundLimit(10)}>10</button>
        <button type="button" className={roundLimit===100?"selected":""} onClick={()=>setRoundLimit(100)}>100</button>
      </div>
      <button type="button" className="limbo-auto-start-btn" disabled={!valid} onClick={()=>onStart(value,roundLimit)}>Start Auto Bet</button>
    </section>
  </div>;
}
