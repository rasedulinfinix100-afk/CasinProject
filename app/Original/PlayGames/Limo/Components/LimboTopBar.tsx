"use client";
import Link from "next/link";

export default function LimboTopBar({balance,onBack}:{balance:number;onBack:()=>void}) {
  return <header className="limbo-topbar">
    <button type="button" className="limbo-topbar-back" onClick={onBack} aria-label="Go back">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6"/></svg>
    </button>
    <div className="limbo-topbar-wallet">
      <span className="limbo-topbar-currency">৳</span>
      <strong>BDT {Number(balance||0).toLocaleString("en-BD",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
      <span className="limbo-topbar-chevron">⌄</span>
      <Link href="/User/Wallets/Deposit/" className="limbo-topbar-add" aria-label="Deposit">+</Link>
    </div>
  </header>;
}
