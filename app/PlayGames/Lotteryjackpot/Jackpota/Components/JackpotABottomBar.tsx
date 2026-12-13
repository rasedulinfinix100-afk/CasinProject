'use client';

type Props={balance:number|null;balanceLoading:boolean;betAmount:number;minBet:number;maxBet:number;spinning:boolean;busy:boolean;selectedCount:number;totalBet:number;canUndo:boolean;canDouble:boolean;onBetChange:(value:number)=>void;onUndo:()=>void;onDouble:()=>void;onSpin:()=>void;};
const money=(value:number|null)=>value===null?'—':value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export default function JackpotABottomBar({balance,balanceLoading,betAmount,minBet,maxBet,spinning,busy,selectedCount,totalBet,canUndo,canDouble,onBetChange,onUndo,onDouble,onSpin}:Props){
 return <section className="jackpot-a-bottom-wrap">
  <div className="jackpot-a-actions jackpot-a-image-actions">
   <button type="button" className="jackpot-a-image-button jackpot-a-undo-image" onClick={onUndo} disabled={spinning||busy||!canUndo} aria-label="Undo last selected prize row"><img src="/CasinProject/images/jackpot-a/buttons/undo.svg" alt="UNDO"/></button>
   <button type="button" className="jackpot-a-image-button jackpot-a-spin-image" onClick={onSpin} disabled={spinning||busy||selectedCount===0||betAmount<minBet||betAmount>maxBet} aria-label={spinning?'Spinning':busy?'Please wait':'Spin'}><img src="/CasinProject/images/jackpot-a/buttons/spin.svg" alt="SPIN"/></button>
   <button type="button" className="jackpot-a-image-button jackpot-a-double-image" onClick={onDouble} disabled={spinning||busy||!canDouble} aria-label="Double each selected row bet and payout"><img src="/CasinProject/images/jackpot-a/buttons/double.svg" alt="×2 DOUBLE"/></button>
  </div>
  <div className="jackpot-a-wallet-bar">
   <div className="jackpot-a-balance-value"><small>BALANCE</small><strong>{balanceLoading?'Loading…':'৳'+money(balance)}</strong></div>
   <div className="jackpot-a-total-value"><small>TOTAL BET · {selectedCount} ROW{selectedCount===1?'':'S'}</small><strong>৳{money(totalBet)}</strong></div>
  </div>
  <label className="jackpot-a-bet-control"><small>BET PER SELECTED ROW (BDT)</small><input type="number" min={minBet} max={maxBet} step="0.01" value={betAmount} disabled={spinning||busy} onChange={e=>onBetChange(Number(e.target.value))}/></label>
 </section>;
}
