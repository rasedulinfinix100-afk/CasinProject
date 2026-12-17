"use client";
export default function LimboTopBar({balance,onBack}:{balance:number;onBack:()=>void}) {
  return <header className="limbo-topbar">
    <button type="button" className="limbo-topbar-back" onClick={onBack} aria-label="Go back">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6"/></svg>
    </button>
    <div className="limbo-topbar-wallet">
      <strong>{Number(balance||0).toLocaleString("en-BD",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
      <span className="limbo-topbar-currency" aria-label="Bangladeshi taka">৳</span>
    </div>
  </header>;
}
