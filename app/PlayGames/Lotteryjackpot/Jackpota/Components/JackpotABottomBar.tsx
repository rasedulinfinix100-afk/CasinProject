'use client';

type Props={balance:number|null;balanceLoading:boolean;betAmount:number;minBet:number;maxBet:number;spinning:boolean;busy:boolean;selectedCount:number;totalBet:number;canUndo:boolean;canDouble:boolean;onBetChange:(value:number)=>void;onUndo:()=>void;onDouble:()=>void;onSpin:()=>void;};
const money=(value:number|null)=>value===null?'—':value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

export default function JackpotABottomBar({balance,balanceLoading,betAmount,minBet,maxBet,spinning,busy,selectedCount,totalBet,canUndo,canDouble,onBetChange,onUndo,onDouble,onSpin}:Props){
 return <section className="jackpot-a-bottom-wrap">
  <div className="jackpot-a-actions jackpot-a-image-actions">
   <button type="button" className="jackpot-a-image-button jackpot-a-undo-image" onClick={onUndo} disabled={spinning||busy||!canUndo} aria-label="Undo last selected prize row"><img src="/CasinProject/images/jackpot-a/buttons/undo.svg" alt="UNDO"/></button>
   <button type="button" className="jackpot-a-image-button jackpot-a-double-image" onClick={onDouble} disabled={spinning||busy||!canDouble} aria-label="Double each selected row bet and payout"><img src="/CasinProject/images/jackpot-a/buttons/double.svg" alt="×2 DOUBLE"/></button>
   <button type="button" className="jackpot-a-image-button jackpot-a-spin-image" onClick={onSpin} disabled={spinning||busy||selectedCount===0||betAmount<minBet||betAmount>maxBet} aria-label={spinning?'Spinning':busy?'Please wait':'Spin'}><img src="/CasinProject/images/jackpot-a/buttons/spin.svg" alt="SPIN"/></button>
  </div>
  <div className="jackpot-a-total-bet"><span>{selectedCount} ROW{selectedCount===1?'':'S'} SELECTED</span><strong>TOTAL BET ৳{money(totalBet)}</strong></div>
  <div className="jackpot-a-wallet-bar">
   <div><small>WALLET BALANCE</small><strong>{balanceLoading?'Loading…':'৳'+money(balance)}</strong></div>
   <label><small>BET PER SELECTED ROW (BDT)</small><input type="number" min={minBet} max={maxBet} step="0.01" value={betAmount} disabled={spinning||busy} onChange={e=>onBetChange(Number(e.target.value))}/></label>
  </div>
 </section>;
}
