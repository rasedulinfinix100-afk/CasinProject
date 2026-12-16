"use client";
import type { RefObject } from "react";
import type { LimboBet } from "./limbo.types";

export default function LimboHistoryStrip({ bets, containerRef }: {
  bets: LimboBet[]; containerRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="limbo-history-container" ref={containerRef}>
      {bets.slice(0, 40).reverse().map((bet) => (
        <div key={bet.id} className={`limbo-history-item ${bet.is_win ? "win" : "lose"}`}>
          {Number(bet.result_multiplier ?? 0).toFixed(2)}x
        </div>
      ))}
    </div>
  );
}
